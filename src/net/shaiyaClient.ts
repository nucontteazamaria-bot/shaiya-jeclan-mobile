import {
  ArmorTier,
  CharacterPrefix,
  FactionId,
  InventoryItem,
  ItemMailEntry,
  RACE_CLASS_OPTIONS,
  RaceClassOption,
  resolveCharacterPrefix,
  resolvePrefixForOption,
  resolveRaceLabelForSex,
  SavedCharacter,
  ServerMallProductInfo,
} from '../types/shaiya';
import type { PlayerNetState } from '../types/pvp';
import {
  resolveShaiyaItemMeta,
  SERVER_PRODUCTS_BY_CODE,
} from '../shaiya/productListCatalog';
import {
  centeredCoordsToServer,
  serverCoordsToCentered,
} from '../shaiya/npcPortalData';
import { loadShaiyaEndpoint, ShaiyaEndpointConfig } from './shaiyaConfig';
import {
  Aes128CtrStream,
  hmacSha256,
  PacketReader,
  PacketWriter,
  randomBytes,
  rsaEncryptRawLE,
  sha256,
  ShaiyaXorCipher,
} from './shaiyaCrypto';
import { logNet } from './shaiyaLog';
import {
  base64ToBytes,
  bytesToBase64,
  ShaiyaTransport,
  TcpChannelName,
} from './shaiyaTransport';

export interface ShaiyaLoginSession {
  userUid: number;
  username: string;
  privilege: number;
  identity: Uint8Array;
  faction: FactionId | null;
  characters: SavedCharacter[];
  serverHost: string;
  gamePort: number;
}

export interface ShaiyaStatsSyncPatch {
  level?: number;
  hp?: number;
  maxHp?: number;
  mp?: number;
  maxMp?: number;
  sp?: number;
  maxSp?: number;
  gold?: number;
  atkMin?: number;
  atkMax?: number;
  magicMin?: number;
  magicMax?: number;
  def?: number;
  resist?: number;
  exp?: number;
  maxExp?: number;
  usableStatPoints?: number;
  usableSkillPoints?: number;
  str?: number;
  rec?: number;
  int?: number;
  wis?: number;
  dex?: number;
  luc?: number;
}

export interface ShaiyaClientEvents {
  onChat?: (channel: 'normal' | 'grupo' | 'gremio' | 'sistema', text: string, sender?: string) => void;
  onStatusNotice?: (text: string) => void;
  onDisconnected?: (reason: string) => void;
  onFactionSync?: (faction: FactionId) => void;
  onCharactersSync?: (characters: SavedCharacter[]) => void;
  onPlayerSpawn?: (pos: { x: number; y: number; z: number; yaw: number }) => void;
  onMapChange?: (dest: { mapId: number; x: number; y: number; z: number }) => void;
  onStatsSync?: (patch: ShaiyaStatsSyncPatch) => void;
  onExpGain?: (exp: number, bonus: number) => void;
  onLevelUp?: (level: number, statPts: number, skillPts: number) => void;
  onRemotePlayersSync?: (players: PlayerNetState[]) => void;
  onInventorySync?: (items: InventoryItem[], replaceBags?: boolean) => void;
  onWarehouseSync?: (items: InventoryItem[], replaceAll?: boolean) => void;
  onItemMoveSync?: (patch: {
    srcBag: number;
    srcSlot: number;
    dstBag: number;
    dstSlot: number;
    srcItem?: InventoryItem;
    dstItem?: InventoryItem;
    gold?: number;
  }) => void;
  onItemGain?: (item: InventoryItem) => void;
  onPlayerDamage?: (dmgHp: number, dmgMp: number, dmgSp: number) => void;
  onPlayerDeath?: (killerId?: number) => void;
  onPlayerRevive?: (pos?: { x: number; y: number; z: number }) => void;
  onMallPointsSync?: (points: number) => void;
  onMallCatalogSync?: (points: number, products: ServerMallProductInfo[]) => void;
  onItemMailSync?: (entries: ItemMailEntry[]) => void;
  onItemMailTaken?: (slot: number, bag: number, bagSlot: number) => void;
}

interface PendingWaiter {
  opcodes: number[];
  resolve: (pkt: { opcode: number; payload: Uint8Array }) => void;
  reject: (err: Error) => void;
  timer: number;
}

// Shaiya protocol opcodes (ps_login 30800 & ps_game 30810)
const OP_HEARTBEAT = 0x0003;
const OP_LOGIN_HANDSHAKE = 0xa101;
const OP_LOGIN_AUTH = 0xa102;
const OP_SERVER_LIST = 0xa201;
const OP_SERVER_SELECT = 0xa202;

const OP_GAME_HANDSHAKE = 0xa301;
const OP_GAME_XOR_KEY_1 = 0x010b;
const OP_GAME_XOR_KEY_2 = 0x0107;
const OP_CHAR_LIST = 0x0101;
const OP_CHAR_CREATE = 0x0102;
const OP_CHAR_DELETE = 0x0103;
const OP_CHAR_SELECT = 0x0104;
const OP_CHAR_DETAILS = 0x0105;
const OP_CHAR_INVENTORY = 0x0106;
const OP_CHAR_RETURN_SELECT = 0x0107;
const OP_ACCOUNT_FACTION = 0x0109;

const OP_ZONE_ENTER = 0x0201;
const OP_ZONE_LEAVE = 0x0202;
const OP_ITEM_MOVE = 0x0204;
const OP_ITEM_GAIN = 0x0205;
const OP_EXP_GAIN = 0x0207;
const OP_STAT_ALLOCATE = 0x0208;
const OP_SKILL_UPGRADE = 0x0209;
const OP_PORTAL_USE = 0x020a;
const OP_MAP_TELEPORT = 0x020b;
const OP_GATEKEEPER_TELEPORT = 0x020c;

const OP_PLAYER_SPAWN = 0x0303;
const OP_PLAYER_MOVE = 0x0501;
const OP_PLAYER_ATTACK = 0x0503;
const OP_PLAYER_DEATH = 0x0504;
const OP_PLAYER_REVIVE = 0x0505;
const OP_CHAR_LEVEL_UP = 0x0508;
const OP_MAX_STAT_UPDATE = 0x050b;
const OP_PLAYER_SKILL = 0x0511;
const OP_PLAYER_SKILL_MOB = 0x0517;
const OP_MAX_STATS_INIT = 0x0521;
const OP_PLAYER_STATS = 0x0526;
const OP_PLAYER_REBIRTH = 0x0553;
const OP_ITEM_REPAIR = 0x0554;
const OP_TOWN_RECALL = 0x0556;
const OP_SKILL_DAMAGE = 0x0605;

const OP_MERCHANT_BUY = 0x0702;
const OP_MERCHANT_SELL = 0x0703;
const OP_LINK_LAPIS = 0x0801;
const OP_EXTRACT_LAPIS = 0x0802;
const OP_ENCHANT_ITEM = 0x0805;
const OP_QUEST_ACCEPT = 0x0902;
const OP_QUEST_FINISH = 0x0903;

const OP_CHAT_NORMAL = 0x1101;
const OP_CHAT_WHISPER = 0x1102;
const OP_CHAT_PARTY = 0x1103;
const OP_CHAT_GUILD = 0x1104;
const OP_CHAT_PARTY_ALT = 0x1105;
const OP_CHAT_SYSTEM = 0x1108;
const OP_CHAT_ZONE = 0x1111;
const OP_CHAT_ALLIANCE = 0x1112;

const OP_MALL_LIST = 0x2601;
const OP_MALL_BUY = 0x2602;
const OP_MALL_GIFT = 0x2603;
const OP_MALL_POINTS = 0x2605;
const OP_ITEMMAIL_LIST = 0x2606;
const OP_ITEMMAIL_TAKE = 0x2607;

const OP_CMD_XSET = 0xf701;
const OP_CMD_XGETITEM = 0xf702;
const OP_CMD_AKICK = 0xf709;
const OP_CMD_ABAN = 0xf70a;
const OP_CMD_ABANCAN = 0xf70b;
const OP_CMD_XCURE = 0xf801;
const OP_CMD_ICLEAR = 0xf802;
const OP_CMD_ECLEAR = 0xf803;
const OP_CMD_KICK = 0xf804;
const OP_CMD_XBAN = 0xf805;
const OP_CMD_XBANCAN = 0xf806;
const OP_CMD_QUIRY = 0xf901;
const OP_CMD_SUMMON = 0xf904;
const OP_CMD_GMNOTICE = 0xf906;
const OP_CMD_NOTICE = 0xf90b;
const OP_CMD_WATCH = 0xfa08;
const OP_CMD_BMOVE = 0xfa0a;
const OP_CMD_CWATCH = 0xfa0b;
const OP_CMD_CMOVE = 0xfa11;
const OP_CMD_PVPON = 0xfa16;
const OP_CMD_PVPOFF = 0xfa17;
const OP_CMD_XCALL = 0xfa18;

function isPrivateOrLoopbackIp(ip: string): boolean {
  const parts = ip.split('.').map((n) => Number(n));
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0 || a === 127 || a === 10) return true;
  if (a === 192 && b === 168) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  return false;
}

function isTailscaleCgnatIp(ip: string): boolean {
  return /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(ip);
}

export function resolveCandidateGameHost(configuredHost: string, candidateIp: string): string {
  const cleanCandidate = (candidateIp || '').trim();
  if (!cleanCandidate || isPrivateOrLoopbackIp(cleanCandidate)) {
    return configuredHost;
  }
  if (isTailscaleCgnatIp(configuredHost) && !isTailscaleCgnatIp(cleanCandidate)) {
    return configuredHost;
  }
  return cleanCandidate;
}

export function resolvePrefixForSex(basePrefix: CharacterPrefix, sex: 0 | 1): CharacterPrefix {
  const lower = basePrefix.toLowerCase();
  if (lower.length === 4) {
    const race = lower.slice(0, 2);
    const arch = lower.slice(3, 4);
    const sexChar = sex === 1 ? 'w' : 'm';
    const candidate = `${race}${sexChar}${arch}`;
    const valid: Record<string, CharacterPrefix> = {
      humf: 'humf',
      humm: 'humm',
      huwf: 'huwf',
      huwm: 'huwm',
      elmr: 'elmr',
      elmm: 'elmm',
      elwr: 'elwr',
      elwm: 'elwm',
      demf: 'demf',
      demr: 'demr',
      dewf: 'dewf',
      dewr: 'dewr',
      vimr: 'vimr',
      vimm: 'vimm',
      viwr: 'viwr',
      viwm: 'viwm',
    };
    if (valid[candidate]) return valid[candidate];
  }
  return basePrefix;
}

function optionToServerTuple(
  option: RaceClassOption,
  _prefixOverride?: CharacterPrefix,
  sexOverride?: 0 | 1
): {
  country: number;
  family: number;
  job: number;
  sex: number;
} {
  const country = option.faction === 'luz' ? 0 : 1;
  const family = option.family;
  const job = option.job;
  const sex = sexOverride ?? option.nativeSex;
  return { country, family, job, sex };
}

function serverTupleToOption(
  family: number,
  job: number,
  fallbackCountry: FactionId,
  sex?: number
): RaceClassOption & {
  resolvedPrefix: CharacterPrefix;
  resolvedSex: 0 | 1;
  resolvedRaceLabel: string;
} {
  const faction: FactionId =
    family === 2 || family === 3 ? 'furia' : family === 0 || family === 1 ? 'luz' : fallbackCountry;
  const safeJob = Math.max(0, Math.min(5, job));
  const opt =
    RACE_CLASS_OPTIONS.find((o) => o.family === family && o.job === safeJob) ??
    RACE_CLASS_OPTIONS.find((o) => o.faction === faction && o.job === safeJob) ??
    RACE_CLASS_OPTIONS[0];
  const resolvedSex: 0 | 1 = sex === 0 || sex === 1 ? sex : opt.nativeSex;
  const resolvedPrefix = resolveCharacterPrefix(opt.family, opt.job, resolvedSex);
  const resolvedRaceLabel = resolveRaceLabelForSex(opt.family, resolvedSex);
  return { ...opt, resolvedPrefix, resolvedSex, resolvedRaceLabel };
}

