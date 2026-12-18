import React, { useEffect, useRef, useState } from 'react';
import { PlayerAppearance } from '../game/ShaiyaWorldCanvas';
import {
  CustomGlbCostumeMeta,
  GuildState,
  InventoryItem,
  ItemMailEntry,
  MallItem,
  MallTab,
  PlayerStats,
  QuestEntry,
  ResolutionPreset,
  ServerMallProductInfo,
  SkillCategory,
  SkillDef,
  WindowId,
} from '../types/shaiya';
import { WindowStateMap } from './BottomMenuDock';
import { CharacterPedestalPreview } from './CharacterPedestalPreview';
import { PWAInstallButton } from './PWAInstallButton';
import { ItemSpriteIcon, SkillArtIcon } from './SkillIconSvg';
import { useI18n } from '../i18n/I18nContext';
import { formatUiText } from '../i18n/uiStrings';
import { AppLanguage, LANGUAGE_OPTIONS } from '../i18n/types';
import {
  copyDiagnosticLogTxt,
  saveDiagnosticLogTxt,
  shareDiagnosticLogTxt,
} from '../net/shaiyaLog';
import { shaiyaClient } from '../net/shaiyaClient';
import {
  translateClassName,
  translateGuildRank,
  translateItemDescription,
  translateItemName,
  translateMallTab,
  translateMapName,
  translateModeLabel,
  translateQuest,
  translateSkill,
  translateSlotKind,
} from '../i18n/gameEntities';
import { getPvpRankInfo } from '../shaiya/pvpRanks';

interface GameUsaIconBadgeProps {
  src: string;
  dualSprite?: boolean;
  sizeClass?: string;
  alt?: string;
}

const GameUsaIconBadge: React.FC<GameUsaIconBadgeProps> = ({
  src,
  dualSprite = true,
  sizeClass = 'w-5 h-5',
  alt = '',
}) => (
  <span
    role="img"
    aria-label={alt}
    className={`inline-block shrink-0 bg-no-repeat rounded-[2px] ${sizeClass}`}
    style={{
      backgroundImage: `url('${src}')`,
      backgroundSize: dualSprite ? '200% 100%' : '100% 100%',
      backgroundPosition: '0% 0%',
    }}
  />
);

interface ShaiyaBlueBtnProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  children: React.ReactNode;
}

const ShaiyaBlueBtn: React.FC<ShaiyaBlueBtnProps> = ({
  children,
  className = '',
  style,
  ...rest
}) => (
  <button
    {...rest}
    style={{
      backgroundImage: `url('/shaiya/ui/btn_blue.png')`,
      backgroundSize: '100% 100%',
      backgroundPosition: 'center',
      ...style,
    }}
    className={`relative border border-[#5a7ec2] text-[#f5efe0] font-semibold tracking-wide drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)] hover:brightness-115 active:brightness-95 disabled:opacity-40 disabled:grayscale ${className}`}
  >
    {children}
  </button>
);

interface WindowFrameProps {
  id: WindowId;
  title: string;
  iconSrc?: string;
  iconDual?: boolean;
  zIndex: number;
  defaultPos: { x: number; y: number };
  widthClass: string;
  onFocus: (id: WindowId) => void;
  onMinimize: (id: WindowId) => void;
  onClose: (id: WindowId) => void;
  children: React.ReactNode;
}

