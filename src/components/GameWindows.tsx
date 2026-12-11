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

interface WindowFrameProps {
  id: WindowId;
  title: string;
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
  zIndex,
  defaultPos,
  widthClass,
  onFocus,
  onMinimize,
  onClose,
  children,
}) => {
  const [offset, setOffset] = useState(defaultPos);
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
        className="shaiya-header flex items-center justify-between px-3 py-1.5 cursor-grab active:cursor-grabbing select-none shrink-0"
      >
        <div className="w-12" />
        <h2 className="text-[13px] font-semibold text-[#f3e4be] tracking-wide truncate">
          {title}
        </h2>
        <div className="flex items-center gap-1 w-12 justify-end">
          <button
            type="button"
            onClick={() => onMinimize(id)}
            className="w-6 h-6 flex items-center justify-center rounded-sm text-xs font-bold text-[#e5cb84] hover:bg-[#493b24]"
            title="Minimizar a la barra inferior"
          >
            –
          </button>
          <button
            type="button"
            onClick={() => onClose(id)}
            className="w-6 h-6 flex items-center justify-center rounded-sm text-sm font-bold text-[#e5cb84] hover:bg-[#5c2520]"
            title="Cerrar"
          >
            ×
          </button>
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
  skills: SkillDef[];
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
  onRecreateItem: (itemId: string) => void;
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
  onExitToCharacterSelect: () => void;
  onExitGame: () => void;
}

type InventoryFilterTab = 'all' | 'wings' | 'costume' | 'pet' | 'mount' | 'gear';
type MallUiTab = MallTab | 'CustomGlb';

const MALL_TABS: { id: MallUiTab; label: string }[] = [
  { id: 'Popular', label: 'Popular' },
  { id: 'Essentials', label: 'Esenciales' },
  { id: 'Buffs', label: 'Buffs' },
  { id: 'Packages', label: 'Packs' },
  { id: 'Costumes', label: 'Trajes' },
  { id: 'CustomGlb', label: 'Mis .GLB (PC)' },
  { id: 'Pets', label: 'Pets' },
  { id: 'Wings', label: 'Alas' },
  { id: 'Mounts', label: 'Monturas' },
];

const INV_FILTER_TABS: { id: InventoryFilterTab; label: string }[] = [
  { id: 'all', label: 'Todo' },
  { id: 'wings', label: 'Alas' },
  { id: 'costume', label: 'Trajes' },
  { id: 'pet', label: 'Pets' },
  { id: 'mount', label: 'Monturas' },
  { id: 'gear', label: 'Equipo' },
];

function formatShortInvName(item: InventoryItem): string {
  return item.name
    .replace(/^Pet:\s*/i, '')
    .replace(/^Piedra Invoca\s*/i, '')
    .replace(/^Montura\s*/i, '')
    .replace(/^Alas de\s*/i, '')
    .replace(/^Alas\s*/i, '')
    .replace(/^Traje\s*/i, '')
    .replace(/^Armadura\s*/i, '')
    .replace(/^Poción de\s*/i, 'Poc. ')
    .trim();
}
const SKILL_TABS: SkillCategory[] = ['Passive', 'Basic', 'Combat', 'Special'];
const RESOLUTION_OPTIONS: { id: ResolutionPreset; label: string; hint: string }[] = [
  { id: 'baja', label: 'Baja', hint: '60%' },
  { id: 'media', label: 'Media', hint: '80%' },
  { id: 'alta', label: 'Alta', hint: '100%' },
  { id: 'ultra', label: 'Ultra', hint: '125%' },
];

const EQUIP_DOLL_SLOTS: { slot: number; label: string; matchKinds: InventoryItem['kind'][] }[] = [
  { slot: 0, label: 'Casco', matchKinds: ['helmet'] },
  { slot: 1, label: 'Armadura', matchKinds: ['armor'] },
  { slot: 2, label: 'Pantalón', matchKinds: ['armor'] },
  { slot: 3, label: 'Guantes', matchKinds: ['armor'] },
  { slot: 4, label: 'Botas', matchKinds: ['armor'] },
  { slot: 5, label: 'Arma', matchKinds: ['weapon'] },
  { slot: 6, label: 'Escudo', matchKinds: ['shield'] },
  { slot: 7, label: 'Capa', matchKinds: ['armor'] },
  { slot: 8, label: 'Collar', matchKinds: ['utility'] },
  { slot: 9, label: 'Anillo 1', matchKinds: ['utility'] },
  { slot: 10, label: 'Anillo 2', matchKinds: ['utility'] },
  { slot: 11, label: 'Brazal 1', matchKinds: ['utility'] },
  { slot: 12, label: 'Brazal 2', matchKinds: ['utility'] },
  { slot: 13, label: 'Montura', matchKinds: ['mount'] },
  { slot: 14, label: 'Mascota', matchKinds: ['pet'] },
  { slot: 15, label: 'Traje', matchKinds: ['costume'] },
  { slot: 16, label: 'Alas', matchKinds: ['wings'] },
];

