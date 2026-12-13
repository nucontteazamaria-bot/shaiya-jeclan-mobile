import React, { useEffect, useRef } from 'react';
import { GripHorizontal, GripVertical, Lock, RotateCcw, Rows2, Columns2, Unlock } from 'lucide-react';
import { translateSkill } from '../i18n/gameEntities';
import { useI18n } from '../i18n/I18nContext';
import { SkillDef } from '../types/shaiya';
import { ShaiyaSpriteIcon, SkillArtIcon } from './SkillIconSvg';

export interface SkillHotbarLayoutState {
  x: number | null;
  y: number | null;
  orientation: 'horizontal' | 'vertical';
  showAll: boolean;
  locked: boolean;
}

export const HOTBAR_LAYOUT_STORAGE_KEY = 'shaiya_hotbar_layout_v1';

export function loadHotbarLayout(): SkillHotbarLayoutState {
  const defaults: SkillHotbarLayoutState = {
    x: null,
    y: null,
    orientation: 'horizontal',
    showAll: true,
    locked: false,
  };
  if (typeof window === 'undefined') return defaults;
  try {
    const raw = window.localStorage.getItem(HOTBAR_LAYOUT_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<SkillHotbarLayoutState>;
    return {
      x: typeof parsed.x === 'number' && Number.isFinite(parsed.x) ? parsed.x : null,
      y: typeof parsed.y === 'number' && Number.isFinite(parsed.y) ? parsed.y : null,
      orientation: parsed.orientation === 'vertical' ? 'vertical' : 'horizontal',
      showAll: typeof parsed.showAll === 'boolean' ? parsed.showAll : true,
      locked: Boolean(parsed.locked),
    };
  } catch {
    return defaults;
  }
}

export function clampHotbarPos(
  x: number,
  y: number,
  w: number,
  h: number
): { x: number; y: number } {
  if (typeof window === 'undefined') return { x, y };
  const maxX = Math.max(4, window.innerWidth - w - 4);
  const maxY = Math.max(4, window.innerHeight - h - 4);
  return {
    x: Math.max(4, Math.min(maxX, Math.round(x))),
    y: Math.max(4, Math.min(maxY, Math.round(y))),
  };
}

interface SkillHotbarProps {
  skills: SkillDef[];
  slotSkillIds: (string | null)[];
  barPage: 1 | 2;
  collapsed: boolean;
  cooldowns: Record<string, number>;
  playerMp: number;
  playerSp: number;
  hpPotQty: number;
  mpPotQty: number;
  layout: SkillHotbarLayoutState;
  onChangeLayout: (
    next:
      | SkillHotbarLayoutState
      | ((prev: SkillHotbarLayoutState) => SkillHotbarLayoutState)
  ) => void;
  onTogglePage: () => void;
  onToggleCollapse: () => void;
  onTriggerSkill: (skillId: string) => void;
  onUseQuickPotion: (kind: 'hp' | 'mp') => void;
  onClearSlot?: (slotIndex: number) => void;
}

export const SkillHotbar: React.FC<SkillHotbarProps> = ({
  skills,
  slotSkillIds,
  barPage,
  collapsed,
  cooldowns,
  playerMp,
  playerSp,
  hpPotQty,
  mpPotQty,
  layout,
  onChangeLayout,
  onTogglePage,
  onToggleCollapse,
  onTriggerSkill,
  onUseQuickPotion,
  onClearSlot,
}) => {
  const { lang, t } = useI18n();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{
    active: boolean;
    pointerId: number;
    offsetX: number;
    offsetY: number;
  } | null>(null);

  const isVertical = layout.orientation === 'vertical';
  const isFloating = layout.x !== null && layout.y !== null;

  // Keep floating position inside viewport if orientation or screen size changes
  useEffect(() => {
    if (!isFloating) return;
    const reclamp = () => {
      const el = rootRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      onChangeLayout((prev) => {
        if (prev.x === null || prev.y === null) return prev;
        const clamped = clampHotbarPos(prev.x, prev.y, rect.width, rect.height);
        if (clamped.x === prev.x && clamped.y === prev.y) return prev;
        return { ...prev, x: clamped.x, y: clamped.y };
      });
    };
    const raf = window.requestAnimationFrame(reclamp);
    window.addEventListener('resize', reclamp);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('resize', reclamp);
    };
  }, [isFloating, layout.orientation, layout.showAll, collapsed, onChangeLayout]);

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const d = dragRef.current;
      if (!d?.active || d.pointerId !== e.pointerId) return;
      const el = rootRef.current;
      const rect = el?.getBoundingClientRect();
      const w = rect?.width ?? 220;
      const h = rect?.height ?? 56;
      const clamped = clampHotbarPos(e.clientX - d.offsetX, e.clientY - d.offsetY, w, h);
      onChangeLayout((prev) => ({
        ...prev,
        x: clamped.x,
        y: clamped.y,
      }));
    };
    const onUp = (e: PointerEvent) => {
      const d = dragRef.current;
      if (!d?.active || d.pointerId !== e.pointerId) return;
      dragRef.current = null;
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, [onChangeLayout]);

  const handleStartDrag = (e: React.PointerEvent) => {
    if (layout.locked) return;
    if ((e.target as HTMLElement)?.closest('button[data-no-drag="1"]')) return;
    const el = rootRef.current;
    if (!el) return;
    e.stopPropagation();
    const rect = el.getBoundingClientRect();
    dragRef.current = {
      active: true,
      pointerId: e.pointerId,
      offsetX: e.clientX - rect.left,
      offsetY: e.clientY - rect.top,
    };
  };

  const handleToggleOrientation = () => {
    const nextOrientation = isVertical ? 'horizontal' : 'vertical';
    const el = rootRef.current;
    const rect = el?.getBoundingClientRect();
    onChangeLayout((prev) => {
      // When switching to vertical from docked top-center, auto-place cleanly along the left-mid HUD
      // so the vertical bar doesn't drop straight down over the center of the character.
      if (nextOrientation === 'vertical' && (prev.x === null || prev.y === null)) {
        const defaultX = typeof window !== 'undefined' ? Math.max(8, Math.min(window.innerWidth - 76, 10)) : 10;
        const defaultY = typeof window !== 'undefined' ? Math.max(86, Math.round(window.innerHeight * 0.24)) : 130;
        return { ...prev, orientation: nextOrientation, x: defaultX, y: defaultY };
      }
      if (prev.x !== null && prev.y !== null && rect) {
        const clamped = clampHotbarPos(prev.x, prev.y, rect.height, rect.width);
        return { ...prev, orientation: nextOrientation, x: clamped.x, y: clamped.y };
      }
      return { ...prev, orientation: nextOrientation };
    });
  };

  const row1Slots = Array.from({ length: 10 }, (_, idx) => ({
    slotIndex: layout.showAll ? idx : (barPage === 1 ? idx : 10 + idx),
    skillId: slotSkillIds[(layout.showAll ? 0 : barPage === 1 ? 0 : 10) + idx] ?? null,
    keyLabel: idx === 9 ? '0' : String(idx + 1),
  }));

  const row2Slots = layout.showAll
    ? Array.from({ length: 10 }, (_, idx) => ({
        slotIndex: 10 + idx,
        skillId: slotSkillIds[10 + idx] ?? null,
        keyLabel: `S${idx === 9 ? '0' : idx + 1}`,
      }))
    : [];

  const renderSlotButton = (entry: {
    slotIndex: number;
    skillId: string | null;
    keyLabel: string;
  }) => {
    const rawSk = entry.skillId ? skills.find((s) => s.id === entry.skillId) || null : null;
    const sk = rawSk ? translateSkill(rawSk, lang) : null;
    const cd = sk ? cooldowns[sk.id] ?? 0 : 0;
    const lacksCost =
      !!sk &&
      sk.category !== 'Passive' &&
      (playerMp < sk.mpCost || playerSp < sk.spCost);
    const costBadge = sk
      ? sk.spCost > 0
        ? { val: sk.spCost, color: 'text-[#fde047]' }
        : sk.mpCost > 0
          ? { val: sk.mpCost, color: 'text-[#7dd3fc]' }
          : null
      : null;
    const titleCost = sk
      ? [
          sk.mpCost > 0 ? `${sk.mpCost} MP` : null,
          sk.spCost > 0 ? `${sk.spCost} SP` : null,
        ]
          .filter(Boolean)
          .join(' · ')
      : '';

    return (
      <button
        key={`slot-${entry.slotIndex}`}
        type="button"
        data-no-drag="1"
        onClick={() => sk && onTriggerSkill(sk.id)}
        onContextMenu={(e) => {
          if (sk && onClearSlot) {
            e.preventDefault();
            onClearSlot(entry.slotIndex);
          }
        }}
        title={
          sk
            ? `${sk.name} ${t('common.levelShort')}${sk.level}${titleCost ? ` (${titleCost})` : ''} · ${t('hud.barClearSlotHint')}`
            : `#${entry.slotIndex + 1}`
        }
        className={`relative w-[20px] h-[20px] min-[400px]:w-[22px] min-[400px]:h-[22px] lg:w-[27px] lg:h-[27px] shrink-0 bg-[#0d0b09] border border-[#524227] rounded-sm flex items-center justify-center hover:border-[#f0c766] active:scale-95 transition-transform overflow-hidden ${
          lacksCost ? 'opacity-55' : ''
        }`}
      >
        {sk ? (
          <SkillArtIcon
            kind={sk.iconKind}
            accent={sk.accent}
            iconId={sk.skillIconId}
          />
        ) : null}
        <span className="absolute top-0 left-[1px] text-[6px] lg:text-[7px] leading-none font-shaiya-num text-[#e6d5ad] drop-shadow-[0_1px_1px_#000]">
          {entry.keyLabel}
        </span>
        {costBadge && (
          <span
            className={`hidden min-[440px]:inline absolute bottom-0 right-[1px] text-[6px] lg:text-[7px] leading-none font-shaiya-num font-bold ${costBadge.color} bg-black/80 px-[1px] rounded-tl`}
          >
            {costBadge.val}
          </span>
        )}
        {cd > 0 && (
          <span className="absolute inset-0 bg-black/75 flex items-center justify-center text-[7.5px] lg:text-[9px] font-shaiya-num text-[#ffd66b]">
            {cd.toFixed(1)}
          </span>
        )}
      </button>
    );
  };

  const controlBtnCls =
    'w-[15px] h-[15px] lg:w-[18px] lg:h-[18px] flex items-center justify-center text-[8px] lg:text-[9px] font-shaiya-num text-[#f2ca68] bg-[#241d14] border border-[#614d29] rounded-sm hover:border-[#cfa754] shrink-0';

  return (
    <div
      ref={rootRef}
      style={
        isFloating
          ? {
              position: 'fixed',
              left: `${layout.x}px`,
              top: `${layout.y}px`,
              zIndex: 35,
            }
          : undefined
      }
      onPointerDown={(e) => e.stopPropagation()}
      className={`pointer-events-auto flex ${
        isVertical ? 'flex-col items-center' : 'items-center justify-center'
      } gap-1 max-w-full select-none`}
    >
      {/* Main Compact Skill Bar (10 single or 20 dual row/column) */}
      <div
        className={`flex ${
          isVertical ? 'flex-col items-center' : 'items-center'
        } bg-[#14110d]/92 border border-[#7c6335] rounded p-0.5 lg:p-1 gap-0.5 shadow-xl`}
      >
        {/* Drag Handle + Mode Controls Strip */}
        <div
          onPointerDown={handleStartDrag}
          onDoubleClick={() => {
            if (!layout.locked) {
              onChangeLayout((prev) => ({
                ...prev,
                x: null,
                y: null,
                orientation: 'horizontal',
              }));
            }
          }}
          title={t('hud.barDragTitle')}
          className={`flex ${
            isVertical ? 'flex-row flex-wrap justify-center max-w-[48px] lg:max-w-[58px]' : 'flex-col'
          } items-center gap-[2px] ${
            layout.locked ? 'cursor-default' : 'cursor-grab active:cursor-grabbing touch-none'
          } shrink-0`}
        >
          <div className="flex items-center gap-[2px]">
            <span
              className="w-[15px] h-[15px] lg:w-[18px] lg:h-[18px] flex items-center justify-center text-[#d5b777] bg-[#1e1810] border border-[#4e3f24] rounded-sm"
              title={t('hud.barDragTitle')}
            >
              {isVertical ? (
                <GripHorizontal className="w-2.5 h-2.5" />
              ) : (
                <GripVertical className="w-2.5 h-2.5" />
              )}
            </span>

            {!layout.showAll && (
              <button
                type="button"
                data-no-drag="1"
                onClick={onTogglePage}
                className={controlBtnCls}
                title={`${barPage === 1 ? 2 : 1}`}
              >
                {barPage}
              </button>
            )}

            <button
              type="button"
              data-no-drag="1"
              onClick={() =>
                onChangeLayout((prev) => ({ ...prev, showAll: !prev.showAll }))
              }
              className={`${controlBtnCls} ${
                layout.showAll ? 'border-[#d3aa52] bg-[#3b2d18] text-[#fde68a]' : ''
              }`}
              title={layout.showAll ? t('hud.barSingleRowTitle') : t('hud.barAllSlotsTitle')}
            >
              {layout.showAll ? '20' : '10'}
            </button>
          </div>

          <div className="flex items-center gap-[2px]">
            <button
              type="button"
              data-no-drag="1"
              onClick={handleToggleOrientation}
              className={controlBtnCls}
              title={isVertical ? t('hud.barRotateHorizTitle') : t('hud.barRotateVertTitle')}
            >
              {isVertical ? (
                <Columns2 className="w-2.5 h-2.5" />
              ) : (
                <Rows2 className="w-2.5 h-2.5" />
              )}
            </button>

            <button
              type="button"
              data-no-drag="1"
              onClick={() =>
                onChangeLayout((prev) => ({ ...prev, locked: !prev.locked }))
              }
              className={controlBtnCls}
              title={layout.locked ? t('hud.barUnlockTitle') : t('hud.barLockTitle')}
            >
              {layout.locked ? (
                <Lock className="w-2.5 h-2.5 text-[#f59e0b]" />
              ) : (
                <Unlock className="w-2.5 h-2.5" />
              )}
            </button>

            {isFloating && (
              <button
                type="button"
                data-no-drag="1"
                onClick={() =>
                  onChangeLayout((prev) => ({
                    ...prev,
                    x: null,
                    y: null,
                    orientation: 'horizontal',
                  }))
                }
                className={controlBtnCls}
                title={t('hud.barResetPosTitle')}
              >
                <RotateCcw className="w-2.5 h-2.5" />
              </button>
            )}
          </div>
        </div>

        {/* Skill Slots */}
        {!collapsed && (
          <div
            className={`flex ${
              isVertical ? 'flex-row gap-[2px]' : 'flex-col gap-[2px]'
            }`}
          >
            <div
              className={`flex ${
                isVertical ? 'flex-col' : 'flex-row'
              } items-center gap-[1.5px] lg:gap-[2px]`}
            >
              {row1Slots.map(renderSlotButton)}
            </div>
            {layout.showAll && (
              <div
                className={`flex ${
                  isVertical ? 'flex-col' : 'flex-row'
                } items-center gap-[1.5px] lg:gap-[2px]`}
              >
                {row2Slots.map(renderSlotButton)}
              </div>
            )}
          </div>
        )}

        {/* Collapse + Quick Potions Z / X */}
        <div
          className={`flex ${
            isVertical ? 'flex-row' : 'flex-col'
          } items-center gap-[2px] shrink-0`}
        >
          <button
            type="button"
            data-no-drag="1"
            onClick={() => onUseQuickPotion('hp')}
            title={t('hud.hpPotTitle')}
            className="relative w-[20px] h-[20px] min-[400px]:w-[22px] min-[400px]:h-[22px] lg:w-[27px] lg:h-[27px] bg-[#170d0d] border border-[#5d4a28] rounded-sm flex items-center justify-center hover:border-[#e57373] active:scale-95 overflow-hidden"
          >
            <ShaiyaSpriteIcon sheet="icon_somo" cell={29} className="w-full h-full block" />
            <span className="absolute bottom-0 right-[1px] text-[6px] lg:text-[7px] leading-none font-shaiya-num text-[#e6d6b3] bg-black/80 px-[1px] rounded-tl">
              Z·{hpPotQty}
            </span>
          </button>

          <button
            type="button"
            data-no-drag="1"
            onClick={() => onUseQuickPotion('mp')}
            title={t('hud.mpPotTitle')}
            className="relative w-[20px] h-[20px] min-[400px]:w-[22px] min-[400px]:h-[22px] lg:w-[27px] lg:h-[27px] bg-[#0d121d] border border-[#5d4a28] rounded-sm flex items-center justify-center hover:border-[#60a5fa] active:scale-95 overflow-hidden"
          >
            <ShaiyaSpriteIcon sheet="icon_somo" cell={35} className="w-full h-full block" />
            <span className="absolute bottom-0 right-[1px] text-[6px] lg:text-[7px] leading-none font-shaiya-num text-[#e6d6b3] bg-black/80 px-[1px] rounded-tl">
              X·{mpPotQty}
            </span>
          </button>
        </div>

        <button
          type="button"
          data-no-drag="1"
          onClick={onToggleCollapse}
          className={`w-[14px] ${
            isVertical ? 'h-[16px] w-full' : 'h-[20px] lg:h-[27px]'
          } flex items-center justify-center text-[10px] font-bold text-[#e6c473] bg-[#241d14] border border-[#5d4a28] rounded-sm hover:border-[#cfa754] shrink-0`}
          title={collapsed ? t('hud.barExpandTitle') : t('hud.barCollapseTitle')}
        >
          {collapsed ? '+' : '–'}
        </button>
      </div>
    </div>
  );
};