const WindowFrame: React.FC<WindowFrameProps> = ({
  id,
  title,
  iconSrc,
  iconDual = true,
  zIndex,
  defaultPos,
  widthClass,
  onFocus,
  onMinimize,
  onClose,
  children,
}) => {
  const { t } = useI18n();
  const [offset, setOffset] = useState(defaultPos);
  const [minHover, setMinHover] = useState(false);
  const [closeHover, setCloseHover] = useState(false);
  const [viewport, setViewport] = useState(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 1024,
    h: typeof window !== 'undefined' ? window.innerHeight : 768,
  }));
  const dragRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(null);

  useEffect(() => {
    const onResize = () => {
      setViewport({ w: window.innerWidth, h: window.innerHeight });
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const isMobileViewport = viewport.w < 768 || viewport.h < 540;

  const onHeaderPointerDown = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest('button')) return;
    onFocus(id);
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: offset.x,
      origY: offset.y,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const onHeaderPointerMove = (e: React.PointerEvent) => {
    if (!dragRef.current) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    setOffset({
      x: Math.max(-220, Math.min(viewport.w - 180, dragRef.current.origX + dx)),
      y: Math.max(0, Math.min(viewport.h - 140, dragRef.current.origY + dy)),
    });
  };

  const onHeaderPointerUp = () => {
    dragRef.current = null;
  };

  return (
    <div
      onPointerDown={() => onFocus(id)}
      style={{
        zIndex,
        left: !isMobileViewport ? `${offset.x}px` : '50%',
        top: !isMobileViewport ? `${offset.y}px` : '48%',
        transform: !isMobileViewport ? 'none' : 'translate(-50%, -50%)',
      }}
      className={`pointer-events-auto fixed ${widthClass} max-w-[calc(100vw-16px)] max-h-[calc(100dvh-100px)] flex flex-col shaiya-panel rounded-md overflow-hidden`}
    >
      <div
        onPointerDown={onHeaderPointerDown}
        onPointerMove={onHeaderPointerMove}
        onPointerUp={onHeaderPointerUp}
        onPointerCancel={onHeaderPointerUp}
        className="shaiya-header flex items-center justify-between px-2.5 py-1.5 cursor-grab active:cursor-grabbing select-none shrink-0 gap-2"
      >
        <div className="flex items-center gap-1.5 min-w-[44px]">
          {iconSrc && <GameUsaIconBadge src={iconSrc} dualSprite={iconDual} sizeClass="w-5 h-5" />}
        </div>
        <h2 className="text-[13px] font-semibold text-[#f3e4be] tracking-wide truncate text-center">
          {title}
        </h2>
        <div className="flex items-center gap-1 min-w-[44px] justify-end">
          <button
            type="button"
            onClick={() => onMinimize(id)}
            onMouseEnter={() => setMinHover(true)}
            onMouseLeave={() => setMinHover(false)}
            className="w-[24px] h-[24px] flex items-center justify-center rounded-sm bg-no-repeat transition-transform active:scale-95"
            style={{
              backgroundImage: `url('/shaiya/ui/btn_min.png')`,
              backgroundSize: '200% 100%',
              backgroundPosition: minHover ? '100% 0%' : '0% 0%',
            }}
            title={t('common.minimize')}
            aria-label={t('common.minimize')}
          />
          <button
            type="button"
            onClick={() => onClose(id)}
            onMouseEnter={() => setCloseHover(true)}
            onMouseLeave={() => setCloseHover(false)}
            className="w-[24px] h-[24px] flex items-center justify-center rounded-sm bg-no-repeat transition-transform active:scale-95"
            style={{
              backgroundImage: `url('/shaiya/ui/btn_close.png')`,
              backgroundSize: '200% 100%',
              backgroundPosition: closeHover ? '100% 0%' : '0% 0%',
            }}
            title={t('common.close')}
            aria-label={t('common.close')}
          />
        </div>
      </div>

      <div className="shaiya-scroll overflow-y-auto p-2.5 text-xs">{children}</div>
    </div>
  );
};

interface GameWindowsProps {
  windowStates: WindowStateMap;
  zOrder: WindowId[];
  player: PlayerStats;
  appearance: PlayerAppearance;
  networkMode?: 'online' | 'local';
  activeMapId?: number;
  skills: SkillDef[];
  hotbarSlots?: (string | null)[];
  mallItems: MallItem[];
  serverMallProducts?: ServerMallProductInfo[];
  itemMailEntries?: ItemMailEntry[];
  warehouseItems?: InventoryItem[];
  inventory: InventoryItem[];
  customGlbCostumes?: CustomGlbCostumeMeta[];
  onUploadCustomGlb?: (file: File) => Promise<void>;
  onSelectCustomGlb?: (id: string | null) => void;
  onUpdateCustomGlb?: (id: string, patch: Partial<CustomGlbCostumeMeta>) => void;
  onDeleteCustomGlb?: (id: string) => void;
  patchSyncBusy?: boolean;
  patchSyncStatus?: string;
  onSyncPatchMobile?: () => void;
  quests: QuestEntry[];
  guild: GuildState;
  touchControlsEnabled: boolean;
  soundMuted: boolean;
  musicVolume: number;
  ambientVolume: number;
  sfxVolume: number;
  resolutionPreset: ResolutionPreset;
  cameraSensitivity: number;
  onFocus: (id: WindowId) => void;
  onMinimize: (id: WindowId) => void;
  onClose: (id: WindowId) => void;
  onOpenWindow: (id: WindowId) => void;
  onAllocateStat: (stat: 'str' | 'rec' | 'int' | 'wis' | 'dex' | 'luc') => void;
  onUpgradeSkill: (skillId: string) => void;
  onCastSkill: (skillId: string) => void;
  onAssignSkillSlot?: (skillId: string, slotIndex: number) => void;
  onBuyMallItem: (item: MallItem, equipNow?: boolean) => void;
  onGiftMallItem?: (item: MallItem, targetName: string) => void;
  onTakeItemMail?: (slot: number) => void;
  onRefreshItemMail?: () => void;
  onDepositWarehouse?: (item: InventoryItem) => void;
  onWithdrawWarehouse?: (item: InventoryItem) => void;
  onUseInventoryItem: (itemId: string) => void;
  onEnchantItem: (itemId: string, lapisiaId?: string) => void;
  onRepairItem?: (itemId: string | 'all') => void;
  onLinkLapis?: (lapisId: string, equipId: string, hammerId?: string) => void;
  onExtractLapis?: (equipId: string, gemIndex: number | 'all', hammerId?: string) => void;
  onSellItem: (itemId: string) => void;
  onRecreateItem: (itemId: string, runeId?: string) => void;
  onCreateGuild: (name: string) => void;
  onLeaveGuild: () => void;
  onUpdateGuildNotice: (notice: string) => void;
  onToggleTouchControls: () => void;
  onToggleMute: () => void;
  onChangeMusicVolume: (val: number) => void;
  onChangeAmbientVolume: (val: number) => void;
  onChangeSfxVolume: (val: number) => void;
  onChangeResolution: (preset: ResolutionPreset) => void;
  onChangeSensitivity: (val: number) => void;
  screenOrientation: 'landscape' | 'portrait';
  onToggleOrientation: () => void;
  onExitToCharacterSelect: () => void;
  onExitGame: () => void;
}

type InventoryFilterTab = 'all' | 'wings' | 'costume' | 'pet' | 'mount' | 'gear';
type MallUiTab = MallTab | 'CustomGlb';


function formatShortInvName(item: InventoryItem, lang: AppLanguage): string {
  return translateItemName(item.name, lang)
    .replace(/^Pet:\s*/i, '')
    .replace(/^Piedra Invoca\s*/i, '')
    .replace(/^Summon Stone:\s*/i, '')
    .replace(/^Piatră Invocare:\s*/i, '')
    .replace(/^Montura\s*/i, '')
    .replace(/^Mount\s*/i, '')
    .replace(/^Alas de\s*/i, '')
    .replace(/^Alas\s*/i, '')
    .replace(/^Aripi\s*/i, '')
    .replace(/^Traje\s*/i, '')
    .replace(/^Costum\s*/i, '')
    .replace(/^Armadura\s*/i, '')
    .replace(/^Armură\s*/i, '')
    .replace(/^Poción de\s*/i, 'Poc. ')
    .trim();
}
const SKILL_TABS: SkillCategory[] = ['Passive', 'Basic', 'Combat', 'Special'];
const RESOLUTION_OPTIONS: { id: ResolutionPreset; hint: string }[] = [
  { id: 'baja', hint: '60%' },
  { id: 'media', hint: '80%' },
  { id: 'alta', hint: '100%' },
  { id: 'ultra', hint: '125%' },
];

const EQUIP_DOLL_SLOTS: {
  slot: number;
  labelKey: Parameters<ReturnType<typeof useI18n>['t']>[0];
  matchKinds: InventoryItem['kind'][];
  xPct: number;
  yPct: number;
  wPct: number;
  hPct: number;
}[] = [
  { slot: 0, labelKey: 'inv.slot.casco', matchKinds: ['helmet'], xPct: 48.5, yPct: 12.8, wPct: 13.5, hPct: 6.8 },
  { slot: 8, labelKey: 'inv.slot.collar', matchKinds: ['utility'], xPct: 29.2, yPct: 16.8, wPct: 8.5, hPct: 4.2 },
  { slot: 16, labelKey: 'inv.slot.alas', matchKinds: ['wings'], xPct: 68.2, yPct: 16.8, wPct: 8.5, hPct: 4.2 },
  { slot: 1, labelKey: 'inv.slot.armadura', matchKinds: ['armor'], xPct: 48.5, yPct: 24.4, wPct: 13.5, hPct: 6.8 },
  { slot: 3, labelKey: 'inv.slot.guantes', matchKinds: ['armor'], xPct: 26.0, yPct: 25.6, wPct: 13.5, hPct: 6.8 },
  { slot: 7, labelKey: 'inv.slot.capa', matchKinds: ['armor'], xPct: 71.2, yPct: 25.6, wPct: 13.5, hPct: 6.8 },
  { slot: 9, labelKey: 'inv.slot.anillo1', matchKinds: ['utility'], xPct: 13.0, yPct: 26.8, wPct: 7.8, hPct: 3.9 },
  { slot: 10, labelKey: 'inv.slot.anillo2', matchKinds: ['utility'], xPct: 84.6, yPct: 26.8, wPct: 7.8, hPct: 3.9 },
  { slot: 11, labelKey: 'inv.slot.brazal1', matchKinds: ['utility'], xPct: 13.0, yPct: 33.4, wPct: 7.8, hPct: 3.9 },
  { slot: 12, labelKey: 'inv.slot.brazal2', matchKinds: ['utility'], xPct: 84.6, yPct: 33.4, wPct: 7.8, hPct: 3.9 },
  { slot: 5, labelKey: 'inv.slot.arma', matchKinds: ['weapon'], xPct: 26.0, yPct: 34.4, wPct: 13.5, hPct: 6.8 },
  { slot: 2, labelKey: 'inv.slot.pantalon', matchKinds: ['armor'], xPct: 48.5, yPct: 35.6, wPct: 13.5, hPct: 6.8 },
  { slot: 6, labelKey: 'inv.slot.escudo', matchKinds: ['shield'], xPct: 71.2, yPct: 34.4, wPct: 13.5, hPct: 6.8 },
  { slot: 14, labelKey: 'inv.slot.mascota', matchKinds: ['pet'], xPct: 29.2, yPct: 43.2, wPct: 8.5, hPct: 4.2 },
  { slot: 13, labelKey: 'inv.slot.montura', matchKinds: ['mount'], xPct: 67.8, yPct: 43.2, wPct: 8.5, hPct: 4.2 },
  { slot: 4, labelKey: 'inv.slot.botas', matchKinds: ['armor'], xPct: 48.5, yPct: 46.2, wPct: 13.5, hPct: 6.8 },
  { slot: 15, labelKey: 'inv.slot.traje', matchKinds: ['costume'], xPct: 88.2, yPct: 46.4, wPct: 13.5, hPct: 6.8 },
];

function resolveEquipDollItem(
  inventory: InventoryItem[],
  es: (typeof EQUIP_DOLL_SLOTS)[number]
): InventoryItem | undefined {
  return inventory.find((i) => {
    if (!i.equipped) return false;
    if (typeof i.bag === 'number' && i.bag === 0) {
      return (i.bagSlot ?? i.slot) === es.slot;
    }
    if (i.bag === undefined || i.bag > 0) {
      if (!es.matchKinds.includes(i.kind)) return false;
      if (i.kind === 'utility') return false;
      if (es.slot === 1 || es.slot === 2 || es.slot === 3 || es.slot === 4 || es.slot === 7) {
        const lower = i.name.toLowerCase();
        if (es.slot === 2) return /pantal|greave|legging|leg|falda|lower/.test(lower);
        if (es.slot === 3) return /guante|gaunt|glove|hand/.test(lower);
        if (es.slot === 4) return /bota|boot|greb|foot|shoe/.test(lower);
        if (es.slot === 7) return /capa|cape|cloak|mantle/.test(lower);
        return !/pantal|greave|legging|leg|falda|lower|guante|gaunt|glove|hand|bota|boot|greb|foot|shoe|capa|cape|cloak|mantle/.test(lower);
      }
      return true;
    }
    return false;
  });
}

export const GameWindows: React.FC<GameWindowsProps> = ({
  windowStates,
  zOrder,
  player,
  appearance,
  networkMode = 'local',
  activeMapId = 1,
  skills,
  hotbarSlots = [],
  mallItems,
  serverMallProducts = [],
  itemMailEntries = [],
  warehouseItems = [],
  inventory,
  customGlbCostumes = [],
  onUploadCustomGlb,
  onSelectCustomGlb,
  onUpdateCustomGlb,
  onDeleteCustomGlb,
  patchSyncBusy = false,
  patchSyncStatus = '',
  onSyncPatchMobile,
  quests,
  guild,
  touchControlsEnabled,
  soundMuted,
  musicVolume,
  ambientVolume,
  sfxVolume,
  resolutionPreset,
  cameraSensitivity,
  onFocus,
  onMinimize,
  onClose,
  onOpenWindow,
  onAllocateStat,
  onUpgradeSkill,
  onCastSkill,
  onAssignSkillSlot,
  onBuyMallItem,
  onGiftMallItem,
  onTakeItemMail,
  onRefreshItemMail,
  onDepositWarehouse,
  onWithdrawWarehouse,
  onUseInventoryItem,
  onEnchantItem,
  onRepairItem,
  onLinkLapis,
  onExtractLapis,
  onSellItem,
  onRecreateItem,
  onCreateGuild,
  onLeaveGuild,
  onUpdateGuildNotice,
  onToggleTouchControls,
  onToggleMute,
  onChangeMusicVolume,
  onChangeAmbientVolume,
  onChangeSfxVolume,
  onChangeResolution,
  onChangeSensitivity,
  screenOrientation,
  onToggleOrientation,
  onExitToCharacterSelect,
  onExitGame,
}) => {
  const { lang, setLang, t } = useI18n();
  const L = (es: string, en: string, ro: string) =>
    lang === 'en' ? en : lang === 'ro' ? ro : es;

  const mallTabsLoc: { id: MallUiTab; label: string }[] = [
    { id: 'Popular', label: translateMallTab('Popular', lang) },
    { id: 'Essentials', label: lang === 'es' ? 'Esenciales' : translateMallTab('Essentials', lang) },
    { id: 'Buffs', label: translateMallTab('Buffs', lang) },
    { id: 'Packages', label: lang === 'es' ? 'Packs' : translateMallTab('Packages', lang) },
    { id: 'Costumes', label: lang === 'es' ? 'Trajes' : translateMallTab('Costumes', lang) },
    { id: 'CustomGlb', label: L('Mis .GLB (PC)', 'My .GLB (PC)', '.GLB-uri (PC)') },
    { id: 'Pets', label: translateMallTab('Pets', lang) },
    { id: 'Wings', label: lang === 'es' ? 'Alas' : translateMallTab('Wings', lang) },
    { id: 'Mounts', label: lang === 'es' ? 'Monturas' : translateMallTab('Mounts', lang) },
  ];

  const invFilterTabsLoc: { id: InventoryFilterTab; label: string }[] = [
    { id: 'all', label: t('inv.filter.all') },
    { id: 'wings', label: t('inv.filter.wings') },
    { id: 'costume', label: t('inv.filter.costumes') },
    { id: 'pet', label: t('inv.filter.pets') },
    { id: 'mount', label: t('inv.filter.mounts') },
    { id: 'gear', label: t('inv.filter.gear') },
  ];

  const [mallTab, setMallTab] = useState<MallUiTab>('Popular');
  const [mallSearch, setMallSearch] = useState('');
  const [selectedMallId, setSelectedMallId] = useState<string>('mall_wings_angel');
  const [selectedGlbId, setSelectedGlbId] = useState<string | null>(null);
  const [glbEquipTab, setGlbEquipTab] = useState<'weapon' | 'shield' | 'wings' | 'face'>('weapon');
  const [glbBusy, setGlbBusy] = useState(false);
  const [glbError, setGlbError] = useState<string | null>(null);
  const glbFileInputRef = useRef<HTMLInputElement | null>(null);
  const [giftModalOpen, setGiftModalOpen] = useState(false);
  const [giftTargetInput, setGiftTargetInput] = useState('');
  const [invFilter, setInvFilter] = useState<InventoryFilterTab>('all');
  const [invBagNum, setInvBagNum] = useState<0 | 1 | 2 | 3 | 4 | 5>(1);
  const [invPage, setInvPage] = useState(0);
  const [inspectedInvId, setInspectedInvId] = useState<string | null>(null);
  const [selectedQuestId, setSelectedQuestId] = useState<string>('');
  const [previewYaw, setPreviewYaw] = useState(0);
  const [previewReset, setPreviewReset] = useState(0);
  const [skillTab, setSkillTab] = useState<SkillCategory>('Basic');
  const [smithTab, setSmithTab] = useState<'repair' | 'link' | 'extract' | 'enchant' | 'sell' | 'recreate'>('link');
  const [selectedSmithGearId, setSelectedSmithGearId] = useState<string>('');
  const [selectedSmithLapisId, setSelectedSmithLapisId] = useState<string>('');
  const [selectedSmithHammerId, setSelectedSmithHammerId] = useState<string>('');
  const [selectedSmithLapisiaId, setSelectedSmithLapisiaId] = useState<string>('');
  const [selectedSmithRecreateRuneId, setSelectedSmithRecreateRuneId] = useState<string>('');
  const [warehouseSearch, setWarehouseSearch] = useState('');
  const [guildNameInput, setGuildNameInput] = useState('');
  const [guildNoticeDraft, setGuildNoticeDraft] = useState(guild.notice);
  const [diagLogStatus, setDiagLogStatus] = useState('');

  const buildWorldDiagContext = () => {
    const ep = shaiyaClient.getEndpoint();
    return {
      stage: 'world',
      networkMode,
      online: shaiyaClient.online,
      host: ep.host,
      loginPort: ep.loginPort,
      gamePort: ep.gamePort,
      charName: player.name,
      mapId: activeMapId,
    };
  };

  const handleSaveWorldLog = async () => {
    try {
      const res = await saveDiagnosticLogTxt(
        `shaiya-jeclan-${Date.now()}.txt`,
        buildWorldDiagContext()
      );
      setDiagLogStatus(
        L(`Guardado: ${res.location}`, `Saved: ${res.location}`, `Salvat: ${res.location}`)
      );
    } catch (err) {
      setDiagLogStatus(err instanceof Error ? err.message : L('Error al guardar .txt', 'Failed to save .txt', 'Eroare la salvare .txt'));
    }
  };

  const handleShareWorldLog = async () => {
    try {
      await shareDiagnosticLogTxt(
        `shaiya-jeclan-${Date.now()}.txt`,
        buildWorldDiagContext()
      );
      setDiagLogStatus(L('Archivo .txt listo para compartir.', '.txt file shared.', 'Fișier .txt partajat.'));
    } catch (err) {
      setDiagLogStatus(err instanceof Error ? err.message : L('Error al compartir .txt', 'Failed to share .txt', 'Eroare la partajare .txt'));
    }
  };

  const handleCopyWorldLog = async () => {
    try {
      await copyDiagnosticLogTxt(buildWorldDiagContext());
      setDiagLogStatus(L('Log copiado al portapapeles.', 'Log copied to clipboard.', 'Log copiat.'));
    } catch (err) {
      setDiagLogStatus(err instanceof Error ? err.message : L('Error al copiar log', 'Failed to copy log', 'Eroare la copiere'));
    }
  };

  const selectedGlbEntry =
    customGlbCostumes.find((c) => c.id === selectedGlbId) ??
    customGlbCostumes.find((c) => c.id === appearance.customGlbCostume?.id) ??
    customGlbCostumes[0] ??
    null;

  const triggerGlbFileUpload = () => {
    setGlbError(null);
    glbFileInputRef.current?.click();
  };

  const handleGlbFilePicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !onUploadCustomGlb) return;
    setGlbBusy(true);
    setGlbError(null);
    try {
      await onUploadCustomGlb(file);
      setMallTab('CustomGlb');
      setSelectedGlbId(null);
    } catch (err) {
      setGlbError(
        err instanceof Error
          ? err.message
          : L('No se pudo cargar el archivo .GLB.', 'Could not load .GLB file.', 'Nu s-a putut încărca fișierul .GLB.')
      );
    } finally {
      setGlbBusy(false);
    }
  };

  useEffect(() => {
    setGuildNoticeDraft(guild.notice);
  }, [guild.notice]);

  const getZ = (id: WindowId) => 30 + Math.max(0, zOrder.indexOf(id));
  const expPct = Math.min(100, (player.exp / player.maxExp) * 100);

  const serverProductMap = new Map<string, ServerMallProductInfo>();
  for (const sp of serverMallProducts) serverProductMap.set(sp.code.toUpperCase(), sp);

  const mergedMallItems: MallItem[] = mallItems.map((m) => {
    const code = (m.productCode || '').toUpperCase();
    const srv = code ? serverProductMap.get(code) : undefined;
    if (!srv) return m;
    return {
      ...m,
      name: srv.name || m.name,
      price: srv.price ?? m.price,
      reqLevel: srv.reqLevel ?? m.reqLevel,
      bundleItems: srv.bundleItems.length > 0 ? srv.bundleItems : m.bundleItems,
      serverSynced: true,
    };
  });

  const normQuery = mallSearch
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  const filteredMall = mergedMallItems.filter((i) => {
    if (i.tab !== mallTab) return false;
    if (!normQuery) return true;
    const locName = translateItemName(i.name, lang);
    const locDesc = translateItemDescription(i.description, lang);
    const hay = `${i.name} ${locName} ${i.description} ${locDesc} ${i.productCode ?? ''}`
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
    return hay.includes(normQuery);
  });

  const selectedMallItem =
    filteredMall.find((i) => i.id === selectedMallId) || filteredMall[0] || mergedMallItems[0];

  const isSelectedCosmetic = Boolean(
    selectedMallItem &&
      (selectedMallItem.itemKind === 'wings' ||
        selectedMallItem.itemKind === 'costume' ||
        selectedMallItem.itemKind === 'pet' ||
        selectedMallItem.itemKind === 'mount')
  );
  const isSelectedCosmeticEquipped = Boolean(
    selectedMallItem &&
      ((selectedMallItem.wingsId && appearance.wingsId === selectedMallItem.wingsId) ||
        (selectedMallItem.costumeId && appearance.costumeId === selectedMallItem.costumeId) ||
        (selectedMallItem.petId && appearance.petId === selectedMallItem.petId) ||
        (selectedMallItem.mountId && appearance.mounted && appearance.mountId === selectedMallItem.mountId))
  );

  const filteredInventory = inventory.filter((item) => {
    if (invFilter === 'all') return true;
    if (invFilter === 'wings' || invFilter === 'costume' || invFilter === 'pet' || invFilter === 'mount') {
      return item.kind === invFilter;
    }
    return item.kind !== 'wings' && item.kind !== 'costume' && item.kind !== 'pet' && item.kind !== 'mount';
  });

  return (
    <>
      <input
        ref={glbFileInputRef}
        type="file"
        accept=".glb,.gltf"
        className="hidden"
        onChange={handleGlbFilePicked}
      />
      {/* 1. STATUS [T] */}
      {windowStates.status === 'open' && (() => {
        const rankInfo = getPvpRankInfo(player.kill, player.death);
        const isFury = appearance.prefix.startsWith('vi') || appearance.prefix.startsWith('de');
        return (
        <WindowFrame
          id="status"
          title={t('win.status')}
          iconSrc="/shaiya/ui/dock_status.png"
          zIndex={getZ('status')}
          defaultPos={{ x: 26, y: 120 }}
          widthClass="w-[275px]"
          onFocus={onFocus}
          onMinimize={onMinimize}
          onClose={onClose}
        >
          <div className="space-y-2">
            <div className="flex items-center justify-center gap-2 shaiya-subbox px-2 py-1 rounded-sm">
              <img
                src={isFury ? '/shaiya/faction_furia.png' : '/shaiya/faction_luz.png'}
                alt={isFury ? 'Furia' : 'Luz'}
                className="w-5 h-5 object-contain shrink-0"
              />
              {rankInfo.badgeUrl && (
                <img
                  src={rankInfo.badgeUrl}
                  alt={rankInfo.title}
                  className="w-5 h-5 object-contain shrink-0"
                />
              )}
              <div className="min-w-0 text-center">
                <div className="text-sm font-semibold text-[#f3ecd8] truncate">
                  {t('common.levelShort')}{player.level} {player.name}
                </div>
                <div className="text-[9.5px] text-[#cbb88c]">
                  {rankInfo.title}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-1.5 text-[11px]">
              <div className="flex items-center justify-between shaiya-subbox px-2 py-0.5">
                <span className="text-[#c5b593]">{t('status.classLabel')}</span>
                <span className="text-white">{translateClassName(player.className, lang)}</span>
              </div>
              <div className="flex items-center justify-between shaiya-subbox px-2 py-0.5">
                <span className="text-[#c5b593]">{t('status.modeLabel')}</span>
                <span className="text-white font-semibold">{translateModeLabel(player.mode, lang)}</span>
              </div>
            </div>

            <div className="flex items-center gap-1.5 text-[11px]">
              <span className="text-[#d6c293] w-10">{L('Título', 'Title', 'Titlu')}</span>
              <div className="flex-1 h-5 shaiya-subbox px-2 flex items-center text-[#9d9078]">
                {player.title || '—'}
              </div>
            </div>

            {/* EXP */}
            <div className="flex items-center gap-1.5 text-[11px]">
              <span className="text-[#d6c293] font-semibold">EXP</span>
              <div className="flex-1 h-4 shaiya-subbox relative overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-[#3a55b5] to-[#6e8cf7]"
                  style={{ width: `${expPct}%` }}
                />
                <span className="absolute inset-0 flex items-center justify-center text-[10px] font-shaiya-num text-white">
                  {player.exp.toLocaleString()} / {player.maxExp.toLocaleString()}
                </span>
              </div>
            </div>

            {/* Primary Stats */}
            <div className="border-t border-[#4b3d24] pt-2 grid grid-cols-2 gap-x-2 gap-y-1 text-[11px]">
              {(
                [
                  [L('FUE', 'STR', 'FOR'), 'str'],
                  [L('SAB', 'WIS', 'ÎNȚ'), 'wis'],
                  [L('RES', 'REC', 'REZ'), 'rec'],
                  [L('DES', 'DEX', 'AGI'), 'dex'],
                  ['INT', 'int'],
                  [L('SUE', 'LUC', 'NOR'), 'luc'],
                ] as const
              ).map(([label, key]) => (
                <div key={key} className="flex items-center justify-between gap-1">
                  <span className="text-[#d8b760] font-semibold w-7">{label}</span>
                  <span className="flex-1 shaiya-subbox text-center py-0.5 font-shaiya-num text-white">
                    {player[key]}
                  </span>
                  {player.usableStatPoints > 0 && (
                    <button
                      type="button"
                      onClick={() => onAllocateStat(key)}
                      className="w-5 h-5 shaiya-btn text-[11px] font-bold flex items-center justify-center rounded-sm"
                      title={L(`Subir ${label}`, `Add ${label}`, `Crește ${label}`)}
                    >
                      +
                    </button>
                  )}
                </div>
              ))}
            </div>

            <div className="flex items-center justify-end gap-2 text-[11px]">
              <span className="text-[#d8b760]">{t('status.pointsAvail')}</span>
              <span className="shaiya-subbox px-2.5 py-0.5 font-shaiya-num text-white">
                {player.usableStatPoints} {t('common.pointsShort')}
              </span>
            </div>

            {/* Combat & Vitality */}
            <div className="border-t border-[#4b3d24] pt-2 grid grid-cols-2 gap-x-2 gap-y-1 text-[11px]">
              <div className="flex items-center justify-between gap-1">
                <span className="text-[#d8b760] w-8">HP</span>
                <span className="flex-1 bg-[#a82436] border border-[#5b3b24] text-center py-0.5 font-shaiya-num text-white">
                  {player.maxHp}
                </span>
              </div>
              <div className="flex items-center justify-between gap-1">
                <span className="text-[#d8b760] w-9">ATK</span>
                <span className="flex-1 shaiya-subbox text-center py-0.5 font-shaiya-num text-white">
                  {player.atkMin}-{player.atkMax}
                </span>
              </div>

              <div className="flex items-center justify-between gap-1">
                <span className="text-[#d8b760] w-8">MP</span>
                <span className="flex-1 bg-[#166d8e] border border-[#5b3b24] text-center py-0.5 font-shaiya-num text-white">
                  {player.maxMp}
                </span>
              </div>
              <div className="flex items-center justify-between gap-1">
                <span className="text-[#d8b760] w-9">{L('Mag.', 'Magic', 'Mag.')}</span>
                <span className="flex-1 shaiya-subbox text-center py-0.5 font-shaiya-num text-white">
                  {player.magicMin}-{player.magicMax}
                </span>
              </div>

              <div className="flex items-center justify-between gap-1">
                <span className="text-[#d8b760] w-8">SP</span>
                <span className="flex-1 bg-[#b28a21] border border-[#5b3b24] text-center py-0.5 font-shaiya-num text-white">
                  {player.maxSp}
                </span>
              </div>
              <div className="flex items-center justify-between gap-1">
                <span className="text-[#d8b760] w-9">DEF</span>
                <span className="flex-1 shaiya-subbox text-center py-0.5 font-shaiya-num text-white">
                  {player.def}
                </span>
              </div>

              <div className="flex items-center justify-between gap-1">
                <span className="text-[#d8b760] w-8">{L('Elem.', 'Elem.', 'Elem.')}</span>
                <span className="flex-1 shaiya-subbox text-center py-0.5 text-[10px] text-white truncate">
                  {player.element}
                </span>
              </div>
              <div className="flex items-center justify-between gap-1">
                <span className="text-[#d8b760] w-9">{L('Res.', 'Resist', 'Rez.')}</span>
                <span className="flex-1 shaiya-subbox text-center py-0.5 font-shaiya-num text-white">
                  {player.resist}
                </span>
              </div>
            </div>

            <div className="space-y-1 text-[10.5px] pt-1">
              <div className="flex items-center justify-between gap-2">
                <span className="shaiya-subbox flex-1 text-center py-0.5 text-white">
                  {player.atkSpeedLabel}
                </span>
                <span className="text-[#d8b760] w-16">{L('Vel. Atq', 'ATK Speed', 'Vit. Atac')}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="shaiya-subbox flex-1 text-center py-0.5 text-white">
                  {player.movSpeedLabel}
                </span>
                <span className="text-[#d8b760] w-16">{L('Vel. Mov', 'MOV Speed', 'Vit. Mișc.')}</span>
              </div>
            </div>

            <div className="border-t border-[#4b3d24] pt-1.5 grid grid-cols-2 gap-1 text-[11px]">
              <div className="flex justify-between shaiya-subbox px-1.5 py-0.5">
                <span className="text-[#d8b760]">{t('status.kills')}</span>
                <span className="font-shaiya-num">{player.kill}</span>
              </div>
              <div className="flex justify-between shaiya-subbox px-1.5 py-0.5">
                <span className="text-[#d8b760]">{t('status.deaths')}</span>
                <span className="font-shaiya-num">{player.death}</span>
              </div>
              <div className="flex justify-between shaiya-subbox px-1.5 py-0.5">
                <span className="text-[#d8b760]">{L('Victorias', 'Victory', 'Victorii')}</span>
                <span className="font-shaiya-num">{player.victory}</span>
              </div>
              <div className="flex justify-between shaiya-subbox px-1.5 py-0.5">
                <span className="text-[#d8b760]">{L('Derrotas', 'Defeat', 'Înfrângeri')}</span>
                <span className="font-shaiya-num">{player.defeat}</span>
              </div>
            </div>
          </div>
        </WindowFrame>
        );
      })()}

      {/* 2. ITEM MALL (SERVER PRODUCTLIST + BUNDLE PREVIEW + GIFT BOX) */}
      {windowStates.mall === 'open' && (
        <WindowFrame
          id="mall"
          title={t('win.mall')}
          iconSrc="/shaiya/ui/dock_mall.png"
          zIndex={getZ('mall')}
          defaultPos={{ x: 250, y: 105 }}
          widthClass="w-[min(780px,96vw)]"
          onFocus={onFocus}
          onMinimize={onMinimize}
          onClose={onClose}
        >
          <div className="grid grid-cols-1 min-[640px]:grid-cols-[175px_1fr] gap-2.5">
            {/* Left Character Preview Column */}
            <div className="space-y-2">
              <div className="space-y-0.5 text-[11px]">
                <div className="flex justify-between">
                  <span className="text-[#d8b760]">{L('Nombre', 'Name', 'Nume')}</span>
                  <span className="text-white">{player.name} {t('common.levelShort')}{player.level}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#d8b760]">{t('status.classLabel')}</span>
                  <span className="text-white">{translateClassName(player.className, lang)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#d8b760]">{t('mall.syncServer')}</span>
                  <span className="text-white">{player.server}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#d8b760]">{t('status.modeLabel')}</span>
                  <span className="text-white">{translateModeLabel(player.mode, lang)}</span>
                </div>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-[#d8b760] text-[11px]">{L('Vista previa', 'Preview', 'Previzualizare')}</span>
                <button
                  type="button"
                  onClick={() => {
                    setPreviewYaw(0);
                    setPreviewReset((n) => n + 1);
                  }}
                  className="shaiya-btn px-2 py-0.5 text-[10px] rounded-sm"
                >
                  {L('Reset', 'Reset', 'Reset')}
                </button>
              </div>

              <div className="relative h-44 rounded shaiya-subbox bg-gradient-to-b from-[#2f281d] via-[#1c1711] to-[#120e0a] flex items-center justify-center overflow-hidden">
                <CharacterPedestalPreview
                  prefix={appearance.prefix}
                  weaponUrl={appearance.weaponUrl}
                  weaponClass={appearance.weaponClass}
                  shieldUrl={appearance.shieldUrl}
                  armorTier={appearance.armorTier ?? '20'}
                  helmetEnabled={appearance.helmetEnabled ?? false}
                  petId={mallTab === 'CustomGlb' ? appearance.petId : (selectedMallItem?.petId ?? appearance.petId)}
                  wingsId={mallTab === 'CustomGlb' ? appearance.wingsId : (selectedMallItem?.wingsId ?? appearance.wingsId)}
                  costumeId={
                    mallTab === 'CustomGlb'
                      ? undefined
                      : (selectedMallItem?.costumeId ?? appearance.costumeId)
                  }
                  customGlbCostume={
                    mallTab === 'CustomGlb'
                      ? (selectedGlbEntry ?? appearance.customGlbCostume ?? null)
                      : selectedMallItem?.costumeId
                        ? null
                        : (appearance.customGlbCostume ?? null)
                  }
                  mountId={mallTab === 'CustomGlb' ? appearance.mountId : (selectedMallItem?.mountId ?? appearance.mountId)}
                  mounted={
                    mallTab === 'CustomGlb'
                      ? Boolean(appearance.mounted)
                      : Boolean(selectedMallItem?.mountId) || Boolean(appearance.mounted)
                  }
                  autoRotate={false}
                  yawOffset={previewYaw}
                  resetSignal={previewReset}
                  compact
                />

                <div className="absolute bottom-1.5 left-1/2 -translate-x-1/2 flex gap-2 z-10">
                  <button
                    type="button"
                    onClick={() => setPreviewYaw((s) => s - 0.55)}
                    className="shaiya-btn w-6 h-5 text-[10px] rounded-sm"
                    title={L('Girar izquierda', 'Turn left', 'Rotește stânga')}
                  >
                    ◀
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewYaw((s) => s + 0.55)}
                    className="shaiya-btn w-6 h-5 text-[10px] rounded-sm"
                    title={L('Girar derecha', 'Turn right', 'Rotește dreapta')}
                  >
                    ▶
                  </button>
                </div>
              </div>

              <div className="space-y-1">
                <div className="text-[#d8b760] text-[11px]">{t('mall.balance')}</div>
                <div className="shaiya-subbox px-2 py-1 text-right font-shaiya-num text-[#ffd86b] text-[11.5px] font-bold">
                  {player.apPoints.toLocaleString()} AP
                </div>
              </div>

              <div className="grid grid-cols-1 gap-1 pt-0.5">
                <button
                  type="button"
                  onClick={() => {
                    onRefreshItemMail?.();
                    onOpenWindow('itemmail');
                  }}
                  className="shaiya-btn py-1.5 px-2 text-[10.5px] font-semibold rounded-sm flex items-center justify-between"
                >
                  <span>{t('im.title')}</span>
                  <span className="font-shaiya-num px-1.5 rounded bg-black/50 text-[#fde68a]">
                    {itemMailEntries.length}
                  </span>
                </button>
              </div>
            </div>

            {/* Right Multi-Column Server Catalog + Bundle Preview */}
            <div className="flex flex-col justify-between gap-2 min-w-0">
              <div className="flex flex-wrap gap-1 border-b border-[#5b4827] pb-1.5">
                {mallTabsLoc.map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setMallTab(tab.id);
                      setMallSearch('');
                      if (tab.id !== 'CustomGlb') {
                        const first = mergedMallItems.find((m) => m.tab === tab.id);
                        if (first) setSelectedMallId(first.id);
                      }
                    }}
                    className={`px-2 py-1 text-[11px] rounded-t-sm border ${
                      mallTab === tab.id
                        ? 'bg-[#2a3159] border-[#7888d4] text-white font-semibold'
                        : 'bg-[#1c1711] border-[#4a3c23] text-[#c9b896] hover:text-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {mallTab === 'CustomGlb' ? (
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 shaiya-subbox p-2 rounded-sm">
                    <div className="min-w-0 flex-1">
                      <div className="text-[11px] font-semibold text-[#fde68a]">
                        {t('mall.glbTitle')}
                      </div>
                      <div className="text-[10px] text-[#cbb88c]">
                        {t('mall.glbSub')}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={glbBusy}
                      onClick={triggerGlbFileUpload}
                      className="shaiya-btn px-2.5 py-1 text-[11px] font-semibold rounded-sm text-[#fde68a] shrink-0 disabled:opacity-50"
                    >
                      {glbBusy
                        ? L('Cargando...', 'Loading...', 'Se încarcă...')
                        : `+ ${t('mall.glbUploadBtn')}`}
                    </button>
                  </div>

                  {glbError && (
                    <div className="px-2 py-1 rounded-sm bg-[#451a1a] border border-[#b91c1c] text-[10.5px] text-[#fecaca]">
                      {glbError}
                    </div>
                  )}

                  {onSyncPatchMobile && (
                    <div className="shaiya-subbox p-2 flex flex-wrap items-center justify-between gap-2 border border-[#5d4a26] bg-[#12161d]/90 rounded-sm">
                      <div className="min-w-0 flex-1">
                        <div className="text-[11px] font-bold text-[#93c5fd]">
                          🔄 {L('Actualizador del Servidor (patch_mobile)', 'Server Updater (patch_mobile)', 'Actualizare Server (patch_mobile)')}
                        </div>
                        <div className="text-[9.5px] text-[#cbd5e1] truncate">
                          {patchSyncStatus || L('Descarga automática de .GLB, mapas y audio desde /shaiya/patch_mobile', 'Downloads .GLB costumes, maps and audio from /shaiya/patch_mobile', 'Descarcă .GLB, hărți și audio din /shaiya/patch_mobile')}
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={patchSyncBusy}
                        onClick={onSyncPatchMobile}
                        className="shaiya-btn px-2.5 py-1 text-[10.5px] font-semibold rounded-sm text-[#bfdbfe] shrink-0 disabled:opacity-50"
                      >
                        {patchSyncBusy
                          ? L('Actualizando...', 'Updating...', 'Actualizare...')
                          : L('Buscar Parches GLB', 'Sync patch_mobile', 'Sincronizează')}
                      </button>
                    </div>
                  )}

                  {customGlbCostumes.length === 0 ? (
                    <div className="shaiya-subbox p-5 text-center space-y-2 rounded-sm">
                      <div className="text-[11.5px] text-[#e5dcc5]">
                        {t('mall.glbNoSaved')}
                      </div>
                      <div className="text-[10px] text-[#cbb88c]">
                        {L(
                          'Acepta trajes en T-Pose / A-Pose con texturas PBR o esqueletos Mixamo/Blender.',
                          'Supports T-Pose / A-Pose meshes with PBR textures or Mixamo/Blender rigs.',
                          'Acceptă modele T-Pose / A-Pose cu texturi PBR sau schelete Mixamo/Blender.'
                        )}
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-[120px] overflow-y-auto shaiya-scroll pr-0.5">
                        {customGlbCostumes.map((glb) => {
                          const selected = selectedGlbEntry?.id === glb.id;
                          const equipped = appearance.customGlbCostume?.id === glb.id;
                          const kb = Math.max(1, Math.round(glb.sizeBytes / 1024));
                          const sizeLabel = kb >= 1024 ? `${(kb / 1024).toFixed(1)} MB` : `${kb} KB`;
                          return (
                            <div
                              key={glb.id}
                              onClick={() => setSelectedGlbId(glb.id)}
                              className={`flex items-center justify-between gap-2 p-1.5 rounded-sm border cursor-pointer ${
                                selected
                                  ? 'bg-[#2a2216] border-[#d8b057]'
                                  : 'bg-[#120f0c] border-[#4b3d25] hover:border-[#8e713c]'
                              }`}
                            >
                              <div className="min-w-0 flex-1">
                                <div className="text-[11px] text-[#f3e4be] font-medium truncate">
                                  {glb.name}
                                </div>
                                <div className="text-[9.5px] text-[#cbb88c] font-shaiya-num flex items-center gap-1.5">
                                  <span>{sizeLabel}</span>
                                  {equipped && <span className="text-[#4ade80] font-bold">EQ</span>}
                                </div>
                              </div>
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setSelectedGlbId(glb.id);
                                    onSelectCustomGlb?.(equipped ? null : glb.id);
                                  }}
                                  className="shaiya-btn px-2 py-0.5 text-[10px] rounded-sm font-semibold"
                                >
                                  {equipped ? t('common.remove') : t('common.equip')}
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onDeleteCustomGlb?.(glb.id);
                                  }}
                                  className="shaiya-btn px-1.5 py-0.5 text-[10px] rounded-sm text-[#fca5a5]"
                                  title={t('common.delete')}
                                >
                                  ×
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {selectedGlbEntry && onUpdateCustomGlb && (
                        <div className="shaiya-subbox p-2 rounded-sm space-y-1.5">
                          <div className="flex items-center justify-between text-[10.5px]">
                            <span className="font-semibold text-[#fde68a] truncate">
                              {t('mall.glbFitTitle')} · {selectedGlbEntry.name}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateCustomGlb(selectedGlbEntry.id, {
                                  scale: 1,
                                  offsetY: 0,
                                  rotYDeg: 0,
                                  rigMode: 'auto',
                                  hideBaseArmor: true,
                                  hideHead: true,
                                  weaponOffsetX: 0,
                                  weaponOffsetY: 0,
                                  weaponOffsetZ: 0,
                                  weaponRotX: 0,
                                  weaponRotY: 0,
                                  weaponRotZ: 0,
                                  weaponScale: 1,
                                  swapWeaponHand: false,
                                  shieldOffsetX: 0,
                                  shieldOffsetY: 0,
                                  shieldOffsetZ: 0,
                                  shieldRotX: 0,
                                  shieldRotY: 0,
                                  shieldRotZ: 0,
                                  shieldScale: 1,
                                  swapShieldHand: false,
                                  wingsOffsetX: 0,
                                  wingsOffsetY: 0,
                                  wingsOffsetZ: 0,
                                  wingsRotX: 0,
                                  wingsRotY: 0,
                                  wingsRotZ: 0,
                                  wingsScale: 1,
                                  faceLightIntensity: 1,
                                  faceLightY: 0,
                                  faceLightZ: -0.8,
                                  glbBrightness: 1.5,
                                  glbContrast: 1,
                                  glbSaturation: 1,
                                  glbColorHex: '#ffffff',
                                })
                              }
                              className="shaiya-btn px-2 py-0.5 text-[9.5px] rounded-sm"
                            >
                              {t('mall.glbLightReset')}
                            </button>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-3 gap-y-1.5 text-[10px]">
                            <div className="flex items-center gap-1">
                              <span className="text-[#cbb88c] w-14 shrink-0">{t('mall.glbScale')}</span>
                              <button
                                type="button"
                                onClick={() =>
                                  onUpdateCustomGlb(selectedGlbEntry.id, {
                                    scale: Math.round(Math.max(0.4, selectedGlbEntry.scale - 0.005) * 1000) / 1000,
                                  })
                                }
                                className="w-5 h-5 flex items-center justify-center rounded-sm border border-[#59472b] bg-[#16120d] text-[#fde68a] hover:border-[#d8b057] font-bold leading-none shrink-0"
                                aria-label={`- ${t('mall.glbScale')}`}
                              >
                                -
                              </button>
                              <input
                                type="range"
                                min={0.4}
                                max={2.0}
                                step={0.005}
                                value={selectedGlbEntry.scale}
                                onChange={(e) =>
                                  onUpdateCustomGlb(selectedGlbEntry.id, {
                                    scale: Number(e.target.value),
                                  })
                                }
                                className="flex-1 min-w-0 accent-[#d8b057]"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  onUpdateCustomGlb(selectedGlbEntry.id, {
                                    scale: Math.round(Math.min(2.0, selectedGlbEntry.scale + 0.005) * 1000) / 1000,
                                  })
                                }
                                className="w-5 h-5 flex items-center justify-center rounded-sm border border-[#59472b] bg-[#16120d] text-[#fde68a] hover:border-[#d8b057] font-bold leading-none shrink-0"
                                aria-label={`+ ${t('mall.glbScale')}`}
                              >
                                +
                              </button>
                              <span className="font-shaiya-num text-white w-11 text-right shrink-0">
                                {selectedGlbEntry.scale.toFixed(3)}x
                              </span>
                            </div>

                            <div className="flex items-center gap-1">
                              <span className="text-[#cbb88c] w-14 shrink-0">{L('Altura Y', 'Height Y', 'Înălțime Y')}</span>
                              <button
                                type="button"
                                onClick={() =>
                                  onUpdateCustomGlb(selectedGlbEntry.id, {
                                    offsetY: Math.round(Math.max(-0.5, selectedGlbEntry.offsetY - 0.005) * 1000) / 1000,
                                  })
                                }
                                className="w-5 h-5 flex items-center justify-center rounded-sm border border-[#59472b] bg-[#16120d] text-[#fde68a] hover:border-[#d8b057] font-bold leading-none shrink-0"
                                aria-label={`- ${L('Altura Y', 'Height Y', 'Înălțime Y')}`}
                              >
                                -
                              </button>
                              <input
                                type="range"
                                min={-0.5}
                                max={0.5}
                                step={0.005}
                                value={selectedGlbEntry.offsetY}
                                onChange={(e) =>
                                  onUpdateCustomGlb(selectedGlbEntry.id, {
                                    offsetY: Number(e.target.value),
                                  })
                                }
                                className="flex-1 min-w-0 accent-[#d8b057]"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  onUpdateCustomGlb(selectedGlbEntry.id, {
                                    offsetY: Math.round(Math.min(0.5, selectedGlbEntry.offsetY + 0.005) * 1000) / 1000,
                                  })
                                }
                                className="w-5 h-5 flex items-center justify-center rounded-sm border border-[#59472b] bg-[#16120d] text-[#fde68a] hover:border-[#d8b057] font-bold leading-none shrink-0"
                                aria-label={`+ ${L('Altura Y', 'Height Y', 'Înălțime Y')}`}
                              >
                                +
                              </button>
                              <span className="font-shaiya-num text-white w-11 text-right shrink-0">
                                {selectedGlbEntry.offsetY.toFixed(3)}
                              </span>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] pt-0.5">
                            <div className="flex flex-wrap items-center gap-1">
                              <span className="text-[#cbb88c]">{L('Giro:', 'Turn:', 'Rotire:')}</span>
                              {[-90, 0, 90, 180].map((deg) => (
                                <button
                                  key={deg}
                                  type="button"
                                  onClick={() =>
                                    onUpdateCustomGlb(selectedGlbEntry.id, { rotYDeg: deg })
                                  }
                                  className={`px-1.5 py-0.5 rounded-sm border font-shaiya-num ${
                                    selectedGlbEntry.rotYDeg === deg
                                      ? 'bg-[#2a3159] border-[#7888d4] text-white'
                                      : 'bg-[#120f0c] border-[#4b3d25] text-[#cbb88c]'
                                  }`}
                                >
                                  {deg}°
                                </button>
                              ))}
                              <button
                                type="button"
                                onClick={() =>
                                  onUpdateCustomGlb(selectedGlbEntry.id, {
                                    rotYDeg: Math.max(-180, Math.round(selectedGlbEntry.rotYDeg - 1)),
                                  })
                                }
                                className="w-5 h-5 flex items-center justify-center rounded-sm border border-[#59472b] bg-[#16120d] text-[#fde68a] hover:border-[#d8b057] font-bold leading-none shrink-0"
                                aria-label="- 1°"
                              >
                                -
                              </button>
                              <input
                                type="range"
                                min={-180}
                                max={180}
                                step={1}
                                value={selectedGlbEntry.rotYDeg}
                                onChange={(e) =>
                                  onUpdateCustomGlb(selectedGlbEntry.id, {
                                    rotYDeg: Number(e.target.value),
                                  })
                                }
                                className="w-20 sm:w-24 accent-[#d8b057]"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  onUpdateCustomGlb(selectedGlbEntry.id, {
                                    rotYDeg: Math.min(180, Math.round(selectedGlbEntry.rotYDeg + 1)),
                                  })
                                }
                                className="w-5 h-5 flex items-center justify-center rounded-sm border border-[#59472b] bg-[#16120d] text-[#fde68a] hover:border-[#d8b057] font-bold leading-none shrink-0"
                                aria-label="+ 1°"
                              >
                                +
                              </button>
                              <span className="font-shaiya-num text-white w-9 text-right">
                                {Math.round(selectedGlbEntry.rotYDeg)}°
                              </span>
                            </div>

                            <div className="flex items-center gap-1">
                              <span className="text-[#cbb88c]">Rig:</span>
                              {(
                                [
                                  ['auto', L('Animado', 'Animated', 'Animat')],
                                  ['rigid', L('Torso fijo', 'Rigid torso', 'Torso fix')],
                                ] as const
                              ).map(([mode, label]) => (
                                <button
                                  key={mode}
                                  type="button"
                                  onClick={() =>
                                    onUpdateCustomGlb(selectedGlbEntry.id, { rigMode: mode })
                                  }
                                  className={`px-1.5 py-0.5 rounded-sm border ${
                                    selectedGlbEntry.rigMode === mode
                                      ? 'bg-[#3e2f16] border-[#d8ad4c] text-[#fde68a]'
                                      : 'bg-[#120f0c] border-[#4b3d25] text-[#cbb88c]'
                                  }`}
                                >
                                  {label}
                                </button>
                              ))}
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-3 text-[10px] pt-0.5">
                            <label className="flex items-center gap-1.5 cursor-pointer text-[#e5dcc5]">
                              <input
                                type="checkbox"
                                checked={selectedGlbEntry.hideBaseArmor}
                                onChange={(e) =>
                                  onUpdateCustomGlb(selectedGlbEntry.id, {
                                    hideBaseArmor: e.target.checked,
                                  })
                                }
                                className="accent-[#d8b057]"
                              />
                              {L('Ocultar armadura base', 'Hide base armor', 'Ascunde armura de bază')}
                            </label>
                            <label className="flex items-center gap-1.5 cursor-pointer text-[#e5dcc5]">
                              <input
                                type="checkbox"
                                checked={selectedGlbEntry.hideHead}
                                onChange={(e) =>
                                  onUpdateCustomGlb(selectedGlbEntry.id, {
                                    hideHead: e.target.checked,
                                  })
                                }
                                className="accent-[#d8b057]"
                              />
                              {L('Ocultar cabeza/pelo (cuerpo completo)', 'Hide head/hair (full body)', 'Ascunde capul/părul (corp întreg)')}
                            </label>
                          </div>

                          {/* Ajuste en vivo de Arma, Escudo, Alas y Luz/Color de Cara */}
                          <div className="pt-1.5 mt-1 border-t border-[#4b3d24] space-y-1.5">
                            <div className="flex flex-wrap items-center justify-between gap-1.5 text-[10px]">
                              <div className="flex flex-wrap items-center gap-1">
                                {(
                                  [
                                    ['weapon', t('mall.glbTab.weapon')],
                                    ['shield', t('mall.glbTab.shield')],
                                    ['wings', t('mall.glbTab.wings')],
                                    ['face', t('mall.glbTab.light')],
                                  ] as const
                                ).map(([tabId, label]) => (
                                  <button
                                    key={tabId}
                                    type="button"
                                    onClick={() => setGlbEquipTab(tabId)}
                                    className={`px-2 py-0.5 rounded-sm border font-semibold ${
                                      glbEquipTab === tabId
                                        ? 'bg-[#2a3159] border-[#7888d4] text-white'
                                        : 'bg-[#120f0c] border-[#4b3d25] text-[#cbb88c] hover:text-white'
                                    }`}
                                  >
                                    {label}
                                  </button>
                                ))}
                              </div>

                              <div className="flex items-center gap-1.5">
                                {glbEquipTab === 'weapon' && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        onUpdateCustomGlb(selectedGlbEntry.id, {
                                          swapWeaponHand: !selectedGlbEntry.swapWeaponHand,
                                        })
                                      }
                                      className={`px-2 py-0.5 rounded-sm border text-[9.5px] font-semibold ${
                                        selectedGlbEntry.swapWeaponHand
                                          ? 'bg-[#2a3159] border-[#7888d4] text-white'
                                          : 'bg-[#120f0c] border-[#4b3d25] text-[#cbb88c]'
                                      }`}
                                    >
                                      {selectedGlbEntry.swapWeaponHand
                                        ? L('Mano: Invertida', 'Hand: Swapped', 'Mână: Inversată')
                                        : L('Mano: Auto', 'Hand: Auto', 'Mână: Auto')}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        onUpdateCustomGlb(selectedGlbEntry.id, {
                                          weaponOffsetX: 0,
                                          weaponOffsetY: 0,
                                          weaponOffsetZ: 0,
                                          weaponRotX: 0,
                                          weaponRotY: 0,
                                          weaponRotZ: 0,
                                          weaponScale: 1,
                                          swapWeaponHand: false,
                                        })
                                      }
                                      className="shaiya-btn px-1.5 py-0.5 text-[9.5px] rounded-sm"
                                    >
                                      {L('Reset Arma', 'Reset Weapon', 'Reset Armă')}
                                    </button>
                                  </>
                                )}

                                {glbEquipTab === 'shield' && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        onUpdateCustomGlb(selectedGlbEntry.id, {
                                          swapShieldHand: !(
                                            selectedGlbEntry.swapShieldHand ??
                                            selectedGlbEntry.swapWeaponHand ??
                                            false
                                          ),
                                        })
                                      }
                                      className={`px-2 py-0.5 rounded-sm border text-[9.5px] font-semibold ${
                                        (selectedGlbEntry.swapShieldHand ??
                                        selectedGlbEntry.swapWeaponHand)
                                          ? 'bg-[#2a3159] border-[#7888d4] text-white'
                                          : 'bg-[#120f0c] border-[#4b3d25] text-[#cbb88c]'
                                      }`}
                                    >
                                      {(selectedGlbEntry.swapShieldHand ??
                                      selectedGlbEntry.swapWeaponHand)
                                        ? L('Mano: Invertida', 'Hand: Swapped', 'Mână: Inversată')
                                        : L('Mano: Auto', 'Hand: Auto', 'Mână: Auto')}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        onUpdateCustomGlb(selectedGlbEntry.id, {
                                          shieldOffsetX: 0,
                                          shieldOffsetY: 0,
                                          shieldOffsetZ: 0,
                                          shieldRotX: 0,
                                          shieldRotY: 0,
                                          shieldRotZ: 0,
                                          shieldScale: 1,
                                          swapShieldHand: false,
                                        })
                                      }
                                      className="shaiya-btn px-1.5 py-0.5 text-[9.5px] rounded-sm"
                                    >
                                      {L('Reset Escudo', 'Reset Shield', 'Reset Scut')}
                                    </button>
                                  </>
                                )}

                                {glbEquipTab === 'wings' && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onUpdateCustomGlb(selectedGlbEntry.id, {
                                        wingsOffsetX: 0,
                                        wingsOffsetY: 0,
                                        wingsOffsetZ: 0,
                                        wingsRotX: 0,
                                        wingsRotY: 0,
                                        wingsRotZ: 0,
                                        wingsScale: 1,
                                      })
                                    }
                                    className="shaiya-btn px-1.5 py-0.5 text-[9.5px] rounded-sm"
                                  >
                                    {L('Reset Alas', 'Reset Wings', 'Reset Aripi')}
                                  </button>
                                )}

                                {glbEquipTab === 'face' && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onUpdateCustomGlb(selectedGlbEntry.id, {
                                        faceLightIntensity: 1,
                                        faceLightY: 0,
                                        faceLightZ: -0.8,
                                        glbBrightness: 1.5,
                                        glbContrast: 1,
                                        glbSaturation: 1,
                                        glbColorHex: '#ffffff',
                                      })
                                    }
                                    className="shaiya-btn px-1.5 py-0.5 text-[9.5px] rounded-sm"
                                  >
                                    {L('Reset Luz', 'Reset Light', 'Reset Lumină')}
                                  </button>
                                )}
                              </div>
                            </div>

                            {glbEquipTab === 'shield' && !appearance.shieldUrl && (
                              <div className="text-[9.5px] text-[#cbb88c]/90">
                                {L(
                                  'Equipa un escudo o arma secundaria en tu personaje para previsualizar el ajuste.',
                                  'Equip a shield or off-hand item to preview the adjustment.',
                                  'Echipează un scut pentru a previzualiza ajustarea.'
                                )}
                              </div>
                            )}
                            {glbEquipTab === 'wings' && !appearance.wingsId && (
                              <div className="text-[9.5px] text-[#cbb88c]/90">
                                {L(
                                  'Equipa unas alas desde tu Inventario o Item Mall para previsualizar el ajuste.',
                                  'Equip wings from Inventory or Item Mall to preview the adjustment.',
                                  'Echipează o pereche de aripi din Inventar sau Item Mall pentru previzualizare.'
                                )}
                              </div>
                            )}

                            {glbEquipTab === 'face' ? (
                              <div className="space-y-2 text-[10px]">
                                <div className="flex flex-wrap items-center gap-1">
                                  <span className="text-[#cbb88c] mr-0.5">Presets:</span>
                                  {(
                                    [
                                      [
                                        L('Por Defecto', 'Default', 'Implicit'),
                                        {
                                          faceLightIntensity: 1,
                                          faceLightY: 0,
                                          faceLightZ: -0.8,
                                          glbBrightness: 1.5,
                                          glbContrast: 1,
                                          glbSaturation: 1,
                                          glbColorHex: '#ffffff',
                                        },
                                      ],
                                      [
                                        L('Natural', 'Natural', 'Natural'),
                                        {
                                          faceLightIntensity: 0,
                                          glbBrightness: 1,
                                          glbContrast: 1,
                                          glbSaturation: 1,
                                          glbColorHex: '#ffffff',
                                        },
                                      ],
                                      [
                                        L('Cara +Luz', 'Face +Light', 'Față +Lumină'),
                                        {
                                          faceLightIntensity: 1.2,
                                          glbBrightness: 1.15,
                                          glbContrast: 1.05,
                                          glbSaturation: 1.05,
                                          glbColorHex: '#fff5ea',
                                        },
                                      ],
                                      [
                                        L('Sol Cálido', 'Warm Sun', 'Soare Cald'),
                                        {
                                          faceLightIntensity: 1.35,
                                          glbBrightness: 1.2,
                                          glbContrast: 1.12,
                                          glbSaturation: 1.15,
                                          glbColorHex: '#ffe2bd',
                                        },
                                      ],
                                      [
                                        L('Contraste+', 'Contrast+', 'Contrast+'),
                                        {
                                          faceLightIntensity: 0.9,
                                          glbBrightness: 1.1,
                                          glbContrast: 1.35,
                                          glbSaturation: 1.15,
                                          glbColorHex: '#ffffff',
                                        },
                                      ],
                                      [
                                        L('Frío', 'Cool', 'Rece'),
                                        {
                                          faceLightIntensity: 1.1,
                                          glbBrightness: 1.12,
                                          glbContrast: 1.08,
                                          glbSaturation: 0.95,
                                          glbColorHex: '#d4e6ff',
                                        },
                                      ],
                                    ] as const
                                  ).map(([label, preset]) => (
                                    <button
                                      key={label}
                                      type="button"
                                      onClick={() => onUpdateCustomGlb(selectedGlbEntry.id, preset)}
                                      className="px-1.5 py-0.5 rounded-sm border bg-[#16120d] border-[#59472b] text-[#e7d8b5] hover:border-[#d8b057] hover:text-white"
                                    >
                                      {label}
                                    </button>
                                  ))}
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-3 gap-y-1.5">
                                  {(
                                    [
                                      ['faceLightIntensity', t('mall.glbFaceLight'), 0, 2.5, 0.01, 1, 2],
                                      ['faceLightY', L('Altura Luz', 'Light Y', 'Lumină Y'), -0.5, 0.5, 0.005, 0, 3],
                                      ['faceLightZ', L('Frente Luz', 'Light Z', 'Lumină Z'), -0.8, 0.8, 0.005, -0.8, 3],
                                      ['glbBrightness', t('mall.glbBrightness'), 0.3, 2.5, 0.01, 1.5, 2],
                                      ['glbContrast', t('mall.glbContrast'), 0.4, 2.2, 0.01, 1, 2],
                                      ['glbSaturation', t('mall.glbSaturation'), 0, 2.0, 0.01, 1, 2],
                                    ] as const
                                  ).map(([field, label, min, max, step, defVal, dec]) => {
                                    const val = (selectedGlbEntry[field] as number | undefined) ?? defVal;
                                    const clampStep = (next: number) =>
                                      Math.round(Math.max(min, Math.min(max, next)) * 1000) / 1000;
                                    return (
                                      <div key={field} className="flex items-center gap-1">
                                        <span className="text-[#cbb88c] w-16 shrink-0">{label}</span>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            onUpdateCustomGlb(selectedGlbEntry.id, {
                                              [field]: clampStep(val - step),
                                            })
                                          }
                                          className="w-5 h-5 flex items-center justify-center rounded-sm border border-[#59472b] bg-[#16120d] text-[#fde68a] hover:border-[#d8b057] font-bold leading-none shrink-0"
                                          aria-label={`- ${label}`}
                                        >
                                          -
                                        </button>
                                        <input
                                          type="range"
                                          min={min}
                                          max={max}
                                          step={step}
                                          value={val}
                                          onChange={(e) =>
                                            onUpdateCustomGlb(selectedGlbEntry.id, {
                                              [field]: Number(e.target.value),
                                            })
                                          }
                                          className="flex-1 min-w-0 accent-[#f59e0b]"
                                        />
                                        <button
                                          type="button"
                                          onClick={() =>
                                            onUpdateCustomGlb(selectedGlbEntry.id, {
                                              [field]: clampStep(val + step),
                                            })
                                          }
                                          className="w-5 h-5 flex items-center justify-center rounded-sm border border-[#59472b] bg-[#16120d] text-[#fde68a] hover:border-[#d8b057] font-bold leading-none shrink-0"
                                          aria-label={`+ ${label}`}
                                        >
                                          +
                                        </button>
                                        <span className="font-shaiya-num text-white w-11 text-right shrink-0">
                                          {val.toFixed(dec)}
                                        </span>
                                      </div>
                                    );
                                  })}
                                </div>

                                <div className="flex flex-wrap items-center gap-1 pt-0.5">
                                  <span className="text-[#cbb88c] mr-0.5">{t('mall.glbTintColor')}</span>
                                  {(
                                    [
                                      ['#ffffff', L('Normal', 'White', 'Alb')],
                                      ['#ffe5cc', L('Piel', 'Warm', 'Cald')],
                                      ['#ffd79a', t('mall.glbColor.gold')],
                                      ['#ffd2df', t('mall.glbColor.rose')],
                                      ['#d4e6ff', t('mall.glbColor.cool')],
                                      ['#b8c2d6', L('Sombra', 'Shadow', 'Umbră')],
                                    ] as const
                                  ).map(([hex, label]) => {
                                    const active =
                                      (selectedGlbEntry.glbColorHex ?? '#ffffff').toLowerCase() === hex;
                                    return (
                                      <button
                                        key={hex}
                                        type="button"
                                        onClick={() =>
                                          onUpdateCustomGlb(selectedGlbEntry.id, { glbColorHex: hex })
                                        }
                                        className={`flex items-center gap-1 px-1.5 py-0.5 rounded-sm border text-[9.5px] ${
                                          active
                                            ? 'bg-[#2a3159] border-[#7888d4] text-white font-semibold'
                                            : 'bg-[#120f0c] border-[#4b3d25] text-[#cbb88c] hover:text-white'
                                        }`}
                                      >
                                        <span
                                          className="w-2.5 h-2.5 rounded-sm border border-black/60 inline-block shrink-0"
                                          style={{ backgroundColor: hex }}
                                        />
                                        {label}
                                      </button>
                                    );
                                  })}
                                  <label className="flex items-center gap-1 px-1.5 py-0.5 rounded-sm border border-[#4b3d25] bg-[#120f0c] text-[#cbb88c] hover:text-white cursor-pointer text-[9.5px]">
                                    <span>{L('Otro', 'Custom', 'Altul')}</span>
                                    <input
                                      type="color"
                                      value={selectedGlbEntry.glbColorHex ?? '#ffffff'}
                                      onChange={(e) =>
                                        onUpdateCustomGlb(selectedGlbEntry.id, {
                                          glbColorHex: e.target.value,
                                        })
                                      }
                                      className="w-4 h-4 bg-transparent border-0 p-0 cursor-pointer"
                                    />
                                  </label>
                                </div>
                              </div>
                            ) : (
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-3 gap-y-1.5 text-[10px]">
                                {(glbEquipTab === 'weapon'
                                  ? ([
                                      ['weaponOffsetX', L('Arma X', 'Weapon X', 'Armă X'), -0.45, 0.45, 0.002, 3],
                                      ['weaponOffsetY', L('Arma Y', 'Weapon Y', 'Armă Y'), -0.45, 0.45, 0.002, 3],
                                      ['weaponOffsetZ', L('Arma Z', 'Weapon Z', 'Armă Z'), -0.45, 0.45, 0.002, 3],
                                      ['weaponScale', L('Escala Arma', 'Wpn Scale', 'Scară Armă'), 0.4, 2.2, 0.01, 2],
                                      ['weaponRotX', 'Rot X', -180, 180, 1, 0],
                                      ['weaponRotY', 'Rot Y', -180, 180, 1, 0],
                                      ['weaponRotZ', 'Rot Z', -180, 180, 1, 0],
                                    ] as const)
                                  : glbEquipTab === 'shield'
                                    ? ([
                                        ['shieldOffsetX', L('Escudo X', 'Shield X', 'Scut X'), -0.6, 0.6, 0.002, 3],
                                        ['shieldOffsetY', L('Escudo Y', 'Shield Y', 'Scut Y'), -0.6, 0.6, 0.002, 3],
                                        ['shieldOffsetZ', L('Escudo Z', 'Shield Z', 'Scut Z'), -0.6, 0.6, 0.002, 3],
                                        ['shieldScale', L('Escala Esc.', 'Shd Scale', 'Scară Scut'), 0.3, 2.5, 0.01, 2],
                                        ['shieldRotX', 'Rot X', -180, 180, 1, 0],
                                        ['shieldRotY', 'Rot Y', -180, 180, 1, 0],
                                        ['shieldRotZ', 'Rot Z', -180, 180, 1, 0],
                                      ] as const)
                                    : ([
                                        ['wingsOffsetX', L('Alas X', 'Wings X', 'Aripi X'), -1.2, 1.2, 0.002, 3],
                                        ['wingsOffsetY', L('Alas Y', 'Wings Y', 'Aripi Y'), -1.2, 1.2, 0.002, 3],
                                        ['wingsOffsetZ', L('Alas Z', 'Wings Z', 'Aripi Z'), -1.2, 1.2, 0.002, 3],
                                        ['wingsScale', L('Escala Alas', 'Wings Scale', 'Scară Aripi'), 0.3, 2.5, 0.01, 2],
                                        ['wingsRotX', 'Rot X', -180, 180, 1, 0],
                                        ['wingsRotY', 'Rot Y', -180, 180, 1, 0],
                                        ['wingsRotZ', 'Rot Z', -180, 180, 1, 0],
                                      ] as const)
                                ).map(([field, label, min, max, step, dec]) => {
                                  const isScaleField =
                                    field === 'weaponScale' ||
                                    field === 'shieldScale' ||
                                    field === 'wingsScale';
                                  const val =
                                    (selectedGlbEntry[field] as number | undefined) ??
                                    (isScaleField ? 1 : 0);
                                  const clampStep = (next: number) =>
                                    Math.round(Math.max(min, Math.min(max, next)) * 1000) / 1000;
                                  return (
                                    <div key={field} className="flex items-center gap-1">
                                      <span className="text-[#cbb88c] w-16 shrink-0">{label}</span>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          onUpdateCustomGlb(selectedGlbEntry.id, {
                                            [field]: clampStep(val - step),
                                          })
                                        }
                                        className="w-5 h-5 flex items-center justify-center rounded-sm border border-[#59472b] bg-[#16120d] text-[#fde68a] hover:border-[#d8b057] font-bold leading-none shrink-0"
                                        aria-label={`- ${label}`}
                                      >
                                        -
                                      </button>
                                      <input
                                        type="range"
                                        min={min}
                                        max={max}
                                        step={step}
                                        value={val}
                                        onChange={(e) =>
                                          onUpdateCustomGlb(selectedGlbEntry.id, {
                                            [field]: Number(e.target.value),
                                          })
                                        }
                                        className="flex-1 min-w-0 accent-[#60a5fa]"
                                      />
                                      <button
                                        type="button"
                                        onClick={() =>
                                          onUpdateCustomGlb(selectedGlbEntry.id, {
                                            [field]: clampStep(val + step),
                                          })
                                        }
                                        className="w-5 h-5 flex items-center justify-center rounded-sm border border-[#59472b] bg-[#16120d] text-[#fde68a] hover:border-[#d8b057] font-bold leading-none shrink-0"
                                        aria-label={`+ ${label}`}
                                      >
                                        +
                                      </button>
                                      <span className="font-shaiya-num text-white w-11 text-right shrink-0">
                                        {dec === 0 ? `${Math.round(val)}°` : val.toFixed(dec)}
                                      </span>
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        </div>
                      )}
                    </>
                  )}

                  <div className="flex items-center justify-end gap-1.5 pt-1 border-t border-[#4b3d24]">
                    {selectedGlbEntry && (
                      <button
                        type="button"
                        onClick={() =>
                          onSelectCustomGlb?.(
                            appearance.customGlbCostume?.id === selectedGlbEntry.id
                              ? null
                              : selectedGlbEntry.id
                          )
                        }
                        className="shaiya-btn px-3 py-1 text-[11px] rounded-sm font-semibold"
                      >
                        {appearance.customGlbCostume?.id === selectedGlbEntry.id
                          ? L('Quitar del personaje', 'Unequip', 'Scoate costumul')
                          : L('Equipar en mundo', 'Equip in world', 'Echipează în lume')}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onClose('mall')}
                      className="shaiya-btn px-3 py-1 text-[11px] rounded-sm"
                    >
                      {t('common.close')}
                    </button>
                  </div>
                </div>
              ) : (
                <>

              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={mallSearch}
                  onChange={(e) => setMallSearch(e.target.value)}
                  placeholder={t('mall.searchPlaceholder')}
                  className="flex-1 shaiya-subbox px-2 py-1 text-[11px] text-white placeholder-[#8e7d60] focus:outline-none focus:border-[#d8b057]"
                />
                <span className="text-[10px] font-shaiya-num text-[#cbb88c] shrink-0">
                  {filteredMall.length} {L('prod.', 'items', 'prod.')}
                </span>
              </div>

              {/* 2–3 Column Product Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5 max-h-[210px] overflow-y-auto shaiya-scroll pr-0.5">
                {filteredMall.length === 0 && (
                  <div className="col-span-full py-6 text-center text-[11px] text-[#cbb88b]">
                    {L('Sin coincidencias en esta pestaña.', 'No matching items in this tab.', 'Nicio potrivire în această filă.')}
                  </div>
                )}
                {filteredMall.map((item) => {
                  const selected = selectedMallItem?.id === item.id;
                  const reqLvl = item.reqLevel ?? 1;
                  const itemEquipped =
                    (item.wingsId && appearance.wingsId === item.wingsId) ||
                    (item.costumeId && appearance.costumeId === item.costumeId) ||
                    (item.petId && appearance.petId === item.petId) ||
                    (item.mountId && appearance.mounted && appearance.mountId === item.mountId);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setSelectedMallId(item.id)}
                      className={`flex items-center gap-2 p-1.5 rounded-sm border text-left transition-colors ${
                        selected
                          ? 'bg-[#2a2216] border-[#d8b057]'
                          : 'bg-[#120f0c] border-[#4b3d25] hover:border-[#8e713c]'
                      }`}
                    >
                      <div
                        className="w-9 h-9 shrink-0 rounded-sm border border-[#725a30] flex items-center justify-center overflow-hidden p-0.5"
                        style={{ backgroundColor: '#1b1610' }}
                      >
                        <ItemSpriteIcon
                          sheet={item.spriteSheet}
                          cell={item.spriteCell}
                          accent={item.accent}
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-[11px] text-[#e2b95b] font-medium truncate">
                          {translateItemName(item.name, lang)}
                        </div>
                        <div className="flex items-center justify-between text-[10px] gap-1">
                          <span className="text-white font-shaiya-num truncate">
                            {item.price === 0 ? '0 AP' : `${item.price.toLocaleString()} AP`}
                          </span>
                          {itemEquipped ? (
                            <span className="text-[9.5px] font-bold text-[#4ade80] shrink-0">EQ</span>
                          ) : reqLvl > 1 ? (
                            <span className="text-[#ef4444] font-semibold shrink-0">( {t('common.levelShort')} {reqLvl} )</span>
                          ) : (
                            item.bundleItems && item.bundleItems.length > 1 && (
                              <span className="text-[#93c5fd] font-shaiya-num shrink-0">
                                {item.bundleItems.length} {L('obj.', 'items', 'ob.')}
                              </span>
                            )
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Bundle Preview Panel (up to 24 bundled items in 4 columns) */}
              {selectedMallItem && (
                <div className="shaiya-subbox p-2 rounded-sm space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-bold text-[#fde68a] truncate">
                      {translateItemName(selectedMallItem.name, lang)}
                      {selectedMallItem.productCode ? ` · ${selectedMallItem.productCode}` : ''}
                    </span>
                    <span className="text-[10px] text-[#cbb88c] shrink-0">
                      {selectedMallItem.bundleItems && selectedMallItem.bundleItems.length > 0
                        ? L(
                            `Incluye (${selectedMallItem.bundleItems.length} objetos)`,
                            `Includes (${selectedMallItem.bundleItems.length} items)`,
                            `Include (${selectedMallItem.bundleItems.length} obiecte)`
                          )
                        : L('Artículo individual', 'Single item', 'Articol individual')}
                    </span>
                  </div>
                  {selectedMallItem.bundleItems && selectedMallItem.bundleItems.length > 0 ? (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-1 max-h-[82px] overflow-y-auto shaiya-scroll pr-0.5">
                      {selectedMallItem.bundleItems.slice(0, 24).map((bi, bIdx) => (
                        <div
                          key={`${bi.itemId}-${bIdx}`}
                          className="flex items-center gap-1.5 px-1.5 py-0.5 rounded-sm bg-black/50 border border-[#4a3c23] text-[9.5px]"
                          title={`${translateItemName(bi.name, lang)} x${bi.qty}`}
                        >
                          <div className="w-5 h-5 shrink-0 flex items-center justify-center overflow-hidden">
                            <ItemSpriteIcon sheet={bi.spriteSheet} cell={bi.spriteCell} accent="#d8b760" />
                          </div>
                          <span className="truncate text-[#e5dcc5] flex-1">{translateItemName(bi.name, lang)}</span>
                          {bi.qty > 1 && (
                            <span className="font-shaiya-num text-[#ffd86b] shrink-0">x{bi.qty}</span>
                          )}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-[10.5px] text-[#cbb88c] leading-snug">
                      {translateItemDescription(selectedMallItem.description, lang)}
                    </p>
                  )}
                </div>
              )}

              {/* Action Footer + Gift Modal */}
              {giftModalOpen && selectedMallItem && (
                <div className="shaiya-subbox p-2 rounded-sm border border-[#d8b057] flex items-center gap-1.5">
                  <input
                    type="text"
                    value={giftTargetInput}
                    onChange={(e) => setGiftTargetInput(e.target.value)}
                    placeholder={t('mall.giftToPlaceholder')}
                    className="flex-1 min-w-0 px-2 py-1 rounded-sm bg-[#120e09] border border-[#6e562b] text-[11px] text-white"
                  />
                  <button
                    type="button"
                    disabled={!giftTargetInput.trim() || player.apPoints < selectedMallItem.price}
                    onClick={() => {
                      onGiftMallItem?.(selectedMallItem, giftTargetInput.trim());
                      setGiftTargetInput('');
                      setGiftModalOpen(false);
                    }}
                    className="shaiya-btn px-2.5 py-1 text-[10.5px] rounded-sm font-semibold disabled:opacity-40"
                  >
                    {t('common.send')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setGiftModalOpen(false)}
                    className="shaiya-btn px-2 py-1 text-[10.5px] rounded-sm"
                  >
                    {t('common.cancel')}
                  </button>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-end gap-1.5 pt-1 border-t border-[#4b3d24]">
                {isSelectedCosmetic && selectedMallItem && (
                  <button
                    type="button"
                    onClick={() => onBuyMallItem(selectedMallItem, true)}
                    className="shaiya-btn px-3 py-1 text-[11px] rounded-sm font-semibold"
                  >
                    {isSelectedCosmeticEquipped
                      ? t('common.remove')
                      : L('Equipar ahora', 'Equip now', 'Echipează acum')}
                  </button>
                )}
                {selectedMallItem?.productCode && onGiftMallItem && (
                  <button
                    type="button"
                    disabled={player.apPoints < selectedMallItem.price}
                    onClick={() => setGiftModalOpen((v) => !v)}
                    className="shaiya-btn px-3 py-1 text-[11px] rounded-sm disabled:opacity-40"
                  >
                    {t('mall.giftBtn')}
                  </button>
                )}
                <button
                  type="button"
                  disabled={!selectedMallItem || player.apPoints < selectedMallItem.price}
                  onClick={() => selectedMallItem && onBuyMallItem(selectedMallItem, false)}
                  className="shaiya-btn px-3 py-1 text-[11px] rounded-sm font-semibold disabled:opacity-40"
                >
                  {isSelectedCosmetic
                    ? L('Comprar / Bolsa', 'Buy / Bag', 'Cumpără / Sac')
                    : t('common.buy')}
                </button>
                <button
                  type="button"
                  onClick={() => onClose('mall')}
                  className="shaiya-btn px-3 py-1 text-[11px] rounded-sm"
                >
                  {t('common.close')}
                </button>
              </div>
                </>
              )}
            </div>
          </div>
        </WindowFrame>
      )}

      {/* 3. SKILL [K] */}
      {windowStates.skill === 'open' && (
        <WindowFrame
          id="skill"
          title={`${t('dock.skill')} · ${translateClassName(player.className, lang)} [K]`}
          iconSrc="/shaiya/ui/dock_skill.png"
          zIndex={getZ('skill')}
          defaultPos={{ x: Math.max(40, window.innerWidth - 335), y: 175 }}
          widthClass="w-[310px]"
          onFocus={onFocus}
          onMinimize={onMinimize}
          onClose={onClose}
        >
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2 text-[11px]">
              <span className="text-[#c5b38c] truncate">
                {t('status.classLabel')}:{' '}
                <strong className="text-[#f3cf72]">{translateClassName(player.className, lang)}</strong>
              </span>
              <div className="flex items-center gap-1.5 shrink-0">
                <span className="text-[#d8b760]">{t('skill.pointsLabel')}</span>
                <span className="shaiya-subbox px-2.5 py-0.5 font-shaiya-num text-[#fde68a] font-bold">
                  {player.usableSkillPoints} {t('common.pointsShort')}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-[28px_1fr] gap-1.5">
              {/* Vertical Category Tabs (Passive / Basic / Combat / Special) */}
              <div className="flex flex-col gap-1">
                {SKILL_TABS.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSkillTab(cat)}
                    className={`py-2 px-0.5 rounded-sm border text-[10px] leading-none flex items-center justify-center [writing-mode:vertical-rl] rotate-180 ${
                      skillTab === cat
                        ? 'bg-[#463620] border-[#d3aa52] text-[#fff2cc] font-semibold'
                        : 'bg-[#17130f] border-[#4b3c23] text-[#ab9b7b]'
                    }`}
                  >
                    {t(`skill.tab.${cat}`)}
                  </button>
                ))}
              </div>

              {/* Skill List */}
              <div className="space-y-1.5 max-h-[280px] overflow-y-auto shaiya-scroll pr-0.5">
                {skills
                  .filter((s) => s.category === skillTab)
                  .map((sk) => {
                    const skLoc = translateSkill(sk, lang);
                    const canUpgrade = player.usableSkillPoints >= sk.pointCost;
                    const reachLabel =
                      sk.combatMode === 'melee'
                        ? L(`Cuerpo (${sk.rangeMeters}m)`, `Melee (${sk.rangeMeters}m)`, `Apropiere (${sk.rangeMeters}m)`)
                        : sk.rangeMeters > 0
                          ? `${sk.rangeMeters}m`
                          : sk.combatMode === 'heal'
                            ? L('Curación', 'Heal', 'Vindecare')
                            : L('Pasiva/Aura', 'Passive/Aura', 'Pasivă/Aură');
                    const powerLabel =
                      sk.damageBase > 0
                        ? L(`Daño ${sk.damageBase}`, `Dmg ${sk.damageBase}`, `Daune ${sk.damageBase}`)
                        : sk.healAmount
                          ? `+${sk.healAmount} HP`
                          : sk.buffAtk
                            ? `+${sk.buffAtk} ATK`
                            : sk.buffDef
                              ? `+${sk.buffDef} DEF`
                              : null;

                    return (
                      <div
                        key={sk.id}
                        className="flex items-center gap-2 p-1.5 shaiya-subbox rounded-sm"
                        title={skLoc.description}
                      >
                        <button
                          type="button"
                          onClick={() => onCastSkill(sk.id)}
                          className="relative w-10 h-10 shrink-0 rounded-sm bg-[#16120d] border border-[#7c6335] flex items-center justify-center hover:border-[#f0c766] overflow-hidden"
                          title={L('Usar habilidad', 'Use skill', 'Folosește abilitatea')}
                        >
                          <SkillArtIcon kind={sk.iconKind} accent={sk.accent} iconId={sk.skillIconId} />
                          <span className="absolute bottom-0 right-0.5 text-[9px] font-shaiya-num font-bold text-[#fde68a] bg-black/80 px-0.5 rounded-tl">
                            {sk.level}
                          </span>
                        </button>

                        <div className="min-w-0 flex-1">
                          <div className="text-[11.5px] font-medium text-[#f5ecd8] truncate">
                            {skLoc.name} <span className="text-[#f3cf72] text-[10px]">Lv{sk.level}</span>
                          </div>
                          <div className="text-[10px] text-[#e05a5a] truncate">
                            {t('common.levelShort')}{sk.reqLevel} · <span className="text-[#c5b38c]">{reachLabel}</span>
                            {powerLabel ? <span className="text-[#86efac]"> · {powerLabel}</span> : null}
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 text-[9.5px] font-shaiya-num mt-0.5">
                            {sk.mpCost > 0 && <span className="text-[#7dd3fc]">MP {sk.mpCost}</span>}
                            {sk.spCost > 0 && <span className="text-[#fde047]">SP {sk.spCost}</span>}
                            {sk.mpCost === 0 && sk.spCost === 0 && (
                              <span className="text-[#94a3b8]">{L('Sin costo MP/SP', 'No MP/SP cost', 'Fără cost MP/SP')}</span>
                            )}
                            <span className="text-[#d8b760]">
                              · {t('skill.upgradeBtn')}: {sk.pointCost} {t('common.pointsShort')}
                            </span>
                          </div>
                        </div>

                        <div className="flex flex-col items-end gap-1 shrink-0">
                          <button
                            type="button"
                            disabled={!canUpgrade}
                            onClick={() => onUpgradeSkill(sk.id)}
                            className={`w-6 h-6 shaiya-btn text-[10px] flex items-center justify-center rounded-sm shrink-0 ${
                              !canUpgrade ? 'opacity-40 cursor-not-allowed' : ''
                            }`}
                            title={
                              canUpgrade
                                ? L(`Subir nivel (${sk.pointCost} pt)`, `Upgrade (${sk.pointCost} pt)`, `Crește nivelul (${sk.pointCost} pct)`)
                                : L(`Requiere ${sk.pointCost} pt`, `Requires ${sk.pointCost} pt`, `Necesită ${sk.pointCost} pct`)
                            }
                          >
                            ▲
                          </button>
                          {onAssignSkillSlot && (
                            <select
                              aria-label={t('skill.assignBtn')}
                              value={(() => {
                                const curIdx = hotbarSlots.indexOf(sk.id);
                                return curIdx >= 0 ? String(curIdx) : '';
                              })()}
                              onChange={(e) => {
                                const val = e.target.value;
                                if (val !== '') {
                                  onAssignSkillSlot(sk.id, Number(val));
                                }
                              }}
                              title={L('Asignar habilidad a casilla (1-20)', 'Assign skill to slot (1-20)', 'Atribuie abilitatea unui slot (1-20)')}
                              className="w-11 bg-[#14100b] border border-[#5a4726] rounded-sm text-[9px] font-shaiya-num text-[#f3cf72] px-0.5 py-0.5"
                            >
                              <option value="">+{t('skill.assignBtn')}</option>
                              {Array.from({ length: 20 }, (_, sIdx) => (
                                <option key={sIdx} value={String(sIdx)}>
                                  #{sIdx + 1}
                                </option>
                              ))}
                            </select>
                          )}
                        </div>
                      </div>
                    );
                  })}
              </div>
            </div>
          </div>
        </WindowFrame>
      )}

      {/* 4. INVENTORY [I] — GAMEUSA PAPERDOLL + BAGS 1-5 + INSPECTOR */}
      {windowStates.inventory === 'open' && (() => {
        const bagItemsSource = filteredInventory.filter((item) => {
          if (invBagNum === 0) return !item.equipped;
          const b = item.bag ?? 1;
          if (item.equipped && b === 0) return false;
          return b === invBagNum || (invBagNum === 1 && b === 0 && !item.equipped);
        });
        const useFixedBagCoords = invBagNum >= 1 && invFilter === 'all';
        const totalBagPages = useFixedBagCoords ? 1 : Math.max(1, Math.ceil(bagItemsSource.length / 24));
        const safeInvPage = Math.min(invPage, totalBagPages - 1);
        const gridSlots: (InventoryItem | undefined)[] = Array.from({ length: 24 }, (_, cellIdx) => {
          if (useFixedBagCoords) {
            const exact = bagItemsSource.find((it) => it.bagSlot === cellIdx);
            if (exact) return exact;
            const unindexed = bagItemsSource.filter(
              (it) => typeof it.bagSlot !== 'number' || it.bagSlot < 0 || it.bagSlot >= 24
            );
            let freePos = 0;
            for (let s = 0; s < cellIdx; s++) {
              if (!bagItemsSource.some((it) => it.bagSlot === s)) freePos++;
            }
            if (!bagItemsSource.some((it) => it.bagSlot === cellIdx)) {
              return unindexed[freePos];
            }
            return undefined;
          }
          return bagItemsSource[safeInvPage * 24 + cellIdx];
        });

        const insp =
          inventory.find((i) => i.id === inspectedInvId) ??
          inventory.find((i) => i.equipped) ??
          inventory[0] ??
          null;
        const inspIsGear =
          insp &&
          (insp.kind === 'weapon' || insp.kind === 'shield' || insp.kind === 'armor' || insp.kind === 'helmet');

        return (
        <WindowFrame
          id="inventory"
          title={t('win.inventory')}
          iconSrc="/shaiya/ui/dock_inventory.png"
          zIndex={getZ('inventory')}
          defaultPos={{ x: 54, y: 88 }}
          widthClass="w-[min(595px,96vw)]"
          onFocus={onFocus}
          onMinimize={onMinimize}
          onClose={onClose}
        >
          <div className="grid grid-cols-1 min-[540px]:grid-cols-[248px_1fr] gap-2.5 items-start">
            {/* LEFT COLUMN: AUTHENTIC GAMEUSA INVENTORY PANEL (17-SLOT PAPERDOLL + TABS I..V + 6x4 BAG + GOLD) */}
            <div className="w-[248px] max-w-full mx-auto shrink-0 select-none">
              <div className="relative w-full aspect-[254/509] rounded-sm overflow-hidden border border-[#7c6334] shadow-[0_6px_20px_rgba(0,0,0,0.85)]">
                <img
                  src="/shaiya/ui/inven_panel.png"
                  alt={t('win.inventory')}
                  className="w-full h-full object-fill block pointer-events-none select-none"
                  draggable={false}
                />

                {/* 17 Equipment Slots aligned over GameUSA silhouette */}
                {EQUIP_DOLL_SLOTS.map((es) => {
                  const slotLabel = t(es.labelKey);
                  const eqItem = resolveEquipDollItem(inventory, es);
                  const isSel = Boolean(eqItem && insp?.id === eqItem.id);
                  return (
                    <button
                      key={`eqdoll-${es.slot}`}
                      type="button"
                      onClick={() => {
                        if (!eqItem) return;
                        setInspectedInvId(eqItem.id);
                        onUseInventoryItem(eqItem.id);
                      }}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        if (eqItem) setInspectedInvId(eqItem.id);
                      }}
                      style={{
                        left: `${es.xPct}%`,
                        top: `${es.yPct}%`,
                        width: `${es.wPct}%`,
                        height: `${es.hPct}%`,
                        transform: 'translate(-50%, -50%)',
                      }}
                      title={
                        eqItem
                          ? `${slotLabel}: ${translateItemName(eqItem.name, lang)} (${L('Clic para quitar', 'Click to unequip', 'Clic pentru a scoate')})`
                          : `${slotLabel} (${L('Vacío', 'Empty', 'Gol')})`
                      }
                      className={`absolute rounded-[2px] flex items-center justify-center transition-all ${
                        eqItem
                          ? isSel
                            ? 'ring-2 ring-[#fde047] bg-[#1c160c]/80'
                            : 'ring-1 ring-[#d8b057]/75 bg-[#120e09]/70 hover:ring-[#fde68a]'
                          : 'bg-transparent hover:bg-white/10'
                      }`}
                    >
                      {eqItem && (
                        <>
                          <div className="w-[88%] h-[88%] flex items-center justify-center overflow-hidden">
                            <ItemSpriteIcon
                              sheet={eqItem.spriteSheet}
                              cell={eqItem.spriteCell}
                              accent={eqItem.accent}
                            />
                          </div>
                          {(eqItem.enchantLevel ?? 0) > 0 && (
                            <span className="absolute -bottom-1 -right-0.5 px-0.5 rounded bg-black/90 text-[7px] font-bold font-shaiya-num text-[#4ade80] leading-none">
                              +{eqItem.enchantLevel}
                            </span>
                          )}
                        </>
                      )}
                    </button>
                  );
                })}

                {/* Roman Numeral Bag Tabs I..V aligned directly on inven_panel.png */}
                <div
                  className="absolute grid grid-cols-5"
                  style={{ left: '4.5%', top: '56.4%', width: '91%', height: '5.1%' }}
                >
                  {([1, 2, 3, 4, 5] as const).map((b) => {
                    const active = invBagNum === b;
                    return (
                      <button
                        key={`inven-tab-${b}`}
                        type="button"
                        onClick={() => {
                          setInvBagNum(b);
                          setInvPage(0);
                        }}
                        title={`${L('Bolsa', 'Bag', 'Sac')} ${b}`}
                        className={`h-full transition-colors ${
                          active
                            ? 'bg-[#e8b954]/25 border-b-2 border-[#fde047] shadow-[inset_0_0_8px_rgba(253,224,71,0.3)]'
                            : 'hover:bg-white/10'
                        }`}
                      />
                    );
                  })}
                </div>

                {/* 6x4 Bag Grid (24 Slots) aligned directly over dark sockets */}
                <div
                  className="absolute grid grid-cols-6 grid-rows-4 gap-[2px]"
                  style={{ left: '4.6%', top: '61.7%', width: '90.8%', height: '29.6%' }}
                >
                  {gridSlots.map((item, cIdx) => {
                    const selected = Boolean(item && insp?.id === item.id);
                    return (
                      <button
                        key={item ? `${item.id}-${cIdx}` : `empty-${cIdx}`}
                        type="button"
                        onClick={() => {
                          if (!item) return;
                          setInspectedInvId(item.id);
                          onUseInventoryItem(item.id);
                        }}
                        onContextMenu={(e) => {
                          e.preventDefault();
                          if (item) setInspectedInvId(item.id);
                        }}
                        title={
                          item
                            ? `${translateItemName(item.name, lang)} — ${translateItemDescription(item.description, lang)}`
                            : L('Ranura vacía', 'Empty slot', 'Slot gol')
                        }
                        className={`relative w-full h-full rounded-[2px] flex items-center justify-center transition-all overflow-hidden ${
                          item
                            ? selected
                              ? 'ring-2 ring-[#fde047] bg-[#2f2310]/85'
                              : item.equipped
                                ? 'ring-1 ring-[#4ade80] bg-[#172818]/75'
                                : 'bg-[#120f0b]/60 hover:ring-1 hover:ring-[#e2b95b]'
                            : 'hover:bg-white/5'
                        }`}
                      >
                        {item && (
                          <>
                            <div className="w-[86%] h-[86%] flex items-center justify-center overflow-hidden">
                              <ItemSpriteIcon
                                sheet={item.spriteSheet}
                                cell={item.spriteCell}
                                accent={item.accent}
                              />
                            </div>
                            {item.qty > 1 && (
                              <span className="absolute bottom-0 right-0.5 text-[8px] font-bold font-shaiya-num text-[#ffd86b] drop-shadow-[0_1px_1px_#000] leading-none">
                                {item.qty}
                              </span>
                            )}
                            {(item.enchantLevel ?? 0) > 0 && (
                              <span className="absolute top-0 left-0.5 text-[7px] font-bold font-shaiya-num text-[#4ade80] drop-shadow-[0_1px_1px_#000] leading-none">
                                +{item.enchantLevel}
                              </span>
                            )}
                          </>
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* Bottom Gold Readout bar */}
                <div
                  className="absolute flex items-center justify-end px-2 pointer-events-none"
                  style={{ left: '47.5%', top: '93.7%', width: '48%', height: '4.1%' }}
                >
                  <span className="font-shaiya-num text-[10.5px] font-bold text-[#ffd86b] truncate drop-shadow-[0_1px_1px_#000]">
                    {player.gold.toLocaleString()}
                  </span>
                </div>
              </div>
            </div>

            {/* RIGHT COLUMN: FILTERS + INSPECTOR + LAPIS SOCKETS + QUICK FORGE LINKS */}
            <div className="space-y-2 min-w-0">
              <div className="shaiya-subbox p-1.5 rounded-sm space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-1 text-[10px]">
                  <span className="text-[#d8b760] font-semibold">
                    {t('inv.paperdollTitle')} (17) ·{' '}
                    <span className="text-[#86efac]">
                      {inventory.filter((i) => i.equipped).length} {t('inv.activeInWorld')}
                    </span>
                  </span>
                  {totalBagPages > 1 && (
                    <div className="flex items-center gap-1 font-shaiya-num">
                      <button
                        type="button"
                        onClick={() => setInvPage((p) => Math.max(0, p - 1))}
                        disabled={safeInvPage === 0}
                        className="shaiya-btn px-1.5 py-0.5 rounded-sm disabled:opacity-40"
                      >
                        ◀
                      </button>
                      <span className="text-[#fde68a]">
                        {safeInvPage + 1}/{totalBagPages}
                      </span>
                      <button
                        type="button"
                        onClick={() => setInvPage((p) => Math.min(totalBagPages - 1, p + 1))}
                        disabled={safeInvPage >= totalBagPages - 1}
                        className="shaiya-btn px-1.5 py-0.5 rounded-sm disabled:opacity-40"
                      >
                        ▶
                      </button>
                    </div>
                  )}
                </div>

                {/* Bag Selector & Filters */}
                <div className="flex flex-wrap items-center gap-1">
                  {([0, 1, 2, 3, 4, 5] as const).map((b) => (
                    <button
                      key={`bag-pill-${b}`}
                      type="button"
                      onClick={() => {
                        setInvBagNum(b);
                        setInvPage(0);
                      }}
                      className={`px-1.5 py-0.5 text-[9.5px] rounded-sm border font-shaiya-num ${
                        invBagNum === b
                          ? 'bg-[#3e2f16] border-[#d8ad4c] text-[#fff2cc] font-semibold'
                          : 'bg-[#16120d] border-[#433621] text-[#b4a482]'
                      }`}
                    >
                      {b === 0 ? t('inv.filter.all') : `B${b}`}
                    </button>
                  ))}
                </div>
                <div className="flex flex-wrap items-center gap-1">
                  {invFilterTabsLoc.map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => {
                        setInvFilter(tab.id);
                        setInvPage(0);
                      }}
                      className={`px-1.5 py-0.5 text-[9.5px] rounded-sm border ${
                        invFilter === tab.id
                          ? 'bg-[#2a3159] border-[#7888d4] text-white font-semibold'
                          : 'bg-[#16120d] border-[#433621] text-[#b4a482] hover:text-white'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              {(invFilter === 'costume' || customGlbCostumes.length > 0) && (
                <div className="shaiya-subbox p-1.5 rounded-sm space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-semibold text-[#fde68a]">
                      {L('Trajes .GLB (PC)', '.GLB Costumes (PC)', 'Costume .GLB (PC)')} · {customGlbCostumes.length}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={triggerGlbFileUpload}
                        className="shaiya-btn px-1.5 py-0.5 text-[9.5px] rounded-sm text-[#fde68a]"
                      >
                        + {t('mall.glbUploadBtn')}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setMallTab('CustomGlb');
                          onOpenWindow('mall');
                        }}
                        className="shaiya-btn px-1.5 py-0.5 text-[9.5px] rounded-sm"
                      >
                        {L('Ajustes', 'Settings', 'Setări')}
                      </button>
                    </div>
                  </div>
                  {customGlbCostumes.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {customGlbCostumes.map((glb) => {
                        const eq = appearance.customGlbCostume?.id === glb.id;
                        return (
                          <button
                            key={`inv-glb-${glb.id}`}
                            type="button"
                            onClick={() => onSelectCustomGlb?.(eq ? null : glb.id)}
                            className={`px-2 py-0.5 text-[9.5px] rounded-sm border ${
                              eq
                                ? 'bg-[#2f2412] border-[#f4c553] text-[#4ade80] font-semibold'
                                : 'bg-[#120f0c] border-[#4b3d25] text-[#e5dcc5] hover:border-[#d8b057]'
                            }`}
                          >
                            {eq ? 'EQ · ' : 'GLB · '}
                            {glb.name}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* Selected Item Details & Forge Links */}
              {insp ? (
                <div className="shaiya-subbox p-2 rounded-sm space-y-2 border border-[#6e562b]">
                  <div className="flex items-start gap-2">
                    <div className="relative w-10 h-10 rounded-sm border border-[#8e6f38] bg-[#14100b] flex items-center justify-center shrink-0 p-0.5">
                      <ItemSpriteIcon sheet={insp.spriteSheet} cell={insp.spriteCell} accent={insp.accent} />
                      {insp.equipped && (
                        <span className="absolute -top-1 -left-1 px-1 rounded bg-[#14532d] border border-[#4ade80] text-[7.5px] font-bold text-[#86efac]">
                          EQ
                        </span>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-[11.5px] font-bold text-[#fde68a] truncate">
                        {translateItemName(insp.name, lang)}
                        {insp.enchantLevel ? ` [+${insp.enchantLevel}]` : ''}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 text-[9.5px] text-[#cbb88c]">
                        <span>{translateSlotKind(insp.kind, lang)}</span>
                        {insp.reqLevel ? (
                          <span className="font-shaiya-num text-[#fca5a5]">
                            {t('common.levelShort')}{insp.reqLevel}
                          </span>
                        ) : null}
                        {insp.craftName && (
                          <span className="text-[#93c5fd] font-shaiya-num">{insp.craftName}</span>
                        )}
                      </div>
                      <p className="text-[10px] text-[#ded2b6] leading-snug mt-0.5">
                        {translateItemDescription(insp.description, lang)}
                      </p>
                    </div>
                  </div>

                  {/* Durability + Recreate Bonus */}
                  {(inspIsGear || insp.recreateBonus) && (
                    <div className="grid grid-cols-2 gap-1.5 text-[9.5px]">
                      <div className="bg-black/45 border border-[#443620] rounded-sm px-1.5 py-1 flex items-center justify-between">
                        <span className="text-[#cbb88c]">{L('Durab.', 'Durab.', 'Durab.')}</span>
                        <span className="font-shaiya-num text-[#86efac]">
                          {insp.quality ?? 500}/{insp.maxDurability ?? 500}
                        </span>
                      </div>
                      <div className="bg-black/45 border border-[#443620] rounded-sm px-1.5 py-1 flex items-center justify-between truncate">
                        <span className="text-[#93c5fd] truncate">
                          {insp.recreateBonus || L('Sin recrear', 'Standard', 'Standard')}
                        </span>
                      </div>
                    </div>
                  )}

                  {/* 6 Lapis Sockets Display */}
                  {inspIsGear && (
                    <div className="space-y-1">
                      <div className="text-[9.5px] text-[#d8b760] font-semibold">
                        {L('Ranuras Lapis (6)', 'Lapis Sockets (6)', 'Sloturi Lapis (6)')}
                      </div>
                      <div className="grid grid-cols-6 gap-1">
                        {Array.from({ length: 6 }, (_, s) => {
                          const gVal = insp.gems?.[s] ?? 0;
                          return (
                            <div
                              key={`insp-gem-${s}`}
                              className={`h-6 rounded-sm border flex items-center justify-center text-[9px] font-shaiya-num ${
                                gVal > 0
                                  ? 'bg-[#173357] border-[#60a5fa] text-[#bfdbfe] shadow-[inset_0_0_6px_rgba(96,165,250,0.45)]'
                                  : 'bg-[#100d09] border-[#3d301c] text-[#5e5138]'
                              }`}
                            >
                              {gVal > 0 ? `#${gVal}` : '○'}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Item Action Row */}
                  <div className="flex flex-wrap gap-1 pt-0.5">
                    <ShaiyaBlueBtn
                      type="button"
                      onClick={() => onUseInventoryItem(insp.id)}
                      className="flex-1 min-h-[30px] px-2 rounded-sm text-[10.5px]"
                    >
                      {insp.equipped
                        ? t('common.remove')
                        : insp.kind === 'consumable' || insp.kind === 'rune' || insp.kind.startsWith('potion_')
                          ? L('Usar', 'Use', 'Folosește')
                          : t('common.equip')}
                    </ShaiyaBlueBtn>
                    {inspIsGear && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedSmithGearId(insp.id);
                            setSmithTab('link');
                            onOpenWindow('blacksmith');
                          }}
                          className="shaiya-btn px-2 py-1 rounded-sm text-[10px] font-semibold"
                        >
                          {t('bs.tab.enlazar')}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedSmithGearId(insp.id);
                            setSmithTab('enchant');
                            onOpenWindow('blacksmith');
                          }}
                          className="shaiya-btn px-2 py-1 rounded-sm text-[10px] font-semibold"
                        >
                          {t('bs.tab.encantar')}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedSmithGearId(insp.id);
                            setSmithTab('recreate');
                            onOpenWindow('blacksmith');
                          }}
                          className="shaiya-btn px-2 py-1 rounded-sm text-[10px] font-semibold"
                        >
                          {t('bs.tab.recrear')}
                        </button>
                      </>
                    )}
                    {!insp.equipped && (
                      <button
                        type="button"
                        onClick={() => onSellItem(insp.id)}
                        className="shaiya-btn px-2 py-1 rounded-sm text-[10px] text-[#fca5a5]"
                      >
                        {t('bs.tab.vender')}
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <div className="shaiya-subbox p-3 rounded-sm text-[10.5px] text-[#b4a482]">
                  {t('inv.bagHint')}
                </div>
              )}

              {/* Compact overflow summary if items exist across other bags */}
              <div className="flex items-center justify-between text-[10px] text-[#cbb88c] px-1">
                <span>{t('inv.bagHint')}</span>
                <span className="font-shaiya-num text-[#ffd86b]">
                  {bagItemsSource.length} {L('obj.', 'items', 'ob.')}
                </span>
              </div>
            </div>
          </div>
        </WindowFrame>
        );
      })()}

      {/* 5. QUEST [U] — TWO-PANE SHAIYA MISSION JOURNAL */}
      {windowStates.quest === 'open' && (() => {
        const activeQuest = quests.find((q) => q.id === selectedQuestId) ?? quests[0] ?? null;
        const activeQuestLoc = activeQuest ? translateQuest(activeQuest, lang) : null;
        return (
        <WindowFrame
          id="quest"
          title={t('win.quest')}
          iconSrc="/shaiya/ui/dock_quest.png"
          zIndex={getZ('quest')}
          defaultPos={{ x: 130, y: 120 }}
          widthClass="w-[min(540px,96vw)]"
          onFocus={onFocus}
          onMinimize={onMinimize}
          onClose={onClose}
        >
          <div className="space-y-2">
            <div className="grid grid-cols-1 sm:grid-cols-[215px_1fr] gap-2">
              {/* Left Mission List (quest_panel style) */}
              <div className="shaiya-subbox p-1.5 rounded-sm space-y-1 max-h-[260px] overflow-y-auto shaiya-scroll">
                {quests.map((q) => {
                  const qLoc = translateQuest(q, lang);
                  const isSel = activeQuest?.id === q.id;
                  const mark =
                    q.status === 'turned_in'
                      ? '✓'
                      : q.status === 'ready' || (q.status === 'active' && q.progress >= q.goal)
                        ? '?'
                        : q.status === 'active'
                          ? '•'
                          : '!';
                  const markCol =
                    q.status === 'turned_in'
                      ? 'text-[#9ca3af]'
                      : mark === '?'
                        ? 'text-[#4ade80]'
                        : mark === '!'
                          ? 'text-[#60a5fa]'
                          : 'text-[#fde68a]';
                  return (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => setSelectedQuestId(q.id)}
                      className={`w-full text-left px-2 py-1.5 rounded-sm border transition-colors flex items-center justify-between gap-1.5 ${
                        isSel
                          ? 'bg-[#362814] border-[#ebc262] text-[#fff2cc]'
                          : 'bg-[#120e0a] border-[#3d301c] text-[#d6c8aa] hover:border-[#8e6f38]'
                      }`}
                    >
                      <span className="truncate text-[11px] font-medium">
                        <span className={`font-bold mr-1 ${markCol}`}>{mark}</span>
                        {qLoc.title}
                      </span>
                      <span className="font-shaiya-num text-[10px] text-[#cbb88c] shrink-0">
                        {q.progress}/{q.goal}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Right Selected Mission Dossier */}
              {activeQuest && activeQuestLoc && (() => {
                const isDone = activeQuest.status === 'turned_in';
                const isReady =
                  activeQuest.status === 'ready' ||
                  (activeQuest.status === 'active' && activeQuest.progress >= activeQuest.goal);
                const statusBadge = isDone
                  ? { label: t('quest.completed'), cls: 'text-[#9ca3af] border-[#4b5563]' }
                  : isReady
                    ? { label: t('npc.questDoneBadge'), cls: 'text-[#4ade80] border-[#22c55e]/60' }
                    : activeQuest.status === 'active'
                      ? { label: t('quest.inProgress'), cls: 'text-[#fde68a] border-[#eab308]/60' }
                      : { label: `${t('quest.available')} (!)`, cls: 'text-[#60a5fa] border-[#3b82f6]/60' };
                const pct = Math.min(100, (activeQuest.progress / Math.max(1, activeQuest.goal)) * 100);
                return (
                  <div className="shaiya-subbox p-2.5 rounded-sm flex flex-col justify-between gap-2 border border-[#6e562b]">
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2 border-b border-[#4b3d24] pb-1.5">
                        <div className="min-w-0">
                          <div className="font-bold text-[12.5px] text-[#fde68a] truncate">
                            {activeQuestLoc.title}
                          </div>
                          <div className="text-[10.5px] text-[#c2b291]">
                            {translateMapName(activeQuest.zone, lang)} · {activeQuest.giver}
                          </div>
                        </div>
                        <span className={`px-1.5 py-0.5 rounded-sm border bg-black/50 text-[9.5px] font-semibold shrink-0 ${statusBadge.cls}`}>
                          {statusBadge.label}
                        </span>
                      </div>

                      <div className="text-[11px] text-[#e5dac2] leading-relaxed bg-[#14100b]/80 border border-[#3d301c] p-2 rounded-sm">
                        {activeQuestLoc.description}
                      </div>

                      <div className="space-y-1">
                        <div className="flex justify-between text-[10px] text-[#cbb88c]">
                          <span>{L('Progreso', 'Progress', 'Progres')}</span>
                          <span className="font-shaiya-num text-white">
                            {activeQuest.progress}/{activeQuest.goal}
                          </span>
                        </div>
                        <div className="h-2.5 bg-black/70 border border-[#4b3d24] rounded-sm overflow-hidden">
                          <div
                            className="h-full bg-gradient-to-r from-[#2e6b9e] to-[#60a5fa]"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 pt-1.5 border-t border-[#4b3d24]">
                      <div className="w-8 h-8 rounded-sm border border-[#7c6131] bg-[#16110b] flex items-center justify-center shrink-0 overflow-hidden">
                        <img
                          src="/shaiya/ui/quest_itemslot.png"
                          alt={t('quest.reward')}
                          className="w-full h-full object-contain"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-[9.5px] uppercase tracking-wider text-[#d8b760] font-semibold">
                          {t('quest.reward')}
                        </div>
                        <div className="text-[11px] font-semibold text-[#86efac] truncate">
                          {activeQuestLoc.rewardText}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })()}
            </div>
          </div>
        </WindowFrame>
        );
      })()}

      {/* 6. GUILD & MAIL */}
      {windowStates.guild === 'open' && (
        <WindowFrame
          id="guild"
          title={t('win.guild')}
          iconSrc="/shaiya/ui/dock_guild.png"
          zIndex={getZ('guild')}
          defaultPos={{ x: 180, y: 150 }}
          widthClass="w-[310px]"
          onFocus={onFocus}
          onMinimize={onMinimize}
          onClose={onClose}
        >
          <div className="space-y-2.5">
            {!guild.created ? (
              <div className="shaiya-subbox p-2.5 rounded-sm space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[#f3cf72] font-semibold">{t('guild.noGuildTitle')}</span>
                  <span className="font-shaiya-num text-[10.5px] text-[#ffd86b]">5,000 {t('common.gold')}</span>
                </div>
                <p className="text-[10.5px] text-[#cbb993]">
                  {t('guild.noGuildDesc')}
                </p>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    maxLength={20}
                    value={guildNameInput}
                    onChange={(e) => setGuildNameInput(e.target.value)}
                    placeholder={t('guild.namePlaceholder')}
                    className="flex-1 min-w-0 px-2 py-1 rounded-sm bg-[#120e09] border border-[#6e562b] text-[#f5ecd8] text-[11px] focus:outline-none focus:border-[#f0c766]"
                  />
                  <button
                    type="button"
                    disabled={guildNameInput.trim().length < 3 || player.gold < 5000}
                    onClick={() => {
                      onCreateGuild(guildNameInput.trim());
                      setGuildNameInput('');
                    }}
                    className="shaiya-btn px-3 py-1 rounded-sm text-[11px] font-semibold shrink-0 disabled:opacity-40"
                  >
                    {L('Crear', 'Create', 'Creează')}
                  </button>
                </div>
              </div>
            ) : (
              <div className="shaiya-subbox p-2.5 rounded-sm space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-[#f3cf72] font-semibold">{t('win.guild')}: {guild.name}</div>
                    <div className="text-[10.5px] text-[#cbb993]">
                      {t('guild.rankLabel')}: {translateGuildRank(guild.rank, lang)} · {t('common.online')}:{' '}
                      {guild.members.filter((m) => m.online).length}/{guild.members.length}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={onLeaveGuild}
                    className="px-2 py-1 rounded-sm bg-[#5a1f1b] border border-[#a9443b] text-[#fecaca] text-[10px] hover:border-[#f87171]"
                  >
                    {t('guild.disbandBtn')}
                  </button>
                </div>

                <div className="space-y-1">
                  <div className="text-[10px] text-[#d8b760]">{t('guild.noticeLabel')}</div>
                  <div className="flex gap-1">
                    <input
                      type="text"
                      maxLength={60}
                      value={guildNoticeDraft}
                      onChange={(e) => setGuildNoticeDraft(e.target.value)}
                      className="flex-1 min-w-0 px-2 py-0.5 rounded-sm bg-[#120e09] border border-[#5e4a25] text-[#ede2c8] text-[10.5px]"
                    />
                    <button
                      type="button"
                      onClick={() => onUpdateGuildNotice(guildNoticeDraft)}
                      className="shaiya-btn px-2 py-0.5 rounded-sm text-[10px]"
                    >
                      {t('common.save')}
                    </button>
                  </div>
                </div>

                <div className="space-y-1 max-h-28 overflow-y-auto shaiya-scroll">
                  {guild.members.map((m) => (
                    <div
                      key={m.name}
                      className="flex items-center justify-between text-[10.5px] px-1.5 py-0.5 bg-black/35 rounded-sm"
                    >
                      <span className={m.online ? 'text-[#e9f5db]' : 'text-[#7c7466]'}>
                        {m.online ? '● ' : '○ '}
                        {m.name} <span className="text-[#c8b282]">({translateClassName(m.className, lang)})</span>
                      </span>
                      <span className="text-[10px] text-[#a6987a]">
                        {t('common.levelShort')}{m.level} · {translateGuildRank(m.role, lang)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="shaiya-subbox p-2 rounded-sm space-y-1.5">
              <div className="flex items-center justify-between">
                <div className="text-[#e6c675] font-semibold text-[11px]">{t('im.title')}</div>
                <button
                  type="button"
                  onClick={() => {
                    onRefreshItemMail?.();
                    onOpenWindow('itemmail');
                  }}
                  className="shaiya-btn px-2 py-0.5 rounded-sm text-[10px] font-semibold"
                >
                  {t('win.itemmail')} ({itemMailEntries.length})
                </button>
              </div>
              <div className="text-[11px] text-[#d9d0bb]">
                {itemMailEntries.length > 0
                  ? L(
                      `Tienes ${itemMailEntries.length} objeto(s) enviados por el servidor listos para reclamar.`,
                      `You have ${itemMailEntries.length} server gift item(s) ready to claim.`,
                      `Ai ${itemMailEntries.length} obiect(e) de la server gata de revendicat.`
                    )
                  : `• ${t('im.empty')}`}
              </div>
            </div>
          </div>
        </WindowFrame>
      )}

      {/* 7. BLACKSMITH / HERRERO (GAMEUSA FORGE PANELS: REPARAR · ENLAZAR · EXTRAER · ENCANTAR · VENDER · RECREAR) */}
      {windowStates.blacksmith === 'open' && (() => {
        const gearList = inventory.filter(
          (i) => i.kind === 'weapon' || i.kind === 'shield' || i.kind === 'armor' || i.kind === 'helmet'
        );
        const lapisList = inventory.filter((i) => i.kind === 'lapis' || i.itemType === 30);
        const lapisiaList = inventory.filter((i) => i.kind === 'lapisia' || i.itemType === 95);
        const linkHammers = inventory.filter(
          (i) => i.kind === 'hammer' || ((i.itemType === 44 || i.itemType === 100) && (i.effect === 36 || i.effect === 69))
        );
        const extractHammers = inventory.filter(
          (i) => i.kind === 'hammer' || ((i.itemType === 44 || i.itemType === 100) && i.effect === 58)
        );
        const recreateRunes = inventory.filter(
          (i) =>
            (i.kind === 'rune' || i.itemType === 100) &&
            (i.effect === 62 || i.name.toLowerCase().includes('recreac'))
        );
        const activeGear = gearList.find((g) => g.id === selectedSmithGearId) ?? gearList[0];
        const activeLapis = lapisList.find((l) => l.id === selectedSmithLapisId) ?? lapisList[0];
        const activeLapisia = lapisiaList.find((l) => l.id === selectedSmithLapisiaId) ?? lapisiaList[0];
        const activeLinkHammer = linkHammers.find((h) => h.id === selectedSmithHammerId) ?? linkHammers[0];
        const activeExtractHammer = extractHammers.find((h) => h.id === selectedSmithHammerId) ?? extractHammers[0];
        const activeRecreateRune =
          recreateRunes.find((r) => r.id === selectedSmithRecreateRuneId) ?? recreateRunes[0];

        const activeGearLvl = activeGear?.enchantLevel ?? 0;
        const activeEnchantMaxed = activeGearLvl >= 20;
        const activeEnchantCost = 1500 + activeGearLvl * 900;
        const activeEnchantChance = Math.max(35, 95 - activeGearLvl * 3);

        return (
          <WindowFrame
            id="blacksmith"
            title={`${t('win.blacksmith')} — ${t('bs.tab.reparar')} · Lapis · ${t('bs.tab.encantar')}`}
            iconSrc="/shaiya/ui/dock_blacksmith.png"
            iconDual={false}
            zIndex={getZ('blacksmith')}
            defaultPos={{ x: 135, y: 78 }}
            widthClass="w-[min(650px,96vw)]"
            onFocus={onFocus}
            onMinimize={onMinimize}
            onClose={onClose}
          >
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 shaiya-subbox px-2.5 py-1.5 text-[11px]">
                <div className="flex items-center gap-2">
                  <img
                    src="/shaiya/ui/npc_face_2.png"
                    alt={t('win.blacksmith')}
                    className="w-7 h-7 rounded-full border border-[#c8a254] object-cover shrink-0"
                  />
                  <div>
                    <div className="font-semibold text-[#fde68a] leading-tight">
                      {L('Forja del Herrero · Teos', 'Blacksmith Forge · Teos', 'Forja Fierarului · Teos')}
                    </div>
                    <div className="text-[9.5px] text-[#cbb88c]">
                      {L('Enlazar Lapis · Encantar · Recrear · Reparar', 'Link Lapis · Enchant · Recreate · Repair', 'Lapis · Încântare · Recreare · Reparare')}
                    </div>
                  </div>
                </div>
                <span className="font-shaiya-num text-[#ffd86b] font-bold">
                  {player.gold.toLocaleString()} {t('common.gold')}
                </span>
              </div>

              <div className="grid grid-cols-3 sm:grid-cols-6 gap-1">
                {(
                  [
                    { id: 'repair', label: t('bs.tab.reparar') },
                    { id: 'link', label: t('bs.tab.enlazar') },
                    { id: 'extract', label: t('bs.tab.extraer') },
                    { id: 'enchant', label: t('bs.tab.encantar') },
                    { id: 'sell', label: t('bs.tab.vender') },
                    { id: 'recreate', label: t('bs.tab.recrear') },
                  ] as const
                ).map((bt) => (
                  <button
                    key={bt.id}
                    type="button"
                    onClick={() => setSmithTab(bt.id)}
                    className={`py-1.5 rounded-sm border text-[10.5px] font-semibold ${
                      smithTab === bt.id
                        ? 'bg-[#3e2f16] border-[#ebc262] text-[#fff2cc]'
                        : 'bg-[#17130f] border-[#4b3c23] text-[#cbb88c] hover:text-white'
                    }`}
                  >
                    {bt.label}
                  </button>
                ))}
              </div>

              {smithTab === 'repair' && (
                <div className="grid grid-cols-1 sm:grid-cols-[215px_1fr] gap-2.5 items-start">
                  <div className="w-[215px] max-w-full mx-auto space-y-1.5">
                    <div className="relative w-full aspect-[251/370] rounded-sm overflow-hidden border border-[#7c6334] shadow-[0_6px_18px_rgba(0,0,0,0.85)]">
                      <img
                        src="/shaiya/ui/repair_panel.png"
                        alt={t('bs.tab.reparar')}
                        className="w-full h-full object-fill block pointer-events-none"
                        draggable={false}
                      />
                      <div className="absolute inset-x-3 bottom-3 space-y-1.5 bg-black/75 border border-[#6e562b] p-2 rounded-sm">
                        <div className="text-[10px] text-[#ded2b6] text-center">
                          {gearList.length} {L('piezas equipables', 'gear pieces', 'piese echipament')}
                        </div>
                        <ShaiyaBlueBtn
                          type="button"
                          onClick={() => onRepairItem?.('all')}
                          className="w-full py-1.5 rounded-sm text-[11px]"
                        >
                          {L('Reparar Todo', 'Repair All', 'Repară Tot')}
                        </ShaiyaBlueBtn>
                      </div>
                    </div>
                  </div>
                  <div className="space-y-1 max-h-[290px] overflow-y-auto shaiya-scroll pr-0.5">
                    {gearList.map((item) => {
                      const q = item.quality ?? 500;
                      const maxQ = item.maxDurability ?? 500;
                      return (
                        <div key={item.id} className="shaiya-subbox p-2 rounded-sm flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <div className="w-8 h-8 rounded-sm border border-[#6e562b] bg-[#14100b] flex items-center justify-center shrink-0">
                              <ItemSpriteIcon sheet={item.spriteSheet} cell={item.spriteCell} accent={item.accent} />
                            </div>
                            <div className="min-w-0">
                              <div className="text-[11px] font-semibold text-[#f5ecd8] truncate">
                                {translateItemName(item.name, lang)}
                                {item.enchantLevel ? ` [+${item.enchantLevel}]` : ''}
                              </div>
                              <div className="text-[10px] font-shaiya-num text-[#86efac]">
                                {L('Durabilidad', 'Durability', 'Durabilitate')}: {q}/{maxQ}
                              </div>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => onRepairItem?.(item.id)}
                            className="shaiya-btn px-2.5 py-1 rounded-sm text-[10.5px] font-semibold shrink-0"
                          >
                            {t('bs.repairOneBtn')}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {(smithTab === 'link' || smithTab === 'extract') && (
                <div className="grid grid-cols-1 sm:grid-cols-[228px_1fr] gap-2.5 items-start">
                  {/* LEFT: GAMEUSA rapis_link.png VISUAL ANVIL */}
                  <div className="w-[228px] max-w-full mx-auto space-y-1.5 select-none">
                    <div className="relative w-full aspect-[254/481] rounded-sm overflow-hidden border border-[#7c6334] shadow-[0_6px_18px_rgba(0,0,0,0.85)]">
                      <img
                        src="/shaiya/ui/rapis_link.png"
                        alt="Linking Lapis"
                        className="w-full h-full object-fill block pointer-events-none"
                        draggable={false}
                      />

                      {/* Ornate Item Socket */}
                      <div
                        style={{ left: '47.8%', top: '14.4%', width: '17%', height: '9%', transform: 'translate(-50%, -50%)' }}
                        className="absolute rounded-[2px] flex items-center justify-center bg-[#120e09]/75 ring-1 ring-[#ebc262]/80"
                        title={activeGear ? translateItemName(activeGear.name, lang) : t('bs.selectGearLabel')}
                      >
                        {activeGear && (
                          <div className="w-[86%] h-[86%] flex items-center justify-center overflow-hidden">
                            <ItemSpriteIcon sheet={activeGear.spriteSheet} cell={activeGear.spriteCell} accent={activeGear.accent} />
                          </div>
                        )}
                      </div>

                      {/* 6 Lapis to Link Sockets */}
                      <div
                        className="absolute grid grid-cols-6 gap-[3px]"
                        style={{ left: '1.5%', top: '35.3%', width: '92.5%', height: '7.9%' }}
                      >
                        {Array.from({ length: 6 }, (_, s) => {
                          const gVal = activeGear?.gems?.[s] ?? 0;
                          const canExtractSocket = smithTab === 'extract' && gVal > 0 && Boolean(onExtractLapis);
                          const canLinkSocket = smithTab === 'link' && Boolean(activeGear && activeLapis && onLinkLapis);
                          return (
                            <button
                              key={`rapis-sock-${s}`}
                              type="button"
                              onClick={() => {
                                if (canExtractSocket && activeGear) {
                                  onExtractLapis?.(activeGear.id, s, activeExtractHammer?.id);
                                } else if (canLinkSocket && activeGear && activeLapis) {
                                  onLinkLapis?.(activeLapis.id, activeGear.id, activeLinkHammer?.id);
                                }
                              }}
                              title={
                                gVal > 0
                                  ? `${L('Lapis equipado', 'Linked Lapis', 'Lapis montat')} #${gVal}`
                                  : L('Ranura libre', 'Open socket', 'Slot liber')
                              }
                              className={`relative w-full h-full rounded-[2px] flex items-center justify-center transition-all ${
                                gVal > 0
                                  ? 'bg-[#17365e]/90 ring-1 ring-[#60a5fa] shadow-[inset_0_0_8px_rgba(96,165,250,0.6)] hover:ring-[#fde047]'
                                  : canLinkSocket
                                    ? 'bg-[#14100b]/50 hover:ring-1 hover:ring-[#fde68a]'
                                    : 'bg-transparent'
                              }`}
                            >
                              {gVal > 0 ? (
                                <span className="text-[8.5px] font-bold font-shaiya-num text-[#e0f2fe] drop-shadow-[0_1px_1px_#000]">
                                  {gVal}
                                </span>
                              ) : (
                                smithTab === 'link' && activeLapis && (
                                  <span className="w-2 h-2 rounded-full bg-[#38bdf8]/40" />
                                )
                              )}
                            </button>
                          );
                        })}
                      </div>

                      {/* Linking / Extracting Hammer Socket */}
                      <div
                        style={{ left: '47.8%', top: '62.5%', width: '14%', height: '7.5%', transform: 'translate(-50%, -50%)' }}
                        className="absolute rounded-[2px] flex items-center justify-center bg-[#120e09]/70 ring-1 ring-[#8e6f38]/80"
                        title={
                          (smithTab === 'link' ? activeLinkHammer : activeExtractHammer)
                            ? translateItemName((smithTab === 'link' ? activeLinkHammer : activeExtractHammer)!.name, lang)
                            : L('Martillo opcional', 'Optional Hammer', 'Ciocan opțional')
                        }
                      >
                        {(smithTab === 'link' ? activeLinkHammer : activeExtractHammer) && (
                          <div className="w-[86%] h-[86%] flex items-center justify-center overflow-hidden">
                            <ItemSpriteIcon
                              sheet={(smithTab === 'link' ? activeLinkHammer : activeExtractHammer)!.spriteSheet}
                              cell={(smithTab === 'link' ? activeLinkHammer : activeExtractHammer)!.spriteCell}
                              accent={(smithTab === 'link' ? activeLinkHammer : activeExtractHammer)!.accent}
                            />
                          </div>
                        )}
                      </div>

                      {/* Bottom Forging CTA inside rapis_link.png */}
                      <div className="absolute inset-x-3 bottom-3 space-y-1">
                        {smithTab === 'link' ? (
                          <ShaiyaBlueBtn
                            type="button"
                            disabled={!activeGear || !activeLapis || !onLinkLapis}
                            onClick={() => activeGear && activeLapis && onLinkLapis?.(activeLapis.id, activeGear.id, activeLinkHammer?.id)}
                            className="w-full py-1.5 rounded-sm text-[11px]"
                          >
                            {t('bs.linkBtn')}
                          </ShaiyaBlueBtn>
                        ) : (
                          <ShaiyaBlueBtn
                            type="button"
                            disabled={!activeGear || !(activeGear.gems?.some((g) => g > 0)) || !onExtractLapis}
                            onClick={() => activeGear && onExtractLapis?.(activeGear.id, 'all', activeExtractHammer?.id)}
                            className="w-full py-1.5 rounded-sm text-[11px]"
                          >
                            {t('bs.extractBtn')}
                          </ShaiyaBlueBtn>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* RIGHT: GEAR / LAPIS / HAMMER PICKERS */}
                  <div className="space-y-2 min-w-0">
                    <div className="shaiya-subbox p-2 rounded-sm space-y-1">
                      <div className="text-[10px] text-[#d8b760] font-semibold">
                        {t('bs.selectGearLabel')} ({gearList.length})
                      </div>
                      <div className="grid grid-cols-1 gap-1 max-h-[125px] overflow-y-auto shaiya-scroll pr-0.5">
                        {gearList.map((g) => {
                          const selected = activeGear?.id === g.id;
                          return (
                            <button
                              key={`smith-g-${g.id}`}
                              type="button"
                              onClick={() => setSelectedSmithGearId(g.id)}
                              className={`flex items-center justify-between gap-2 p-1.5 rounded-sm border text-left ${
                                selected
                                  ? 'bg-[#2f2310] border-[#ebc262] text-[#fff2cc]'
                                  : 'bg-[#120e0a] border-[#3d301c] text-[#d6c8aa] hover:border-[#8e6f38]'
                              }`}
                            >
                              <div className="flex items-center gap-1.5 min-w-0">
                                <div className="w-6 h-6 rounded-sm border border-[#6e562b] bg-[#14100b] flex items-center justify-center shrink-0">
                                  <ItemSpriteIcon sheet={g.spriteSheet} cell={g.spriteCell} accent={g.accent} />
                                </div>
                                <span className="text-[10.5px] font-medium truncate">
                                  {translateItemName(g.name, lang)}
                                  {g.enchantLevel ? ` [+${g.enchantLevel}]` : ''}
                                </span>
                              </div>
                              <span className="text-[9px] font-shaiya-num text-[#93c5fd] shrink-0">
                                {(g.gems ?? []).filter((x) => x > 0).length}/6
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {smithTab === 'link' ? (
                      <div className="shaiya-subbox p-2 rounded-sm space-y-1.5">
                        <div className="text-[10px] text-[#d8b760] font-semibold">
                          {t('bs.selectLapisLabel')} ({lapisList.length})
                        </div>
                        <select
                          value={activeLapis?.id ?? ''}
                          onChange={(e) => setSelectedSmithLapisId(e.target.value)}
                          className="w-full bg-[#120e09] border border-[#6e562b] rounded-sm px-1.5 py-1 text-[11px] text-white"
                        >
                          {lapisList.length === 0 ? (
                            <option value="">{t('bs.noLapis')}</option>
                          ) : (
                            lapisList.map((l) => (
                              <option key={l.id} value={l.id}>{translateItemName(l.name, lang)} (x{l.qty})</option>
                            ))
                          )}
                        </select>
                        <select
                          value={selectedSmithHammerId}
                          onChange={(e) => setSelectedSmithHammerId(e.target.value)}
                          className="w-full bg-[#120e09] border border-[#4a3c23] rounded-sm px-1.5 py-1 text-[10.5px] text-[#cbb88c]"
                        >
                          <option value="">
                            {L(`Martillo opcional (${linkHammers.length} disp.)`, `Optional Hammer (${linkHammers.length} avail.)`, `Ciocan opțional (${linkHammers.length} disp.)`)}
                          </option>
                          {linkHammers.map((h) => (
                            <option key={h.id} value={h.id}>{translateItemName(h.name, lang)} (x{h.qty})</option>
                          ))}
                        </select>
                      </div>
                    ) : (
                      <div className="shaiya-subbox p-2 rounded-sm space-y-1.5">
                        <div className="text-[10px] text-[#d8b760] font-semibold">{t('bs.extractTitle')}</div>
                        <select
                          value={selectedSmithHammerId}
                          onChange={(e) => setSelectedSmithHammerId(e.target.value)}
                          className="w-full bg-[#120e09] border border-[#4a3c23] rounded-sm px-1.5 py-1 text-[10.5px] text-[#cbb88c]"
                        >
                          <option value="">
                            {L(`Martillo Extractor opcional (${extractHammers.length} disp.)`, `Optional Extraction Hammer (${extractHammers.length} avail.)`, `Ciocan Extractor opțional (${extractHammers.length} disp.)`)}
                          </option>
                          {extractHammers.map((h) => (
                            <option key={h.id} value={h.id}>{translateItemName(h.name, lang)} (x{h.qty})</option>
                          ))}
                        </select>
                        {activeGear && (
                          <div className="grid grid-cols-2 gap-1">
                            {(activeGear.gems ?? [0, 0, 0, 0, 0, 0]).map((gVal, idx) => (
                              <button
                                key={`ext-${idx}`}
                                type="button"
                                disabled={gVal <= 0 || !onExtractLapis}
                                onClick={() => onExtractLapis?.(activeGear.id, idx, activeExtractHammer?.id)}
                                className="shaiya-btn py-1 px-1.5 rounded-sm text-[10px] disabled:opacity-35"
                              >
                                #{idx + 1}: {gVal > 0 ? `#${gVal} (${t('bs.tab.extraer')})` : L('Vacía', 'Empty', 'Gol')}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {smithTab === 'enchant' && (
                <div className="grid grid-cols-1 sm:grid-cols-[225px_1fr] gap-2.5 items-start">
                  {/* LEFT: GAMEUSA enchant_panel.png */}
                  <div className="w-[225px] max-w-full mx-auto select-none">
                    <div className="relative w-full aspect-[249/505] rounded-sm overflow-hidden border border-[#7c6334] shadow-[0_6px_18px_rgba(0,0,0,0.85)]">
                      <img
                        src="/shaiya/ui/enchant_panel.png"
                        alt="Enchant"
                        className="w-full h-full object-fill block pointer-events-none"
                        draggable={false}
                      />

                      {/* Lapisia Slot */}
                      <div
                        style={{ left: '25.0%', top: '25.0%', width: '15.5%', height: '7.8%', transform: 'translate(-50%, -50%)' }}
                        className="absolute rounded-[2px] flex items-center justify-center bg-[#120e09]/75 ring-1 ring-[#60a5fa]/70"
                      >
                        {activeLapisia ? (
                          <div className="w-[86%] h-[86%] flex items-center justify-center overflow-hidden">
                            <ItemSpriteIcon sheet={activeLapisia.spriteSheet} cell={activeLapisia.spriteCell} accent={activeLapisia.accent} />
                          </div>
                        ) : (
                          <span className="text-[8.5px] font-bold text-[#ffd86b]">GOLD</span>
                        )}
                      </div>

                      {/* Enchant Rate Slot */}
                      <div
                        style={{ left: '72.5%', top: '25.0%', width: '15.5%', height: '7.8%', transform: 'translate(-50%, -50%)' }}
                        className="absolute rounded-[2px] flex items-center justify-center bg-[#120e09]/75 ring-1 ring-[#d8b057]/70"
                      >
                        <span className="text-[9.5px] font-bold font-shaiya-num text-[#86efac]">
                          {activeEnchantMaxed ? 'MAX' : `${activeEnchantChance}%`}
                        </span>
                      </div>

                      {/* Target Item Slot */}
                      <div
                        style={{ left: '48.5%', top: '56.8%', width: '16%', height: '8%', transform: 'translate(-50%, -50%)' }}
                        className="absolute rounded-[2px] flex items-center justify-center bg-[#120e09]/80 ring-1 ring-[#ebc262]"
                      >
                        {activeGear && (
                          <div className="w-[86%] h-[86%] flex items-center justify-center overflow-hidden">
                            <ItemSpriteIcon sheet={activeGear.spriteSheet} cell={activeGear.spriteCell} accent={activeGear.accent} />
                          </div>
                        )}
                      </div>

                      {/* 3 Bottom Readout Bars */}
                      <div
                        className="absolute flex items-center justify-center text-[9.5px] font-shaiya-num text-[#fde68a] font-semibold"
                        style={{ left: '6%', top: '76.8%', width: '88%', height: '3.2%' }}
                      >
                        {activeGear
                          ? activeEnchantMaxed
                            ? 'MAX [+20]'
                            : `${translateItemName(activeGear.name, lang).slice(0, 14)} +${activeGearLvl} → +${activeGearLvl + 1}`
                          : t('bs.selectGearLabel')}
                      </div>
                      <div
                        className="absolute flex items-center justify-center text-[9.5px] font-shaiya-num text-[#86efac]"
                        style={{ left: '6%', top: '81.1%', width: '88%', height: '3.2%' }}
                      >
                        {activeEnchantMaxed ? t('bs.enchantMax') : `${L('Éxito', 'Rate', 'Rată')}: ${activeEnchantChance}%`}
                      </div>
                      <div
                        className="absolute flex items-center justify-center text-[9.5px] font-shaiya-num text-[#ffd86b]"
                        style={{ left: '6%', top: '85.4%', width: '88%', height: '3.2%' }}
                      >
                        {activeEnchantMaxed ? '—' : `${activeEnchantCost.toLocaleString()} ${t('common.gold')}`}
                      </div>

                      <div className="absolute inset-x-3 bottom-2">
                        <ShaiyaBlueBtn
                          type="button"
                          disabled={!activeGear || activeEnchantMaxed || player.gold < activeEnchantCost}
                          onClick={() => activeGear && onEnchantItem(activeGear.id, activeLapisia?.id)}
                          className="w-full py-1.5 rounded-sm text-[11px]"
                        >
                          {activeEnchantMaxed ? 'MAX' : formatUiText(lang, 'bs.enchantBtn', { next: activeGearLvl + 1 })}
                        </ShaiyaBlueBtn>
                      </div>
                    </div>
                  </div>

                  {/* RIGHT: LAPISIA + GEAR SELECTION */}
                  <div className="space-y-1.5 min-w-0">
                    <div className="shaiya-subbox p-1.5 rounded-sm flex items-center justify-between gap-2 text-[10.5px]">
                      <span className="text-[#d8b760]">Lapisia:</span>
                      <select
                        value={activeLapisia?.id ?? ''}
                        onChange={(e) => setSelectedSmithLapisiaId(e.target.value)}
                        className="flex-1 bg-[#120e09] border border-[#6e562b] rounded-sm px-1.5 py-0.5 text-[10.5px] text-white"
                      >
                        {lapisiaList.length === 0 ? (
                          <option value="">{L('Modo Oro directo (sin Lapisia en bolsa)', 'Direct Gold mode (no Lapisia)', 'Mod Aur direct (fără Lapisia)')}</option>
                        ) : (
                          lapisiaList.map((l) => (
                            <option key={l.id} value={l.id}>{translateItemName(l.name, lang)} (x{l.qty})</option>
                          ))
                        )}
                      </select>
                    </div>
                    <div className="space-y-1.5 max-h-[260px] overflow-y-auto shaiya-scroll pr-0.5">
                      {gearList.map((item) => {
                        const lvl = item.enchantLevel ?? 0;
                        const maxed = lvl >= 20;
                        const cost = 1500 + lvl * 900;
                        const chance = Math.max(35, 95 - lvl * 3);
                        const isSel = activeGear?.id === item.id;
                        return (
                          <div
                            key={item.id}
                            onClick={() => setSelectedSmithGearId(item.id)}
                            className={`shaiya-subbox p-2 rounded-sm flex items-center justify-between gap-2 cursor-pointer border ${
                              isSel ? 'border-[#ebc262] bg-[#2a2112]/80' : 'border-[#4b3c23]'
                            }`}
                          >
                            <div className="flex items-center gap-2 min-w-0 flex-1">
                              <div className="w-7 h-7 rounded-sm border border-[#6e562b] bg-[#14100b] flex items-center justify-center shrink-0 overflow-hidden p-0.5">
                                <ItemSpriteIcon sheet={item.spriteSheet} cell={item.spriteCell} accent={item.accent} />
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="text-[11px] font-semibold text-[#f5ecd8] truncate">
                                  {translateItemName(item.name, lang)} {lvl > 0 && <span className="text-[#4ade80]">[+{lvl}]</span>}
                                </div>
                                <div className="text-[10px] text-[#cbb88c]">
                                  {!maxed
                                    ? formatUiText(lang, 'bs.enchantChance', { chance, cost: cost.toLocaleString() })
                                    : t('bs.enchantMax')}
                                </div>
                              </div>
                            </div>
                            <button
                              type="button"
                              disabled={maxed || player.gold < cost}
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedSmithGearId(item.id);
                                onEnchantItem(item.id, activeLapisia?.id);
                              }}
                              className="shaiya-btn px-2.5 py-1.5 rounded-sm text-[10.5px] font-semibold shrink-0 disabled:opacity-40"
                            >
                              {maxed ? 'MAX' : formatUiText(lang, 'bs.enchantBtn', { next: lvl + 1 })}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {smithTab === 'sell' && (
                <div className="grid grid-cols-1 sm:grid-cols-[200px_1fr] gap-2.5 items-start">
                  <div className="w-[200px] max-w-full mx-auto hidden sm:block">
                    <div className="relative w-full aspect-[255/357] rounded-sm overflow-hidden border border-[#7c6334] shadow-[0_6px_18px_rgba(0,0,0,0.85)]">
                      <img
                        src="/shaiya/ui/market_vendor.png"
                        alt={t('bs.tab.vender')}
                        className="w-full h-full object-fill block pointer-events-none"
                        draggable={false}
                      />
                    </div>
                  </div>
                  <div className="space-y-1.5 max-h-[275px] overflow-y-auto shaiya-scroll pr-0.5">
                    {inventory.length === 0 ? (
                      <div className="shaiya-subbox p-3 text-center text-[#b4a482]">
                        {t('wh.invEmpty')}
                      </div>
                    ) : (
                      inventory.map((item) => {
                        const price =
                          item.sellPrice ??
                          (item.kind === 'weapon'
                            ? 950
                            : item.kind === 'armor'
                              ? 800
                              : item.kind === 'shield' || item.kind === 'helmet'
                                ? 650
                                : 120);
                        return (
                          <div
                            key={item.id}
                            className="shaiya-subbox p-2 rounded-sm flex items-center justify-between gap-2"
                          >
                            <div className="flex items-center gap-2 min-w-0 flex-1">
                              <div className="w-7 h-7 rounded-sm border border-[#6e562b] bg-[#14100b] flex items-center justify-center shrink-0 overflow-hidden p-0.5">
                                <ItemSpriteIcon sheet={item.spriteSheet} cell={item.spriteCell} accent={item.accent} />
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="text-[11px] font-semibold text-[#f5ecd8] truncate">
                                  {translateItemName(item.name, lang)}
                                  {item.enchantLevel ? ` [+${item.enchantLevel}]` : ''}
                                  {item.qty > 1 ? ` x${item.qty}` : ''}
                                </div>
                                <div className="text-[10px] text-[#cbb88c]">
                                  {item.equipped
                                    ? L('Equipado (desequipa para vender)', 'Equipped (unequip to sell)', 'Echipat (dezechipează pentru a vinde)')
                                    : L(`Precio NPC: +${price.toLocaleString()} Oro`, `NPC Price: +${price.toLocaleString()} Gold`, `Preț NPC: +${price.toLocaleString()} Aur`)}
                                </div>
                              </div>
                            </div>
                            <button
                              type="button"
                              disabled={Boolean(item.equipped)}
                              onClick={() => onSellItem(item.id)}
                              className="shaiya-btn px-2.5 py-1.5 rounded-sm text-[10.5px] font-semibold shrink-0 disabled:opacity-40"
                            >
                              {t('bs.tab.vender')}
                            </button>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              )}

              {smithTab === 'recreate' && (
                <div className="grid grid-cols-1 sm:grid-cols-[215px_1fr] gap-2.5 items-start">
                  {/* LEFT: GAMEUSA recreate_panel.png */}
                  <div className="w-[215px] max-w-full mx-auto select-none">
                    <div className="relative w-full aspect-[246/440] rounded-sm overflow-hidden border border-[#7c6334] shadow-[0_6px_18px_rgba(0,0,0,0.85)]">
                      <img
                        src="/shaiya/ui/recreate_panel.png"
                        alt={t('bs.tab.recrear')}
                        className="w-full h-full object-fill block pointer-events-none"
                        draggable={false}
                      />

                      {/* Creation Item */}
                      <div
                        style={{ left: '48.8%', top: '19.2%', width: '16%', height: '9%', transform: 'translate(-50%, -50%)' }}
                        className="absolute rounded-[2px] flex items-center justify-center bg-[#120e09]/80 ring-1 ring-[#ebc262]"
                      >
                        {activeGear && (
                          <div className="w-[86%] h-[86%] flex items-center justify-center overflow-hidden">
                            <ItemSpriteIcon sheet={activeGear.spriteSheet} cell={activeGear.spriteCell} accent={activeGear.accent} />
                          </div>
                        )}
                      </div>

                      {/* Vial / Rune */}
                      <div
                        style={{ left: '48.8%', top: '40.0%', width: '16%', height: '9%', transform: 'translate(-50%, -50%)' }}
                        className="absolute rounded-[2px] flex items-center justify-center bg-[#120e09]/80 ring-1 ring-[#60a5fa]/70"
                      >
                        {activeRecreateRune ? (
                          <div className="w-[86%] h-[86%] flex items-center justify-center overflow-hidden">
                            <ItemSpriteIcon sheet={activeRecreateRune.spriteSheet} cell={activeRecreateRune.spriteCell} accent={activeRecreateRune.accent} />
                          </div>
                        ) : (
                          <span className="text-[8.5px] font-bold text-[#ffd86b]">2K G</span>
                        )}
                      </div>

                      {/* Bottom Result Slot */}
                      <div
                        style={{ left: '48.8%', top: '66.4%', width: '19%', height: '10.5%', transform: 'translate(-50%, -50%)' }}
                        className="absolute rounded-[2px] flex items-center justify-center bg-[#120e09]/80 ring-1 ring-[#f4c553]"
                      >
                        {activeGear && (
                          <div className="w-[86%] h-[86%] flex items-center justify-center overflow-hidden">
                            <ItemSpriteIcon sheet={activeGear.spriteSheet} cell={activeGear.spriteCell} accent={activeGear.accent} />
                          </div>
                        )}
                      </div>

                      <div className="absolute inset-x-3 bottom-2.5 space-y-1">
                        {activeGear?.recreateBonus && (
                          <div className="text-[9.5px] text-center bg-black/75 border border-[#4b3c23] rounded-sm px-1.5 py-0.5 text-[#93c5fd] truncate">
                            {activeGear.recreateBonus}
                          </div>
                        )}
                        <ShaiyaBlueBtn
                          type="button"
                          disabled={!activeGear || (!activeRecreateRune && player.gold < 2000)}
                          onClick={() => activeGear && onRecreateItem(activeGear.id, activeRecreateRune?.id)}
                          className="w-full py-1.5 rounded-sm text-[11px]"
                        >
                          {t('bs.recreateBtn')}
                        </ShaiyaBlueBtn>
                      </div>
                    </div>
                  </div>

                  {/* RIGHT: RUNE + GEAR LIST */}
                  <div className="space-y-1.5 max-h-[285px] overflow-y-auto shaiya-scroll pr-0.5">
                    <p className="text-[10.5px] text-[#cbb88c] px-0.5">
                      {t('bs.recreateTitle')}
                    </p>
                    <div className="shaiya-subbox p-1.5 rounded-sm flex items-center justify-between gap-2 text-[10.5px]">
                      <span className="text-[#d8b760]">
                        {L('Runa:', 'Rune:', 'Rună:')}
                      </span>
                      <select
                        value={activeRecreateRune?.id ?? ''}
                        onChange={(e) => setSelectedSmithRecreateRuneId(e.target.value)}
                        className="flex-1 bg-[#120e09] border border-[#6e562b] rounded-sm px-1.5 py-0.5 text-[10.5px] text-white"
                      >
                        {recreateRunes.length === 0 ? (
                          <option value="">
                            {L('Modo Oro directo (2,000 Oro)', 'Direct Gold mode (2,000 Gold)', 'Mod Aur direct (2,000 Aur)')}
                          </option>
                        ) : (
                          recreateRunes.map((r) => (
                            <option key={r.id} value={r.id}>
                              {translateItemName(r.name, lang)} (x{r.qty})
                            </option>
                          ))
                        )}
                      </select>
                    </div>
                    {gearList.map((item) => {
                      const isSel = activeGear?.id === item.id;
                      return (
                        <div
                          key={item.id}
                          onClick={() => setSelectedSmithGearId(item.id)}
                          className={`shaiya-subbox p-2 rounded-sm flex items-center justify-between gap-2 cursor-pointer border ${
                            isSel ? 'border-[#ebc262] bg-[#2a2112]/80' : 'border-[#4b3c23]'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0 flex-1">
                            <div className="w-7 h-7 rounded-sm border border-[#6e562b] bg-[#14100b] flex items-center justify-center shrink-0 overflow-hidden p-0.5">
                              <ItemSpriteIcon sheet={item.spriteSheet} cell={item.spriteCell} accent={item.accent} />
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="text-[11px] font-semibold text-[#f5ecd8] truncate">
                                {translateItemName(item.name, lang)}
                                {item.enchantLevel ? ` [+${item.enchantLevel}]` : ''}
                              </div>
                              <div className="text-[10px] text-[#93c5fd] truncate">
                                {item.recreateBonus
                                  ? `Bonus: ${item.recreateBonus}`
                                  : L('Sin atributo recreado', 'No recreated bonus', 'Fără atribut recreat')}
                              </div>
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={!activeRecreateRune && player.gold < 2000}
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedSmithGearId(item.id);
                              onRecreateItem(item.id, activeRecreateRune?.id);
                            }}
                            className="shaiya-btn px-2.5 py-1.5 rounded-sm text-[10.5px] font-semibold shrink-0 disabled:opacity-40"
                          >
                            {t('bs.recreateBtn')}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </WindowFrame>
        );
      })()}

      {/* 8. ALMACÉN / WAREHOUSE (120 RANURAS · BAG 100) */}
      {windowStates.warehouse === 'open' && (
        <WindowFrame
          id="warehouse"
          title={`${t('win.warehouse')} (${warehouseItems.length}/120)`}
          iconSrc="/shaiya/ui/dock_warehouse.png"
          iconDual={false}
          zIndex={getZ('warehouse')}
          defaultPos={{ x: 185, y: 115 }}
          widthClass="w-[min(640px,96vw)]"
          onFocus={onFocus}
          onMinimize={onMinimize}
          onClose={onClose}
        >
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <input
                type="text"
                value={warehouseSearch}
                onChange={(e) => setWarehouseSearch(e.target.value)}
                placeholder={`${t('common.search')}...`}
                className="flex-1 shaiya-subbox px-2 py-1 text-[11px] text-white placeholder-[#8e7d60]"
              />
              <span className="font-shaiya-num text-[11px] text-[#ffd86b]">
                {player.gold.toLocaleString()} {t('common.gold')}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {/* Vault Bag 100 */}
              <div className="shaiya-subbox p-2 rounded-sm space-y-1.5">
                <div className="flex items-center justify-between text-[11px] font-bold text-[#fde68a]">
                  <span>{t('wh.vaultTitle')} (Bag 100)</span>
                  <span className="font-shaiya-num text-[#86efac]">{warehouseItems.length}/120</span>
                </div>
                <div className="space-y-1 max-h-[245px] overflow-y-auto shaiya-scroll pr-0.5">
                  {warehouseItems.length === 0 ? (
                    <div className="py-8 text-center text-[11px] text-[#9e8e6e]">
                      {t('wh.vaultEmpty')}
                    </div>
                  ) : (
                    warehouseItems
                      .filter((w) => {
                        const q = warehouseSearch.trim().toLowerCase();
                        return (
                          !q ||
                          w.name.toLowerCase().includes(q) ||
                          translateItemName(w.name, lang).toLowerCase().includes(q)
                        );
                      })
                      .map((wItem) => (
                        <div key={wItem.id} className="flex items-center justify-between gap-2 p-1.5 rounded-sm bg-black/50 border border-[#4b3c23]">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <div className="w-7 h-7 rounded-sm border border-[#6e562b] bg-[#14100b] flex items-center justify-center shrink-0">
                              <ItemSpriteIcon sheet={wItem.spriteSheet} cell={wItem.spriteCell} accent={wItem.accent} />
                            </div>
                            <div className="min-w-0">
                              <div className="text-[11px] font-semibold text-[#f5ecd8] truncate">
                                {translateItemName(wItem.name, lang)} {wItem.qty > 1 ? `x${wItem.qty}` : ''}
                              </div>
                              <div className="text-[9.5px] font-shaiya-num text-[#cbb88c]">
                                {L('Ranura', 'Slot', 'Slot')} 100:{wItem.bagSlot ?? wItem.slot ?? 0}
                              </div>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => onWithdrawWarehouse?.(wItem)}
                            className="shaiya-btn px-2 py-1 rounded-sm text-[10px] font-semibold shrink-0"
                          >
                            {t('wh.withdrawBtn')}
                          </button>
                        </div>
                      ))
                  )}
                </div>
              </div>

              {/* Player Bags to Deposit */}
              <div className="shaiya-subbox p-2 rounded-sm space-y-1.5">
                <div className="text-[11px] font-bold text-[#93c5fd]">{t('wh.invTitle')}</div>
                <div className="space-y-1 max-h-[245px] overflow-y-auto shaiya-scroll pr-0.5">
                  {inventory
                    .filter((i) => {
                      if (i.equipped) return false;
                      const q = warehouseSearch.trim().toLowerCase();
                      return (
                        !q ||
                        i.name.toLowerCase().includes(q) ||
                        translateItemName(i.name, lang).toLowerCase().includes(q)
                      );
                    })
                    .map((item) => (
                      <div key={item.id} className="flex items-center justify-between gap-2 p-1.5 rounded-sm bg-black/50 border border-[#4b3c23]">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <div className="w-7 h-7 rounded-sm border border-[#6e562b] bg-[#14100b] flex items-center justify-center shrink-0">
                            <ItemSpriteIcon sheet={item.spriteSheet} cell={item.spriteCell} accent={item.accent} />
                          </div>
                          <div className="min-w-0">
                            <div className="text-[11px] font-semibold text-[#f5ecd8] truncate">
                              {translateItemName(item.name, lang)} {item.qty > 1 ? `x${item.qty}` : ''}
                            </div>
                            <div className="text-[9.5px] text-[#cbb88c] truncate">
                              {L('Bolsa', 'Bag', 'Sac')} {item.bag ?? 1}
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={warehouseItems.length >= 120}
                          onClick={() => onDepositWarehouse?.(item)}
                          className="shaiya-btn px-2 py-1 rounded-sm text-[10px] font-semibold shrink-0 disabled:opacity-40"
                        >
                          {t('wh.depositBtn')}
                        </button>
                      </div>
                    ))}
                </div>
              </div>
            </div>
          </div>
        </WindowFrame>
      )}

      {/* 9. ITEMMAIL / BUZÓN DE PRODUCTOS DEL SERVIDOR */}
      {windowStates.itemmail === 'open' && (
        <WindowFrame
          id="itemmail"
          title={`${t('im.title')} (${itemMailEntries.length})`}
          iconSrc="/shaiya/ui/dock_itemmail.png"
          iconDual={false}
          zIndex={getZ('itemmail')}
          defaultPos={{ x: 220, y: 125 }}
          widthClass="w-[min(640px,96vw)]"
          onFocus={onFocus}
          onMinimize={onMinimize}
          onClose={onClose}
        >
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2 shaiya-subbox px-2.5 py-1.5">
              <div className="text-[11px] text-[#ded2b6]">
                {L(
                  'Objetos y productos enviados por el servidor a tu cuenta.',
                  'Items and server rewards delivered to your account.',
                  'Obiecte și recompense trimise de server în contul tău.'
                )}
              </div>
              <button
                type="button"
                onClick={() => onRefreshItemMail?.()}
                className="shaiya-btn px-2.5 py-1 rounded-sm text-[10.5px] font-semibold shrink-0"
              >
                {t('im.refreshBtn')}
              </button>
            </div>

            {itemMailEntries.length === 0 ? (
              <div className="shaiya-subbox p-6 text-center text-[11.5px] text-[#b4a482]">
                {t('im.empty')}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-[300px] overflow-y-auto shaiya-scroll pr-0.5">
                {itemMailEntries.map((entry) => (
                  <div
                    key={`im-${entry.slot}-${entry.itemId}`}
                    className="shaiya-subbox p-2 rounded-sm border border-[#6e562b] flex flex-col justify-between gap-2"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="w-9 h-9 rounded-sm border border-[#8e6f38] bg-[#14100b] flex items-center justify-center shrink-0">
                        <ItemSpriteIcon sheet={entry.spriteSheet} cell={entry.spriteCell} accent={entry.accent} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-[11.5px] font-bold text-[#fde68a] truncate">
                          {translateItemName(entry.name, lang)}
                        </div>
                        <div className="flex items-center justify-between text-[10px] font-shaiya-num text-[#cbb88c]">
                          <span>{formatUiText(lang, 'im.slotLabel', { slot: entry.slot })}</span>
                          <span className="text-[#86efac]">x{entry.count}</span>
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onTakeItemMail?.(entry.slot)}
                      className="w-full min-h-[34px] shaiya-btn rounded-sm text-[11px] font-bold"
                    >
                      {t('im.takeBtn')}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </WindowFrame>
      )}

      {/* 10. OPTIONS (WITH LANGUAGE SWITCHER) */}
      {windowStates.options === 'open' && (
        <WindowFrame
          id="options"
          title={t('win.options')}
          iconSrc="/shaiya/ui/dock_options.png"
          zIndex={getZ('options')}
          defaultPos={{ x: 210, y: 75 }}
          widthClass="w-[335px]"
          onFocus={onFocus}
          onMinimize={onMinimize}
          onClose={onClose}
        >
          <div className="space-y-2.5 text-[11px]">
            {/* Language Switcher */}
            <div className="shaiya-subbox px-2.5 py-2 space-y-1.5 border border-[#8e6f38]">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-[#f3cf72]">
                  🌐 {t('lang.sectionTitle')}
                </span>
                <span className="text-[10px] text-[#86efac] font-semibold">
                  {LANGUAGE_OPTIONS.find((l) => l.code === lang)?.flag}{' '}
                  {LANGUAGE_OPTIONS.find((l) => l.code === lang)?.nativeName}
                </span>
              </div>
              <p className="text-[10px] text-[#cbb88c] leading-snug">
                {t('lang.sectionSubtitle')}
              </p>
              <div className="grid grid-cols-3 gap-1">
                {LANGUAGE_OPTIONS.map((opt) => {
                  const active = lang === opt.code;
                  return (
                    <button
                      key={opt.code}
                      type="button"
                      onClick={() => setLang(opt.code)}
                      className={`py-1.5 px-1 rounded-sm border text-[10.5px] font-semibold flex items-center justify-center gap-1 transition-colors ${
                        active
                          ? 'bg-[#463620] border-[#ebc262] text-[#fff2cc]'
                          : 'bg-[#17130f] border-[#4b3c23] text-[#cbb88c] hover:text-white'
                      }`}
                    >
                      <span>{opt.flag}</span>
                      <span>{opt.nativeName}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Resolution */}
            <div className="shaiya-subbox px-2.5 py-2 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[#f3cf72]">{t('opt.resolutionTitle')}</span>
                <span className="text-[10px] text-[#cbb88c] uppercase">
                  {t(`opt.resolution.${resolutionPreset}`)}
                </span>
              </div>
              <div className="grid grid-cols-4 gap-1">
                {RESOLUTION_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChangeResolution(opt.id)}
                    className={`py-1 rounded-sm border text-[10.5px] font-semibold ${
                      resolutionPreset === opt.id
                        ? 'bg-[#3e2f16] border-[#ebc262] text-[#fff2cc]'
                        : 'bg-[#17130f] border-[#4b3c23] text-[#cbb88c]'
                    }`}
                    title={`${opt.hint}`}
                  >
                    {t(`opt.resolution.${opt.id}`)}
                  </button>
                ))}
              </div>
            </div>

            {/* 3 Audio Volumes */}
            <div className="shaiya-subbox px-2.5 py-2 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[#f3cf72]">{t('opt.audioTitle')}</span>
                <button
                  type="button"
                  onClick={onToggleMute}
                  className="shaiya-btn px-2 py-0.5 rounded-sm text-[10px]"
                >
                  {soundMuted ? t('opt.unmuteAll') : t('opt.muteAll')}
                </button>
              </div>

              <div className="space-y-0.5">
                <div className="flex justify-between text-[10.5px]">
                  <span>{t('opt.musicLabel')}</span>
                  <span className="font-shaiya-num text-[#fde68a]">
                    {Math.round(musicVolume * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={Math.round(musicVolume * 100)}
                  onChange={(e) => onChangeMusicVolume(Number(e.target.value) / 100)}
                  className="w-full accent-[#d4a94d]"
                />
              </div>

              <div className="space-y-0.5">
                <div className="flex justify-between text-[10.5px]">
                  <span>{t('opt.ambientLabel')}</span>
                  <span className="font-shaiya-num text-[#86efac]">
                    {Math.round(ambientVolume * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={Math.round(ambientVolume * 100)}
                  onChange={(e) => onChangeAmbientVolume(Number(e.target.value) / 100)}
                  className="w-full accent-[#4ade80]"
                />
              </div>

              <div className="space-y-0.5">
                <div className="flex justify-between text-[10.5px]">
                  <span>{t('opt.sfxLabel')}</span>
                  <span className="font-shaiya-num text-[#fca5a5]">
                    {Math.round(sfxVolume * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={Math.round(sfxVolume * 100)}
                  onChange={(e) => onChangeSfxVolume(Number(e.target.value) / 100)}
                  className="w-full accent-[#f87171]"
                />
              </div>
            </div>

            {/* Quick NPC & Guild Menu */}
            <div className="shaiya-subbox px-2.5 py-2 space-y-1.5">
              <div className="font-semibold text-[#f3cf72]">{t('opt.quickAccessTitle')}</div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => onOpenWindow('blacksmith')}
                  className="shaiya-btn px-2 py-1.5 rounded-sm text-[10.5px] font-semibold"
                >
                  {t('opt.btnBlacksmith')} ({t('bs.tab.encantar')})
                </button>
                <button
                  type="button"
                  onClick={() => onOpenWindow('guild')}
                  className="shaiya-btn px-2 py-1.5 rounded-sm text-[10.5px] font-semibold"
                >
                  {t('opt.btnGuild')}
                </button>
              </div>
            </div>

            {/* Touch & Camera */}
            <div className="flex items-center justify-between shaiya-subbox px-2.5 py-1.5">
              <span>{t('opt.touchButtons')}</span>
              <button
                type="button"
                onClick={onToggleTouchControls}
                className="shaiya-btn px-2.5 py-1 rounded-sm text-[10.5px]"
              >
                {touchControlsEnabled ? t('common.on') : t('common.off')}
              </button>
            </div>

            <div className="shaiya-subbox px-2.5 py-1.5 space-y-0.5">
              <div className="flex justify-between">
                <span>{t('opt.cameraSensitivity')}</span>
                <span className="font-shaiya-num text-[#f3cf72]">
                  {cameraSensitivity.toFixed(1)}x
                </span>
              </div>
              <input
                type="range"
                min={0.5}
                max={2.0}
                step={0.1}
                value={cameraSensitivity}
                onChange={(e) => onChangeSensitivity(Number(e.target.value))}
                className="w-full accent-[#d4a94d]"
              />
            </div>

            {/* Screen Orientation Toggle */}
            <div className="flex items-center justify-between shaiya-subbox px-2.5 py-2">
              <div className="space-y-0.5">
                <span className="font-semibold text-[#f3cf72]">{t('opt.screenOrientation')}</span>
                <p className="text-[10px] text-[#cbb88c]">
                  {screenOrientation === 'landscape' ? t('opt.orientation.landscape') : t('opt.orientation.portrait')}
                </p>
              </div>
              <button
                type="button"
                onClick={onToggleOrientation}
                className="shaiya-btn px-3 py-1.5 rounded-sm text-[10.5px] font-semibold flex items-center gap-1.5"
              >
                <span>🔄</span>
                <span>{t('opt.orientation.toggle')}</span>
              </button>
            </div>

            {/* Diagnostic Log Export (.txt) */}
            <div className="shaiya-subbox px-2.5 py-2 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-[#f3cf72]">
                  {L('Diagnóstico de Red (.txt)', 'Network Diagnostic (.txt)', 'Diagnostic Rețea (.txt)')}
                </span>
                <span className="text-[9.5px] text-[#cbb88c]">
                  {networkMode === 'online' ? 'ONLINE' : 'LOCAL'}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-1">
                <button
                  type="button"
                  onClick={handleSaveWorldLog}
                  className="shaiya-btn py-1 px-1.5 rounded-sm text-[10px] font-semibold"
                >
                  {L('Guardar .txt', 'Save .txt', 'Salvează .txt')}
                </button>
                <button
                  type="button"
                  onClick={handleShareWorldLog}
                  className="shaiya-btn py-1 px-1.5 rounded-sm text-[10px] font-semibold"
                >
                  {L('Compartir', 'Share', 'Partajează')}
                </button>
                <button
                  type="button"
                  onClick={handleCopyWorldLog}
                  className="shaiya-btn py-1 px-1.5 rounded-sm text-[10px] font-semibold"
                >
                  {L('Copiar', 'Copy', 'Copiază')}
                </button>
              </div>
              {diagLogStatus && (
                <p className="text-[10px] text-[#fde68a] break-all leading-snug">{diagLogStatus}</p>
              )}
            </div>

            {onSyncPatchMobile && (
              <div className="shaiya-subbox px-2.5 py-2 space-y-1.5 border border-[#4a5c78]">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-semibold text-[#93c5fd] text-[11px]">
                      🔄 {L('Actualizador patch_mobile', 'patch_mobile Updater', 'Actualizare patch_mobile')}
                    </div>
                    <p className="text-[9.5px] text-[#cbd5e1] truncate">
                      {patchSyncStatus || L('Sincroniza trajes .GLB, mapas y audio desde XAMPP', 'Sync .GLB costumes, maps and audio from XAMPP', 'Sincronizează .GLB și resurse')}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={patchSyncBusy}
                    onClick={onSyncPatchMobile}
                    className="shaiya-btn px-2.5 py-1 rounded-sm text-[10.5px] font-semibold shrink-0 disabled:opacity-50"
                  >
                    {patchSyncBusy ? L('Actualizando...', 'Updating...', 'Se actualizează...') : L('Actualizar', 'Update', 'Actualizează')}
                  </button>
                </div>
              </div>
            )}

            {/* Exit Controls */}
            <div className="grid grid-cols-2 gap-1.5 pt-0.5">
              <button
                type="button"
                onClick={() => {
                  onClose('options');
                  onExitToCharacterSelect();
                }}
                className="shaiya-btn py-1.5 rounded-sm text-[10.5px] font-semibold"
              >
                {t('opt.returnCharSelect')}
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose('options');
                  onExitGame();
                }}
                className="py-1.5 rounded-sm bg-gradient-to-b from-[#6e2420] to-[#3d110f] border border-[#b4534a] text-[#fee2e2] hover:border-[#f87171] text-[10.5px] font-semibold"
              >
                {t('opt.logoutAccount')}
              </button>
            </div>

            <div className="flex justify-center pt-0.5">
              <PWAInstallButton compact />
            </div>
          </div>
        </WindowFrame>
      )}
    </>
  );
};