export const GameWindows: React.FC<GameWindowsProps> = ({
  windowStates,
  zOrder,
  player,
  appearance,
  skills,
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
  onExitToCharacterSelect,
  onExitGame,
}) => {
  const [mallTab, setMallTab] = useState<MallUiTab>('Popular');
  const [mallSearch, setMallSearch] = useState('');
  const [selectedMallId, setSelectedMallId] = useState<string>('mall_wings_angel');
  const [selectedGlbId, setSelectedGlbId] = useState<string | null>(null);
  const [glbBusy, setGlbBusy] = useState(false);
  const [glbError, setGlbError] = useState<string | null>(null);
  const glbFileInputRef = useRef<HTMLInputElement | null>(null);
  const [giftModalOpen, setGiftModalOpen] = useState(false);
  const [giftTargetInput, setGiftTargetInput] = useState('');
  const [invFilter, setInvFilter] = useState<InventoryFilterTab>('all');
  const [invBagNum, setInvBagNum] = useState<0 | 1 | 2 | 3 | 4 | 5>(0);
  const [inspectedInvId, setInspectedInvId] = useState<string | null>(null);
  const [previewYaw, setPreviewYaw] = useState(0);
  const [previewReset, setPreviewReset] = useState(0);
  const [skillTab, setSkillTab] = useState<SkillCategory>('Basic');
  const [smithTab, setSmithTab] = useState<'repair' | 'link' | 'extract' | 'enchant' | 'sell' | 'recreate'>('repair');
  const [selectedSmithGearId, setSelectedSmithGearId] = useState<string>('');
  const [selectedSmithLapisId, setSelectedSmithLapisId] = useState<string>('');
  const [selectedSmithHammerId, setSelectedSmithHammerId] = useState<string>('');
  const [selectedSmithLapisiaId, setSelectedSmithLapisiaId] = useState<string>('');
  const [warehouseSearch, setWarehouseSearch] = useState('');
  const [guildNameInput, setGuildNameInput] = useState('');
  const [guildNoticeDraft, setGuildNoticeDraft] = useState(guild.notice);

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
      setGlbError(err instanceof Error ? err.message : 'No se pudo cargar el archivo .GLB.');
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
    const hay = `${i.name} ${i.description} ${i.productCode ?? ''}`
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
      {windowStates.status === 'open' && (
        <WindowFrame
          id="status"
          title="Status [T]"
          zIndex={getZ('status')}
          defaultPos={{ x: 26, y: 120 }}
          widthClass="w-[265px]"
          onFocus={onFocus}
          onMinimize={onMinimize}
          onClose={onClose}
        >
          <div className="space-y-2">
            <div className="text-center text-sm font-semibold text-[#f3ecd8]">
              Lv.{player.level} {player.name}
            </div>

            <div className="grid grid-cols-2 gap-1.5 text-[11px]">
              <div className="flex items-center justify-between shaiya-subbox px-2 py-0.5">
                <span className="text-[#c5b593]">Class</span>
                <span className="text-white">{player.className}</span>
              </div>
              <div className="flex items-center justify-between shaiya-subbox px-2 py-0.5">
                <span className="text-[#c5b593]">Mode</span>
                <span className="text-white font-semibold">{player.mode}</span>
              </div>
            </div>

            <div className="flex items-center gap-1.5 text-[11px]">
              <span className="text-[#d6c293] w-10">Title</span>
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
                  ['STR', 'str'],
                  ['WIS', 'wis'],
                  ['REC', 'rec'],
                  ['DEX', 'dex'],
                  ['INT', 'int'],
                  ['LUC', 'luc'],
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
                      title={`Subir ${label}`}
                    >
                      +
                    </button>
                  )}
                </div>
              ))}
            </div>

            <div className="flex items-center justify-end gap-2 text-[11px]">
              <span className="text-[#d8b760]">Usable Point</span>
              <span className="shaiya-subbox px-2.5 py-0.5 font-shaiya-num text-white">
                {player.usableStatPoints} Punto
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
                <span className="text-[#d8b760] w-9">Magic</span>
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
                <span className="text-[#d8b760] w-8">Stat</span>
                <span className="flex-1 shaiya-subbox text-center py-0.5 text-[10px] text-white truncate">
                  {player.element}
                </span>
              </div>
              <div className="flex items-center justify-between gap-1">
                <span className="text-[#d8b760] w-9">Resist</span>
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
                <span className="text-[#d8b760] w-16">ATK Speed</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="shaiya-subbox flex-1 text-center py-0.5 text-white">
                  {player.movSpeedLabel}
                </span>
                <span className="text-[#d8b760] w-16">MOV Speed</span>
              </div>
            </div>

            <div className="border-t border-[#4b3d24] pt-1.5 grid grid-cols-2 gap-1 text-[11px]">
              <div className="flex justify-between shaiya-subbox px-1.5 py-0.5">
                <span className="text-[#d8b760]">Kill</span>
                <span className="font-shaiya-num">{player.kill}</span>
              </div>
              <div className="flex justify-between shaiya-subbox px-1.5 py-0.5">
                <span className="text-[#d8b760]">Death</span>
                <span className="font-shaiya-num">{player.death}</span>
              </div>
              <div className="flex justify-between shaiya-subbox px-1.5 py-0.5">
                <span className="text-[#d8b760]">Victory</span>
                <span className="font-shaiya-num">{player.victory}</span>
              </div>
              <div className="flex justify-between shaiya-subbox px-1.5 py-0.5">
                <span className="text-[#d8b760]">Defeat</span>
                <span className="font-shaiya-num">{player.defeat}</span>
              </div>
            </div>
          </div>
        </WindowFrame>
      )}

      {/* 2. ITEM MALL (SERVER PRODUCTLIST + BUNDLE PREVIEW + GIFT BOX) */}
      {windowStates.mall === 'open' && (
        <WindowFrame
          id="mall"
          title="Item Mall"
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
                  <span className="text-[#d8b760]">Name</span>
                  <span className="text-white">{player.name} Lev.{player.level}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#d8b760]">Class</span>
                  <span className="text-white">{player.className}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#d8b760]">Server</span>
                  <span className="text-white">{player.server}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#d8b760]">Mode</span>
                  <span className="text-white">{player.mode}</span>
                </div>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-[#d8b760] text-[11px]">Preview</span>
                <button
                  type="button"
                  onClick={() => {
                    setPreviewYaw(0);
                    setPreviewReset((n) => n + 1);
                  }}
                  className="shaiya-btn px-2 py-0.5 text-[10px] rounded-sm"
                >
                  Reset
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
                    title="Girar izquierda"
                  >
                    ◀
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewYaw((s) => s + 0.55)}
                    className="shaiya-btn w-6 h-5 text-[10px] rounded-sm"
                    title="Girar derecha"
                  >
                    ▶
                  </button>
                </div>
              </div>

              <div className="space-y-1">
                <div className="text-[#d8b760] text-[11px]">Point</div>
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
                  <span>Gift Box (Itemmail)</span>
                  <span className="font-shaiya-num px-1.5 rounded bg-black/50 text-[#fde68a]">
                    {itemMailEntries.length}
                  </span>
                </button>
              </div>
            </div>

            {/* Right Multi-Column Server Catalog + Bundle Preview */}
            <div className="flex flex-col justify-between gap-2 min-w-0">
              <div className="flex flex-wrap gap-1 border-b border-[#5b4827] pb-1.5">
                {MALL_TABS.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      setMallTab(t.id);
                      setMallSearch('');
                      if (t.id !== 'CustomGlb') {
                        const first = mergedMallItems.find((m) => m.tab === t.id);
                        if (first) setSelectedMallId(first.id);
                      }
                    }}
                    className={`px-2 py-1 text-[11px] rounded-t-sm border ${
                      mallTab === t.id
                        ? 'bg-[#2a3159] border-[#7888d4] text-white font-semibold'
                        : 'bg-[#1c1711] border-[#4a3c23] text-[#c9b896] hover:text-white'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {mallTab === 'CustomGlb' ? (
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 shaiya-subbox p-2 rounded-sm">
                    <div className="min-w-0 flex-1">
                      <div className="text-[11px] font-semibold text-[#fde68a]">
                        Trajes 3D propios (.GLB / .GLTF desde tu PC)
                      </div>
                      <div className="text-[10px] text-[#cbb88c]">
                        Se guardan en tu navegador y se animan automáticamente con tu personaje.
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={glbBusy}
                      onClick={triggerGlbFileUpload}
                      className="shaiya-btn px-2.5 py-1 text-[11px] font-semibold rounded-sm text-[#fde68a] shrink-0 disabled:opacity-50"
                    >
                      {glbBusy ? 'Cargando...' : '+ Subir .GLB desde PC'}
                    </button>
                  </div>

                  {glbError && (
                    <div className="px-2 py-1 rounded-sm bg-[#451a1a] border border-[#b91c1c] text-[10.5px] text-[#fecaca]">
                      {glbError}
                    </div>
                  )}

                  {customGlbCostumes.length === 0 ? (
                    <div className="shaiya-subbox p-5 text-center space-y-2 rounded-sm">
                      <div className="text-[11.5px] text-[#e5dcc5]">
                        Aún no has cargado ningún traje .GLB desde tu PC.
                      </div>
                      <div className="text-[10px] text-[#cbb88c]">
                        Acepta trajes en T-Pose / A-Pose con texturas PBR o esqueletos Mixamo/Blender.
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
                                  {equipped ? 'Quitar' : 'Equipar'}
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onDeleteCustomGlb?.(glb.id);
                                  }}
                                  className="shaiya-btn px-1.5 py-0.5 text-[10px] rounded-sm text-[#fca5a5]"
                                  title="Eliminar de navegador"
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
                              Ajustes de encaje · {selectedGlbEntry.name}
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
                                  hideHead: false,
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
                              className="shaiya-btn px-2 py-0.5 text-[9.5px] rounded-sm"
                            >
                              Restablecer
                            </button>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-3 gap-y-1.5 text-[10px]">
                            <label className="flex items-center gap-2">
                              <span className="text-[#cbb88c] w-14 shrink-0">Escala</span>
                              <input
                                type="range"
                                min={0.4}
                                max={2.0}
                                step={0.02}
                                value={selectedGlbEntry.scale}
                                onChange={(e) =>
                                  onUpdateCustomGlb(selectedGlbEntry.id, {
                                    scale: Number(e.target.value),
                                  })
                                }
                                className="flex-1 accent-[#d8b057]"
                              />
                              <span className="font-shaiya-num text-white w-9 text-right">
                                {selectedGlbEntry.scale.toFixed(2)}x
                              </span>
                            </label>

                            <label className="flex items-center gap-2">
                              <span className="text-[#cbb88c] w-14 shrink-0">Altura Y</span>
                              <input
                                type="range"
                                min={-0.5}
                                max={0.5}
                                step={0.02}
                                value={selectedGlbEntry.offsetY}
                                onChange={(e) =>
                                  onUpdateCustomGlb(selectedGlbEntry.id, {
                                    offsetY: Number(e.target.value),
                                  })
                                }
                                className="flex-1 accent-[#d8b057]"
                              />
                              <span className="font-shaiya-num text-white w-9 text-right">
                                {selectedGlbEntry.offsetY.toFixed(2)}
                              </span>
                            </label>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] pt-0.5">
                            <div className="flex items-center gap-1">
                              <span className="text-[#cbb88c]">Giro:</span>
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
                            </div>

                            <div className="flex items-center gap-1">
                              <span className="text-[#cbb88c]">Rig:</span>
                              {(
                                [
                                  ['auto', 'Animado'],
                                  ['rigid', 'Torso fijo'],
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
                              Ocultar armadura base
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
                              Ocultar cabeza/pelo (cuerpo completo)
                            </label>
                          </div>

                          {/* Ajuste de Arma en Mano (Posición, Rotación, Escala, Mano) */}
                          <div className="pt-1.5 mt-1 border-t border-[#4b3d24] space-y-1.5">
                            <div className="flex items-center justify-between gap-2 text-[10px]">
                              <span className="font-semibold text-[#93c5fd]">
                                Ajuste de Arma en Mano (en vivo)
                              </span>
                              <div className="flex items-center gap-1.5">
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
                                  {selectedGlbEntry.swapWeaponHand ? 'Mano: Invertida' : 'Mano: Auto'}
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
                                  Reset Arma
                                </button>
                              </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-3 gap-y-1 text-[10px]">
                              {(
                                [
                                  ['weaponOffsetX', 'Arma X', -0.45, 0.45, 0.01, 2],
                                  ['weaponOffsetY', 'Arma Y', -0.45, 0.45, 0.01, 2],
                                  ['weaponOffsetZ', 'Arma Z', -0.45, 0.45, 0.01, 2],
                                  ['weaponScale', 'Escala Arma', 0.4, 2.2, 0.05, 2],
                                  ['weaponRotX', 'Rot X', -180, 180, 5, 0],
                                  ['weaponRotY', 'Rot Y', -180, 180, 5, 0],
                                  ['weaponRotZ', 'Rot Z', -180, 180, 5, 0],
                                ] as const
                              ).map(([field, label, min, max, step, dec]) => {
                                const val =
                                  (selectedGlbEntry[field] as number | undefined) ??
                                  (field === 'weaponScale' ? 1 : 0);
                                return (
                                  <label key={field} className="flex items-center gap-1.5">
                                    <span className="text-[#cbb88c] w-16 shrink-0">{label}</span>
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
                                      className="flex-1 accent-[#60a5fa]"
                                    />
                                    <span className="font-shaiya-num text-white w-10 text-right">
                                      {dec === 0 ? `${Math.round(val)}°` : val.toFixed(dec)}
                                    </span>
                                  </label>
                                );
                              })}
                            </div>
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
                          ? 'Quitar del personaje'
                          : 'Equipar en mundo'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onClose('mall')}
                      className="shaiya-btn px-3 py-1 text-[11px] rounded-sm"
                    >
                      Cerrar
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
                  placeholder="Buscar por nombre o código (TY1...)..."
                  className="flex-1 shaiya-subbox px-2 py-1 text-[11px] text-white placeholder-[#8e7d60] focus:outline-none focus:border-[#d8b057]"
                />
                <span className="text-[10px] font-shaiya-num text-[#cbb88c] shrink-0">
                  {filteredMall.length} prod.
                </span>
              </div>

              {/* 2–3 Column Product Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5 max-h-[210px] overflow-y-auto shaiya-scroll pr-0.5">
                {filteredMall.length === 0 && (
                  <div className="col-span-full py-6 text-center text-[11px] text-[#cbb88b]">
                    Sin coincidencias en esta pestaña.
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
                          {item.name}
                        </div>
                        <div className="flex items-center justify-between text-[10px] gap-1">
                          <span className="text-white font-shaiya-num truncate">
                            {item.price === 0 ? '0 AP' : `${item.price.toLocaleString()} AP`}
                          </span>
                          {itemEquipped ? (
                            <span className="text-[9.5px] font-bold text-[#4ade80] shrink-0">EQ</span>
                          ) : reqLvl > 1 ? (
                            <span className="text-[#ef4444] font-semibold shrink-0">( Nv. {reqLvl} )</span>
                          ) : (
                            item.bundleItems && item.bundleItems.length > 1 && (
                              <span className="text-[#93c5fd] font-shaiya-num shrink-0">
                                {item.bundleItems.length} obj.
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
                      {selectedMallItem.name}
                      {selectedMallItem.productCode ? ` · ${selectedMallItem.productCode}` : ''}
                    </span>
                    <span className="text-[10px] text-[#cbb88c] shrink-0">
                      {selectedMallItem.bundleItems && selectedMallItem.bundleItems.length > 0
                        ? `Incluye (${selectedMallItem.bundleItems.length} objetos)`
                        : 'Artículo individual'}
                    </span>
                  </div>
                  {selectedMallItem.bundleItems && selectedMallItem.bundleItems.length > 0 ? (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-1 max-h-[82px] overflow-y-auto shaiya-scroll pr-0.5">
                      {selectedMallItem.bundleItems.slice(0, 24).map((bi, bIdx) => (
                        <div
                          key={`${bi.itemId}-${bIdx}`}
                          className="flex items-center gap-1.5 px-1.5 py-0.5 rounded-sm bg-black/50 border border-[#4a3c23] text-[9.5px]"
                          title={`${bi.name} x${bi.qty}`}
                        >
                          <div className="w-5 h-5 shrink-0 flex items-center justify-center overflow-hidden">
                            <ItemSpriteIcon sheet={bi.spriteSheet} cell={bi.spriteCell} accent="#d8b760" />
                          </div>
                          <span className="truncate text-[#e5dcc5] flex-1">{bi.name}</span>
                          {bi.qty > 1 && (
                            <span className="font-shaiya-num text-[#ffd86b] shrink-0">x{bi.qty}</span>
                          )}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-[10.5px] text-[#cbb88c] leading-snug">
                      {selectedMallItem.description}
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
                    placeholder="Nombre del jugador destinatario..."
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
                    Enviar
                  </button>
                  <button
                    type="button"
                    onClick={() => setGiftModalOpen(false)}
                    className="shaiya-btn px-2 py-1 text-[10.5px] rounded-sm"
                  >
                    Cancelar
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
                    {isSelectedCosmeticEquipped ? 'Quitar' : 'Equipar ahora'}
                  </button>
                )}
                {selectedMallItem?.productCode && onGiftMallItem && (
                  <button
                    type="button"
                    disabled={player.apPoints < selectedMallItem.price}
                    onClick={() => setGiftModalOpen((v) => !v)}
                    className="shaiya-btn px-3 py-1 text-[11px] rounded-sm disabled:opacity-40"
                  >
                    Regalar
                  </button>
                )}
                <button
                  type="button"
                  disabled={!selectedMallItem || player.apPoints < selectedMallItem.price}
                  onClick={() => selectedMallItem && onBuyMallItem(selectedMallItem, false)}
                  className="shaiya-btn px-3 py-1 text-[11px] rounded-sm font-semibold disabled:opacity-40"
                >
                  {isSelectedCosmetic ? 'Comprar / Bolsa' : 'Comprar'}
                </button>
                <button
                  type="button"
                  onClick={() => onClose('mall')}
                  className="shaiya-btn px-3 py-1 text-[11px] rounded-sm"
                >
                  Cerrar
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
          title={`Habilidades · ${player.className} [K]`}
          zIndex={getZ('skill')}
          defaultPos={{ x: Math.max(40, window.innerWidth - 335), y: 175 }}
          widthClass="w-[310px]"
          onFocus={onFocus}
          onMinimize={onMinimize}
          onClose={onClose}
        >
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2 text-[11px]">
              <span className="text-[#c5b38c] truncate">Clase: <strong className="text-[#f3cf72]">{player.className}</strong></span>
              <div className="flex items-center gap-1.5 shrink-0">
                <span className="text-[#d8b760]">Puntos Hab.</span>
                <span className="shaiya-subbox px-2.5 py-0.5 font-shaiya-num text-[#fde68a] font-bold">
                  {player.usableSkillPoints} Pt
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
                    {cat}
                  </button>
                ))}
              </div>

              {/* Skill List */}
              <div className="space-y-1.5 max-h-[280px] overflow-y-auto shaiya-scroll pr-0.5">
                {skills
                  .filter((s) => s.category === skillTab)
                  .map((sk) => {
                    const canUpgrade = player.usableSkillPoints >= sk.pointCost;
                    const reachLabel =
                      sk.combatMode === 'melee'
                        ? `Cuerpo (${sk.rangeMeters}m)`
                        : sk.rangeMeters > 0
                          ? `${sk.rangeMeters}m`
                          : sk.combatMode === 'heal'
                            ? 'Curación'
                            : 'Pasiva/Aura';
                    const powerLabel =
                      sk.damageBase > 0
                        ? `Daño ${sk.damageBase}`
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
                        title={sk.description}
                      >
                        <button
                          type="button"
                          onClick={() => onCastSkill(sk.id)}
                          className="relative w-10 h-10 shrink-0 rounded-sm bg-[#16120d] border border-[#7c6335] flex items-center justify-center hover:border-[#f0c766] overflow-hidden"
                          title="Usar habilidad"
                        >
                          <SkillArtIcon kind={sk.iconKind} accent={sk.accent} iconId={sk.skillIconId} />
                          <span className="absolute bottom-0 right-0.5 text-[9px] font-shaiya-num font-bold text-[#fde68a] bg-black/80 px-0.5 rounded-tl">
                            {sk.level}
                          </span>
                        </button>

                        <div className="min-w-0 flex-1">
                          <div className="text-[11.5px] font-medium text-[#f5ecd8] truncate">
                            {sk.name} <span className="text-[#f3cf72] text-[10px]">Lv{sk.level}</span>
                          </div>
                          <div className="text-[10px] text-[#e05a5a] truncate">
                            Nv.{sk.reqLevel} · <span className="text-[#c5b38c]">{reachLabel}</span>
                            {powerLabel ? <span className="text-[#86efac]"> · {powerLabel}</span> : null}
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 text-[9.5px] font-shaiya-num mt-0.5">
                            {sk.mpCost > 0 && <span className="text-[#7dd3fc]">MP {sk.mpCost}</span>}
                            {sk.spCost > 0 && <span className="text-[#fde047]">SP {sk.spCost}</span>}
                            {sk.mpCost === 0 && sk.spCost === 0 && (
                              <span className="text-[#94a3b8]">Sin costo MP/SP</span>
                            )}
                            <span className="text-[#d8b760]">· Subir: {sk.pointCost} Pt</span>
                          </div>
                        </div>

                        <button
                          type="button"
                          disabled={!canUpgrade}
                          onClick={() => onUpgradeSkill(sk.id)}
                          className={`w-6 h-7 shaiya-btn text-[11px] flex items-center justify-center rounded-sm shrink-0 ${
                            !canUpgrade ? 'opacity-40 cursor-not-allowed' : ''
                          }`}
                          title={
                            canUpgrade
                              ? `Subir nivel (cuesta ${sk.pointCost} Pt)`
                              : `Requiere ${sk.pointCost} Pt de habilidad`
                          }
                        >
                          ▲
                        </button>
                      </div>
                    );
                  })}
              </div>
            </div>
          </div>
        </WindowFrame>
      )}

      {/* 4. INVENTORY [I] — 17-SLOT EQUIPDOLL + BAGS 1-5 */}
      {windowStates.inventory === 'open' && (
        <WindowFrame
          id="inventory"
          title="Inventario y Equipo [I]"
          zIndex={getZ('inventory')}
          defaultPos={{ x: 65, y: 120 }}
          widthClass="w-[min(365px,96vw)]"
          onFocus={onFocus}
          onMinimize={onMinimize}
          onClose={onClose}
        >
          <div className="space-y-2">
            <div className="flex items-center justify-between shaiya-subbox px-2.5 py-1 text-[11px]">
              <span className="text-[#d8b760]">Oro disponible</span>
              <span className="font-shaiya-num text-[#ffd86b]">
                {player.gold.toLocaleString()} Oro
              </span>
            </div>

            {/* 17-Slot EquipDoll Paperdoll */}
            <div className="shaiya-subbox p-1.5 rounded-sm space-y-1">
              <div className="flex items-center justify-between text-[10px] text-[#d8b760] font-semibold">
                <span>Equipamiento (17 Ranuras · Paperdoll)</span>
                <span className="text-[#86efac]">{inventory.filter((i) => i.equipped).length} activos</span>
              </div>
              <div className="grid grid-cols-6 gap-1">
                {EQUIP_DOLL_SLOTS.map((es) => {
                  const eqItem = inventory.find(
                    (i) =>
                      i.equipped &&
                      ((typeof i.bag === 'number' && i.bag === 0 && i.bagSlot === es.slot) ||
                        (i.bag === undefined && es.matchKinds.includes(i.kind) &&
                          (es.slot !== 1 && es.slot !== 2 && es.slot !== 3 && es.slot !== 4 ? true : es.slot === 1)))
                  );
                  return (
                    <button
                      key={`eqdoll-${es.slot}`}
                      type="button"
                      onClick={() => eqItem && onUseInventoryItem(eqItem.id)}
                      title={eqItem ? `${es.label}: ${eqItem.name}` : `${es.label} (Vacío)`}
                      className={`h-9 rounded-sm border flex flex-col items-center justify-center px-0.5 text-[7.5px] ${
                        eqItem
                          ? 'bg-[#2a2112] border-[#ebc262] text-[#fde68a]'
                          : 'bg-[#120f0c] border-[#3d301c] text-[#6d5f44]'
                      }`}
                    >
                      {eqItem ? (
                        <div className="w-5 h-5 flex items-center justify-center overflow-hidden">
                          <ItemSpriteIcon sheet={eqItem.spriteSheet} cell={eqItem.spriteCell} accent={eqItem.accent} />
                        </div>
                      ) : (
                        <span className="truncate w-full text-center">{es.label}</span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Bags 1..5 Selector + Category Filter */}
            <div className="flex flex-wrap items-center gap-1">
              {([0, 1, 2, 3, 4, 5] as const).map((b) => (
                <button
                  key={`bag-${b}`}
                  type="button"
                  onClick={() => setInvBagNum(b)}
                  className={`px-1.5 py-0.5 text-[9.5px] rounded-sm border font-shaiya-num ${
                    invBagNum === b
                      ? 'bg-[#3e2f16] border-[#d8ad4c] text-[#fff2cc] font-semibold'
                      : 'bg-[#16120d] border-[#433621] text-[#b4a482]'
                  }`}
                >
                  {b === 0 ? 'Todas' : `B${b}`}
                </button>
              ))}
              {INV_FILTER_TABS.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setInvFilter(tab.id)}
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

            {(invFilter === 'costume' || customGlbCostumes.length > 0) && (
              <div className="shaiya-subbox p-1.5 rounded-sm space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-semibold text-[#fde68a]">
                    Trajes .GLB (PC) · {customGlbCostumes.length}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={triggerGlbFileUpload}
                      className="shaiya-btn px-1.5 py-0.5 text-[9.5px] rounded-sm text-[#fde68a]"
                    >
                      + Subir .GLB
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMallTab('CustomGlb');
                        onOpenWindow('mall');
                      }}
                      className="shaiya-btn px-1.5 py-0.5 text-[9.5px] rounded-sm"
                    >
                      Ajustes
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

            <div className="grid grid-cols-4 gap-1.5 max-h-[210px] overflow-y-auto shaiya-scroll pr-0.5">
              {(() => {
                const bagFiltered = filteredInventory.filter((item) => {
                  if (invBagNum === 0) return true;
                  const b = item.bag ?? 1;
                  return b === invBagNum || (invBagNum === 1 && b === 0);
                });
                const slotCount = Math.max(16, Math.ceil(bagFiltered.length / 4) * 4);
                return Array.from({ length: slotCount }, (_, idx) => {
                  const item = bagFiltered[idx];
                  const kindBadge =
                    item?.kind === 'pet'
                      ? 'PET'
                      : item?.kind === 'wings'
                        ? 'ALA'
                        : item?.kind === 'costume'
                          ? 'TRAJE'
                          : item?.kind === 'mount'
                            ? 'MONT'
                            : item?.kind === 'lapis'
                              ? 'LAPIS'
                              : item?.kind === 'lapisia'
                                ? 'LAPSIA'
                                : null;
                  return (
                    <button
                      key={item?.id ?? idx}
                      type="button"
                      onClick={() => {
                        if (!item) return;
                        setInspectedInvId(item.id);
                        onUseInventoryItem(item.id);
                      }}
                      title={item ? `${item.name} — ${item.description}` : 'Ranura vacía'}
                      className={`relative h-12 shaiya-subbox rounded-sm flex flex-col items-center justify-center p-1 hover:border-[#cfa44e] ${
                        item?.equipped ? 'border-[#f4c553] bg-[#2f2412]/80' : ''
                      }`}
                    >
                      {item ? (
                        <>
                          <div className="w-7 h-7 rounded-sm border border-[#6e562b] bg-[#14100b] flex items-center justify-center overflow-hidden p-0.5">
                            <ItemSpriteIcon
                              sheet={item.spriteSheet}
                              cell={item.spriteCell}
                              accent={item.accent}
                            />
                          </div>
                          <span className="text-[8.5px] text-[#e9dcc0] truncate w-full text-center mt-0.5">
                            {formatShortInvName(item)}
                            {item.enchantLevel ? ` +${item.enchantLevel}` : ''}
                          </span>
                          {item.equipped && (
                            <span className="absolute top-0.5 left-1 text-[8px] font-bold text-[#4ade80]">
                              EQ
                            </span>
                          )}
                          {!item.equipped && kindBadge && (
                            <span className="absolute top-0.5 left-0.5 text-[7px] font-semibold text-[#d8b760]">
                              {kindBadge}
                            </span>
                          )}
                          {item.qty > 1 && (
                            <span className="absolute top-0.5 right-1 text-[9px] font-shaiya-num text-[#ffd66b]">
                              {item.qty}
                            </span>
                          )}
                        </>
                      ) : (
                        <span className="text-[9px] text-[#4e422c]">—</span>
                      )}
                    </button>
                  );
                });
              })()}
            </div>

            {(() => {
              const insp = inventory.find((i) => i.id === inspectedInvId);
              if (!insp) {
                return (
                  <p className="text-[10px] text-[#b4a482]">
                    Toca cualquier objeto, ala, traje, pet o montura para equipar o inspeccionar Lapis.
                  </p>
                );
              }
              return (
                <div className="shaiya-subbox p-1.5 rounded-sm text-[10px] space-y-0.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-[#fde68a] truncate">
                      {insp.name}
                      {insp.enchantLevel ? ` [+${insp.enchantLevel}]` : ''}
                    </span>
                    {insp.craftName && (
                      <span className="text-[#93c5fd] font-shaiya-num shrink-0">{insp.craftName}</span>
                    )}
                  </div>
                  {insp.gems && insp.gems.some((g) => g > 0) && (
                    <div className="text-[#38bdf8] font-shaiya-num">
                      Lapis: {insp.gems.map((g, i) => (g > 0 ? `#${i + 1}:${g}` : null)).filter(Boolean).join(' · ')}
                    </div>
                  )}
                </div>
              );
            })()}
          </div>
        </WindowFrame>
      )}

      {/* 5. QUEST [U] */}
      {windowStates.quest === 'open' && (
        <WindowFrame
          id="quest"
          title="Misiones [U]"
          zIndex={getZ('quest')}
          defaultPos={{ x: 140, y: 160 }}
          widthClass="w-[310px]"
          onFocus={onFocus}
          onMinimize={onMinimize}
          onClose={onClose}
        >
          <div className="space-y-2">
            {quests.map((q) => {
              const badge =
                q.status === 'turned_in'
                  ? { label: 'Entregada', color: 'text-[#9ca3af]' }
                  : q.status === 'ready' || (q.status === 'active' && q.progress >= q.goal)
                    ? { label: 'Lista (? )', color: 'text-[#4ade80]' }
                    : q.status === 'active'
                      ? { label: 'En curso', color: 'text-[#fde68a]' }
                      : { label: 'Disponible (!)', color: 'text-[#60a5fa]' };
              return (
                <div key={q.id} className="shaiya-subbox p-2 rounded-sm space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[#f3cf72] truncate">{q.title}</span>
                    <span className="font-shaiya-num text-[11px] text-white shrink-0">
                      {q.progress}/{q.goal}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[10.5px] text-[#c2b291]">
                    <span>{q.zone} · {q.giver}</span>
                    <span className={`font-semibold ${badge.color}`}>{badge.label}</span>
                  </div>
                  <div className="text-[10.5px] text-[#ded2b6] leading-snug">{q.description}</div>
                  <div className="text-[10.5px] text-[#7ed97e]">Recompensa: {q.rewardText}</div>
                </div>
              );
            })}
          </div>
        </WindowFrame>
      )}

      {/* 6. GUILD & MAIL */}
      {windowStates.guild === 'open' && (
        <WindowFrame
          id="guild"
          title="Gremio y Correo"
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
                  <span className="text-[#f3cf72] font-semibold">Crear Nuevo Gremio</span>
                  <span className="font-shaiya-num text-[10.5px] text-[#ffd86b]">5,000 Oro</span>
                </div>
                <p className="text-[10.5px] text-[#cbb993]">
                  Funda tu propio gremio para reclutar aliados y coordinar incursiones.
                </p>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    maxLength={20}
                    value={guildNameInput}
                    onChange={(e) => setGuildNameInput(e.target.value)}
                    placeholder="Nombre del gremio..."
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
                    Crear
                  </button>
                </div>
              </div>
            ) : (
              <div className="shaiya-subbox p-2.5 rounded-sm space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-[#f3cf72] font-semibold">Gremio: {guild.name}</div>
                    <div className="text-[10.5px] text-[#cbb993]">
                      Rango: {guild.rank} · En línea:{' '}
                      {guild.members.filter((m) => m.online).length}/{guild.members.length}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={onLeaveGuild}
                    className="px-2 py-1 rounded-sm bg-[#5a1f1b] border border-[#a9443b] text-[#fecaca] text-[10px] hover:border-[#f87171]"
                  >
                    Disolver
                  </button>
                </div>

                <div className="space-y-1">
                  <div className="text-[10px] text-[#d8b760]">Aviso del Gremio</div>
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
                      Guardar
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
                        {m.name} <span className="text-[#c8b282]">({m.className})</span>
                      </span>
                      <span className="text-[10px] text-[#a6987a]">
                        Nv.{m.level} · {m.role}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="shaiya-subbox p-2 rounded-sm space-y-1.5">
              <div className="flex items-center justify-between">
                <div className="text-[#e6c675] font-semibold text-[11px]">Buzón e Itemmail</div>
                <button
                  type="button"
                  onClick={() => {
                    onRefreshItemMail?.();
                    onOpenWindow('itemmail');
                  }}
                  className="shaiya-btn px-2 py-0.5 rounded-sm text-[10px] font-semibold"
                >
                  Abrir Itemmail ({itemMailEntries.length})
                </button>
              </div>
              <div className="text-[11px] text-[#d9d0bb]">
                {itemMailEntries.length > 0
                  ? `Tienes ${itemMailEntries.length} objeto(s) enviados por el servidor listos para reclamar.`
                  : '• Sin adjuntos pendientes en tu buzón Itemmail.'}
              </div>
            </div>
          </div>
        </WindowFrame>
      )}

      {/* 7. BLACKSMITH / HERRERO (REPARAR · ENLAZAR LAPIS · EXTRAER · ENCANTAR · VENDER · RECREAR) */}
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
        const activeGear = gearList.find((g) => g.id === selectedSmithGearId) ?? gearList[0];
        const activeLapis = lapisList.find((l) => l.id === selectedSmithLapisId) ?? lapisList[0];
        const activeLapisia = lapisiaList.find((l) => l.id === selectedSmithLapisiaId) ?? lapisiaList[0];
        const activeLinkHammer = linkHammers.find((h) => h.id === selectedSmithHammerId) ?? linkHammers[0];
        const activeExtractHammer = extractHammers.find((h) => h.id === selectedSmithHammerId) ?? extractHammers[0];

        return (
          <WindowFrame
            id="blacksmith"
            title="Herrero — Reparar · Lapis · Encantar"
            zIndex={getZ('blacksmith')}
            defaultPos={{ x: 160, y: 110 }}
            widthClass="w-[min(410px,96vw)]"
            onFocus={onFocus}
            onMinimize={onMinimize}
            onClose={onClose}
          >
            <div className="space-y-2">
              <div className="flex items-center justify-between shaiya-subbox px-2.5 py-1 text-[11px]">
                <span className="text-[#d8b760]">Oro disponible</span>
                <span className="font-shaiya-num text-[#ffd86b]">
                  {player.gold.toLocaleString()} Oro
                </span>
              </div>

              <div className="grid grid-cols-3 sm:grid-cols-6 gap-1">
                {(
                  [
                    { id: 'repair', label: 'Reparar' },
                    { id: 'link', label: 'Enlazar' },
                    { id: 'extract', label: 'Extraer' },
                    { id: 'enchant', label: 'Encantar' },
                    { id: 'sell', label: 'Vender' },
                    { id: 'recreate', label: 'Recrear' },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setSmithTab(t.id)}
                    className={`py-1.5 rounded-sm border text-[10.5px] font-semibold ${
                      smithTab === t.id
                        ? 'bg-[#3e2f16] border-[#ebc262] text-[#fff2cc]'
                        : 'bg-[#17130f] border-[#4b3c23] text-[#cbb88c]'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {smithTab === 'repair' && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between px-0.5">
                    <span className="text-[10.5px] text-[#cbb88c]">Restaura la durabilidad de tu equipo (0x0554).</span>
                    <button
                      type="button"
                      onClick={() => onRepairItem?.('all')}
                      className="shaiya-btn px-2.5 py-1 rounded-sm text-[10.5px] font-bold"
                    >
                      Reparar Todo
                    </button>
                  </div>
                  <div className="space-y-1 max-h-[220px] overflow-y-auto shaiya-scroll">
                    {gearList.map((item) => {
                      const q = item.quality ?? 500;
                      const maxQ = item.maxDurability ?? 500;
                      return (
                        <div key={item.id} className="shaiya-subbox p-2 rounded-sm flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <div className="w-7 h-7 rounded-sm border border-[#6e562b] bg-[#14100b] flex items-center justify-center shrink-0">
                              <ItemSpriteIcon sheet={item.spriteSheet} cell={item.spriteCell} accent={item.accent} />
                            </div>
                            <div className="min-w-0">
                              <div className="text-[11px] font-semibold text-[#f5ecd8] truncate">{item.name}</div>
                              <div className="text-[10px] font-shaiya-num text-[#86efac]">Durabilidad: {q}/{maxQ}</div>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => onRepairItem?.(item.id)}
                            className="shaiya-btn px-2.5 py-1 rounded-sm text-[10.5px] font-semibold shrink-0"
                          >
                            Reparar
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {smithTab === 'link' && (
                <div className="space-y-2">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    <div className="shaiya-subbox p-2 rounded-sm space-y-1">
                      <div className="text-[10px] text-[#d8b760] font-semibold">1. Elige Equipo ({gearList.length})</div>
                      <select
                        value={activeGear?.id ?? ''}
                        onChange={(e) => setSelectedSmithGearId(e.target.value)}
                        className="w-full bg-[#120e09] border border-[#6e562b] rounded-sm px-1.5 py-1 text-[11px] text-white"
                      >
                        {gearList.map((g) => (
                          <option key={g.id} value={g.id}>{g.name}</option>
                        ))}
                      </select>
                      {activeGear && (
                        <div className="flex items-center gap-1 pt-1">
                          {Array.from({ length: 6 }, (_, s) => {
                            const gVal = activeGear.gems?.[s] ?? 0;
                            return (
                              <span
                                key={s}
                                className={`w-5 h-5 rounded-sm border flex items-center justify-center text-[9px] font-shaiya-num ${
                                  gVal > 0 ? 'bg-[#1e3a5f] border-[#60a5fa] text-white' : 'bg-black/40 border-[#4b3c23] text-[#6d5f44]'
                                }`}
                              >
                                {gVal > 0 ? gVal : '○'}
                              </span>
                            );
                          })}
                        </div>
                      )}
                    </div>
                    <div className="shaiya-subbox p-2 rounded-sm space-y-1">
                      <div className="text-[10px] text-[#d8b760] font-semibold">2. Lapis & Martillo ({lapisList.length})</div>
                      <select
                        value={activeLapis?.id ?? ''}
                        onChange={(e) => setSelectedSmithLapisId(e.target.value)}
                        className="w-full bg-[#120e09] border border-[#6e562b] rounded-sm px-1.5 py-1 text-[11px] text-white"
                      >
                        {lapisList.length === 0 ? (
                          <option value="">Sin Lapis en bolsa</option>
                        ) : (
                          lapisList.map((l) => (
                            <option key={l.id} value={l.id}>{l.name} (x{l.qty})</option>
                          ))
                        )}
                      </select>
                      <select
                        value={selectedSmithHammerId}
                        onChange={(e) => setSelectedSmithHammerId(e.target.value)}
                        className="w-full bg-[#120e09] border border-[#4a3c23] rounded-sm px-1.5 py-1 text-[10.5px] text-[#cbb88c]"
                      >
                        <option value="">Martillo opcional ({linkHammers.length} disp.)</option>
                        {linkHammers.map((h) => (
                          <option key={h.id} value={h.id}>{h.name} (x{h.qty})</option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={!activeGear || !activeLapis || !onLinkLapis}
                    onClick={() => activeGear && activeLapis && onLinkLapis?.(activeLapis.id, activeGear.id, activeLinkHammer?.id)}
                    className="w-full min-h-[38px] shaiya-btn rounded-sm text-xs font-bold disabled:opacity-40"
                  >
                    Enlazar Lapis en Equipo (0x0801)
                  </button>
                </div>
              )}

              {smithTab === 'extract' && (
                <div className="space-y-2">
                  <div className="shaiya-subbox p-2 rounded-sm space-y-1.5">
                    <div className="text-[10px] text-[#d8b760] font-semibold">Equipo con Lapis engarzados</div>
                    <select
                      value={activeGear?.id ?? ''}
                      onChange={(e) => setSelectedSmithGearId(e.target.value)}
                      className="w-full bg-[#120e09] border border-[#6e562b] rounded-sm px-1.5 py-1 text-[11px] text-white"
                    >
                      {gearList.map((g) => (
                        <option key={g.id} value={g.id}>{g.name}</option>
                      ))}
                    </select>
                    <select
                      value={selectedSmithHammerId}
                      onChange={(e) => setSelectedSmithHammerId(e.target.value)}
                      className="w-full bg-[#120e09] border border-[#4a3c23] rounded-sm px-1.5 py-1 text-[10.5px] text-[#cbb88c]"
                    >
                      <option value="">Martillo Extractor opcional ({extractHammers.length} disp.)</option>
                      {extractHammers.map((h) => (
                        <option key={h.id} value={h.id}>{h.name} (x{h.qty})</option>
                      ))}
                    </select>
                  </div>
                  {activeGear && (
                    <div className="grid grid-cols-3 gap-1.5">
                      {(activeGear.gems ?? [0, 0, 0, 0, 0, 0]).map((gVal, idx) => (
                        <button
                          key={`ext-${idx}`}
                          type="button"
                          disabled={gVal <= 0 || !onExtractLapis}
                          onClick={() => onExtractLapis?.(activeGear.id, idx, activeExtractHammer?.id)}
                          className="shaiya-btn py-1.5 px-2 rounded-sm text-[10.5px] disabled:opacity-35"
                        >
                          Ranura #{idx + 1}: {gVal > 0 ? `#${gVal} (Extraer)` : 'Vacía'}
                        </button>
                      ))}
                    </div>
                  )}
                  <button
                    type="button"
                    disabled={!activeGear || !(activeGear.gems?.some((g) => g > 0)) || !onExtractLapis}
                    onClick={() => activeGear && onExtractLapis?.(activeGear.id, 'all', activeExtractHammer?.id)}
                    className="w-full min-h-[36px] shaiya-btn rounded-sm text-xs font-bold disabled:opacity-40"
                  >
                    Extraer Todos los Lapis (0x0802)
                  </button>
                </div>
              )}

              {smithTab === 'enchant' && (
                <div className="space-y-1.5">
                  <div className="shaiya-subbox p-1.5 rounded-sm flex items-center justify-between gap-2 text-[10.5px]">
                    <span className="text-[#d8b760]">Lapisia:</span>
                    <select
                      value={activeLapisia?.id ?? ''}
                      onChange={(e) => setSelectedSmithLapisiaId(e.target.value)}
                      className="flex-1 bg-[#120e09] border border-[#6e562b] rounded-sm px-1.5 py-0.5 text-[10.5px] text-white"
                    >
                      {lapisiaList.length === 0 ? (
                        <option value="">Modo Oro directo (sin Lapisia en bolsa)</option>
                      ) : (
                        lapisiaList.map((l) => (
                          <option key={l.id} value={l.id}>{l.name} (x{l.qty})</option>
                        ))
                      )}
                    </select>
                  </div>
                  <div className="space-y-1.5 max-h-[205px] overflow-y-auto shaiya-scroll pr-0.5">
                    {gearList.map((item) => {
                      const lvl = item.enchantLevel ?? 0;
                      const maxed = lvl >= 20;
                      const cost = 1500 + lvl * 900;
                      const chance = Math.max(35, 95 - lvl * 3);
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
                                {item.name} {lvl > 0 && <span className="text-[#4ade80]">[+{lvl}]</span>}
                              </div>
                              <div className="text-[10px] text-[#cbb88c]">
                                {!maxed ? `Éxito ${chance}% · ${cost.toLocaleString()} Oro` : 'Nivel máximo (+20)'}
                              </div>
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={maxed || player.gold < cost}
                            onClick={() => onEnchantItem(item.id, activeLapisia?.id)}
                            className="shaiya-btn px-2.5 py-1.5 rounded-sm text-[10.5px] font-semibold shrink-0 disabled:opacity-40"
                          >
                            {maxed ? 'MAX' : `Encantar +${lvl + 1}`}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {smithTab === 'sell' && (
                <div className="space-y-1.5 max-h-[235px] overflow-y-auto shaiya-scroll pr-0.5">
                  {inventory.length === 0 ? (
                    <div className="shaiya-subbox p-3 text-center text-[#b4a482]">
                      No tienes objetos en la bolsa.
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
                                {item.name}
                                {item.enchantLevel ? ` [+${item.enchantLevel}]` : ''}
                                {item.qty > 1 ? ` x${item.qty}` : ''}
                              </div>
                              <div className="text-[10px] text-[#cbb88c]">
                                {item.equipped ? 'Equipado (desequipa para vender)' : `Precio NPC: +${price.toLocaleString()} Oro`}
                              </div>
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={Boolean(item.equipped)}
                            onClick={() => onSellItem(item.id)}
                            className="shaiya-btn px-2.5 py-1.5 rounded-sm text-[10.5px] font-semibold shrink-0 disabled:opacity-40"
                          >
                            Vender
                          </button>
                        </div>
                      );
                    })
                  )}
                </div>
              )}

              {smithTab === 'recreate' && (
                <div className="space-y-1.5 max-h-[235px] overflow-y-auto shaiya-scroll pr-0.5">
                  <p className="text-[10.5px] text-[#cbb88c] px-0.5">
                    Usa una Runa de Recreación (2,000 Oro) para asignar o renovar bonificaciones de atributo.
                  </p>
                  {gearList.map((item) => (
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
                            {item.name}
                            {item.enchantLevel ? ` [+${item.enchantLevel}]` : ''}
                          </div>
                          <div className="text-[10px] text-[#93c5fd] truncate">
                            {item.recreateBonus ? `Bonus: ${item.recreateBonus}` : 'Sin atributo recreado'}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={player.gold < 2000}
                        onClick={() => onRecreateItem(item.id)}
                        className="shaiya-btn px-2.5 py-1.5 rounded-sm text-[10.5px] font-semibold shrink-0 disabled:opacity-40"
                      >
                        Recrear (2,000)
                      </button>
                    </div>
                  ))}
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
          title={`Almacén — Bóveda (${warehouseItems.length}/120)`}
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
                placeholder="Filtrar objetos en almacén o bolsa..."
                className="flex-1 shaiya-subbox px-2 py-1 text-[11px] text-white placeholder-[#8e7d60]"
              />
              <span className="font-shaiya-num text-[11px] text-[#ffd86b]">
                {player.gold.toLocaleString()} Oro
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {/* Vault Bag 100 */}
              <div className="shaiya-subbox p-2 rounded-sm space-y-1.5">
                <div className="flex items-center justify-between text-[11px] font-bold text-[#fde68a]">
                  <span>Bóveda del Almacén (Bag 100)</span>
                  <span className="font-shaiya-num text-[#86efac]">{warehouseItems.length}/120</span>
                </div>
                <div className="space-y-1 max-h-[245px] overflow-y-auto shaiya-scroll pr-0.5">
                  {warehouseItems.length === 0 ? (
                    <div className="py-8 text-center text-[11px] text-[#9e8e6e]">
                      Tu almacén está vacío. Deposita objetos desde tu bolsa.
                    </div>
                  ) : (
                    warehouseItems
                      .filter((w) => !warehouseSearch.trim() || w.name.toLowerCase().includes(warehouseSearch.trim().toLowerCase()))
                      .map((wItem) => (
                        <div key={wItem.id} className="flex items-center justify-between gap-2 p-1.5 rounded-sm bg-black/50 border border-[#4b3c23]">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <div className="w-7 h-7 rounded-sm border border-[#6e562b] bg-[#14100b] flex items-center justify-center shrink-0">
                              <ItemSpriteIcon sheet={wItem.spriteSheet} cell={wItem.spriteCell} accent={wItem.accent} />
                            </div>
                            <div className="min-w-0">
                              <div className="text-[11px] font-semibold text-[#f5ecd8] truncate">
                                {wItem.name} {wItem.qty > 1 ? `x${wItem.qty}` : ''}
                              </div>
                              <div className="text-[9.5px] font-shaiya-num text-[#cbb88c]">
                                Ranura 100:{wItem.bagSlot ?? wItem.slot ?? 0}
                              </div>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => onWithdrawWarehouse?.(wItem)}
                            className="shaiya-btn px-2 py-1 rounded-sm text-[10px] font-semibold shrink-0"
                          >
                            Retirar
                          </button>
                        </div>
                      ))
                  )}
                </div>
              </div>

              {/* Player Bags to Deposit */}
              <div className="shaiya-subbox p-2 rounded-sm space-y-1.5">
                <div className="text-[11px] font-bold text-[#93c5fd]">Tu Inventario (Depositar)</div>
                <div className="space-y-1 max-h-[245px] overflow-y-auto shaiya-scroll pr-0.5">
                  {inventory
                    .filter((i) => !i.equipped && (!warehouseSearch.trim() || i.name.toLowerCase().includes(warehouseSearch.trim().toLowerCase())))
                    .map((item) => (
                      <div key={item.id} className="flex items-center justify-between gap-2 p-1.5 rounded-sm bg-black/50 border border-[#4b3c23]">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <div className="w-7 h-7 rounded-sm border border-[#6e562b] bg-[#14100b] flex items-center justify-center shrink-0">
                            <ItemSpriteIcon sheet={item.spriteSheet} cell={item.spriteCell} accent={item.accent} />
                          </div>
                          <div className="min-w-0">
                            <div className="text-[11px] font-semibold text-[#f5ecd8] truncate">
                              {item.name} {item.qty > 1 ? `x${item.qty}` : ''}
                            </div>
                            <div className="text-[9.5px] text-[#cbb88c] truncate">
                              Bolsa {item.bag ?? 1}
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={warehouseItems.length >= 120}
                          onClick={() => onDepositWarehouse?.(item)}
                          className="shaiya-btn px-2 py-1 rounded-sm text-[10px] font-semibold shrink-0 disabled:opacity-40"
                        >
                          Guardar
                        </button>
                      </div>
                    ))}
                </div>
              </div>
            </div>
          </div>
        </WindowFrame>
      )}

      {/* 9. ITEMMAIL / BUZÓN DE PRODUCTOS DEL SERVIDOR (MULTI-COLUMNA 0x2606 / 0x2607) */}
      {windowStates.itemmail === 'open' && (
        <WindowFrame
          id="itemmail"
          title={`Itemmail — Productos del Servidor (${itemMailEntries.length})`}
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
                Objetos y productos enviados por el servidor a tu cuenta.
              </div>
              <button
                type="button"
                onClick={() => onRefreshItemMail?.()}
                className="shaiya-btn px-2.5 py-1 rounded-sm text-[10.5px] font-semibold shrink-0"
              >
                Actualizar
              </button>
            </div>

            {itemMailEntries.length === 0 ? (
              <div className="shaiya-subbox p-6 text-center text-[11.5px] text-[#b4a482]">
                No tienes objetos pendientes en Itemmail en este momento.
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
                          {entry.name}
                        </div>
                        <div className="flex items-center justify-between text-[10px] font-shaiya-num text-[#cbb88c]">
                          <span>Slot #{entry.slot}</span>
                          <span className="text-[#86efac]">x{entry.count}</span>
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onTakeItemMail?.(entry.slot)}
                      className="w-full min-h-[34px] shaiya-btn rounded-sm text-[11px] font-bold"
                    >
                      Recibir (0x2607)
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </WindowFrame>
      )}

      {/* 8. OPTIONS */}
      {windowStates.options === 'open' && (
        <WindowFrame
          id="options"
          title="Opciones"
          zIndex={getZ('options')}
          defaultPos={{ x: 210, y: 90 }}
          widthClass="w-[325px]"
          onFocus={onFocus}
          onMinimize={onMinimize}
          onClose={onClose}
        >
          <div className="space-y-2.5 text-[11px]">
            {/* Resolution */}
            <div className="shaiya-subbox px-2.5 py-2 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[#f3cf72]">Resolución Gráfica</span>
                <span className="text-[10px] text-[#cbb88c] uppercase">{resolutionPreset}</span>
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
                    title={`Escala de renderizado ${opt.hint}`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* 3 Audio Volumes */}
            <div className="shaiya-subbox px-2.5 py-2 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[#f3cf72]">Audio y Música</span>
                <button
                  type="button"
                  onClick={onToggleMute}
                  className="shaiya-btn px-2 py-0.5 rounded-sm text-[10px]"
                >
                  {soundMuted ? 'Silenciado' : 'Activo'}
                </button>
              </div>

              <div className="space-y-0.5">
                <div className="flex justify-between text-[10.5px]">
                  <span>Música de fondo</span>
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
                  <span>Sonido ambiental</span>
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
                  <span>Combate y efectos (SFX)</span>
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
              <div className="font-semibold text-[#f3cf72]">Servicios NPC y Gremio</div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => onOpenWindow('blacksmith')}
                  className="shaiya-btn px-2 py-1.5 rounded-sm text-[10.5px] font-semibold"
                >
                  Herrero (Encantar/Vender)
                </button>
                <button
                  type="button"
                  onClick={() => onOpenWindow('guild')}
                  className="shaiya-btn px-2 py-1.5 rounded-sm text-[10.5px] font-semibold"
                >
                  Crear / Ver Gremio
                </button>
              </div>
            </div>

            {/* Touch & Camera */}
            <div className="flex items-center justify-between shaiya-subbox px-2.5 py-1.5">
              <span>Controles táctiles en pantalla</span>
              <button
                type="button"
                onClick={onToggleTouchControls}
                className="shaiya-btn px-2.5 py-1 rounded-sm text-[10.5px]"
              >
                {touchControlsEnabled ? 'Activos' : 'Ocultos'}
              </button>
            </div>

            <div className="shaiya-subbox px-2.5 py-1.5 space-y-0.5">
              <div className="flex justify-between">
                <span>Sensibilidad de cámara</span>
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
                Elegir Personaje
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose('options');
                  onExitGame();
                }}
                className="py-1.5 rounded-sm bg-gradient-to-b from-[#6e2420] to-[#3d110f] border border-[#b4534a] text-[#fee2e2] hover:border-[#f87171] text-[10.5px] font-semibold"
              >
                Salir del Juego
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