function mapLoginStatusMessage(status: number): string {
  switch (status) {
    case 1:
      return 'La cuenta no existe en el servidor.';
    case 2:
    case 3:
      return 'Usuario o contraseña incorrectos.';
    case 4:
      return 'La cuenta ya está conectada o el servidor está en mantenimiento.';
    case 5:
      return 'Cuenta bloqueada temporalmente.';
    case 10:
    case 11:
      return 'Esta cuenta ha sido suspendida.';
    default:
      return `Acceso denegado por el servidor (código ${status}).`;
  }
}

function mapServerItemKind(type: number, effect: number, slot: number): InventoryItem['kind'] {
  if (type === 30) return 'lapis';
  if (type === 95) return 'lapisia';
  if ((type === 44 || type === 100) && (effect === 36 || effect === 58 || effect === 69)) {
    return 'hammer';
  }
  if (type >= 1 && type <= 15) return 'weapon';
  if (type === 19) return 'shield';
  if (type === 16 || type === 31) return 'helmet';
  if ((type >= 17 && type <= 21) || (type >= 32 && type <= 36) || type === 24 || type === 39) {
    return 'armor';
  }
  if (type === 120) return 'pet';
  if (type === 121) return 'wings';
  if (type === 150) return 'costume';
  if (type === 42) return 'mount';
  if (type === 25 && (slot === 0 || effect === 1)) return 'potion_hp';
  return 'utility';
}

function parseServerItemToInventory(
  bag: number,
  slot: number,
  type: number,
  typeId: number,
  count: number,
  quality: number,
  gems: number[],
  craftName: string
): InventoryItem {
  const meta = resolveShaiyaItemMeta(type, typeId);
  const kind = mapServerItemKind(type, meta.effect, meta.slot);
  const enchantMatch = craftName.match(/^(\d{2})/);
  const enchantLevel = enchantMatch ? Number.parseInt(enchantMatch[1], 10) : 0;
  return {
    id: `srv_${bag}_${slot}_${type}_${typeId}_${Date.now().toString(36)}`,
    name: meta.name,
    bag,
    slot: bag === 100 ? slot : bag === 0 ? slot : (bag - 1) * 24 + slot,
    bagSlot: slot,
    qty: Math.max(1, count || 1),
    itemType: type,
    itemTypeId: typeId,
    quality,
    maxDurability: 500,
    gems,
    craftName: craftName || undefined,
    enchantLevel: Number.isFinite(enchantLevel) ? enchantLevel : 0,
    effect: meta.effect,
    reqLevel: meta.reqLevel,
    kind,
    equipped: bag === 0,
    description: `${meta.name} (${type}:${typeId})${meta.reqLevel > 1 ? ` · Nv.${meta.reqLevel}` : ''}`,
    accent:
      kind === 'lapis'
        ? '#38bdf8'
        : kind === 'lapisia'
          ? '#f59e0b'
          : kind === 'hammer'
            ? '#facc15'
            : kind === 'weapon'
              ? '#fb923c'
              : '#cbd5e1',
    spriteSheet: meta.sheet,
    spriteCell: meta.cell,
    sellPrice: meta.buy > 0 ? Math.floor(meta.buy / 2) : 100,
  };
}

export class ShaiyaNetworkClient {
  private transport: ShaiyaTransport;
  private events: ShaiyaClientEvents = {};
  private endpoint: ShaiyaEndpointConfig = loadShaiyaEndpoint();

  private loginEnc: Aes128CtrStream | null = null;
  private loginDec: Aes128CtrStream | null = null;
  private loginAesKey: Uint8Array | null = null;
  private loginAesIv: Uint8Array | null = null;
  private gameEnc: Aes128CtrStream | null = null;
  private gameAesDec: Aes128CtrStream | null = null;
  private gameXorDec: ShaiyaXorCipher | null = null;
  private gameDec: Aes128CtrStream | ShaiyaXorCipher | null = null;
  private gameCryptoMode = 0;
  private gameRxUseXor = false;
  private nativeGameManaged = false;

  private waiters: PendingWaiter[] = [];
  private loginWaiters: PendingWaiter[] = [];

  private session: ShaiyaLoginSession | null = null;
  private lastCredentials: { username: string; password: string; endpoint: ShaiyaEndpointConfig } | null = null;
  private worldPhase: 'disconnected' | 'char_select' | 'returning_to_select' | 'in_world' = 'disconnected';
  private returnSelectPromise: Promise<void> | null = null;
  private suppressDisconnectNotice = false;
  private activeCharIdNum = 0;
  private activeCharName = '';
  private activeMapIdNum = 1;
  private isOnline = false;
  private factionState: FactionId | null = null;
  private charListBuffer: SavedCharacter[] = [];
  private heartbeatTimer: number | null = null;
  private moveSuppressedUntil = 0;
  private remotePlayers = new Map<number, PlayerNetState>();
  private shapeAsked = new Set<number>();
  private zoneEntered = false;
  private activeExpStart = 0;
  private activeExpCur = 0;

  constructor(events?: ShaiyaClientEvents) {
    if (events) this.events = events;
    this.transport = new ShaiyaTransport({
      onPacket: (ch, raw) => this.handleIncomingFrame(ch, raw),
      onClose: (ch, reason) => this.handleChannelClose(ch, reason),
      onError: (ch, msg) => this.handleChannelError(ch, msg),
    });
  }

  setEvents(events: ShaiyaClientEvents): void {
    this.events = events;
  }

  getEndpoint(): ShaiyaEndpointConfig {
    return this.endpoint;
  }

  get online(): boolean {
    return this.isOnline;
  }

  get hasActiveSession(): boolean {
    return this.isOnline || this.lastCredentials !== null;
  }

  get currentSession(): ShaiyaLoginSession | null {
    return this.session;
  }

  suppressMoveFor(ms: number): void {
    this.moveSuppressedUntil = Math.max(this.moveSuppressedUntil, Date.now() + ms);
  }

  private startHeartbeat(): void {
    this.stopHeartbeat();
    this.heartbeatTimer = window.setInterval(() => {
      if (!this.isOnline) return;
      void this.sendPacket('game', OP_HEARTBEAT, new Uint8Array(0), true).catch(() => {});
    }, 60000);
  }

