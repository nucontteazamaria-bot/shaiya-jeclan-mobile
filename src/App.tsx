import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { sfx } from './audio/sfx';
import { BottomMenuDock, WindowStateMap } from './components/BottomMenuDock';
import { AutoMoveBar, AutoMoveMode, ChatPanel } from './components/ChatPanel';
import { GameWindows } from './components/GameWindows';
import { ExpProgressBar, GoddessBlessingBar } from './components/HudStatusBars';
import { MinimapWidget } from './components/MinimapWidget';
import { NpcDialogModal, WorldMapPortalModal } from './components/NpcPortalModals';
import { PlayerHudFrame } from './components/PlayerHudFrame';
import { OfflineIndicator } from './components/PWAInstallButton';
import { SkillHotbar } from './components/SkillHotbar';
import { StartupScreens } from './components/StartupScreens';
import { MountToggleButton, TouchActionCluster } from './components/TouchOverlay';
import { PlayerAppearance, ShaiyaWorldCanvas, WorldActionBridge } from './game/ShaiyaWorldCanvas';
import { pvpClient } from './net/pvpClient';
import { shaiyaClient } from './net/shaiyaClient';
import { ShaiyaEndpointConfig } from './net/shaiyaConfig';
import {
  ActiveDuelHudState,
  DuelEndSummary,
  IncomingDuelInvite,
  IncomingPartyInvite,
  PartyState,
  PlayerNetState,
  ProjectedRemotePlayerTag,
} from './types/pvp';
import {
  getMapConfig,
  getPortalsForMap,
  INITIAL_QUESTS,
  NpcDef,
  PortalDef,
  ShopCatalogItem,
} from './shaiya/npcPortalData';
import { type GateKeeperDestination } from './shaiya/gatekeeperData';
import {
  deleteCustomGlbCostume,
  getActiveCustomGlbId,
  listCustomGlbCostumes,
  saveCustomGlbFile,
  setActiveCustomGlbId,
  updateCustomGlbMeta,
} from './shaiya/glbCostumeStore';
import { resolveShaiyaItemMeta } from './shaiya/productListCatalog';
import {
  ArmorTier,
  buildStarterGearForClass,
  CharacterPrefix,
  ChatChannel,
  ChatMessage,
  CustomGlbCostumeMeta,
  DEFAULT_SAVED_CHARACTERS,
  EmoteId,
  FactionId,
  getStarterMountForPrefix,
  GuildState,
  INITIAL_CHAT,
  INITIAL_INVENTORY,
  INITIAL_PLAYER,
  INITIAL_SKILLS,
  InventoryItem,
  ItemMailEntry,
  MALL_ITEMS,
  MallItem,
  MinimapMarker,
  PlayerStats,
  ProjectedMobTag,
  ProjectedNpcTag,
  ProjectedPortalTag,
  QuestEntry,
  RACE_CLASS_OPTIONS,
  RaceClassOption,
  ResolutionPreset,
  SavedCharacter,
  ServerMallProductInfo,
  SkillDef,
  StartupStage,
  WindowId,
  getClassSkillKit,
  levelColorHex,
} from './types/shaiya';
import { useI18n } from './i18n/I18nContext';
import { formatUiText } from './i18n/uiStrings';
import {
  translateClassName,
  translateFactionLabel,
  translateItemDescription,
  translateItemName,
  translateMapName,
  translateMapRegion,
  translateMobName,
  translatePortal,
  translateProjectedNpcTag,
  translateProjectedPortalName,
  translateQuest,
  translateSkill,
} from './i18n/gameEntities';

const ACCOUNT_STORAGE_KEY = 'shaiya_jeclan_account_v1';

interface StoredAccount {
  savedUser: string;
  chosenFaction: FactionId | null;
  characters: SavedCharacter[];
  selectedCharacterId: string | null;
}

function loadStoredAccount(): StoredAccount {
  if (typeof window === 'undefined') {
    return {
      savedUser: '',
      chosenFaction: null,
      characters: DEFAULT_SAVED_CHARACTERS,
      selectedCharacterId: DEFAULT_SAVED_CHARACTERS[0]?.id ?? null,
    };
  }
  try {
    const raw = window.localStorage.getItem(ACCOUNT_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<StoredAccount>;
      return {
        savedUser: typeof parsed.savedUser === 'string' ? parsed.savedUser : '',
        chosenFaction:
          parsed.chosenFaction === 'luz' || parsed.chosenFaction === 'furia'
            ? parsed.chosenFaction
            : null,
        characters:
          Array.isArray(parsed.characters) && parsed.characters.length > 0
            ? parsed.characters.map((ch) => {
                const opt = RACE_CLASS_OPTIONS.find((o) => o.id === ch.optionId);
                if (!opt) return ch;
                const migrateRangerWeapon =
                  opt.id === 'luz_elf_ranger' && ch.weaponClass === '05';
                return {
                  ...ch,
                  prefix: ch.prefix || opt.prefix,
                  raceLabel: opt.raceLabel,
                  weaponUrl: migrateRangerWeapon ? opt.weaponUrl : (ch.weaponUrl || opt.weaponUrl),
                  weaponClass: migrateRangerWeapon ? opt.weaponClass : (ch.weaponClass || opt.weaponClass),
                  shieldUrl: migrateRangerWeapon ? opt.shieldUrl : (ch.shieldUrl ?? opt.shieldUrl),
                  armorTier:
                    opt.prefix === 'elwr' && ch.armorTier === '20'
                      ? opt.armorTier
                      : (ch.armorTier ?? opt.armorTier),
                };
              })
            : DEFAULT_SAVED_CHARACTERS,
        selectedCharacterId:
          typeof parsed.selectedCharacterId === 'string' ? parsed.selectedCharacterId : null,
      };
    }
  } catch {
    // ignore storage errors
  }
  return {
    savedUser: '',
    chosenFaction: null,
    characters: DEFAULT_SAVED_CHARACTERS,
    selectedCharacterId: DEFAULT_SAVED_CHARACTERS[0]?.id ?? null,
  };
}

