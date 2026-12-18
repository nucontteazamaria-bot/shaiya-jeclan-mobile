import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { sfx } from './audio/sfx';
import { BottomMenuDock, WindowStateMap } from './components/BottomMenuDock';
import { AutoCombatModal } from './components/AutoCombatModal';
import { AutoMoveBar, AutoMoveMode, ChatPanel } from './components/ChatPanel';
import { GameWindows } from './components/GameWindows';
import { ExpProgressBar, GoddessBlessingBar, ServerStatusButton } from './components/HudStatusBars';
import { MinimapWidget } from './components/MinimapWidget';
import { NpcDialogModal, WorldMapPortalModal } from './components/NpcPortalModals';
import { PlayerHudFrame } from './components/PlayerHudFrame';
import { OfflineIndicator } from './components/PWAInstallButton';
import { getPvpRankInfo } from './shaiya/pvpRanks';
import {
  HOTBAR_LAYOUT_STORAGE_KEY,
  loadHotbarLayout,
  SkillHotbar,
  SkillHotbarLayoutState,
} from './components/SkillHotbar';
import {
  QuickPotionsBar,
  ElementSwapBar,
  POTIONS_LAYOUT_KEY,
  SWAP_BAR_LAYOUT_KEY,
  loadQuickPotionsLayout,
  loadElementSwapLayout,
  QuickPotionsLayoutState,
  ElementSwapLayoutState,
  makeGlbSwapRef,
  resolveGlbFromSwapRef,
} from './components/QuickActionBars';
import { StartupScreens } from './components/StartupScreens';
import {
  AutoCombatToggleControl,
  MountToggleButton,
  TouchActionCluster,
} from './components/TouchOverlay';
import { PlayerAppearance, ShaiyaWorldCanvas, WorldActionBridge } from './game/ShaiyaWorldCanvas';
import { pvpClient } from './net/pvpClient';
import { shaiyaClient } from './net/shaiyaClient';
import { getShaiyaTcpPlugin } from './net/shaiyaTransport';
import { ShaiyaEndpointConfig, loadShaiyaEndpoint } from './net/shaiyaConfig';
import {
  ActiveDuelHudState,
  DuelEndSummary,
  IncomingDuelInvite,
  IncomingPartyInvite,
  PartyMemberInfo,
  PartyState,
  PlayerNetState,
  ProjectedRemotePlayerTag,
  WorldRosterPlayer,
} from './types/pvp';
import {
  getMapConfig,
  getPortalsForMap,
  INITIAL_QUESTS,
  isFreePvpArenaMap,
  NpcDef,
  PortalDef,
  ShopCatalogItem,
} from './shaiya/npcPortalData';
import { type GateKeeperDestination } from './shaiya/gatekeeperData';
import {
  deleteCustomGlbCostume,
  getActiveCustomGlbId,
  listCustomGlbCostumes,
  publishSharedGlbBuffer,
  saveCustomGlbFile,
  setActiveCustomGlbId,
  updateCustomGlbMeta,
} from './shaiya/glbCostumeStore';
import { syncPatchMobileFromServer } from './shaiya/patchMobileUpdater';
import { resolveShaiyaItemMeta } from './shaiya/productListCatalog';
import { GroundDropEntity, rollDropsForMob } from './shaiya/mobDrops';
import {
  ActiveBuff,
  ArmorTier,
  AutoCombatConfig,
  buildDefaultAutoCombatConfig,
  buildStarterGearForClass,
  CharacterPrefix,
  ChatChannel,
  ChatMessage,
  ChatMessageChannel,
  computeDerivedCombatStats,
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
  parseConsumableEffect,
  PlayerStats,
  ProjectedDropTag,
  ProjectedMobTag,
  ProjectedNpcTag,
  ProjectedPortalTag,
  QuestEntry,
  RACE_CLASS_OPTIONS,
  RaceClassOption,
  ResolutionPreset,
  resolvePrefixForOption,
  resolveRaceLabelForSex,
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
const AUTO_COMBAT_STORAGE_KEY = 'shaiya_auto_combat_v1';

function sanitizeAutoCombatConfig(
  raw: Partial<AutoCombatConfig> | null | undefined,
  skills: SkillDef[]
): AutoCombatConfig {
  const fallback = buildDefaultAutoCombatConfig(skills);
  if (!raw) return fallback;
  const validIds = new Set(skills.filter((s) => s.category !== 'Passive').map((s) => s.id));
  const filterIds = (arr: unknown, allowDupes: boolean, fallbackIds: string[]): string[] => {
    if (!Array.isArray(arr)) return fallbackIds;
    const cleaned = arr.filter((id): id is string => typeof id === 'string' && validIds.has(id));
    if (allowDupes) return cleaned.slice(0, 8);
    return Array.from(new Set(cleaned)).slice(0, 6);
  };
  return {
    attackSkillIds: filterIds(raw.attackSkillIds, true, fallback.attackSkillIds),
    healSkillIds: filterIds(raw.healSkillIds, false, fallback.healSkillIds),
    buffSkillIds: filterIds(raw.buffSkillIds, false, fallback.buffSkillIds),
    healHpThresholdPct:
      typeof raw.healHpThresholdPct === 'number'
        ? Math.max(20, Math.min(95, raw.healHpThresholdPct))
        : fallback.healHpThresholdPct,
    useHpPotion: typeof raw.useHpPotion === 'boolean' ? raw.useHpPotion : fallback.useHpPotion,
    hpPotionThresholdPct:
      typeof raw.hpPotionThresholdPct === 'number'
        ? Math.max(15, Math.min(90, raw.hpPotionThresholdPct))
        : fallback.hpPotionThresholdPct,
    useMpPotion: typeof raw.useMpPotion === 'boolean' ? raw.useMpPotion : fallback.useMpPotion,
    mpPotionThresholdPct:
      typeof raw.mpPotionThresholdPct === 'number'
        ? Math.max(10, Math.min(85, raw.mpPotionThresholdPct))
        : fallback.mpPotionThresholdPct,
    autoBuff: typeof raw.autoBuff === 'boolean' ? raw.autoBuff : fallback.autoBuff,
    fallbackBasicAttack:
      typeof raw.fallbackBasicAttack === 'boolean'
        ? raw.fallbackBasicAttack
        : fallback.fallbackBasicAttack,
    autoRetarget:
      typeof raw.autoRetarget === 'boolean' ? raw.autoRetarget : fallback.autoRetarget,
    stayNearOrigin:
      typeof raw.stayNearOrigin === 'boolean' ? raw.stayNearOrigin : fallback.stayNearOrigin,
    searchRadiusMeters:
      typeof raw.searchRadiusMeters === 'number'
        ? Math.max(15, Math.min(60, raw.searchRadiusMeters))
        : fallback.searchRadiusMeters,
  };
}

function loadAutoCombatForClass(classKey: string, skills: SkillDef[]): AutoCombatConfig {
  try {
    const raw = window.localStorage.getItem(AUTO_COMBAT_STORAGE_KEY);
    if (!raw) return buildDefaultAutoCombatConfig(skills);
    const parsed = JSON.parse(raw) as Record<string, Partial<AutoCombatConfig>>;
    return sanitizeAutoCombatConfig(parsed[classKey], skills);
  } catch {
    return buildDefaultAutoCombatConfig(skills);
  }
}

function saveAutoCombatForClass(classKey: string, cfg: AutoCombatConfig): void {
  try {
    const raw = window.localStorage.getItem(AUTO_COMBAT_STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as Record<string, AutoCombatConfig>) : {};
    parsed[classKey] = cfg;
    window.localStorage.setItem(AUTO_COMBAT_STORAGE_KEY, JSON.stringify(parsed));
  } catch {
    // ignore storage quota errors
  }
}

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
                const opt =
                  RACE_CLASS_OPTIONS.find((o) => o.id === ch.optionId) ??
                  RACE_CLASS_OPTIONS.find(
                    (o) =>
                      normalizeStr(o.className) === normalizeStr(ch.className) &&
                      o.faction === ch.faction
                  );
                if (!opt) return ch;
                const resolvedSex: 0 | 1 =
                  ch.sex === 0 || ch.sex === 1 ? ch.sex : opt.nativeSex;
                const expectedPrefix = resolvePrefixForOption(opt, resolvedSex);
                const classMismatch =
                  typeof ch.prefix !== 'string' ||
                  ch.prefix.length !== 4 ||
                  ch.prefix.slice(0, 2) !== expectedPrefix.slice(0, 2) ||
                  ch.prefix.slice(3, 4) !== expectedPrefix.slice(3, 4);
                const migrateRangerWeapon =
                  opt.id === 'luz_elf_ranger' && ch.weaponClass === '05';
                const resetGear = classMismatch || migrateRangerWeapon;
                return {
                  ...ch,
                  optionId: opt.id,
                  sex: resolvedSex,
                  prefix: expectedPrefix,
                  raceLabel: resolveRaceLabelForSex(opt.family, resolvedSex),
                  className: opt.className,
                  weaponUrl: resetGear ? opt.weaponUrl : (ch.weaponUrl || opt.weaponUrl),
                  weaponClass: resetGear ? opt.weaponClass : (ch.weaponClass || opt.weaponClass),
                  shieldUrl: resetGear ? opt.shieldUrl : (ch.shieldUrl ?? opt.shieldUrl),
                  armorTier: resetGear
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

const XSET_ATTR_MAP: Record<string, { idx: number; label: string }> = {
  grow: { idx: 0, label: 'grow' },
  level: { idx: 1, label: 'level' },
  nivel: { idx: 1, label: 'level' },
  lv: { idx: 1, label: 'level' },
  money: { idx: 2, label: 'gold' },
  gold: { idx: 2, label: 'gold' },
  oro: { idx: 2, label: 'gold' },
  statpoint: { idx: 3, label: 'statpoint' },
  statpoints: { idx: 3, label: 'statpoint' },
  stats: { idx: 3, label: 'statpoint' },
  stat: { idx: 3, label: 'statpoint' },
  skillpoint: { idx: 4, label: 'skillpoint' },
  skillpoints: { idx: 4, label: 'skillpoint' },
  skills: { idx: 4, label: 'skillpoint' },
  str: { idx: 5, label: 'str' },
  dex: { idx: 6, label: 'dex' },
  rec: { idx: 7, label: 'rec' },
  int: { idx: 8, label: 'int' },
  luc: { idx: 9, label: 'luc' },
  wis: { idx: 10, label: 'wis' },
  hg: { idx: 11, label: 'hg' },
  vg: { idx: 12, label: 'vg' },
  cg: { idx: 13, label: 'cg' },
  og: { idx: 14, label: 'og' },
  ig: { idx: 15, label: 'ig' },
  exp: { idx: 16, label: 'exp' },
  kill: { idx: 17, label: 'kill' },
  kills: { idx: 17, label: 'kill' },
  death: { idx: 18, label: 'death' },
  deaths: { idx: 18, label: 'death' },
};

function resolveItemKindFromType(
  itemType: number,
  effect?: number,
  name = ''
): InventoryItem['kind'] {
  if (itemType >= 1 && itemType <= 15) return 'weapon';
  if (itemType === 19) return 'shield';
  if (itemType === 16 || itemType === 31 || itemType === 46) return 'helmet';
  if (
    itemType === 17 ||
    itemType === 18 ||
    itemType === 20 ||
    itemType === 21 ||
    (itemType >= 32 && itemType <= 36) ||
    (itemType >= 47 && itemType <= 51)
  ) {
    return 'armor';
  }
  if (itemType === 30) return 'lapis';
  if (itemType === 95) return 'lapisia';
  if (itemType === 42) return 'mount';
  if (itemType === 120) return 'pet';
  if (itemType === 121) return 'wings';
  if (itemType === 150) return 'costume';
  const low = name.toLowerCase();
  if (itemType === 44) {
    if (effect === 36 || effect === 58 || effect === 69 || low.includes('martillo') || low.includes('hammer')) {
      return 'hammer';
    }
    return 'consumable';
  }
  if (itemType === 25) {
    if (effect === 2 || low.includes('maná') || low.includes('mana') || low.includes('éxtasis')) return 'potion_mp';
    if (effect === 3 || low.includes('vigor') || low.includes('resistencia sp')) return 'potion_sp';
    if (effect === 26 || low.includes('cura perfecta') || low.includes('manzana')) return 'consumable';
    return 'potion_hp';
  }
  if (itemType === 100) {
    if (effect === 36 || effect === 58 || effect === 69 || low.includes('martillo') || low.includes('hammer')) {
      return 'hammer';
    }
    if (
      effect === 32 ||
      effect === 33 ||
      effect === 34 ||
      effect === 35 ||
      effect === 37 ||
      effect === 39 ||
      effect === 62 ||
      low.includes('runa') ||
      low.includes('piedra')
    ) {
      return 'rune';
    }
    return 'consumable';
  }
  return 'utility';
}

function applyLevelProgression(
  p: PlayerStats,
  expGain: number,
  goldGain: number,
  killInc = 0
): { next: PlayerStats; levelsGained: number } {
  let level = p.level;
  let exp = Math.max(0, p.exp + expGain);
  let maxExp = Math.max(100, p.maxExp);
  let usableStatPoints = p.usableStatPoints;
  let usableSkillPoints = p.usableSkillPoints;
  let maxHp = p.maxHp;
  let hp = p.hp;
  let maxMp = p.maxMp;
  let mp = p.mp;
  let maxSp = p.maxSp;
  let sp = p.sp;
  let atkMin = p.atkMin;
  let atkMax = p.atkMax;
  let magicMin = p.magicMin;
  let magicMax = p.magicMax;
  let def = p.def;
  let resist = p.resist;
  let levelsGained = 0;

  while (exp >= maxExp && level < 80) {
    exp -= maxExp;
    level += 1;
    levelsGained += 1;
    maxExp = Math.round(maxExp * 1.38 + level * 90);
    usableStatPoints += 7;
    usableSkillPoints += 3;
    maxHp += 32;
    maxMp += 30;
    maxSp += 24;
    atkMin += 3;
    atkMax += 4;
    magicMin += 3;
    magicMax += 4;
    def += 2;
    resist += 2;
    hp = maxHp;
    mp = maxMp;
    sp = maxSp;
  }

  return {
    levelsGained,
    next: {
      ...p,
      level,
      exp,
      maxExp,
      usableStatPoints,
      usableSkillPoints,
      maxHp,
      hp,
      maxMp,
      mp,
      maxSp,
      sp,
      atkMin,
      atkMax,
      magicMin,
      magicMax,
      def,
      resist,
      gold: p.gold + goldGain,
      kill: p.kill + killInc,
    },
  };
}

export default function App() {
  const { lang, t } = useI18n();
  const langRef = useRef(lang);
  langRef.current = lang;
  const L = useCallback(
    (es: string, en: string, ro: string) =>
      langRef.current === 'en' ? en : langRef.current === 'ro' ? ro : es,
    []
  );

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
  const [startupExternalError, setStartupExternalError] = useState<string | null>(null);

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
  const [autoCombatActive, setAutoCombatActive] = useState(false);
  const [autoCombatConfigOpen, setAutoCombatConfigOpen] = useState(false);
  const [autoCombatStatus, setAutoCombatStatus] = useState('Auto');
  const [autoCombatConfig, setAutoCombatConfig] = useState<AutoCombatConfig>(() =>
    loadAutoCombatForClass('luz_elf_mage', INITIAL_SKILLS)
  );
  const autoAnchorRef = useRef<{ x: number; z: number } | null>(null);
  const autoSeqIndexRef = useRef<number>(0);
  const lastAutoHpPotAtRef = useRef<number>(0);
  const lastAutoMpPotAtRef = useRef<number>(0);
  const activeBuffsUntilRef = useRef<Record<string, number>>({});
  const [activeBuffs, setActiveBuffs] = useState<ActiveBuff[]>([]);
  const activeBuffsRef = useRef<ActiveBuff[]>([]);
  activeBuffsRef.current = activeBuffs;
  const recentlyUsedBagSlotRef = useRef<Record<string, number>>({});
  const [serverMallProducts, setServerMallProducts] = useState<ServerMallProductInfo[]>([]);
  const [itemMailEntries, setItemMailEntries] = useState<ItemMailEntry[]>(() => createStarterItemMail());
  const [warehouseItems, setWarehouseItems] = useState<InventoryItem[]>([]);
  const [customGlbCostumes, setCustomGlbCostumes] = useState<CustomGlbCostumeMeta[]>([]);
  const [patchSyncBusy, setPatchSyncBusy] = useState(false);
  const [patchSyncStatus, setPatchSyncStatus] = useState('');
  const patchAutoSyncedRef = useRef(false);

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
  const livePrefixRef = useRef<CharacterPrefix>(liveAppearance.prefix);
  livePrefixRef.current = liveAppearance.prefix;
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
  const [hotbarLayout, setHotbarLayout] = useState<SkillHotbarLayoutState>(loadHotbarLayout);
  const [hotbarSlots, setHotbarSlots] = useState<(string | null)[]>(
    () => getClassSkillKit('luz_elf_mage').hotbar
  );
  const [cooldowns, setCooldowns] = useState<Record<string, number>>({});
  const skillCooldownUntilRef = useRef<Record<string, number>>({});
  const [potionsLayout, setPotionsLayout] = useState<QuickPotionsLayoutState>(loadQuickPotionsLayout);
  const [swapBarLayout, setSwapBarLayout] = useState<ElementSwapLayoutState>(loadElementSwapLayout);
  const [quickSwapSlots, setQuickSwapSlots] = useState<(string | null)[]>(() => {
    if (typeof window === 'undefined') return Array(8).fill(null);
    try {
      const raw = window.localStorage.getItem('shaiya_quick_swap_slots_v1');
      if (!raw) return Array(8).fill(null);
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return Array(8).fill(null);
      return [0, 1, 2, 3, 4, 5, 6, 7].map((idx) => (typeof parsed[idx] === 'string' ? parsed[idx] : null));
    } catch {
      return Array(8).fill(null);
    }
  });

  useEffect(() => {
    try {
      window.localStorage.setItem(HOTBAR_LAYOUT_STORAGE_KEY, JSON.stringify(hotbarLayout));
    } catch {
      // ignore storage errors
    }
  }, [hotbarLayout]);

  useEffect(() => {
    try {
      window.localStorage.setItem(POTIONS_LAYOUT_KEY, JSON.stringify(potionsLayout));
    } catch {
      // ignore storage errors
    }
  }, [potionsLayout]);

  useEffect(() => {
    try {
      window.localStorage.setItem(SWAP_BAR_LAYOUT_KEY, JSON.stringify(swapBarLayout));
    } catch {
      // ignore storage errors
    }
  }, [swapBarLayout]);

  useEffect(() => {
    try {
      window.localStorage.setItem('shaiya_quick_swap_slots_v1', JSON.stringify(quickSwapSlots));
    } catch {
      // ignore storage errors
    }
  }, [quickSwapSlots]);

  const handleAssignSkillSlot = useCallback((skillId: string, slotIndex: number) => {
    if (slotIndex < 0 || slotIndex >= 20) return;
    sfx.playUiClick();
    setHotbarSlots((prev) => {
      const next = [...prev];
      while (next.length < 20) next.push(null);
      const existingIdx = next.indexOf(skillId);
      if (existingIdx >= 0 && existingIdx !== slotIndex) {
        next[existingIdx] = next[slotIndex] ?? null;
      }
      next[slotIndex] = skillId;
      return next;
    });
  }, []);

  const handleClearHotbarSlot = useCallback((slotIndex: number) => {
    if (slotIndex < 0 || slotIndex >= 20) return;
    sfx.playUiClick();
    setHotbarSlots((prev) => {
      const next = [...prev];
      if (slotIndex < next.length) next[slotIndex] = null;
      return next;
    });
  }, []);

  const [selectedMobId, setSelectedMobId] = useState<number | null>(null);
  const [mobTags, setMobTags] = useState<ProjectedMobTag[]>([]);
  const [groundDrops, setGroundDrops] = useState<GroundDropEntity[]>([]);
  const groundDropsRef = useRef<GroundDropEntity[]>([]);
  groundDropsRef.current = groundDrops;
  const [dropTags, setDropTags] = useState<ProjectedDropTag[]>([]);
  const lastServerDropAtRef = useRef<number>(0);
  const [npcTags, setNpcTags] = useState<ProjectedNpcTag[]>([]);
  const [portalTags, setPortalTags] = useState<ProjectedPortalTag[]>([]);
  const [wsRemotePlayers, setWsRemotePlayers] = useState<PlayerNetState[]>([]);
  const [srvRemotePlayers, setSrvRemotePlayers] = useState<PlayerNetState[]>([]);
  const remotePlayers = useMemo(() => {
    const wsByName = new Map<string, PlayerNetState>();
    for (const rp of wsRemotePlayers) {
      wsByName.set(rp.name.toLowerCase(), rp);
    }
    if (networkMode === 'online') {
      const byName = new Map<string, PlayerNetState>();
      for (const sp of srvRemotePlayers) {
        if (sp.mapId !== activeMapId) continue;
        const key = sp.name.toLowerCase();
        const wsMatch = wsByName.get(key);
        if (wsMatch && sp.level <= 0 && wsMatch.level > 0) {
          byName.set(key, {
            ...sp,
            level: wsMatch.level,
            hp: sp.hp === 1800 && wsMatch.hp > 0 ? wsMatch.hp : sp.hp,
            maxHp: sp.maxHp === 1800 && wsMatch.maxHp > 0 ? wsMatch.maxHp : sp.maxHp,
            kill: sp.kill ?? wsMatch.kill ?? 0,
            death: sp.death ?? wsMatch.death ?? 0,
          });
        } else {
          byName.set(key, sp);
        }
      }
      return Array.from(byName.values());
    }
    return wsRemotePlayers.filter((rp) => rp.mapId === activeMapId);
  }, [activeMapId, networkMode, srvRemotePlayers, wsRemotePlayers]);
  const [allOnlinePlayers, setAllOnlinePlayers] = useState<WorldRosterPlayer[]>([]);
  const [pvpWsConnected, setPvpWsConnected] = useState<boolean>(false);
  const [selectedRemotePlayerId, setSelectedRemotePlayerId] = useState<string | null>(null);
  const [remotePlayerTags, setRemotePlayerTags] = useState<ProjectedRemotePlayerTag[]>([]);
  const [incomingDuelInvite, setIncomingDuelInvite] = useState<IncomingDuelInvite | null>(null);
  const [pendingOutgoingDuelTarget, setPendingOutgoingDuelTarget] = useState<{
    targetId: string;
    targetName: string;
  } | null>(null);
  const [activeDuel, setActiveDuel] = useState<ActiveDuelHudState | null>(null);
  const activeDuelRef = useRef<ActiveDuelHudState | null>(null);
  activeDuelRef.current = activeDuel;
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
  const [lastWhisperTarget, setLastWhisperTarget] = useState<{ id?: string; name: string } | null>(null);
  const [hudToast, setHudToast] = useState<{
    id: number;
    text: string;
    tone: 'info' | 'success' | 'warn' | 'error';
  } | null>(null);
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
  const isNativePlatform = Boolean(getShaiyaTcpPlugin());
  const [screenOrientation, setScreenOrientation] = useState<'landscape' | 'portrait'>(() => {
    return (localStorage.getItem('shaiya_screen_orientation') as 'landscape' | 'portrait') || 'landscape';
  });
  const applyScreenOrientation = useCallback((orientation: 'landscape' | 'portrait') => {
    const nativePlugin = getShaiyaTcpPlugin();
    if (nativePlugin) {
      void nativePlugin.setScreenOrientation({ orientation }).catch(() => {});
    }
    try {
      if (screen.orientation && typeof (screen.orientation as any).lock === 'function') {
        (screen.orientation as any).lock(orientation === 'portrait' ? 'portrait' : 'landscape').catch(() => {});
      }
    } catch {}
  }, []);
  useEffect(() => {
    applyScreenOrientation(screenOrientation);
  }, [screenOrientation, applyScreenOrientation]);
  const handleToggleOrientation = () => {
    sfx.playUiClick();
    const next = screenOrientation === 'landscape' ? 'portrait' : 'landscape';
    setScreenOrientation(next);
    localStorage.setItem('shaiya_screen_orientation', next);
    applyScreenOrientation(next);
  };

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
  const pendingServerSpawnRef = useRef<{ x: number; y: number; z: number } | null>(null);
  const partyMemberCountRef = useRef<number>(0);
  partyMemberCountRef.current = partyState?.members.length ?? 0;
  const joystickRef = useRef({ x: 0, y: 0 });
  const bridgeRef = useRef<WorldActionBridge | null>(null);
  const networkModeRef = useRef<'online' | 'local'>(networkMode);
  const onlineSessionActiveRef = useRef<boolean>(false);
  const stageRef = useRef<StartupStage>(stage);
  const activeMapIdRef = useRef<number>(activeMapId);
  const playerRef = useRef<PlayerStats>(player);
  const playerDeadRef = useRef<boolean>(playerDead);
  const playerFactionRef = useRef<FactionId>('luz');
  const srvRemotePlayersRef = useRef<PlayerNetState[]>(srvRemotePlayers);
  const townRecallTimerRef = useRef<number | null>(null);
  const duelResultTimerRef = useRef<number | null>(null);
  const pendingDuelTimerRef = useRef<number | null>(null);
  const pendingPartyTimerRef = useRef<number | null>(null);
  const hudToastTimerRef = useRef<number | null>(null);
  const travelRef = useRef<
    (
      destMapId: number,
      x?: number,
      z?: number,
      label?: string,
      opts?: { fromServer?: boolean }
    ) => void
  >(() => {});
  networkModeRef.current = networkMode;
  stageRef.current = stage;
  activeMapIdRef.current = activeMapId;
  playerRef.current = player;
  playerDeadRef.current = playerDead;
  srvRemotePlayersRef.current = srvRemotePlayers;

  useEffect(() => {
    try {
      const existing = loadStoredAccount();
      const payload: StoredAccount =
        networkMode === 'local' && !onlineSessionActiveRef.current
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
    (liveAppearance.prefix.startsWith('de') || liveAppearance.prefix.startsWith('vi')
      ? 'furia'
      : 'luz');
  playerFactionRef.current = playerFaction;

  useEffect(() => {
    if (!activeSavedChar) return;
    const opt =
      RACE_CLASS_OPTIONS.find((o) => o.id === activeSavedChar.optionId) ??
      RACE_CLASS_OPTIONS.find(
        (o) =>
          normalizeStr(o.className) === normalizeStr(activeSavedChar.className) &&
          o.faction === activeSavedChar.faction
      );
    const resolvedSex: 0 | 1 =
      activeSavedChar.sex === 0 || activeSavedChar.sex === 1
        ? activeSavedChar.sex
        : (opt?.nativeSex ?? 0);
    const resolvedPrefix = opt
      ? resolvePrefixForOption(opt, resolvedSex)
      : activeSavedChar.prefix;
    const resetGear =
      opt != null &&
      (activeSavedChar.prefix.length !== 4 ||
        activeSavedChar.prefix.slice(0, 2) !== resolvedPrefix.slice(0, 2) ||
        activeSavedChar.prefix.slice(3, 4) !== resolvedPrefix.slice(3, 4));
    const isFuryChar = activeSavedChar.faction === 'furia';
    setLiveAppearance((prev) => ({
      prefix: resolvedPrefix,
      weaponUrl: resetGear
        ? opt.weaponUrl
        : (activeSavedChar.weaponUrl || opt?.weaponUrl || '/shaiya/item_12_12001_12001.bin'),
      weaponClass: resetGear
        ? opt.weaponClass
        : (activeSavedChar.weaponClass || opt?.weaponClass || '12'),
      shieldUrl: resetGear ? opt.shieldUrl : (activeSavedChar.shieldUrl ?? opt?.shieldUrl),
      armorTier: resetGear ? opt.armorTier : (activeSavedChar.armorTier ?? opt?.armorTier ?? '20'),
      helmetEnabled: activeSavedChar.helmetEnabled ?? false,
      petId: isFuryChar ? 'pet_dragon' : 'pet_fairy',
      wingsId: undefined,
      costumeId: undefined,
      customGlbCostume: prev.customGlbCostume ?? null,
      mountId: getStarterMountForPrefix(resolvedPrefix).mountId,
      mounted: false,
    }));
    if (networkMode === 'online' && activeSavedChar.name && !activeSavedChar.name.startsWith('Pj_')) {
      setPlayer((p) =>
        p.name === activeSavedChar.name ? p : { ...p, name: activeSavedChar.name }
      );
    }
  }, [activeSavedChar, networkMode]);

  const applyCharacterToPlayer = useCallback((ch: SavedCharacter) => {
    setPlayerDead(false);
    const opt =
      RACE_CLASS_OPTIONS.find((o) => o.id === ch.optionId) ??
      RACE_CLASS_OPTIONS.find(
        (o) => normalizeStr(o.className) === normalizeStr(ch.className) && o.faction === ch.faction
      ) ??
      RACE_CLASS_OPTIONS.find((o) => o.prefix === ch.prefix);
    const resolvedSex: 0 | 1 =
      ch.sex === 0 || ch.sex === 1 ? ch.sex : (opt?.nativeSex ?? 0);
    const resolvedPrefix = opt
      ? resolvePrefixForOption(opt, resolvedSex)
      : ch.prefix;
    const resetGear =
      opt != null &&
      (ch.prefix.length !== 4 ||
        ch.prefix.slice(0, 2) !== resolvedPrefix.slice(0, 2) ||
        ch.prefix.slice(3, 4) !== resolvedPrefix.slice(3, 4));
    const kit = getClassSkillKit(opt?.id || ch.optionId || ch.className);
    const isFuryChar = ch.faction === 'furia';
    activeBuffsUntilRef.current = {};
    setActiveBuffs([]);
    autoSeqIndexRef.current = 0;
    setAutoCombatActive(false);
    setSkills(kit.skills);
    setHotbarSlots(kit.hotbar);
    setAutoCombatConfig(
      loadAutoCombatForClass(opt?.id || ch.optionId || ch.className, kit.skills)
    );
    skillCooldownUntilRef.current = {};
    setCooldowns({});
    setInventory([
      ...INITIAL_INVENTORY,
      ...buildStarterGearForClass(opt?.id || ch.optionId),
    ]);
    setLiveAppearance((prev) => ({
      prefix: resolvedPrefix,
      weaponUrl: resetGear
        ? opt.weaponUrl
        : (ch.weaponUrl || opt?.weaponUrl || '/shaiya/item_12_12001_12001.bin'),
      weaponClass: resetGear
        ? opt.weaponClass
        : (ch.weaponClass || opt?.weaponClass || '12'),
      shieldUrl: resetGear ? opt.shieldUrl : (ch.shieldUrl ?? opt?.shieldUrl),
      armorTier: resetGear ? opt.armorTier : (ch.armorTier ?? opt?.armorTier ?? '20'),
      helmetEnabled: ch.helmetEnabled ?? false,
      petId: isFuryChar ? 'pet_dragon' : 'pet_fairy',
      wingsId: undefined,
      costumeId: undefined,
      customGlbCostume: prev.customGlbCostume ?? null,
      mountId: getStarterMountForPrefix(resolvedPrefix).mountId,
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

  const derivedStats = useMemo(
    () => computeDerivedCombatStats(player, inventory, activeBuffs),
    [activeBuffs, inventory, player]
  );

  const displayPlayer = useMemo<PlayerStats>(
    () => ({
      ...player,
      str: derivedStats.str,
      rec: derivedStats.rec,
      int: derivedStats.int,
      wis: derivedStats.wis,
      dex: derivedStats.dex,
      luc: derivedStats.luc,
      atkMin: derivedStats.atkMin,
      atkMax: derivedStats.atkMax,
      magicMin: derivedStats.magicMin,
      magicMax: derivedStats.magicMax,
      def: derivedStats.def,
      resist: derivedStats.resist,
      maxHp: derivedStats.maxHp,
      maxMp: derivedStats.maxMp,
      maxSp: derivedStats.maxSp,
      hp: Math.min(player.hp, derivedStats.maxHp),
      mp: Math.min(player.mp, derivedStats.maxMp),
      sp: Math.min(player.sp, derivedStats.maxSp),
    }),
    [derivedStats, player]
  );

  const derivedMaxRef = useRef<{
    maxHp: number;
    maxMp: number;
    maxSp: number;
    def: number;
    atkMin: number;
    atkMax: number;
    magicMin: number;
    magicMax: number;
    wis: number;
  }>({
    maxHp: INITIAL_PLAYER.maxHp,
    maxMp: INITIAL_PLAYER.maxMp,
    maxSp: INITIAL_PLAYER.maxSp,
    def: INITIAL_PLAYER.def,
    atkMin: INITIAL_PLAYER.atkMin,
    atkMax: INITIAL_PLAYER.atkMax,
    magicMin: INITIAL_PLAYER.magicMin,
    magicMax: INITIAL_PLAYER.magicMax,
    wis: INITIAL_PLAYER.wis,
  });
  derivedMaxRef.current = {
    maxHp: derivedStats.maxHp,
    maxMp: derivedStats.maxMp,
    maxSp: derivedStats.maxSp,
    def: derivedStats.def,
    atkMin: derivedStats.atkMin,
    atkMax: derivedStats.atkMax,
    magicMin: derivedStats.magicMin,
    magicMax: derivedStats.magicMax,
    wis: derivedStats.wis,
  };

  useEffect(() => {
    setLiveAppearance((prev) =>
      (prev.weaponEnchantLevel ?? 0) === derivedStats.weaponEnchantLevel
        ? prev
        : { ...prev, weaponEnchantLevel: derivedStats.weaponEnchantLevel }
    );
  }, [derivedStats.weaponEnchantLevel]);

  const showHudToast = useCallback(
    (text: string, tone: 'info' | 'success' | 'warn' | 'error' = 'info', durationMs = 3800) => {
      if (!text.trim()) return;
      if (hudToastTimerRef.current) {
        window.clearTimeout(hudToastTimerRef.current);
        hudToastTimerRef.current = null;
      }
      setHudToast({ id: Date.now() + Math.random(), text, tone });
      hudToastTimerRef.current = window.setTimeout(() => {
        hudToastTimerRef.current = null;
        setHudToast(null);
      }, durationMs);
    },
    []
  );

  const appendChat = useCallback(
    (channel: ChatMessageChannel, text: string, color = '#ececec', sender?: string) => {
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

  const awardPlayerExpAndGold = useCallback(
    (expGain: number, goldGain: number) => {
      const preview = applyLevelProgression(playerRef.current, expGain, goldGain, 0);
      setPlayer((p) => applyLevelProgression(p, expGain, goldGain, 0).next);
      if (preview.levelsGained > 0) {
        sfx.playLevelUp();
        bridgeRef.current?.spawnBuffEffect(
          `Lv. ${preview.next.level}`,
          '#facc15',
          'level_up'
        );
        appendChat(
          'sistema',
          L(
            `★ ¡Subiste al Nivel ${preview.next.level}! (+${preview.levelsGained * 7} pts de estado, +${preview.levelsGained * 3} pts de habilidad)`,
            `★ Level Up! Reached Level ${preview.next.level}! (+${preview.levelsGained * 7} stat pts, +${preview.levelsGained * 3} skill pts)`,
            `★ Nivel nou ${preview.next.level}! (+${preview.levelsGained * 7} pct statut, +${preview.levelsGained * 3} pct abilități)`
          ),
          '#facc15'
        );
      }
    },
    [appendChat, L]
  );

  useEffect(() => {
    if (!activeDuel || activeDuel.status !== 'countdown' || !activeDuel.duelId.startsWith('srv-')) return;
    if (activeDuel.secondsLeft <= 0) {
      setActiveDuel((prev) => (prev ? { ...prev, status: 'active', secondsLeft: 0 } : null));
      sfx.playLevelUp();
      const startMsg = L('⚔ ¡El duelo ha comenzado!', '⚔ The duel has begun!', '⚔ Duelul a început!');
      appendChat('sistema', startMsg, '#f87171');
      showHudToast(startMsg, 'success');
      return;
    }
    const timer = window.setTimeout(() => {
      setActiveDuel((prev) => {
        if (!prev || prev.status !== 'countdown') return prev;
        const nextSec = prev.secondsLeft - 1;
        if (nextSec <= 3 && nextSec > 0) {
          sfx.playUiClick();
        }
        return { ...prev, secondsLeft: nextSec };
      });
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [activeDuel, appendChat, L, showHudToast]);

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
        const colorMap: Record<ChatMessageChannel, string> = {
          normal: '#f8fafc',
          grupo: '#6ee7b7',
          gremio: '#93c5fd',
          susurro: '#f472b6',
          sistema: '#f2c94c',
        };
        appendChat(channel, text, colorMap[channel], sender);
      },
      onStatusNotice: (text) => {
        sfx.playSystemNotice();
        appendChat('sistema', text, '#facc15');
        showHudToast(text, 'info');
      },
      onPlayerSpawn: (pos) => {
        if (!Number.isFinite(pos.x) || !Number.isFinite(pos.z)) return;
        if (Math.abs(pos.x) <= 2048 && Math.abs(pos.z) <= 2048) {
          if (stageRef.current !== 'world') {
            pendingServerSpawnRef.current = {
              x: pos.x,
              y: Number.isFinite(pos.y) ? pos.y : 0,
              z: pos.z,
            };
          } else {
            bridgeRef.current?.teleportTo(pos.x, pos.z);
          }
        }
      },
      onMapChange: (dest) => {
        if (townRecallTimerRef.current) {
          window.clearTimeout(townRecallTimerRef.current);
          townRecallTimerRef.current = null;
        }
        setPlayerDead(false);
        travelRef.current(dest.mapId, dest.x, dest.z, undefined, { fromServer: true });
      },
      onPortalError: (_portalIdx, code) => {
        sfx.playError();
        appendChat(
          'sistema',
          L(
            `El portal rechazó el viaje (código ${code}: verifica facción, nivel o distancia).`,
            `Portal rejected travel (code ${code}: check faction, level or distance).`,
            `Portalul a respins călătoria (cod ${code}).`
          ),
          '#f87171'
        );
      },
      onGateKeeperResult: (ok) => {
        if (!ok) {
          sfx.playError();
          appendChat(
            'sistema',
            L(
              'El GateKeeper rechazó el teletransporte (oro insuficiente, distancia o destino inválido).',
              'GateKeeper rejected teleport (insufficient gold, distance or invalid destination).',
              'GateKeeper a respins teleportarea.'
            ),
            '#f87171'
          );
        }
      },
      onReturnToCharSelect: (reason, serverChars) => {
        setPlayerDead(false);
        setAutoMoveMode('none');
        setAutoCombatActive(false);
        setAutoCombatConfigOpen(false);
        setActiveNpc(null);
        setPortalModalState({ open: false, activePortalId: null });
        setActiveDuel(null);
        setIncomingDuelInvite(null);
        setPendingOutgoingDuelTarget(null);
        setPartyState(null);
        setIncomingPartyInvite(null);
        setPendingOutgoingPartyTarget(null);
        setSelectedRemotePlayerId(null);
        setCharacters(serverChars);
        sfx.startMenuMusic('bgm_select01');
        if (reason === 'death_ultimate') {
          setStartupExternalError(
            serverChars.length > 0
              ? L(
                  'Tu personaje ha muerto y el servidor te devolvió a selección de personajes.',
                  'Your character died and the server returned you to character selection.',
                  'Personajul tău a murit și serverul te-a întors la selecția de personaje.'
                )
              : L(
                  'No quedan personajes vivos en esta cuenta. Elige facción y crea uno nuevo.',
                  'No living characters remain on this account. Choose a faction and create a new one.',
                  'Nu mai există personaje în viață. Alege o facțiune și creează unul nou.'
                )
          );
        }
        if (serverChars.length > 0) {
          setSelectedCharacterId(serverChars[0].id);
          setStage('character');
        } else {
          setSelectedCharacterId(null);
          setStage('faction');
        }
      },
      onStatsSync: (patch) => {
        setPlayer((p) => ({
          ...p,
          name: patch.name && patch.name.trim() ? patch.name.trim() : p.name,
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
          atkMin: patch.atkMin ?? p.atkMin,
          atkMax: patch.atkMax ?? p.atkMax,
          magicMin: patch.magicMin ?? p.magicMin,
          magicMax: patch.magicMax ?? p.magicMax,
          def: patch.def ?? p.def,
          resist: patch.resist ?? p.resist,
          kill: patch.kill ?? p.kill,
          death: patch.death ?? p.death,
          victory: patch.victory ?? p.victory,
          defeat: patch.defeat ?? p.defeat,
        }));
      },
      onRemotePlayersSync: (players) => {
        if (networkModeRef.current !== 'online') return;
        setSrvRemotePlayers(players);
      },
      onExpGain: (expGain, bonus) => {
        if (networkModeRef.current !== 'online') return;
        const total = expGain + bonus;
        if (total > 0) {
          appendChat(
            'sistema',
            L(
              `+${total.toLocaleString()} EXP${bonus > 0 ? ` (Bono +${bonus.toLocaleString()})` : ''}`,
              `+${total.toLocaleString()} EXP${bonus > 0 ? ` (Bonus +${bonus.toLocaleString()})` : ''}`,
              `+${total.toLocaleString()} EXP${bonus > 0 ? ` (Bonus +${bonus.toLocaleString()})` : ''}`
            ),
            '#c084fc'
          );
        }
      },
      onLevelUp: (level, usableStatPoints, usableSkillPoints) => {
        if (networkModeRef.current !== 'online') return;
        sfx.playLevelUp();
        bridgeRef.current?.spawnBuffEffect(`Lv. ${level}`, '#facc15', 'level_up');
        appendChat(
          'sistema',
          L(
            `★ ¡Has subido al Nivel ${level}!`,
            `★ You reached Level ${level}!`,
            `★ Ai ajuns la Nivelul ${level}!`
          ),
          '#facc15'
        );
        setPlayer((p) => ({
          ...p,
          level,
          usableStatPoints,
          usableSkillPoints,
          hp: p.maxHp,
          mp: p.maxMp,
          sp: p.maxSp,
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
        } else if (patch.srcBag <= 5 && patch.dstBag <= 5) {
          setInventory((prev) => {
            const kept = prev.filter((i) => {
              const b = i.equipped ? 0 : (i.bag ?? 1);
              const s = i.bagSlot ?? i.slot ?? 0;
              return !(b === patch.srcBag && s === patch.srcSlot) && !(b === patch.dstBag && s === patch.dstSlot);
            });
            const next = [...kept];
            if (patch.srcItem) {
              next.push({
                ...patch.srcItem,
                bag: patch.srcBag,
                bagSlot: patch.srcSlot,
                slot: patch.srcSlot,
                equipped: patch.srcBag === 0,
              });
            }
            if (patch.dstItem) {
              next.push({
                ...patch.dstItem,
                bag: patch.dstBag,
                bagSlot: patch.dstSlot,
                slot: patch.dstSlot,
                equipped: patch.dstBag === 0,
              });
            }
            return next;
          });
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
      onItemUsed: (ev) => {
        const myCharNum = shaiyaClient.getActiveCharNumId();
        if (ev.objectId > 0 && myCharNum > 0 && ev.objectId !== myCharNum) return;
        const key = `${ev.bag}:${ev.slot}`;
        const localAt = recentlyUsedBagSlotRef.current[key] ?? 0;
        const alreadyHandledLocally = Date.now() - localAt < 1800;
        if (alreadyHandledLocally) {
          delete recentlyUsedBagSlotRef.current[key];
          return;
        }
        setInventory((prev) =>
          prev.flatMap((i) => {
            if ((i.bag ?? 1) === ev.bag && (i.bagSlot ?? i.slot ?? 0) === ev.slot) {
              return ev.count > 0 ? [{ ...i, qty: ev.count }] : [];
            }
            return [i];
          })
        );
        const meta = resolveShaiyaItemMeta(ev.type, ev.typeId);
        const kind = resolveItemKindFromType(ev.type, meta.effect, meta.name);
        const spec = parseConsumableEffect(ev.type, ev.typeId, meta.effect, kind, meta.name);
        if (spec.action === 'heal') {
          setPlayer((p) => ({
            ...p,
            hp: spec.fullRestore
              ? derivedMaxRef.current.maxHp
              : Math.min(derivedMaxRef.current.maxHp, p.hp + (spec.hpRestore ?? 0)),
            mp: spec.fullRestore
              ? derivedMaxRef.current.maxMp
              : Math.min(derivedMaxRef.current.maxMp, p.mp + (spec.mpRestore ?? 0)),
            sp: spec.fullRestore
              ? derivedMaxRef.current.maxSp
              : Math.min(derivedMaxRef.current.maxSp, p.sp + (spec.spRestore ?? 0)),
          }));
          if (spec.fullRestore || (spec.hpRestore ?? 0) > 0) {
            bridgeRef.current?.spawnHealEffect(
              spec.fullRestore ? derivedMaxRef.current.maxHp : (spec.hpRestore ?? 0),
              'item_use'
            );
          }
        } else if (spec.action === 'buff' && spec.buff) {
          const bSpec = spec.buff;
          setActiveBuffs((prev) => [
            ...prev.filter((b) => b.slotGroup !== bSpec.slotGroup),
            {
              id: `${bSpec.slotGroup}-${Date.now()}`,
              name: bSpec.name,
              category: 'brebaje',
              slotGroup: bSpec.slotGroup,
              accent: bSpec.accent,
              iconSheet: meta.sheet,
              iconCell: meta.cell,
              expiresAt: Date.now() + bSpec.durationSec * 1000,
              bonuses: bSpec.bonuses,
            },
          ]);
          bridgeRef.current?.spawnBuffEffect(bSpec.name, bSpec.accent, bSpec.slotGroup);
        }
      },
      onSkillBuffSync: (ev) => {
        const myCharNum = shaiyaClient.getActiveCharNumId();
        if (ev.objectId > 0 && myCharNum > 0 && ev.objectId !== myCharNum) return;
        if (ev.action === 'keep') {
          setPlayer((p) => ({
            ...p,
            hp: typeof ev.health === 'number' ? Math.min(derivedMaxRef.current.maxHp, ev.health) : p.hp,
            mp: typeof ev.mana === 'number' ? Math.min(derivedMaxRef.current.maxMp, ev.mana) : p.mp,
            sp: typeof ev.stamina === 'number' ? Math.min(derivedMaxRef.current.maxSp, ev.stamina) : p.sp,
          }));
          return;
        }
        if (!ev.skillId) return;
        const slotGroup = `srv_skill_${ev.skillId}`;
        if (ev.action === 'remove') {
          setActiveBuffs((prev) => prev.filter((b) => b.slotGroup !== slotGroup));
          return;
        }
        setActiveBuffs((prev) => {
          const lv = ev.skillLv ?? 1;
          return [
            ...prev.filter((b) => b.slotGroup !== slotGroup),
            {
              id: `${slotGroup}-${Date.now()}`,
              name: `Buff #${ev.skillId} Nv.${lv}`,
              category: 'skill',
              slotGroup,
              accent: '#60a5fa',
              expiresAt: Date.now() + 180_000,
              bonuses: { def: 12 * lv, atk: 10 * lv },
            },
          ];
        });
      },
      onSkillHealOrBuff: (ev) => {
        const myCharNum = shaiyaClient.getActiveCharNumId();
        if (ev.targetId === myCharNum || ev.targetId === 0) {
          if (ev.healHp > 0 || ev.healMp > 0 || ev.healSp > 0) {
            sfx.playHeal();
            setPlayer((p) => ({
              ...p,
              hp: Math.min(derivedMaxRef.current.maxHp, p.hp + ev.healHp),
              mp: Math.min(derivedMaxRef.current.maxMp, p.mp + ev.healMp),
              sp: Math.min(derivedMaxRef.current.maxSp, p.sp + ev.healSp),
            }));
            if (ev.healHp > 0) {
              bridgeRef.current?.spawnHealEffect(ev.healHp, `srv_${ev.skillId}`);
            }
          }
        } else if (ev.attackerId === myCharNum && ev.healHp > 0) {
          bridgeRef.current?.playAllyHealFx?.({
            targetId: `srv-${ev.targetId}`,
            amount: ev.healHp,
            isLocalTarget: false,
          });
        }
      },
      onBlacksmithResult: (ev) => {
        if (typeof ev.gold === 'number') {
          setPlayer((p) => ({ ...p, gold: ev.gold! }));
        }
        if (!ev.ok) {
          if (ev.action === 'link' || ev.action === 'enchant' || ev.action === 'extract') {
            sfx.playLapisAction(false);
          } else {
            sfx.playError();
          }
          appendChat(
            'sistema',
            L(
              `El Herrero informó un fallo en la operación (${ev.action}).`,
              `Blacksmith operation failed (${ev.action}).`,
              `Operația la Fierar a eșuat (${ev.action}).`
            ),
            '#fca5a5'
          );
          return;
        }
        if (ev.action === 'repair' && typeof ev.bag === 'number' && typeof ev.slot === 'number') {
          sfx.playRepair();
          setInventory((prev) =>
            prev.map((i) => {
              if (ev.bag === 0xff || ((i.equipped ? 0 : (i.bag ?? 1)) === ev.bag && (i.bagSlot ?? i.slot ?? 0) === ev.slot)) {
                return { ...i, quality: i.maxDurability ?? 500 };
              }
              return i;
            })
          );
        } else if (ev.action === 'link' || ev.action === 'extract') {
          sfx.playLapisAction(true);
          setInventory((prev) =>
            prev.flatMap((i) => {
              const b = i.equipped ? 0 : (i.bag ?? 1);
              const s = i.bagSlot ?? i.slot ?? 0;
              if (typeof ev.bag === 'number' && typeof ev.slot === 'number' && b === ev.bag && s === ev.slot && ev.gems) {
                return [{ ...i, gems: ev.gems }];
              }
              if (typeof ev.lapisBag === 'number' && typeof ev.lapisSlot === 'number' && b === ev.lapisBag && s === ev.lapisSlot) {
                const nextQty = typeof ev.lapisCount === 'number' ? ev.lapisCount : i.qty - 1;
                return nextQty > 0 ? [{ ...i, qty: nextQty }] : [];
              }
              if (typeof ev.matBag === 'number' && typeof ev.matSlot === 'number' && b === ev.matBag && s === ev.matSlot) {
                const nextQty = typeof ev.matCount === 'number' ? ev.matCount : i.qty - 1;
                return nextQty > 0 ? [{ ...i, qty: nextQty }] : [];
              }
              return [i];
            })
          );
        } else if (ev.action === 'enchant' && typeof ev.bag === 'number' && typeof ev.slot === 'number') {
          sfx.playLapisAction(true);
          setInventory((prev) =>
            prev.flatMap((i) => {
              const b = i.equipped ? 0 : (i.bag ?? 1);
              const s = i.bagSlot ?? i.slot ?? 0;
              if (b === ev.bag && s === ev.slot) {
                const nextEnchant = typeof ev.enchantLevel === 'number' ? ev.enchantLevel : (i.enchantLevel ?? 0) + 1;
                return [{ ...i, enchantLevel: nextEnchant, craftName: ev.craftName ?? i.craftName }];
              }
              if (typeof ev.lapisBag === 'number' && typeof ev.lapisSlot === 'number' && b === ev.lapisBag && s === ev.lapisSlot) {
                return i.qty > 1 ? [{ ...i, qty: i.qty - 1 }] : [];
              }
              return [i];
            })
          );
        } else if (ev.action === 'recreate' && typeof ev.bag === 'number' && typeof ev.slot === 'number') {
          sfx.playLapisAction(true);
          setInventory((prev) =>
            prev.flatMap((i) => {
              const b = i.equipped ? 0 : (i.bag ?? 1);
              const s = i.bagSlot ?? i.slot ?? 0;
              if (b === ev.bag && s === ev.slot) {
                return [{ ...i, craftName: ev.craftName ?? i.craftName }];
              }
              if (typeof ev.lapisBag === 'number' && typeof ev.lapisSlot === 'number' && b === ev.lapisBag && s === ev.lapisSlot) {
                return i.qty > 1 ? [{ ...i, qty: i.qty - 1 }] : [];
              }
              return [i];
            })
          );
        }
      },
      onShopResult: (ev) => {
        if (typeof ev.gold === 'number') {
          setPlayer((p) => ({ ...p, gold: ev.gold! }));
        }
        if (!ev.ok) {
          sfx.playError();
          appendChat(
            'sistema',
            L('El mercader rechazó la operación (oro o espacio insuficiente).', 'Merchant rejected transaction.', 'Neguțătorul a respins tranzacția.'),
            '#f87171'
          );
          return;
        }
        if (ev.action === 'buy' && ev.item) {
          sfx.playPurchase();
          setInventory((prev) => [
            ...prev.filter((i) => !((i.bag ?? 1) === ev.item!.bag && (i.bagSlot ?? i.slot ?? 0) === ev.item!.bagSlot)),
            ev.item!,
          ]);
        } else if (ev.action === 'sell' && typeof ev.bag === 'number' && typeof ev.slot === 'number') {
          sfx.playSell();
          setInventory((prev) =>
            prev.flatMap((i) => {
              if ((i.bag ?? 1) === ev.bag && (i.bagSlot ?? i.slot ?? 0) === ev.slot) {
                const rem = typeof ev.count === 'number' ? ev.count : 0;
                return rem > 0 ? [{ ...i, qty: rem }] : [];
              }
              return [i];
            })
          );
        }
      },
      onQuestSync: (ev) => {
        if (!ev.success) return;
        const targetId = `q${ev.questId}`;
        if (ev.action === 'accept') {
          setQuests((qs) =>
            qs.map((q) => (q.id === targetId || q.id === String(ev.questId) ? { ...q, status: 'active' } : q))
          );
        } else if (ev.action === 'finish') {
          sfx.playLevelUp();
          if ((ev.exp ?? 0) > 0 || (ev.gold ?? 0) > 0) {
            awardPlayerExpAndGold(ev.exp ?? 0, ev.gold ?? 0);
          }
          setQuests((qs) =>
            qs.map((q) =>
              q.id === targetId || q.id === String(ev.questId)
                ? { ...q, status: 'turned_in', completed: true }
                : q
            )
          );
        }
      },
      onPlayerDamage: (dmgHp, dmgMp, dmgSp) => {
        setPlayer((p) => {
          const nextHp = Math.max(0, p.hp - dmgHp);
          if (nextHp <= 0 && p.hp > 0) {
            setPlayerDead(true);
            setLiveAppearance((ap) => (ap.mounted ? { ...ap, mounted: false } : ap));
            sfx.playPlayerDeath(livePrefixRef.current);
            appendChat('sistema', formatUiText(langRef.current, 'msg.diedCombat'), '#f87171');
          } else if (dmgHp > 0 && nextHp > 0) {
            sfx.playPlayerHurt(livePrefixRef.current);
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
        sfx.playPlayerDeath(livePrefixRef.current);
        appendChat('sistema', formatUiText(langRef.current, 'msg.diedOverlay'), '#f87171');
      },
      onPlayerRevive: (pos) => {
        setPlayerDead(false);
        setPlayer((p) => ({
          ...p,
          hp: Math.max(Math.round(derivedMaxRef.current.maxHp * 0.5), p.hp),
          mp: Math.max(Math.round(derivedMaxRef.current.maxMp * 0.5), p.mp),
          sp: Math.max(Math.round(derivedMaxRef.current.maxSp * 0.5), p.sp),
        }));
        if (pos && Math.abs(pos.x) <= 2048 && Math.abs(pos.z) <= 2048) {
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
        sfx.playPickup();
        appendChat('sistema', formatUiText(langRef.current, 'msg.itemMailTaken', { slot }), '#fde047');
      },
      onWhisper: ({ fromName, text }) => {
        sfx.playWhisperNotice();
        if (fromName && fromName.trim()) {
          setLastWhisperTarget({ name: fromName.trim() });
        }
        appendChat(
          'susurro',
          text,
          '#f472b6',
          formatUiText(langRef.current, 'msg.whisperFrom', { name: fromName })
        );
        showHudToast(`${fromName}: ${text}`, 'info', 3000);
      },
      onDuelInvite: (inv) => {
        sfx.playDuelEvent('invite');
        const expiresAt = Date.now() + 11_000;
        setIncomingDuelInvite({
          duelId: `srv-duel-${inv.fromCharId}`,
          fromId: inv.fromId,
          fromName: inv.fromName,
          fromFaction: inv.fromFaction,
          fromLevel: inv.fromLevel,
          fromClass: inv.fromClass,
          expiresAt,
        });
        const duelMsg =
          inv.fromLevel > 0
            ? formatUiText(langRef.current, 'msg.duelInvited', {
                name: inv.fromName,
                level: inv.fromLevel,
                className: translateClassName(inv.fromClass, langRef.current),
              })
            : L(
                `[Duelo] ¡${inv.fromName} te reta a un combate 1v1!`,
                `[Duel] ${inv.fromName} challenges you to a 1v1 duel!`,
                `[Duel] ${inv.fromName} te provoacă la un duel 1v1!`
              );
        appendChat('sistema', duelMsg, '#fde047');
        showHudToast(duelMsg, 'warn');
      },
      onDuelState: (ev) => {
        if (pendingDuelTimerRef.current) {
          window.clearTimeout(pendingDuelTimerRef.current);
          pendingDuelTimerRef.current = null;
        }
        if (ev.status === 'accepted') {
          setIncomingDuelInvite(null);
          setPendingOutgoingDuelTarget(null);
          if (ev.opponentId) {
            setSelectedMobId(null);
            setSelectedRemotePlayerId(ev.opponentId);
          }
        } else if (ev.status === 'countdown') {
          setIncomingDuelInvite(null);
          setPendingOutgoingDuelTarget(null);
          const oppId = ev.opponentId ?? '';
          const oppName = ev.opponentName ?? 'Rival';
          const mySrvId = shaiyaClient.getActiveCharId() ?? `srv-${playerRef.current.name}`;
          if (oppId) {
            setSelectedMobId(null);
            setSelectedRemotePlayerId(oppId);
          }
          setActiveDuel((prev) => ({
            duelId: prev?.duelId ?? `srv-duel-${oppId || 'active'}`,
            p1Id: prev?.p1Id ?? mySrvId,
            p1Name: prev?.p1Name ?? playerRef.current.name,
            p1Faction: prev?.p1Faction ?? playerFactionRef.current,
            p2Id: oppId || prev?.p2Id || 'srv-rival',
            p2Name: oppName || prev?.p2Name || 'Rival',
            p2Faction: prev?.p2Faction ?? playerFactionRef.current,
            mapId: activeMapIdRef.current,
            status: 'countdown',
            secondsLeft: ev.secondsLeft ?? 5,
          }));
          sfx.playUiClick();
          appendChat(
            'sistema',
            formatUiText(langRef.current, 'msg.duelCountdownStart', {
              p1: playerRef.current.name,
              p2: oppName,
            }),
            '#fde047'
          );
        } else if (ev.status === 'active') {
          const alreadyActive = activeDuelRef.current?.status === 'active';
          setIncomingDuelInvite(null);
          setPendingOutgoingDuelTarget(null);
          if (ev.opponentId) {
            setSelectedMobId(null);
            setSelectedRemotePlayerId(ev.opponentId);
          }
          setActiveDuel((prev) =>
            prev
              ? { ...prev, status: 'active', secondsLeft: 0 }
              : {
                  duelId: `srv-duel-${ev.opponentId ?? 'active'}`,
                  p1Id: shaiyaClient.getActiveCharId() ?? `srv-${playerRef.current.name}`,
                  p1Name: playerRef.current.name,
                  p1Faction: playerFactionRef.current,
                  p2Id: ev.opponentId ?? 'srv-rival',
                  p2Name: ev.opponentName ?? 'Rival',
                  p2Faction: playerFactionRef.current,
                  mapId: activeMapIdRef.current,
                  status: 'active',
                  secondsLeft: 0,
                }
          );
          if (!alreadyActive) {
            sfx.playDuelEvent('start');
            const startMsg = L('⚔ ¡El duelo ha comenzado!', '⚔ The duel has begun!', '⚔ Duelul a început!');
            appendChat('sistema', startMsg, '#f87171');
            showHudToast(startMsg, 'success');
          }
        } else if (ev.status === 'declined') {
          setPendingOutgoingDuelTarget(null);
          setIncomingDuelInvite(null);
          setActiveDuel(null);
          sfx.playError();
          const declinedMsg =
            ev.code === 2 || ev.code === 4
              ? L(
                  `[Duelo] ${ev.opponentName || 'El jugador'} no está disponible o rechazó el combate (código ${ev.code}).`,
                  `[Duel] ${ev.opponentName || 'Player'} is unavailable or declined the duel (code ${ev.code}).`,
                  `[Duel] ${ev.opponentName || 'Jucătorul'} nu este disponibil sau a refuzat duelul (cod ${ev.code}).`
                )
              : formatUiText(langRef.current, 'msg.duelDeclined', {
                  name: ev.opponentName || 'Rival',
                });
          appendChat('sistema', declinedMsg, '#fca5a5');
          showHudToast(declinedMsg, 'warn');
        } else if (ev.status === 'ended') {
          setPendingOutgoingDuelTarget(null);
          setIncomingDuelInvite(null);
          setSelectedRemotePlayerId(null);
          setWhisperOpen(false);
          if (ev.isResult) {
            const myCharNum = shaiyaClient.getActiveCharNumId();
            const myId = shaiyaClient.getActiveCharId() ?? `srv-${playerRef.current.name}`;
            const oppId = ev.opponentId ?? 'srv-rival';
            const oppName = ev.opponentName || 'Rival';
            const oppState = srvRemotePlayersRef.current.find((rp) => rp.id === oppId);
            const iWon =
              typeof ev.winnerCharId === 'number' && ev.winnerCharId > 0
                ? ev.winnerCharId === myCharNum
                : typeof ev.loserCharId === 'number' && ev.loserCharId > 0
                  ? ev.loserCharId !== myCharNum
                  : playerDeadRef.current
                    ? false
                    : oppState?.dead
                      ? true
                      : ev.code === 1 || !playerDeadRef.current;
            const summary: DuelEndSummary = {
              duelId: `srv-duel-${oppId}`,
              winnerId: iWon ? myId : oppId,
              winnerName: iWon ? playerRef.current.name : oppName,
              loserId: iWon ? oppId : myId,
              loserName: iWon ? oppName : playerRef.current.name,
              reason: 'ko',
            };
            setActiveDuel(null);
            setDuelResult(summary);
            if (duelResultTimerRef.current) {
              window.clearTimeout(duelResultTimerRef.current);
            }
            duelResultTimerRef.current = window.setTimeout(() => {
              duelResultTimerRef.current = null;
              setDuelResult(null);
            }, 6000);
            if (iWon) {
              sfx.playLevelUp();
              const winMsg = formatUiText(langRef.current, 'msg.duelWon', { name: oppName });
              appendChat('sistema', winMsg, '#4ade80');
              showHudToast(winMsg, 'success');
            } else {
              sfx.playDuelEvent('end');
              const loseMsg = formatUiText(langRef.current, 'msg.duelLost', { name: oppName });
              appendChat('sistema', loseMsg, '#fca5a5');
              showHudToast(loseMsg, 'warn');
            }
          } else {
            setActiveDuel(null);
            const endedMsg =
              typeof ev.code === 'number' && ev.code > 0
                ? `${formatUiText(langRef.current, 'msg.duelCancelled')} (código ${ev.code})`
                : formatUiText(langRef.current, 'msg.duelCancelled');
            appendChat('sistema', endedMsg, '#fde047');
            showHudToast(endedMsg, 'info');
          }
        }
      },
      onPartyInvite: (inv) => {
        sfx.playPartyEvent('invite');
        const expiresAt = Date.now() + 30_000;
        setIncomingPartyInvite({
          inviteId: `srv-${inv.isAlliance ? 'raid' : 'party'}-${inv.fromCharId || inv.fromName}`,
          fromId: inv.fromId,
          fromName: inv.fromName,
          fromFaction: inv.fromFaction,
          fromLevel: inv.fromLevel,
          fromClass: inv.fromClass,
          isAlliance: inv.isAlliance,
          expiresAt,
        });
        appendChat(
          'grupo',
          inv.isAlliance
            ? L(
                `${inv.fromName} te invita a una Alianza.`,
                `${inv.fromName} invites you to an Alliance.`,
                `${inv.fromName} te invită într-o Alianță.`
              )
            : inv.fromLevel > 0
              ? formatUiText(langRef.current, 'msg.partyInvited', {
                  name: inv.fromName,
                  level: inv.fromLevel,
                  className: translateClassName(inv.fromClass, langRef.current),
                })
              : L(
                  `[Grupo] ${inv.fromName} te invitó a su grupo.`,
                  `[Party] ${inv.fromName} invited you to a party.`,
                  `[Grup] ${inv.fromName} te-a invitat în grupul său.`
                ),
          inv.isAlliance ? '#c4b5fd' : '#6ee7b7'
        );
      },
      onPartySync: (ev) => {
        if (pendingPartyTimerRef.current) {
          window.clearTimeout(pendingPartyTimerRef.current);
          pendingPartyTimerRef.current = null;
        }
        if (ev.event === 'declined') {
          setPendingOutgoingPartyTarget(null);
          sfx.playError();
          appendChat(
            'grupo',
            formatUiText(langRef.current, 'msg.partyDeclined', {
              name: ev.actorName || 'Jugador',
            }),
            '#fca5a5'
          );
          return;
        }
        if (ev.event === 'left' || ev.event === 'disbanded') {
          setPendingOutgoingPartyTarget(null);
          setPartyState(null);
          appendChat('grupo', formatUiText(langRef.current, 'msg.partyDisbanded'), '#fde047');
          return;
        }
        if (ev.event === 'member_left' && ev.actorId) {
          setPartyState((prev) => {
            if (!prev) return null;
            const nextMembers = prev.members.filter((m) => m.id !== ev.actorId);
            return nextMembers.length > 1 ? { ...prev, members: nextMembers } : null;
          });
          return;
        }
        if (ev.event === 'joined' || ev.event === 'member_joined') {
          setPendingOutgoingPartyTarget((pending) => {
            const mySrvId = shaiyaClient.getActiveCharId() ?? `srv-${playerRef.current.name}`;
            const joinedId = ev.actorId ?? pending?.targetId;
            const joinedName = ev.actorName ?? pending?.targetName;
            setPartyState((prev) => {
              const myEntry: PartyMemberInfo = {
                id: mySrvId,
                name: playerRef.current.name,
                faction: playerFactionRef.current,
                className: playerRef.current.className,
                level: playerRef.current.level,
                mapId: activeMapIdRef.current,
                hp: playerRef.current.hp,
                maxHp: playerRef.current.maxHp,
                dead: playerRef.current.hp <= 0,
              };
              const baseMembers = prev?.members?.length ? [...prev.members] : [myEntry];
              if (joinedId && joinedName && !baseMembers.some((m) => m.id === joinedId || m.name.toLowerCase() === joinedName.toLowerCase())) {
                const matched = srvRemotePlayersRef.current.find(
                  (rp) => rp.id === joinedId || rp.name.toLowerCase() === joinedName.toLowerCase()
                );
                baseMembers.push({
                  id: joinedId,
                  name: matched?.name ?? joinedName,
                  faction: matched?.faction ?? playerFactionRef.current,
                  className: matched?.className ?? 'Luchador',
                  level: matched?.level ?? 0,
                  mapId: matched?.mapId ?? activeMapIdRef.current,
                  hp: matched?.hp ?? 1800,
                  maxHp: matched?.maxHp ?? 1800,
                  dead: matched?.dead ?? false,
                });
              }
              return {
                partyId: prev?.partyId ?? `srv-party-${Date.now()}`,
                leaderId: prev?.leaderId ?? mySrvId,
                isAlliance: Boolean(prev?.isAlliance || ev.isAlliance),
                maxMembers: ev.isAlliance || prev?.isAlliance ? 30 : 7,
                members: baseMembers,
              };
            });
            return null;
          });
          setSelectedRemotePlayerId(null);
          setWhisperOpen(false);
          sfx.playPartyEvent('join');
          appendChat('grupo', formatUiText(langRef.current, 'msg.partyJoined'), '#6ee7b7');
        }
      },
      onZoneDropEnter: (drop) => {
        lastServerDropAtRef.current = Date.now();
        sfx.playItemDrop(drop.rarity, drop.isGold);
        setGroundDrops((prev) => {
          const next = prev.filter((d) => d.id !== drop.id && Date.now() - d.createdAt < 110_000);
          return [...next.slice(-38), drop];
        });
      },
      onZoneDropLeave: (objectId) => {
        setGroundDrops((prev) => prev.filter((d) => d.serverObjectId !== objectId));
      },
      onDisconnected: (reason) => {
        const wasOnline = networkModeRef.current === 'online';
        networkModeRef.current = 'local';
        setNetworkMode('local');
        setGroundDrops([]);
        setDropTags([]);
        setSrvRemotePlayers([]);
        setWsRemotePlayers([]);
        setActiveNpc(null);
        setPortalModalState({ open: false, activePortalId: null });
        setActiveDuel(null);
        setIncomingDuelInvite(null);
        setPendingOutgoingDuelTarget(null);
        setPartyState(null);
        setIncomingPartyInvite(null);
        setPendingOutgoingPartyTarget(null);
        setSelectedRemotePlayerId(null);
        setAutoMoveMode('none');
        setAutoCombatActive(false);
        setPlayerDead(false);
        setPlayer((p) => (p.server.startsWith('Shaiya ') ? { ...p, server: 'Shaiya JeClan (Local)' } : p));
        if (wasOnline) {
          const msg = L(
            `Se perdió la conexión con el servidor (${reason}). Inicia sesión nuevamente. Exporta el .txt de diagnóstico abajo si vuelve a ocurrir.`,
            `Connection to server lost (${reason}). Please log in again. Export the diagnostic .txt below if this happens again.`,
            `Conexiunea cu serverul a fost pierdută (${reason}). Autentifică-te din nou. Exportă fișierul .txt de diagnostic mai jos dacă se repetă.`
          );
          setStartupExternalError(msg);
          if (stageRef.current !== 'login') {
            sfx.startMenuMusic('bgm_login001');
            setStage('login');
          }
          return;
        }
        appendChat(
          'sistema',
          formatUiText(langRef.current, 'msg.netDisconnected', { reason }),
          '#fca5a5'
        );
      },
    });
  }, [L, appendChat, showHudToast]);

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
      hp: Math.min(player.hp, derivedStats.maxHp),
      maxHp: derivedStats.maxHp,
      atkPower: Math.max(derivedStats.atkMax, derivedStats.magicMax),
      defPower: derivedStats.def,
      weaponUrl: liveAppearance.weaponUrl,
      weaponClass: liveAppearance.weaponClass,
      shieldUrl: liveAppearance.shieldUrl,
      armorTier: liveAppearance.armorTier ?? '1',
      helmetEnabled: Boolean(liveAppearance.helmetEnabled),
      costumeId: liveAppearance.costumeId ?? null,
      wingsId: liveAppearance.wingsId ?? null,
      mountId: liveAppearance.mountId ?? null,
      costumeGlbMeta: liveAppearance.customGlbCostume ?? null,
      weaponEnchantLevel: derivedStats.weaponEnchantLevel,
      mounted: Boolean(liveAppearance.mounted),
      kill: player.kill,
      death: player.death,
      dead: playerDead,
    }),
    [
      activeMapId,
      derivedStats.atkMax,
      derivedStats.def,
      derivedStats.magicMax,
      derivedStats.maxHp,
      derivedStats.weaponEnchantLevel,
      liveAppearance.armorTier,
      liveAppearance.costumeId,
      liveAppearance.customGlbCostume,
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
      player.className,
      player.death,
      player.hp,
      player.kill,
      player.level,
      player.name,
      playerDead,
      playerFaction,
      pvpPlayerId,
    ]
  );

  const latestNetStateRef = useRef<() => PlayerNetState>(() => buildLocalPlayerNetState());
  latestNetStateRef.current = () => buildLocalPlayerNetState();

  const myServerPlayerId = activeSavedChar?.id ?? shaiyaClient.getActiveCharId();
  const isMyHudId = useCallback(
    (id?: string | null) => Boolean(id && (id === pvpPlayerId || (myServerPlayerId && id === myServerPlayerId))),
    [myServerPlayerId, pvpPlayerId]
  );

  const activeDuelOpponentId = activeDuel
    ? isMyHudId(activeDuel.p1Id)
      ? activeDuel.p2Id
      : isMyHudId(activeDuel.p2Id)
        ? activeDuel.p1Id
        : null
    : null;

  const findWsPeerForTarget = useCallback(
    (target: { id?: string; name?: string }) => {
      if (target.id && !target.id.startsWith('srv-') && !target.id.startsWith('name-')) {
        return { id: target.id, name: target.name ?? '' };
      }
      const cleanName = (target.name ?? '').trim().toLowerCase();
      if (!cleanName) return null;
      const wsMatch =
        wsRemotePlayers.find((p) => p.name.toLowerCase() === cleanName) ??
        allOnlinePlayers.find((p) => p.name.toLowerCase() === cleanName);
      return wsMatch ? { id: wsMatch.id, name: wsMatch.name } : null;
    },
    [allOnlinePlayers, wsRemotePlayers]
  );

  const resolveServerCharNumId = useCallback(
    (target: { id?: string; name?: string }): number => {
      if (target.id?.startsWith('srv-')) {
        const n = Number(target.id.slice(4));
        if (Number.isFinite(n) && n > 0) return n;
      }
      const rawName = (target.name ?? '').trim();
      if (rawName.startsWith('#')) {
        const n = Number(rawName.slice(1));
        if (Number.isFinite(n) && n > 0) return n;
      }
      const cleanName = rawName.toLowerCase();
      if (cleanName) {
        const srvMatch = srvRemotePlayers.find((p) => p.name.toLowerCase() === cleanName);
        if (srvMatch?.id.startsWith('srv-')) {
          const n = Number(srvMatch.id.slice(4));
          if (Number.isFinite(n) && n > 0) return n;
        }
      }
      return 0;
    },
    [srvRemotePlayers]
  );

  const dispatchPartyInvite = useCallback(
    (target: { id: string; name: string }, isAlliance: boolean) => {
      let sentOk = false;
      if (networkMode === 'online') {
        const charId = resolveServerCharNumId(target);
        sentOk = shaiyaClient.sendPartyInvite({
          charId: charId || undefined,
          targetName: target.name,
          isAlliance,
        });
        if (!sentOk) {
          sfx.playError();
          appendChat(
            'sistema',
            L(
              `No se pudo enviar invitación a ${target.name} (verifica que esté conectado o espera 1s al servidor).`,
              `Could not send invite to ${target.name} (verify online status or wait 1s).`,
              `Nu s-a putut trimite invitația către ${target.name}.`
            ),
            '#fca5a5'
          );
          return;
        }
      } else {
        const wsPeer = findWsPeerForTarget(target);
        if (wsPeer && pvpClient.isConnected()) {
          pvpClient.sendPartyInvite(wsPeer.id, isAlliance);
          sentOk = true;
        }
        if (!sentOk) {
          sfx.playError();
          appendChat(
            'sistema',
            L(
              `No se pudo enviar invitación a ${target.name} (sin conexión al servidor).`,
              `Could not send invite to ${target.name} (not connected).`,
              `Nu s-a putut trimite invitația către ${target.name}.`
            ),
            '#fca5a5'
          );
          return;
        }
      }
      setPendingOutgoingPartyTarget({ targetId: target.id, targetName: target.name });
      if (pendingPartyTimerRef.current) window.clearTimeout(pendingPartyTimerRef.current);
      pendingPartyTimerRef.current = window.setTimeout(() => {
        pendingPartyTimerRef.current = null;
        setPendingOutgoingPartyTarget((cur) => (cur?.targetId === target.id ? null : cur));
      }, 30_000);
      if (networkMode === 'online') {
        appendChat(
          'grupo',
          isAlliance
            ? L(
                `Invitación a Alianza enviada a ${target.name}.`,
                `Alliance invite sent to ${target.name}.`,
                `Invitație la Alianță trimisă către ${target.name}.`
              )
            : formatUiText(langRef.current, 'msg.partyInviteSent', { name: target.name }),
          isAlliance ? '#c4b5fd' : '#6ee7b7'
        );
      }
    },
    [L, appendChat, findWsPeerForTarget, networkMode, resolveServerCharNumId]
  );

  const dispatchDuelInvite = useCallback(
    (target: { id: string; name: string; dead?: boolean; faction?: FactionId }) => {
      if (playerDeadRef.current) {
        const msg = L(
          'No puedes iniciar un combate mientras estás muerto.',
          'You cannot start a duel while dead.',
          'Nu poți începe un duel cât timp ești mort.'
        );
        sfx.playError();
        appendChat('sistema', msg, '#fca5a5');
        showHudToast(msg, 'warn');
        return false;
      }
      if (target.dead) {
        const msg = L(
          `${target.name} está muerto y no puede aceptar duelos.`,
          `${target.name} is dead and cannot duel.`,
          `${target.name} este mort și nu poate accepta dueluri.`
        );
        sfx.playError();
        appendChat('sistema', msg, '#fca5a5');
        showHudToast(msg, 'warn');
        return false;
      }
      if (activeDuel) {
        const msg = L(
          'Ya estás en un combate de duelo activo.',
          'You are already in an active duel.',
          'Ești deja într-un duel activ.'
        );
        sfx.playError();
        appendChat('sistema', msg, '#fca5a5');
        showHudToast(msg, 'warn');
        return false;
      }
      if (networkMode === 'online') {
        if (
          target.faction &&
          target.faction !== playerFactionRef.current &&
          activeMapIdRef.current !== 39 &&
          activeMapIdRef.current !== 40
        ) {
          const msg = L(
            'Los duelos entre bandos distintos solo están permitidos en los mapas 39 y 40.',
            'Cross-faction duels are only allowed on maps 39 and 40.',
            'Duelurile între facțiuni diferite sunt permise doar pe hărțile 39 și 40.'
          );
          sfx.playError();
          appendChat('sistema', msg, '#fca5a5');
          showHudToast(msg, 'warn');
          return false;
        }
        const charId = resolveServerCharNumId(target);
        const blockReason = shaiyaClient.getDuelBlockReason(charId);
        const sentOk = !blockReason && shaiyaClient.sendDuelInvite(charId, target.name);
        if (!sentOk) {
          sfx.playError();
          const errMsg =
            blockReason ??
            L(
              `${target.name} debe estar visible en el mismo mapa para retarlo a combate.`,
              `${target.name} must be nearby on the same map to duel.`,
              `${target.name} trebuie să fie pe aceeași hartă pentru duel.`
            );
          appendChat('sistema', errMsg, '#fca5a5');
          showHudToast(errMsg, 'error');
          return false;
        }
      } else {
        if (!pvpClient.isConnected()) {
          sfx.playError();
          const errMsg = L(
            'Sin conexión al canal PvP. Espera un segundo a que reconecte.',
            'Not connected to PvP channel. Please wait a second to reconnect.',
            'Fără conexiune la canalul PvP. Așteaptă reconectarea.'
          );
          appendChat('sistema', errMsg, '#fca5a5');
          showHudToast(errMsg, 'error');
          return false;
        }
        const wsPeer = findWsPeerForTarget(target);
        if (!wsPeer) {
          sfx.playError();
          const errMsg = L(
            `${target.name} debe estar visible en el mismo mapa para retarlo a combate.`,
            `${target.name} must be nearby on the same map to duel.`,
            `${target.name} trebuie să fie pe aceeași hartă pentru duel.`
          );
          appendChat('sistema', errMsg, '#fca5a5');
          showHudToast(errMsg, 'error');
          return false;
        }
        pvpClient.sendDuelInvite(wsPeer.id);
      }
      setPendingOutgoingDuelTarget({ targetId: target.id, targetName: target.name });
      if (pendingDuelTimerRef.current) window.clearTimeout(pendingDuelTimerRef.current);
      const inviteTimeoutMs = networkMode === 'online' ? 11_500 : 30_000;
      pendingDuelTimerRef.current = window.setTimeout(() => {
        pendingDuelTimerRef.current = null;
        setPendingOutgoingDuelTarget((cur) => (cur?.targetId === target.id ? null : cur));
      }, inviteTimeoutMs);
      const sentMsg = formatUiText(langRef.current, 'msg.duelInviteSent', { name: target.name });
      if (networkMode === 'online') {
        appendChat('sistema', sentMsg, '#fde047');
      }
      showHudToast(sentMsg, 'info');
      return true;
    },
    [L, activeDuel, appendChat, findWsPeerForTarget, networkMode, resolveServerCharNumId, showHudToast]
  );

  const dispatchWhisper = useCallback(
    (target: { id?: string; name: string }, rawMessage: string) => {
      const trimmed = rawMessage.trim();
      const cleanName = target.name.trim();
      if (!trimmed || !cleanName) return false;
      setLastWhisperTarget({ id: target.id, name: cleanName });
      if (networkMode === 'online') {
        const sentServer = shaiyaClient.sendWhisper(cleanName, trimmed);
        if (!sentServer) {
          sfx.playError();
          const errMsg = L(
            `No se pudo susurrar a ${cleanName} (espera que el servidor resuelva su nombre).`,
            `Could not whisper ${cleanName} (waiting for character name).`,
            `Nu s-a putut șopti lui ${cleanName}.`
          );
          appendChat('susurro', errMsg, '#fca5a5');
          showHudToast(errMsg, 'error');
          return false;
        }
        appendChat(
          'susurro',
          trimmed,
          '#f472b6',
          formatUiText(langRef.current, 'msg.whisperTo', { name: cleanName })
        );
        return true;
      }
      const wsPeer = findWsPeerForTarget(target);
      if (wsPeer && pvpClient.isConnected()) {
        pvpClient.sendWorldChat('whisper', trimmed, wsPeer.id);
        return true;
      }
      sfx.playError();
      const errMsg = L(
        `No se pudo susurrar a ${cleanName} (jugador desconectado).`,
        `Could not whisper ${cleanName} (player offline).`,
        `Nu s-a putut șopti lui ${cleanName}.`
      );
      appendChat('susurro', errMsg, '#fca5a5');
      showHudToast(errMsg, 'error');
      return false;
    },
    [L, appendChat, findWsPeerForTarget, networkMode, showHudToast]
  );

  useEffect(() => {
    if (!started) {
      pvpClient.disconnect();
      setPvpWsConnected(false);
      setWsRemotePlayers([]);
      setSrvRemotePlayers([]);
      setAllOnlinePlayers([]);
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

    const unsubStatus = pvpClient.onStatus((connected) => {
      setPvpWsConnected(connected);
    });
    pvpClient.connect(latestNetStateRef.current());

    const unsub = pvpClient.onMessage((msg) => {
      if (msg.type === 'room_snapshot') {
        setWsRemotePlayers(msg.players.filter((p) => p.id !== pvpPlayerId));
        if (Array.isArray(msg.allPlayers)) {
          setAllOnlinePlayers(msg.allPlayers.filter((p) => p.id !== pvpPlayerId));
        }
        const myDuel = msg.activeDuels.find(
          (d) => d.p1Id === pvpPlayerId || d.p2Id === pvpPlayerId
        );
        setActiveDuel(myDuel ?? null);
        setPartyState(msg.myParty ?? null);
        return;
      }

      if (msg.type === 'world_roster') {
        setAllOnlinePlayers(msg.players.filter((p) => p.id !== pvpPlayerId));
        return;
      }

      if (msg.type === 'player_joined') {
        if (msg.player.id === pvpPlayerId) return;
        setWsRemotePlayers((prev) => {
          const exists = prev.some((p) => p.id === msg.player.id);
          return exists
            ? prev.map((p) => (p.id === msg.player.id ? msg.player : p))
            : [...prev, msg.player];
        });
        return;
      }

      if (msg.type === 'player_updated') {
        if (msg.player.id === pvpPlayerId) return;
        setWsRemotePlayers((prev) =>
          prev.some((p) => p.id === msg.player.id)
            ? prev.map((p) => (p.id === msg.player.id ? msg.player : p))
            : [...prev, msg.player]
        );
        return;
      }

      if (msg.type === 'player_moved') {
        if (msg.id === pvpPlayerId) return;
        setWsRemotePlayers((prev) =>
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
        setWsRemotePlayers((prev) => prev.filter((p) => p.id !== msg.id));
        setSelectedRemotePlayerId((cur) => (cur === msg.id ? null : cur));
        return;
      }

      if (msg.type === 'player_hp') {
        if (msg.id === pvpPlayerId) {
          setPlayer((p) => ({ ...p, hp: msg.hp }));
          setPlayerDead(msg.dead);
        } else {
          setWsRemotePlayers((prev) =>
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
        const invMsg = formatUiText(langRef.current, 'msg.duelInvited', {
          name: msg.fromName,
          level: msg.fromLevel,
          className: translateClassName(msg.fromClass, langRef.current),
        });
        appendChat('sistema', invMsg, '#fde047');
        showHudToast(invMsg, 'warn');
        return;
      }

      if (msg.type === 'duel_invite_sent') {
        setPendingOutgoingDuelTarget({ targetId: msg.targetId, targetName: msg.targetName });
        const sentMsg = formatUiText(langRef.current, 'msg.duelInviteSent', { name: msg.targetName });
        appendChat('sistema', sentMsg, '#fde047');
        showHudToast(sentMsg, 'info');
        return;
      }

      if (msg.type === 'duel_declined') {
        setPendingOutgoingDuelTarget(null);
        sfx.playError();
        const decMsg = formatUiText(langRef.current, 'msg.duelDeclined', { name: msg.byName });
        appendChat('sistema', decMsg, '#fca5a5');
        showHudToast(decMsg, 'warn');
        return;
      }

      if (msg.type === 'duel_expired') {
        if (msg.fromId === pvpPlayerId) setPendingOutgoingDuelTarget(null);
        if (msg.toId === pvpPlayerId) setIncomingDuelInvite(null);
        const expMsg = formatUiText(langRef.current, 'msg.duelExpired');
        appendChat('sistema', expMsg, '#fde047');
        showHudToast(expMsg, 'warn');
        return;
      }

      if (msg.type === 'duel_cancelled') {
        if (msg.fromId === pvpPlayerId) setPendingOutgoingDuelTarget(null);
        if (msg.toId === pvpPlayerId) setIncomingDuelInvite(null);
        const canMsg = formatUiText(langRef.current, 'msg.duelCancelled');
        appendChat('sistema', canMsg, '#fde047');
        showHudToast(canMsg, 'info');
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
        setSelectedRemotePlayerId(null);
        setWhisperOpen(false);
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
          sfx.playDuelEvent('end');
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
            sfx.playPlayerDeath(livePrefixRef.current);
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
            sfx.playPlayerHurt(livePrefixRef.current);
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
          setWsRemotePlayers((prev) =>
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
          setWsRemotePlayers((prev) =>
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
        sfx.playPartyEvent('invite');
        setIncomingPartyInvite({
          inviteId: msg.inviteId,
          fromId: msg.fromId,
          fromName: msg.fromName,
          fromFaction: msg.fromFaction,
          fromLevel: msg.fromLevel,
          fromClass: msg.fromClass,
          isAlliance: Boolean(msg.isAlliance),
          expiresAt: msg.expiresAt,
        });
        appendChat(
          'grupo',
          msg.isAlliance
            ? L(
                `${msg.fromName} (Nv.${msg.fromLevel} ${translateClassName(msg.fromClass, langRef.current)}) te invita a una Alianza.`,
                `${msg.fromName} (Lv.${msg.fromLevel} ${translateClassName(msg.fromClass, langRef.current)}) invites you to an Alliance.`,
                `${msg.fromName} (Nv.${msg.fromLevel} ${translateClassName(msg.fromClass, langRef.current)}) te invită într-o Alianță.`
              )
            : formatUiText(langRef.current, 'msg.partyInvited', {
                name: msg.fromName,
                level: msg.fromLevel,
                className: translateClassName(msg.fromClass, langRef.current),
              }),
          msg.isAlliance ? '#c4b5fd' : '#6ee7b7'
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

      if (msg.type === 'party_invite_expired') {
        if (msg.fromId === pvpPlayerId) setPendingOutgoingPartyTarget(null);
        if (msg.toId === pvpPlayerId) setIncomingPartyInvite(null);
        appendChat('grupo', formatUiText(langRef.current, 'msg.partyInviteExpired'), '#fde047');
        return;
      }

      if (msg.type === 'party_invite_cancelled') {
        if (msg.fromId === pvpPlayerId) setPendingOutgoingPartyTarget(null);
        if (msg.toId === pvpPlayerId) setIncomingPartyInvite(null);
        appendChat('grupo', formatUiText(langRef.current, 'msg.partyInviteCancelled'), '#fde047');
        return;
      }

      if (msg.type === 'party_state') {
        setPendingOutgoingPartyTarget(null);
        if (msg.party && msg.party.members.length > partyMemberCountRef.current) {
          setSelectedRemotePlayerId(null);
          setWhisperOpen(false);
        }
        setPartyState((prev) => {
          if (!prev && msg.party) {
            sfx.playPartyEvent('join');
            appendChat('grupo', formatUiText(langRef.current, 'msg.partyJoined'), '#6ee7b7');
          } else if (prev && !msg.party) {
            appendChat('grupo', formatUiText(langRef.current, 'msg.partyDisbanded'), '#fde047');
          } else if (prev && msg.party && !prev.isAlliance && msg.party.isAlliance) {
            sfx.playPartyEvent('join');
            appendChat('grupo', formatUiText(langRef.current, 'msg.alliancePromoted'), '#c4b5fd');
          } else if (prev && msg.party && prev.isAlliance && !msg.party.isAlliance) {
            appendChat('grupo', formatUiText(langRef.current, 'msg.allianceDemoted'), '#6ee7b7');
          }
          return msg.party;
        });
        return;
      }

      if (msg.type === 'party_kill_xp') {
        awardPlayerExpAndGold(msg.expShare, 0);
        appendChat(
          'grupo',
          formatUiText(langRef.current, 'msg.partyKillXp', {
            killer: msg.killerName,
            mob: translateMobName(msg.mobName, langRef.current),
            exp: msg.expShare.toLocaleString(),
          }),
          '#6ee7b7'
        );
        return;
      }

      if (msg.type === 'party_chat_msg') {
        appendChat('grupo', msg.text, '#6ee7b7', msg.fromName);
        return;
      }

      if (msg.type === 'world_chat_msg') {
        if (msg.channel === 'whisper') {
          const isMine = msg.fromId === pvpPlayerId;
          const peerName = isMine ? (msg.targetName ?? 'Player') : msg.fromName;
          const peerId = isMine ? msg.targetId : msg.fromId;
          if (peerName) {
            setLastWhisperTarget({ id: peerId, name: peerName });
          }
          const label = isMine
            ? formatUiText(langRef.current, 'msg.whisperTo', { name: peerName })
            : formatUiText(langRef.current, 'msg.whisperFrom', { name: peerName });
          appendChat('susurro', msg.text, '#f472b6', label);
          if (!isMine) {
            sfx.playWhisperNotice();
            showHudToast(`${msg.fromName}: ${msg.text}`, 'info', 3000);
          }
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

      if (msg.type === 'gm_notice') {
        sfx.playSystemNotice();
        const noticeText = `[${msg.global ? 'ANUNCIO GM' : 'GM'} · ${msg.fromName}] ${msg.text}`;
        appendChat('sistema', noticeText, '#facc15');
        showHudToast(noticeText, 'info', 4500);
        return;
      }

      if (msg.type === 'gm_summon') {
        sfx.playSpellCast();
        const summonText = L(
          `[GM] ${msg.fromName} te ha invocado a su posición.`,
          `[GM] ${msg.fromName} summoned you to their location.`,
          `[GM] ${msg.fromName} te-a convocat la poziția sa.`
        );
        appendChat('sistema', summonText, '#c084fc');
        showHudToast(summonText, 'info');
        if (msg.mapId !== activeMapIdRef.current) {
          travelRef.current(msg.mapId, msg.x, msg.z, `GM ${msg.fromName}`);
        } else {
          bridgeRef.current?.teleportTo(msg.x, msg.z);
        }
        return;
      }

      if (msg.type === 'pvp_error') {
        sfx.playError();
        const errLower = msg.message.toLowerCase();
        if (errLower.includes('duel') || errLower.includes('invit') || errLower.includes('pvp')) {
          setPendingOutgoingDuelTarget(null);
        }
        appendChat('sistema', `[PvP] ${msg.message}`, '#fca5a5');
        showHudToast(msg.message, 'error');
      }
    });

    return () => {
      unsubStatus();
      unsub();
      if (duelResultTimerRef.current) {
        window.clearTimeout(duelResultTimerRef.current);
        duelResultTimerRef.current = null;
      }
    };
  }, [L, appendChat, awardPlayerExpAndGold, playerFaction, pvpPlayerId, showHudToast, started]);

  // Auto-dismiss expired incoming invites cleanly
  useEffect(() => {
    if (!started || (!incomingDuelInvite && !incomingPartyInvite)) return;
    const timer = window.setInterval(() => {
      const now = Date.now();
      if (incomingDuelInvite && now > incomingDuelInvite.expiresAt) {
        setIncomingDuelInvite(null);
      }
      if (incomingPartyInvite && now > incomingPartyInvite.expiresAt) {
        setIncomingPartyInvite(null);
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [incomingDuelInvite, incomingPartyInvite, started]);

  useEffect(() => {
    if (!started) return;
    pvpClient.syncJoin(latestNetStateRef.current());
    if (liveAppearance.customGlbCostume) {
      void publishSharedGlbBuffer(liveAppearance.customGlbCostume);
    }
    pvpClient.sendAppearanceUpdate({
      prefix: liveAppearance.prefix,
      armorTier: liveAppearance.armorTier ?? '1',
      helmetEnabled: Boolean(liveAppearance.helmetEnabled),
      costumeId: liveAppearance.costumeId ?? null,
      wingsId: liveAppearance.wingsId ?? null,
      mountId: liveAppearance.mountId ?? null,
      weaponUrl: liveAppearance.weaponUrl,
      weaponClass: liveAppearance.weaponClass,
      shieldUrl: liveAppearance.shieldUrl ?? null,
      costumeGlbMeta: liveAppearance.customGlbCostume ?? null,
      weaponEnchantLevel: derivedStats.weaponEnchantLevel,
    });
  }, [
    started,
    activeMapId,
    pvpPlayerId,
    player.name,
    player.level,
    derivedStats.maxHp,
    derivedStats.atkMax,
    derivedStats.magicMax,
    derivedStats.def,
    derivedStats.weaponEnchantLevel,
    playerFaction,
    liveAppearance.prefix,
    liveAppearance.weaponUrl,
    liveAppearance.weaponClass,
    liveAppearance.shieldUrl,
    liveAppearance.armorTier,
    liveAppearance.helmetEnabled,
    liveAppearance.costumeId,
    liveAppearance.customGlbCostume,
    liveAppearance.wingsId,
    liveAppearance.mountId,
    liveAppearance.mounted,
    playerDead,
  ]);

  // Cooldown tick, active buff expiry & passive regen
  useEffect(() => {
    if (!started) return;
    let tickCount = 0;
    const timer = window.setInterval(() => {
      tickCount += 1;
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

      if (tickCount % 10 === 0) {
        const nowMs = Date.now();
        setActiveBuffs((prev) =>
          prev.some((b) => b.expiresAt <= nowMs) ? prev.filter((b) => b.expiresAt > nowMs) : prev
        );
      }

      setPlayer((p) => {
        if (playerDead || p.hp <= 0) return p;
        const maxHp = derivedMaxRef.current.maxHp;
        const maxMp = derivedMaxRef.current.maxMp;
        const maxSp = derivedMaxRef.current.maxSp;
        if (p.hp >= maxHp && p.mp >= maxMp && p.sp >= maxSp) return p;
        return {
          ...p,
          hp: Math.min(maxHp, p.hp + 1),
          mp: Math.min(maxMp, p.mp + 2),
          sp: Math.min(maxSp, p.sp + 2),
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
      const triggerNowMs = Date.now();
      if (
        (cooldowns[skillId] ?? 0) > 0 ||
        (skillCooldownUntilRef.current[skillId] ?? 0) > triggerNowMs
      ) {
        return;
      }

      const skLoc = translateSkill(sk, langRef.current);
      const skillIndex = skills.findIndex((s) => s.id === sk.id);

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
        const healed = Math.max(80, (sk.healAmount ?? 180) + Math.round(derivedStats.wis * 1.4));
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
          sfx.playSkillAction('heal', sk.category, liveAppearance.prefix);
          setPlayer((p) => ({
            ...p,
            mp: Math.max(0, p.mp - sk.mpCost),
            sp: Math.max(0, p.sp - sk.spCost),
          }));
          if (networkMode === 'online' && allyTarget.id.startsWith('srv-')) {
            const allyCharId = Number(allyTarget.id.slice(4));
            shaiyaClient.sendAttackOrSkill(
              sk.id,
              Number.isFinite(allyCharId) && allyCharId > 0 ? allyCharId : null,
              false,
              sk.sqlSkillId,
              'player',
              skillIndex
            );
          } else {
            pvpClient.sendAllyHeal(allyTarget.id, healed);
          }
          skillCooldownUntilRef.current[skillId] = triggerNowMs + sk.cooldownSec * 1000;
          setCooldowns((c) => ({ ...c, [skillId]: sk.cooldownSec }));
          return;
        }
        const nextHp = Math.min(derivedStats.maxHp, player.hp + healed);
        sfx.playSkillAction('heal', sk.category, liveAppearance.prefix);
        setPlayer((p) => ({
          ...p,
          mp: Math.max(0, p.mp - sk.mpCost),
          sp: Math.max(0, p.sp - sk.spCost),
          hp: Math.min(derivedStats.maxHp, p.hp + healed),
        }));
        pvpClient.sendHeal(nextHp);
        skillCooldownUntilRef.current[skillId] = triggerNowMs + sk.cooldownSec * 1000;
        setCooldowns((c) => ({ ...c, [skillId]: sk.cooldownSec }));
        if (networkMode === 'online') {
          shaiyaClient.sendAttackOrSkill(sk.id, null, false, sk.sqlSkillId, 'player', skillIndex);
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
        sfx.playSkillAction('buff', sk.category, liveAppearance.prefix);
        const defBonus = sk.buffDef ?? 0;
        const atkBonus = sk.buffAtk ?? 0;
        const nowMs = Date.now();
        activeBuffsUntilRef.current[sk.id] = nowMs + 90_000;
        setPlayer((p) => ({
          ...p,
          mp: Math.max(0, p.mp - sk.mpCost),
          sp: Math.max(0, p.sp - sk.spCost),
        }));
        const slotGroup = `skill_${sk.id}`;
        setActiveBuffs((prev) => [
          ...prev.filter((b) => b.slotGroup !== slotGroup),
          {
            id: `${slotGroup}-${nowMs}`,
            name: skLoc.name,
            category: 'skill',
            slotGroup,
            accent: sk.accent,
            expiresAt: nowMs + 90_000,
            bonuses: {
              atk: atkBonus,
              def: defBonus,
            },
          },
        ]);
        skillCooldownUntilRef.current[skillId] = triggerNowMs + sk.cooldownSec * 1000;
        setCooldowns((c) => ({ ...c, [skillId]: sk.cooldownSec }));
        if (networkMode === 'online') {
          shaiyaClient.sendAttackOrSkill(sk.id, null, false, sk.sqlSkillId, 'player', skillIndex);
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
        sfx.playSkillAction('portal', sk.category, liveAppearance.prefix);
        setPlayer((p) => ({ ...p, mp: Math.max(0, p.mp - sk.mpCost) }));
        skillCooldownUntilRef.current[skillId] = triggerNowMs + sk.cooldownSec * 1000;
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
          const isArenaPvp = isFreePvpArenaMap(activeMapId);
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
          if (!isDuelOpponent && !isEnemyFaction && !isArenaPvp) {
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
          ? derivedStats.magicMin + Math.random() * Math.max(1, derivedStats.magicMax - derivedStats.magicMin)
          : derivedStats.atkMin + Math.random() * Math.max(1, derivedStats.atkMax - derivedStats.atkMin);
      const dmg = Math.round(sk.damageBase + statVal * 0.45 + Math.random() * 18);

      setPlayer((p) => ({
        ...p,
        mp: Math.max(0, p.mp - sk.mpCost),
        sp: Math.max(0, p.sp - sk.spCost),
      }));
      skillCooldownUntilRef.current[skillId] = triggerNowMs + sk.cooldownSec * 1000;
      setCooldowns((c) => ({ ...c, [skillId]: sk.cooldownSec }));
      if (networkMode === 'online' && !selectedRemotePlayerId) {
        shaiyaClient.sendAttackOrSkill(
          sk.id,
          selectedMobId,
          hotbarSlots[0] === sk.id,
          sk.sqlSkillId,
          'mob',
          skillIndex
        );
      }
      if (hotbarSlots[0] !== sk.id || sk.category !== 'Basic') {
        sfx.playSkillAction(effectiveStyle, sk.category, liveAppearance.prefix);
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
      activeMapId,
      appendChat,
      cooldowns,
      derivedStats.atkMax,
      derivedStats.atkMin,
      derivedStats.magicMax,
      derivedStats.magicMin,
      derivedStats.maxHp,
      derivedStats.wis,
      executeTownRecall,
      hotbarSlots,
      liveAppearance.weaponClass,
      networkMode,
      partyState?.members,
      player.hp,
      player.mp,
      player.sp,
      playerDead,
      playerFaction,
      remotePlayers,
      selectedMobId,
      selectedRemotePlayerId,
      skills,
    ]
  );

  const useQuickPotion = useCallback(
    (kind: 'hp' | 'mp' | 'sp') => {
      const invId =
        kind === 'hp' ? 'inv_hp_pot' : kind === 'mp' ? 'inv_mp_pot' : 'inv_sp_pot';
      const item =
        inventory.find(
          (i) =>
            i.qty > 0 &&
            !i.equipped &&
            typeof i.bag === 'number' &&
            i.bag >= 1 &&
            i.bag <= 5 &&
            typeof i.bagSlot === 'number' &&
            (kind === 'hp'
              ? i.kind === 'potion_hp'
              : kind === 'mp'
                ? i.kind === 'potion_mp'
                : i.kind === 'potion_sp')
        ) ??
        inventory.find((i) => i.id === invId && i.qty > 0) ??
        inventory.find(
          (i) =>
            i.qty > 0 &&
            !i.equipped &&
            (kind === 'hp'
              ? i.kind === 'potion_hp'
              : kind === 'mp'
                ? i.kind === 'potion_mp'
                : i.kind === 'potion_sp')
        );
      if (!item) {
        appendChat(
          'sistema',
          kind === 'sp'
            ? L('No te quedan pociones de SP.', 'Out of SP potions.', 'Nu mai ai poțiuni SP.')
            : formatUiText(langRef.current, kind === 'hp' ? 'msg.noPotionsHp' : 'msg.noPotionsMp'),
          '#f87171'
        );
        return;
      }
      sfx.playPotion();
      if (
        networkMode === 'online' &&
        typeof item.bag === 'number' &&
        item.bag >= 1 &&
        item.bag <= 5 &&
        typeof item.bagSlot === 'number'
      ) {
        recentlyUsedBagSlotRef.current[`${item.bag}:${item.bagSlot}`] = Date.now();
        shaiyaClient.sendUseItem(item.bag, item.bagSlot);
      }
      setInventory((prev) =>
        prev
          .map((i) => (i.id === item.id ? { ...i, qty: Math.max(0, i.qty - 1) } : i))
          .filter((i) => i.id === 'inv_hp_pot' || i.id === 'inv_mp_pot' || i.id === 'inv_sp_pot' || i.qty > 0)
      );
      const spec = parseConsumableEffect(item.itemType, item.itemTypeId, item.effect, item.kind, item.name);
      const hpAmt = spec.hpRestore ?? (kind === 'hp' ? 160 : 0);
      const mpAmt = spec.mpRestore ?? (kind === 'mp' ? 160 : 0);
      const spAmt = spec.spRestore ?? (kind === 'sp' ? 180 : kind === 'mp' ? 60 : 0);
      if (kind === 'hp') {
        pvpClient.sendHeal(Math.min(derivedStats.maxHp, player.hp + hpAmt));
      }
      setPlayer((p) => {
        if (kind === 'hp') return { ...p, hp: Math.min(derivedStats.maxHp, p.hp + hpAmt) };
        if (kind === 'mp') {
          return {
            ...p,
            mp: Math.min(derivedStats.maxMp, p.mp + mpAmt),
            sp: Math.min(derivedStats.maxSp, p.sp + spAmt),
          };
        }
        return { ...p, sp: Math.min(derivedStats.maxSp, p.sp + spAmt) };
      });
    },
    [L, appendChat, derivedStats.maxHp, derivedStats.maxMp, derivedStats.maxSp, inventory, networkMode, player.hp]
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

  const activeAutoClassKey = activeSavedChar?.optionId || player.className;

  const handleUpdateAutoCombatConfig = useCallback(
    (next: AutoCombatConfig) => {
      setAutoCombatConfig(next);
      saveAutoCombatForClass(activeAutoClassKey, next);
    },
    [activeAutoClassKey]
  );

  const toggleAutoCombat = useCallback(() => {
    if (!started || playerDead) return;
    sfx.playUiClick();
    setAutoCombatActive((prev) => {
      const next = !prev;
      if (next) {
        const snap = bridgeRef.current?.getAutoCombatSnapshot?.();
        autoAnchorRef.current = snap
          ? { x: snap.playerX, z: snap.playerZ }
          : { x: liveWorldPosRef.current.x, z: liveWorldPosRef.current.z };
        autoSeqIndexRef.current = 0;
        setAutoMoveMode('none');
        setAutoCombatStatus(
          langRef.current === 'en' ? 'Hunting' : langRef.current === 'ro' ? 'Vânătoare' : 'Cazando'
        );
        appendChat(
          'sistema',
          langRef.current === 'en'
            ? 'Auto-Attack enabled. Manual joystick/keys override movement anytime.'
            : langRef.current === 'ro'
              ? 'Auto-Atac activat.'
              : 'Auto-Ataque activado. Puedes moverte manualmente en cualquier momento.',
          '#4ade80'
        );
      } else {
        autoAnchorRef.current = null;
        setAutoCombatStatus('Auto');
        appendChat(
          'sistema',
          langRef.current === 'en'
            ? 'Auto-Attack stopped.'
            : langRef.current === 'ro'
              ? 'Auto-Atac oprit.'
              : 'Auto-Ataque detenido.',
          '#cbd5e1'
        );
      }
      return next;
    });
  }, [appendChat, playerDead, started]);

  const autoCombatTickRef = useRef<() => void>(() => {});
  autoCombatTickRef.current = () => {
    const snap = bridgeRef.current?.getAutoCombatSnapshot?.();
    if (!snap) return;
    const L = (es: string, en: string, ro: string) =>
      langRef.current === 'en' ? en : langRef.current === 'ro' ? ro : es;

    if (snap.swimming) {
      setAutoCombatStatus(L('Agua', 'Swim', 'Apă'));
      return;
    }
    if (snap.manualMoving) {
      setAutoCombatStatus(L('Manual', 'Manual', 'Manual'));
      return;
    }

    const now = Date.now();
    const hpPct = (player.hp / Math.max(1, player.maxHp)) * 100;
    const mpPct = (player.mp / Math.max(1, player.maxMp)) * 100;
    const cfg = autoCombatConfig;

    // 1) Priority: Healing skills when HP falls below threshold
    if (hpPct <= cfg.healHpThresholdPct && cfg.healSkillIds.length > 0) {
      for (const healId of cfg.healSkillIds) {
        const sk = skills.find((s) => s.id === healId && s.combatMode === 'heal');
        if (!sk) continue;
        if ((cooldowns[sk.id] ?? 0) > 0 || (skillCooldownUntilRef.current[sk.id] ?? 0) > now) continue;
        if (player.mp < sk.mpCost || player.sp < sk.spCost) continue;
        if (selectedRemotePlayerId) {
          setSelectedRemotePlayerId(null);
        }
        triggerSkill(sk.id);
        setAutoCombatStatus(L('Curando', 'Healing', 'Vindec'));
        return;
      }
    }

    // 2) Auto Potions Z / X (with 1.4s cooldown guard)
    const hpQty = inventory.reduce(
      (sum, i) => (i.id === 'inv_hp_pot' || i.kind === 'potion_hp' ? sum + Math.max(0, i.qty) : sum),
      0
    );
    if (cfg.useHpPotion && hpPct <= cfg.hpPotionThresholdPct && hpQty > 0 && now - lastAutoHpPotAtRef.current >= 1400) {
      lastAutoHpPotAtRef.current = now;
      useQuickPotion('hp');
      setAutoCombatStatus(L('Poc. HP', 'HP Pot', 'Pot. HP'));
    }

    const mpQty = inventory.reduce(
      (sum, i) => (i.id === 'inv_mp_pot' || i.kind === 'potion_mp' ? sum + Math.max(0, i.qty) : sum),
      0
    );
    if (cfg.useMpPotion && mpPct <= cfg.mpPotionThresholdPct && mpQty > 0 && now - lastAutoMpPotAtRef.current >= 1400) {
      lastAutoMpPotAtRef.current = now;
      useQuickPotion('mp');
      setAutoCombatStatus(L('Poc. MP', 'MP Pot', 'Pot. MP'));
    }

    // 3) Safe Auto-Buffs (when not mid-swing)
    if (cfg.autoBuff && !snap.busy && cfg.buffSkillIds.length > 0) {
      for (const buffId of cfg.buffSkillIds) {
        const sk = skills.find((s) => s.id === buffId && s.combatMode === 'buff');
        if (!sk) continue;
        if ((activeBuffsUntilRef.current[sk.id] ?? 0) > now + 3000) continue;
        if ((cooldowns[sk.id] ?? 0) > 0 || (skillCooldownUntilRef.current[sk.id] ?? 0) > now) continue;
        if (player.mp < sk.mpCost || player.sp < sk.spCost) continue;
        triggerSkill(sk.id);
        setAutoCombatStatus('Buff');
        return;
      }
    }

    // 4) Target Acquisition & Anchor Leash
    if (!snap.selectedMobAlive) {
      if (!cfg.autoRetarget) {
        setAutoCombatStatus(L('Sin obj.', 'No target', 'Fără țintă'));
        return;
      }
      const found = bridgeRef.current?.selectNearestMobWithin?.(
        cfg.searchRadiusMeters,
        cfg.stayNearOrigin ? autoAnchorRef.current : null
      );
      if (!found) {
        if (cfg.stayNearOrigin && autoAnchorRef.current) {
          const dAnchor = Math.hypot(
            autoAnchorRef.current.x - snap.playerX,
            autoAnchorRef.current.z - snap.playerZ
          );
          if (dAnchor > 4) {
            bridgeRef.current?.walkTowardPoint?.(
              autoAnchorRef.current.x,
              autoAnchorRef.current.z
            );
            setAutoCombatStatus(L('Volviendo', 'Returning', 'Întoarcere'));
            return;
          }
        }
        setAutoCombatStatus(L('Buscando', 'Scanning', 'Căutare'));
        return;
      }
    }

    // Wait while swinging or auto-approaching target
    if (snap.busy) {
      setAutoCombatStatus(L('Combate', 'Fighting', 'Luptă'));
      return;
    }

    // 5) Ordered Combat Skill Sequence with smart cooldown & cost skipping
    const seq = cfg.attackSkillIds;
    if (seq.length > 0) {
      const len = seq.length;
      const start = autoSeqIndexRef.current % len;
      for (let offset = 0; offset < len; offset++) {
        const idx = (start + offset) % len;
        const sid = seq[idx];
        const sk = skills.find(
          (s) =>
            s.id === sid &&
            s.category !== 'Passive' &&
            (s.combatMode === 'melee' || s.combatMode === 'arrow' || s.combatMode === 'magic')
        );
        if (!sk) continue;
        if ((cooldowns[sk.id] ?? 0) > 0 || (skillCooldownUntilRef.current[sk.id] ?? 0) > now) continue;
        if (player.mp < sk.mpCost || player.sp < sk.spCost) continue;
        autoSeqIndexRef.current = (idx + 1) % len;
        triggerSkill(sk.id);
        const loc = translateSkill(sk, langRef.current);
        setAutoCombatStatus(loc.name.slice(0, 10));
        return;
      }
    }

    // 6) Fallback basic attack if configured skills are all on cooldown
    if (cfg.fallbackBasicAttack) {
      const basicId = hotbarSlots[0] ?? skills.find((s) => s.category !== 'Passive')?.id;
      const basicSk = basicId ? skills.find((s) => s.id === basicId) : undefined;
      if (
        basicSk &&
        (cooldowns[basicSk.id] ?? 0) <= 0 &&
        (skillCooldownUntilRef.current[basicSk.id] ?? 0) <= now &&
        player.mp >= basicSk.mpCost &&
        player.sp >= basicSk.spCost
      ) {
        triggerSkill(basicSk.id);
        setAutoCombatStatus(L('Ataque', 'Attack', 'Atac'));
      }
    }
  };

  useEffect(() => {
    if (!started || !autoCombatActive || playerDead) return;
    const timer = window.setInterval(() => {
      autoCombatTickRef.current();
    }, 220);
    return () => window.clearInterval(timer);
  }, [autoCombatActive, playerDead, started]);

  // Keyboard shortcuts matching PC Shaiya
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (document.activeElement?.tagName === 'INPUT') return;
      if (!started || e.repeat) return;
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
        case 'KeyF':
          toggleAutoCombat();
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
        case 'KeyC':
          useQuickPotion('sp');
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
        case 'Digit0':
          if (hotbarSlots[9]) triggerSkill(hotbarSlots[9]);
          break;
        case 'Tab':
          e.preventDefault();
          bridgeRef.current?.selectNearestMob();
          break;
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handleToggleMount, hotbarSlots, started, toggleAutoCombat, toggleWindow, triggerSkill, useQuickPotion]);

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
        next.hp = Math.min(next.maxHp, next.hp + 5);
        next.def += 1;
      } else if (stat === 'wis') {
        next.maxMp += 6;
        next.mp = Math.min(next.maxMp, next.mp + 6);
        next.resist += 1;
      } else if (stat === 'dex') {
        next.maxSp += 5;
        next.sp = Math.min(next.maxSp, next.sp + 5);
        next.atkMin += 1;
        next.atkMax += 1;
      } else if (stat === 'int') {
        next.magicMin += 2;
        next.magicMax += 3;
      } else if (stat === 'str') {
        next.atkMin += 2;
        next.atkMax += 3;
      } else if (stat === 'luc') {
        next.atkMin += 1;
        next.atkMax += 1;
        next.magicMin += 1;
        next.magicMax += 1;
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
      const notifyServerEquip = (equipSlot: number, willEquip: boolean) => {
        if (networkMode !== 'online') return;
        const bagSlotNum = item.bagSlot ?? item.slot;
        if (typeof bagSlotNum !== 'number') return;
        if (willEquip) {
          shaiyaClient.sendMoveItem(item.bag ?? 1, bagSlotNum, 0, equipSlot);
        } else {
          shaiyaClient.sendMoveItem(0, item.slot ?? equipSlot, item.bag && item.bag > 0 ? item.bag : 1, bagSlotNum);
        }
      };

      if (item.kind === 'weapon' && item.weaponUrl && item.weaponClass) {
        sfx.playEquipGear();
        notifyServerEquip(5, true);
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
        sfx.playEquipGear();
        const nextShield = item.equipped ? undefined : item.shieldUrl;
        notifyServerEquip(6, Boolean(nextShield));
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
        sfx.playEquipGear();
        const tier: ArmorTier = item.armorTier;
        notifyServerEquip(1, true);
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
        sfx.playEquipGear();
        const nextHelmet = !liveAppearance.helmetEnabled;
        notifyServerEquip(0, nextHelmet);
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
        notifyServerEquip(13, Boolean(nextPet));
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
        notifyServerEquip(16, Boolean(nextWings));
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
        notifyServerEquip(15, Boolean(nextCostume));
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
      networkMode,
      swimming,
    ]
  );

  const handleSyncPatchMobile = useCallback(
    async (silent = false) => {
      if (patchSyncBusy) return;
      setPatchSyncBusy(true);
      const host = loadShaiyaEndpoint().host || '127.0.0.1';
      try {
        const res = await syncPatchMobileFromServer(host, (label) => {
          setPatchSyncStatus(label);
        });
        if (res.glbUpdated.length > 0 || res.updatedFiles.length > 0) {
          const fresh = await listCustomGlbCostumes();
          setCustomGlbCostumes(fresh);
          for (const g of fresh) {
            if (g.id.startsWith('patch_')) {
              void publishSharedGlbBuffer(g);
            }
          }
        }
        if (res.ok) {
          const summary =
            res.updatedFiles.length > 0
              ? L(
                  `patch_mobile actualizado: ${res.updatedFiles.length} archivo(s) (${res.glbUpdated.length} GLB)`,
                  `patch_mobile updated: ${res.updatedFiles.length} file(s) (${res.glbUpdated.length} GLB)`,
                  `patch_mobile actualizat: ${res.updatedFiles.length} fișiere (${res.glbUpdated.length} GLB)`
                )
              : L(
                  `Cliente al día (${res.totalFiles} archivos en patch_mobile)`,
                  `Client up to date (${res.totalFiles} files in patch_mobile)`,
                  `Client la zi (${res.totalFiles} fișiere)`
                );
          setPatchSyncStatus(summary);
          if (!silent || res.updatedFiles.length > 0) {
            appendChat('sistema', `[Updater] ${summary}`, res.updatedFiles.length > 0 ? '#4ade80' : '#93c5fd');
          }
        } else if (!silent) {
          const errMsg = res.error || 'Error conectando a /shaiya/patch_mobile';
          setPatchSyncStatus(errMsg);
          appendChat('sistema', `[Updater] ${errMsg}`, '#fca5a5');
        }
      } finally {
        setPatchSyncBusy(false);
      }
    },
    [L, appendChat, patchSyncBusy]
  );

  useEffect(() => {
    if (!started || patchAutoSyncedRef.current) return;
    patchAutoSyncedRef.current = true;
    void handleSyncPatchMobile(true);
  }, [handleSyncPatchMobile, started]);

  useEffect(() => {
    let alive = true;
    void listCustomGlbCostumes().then((list) => {
      if (!alive) return;
      setCustomGlbCostumes(list);
      const activeId = getActiveCustomGlbId();
      if (activeId) {
        const match = list.find((c) => c.id === activeId);
        if (match) {
          void publishSharedGlbBuffer(match);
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
      void publishSharedGlbBuffer(match);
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
      await publishSharedGlbBuffer(saved);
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
      return saved;
    },
    [appendChat]
  );

  const handleAssignSwapSlot = useCallback((slotIdx: number, itemId: string | null) => {
    setQuickSwapSlots((prev) => {
      const next = [...prev];
      while (next.length < 8) next.push(null);
      next[slotIdx] = itemId;
      return next;
    });
  }, []);

  const handleUploadGlbForSwapSlot = useCallback(
    async (slotIdx: number, file: File) => {
      try {
        const saved = await handleUploadCustomGlb(file);
        handleAssignSwapSlot(slotIdx, makeGlbSwapRef(saved.id));
      } catch (err) {
        sfx.playError();
        const msg = err instanceof Error ? err.message : 'No se pudo cargar el archivo .GLB';
        appendChat('sistema', msg, '#f87171');
      }
    },
    [appendChat, handleAssignSwapSlot, handleUploadCustomGlb]
  );

  const handleSwapQuickItem = useCallback(
    (slotIdx: number) => {
      const targetRef = quickSwapSlots[slotIdx];
      if (!targetRef) return;

      const targetGlb = resolveGlbFromSwapRef(targetRef, customGlbCostumes);
      if (targetGlb) {
        const canonicalTargetRef = makeGlbSwapRef(targetGlb.id);
        let prevRef: string | null = null;
        if (liveAppearance.customGlbCostume && liveAppearance.customGlbCostume.id !== targetGlb.id) {
          prevRef = makeGlbSwapRef(liveAppearance.customGlbCostume.id);
        } else {
          const prevClassic = inventory.find((i) => i.kind === 'costume' && i.equipped);
          if (prevClassic) prevRef = prevClassic.id;
        }

        handleSelectCustomGlb(targetGlb.id);

        if (prevRef) {
          setQuickSwapSlots((prev) => {
            const next = [...prev];
            while (next.length < 8) next.push(null);
            const rawPrevId = prevRef!.startsWith('glb:') ? prevRef!.slice(4) : prevRef!;
            const otherIdx = next.findIndex((s) => s === prevRef || s === rawPrevId);
            if (otherIdx >= 0 && otherIdx !== slotIdx) {
              next[otherIdx] = canonicalTargetRef;
            }
            next[slotIdx] = prevRef;
            return next;
          });
        }
        return;
      }

      const targetItem = inventory.find((i) => i.id === targetRef);
      if (!targetItem) return;

      let prevRef: string | null = null;
      if (targetItem.kind === 'costume') {
        const prevClassic = inventory.find(
          (i) => i.kind === 'costume' && i.equipped && i.id !== targetItem.id
        );
        if (prevClassic) {
          prevRef = prevClassic.id;
        } else if (liveAppearance.customGlbCostume) {
          prevRef = makeGlbSwapRef(liveAppearance.customGlbCostume.id);
        }
      } else {
        const prevEquipped = inventory.find(
          (i) => i.kind === targetItem.kind && i.equipped && i.id !== targetItem.id
        );
        if (prevEquipped) prevRef = prevEquipped.id;
      }

      sfx.playPotion();
      const didEquip = equipGearItem(targetItem);
      if (!didEquip) return;

      if (prevRef) {
        setQuickSwapSlots((prev) => {
          const next = [...prev];
          while (next.length < 8) next.push(null);
          const rawPrevId = prevRef!.startsWith('glb:') ? prevRef!.slice(4) : prevRef!;
          const otherIdx = next.findIndex((s) => s === prevRef || s === rawPrevId);
          if (otherIdx >= 0 && otherIdx !== slotIdx) {
            next[otherIdx] = targetItem.id;
          }
          next[slotIdx] = prevRef;
          return next;
        });
      }
    },
    [
      customGlbCostumes,
      equipGearItem,
      handleSelectCustomGlb,
      inventory,
      liveAppearance.customGlbCostume,
      quickSwapSlots,
    ]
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
      void updateCustomGlbMeta(id, patch).then((updated) => {
        if (updated) void publishSharedGlbBuffer(updated);
      });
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
    if (itemId === 'inv_sp_pot') {
      useQuickPotion('sp');
      return;
    }
    const item = inventory.find((i) => i.id === itemId);
    if (!item) return;
    if (item.kind === 'potion_hp') {
      useQuickPotion('hp');
      return;
    }
    if (item.kind === 'potion_mp') {
      useQuickPotion('mp');
      return;
    }
    if (item.kind === 'potion_sp') {
      useQuickPotion('sp');
      return;
    }
    if (equipGearItem(item)) return;

    const locName = translateItemName(item.name, langRef.current);
    if (item.kind === 'consumable' || item.kind === 'rune') {
      const spec = parseConsumableEffect(item.itemType, item.itemTypeId, item.effect, item.kind, item.name);
      if (spec.action === 'revive' && !playerDead) {
        sfx.playUiClick();
        appendChat(
          'sistema',
          L(
            `${locName}: Solo se consume al estar caído para resucitar en el lugar.`,
            `${locName}: Used upon death to revive in place.`,
            `${locName}: Se consumă doar la cădere pentru reînviere.`
          ),
          '#fde047'
        );
        return;
      }

      if (
        networkMode === 'online' &&
        typeof item.bag === 'number' &&
        item.bag >= 1 &&
        item.bag <= 5 &&
        typeof (item.bagSlot ?? item.slot) === 'number'
      ) {
        const useSlot = item.bagSlot ?? item.slot ?? 0;
        recentlyUsedBagSlotRef.current[`${item.bag}:${useSlot}`] = Date.now();
        shaiyaClient.sendUseItem(item.bag, useSlot);
      }

      if (spec.action !== 'none') {
        setInventory((prev) =>
          prev.flatMap((i) => {
            if (i.id !== item.id) return [i];
            return i.qty > 1 ? [{ ...i, qty: i.qty - 1 }] : [];
          })
        );
      }

      if (spec.action === 'heal') {
        sfx.playHeal();
        const nextHp = spec.fullRestore
          ? derivedStats.maxHp
          : Math.min(derivedStats.maxHp, player.hp + (spec.hpRestore ?? 0));
        setPlayer((p) => ({
          ...p,
          hp: nextHp,
          mp: spec.fullRestore
            ? derivedStats.maxMp
            : Math.min(derivedStats.maxMp, p.mp + (spec.mpRestore ?? 0)),
          sp: spec.fullRestore
            ? derivedStats.maxSp
            : Math.min(derivedStats.maxSp, p.sp + (spec.spRestore ?? 0)),
        }));
        if (spec.fullRestore || (spec.hpRestore ?? 0) > 0) {
          pvpClient.sendHeal(nextHp);
          bridgeRef.current?.spawnHealEffect(
            spec.fullRestore ? derivedStats.maxHp : (spec.hpRestore ?? 0),
            item.id
          );
        }
        appendChat(
          'sistema',
          spec.fullRestore
            ? L(
                `★ ${locName}: Salud, Maná y Vigor restaurados al 100%.`,
                `★ ${locName}: HP, MP and SP fully restored.`,
                `★ ${locName}: HP, MP și SP refăcute 100%.`
              )
            : L(`Usaste ${locName}.`, `Used ${locName}.`, `Ai folosit ${locName}.`),
          '#4ade80'
        );
        return;
      }

      if (spec.action === 'buff' && spec.buff) {
        const bSpec = spec.buff;
        sfx.playPotion();
        const nowMs = Date.now();
        setActiveBuffs((prev) => [
          ...prev.filter((b) => b.slotGroup !== bSpec.slotGroup),
          {
            id: `${bSpec.slotGroup}-${nowMs}`,
            name: locName,
            category: 'brebaje',
            slotGroup: bSpec.slotGroup,
            accent: bSpec.accent,
            iconSheet: item.spriteSheet,
            iconCell: item.spriteCell,
            expiresAt: nowMs + bSpec.durationSec * 1000,
            bonuses: bSpec.bonuses,
          },
        ]);
        bridgeRef.current?.spawnBuffEffect(locName, bSpec.accent, bSpec.slotGroup);
        appendChat(
          'sistema',
          L(
            `★ ${locName} activado (${Math.round(bSpec.durationSec / 60)} min).`,
            `★ ${locName} activated (${Math.round(bSpec.durationSec / 60)} min).`,
            `★ ${locName} activat (${Math.round(bSpec.durationSec / 60)} min).`
          ),
          bSpec.accent
        );
        return;
      }

      if (spec.action === 'revive') {
        sfx.playHeal();
        setPlayerDead(false);
        setPlayer((p) => ({
          ...p,
          hp: derivedStats.maxHp,
          mp: derivedStats.maxMp,
          sp: derivedStats.maxSp,
        }));
        pvpClient.sendRespawn();
        pvpClient.sendHeal(derivedStats.maxHp);
        bridgeRef.current?.spawnHealEffect(derivedStats.maxHp, 'revive_rune');
        appendChat(
          'sistema',
          L(
            `★ ${locName}: Has resucitado en el lugar con 100% de vida.`,
            `★ ${locName}: Revived in place with full HP.`,
            `★ ${locName}: Reînviat pe loc cu viață plină.`
          ),
          '#4ade80'
        );
        return;
      }

      if (spec.action === 'reset_stats') {
        sfx.playLevelUp();
        const opt =
          RACE_CLASS_OPTIONS.find((o) => o.id === activeSavedChar?.optionId) ??
          RACE_CLASS_OPTIONS.find(
            (o) => normalizeStr(o.className) === normalizeStr(player.className) && o.faction === playerFaction
          );
        const st = opt?.baseStats;
        const baseStr = st?.str ?? 12;
        const baseRec = st?.rec ?? 12;
        const baseInt = st?.int ?? 12;
        const baseWis = st?.wis ?? 12;
        const baseDex = st?.dex ?? 12;
        const baseLuc = st?.luc ?? 10;
        setPlayer((p) => {
          const spent =
            Math.max(0, p.str - baseStr) +
            Math.max(0, p.rec - baseRec) +
            Math.max(0, p.int - baseInt) +
            Math.max(0, p.wis - baseWis) +
            Math.max(0, p.dex - baseDex) +
            Math.max(0, p.luc - baseLuc);
          const refunded = Math.max(spent, Math.max(0, (p.level - 1) * 7));
          const maxHpBase = (st?.hp ?? 650) + Math.max(0, p.level - 1) * 35;
          const maxMpBase = (st?.mp ?? 480) + Math.max(0, p.level - 1) * 28;
          const maxSpBase = (st?.sp ?? 420) + Math.max(0, p.level - 1) * 24;
          return {
            ...p,
            str: baseStr,
            rec: baseRec,
            int: baseInt,
            wis: baseWis,
            dex: baseDex,
            luc: baseLuc,
            usableStatPoints: p.usableStatPoints + refunded,
            maxHp: maxHpBase,
            hp: Math.min(p.hp, maxHpBase),
            maxMp: maxMpBase,
            mp: Math.min(p.mp, maxMpBase),
            maxSp: maxSpBase,
            sp: Math.min(p.sp, maxSpBase),
            atkMin: st?.atkMin ?? INITIAL_PLAYER.atkMin,
            atkMax: st?.atkMax ?? INITIAL_PLAYER.atkMax,
            magicMin: st?.magicMin ?? INITIAL_PLAYER.magicMin,
            magicMax: st?.magicMax ?? INITIAL_PLAYER.magicMax,
            def: INITIAL_PLAYER.def,
            resist: INITIAL_PLAYER.resist,
          };
        });
        bridgeRef.current?.spawnBuffEffect('Reset Stats', '#facc15', 'reset_stats');
        appendChat(
          'sistema',
          L(
            `★ ${locName}: Puntos de estado reiniciados y devueltos para reasignar.`,
            `★ ${locName}: Stat points reset and refunded.`,
            `★ ${locName}: Punctele de statut au fost resetate.`
          ),
          '#fde047'
        );
        return;
      }

      if (spec.action === 'reset_skills') {
        sfx.playLevelUp();
        const opt =
          RACE_CLASS_OPTIONS.find((o) => o.id === activeSavedChar?.optionId) ??
          RACE_CLASS_OPTIONS.find(
            (o) => normalizeStr(o.className) === normalizeStr(player.className) && o.faction === playerFaction
          );
        const kit = getClassSkillKit(opt?.id || activeSavedChar?.optionId || player.className);
        const refundedPts = skills.reduce(
          (sum, sk) => sum + Math.max(0, sk.level - 1) * Math.max(1, sk.pointCost),
          0
        );
        setSkills(kit.skills);
        setHotbarSlots(kit.hotbar);
        setPlayer((p) => ({
          ...p,
          usableSkillPoints: Math.max(p.usableSkillPoints + refundedPts, Math.max(3, p.level * 3)),
        }));
        bridgeRef.current?.spawnBuffEffect('Reset Skills', '#38bdf8', 'reset_skills');
        appendChat(
          'sistema',
          L(
            `★ ${locName}: Habilidades reiniciadas (+${refundedPts} pts devueltos).`,
            `★ ${locName}: Skills reset (+${refundedPts} pts refunded).`,
            `★ ${locName}: Abilități resetate (+${refundedPts} pct returnate).`
          ),
          '#38bdf8'
        );
        return;
      }

      if (spec.action === 'open_warehouse') {
        sfx.playUiClick();
        openWindow('warehouse');
        appendChat(
          'sistema',
          L(`★ ${locName}: Bodega abierta.`, `★ ${locName}: Warehouse opened.`, `★ ${locName}: Depozit deschis.`),
          '#93c5fd'
        );
        return;
      }

      if (spec.action === 'recall_town') {
        sfx.playSpellCast();
        executeTownRecall();
        return;
      }
    }

    sfx.playUiClick();
    appendChat(
      'sistema',
      `${locName}: ${translateItemDescription(item.description, langRef.current)}`,
      '#d9d9d9'
    );
  };

  const handleAcceptQuest = (questId: string) => {
    sfx.playQuestEvent('accept');
    const numQId = Number.parseInt(questId.replace(/\D+/g, ''), 10);
    if (networkMode === 'online' && Number.isFinite(numQId) && numQId > 0) {
      const npcObjId = activeNpc
        ? shaiyaClient.resolveServerNpcObjectId(activeNpc.npcType ?? 7, activeNpc.npcTypeId, activeNpc.x, activeNpc.z)
        : shaiyaClient.getServerNpcObjectId(7);
      shaiyaClient.sendQuestAccept(npcObjId, numQId);
    }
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
    const numQId = Number.parseInt(questId.replace(/\D+/g, ''), 10);
    if (networkMode === 'online' && Number.isFinite(numQId) && numQId > 0) {
      const npcObjId = activeNpc
        ? shaiyaClient.resolveServerNpcObjectId(activeNpc.npcType ?? 7, activeNpc.npcTypeId, activeNpc.x, activeNpc.z)
        : shaiyaClient.getServerNpcObjectId(7);
      shaiyaClient.sendQuestFinish(npcObjId, numQId);
    }
    sfx.playQuestEvent('complete');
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
    const buyQty = shopItem.qty ?? 1;
    if (networkMode === 'online' && typeof shopItem.npcSlot === 'number') {
      const npcObjId = activeNpc
        ? shaiyaClient.resolveServerNpcObjectId(activeNpc.npcType ?? 1, activeNpc.npcTypeId, activeNpc.x, activeNpc.z)
        : shaiyaClient.getServerNpcObjectId(1);
      if (npcObjId > 0) {
        shaiyaClient.sendMerchantBuy(npcObjId, shopItem.npcSlot, buyQty);
      }
    }

    sfx.playPurchase();
    setPlayer((p) => ({ ...p, gold: p.gold - shopItem.price }));
    const locName = translateItemName(shopItem.name, langRef.current);

    if (
      shopItem.kind === 'potion_hp' ||
      shopItem.kind === 'potion_mp' ||
      shopItem.kind === 'potion_sp'
    ) {
      const targetId =
        shopItem.kind === 'potion_hp'
          ? 'inv_hp_pot'
          : shopItem.kind === 'potion_mp'
            ? 'inv_mp_pot'
            : 'inv_sp_pot';
      const addQty = shopItem.qty ?? 10;
      setInventory((prev) =>
        prev.map((i) => (i.id === targetId ? { ...i, qty: i.qty + addQty } : i))
      );
      appendChat('sistema', formatUiText(langRef.current, 'msg.shopBought', { name: locName }), '#86efac');
      return;
    }

    const stackableKinds = new Set<InventoryItem['kind']>([
      'consumable',
      'rune',
      'lapis',
      'lapisia',
      'hammer',
    ]);
    if (stackableKinds.has(shopItem.kind)) {
      setInventory((prev) => {
        const existingIdx = prev.findIndex(
          (i) =>
            i.kind === shopItem.kind &&
            ((shopItem.itemType &&
              shopItem.itemTypeId &&
              i.itemType === shopItem.itemType &&
              i.itemTypeId === shopItem.itemTypeId) ||
              i.name === shopItem.name)
        );
        if (existingIdx >= 0) {
          return prev.map((i, idx) =>
            idx === existingIdx ? { ...i, qty: i.qty + buyQty } : i
          );
        }
        return [
          ...prev,
          {
            id: `shop-${shopItem.id}-${Date.now()}`,
            name: shopItem.name,
            qty: buyQty,
            itemType: shopItem.itemType,
            itemTypeId: shopItem.itemTypeId,
            effect: shopItem.effect,
            kind: shopItem.kind,
            description: shopItem.description,
            accent: shopItem.accent,
            spriteSheet: shopItem.spriteSheet,
            spriteCell: shopItem.spriteCell,
            bag: 1,
            equipped: false,
          },
        ];
      });
      appendChat('sistema', formatUiText(langRef.current, 'msg.shopBought', { name: locName }), '#86efac');
      return;
    }

    const newGear: InventoryItem = {
      id: `shop-${shopItem.id}-${Date.now()}`,
      name: shopItem.name,
      qty: buyQty,
      itemType: shopItem.itemType,
      itemTypeId: shopItem.itemTypeId,
      effect: shopItem.effect,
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

    const gearSlotMatch = (i: InventoryItem) => i.kind === newGear.kind;
    const autoEquips =
      newGear.kind === 'weapon' ||
      newGear.kind === 'shield' ||
      newGear.kind === 'armor' ||
      newGear.kind === 'helmet';

    setInventory((prev) => [
      ...prev.map((i) => (autoEquips && gearSlotMatch(i) ? { ...i, equipped: false } : i)),
      autoEquips ? { ...newGear, equipped: true } : newGear,
    ]);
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
    (
      destMapId: number,
      x?: number,
      z?: number,
      label?: string,
      opts?: { fromServer?: boolean }
    ) => {
      if (networkModeRef.current === 'online' && !opts?.fromServer) {
        sfx.playError();
        appendChat(
          'sistema',
          L(
            'En modo online usa un Portal, un GateKeeper o /town para cambiar de mapa.',
            'In online mode use a Portal, GateKeeper or /town to change maps.',
            'În modul online folosește un Portal, GateKeeper sau /town.'
          ),
          '#fca5a5'
        );
        return;
      }
      const cfg = getMapConfig(destMapId);
      const tx = x ?? cfg.spawnX;
      const tz = z ?? cfg.spawnZ;
      const mapChanged = cfg.id !== activeMapIdRef.current;
      sfx.playSpellCast();
      setSelectedMobId(null);
      setSelectedRemotePlayerId(null);
      setWsRemotePlayers([]);
      if (mapChanged) {
        setSrvRemotePlayers([]);
        setGroundDrops([]);
        setDropTags([]);
      }
      setActiveNpc(null);
      setPortalModalState({ open: false, activePortalId: null });
      liveWorldPosRef.current = { x: tx, y: 0, z: tz, yaw: 0.4, mapId: cfg.id };
      setActiveMapId(cfg.id);
      setArrivalTrigger((prev) => ({ x: tx, z: tz, seq: (prev?.seq ?? 0) + 1 }));

      sfx.setEnvironmentKind(cfg.kind);
      sfx.playMusic(sfx.getTrackForMap(cfg.id, cfg.bgm, cfg.faction, tx, tz));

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
    [L, appendChat]
  );
  travelRef.current = handleTravelToMap;

  const handleJoinPlayer = useCallback(
    (target: { id: string; name: string; mapId: number; x?: number; z?: number }) => {
      const liveSame = remotePlayers.find((p) => p.id === target.id);
      const rosterMatch = allOnlinePlayers.find((p) => p.id === target.id);
      const destMapId = liveSame?.mapId ?? rosterMatch?.mapId ?? target.mapId;
      const destCfg = getMapConfig(destMapId);
      const baseX = liveSame?.x ?? rosterMatch?.x ?? target.x ?? destCfg.spawnX;
      const baseZ = liveSame?.z ?? rosterMatch?.z ?? target.z ?? destCfg.spawnZ;
      const nearX = Math.max(-destCfg.hHalf + 12, Math.min(destCfg.hHalf - 12, baseX + 2.2));
      const nearZ = Math.max(-destCfg.hHalf + 12, Math.min(destCfg.hHalf - 12, baseZ + 1.5));

      setPlayersPanelOpen(false);
      setSelectedMobId(null);
      if (destMapId === activeMapId) {
        setSelectedRemotePlayerId(target.id);
      }

      if (networkModeRef.current === 'online') {
        const mapLoc = translateMapName(destCfg.name, langRef.current);
        appendChat(
          'sistema',
          destMapId === activeMapId
            ? L(
                `${target.name} está seleccionado en tu mapa (${Math.round(baseX)}, ${Math.round(baseZ)}).`,
                `${target.name} is selected on your map.`,
                `${target.name} este selectat pe harta ta.`
              )
            : L(
                `${target.name} está en ${mapLoc}. Viaja por un Portal o GateKeeper para reunirte.`,
                `${target.name} is in ${mapLoc}. Travel via a Portal or GateKeeper to join.`,
                `${target.name} este în ${mapLoc}. Folosește un Portal sau GateKeeper.`
              ),
          '#93c5fd'
        );
        return;
      }

      setSelectedRemotePlayerId(target.id);
      const mapLoc = translateMapName(destCfg.name, langRef.current);
      appendChat(
        'sistema',
        formatUiText(langRef.current, 'msg.teleportNearPlayer', { name: target.name, map: mapLoc }),
        '#60a5fa'
      );

      if (destMapId === activeMapId) {
        sfx.playSpellCast();
        bridgeRef.current?.teleportTo(nearX, nearZ);
      } else {
        handleTravelToMap(destMapId, nearX, nearZ, target.name);
      }
    },
    [L, activeMapId, allOnlinePlayers, appendChat, handleTravelToMap, remotePlayers]
  );

  const handleTeleportPortal = (portal: PortalDef) => {
    const pLoc = translatePortal(portal, langRef.current);
    if (networkMode === 'online') {
      const dist = Math.hypot(
        portal.x - liveWorldPosRef.current.x,
        portal.z - liveWorldPosRef.current.z
      );
      if (dist > 38) {
        sfx.playError();
        appendChat(
          'sistema',
          L(
            `Acércate más al portal ${pLoc.name} (estás a ${Math.round(dist)}m, máx. 38m).`,
            `Move closer to portal ${pLoc.name} (${Math.round(dist)}m away, max 38m).`,
            `Apropie-te de portalul ${pLoc.name} (dist. ${Math.round(dist)}m).`
          ),
          '#fca5a5'
        );
        return;
      }
      const idMatch = portal.id.match(/^p_\d+_(\d+)/);
      const pIdx = idMatch
        ? Number(idMatch[1])
        : getPortalsForMap(activeMapId).findIndex((p) => p.id === portal.id);
      if (pIdx < 0 || !shaiyaClient.sendPortalUse(pIdx)) {
        sfx.playError();
        appendChat(
          'sistema',
          L(
            'Espera un momento a que el servidor confirme la zona antes de usar el portal.',
            'Wait a moment for the server to finish zone sync before using the portal.',
            'Așteaptă confirmarea zonei înainte de a folosi portalul.'
          ),
          '#fca5a5'
        );
        return;
      }
      setPortalModalState({ open: false, activePortalId: null });
      appendChat(
        'sistema',
        L(
          `Solicitando viaje por ${pLoc.name} al servidor...`,
          `Requesting travel through ${pLoc.name} from server...`,
          `Se solicită călătoria prin ${pLoc.name}...`
        ),
        '#c084fc'
      );
      return;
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
    if (networkMode === 'online') {
      const dist = Math.hypot(
        npc.x - liveWorldPosRef.current.x,
        npc.z - liveWorldPosRef.current.z
      );
      if (dist > 28) {
        sfx.playError();
        appendChat(
          'sistema',
          L(
            `Acércate más a ${npc.name} para viajar (${Math.round(dist)}m, máx. 28m).`,
            `Move closer to ${npc.name} to travel (${Math.round(dist)}m, max 28m).`,
            `Apropie-te de ${npc.name} pentru a călători.`
          ),
          '#fca5a5'
        );
        return;
      }
      const npcObjectId = shaiyaClient.resolveServerNpcObjectId(
        npc.npcType ?? 2,
        npc.npcTypeId,
        npc.x,
        npc.z
      );
      if (!npcObjectId) {
        sfx.playError();
        appendChat(
          'sistema',
          L(
            `El servidor aún no ha registrado el ID de ${npc.name}; acércate un paso e inténtalo de nuevo.`,
            `Server hasn't registered ${npc.name}'s ID yet; step closer and try again.`,
            `Serverul nu a trimis încă ID-ul pentru ${npc.name}.`
          ),
          '#fca5a5'
        );
        return;
      }
      const sent = shaiyaClient.sendGateKeeperTeleport(npcObjectId, dest.origIdx);
      if (!sent) {
        sfx.playError();
        appendChat(
          'sistema',
          L(
            'Espera un momento a que el servidor confirme la zona actual.',
            'Wait for the server to confirm the current zone first.',
            'Așteaptă confirmarea zonei actuale.'
          ),
          '#fca5a5'
        );
        return;
      }
      setActiveNpc(null);
      appendChat(
        'sistema',
        L(
          `Solicitando viaje a ${translateMapName(dest.name, langRef.current)} al servidor...`,
          `Requesting travel to ${translateMapName(dest.name, langRef.current)} from server...`,
          `Se solicită călătoria spre ${translateMapName(dest.name, langRef.current)}...`
        ),
        '#c084fc'
      );
      return;
    }
    if (dest.cost > 0) {
      setPlayer((p) => ({ ...p, gold: Math.max(0, p.gold - dest.cost) }));
    }
    const destCfg = getMapConfig(dest.mapId);
    const centeredX = dest.x === 0 && dest.z === 0 ? destCfg.spawnX : dest.x - destCfg.hHalf;
    const centeredZ = dest.x === 0 && dest.z === 0 ? destCfg.spawnZ : dest.z - destCfg.hHalf;
    handleTravelToMap(dest.mapId, centeredX, centeredZ, translateMapName(dest.name, langRef.current));
  };

  const handleRepairItem = (itemId: string | 'all') => {
    if (itemId === 'all') {
      sfx.playRepair();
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
    sfx.playRepair();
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
    sfx.playLapisAction(true);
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
    sfx.playLapisAction(true);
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
      const npcObjId = activeNpc
        ? shaiyaClient.resolveServerNpcObjectId(activeNpc.npcType ?? 3, activeNpc.npcTypeId, activeNpc.x, activeNpc.z)
        : 0;
      shaiyaClient.sendEnchantItem(
        lapisia.bag ?? 1,
        lapisia.bagSlot ?? lapisia.slot ?? 0,
        0xff,
        0xff,
        0,
        item.equipped ? 0 : (item.bag ?? 1),
        item.bagSlot ?? item.slot ?? 0,
        false,
        npcObjId
      );
    }
    const chance = Math.max(35, 95 - lvl * 3);
    const success = Math.random() * 100 < chance;
    setPlayer((p) => ({ ...p, gold: p.gold - cost }));

    const locItemName = translateItemName(item.name, langRef.current);
    if (success) {
      sfx.playLapisAction(true);
      const nextLvl = lvl + 1;
      setInventory((prev) =>
        prev.flatMap((i) => {
          if (i.id === itemId) {
            return [{ ...i, enchantLevel: nextLvl }];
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
      sfx.playLapisAction(false);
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
    if (networkMode === 'online' && typeof (item.bagSlot ?? item.slot) === 'number') {
      const npcObjId = activeNpc
        ? shaiyaClient.resolveServerNpcObjectId(activeNpc.npcType ?? 1, activeNpc.npcTypeId, activeNpc.x, activeNpc.z)
        : 0;
      shaiyaClient.sendMerchantSell(item.bag ?? 1, item.bagSlot ?? item.slot ?? 0, 1, npcObjId);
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
    sfx.playSell();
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

  const handleRecreateItem = (itemId: string, runeId?: string) => {
    const item = inventory.find((i) => i.id === itemId);
    if (!item) return;
    if (player.gold < 2000) {
      sfx.playError();
      appendChat('sistema', formatUiText(langRef.current, 'msg.bsNeedGoldRecreate'), '#f87171');
      return;
    }
    const rune = runeId ? inventory.find((i) => i.id === runeId) : undefined;
    if (networkMode === 'online' && rune) {
      const npcObjId = activeNpc
        ? shaiyaClient.resolveServerNpcObjectId(activeNpc.npcType ?? 3, activeNpc.npcTypeId, activeNpc.x, activeNpc.z)
        : 0;
      shaiyaClient.sendRecreateItem(
        rune.bag ?? 1,
        rune.bagSlot ?? rune.slot ?? 0,
        item.equipped ? 0 : (item.bag ?? 1),
        item.bagSlot ?? item.slot ?? 0,
        npcObjId
      );
    }
    const pool = ['+12 STR', '+12 INT', '+12 REC', '+12 DEX', '+12 WIS', '+10 LUC', '+12 ATK', '+12 DEF'];
    const a = pool[Math.floor(Math.random() * pool.length)];
    let b = pool[Math.floor(Math.random() * pool.length)];
    if (b === a) b = '+280 HP';
    const bonus = `${a}, ${b}`;
    sfx.playSpellCast();
    setPlayer((p) => ({ ...p, gold: p.gold - 2000 }));
    setInventory((prev) =>
      prev.flatMap((i) => {
        if (i.id === itemId) return [{ ...i, recreateBonus: bonus }];
        if (rune && i.id === rune.id) {
          return i.qty > 1 ? [{ ...i, qty: i.qty - 1 }] : [];
        }
        return [i];
      })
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
      setAutoCombatActive(false);
      activeBuffsUntilRef.current = {};
      setActiveBuffs([]);
    }
  }, [playerDead]);

  const handleExitToCharacterSelect = async (diedUltimate = false) => {
    sfx.playUiClick();
    const wasDead = playerDead || diedUltimate;
    setPlayerDead(false);
    setAutoMoveMode('none');
    setAutoCombatActive(false);
    setAutoCombatConfigOpen(false);
    setActiveNpc(null);
    setPortalModalState({ open: false, activePortalId: null });
    setActiveDuel(null);
    setIncomingDuelInvite(null);
    setPendingOutgoingDuelTarget(null);
    setPartyState(null);
    setIncomingPartyInvite(null);
    setPendingOutgoingPartyTarget(null);
    setSelectedRemotePlayerId(null);

    if (networkModeRef.current === 'online' || shaiyaClient.hasActiveSession) {
      try {
        await shaiyaClient.returnToCharacterSelect(wasDead);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Sesión desconectada.';
        setStartupExternalError(msg);
        networkModeRef.current = 'local';
        setNetworkMode('local');
        sfx.startMenuMusic('bgm_login001');
        setStage('login');
        return;
      }
      const srvChars = shaiyaClient.currentSession?.characters ?? [];
      setCharacters(srvChars);
      sfx.startMenuMusic('bgm_select01');
      if (srvChars.length > 0) {
        setSelectedCharacterId(srvChars[0].id);
        setStage('character');
      } else {
        setSelectedCharacterId(null);
        setStage('faction');
      }
      return;
    }

    sfx.startMenuMusic('bgm_select01');
    if (diedUltimate && activeSavedChar) {
      const remaining = characters.filter((c) => c.id !== activeSavedChar.id);
      setCharacters(remaining);
      if (remaining.length > 0) {
        setSelectedCharacterId(remaining[0].id);
        setStage('character');
      } else {
        setSelectedCharacterId(null);
        setStage('faction');
      }
      return;
    }
    setStage('character');
  };

  const handleExitGame = () => {
    sfx.playUiClick();
    setAutoMoveMode('none');
    setAutoCombatActive(false);
    setAutoCombatConfigOpen(false);
    void shaiyaClient.disconnect();
    networkModeRef.current = 'local';
    setNetworkMode('local');
    setStartupExternalError(null);
    setActiveNpc(null);
    setPortalModalState({ open: false, activePortalId: null });
    setWindowStates(INITIAL_WINDOWS);
    sfx.startMenuMusic('bgm_login001');
    setStage('login');
  };

  const handlePlayerLocationTick = useCallback(
    (px: number, pz: number) => {
      setQuests((prev) => {
        let changed = false;
        const next = prev.map((q) => {
          if (q.status !== 'active' || !q.visitCoord) return q;
          if (q.visitCoord.mapId != null && q.visitCoord.mapId !== activeMapId) return q;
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
    const rawTrim = text.trim();
    if (!rawTrim) return;
    const firstWsIdx = rawTrim.search(/\s/);
    const verb = (firstWsIdx === -1 ? rawTrim : rawTrim.slice(0, firstWsIdx)).toLowerCase();
    const argsRaw = firstWsIdx === -1 ? '' : rawTrim.slice(firstWsIdx + 1).trim();
    const argTokens = argsRaw ? argsRaw.split(/\s+/) : [];
    const cmd = rawTrim.toLowerCase();

    const notifyGm = (msg: string, tone: 'info' | 'success' | 'warn' | 'error' = 'info') => {
      const color =
        tone === 'error'
          ? '#fca5a5'
          : tone === 'success'
            ? '#86efac'
            : tone === 'warn'
              ? '#fde047'
              : '#facc15';
      appendChat('sistema', msg, color);
      showHudToast(msg, tone);
    };

    if (verb === '/sit' || verb === '/sentar') {
      bridgeRef.current?.triggerEmote('sentar');
      pvpClient.sendEmote('sentar');
      return;
    }
    if (verb === '/saludo' || verb === '/wave') {
      bridgeRef.current?.triggerEmote('saludo');
      pvpClient.sendEmote('saludo');
      return;
    }
    if (verb === '/suplicar' || verb === '/bow' || verb === '/reverencia') {
      bridgeRef.current?.triggerEmote('suplicar');
      pvpClient.sendEmote('suplicar');
      return;
    }
    if (verb === '/triunfo' || verb === '/victoria' || verb === '/emocion') {
      bridgeRef.current?.triggerEmote('triunfo');
      pvpClient.sendEmote('triunfo');
      return;
    }
    if (verb === '/provocar' || verb === '/taunt') {
      bridgeRef.current?.triggerEmote('provocar');
      pvpClient.sendEmote('provocar');
      return;
    }
    if (verb === '/mapa' || verb === '/portales' || verb === '/portal') {
      setPortalModalState({ open: true, activePortalId: null });
      return;
    }
    if (verb === '/lago' || verb === '/agua' || verb === '/rio') {
      if (networkMode === 'online') {
        handleTravelToMap(1, -216, 396, 'Río de Etain');
      } else if (activeMapId !== 1) {
        handleTravelToMap(1, -216, 396, 'Río de Etain');
      } else {
        bridgeRef.current?.teleportTo(-216, 396);
        appendChat('sistema', formatUiText(langRef.current, 'msg.cmdTravelRiver'), '#60a5fa');
      }
      return;
    }
    if (verb === '/cascada') {
      if (networkMode === 'online') {
        handleTravelToMap(1, 108, 774, 'Cascada Oriental');
      } else if (activeMapId !== 1) {
        handleTravelToMap(1, 108, 774, 'Cascada Oriental');
      } else {
        bridgeRef.current?.teleportTo(108, 774);
        appendChat('sistema', formatUiText(langRef.current, 'msg.cmdTravelWaterfall'), '#60a5fa');
      }
      return;
    }
    if (verb === '/inicio' || verb === '/apulune') {
      if (networkMode === 'online') {
        executeTownRecall();
      } else if (activeMapId !== 1) {
        handleTravelToMap(1, -205, 510, 'Beika');
      } else {
        bridgeRef.current?.teleportTo(-205, 510);
        appendChat('sistema', formatUiText(langRef.current, 'msg.cmdReturnVillage'), '#f2c94c');
      }
      return;
    }
    if (verb === '/personaje') {
      void handleExitToCharacterSelect();
      return;
    }
    if (verb === '/char' || verb === '/charoff' || verb === '/charon' || cmd.includes('char off') || cmd.includes('char on')) {
      const isOff = verb === '/charoff' || cmd.includes('char off');
      const isOn = verb === '/charon' || cmd.includes('char on');
      setLiveAppearance((prev) => {
        const nextWings = isOff || (!prev.wingsId && !isOn) ? 'wings_angel' : (isOn ? undefined : prev.wingsId);
        const nextCostume = isOff || (!prev.costumeId && !isOn) ? ('costume_paladin' as const) : (isOn ? undefined : prev.costumeId);
        return {
          ...prev,
          wingsId: nextWings,
          costumeId: nextCostume,
        };
      });
      notifyGm('[GM] Apariencia de personaje GM aplicada (Char Off).', 'success');
      return;
    }
    if (verb === '/clear') {
      setChatMessages([]);
      return;
    }
    if (verb === '/town' || verb === '/pueblo') {
      executeTownRecall();
      return;
    }
    if (verb === '/iclear' || verb === '/clearinv') {
      const targetName = argsRaw;
      if (networkMode === 'online') {
        const sent = shaiyaClient.sendInstantClearInventory(targetName || undefined);
        if (!sent) {
          sfx.playError();
          notifyGm('[GM] No se pudo enviar /iclear (espera a sincronizar la sesión en el mapa).', 'error');
          return;
        }
      }
      if (!targetName || targetName.toLowerCase() === player.name.toLowerCase()) {
        setInventory((prev) => prev.filter((i) => i.equipped));
      }
      notifyGm(formatUiText(langRef.current, 'msg.cmdInvCleared'), 'warn');
      return;
    }
    if (verb === '/eclear' || verb === '/clearequip') {
      const targetName = argsRaw;
      if (networkMode === 'online') {
        const sent = shaiyaClient.sendInstantClearEquipment(targetName || undefined);
        if (!sent) {
          sfx.playError();
          notifyGm('[GM] No se pudo enviar /eclear (espera a sincronizar la sesión en el mapa).', 'error');
          return;
        }
      }
      if (!targetName || targetName.toLowerCase() === player.name.toLowerCase()) {
        setInventory((prev) => prev.filter((i) => !i.equipped));
      }
      notifyGm(formatUiText(langRef.current, 'msg.cmdEquipCleared'), 'warn');
      return;
    }
    if (verb === '/gmhelp' || verb === '/gm') {
      notifyGm(
        '[GM] /xset [pj] <level|gold|statpoint|skillpoint|str|dex|rec|int|wis|luc|exp> <val> · /xgetitem <type> <id> [cant] · /cmove <mapa|pj> [x z] · /bmove <x> <z> [mapa] · /xcure [pj] · /iclear [pj] · /eclear [pj] · /asummon <pj> · /xcall <1|2> · /notice <txt> · /gmnotice <txt> · /pvpon · /pvpoff · /kick <pj>',
        'info'
      );
      return;
    }
    if (verb === '/xset' || verb === '/set') {
      let targetName = player.name;
      let attrRaw = '';
      let valRaw = '';
      if (argTokens.length >= 3) {
        targetName = argTokens[0].toLowerCase() === 'yo' ? player.name : argTokens[0];
        attrRaw = argTokens[1].toLowerCase();
        valRaw = argTokens[2];
      } else if (argTokens.length === 2) {
        attrRaw = argTokens[0].toLowerCase();
        valRaw = argTokens[1];
      }
      const attrSpec = XSET_ATTR_MAP[attrRaw];
      const val = Number(valRaw);
      if (!attrSpec || !Number.isFinite(val) || val < 0) {
        sfx.playError();
        notifyGm(
          '[GM] Uso: /xset [personaje] <level|gold|statpoint|skillpoint|str|dex|rec|int|wis|luc|exp|kill|death|grow> <valor>',
          'error'
        );
        return;
      }
      const intVal = Math.floor(val);
      if (networkMode === 'online') {
        const sent = shaiyaClient.sendGmXSet(targetName, attrSpec.idx, intVal);
        if (!sent) {
          sfx.playError();
          notifyGm('[GM] No se pudo enviar /xset (sesión en mapa aún sincronizando).', 'error');
          return;
        }
      }
      if (targetName.toLowerCase() === player.name.toLowerCase()) {
        setPlayer((p) => {
          const next = { ...p };
          if (attrSpec.label === 'level') {
            const newLv = Math.max(1, Math.min(80, intVal));
            const diff = newLv - p.level;
            next.level = newLv;
            next.exp = 0;
            next.maxExp = Math.max(250, Math.round(600 * Math.pow(1.22, Math.min(40, newLv - 1))));
            if (diff > 0) {
              next.usableStatPoints += diff * 7;
              next.usableSkillPoints += diff * 3;
              next.maxHp += diff * 32;
              next.maxMp += diff * 30;
              next.maxSp += diff * 24;
              next.atkMin += diff * 3;
              next.atkMax += diff * 4;
              next.magicMin += diff * 3;
              next.magicMax += diff * 4;
              next.def += diff * 2;
              next.resist += diff * 2;
            }
            next.hp = next.maxHp;
            next.mp = next.maxMp;
            next.sp = next.maxSp;
          } else if (attrSpec.label === 'gold') {
            next.gold = intVal;
          } else if (attrSpec.label === 'statpoint') {
            next.usableStatPoints = intVal;
          } else if (attrSpec.label === 'skillpoint') {
            next.usableSkillPoints = intVal;
          } else if (attrSpec.label === 'exp') {
            return applyLevelProgression({ ...next, exp: 0 }, intVal, 0, 0).next;
          } else if (attrSpec.label === 'kill') {
            next.kill = intVal;
          } else if (attrSpec.label === 'death') {
            next.death = intVal;
          } else if (attrSpec.label === 'grow') {
            const modeMap = ['FÁCIL', 'NORMAL', 'DIFÍCIL', 'MAXIMO'];
            next.mode = modeMap[intVal] ?? next.mode;
          } else if (
            attrSpec.label === 'str' ||
            attrSpec.label === 'dex' ||
            attrSpec.label === 'rec' ||
            attrSpec.label === 'int' ||
            attrSpec.label === 'wis' ||
            attrSpec.label === 'luc'
          ) {
            const key = attrSpec.label;
            const d = intVal - p[key];
            next[key] = intVal;
            if (key === 'rec') {
              next.maxHp = Math.max(50, next.maxHp + d * 5);
              next.hp = next.maxHp;
              next.def = Math.max(0, next.def + d);
            } else if (key === 'wis') {
              next.maxMp = Math.max(50, next.maxMp + d * 6);
              next.mp = next.maxMp;
              next.resist = Math.max(0, next.resist + d);
            } else if (key === 'dex') {
              next.maxSp = Math.max(50, next.maxSp + d * 5);
              next.sp = next.maxSp;
              next.atkMin = Math.max(1, next.atkMin + d);
              next.atkMax = Math.max(next.atkMin, next.atkMax + d);
            } else if (key === 'str') {
              next.atkMin = Math.max(1, next.atkMin + d * 2);
              next.atkMax = Math.max(next.atkMin, next.atkMax + d * 3);
            } else if (key === 'int') {
              next.magicMin = Math.max(1, next.magicMin + d * 2);
              next.magicMax = Math.max(next.magicMin, next.magicMax + d * 3);
            } else if (key === 'luc') {
              next.atkMin = Math.max(1, next.atkMin + d);
              next.atkMax = Math.max(next.atkMin, next.atkMax + d);
              next.magicMin = Math.max(1, next.magicMin + d);
              next.magicMax = Math.max(next.magicMin, next.magicMax + d);
            }
          }
          return next;
        });
        if (attrSpec.label === 'level' && intVal > player.level) {
          sfx.playLevelUp();
          bridgeRef.current?.spawnBuffEffect(`Lv. ${Math.min(80, intVal)}`, '#facc15', 'level_up');
        }
      }
      notifyGm(`[GM] /xset ${targetName} ${attrSpec.label} = ${intVal}`, 'success');
      return;
    }
    if (verb === '/xgetitem' || verb === '/getitem' || verb === '/item' || verb === '/makeitem') {
      const type = Number(argTokens[0]);
      const typeId = Number(argTokens[1]);
      const count =
        argTokens[2] !== undefined ? Math.max(1, Math.min(255, Math.floor(Number(argTokens[2])))) : 1;
      if (!Number.isFinite(type) || !Number.isFinite(typeId) || type <= 0 || typeId <= 0) {
        sfx.playError();
        notifyGm('[GM] Uso: /xgetitem <Type> <TypeID> [Cantidad]', 'error');
        return;
      }
      const meta = resolveShaiyaItemMeta(type, typeId);
      if (networkMode === 'online') {
        const sent = shaiyaClient.sendGmXGetItem(type, typeId, count);
        if (!sent) {
          sfx.playError();
          notifyGm('[GM] No se pudo enviar /xgetitem (espera a entrar al mapa).', 'error');
          return;
        }
        notifyGm(`[GM] Solicitando ${meta.name} (${type}:${typeId}) x${count} al servidor...`, 'info');
        return;
      }
      const kind = resolveItemKindFromType(type, meta.effect, meta.name);
      const newItem: InventoryItem = {
        id: `gm-${type}-${typeId}-${Date.now()}`,
        name: meta.name,
        qty: count,
        itemType: type,
        itemTypeId: typeId,
        reqLevel: meta.reqLevel,
        effect: meta.effect,
        kind,
        description: `[GM] ${meta.name} (${type}:${typeId})`,
        accent: '#facc15',
        spriteSheet: meta.sheet,
        spriteCell: meta.cell,
        bag: 1,
      };
      if (kind === 'weapon') {
        const wTypeStr = String(type).padStart(2, '0');
        const fullId = String(type * 1000 + typeId);
        newItem.weaponUrl = `/shaiya/item_${wTypeStr}_${fullId}_${fullId}.bin`;
        newItem.weaponClass = String(type);
        newItem.atkBonus = 15 + Math.round(meta.reqLevel * 2);
      } else if (kind === 'shield') {
        const fullId = String(type * 1000 + typeId);
        newItem.shieldUrl = `/shaiya/item_19_${fullId}_${fullId}.bin`;
        newItem.defBonus = 10 + meta.reqLevel;
      } else if (kind === 'armor') {
        newItem.armorTier = meta.reqLevel >= 40 ? '20' : meta.reqLevel >= 15 ? '10' : '1';
        newItem.defBonus = 12 + meta.reqLevel;
      }
      sfx.playPotion();
      setInventory((prev) => [...prev, newItem]);
      notifyGm(`[GM] Objeto creado: ${meta.name} (${type}:${typeId}) x${count}`, 'success');
      return;
    }
    if (verb === '/cmove' || verb === '/move' || verb === '/tele' || verb === '/teleport') {
      if (argTokens.length === 0) {
        sfx.playError();
        notifyGm(formatUiText(langRef.current, 'msg.cmdCmoveUsage'), 'error');
        return;
      }
      const mapNum = Number(argTokens[0]);
      if (Number.isInteger(mapNum) && mapNum >= 0) {
        const destX = argTokens[1] !== undefined ? Number(argTokens[1]) : undefined;
        const destZ = argTokens[2] !== undefined ? Number(argTokens[2]) : undefined;
        if (networkMode === 'online') {
          const sent =
            Number.isFinite(destX) && Number.isFinite(destZ)
              ? shaiyaClient.sendGmBMove(destX!, destZ!, mapNum)
              : shaiyaClient.sendGmCMove(mapNum);
          if (!sent) {
            sfx.playError();
            notifyGm('[GM] No se pudo enviar /cmove (sesión no sincronizada en el mapa).', 'error');
            return;
          }
          notifyGm(`[GM] Teletransportando a Mapa ${mapNum}...`, 'info');
          return;
        }
        handleTravelToMap(
          mapNum,
          Number.isFinite(destX) ? destX : undefined,
          Number.isFinite(destZ) ? destZ : undefined,
          `Map ${mapNum}`
        );
        return;
      }
      const targetPlayerName = argsRaw;
      if (networkMode === 'online') {
        const sent = shaiyaClient.sendGmCMoveByName(targetPlayerName);
        if (!sent) {
          sfx.playError();
          notifyGm('[GM] Uso: /cmove <mapId> [x z] o /cmove <personaje>', 'error');
          return;
        }
        notifyGm(`[GM] Moviendo hacia ${targetPlayerName}...`, 'info');
        return;
      }
      const peer =
        remotePlayers.find((rp) => rp.name.toLowerCase() === targetPlayerName.toLowerCase()) ??
        allOnlinePlayers.find((ap) => ap.name.toLowerCase() === targetPlayerName.toLowerCase());
      if (peer) {
        handleJoinPlayer(peer);
      } else {
        sfx.playError();
        notifyGm(formatUiText(langRef.current, 'msg.cmdCmoveUsage'), 'error');
      }
      return;
    }
    if (verb === '/bmove') {
      const bx = Number(argTokens[0]);
      const bz = Number(argTokens[1]);
      const bMap = argTokens[2] !== undefined ? Number(argTokens[2]) : undefined;
      if (!Number.isFinite(bx) || !Number.isFinite(bz)) {
        sfx.playError();
        notifyGm('[GM] Uso: /bmove <x> <z> [mapId]', 'error');
        return;
      }
      if (networkMode === 'online') {
        const sent = shaiyaClient.sendGmBMove(bx, bz, Number.isFinite(bMap) ? bMap : undefined);
        if (!sent) {
          sfx.playError();
          notifyGm('[GM] No se pudo enviar /bmove (sesión no sincronizada en el mapa).', 'error');
          return;
        }
        if (Number.isFinite(bMap) && bMap !== activeMapId) {
          notifyGm(`[GM] Solicitando /bmove a Mapa ${bMap} (${bx}, ${bz})...`, 'info');
        } else {
          bridgeRef.current?.teleportTo(bx, bz);
          notifyGm(`[GM] Teletransportado a X=${bx}, Z=${bz}.`, 'info');
        }
        return;
      }
      if (Number.isFinite(bMap) && bMap !== activeMapId) {
        handleTravelToMap(bMap!, bx, bz, `Map ${bMap}`);
      } else {
        bridgeRef.current?.teleportTo(bx, bz);
        notifyGm(`[GM] Teletransportado a X=${bx}, Z=${bz}.`, 'success');
      }
      return;
    }
    if (verb === '/xcure' || verb === '/cure' || verb === '/heal') {
      const targetName = argsRaw;
      if (networkMode === 'online') {
        const sent = shaiyaClient.sendGmCure(targetName || player.name);
        if (!sent) {
          sfx.playError();
          notifyGm('[GM] No se pudo enviar /xcure (sesión en mapa aún sincronizando).', 'error');
          return;
        }
      }
      if (!targetName || targetName.toLowerCase() === player.name.toLowerCase()) {
        setPlayerDead(false);
        setPlayer((p) => ({ ...p, hp: p.maxHp, mp: p.maxMp, sp: p.maxSp }));
        sfx.playHeal();
        bridgeRef.current?.spawnHealEffect(player.maxHp, 'gm_cure');
        if (playerDead) pvpClient.sendRespawn();
        pvpClient.sendHeal(player.maxHp);
        notifyGm('[GM] Curación total aplicada (HP/MP/SP al 100%).', 'success');
      } else {
        const peer = remotePlayers.find((rp) => rp.name.toLowerCase() === targetName.toLowerCase());
        if (peer) {
          pvpClient.sendAllyHeal(peer.id, peer.maxHp);
        }
        notifyGm(`[GM] Curación enviada a ${targetName}.`, 'success');
      }
      return;
    }
    if (verb === '/asummon' || verb === '/summon') {
      const targetName = argsRaw;
      if (!targetName) {
        sfx.playError();
        notifyGm('[GM] Uso: /asummon <nombre>', 'error');
        return;
      }
      if (networkMode === 'online') {
        const sent = shaiyaClient.sendGmSummon(targetName);
        if (!sent) {
          sfx.playError();
          notifyGm('[GM] No se pudo enviar /asummon (sesión en mapa aún sincronizando).', 'error');
          return;
        }
      } else if (pvpClient.isConnected()) {
        pvpClient.sendGmSummon(
          targetName,
          activeMapId,
          liveWorldPosRef.current.x,
          liveWorldPosRef.current.z
        );
      }
      notifyGm(`[GM] Invocando a ${targetName} a tu posición (M${activeMapId}).`, 'info');
      return;
    }
    if (verb === '/xcall') {
      const arg = (argTokens[0] || '').toLowerCase();
      const fIdx: 0 | 1 | null =
        arg === '1' || arg === '0' || arg === 'luz' || arg === 'light'
          ? 0
          : arg === '2' || arg === 'furia' || arg === 'fury'
            ? 1
            : null;
      if (fIdx === null) {
        sfx.playError();
        notifyGm('[GM] Uso: /xcall <1|2> (1=Luz, 2=Furia)', 'error');
        return;
      }
      if (networkMode === 'online') {
        const sent = shaiyaClient.sendGmXCall(fIdx);
        if (!sent) {
          sfx.playError();
          notifyGm('[GM] No se pudo enviar /xcall (sesión en mapa aún sincronizando).', 'error');
          return;
        }
      } else if (pvpClient.isConnected()) {
        pvpClient.sendGmFactionCall(
          fIdx === 0 ? 'luz' : 'furia',
          activeMapId,
          liveWorldPosRef.current.x,
          liveWorldPosRef.current.z
        );
      }
      notifyGm(
        `[GM] Llamado masivo a facción ${fIdx === 0 ? 'Alianza de la Luz' : 'Unión de la Furia'}.`,
        'info'
      );
      return;
    }
    if (verb === '/notice' || verb === '/gmnotice') {
      const isGlobal = verb === '/notice';
      const bodyRaw = argsRaw;
      let durationCode = 0;
      let msgBody = bodyRaw;
      if (isGlobal && bodyRaw) {
        const firstSpace = bodyRaw.indexOf(' ');
        if (firstSpace > 0 && /^\d+$/.test(bodyRaw.slice(0, firstSpace))) {
          durationCode = Number(bodyRaw.slice(0, firstSpace));
          msgBody = bodyRaw.slice(firstSpace + 1).trim();
        }
      }
      if (!msgBody) {
        sfx.playError();
        notifyGm('[GM] Uso: /notice <mensaje> o /gmnotice <mensaje>', 'error');
        return;
      }
      if (networkMode === 'online') {
        const sent = shaiyaClient.sendGmNotice(msgBody, isGlobal, durationCode);
        if (!sent) {
          sfx.playError();
          notifyGm('[GM] No se pudo enviar el anuncio (sesión en mapa aún sincronizando).', 'error');
          return;
        }
      } else if (pvpClient.isConnected()) {
        pvpClient.sendGmNotice(msgBody, isGlobal);
      }
      sfx.playSpellCast();
      notifyGm(`[${isGlobal ? 'ANUNCIO GM' : 'GM'}] ${msgBody}`, 'info');
      return;
    }
    if (verb === '/pvpon' || verb === '/pvpoff') {
      const enabled = verb === '/pvpon';
      if (networkMode === 'online') {
        const sent = shaiyaClient.sendGmPvpToggle(enabled);
        if (!sent) {
          sfx.playError();
          notifyGm('[GM] No se pudo enviar el cambio PvP (sesión en mapa aún sincronizando).', 'error');
          return;
        }
      }
      notifyGm(`[GM] Modo PvP ${enabled ? 'ACTIVADO' : 'DESACTIVADO'}.`, 'warn');
      return;
    }
    if (
      verb === '/watch' ||
      verb === '/cwatch' ||
      verb === '/kick' ||
      verb === '/xbancan' ||
      verb === '/akick' ||
      verb === '/abancan' ||
      verb === '/quiry'
    ) {
      const opKey = verb.slice(1) as
        | 'watch'
        | 'cwatch'
        | 'kick'
        | 'xbancan'
        | 'akick'
        | 'abancan'
        | 'quiry';
      const targetName = argsRaw;
      if (!targetName) {
        sfx.playError();
        notifyGm(`[GM] Uso: /${opKey} <personaje>`, 'error');
        return;
      }
      if (networkMode === 'online') {
        const sent = shaiyaClient.sendGmNamedCommand(opKey, targetName);
        if (!sent) {
          sfx.playError();
          notifyGm(`[GM] No se pudo enviar /${opKey} (sesión en mapa aún sincronizando).`, 'error');
          return;
        }
      } else if ((opKey === 'kick' || opKey === 'akick') && pvpClient.isConnected()) {
        pvpClient.sendGmKick(targetName);
      }
      notifyGm(`[GM] Comando /${opKey} ejecutado sobre ${targetName}.`, 'warn');
      return;
    }
    if (verb === '/xban' || verb === '/aban') {
      const kind = verb.slice(1) as 'xban' | 'aban';
      const dur = Number(argTokens[0]);
      const targetName = argTokens.slice(1).join(' ').trim();
      if (!Number.isFinite(dur) || !targetName) {
        sfx.playError();
        notifyGm(`[GM] Uso: /${kind} <dias> <personaje>`, 'error');
        return;
      }
      if (networkMode === 'online') {
        const sent = shaiyaClient.sendGmBan(kind, dur, targetName);
        if (!sent) {
          sfx.playError();
          notifyGm(`[GM] No se pudo enviar /${kind} (sesión en mapa aún sincronizando).`, 'error');
          return;
        }
      } else if (pvpClient.isConnected()) {
        pvpClient.sendGmKick(targetName);
      }
      notifyGm(`[GM] Sanción /${kind} (${dur}) aplicada a ${targetName}.`, 'warn');
      return;
    }
    if (verb === '/alianza' || verb === '/alliance' || verb === '/grupo' || verb === '/party') {
      const isAlliance = verb === '/alianza' || verb === '/alliance';
      const targetName = argsRaw;
      const targetPeer =
        remotePlayers.find((rp) => rp.name.toLowerCase() === targetName.toLowerCase()) ??
        allOnlinePlayers.find((ap) => ap.name.toLowerCase() === targetName.toLowerCase());
      if (!targetPeer && (!targetName || networkMode !== 'online')) {
        sfx.playError();
        notifyGm(
          L(
            `Jugador "${targetName || ''}" no encontrado en línea.`,
            `Player "${targetName || ''}" not found online.`,
            `Jucătorul "${targetName || ''}" nu este conectat.`
          ),
          'error'
        );
        return;
      }
      dispatchPartyInvite(
        targetPeer ? { id: targetPeer.id, name: targetPeer.name } : { id: `name-${targetName}`, name: targetName },
        isAlliance
      );
      return;
    }
    if (verb === '/w' || verb === '/whisper' || verb === '/susurro') {
      const spIdx = argsRaw.indexOf(' ');
      const targetName = spIdx > 0 ? argsRaw.slice(0, spIdx).trim() : '';
      const msgBody = spIdx > 0 ? argsRaw.slice(spIdx + 1).trim() : '';
      if (!targetName || !msgBody) {
        sfx.playError();
        notifyGm('Uso: /w <Jugador> <mensaje>', 'warn');
        return;
      }
      const targetPeer =
        remotePlayers.find((rp) => rp.name.toLowerCase() === targetName.toLowerCase()) ??
        allOnlinePlayers.find((ap) => ap.name.toLowerCase() === targetName.toLowerCase());
      dispatchWhisper(
        targetPeer ? { id: targetPeer.id, name: targetPeer.name } : { name: targetName },
        msgBody
      );
      return;
    }
    if (verb === '/r' || verb === '/reply') {
      if (!argsRaw) {
        sfx.playError();
        notifyGm('Uso: /r <mensaje>', 'warn');
        return;
      }
      const replyTarget = selectedRemotePlayer
        ? { id: selectedRemotePlayer.id, name: selectedRemotePlayer.name }
        : lastWhisperTarget;
      if (!replyTarget) {
        sfx.playError();
        notifyGm('No hay jugador seleccionado ni susurro reciente para responder.', 'warn');
        return;
      }
      dispatchWhisper(replyTarget, argsRaw);
      return;
    }
    if (verb === '/u' || verb === '/z') {
      const isUnion = verb === '/u';
      if (!argsRaw) return;
      if (networkMode === 'online') {
        shaiyaClient.sendChat(isUnion ? 'alianza' : 'zona', argsRaw);
      }
      appendChat(isUnion ? 'grupo' : 'sistema', argsRaw, isUnion ? '#c4b5fd' : '#fde047', player.name);
      return;
    }

    if (channel === 'susurro') {
      let whisperTarget: { id?: string; name: string } | null = null;
      let whisperText = rawTrim;
      if (rawTrim.startsWith('@')) {
        const sp = rawTrim.indexOf(' ');
        const tName = (sp > 1 ? rawTrim.slice(1, sp) : '').trim();
        const tBody = (sp > 1 ? rawTrim.slice(sp + 1) : '').trim();
        if (!tName || !tBody) {
          sfx.playError();
          notifyGm('Uso en Susurro: @Nombre mensaje (o /w Nombre mensaje)', 'warn');
          return;
        }
        const matched =
          remotePlayers.find((rp) => rp.name.toLowerCase() === tName.toLowerCase()) ??
          allOnlinePlayers.find((ap) => ap.name.toLowerCase() === tName.toLowerCase());
        whisperTarget = matched ? { id: matched.id, name: matched.name } : { name: tName };
        whisperText = tBody;
      } else if (selectedRemotePlayer) {
        whisperTarget = { id: selectedRemotePlayer.id, name: selectedRemotePlayer.name };
      } else if (lastWhisperTarget) {
        whisperTarget = lastWhisperTarget;
      } else if (firstWsIdx > 0) {
        const firstToken = rawTrim.slice(0, firstWsIdx).toLowerCase();
        const matched =
          remotePlayers.find((rp) => rp.name.toLowerCase() === firstToken) ??
          allOnlinePlayers.find((ap) => ap.name.toLowerCase() === firstToken);
        if (matched) {
          whisperTarget = { id: matched.id, name: matched.name };
          whisperText = rawTrim.slice(firstWsIdx + 1).trim();
        }
      }
      if (!whisperTarget || !whisperText) {
        sfx.playError();
        notifyGm(
          L(
            'Para susurrar, selecciona un jugador, usa @Nombre mensaje o /w Nombre mensaje.',
            'To whisper, select a player, use @Name message or /w Name message.',
            'Pentru șoaptă, selectează un jucător sau folosește @Nume mesaj.'
          ),
          'warn'
        );
        return;
      }
      dispatchWhisper(whisperTarget, whisperText);
      return;
    }

    if (rawTrim.startsWith('/') && !cmd.startsWith('//')) {
      sfx.playError();
      notifyGm(`Comando no reconocido: ${verb}. Usa /gm para ver comandos GM.`, 'warn');
      return;
    }

    const colorMap: Record<Exclude<ChatChannel, 'todo'>, string> = {
      normal: '#f8fafc',
      grupo: '#6ee7b7',
      gremio: '#93c5fd',
      susurro: '#f472b6',
    };
    if (networkMode === 'online') {
      shaiyaClient.sendChat(
        channel === 'grupo' && partyState?.isAlliance ? 'alianza' : channel,
        text
      );
    }
    if (channel === 'grupo') {
      if (partyState && pvpClient.isConnected()) {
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

  const handlePickupDrop = useCallback(
    (drop: GroundDropEntity) => {
      sfx.playPickup();
      setGroundDrops((prev) => prev.filter((d) => d.id !== drop.id));
      if (networkModeRef.current === 'online' && drop.serverObjectId) {
        shaiyaClient.sendPickupDrop(drop.serverObjectId);
        return;
      }
      if (drop.isGold) {
        const goldAmt = Math.max(10, drop.goldAmount ?? 120);
        awardPlayerExpAndGold(0, goldAmt);
        appendChat(
          'sistema',
          L(
            `Recogiste ${goldAmt.toLocaleString()} Oro.`,
            `Picked up ${goldAmt.toLocaleString()} Gold.`,
            `Ai ridicat ${goldAmt.toLocaleString()} Aur.`
          ),
          '#facc15'
        );
        return;
      }
      const meta = resolveShaiyaItemMeta(drop.type, drop.typeId);
      const kind = resolveItemKindFromType(drop.type, meta.effect, meta.name);
      const isStackable =
        kind === 'potion_hp' ||
        kind === 'potion_mp' ||
        kind === 'potion_sp' ||
        kind === 'consumable' ||
        kind === 'rune' ||
        kind === 'lapis' ||
        kind === 'lapisia' ||
        kind === 'hammer';
      setInventory((prev) => {
        if (isStackable) {
          const existingIdx = prev.findIndex(
            (i) => i.itemType === drop.type && i.itemTypeId === drop.typeId
          );
          if (existingIdx >= 0) {
            return prev.map((i, idx) =>
              idx === existingIdx ? { ...i, qty: i.qty + Math.max(1, drop.qty) } : i
            );
          }
        }
        const newItem: InventoryItem = {
          id: `drop-${drop.type}-${drop.typeId}-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          name: meta.name || drop.name,
          qty: Math.max(1, drop.qty),
          itemType: drop.type,
          itemTypeId: drop.typeId,
          reqLevel: meta.reqLevel,
          effect: meta.effect,
          kind,
          description: `${meta.name || drop.name}${meta.reqLevel > 1 ? ` · Nv.${meta.reqLevel}` : ''}`,
          accent:
            drop.rarity === 'boss'
              ? '#f59e0b'
              : drop.rarity === 'rare'
                ? '#38bdf8'
                : '#e2e8f0',
          spriteSheet: meta.sheet,
          spriteCell: meta.cell,
          bag: 1,
          sellPrice: meta.buy > 0 ? Math.max(40, Math.floor(meta.buy / 2)) : 120,
          atkBonus: kind === 'weapon' ? 12 + meta.reqLevel * 2 : undefined,
          defBonus:
            kind === 'armor' || kind === 'shield' || kind === 'helmet'
              ? 8 + meta.reqLevel
              : undefined,
          weaponUrl:
            kind === 'weapon'
              ? `/shaiya/item_${String(drop.type).padStart(2, '0')}_${drop.type * 1000 + drop.typeId}_${drop.type * 1000 + drop.typeId}.bin`
              : undefined,
          weaponClass: kind === 'weapon' ? String(drop.type).padStart(2, '0') : undefined,
          shieldUrl:
            kind === 'shield'
              ? `/shaiya/item_19_${drop.type * 1000 + drop.typeId}_${drop.type * 1000 + drop.typeId}.bin`
              : undefined,
          armorTier:
            kind === 'armor'
              ? meta.reqLevel >= 40
                ? '20'
                : meta.reqLevel >= 15
                  ? '10'
                  : '1'
              : undefined,
        };
        return [...prev, newItem];
      });
      const locName = translateItemName(meta.name || drop.name, langRef.current);
      appendChat(
        'sistema',
        formatUiText(langRef.current, 'msg.itemGain', {
          name: locName,
          qty: drop.qty > 1 ? ` x${drop.qty}` : '',
        }),
        drop.rarity === 'boss' ? '#fbbf24' : drop.rarity === 'rare' ? '#60a5fa' : '#86efac'
      );
    },
    [L, appendChat, awardPlayerExpAndGold]
  );

  const handleCombatEvent = useCallback(
    (ev: {
      type: 'hit' | 'kill' | 'miss' | 'no_target' | 'hurt';
      mobId?: number;
      mobName?: string;
      mobLevel?: number;
      modelName?: string;
      mobX?: number;
      mobZ?: number;
      isBoss?: boolean;
      isDungeon?: boolean;
      damage?: number;
      expGain?: number;
      goldGain?: number;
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
          const nextHp = Math.max(
            0,
            p.hp - Math.max(1, (ev.damage ?? 6) - Math.floor(derivedMaxRef.current.def * 0.25))
          );
          if (nextHp <= 0) {
            setPlayerDead(true);
            setLiveAppearance((ap) => (ap.mounted ? { ...ap, mounted: false } : ap));
            sfx.playPlayerDeath(livePrefixRef.current);
            appendChat('sistema', formatUiText(langRef.current, 'msg.diedCombat'), '#f87171');
            return { ...p, hp: 0, death: p.death + 1 };
          }
          sfx.playPlayerHurt(livePrefixRef.current);
          return { ...p, hp: nextHp };
        });
      } else if (ev.type === 'kill') {
        const expGain = ev.expGain ?? 420;
        const goldGain = ev.goldGain ?? Math.max(12, Math.round(expGain * 0.14));
        if (partyMemberCountRef.current > 1) {
          pvpClient.sendPartyKillShare(locMob || ev.mobName || 'Monstruo', expGain);
        }
        setBlessingPoints((bp) => ({
          ...bp,
          [playerFaction]: bp[playerFaction] + Math.max(15, Math.round(expGain * 0.08)),
        }));
        appendChat(
          'sistema',
          formatUiText(langRef.current, 'msg.killedMob', {
            mob: locMob,
            exp: expGain.toLocaleString(),
            gold: goldGain.toLocaleString(),
          }),
          ev.isBoss ? '#fbbf24' : '#4ade80'
        );
        if (ev.isBoss) {
          sfx.playSystemNotice();
          const bossMsg = L(
            `★ ¡Jefe derrotado: ${locMob || ev.mobName}! Revisa el botín especial en el suelo.`,
            `★ Boss defeated: ${locMob || ev.mobName}! Check special loot on the ground.`,
            `★ Șef învins: ${locMob || ev.mobName}! Verifică prada de pe sol.`
          );
          appendChat('sistema', bossMsg, '#fbbf24');
          showHudToast(bossMsg, 'success', 4200);
        }

        const recentlyGotServerDrop =
          networkModeRef.current === 'online' && Date.now() - lastServerDropAtRef.current < 1600;
        if (!recentlyGotServerDrop && ev.mobX !== undefined && ev.mobZ !== undefined) {
          const rolled = rollDropsForMob({
            mobId: ev.mobId ?? 0,
            name: ev.mobName ?? 'Monstruo',
            level: ev.mobLevel ?? playerRef.current.level,
            isBoss: Boolean(ev.isBoss),
            isDungeon: Boolean(ev.isDungeon),
          });
          if (rolled.length > 0) {
            const nowTs = Date.now();
            const mapNow = activeMapIdRef.current;
            const spawnedDrops: GroundDropEntity[] = rolled.map((rd, idx) => {
              const ang = (idx / Math.max(1, rolled.length)) * Math.PI * 2 + Math.random() * 0.6;
              const rad = idx === 0 ? 0.35 : 0.6 + Math.random() * 0.55;
              return {
                id: `loc-drop-${nowTs}-${idx}-${Math.floor(Math.random() * 9999)}`,
                mapId: mapNow,
                x: ev.mobX! + Math.cos(ang) * rad,
                y: 0,
                z: ev.mobZ! + Math.sin(ang) * rad,
                isGold: rd.isGold,
                goldAmount: rd.goldAmount,
                type: rd.type,
                typeId: rd.typeId,
                qty: rd.qty,
                name: rd.name,
                rarity: rd.rarity,
                createdAt: nowTs,
                sourceMobName: ev.mobName,
              };
            });
            setGroundDrops((prev) => {
              const valid = prev.filter((d) => d.mapId === mapNow && nowTs - d.createdAt < 110_000);
              return [...valid.slice(-36), ...spawnedDrops];
            });
            const hasBoss = rolled.some((r) => r.rarity === 'boss');
            const hasRare = rolled.some((r) => r.rarity === 'rare');
            const goldOnly = rolled.every((r) => r.isGold);
            sfx.playItemDrop(hasBoss ? 'boss' : hasRare ? 'rare' : 'normal', goldOnly);
          }
        }
        const preview = applyLevelProgression(playerRef.current, expGain, goldGain, 1);
        setPlayer((p) => applyLevelProgression(p, expGain, goldGain, 1).next);
        if (preview.levelsGained > 0) {
          sfx.playLevelUp();
          bridgeRef.current?.spawnBuffEffect(
            `Lv. ${preview.next.level}`,
            '#facc15',
            'level_up'
          );
          appendChat(
            'sistema',
            L(
              `★ ¡Has subido al Nivel ${preview.next.level}! (+${preview.levelsGained * 7} pts de estado, +${preview.levelsGained * 3} pts de habilidad)`,
              `★ Level Up! Reached Level ${preview.next.level}! (+${preview.levelsGained * 7} stat pts, +${preview.levelsGained * 3} skill pts)`,
              `★ Nivel nou ${preview.next.level}! (+${preview.levelsGained * 7} pct statut, +${preview.levelsGained * 3} pct abilități)`
            ),
            '#facc15'
          );
        }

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
    [L, appendChat, playerFaction, showHudToast]
  );

  const hpPotQty = inventory.reduce(
    (sum, i) => (i.id === 'inv_hp_pot' || i.kind === 'potion_hp' ? sum + Math.max(0, i.qty) : sum),
    0
  );
  const mpPotQty = inventory.reduce(
    (sum, i) => (i.id === 'inv_mp_pot' || i.kind === 'potion_mp' ? sum + Math.max(0, i.qty) : sum),
    0
  );
  const spPotQty = inventory.reduce(
    (sum, i) => (i.id === 'inv_sp_pot' || i.kind === 'potion_sp' ? sum + Math.max(0, i.qty) : sum),
    0
  );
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
    selectedRemotePlayer &&
      partyState?.members.some(
        (m) =>
          m.id === selectedRemotePlayer.id ||
          m.name.toLowerCase() === selectedRemotePlayer.name.toLowerCase()
      )
  );
  const selectedRemoteCanAttack = Boolean(
    selectedRemotePlayer &&
      !selectedRemotePlayer.dead &&
      ((!selectedRemoteInMyParty &&
        (selectedRemotePlayer.faction !== playerFaction || isFreePvpArenaMap(activeMapId))) ||
        (activeDuelOpponentId === selectedRemotePlayer.id && activeDuel?.status === 'active'))
  );
  const selectedRemoteCanHeal = Boolean(
    selectedRemotePlayer &&
      !selectedRemotePlayer.dead &&
      activeDuelOpponentId !== selectedRemotePlayer.id &&
      (selectedRemotePlayer.faction === playerFaction || selectedRemoteInMyParty)
  );

  return (
    <div className={`relative w-full h-full overflow-hidden bg-[#0e0c09] ${screenOrientation === 'portrait' && !isNativePlatform ? 'max-w-[480px] mx-auto border-x border-[#554020] shadow-2xl' : ''}`}>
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
        playerName={player.name}
        playerLevel={player.level}
        playerHp={player.hp}
        playerMaxHp={player.maxHp}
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
        onPlayerMove={(x, y, z, yaw, anim, force) => {
          liveWorldPosRef.current = { x, y, z, yaw, mapId: activeMapId };
          if (liveAppearance.petId && groundDropsRef.current.length > 0) {
            const nearDrop = groundDropsRef.current.find((d) => Math.hypot(d.x - x, d.z - z) < 6.5);
            if (nearDrop) {
              handlePickupDrop(nearDrop);
            }
          }
          if (networkMode === 'online') {
            shaiyaClient.sendMove(x, y, z, yaw, activeMapId, anim === 'IDLE' ? 0 : 1);
          }
          pvpClient.sendMove(
            activeMapId,
            x,
            y,
            z,
            yaw,
            anim ?? 'IDLE',
            Boolean(liveAppearance.mounted),
            Boolean(force)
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
          const targetObj = remotePlayers.find((rp) => rp.id === targetId);
          if (networkMode === 'online') {
            const charNumId = resolveServerCharNumId({ id: targetId, name: targetObj?.name });
            if (charNumId > 0) {
              const skIdx = skills.findIndex((s) => s.id === req.skillId);
              const sk = skIdx >= 0 ? skills[skIdx] : undefined;
              shaiyaClient.sendAttackOrSkill(
                req.skillId,
                charNumId,
                hotbarSlots[0] === req.skillId,
                sk?.sqlSkillId,
                'player',
                skIdx >= 0 ? skIdx : undefined
              );
            }
          }
          const wsPeer = findWsPeerForTarget({ id: targetId, name: targetObj?.name });
          if (wsPeer && pvpClient.isConnected()) {
            pvpClient.sendPvpAttack({
              targetId: wsPeer.id,
              skillId: req.skillId,
              skillName: req.skillName ?? L('Ataque', 'Attack', 'Atac'),
              style: req.attackStyle,
              rawDamage: req.damage,
            });
          }
        }}
        onCombatEvent={handleCombatEvent}
        groundDrops={groundDrops}
        onPickupDrop={handlePickupDrop}
        onProjectedDrops={setDropTags}
        bridgeRef={bridgeRef}
      />

      {/* Overhead Projected Mob, NPC & Portal NameTags */}
      {started && (
        <div className="pointer-events-none fixed inset-0 z-10 overflow-hidden">
          {mobTags.map((tag) => {
            if (!tag.visible) return null;
            const color = tag.hitRecently
              ? '#fca5a5'
              : tag.isBoss
                ? '#fbbf24'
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
                  className={`${tag.isBoss ? 'text-[10.5px] font-bold px-1.5 py-0.5 rounded bg-black/65 border border-[#f59e0b]/75' : 'text-[9.5px] font-medium'} leading-none drop-shadow-[0_1px_2px_rgba(0,0,0,1)] whitespace-nowrap`}
                >
                  {tag.isBoss
                    ? `♛ [JEFE] ${translateMobName(tag.name, lang)} ${t('common.levelShort')}${tag.level}`
                    : tag.passive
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

          {dropTags.map((dt) => {
            if (!dt.visible) return null;
            const dropObj = groundDrops.find((d) => d.id === dt.id);
            if (!dropObj) return null;
            const borderCls = dt.isGold
              ? 'text-[#fde047] bg-black/75 border-[#eab308]/80'
              : dt.rarity === 'boss'
                ? 'text-[#fbbf24] bg-[#451a03]/85 border-[#f59e0b]'
                : dt.rarity === 'rare'
                  ? 'text-[#7dd3fc] bg-[#082f49]/85 border-[#38bdf8]/80'
                  : 'text-[#f8fafc] bg-black/70 border-[#94a3b8]/60';
            return (
              <button
                key={`drop-${dt.id}`}
                type="button"
                onClick={() => handlePickupDrop(dropObj)}
                style={{
                  transform: `translate3d(${dt.screenX}px, ${dt.screenY}px, 0) translate(-50%, -100%)`,
                }}
                className={`pointer-events-auto cursor-pointer absolute top-0 left-0 px-1.5 py-0.5 rounded border text-[9px] leading-tight font-semibold shadow whitespace-nowrap hover:brightness-125 ${borderCls}`}
              >
                {dt.isGold
                  ? `🪙 ${(dt.goldAmount ?? 0).toLocaleString()} Oro`
                  : `✦ ${translateItemName(dt.name, lang)}${(dt.qty ?? 1) > 1 ? ` x${dt.qty}` : ''}`}
              </button>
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
            const isGm = rt.name.toLowerCase().startsWith('[gm]') || rt.name.toLowerCase().includes('admin');
            const nameCol = isGm
              ? '#ffd700'
              : rt.isMe
                ? '#ffffff'
                : rt.inDuelWithMe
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
                  if (rt.isMe) return;
                  sfx.playUiClick();
                  setSelectedMobId(null);
                  setSelectedRemotePlayerId(rt.id);
                }}
                style={{
                  transform: `translate3d(${rt.screenX}px, ${rt.screenY}px, 0) translate(-50%, -100%)`,
                }}
                className={`pointer-events-auto absolute top-0 left-0 flex flex-col items-center origin-bottom ${rt.isMe ? 'cursor-default' : 'cursor-pointer'}`}
              >
                <span
                  style={{ color: nameCol }}
                  className="text-[10px] leading-none font-bold drop-shadow-[0_1px_2px_rgba(0,0,0,1)] whitespace-nowrap flex items-center gap-1 justify-center"
                >
                  {(() => {
                    const rankInfo = getPvpRankInfo(rt.isMe ? player.kill : (rt.kill ?? 0), rt.isMe ? player.death : (rt.death ?? 0));
                    return rankInfo.badgeUrl ? (
                      <span className="inline-flex items-center shrink-0" title={`Rango PvP: ${rankInfo.title}`}>
                        <img
                          src={rankInfo.badgeUrl}
                          alt={rankInfo.title}
                          className="h-3 w-auto object-contain inline-block align-middle drop-shadow"
                        />
                      </span>
                    ) : null;
                  })()}
                  <img
                    src={rt.faction === 'luz' ? '/shaiya/faction_luz.png' : '/shaiya/faction_furia.png'}
                    alt={rt.faction === 'luz' ? L('Luz', 'Light', 'Lumină') : L('Furia', 'Fury', 'Furie')}
                    title={rt.faction === 'luz' ? L('Alianza de la Luz', 'Alliance of Light', 'Alianța Luminii') : L('Unión de la Furia', 'Union of Fury', 'Uniunea Furiei')}
                    className="w-3.5 h-3.5 object-contain shrink-0 drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]"
                  />
                  {rt.isMe ? '' : (rt.inMyParty ? `[${t('world.playersGroupBtn')}] ` : '')}
                  {rt.isMe ? player.name : rt.name}
                </span>
                {(rt.isMe || rt.selected || rt.inDuelWithMe || rt.inMyParty || rt.isEnemyFaction) && (
                  <div className="w-14 h-1.5 bg-black/85 border border-[#7c653b] mt-0.5 overflow-hidden">
                    <div
                      className={`h-full ${
                        rt.isMe
                          ? 'bg-[#3b82f6]'
                          : rt.inDuelWithMe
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
                {rt.selected && !rt.isMe && (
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
          externalError={startupExternalError}
          onLoginSubmit={async (username, password, _remember, endpoint: ShaiyaEndpointConfig) => {
            setStartupExternalError(null);
            onlineSessionActiveRef.current = true;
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
            setStartupExternalError(null);
            onlineSessionActiveRef.current = false;
            void shaiyaClient.disconnect();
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
            setStartupExternalError(null);
            if (networkModeRef.current === 'online') {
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
          onCreateCharacter={async (
            name,
            option: RaceClassOption,
            prefixOverride?: CharacterPrefix,
            sexOverride?: 0 | 1
          ) => {
            const usedSlots = new Set(
              characters
                .map((c) => c.slot)
                .filter((s): s is number => typeof s === 'number' && s >= 0 && s <= 4)
            );
            let freeSlot = 0;
            while (usedSlots.has(freeSlot) && freeSlot < 5) freeSlot++;
            if (freeSlot >= 5) freeSlot = characters.length % 5;

            if (networkModeRef.current === 'online') {
              const serverCreated = await shaiyaClient.createCharacter(
                freeSlot,
                name,
                option,
                prefixOverride,
                sexOverride
              );
              setCharacters((prev) => {
                const exists = prev.some((c) => c.id === serverCreated.id);
                return exists
                  ? prev.map((c) => (c.id === serverCreated.id ? serverCreated : c))
                  : [...prev, serverCreated];
              });
              setSelectedCharacterId(serverCreated.id);
              return;
            }

            const createdSex: 0 | 1 = sexOverride ?? option.nativeSex;
            const createdPrefix = resolvePrefixForOption(option, createdSex);
            const created: SavedCharacter = {
              id: `char-${Date.now()}`,
              slot: freeSlot,
              name,
              faction: option.faction,
              raceLabel: resolveRaceLabelForSex(option.family, createdSex),
              className: option.className,
              mode: 'MAXIMO',
              level: 1,
              sex: createdSex,
              prefix: createdPrefix,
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
            if (networkModeRef.current === 'online') {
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
            onlineSessionActiveRef.current = false;
            void shaiyaClient.disconnect();
            networkModeRef.current = 'local';
            setNetworkMode('local');
            setStartupExternalError(null);
            setStage('login');
          }}
          onEnterWorld={async () => {
            setStartupExternalError(null);
            if (activeSavedChar) {
              // Apply base class visuals/skills BEFORE enterWorld so 0x0105/0x0106/0x0521/0x0526 from ps_game
              // are never overwritten afterward.
              applyCharacterToPlayer(activeSavedChar);
              const isOnlineSession = networkModeRef.current === 'online' || shaiyaClient.hasActiveSession;
              if (isOnlineSession) {
                if (!activeSavedChar.serverCharId) {
                  throw new Error(
                    L(
                      'El personaje seleccionado no pertenece al servidor. Inicia sesión nuevamente.',
                      'Selected character does not belong to the server. Please log in again.',
                      'Personajul selectat nu aparține serverului. Autentifică-te din nou.'
                    )
                  );
                }
                await shaiyaClient.enterWorld(activeSavedChar.id, activeSavedChar.serverCharId);
                onlineSessionActiveRef.current = true;
                networkModeRef.current = 'online';
                setNetworkMode('online');
              }
              const startMapId =
                activeSavedChar.mapId && activeSavedChar.mapId > 0
                  ? activeSavedChar.mapId
                  : activeSavedChar.faction === 'furia'
                    ? 2
                    : 1;
              const startMapCfg = getMapConfig(startMapId);
              const pendingSpawn = pendingServerSpawnRef.current;
              pendingServerSpawnRef.current = null;
              const startX =
                pendingSpawn && Number.isFinite(pendingSpawn.x) ? pendingSpawn.x : startMapCfg.spawnX;
              const startZ =
                pendingSpawn && Number.isFinite(pendingSpawn.z) ? pendingSpawn.z : startMapCfg.spawnZ;
              const startY =
                pendingSpawn && Number.isFinite(pendingSpawn.y) ? pendingSpawn.y : 0;
              liveWorldPosRef.current = {
                x: startX,
                y: startY,
                z: startZ,
                yaw: 0.4,
                mapId: startMapCfg.id,
              };
              setActiveMapId(startMapCfg.id);
              setArrivalTrigger((prev) => ({
                x: startX,
                z: startZ,
                seq: (prev?.seq ?? 0) + 1,
              }));

              const srvLabel = isOnlineSession
                ? `Shaiya ${shaiyaClient.getEndpoint().host}`
                : 'Shaiya JeClan (Local)';
              setPlayer((p) => ({ ...p, server: srvLabel }));
              setChatMessages([
                {
                  id: `welcome-${Date.now()}`,
                  channel: 'sistema',
                  text: isOnlineSession
                    ? `[${shaiyaClient.getEndpoint().host}] ${formatUiText(langRef.current, 'msg.welcomeWorld', {
                        map: translateMapName(startMapCfg.name, langRef.current),
                        name: activeSavedChar.name,
                      })}`
                    : `[Shaiya JeClan] ${formatUiText(langRef.current, 'msg.welcomeWorld', {
                        map: translateMapName(startMapCfg.name, langRef.current),
                        name: activeSavedChar.name,
                      })}`,
                  color: '#d9d9d9',
                  timestamp: '16:25',
                },
                ...INITIAL_CHAT.slice(1),
              ]);
            }
            const audioStartCfg = getMapConfig(liveWorldPosRef.current.mapId);
            sfx.startWorldAudio(
              audioStartCfg.id,
              audioStartCfg.bgm,
              audioStartCfg.faction,
              liveWorldPosRef.current.x,
              liveWorldPosRef.current.z,
              audioStartCfg.kind
            );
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
                  player={displayPlayer}
                  prefix={liveAppearance.prefix}
                  onClickPortrait={() => toggleWindow('status')}
                />

                {/* Active Brebajes & Buffs Strip */}
                {activeBuffs.length > 0 && (
                  <div className="pointer-events-auto flex flex-wrap gap-1 max-w-[235px]">
                    {activeBuffs.slice(0, 8).map((buff) => {
                      const remSec = Math.max(0, Math.ceil((buff.expiresAt - Date.now()) / 1000));
                      const label =
                        remSec >= 60 ? `${Math.ceil(remSec / 60)}m` : `${remSec}s`;
                      return (
                        <div
                          key={buff.id}
                          title={buff.name}
                          className="flex items-center gap-1 rounded bg-[#13110c]/92 border px-1.5 py-0.5 text-[9.5px] font-semibold shadow"
                          style={{ borderColor: buff.accent, color: '#f3f4f6' }}
                        >
                          <span
                            className="inline-block h-1.5 w-1.5 rounded-full shrink-0"
                            style={{ backgroundColor: buff.accent }}
                          />
                          <span className="truncate max-w-[82px]">{buff.name}</span>
                          <span className="text-[8.5px] font-mono text-[#fde68a]">{label}</span>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Party / Alliance Member HUD */}
                {partyState && partyState.members.length > 1 && (
                  <div
                    className={`pointer-events-auto w-[190px] sm:w-[235px] rounded bg-[#13110c]/92 border p-1.5 shadow-lg space-y-1 ${
                      partyState.isAlliance ? 'border-[#8b5cf6]' : 'border-[#3d7a4f]'
                    }`}
                  >
                    <div
                      className={`flex items-center justify-between gap-1 border-b pb-0.5 ${
                        partyState.isAlliance ? 'border-[#4c1d95]' : 'border-[#2c4a35]'
                      }`}
                    >
                      <span
                        className={`text-[9.5px] font-bold tracking-wide uppercase truncate ${
                          partyState.isAlliance ? 'text-[#ddd6fe]' : 'text-[#6ee7b7]'
                        }`}
                      >
                        {partyState.isAlliance
                          ? t('world.allianceTitle', { count: partyState.members.length })
                          : t('world.partyTitle', { count: partyState.members.length })}
                      </span>
                      <div className="flex items-center gap-1 shrink-0">
                        {isMyHudId(partyState.leaderId) && (
                          <button
                            type="button"
                            onClick={() => {
                              sfx.playUiClick();
                              if (pvpClient.isConnected()) {
                                pvpClient.sendPartyPromoteAlliance(!partyState.isAlliance);
                              }
                              setPartyState((prev) =>
                                prev
                                  ? {
                                      ...prev,
                                      isAlliance: !prev.isAlliance,
                                      maxMembers: !prev.isAlliance ? 30 : 7,
                                    }
                                  : null
                              );
                            }}
                            className={`text-[8.5px] px-1.5 py-0.5 rounded border ${
                              partyState.isAlliance
                                ? 'bg-[#173022] border-[#3d7a4f] text-[#a7f3d0]'
                                : 'bg-[#2e1065] border-[#8b5cf6] text-[#ddd6fe]'
                            }`}
                          >
                            {partyState.isAlliance
                              ? t('world.demotePartyBtn')
                              : t('world.promoteAllianceBtn')}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            sfx.playUiClick();
                            if (networkMode === 'online') {
                              shaiyaClient.sendPartyLeave();
                            } else {
                              pvpClient.sendPartyLeave();
                            }
                            setPartyState(null);
                          }}
                          className="text-[9px] px-1.5 py-0.5 rounded bg-[#3b1515] border border-[#7f1d1d] text-[#fecaca] hover:bg-[#521b1b]"
                          title={L('Salir del grupo', 'Leave party', 'Părăsește grupul')}
                        >
                          {t('world.partyLeaveBtn')}
                        </button>
                      </div>
                    </div>
                    <div className="space-y-1 max-h-[168px] overflow-y-auto">
                      {partyState.members
                        .filter((m) => !isMyHudId(m.id))
                        .map((m) => {
                          const hpPct = Math.max(0, Math.min(100, (m.hp / Math.max(1, m.maxHp)) * 100));
                          const isLeader = partyState.leaderId === m.id;
                          const amLeader = isMyHudId(partyState.leaderId);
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
                                    handleJoinPlayer(m);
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
                                    {m.level > 0 ? `${t('common.levelShort')}${m.level} ` : ''}
                                    {sameMap ? '' : `· M${m.mapId}`}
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
                              <button
                                type="button"
                                onClick={() => handleJoinPlayer(m)}
                                title={t('world.playersJoinBtn')}
                                className="text-[8.5px] px-1 py-0.5 rounded bg-[#172554] border border-[#3b82f6] text-[#bfdbfe] hover:bg-[#1e3a8a] shrink-0"
                              >
                                {t('world.playersJoinBtn')}
                              </button>
                              {amLeader && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    sfx.playUiClick();
                                    const wsPeer = findWsPeerForTarget(m);
                                    if (wsPeer) pvpClient.sendPartyKick(wsPeer.id);
                                    setPartyState((prev) => {
                                      if (!prev) return null;
                                      const next = prev.members.filter((x) => x.id !== m.id);
                                      return next.length > 1 ? { ...prev, members: next } : null;
                                    });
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
                <div className="flex items-center justify-center gap-2">
                  <GoddessBlessingBar
                    luzPoints={blessingPoints.luz}
                    furiaPoints={blessingPoints.furia}
                    playerFaction={playerFaction}
                  />
                  <ServerStatusButton />
                </div>
                {hotbarLayout.x === null && hotbarLayout.y === null && (
                  <SkillHotbar
                    skills={skills}
                    slotSkillIds={hotbarSlots}
                    barPage={barPage}
                    collapsed={barCollapsed}
                    cooldowns={cooldowns}
                    playerMp={displayPlayer.mp}
                    playerSp={displayPlayer.sp}
                    layout={hotbarLayout}
                    onChangeLayout={setHotbarLayout}
                    onTogglePage={() => setBarPage((p) => (p === 1 ? 2 : 1))}
                    onToggleCollapse={() => setBarCollapsed((c) => !c)}
                    onTriggerSkill={triggerSkill}
                    onClearSlot={handleClearHotbarSlot}
                  />
                )}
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
                    className={`flex items-center gap-1 text-[9.5px] lg:text-[10px] px-1.5 lg:px-2 py-0.5 lg:py-1 rounded border whitespace-nowrap ${
                      playersPanelOpen
                        ? 'bg-[#1c3525]/95 border-[#4ade80] text-[#bbf7d0]'
                        : 'bg-[#1a1813]/85 border-[#7c653b] text-[#f3ead3] hover:border-[#f4c553]'
                    }`}
                    title={t('minimap.nearbyPlayersTitle')}
                  >
                    <span
                      className={`inline-block w-1.5 h-1.5 rounded-full ${
                        pvpWsConnected ? 'bg-[#4ade80]' : 'bg-[#f59e0b]'
                      }`}
                    />
                    {t('world.playersTitle', { count: Math.max(remotePlayers.length, allOnlinePlayers.length) })}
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
                  {networkMode === 'local' &&
                    (activeMapId === 1 ? (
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
                    ))}
                </div>

                {/* Auto-Attack Toggle & Sequence Config (below Minimap, above Mount) */}
                <div className="pointer-events-auto flex items-center justify-end mt-0.5">
                  <AutoCombatToggleControl
                    active={autoCombatActive}
                    statusLabel={autoCombatStatus}
                    skillCount={autoCombatConfig.attackSkillIds.length}
                    healCount={autoCombatConfig.healSkillIds.length}
                    disabled={playerDead}
                    onToggle={toggleAutoCombat}
                    onOpenConfig={() => {
                      sfx.playUiClick();
                      setAutoCombatConfigOpen(true);
                    }}
                  />
                </div>

                {/* Nearby & Cross-Map Server Players Drawer */}
                {playersPanelOpen && (() => {
                  const otherMapPlayers = allOnlinePlayers.filter((p) => p.mapId !== activeMapId);
                  const arenaPvpHere = isFreePvpArenaMap(activeMapId);
                  return (
                    <div className="pointer-events-auto shaiya-panel w-[min(296px,90vw)] rounded p-2 border border-[#8e6f38] bg-[#14110d]/95 shadow-2xl space-y-1.5 z-30">
                      <div className="flex items-center justify-between border-b border-[#4c3e25] pb-1">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span
                            className={`inline-block w-2 h-2 rounded-full shrink-0 ${
                              pvpWsConnected ? 'bg-[#4ade80]' : 'bg-[#f59e0b]'
                            }`}
                          />
                          <span className="text-[11px] font-bold text-[#f6d57a] truncate">
                            {t('world.playersServerBadge', {
                              count: Math.max(remotePlayers.length, allOnlinePlayers.length),
                            })}
                          </span>
                          <span className="text-[9px] text-[#94a3b8]">
                            {pvpWsConnected ? t('world.wsOnline') : t('world.wsReconnecting')}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setPlayersPanelOpen(false)}
                          className="text-xs px-1 text-[#d6ccb2] hover:text-white"
                        >
                          ×
                        </button>
                      </div>

                      {activeMapId !== 25 && (
                        <button
                          type="button"
                          onClick={() => {
                            setPlayersPanelOpen(false);
                            handleTravelToMap(25, 0, 0, 'Arena PvP');
                          }}
                          className="w-full text-[10px] font-bold px-2 py-1 rounded bg-[#451a1a] border border-[#ef4444]/80 text-[#fecaca] hover:bg-[#5f2121]"
                        >
                          {t('world.playersArenaBtn')}
                        </button>
                      )}

                      {remotePlayers.length === 0 && otherMapPlayers.length === 0 ? (
                        <p className="text-[10px] text-[#b8ae96] py-2 text-center">
                          {t('world.playersEmpty')}
                        </p>
                      ) : (
                        <div className="max-h-64 overflow-y-auto space-y-1.5 pr-0.5">
                          {remotePlayers.length > 0 && (
                            <div className="space-y-1">
                              <div className="text-[9.5px] font-bold uppercase tracking-wide text-[#86efac]">
                                {t('world.playersSectionHere', { count: remotePlayers.length })} ·{' '}
                                {translateMapName(activeMapConfig.name, lang)}
                              </div>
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
                                      <div className="flex items-center gap-1.5 min-w-0">
                                        <img
                                          src={rp.faction === 'luz' ? '/shaiya/faction_luz.png' : '/shaiya/faction_furia.png'}
                                          alt={rp.faction === 'luz' ? L('Luz', 'Light', 'Lumină') : L('Furia', 'Fury', 'Furie')}
                                          title={rp.faction === 'luz' ? L('Alianza de la Luz', 'Alliance of Light', 'Alianța Luminii') : L('Unión de la Furia', 'Union of Fury', 'Uniunea Furiei')}
                                          className="w-4 h-4 object-contain shrink-0"
                                        />
                                        {(() => {
                                          const rankInfo = getPvpRankInfo(rp.kill ?? 0, rp.death ?? 0);
                                          return rankInfo.badgeUrl ? (
                                            <img
                                              src={rankInfo.badgeUrl}
                                              alt={rankInfo.title}
                                              title={`Rango PvP: ${rankInfo.title}`}
                                              className="h-3 w-auto object-contain shrink-0"
                                            />
                                          ) : null;
                                        })()}
                                        <span className="font-bold text-[#f3ead3] truncate">
                                          {rp.name}
                                        </span>
                                      </div>
                                      <span className="text-[9.5px] text-[#cbd5e1] shrink-0">
                                        {rp.level > 0 ? `${t('common.levelShort')}${rp.level} · ` : ''}
                                        {dist}m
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
                                      <button
                                        type="button"
                                        onClick={() => handleJoinPlayer(rp)}
                                        className="text-[9.5px] px-1.5 py-0.5 rounded bg-[#172554] border border-[#3b82f6] text-[#bfdbfe] hover:bg-[#1e3a8a]"
                                      >
                                        {t('world.playersJoinBtn')}
                                      </button>
                                      {!inParty && (
                                        <>
                                          <button
                                            type="button"
                                            onClick={() => {
                                              sfx.playUiClick();
                                              dispatchPartyInvite(rp, false);
                                            }}
                                            className="text-[9.5px] px-1.5 py-0.5 rounded bg-[#143321] border border-[#22c55e] text-[#bbf7d0] hover:bg-[#19442b]"
                                          >
                                            + {t('world.playersGroupBtn')}
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => {
                                              sfx.playUiClick();
                                              dispatchPartyInvite(rp, true);
                                            }}
                                            className="text-[9.5px] px-1.5 py-0.5 rounded bg-[#2e1065] border border-[#a855f7] text-[#ede9fe] hover:bg-[#4c1d95]"
                                          >
                                            + {L('Alianza', 'Alliance', 'Alianță')}
                                          </button>
                                        </>
                                      )}
                                      {!activeDuel &&
                                        !rp.dead &&
                                        (pendingOutgoingDuelTarget?.targetId === rp.id ? (
                                          <button
                                            type="button"
                                            onClick={() => {
                                              sfx.playUiClick();
                                              const wsPeer = findWsPeerForTarget(rp);
                                              if (wsPeer) pvpClient.sendDuelCancel(wsPeer.id);
                                              if (networkMode === 'online') {
                                                shaiyaClient.endDuel();
                                              }
                                              setPendingOutgoingDuelTarget(null);
                                            }}
                                            className="text-[9.5px] px-1.5 py-0.5 rounded bg-[#4c1414] border border-[#b91c1c] text-[#fecaca] hover:bg-[#6b1a1a]"
                                          >
                                            {t('world.cancelInviteBtn')}
                                          </button>
                                        ) : (
                                          <button
                                            type="button"
                                            onClick={() => {
                                              sfx.playUiClick();
                                              setSelectedMobId(null);
                                              setSelectedRemotePlayerId(rp.id);
                                              if (dispatchDuelInvite(rp)) {
                                                setPlayersPanelOpen(false);
                                              }
                                            }}
                                            className="text-[9.5px] px-1.5 py-0.5 rounded bg-[#3b290c] border border-[#ca8a04] text-[#fef08a] hover:bg-[#4e3610]"
                                          >
                                            ⚔ {t('world.playersDuelBtn')}
                                          </button>
                                        ))}
                                      {(isEnemy || arenaPvpHere) && !inParty && !rp.dead && (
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

                          {otherMapPlayers.length > 0 && (
                            <div className="space-y-1 pt-1 border-t border-[#3b301c]">
                              <div className="text-[9.5px] font-bold uppercase tracking-wide text-[#93c5fd]">
                                {t('world.playersSectionOther', { count: otherMapPlayers.length })}
                              </div>
                              {otherMapPlayers.map((op) => {
                                const inParty = Boolean(partyState?.members.some((m) => m.id === op.id));
                                const opMapName = translateMapName(getMapConfig(op.mapId).name, lang);
                                return (
                                  <div
                                    key={op.id}
                                    className="rounded bg-black/55 border border-[#374151] px-2 py-1 space-y-1"
                                  >
                                    <div className="flex items-center justify-between gap-1 text-[10.5px]">
                                      <div className="flex items-center gap-1.5 min-w-0">
                                        <img
                                          src={op.faction === 'luz' ? '/shaiya/faction_luz.png' : '/shaiya/faction_furia.png'}
                                          alt={op.faction === 'luz' ? L('Luz', 'Light', 'Lumină') : L('Furia', 'Fury', 'Furie')}
                                          title={op.faction === 'luz' ? L('Alianza de la Luz', 'Alliance of Light', 'Alianța Luminii') : L('Unión de la Furia', 'Union of Fury', 'Uniunea Furiei')}
                                          className="w-4 h-4 object-contain shrink-0"
                                        />
                                        <span className="font-bold text-[#f3ead3] truncate">
                                          {op.name}
                                        </span>
                                      </div>
                                      <span className="text-[9px] text-[#93c5fd] shrink-0 truncate max-w-[125px]">
                                        {op.level > 0 ? `${t('common.levelShort')}${op.level} · ` : ''}
                                        M{op.mapId} ({opMapName})
                                      </span>
                                    </div>
                                    <div className="flex flex-wrap items-center gap-1">
                                      <button
                                        type="button"
                                        onClick={() => handleJoinPlayer(op)}
                                        className="text-[9.5px] font-semibold px-2 py-0.5 rounded bg-[#172554] border border-[#3b82f6] text-[#bfdbfe] hover:bg-[#1e3a8a]"
                                      >
                                        {t('world.playersJoinBtn')}
                                      </button>
                                      {!inParty && (
                                        <>
                                          <button
                                            type="button"
                                            onClick={() => {
                                              sfx.playUiClick();
                                              dispatchPartyInvite(op, false);
                                            }}
                                            className="text-[9.5px] px-1.5 py-0.5 rounded bg-[#143321] border border-[#22c55e] text-[#bbf7d0] hover:bg-[#19442b]"
                                          >
                                            + {t('world.playersGroupBtn')}
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => {
                                              sfx.playUiClick();
                                              dispatchPartyInvite(op, true);
                                            }}
                                            className="text-[9.5px] px-1.5 py-0.5 rounded bg-[#2e1065] border border-[#a855f7] text-[#ede9fe] hover:bg-[#4c1d95]"
                                          >
                                            + {L('Alianza', 'Alliance', 'Alianță')}
                                          </button>
                                        </>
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
                  );
                })()}
              </div>
            </div>

            {/* Narrow Portrait Skillbar Row (<620px only) */}
            <div className="flex min-[620px]:hidden flex-col items-center gap-1">
              <div className="flex items-center justify-center gap-1.5">
                <GoddessBlessingBar
                  luzPoints={blessingPoints.luz}
                  furiaPoints={blessingPoints.furia}
                  playerFaction={playerFaction}
                />
                <ServerStatusButton />
              </div>
              {hotbarLayout.x === null && hotbarLayout.y === null && (
                <SkillHotbar
                  skills={skills}
                  slotSkillIds={hotbarSlots}
                  barPage={barPage}
                  collapsed={barCollapsed}
                  cooldowns={cooldowns}
                  playerMp={displayPlayer.mp}
                  playerSp={displayPlayer.sp}
                  layout={hotbarLayout}
                  onChangeLayout={setHotbarLayout}
                  onTogglePage={() => setBarPage((p) => (p === 1 ? 2 : 1))}
                  onToggleCollapse={() => setBarCollapsed((c) => !c)}
                  onTriggerSkill={triggerSkill}
                  onClearSlot={handleClearHotbarSlot}
                />
              )}
            </div>

            {/* Floating / Repositioned SkillHotbar (Horizontal or Vertical) */}
            {hotbarLayout.x !== null && hotbarLayout.y !== null && (
              <SkillHotbar
                skills={skills}
                slotSkillIds={hotbarSlots}
                barPage={barPage}
                collapsed={barCollapsed}
                cooldowns={cooldowns}
                playerMp={displayPlayer.mp}
                playerSp={displayPlayer.sp}
                layout={hotbarLayout}
                onChangeLayout={setHotbarLayout}
                onTogglePage={() => setBarPage((p) => (p === 1 ? 2 : 1))}
                onToggleCollapse={() => setBarCollapsed((c) => !c)}
                onTriggerSkill={triggerSkill}
                onClearSlot={handleClearHotbarSlot}
              />
            )}

            {/* HUD Status / Command / Duel Feedback Toast */}
            {hudToast && (
              <div className="flex justify-center px-2">
                <div
                  className={`pointer-events-auto max-w-[min(460px,92vw)] rounded px-3 py-1 border text-[11px] font-semibold shadow-lg text-center ${
                    hudToast.tone === 'error'
                      ? 'bg-[#2a0b0b]/95 border-[#ef4444] text-[#fecaca]'
                      : hudToast.tone === 'warn'
                        ? 'bg-[#2b1f09]/95 border-[#f59e0b] text-[#fde68a]'
                        : hudToast.tone === 'success'
                          ? 'bg-[#0e2919]/95 border-[#22c55e] text-[#bbf7d0]'
                          : 'bg-[#17130d]/95 border-[#c69d49] text-[#fef08a]'
                  }`}
                >
                  {hudToast.text}
                </div>
              </div>
            )}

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
                        if (activeDuel.duelId.startsWith('srv-') && networkMode === 'online') {
                          shaiyaClient.endDuel();
                          setActiveDuel(null);
                          setSelectedRemotePlayerId(null);
                          setWhisperOpen(false);
                        } else {
                          pvpClient.sendDuelForfeit();
                        }
                      }}
                      className="text-[10px] px-2 py-0.5 rounded bg-[#4c1414] border border-[#b91c1c] text-[#fecaca] hover:bg-[#6b1a1a]"
                    >
                      {t('world.duelSurrenderBtn')}
                    </button>
                  </div>
                )}

                {duelResult && !activeDuel && (
                  <div className="pointer-events-auto shaiya-panel rounded px-3 py-1.5 border border-[#facc15] bg-[#1a1508]/95 text-xs font-bold text-[#fde68a] shadow-lg">
                    {isMyHudId(duelResult.winnerId)
                      ? `${t('world.duelResultWin')} (${duelResult.loserName})`
                      : `${t('world.duelResultLose')} · ${duelResult.winnerName} vs ${duelResult.loserName}`}
                  </div>
                )}

                {selectedRemotePlayer && !activeDuel && (
                  <div className="pointer-events-auto shaiya-panel rounded px-2.5 py-1.5 border border-[#7b6538] bg-[#13100c]/95 flex flex-col gap-1.5 shadow-lg max-w-[96vw]">
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="flex flex-col min-w-[140px]">
                        <div className="flex items-center gap-1.5">
                          <img
                            src={selectedRemotePlayer.faction === 'luz' ? '/shaiya/faction_luz.png' : '/shaiya/faction_furia.png'}
                            alt={selectedRemotePlayer.faction === 'luz' ? L('Luz', 'Light', 'Lumină') : L('Furia', 'Fury', 'Furie')}
                            title={selectedRemotePlayer.faction === 'luz' ? L('Alianza de la Luz', 'Alliance of Light', 'Alianța Luminii') : L('Unión de la Furia', 'Union of Fury', 'Uniunea Furiei')}
                            className="w-4 h-4 object-contain shrink-0"
                          />
                          {(() => {
                            const rankInfo = getPvpRankInfo(selectedRemotePlayer.kill ?? 0, selectedRemotePlayer.death ?? 0);
                            return rankInfo.badgeUrl ? (
                              <img
                                src={rankInfo.badgeUrl}
                                alt={rankInfo.title}
                                title={`Rango PvP: ${rankInfo.title}`}
                                className="h-3.5 w-auto object-contain shrink-0"
                              />
                            ) : null;
                          })()}
                          <span className="text-xs font-bold text-[#f3ead3]">
                            {selectedRemotePlayer.name}
                          </span>
                          <span className="text-[10px] text-[#d4c49a]">
                            {selectedRemotePlayer.level > 0
                              ? `${t('common.levelShort')}${selectedRemotePlayer.level} `
                              : ''}
                            {translateClassName(selectedRemotePlayer.className, lang)}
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
                              if (networkMode === 'online') {
                                const charNumId = resolveServerCharNumId(selectedRemotePlayer);
                                const healSk = skills.find((s) => s.combatMode === 'heal');
                                if (charNumId > 0 && healSk) {
                                  shaiyaClient.sendAttackOrSkill(healSk.id, charNumId, false, healSk.sqlSkillId, 'player');
                                }
                              }
                              const wsPeer = findWsPeerForTarget(selectedRemotePlayer);
                              if (wsPeer && pvpClient.isConnected()) {
                                pvpClient.sendAllyHeal(wsPeer.id, 140 + Math.round(player.wis * 1.4));
                              }
                            }}
                            className="text-[10.5px] font-bold px-2 py-1 rounded bg-[#14532d] border border-[#22c55e] text-[#dcfce7] hover:bg-[#166534]"
                          >
                            + {L('Curar', 'Heal', 'Vindecă')}
                          </button>
                        )}

                        {!selectedRemoteInMyParty &&
                          (pendingOutgoingPartyTarget?.targetId === selectedRemotePlayer.id ? (
                            <span className="inline-flex items-center gap-1 text-[10px] px-2 py-1 rounded bg-[#122b1c] border border-[#22c55e] text-[#86efac]">
                              {L('Grupo enviado...', 'Party sent...', 'Invitație trimisă...')}
                              <button
                                type="button"
                                onClick={() => {
                                  sfx.playUiClick();
                                  const wsPeer = findWsPeerForTarget({
                                    id: pendingOutgoingPartyTarget.targetId,
                                    name: pendingOutgoingPartyTarget.targetName,
                                  });
                                  if (wsPeer) pvpClient.sendPartyInviteCancel(wsPeer.id);
                                  setPendingOutgoingPartyTarget(null);
                                }}
                                className="underline text-[#fca5a5] hover:text-white ml-0.5"
                              >
                                {t('world.cancelInviteBtn')}
                              </button>
                            </span>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  sfx.playUiClick();
                                  dispatchPartyInvite(selectedRemotePlayer, false);
                                }}
                                className="text-[10.5px] font-bold px-2 py-1 rounded bg-[#143321] border border-[#4ade80] text-[#dcfce7] hover:bg-[#1a452c]"
                              >
                                {t('world.btnGroupInvite')}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  sfx.playUiClick();
                                  dispatchPartyInvite(selectedRemotePlayer, true);
                                }}
                                className="text-[10.5px] font-bold px-2 py-1 rounded bg-[#2e1065] border border-[#a855f7] text-[#ede9fe] hover:bg-[#4c1d95]"
                              >
                                + {L('Invitar a Alianza', 'Invite Alliance', 'Invită Alianță')}
                              </button>
                            </>
                          ))}

                        {!activeDuel &&
                          !selectedRemotePlayer.dead &&
                          (pendingOutgoingDuelTarget?.targetId === selectedRemotePlayer.id ? (
                            <span className="inline-flex items-center gap-1 text-[10px] px-2 py-1 rounded bg-[#2d230d] border border-[#ca8a04] text-[#fde047]">
                              {L('Duelo enviado...', 'Duel sent...', 'Duel trimis...')}
                              <button
                                type="button"
                                onClick={() => {
                                  sfx.playUiClick();
                                  const wsPeer = findWsPeerForTarget({
                                    id: pendingOutgoingDuelTarget.targetId,
                                    name: pendingOutgoingDuelTarget.targetName,
                                  });
                                  if (wsPeer) pvpClient.sendDuelCancel(wsPeer.id);
                                  if (networkMode === 'online') {
                                    shaiyaClient.endDuel();
                                  }
                                  setPendingOutgoingDuelTarget(null);
                                }}
                                className="underline text-[#fca5a5] hover:text-white ml-0.5"
                              >
                                {t('world.cancelInviteBtn')}
                              </button>
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                sfx.playUiClick();
                                dispatchDuelInvite(selectedRemotePlayer);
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
                          dispatchWhisper(selectedRemotePlayer, trimmed);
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
                    whisperTargetName={selectedRemotePlayer?.name ?? lastWhisperTarget?.name ?? null}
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
                {/* Separate Draggable Quick Potions Bar + 4-Slot Equipment Swap Bar directly above Mount */}
                <div className="flex flex-wrap items-center justify-end gap-1">
                  {swapBarLayout.x === null && swapBarLayout.y === null && (
                    <ElementSwapBar
                      inventory={inventory}
                      customGlbCostumes={customGlbCostumes}
                      activeCustomGlbId={liveAppearance.customGlbCostume?.id ?? null}
                      quickSlots={quickSwapSlots}
                      layout={swapBarLayout}
                      onChangeLayout={setSwapBarLayout}
                      onSwapSlot={handleSwapQuickItem}
                      onAssignSlot={handleAssignSwapSlot}
                      onUploadGlbForSlot={handleUploadGlbForSwapSlot}
                      onSyncPatchMobile={() => handleSyncPatchMobile(false)}
                      patchSyncBusy={patchSyncBusy}
                    />
                  )}
                  {potionsLayout.x === null && potionsLayout.y === null && (
                    <QuickPotionsBar
                      hpQty={hpPotQty}
                      mpQty={mpPotQty}
                      spQty={spPotQty}
                      layout={potionsLayout}
                      onChangeLayout={setPotionsLayout}
                      onUsePotion={useQuickPotion}
                    />
                  )}
                </div>

                {swapBarLayout.x !== null && swapBarLayout.y !== null && (
                  <ElementSwapBar
                    inventory={inventory}
                    customGlbCostumes={customGlbCostumes}
                    activeCustomGlbId={liveAppearance.customGlbCostume?.id ?? null}
                    quickSlots={quickSwapSlots}
                    layout={swapBarLayout}
                    onChangeLayout={setSwapBarLayout}
                    onSwapSlot={handleSwapQuickItem}
                    onAssignSlot={handleAssignSwapSlot}
                    onUploadGlbForSlot={handleUploadGlbForSwapSlot}
                    onSyncPatchMobile={() => handleSyncPatchMobile(false)}
                    patchSyncBusy={patchSyncBusy}
                  />
                )}

                {potionsLayout.x !== null && potionsLayout.y !== null && (
                  <QuickPotionsBar
                    hpQty={hpPotQty}
                    mpQty={mpPotQty}
                    spQty={spPotQty}
                    layout={potionsLayout}
                    onChangeLayout={setPotionsLayout}
                    onUsePotion={useQuickPotion}
                  />
                )}

                <div className="flex flex-wrap items-center justify-end gap-1">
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
                </div>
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
          player={displayPlayer}
          appearance={liveAppearance}
          networkMode={networkMode}
          activeMapId={activeMapId}
          skills={skills}
          hotbarSlots={hotbarSlots}
          mallItems={MALL_ITEMS}
          serverMallProducts={serverMallProducts}
          itemMailEntries={itemMailEntries}
          warehouseItems={warehouseItems}
          inventory={inventory}
          customGlbCostumes={customGlbCostumes}
          onUploadCustomGlb={async (file) => {
            await handleUploadCustomGlb(file);
          }}
          onSelectCustomGlb={handleSelectCustomGlb}
          onUpdateCustomGlb={handleUpdateCustomGlb}
          onDeleteCustomGlb={handleDeleteCustomGlb}
          patchSyncBusy={patchSyncBusy}
          patchSyncStatus={patchSyncStatus}
          onSyncPatchMobile={() => {
            void handleSyncPatchMobile(false);
          }}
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
          onAssignSkillSlot={handleAssignSkillSlot}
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
          screenOrientation={screenOrientation}
          onToggleOrientation={handleToggleOrientation}
          onExitToCharacterSelect={handleExitToCharacterSelect}
          onExitGame={handleExitGame}
        />
      )}

      {/* Auto-Combat & Healing Sequence Configurator Modal */}
      {started && (
        <AutoCombatModal
          open={autoCombatConfigOpen}
          active={autoCombatActive}
          statusText={autoCombatStatus}
          skills={skills}
          config={autoCombatConfig}
          hpPotQty={hpPotQty}
          mpPotQty={mpPotQty}
          onChangeConfig={handleUpdateAutoCombatConfig}
          onToggleActive={toggleAutoCombat}
          onClose={() => setAutoCombatConfigOpen(false)}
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

      {/* Incoming Party / Alliance Invite Modal */}
      {started && incomingPartyInvite && (
        <div className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55">
          <div
            className={`shaiya-panel w-[min(360px,92vw)] rounded-md p-4 border-2 shadow-[0_18px_48px_rgba(0,0,0,0.9)] space-y-3 text-center ${
              incomingPartyInvite.isAlliance ? 'border-[#a78bfa]' : 'border-[#4ade80]'
            }`}
          >
            <h2
              className={`font-shaiya-title text-base font-bold tracking-wide ${
                incomingPartyInvite.isAlliance ? 'text-[#ddd6fe]' : 'text-[#86efac]'
              }`}
            >
              {incomingPartyInvite.isAlliance
                ? t('world.allianceInviteTitle')
                : t('world.partyInviteTitle')}
            </h2>
            <p className="text-xs text-[#e5dec9] leading-relaxed">
              {incomingPartyInvite.fromLevel > 0 ? (
                <>
                  {t(incomingPartyInvite.isAlliance ? 'world.allianceInviteText' : 'world.partyInviteText', {
                    name: incomingPartyInvite.fromName,
                    level: incomingPartyInvite.fromLevel,
                    className: translateClassName(incomingPartyInvite.fromClass, lang),
                  })}{' '}
                  ({translateFactionLabel(incomingPartyInvite.fromFaction, lang)})
                </>
              ) : (
                <>
                  {incomingPartyInvite.isAlliance
                    ? L(
                        `${incomingPartyInvite.fromName} te invita a unirte a su Alianza.`,
                        `${incomingPartyInvite.fromName} invites you to join their Alliance.`,
                        `${incomingPartyInvite.fromName} te invită să te alături Alianței sale.`
                      )
                    : L(
                        `${incomingPartyInvite.fromName} te invita a unirte a su grupo.`,
                        `${incomingPartyInvite.fromName} invites you to join their party.`,
                        `${incomingPartyInvite.fromName} te invită să te alături grupului său.`
                      )}
                </>
              )}
            </p>
            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  sfx.playSpellCast();
                  if (incomingPartyInvite.inviteId.startsWith('srv-')) {
                    shaiyaClient.respondPartyInvite(Boolean(incomingPartyInvite.isAlliance), true);
                    const mySrvId = myServerPlayerId ?? `srv-${player.name}`;
                    const fromMatched = remotePlayers.find(
                      (rp) =>
                        rp.id === incomingPartyInvite.fromId ||
                        rp.name.toLowerCase() === incomingPartyInvite.fromName.toLowerCase()
                    );
                    setPartyState({
                      partyId: incomingPartyInvite.inviteId,
                      leaderId: incomingPartyInvite.fromId,
                      isAlliance: Boolean(incomingPartyInvite.isAlliance),
                      maxMembers: incomingPartyInvite.isAlliance ? 30 : 7,
                      members: [
                        {
                          id: incomingPartyInvite.fromId,
                          name: incomingPartyInvite.fromName,
                          faction: incomingPartyInvite.fromFaction,
                          className: incomingPartyInvite.fromClass,
                          level: incomingPartyInvite.fromLevel,
                          mapId: activeMapId,
                          hp: fromMatched?.hp ?? 1800,
                          maxHp: fromMatched?.maxHp ?? 1800,
                          dead: false,
                        },
                        {
                          id: mySrvId,
                          name: player.name,
                          faction: playerFaction,
                          className: player.className,
                          level: player.level,
                          mapId: activeMapId,
                          hp: player.hp,
                          maxHp: player.maxHp,
                          dead: playerDead,
                        },
                      ],
                    });
                    appendChat('grupo', formatUiText(langRef.current, 'msg.partyJoined'), '#6ee7b7');
                  } else {
                    pvpClient.sendPartyResponse(incomingPartyInvite.inviteId, true);
                  }
                  setIncomingPartyInvite(null);
                  setSelectedRemotePlayerId(null);
                  setWhisperOpen(false);
                }}
                className={`flex-1 min-h-[40px] rounded border font-bold text-xs tracking-wide ${
                  incomingPartyInvite.isAlliance
                    ? 'bg-[#3b0764] border-[#a78bfa] text-[#ede9fe] hover:bg-[#4c1d95]'
                    : 'bg-[#14532d] border-[#4ade80] text-[#dcfce7] hover:bg-[#166534]'
                }`}
              >
                {incomingPartyInvite.isAlliance
                  ? t('world.allianceAcceptBtn')
                  : t('world.partyAcceptBtn')}
              </button>
              <button
                type="button"
                onClick={() => {
                  sfx.playUiClick();
                  if (incomingPartyInvite.inviteId.startsWith('srv-')) {
                    shaiyaClient.respondPartyInvite(Boolean(incomingPartyInvite.isAlliance), false);
                  } else {
                    pvpClient.sendPartyResponse(incomingPartyInvite.inviteId, false);
                  }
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
              {incomingDuelInvite.fromLevel > 0 ? (
                <>
                  {t('world.duelInviteText', {
                    name: incomingDuelInvite.fromName,
                    level: incomingDuelInvite.fromLevel,
                    className: translateClassName(incomingDuelInvite.fromClass, lang),
                  })}{' '}
                  ({translateFactionLabel(incomingDuelInvite.fromFaction, lang)})
                </>
              ) : (
                <>
                  {L(
                    `${incomingDuelInvite.fromName} te reta a un combate 1v1.`,
                    `${incomingDuelInvite.fromName} challenges you to a 1v1 duel.`,
                    `${incomingDuelInvite.fromName} te provoacă la o luptă 1v1.`
                  )}
                </>
              )}
            </p>
            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  sfx.playSpellCast();
                  if (incomingDuelInvite.duelId.startsWith('srv-')) {
                    shaiyaClient.respondDuelInvite(true);
                    setSelectedMobId(null);
                    setSelectedRemotePlayerId(incomingDuelInvite.fromId);
                  } else {
                    pvpClient.sendDuelResponse(incomingDuelInvite.duelId, true);
                  }
                  setIncomingDuelInvite(null);
                }}
                className="flex-1 min-h-[40px] rounded shaiya-btn font-bold text-xs tracking-wide"
              >
                {t('world.duelAcceptBtn')} (10s)
              </button>
              <button
                type="button"
                onClick={() => {
                  sfx.playUiClick();
                  if (incomingDuelInvite.duelId.startsWith('srv-')) {
                    shaiyaClient.respondDuelInvite(false);
                  } else {
                    pvpClient.sendDuelResponse(incomingDuelInvite.duelId, false);
                  }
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
                    appendChat(
                      'sistema',
                      L(
                        'Solicitando resurrección en ciudad al servidor...',
                        'Requesting town rebirth from server...',
                        'Se solicită reînvierea în oraș...'
                      ),
                      '#86efac'
                    );
                    return;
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
                  handleTravelToMap(homeMap, homeCfg.spawnX, homeCfg.spawnZ, translateMapName(homeCfg.name, lang));
                }}
                className="min-h-[44px] w-full rounded shaiya-btn font-bold text-xs tracking-wide"
              >
                {t('world.deathTownBtn')}
              </button>
              {player.mode === 'MAXIMO' && (
                <button
                  type="button"
                  onClick={() => {
                    if (networkMode !== 'online') {
                      pvpClient.sendRespawn();
                    }
                    void handleExitToCharacterSelect(true);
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