  private stopHeartbeat(): void {
    if (this.heartbeatTimer !== null) {
      window.clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }

  private handleChannelError(channel: TcpChannelName, message: string): void {
    logNet(`ERR:${channel}`, message);
    const err = new Error(message);
    const list = channel === 'login' ? this.loginWaiters : this.waiters;
    while (list.length > 0) {
      const w = list.shift();
      if (w) {
        window.clearTimeout(w.timer);
        w.reject(err);
      }
    }
    if (channel === 'game') {
      this.worldPhase = 'disconnected';
      if (this.isOnline) {
        this.isOnline = false;
        this.stopHeartbeat();
        if (!this.suppressDisconnectNotice) {
          this.events.onDisconnected?.(message);
        }
      }
    }
  }

  private handleChannelClose(channel: TcpChannelName, reason?: string): void {
    const msg = reason || `Desconectado del canal ${channel}`;
    logNet(`CLOSE:${channel}`, msg);
    const list = channel === 'login' ? this.loginWaiters : this.waiters;
    while (list.length > 0) {
      const w = list.shift();
      if (w) {
        window.clearTimeout(w.timer);
        w.reject(new Error(msg));
      }
    }
    if (channel === 'game') {
      this.worldPhase = 'disconnected';
      if (this.isOnline) {
        this.isOnline = false;
        this.stopHeartbeat();
        if (!this.suppressDisconnectNotice) {
          this.events.onDisconnected?.(msg);
        }
      }
    }
  }

  private waitForPacket(
    channel: TcpChannelName,
    opcodes: number[],
    timeoutMs = 5500
  ): Promise<{ opcode: number; payload: Uint8Array }> {
    const p = new Promise<{ opcode: number; payload: Uint8Array }>((resolve, reject) => {
      const list = channel === 'login' ? this.loginWaiters : this.waiters;
      const timer = window.setTimeout(() => {
        const idx = list.indexOf(entry);
        if (idx >= 0) list.splice(idx, 1);
        const hexOps = opcodes.map((o) => `0x${o.toString(16).toUpperCase()}`).join(',');
        reject(new Error(`El servidor (${this.endpoint.host}) no respondió a ${hexOps} a tiempo.`));
      }, timeoutMs);
      const entry: PendingWaiter = { opcodes, resolve, reject, timer };
      list.push(entry);
    });
    // Mark as observed so failing before awaiting this promise never emits an unhandledrejection
    p.catch(() => {});
    return p;
  }

  private resolveWaiters(
    channel: TcpChannelName,
    opcode: number,
    payload: Uint8Array
  ): boolean {
    const list = channel === 'login' ? this.loginWaiters : this.waiters;
    const idx = list.findIndex((w) => w.opcodes.includes(opcode));
    if (idx < 0) return false;
    const [w] = list.splice(idx, 1);
    window.clearTimeout(w.timer);
    w.resolve({ opcode, payload });
    return true;
  }

  private async sendPacket(
    channel: TcpChannelName,
    opcode: number,
    payload: Uint8Array,
    encrypted = true
  ): Promise<void> {
    const native = this.transport.getNativePlugin();
    if (channel === 'game' && this.nativeGameManaged && native) {
      logNet('TX:game', `native sendGamePacket op=0x${opcode.toString(16).toUpperCase()} len=${payload.length}`);
      await native.sendGamePacket({
        channel: 'game',
        opcode,
        payload: payload.length > 0 ? bytesToBase64(payload) : '',
      });
      return;
    }

    const plain = new Uint8Array(2 + payload.length);
    plain[0] = opcode & 0xff;
    plain[1] = (opcode >>> 8) & 0xff;
    plain.set(payload, 2);

    let outBody: Uint8Array = plain;
    if (encrypted) {
      if (channel === 'login' && this.loginEnc) {
        outBody = this.loginEnc.process(plain);
      } else if (channel === 'game' && this.gameEnc) {
        outBody = this.gameEnc.process(plain);
      }
    }
    logNet(`TX:${channel}`, `op=0x${opcode.toString(16).toUpperCase()} len=${plain.length} enc=${encrypted}`);
    await this.transport.sendFrame(channel, outBody);
  }

  private handleIncomingFrame(channel: TcpChannelName, rawBody: Uint8Array): void {
    let body = rawBody;
    if (channel === 'login' && this.loginDec) {
      body = this.loginDec.process(rawBody);
    } else if (channel === 'game') {
      if (this.nativeGameManaged) {
        body = rawBody;
      } else if (this.gameRxUseXor && this.gameXorDec) {
        body = this.gameXorDec.process(rawBody);
      } else if (this.gameAesDec) {
        body = this.gameAesDec.process(rawBody);
      } else if (this.gameDec) {
        body = this.gameDec.process(rawBody);
      } else if (
        rawBody.length >= 2 &&
        (rawBody[0] | (rawBody[1] << 8)) !== OP_GAME_HANDSHAKE &&
        this.loginAesKey &&
        this.loginAesIv
      ) {
        const gameIv = sha256(this.loginAesIv).subarray(0, 16);
        const testDec = new Aes128CtrStream(this.loginAesKey, gameIv);
        const candidate = testDec.process(rawBody);
        if ((candidate[0] | (candidate[1] << 8)) === OP_GAME_HANDSHAKE) {
          this.gameAesDec = testDec;
          this.gameDec = testDec;
          this.gameEnc = new Aes128CtrStream(this.loginAesKey, gameIv);
          body = candidate;
          logNet('CRYPTO:game', '0xA301 arrived AES-CTR encrypted; keeping continuous AES-CTR stream');
        }
      }
    }
    if (body.length < 2) return;
    const opcode = body[0] | (body[1] << 8);
    const payload = body.subarray(2);
    logNet(`RX:${channel}`, `op=0x${opcode.toString(16).toUpperCase()} len=${payload.length}`);

    if (channel === 'game') {
      this.handleGameAsyncPacket(opcode, payload);
    }

    this.resolveWaiters(channel, opcode, payload);
  }

  private upsertServerCharacter(ch: SavedCharacter): void {
    const idx = this.charListBuffer.findIndex((existing) =>
      ch.serverCharId && existing.serverCharId
        ? existing.serverCharId === ch.serverCharId
        : ch.slot !== undefined && existing.slot === ch.slot
    );
    if (idx >= 0) {
      this.charListBuffer[idx] = ch;
    } else {
      this.charListBuffer.push(ch);
    }
    this.charListBuffer.sort((a, b) => (a.slot ?? 99) - (b.slot ?? 99));
    if (this.session) {
      this.session.characters = [...this.charListBuffer];
    }
    this.events.onCharactersSync?.([...this.charListBuffer]);
  }

  private parse34BEntry(
    reader: PacketReader,
    isMoveFormat: boolean
  ): { bag: number; slot: number; item: InventoryItem | null } {
    const bag = reader.u8();
    const slot = reader.u8();
    const type = reader.u8();
    const typeId = reader.u8();
    let count = 0;
    let quality = 0;
    if (isMoveFormat) {
      // 0x0204 moveFmt: count@+4 u8, quality@+5 u16, gems@+7..12, craftName@+13..33
      count = reader.u8();
      quality = reader.u16();
    } else {
      // 0x0106 loadFmt: quality@+4 u16, gems@+6..11, count@+12 u8, craftName@+13..33
      quality = reader.u16();
    }
    const gems: number[] = [];
    for (let g = 0; g < 6; g++) gems.push(reader.u8());
    if (!isMoveFormat) {
      count = reader.u8();
    }
    const craftName = reader.fixedString(21).trim();
    if (type === 0 && typeId === 0) {
      return { bag, slot, item: null };
    }
    return {
      bag,
      slot,
      item: parseServerItemToInventory(bag, slot, type, typeId, count, quality, gems, craftName),
    };
  }

  private handleGameAsyncPacket(opcode: number, payload: Uint8Array): void {
    // Switch Web/PWA ps_game RX stream between continuous AES-CTR and 4096B length-XOR.
    // TX (gameEnc) always remains continuous AES-128-CTR as required by ps_game (0x0104, 0x0201, 0x0501, etc.).
    if (!this.nativeGameManaged && opcode === OP_GAME_XOR_KEY_1) {
      if (payload.length >= 16) {
        this.gameXorDec = new ShaiyaXorCipher(payload.subarray(0, 16));
      }
      if (this.gameXorDec && (this.gameCryptoMode === 2 || payload.length >= 16)) {
        this.gameRxUseXor = true;
        this.gameDec = this.gameXorDec;
        logNet('CRYPTO:game', 'RX switched to 4096B XOR on 0x010B (TX remains AES-CTR)');
      }
      return;
    }

    if (!this.nativeGameManaged && opcode === OP_CHAR_RETURN_SELECT) {
      if (payload.length === 16 && this.worldPhase !== 'in_world' && this.worldPhase !== 'returning_to_select') {
        this.gameXorDec = new ShaiyaXorCipher(payload.subarray(0, 16));
        this.gameRxUseXor = true;
        this.gameDec = this.gameXorDec;
        logNet('CRYPTO:game', 'RX switched to 4096B XOR on 0x0107(16B seed)');
        return;
      }
      this.gameRxUseXor = false;
      if (this.gameAesDec) {
        this.gameDec = this.gameAesDec;
      }
      logNet('CRYPTO:game', 'RX returned to continuous AES-CTR on 0x0107');
    }

    const r = new PacketReader(payload);
    if (opcode === OP_ACCOUNT_FACTION && r.remaining >= 1) {
      const country = r.u8();
      const f: FactionId | null = country === 0 ? 'luz' : country === 1 ? 'furia' : null;
      this.factionState = f;
      if (this.session) this.session.faction = f;
      if (f) {
        logNet('GAME', `Faction synced from 0x0109: ${f} (country=${country})`);
        this.events.onFactionSync?.(f);
      }
      return;
    }

    if (opcode === OP_CHAR_LIST) {
      const parsed = this.parseCharacterListPayload(payload);
      for (const ch of parsed) {
        logNet('GAME', `Char synced 0x0101: slot=${ch.slot} id=${ch.serverCharId} name=${ch.name} lv=${ch.level}`);
        this.upsertServerCharacter(ch);
      }
      return;
    }

    // 0x0105 Character Details: statPts@0, skillPts@2, maxHp@4, maxMp@8, maxSp@12, expStart@18, expNext@22, expCur@26, gold@30, x@34, y@38, z@42
    if (opcode === OP_CHAR_DETAILS && r.remaining >= 34) {
      const usableStatPoints = r.u16();
      const usableSkillPoints = r.u16();
      const maxHp = r.u32();
      const maxMp = r.u32();
      const maxSp = r.u32();
      r.skip(2); // @16..17
      const expStart = r.u32();
      const expNext = r.u32();
      const expCur = r.u32();
      const gold = r.u32();
      this.activeExpStart = expStart;
      this.activeExpCur = expCur;
      const maxExp = Math.max(100, expNext > expStart ? expNext - expStart : expNext);
      const relExp = Math.max(0, expCur - expStart);
      this.events.onStatsSync?.({
        usableStatPoints,
        usableSkillPoints,
        maxHp,
        hp: maxHp,
        maxMp,
        mp: maxMp,
        maxSp,
        sp: maxSp,
        exp: relExp,
        maxExp,
        gold,
      });
      if (r.remaining >= 12) {
        const rawX = r.f32();
        const y = r.f32();
        const rawZ = r.f32();
        if (Number.isFinite(rawX) && Number.isFinite(rawZ)) {
          const centered = serverCoordsToCentered(this.activeMapIdNum, rawX, rawZ);
          this.events.onPlayerSpawn?.({ x: centered.x, y, z: centered.z, yaw: 0.4 });
        }
      }
      return;
    }

    // 0x0106 Inventory & Warehouse Items (34B stride)
    if (opcode === OP_CHAR_INVENTORY && payload.length >= 34) {
      if (payload.length % 34 === 1) r.skip(1);
      const count = Math.floor(r.remaining / 34);
      const invItems: InventoryItem[] = [];
      const whItems: InventoryItem[] = [];
      for (let i = 0; i < count; i++) {
        const parsed = this.parse34BEntry(r, false);
        if (!parsed.item) continue;
        if (parsed.bag === 100) whItems.push(parsed.item);
        else invItems.push(parsed.item);
      }
      if (invItems.length > 0) this.events.onInventorySync?.(invItems, false);
      if (whItems.length > 0) this.events.onWarehouseSync?.(whItems, false);
      return;
    }

    // 0x0204 Item Move RX (src 34B + dst 34B + optional gold@68 u32)
    if (opcode === OP_ITEM_MOVE && payload.length >= 68) {
      const src = this.parse34BEntry(r, true);
      const dst = this.parse34BEntry(r, true);
      const gold = r.remaining >= 4 ? r.u32() : undefined;
      if (typeof gold === 'number') {
        this.events.onStatsSync?.({ gold });
      }
      this.events.onItemMoveSync?.({
        srcBag: src.bag,
        srcSlot: src.slot,
        dstBag: dst.bag,
        dstSlot: dst.slot,
        srcItem: src.item ?? undefined,
        dstItem: dst.item ?? undefined,
        gold,
      });
      return;
    }

    // 0x0205 Item Gain
    if (opcode === OP_ITEM_GAIN && payload.length >= 13) {
      const bag = r.u8();
      const slot = r.u8();
      const type = r.u8();
      const typeId = r.u8();
      const quality = r.u16();
      const gems = [r.u8(), r.u8(), r.u8(), r.u8(), r.u8(), r.u8()];
      const count = r.u8();
      const craftName = r.remaining >= 21 ? r.fixedString(21).trim() : '';
      if (type > 0 && typeId > 0) {
        const item = parseServerItemToInventory(bag, slot, type, typeId, count, quality, gems, craftName);
        this.events.onItemGain?.(item);
      }
      return;
    }

    // 0x020B Map Teleport
    if (opcode === OP_MAP_TELEPORT && payload.length >= 13) {
      let mapId = 1;
      let x = 0;
      let y = 0;
      let z = 0;
      if (payload.length === 13) {
        mapId = r.u8();
        x = r.f32();
        y = r.f32();
        z = r.f32();
      } else if (payload.length === 14) {
        mapId = r.u16();
        x = r.f32();
        y = r.f32();
        z = r.f32();
      } else if (payload.length >= 18) {
        r.skip(payload.length - 14);
        mapId = r.u16();
        x = r.f32();
        y = r.f32();
        z = r.f32();
      }
      if (Number.isFinite(x) && Number.isFinite(z)) {
        const mapChanged = mapId !== this.activeMapIdNum;
        this.activeMapIdNum = mapId;
        if (mapChanged) {
          this.clearRemotePlayers();
          this.zoneEntered = false;
          window.setTimeout(() => {
            if (this.isOnline && this.worldPhase === 'in_world') {
              this.sendZoneEnter();
            }
          }, 1200);
        }
        const centered = serverCoordsToCentered(mapId, x, z);
        this.events.onMapChange?.({ mapId, x: centered.x, y, z: centered.z });
      }
      return;
    }

    // 0x0201 Zone Enter: server announces nearby player {id u32, flag u8, dir u16, x f32, y f32, z f32}
    if (opcode === OP_ZONE_ENTER && payload.length >= 19) {
      const id = r.u32();
      r.u8();
      const dir = r.u16();
      const rawX = r.f32();
      const y = r.f32();
      const rawZ = r.f32();
      if (Number.isFinite(rawX) && Number.isFinite(rawZ) && Math.abs(rawX) < 5000 && Math.abs(rawZ) < 5000) {
        const centered = serverCoordsToCentered(this.activeMapIdNum, rawX, rawZ);
        const yaw = (dir / 500) * Math.PI * 2;
        if (id === this.activeCharIdNum) {
          this.events.onPlayerSpawn?.({ x: centered.x, y, z: centered.z, yaw });
        } else {
          this.upsertRemotePosition(id, centered.x, y, centered.z, yaw, 'IDLE');
          this.requestPlayerShape(id);
        }
      }
      return;
    }

    // 0x0202 Zone Leave: {id u32}
    if (opcode === OP_ZONE_LEAVE && payload.length >= 4) {
      const goneId = r.u32();
      if (goneId !== this.activeCharIdNum) {
        this.shapeAsked.delete(goneId);
        if (this.remotePlayers.delete(goneId)) {
          this.emitRemotePlayers();
        }
      }
      return;
    }

    // 0x0303 TP_USER_GETSHAPE: full remote player appearance + equipment slots (or short 12B fallback)
    if (opcode === OP_PLAYER_SPAWN) {
      if (payload.length >= 20) {
        const id = r.u32();
        if (id === this.activeCharIdNum) return;
        const family = payload[7] ?? 0;
        const job = payload[11] ?? 0;
        const sex = payload[12] ?? 0;
        const opt = serverTupleToOption(family, job, this.factionState ?? 'luz', sex);
        const wType = payload.length >= 19 + 6 * 3 ? payload[19 + 15] : 0;
        const wId = payload.length >= 19 + 6 * 3 ? payload[19 + 16] : 0;
        const sType = payload.length >= 19 + 7 * 3 ? payload[19 + 18] : 0;
        const sId = payload.length >= 19 + 7 * 3 ? payload[19 + 19] : 0;
        const armorBodyType = payload.length >= 19 + 2 * 3 ? payload[19 + 3] : 0;
        const armorBodyId = payload.length >= 19 + 2 * 3 ? payload[19 + 4] : 0;
        const mountType = payload.length >= 19 + 14 * 3 ? payload[19 + 39] : 0;
        const mountIdRaw = payload.length >= 19 + 14 * 3 ? payload[19 + 40] : 0;
        const wingType = payload.length >= 19 + 17 * 3 ? payload[19 + 48] : 0;
        const wingIdRaw = payload.length >= 19 + 17 * 3 ? payload[19 + 49] : 0;
        const name = this.extractShapeName(payload) || `#${id}`;

        const wMeta = wType > 0 && wId > 0 ? resolveShaiyaItemMeta(wType, wId) : null;
        const sMeta = sType > 0 && sId > 0 ? resolveShaiyaItemMeta(sType, sId) : null;
        const existing = this.remotePlayers.get(id);
        const armorTier: ArmorTier =
          armorBodyId >= 24 ? '20' : armorBodyId >= 12 ? '10' : existing?.armorTier ?? '1';
        void armorBodyType;

        const nextRemote: PlayerNetState = {
          id: `srv-${id}`,
          name,
          faction: opt.faction,
          className: opt.className,
          level: existing?.level ?? 15,
          prefix: opt.resolvedPrefix,
          mapId: this.activeMapIdNum,
          x: existing?.x ?? 0,
          y: existing?.y ?? 0,
          z: existing?.z ?? 0,
          yaw: existing?.yaw ?? 0,
          anim: existing?.anim ?? 'IDLE',
          hp: existing?.hp ?? 1800,
          maxHp: existing?.maxHp ?? 1800,
          atkPower: existing?.atkPower ?? 160,
          defPower: existing?.defPower ?? 120,
          weaponUrl: wMeta?.name ? opt.weaponUrl : opt.weaponUrl,
          weaponClass: opt.weaponClass,
          shieldUrl: sMeta ? opt.shieldUrl : existing?.shieldUrl ?? opt.shieldUrl,
          armorTier,
          helmetEnabled: payload.length >= 21 ? payload[19] !== 0 : existing?.helmetEnabled ?? false,
          costumeId: existing?.costumeId ?? null,
          wingsId: wingType === 121 && wingIdRaw > 0 ? (existing?.wingsId ?? 'wings_angel') : existing?.wingsId ?? null,
          mountId: mountType === 42 && mountIdRaw > 0 ? (existing?.mountId ?? 'mount_horse') : existing?.mountId ?? null,
          mounted: mountType === 42 && mountIdRaw > 0 ? true : existing?.mounted ?? false,
          dead: existing?.dead ?? false,
        };
        this.remotePlayers.set(id, nextRemote);
        this.emitRemotePlayers();
        return;
      }
      if (r.remaining >= 12) {
        const rawX = r.f32();
        const y = r.f32();
        const rawZ = r.f32();
        const yaw = r.remaining >= 4 ? r.f32() : 0.4;
        if (Number.isFinite(rawX) && Number.isFinite(rawZ)) {
          const centered = serverCoordsToCentered(this.activeMapIdNum, rawX, rawZ);
          this.events.onPlayerSpawn?.({ x: centered.x, y, z: centered.z, yaw });
        }
      }
      return;
    }

    // 0x0501 Incoming remote player movement {id u32, motion u8, dir u16, x f32, y f32, z f32}
    if (opcode === OP_PLAYER_MOVE && payload.length >= 19) {
      const id = r.u32();
      if (id === this.activeCharIdNum) return;
      const motion = r.u8();
      const dir = r.u16();
      const rawX = r.f32();
      const y = r.f32();
      const rawZ = r.f32();
      if (Number.isFinite(rawX) && Number.isFinite(rawZ) && Math.abs(rawX) < 5000 && Math.abs(rawZ) < 5000) {
        const centered = serverCoordsToCentered(this.activeMapIdNum, rawX, rawZ);
        const yaw = (dir / 500) * Math.PI * 2;
        const anim: PlayerNetState['anim'] = motion === 0 ? 'IDLE' : 'RUN_';
        this.upsertRemotePosition(id, centered.x, y, centered.z, yaw, anim);
        if (!this.shapeAsked.has(id)) {
          this.requestPlayerShape(id);
        }
      }
      return;
    }

    // 0x0207 EXP gained {exp u32, bonus u32}
    if (opcode === OP_EXP_GAIN && payload.length >= 4) {
      const expGain = r.u32();
      const bonus = r.remaining >= 4 ? r.u32() : 0;
      if (this.activeExpCur >= 0) {
        this.activeExpCur += expGain + bonus;
        this.events.onStatsSync?.({ exp: Math.max(0, this.activeExpCur - this.activeExpStart) });
      }
      this.events.onExpGain?.(expGain, bonus);
      return;
    }

    // 0x0508 Level Up {id u32, level u16, statPts u16, skillPts u16, [expStart u32, expNext u32]}
    if (opcode === OP_CHAR_LEVEL_UP && payload.length >= 10) {
      const charId = r.u32();
      const level = r.u16();
      const usableStatPoints = r.u16();
      const usableSkillPoints = r.u16();
      if (charId === this.activeCharIdNum) {
        const patch: ShaiyaStatsSyncPatch = { level, usableStatPoints, usableSkillPoints };
        if (r.remaining >= 8) {
          const expStart = r.u32();
          const expNext = r.u32();
          this.activeExpStart = expStart;
          this.activeExpCur = Math.max(this.activeExpCur, expStart);
          patch.exp = Math.max(0, this.activeExpCur - expStart);
          patch.maxExp = Math.max(100, expNext > expStart ? expNext - expStart : expNext);
        }
        this.events.onStatsSync?.(patch);
        this.events.onLevelUp?.(level, usableStatPoints, usableSkillPoints);
      } else {
        const existing = this.remotePlayers.get(charId);
        if (existing) {
          this.remotePlayers.set(charId, { ...existing, level });
          this.emitRemotePlayers();
        }
      }
      return;
    }

    // 0x0208 Stat allocation ack {str, dex, rec, int, wis, luc : u16}
    if (opcode === OP_STAT_ALLOCATE && payload.length >= 12) {
      const sum = r.u16() + r.u16() + r.u16() + r.u16() + r.u16() + r.u16();
      if (sum === 0) {
        this.events.onChat?.('sistema', 'El servidor rechazó la asignación de puntos de estadística.');
      }
      return;
    }

    // 0x0521 Max HP/MP/SP init
    if (opcode === OP_MAX_STATS_INIT && payload.length >= 12) {
      const maxHp = r.u32();
      const maxMp = r.u32();
      const maxSp = r.u32();
      this.events.onStatsSync?.({ maxHp, maxMp, maxSp });
      return;
    }

    // 0x050B Single max stat update {id u32, type u8, val u32}
    if (opcode === OP_MAX_STAT_UPDATE && payload.length >= 9) {
      const charId = r.u32();
      const kind = r.u8();
      const val = r.u32();
      if (charId === this.activeCharIdNum) {
        if (kind === 0) this.events.onStatsSync?.({ maxHp: val });
        else if (kind === 1) this.events.onStatsSync?.({ maxMp: val });
        else if (kind === 2) this.events.onStatsSync?.({ maxSp: val });
      }
      return;
    }

    // 0x0526 TP_USER_STATUS (12 x u32 = 48B)
    if (opcode === OP_PLAYER_STATS && payload.length >= 48) {
      const str = r.u32();
      const rec = r.u32();
      const int = r.u32();
      const wis = r.u32();
      const dex = r.u32();
      const luc = r.u32();
      const atkMin = r.u32();
      const atkMax = r.u32();
      const magicMin = r.u32();
      const magicMax = r.u32();
      const def = r.u32();
      const resist = r.u32();
      this.events.onStatsSync?.({
        str,
        rec,
        int,
        wis,
        dex,
        luc,
        atkMin,
        atkMax,
        magicMin,
        magicMax,
        def,
        resist,
      });
      return;
    }

    if (opcode === OP_PLAYER_STATS && r.remaining >= 12) {
      const hp = r.u32();
      const mp = r.u32();
      const sp = r.u32();
      this.events.onStatsSync?.({ hp, mp, sp });
      return;
    }

    // Damage RX: 0x0503 / 0x0605
    if (opcode === OP_PLAYER_ATTACK && payload.length >= 15) {
      const atkType = r.u8();
      const attackerId = r.u32();
      const targetId = r.u32();
      const dmgHp = r.u16();
      const dmgSp = r.u16();
      const dmgMp = r.u16();
      void atkType;
      if (targetId === this.activeCharIdNum && attackerId !== this.activeCharIdNum) {
        this.events.onPlayerDamage?.(dmgHp, dmgMp, dmgSp);
      }
      return;
    }

    if (opcode === OP_SKILL_DAMAGE && payload.length >= 15) {
      const isPlayerOrType = r.u8();
      const skillId = r.u16();
      const attackerId = r.u32();
      const targetId = r.u32();
      const dmgHp = r.u16();
      const dmgSp = r.remaining >= 2 ? r.u16() : 0;
      const dmgMp = r.remaining >= 2 ? r.u16() : 0;
      void isPlayerOrType; void skillId;
      if (targetId === this.activeCharIdNum && attackerId !== this.activeCharIdNum) {
        this.events.onPlayerDamage?.(dmgHp, dmgMp, dmgSp);
      }
      return;
    }

    // 0x0504 Player Death
    if (opcode === OP_PLAYER_DEATH) {
      const deadObjId = r.remaining >= 4 ? r.u32() : this.activeCharIdNum;
      const killerId = r.remaining >= 4 ? r.u32() : undefined;
      if (deadObjId === this.activeCharIdNum || deadObjId === 0) {
        this.events.onPlayerDeath?.(killerId);
      }
      return;
    }

    // 0x0505 Current HP/MP/SP (12B) or Player Revive (charId + 3D coords)
    if (opcode === OP_PLAYER_REVIVE && payload.length >= 4) {
      if (payload.length === 12) {
        const hp = r.u32();
        const mp = r.u32();
        const sp = r.u32();
        this.events.onStatsSync?.({ hp, mp, sp });
        return;
      }
      const charId = r.u32();
      if (charId === this.activeCharIdNum) {
        let pos: { x: number; y: number; z: number } | undefined;
        if (r.remaining >= 12) {
          const rawX = r.f32();
          const y = r.f32();
          const rawZ = r.f32();
          if (
            Number.isFinite(rawX) &&
            Number.isFinite(y) &&
            Number.isFinite(rawZ) &&
            Math.abs(rawX) > 0.01 &&
            Math.abs(rawX) < 5000 &&
            Math.abs(rawZ) > 0.01 &&
            Math.abs(rawZ) < 5000
          ) {
            pos = {
              ...serverCoordsToCentered(this.activeMapIdNum, rawX, rawZ),
              y,
            };
          }
        }
        this.events.onPlayerRevive?.(pos);
      }
      return;
    }

    // 0x2605 Mall Points update
    if (opcode === OP_MALL_POINTS && payload.length >= 4) {
      const pts = r.u32();
      this.events.onMallPointsSync?.(pts);
      return;
    }

    // 0x2601 Item Mall List
    if (opcode === OP_MALL_LIST && payload.length >= 5) {
      const points = r.u32();
      const count = r.u8();
      const products: ServerMallProductInfo[] = [];
      const seenCodes = new Set<string>();
      // Parse standard TY* product codes cleanly from payload buffer even across EP5/EP6 struct variants
      const ascii = new TextDecoder('latin1').decode(payload.subarray(5));
      const codeMatches = ascii.matchAll(/([A-Z0-9]{2,6}_[A-Z0-9_]{2,14})/g);
      for (const m of codeMatches) {
        const code = m[1];
        if (seenCodes.has(code)) continue;
        seenCodes.add(code);
        const cat = SERVER_PRODUCTS_BY_CODE[code];
        if (cat) {
          products.push({
            code: cat.code,
            name: cat.name,
            price: cat.price,
            tab: cat.tab,
            reqLevel: cat.reqLevel,
            bundleItems: cat.bundleItems,
          });
        } else {
          products.push({
            code,
            name: code,
            price: 0,
            tab: 'Popular',
            reqLevel: 1,
            bundleItems: [],
          });
        }
        if (products.length >= count && count > 0) break;
      }
      this.events.onMallPointsSync?.(points);
      this.events.onMallCatalogSync?.(points, products);
      return;
    }

    // 0x2606 Itemmail / Gift Box stored items
    if (opcode === OP_ITEMMAIL_LIST && payload.length >= 1) {
      const count = r.u8();
      const stride = count > 0 && r.remaining >= count * 5 ? 5 : 4;
      const entries: ItemMailEntry[] = [];
      for (let i = 0; i < count && r.remaining >= 4; i++) {
        const slot = r.u8();
        const type = r.u8();
        const typeId = r.u8();
        const itemCount = r.u8();
        if (stride > 4 && r.remaining >= 1) r.skip(stride - 4);
        if (type === 0 && typeId === 0) continue;
        const meta = resolveShaiyaItemMeta(type, typeId);
        entries.push({
          slot,
          type,
          typeId,
          itemId: meta.id,
          count: Math.max(1, itemCount || 1),
          name: meta.name,
          spriteSheet: meta.sheet,
          spriteCell: meta.cell,
          accent: type === 30 ? '#38bdf8' : type === 95 ? '#f59e0b' : '#eab308',
        });
      }
      this.events.onItemMailSync?.(entries);
      return;
    }

    // 0x2607 Take Itemmail RX
    if (opcode === OP_ITEMMAIL_TAKE && payload.length >= 3) {
      const slot = r.u8();
      const bag = r.u8();
      const bagSlot = r.u8();
      this.events.onItemMailTaken?.(slot, bag, bagSlot);
      return;
    }

    if (
      opcode === OP_CHAT_NORMAL ||
      opcode === OP_CHAT_WHISPER ||
      opcode === OP_CHAT_PARTY ||
      opcode === OP_CHAT_PARTY_ALT ||
      opcode === OP_CHAT_GUILD ||
      opcode === OP_CHAT_SYSTEM ||
      opcode === OP_CHAT_ZONE ||
      opcode === OP_CHAT_ALLIANCE
    ) {
      if (r.remaining >= 2) {
        let sender = '';
        let msg = '';
        if (opcode === OP_CHAT_SYSTEM) {
          r.skip(Math.min(4, r.remaining));
          msg = r.cString(220);
          if (msg) this.events.onChat?.('sistema', msg);
        } else {
          sender = r.cString(24);
          if (r.remaining >= 2) {
            const len = r.u8();
            msg = len > 0 && len <= r.remaining ? r.fixedString(len) : r.cString(220);
          }
          if (msg) {
            const ch =
              opcode === OP_CHAT_PARTY || opcode === OP_CHAT_PARTY_ALT || opcode === OP_CHAT_ALLIANCE
                ? 'grupo'
                : opcode === OP_CHAT_GUILD
                  ? 'gremio'
                  : opcode === OP_CHAT_ZONE
                    ? 'sistema'
                    : 'normal';
            this.events.onChat?.(ch, msg, sender || undefined);
          }
        }
      }
    }
  }

  private clearRemotePlayers(): void {
    this.shapeAsked.clear();
    if (this.remotePlayers.size > 0) {
      this.remotePlayers.clear();
      this.emitRemotePlayers();
    }
  }

  private emitRemotePlayers(): void {
    this.events.onRemotePlayersSync?.([...this.remotePlayers.values()]);
  }

  private upsertRemotePosition(
    id: number,
    x: number,
    y: number,
    z: number,
    yaw: number,
    anim: PlayerNetState['anim']
  ): void {
    const existing = this.remotePlayers.get(id);
    if (existing) {
      this.remotePlayers.set(id, {
        ...existing,
        mapId: this.activeMapIdNum,
        x,
        y,
        z,
        yaw,
        anim,
      });
    } else {
      const defaultOpt = RACE_CLASS_OPTIONS.find((o) => o.faction === (this.factionState ?? 'luz')) ?? RACE_CLASS_OPTIONS[0];
      this.remotePlayers.set(id, {
        id: `srv-${id}`,
        name: `#${id}`,
        faction: defaultOpt.faction,
        className: defaultOpt.className,
        level: 15,
        prefix: defaultOpt.prefix,
        mapId: this.activeMapIdNum,
        x,
        y,
        z,
        yaw,
        anim,
        hp: 1500,
        maxHp: 1500,
        atkPower: 140,
        defPower: 110,
        weaponUrl: defaultOpt.weaponUrl,
        weaponClass: defaultOpt.weaponClass,
        shieldUrl: defaultOpt.shieldUrl,
        armorTier: defaultOpt.armorTier,
        helmetEnabled: false,
        dead: false,
      });
    }
    this.emitRemotePlayers();
  }

  private requestPlayerShape(id: number): void {
    if (!this.isOnline || id <= 0 || id === this.activeCharIdNum || this.shapeAsked.has(id)) return;
    this.shapeAsked.add(id);
    const payload = new PacketWriter().u32(id).toUint8Array();
    void this.sendPacket('game', OP_PLAYER_SPAWN, payload, true).catch(() => {});
  }

  private extractShapeName(payload: Uint8Array): string {
    const start = Math.min(payload.length, 70);
    for (let i = start; i < payload.length; i++) {
      let j = i;
      while (j < payload.length && payload[j] >= 32 && payload[j] <= 254 && payload[j] !== 0) {
        j++;
      }
      if (j - i >= 2 && j - i <= 21) {
        const candidate = new TextDecoder('latin1').decode(payload.subarray(i, j)).trim();
        if (candidate.length >= 2) return candidate;
      }
      i = j;
    }
    return '';
  }

  sendZoneEnter(): void {
    if (!this.isOnline || this.zoneEntered) return;
    this.zoneEntered = true;
    void this.sendPacket('game', OP_ZONE_ENTER, new Uint8Array(0), true).catch(() => {});
    logNet('GAME', 'Sent 0x0201 zone enter to ps_game');
  }

  private parseCharacterListPayload(payload: Uint8Array): SavedCharacter[] {
    const r = new PacketReader(payload);
    if (r.remaining < 10) return [];
    const factionFallback: FactionId = this.factionState ?? 'luz';
    const results: SavedCharacter[] = [];

    const parseSlotEntry = (reader: PacketReader): SavedCharacter | null => {
      if (reader.remaining < 24) return null;
      const slot = reader.u8();
      const charId = reader.u32();
      const regDate = reader.u32();
      void regDate;
      if (charId === 0) return null;

      const level = reader.u16() || 1;
      const family = reader.u8();
      const grow = reader.u8();
      const hair = reader.u8();
      const face = reader.u8();
      const size = reader.u8();
      const job = reader.u8();
      const sex = reader.u8();
      const map = reader.u16();
      void hair; void face; void size;

      if (reader.remaining >= 18 + 21) {
        reader.skip(18);
      }

      const tail = reader.slice(reader.remaining);
      let charName = '';
      const candidateOffsets = [34, 16, 17, 24, Math.max(0, tail.length - 21)];
      for (const off of candidateOffsets) {
        if (off >= 0 && off + 2 <= tail.length) {
          const slice = tail.subarray(off, Math.min(tail.length, off + 21));
          const zeroIdx = slice.indexOf(0);
          const trimmed = zeroIdx >= 0 ? slice.subarray(0, zeroIdx) : slice;
          if (trimmed.length >= 2 && trimmed.every((b) => b >= 32 && b <= 126)) {
            charName = new TextDecoder().decode(trimmed).trim();
            if (charName.length >= 2) break;
          }
        }
      }

      if (!charName) {
        for (let off = Math.max(0, tail.length - 25); off < tail.length; off++) {
          const b = tail[off];
          if (b >= 33 && b <= 126) {
            let end = off;
            while (end < tail.length && tail[end] >= 32 && tail[end] <= 126) end++;
            const cand = new TextDecoder().decode(tail.subarray(off, end)).trim();
            if (cand.length >= 2 && cand.length <= 20) {
              charName = cand;
              break;
            }
            off = end;
          }
        }
      }
      if (!charName) charName = `Pj_${charId}`;

      const opt = serverTupleToOption(family, job, factionFallback, sex);
      const modeNames = ['FÁCIL', 'NORMAL', 'DIFÍCIL', 'MAXIMO'];
      return {
        id: `srv-${charId}`,
        slot,
        serverCharId: charId,
        name: charName,
        faction: opt.faction,
        raceLabel: opt.resolvedRaceLabel,
        className: opt.className,
        mode: modeNames[grow] ?? 'MAXIMO',
        level,
        sex: opt.resolvedSex,
        prefix: opt.resolvedPrefix,
        weaponUrl: opt.weaponUrl,
        weaponClass: opt.weaponClass,
        shieldUrl: opt.shieldUrl,
        armorTier: opt.armorTier,
        helmetEnabled: false,
        mapId: map,
        optionId: opt.id,
      };
    };

    const parsed = parseSlotEntry(r);
    if (parsed) results.push(parsed);
    return results;
  }

  async connectAndLogin(
    username: string,
    password: string,
    endpointOverride?: ShaiyaEndpointConfig
  ): Promise<ShaiyaLoginSession> {
    this.endpoint = endpointOverride ?? loadShaiyaEndpoint();
    this.lastCredentials = { username, password, endpoint: { ...this.endpoint } };
    this.loginEnc = null;
    this.loginDec = null;
    this.loginAesKey = null;
    this.loginAesIv = null;
    this.gameEnc = null;
    this.gameAesDec = null;
    this.gameXorDec = null;
    this.gameDec = null;
    this.gameCryptoMode = 0;
    this.gameRxUseXor = false;
    this.nativeGameManaged = false;
    this.isOnline = false;
    this.worldPhase = 'disconnected';
    this.stopHeartbeat();
    this.factionState = null;
    this.charListBuffer = [];

    logNet('LOGIN', `Iniciando conexión a ${this.endpoint.host}:${this.endpoint.loginPort} (game:${this.endpoint.gamePort}) usuario=${username}`);
    await this.transport.disconnect();

    const native = this.transport.getNativePlugin();
    if (native) {
      await this.transport.ensureNativeListeners();
      await this.transport.connect('login', this.endpoint.host, this.endpoint.loginPort, 5500, true);

      const hs = await native.doHandshake({ channel: 'login' });
      const loginRes = await native.doLogin({ channel: 'login', username, password });
      if (loginRes.status !== 0) {
        await this.transport.disconnect('login');
        throw new Error(mapLoginStatusMessage(loginRes.status));
      }

      const selRes = await native.doServerSelect({
        channel: 'login',
        serverId: 1,
        clientVersion: 0,
      });
      if (selRes.status !== 0 && selRes.status !== undefined) {
        logNet('SRV', `0xA202 status=${selRes.status}, intentando gamePort configurado`);
      }

      const resolvedGameHost = resolveCandidateGameHost(this.endpoint.host, selRes.gameIp);
      const resolvedGamePort =
        selRes.gamePort && selRes.gamePort >= 30000 && selRes.gamePort <= 32000
          ? selRes.gamePort
          : this.endpoint.gamePort;

      const gameHs = await native.doGameHandshake({
        channel: 'game',
        host: resolvedGameHost,
        port: resolvedGamePort,
        billingId: loginRes.billingId,
        sessionKey: loginRes.sessionKey,
        key: hs.key,
        iv: hs.iv,
      });
      await this.transport.disconnect('login');

      if (gameHs.status !== 0) {
        await this.transport.disconnect('game');
        throw new Error(`El servidor de juego rechazó la sesión (código ${gameHs.status}).`);
      }

      this.nativeGameManaged = true;
      this.gameCryptoMode = gameHs.encMode ?? 0;
      await native.setGameCrypto({
        channel: 'game',
        key: hs.key,
        iv: hs.iv,
        cryptoMode: 'aes',
        seed: gameHs.seed || undefined,
      });

      await new Promise((r) => window.setTimeout(r, 650));

      const identityBytes = base64ToBytes(loginRes.sessionKey);
      this.isOnline = true;
      this.worldPhase = 'char_select';
      this.startHeartbeat();
      this.session = {
        userUid: loginRes.billingId,
        username,
        privilege: loginRes.privilege,
        identity: identityBytes,
        faction: this.factionState,
        characters: [...this.charListBuffer],
        serverHost: resolvedGameHost,
        gamePort: resolvedGamePort,
      };
      return this.session;
    }

    // Web / PWA WS bridge path
    const handshakePromise = this.waitForPacket('login', [OP_LOGIN_HANDSHAKE], 6500);
    try {
      await this.transport.connect('login', this.endpoint.host, this.endpoint.loginPort, 5500, false);
    } catch (err) {
      this.handleChannelClose('login', err instanceof Error ? err.message : undefined);
      throw err;
    }

    const hsPkt = await handshakePromise;
    const hr = new PacketReader(hsPkt.payload);
    const encMode = hr.u8();
    void encMode;
    const expLen = hr.u8() || 64;
    const modLen = hr.u8() || 128;
    const isFixedFieldLayout = hr.remaining >= 192;
    const expRaw = isFixedFieldLayout ? hr.slice(64) : hr.slice(expLen);
    const modRaw = isFixedFieldLayout ? hr.slice(128) : hr.slice(modLen);
    const expLE = expRaw.subarray(0, Math.min(expLen, expRaw.length));
    const modLE = modRaw.subarray(0, Math.min(modLen, modRaw.length));

    if (modLE.length >= 64 && expLE.length >= 1) {
      const randSeed = randomBytes(modLE.length);
      randSeed[modLE.length - 1] &= 0x3f;
      const encryptedSeed = rsaEncryptRawLE(randSeed, expLE, modLE);

      const hsResp = new PacketWriter()
        .u8(encryptedSeed.length)
        .bytes(encryptedSeed)
        .toUint8Array();

      await this.sendPacket('login', OP_LOGIN_HANDSHAKE, hsResp, false);

      const digest = hmacSha256(randSeed, modLE);
      const aesKey = digest.subarray(0, 16);
      const aesIv = digest.subarray(16, 32);
      this.loginAesKey = new Uint8Array(aesKey);
      this.loginAesIv = new Uint8Array(aesIv);
      this.loginEnc = new Aes128CtrStream(aesKey, aesIv);
      this.loginDec = new Aes128CtrStream(aesKey, aesIv);
    }

    const authPayload = new PacketWriter()
      .fixedString(username, 32)
      .fixedString(password, 19)
      .toUint8Array();

    const authPromise = this.waitForPacket('login', [OP_LOGIN_AUTH], 5500);
    await this.sendPacket('login', OP_LOGIN_AUTH, authPayload, Boolean(this.loginEnc));
    const authResp = await authPromise;
    const ar = new PacketReader(authResp.payload);
    const status = ar.u8();
    if (status !== 0) {
      await this.transport.disconnect('login');
      throw new Error(mapLoginStatusMessage(status));
    }

    const userUid = ar.u32();
    const privilege = ar.u8();
    const identity = ar.slice(16);

    let serverId = 1;
    let resolvedGameHost = this.endpoint.host;
    let resolvedGamePort = this.endpoint.gamePort;

    try {
      const srvList = await this.waitForPacket('login', [OP_SERVER_LIST], 1800);
      const sr = new PacketReader(srvList.payload);
      const count = sr.u8();
      if (count > 0 && sr.remaining >= 4) {
        serverId = sr.u8();
      }
    } catch {
      // Optional server list
    }

    try {
      const selReq = new PacketWriter().u8(serverId).u32(0).toUint8Array();
      const selPromise = this.waitForPacket('login', [OP_SERVER_SELECT], 3000);
      await this.sendPacket('login', OP_SERVER_SELECT, selReq, Boolean(this.loginEnc));
      const selResp = await selPromise;
      const sr = new PacketReader(selResp.payload);
      const selStatus = sr.u8();
      if (selStatus === 0 && sr.remaining >= 4) {
        const ip0 = sr.u8();
        const ip1 = sr.u8();
        const ip2 = sr.u8();
        const ip3 = sr.u8();
        const candidateIp = `${ip0}.${ip1}.${ip2}.${ip3}`;
        resolvedGameHost = resolveCandidateGameHost(this.endpoint.host, candidateIp);
        if (sr.remaining === 2) {
          const maybePort = sr.u16();
          if (maybePort >= 30000 && maybePort <= 32000) {
            resolvedGamePort = maybePort;
          }
        }
      }
    } catch {
      // Fallback to configured gamePort
    }

    await this.transport.connect('game', resolvedGameHost, resolvedGamePort, 5500, false);

    const gameHsPayload = new PacketWriter()
      .u32(userUid)
      .bytes(identity.length === 16 ? identity : new Uint8Array(16))
      .toUint8Array();

    const gameHsPromise = this.waitForPacket('game', [OP_GAME_HANDSHAKE], 5500);
    await this.sendPacket('game', OP_GAME_HANDSHAKE, gameHsPayload, false);
    const gameHsResp = await gameHsPromise;
    await this.transport.disconnect('login');

    const gr = new PacketReader(gameHsResp.payload);
    const gameStatus = gr.u8();
    if (gameStatus !== 0) {
      await this.transport.disconnect('game');
      throw new Error(`El servidor de juego rechazó la sesión (código ${gameStatus}).`);
    }

    const respMode = gr.remaining >= 1 ? gr.u8() : 0;
    const respSeed = gr.remaining >= 16 ? gr.slice(16) : new Uint8Array(0);
    this.gameCryptoMode = respMode;
    this.gameRxUseXor = false;
    if (respMode === 2 && respSeed.length === 16) {
      this.gameXorDec = new ShaiyaXorCipher(respSeed);
    }
    if ((!this.gameEnc || !this.gameAesDec) && this.loginAesKey && this.loginAesIv) {
      const gameIv = sha256(this.loginAesIv).subarray(0, 16);
      if (!this.gameEnc) this.gameEnc = new Aes128CtrStream(this.loginAesKey, gameIv);
      if (!this.gameAesDec) this.gameAesDec = new Aes128CtrStream(this.loginAesKey, gameIv);
    }
    this.gameDec = this.gameAesDec;

    await new Promise((r) => window.setTimeout(r, 650));

    this.isOnline = true;
    this.worldPhase = 'char_select';
    this.startHeartbeat();
    this.session = {
      userUid,
      username,
      privilege,
      identity,
      faction: this.factionState,
      characters: [...this.charListBuffer],
      serverHost: resolvedGameHost,
      gamePort: resolvedGamePort,
    };
    return this.session;
  }

  async selectFaction(faction: FactionId): Promise<void> {
    if (!this.isOnline) {
      throw new Error('No hay conexión activa con el servidor de juego.');
    }
    const country = faction === 'luz' ? 0 : 1;
    const payload = new PacketWriter().u8(country).toUint8Array();
    const waitAck = this.waitForPacket('game', [OP_ACCOUNT_FACTION], 3500).catch(() => null);
    await this.sendPacket('game', OP_ACCOUNT_FACTION, payload, true);
    await waitAck;
    this.factionState = faction;
    if (this.session) this.session.faction = faction;
  }

  private getFreeSlot(preferredSlot?: number): number {
    const used = new Set(
      this.charListBuffer
        .map((c) => c.slot)
        .filter((s): s is number => typeof s === 'number' && s >= 0 && s <= 4)
    );
    if (typeof preferredSlot === 'number' && preferredSlot >= 0 && preferredSlot <= 4 && !used.has(preferredSlot)) {
      return preferredSlot;
    }
    for (let s = 0; s < 5; s++) {
      if (!used.has(s)) return s;
    }
    return 0;
  }

  async createCharacter(
    preferredSlot: number,
    name: string,
    option: RaceClassOption,
    prefixOverride?: CharacterPrefix,
    sexOverride?: 0 | 1
  ): Promise<SavedCharacter> {
    if (!this.isOnline) {
      throw new Error('No hay conexión activa con el servidor de juego.');
    }
    const slot = this.getFreeSlot(preferredSlot);
    const { family, job, sex } = optionToServerTuple(option, prefixOverride, sexOverride);
    const growCandidates = [3, 2, 1];
    let lastCode = -1;

    for (const grow of growCandidates) {
      const payload = new PacketWriter()
        .u8(slot)
        .u8(family)
        .u8(grow)
        .u8(1)
        .u8(1)
        .u8(1)
        .u8(job)
        .u8(sex)
        .fixedString(name, 21)
        .toUint8Array();

      const respPromise = this.waitForPacket('game', [OP_CHAR_CREATE], 4500);
      await this.sendPacket('game', OP_CHAR_CREATE, payload, true);
      const resp = await respPromise;
      const r = new PacketReader(resp.payload);
      const resCode = r.u8();
      lastCode = resCode;

      if (resCode === 0) {
        await new Promise((res) => window.setTimeout(res, 450));
        const synced = this.charListBuffer.find(
          (c) => c.name.toLowerCase() === name.toLowerCase() || c.slot === slot
        );
        if (synced) return synced;

        const maybeCharId = r.remaining >= 4 ? r.u32() : 0;
        if (!maybeCharId) {
          throw new Error('El servidor creó el personaje pero aún no envió su CharID (0x0101).');
        }
        const modeNames = ['FÁCIL', 'NORMAL', 'DIFÍCIL', 'MAXIMO'];
        const resolvedSex = (sex === 1 ? 1 : 0) as 0 | 1;
        const created: SavedCharacter = {
          id: `srv-${maybeCharId}`,
          slot,
          serverCharId: maybeCharId,
          name,
          faction: option.faction,
          raceLabel: resolveRaceLabelForSex(option.family, resolvedSex),
          className: option.className,
          mode: modeNames[grow] ?? 'MAXIMO',
          level: 1,
          sex: resolvedSex,
          prefix: resolvePrefixForOption(option, resolvedSex),
          weaponUrl: option.weaponUrl,
          weaponClass: option.weaponClass,
          shieldUrl: option.shieldUrl,
          armorTier: option.armorTier,
          helmetEnabled: false,
          optionId: option.id,
        };
        this.upsertServerCharacter(created);
        return created;
      }

      if (resCode === 1) {
        throw new Error('Ese nombre de personaje ya existe en el servidor.');
      }
    }

    throw new Error(`El servidor rechazó crear el personaje (código ${lastCode}).`);
  }

  async deleteCharacter(charId: string, serverCharId?: number): Promise<void> {
    if (!this.isOnline) {
      throw new Error('No hay conexión activa con el servidor de juego.');
    }
    const found = this.charListBuffer.find((c) => c.id === charId);
    const numericId = serverCharId ?? found?.serverCharId ?? (Number(charId.replace(/\D+/g, '')) || 0);
    if (!numericId) {
      throw new Error('No se encontró el CharID real del servidor.');
    }
    const payload = new PacketWriter().u32(numericId).toUint8Array();
    const respPromise = this.waitForPacket('game', [OP_CHAR_DELETE], 4500);
    await this.sendPacket('game', OP_CHAR_DELETE, payload, true);
    const resp = await respPromise;
    const status = resp.payload.length > 0 ? resp.payload[0] : 0;
    if (status !== 0) {
      throw new Error(`No se pudo borrar el personaje en el servidor (código ${status}).`);
    }
    this.charListBuffer = this.charListBuffer.filter((c) => c.serverCharId !== numericId && c.id !== charId);
    if (this.session) this.session.characters = [...this.charListBuffer];
    this.events.onCharactersSync?.([...this.charListBuffer]);
  }

  private async reconnectToCharacterSelect(): Promise<void> {
    const creds = this.lastCredentials;
    if (!creds) {
      throw new Error('No hay conexión activa con el servidor de juego.');
    }
    this.suppressDisconnectNotice = true;
    try {
      await this.connectAndLogin(creds.username, creds.password, creds.endpoint);
    } finally {
      this.suppressDisconnectNotice = false;
    }
  }

  async returnToCharacterSelect(wasDead = false): Promise<void> {
    if (this.returnSelectPromise) {
      return this.returnSelectPromise;
    }
    const task = (async () => {
      if (!this.isOnline) {
        if (this.lastCredentials) {
          await this.reconnectToCharacterSelect();
        }
        return;
      }
      if (this.worldPhase === 'char_select') return;
      this.worldPhase = 'returning_to_select';
      try {
        // Send standard 0x0107 return-to-char-select and wait briefly for ack/char list.
        // If server is dead-locked, in combat, or imposes a 10s logout delay, reconnect cleanly.
        const ackPromise = this.waitForPacket('game', [OP_CHAR_RETURN_SELECT, OP_CHAR_LIST], wasDead ? 1100 : 1800);
        await this.sendPacket('game', OP_CHAR_RETURN_SELECT, new Uint8Array(0), true);
        const ack = await ackPromise;
        if (
          ack.opcode === OP_CHAR_RETURN_SELECT &&
          ack.payload.length >= 1 &&
          ack.payload.length !== 16 &&
          ack.payload[0] !== 0
        ) {
          throw new Error(`0x0107 status=${ack.payload[0]}`);
        }
        this.worldPhase = 'char_select';
        logNet('GAME', 'Returned to character select cleanly via 0x0107');
      } catch {
        if (this.lastCredentials) {
          logNet('GAME', '0x0107 no devolvió al selector a tiempo; reiniciando sesión TCP al selector de personaje');
          await this.reconnectToCharacterSelect();
        }
      }
    })();
    this.returnSelectPromise = task.finally(() => {
      this.returnSelectPromise = null;
    });
    return this.returnSelectPromise;
  }

  async enterWorld(charId: string, serverCharId?: number): Promise<void> {
    if (this.returnSelectPromise) {
      await this.returnSelectPromise;
    }
    if (!this.isOnline || this.worldPhase === 'in_world' || this.worldPhase === 'returning_to_select') {
      if (this.lastCredentials) {
        logNet('GAME', `Refreshing game session before 0x0104 (online=${this.isOnline}, phase=${this.worldPhase})`);
        await this.reconnectToCharacterSelect();
      } else if (!this.isOnline) {
        throw new Error('No hay conexión activa con el servidor de juego.');
      }
    }

    const resolveNumericId = (): number => {
      const found = this.charListBuffer.find((c) => c.id === charId);
      return serverCharId ?? found?.serverCharId ?? (Number(charId.replace(/\D+/g, '')) || 0);
    };

    const sendSelectAndAwait = async (numericId: number) => {
      this.activeCharIdNum = numericId;
      const matchedChar = this.charListBuffer.find((c) => c.serverCharId === numericId);
      this.activeCharName = matchedChar?.name ?? '';
      if (matchedChar?.mapId !== undefined) {
        this.activeMapIdNum = matchedChar.mapId;
      } else if (this.factionState === 'furia') {
        this.activeMapIdNum = 2;
      } else {
        this.activeMapIdNum = 1;
      }
      this.clearRemotePlayers();
      this.zoneEntered = false;
      const payload = new PacketWriter().u32(numericId).toUint8Array();
      const respPromise = this.waitForPacket('game', [OP_CHAR_SELECT, OP_CHAR_DETAILS], 7500);
      await this.sendPacket('game', OP_CHAR_SELECT, payload, true);
      return respPromise;
    };

    let numericId = resolveNumericId();
    if (!numericId) {
      throw new Error('El personaje seleccionado no tiene un CharID válido del servidor.');
    }

    let resp: { opcode: number; payload: Uint8Array };
    try {
      resp = await sendSelectAndAwait(numericId);
    } catch (firstErr) {
      // If 0x0104 timed out (e.g. server still had stale world state after death), reconnect once and retry cleanly
      if (this.lastCredentials) {
        logNet('GAME', 'Timeout en 0x0104; reconectando sesión y reintentando entrada al mundo');
        await this.reconnectToCharacterSelect();
        numericId = resolveNumericId();
        if (!numericId) {
          throw new Error('El personaje seleccionado no tiene un CharID válido del servidor.');
        }
        resp = await sendSelectAndAwait(numericId);
      } else {
        throw firstErr;
      }
    }

    if (resp.opcode === OP_CHAR_SELECT) {
      const status = resp.payload.length > 0 ? resp.payload[0] : 0;
      if (status !== 0) {
        this.worldPhase = 'char_select';
        throw new Error(`El servidor rechazó entrar con este personaje (código ${status}).`);
      }
    }

    this.worldPhase = 'in_world';
    // Enter zone (0x0201) so ps_game registers state 4, broadcasts us, and sends nearby players (0x0201/0x0303/0x0501)
    window.setTimeout(() => {
      if (this.isOnline && this.worldPhase === 'in_world') {
        this.sendZoneEnter();
      }
    }, 350);
    // Request Itemmail on world entry
    window.setTimeout(() => {
      if (this.isOnline) this.requestItemMail().catch(() => {});
    }, 900);
  }

  sendMove(x: number, y: number, z: number, yaw: number, mapId?: number): void {
    if (typeof mapId === 'number') {
      this.activeMapIdNum = mapId;
    }
    if (!this.isOnline || Date.now() < this.moveSuppressedUntil) return;
    const srv = centeredCoordsToServer(this.activeMapIdNum, x, z);
    const dir = Math.round((((yaw % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) * (500 / (Math.PI * 2)));
    const payload = new PacketWriter()
      .u8(1)
      .u16(dir)
      .f32(srv.x)
      .f32(y)
      .f32(srv.z)
      .toUint8Array();
    void this.sendPacket('game', OP_PLAYER_MOVE, payload, true).catch(() => {});
  }

  sendAttackOrSkill(skillId: string, mobId: number | null, isBasic: boolean, sqlSkillId?: number): void {
    if (!this.isOnline) return;
    const targetId = mobId ?? this.activeCharIdNum;
    if (isBasic) {
      const payload = new PacketWriter().u32(targetId).toUint8Array();
      void this.sendPacket('game', OP_PLAYER_ATTACK, payload, true).catch(() => {});
      return;
    }
    // 192 = Town Recall -> use dedicated 0x0556 packet and lock movement 10.5s
    if (sqlSkillId === 192 || skillId === 'portal_ciudad') {
      this.sendTownRecall();
      return;
    }
    const skillNum =
      typeof sqlSkillId === 'number' && sqlSkillId > 0
        ? sqlSkillId
        : skillId.split('').reduce((acc, ch) => (acc * 31 + ch.charCodeAt(0)) & 0xffff, 1);
    const op = mobId != null && mobId > 0 ? OP_PLAYER_SKILL_MOB : OP_PLAYER_SKILL;
    const payload = new PacketWriter()
      .u8(0)
      .u16(skillNum)
      .u32(targetId)
      .toUint8Array();
    void this.sendPacket('game', op, payload, true).catch(() => {});
  }

  sendTownRecall(): void {
    if (!this.isOnline) return;
    this.suppressMoveFor(10500);
    void this.sendPacket('game', OP_TOWN_RECALL, new Uint8Array(0), true).catch(() => {});
  }

  sendPortalUse(portalIdx: number): void {
    if (!this.isOnline) return;
    const payload = new PacketWriter().u8(portalIdx & 0xff).toUint8Array();
    void this.sendPacket('game', OP_PORTAL_USE, payload, true).catch(() => {});
  }

  sendGateKeeperTeleport(npcObjectId: number, origDestIdx: number): void {
    if (!this.isOnline) return;
    const payload = new PacketWriter().u32(npcObjectId).u8(origDestIdx & 0xff).toUint8Array();
    void this.sendPacket('game', OP_GATEKEEPER_TELEPORT, payload, true).catch(() => {});
  }

  sendMoveItem(srcBag: number, srcSlot: number, dstBag: number, dstSlot: number): void {
    if (!this.isOnline) return;
    const payload = new PacketWriter()
      .u8(srcBag)
      .u8(srcSlot)
      .u8(dstBag)
      .u8(dstSlot)
      .toUint8Array();
    void this.sendPacket('game', OP_ITEM_MOVE, payload, true).catch(() => {});
  }

  async depositToWarehouse(
    srcBag: number,
    srcSlot: number,
    candidateDstSlots: number[]
  ): Promise<{ dstSlot: number }> {
    if (!this.isOnline) {
      throw new Error('Sin conexión activa.');
    }
    const slotsToTry = candidateDstSlots.length > 0 ? candidateDstSlots.slice(0, 6) : [0];
    for (const dstSlot of slotsToTry) {
      const payload = new PacketWriter()
        .u8(srcBag)
        .u8(srcSlot)
        .u8(100)
        .u8(dstSlot)
        .toUint8Array();
      const waitP = this.waitForPacket('game', [OP_ITEM_MOVE], 1500).catch(() => null);
      await this.sendPacket('game', OP_ITEM_MOVE, payload, true);
      const resp = await waitP;
      if (resp && resp.payload.length >= 68) {
        return { dstSlot };
      }
    }
    throw new Error('El almacén no confirmó el guardado (ranura ocupada o tiempo agotado).');
  }

  async withdrawFromWarehouse(srcSlot: number, dstBag: number, dstSlot: number): Promise<void> {
    if (!this.isOnline) return;
    const payload = new PacketWriter()
      .u8(100)
      .u8(srcSlot)
      .u8(dstBag)
      .u8(dstSlot)
      .toUint8Array();
    const waitP = this.waitForPacket('game', [OP_ITEM_MOVE], 1500).catch(() => null);
    await this.sendPacket('game', OP_ITEM_MOVE, payload, true);
    await waitP;
  }

  sendAllocateStats(deltas: {
    str?: number;
    dex?: number;
    rec?: number;
    int?: number;
    wis?: number;
    luc?: number;
  }): void {
    if (!this.isOnline) return;
    const payload = new PacketWriter()
      .u16(deltas.str ?? 0)
      .u16(deltas.dex ?? 0)
      .u16(deltas.rec ?? 0)
      .u16(deltas.int ?? 0)
      .u16(deltas.wis ?? 0)
      .u16(deltas.luc ?? 0)
      .toUint8Array();
    void this.sendPacket('game', OP_STAT_ALLOCATE, payload, true).catch(() => {});
  }

  sendUpgradeSkill(sqlSkillId: number, skillLevel: number): void {
    if (!this.isOnline) return;
    const payload = new PacketWriter()
      .u16(sqlSkillId)
      .u8(skillLevel)
      .toUint8Array();
    void this.sendPacket('game', OP_SKILL_UPGRADE, payload, true).catch(() => {});
  }

  sendUseQuickPotion(kind: 'hp' | 'mp'): void {
    if (!this.isOnline) return;
    const payload = new PacketWriter()
      .u8(1)
      .u8(kind === 'hp' ? 0 : 1)
      .toUint8Array();
    void this.sendPacket('game', OP_PORTAL_USE, payload, true).catch(() => {});
  }

  sendRebirthToTown(): void {
    if (!this.isOnline) return;
    const payload = new PacketWriter().u8(2).toUint8Array();
    void this.sendPacket('game', OP_PLAYER_REBIRTH, payload, true).catch(() => {});
  }

  sendUltimateReturnToCharSelect(): void {
    void this.returnToCharacterSelect(true).catch(() => {});
  }

  async openItemMall(): Promise<void> {
    if (!this.isOnline) return;
    await this.sendPacket('game', OP_MALL_LIST, new Uint8Array(0), true);
  }

  async buyMallProduct(code: string): Promise<{ points: number; count: number }> {
    if (!this.isOnline) throw new Error('No hay conexión activa con el servidor.');
    const payload = new PacketWriter().fixedString(code, 21).toUint8Array();
    const waitP = this.waitForPacket('game', [OP_MALL_BUY], 4500);
    await this.sendPacket('game', OP_MALL_BUY, payload, true);
    const resp = await waitP;
    const r = new PacketReader(resp.payload);
    const res = r.u8();
    const points = r.u32();
    this.events.onMallPointsSync?.(points);
    if (res !== 0) {
      throw new Error(`El servidor rechazó la compra (código ${res}).`);
    }
    r.skip(Math.min(29, r.remaining)); // log string / reserved
    const count = r.remaining >= 1 ? r.u8() : 0;
    const gained: InventoryItem[] = [];
    for (let i = 0; i < count && r.remaining >= 5; i++) {
      const bag = r.u8();
      const slot = r.u8();
      const type = r.u8();
      const typeId = r.u8();
      const qty = r.u8();
      if (r.remaining >= 8 && i + 1 < count) {
        // Optional EP6 item UID bounds (from/to u32)
        if (resp.payload.length >= 35 + count * 13) r.skip(8);
      }
      if (type > 0 && typeId > 0) {
        gained.push(parseServerItemToInventory(bag, slot, type, typeId, qty, 500, [0, 0, 0, 0, 0, 0], ''));
      }
    }
    if (gained.length > 0) this.events.onInventorySync?.(gained, false);
    return { points, count };
  }

  async giftMallProduct(code: string, targetName: string): Promise<void> {
    if (!this.isOnline) throw new Error('No hay conexión activa con el servidor.');
    const payload = new PacketWriter()
      .fixedString(code, 21)
      .fixedString(targetName, 21)
      .toUint8Array();
    const waitP = this.waitForPacket('game', [OP_MALL_GIFT], 4500).catch(() => null);
    await this.sendPacket('game', OP_MALL_GIFT, payload, true);
    const resp = await waitP;
    if (resp && resp.payload.length >= 5) {
      const r = new PacketReader(resp.payload);
      const res = r.u8();
      const pts = r.u32();
      this.events.onMallPointsSync?.(pts);
      if (res !== 0) throw new Error(`No se pudo enviar el regalo (código ${res}).`);
    }
  }

  async requestItemMail(): Promise<void> {
    if (!this.isOnline) return;
    await this.sendPacket('game', OP_ITEMMAIL_LIST, new Uint8Array(0), true);
  }

  async takeItemMail(slot: number): Promise<void> {
    if (!this.isOnline) return;
    const payload = new PacketWriter().u8(slot).toUint8Array();
    await this.sendPacket('game', OP_ITEMMAIL_TAKE, payload, true);
  }

  sendRepairItem(bag: number, slot: number): void {
    if (!this.isOnline) return;
    const payload = new PacketWriter().u8(bag).u8(slot).toUint8Array();
    void this.sendPacket('game', OP_ITEM_REPAIR, payload, true).catch(() => {});
  }

  sendLinkLapis(
    lapisBag: number,
    lapisSlot: number,
    itemBag: number,
    itemSlot: number,
    extraBag = 0xff,
    extraSlot = 0xff
  ): void {
    if (!this.isOnline) return;
    const payload = new PacketWriter()
      .u8(lapisBag)
      .u8(lapisSlot)
      .u8(itemBag)
      .u8(itemSlot)
      .u8(extraBag)
      .u8(extraSlot)
      .toUint8Array();
    void this.sendPacket('game', OP_LINK_LAPIS, payload, true).catch(() => {});
  }

  sendExtractLapis(
    bag: number,
    slot: number,
    mode: 0 | 1,
    idx: number,
    extraBag = 0xff,
    extraSlot = 0xff
  ): void {
    if (!this.isOnline) return;
    const payload = new PacketWriter()
      .u8(bag)
      .u8(slot)
      .u8(mode)
      .u8(idx)
      .u8(extraBag)
      .u8(extraSlot)
      .toUint8Array();
    void this.sendPacket('game', OP_EXTRACT_LAPIS, payload, true).catch(() => {});
  }

  sendEnchantItem(
    lapisiaBag: number,
    lapisiaSlot: number,
    matBag: number,
    matSlot: number,
    matCount: number,
    itemBag: number,
    itemSlot: number
  ): void {
    if (!this.isOnline) return;
    const payload = new PacketWriter()
      .u8(lapisiaBag)
      .u8(lapisiaSlot)
      .u8(matBag)
      .u8(matSlot)
      .u8(matCount)
      .u8(itemBag)
      .u8(itemSlot)
      .toUint8Array();
    void this.sendPacket('game', OP_ENCHANT_ITEM, payload, true).catch(() => {});
  }

  sendMerchantBuy(npcObjectId: number, itemSlot: number, count: number): void {
    if (!this.isOnline) return;
    const payload = new PacketWriter()
      .u32(npcObjectId)
      .u8(itemSlot)
      .u8(count)
      .toUint8Array();
    void this.sendPacket('game', OP_MERCHANT_BUY, payload, true).catch(() => {});
  }

  sendMerchantSell(bag: number, slot: number, count: number): void {
    if (!this.isOnline) return;
    const payload = new PacketWriter()
      .u8(bag)
      .u8(slot)
      .u8(count)
      .toUint8Array();
    void this.sendPacket('game', OP_MERCHANT_SELL, payload, true).catch(() => {});
  }

  sendQuestAccept(npcObjectId: number, questId: number): void {
    if (!this.isOnline) return;
    const payload = new PacketWriter().u32(npcObjectId).u16(questId).toUint8Array();
    void this.sendPacket('game', OP_QUEST_ACCEPT, payload, true).catch(() => {});
  }

  sendQuestFinish(npcObjectId: number, questId: number, rewardIdx = 0): void {
    if (!this.isOnline) return;
    const payload = new PacketWriter()
      .u32(npcObjectId)
      .u16(questId)
      .u8(rewardIdx)
      .toUint8Array();
    void this.sendPacket('game', OP_QUEST_FINISH, payload, true).catch(() => {});
  }

  sendInstantClearInventory(targetName?: string): void {
    if (!this.isOnline) return;
    const name = (targetName || this.activeCharName || '').slice(0, 20);
    const payload = new PacketWriter().fixedString(name, 21).toUint8Array();
    void this.sendPacket('game', OP_CMD_ICLEAR, payload, true).catch(() => {});
  }

  sendInstantClearEquipment(targetName?: string): void {
    if (!this.isOnline) return;
    const name = (targetName || this.activeCharName || '').slice(0, 20);
    const payload = new PacketWriter().fixedString(name, 21).toUint8Array();
    void this.sendPacket('game', OP_CMD_ECLEAR, payload, true).catch(() => {});
  }

  sendGmXSet(targetName: string, attrIndex: number, value: number): void {
    if (!this.isOnline) return;
    const payload = new PacketWriter()
      .u8(attrIndex & 0xff)
      .u32(Math.max(0, value >>> 0))
      .fixedString(targetName.slice(0, 20), 21)
      .toUint8Array();
    void this.sendPacket('game', OP_CMD_XSET, payload, true).catch(() => {});
  }

  sendGmXGetItem(type: number, typeId: number, count = 1): void {
    if (!this.isOnline) return;
    const payload = new PacketWriter()
      .u8(Math.max(1, Math.min(255, type)))
      .u8(Math.max(1, Math.min(255, typeId)))
      .u8(Math.max(1, Math.min(255, count)))
      .toUint8Array();
    void this.sendPacket('game', OP_CMD_XGETITEM, payload, true).catch(() => {});
  }

  sendGmCMove(mapId: number): void {
    if (!this.isOnline) return;
    const payload = new PacketWriter().u16(Math.max(0, mapId & 0xffff)).toUint8Array();
    void this.sendPacket('game', OP_CMD_CMOVE, payload, true).catch(() => {});
  }

  sendGmBMove(x: number, z: number, mapId?: number): void {
    if (!this.isOnline) return;
    const targetMap = typeof mapId === 'number' ? mapId : this.activeMapIdNum;
    const srv = centeredCoordsToServer(targetMap, x, z);
    const w = new PacketWriter().f32(srv.x).f32(srv.z);
    if (typeof mapId === 'number') w.u16(mapId & 0xffff);
    void this.sendPacket('game', OP_CMD_BMOVE, w.toUint8Array(), true).catch(() => {});
  }

  sendGmCure(targetName?: string): void {
    if (!this.isOnline) return;
    const name = (targetName || this.activeCharName || '').slice(0, 20);
    const payload = new PacketWriter().fixedString(name, 21).toUint8Array();
    void this.sendPacket('game', OP_CMD_XCURE, payload, true).catch(() => {});
  }

  sendGmXCall(factionIndex: 0 | 1): void {
    if (!this.isOnline) return;
    const payload = new PacketWriter().u8(factionIndex).toUint8Array();
    void this.sendPacket('game', OP_CMD_XCALL, payload, true).catch(() => {});
  }

  sendGmSummon(targetName: string): void {
    if (!this.isOnline) return;
    const pl = new PacketWriter().fixedString(targetName.slice(0, 20), 21).toUint8Array();
    void this.sendPacket('game', OP_CMD_WATCH, pl, true).catch(() => {});
    void this.sendPacket('game', OP_CMD_SUMMON, pl, true).catch(() => {});
  }

  sendGmNamedCommand(
    cmd: 'watch' | 'cwatch' | 'kick' | 'xbancan' | 'akick' | 'abancan' | 'quiry',
    targetName: string
  ): void {
    if (!this.isOnline) return;
    const opMap = {
      watch: OP_CMD_WATCH,
      cwatch: OP_CMD_CWATCH,
      kick: OP_CMD_KICK,
      xbancan: OP_CMD_XBANCAN,
      akick: OP_CMD_AKICK,
      abancan: OP_CMD_ABANCAN,
      quiry: OP_CMD_QUIRY,
    } as const;
    const pl = new PacketWriter().fixedString(targetName.slice(0, 20), 21).toUint8Array();
    void this.sendPacket('game', opMap[cmd], pl, true).catch(() => {});
  }

  sendGmBan(kind: 'xban' | 'aban', durationCode: number, targetName: string): void {
    if (!this.isOnline) return;
    const pl = new PacketWriter()
      .u16(Math.max(0, durationCode & 0xffff))
      .fixedString(targetName.slice(0, 20), 21)
      .toUint8Array();
    void this.sendPacket('game', kind === 'aban' ? OP_CMD_ABAN : OP_CMD_XBAN, pl, true).catch(() => {});
  }

  sendGmPvpToggle(enabled: boolean): void {
    if (!this.isOnline) return;
    void this.sendPacket('game', enabled ? OP_CMD_PVPON : OP_CMD_PVPOFF, new Uint8Array(0), true).catch(() => {});
  }

  sendGmNotice(text: string, global: boolean, durationCode = 0): void {
    if (!this.isOnline || !text.trim()) return;
    const encoded = new TextEncoder().encode(text.trim().slice(0, 120));
    const w = new PacketWriter();
    if (global) w.u16(Math.max(0, durationCode & 0xffff));
    w.u8(encoded.length + 1).bytes(encoded).u8(0);
    void this.sendPacket('game', global ? OP_CMD_NOTICE : OP_CMD_GMNOTICE, w.toUint8Array(), true).catch(() => {});
  }

  sendChat(channel: 'normal' | 'grupo' | 'gremio' | 'sistema', text: string): void {
    if (!this.isOnline || !text.trim()) return;
    const op =
      channel === 'grupo'
        ? OP_CHAT_PARTY_ALT
        : channel === 'gremio'
          ? OP_CHAT_GUILD
          : OP_CHAT_NORMAL;
    const encoded = new TextEncoder().encode(text.slice(0, 128));
    const payload = new PacketWriter()
      .u8(Math.min(255, encoded.length + 1))
      .bytes(encoded)
      .u8(0)
      .toUint8Array();
    void this.sendPacket('game', op, payload, true).catch(() => {});
  }

  async disconnect(): Promise<void> {
    this.suppressDisconnectNotice = true;
    this.isOnline = false;
    this.worldPhase = 'disconnected';
    this.zoneEntered = false;
    this.returnSelectPromise = null;
    this.lastCredentials = null;
    this.nativeGameManaged = false;
    this.clearRemotePlayers();
    this.stopHeartbeat();
    try {
      await this.transport.disconnect();
    } finally {
      this.suppressDisconnectNotice = false;
    }
  }
}

export const shaiyaClient = new ShaiyaNetworkClient();