function normalizeStr(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

const INITIAL_WINDOWS: WindowStateMap = {
  mall: 'minimized',
  status: 'minimized',
  inventory: 'closed',
  skill: 'minimized',
  quest: 'closed',
  guild: 'closed',
  blacksmith: 'closed',
  warehouse: 'closed',
  itemmail: 'closed',
  options: 'closed',
};

function createStarterItemMail(): ItemMailEntry[] {
  const pkg = resolveShaiyaItemMeta(100, 1);
  const lapis = resolveShaiyaItemMeta(30, 1);
  return [
    {
      slot: 0,
      type: 100,
      typeId: 1,
      itemId: 100001,
      count: 1,
      name: pkg.name || 'Caja de Regalo del Servidor',
      spriteSheet: pkg.sheet || '31',
      spriteCell: pkg.cell ?? 0,
      accent: '#f5c451',
      productCode: 'SRV_GIFT_01',
    },
    {
      slot: 1,
      type: 30,
      typeId: 1,
      itemId: 30001,
      count: 2,
      name: lapis.name || 'Lapis de Ataque Lv5 (Regalo)',
      spriteSheet: lapis.sheet || 'icon_rapis',
      spriteCell: lapis.cell ?? 0,
      accent: '#f87171',
      productCode: 'SRV_GIFT_02',
    },
  ];
}

const RESOLUTION_SCALE_MAP: Record<ResolutionPreset, number> = {
  baja: 0.6,
  media: 0.8,
  alta: 1.0,
  ultra: 1.25,
};

const GUILD_STORAGE_KEY = 'shaiya_guild_state_v1';
const RESOLUTION_STORAGE_KEY = 'shaiya_resolution_preset_v1';

function loadInitialGuild(): GuildState {
  if (typeof window !== 'undefined') {
    try {
      const raw = window.localStorage.getItem(GUILD_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<GuildState>;
        if (typeof parsed.created === 'boolean' && typeof parsed.name === 'string') {
          return {
            created: parsed.created,
            name: parsed.name,
            rank: parsed.rank || 'Maestro de Gremio',
            notice: parsed.notice || '¡Bienvenidos al gremio!',
            members: Array.isArray(parsed.members) ? parsed.members : [],
          };
        }
      }
    } catch {
      // ignore
    }
  }
  return {
    created: false,
    name: '',
    rank: 'Maestro de Gremio',
    notice: '¡Bienvenidos al gremio!',
    members: [],
  };
}

function loadInitialResolution(): ResolutionPreset {
  if (typeof window !== 'undefined') {
    try {
      const raw = window.localStorage.getItem(RESOLUTION_STORAGE_KEY);
      if (raw === 'baja' || raw === 'media' || raw === 'alta' || raw === 'ultra') {
        return raw;
      }
    } catch {
      // ignore
    }
  }
  return 'alta';
}

export default function App() {
  const { lang, t } = useI18n();
  const langRef = useRef(lang);
  langRef.current = lang;
  const L = (es: string, en: string, ro: string) =>
    lang === 'en' ? en : lang === 'ro' ? ro : es;

  const initialAcc = useRef<StoredAccount>(loadStoredAccount()).current;
  const [stage, setStage] = useState<StartupStage>('login');
  const started = stage === 'world';

  const [savedUser, setSavedUser] = useState<string>(initialAcc.savedUser);
  const [chosenFaction, setChosenFaction] = useState<FactionId | null>(initialAcc.chosenFaction);
  const [characters, setCharacters] = useState<SavedCharacter[]>(initialAcc.characters);
  const [selectedCharacterId, setSelectedCharacterId] = useState<string | null>(
    initialAcc.selectedCharacterId
  );
  const [networkMode, setNetworkMode] = useState<'online' | 'local'>('local');

  const [player, setPlayer] = useState<PlayerStats>(INITIAL_PLAYER);
  const [skills, setSkills] = useState<SkillDef[]>(INITIAL_SKILLS);
  const [inventory, setInventory] = useState<InventoryItem[]>([
    ...INITIAL_INVENTORY,
    ...buildStarterGearForClass('luz_elf_mage'),
  ]);
  const [quests, setQuests] = useState<QuestEntry[]>(INITIAL_QUESTS);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>(INITIAL_CHAT);
  const [swimming, setSwimming] = useState(false);
  const [playerDead, setPlayerDead] = useState(false);
  const [autoMoveMode, setAutoMoveMode] = useState<AutoMoveMode>('none');
  const [serverMallProducts, setServerMallProducts] = useState<ServerMallProductInfo[]>([]);
  const [itemMailEntries, setItemMailEntries] = useState<ItemMailEntry[]>(() => createStarterItemMail());
  const [warehouseItems, setWarehouseItems] = useState<InventoryItem[]>([]);
  const [customGlbCostumes, setCustomGlbCostumes] = useState<CustomGlbCostumeMeta[]>([]);

  const initialSavedChar =
    initialAcc.characters.find((c) => c.id === initialAcc.selectedCharacterId) ??
    initialAcc.characters.find((c) => c.faction === (initialAcc.chosenFaction ?? 'luz')) ??
    initialAcc.characters[0];
  const initialCharOpt = initialSavedChar
    ? RACE_CLASS_OPTIONS.find((o) => o.id === initialSavedChar.optionId)
    : undefined;
  const initialIsFury = initialSavedChar?.faction === 'furia';

  const [liveAppearance, setLiveAppearance] = useState<PlayerAppearance>(() => ({
    prefix: initialSavedChar?.prefix ?? 'elmm',
    weaponUrl:
      initialSavedChar?.weaponUrl ||
      initialCharOpt?.weaponUrl ||
      '/shaiya/item_12_12001_12001.bin',
    weaponClass: initialSavedChar?.weaponClass || initialCharOpt?.weaponClass || '12',
    shieldUrl: initialSavedChar?.shieldUrl ?? initialCharOpt?.shieldUrl,
    armorTier: initialSavedChar?.armorTier ?? initialCharOpt?.armorTier ?? '20',
    helmetEnabled: initialSavedChar?.helmetEnabled ?? false,
    petId: initialIsFury ? 'pet_dragon' : 'pet_fairy',
    mountId: initialSavedChar
      ? getStarterMountForPrefix(initialSavedChar.prefix).mountId
      : 'mount_unicorn',
    mounted: false,
  }));
  const [blessingPoints, setBlessingPoints] = useState<{ luz: number; furia: number }>({
    luz: 5240,
    furia: 4760,
  });

  const [activeMapId, setActiveMapId] = useState<number>(1);
  const [arrivalTrigger, setArrivalTrigger] = useState<{
    x?: number;
    z?: number;
    seq: number;
  } | null>(null);
  const activeMapConfig = getMapConfig(activeMapId);

  const [activeNpc, setActiveNpc] = useState<NpcDef | null>(null);
  const [portalModalState, setPortalModalState] = useState<{
    open: boolean;
    activePortalId: string | null;
  }>({ open: false, activePortalId: null });

  const [windowStates, setWindowStates] = useState<WindowStateMap>(INITIAL_WINDOWS);
  const [zOrder, setZOrder] = useState<WindowId[]>([
    'status',
    'mall',
    'skill',
    'inventory',
    'quest',
    'guild',
    'blacksmith',
    'warehouse',
    'itemmail',
    'options',
  ]);
  const [chatOpen, setChatOpen] = useState(true);

  const [barPage, setBarPage] = useState<1 | 2>(1);
  const [barCollapsed, setBarCollapsed] = useState(false);
  const [hotbarSlots, setHotbarSlots] = useState<(string | null)[]>(
    () => getClassSkillKit('luz_elf_mage').hotbar
  );
  const [cooldowns, setCooldowns] = useState<Record<string, number>>({});

  const [selectedMobId, setSelectedMobId] = useState<number | null>(null);
  const [mobTags, setMobTags] = useState<ProjectedMobTag[]>([]);
  const [npcTags, setNpcTags] = useState<ProjectedNpcTag[]>([]);
  const [portalTags, setPortalTags] = useState<ProjectedPortalTag[]>([]);
  const [remotePlayers, setRemotePlayers] = useState<PlayerNetState[]>([]);
  const [selectedRemotePlayerId, setSelectedRemotePlayerId] = useState<string | null>(null);
  const [remotePlayerTags, setRemotePlayerTags] = useState<ProjectedRemotePlayerTag[]>([]);
  const [incomingDuelInvite, setIncomingDuelInvite] = useState<IncomingDuelInvite | null>(null);
  const [pendingOutgoingDuelTarget, setPendingOutgoingDuelTarget] = useState<{
    targetId: string;
    targetName: string;
  } | null>(null);
  const [activeDuel, setActiveDuel] = useState<ActiveDuelHudState | null>(null);
  const [duelResult, setDuelResult] = useState<DuelEndSummary | null>(null);
  const [partyState, setPartyState] = useState<PartyState | null>(null);
  const [incomingPartyInvite, setIncomingPartyInvite] = useState<IncomingPartyInvite | null>(null);
  const [pendingOutgoingPartyTarget, setPendingOutgoingPartyTarget] = useState<{
    targetId: string;
    targetName: string;
  } | null>(null);
  const [playersPanelOpen, setPlayersPanelOpen] = useState(false);
  const [whisperOpen, setWhisperOpen] = useState(false);
  const [whisperDraft, setWhisperDraft] = useState('');
  const [minimapPlayer, setMinimapPlayer] = useState({ x: -205, z: 510, yaw: 0.4 });
  const [minimapMarkers, setMinimapMarkers] = useState<MinimapMarker[]>([]);
  const [minimapInfo, setMinimapInfo] = useState<{ url: string; hHalf: number }>({
    url: '',
    hHalf: 1024,
  });

  const [touchControlsEnabled, setTouchControlsEnabled] = useState(true);
  const [soundMuted, setSoundMuted] = useState(false);
  const [musicVolume, setMusicVolume] = useState(() => sfx.musicVolume);
  const [ambientVolume, setAmbientVolume] = useState(() => sfx.ambientVolume);
  const [sfxVolume, setSfxVolume] = useState(() => sfx.sfxVolume);
  const [resolutionPreset, setResolutionPreset] = useState<ResolutionPreset>(loadInitialResolution);
  const [guild, setGuild] = useState<GuildState>(loadInitialGuild);
  const [cameraSensitivity, setCameraSensitivity] = useState(1.0);

  const tabSessionSuffixRef = useRef<string>(
    `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`
  );
  const liveWorldPosRef = useRef<{ x: number; y: number; z: number; yaw: number; mapId: number }>({
    x: -205,
    y: 8.95,
    z: 510,
    yaw: 0.4,
    mapId: 1,
  });
  const joystickRef = useRef({ x: 0, y: 0 });
  const bridgeRef = useRef<WorldActionBridge | null>(null);
  const networkModeRef = useRef<'online' | 'local'>(networkMode);
  const stageRef = useRef<StartupStage>(stage);
  const townRecallTimerRef = useRef<number | null>(null);
  const duelResultTimerRef = useRef<number | null>(null);
  const travelRef = useRef<(destMapId: number, x?: number, z?: number, label?: string) => void>(() => {});
  networkModeRef.current = networkMode;
  stageRef.current = stage;

  useEffect(() => {
    try {
      const existing = loadStoredAccount();
      const payload: StoredAccount =
        networkMode === 'local'
          ? {
              savedUser,
              chosenFaction,
              characters,
              selectedCharacterId,
            }
          : {
              ...existing,
              savedUser,
            };
      window.localStorage.setItem(ACCOUNT_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // ignore storage errors
    }
  }, [networkMode, savedUser, chosenFaction, characters, selectedCharacterId]);

  useEffect(() => {
    try {
      window.localStorage.setItem(GUILD_STORAGE_KEY, JSON.stringify(guild));
    } catch {
      // ignore
    }
  }, [guild]);

  useEffect(() => {
    try {
      window.localStorage.setItem(RESOLUTION_STORAGE_KEY, resolutionPreset);
    } catch {
      // ignore
    }
  }, [resolutionPreset]);

  const activeSavedChar =
    characters.find((c) => c.id === selectedCharacterId) ??
    characters.find((c) => c.faction === (chosenFaction ?? 'luz')) ??
    (networkMode === 'local' ? characters[0] : undefined);

  const playerFaction: FactionId =
    activeSavedChar?.faction ??
    chosenFaction ??
    (liveAppearance.prefix.startsWith('dem') || liveAppearance.prefix.startsWith('vi')
      ? 'furia'
      : 'luz');

  useEffect(() => {
    if (!activeSavedChar) return;
    const opt = RACE_CLASS_OPTIONS.find((o) => o.id === activeSavedChar.optionId);
    const isFuryChar = activeSavedChar.faction === 'furia';
    setLiveAppearance((prev) => ({
      prefix: activeSavedChar.prefix,
      weaponUrl: activeSavedChar.weaponUrl || opt?.weaponUrl || '/shaiya/item_12_12001_12001.bin',
      weaponClass: activeSavedChar.weaponClass || opt?.weaponClass || '12',
      shieldUrl: activeSavedChar.shieldUrl ?? opt?.shieldUrl,
      armorTier: activeSavedChar.armorTier ?? opt?.armorTier ?? '20',
      helmetEnabled: activeSavedChar.helmetEnabled ?? false,
      petId: isFuryChar ? 'pet_dragon' : 'pet_fairy',
      wingsId: undefined,
      costumeId: undefined,
      customGlbCostume: prev.customGlbCostume ?? null,
      mountId: getStarterMountForPrefix(activeSavedChar.prefix).mountId,
      mounted: false,
    }));
  }, [activeSavedChar]);

  const applyCharacterToPlayer = useCallback((ch: SavedCharacter) => {
    setPlayerDead(false);
    const opt =
      RACE_CLASS_OPTIONS.find((o) => o.id === ch.optionId) ??
      RACE_CLASS_OPTIONS.find((o) => o.prefix === ch.prefix);
    const kit = getClassSkillKit(ch.optionId || opt?.id || ch.className);
    const isFuryChar = ch.faction === 'furia';
    setSkills(kit.skills);
    setHotbarSlots(kit.hotbar);
    setCooldowns({});
    setInventory([
      ...INITIAL_INVENTORY,
      ...buildStarterGearForClass(ch.optionId || opt?.id),
    ]);
    setLiveAppearance((prev) => ({
      prefix: ch.prefix,
      weaponUrl: ch.weaponUrl || opt?.weaponUrl || '/shaiya/item_12_12001_12001.bin',
      weaponClass: ch.weaponClass || opt?.weaponClass || '12',
      shieldUrl: ch.shieldUrl ?? opt?.shieldUrl,
      armorTier: ch.armorTier ?? opt?.armorTier ?? '20',
      helmetEnabled: ch.helmetEnabled ?? false,
      petId: isFuryChar ? 'pet_dragon' : 'pet_fairy',
      wingsId: undefined,
      costumeId: undefined,
      customGlbCostume: prev.customGlbCostume ?? null,
      mountId: getStarterMountForPrefix(ch.prefix).mountId,
      mounted: false,
    }));
    if (ch.id === 'char-morg') {
      setPlayer({ ...INITIAL_PLAYER, name: ch.name });
      return;
    }
    const st = opt?.baseStats;
    setPlayer({
      ...INITIAL_PLAYER,
      name: ch.name,
      level: ch.level,
      className: ch.className,
      mode: ch.mode,
      exp: 0,
      str: st?.str ?? INITIAL_PLAYER.str,
      rec: st?.rec ?? INITIAL_PLAYER.rec,
      int: st?.int ?? INITIAL_PLAYER.int,
      wis: st?.wis ?? INITIAL_PLAYER.wis,
      dex: st?.dex ?? INITIAL_PLAYER.dex,
      luc: st?.luc ?? INITIAL_PLAYER.luc,
      usableSkillPoints: Math.max(5, ch.level * 3),
      hp: st?.hp ?? INITIAL_PLAYER.hp,
      maxHp: st?.hp ?? INITIAL_PLAYER.maxHp,
      mp: st?.mp ?? INITIAL_PLAYER.mp,
      maxMp: st?.mp ?? INITIAL_PLAYER.maxMp,
      sp: st?.sp ?? INITIAL_PLAYER.sp,
      maxSp: st?.sp ?? INITIAL_PLAYER.maxSp,
      atkMin: st?.atkMin ?? INITIAL_PLAYER.atkMin,
      atkMax: st?.atkMax ?? INITIAL_PLAYER.atkMax,
      magicMin: st?.magicMin ?? INITIAL_PLAYER.magicMin,
      magicMax: st?.magicMax ?? INITIAL_PLAYER.magicMax,
    });
  }, []);

  const appendChat = useCallback(
    (channel: Exclude<ChatChannel, 'todo'>, text: string, color = '#ececec', sender?: string) => {
      const now = new Date();
      const timestamp = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      setChatMessages((prev) => [
        ...prev.slice(-60),
        {
          id: `${Date.now()}-${Math.random()}`,
          channel,
          sender,
          text,
          color,
          timestamp,
        },
      ]);
    },
    []
  );

  useEffect(() => {
    shaiyaClient.setEvents({
      onFactionSync: (faction) => {
        if (networkModeRef.current !== 'online') return;
        setChosenFaction(faction);
        if (stageRef.current === 'faction') {
          setStage('character');
        }
      },
      onCharactersSync: (serverChars) => {
        if (networkModeRef.current !== 'online') return;
        setCharacters(serverChars);
        setSelectedCharacterId((prevId) => {
          if (prevId && serverChars.some((c) => c.id === prevId)) return prevId;
          return serverChars[0]?.id ?? null;
        });
      },
      onChat: (channel, text, sender) => {
        const colorMap: Record<Exclude<ChatChannel, 'todo'>, string> = {
          normal: '#f8fafc',
          grupo: '#6ee7b7',
          gremio: '#93c5fd',
          sistema: '#f2c94c',
        };
        appendChat(channel, text, colorMap[channel], sender);
      },
      onPlayerSpawn: (pos) => {
        if (Math.abs(pos.x) <= 1024 && Math.abs(pos.z) <= 1024) {
          bridgeRef.current?.teleportTo(pos.x, pos.z);
        }
      },
      onMapChange: (dest) => {
        if (townRecallTimerRef.current) {
          window.clearTimeout(townRecallTimerRef.current);
          townRecallTimerRef.current = null;
        }
        travelRef.current(dest.mapId, dest.x, dest.z);
      },
      onStatsSync: (patch) => {
        setPlayer((p) => ({
          ...p,
          level: patch.level ?? p.level,
          hp: patch.hp ?? p.hp,
          maxHp: patch.maxHp ?? p.maxHp,
          mp: patch.mp ?? p.mp,
          maxMp: patch.maxMp ?? p.maxMp,
          sp: patch.sp ?? p.sp,
          maxSp: patch.maxSp ?? p.maxSp,
          gold: patch.gold ?? p.gold,
          exp: patch.exp ?? p.exp,
          maxExp: patch.maxExp ?? p.maxExp,
          usableStatPoints: patch.usableStatPoints ?? p.usableStatPoints,
          usableSkillPoints: patch.usableSkillPoints ?? p.usableSkillPoints,
          str: patch.str ?? p.str,
          rec: patch.rec ?? p.rec,
          int: patch.int ?? p.int,
          wis: patch.wis ?? p.wis,
          dex: patch.dex ?? p.dex,
          luc: patch.luc ?? p.luc,
        }));
      },
      onInventorySync: (items, replaceBags) => {
        setInventory((prev) => {
          if (!replaceBags) {
            const incomingIds = new Set(items.map((it) => `${it.bag ?? 1}:${it.bagSlot ?? it.slot ?? 0}`));
            const kept = prev.filter((p) => !incomingIds.has(`${p.bag ?? 1}:${p.bagSlot ?? p.slot ?? 0}`));
            return [...kept, ...items];
          }
          const cosmetics = prev.filter(
            (p) =>
              p.bag === undefined &&
              (p.kind === 'wings' || p.kind === 'costume' || p.kind === 'pet' || p.kind === 'mount')
          );
          return [...items, ...cosmetics];
        });
      },
      onWarehouseSync: (items, replaceAll) => {
        setWarehouseItems((prev) => {
          if (replaceAll) return items;
          const incomingSlots = new Set(items.map((i) => i.bagSlot ?? i.slot ?? -1));
          return [...prev.filter((p) => !incomingSlots.has(p.bagSlot ?? p.slot ?? -2)), ...items];
        });
      },
      onItemMoveSync: (patch) => {
        if (typeof patch.gold === 'number') {
          setPlayer((p) => ({ ...p, gold: patch.gold! }));
        }
        if (patch.dstBag === 100 && patch.dstItem) {
          setWarehouseItems((prev) => [
            ...prev.filter((w) => (w.bagSlot ?? w.slot) !== patch.dstSlot),
            { ...patch.dstItem!, bag: 100, bagSlot: patch.dstSlot, slot: patch.dstSlot },
          ]);
          setInventory((prev) =>
            prev.filter((i) => !((i.bag ?? 1) === patch.srcBag && (i.bagSlot ?? i.slot ?? 0) === patch.srcSlot))
          );
        } else if (patch.srcBag === 100 && patch.dstBag !== 100) {
          setWarehouseItems((prev) => prev.filter((w) => (w.bagSlot ?? w.slot) !== patch.srcSlot));
          if (patch.dstItem) {
            setInventory((prev) => [
              ...prev.filter((i) => !((i.bag ?? 1) === patch.dstBag && (i.bagSlot ?? i.slot ?? 0) === patch.dstSlot)),
              { ...patch.dstItem!, bag: patch.dstBag, bagSlot: patch.dstSlot, slot: patch.dstSlot },
            ]);
          }
        }
      },
      onItemGain: (item) => {
        sfx.playPotion();
        setInventory((prev) => [...prev, item]);
        appendChat(
          'sistema',
          formatUiText(langRef.current, 'msg.itemGain', {
            name: translateItemName(item.name, langRef.current),
            qty: item.qty > 1 ? ` x${item.qty}` : '',
          }),
          '#86efac'
        );
      },
      onPlayerDamage: (dmgHp, dmgMp, dmgSp) => {
        setPlayer((p) => {
          const nextHp = Math.max(0, p.hp - dmgHp);
          if (nextHp <= 0 && p.hp > 0) {
            setPlayerDead(true);
            setLiveAppearance((ap) => (ap.mounted ? { ...ap, mounted: false } : ap));
            sfx.playError();
            appendChat('sistema', formatUiText(langRef.current, 'msg.diedCombat'), '#f87171');
          }
          return {
            ...p,
            hp: nextHp,
            mp: Math.max(0, p.mp - dmgMp),
            sp: Math.max(0, p.sp - dmgSp),
            death: nextHp <= 0 && p.hp > 0 ? p.death + 1 : p.death,
          };
        });
      },
      onPlayerDeath: () => {
        setPlayerDead(true);
        setLiveAppearance((ap) => (ap.mounted ? { ...ap, mounted: false } : ap));
        setPlayer((p) => ({ ...p, hp: 0, death: p.death + 1 }));
        sfx.playError();
        appendChat('sistema', formatUiText(langRef.current, 'msg.diedOverlay'), '#f87171');
      },
      onPlayerRevive: (pos) => {
        setPlayerDead(false);
        setPlayer((p) => ({
          ...p,
          hp: Math.max(Math.round(p.maxHp * 0.5), p.hp),
          mp: Math.max(Math.round(p.maxMp * 0.5), p.mp),
          sp: Math.max(Math.round(p.maxSp * 0.5), p.sp),
        }));
        if (pos && Math.abs(pos.x) <= 1024 && Math.abs(pos.z) <= 1024) {
          bridgeRef.current?.teleportTo(pos.x, pos.z);
        }
        sfx.playHeal();
        appendChat('sistema', formatUiText(langRef.current, 'msg.revivedGoddess'), '#4ade80');
      },
      onMallPointsSync: (points) => {
        setPlayer((p) => ({ ...p, apPoints: points }));
      },
      onMallCatalogSync: (points, products) => {
        setPlayer((p) => ({ ...p, apPoints: points }));
        if (products.length > 0) setServerMallProducts(products);
      },
      onItemMailSync: (entries) => {
        setItemMailEntries(entries);
      },
      onItemMailTaken: (slot) => {
        setItemMailEntries((prev) => prev.filter((e) => e.slot !== slot));
        sfx.playPotion();
        appendChat('sistema', formatUiText(langRef.current, 'msg.itemMailTaken', { slot }), '#fde047');
      },
      onDisconnected: (reason) => {
        networkModeRef.current = 'local';
        setNetworkMode('local');
        appendChat('sistema', formatUiText(langRef.current, 'msg.netDisconnected', { reason }), '#fca5a5');
      },
    });
  }, [appendChat]);

  const pvpPlayerId = useMemo(() => {
    const base = (activeSavedChar?.id ?? savedUser ?? 'player').replace(/[^a-zA-Z0-9_-]/g, '');
    return `p_${base || 'hero'}_${tabSessionSuffixRef.current}`;
  }, [activeSavedChar?.id, savedUser]);

  const buildLocalPlayerNetState = useCallback(
    (
      overrideX?: number,
      overrideY?: number,
      overrideZ?: number,
      overrideYaw?: number,
      overrideAnim: PlayerNetState['anim'] = 'IDLE'
    ): PlayerNetState => ({
      id: pvpPlayerId,
      name: player.name,
      faction: playerFaction,
      className: player.className,
      level: player.level,
      prefix: liveAppearance.prefix,
      mapId: activeMapId,
      x: overrideX ?? liveWorldPosRef.current.x,
      y: overrideY ?? liveWorldPosRef.current.y,
      z: overrideZ ?? liveWorldPosRef.current.z,
      yaw: overrideYaw ?? liveWorldPosRef.current.yaw,
      anim: playerDead ? 'DIE_' : overrideAnim,
      hp: player.hp,
      maxHp: player.maxHp,
      atkPower: Math.max(player.atkMax, player.magicMax),
      defPower: player.def,
      weaponUrl: liveAppearance.weaponUrl,
      weaponClass: liveAppearance.weaponClass,
      shieldUrl: liveAppearance.shieldUrl,
      armorTier: liveAppearance.armorTier ?? '1',
      helmetEnabled: Boolean(liveAppearance.helmetEnabled),
      costumeId: liveAppearance.costumeId ?? null,
      wingsId: liveAppearance.wingsId ?? null,
      mountId: liveAppearance.mountId ?? null,
      mounted: Boolean(liveAppearance.mounted),
      dead: playerDead,
    }),
    [
      activeMapId,
      liveAppearance.armorTier,
      liveAppearance.costumeId,
      liveAppearance.helmetEnabled,
      liveAppearance.mountId,
      liveAppearance.mounted,
      liveAppearance.prefix,
      liveAppearance.shieldUrl,
      liveAppearance.weaponClass,
      liveAppearance.weaponUrl,
      liveAppearance.wingsId,
      minimapPlayer.x,
      minimapPlayer.yaw,
      minimapPlayer.z,
      player.atkMax,
      player.className,
      player.def,
      player.hp,
      player.level,
      player.magicMax,
      player.maxHp,
      player.name,
      playerDead,
      playerFaction,
      pvpPlayerId,
    ]
  );

  const latestNetStateRef = useRef<() => PlayerNetState>(() => buildLocalPlayerNetState());
  latestNetStateRef.current = () => buildLocalPlayerNetState();

  const activeDuelOpponentId = activeDuel
    ? activeDuel.p1Id === pvpPlayerId
      ? activeDuel.p2Id
      : activeDuel.p2Id === pvpPlayerId
        ? activeDuel.p1Id
        : null
    : null;

  useEffect(() => {
    if (!started) {
      pvpClient.disconnect();
      setRemotePlayers([]);
      setSelectedRemotePlayerId(null);
      setIncomingDuelInvite(null);
      setPendingOutgoingDuelTarget(null);
      setActiveDuel(null);
      setPartyState(null);
      setIncomingPartyInvite(null);
      setPendingOutgoingPartyTarget(null);
      setPlayersPanelOpen(false);
      return;
    }

    pvpClient.connect(latestNetStateRef.current());

    const unsub = pvpClient.onMessage((msg) => {
      if (msg.type === 'room_snapshot') {
        setRemotePlayers(msg.players.filter((p) => p.id !== pvpPlayerId));
        const myDuel = msg.activeDuels.find(
          (d) => d.p1Id === pvpPlayerId || d.p2Id === pvpPlayerId
        );
        setActiveDuel(myDuel ?? null);
        setPartyState(msg.myParty ?? null);
        return;
      }

      if (msg.type === 'player_joined') {
        if (msg.player.id === pvpPlayerId) return;
        setRemotePlayers((prev) => {
          const exists = prev.some((p) => p.id === msg.player.id);
          return exists
            ? prev.map((p) => (p.id === msg.player.id ? msg.player : p))
            : [...prev, msg.player];
        });
        return;
      }

      if (msg.type === 'player_updated') {
        if (msg.player.id === pvpPlayerId) return;
        setRemotePlayers((prev) =>
          prev.some((p) => p.id === msg.player.id)
            ? prev.map((p) => (p.id === msg.player.id ? msg.player : p))
            : [...prev, msg.player]
        );
        return;
      }

      if (msg.type === 'player_moved') {
        if (msg.id === pvpPlayerId) return;
        setRemotePlayers((prev) =>
          prev.map((p) =>
            p.id === msg.id
              ? {
                  ...p,
                  mapId: msg.mapId,
                  x: msg.x,
                  y: msg.y,
                  z: msg.z,
                  yaw: msg.yaw,
                  anim: msg.anim,
                  mounted: msg.mounted ?? p.mounted,
                }
              : p
          )
        );
        return;
      }

      if (msg.type === 'player_left') {
        setRemotePlayers((prev) => prev.filter((p) => p.id !== msg.id));
        setSelectedRemotePlayerId((cur) => (cur === msg.id ? null : cur));
        return;
      }

      if (msg.type === 'player_hp') {
        if (msg.id === pvpPlayerId) {
          setPlayer((p) => ({ ...p, hp: msg.hp }));
          setPlayerDead(msg.dead);
        } else {
          setRemotePlayers((prev) =>
            prev.map((p) =>
              p.id === msg.id ? { ...p, hp: msg.hp, maxHp: msg.maxHp, dead: msg.dead } : p
            )
          );
        }
        return;
      }

      if (msg.type === 'duel_invited') {
        sfx.playUiClick();
        setIncomingDuelInvite({
          duelId: msg.duelId,
          fromId: msg.fromId,
          fromName: msg.fromName,
          fromFaction: msg.fromFaction,
          fromLevel: msg.fromLevel,
          fromClass: msg.fromClass,
          expiresAt: msg.expiresAt,
        });
        appendChat(
          'sistema',
          formatUiText(langRef.current, 'msg.duelInvited', {
            name: msg.fromName,
            level: msg.fromLevel,
            className: translateClassName(msg.fromClass, langRef.current),
          }),
          '#fde047'
        );
        return;
      }

      if (msg.type === 'duel_invite_sent') {
        setPendingOutgoingDuelTarget({ targetId: msg.targetId, targetName: msg.targetName });
        appendChat(
          'sistema',
          formatUiText(langRef.current, 'msg.duelInviteSent', { name: msg.targetName }),
          '#fde047'
        );
        return;
      }

      if (msg.type === 'duel_declined') {
        setPendingOutgoingDuelTarget(null);
        sfx.playError();
        appendChat('sistema', formatUiText(langRef.current, 'msg.duelDeclined', { name: msg.byName }), '#fca5a5');
        return;
      }

      if (msg.type === 'duel_countdown') {
        if (msg.p1Id !== pvpPlayerId && msg.p2Id !== pvpPlayerId) return;
        setIncomingDuelInvite(null);
        setPendingOutgoingDuelTarget(null);
        setActiveDuel({
          duelId: msg.duelId,
          p1Id: msg.p1Id,
          p1Name: msg.p1Name,
          p1Faction: msg.p1Faction,
          p2Id: msg.p2Id,
          p2Name: msg.p2Name,
          p2Faction: msg.p2Faction,
          mapId: msg.mapId,
          status: 'countdown',
          secondsLeft: msg.secondsLeft,
        });
        if (msg.secondsLeft === 5) {
          sfx.playSpellCast();
          appendChat(
            'sistema',
            formatUiText(langRef.current, 'msg.duelCountdownStart', { p1: msg.p1Name, p2: msg.p2Name }),
            '#fde047'
          );
        } else if (msg.secondsLeft <= 3 && msg.secondsLeft > 0) {
          sfx.playUiClick();
        }
        return;
      }

      if (msg.type === 'duel_start') {
        if (msg.p1Id !== pvpPlayerId && msg.p2Id !== pvpPlayerId) return;
        sfx.playLevelUp();
        setActiveDuel({
          duelId: msg.duelId,
          p1Id: msg.p1Id,
          p1Name: msg.p1Name,
          p1Faction: msg.p1Faction,
          p2Id: msg.p2Id,
          p2Name: msg.p2Name,
          p2Faction: msg.p2Faction,
          mapId: msg.mapId,
          status: 'active',
          secondsLeft: 0,
        });
        setPlayer((p) => ({ ...p, hp: p.maxHp }));
        setPlayerDead(false);
        const oppId = msg.p1Id === pvpPlayerId ? msg.p2Id : msg.p1Id;
        setSelectedMobId(null);
        setSelectedRemotePlayerId(oppId);
        appendChat(
          'sistema',
          formatUiText(langRef.current, 'msg.duelStarted', { p1: msg.p1Name, p2: msg.p2Name }),
          '#f87171'
        );
        return;
      }

      if (msg.type === 'duel_end') {
        const iWon = msg.winnerId === pvpPlayerId;
        const iLost = msg.loserId === pvpPlayerId;
        if (!iWon && !iLost) return;
        setActiveDuel(null);
        setDuelResult({
          duelId: msg.duelId,
          winnerId: msg.winnerId,
          winnerName: msg.winnerName,
          loserId: msg.loserId,
          loserName: msg.loserName,
          reason: msg.reason,
        });
        if (duelResultTimerRef.current) {
          window.clearTimeout(duelResultTimerRef.current);
        }
        duelResultTimerRef.current = window.setTimeout(() => {
          duelResultTimerRef.current = null;
          setDuelResult(null);
        }, 4500);

        if (iWon) {
          sfx.playLevelUp();
          setPlayer((p) => ({ ...p, kill: p.kill + 1 }));
          appendChat('sistema', formatUiText(langRef.current, 'msg.duelWon', { name: msg.loserName }), '#4ade80');
        } else {
          sfx.playError();
          appendChat('sistema', formatUiText(langRef.current, 'msg.duelLost', { name: msg.winnerName }), '#fca5a5');
        }
        return;
      }

      if (msg.type === 'pvp_hit') {
        bridgeRef.current?.playPvpHitFx({
          attackerId: msg.attackerId,
          targetId: msg.targetId,
          damage: msg.damage,
          style: msg.style,
          skillId: msg.skillId,
          isLocalAttacker: msg.attackerId === pvpPlayerId,
          isLocalTarget: msg.targetId === pvpPlayerId,
          killed: msg.killed,
        });

        if (msg.targetId === pvpPlayerId) {
          setPlayer((p) => ({
            ...p,
            hp: msg.targetHp,
            death: msg.killed && !msg.isDuel ? p.death + 1 : p.death,
          }));
          if (msg.killed && !msg.isDuel) {
            setPlayerDead(true);
            setLiveAppearance((ap) => (ap.mounted ? { ...ap, mounted: false } : ap));
            sfx.playError();
            appendChat(
              'sistema',
              formatUiText(langRef.current, 'msg.pvpKilledBy', {
                attacker: msg.attackerName,
                skill: msg.skillName,
                damage: msg.damage,
              }),
              '#f87171'
            );
          } else {
            appendChat(
              'sistema',
              formatUiText(langRef.current, 'msg.pvpHitBy', {
                attacker: msg.attackerName,
                skill: msg.skillName,
                damage: msg.damage,
              }),
              '#fca5a5'
            );
          }
        } else {
          setRemotePlayers((prev) =>
            prev.map((p) =>
              p.id === msg.targetId
                ? { ...p, hp: msg.targetHp, maxHp: msg.targetMaxHp, dead: msg.killed }
                : p
            )
          );
          if (msg.attackerId === pvpPlayerId) {
            appendChat(
              'sistema',
              formatUiText(langRef.current, 'msg.pvpHitTarget', {
                target: msg.targetName,
                skill: msg.skillName,
                damage: msg.damage,
              }),
              '#fde047'
            );
            if (msg.killed && !msg.isDuel) {
              setPlayer((p) => ({ ...p, kill: p.kill + 1 }));
              setBlessingPoints((bp) => ({
                ...bp,
                [playerFaction]: bp[playerFaction] + 45,
              }));
              appendChat('sistema', formatUiText(langRef.current, 'msg.pvpKilledTarget', { target: msg.targetName }), '#4ade80');
            }
          }
        }
        return;
      }

      if (msg.type === 'ally_healed') {
        bridgeRef.current?.playAllyHealFx?.({
          targetId: msg.targetId,
          amount: msg.amount,
          isLocalTarget: msg.targetId === pvpPlayerId,
        });
        if (msg.targetId === pvpPlayerId) {
          setPlayer((p) => ({ ...p, hp: msg.targetHp }));
          appendChat(
            'sistema',
            formatUiText(langRef.current, 'msg.allyHealedYou', { healer: msg.healerName, amount: msg.amount }),
            '#4ade80'
          );
        } else {
          setRemotePlayers((prev) =>
            prev.map((p) =>
              p.id === msg.targetId ? { ...p, hp: msg.targetHp, maxHp: msg.targetMaxHp } : p
            )
          );
          if (msg.healerId === pvpPlayerId) {
            appendChat(
              'sistema',
              formatUiText(langRef.current, 'msg.youHealedAlly', { target: msg.targetName, amount: msg.amount }),
              '#4ade80'
            );
          }
        }
        return;
      }

      if (msg.type === 'party_invited') {
        sfx.playUiClick();
        setIncomingPartyInvite({
          inviteId: msg.inviteId,
          fromId: msg.fromId,
          fromName: msg.fromName,
          fromFaction: msg.fromFaction,
          fromLevel: msg.fromLevel,
          fromClass: msg.fromClass,
          expiresAt: msg.expiresAt,
        });
        appendChat(
          'grupo',
          formatUiText(langRef.current, 'msg.partyInvited', {
            name: msg.fromName,
            level: msg.fromLevel,
            className: translateClassName(msg.fromClass, langRef.current),
          }),
          '#6ee7b7'
        );
        return;
      }

      if (msg.type === 'party_invite_sent') {
        setPendingOutgoingPartyTarget({ targetId: msg.targetId, targetName: msg.targetName });
        appendChat(
          'grupo',
          formatUiText(langRef.current, 'msg.partyInviteSent', { name: msg.targetName }),
          '#6ee7b7'
        );
        return;
      }

      if (msg.type === 'party_declined') {
        setPendingOutgoingPartyTarget(null);
        sfx.playError();
        appendChat('grupo', formatUiText(langRef.current, 'msg.partyDeclined', { name: msg.byName }), '#fca5a5');
        return;
      }

      if (msg.type === 'party_state') {
        setPendingOutgoingPartyTarget(null);
        setPartyState((prev) => {
          if (!prev && msg.party) {
            sfx.playSpellCast();
            appendChat('grupo', formatUiText(langRef.current, 'msg.partyJoined'), '#6ee7b7');
          } else if (prev && !msg.party) {
            appendChat('grupo', formatUiText(langRef.current, 'msg.partyDisbanded'), '#fde047');
          }
          return msg.party;
        });
        return;
      }

      if (msg.type === 'party_chat_msg') {
        appendChat('grupo', msg.text, '#6ee7b7', msg.fromName);
        return;
      }

      if (msg.type === 'world_chat_msg') {
        if (msg.channel === 'whisper') {
          const label =
            msg.fromId === pvpPlayerId
              ? formatUiText(langRef.current, 'msg.whisperTo', { name: msg.targetName ?? 'Player' })
              : formatUiText(langRef.current, 'msg.whisperFrom', { name: msg.fromName });
          appendChat('normal', `[${formatUiText(langRef.current, 'world.btnWhisper')}] ${msg.text}`, '#f472b6', label);
        } else {
          appendChat('normal', msg.text, '#f8fafc', msg.fromName);
        }
        return;
      }

      if (msg.type === 'player_emote') {
        const emoteKey =
          msg.emote === 'saludo' ||
          msg.emote === 'suplicar' ||
          msg.emote === 'triunfo' ||
          msg.emote === 'provocar' ||
          msg.emote === 'sentar'
            ? (`msg.remoteEmote.${msg.emote}` as const)
            : ('msg.remoteEmote.default' as const);
        appendChat(
          'normal',
          `${msg.name} ${formatUiText(langRef.current, emoteKey)}`,
          '#cbd5e1'
        );
        return;
      }

      if (msg.type === 'pvp_error') {
        sfx.playError();
        appendChat('sistema', `[PvP] ${msg.message}`, '#fca5a5');
      }
    });

    return () => {
      unsub();
      if (duelResultTimerRef.current) {
        window.clearTimeout(duelResultTimerRef.current);
        duelResultTimerRef.current = null;
      }
    };
  }, [appendChat, playerFaction, pvpPlayerId, started]);

  useEffect(() => {
    if (!started) return;
    pvpClient.syncJoin(latestNetStateRef.current());
  }, [
    started,
    activeMapId,
    pvpPlayerId,
    player.name,
    player.level,
    player.maxHp,
    player.atkMax,
    player.def,
    playerFaction,
    liveAppearance.prefix,
    liveAppearance.weaponUrl,
    liveAppearance.weaponClass,
    liveAppearance.shieldUrl,
    liveAppearance.armorTier,
    liveAppearance.helmetEnabled,
    liveAppearance.costumeId,
    liveAppearance.wingsId,
    liveAppearance.mountId,
    liveAppearance.mounted,
    playerDead,
  ]);

  const awardPlayerExpAndGold = useCallback((expGain: number, goldGain: number) => {
    setPlayer((p) => {
      const totalExp = p.exp + expGain;
      if (totalExp >= p.maxExp) {
        sfx.playLevelUp();
        return {
          ...p,
          level: p.level + 1,
          exp: totalExp - p.maxExp,
          maxExp: Math.round(p.maxExp * 1.45),
          usableStatPoints: p.usableStatPoints + 7,
          usableSkillPoints: p.usableSkillPoints + 3,
          maxHp: p.maxHp + 28,
          hp: p.maxHp + 28,
          maxMp: p.maxMp + 34,
          mp: p.maxMp + 34,
          gold: p.gold + goldGain,
        };
      }
      return { ...p, exp: totalExp, gold: p.gold + goldGain };
    });
  }, []);

  // Cooldown tick & passive regen
  useEffect(() => {
    if (!started) return;
    const timer = window.setInterval(() => {
      setCooldowns((prev) => {
        const next: Record<string, number> = {};
        let changed = false;
        for (const [k, v] of Object.entries(prev)) {
          if (v > 0.1) {
            next[k] = Math.max(0, v - 0.1);
            changed = true;
          } else if (v > 0) {
            changed = true;
          }
        }
        return changed ? next : prev;
      });

      setPlayer((p) => {
        if (playerDead || p.hp <= 0) return p;
        if (p.hp >= p.maxHp && p.mp >= p.maxMp && p.sp >= p.maxSp) return p;
        return {
          ...p,
          hp: Math.min(p.maxHp, p.hp + 1),
          mp: Math.min(p.maxMp, p.mp + 2),
          sp: Math.min(p.maxSp, p.sp + 2),
        };
      });
    }, 100);
    return () => window.clearInterval(timer);
  }, [playerDead, started]);

  const bringToFront = useCallback((id: WindowId) => {
    setZOrder((prev) => [...prev.filter((w) => w !== id), id]);
  }, []);

  const toggleWindow = useCallback(
    (id: WindowId) => {
      sfx.playUiClick();
      setWindowStates((prev) => {
        const cur = prev[id];
        const nextState = cur === 'open' ? 'minimized' : 'open';
        sfx.playWindowToggle(nextState === 'open');
        if (nextState === 'open') {
          bringToFront(id);
          if (id === 'mall' && networkModeRef.current === 'online') {
            shaiyaClient.openItemMall().catch(() => {});
          } else if (id === 'itemmail' && networkModeRef.current === 'online') {
            shaiyaClient.requestItemMail().catch(() => {});
          }
        }
        return { ...prev, [id]: nextState };
      });
    },
    [bringToFront]
  );

  const minimizeWindow = useCallback((id: WindowId) => {
    sfx.playWindowToggle(false);
    setWindowStates((prev) => ({ ...prev, [id]: 'minimized' }));
  }, []);

  const closeWindow = useCallback((id: WindowId) => {
    sfx.playWindowToggle(false);
    setWindowStates((prev) => ({ ...prev, [id]: 'closed' }));
  }, []);

  const openWindow = useCallback(
    (id: WindowId) => {
      sfx.playWindowToggle(true);
      bringToFront(id);
      if (id === 'mall' && networkModeRef.current === 'online') {
        shaiyaClient.openItemMall().catch(() => {});
      } else if (id === 'itemmail' && networkModeRef.current === 'online') {
        shaiyaClient.requestItemMail().catch(() => {});
      }
      setWindowStates((prev) => ({ ...prev, [id]: 'open' }));
    },
    [bringToFront]
  );

  const executeTownRecall = useCallback(() => {
    if (playerDead) return;
    if (townRecallTimerRef.current) {
      window.clearTimeout(townRecallTimerRef.current);
      townRecallTimerRef.current = null;
    }
    sfx.playSpellCast();
    if (networkModeRef.current === 'online') {
      shaiyaClient.sendTownRecall();
    }
    const homeMapId = playerFaction === 'furia' ? 2 : 1;
    const homeCfg = getMapConfig(homeMapId);
    appendChat(
      'sistema',
      formatUiText(langRef.current, 'msg.townRecallChanneling', {
        map: translateMapName(homeCfg.name, langRef.current),
      }),
      '#c084fc'
    );
    if (networkModeRef.current !== 'online') {
      townRecallTimerRef.current = window.setTimeout(() => {
        townRecallTimerRef.current = null;
        travelRef.current(homeMapId, homeCfg.spawnX, homeCfg.spawnZ, homeCfg.name);
      }, 2200);
    }
  }, [appendChat, playerDead, playerFaction]);

  const triggerSkill = useCallback(
    (skillId: string) => {
      if (!skillId || playerDead) return;
      const sk = skills.find((s) => s.id === skillId);
      if (!sk || sk.category === 'Passive') return;
      if ((cooldowns[skillId] ?? 0) > 0) return;

      const skLoc = translateSkill(sk, langRef.current);

      if (player.mp < sk.mpCost) {
        sfx.playError();
        appendChat('sistema', formatUiText(langRef.current, 'msg.insufficientMp'), '#f87171');
        return;
      }
      if (player.sp < sk.spCost) {
        sfx.playError();
        appendChat('sistema', formatUiText(langRef.current, 'msg.insufficientSp'), '#facc15');
        return;
      }

      if (sk.combatMode === 'heal') {
        const healed = Math.max(80, (sk.healAmount ?? 180) + Math.round(player.wis * 1.4));
        const allyTarget = selectedRemotePlayerId
          ? remotePlayers.find((p) => p.id === selectedRemotePlayerId)
          : undefined;
        const canHealAlly = Boolean(
          allyTarget &&
            !allyTarget.dead &&
            allyTarget.id !== activeDuelOpponentId &&
            (allyTarget.faction === playerFaction ||
              Boolean(partyState?.members.some((m) => m.id === allyTarget.id)))
        );
        if (allyTarget && canHealAlly) {
          sfx.playHeal();
          setPlayer((p) => ({
            ...p,
            mp: Math.max(0, p.mp - sk.mpCost),
            sp: Math.max(0, p.sp - sk.spCost),
          }));
          pvpClient.sendAllyHeal(allyTarget.id, healed);
          setCooldowns((c) => ({ ...c, [skillId]: sk.cooldownSec }));
          return;
        }
        const nextHp = Math.min(player.maxHp, player.hp + healed);
        sfx.playHeal();
        setPlayer((p) => ({
          ...p,
          mp: Math.max(0, p.mp - sk.mpCost),
          sp: Math.max(0, p.sp - sk.spCost),
          hp: Math.min(p.maxHp, p.hp + healed),
        }));
        pvpClient.sendHeal(nextHp);
        setCooldowns((c) => ({ ...c, [skillId]: sk.cooldownSec }));
        if (networkMode === 'online') {
          shaiyaClient.sendAttackOrSkill(sk.id, selectedMobId, false, sk.sqlSkillId);
        }
        bridgeRef.current?.spawnHealEffect(healed, sk.id);
        appendChat(
          'sistema',
          formatUiText(langRef.current, 'msg.skillHealSelf', { skill: skLoc.name, amount: healed }),
          '#4ade80'
        );
        return;
      }

      if (sk.combatMode === 'buff') {
        sfx.playPotion();
        const defBonus = sk.buffDef ?? 0;
        const atkBonus = sk.buffAtk ?? 0;
        setPlayer((p) => ({
          ...p,
          mp: Math.max(0, p.mp - sk.mpCost),
          sp: Math.max(0, p.sp - sk.spCost),
          def: p.def + defBonus,
          atkMin: p.atkMin + atkBonus,
          atkMax: p.atkMax + atkBonus,
        }));
        setCooldowns((c) => ({ ...c, [skillId]: sk.cooldownSec }));
        if (networkMode === 'online') {
          shaiyaClient.sendAttackOrSkill(sk.id, selectedMobId, false, sk.sqlSkillId);
        }
        bridgeRef.current?.spawnBuffEffect(skLoc.name, sk.accent, sk.id);
        const parts: string[] = [];
        if (defBonus > 0) parts.push(`+${defBonus} DEF`);
        if (atkBonus > 0) parts.push(`+${atkBonus} ATK`);
        appendChat(
          'sistema',
          formatUiText(langRef.current, 'msg.skillBuffActivated', {
            skill: skLoc.name,
            effects: parts.join(', ') || 'Aura',
          }),
          '#60a5fa'
        );
        return;
      }

      if (sk.combatMode === 'portal' || sk.id === 'portal_ciudad' || sk.sqlSkillId === 192) {
        setPlayer((p) => ({ ...p, mp: Math.max(0, p.mp - sk.mpCost) }));
        setCooldowns((c) => ({ ...c, [skillId]: sk.cooldownSec }));
        executeTownRecall();
        return;
      }

      if (selectedRemotePlayerId) {
        const rTarget = remotePlayers.find((p) => p.id === selectedRemotePlayerId);
        if (rTarget) {
          const isDuelOpponent = activeDuelOpponentId === rTarget.id;
          const isEnemyFaction = rTarget.faction !== playerFaction;
          const isPartyMate = Boolean(partyState?.members.some((m) => m.id === rTarget.id));
          if (isDuelOpponent && activeDuel?.status === 'countdown') {
            sfx.playError();
            appendChat(
              'sistema',
              formatUiText(langRef.current, 'msg.duelWaitCountdown', { seconds: activeDuel.secondsLeft }),
              '#fde047'
            );
            return;
          }
          if (!isDuelOpponent && isPartyMate) {
            sfx.playError();
            appendChat(
              'sistema',
              formatUiText(langRef.current, 'msg.partyFriendlyHint', { name: rTarget.name }),
              '#6ee7b7'
            );
            return;
          }
          if (!isDuelOpponent && !isEnemyFaction) {
            sfx.playError();
            appendChat(
              'sistema',
              formatUiText(langRef.current, 'msg.pvpFriendlyHint', { name: rTarget.name }),
              '#fca5a5'
            );
            return;
          }
        }
      }

      // Dynamic combat mode for primary attack slot (adapts if weapon changed at Merchant Hoss)
      let effectiveStyle: 'melee' | 'arrow' | 'magic' =
        sk.combatMode === 'arrow' ? 'arrow' : sk.combatMode === 'magic' ? 'magic' : 'melee';
      let effectiveRange = sk.rangeMeters;
      if (hotbarSlots[0] === sk.id) {
        if (liveAppearance.weaponClass === '13') {
          effectiveStyle = 'arrow';
          effectiveRange = Math.max(22, sk.rangeMeters);
        } else if (liveAppearance.weaponClass === '12') {
          effectiveStyle = 'magic';
          effectiveRange = Math.max(20, sk.rangeMeters);
        } else {
          effectiveStyle = 'melee';
          effectiveRange = 2.6;
        }
      }

      const statVal =
        effectiveStyle === 'magic'
          ? player.magicMin + Math.random() * Math.max(1, player.magicMax - player.magicMin)
          : player.atkMin + Math.random() * Math.max(1, player.atkMax - player.atkMin);
      const dmg = Math.round(sk.damageBase + statVal * 0.45 + Math.random() * 18);

      setPlayer((p) => ({
        ...p,
        mp: Math.max(0, p.mp - sk.mpCost),
        sp: Math.max(0, p.sp - sk.spCost),
      }));
      setCooldowns((c) => ({ ...c, [skillId]: sk.cooldownSec }));
      if (networkMode === 'online') {
        shaiyaClient.sendAttackOrSkill(sk.id, selectedMobId, hotbarSlots[0] === sk.id, sk.sqlSkillId);
      }
      bridgeRef.current?.triggerAttack({
        skillId: sk.id,
        skillName: sk.name,
        damage: dmg,
        accent: sk.accent,
        rangeMeters: effectiveRange,
        attackStyle: effectiveStyle,
      });
    },
    [
      activeDuel?.secondsLeft,
      activeDuel?.status,
      activeDuelOpponentId,
      appendChat,
      cooldowns,
      executeTownRecall,
      hotbarSlots,
      liveAppearance.weaponClass,
      networkMode,
      partyState?.members,
      player.atkMax,
      player.atkMin,
      player.hp,
      player.magicMax,
      player.magicMin,
      player.maxHp,
      player.mp,
      player.sp,
      player.wis,
      playerDead,
      playerFaction,
      remotePlayers,
      selectedMobId,
      selectedRemotePlayerId,
      skills,
    ]
  );

  const useQuickPotion = useCallback(
    (kind: 'hp' | 'mp') => {
      const invId = kind === 'hp' ? 'inv_hp_pot' : 'inv_mp_pot';
      const item = inventory.find((i) => i.id === invId && i.qty > 0);
      if (!item) {
        appendChat(
          'sistema',
          formatUiText(langRef.current, kind === 'hp' ? 'msg.noPotionsHp' : 'msg.noPotionsMp'),
          '#f87171'
        );
        return;
      }
      sfx.playPotion();
      if (networkMode === 'online') {
        shaiyaClient.sendUseQuickPotion(kind);
      }
      setInventory((prev) =>
        prev.map((i) => (i.id === invId ? { ...i, qty: i.qty - 1 } : i))
      );
      if (kind === 'hp') {
        pvpClient.sendHeal(Math.min(player.maxHp, player.hp + 140));
      }
      setPlayer((p) =>
        kind === 'hp'
          ? { ...p, hp: Math.min(p.maxHp, p.hp + 140) }
          : { ...p, mp: Math.min(p.maxMp, p.mp + 160), sp: Math.min(p.maxSp, p.sp + 60) }
      );
    },
    [appendChat, inventory, networkMode, player.hp, player.maxHp]
  );

  const handleToggleMount = useCallback(() => {
    if (swimming && !liveAppearance.mounted) {
      sfx.playError();
      appendChat('sistema', formatUiText(langRef.current, 'msg.noMountInWater'), '#f87171');
      return;
    }
    const ownedMount =
      inventory.find((i) => i.kind === 'mount' && i.mountId === liveAppearance.mountId) ??
      inventory.find((i) => i.kind === 'mount' && i.mountId);
    const resolvedMountId = ownedMount?.mountId ?? liveAppearance.mountId;

    if (!resolvedMountId) {
      sfx.playError();
      appendChat('sistema', formatUiText(langRef.current, 'msg.noMountEquipped'), '#f87171');
      return;
    }

    const nextMounted = !liveAppearance.mounted;
    if (nextMounted) {
      sfx.playSpellCast();
    } else {
      sfx.playUiClick();
    }

    if (ownedMount && (!ownedMount.equipped || liveAppearance.mountId !== ownedMount.mountId)) {
      setInventory((prev) =>
        prev.map((i) =>
          i.kind === 'mount' ? { ...i, equipped: i.id === ownedMount.id } : i
        )
      );
    }

    setLiveAppearance((prev) => ({
      ...prev,
      mountId: resolvedMountId,
      mounted: nextMounted,
    }));
    const mountLabel = translateItemName(ownedMount?.name ?? 'Montura', langRef.current);
    appendChat(
      'sistema',
      formatUiText(langRef.current, nextMounted ? 'msg.mountActivated' : 'msg.mountDismounted', {
        name: mountLabel,
      }),
      nextMounted ? '#fde047' : '#cbd5e1'
    );
  }, [appendChat, inventory, liveAppearance.mountId, liveAppearance.mounted, swimming]);

  // Keyboard shortcuts matching PC Shaiya
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (document.activeElement?.tagName === 'INPUT') return;
      if (!started) return;
      switch (e.code) {
        case 'KeyT':
          toggleWindow('status');
          break;
        case 'KeyI':
          toggleWindow('inventory');
          break;
        case 'KeyK':
          toggleWindow('skill');
          break;
        case 'KeyU':
          toggleWindow('quest');
          break;
        case 'KeyR':
          handleToggleMount();
          break;
        case 'KeyM':
          setPortalModalState((prev) => ({ open: !prev.open, activePortalId: null }));
          break;
        case 'KeyZ':
          useQuickPotion('hp');
          break;
        case 'KeyX':
          useQuickPotion('mp');
          break;
        case 'Digit1':
          if (hotbarSlots[0]) triggerSkill(hotbarSlots[0]);
          break;
        case 'Digit2':
          if (hotbarSlots[1]) triggerSkill(hotbarSlots[1]);
          break;
        case 'Digit3':
          if (hotbarSlots[2]) triggerSkill(hotbarSlots[2]);
          break;
        case 'Digit4':
          if (hotbarSlots[3]) triggerSkill(hotbarSlots[3]);
          break;
        case 'Digit5':
          if (hotbarSlots[4]) triggerSkill(hotbarSlots[4]);
          break;
        case 'Digit6':
          if (hotbarSlots[5]) triggerSkill(hotbarSlots[5]);
          break;
        case 'Digit7':
          if (hotbarSlots[6]) triggerSkill(hotbarSlots[6]);
          break;
        case 'Digit8':
          if (hotbarSlots[7]) triggerSkill(hotbarSlots[7]);
          break;
        case 'Digit9':
          if (hotbarSlots[8]) triggerSkill(hotbarSlots[8]);
          break;
        case 'Tab':
          e.preventDefault();
          bridgeRef.current?.selectNearestMob();
          break;
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handleToggleMount, hotbarSlots, started, toggleWindow, triggerSkill, useQuickPotion]);

  const handleAllocateStat = (stat: 'str' | 'rec' | 'int' | 'wis' | 'dex' | 'luc') => {
    if (player.usableStatPoints <= 0) return;
    sfx.playUiClick();
    if (networkMode === 'online') {
      shaiyaClient.sendAllocateStats({ [stat]: 1 });
    }
    setPlayer((p) => {
      const next = {
        ...p,
        [stat]: p[stat] + 1,
        usableStatPoints: p.usableStatPoints - 1,
      };
      if (stat === 'rec') {
        next.maxHp += 5;
        next.hp += 5;
        next.def += 1;
      } else if (stat === 'wis') {
        next.maxMp += 6;
        next.mp += 6;
        next.resist += 1;
      } else if (stat === 'dex') {
        next.maxSp += 5;
        next.sp += 5;
      } else if (stat === 'int') {
        next.magicMin += 2;
        next.magicMax += 2;
      } else if (stat === 'str') {
        next.atkMin += 2;
        next.atkMax += 2;
      }
      return next;
    });
  };

  const handleUpgradeSkill = (skillId: string) => {
    const sk = skills.find((s) => s.id === skillId);
    if (!sk) return;
    const skLoc = translateSkill(sk, langRef.current);
    if (player.usableSkillPoints < sk.pointCost) {
      sfx.playError();
      appendChat(
        'sistema',
        formatUiText(langRef.current, 'msg.needSkillPoints', { pts: sk.pointCost, skill: skLoc.name }),
        '#f87171'
      );
      return;
    }
    sfx.playUiClick();
    if (networkMode === 'online') {
      shaiyaClient.sendUpgradeSkill(sk.sqlSkillId ?? 1, sk.level + 1);
    }
    setPlayer((p) => ({
      ...p,
      usableSkillPoints: Math.max(0, p.usableSkillPoints - sk.pointCost),
    }));
    setSkills((prev) =>
      prev.map((s) =>
        s.id === skillId
          ? {
              ...s,
              level: s.level + 1,
              damageBase: s.damageBase > 0 ? Math.round(s.damageBase * 1.18) : 0,
              healAmount: s.healAmount ? Math.round(s.healAmount * 1.2) : undefined,
              buffDef: s.buffDef ? s.buffDef + 6 : undefined,
              buffAtk: s.buffAtk ? s.buffAtk + 6 : undefined,
              mpCost: s.mpCost > 0 ? Math.round(s.mpCost * 1.15) : 0,
              spCost: s.spCost > 0 ? Math.round(s.spCost * 1.15) : 0,
            }
          : s
      )
    );
    appendChat(
      'sistema',
      formatUiText(langRef.current, 'msg.skillUpgraded', { skill: skLoc.name, level: sk.level + 1 }),
      '#f2c94c'
    );
  };

  const handleBuyMallItem = async (item: MallItem, equipNow = false) => {
    const locItemName = translateItemName(item.name, langRef.current);
    const isCosmetic =
      item.itemKind === 'pet' ||
      item.itemKind === 'wings' ||
      item.itemKind === 'costume' ||
      item.itemKind === 'mount';

    const existingItem = inventory.find((i) => {
      if (item.wingsId && i.wingsId === item.wingsId) return true;
      if (item.costumeId && i.costumeId === item.costumeId) return true;
      if (item.petId && i.petId === item.petId) return true;
      if (item.mountId && i.mountId === item.mountId) return true;
      return i.name === item.name;
    });

    if (!existingItem && player.apPoints < item.price) {
      sfx.playError();
      appendChat(
        'sistema',
        formatUiText(langRef.current, 'msg.insufficientAp', { price: item.price.toLocaleString() }),
        '#f87171'
      );
      return;
    }

    if (!existingItem && networkMode === 'online' && item.productCode) {
      try {
        await shaiyaClient.buyMallProduct(item.productCode);
      } catch (err) {
        sfx.playError();
        appendChat(
          'sistema',
          err instanceof Error ? err.message : formatUiText(langRef.current, 'msg.mallPurchaseError'),
          '#f87171'
        );
        return;
      }
    } else if (!existingItem && item.price > 0) {
      setPlayer((p) => ({ ...p, apPoints: Math.max(0, p.apPoints - item.price) }));
    }

    if (equipNow && isCosmetic) {
      if (item.mountId && swimming) {
        sfx.playError();
        appendChat('sistema', formatUiText(langRef.current, 'msg.noMountInWater'), '#f87171');
        return;
      }
      sfx.playSpellCast();
      const targetId = existingItem?.id ?? `mall-${item.id}-${Date.now()}`;
      if (item.wingsId) {
        const nextWings = liveAppearance.wingsId === item.wingsId ? undefined : item.wingsId;
        setLiveAppearance((prev) => ({ ...prev, wingsId: nextWings }));
        setInventory((prev) => {
          const base = existingItem
            ? prev
            : [
                ...prev,
                {
                  id: targetId,
                  name: item.name,
                  qty: 1,
                  kind: 'wings' as const,
                  description: item.description,
                  accent: item.accent,
                  spriteSheet: item.spriteSheet,
                  spriteCell: item.spriteCell,
                  wingsId: item.wingsId,
                  equipped: false,
                },
              ];
          return base.map((i) =>
            i.kind === 'wings' ? { ...i, equipped: Boolean(nextWings) && i.wingsId === nextWings } : i
          );
        });
        appendChat(
          'sistema',
          formatUiText(langRef.current, nextWings ? 'msg.wingsEquipped' : 'msg.wingsStored', { name: locItemName }),
          '#fef08a'
        );
        return;
      }
      if (item.costumeId) {
        const nextCostume = liveAppearance.costumeId === item.costumeId ? undefined : item.costumeId;
        setActiveCustomGlbId(null);
        setLiveAppearance((prev) => ({
          ...prev,
          costumeId: nextCostume,
          customGlbCostume: nextCostume ? null : prev.customGlbCostume,
        }));
        setInventory((prev) => {
          const base = existingItem
            ? prev
            : [
                ...prev,
                {
                  id: targetId,
                  name: item.name,
                  qty: 1,
                  kind: 'costume' as const,
                  description: item.description,
                  accent: item.accent,
                  spriteSheet: item.spriteSheet,
                  spriteCell: item.spriteCell,
                  costumeId: item.costumeId,
                  equipped: false,
                },
              ];
          return base.map((i) =>
            i.kind === 'costume'
              ? { ...i, equipped: Boolean(nextCostume) && i.costumeId === nextCostume }
              : i
          );
        });
        appendChat(
          'sistema',
          formatUiText(langRef.current, nextCostume ? 'msg.costumeEquipped' : 'msg.costumeRemoved', { name: locItemName }),
          '#f472b6'
        );
        return;
      }
      if (item.petId) {
        const nextPet = liveAppearance.petId === item.petId ? undefined : item.petId;
        setLiveAppearance((prev) => ({ ...prev, petId: nextPet }));
        setInventory((prev) => {
          const base = existingItem
            ? prev
            : [
                ...prev,
                {
                  id: targetId,
                  name: item.name,
                  qty: 1,
                  kind: 'pet' as const,
                  description: item.description,
                  accent: item.accent,
                  spriteSheet: item.spriteSheet,
                  spriteCell: item.spriteCell,
                  petId: item.petId,
                  equipped: false,
                },
              ];
          return base.map((i) =>
            i.kind === 'pet' ? { ...i, equipped: Boolean(nextPet) && i.petId === nextPet } : i
          );
        });
        appendChat(
          'sistema',
          formatUiText(langRef.current, nextPet ? 'msg.petSummoned' : 'msg.petStored', { name: locItemName }),
          '#22d3ee'
        );
        return;
      }
      if (item.mountId) {
        const switching = liveAppearance.mountId !== item.mountId;
        const nextMounted = switching ? true : !liveAppearance.mounted;
        setLiveAppearance((prev) => ({ ...prev, mountId: item.mountId, mounted: nextMounted }));
        setInventory((prev) => {
          const base = existingItem
            ? prev
            : [
                ...prev,
                {
                  id: targetId,
                  name: item.name,
                  qty: 1,
                  kind: 'mount' as const,
                  description: item.description,
                  accent: item.accent,
                  spriteSheet: item.spriteSheet,
                  spriteCell: item.spriteCell,
                  mountId: item.mountId,
                  equipped: false,
                },
              ];
          return base.map((i) =>
            i.kind === 'mount' ? { ...i, equipped: i.mountId === item.mountId } : i
          );
        });
        appendChat(
          'sistema',
          formatUiText(langRef.current, nextMounted ? 'msg.mountActivated' : 'msg.mountDismounted', {
            name: locItemName,
          }),
          nextMounted ? '#fde047' : '#cbd5e1'
        );
        return;
      }
    }

    sfx.playPotion();
    setInventory((prev) => {
      const existing = prev.find((i) => {
        if (item.wingsId && i.wingsId === item.wingsId) return true;
        if (item.costumeId && i.costumeId === item.costumeId) return true;
        if (item.petId && i.petId === item.petId) return true;
        if (item.mountId && i.mountId === item.mountId) return true;
        return i.name === item.name;
      });
      if (existing) {
        if (isCosmetic) return prev;
        return prev.map((i) => (i.id === existing.id ? { ...i, qty: i.qty + 1 } : i));
      }
      return [
        ...prev,
        {
          id: `mall-${item.id}-${Date.now()}`,
          name: item.name,
          qty: 1,
          kind: item.itemKind ?? 'utility',
          description: item.description,
          accent: item.accent,
          spriteSheet: item.spriteSheet,
          spriteCell: item.spriteCell,
          petId: item.petId,
          wingsId: item.wingsId,
          costumeId: item.costumeId,
          mountId: item.mountId,
          equipped: false,
        },
      ];
    });
    appendChat(
      'sistema',
      isCosmetic
        ? formatUiText(langRef.current, 'msg.mallReadyInv', { name: locItemName })
        : formatUiText(langRef.current, 'msg.mallReceived', {
            name: locItemName,
            price: item.price > 0 ? ` (-${item.price.toLocaleString()} AP)` : '',
          }),
      '#f5c451'
    );
  };

  const handleGiftMallItem = async (item: MallItem, targetName: string) => {
    const cleanTarget = targetName.trim();
    if (!cleanTarget) return;
    const locItemName = translateItemName(item.name, langRef.current);
    if (player.apPoints < item.price) {
      sfx.playError();
      appendChat(
        'sistema',
        formatUiText(langRef.current, 'msg.insufficientApGift', { name: locItemName }),
        '#f87171'
      );
      return;
    }
    if (networkMode === 'online' && item.productCode) {
      try {
        await shaiyaClient.giftMallProduct(item.productCode, cleanTarget);
      } catch (err) {
        sfx.playError();
        appendChat(
          'sistema',
          err instanceof Error ? err.message : formatUiText(langRef.current, 'msg.giftError'),
          '#f87171'
        );
        return;
      }
    } else if (item.price > 0) {
      setPlayer((p) => ({ ...p, apPoints: Math.max(0, p.apPoints - item.price) }));
    }
    sfx.playPotion();
    appendChat(
      'sistema',
      formatUiText(langRef.current, 'msg.giftSent', { name: locItemName, target: cleanTarget }),
      '#f5c451'
    );
  };

  const handleTakeItemMail = async (slot: number) => {
    const entry = itemMailEntries.find((e) => e.slot === slot);
    if (!entry) return;
    if (networkMode === 'online') {
      await shaiyaClient.takeItemMail(slot);
      return;
    }
    const meta = resolveShaiyaItemMeta(entry.type, entry.typeId);
    const received: InventoryItem = {
      id: `mail-${slot}-${Date.now()}`,
      name: entry.name || meta.name,
      qty: entry.count || 1,
      itemType: entry.type,
      itemTypeId: entry.typeId,
      kind: entry.type === 30 ? 'lapis' : entry.type === 95 ? 'lapisia' : 'utility',
      description: `Recibido del buzón Itemmail (${meta.name}).`,
      accent: entry.accent || '#f5c451',
      spriteSheet: entry.spriteSheet || meta.sheet,
      spriteCell: entry.spriteCell ?? meta.cell,
      bag: 1,
    };
    sfx.playPotion();
    setInventory((prev) => [...prev, received]);
    setItemMailEntries((prev) => prev.filter((e) => e.slot !== slot));
    appendChat(
      'sistema',
      formatUiText(langRef.current, 'msg.itemMailReceived', {
        name: translateItemName(received.name, langRef.current),
        qty: received.qty,
      }),
      '#fde047'
    );
  };

  const handleRefreshItemMail = () => {
    sfx.playUiClick();
    if (networkMode === 'online') {
      shaiyaClient.requestItemMail().catch(() => {});
    }
  };

  const handleDepositWarehouse = async (item: InventoryItem) => {
    if (warehouseItems.length >= 120) {
      sfx.playError();
      appendChat('sistema', formatUiText(langRef.current, 'msg.warehouseFull'), '#f87171');
      return;
    }
    const usedVaultSlots = new Set(warehouseItems.map((w) => w.bagSlot ?? w.slot ?? -1));
    const freeVaultSlots: number[] = [];
    for (let s = 0; s < 120; s++) {
      if (!usedVaultSlots.has(s)) freeVaultSlots.push(s);
    }
    if (freeVaultSlots.length === 0) return;

    let assignedSlot = freeVaultSlots[0];
    if (networkMode === 'online') {
      try {
        const res = await shaiyaClient.depositToWarehouse(
          item.bag ?? 1,
          item.bagSlot ?? item.slot ?? 0,
          freeVaultSlots
        );
        assignedSlot = res.dstSlot;
      } catch (err) {
        sfx.playError();
        appendChat(
          'sistema',
          err instanceof Error ? err.message : formatUiText(langRef.current, 'msg.warehouseStoreError'),
          '#f87171'
        );
        return;
      }
    }
    sfx.playUiClick();
    setInventory((prev) => prev.filter((i) => i.id !== item.id));
    setWarehouseItems((prev) => [
      ...prev,
      { ...item, bag: 100, bagSlot: assignedSlot, slot: assignedSlot, equipped: false },
    ]);
    appendChat(
      'sistema',
      formatUiText(langRef.current, 'msg.warehouseStored', {
        name: translateItemName(item.name, langRef.current),
        slot: assignedSlot,
      }),
      '#86efac'
    );
  };

  const handleWithdrawWarehouse = async (wItem: InventoryItem) => {
    const usedBagSlots = new Set(inventory.map((i) => `${i.bag ?? 1}:${i.bagSlot ?? i.slot ?? 0}`));
    let dstBag = 1;
    let dstSlot = 0;
    outer: for (let b = 1; b <= 5; b++) {
      for (let s = 0; s < 24; s++) {
        if (!usedBagSlots.has(`${b}:${s}`)) {
          dstBag = b;
          dstSlot = s;
          break outer;
        }
      }
    }
    if (networkMode === 'online') {
      await shaiyaClient.withdrawFromWarehouse(wItem.bagSlot ?? wItem.slot ?? 0, dstBag, dstSlot);
    }
    sfx.playUiClick();
    setWarehouseItems((prev) => prev.filter((w) => w.id !== wItem.id));
    setInventory((prev) => [
      ...prev,
      { ...wItem, bag: dstBag, bagSlot: dstSlot, slot: dstSlot, equipped: false },
    ]);
    appendChat(
      'sistema',
      formatUiText(langRef.current, 'msg.warehouseWithdrawn', {
        name: translateItemName(wItem.name, langRef.current),
        bag: dstBag,
      }),
      '#93c5fd'
    );
  };

  const equipGearItem = useCallback(
    (item: InventoryItem) => {
      const locName = translateItemName(item.name, langRef.current);
      if (item.kind === 'weapon' && item.weaponUrl && item.weaponClass) {
        setLiveAppearance((prev) => ({
          ...prev,
          weaponUrl: item.weaponUrl!,
          weaponClass: item.weaponClass!,
        }));
        setInventory((prev) =>
          prev.map((i) =>
            i.kind === 'weapon' ? { ...i, equipped: i.id === item.id } : i
          )
        );
        appendChat('sistema', formatUiText(langRef.current, 'msg.equippedWeapon', { name: locName }), '#fde047');
        return true;
      }
      if (item.kind === 'shield' && item.shieldUrl) {
        const nextShield = item.equipped ? undefined : item.shieldUrl;
        setLiveAppearance((prev) => ({
          ...prev,
          shieldUrl: nextShield,
        }));
        setInventory((prev) =>
          prev.map((i) =>
            i.kind === 'shield' ? { ...i, equipped: Boolean(nextShield) && i.id === item.id } : i
          )
        );
        appendChat(
          'sistema',
          nextShield
            ? formatUiText(langRef.current, 'msg.equippedShield', { name: locName })
            : `${locName}: ${formatUiText(langRef.current, 'common.remove')}`,
          '#38bdf8'
        );
        return true;
      }
      if (item.kind === 'armor' && item.armorTier) {
        const tier: ArmorTier = item.armorTier;
        setLiveAppearance((prev) => ({
          ...prev,
          armorTier: tier,
        }));
        setInventory((prev) =>
          prev.map((i) =>
            i.kind === 'armor' ? { ...i, equipped: i.id === item.id } : i
          )
        );
        appendChat('sistema', formatUiText(langRef.current, 'msg.equippedArmor', { name: locName }), '#cbd5e1');
        return true;
      }
      if (item.kind === 'helmet') {
        const nextHelmet = !liveAppearance.helmetEnabled;
        setLiveAppearance((prev) => ({
          ...prev,
          helmetEnabled: nextHelmet,
        }));
        setInventory((prev) =>
          prev.map((i) =>
            i.kind === 'helmet' ? { ...i, equipped: nextHelmet && i.id === item.id } : i
          )
        );
        appendChat(
          'sistema',
          formatUiText(langRef.current, nextHelmet ? 'msg.helmShown' : 'msg.helmHidden'),
          '#fbbf24'
        );
        return true;
      }
      if (item.kind === 'pet' && item.petId) {
        const nextPet = liveAppearance.petId === item.petId ? undefined : item.petId;
        setLiveAppearance((prev) => ({ ...prev, petId: nextPet }));
        setInventory((prev) =>
          prev.map((i) =>
            i.kind === 'pet' ? { ...i, equipped: Boolean(nextPet) && i.id === item.id } : i
          )
        );
        appendChat(
          'sistema',
          formatUiText(langRef.current, nextPet ? 'msg.petSummoned' : 'msg.petStored', { name: locName }),
          '#22d3ee'
        );
        return true;
      }
      if (item.kind === 'wings' && item.wingsId) {
        const nextWings = liveAppearance.wingsId === item.wingsId ? undefined : item.wingsId;
        setLiveAppearance((prev) => ({ ...prev, wingsId: nextWings }));
        setInventory((prev) =>
          prev.map((i) =>
            i.kind === 'wings' ? { ...i, equipped: Boolean(nextWings) && i.id === item.id } : i
          )
        );
        appendChat(
          'sistema',
          formatUiText(langRef.current, nextWings ? 'msg.wingsEquipped' : 'msg.wingsStored', { name: locName }),
          '#fef08a'
        );
        return true;
      }
      if (item.kind === 'costume' && item.costumeId) {
        const nextCostume = liveAppearance.costumeId === item.costumeId ? undefined : item.costumeId;
        setActiveCustomGlbId(null);
        setLiveAppearance((prev) => ({
          ...prev,
          costumeId: nextCostume,
          customGlbCostume: nextCostume ? null : prev.customGlbCostume,
        }));
        setInventory((prev) =>
          prev.map((i) =>
            i.kind === 'costume' ? { ...i, equipped: Boolean(nextCostume) && i.id === item.id } : i
          )
        );
        appendChat(
          'sistema',
          formatUiText(langRef.current, nextCostume ? 'msg.costumeEquipped' : 'msg.costumeRemoved', { name: locName }),
          '#f472b6'
        );
        return true;
      }
      if (item.kind === 'mount' && item.mountId) {
        if (swimming && (!liveAppearance.mounted || liveAppearance.mountId !== item.mountId)) {
          sfx.playError();
          appendChat('sistema', formatUiText(langRef.current, 'msg.noMountInWater'), '#f87171');
          return true;
        }
        const switchingMount = liveAppearance.mountId !== item.mountId;
        const nextMounted = switchingMount ? true : !liveAppearance.mounted;
        if (nextMounted) {
          sfx.playSpellCast();
        } else {
          sfx.playUiClick();
        }
        setLiveAppearance((prev) => ({
          ...prev,
          mountId: item.mountId,
          mounted: nextMounted,
        }));
        setInventory((prev) =>
          prev.map((i) =>
            i.kind === 'mount' ? { ...i, equipped: i.id === item.id } : i
          )
        );
        appendChat(
          'sistema',
          formatUiText(langRef.current, nextMounted ? 'msg.mountActivated' : 'msg.mountDismounted', {
            name: locName,
          }),
          nextMounted ? '#fde047' : '#cbd5e1'
        );
        return true;
      }
      return false;
    },
    [
      appendChat,
      liveAppearance.costumeId,
      liveAppearance.helmetEnabled,
      liveAppearance.mountId,
      liveAppearance.mounted,
      liveAppearance.petId,
      liveAppearance.wingsId,
      swimming,
    ]
  );

  useEffect(() => {
    let alive = true;
    void listCustomGlbCostumes().then((list) => {
      if (!alive) return;
      setCustomGlbCostumes(list);
      const activeId = getActiveCustomGlbId();
      if (activeId) {
        const match = list.find((c) => c.id === activeId);
        if (match) {
          setLiveAppearance((prev) => ({
            ...prev,
            costumeId: undefined,
            customGlbCostume: match,
          }));
        }
      }
    });
    return () => {
      alive = false;
    };
  }, []);

  const handleSelectCustomGlb = useCallback(
    (id: string | null) => {
      if (!id) {
        setActiveCustomGlbId(null);
        setLiveAppearance((prev) => ({ ...prev, customGlbCostume: null }));
        appendChat('sistema', formatUiText(langRef.current, 'msg.glbRemoved'), '#cbd5e1');
        return;
      }
      const match = customGlbCostumes.find((c) => c.id === id);
      if (!match) return;
      setActiveCustomGlbId(match.id);
      setLiveAppearance((prev) => ({
        ...prev,
        costumeId: undefined,
        customGlbCostume: match,
      }));
      setInventory((prev) =>
        prev.map((i) => (i.kind === 'costume' ? { ...i, equipped: false } : i))
      );
      sfx.playPotion();
      appendChat('sistema', formatUiText(langRef.current, 'msg.glbEquipped', { name: match.name }), '#f472b6');
    },
    [appendChat, customGlbCostumes]
  );

  const handleUploadCustomGlb = useCallback(
    async (file: File) => {
      const saved = await saveCustomGlbFile(file);
      setCustomGlbCostumes((prev) => [saved, ...prev]);
      setActiveCustomGlbId(saved.id);
      setLiveAppearance((prev) => ({
        ...prev,
        costumeId: undefined,
        customGlbCostume: saved,
      }));
      setInventory((prev) =>
        prev.map((i) => (i.kind === 'costume' ? { ...i, equipped: false } : i))
      );
      sfx.playPotion();
      appendChat('sistema', formatUiText(langRef.current, 'msg.glbUploaded', { name: saved.name }), '#4ade80');
    },
    [appendChat]
  );

  const handleUpdateCustomGlb = useCallback(
    (id: string, patch: Partial<CustomGlbCostumeMeta>) => {
      setCustomGlbCostumes((prev) =>
        prev.map((c) => (c.id === id ? { ...c, ...patch } : c))
      );
      setLiveAppearance((prev) =>
        prev.customGlbCostume?.id === id
          ? { ...prev, customGlbCostume: { ...prev.customGlbCostume, ...patch } }
          : prev
      );
      void updateCustomGlbMeta(id, patch);
    },
    []
  );

  const handleDeleteCustomGlb = useCallback(
    (id: string) => {
      const target = customGlbCostumes.find((c) => c.id === id);
      setCustomGlbCostumes((prev) => prev.filter((c) => c.id !== id));
      setLiveAppearance((prev) =>
        prev.customGlbCostume?.id === id ? { ...prev, customGlbCostume: null } : prev
      );
      void deleteCustomGlbCostume(id);
      if (target) {
        appendChat('sistema', formatUiText(langRef.current, 'msg.glbDeleted', { name: target.name }), '#fca5a5');
      }
    },
    [appendChat, customGlbCostumes]
  );

  const handleUseInventoryItem = (itemId: string) => {
    if (itemId === 'inv_hp_pot') {
      useQuickPotion('hp');
      return;
    }
    if (itemId === 'inv_mp_pot') {
      useQuickPotion('mp');
      return;
    }
    const item = inventory.find((i) => i.id === itemId);
    if (!item) return;
    sfx.playUiClick();
    if (equipGearItem(item)) return;
    appendChat(
      'sistema',
      `${translateItemName(item.name, langRef.current)}: ${translateItemDescription(item.description, langRef.current)}`,
      '#d9d9d9'
    );
  };

  const handleAcceptQuest = (questId: string) => {
    sfx.playUiClick();
    setQuests((qs) =>
      qs.map((q) => (q.id === questId ? { ...q, status: 'active' } : q))
    );
    const q = quests.find((item) => item.id === questId);
    if (q) {
      const qLoc = translateQuest(q, langRef.current);
      appendChat('sistema', formatUiText(langRef.current, 'msg.questAccepted', { title: qLoc.title }), '#fde047');
    }
  };

  const handleCompleteQuest = (questId: string) => {
    const q = quests.find((item) => item.id === questId);
    if (!q) return;
    sfx.playLevelUp();
    awardPlayerExpAndGold(q.rewardExp, q.rewardGold);

    setQuests((qs) =>
      qs.map((item) =>
        item.id === questId ? { ...item, status: 'turned_in', completed: true } : item
      )
    );

    if (q.id === 'q2') {
      setInventory((prev) =>
        prev.map((i) => (i.id === 'inv_hp_pot' ? { ...i, qty: i.qty + 15 } : i))
      );
    } else if (q.rewardItem) {
      const reward: InventoryItem = { ...q.rewardItem, qty: 1 };
      setInventory((prev) => [...prev, reward]);
    }

    const qLoc = translateQuest(q, langRef.current);
    appendChat(
      'sistema',
      formatUiText(langRef.current, 'msg.questCompleted', {
        title: qLoc.title,
        exp: q.rewardExp.toLocaleString(),
        gold: q.rewardGold.toLocaleString(),
      }),
      '#4ade80'
    );
  };

  const handleBuyShopItem = (shopItem: ShopCatalogItem) => {
    if (player.gold < shopItem.price) {
      sfx.playError();
      appendChat('sistema', formatUiText(langRef.current, 'msg.noGold'), '#f87171');
      return;
    }
    sfx.playPotion();
    setPlayer((p) => ({ ...p, gold: p.gold - shopItem.price }));
    const locName = translateItemName(shopItem.name, langRef.current);

    if (shopItem.kind === 'potion_hp' || shopItem.kind === 'potion_mp') {
      const targetId = shopItem.kind === 'potion_hp' ? 'inv_hp_pot' : 'inv_mp_pot';
      const addQty = shopItem.qty ?? 10;
      setInventory((prev) =>
        prev.map((i) => (i.id === targetId ? { ...i, qty: i.qty + addQty } : i))
      );
      appendChat('sistema', formatUiText(langRef.current, 'msg.shopBought', { name: locName }), '#86efac');
      return;
    }

    const newGear: InventoryItem = {
      id: `shop-${shopItem.id}-${Date.now()}`,
      name: shopItem.name,
      qty: 1,
      kind: shopItem.kind,
      description: shopItem.description,
      accent: shopItem.accent,
      spriteSheet: shopItem.spriteSheet,
      spriteCell: shopItem.spriteCell,
      weaponUrl: shopItem.weaponUrl,
      weaponClass: shopItem.weaponClass,
      shieldUrl: shopItem.shieldUrl,
      armorTier: shopItem.armorTier,
      helmetEnabled: shopItem.helmetEnabled,
      atkBonus: shopItem.atkBonus,
      defBonus: shopItem.defBonus,
      equipped: false,
    };

    setInventory((prev) => [...prev, newGear]);
    // Immediately equip purchased weapon/armor/shield/helmet on live 3D model
    if (newGear.kind === 'weapon' && newGear.weaponUrl && newGear.weaponClass) {
      setLiveAppearance((prev) => ({
        ...prev,
        weaponUrl: newGear.weaponUrl!,
        weaponClass: newGear.weaponClass!,
      }));
    } else if (newGear.kind === 'shield' && newGear.shieldUrl) {
      setLiveAppearance((prev) => ({ ...prev, shieldUrl: newGear.shieldUrl }));
    } else if (newGear.kind === 'armor' && newGear.armorTier) {
      setLiveAppearance((prev) => ({ ...prev, armorTier: newGear.armorTier }));
    } else if (newGear.kind === 'helmet') {
      setLiveAppearance((prev) => ({ ...prev, helmetEnabled: true }));
    }
    appendChat('sistema', formatUiText(langRef.current, 'msg.shopBoughtEquip', { name: locName }), '#fde047');
  };

  const handleTravelToMap = useCallback(
    (destMapId: number, x?: number, z?: number, label?: string) => {
      const cfg = getMapConfig(destMapId);
      const tx = x ?? cfg.spawnX;
      const tz = z ?? cfg.spawnZ;
      sfx.playSpellCast();
      setSelectedMobId(null);
      setSelectedRemotePlayerId(null);
      setRemotePlayers([]);
      setActiveNpc(null);
      setPortalModalState({ open: false, activePortalId: null });
      liveWorldPosRef.current = { x: tx, y: 0, z: tz, yaw: 0.4, mapId: cfg.id };
      setActiveMapId(cfg.id);
      setArrivalTrigger((prev) => ({ x: tx, z: tz, seq: (prev?.seq ?? 0) + 1 }));

      if (cfg.bgm === 'city') {
        sfx.playMusic('bgm_town01');
      } else if (cfg.bgm === 'pvp' || cfg.bgm === 'dungeon') {
        sfx.playMusic('bgm_battle01');
      } else {
        sfx.playMusic('bgm_forest01');
      }

      const mapLoc = translateMapName(cfg.name, langRef.current);
      const regLoc = translateMapRegion(cfg.region, langRef.current);
      appendChat(
        'sistema',
        formatUiText(langRef.current, 'msg.travelingMap', {
          name: label ? `${mapLoc} (${label})` : `${mapLoc} (${regLoc})`,
        }),
        '#c084fc'
      );
    },
    [appendChat]
  );
  travelRef.current = handleTravelToMap;

  const handleTeleportPortal = (portal: PortalDef) => {
    const pLoc = translatePortal(portal, langRef.current);
    if (networkMode === 'online') {
      const pIdx = getPortalsForMap(activeMapId).findIndex((p) => p.id === portal.id);
      if (pIdx >= 0) {
        shaiyaClient.sendPortalUse(pIdx);
      }
    }
    if (portal.destMapId != null && portal.destMapId !== activeMapId) {
      handleTravelToMap(portal.destMapId, portal.destX, portal.destZ, pLoc.name);
      return;
    }
    sfx.playSpellCast();
    bridgeRef.current?.teleportTo(portal.destX ?? portal.x, portal.destZ ?? portal.z);
    appendChat(
      'sistema',
      formatUiText(langRef.current, 'msg.portalTraveled', { name: pLoc.name, region: pLoc.region }),
      '#c084fc'
    );
  };

  const handleGateKeeperTravel = (npc: NpcDef, dest: GateKeeperDestination) => {
    if (player.gold < dest.cost) {
      sfx.playError();
      appendChat(
        'sistema',
        formatUiText(langRef.current, 'msg.needGoldGatekeeper', { cost: dest.cost.toLocaleString() }),
        '#f87171'
      );
      return;
    }
    if (dest.cost > 0) {
      setPlayer((p) => ({ ...p, gold: Math.max(0, p.gold - dest.cost) }));
    }
    if (networkMode === 'online') {
      shaiyaClient.sendGateKeeperTeleport(npc.npcTypeId ?? 1, dest.origIdx);
    }
    const destCfg = getMapConfig(dest.mapId);
    const centeredX = dest.x === 0 && dest.z === 0 ? destCfg.spawnX : dest.x - destCfg.hHalf;
    const centeredZ = dest.x === 0 && dest.z === 0 ? destCfg.spawnZ : dest.z - destCfg.hHalf;
    handleTravelToMap(dest.mapId, centeredX, centeredZ, translateMapName(dest.name, langRef.current));
  };

  const handleRepairItem = (itemId: string | 'all') => {
    if (itemId === 'all') {
      sfx.playUiClick();
      if (networkMode === 'online') {
        shaiyaClient.sendRepairItem(0xff, 0xff);
      }
      setInventory((prev) =>
        prev.map((i) =>
          i.kind === 'weapon' || i.kind === 'armor' || i.kind === 'shield' || i.kind === 'helmet'
            ? { ...i, quality: i.maxDurability ?? 100 }
            : i
        )
      );
      appendChat('sistema', formatUiText(langRef.current, 'msg.bsAllRepaired'), '#86efac');
      return;
    }
    const item = inventory.find((i) => i.id === itemId);
    if (!item) return;
    sfx.playUiClick();
    if (networkMode === 'online') {
      shaiyaClient.sendRepairItem(item.equipped ? 0 : (item.bag ?? 1), item.bagSlot ?? item.slot ?? 0);
    }
    setInventory((prev) =>
      prev.map((i) => (i.id === itemId ? { ...i, quality: i.maxDurability ?? 100 } : i))
    );
    appendChat(
      'sistema',
      formatUiText(langRef.current, 'msg.bsOneRepaired', { name: translateItemName(item.name, langRef.current) }),
      '#86efac'
    );
  };

  const handleLinkLapis = (lapisId: string, equipId: string, hammerId?: string) => {
    const lapis = inventory.find((i) => i.id === lapisId);
    const equip = inventory.find((i) => i.id === equipId);
    if (!lapis || !equip) return;
    const gems = [...(equip.gems ?? [0, 0, 0, 0, 0, 0])];
    const emptyIdx = gems.findIndex((g) => g <= 0);
    if (emptyIdx < 0) {
      sfx.playError();
      appendChat('sistema', formatUiText(langRef.current, 'msg.bsSlotsFull'), '#f87171');
      return;
    }
    const hammer = hammerId ? inventory.find((i) => i.id === hammerId) : undefined;
    if (networkMode === 'online') {
      shaiyaClient.sendLinkLapis(
        lapis.bag ?? 1,
        lapis.bagSlot ?? lapis.slot ?? 0,
        equip.equipped ? 0 : (equip.bag ?? 1),
        equip.bagSlot ?? equip.slot ?? 0,
        hammer ? (hammer.bag ?? 1) : 0xff,
        hammer ? (hammer.bagSlot ?? hammer.slot ?? 0) : 0xff
      );
    }
    gems[emptyIdx] = lapis.itemTypeId ?? 1;
    sfx.playLevelUp();
    setInventory((prev) =>
      prev.flatMap((i) => {
        if (i.id === equip.id) return [{ ...i, gems }];
        if (i.id === lapis.id || (hammer && i.id === hammer.id)) {
          return i.qty > 1 ? [{ ...i, qty: i.qty - 1 }] : [];
        }
        return [i];
      })
    );
    appendChat(
      'sistema',
      formatUiText(langRef.current, 'msg.bsLinked', {
        lapis: translateItemName(lapis.name, langRef.current),
        equip: translateItemName(equip.name, langRef.current),
        slot: emptyIdx + 1,
      }),
      '#93c5fd'
    );
  };

  const handleExtractLapis = (equipId: string, gemIndex: number | 'all', hammerId?: string) => {
    const equip = inventory.find((i) => i.id === equipId);
    if (!equip) return;
    const gems = [...(equip.gems ?? [0, 0, 0, 0, 0, 0])];
    const hammer = hammerId ? inventory.find((i) => i.id === hammerId) : undefined;
    if (networkMode === 'online') {
      shaiyaClient.sendExtractLapis(
        equip.equipped ? 0 : (equip.bag ?? 1),
        equip.bagSlot ?? equip.slot ?? 0,
        gemIndex === 'all' ? 1 : 0,
        gemIndex === 'all' ? 0 : gemIndex,
        hammer ? (hammer.bag ?? 1) : 0xff,
        hammer ? (hammer.bagSlot ?? hammer.slot ?? 0) : 0xff
      );
    }
    const extracted: InventoryItem[] = [];
    const nextGems = gems.map((g, idx) => {
      if (g > 0 && (gemIndex === 'all' || gemIndex === idx)) {
        const meta = resolveShaiyaItemMeta(30, g);
        extracted.push({
          id: `ext-lapis-${g}-${Date.now()}-${idx}`,
          name: meta.name || `Lapis #${g}`,
          qty: 1,
          itemType: 30,
          itemTypeId: g,
          kind: 'lapis',
          description: 'Lapis extraído en el Herrero.',
          accent: '#93c5fd',
          spriteSheet: meta.sheet || 'icon_rapis',
          spriteCell: meta.cell ?? 0,
          bag: 1,
        });
        return 0;
      }
      return g;
    });
    if (extracted.length === 0) return;
    sfx.playSpellCast();
    setInventory((prev) => [
      ...prev.flatMap((i) => {
        if (i.id === equip.id) return [{ ...i, gems: nextGems }];
        if (hammer && i.id === hammer.id) {
          return i.qty > 1 ? [{ ...i, qty: i.qty - 1 }] : [];
        }
        return [i];
      }),
      ...extracted,
    ]);
    appendChat(
      'sistema',
      formatUiText(langRef.current, 'msg.bsExtracted', {
        count: extracted.length,
        equip: translateItemName(equip.name, langRef.current),
      }),
      '#fde047'
    );
  };

  const handleEnchantItem = (itemId: string, lapisiaId?: string) => {
    const item = inventory.find((i) => i.id === itemId);
    if (!item) return;
    const lvl = item.enchantLevel ?? 0;
    if (lvl >= 20) return;
    const cost = 1500 + lvl * 900;
    if (player.gold < cost) {
      sfx.playError();
      appendChat('sistema', formatUiText(langRef.current, 'msg.bsNoGoldEnchant'), '#f87171');
      return;
    }
    const lapisia = lapisiaId ? inventory.find((i) => i.id === lapisiaId) : undefined;
    if (networkMode === 'online' && lapisia) {
      shaiyaClient.sendEnchantItem(
        lapisia.bag ?? 1,
        lapisia.bagSlot ?? lapisia.slot ?? 0,
        0xff,
        0xff,
        0,
        item.equipped ? 0 : (item.bag ?? 1),
        item.bagSlot ?? item.slot ?? 0
      );
    }
    const chance = Math.max(35, 95 - lvl * 3);
    const success = Math.random() * 100 < chance;
    setPlayer((p) => {
      const nextGold = p.gold - cost;
      if (!success || !item.equipped) return { ...p, gold: nextGold };
      if (item.kind === 'weapon') {
        return { ...p, gold: nextGold, atkMin: p.atkMin + 3, atkMax: p.atkMax + 3 };
      }
      return { ...p, gold: nextGold, def: p.def + 3 };
    });

    const locItemName = translateItemName(item.name, langRef.current);
    if (success) {
      sfx.playLevelUp();
      const nextLvl = lvl + 1;
      setInventory((prev) =>
        prev.flatMap((i) => {
          if (i.id === itemId) {
            return [
              {
                ...i,
                enchantLevel: nextLvl,
                atkBonus: i.kind === 'weapon' ? (i.atkBonus ?? 0) + 3 : i.atkBonus,
                defBonus: i.kind !== 'weapon' ? (i.defBonus ?? 0) + 3 : i.defBonus,
              },
            ];
          }
          if (lapisia && i.id === lapisia.id) {
            return i.qty > 1 ? [{ ...i, qty: i.qty - 1 }] : [];
          }
          return [i];
        })
      );
      appendChat(
        'sistema',
        formatUiText(langRef.current, 'msg.bsEnchantSuccess', { name: locItemName, level: nextLvl }),
        '#4ade80'
      );
    } else {
      sfx.playError();
      if (lapisia) {
        setInventory((prev) =>
          prev.flatMap((i) =>
            i.id === lapisia.id ? (i.qty > 1 ? [{ ...i, qty: i.qty - 1 }] : []) : [i]
          )
        );
      }
      appendChat(
        'sistema',
        formatUiText(langRef.current, 'msg.bsEnchantFail', { name: locItemName }),
        '#fca5a5'
      );
    }
  };

  const handleSellItem = (itemId: string) => {
    const item = inventory.find((i) => i.id === itemId);
    if (!item || item.equipped) {
      sfx.playError();
      appendChat('sistema', formatUiText(langRef.current, 'msg.bsUnequipToSell'), '#f87171');
      return;
    }
    const price =
      item.sellPrice ??
      (item.kind === 'weapon'
        ? 950
        : item.kind === 'armor'
          ? 800
          : item.kind === 'shield' || item.kind === 'helmet'
            ? 650
            : 120);
    sfx.playPotion();
    setPlayer((p) => ({ ...p, gold: p.gold + price }));
    setInventory((prev) =>
      prev.flatMap((i) => {
        if (i.id !== itemId) return [i];
        if (i.qty > 1) return [{ ...i, qty: i.qty - 1 }];
        return [];
      })
    );
    appendChat(
      'sistema',
      formatUiText(langRef.current, 'msg.bsSold', {
        name: translateItemName(item.name, langRef.current),
        price: price.toLocaleString(),
      }),
      '#fde047'
    );
  };

  const handleRecreateItem = (itemId: string) => {
    const item = inventory.find((i) => i.id === itemId);
    if (!item) return;
    if (player.gold < 2000) {
      sfx.playError();
      appendChat('sistema', formatUiText(langRef.current, 'msg.bsNeedGoldRecreate'), '#f87171');
      return;
    }
    const pool = ['+6 STR', '+6 INT', '+6 REC', '+6 DEX', '+6 WIS', '+5 LUC', '+5 ATK', '+5 DEF'];
    const a = pool[Math.floor(Math.random() * pool.length)];
    let b = pool[Math.floor(Math.random() * pool.length)];
    if (b === a) b = '+120 HP';
    const bonus = `${a}, ${b}`;
    sfx.playSpellCast();
    setPlayer((p) => ({ ...p, gold: p.gold - 2000 }));
    setInventory((prev) =>
      prev.map((i) => (i.id === itemId ? { ...i, recreateBonus: bonus } : i))
    );
    appendChat(
      'sistema',
      formatUiText(langRef.current, 'msg.bsRecreated', {
        name: translateItemName(item.name, langRef.current),
        bonus,
      }),
      '#93c5fd'
    );
  };

  const handleCreateGuild = (name: string) => {
    const clean = name.trim();
    if (clean.length < 3) {
      sfx.playError();
      appendChat('sistema', formatUiText(langRef.current, 'msg.guildNameShort'), '#f87171');
      return;
    }
    if (player.gold < 5000) {
      sfx.playError();
      appendChat('sistema', formatUiText(langRef.current, 'msg.guildNeedGold'), '#f87171');
      return;
    }
    sfx.playLevelUp();
    setPlayer((p) => ({ ...p, gold: p.gold - 5000 }));
    setGuild({
      created: true,
      name: clean,
      rank: 'Maestro de Gremio',
      notice: formatUiText(langRef.current, 'msg.guildDefaultNotice'),
      members: [
        {
          name: player.name,
          className: player.className,
          level: player.level,
          role: 'Maestro',
          online: true,
        },
      ],
    });
    appendChat('gremio', formatUiText(langRef.current, 'msg.guildFounded', { name: clean }), '#93c5fd');
  };

  const handleLeaveGuild = () => {
    sfx.playUiClick();
    setGuild({
      created: false,
      name: '',
      rank: 'Maestro de Gremio',
      notice: formatUiText(langRef.current, 'msg.guildDefaultNotice'),
      members: [],
    });
    appendChat('sistema', formatUiText(langRef.current, 'msg.guildDisbanded'), '#fbbf24');
  };

  const handleUpdateGuildNotice = (notice: string) => {
    sfx.playUiClick();
    setGuild((g) => ({ ...g, notice }));
    appendChat('gremio', formatUiText(langRef.current, 'msg.guildNoticeUpdated', { notice }), '#93c5fd');
  };

  useEffect(() => {
    if (playerDead) {
      setAutoMoveMode('none');
    }
  }, [playerDead]);

  const handleExitToCharacterSelect = () => {
    sfx.playUiClick();
    const wasDead = playerDead;
    setPlayerDead(false);
    setAutoMoveMode('none');
    setActiveNpc(null);
    setPortalModalState({ open: false, activePortalId: null });
    if (networkModeRef.current === 'online' || shaiyaClient.hasActiveSession) {
      void shaiyaClient.returnToCharacterSelect(wasDead).catch(() => {});
    }
    sfx.startMenuMusic('bgm_select01');
    setStage('character');
  };

  const handleExitGame = () => {
    sfx.playUiClick();
    setAutoMoveMode('none');
    void shaiyaClient.disconnect();
    networkModeRef.current = 'local';
    setNetworkMode('local');
    setActiveNpc(null);
    setPortalModalState({ open: false, activePortalId: null });
    setWindowStates(INITIAL_WINDOWS);
    sfx.startMenuMusic('bgm_login001');
    setStage('login');
  };

  const handlePlayerLocationTick = useCallback(
    (px: number, pz: number) => {
      if (activeMapId !== 1) return;
      setQuests((prev) => {
        let changed = false;
        const next = prev.map((q) => {
          if (q.status !== 'active' || !q.visitCoord) return q;
          const d = Math.hypot(px - q.visitCoord.x, pz - q.visitCoord.z);
          if (d <= q.visitCoord.radius) {
            changed = true;
            sfx.playUiClick();
            const qLoc = translateQuest(q, langRef.current);
            appendChat(
              'sistema',
              formatUiText(langRef.current, 'msg.questReady', { title: qLoc.title }),
              '#4ade80'
            );
            return { ...q, progress: q.goal, status: 'ready' as const, completed: true };
          }
          return q;
        });
        return changed ? next : prev;
      });
    },
    [activeMapId, appendChat]
  );

  const handleSendChat = (channel: Exclude<ChatChannel, 'todo'>, text: string) => {
    sfx.playUiClick();
    const cmd = text.trim().toLowerCase();
    if (cmd === '/sit' || cmd === '/sentar') {
      bridgeRef.current?.triggerEmote('sentar');
      pvpClient.sendEmote('sentar');
      return;
    }
    if (cmd === '/saludo' || cmd === '/wave') {
      bridgeRef.current?.triggerEmote('saludo');
      pvpClient.sendEmote('saludo');
      return;
    }
    if (cmd === '/suplicar' || cmd === '/bow' || cmd === '/reverencia') {
      bridgeRef.current?.triggerEmote('suplicar');
      pvpClient.sendEmote('suplicar');
      return;
    }
    if (cmd === '/triunfo' || cmd === '/victoria' || cmd === '/emocion') {
      bridgeRef.current?.triggerEmote('triunfo');
      pvpClient.sendEmote('triunfo');
      return;
    }
    if (cmd === '/provocar' || cmd === '/taunt') {
      bridgeRef.current?.triggerEmote('provocar');
      pvpClient.sendEmote('provocar');
      return;
    }
    if (cmd === '/mapa' || cmd === '/portales' || cmd === '/portal') {
      setPortalModalState({ open: true, activePortalId: null });
      return;
    }
    if (cmd === '/lago' || cmd === '/agua' || cmd === '/rio') {
      if (activeMapId !== 1) {
        handleTravelToMap(1, -216, 396, 'Río de Etain');
      } else {
        bridgeRef.current?.teleportTo(-216, 396);
        appendChat('sistema', formatUiText(langRef.current, 'msg.cmdTravelRiver'), '#60a5fa');
      }
      return;
    }
    if (cmd === '/cascada') {
      if (activeMapId !== 1) {
        handleTravelToMap(1, 108, 774, 'Cascada Oriental');
      } else {
        bridgeRef.current?.teleportTo(108, 774);
        appendChat('sistema', formatUiText(langRef.current, 'msg.cmdTravelWaterfall'), '#60a5fa');
      }
      return;
    }
    if (cmd === '/inicio' || cmd === '/apulune') {
      if (activeMapId !== 1) {
        handleTravelToMap(1, -205, 510, 'Beika');
      } else {
        bridgeRef.current?.teleportTo(-205, 510);
        appendChat('sistema', formatUiText(langRef.current, 'msg.cmdReturnVillage'), '#f2c94c');
      }
      return;
    }
    if (cmd === '/personaje') {
      setStage('character');
      return;
    }
    if (cmd === '/clear') {
      setChatMessages([]);
      return;
    }
    if (cmd === '/town' || cmd === '/pueblo') {
      executeTownRecall();
      return;
    }
    if (cmd === '/iclear') {
      if (networkMode === 'online') {
        shaiyaClient.sendInstantClearInventory();
      }
      setInventory((prev) => prev.filter((i) => i.equipped));
      appendChat('sistema', formatUiText(langRef.current, 'msg.cmdInvCleared'), '#fde047');
      return;
    }
    if (cmd === '/eclear') {
      if (networkMode === 'online') {
        shaiyaClient.sendInstantClearEquipment();
      }
      setInventory((prev) => prev.filter((i) => !i.equipped));
      appendChat('sistema', formatUiText(langRef.current, 'msg.cmdEquipCleared'), '#fde047');
      return;
    }
    if (cmd.startsWith('/cmove ')) {
      const parts = cmd.split(/\s+/);
      const mapNum = Number(parts[1]);
      if (!Number.isNaN(mapNum) && mapNum >= 0) {
        const destX = parts[2] !== undefined ? Number(parts[2]) : undefined;
        const destZ = parts[3] !== undefined ? Number(parts[3]) : undefined;
        handleTravelToMap(
          mapNum,
          Number.isFinite(destX) ? destX : undefined,
          Number.isFinite(destZ) ? destZ : undefined,
          `Map ${mapNum}`
        );
      } else {
        appendChat('sistema', formatUiText(langRef.current, 'msg.cmdCmoveUsage'), '#fca5a5');
      }
      return;
    }
    if (cmd.startsWith('/w ') || cmd.startsWith('/susurro ')) {
      const rest = text.trim().replace(/^\/(w|susurro)\s+/i, '');
      const spIdx = rest.indexOf(' ');
      const targetName = spIdx > 0 ? rest.slice(0, spIdx).trim() : '';
      const msgBody = spIdx > 0 ? rest.slice(spIdx + 1).trim() : '';
      const targetPeer = remotePlayers.find(
        (rp) => rp.name.toLowerCase() === targetName.toLowerCase()
      );
      if (!targetPeer || !msgBody) {
        appendChat(
          'sistema',
          '/w <Player> <msg>',
          '#fca5a5'
        );
        return;
      }
      pvpClient.sendWorldChat('whisper', msgBody, targetPeer.id);
      return;
    }
    const colorMap: Record<Exclude<ChatChannel, 'todo'>, string> = {
      normal: '#f8fafc',
      grupo: '#6ee7b7',
      gremio: '#93c5fd',
      sistema: '#f2c94c',
    };
    if (networkMode === 'online') {
      shaiyaClient.sendChat(channel, text);
    }
    if (channel === 'grupo') {
      if (partyState) {
        pvpClient.sendPartyChat(text);
        return;
      }
      appendChat('grupo', text, colorMap.grupo, player.name);
      return;
    }
    if (channel === 'normal') {
      pvpClient.sendWorldChat('normal', text);
    }
    appendChat(channel, text, colorMap[channel], player.name);
  };

  const handleCombatEvent = useCallback(
    (ev: {
      type: 'hit' | 'kill' | 'miss' | 'no_target' | 'hurt';
      mobId?: number;
      mobName?: string;
      damage?: number;
      expGain?: number;
    }) => {
      const locMob = ev.mobName ? translateMobName(ev.mobName, langRef.current) : '';
      if (ev.type === 'no_target') {
        appendChat('sistema', formatUiText(langRef.current, 'msg.noMobNear'), '#fca5a5');
        return;
      }
      if (ev.type === 'hit') {
        const hitText =
          langRef.current === 'en'
            ? `You hit ${locMob} for ${ev.damage} damage.`
            : langRef.current === 'ro'
              ? `Lovești ${locMob} pentru ${ev.damage} daune.`
              : `Golpeas a ${locMob} por ${ev.damage} de daño.`;
        appendChat('sistema', hitText, '#fef08a');
      } else if (ev.type === 'hurt') {
        setPlayer((p) => {
          if (p.hp <= 0) return p;
          const nextHp = Math.max(0, p.hp - Math.max(1, (ev.damage ?? 6) - Math.floor(p.def * 0.25)));
          if (nextHp <= 0) {
            setPlayerDead(true);
            setLiveAppearance((ap) => (ap.mounted ? { ...ap, mounted: false } : ap));
            sfx.playError();
            appendChat('sistema', formatUiText(langRef.current, 'msg.diedCombat'), '#f87171');
            return { ...p, hp: 0, death: p.death + 1 };
          }
          return { ...p, hp: nextHp };
        });
      } else if (ev.type === 'kill') {
        const expGain = ev.expGain ?? 420;
        setBlessingPoints((bp) => ({
          ...bp,
          [playerFaction]: bp[playerFaction] + Math.max(15, Math.round(expGain * 0.08)),
        }));
        appendChat(
          'sistema',
          formatUiText(langRef.current, 'msg.killedMob', {
            mob: locMob,
            exp: expGain.toLocaleString(),
            gold: 0,
          }),
          '#4ade80'
        );
        setPlayer((p) => {
          const totalExp = p.exp + expGain;
          if (totalExp >= p.maxExp) {
            sfx.playLevelUp();
            return {
              ...p,
              level: p.level + 1,
              exp: totalExp - p.maxExp,
              maxExp: Math.round(p.maxExp * 1.45),
              usableStatPoints: p.usableStatPoints + 7,
              usableSkillPoints: p.usableSkillPoints + 3,
              maxHp: p.maxHp + 28,
              hp: p.maxHp + 28,
              maxMp: p.maxMp + 34,
              mp: p.maxMp + 34,
              kill: p.kill + 1,
            };
          }
          return { ...p, exp: totalExp, kill: p.kill + 1 };
        });

        const mobNorm = normalizeStr(ev.mobName ?? '');
        setQuests((qs) =>
          qs.map((q) => {
            if (q.status !== 'active' || !q.targetKeywords) return q;
            const matches = q.targetKeywords.some((kw) => mobNorm.includes(kw));
            if (!matches) return q;
            const nextProg = Math.min(q.goal, q.progress + 1);
            const nowDone = nextProg >= q.goal;
            const qLoc = translateQuest(q, langRef.current);
            if (nowDone) {
              appendChat(
                'sistema',
                formatUiText(langRef.current, 'msg.questReady', { title: qLoc.title }),
                '#4ade80'
              );
            }
            return {
              ...q,
              progress: nextProg,
              status: nowDone ? 'ready' : 'active',
              completed: nowDone,
            };
          })
        );
      }
    },
    [appendChat, playerFaction]
  );

  const hpPotQty = inventory.find((i) => i.id === 'inv_hp_pot')?.qty ?? 0;
  const mpPotQty = inventory.find((i) => i.id === 'inv_mp_pot')?.qty ?? 0;
  const equippedMountItem = inventory.find(
    (i) => i.kind === 'mount' && i.mountId && i.mountId === liveAppearance.mountId
  );
  const firstOwnedMount = inventory.find((i) => i.kind === 'mount' && i.mountId);

  const selectedRemotePlayer = selectedRemotePlayerId
    ? remotePlayers.find((rp) => rp.id === selectedRemotePlayerId) ?? null
    : null;
  const partyMemberIds = useMemo(
    () => (partyState ? partyState.members.map((m) => m.id) : []),
    [partyState]
  );
  const selectedRemoteInMyParty = Boolean(
    selectedRemotePlayer && partyState?.members.some((m) => m.id === selectedRemotePlayer.id)
  );
  const selectedRemoteCanAttack = Boolean(
    selectedRemotePlayer &&
      !selectedRemotePlayer.dead &&
      ((selectedRemotePlayer.faction !== playerFaction && !selectedRemoteInMyParty) ||
        (activeDuelOpponentId === selectedRemotePlayer.id && activeDuel?.status === 'active'))
  );
  const selectedRemoteCanHeal = Boolean(
    selectedRemotePlayer &&
      !selectedRemotePlayer.dead &&
      activeDuelOpponentId !== selectedRemotePlayer.id &&
      (selectedRemotePlayer.faction === playerFaction || selectedRemoteInMyParty)
  );

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#0e0c09]">
      <OfflineIndicator />
      {/* 3D Shaiya World */}
      <ShaiyaWorldCanvas
        started={started}
        dead={playerDead}
        mapId={activeMapId}
        arrivalTrigger={arrivalTrigger}
        joystickRef={joystickRef}
        floatingJoystickEnabled={touchControlsEnabled}
        selectedMobId={selectedMobId}
        remotePlayers={remotePlayers}
        selectedRemotePlayerId={selectedRemotePlayerId}
        activeDuelOpponentId={activeDuelOpponentId}
        partyMemberIds={partyMemberIds}
        localFaction={playerFaction}
        cameraSensitivity={cameraSensitivity}
        resolutionScale={RESOLUTION_SCALE_MAP[resolutionPreset]}
        appearance={liveAppearance}
        quests={quests}
        onSelectMob={(mobId) => {
          setSelectedMobId(mobId);
          if (mobId !== null) setSelectedRemotePlayerId(null);
        }}
        onSelectRemotePlayer={(playerId) => {
          setSelectedRemotePlayerId(playerId);
          setWhisperOpen(false);
          if (playerId !== null) setSelectedMobId(null);
        }}
        onSelectNpc={(npc) => setActiveNpc(npc)}
        onOpenPortal={(portal) =>
          setPortalModalState({ open: true, activePortalId: portal.id })
        }
        onRequestMapTravel={handleTravelToMap}
        onPlayerLocationTick={handlePlayerLocationTick}
        onPlayerMove={(x, y, z, yaw, anim) => {
          liveWorldPosRef.current = { x, y, z, yaw, mapId: activeMapId };
          if (networkMode === 'online') {
            shaiyaClient.sendMove(x, y, z, yaw);
          }
          pvpClient.sendMove(
            activeMapId,
            x,
            y,
            z,
            yaw,
            anim ?? 'IDLE',
            Boolean(liveAppearance.mounted)
          );
        }}
        onProjectedTags={setMobTags}
        onProjectedRemotePlayers={setRemotePlayerTags}
        onProjectedWorldMarkers={(npcs, portals) => {
          setNpcTags(npcs);
          setPortalTags(portals);
        }}
        onMinimapUpdate={(p, m) => {
          setMinimapPlayer(p);
          setMinimapMarkers(m);
        }}
        onMinimapReady={(url, hHalf) => setMinimapInfo({ url, hHalf })}
        onSwimStateChange={setSwimming}
        onAutoDismount={() => {
          setLiveAppearance((prev) => (prev.mounted ? { ...prev, mounted: false } : prev));
          appendChat('sistema', formatUiText(langRef.current, 'msg.dismountedWater'), '#60a5fa');
        }}
        onEmoteFeedback={(msg) => appendChat('sistema', msg, '#e2e8f0')}
        autoMoveMode={autoMoveMode}
        onCancelAutoMove={() => setAutoMoveMode('none')}
        onPvpAttackDispatch={(targetId, req) => {
          pvpClient.sendPvpAttack({
            targetId,
            skillId: req.skillId,
            skillName: req.skillName ?? L('Ataque', 'Attack', 'Atac'),
            style: req.attackStyle,
            rawDamage: req.damage,
          });
        }}
        onCombatEvent={handleCombatEvent}
        bridgeRef={bridgeRef}
      />

      {/* Overhead Projected Mob, NPC & Portal NameTags */}
      {started && (
        <div className="pointer-events-none fixed inset-0 z-10 overflow-hidden">
          {mobTags.map((tag) => {
            if (!tag.visible) return null;
            const color = tag.hitRecently
              ? '#fca5a5'
              : tag.passive
                ? '#bbf7d0'
                : levelColorHex(tag.level, player.level);
            const hpPct = Math.max(0, Math.min(100, (tag.hp / tag.maxHp) * 100));
            const distScale = tag.selected
              ? 1
              : Math.max(0.76, Math.min(1, 1.05 - tag.dist * 0.01));
            const distOpacity = tag.selected
              ? 1
              : tag.dist <= 18
                ? 0.96
                : Math.max(0.35, 1 - (tag.dist - 18) / 14);
            return (
              <div
                key={`mob-${tag.id}`}
                style={{
                  transform: `translate3d(${tag.screenX}px, ${tag.screenY}px, 0) translate(-50%, -100%) scale(${distScale})`,
                  opacity: distOpacity,
                }}
                className="absolute top-0 left-0 flex flex-col items-center origin-bottom"
              >
                <span
                  style={{ color }}
                  className="text-[9.5px] leading-none font-medium drop-shadow-[0_1px_2px_rgba(0,0,0,1)] whitespace-nowrap"
                >
                  {tag.passive
                    ? translateMobName(tag.name, lang)
                    : `${translateMobName(tag.name, lang)} ${t('common.levelShort')}${tag.level}`}
                </span>
                {tag.selected && (
                  <>
                    <div className="w-11 h-1 bg-black/85 border border-[#5f4d2c] mt-0.5 overflow-hidden">
                      <div
                        className="h-full bg-[#dc2626]"
                        style={{ width: `${hpPct}%` }}
                      />
                    </div>
                    <span className="text-[8.5px] text-[#ffd86b] leading-none mt-0.5">▼</span>
                  </>
                )}
              </div>
            );
          })}

          {npcTags.map((nt) => {
            if (!nt.visible) return null;
            const op = nt.dist <= 24 ? 0.98 : Math.max(0.4, 1 - (nt.dist - 24) / 14);
            const locNpcTag = translateProjectedNpcTag(nt.id, nt.name, nt.title, lang);
            return (
              <div
                key={`npc-${nt.id}`}
                style={{
                  transform: `translate3d(${nt.screenX}px, ${nt.screenY}px, 0) translate(-50%, -100%)`,
                  opacity: op,
                }}
                className="absolute top-0 left-0 flex flex-col items-center origin-bottom"
              >
                {nt.questBadge && (
                  <span
                    className={`text-sm font-black leading-none mb-0.5 drop-shadow-[0_2px_3px_#000] ${
                      nt.questBadge === '?' ? 'text-[#4ade80]' : 'text-[#facc15]'
                    }`}
                  >
                    {nt.questBadge}
                  </span>
                )}
                <span className="text-[10px] leading-none font-semibold text-[#7dd3fc] drop-shadow-[0_1px_2px_rgba(0,0,0,1)] whitespace-nowrap">
                  {locNpcTag.name}
                </span>
                <span className="text-[8.5px] leading-none text-[#bae6fd] drop-shadow-[0_1px_2px_rgba(0,0,0,1)] whitespace-nowrap mt-0.5">
                  {locNpcTag.title}
                </span>
              </div>
            );
          })}

          {portalTags.map((pt) => {
            if (!pt.visible) return null;
            const op = pt.dist <= 28 ? 0.98 : Math.max(0.4, 1 - (pt.dist - 28) / 17);
            return (
              <div
                key={`ptl-${pt.id}`}
                style={{
                  transform: `translate3d(${pt.screenX}px, ${pt.screenY}px, 0) translate(-50%, -100%)`,
                  opacity: op,
                }}
                className="absolute top-0 left-0 flex flex-col items-center origin-bottom"
              >
                <span className="text-[10px] leading-none font-bold text-[#e9d5ff] bg-[#3b0764]/75 border border-[#c084fc]/70 px-1.5 py-0.5 rounded drop-shadow whitespace-nowrap">
                  ✦ {translateProjectedPortalName(pt.name, lang)}
                </span>
              </div>
            );
          })}

          {remotePlayerTags.map((rt) => {
            if (!rt.visible) return null;
            const hpPct = Math.max(0, Math.min(100, (rt.hp / Math.max(1, rt.maxHp)) * 100));
            const nameCol = rt.inDuelWithMe
              ? '#fde047'
              : rt.inMyParty
                ? '#4ade80'
                : rt.isEnemyFaction
                  ? '#f87171'
                  : '#60a5fa';
            return (
              <button
                key={`rp-${rt.id}`}
                type="button"
                onClick={() => {
                  sfx.playUiClick();
                  setSelectedMobId(null);
                  setSelectedRemotePlayerId(rt.id);
                }}
                style={{
                  transform: `translate3d(${rt.screenX}px, ${rt.screenY}px, 0) translate(-50%, -100%)`,
                }}
                className="pointer-events-auto absolute top-0 left-0 flex flex-col items-center origin-bottom cursor-pointer"
              >
                <span
                  style={{ color: nameCol }}
                  className="text-[10px] leading-none font-bold drop-shadow-[0_1px_2px_rgba(0,0,0,1)] whitespace-nowrap"
                >
                  {rt.inMyParty ? `[${t('world.playersGroupBtn')}] ` : ''}[
                  {rt.faction === 'luz'
                    ? L('Luz', 'Light', 'Lumină')
                    : L('Furia', 'Fury', 'Furie')}
                  ] {rt.name} {t('common.levelShort')}
                  {rt.level}
                </span>
                {(rt.selected || rt.inDuelWithMe || rt.inMyParty || rt.isEnemyFaction) && (
                  <div className="w-14 h-1.5 bg-black/85 border border-[#7c653b] mt-0.5 overflow-hidden">
                    <div
                      className={`h-full ${
                        rt.inDuelWithMe
                          ? 'bg-[#eab308]'
                          : rt.inMyParty
                            ? 'bg-[#22c55e]'
                            : rt.isEnemyFaction
                              ? 'bg-[#ef4444]'
                              : 'bg-[#3b82f6]'
                      }`}
                      style={{ width: `${hpPct}%` }}
                    />
                  </div>
                )}
                {rt.selected && (
                  <span className="text-[9px] text-[#ffd86b] leading-none mt-0.5">▼</span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* Startup Screens: Login -> Faction (if unchosen) -> Character Select */}
      {stage !== 'world' && (
        <StartupScreens
          stage={stage}
          savedUser={savedUser}
          chosenFaction={chosenFaction}
          characters={characters}
          selectedCharacterId={selectedCharacterId}
          networkMode={networkMode}
          onLoginSubmit={async (username, password, _remember, endpoint: ShaiyaEndpointConfig) => {
            const session = await shaiyaClient.connectAndLogin(username, password, endpoint);
            networkModeRef.current = 'online';
            setNetworkMode('online');
            setSavedUser(session.username);
            setChosenFaction(session.faction);
            setCharacters(session.characters);
            setSelectedCharacterId(session.characters[0]?.id ?? null);
            setStage(session.faction ? 'character' : 'faction');
          }}
          onOfflineLogin={(username) => {
            const localAcc = loadStoredAccount();
            networkModeRef.current = 'local';
            setNetworkMode('local');
            setSavedUser(username);
            setChosenFaction(localAcc.chosenFaction);
            setCharacters(localAcc.characters);
            setSelectedCharacterId(localAcc.selectedCharacterId);
            setStage(localAcc.chosenFaction ? 'character' : 'faction');
          }}
          onSelectFaction={async (faction) => {
            if (networkMode === 'online') {
              await shaiyaClient.selectFaction(faction);
            }
            setChosenFaction(faction);
            const firstOfFaction = characters.find((c) => c.faction === faction);
            setSelectedCharacterId(firstOfFaction ? firstOfFaction.id : null);
            setStage('character');
          }}
          onSelectCharacter={(charId) => {
            setSelectedCharacterId(charId);
          }}
          onCreateCharacter={async (name, option: RaceClassOption, prefixOverride?: CharacterPrefix) => {
            const usedSlots = new Set(
              characters
                .map((c) => c.slot)
                .filter((s): s is number => typeof s === 'number' && s >= 0 && s <= 4)
            );
            let freeSlot = 0;
            while (usedSlots.has(freeSlot) && freeSlot < 5) freeSlot++;
            if (freeSlot >= 5) freeSlot = characters.length % 5;

            if (networkMode === 'online') {
              const serverCreated = await shaiyaClient.createCharacter(freeSlot, name, option, prefixOverride);
              setCharacters((prev) => {
                const exists = prev.some((c) => c.id === serverCreated.id);
                return exists
                  ? prev.map((c) => (c.id === serverCreated.id ? serverCreated : c))
                  : [...prev, serverCreated];
              });
              setSelectedCharacterId(serverCreated.id);
              return;
            }

            const created: SavedCharacter = {
              id: `char-${Date.now()}`,
              slot: freeSlot,
              name,
              faction: option.faction,
              raceLabel: option.raceLabel,
              className: option.className,
              mode: 'MAXIMO',
              level: 1,
              prefix: prefixOverride ?? option.prefix,
              weaponUrl: option.weaponUrl,
              weaponClass: option.weaponClass,
              shieldUrl: option.shieldUrl,
              armorTier: option.armorTier,
              helmetEnabled: false,
              optionId: option.id,
            };
            setCharacters((prev) => [...prev, created]);
            setSelectedCharacterId(created.id);
          }}
          onDeleteCharacter={async (charId) => {
            const target = characters.find((c) => c.id === charId);
            if (networkMode === 'online') {
              await shaiyaClient.deleteCharacter(charId, target?.serverCharId);
            }
            setCharacters((prev) => {
              const remaining = prev.filter((c) => c.id !== charId);
              if (selectedCharacterId === charId) {
                const nextMatch = remaining.find((c) => c.faction === (chosenFaction ?? 'luz'));
                setSelectedCharacterId(nextMatch ? nextMatch.id : null);
              }
              return remaining;
            });
          }}
          onChangeFactionRequest={() => {
            setStage('faction');
          }}
          onBackToLogin={() => {
            void shaiyaClient.disconnect();
            networkModeRef.current = 'local';
            setNetworkMode('local');
            setStage('login');
          }}
          onEnterWorld={async () => {
            if (activeSavedChar) {
              const isOnlineSession = networkModeRef.current === 'online' || shaiyaClient.hasActiveSession;
              if (isOnlineSession) {
                await shaiyaClient.enterWorld(activeSavedChar.id, activeSavedChar.serverCharId);
                networkModeRef.current = 'online';
                setNetworkMode('online');
              }
              applyCharacterToPlayer(activeSavedChar);
              const srvLabel =
                isOnlineSession
                  ? `Shaiya ${shaiyaClient.getEndpoint().host}`
                  : 'Shaiya JeClan (Local)';
              setPlayer((p) => ({ ...p, server: srvLabel }));
              setChatMessages([
                {
                  id: `welcome-${Date.now()}`,
                  channel: 'sistema',
                  text:
                    networkMode === 'online'
                      ? `[${shaiyaClient.getEndpoint().host}] ${formatUiText(langRef.current, 'msg.welcomeWorld', {
                          map: translateMapName(activeMapConfig.name, langRef.current),
                          name: activeSavedChar.name,
                        })}`
                      : `[Shaiya Dragon] ${formatUiText(langRef.current, 'msg.welcomeWorld', {
                          map: translateMapName(activeMapConfig.name, langRef.current),
                          name: activeSavedChar.name,
                        })}`,
                  color: '#d9d9d9',
                  timestamp: '16:25',
                },
                ...INITIAL_CHAT.slice(1),
              ]);
            }
            sfx.startWorldAudio();
            setStage('world');
          }}
        />
      )}

      {/* Active In-Game HUD */}
      {started && (
        <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between hud-safe-inset">
          {/* Top Zone */}
          <div className="flex flex-col gap-1">
            {/* Top Row (matches Current Device on >=620px / mobile landscape) */}
            <div className="flex items-start justify-between gap-1.5 lg:gap-2">
              <div className="flex flex-col items-start gap-1 shrink-0">
                <PlayerHudFrame
                  player={player}
                  prefix={liveAppearance.prefix}
                  onClickPortrait={() => toggleWindow('status')}
                />

                {/* Party (Grupo) Member HUD */}
                {partyState && partyState.members.length > 1 && (
                  <div className="pointer-events-auto w-[176px] sm:w-[210px] rounded bg-[#13110c]/92 border border-[#3d7a4f] p-1.5 shadow-lg space-y-1">
                    <div className="flex items-center justify-between border-b border-[#2c4a35] pb-0.5">
                      <span className="text-[9.5px] font-bold text-[#6ee7b7] tracking-wide uppercase">
                        {t('world.partyTitle', { count: partyState.members.length })}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          sfx.playUiClick();
                          pvpClient.sendPartyLeave();
                        }}
                        className="text-[9px] px-1.5 py-0.5 rounded bg-[#3b1515] border border-[#7f1d1d] text-[#fecaca] hover:bg-[#521b1b]"
                        title={L('Salir del grupo', 'Leave party', 'Părăsește grupul')}
                      >
                        {t('world.partyLeaveBtn')}
                      </button>
                    </div>
                    <div className="space-y-1 max-h-[160px] overflow-y-auto">
                      {partyState.members
                        .filter((m) => m.id !== pvpPlayerId)
                        .map((m) => {
                          const hpPct = Math.max(0, Math.min(100, (m.hp / Math.max(1, m.maxHp)) * 100));
                          const isLeader = partyState.leaderId === m.id;
                          const amLeader = partyState.leaderId === pvpPlayerId;
                          const sameMap = m.mapId === activeMapId;
                          return (
                            <div
                              key={m.id}
                              className={`flex items-center gap-1 rounded px-1 py-0.5 border transition-colors ${
                                selectedRemotePlayerId === m.id
                                  ? 'bg-[#1a2e22] border-[#4ade80]'
                                  : 'bg-black/45 border-[#3f3522] hover:border-[#6ee7b7]/60'
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  if (!sameMap) {
                                    const remoteMapName = translateMapName(getMapConfig(m.mapId).name, lang);
                                    appendChat(
                                      'grupo',
                                      L(
                                        `${m.name} está en ${remoteMapName}.`,
                                        `${m.name} is in ${remoteMapName}.`,
                                        `${m.name} se află în ${remoteMapName}.`
                                      ),
                                      '#fde047'
                                    );
                                    return;
                                  }
                                  sfx.playUiClick();
                                  setSelectedMobId(null);
                                  setSelectedRemotePlayerId(m.id);
                                }}
                                className="flex-1 min-w-0 text-left"
                              >
                                <div className="flex items-center justify-between gap-1 text-[9.5px] leading-tight">
                                  <span className="font-semibold text-[#ecfdf5] truncate">
                                    {isLeader ? '★ ' : ''}
                                    {m.name}
                                  </span>
                                  <span className="text-[8.5px] text-[#a7f3d0] shrink-0">
                                    {t('common.levelShort')}
                                    {m.level} {sameMap ? '' : `· M${m.mapId}`}
                                  </span>
                                </div>
                                <div className="mt-0.5 h-1.5 w-full bg-[#1a0b0b] border border-[#465947] overflow-hidden rounded-[1px]">
                                  <div
                                    className={`h-full transition-[width] duration-150 ${
                                      m.dead ? 'bg-slate-600' : 'bg-[#22c55e]'
                                    }`}
                                    style={{ width: `${hpPct}%` }}
                                  />
                                </div>
                              </button>
                              {amLeader && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    sfx.playUiClick();
                                    pvpClient.sendPartyKick(m.id);
                                  }}
                                  title={L(`Expulsar a ${m.name}`, `Kick ${m.name}`, `Dă afară pe ${m.name}`)}
                                  className="text-[10px] px-1 text-[#fca5a5] hover:text-white"
                                >
                                  ×
                                </button>
                              )}
                            </div>
                          );
                        })}
                    </div>
                  </div>
                )}
              </div>

              <div className="hidden min-[620px]:flex flex-col items-center gap-1 flex-1 pt-0.5 min-w-0">
                <GoddessBlessingBar
                  luzPoints={blessingPoints.luz}
                  furiaPoints={blessingPoints.furia}
                  playerFaction={playerFaction}
                />
                <SkillHotbar
                  skills={skills}
                  slotSkillIds={hotbarSlots}
                  barPage={barPage}
                  collapsed={barCollapsed}
                  cooldowns={cooldowns}
                  playerMp={player.mp}
                  playerSp={player.sp}
                  hpPotQty={hpPotQty}
                  mpPotQty={mpPotQty}
                  onTogglePage={() => setBarPage((p) => (p === 1 ? 2 : 1))}
                  onToggleCollapse={() => setBarCollapsed((c) => !c)}
                  onTriggerSkill={triggerSkill}
                  onUseQuickPotion={useQuickPotion}
                />
              </div>

              <div className="relative flex flex-col items-end gap-1 shrink-0">
                <MinimapWidget
                  playerPos={minimapPlayer}
                  markers={minimapMarkers}
                  minimapUrl={minimapInfo.url}
                  hHalf={minimapInfo.hHalf}
                  mapName={activeMapConfig.name}
                  onExpandMap={() => {
                    sfx.playUiClick();
                    setPortalModalState({ open: true, activePortalId: null });
                  }}
                />
                <div className="pointer-events-auto flex flex-wrap justify-end items-center gap-1">
                  {swimming && (
                    <span className="text-[9px] lg:text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[#0c4a6e]/85 border border-[#38bdf8] text-[#e0f2fe]">
                      {L('Nadando', 'Swimming', 'Înot')}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      sfx.playUiClick();
                      setPlayersPanelOpen((o) => !o);
                    }}
                    className={`text-[9.5px] lg:text-[10px] px-1.5 lg:px-2 py-0.5 lg:py-1 rounded border whitespace-nowrap ${
                      playersPanelOpen
                        ? 'bg-[#1c3525]/95 border-[#4ade80] text-[#bbf7d0]'
                        : 'bg-[#1a1813]/85 border-[#7c653b] text-[#f3ead3] hover:border-[#f4c553]'
                    }`}
                    title={t('minimap.nearbyPlayersTitle')}
                  >
                    {t('world.playersTitle', { count: remotePlayers.length })}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      sfx.playUiClick();
                      setPortalModalState({ open: true, activePortalId: null });
                    }}
                    className="text-[9.5px] lg:text-[10px] px-1.5 lg:px-2 py-0.5 lg:py-1 rounded bg-[#2d1842]/85 border border-[#a855f7] text-[#e9d5ff] hover:border-[#d8b4fe] whitespace-nowrap"
                    title={t('minimap.worldMapTitle')}
                  >
                    {L('Mapa / Portales', 'Map / Portals', 'Hartă / Portaluri')}
                  </button>
                  {activeMapId === 1 ? (
                    <button
                      type="button"
                      onClick={() => {
                        sfx.playUiClick();
                        bridgeRef.current?.teleportTo(-216, 396);
                      }}
                      className="text-[9.5px] lg:text-[10px] px-1.5 lg:px-2 py-0.5 lg:py-1 rounded bg-black/70 border border-[#6e562b] text-[#bae6fd] hover:border-[#38bdf8] whitespace-nowrap"
                      title={L(
                        'Ir al río de Bosque Ráfaga para nadar',
                        'Go to Gliter Forest river to swim',
                        'Mergi la râul din Pădurea Rafală pentru a înota'
                      )}
                    >
                      {L('Río', 'River', 'Râu')}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        sfx.playUiClick();
                        handleTravelToMap(1, -205, 510, translateMapName('Beika', lang));
                      }}
                      className="text-[9.5px] lg:text-[10px] px-1.5 lg:px-2 py-0.5 lg:py-1 rounded bg-black/70 border border-[#6e562b] text-[#fde68a] hover:border-[#f4c553] whitespace-nowrap"
                      title={L('Volver a Beika (Mapa 1)', 'Return to Beika (Map 1)', 'Întoarce-te la Beika (Harta 1)')}
                    >
                      Beika
                    </button>
                  )}
                </div>

                {/* Nearby / Online Map Players Drawer */}
                {playersPanelOpen && (
                  <div className="pointer-events-auto shaiya-panel w-[min(270px,86vw)] rounded p-2 border border-[#8e6f38] bg-[#14110d]/95 shadow-2xl space-y-1.5 z-30">
                    <div className="flex items-center justify-between border-b border-[#4c3e25] pb-1">
                      <span className="text-[11px] font-bold text-[#f6d57a]">
                        {L(
                          `Jugadores en ${translateMapName(activeMapConfig.name, lang)} (${remotePlayers.length})`,
                          `Players in ${translateMapName(activeMapConfig.name, lang)} (${remotePlayers.length})`,
                          `Jucători în ${translateMapName(activeMapConfig.name, lang)} (${remotePlayers.length})`
                        )}
                      </span>
                      <button
                        type="button"
                        onClick={() => setPlayersPanelOpen(false)}
                        className="text-xs px-1 text-[#d6ccb2] hover:text-white"
                      >
                        ×
                      </button>
                    </div>
                    {remotePlayers.length === 0 ? (
                      <p className="text-[10px] text-[#b8ae96] py-2 text-center">
                        {t('world.playersEmpty')}
                      </p>
                    ) : (
                      <div className="max-h-48 overflow-y-auto space-y-1">
                        {remotePlayers.map((rp) => {
                          const dist = Math.round(
                            Math.hypot(
                              rp.x - liveWorldPosRef.current.x,
                              rp.z - liveWorldPosRef.current.z
                            )
                          );
                          const inParty = Boolean(partyState?.members.some((m) => m.id === rp.id));
                          const isEnemy = rp.faction !== playerFaction;
                          return (
                            <div
                              key={rp.id}
                              className="rounded bg-black/55 border border-[#4c3e25] px-2 py-1 space-y-1"
                            >
                              <div className="flex items-center justify-between gap-1 text-[10.5px]">
                                <div className="flex items-center gap-1 min-w-0">
                                  <span
                                    className={`text-[8.5px] font-bold px-1 rounded ${
                                      rp.faction === 'luz'
                                        ? 'bg-[#1e3a8a] text-[#bfdbfe]'
                                        : 'bg-[#7f1d1d] text-[#fecaca]'
                                    }`}
                                  >
                                    {rp.faction === 'luz'
                                      ? L('LUZ', 'LIGHT', 'LUM')
                                      : L('FUR', 'FURY', 'FUR')}
                                  </span>
                                  <span className="font-bold text-[#f3ead3] truncate">
                                    {rp.name}
                                  </span>
                                </div>
                                <span className="text-[9.5px] text-[#cbd5e1] shrink-0">
                                  {t('common.levelShort')}
                                  {rp.level} · {dist}m
                                </span>
                              </div>
                              <div className="flex flex-wrap items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    sfx.playUiClick();
                                    setSelectedMobId(null);
                                    setSelectedRemotePlayerId(rp.id);
                                    setPlayersPanelOpen(false);
                                  }}
                                  className="text-[9.5px] px-1.5 py-0.5 rounded bg-[#2b2316] border border-[#7c653b] text-[#fde68a] hover:border-[#f4c553]"
                                >
                                  {L('Seleccionar', 'Select', 'Selectează')}
                                </button>
                                {!inParty && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      sfx.playUiClick();
                                      pvpClient.sendPartyInvite(rp.id);
                                    }}
                                    className="text-[9.5px] px-1.5 py-0.5 rounded bg-[#143321] border border-[#22c55e] text-[#bbf7d0] hover:bg-[#19442b]"
                                  >
                                    + {t('world.playersGroupBtn')}
                                  </button>
                                )}
                                {!activeDuel && !rp.dead && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      sfx.playUiClick();
                                      pvpClient.sendDuelInvite(rp.id);
                                    }}
                                    className="text-[9.5px] px-1.5 py-0.5 rounded bg-[#3b290c] border border-[#ca8a04] text-[#fef08a] hover:bg-[#4e3610]"
                                  >
                                    ⚔ {t('world.playersDuelBtn')}
                                  </button>
                                )}
                                {isEnemy && !inParty && !rp.dead && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      sfx.playUiClick();
                                      setSelectedMobId(null);
                                      setSelectedRemotePlayerId(rp.id);
                                      setPlayersPanelOpen(false);
                                    }}
                                    className="text-[9.5px] px-1.5 py-0.5 rounded bg-[#5c1616] border border-[#ef4444] text-[#fee2e2]"
                                  >
                                    {t('touch.attack')}
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Narrow Portrait Skillbar Row (<620px only) */}
            <div className="flex min-[620px]:hidden flex-col items-center gap-1">
              <GoddessBlessingBar
                luzPoints={blessingPoints.luz}
                furiaPoints={blessingPoints.furia}
                playerFaction={playerFaction}
              />
              <SkillHotbar
                skills={skills}
                slotSkillIds={hotbarSlots}
                barPage={barPage}
                collapsed={barCollapsed}
                cooldowns={cooldowns}
                playerMp={player.mp}
                playerSp={player.sp}
                hpPotQty={hpPotQty}
                mpPotQty={mpPotQty}
                onTogglePage={() => setBarPage((p) => (p === 1 ? 2 : 1))}
                onToggleCollapse={() => setBarCollapsed((c) => !c)}
                onTriggerSkill={triggerSkill}
                onUseQuickPotion={useQuickPotion}
              />
            </div>

            {/* Selected Remote Player Target Frame & Active Duel Banner */}
            {(selectedRemotePlayer || activeDuel || duelResult) && (
              <div className="flex flex-col items-center gap-1.5 px-2 pt-0.5">
                {activeDuel && (
                  <div
                    className={`pointer-events-auto shaiya-panel rounded px-3 py-1.5 border flex items-center gap-3 shadow-lg ${
                      activeDuel.status === 'active'
                        ? 'border-[#ef4444] bg-[#2a0b0b]/95'
                        : 'border-[#eab308] bg-[#241a08]/95'
                    }`}
                  >
                    {activeDuel.status === 'countdown' ? (
                      <div className="flex items-center gap-2.5">
                        <span className="text-xs font-bold text-[#fde047] tracking-wide">
                          ⚔ {t('world.duelCountdownTitle', { seconds: activeDuel.secondsLeft })}
                        </span>
                        <div className="w-24 h-2 bg-black/80 border border-[#785c23] rounded-sm overflow-hidden">
                          <div
                            className="h-full bg-[#facc15] transition-all duration-300"
                            style={{ width: `${((5 - activeDuel.secondsLeft) / 5) * 100}%` }}
                          />
                        </div>
                        <span className="text-[10px] text-[#e5dec9] hidden sm:inline">
                          {activeDuel.p1Name} vs {activeDuel.p2Name}
                        </span>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-[#fca5a5] tracking-wide">
                          ⚔ {t('world.duelActiveTitle')} · {activeDuel.p1Name} vs {activeDuel.p2Name}
                        </span>
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        sfx.playUiClick();
                        pvpClient.sendDuelForfeit();
                      }}
                      className="text-[10px] px-2 py-0.5 rounded bg-[#4c1414] border border-[#b91c1c] text-[#fecaca] hover:bg-[#6b1a1a]"
                    >
                      {t('world.duelSurrenderBtn')}
                    </button>
                  </div>
                )}

                {duelResult && !activeDuel && (
                  <div className="pointer-events-auto shaiya-panel rounded px-3 py-1.5 border border-[#facc15] bg-[#1a1508]/95 text-xs font-bold text-[#fde68a] shadow-lg">
                    {duelResult.winnerId === pvpPlayerId
                      ? `${t('world.duelResultWin')} (${duelResult.loserName})`
                      : `${t('world.duelResultLose')} · ${duelResult.winnerName} vs ${duelResult.loserName}`}
                  </div>
                )}

                {selectedRemotePlayer && (
                  <div className="pointer-events-auto shaiya-panel rounded px-2.5 py-1.5 border border-[#7b6538] bg-[#13100c]/95 flex flex-col gap-1.5 shadow-lg max-w-[96vw]">
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="flex flex-col min-w-[140px]">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`text-[9px] font-bold px-1 py-0.2 rounded ${
                              selectedRemotePlayer.faction === 'luz'
                                ? 'bg-[#1e3a8a] text-[#bfdbfe]'
                                : 'bg-[#7f1d1d] text-[#fecaca]'
                            }`}
                          >
                            {selectedRemotePlayer.faction === 'luz'
                              ? L('LUZ', 'LIGHT', 'LUMINĂ')
                              : L('FURIA', 'FURY', 'FURIE')}
                          </span>
                          <span className="text-xs font-bold text-[#f3ead3]">
                            {selectedRemotePlayer.name}
                          </span>
                          <span className="text-[10px] text-[#d4c49a]">
                            {t('common.levelShort')}
                            {selectedRemotePlayer.level} {translateClassName(selectedRemotePlayer.className, lang)}
                          </span>
                          {selectedRemoteInMyParty && (
                            <span className="text-[9px] font-bold px-1 rounded bg-[#14532d] text-[#86efac] uppercase">
                              {t('world.playersGroupBtn')}
                            </span>
                          )}
                        </div>
                        <div className="mt-1 flex items-center gap-1.5">
                          <div className="w-32 h-2 bg-black/85 border border-[#5f4d2c] overflow-hidden">
                            <div
                              className={`h-full ${
                                selectedRemoteInMyParty
                                  ? 'bg-[#22c55e]'
                                  : selectedRemotePlayer.faction !== playerFaction
                                    ? 'bg-[#dc2626]'
                                    : 'bg-[#2563eb]'
                              }`}
                              style={{
                                width: `${Math.max(
                                  0,
                                  Math.min(
                                    100,
                                    (selectedRemotePlayer.hp / Math.max(1, selectedRemotePlayer.maxHp)) * 100
                                  )
                                )}%`,
                              }}
                            />
                          </div>
                          <span className="text-[9.5px] text-[#cbd5e1] tabular-nums">
                            {selectedRemotePlayer.hp}/{selectedRemotePlayer.maxHp}
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {selectedRemoteCanAttack && (
                          <button
                            type="button"
                            onClick={() => triggerSkill(hotbarSlots[0] ?? skills[0]?.id ?? '')}
                            className="text-[10.5px] font-bold px-2.5 py-1 rounded bg-[#7f1d1d] border border-[#ef4444] text-[#fee2e2] hover:bg-[#991b1b]"
                          >
                            ⚔ {t('touch.attack')}
                          </button>
                        )}

                        {selectedRemoteCanHeal && (
                          <button
                            type="button"
                            onClick={() => {
                              sfx.playHeal();
                              pvpClient.sendAllyHeal(selectedRemotePlayer.id, 140 + Math.round(player.wis * 1.4));
                            }}
                            className="text-[10.5px] font-bold px-2 py-1 rounded bg-[#14532d] border border-[#22c55e] text-[#dcfce7] hover:bg-[#166534]"
                          >
                            + {L('Curar', 'Heal', 'Vindecă')}
                          </button>
                        )}

                        {!selectedRemoteInMyParty &&
                          (pendingOutgoingPartyTarget?.targetId === selectedRemotePlayer.id ? (
                            <span className="text-[10px] px-2 py-1 rounded bg-[#122b1c] border border-[#22c55e] text-[#86efac]">
                              {L('Grupo enviado...', 'Party sent...', 'Invitație trimisă...')}
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                sfx.playUiClick();
                                pvpClient.sendPartyInvite(selectedRemotePlayer.id);
                              }}
                              className="text-[10.5px] font-bold px-2 py-1 rounded bg-[#143321] border border-[#4ade80] text-[#dcfce7] hover:bg-[#1a452c]"
                            >
                              {t('world.btnGroupInvite')}
                            </button>
                          ))}

                        {!activeDuel &&
                          !selectedRemotePlayer.dead &&
                          (pendingOutgoingDuelTarget?.targetId === selectedRemotePlayer.id ? (
                            <span className="text-[10px] px-2 py-1 rounded bg-[#2d230d] border border-[#ca8a04] text-[#fde047]">
                              {L('Duelo enviado...', 'Duel sent...', 'Duel trimis...')}
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                sfx.playUiClick();
                                pvpClient.sendDuelInvite(selectedRemotePlayer.id);
                              }}
                              className="text-[10.5px] font-bold px-2 py-1 rounded shaiya-btn"
                            >
                              ⚔ {t('world.btnDuelInvite')}
                            </button>
                          ))}

                        <button
                          type="button"
                          onClick={() => {
                            sfx.playUiClick();
                            setWhisperOpen((w) => !w);
                          }}
                          className="text-[10.5px] font-bold px-2 py-1 rounded bg-[#3b1535] border border-[#ec4899] text-[#fbcfe8] hover:bg-[#501c48]"
                        >
                          {t('world.btnWhisper')}
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setSelectedRemotePlayerId(null);
                            setWhisperOpen(false);
                          }}
                          className="text-xs px-1.5 py-0.5 rounded bg-black/60 border border-[#5f4d2c] text-[#d6ccb2] hover:text-white"
                          aria-label={t('world.targetPlayerClose')}
                        >
                          ×
                        </button>
                      </div>
                    </div>

                    {whisperOpen && (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          const trimmed = whisperDraft.trim();
                          if (!trimmed) return;
                          pvpClient.sendWorldChat('whisper', trimmed, selectedRemotePlayer.id);
                          setWhisperDraft('');
                          setWhisperOpen(false);
                        }}
                        className="flex items-center gap-1.5 pt-0.5 border-t border-[#3b301c]"
                      >
                        <input
                          type="text"
                          value={whisperDraft}
                          onChange={(e) => setWhisperDraft(e.target.value)}
                          placeholder={t('world.whisperPlaceholder', { name: selectedRemotePlayer.name })}
                          className="flex-1 text-[11px] px-2 py-1 rounded bg-black/75 border border-[#7c653b] text-[#f3ead3] outline-none focus:border-[#ec4899]"
                        />
                        <button
                          type="submit"
                          className="text-[10.5px] font-bold px-2.5 py-1 rounded bg-[#831843] border border-[#f472b6] text-white"
                        >
                          {t('world.whisperSendBtn')}
                        </button>
                      </form>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="flex-1" />

          {/* Bottom Area: Chat + Menu Dock + Mount ON/OFF + Attack Cluster, and EXP Bar directly beneath */}
          <div className="flex flex-col gap-1">
            <div className="flex flex-wrap min-[560px]:flex-nowrap items-end justify-between gap-1.5 hud-landscape-row">
              <div className="flex flex-wrap sm:flex-nowrap items-end gap-1.5 min-w-0 flex-1 hud-landscape-order-1">
                <div className="w-full min-[480px]:w-[min(215px,34vw)] lg:w-[300px] shrink-0">
                  {!chatOpen && (
                    <AutoMoveBar
                      autoMoveMode={autoMoveMode}
                      onToggleAutoMove={(mode) => {
                        sfx.playUiClick();
                        setAutoMoveMode((prev) => (prev === mode ? 'none' : mode));
                      }}
                    />
                  )}
                  <ChatPanel
                    messages={chatMessages}
                    open={chatOpen}
                    onMinimize={() => {
                      sfx.playWindowToggle(false);
                      setChatOpen(false);
                    }}
                    onSendMessage={handleSendChat}
                    autoMoveMode={autoMoveMode}
                    onToggleAutoMove={(mode) => {
                      sfx.playUiClick();
                      setAutoMoveMode((prev) => (prev === mode ? 'none' : mode));
                    }}
                  />
                </div>

                <div className="shrink-0">
                  <BottomMenuDock
                    windowStates={windowStates}
                    chatOpen={chatOpen}
                    onToggleWindow={toggleWindow}
                    onToggleChat={() => {
                      sfx.playUiClick();
                      setChatOpen((o) => !o);
                    }}
                    onEmote={(emote) => {
                      bridgeRef.current?.triggerEmote(emote);
                      pvpClient.sendEmote(emote);
                    }}
                    onOpenBlacksmith={() => openWindow('blacksmith')}
                    onExitToCharacterSelect={handleExitToCharacterSelect}
                    onExitGame={handleExitGame}
                  />
                </div>
              </div>

              <div className="ml-auto shrink-0 self-end flex flex-col items-end gap-1 hud-landscape-order-3">
                <MountToggleButton
                  mounted={Boolean(liveAppearance.mounted)}
                  hasMount={Boolean(equippedMountItem || firstOwnedMount)}
                  mountName={
                    (equippedMountItem?.name ?? firstOwnedMount?.name)
                      ? translateItemName((equippedMountItem?.name ?? firstOwnedMount?.name)!, lang)
                      : undefined
                  }
                  disabled={swimming}
                  onToggle={handleToggleMount}
                />
                {touchControlsEnabled && (
                  <TouchActionCluster
                    onAttack={() => triggerSkill(hotbarSlots[0] ?? skills[0]?.id ?? '')}
                    onJump={() => bridgeRef.current?.jump()}
                    onSit={() => bridgeRef.current?.toggleSit()}
                    onNextTarget={() => bridgeRef.current?.selectNearestMob()}
                  />
                )}
              </div>
            </div>

            <ExpProgressBar
              exp={player.exp}
              maxExp={player.maxExp}
              level={player.level}
            />
          </div>
        </div>
      )}

      {/* Draggable / Minimizable Shaiya Windows */}
      {started && (
        <GameWindows
          windowStates={windowStates}
          zOrder={zOrder}
          player={player}
          appearance={liveAppearance}
          skills={skills}
          mallItems={MALL_ITEMS}
          serverMallProducts={serverMallProducts}
          itemMailEntries={itemMailEntries}
          warehouseItems={warehouseItems}
          inventory={inventory}
          customGlbCostumes={customGlbCostumes}
          onUploadCustomGlb={handleUploadCustomGlb}
          onSelectCustomGlb={handleSelectCustomGlb}
          onUpdateCustomGlb={handleUpdateCustomGlb}
          onDeleteCustomGlb={handleDeleteCustomGlb}
          quests={quests}
          guild={guild}
          touchControlsEnabled={touchControlsEnabled}
          soundMuted={soundMuted}
          musicVolume={musicVolume}
          ambientVolume={ambientVolume}
          sfxVolume={sfxVolume}
          resolutionPreset={resolutionPreset}
          cameraSensitivity={cameraSensitivity}
          onFocus={bringToFront}
          onMinimize={minimizeWindow}
          onClose={closeWindow}
          onOpenWindow={openWindow}
          onAllocateStat={handleAllocateStat}
          onUpgradeSkill={handleUpgradeSkill}
          onCastSkill={triggerSkill}
          onBuyMallItem={handleBuyMallItem}
          onGiftMallItem={handleGiftMallItem}
          onTakeItemMail={handleTakeItemMail}
          onRefreshItemMail={handleRefreshItemMail}
          onDepositWarehouse={handleDepositWarehouse}
          onWithdrawWarehouse={handleWithdrawWarehouse}
          onUseInventoryItem={handleUseInventoryItem}
          onEnchantItem={handleEnchantItem}
          onRepairItem={handleRepairItem}
          onLinkLapis={handleLinkLapis}
          onExtractLapis={handleExtractLapis}
          onSellItem={handleSellItem}
          onRecreateItem={handleRecreateItem}
          onCreateGuild={handleCreateGuild}
          onLeaveGuild={handleLeaveGuild}
          onUpdateGuildNotice={handleUpdateGuildNotice}
          onToggleTouchControls={() => setTouchControlsEnabled((v) => !v)}
          onToggleMute={() => {
            sfx.muted = !soundMuted;
            setSoundMuted((m) => !m);
          }}
          onChangeMusicVolume={(v) => {
            sfx.musicVolume = v;
            setMusicVolume(v);
          }}
          onChangeAmbientVolume={(v) => {
            sfx.ambientVolume = v;
            setAmbientVolume(v);
          }}
          onChangeSfxVolume={(v) => {
            sfx.sfxVolume = v;
            setSfxVolume(v);
          }}
          onChangeResolution={(preset) => {
            sfx.playUiClick();
            setResolutionPreset(preset);
          }}
          onChangeSensitivity={setCameraSensitivity}
          onExitToCharacterSelect={handleExitToCharacterSelect}
          onExitGame={handleExitGame}
        />
      )}

      {/* NPC Dialog (Quests, Class Gear Shop, GateKeeper, Blacksmith & Warehouse) */}
      {started && activeNpc && (
        <NpcDialogModal
          npc={activeNpc}
          quests={quests}
          playerGold={player.gold}
          playerClass={player.className}
          onAcceptQuest={handleAcceptQuest}
          onCompleteQuest={handleCompleteQuest}
          onBuyShopItem={handleBuyShopItem}
          onOpenPortalMap={() =>
            setPortalModalState({ open: true, activePortalId: null })
          }
          onOpenBlacksmith={() => openWindow('blacksmith')}
          onOpenWarehouse={() => openWindow('warehouse')}
          onGateKeeperTravel={handleGateKeeperTravel}
          onClose={() => setActiveNpc(null)}
        />
      )}

      {/* World Map & Portals Modal */}
      {started && (
        <WorldMapPortalModal
          open={portalModalState.open}
          mapId={activeMapId}
          playerFaction={playerFaction}
          minimapUrl={minimapInfo.url}
          hHalf={minimapInfo.hHalf}
          playerPos={minimapPlayer}
          markers={minimapMarkers}
          activePortalId={portalModalState.activePortalId}
          onTeleport={handleTeleportPortal}
          onTravelMap={handleTravelToMap}
          onClose={() => setPortalModalState({ open: false, activePortalId: null })}
        />
      )}

      {/* Incoming Party Invite Modal */}
      {started && incomingPartyInvite && (
        <div className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55">
          <div className="shaiya-panel w-[min(360px,92vw)] rounded-md p-4 border-2 border-[#4ade80] shadow-[0_18px_48px_rgba(0,0,0,0.9)] space-y-3 text-center">
            <h2 className="font-shaiya-title text-base font-bold text-[#86efac] tracking-wide">
              {t('world.partyInviteTitle')}
            </h2>
            <p className="text-xs text-[#e5dec9] leading-relaxed">
              {t('world.partyInviteText', {
                name: incomingPartyInvite.fromName,
                level: incomingPartyInvite.fromLevel,
                className: translateClassName(incomingPartyInvite.fromClass, lang),
              })}{' '}
              ({translateFactionLabel(incomingPartyInvite.fromFaction, lang)})
            </p>
            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  sfx.playSpellCast();
                  pvpClient.sendPartyResponse(incomingPartyInvite.inviteId, true);
                  setIncomingPartyInvite(null);
                }}
                className="flex-1 min-h-[40px] rounded bg-[#14532d] border border-[#4ade80] text-[#dcfce7] font-bold text-xs tracking-wide hover:bg-[#166534]"
              >
                {t('world.partyAcceptBtn')}
              </button>
              <button
                type="button"
                onClick={() => {
                  sfx.playUiClick();
                  pvpClient.sendPartyResponse(incomingPartyInvite.inviteId, false);
                  setIncomingPartyInvite(null);
                }}
                className="flex-1 min-h-[40px] rounded bg-[#3b1515] border border-[#991b1b] text-[#fecaca] font-bold text-xs tracking-wide hover:bg-[#521b1b]"
              >
                {t('world.partyDeclineBtn')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Incoming Duel Invite Modal */}
      {started && incomingDuelInvite && (
        <div className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55">
          <div className="shaiya-panel w-[min(360px,92vw)] rounded-md p-4 border-2 border-[#eab308] shadow-[0_18px_48px_rgba(0,0,0,0.9)] space-y-3 text-center">
            <h2 className="font-shaiya-title text-base font-bold text-[#fde047] tracking-wide">
              ⚔ {t('world.duelInviteTitle')}
            </h2>
            <p className="text-xs text-[#e5dec9] leading-relaxed">
              {t('world.duelInviteText', {
                name: incomingDuelInvite.fromName,
                level: incomingDuelInvite.fromLevel,
                className: translateClassName(incomingDuelInvite.fromClass, lang),
              })}{' '}
              ({translateFactionLabel(incomingDuelInvite.fromFaction, lang)})
            </p>
            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  sfx.playSpellCast();
                  pvpClient.sendDuelResponse(incomingDuelInvite.duelId, true);
                  setIncomingDuelInvite(null);
                }}
                className="flex-1 min-h-[40px] rounded shaiya-btn font-bold text-xs tracking-wide"
              >
                {t('world.duelAcceptBtn')} (5s)
              </button>
              <button
                type="button"
                onClick={() => {
                  sfx.playUiClick();
                  pvpClient.sendDuelResponse(incomingDuelInvite.duelId, false);
                  setIncomingDuelInvite(null);
                }}
                className="flex-1 min-h-[40px] rounded bg-[#3b1515] border border-[#991b1b] text-[#fecaca] font-bold text-xs tracking-wide hover:bg-[#521b1b]"
              >
                {t('world.duelDeclineBtn')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Death / Rebirth Overlay */}
      {started && playerDead && (
        <div className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-[2px]">
          <div className="shaiya-panel w-[min(360px,92vw)] rounded-md p-4 border-2 border-[#a83830] shadow-[0_18px_48px_rgba(0,0,0,0.9)] space-y-3 text-center">
            <h2 className="font-shaiya-title text-lg font-bold text-[#fca5a5] tracking-wide">
              {t('world.deathTitle')}
            </h2>
            <p className="text-xs text-[#ded2b6] leading-relaxed">
              {L(
                `Tu personaje (${player.name}) ha perdido toda su salud en ${translateMapName(activeMapConfig.name, lang)}.`,
                `Your character (${player.name}) has fallen in ${translateMapName(activeMapConfig.name, lang)}.`,
                `Personajul tău (${player.name}) și-a pierdut toată viața în ${translateMapName(activeMapConfig.name, lang)}.`
              )}
            </p>
            <div className="flex flex-col gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  sfx.playHeal();
                  if (networkMode === 'online') {
                    shaiyaClient.sendRebirthToTown();
                  }
                  const homeMap = playerFaction === 'furia' ? 2 : 1;
                  const homeCfg = getMapConfig(homeMap);
                  setPlayerDead(false);
                  setPlayer((p) => ({
                    ...p,
                    hp: Math.max(1, Math.round(p.maxHp * 0.5)),
                    mp: Math.max(1, Math.round(p.maxMp * 0.5)),
                    sp: Math.max(1, Math.round(p.maxSp * 0.5)),
                  }));
                  pvpClient.sendRespawn();
                  if (networkMode !== 'online') {
                    handleTravelToMap(homeMap, homeCfg.spawnX, homeCfg.spawnZ, translateMapName(homeCfg.name, lang));
                  }
                }}
                className="min-h-[44px] w-full rounded shaiya-btn font-bold text-xs tracking-wide"
              >
                {t('world.deathTownBtn')}
              </button>
              {player.mode === 'MAXIMO' && (
                <button
                  type="button"
                  onClick={() => {
                    pvpClient.sendRespawn();
                    setPlayer((p) => ({ ...p, hp: Math.max(1, p.maxHp) }));
                    handleExitToCharacterSelect();
                  }}
                  className="min-h-[44px] w-full rounded bg-gradient-to-b from-[#6e2420] to-[#3d110f] border border-[#b4534a] text-[#fee2e2] font-bold text-xs tracking-wide hover:border-[#f87171]"
                >
                  {L(
                    'Salir al Selector (Modo Ultimate)',
                    'Exit to Character Select (Ultimate)',
                    'Ieși la Selecție (Mod Ultimate)'
                  )}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
