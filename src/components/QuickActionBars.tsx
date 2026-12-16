import React, { useEffect, useRef, useState } from 'react';
import { GripHorizontal, GripVertical, Lock, RotateCcw, Unlock, Swords, Sparkles } from 'lucide-react';
import { InventoryItem } from '../types/shaiya';
import { ItemSpriteIcon, ShaiyaSpriteIcon } from './SkillIconSvg';
import { useI18n } from '../i18n/I18nContext';
import { translateItemName } from '../i18n/gameEntities';

export interface QuickPotionsLayoutState {
  x: number | null;
  y: number | null;
  locked: boolean;
}

export const POTIONS_LAYOUT_KEY = 'shaiya_quick_potions_layout_v1';

export function loadQuickPotionsLayout(): QuickPotionsLayoutState {
  const defaults: QuickPotionsLayoutState = { x: null, y: null, locked: false };
  if (typeof window === 'undefined') return defaults;
  try {
    const raw = window.localStorage.getItem(POTIONS_LAYOUT_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<QuickPotionsLayoutState>;
    return {
      x: typeof parsed.x === 'number' && Number.isFinite(parsed.x) ? parsed.x : null,
      y: typeof parsed.y === 'number' && Number.isFinite(parsed.y) ? parsed.y : null,
      locked: Boolean(parsed.locked),
    };
  } catch {
    return defaults;
  }
}

export const QuickPotionsBar: React.FC<{
  hpQty: number;
  mpQty: number;
  spQty: number;
  layout: QuickPotionsLayoutState;
  onChangeLayout: (next: QuickPotionsLayoutState | ((prev: QuickPotionsLayoutState) => QuickPotionsLayoutState)) => void;
  onUsePotion: (kind: 'hp' | 'mp' | 'sp') => void;
}> = ({ hpQty, mpQty, spQty, layout, onChangeLayout, onUsePotion }) => {
  const { t } = useI18n();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{ active: boolean; pointerId: number; offsetX: number; offsetY: number } | null>(null);

  const isFloating = layout.x !== null && layout.y !== null;

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const d = dragRef.current;
      if (!d?.active || d.pointerId !== e.pointerId) return;
      const el = rootRef.current;
      const rect = el?.getBoundingClientRect();
      const w = rect?.width ?? 110;
      const h = rect?.height ?? 36;
      const maxX = Math.max(4, window.innerWidth - w - 4);
      const maxY = Math.max(4, window.innerHeight - h - 4);
      const nx = Math.max(4, Math.min(maxX, Math.round(e.clientX - d.offsetX)));
      const ny = Math.max(4, Math.min(maxY, Math.round(e.clientY - d.offsetY)));
      onChangeLayout((prev) => ({ ...prev, x: nx, y: ny }));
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
    if ((e.target as HTMLElement)?.closest('button')) return;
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

  return (
    <div
      ref={rootRef}
      style={
        isFloating
          ? {
              position: 'fixed',
              left: `${layout.x}px`,
              top: `${layout.y}px`,
              zIndex: 36,
            }
          : undefined
      }
      onPointerDown={(e) => e.stopPropagation()}
      onPointerDownCapture={handleStartDrag}
      className={`pointer-events-auto flex items-center gap-1 bg-[#14110d]/92 border border-[#7c6335] rounded p-1 shadow-xl select-none ${
        layout.locked ? 'cursor-default' : 'cursor-grab active:cursor-grabbing touch-none'
      }`}
    >
      <div
        className="flex items-center gap-1 cursor-grab active:cursor-grabbing text-[#d5b777]"
        title={t('hud.barDragTitle')}
      >
        <GripVertical className="w-2.5 h-2.5" />
      </div>

      {/* HP Potion Z */}
      <button
        type="button"
        onClick={() => onUsePotion('hp')}
        title={t('hud.hpPotTitle')}
        className="relative w-[22px] h-[22px] lg:w-[26px] lg:h-[26px] bg-[#170d0d] border border-[#5d4a28] rounded-sm flex items-center justify-center hover:border-[#e57373] active:scale-95 overflow-hidden"
      >
        <ShaiyaSpriteIcon sheet="icon_somo" cell={29} className="w-full h-full block" />
        <span className="absolute bottom-0 right-[1px] text-[6px] lg:text-[7px] leading-none font-shaiya-num text-[#e6d6b3] bg-black/80 px-[1px] rounded-tl">
          Z·{hpQty}
        </span>
      </button>

      {/* MP Potion X */}
      <button
        type="button"
        onClick={() => onUsePotion('mp')}
        title={t('hud.mpPotTitle')}
        className="relative w-[22px] h-[22px] lg:w-[26px] lg:h-[26px] bg-[#0d121d] border border-[#5d4a28] rounded-sm flex items-center justify-center hover:border-[#60a5fa] active:scale-95 overflow-hidden"
      >
        <ShaiyaSpriteIcon sheet="icon_somo" cell={35} className="w-full h-full block" />
        <span className="absolute bottom-0 right-[1px] text-[6px] lg:text-[7px] leading-none font-shaiya-num text-[#e6d6b3] bg-black/80 px-[1px] rounded-tl">
          X·{mpQty}
        </span>
      </button>

      {/* SP Potion C */}
      <button
        type="button"
        onClick={() => onUsePotion('sp')}
        title={t('hud.hpPotTitle')}
        className="relative w-[22px] h-[22px] lg:w-[26px] lg:h-[26px] bg-[#1a1409] border border-[#5d4a28] rounded-sm flex items-center justify-center hover:border-[#fde047] active:scale-95 overflow-hidden"
      >
        <ShaiyaSpriteIcon sheet="icon_somo" cell={38} className="w-full h-full block" />
        <span className="absolute bottom-0 right-[1px] text-[6px] lg:text-[7px] leading-none font-shaiya-num text-[#e6d6b3] bg-black/80 px-[1px] rounded-tl">
          C·{spQty}
        </span>
      </button>

      <button
        type="button"
        onClick={() => onChangeLayout((prev) => ({ ...prev, locked: !prev.locked }))}
        className="w-4 h-4 flex items-center justify-center text-[8px] text-[#f2ca68] hover:text-white"
        title={layout.locked ? t('hud.barUnlockTitle') : t('hud.barLockTitle')}
      >
        {layout.locked ? <Lock className="w-2.5 h-2.5 text-[#f59e0b]" /> : <Unlock className="w-2.5 h-2.5" />}
      </button>

      {isFloating && (
        <button
          type="button"
          onClick={() => onChangeLayout((prev) => ({ ...prev, x: null, y: null }))}
          className="w-4 h-4 flex items-center justify-center text-[8px] text-[#f2ca68] hover:text-white"
          title={t('hud.barResetPosTitle')}
        >
          <RotateCcw className="w-2.5 h-2.5" />
        </button>
      )}
    </div>
  );
};

export const ElementSwapBar: React.FC<{
  inventory: InventoryItem[];
  quickSlots: (string | null)[]; // length 4 item IDs
  onSwapSlot: (slotIdx: number) => void;
  onAssignSlot: (slotIdx: number, itemId: string | null) => void;
}> = ({ inventory, quickSlots, onSwapSlot, onAssignSlot }) => {
  const { lang } = useI18n();
  const [pickerSlotIdx, setPickerSlotIdx] = useState<number | null>(null);

  const candidateItems = inventory.filter(
    (i) => i.kind === 'weapon' || i.kind === 'armor' || i.kind === 'costume' || i.kind === 'shield'
  );

  return (
    <div
      onPointerDown={(e) => e.stopPropagation()}
      className="pointer-events-auto flex items-center gap-1 bg-[#14110d]/92 border border-[#7c6335] rounded p-1 shadow-xl select-none"
    >
      <span className="text-[9px] font-bold text-[#d8b760] px-1" title="Barra rápida de armas, pecho y trajes">
        ⚡ Cambio
      </span>
      <div className="flex items-center gap-1">
        {[0, 1, 2, 3].map((slotIdx) => {
          const itemId = quickSlots[slotIdx];
          const item = itemId ? inventory.find((i) => i.id === itemId) : null;
          const isPickerOpen = pickerSlotIdx === slotIdx;

          return (
            <div key={`swap-slot-${slotIdx}`} className="relative">
              <button
                type="button"
                onClick={() => {
                  if (item) {
                    onSwapSlot(slotIdx);
                  } else {
                    setPickerSlotIdx(isPickerOpen ? null : slotIdx);
                  }
                }}
                onContextMenu={(e) => {
                  e.preventDefault();
                  setPickerSlotIdx(isPickerOpen ? null : slotIdx);
                }}
                title={
                  item
                    ? `${translateItemName(item.name, lang)} (${item.kind}) · Tocar para equipar e intercambiar`
                    : `Hueco de Cambio #${slotIdx + 1} (Tocar para asignar arma/pecho/traje)`
                }
                className={`relative w-[24px] h-[24px] lg:w-[28px] lg:h-[28px] rounded-sm border flex items-center justify-center overflow-hidden active:scale-95 ${
                  item?.equipped
                    ? 'bg-[#2f2412] border-[#f4c553] shadow-[0_0_8px_rgba(244,197,83,0.35)]'
                    : item
                      ? 'bg-[#1b1510] border-[#8e6f38] text-[#f3ead3]'
                      : 'bg-[#0f0d0b] border-[#433621] text-[#6d5f44]'
                }`}
              >
                {item ? (
                  <>
                    <ItemSpriteIcon sheet={item.spriteSheet} cell={item.spriteCell} accent={item.accent} />
                    <span className="absolute top-0 left-0.5 text-[6px] font-shaiya-num text-[#ffd86b] font-bold leading-none">
                      {slotIdx + 1}
                    </span>
                    {item.equipped && (
                      <span className="absolute bottom-0 left-0 text-[5.5px] font-bold bg-black/80 text-[#4ade80] px-[1px] leading-none">
                        EQ
                      </span>
                    )}
                  </>
                ) : (
                  <span className="text-[9px] font-shaiya-num font-bold">{slotIdx + 1}</span>
                )}
              </button>

              {item && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setPickerSlotIdx(isPickerOpen ? null : slotIdx);
                  }}
                  title="Cambiar ítem asignado"
                  className="absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full bg-[#241b10] border border-[#9d7c40] text-[7px] leading-none text-[#fde68a] flex items-center justify-center hover:bg-[#3a2c19]"
                >
                  ✎
                </button>
              )}

              {/* Inline Item Selector Picker Modal */}
              {isPickerOpen && (
                <div className="fixed sm:absolute bottom-full mb-1 right-0 z-50 w-56 max-h-52 overflow-y-auto shaiya-panel p-1.5 rounded border border-[#8e6f38] bg-[#14110d]/98 shadow-2xl space-y-1">
                  <div className="flex items-center justify-between text-[10px] text-[#f6d57a] border-b border-[#433621] pb-1">
                    <span>Seleccionar ítem #{slotIdx + 1}</span>
                    <button
                      type="button"
                      onClick={() => setPickerSlotIdx(null)}
                      className="text-xs px-1 text-[#d6ccb2] hover:text-white"
                    >
                      ×
                    </button>
                  </div>
                  {item && (
                    <button
                      type="button"
                      onClick={() => {
                        onAssignSlot(slotIdx, null);
                        setPickerSlotIdx(null);
                      }}
                      className="w-full text-left text-[9.5px] px-1.5 py-1 rounded bg-[#3a1414] text-[#fca5a5] hover:bg-[#521c1c]"
                    >
                      🗑 Limpiar hueco
                    </button>
                  )}
                  {candidateItems.length === 0 ? (
                    <p className="text-[9.5px] text-[#b8ae96] py-1 text-center">No hay armas, armaduras o trajes</p>
                  ) : (
                    candidateItems.map((ci) => (
                      <button
                        key={`cand-${ci.id}`}
                        type="button"
                        onClick={() => {
                          onAssignSlot(slotIdx, ci.id);
                          setPickerSlotIdx(null);
                        }}
                        className="w-full flex items-center gap-1.5 text-left text-[9.5px] px-1.5 py-1 rounded bg-black/60 hover:bg-[#322718] border border-[#4c3e25] text-[#f3ead3] truncate"
                      >
                        <div className="w-4 h-4 shrink-0 flex items-center justify-center">
                          <ItemSpriteIcon sheet={ci.spriteSheet} cell={ci.spriteCell} accent={ci.accent} />
                        </div>
                        <span className="truncate flex-1">{translateItemName(ci.name, lang)}</span>
                        {ci.equipped && <span className="text-[8px] text-[#4ade80] font-bold">EQ</span>}
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
