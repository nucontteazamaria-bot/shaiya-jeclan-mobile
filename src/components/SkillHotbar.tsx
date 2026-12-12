import React from 'react';
import { translateSkill } from '../i18n/gameEntities';
import { useI18n } from '../i18n/I18nContext';
import { SkillDef } from '../types/shaiya';
import { ShaiyaSpriteIcon, SkillArtIcon } from './SkillIconSvg';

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
  onTogglePage: () => void;
  onToggleCollapse: () => void;
  onTriggerSkill: (skillId: string) => void;
  onUseQuickPotion: (kind: 'hp' | 'mp') => void;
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
  onTogglePage,
  onToggleCollapse,
  onTriggerSkill,
  onUseQuickPotion,
}) => {
  const { lang, t } = useI18n();
  const offset = barPage === 1 ? 0 : 10;
  const visibleSlots = Array.from({ length: 10 }, (_, idx) => slotSkillIds[offset + idx] ?? null);

  return (
    <div className="pointer-events-auto flex items-center gap-1 justify-center max-w-full">
      {/* Main 10-slot Bar */}
      <div className="flex items-center bg-[#14110d]/92 border border-[#7c6335] rounded px-0.5 lg:px-1 py-0.5 lg:py-1 gap-[1px] lg:gap-0.5 shadow-lg">
        <button
          type="button"
          onClick={onTogglePage}
          className="w-[15px] h-[25px] min-[400px]:w-4 min-[400px]:h-[27px] lg:w-5 lg:h-10 flex items-center justify-center text-[9px] lg:text-[10px] font-shaiya-num text-[#f2ca68] bg-[#2a2217] border border-[#614d29] rounded-sm hover:border-[#cfa754] shrink-0"
          title={`${barPage === 1 ? 2 : 1}`}
        >
          {barPage}
        </button>

        {!collapsed && (
          <div className="flex items-center gap-[1px] min-[400px]:gap-[2px] lg:gap-0.5">
            {visibleSlots.map((sid, idx) => {
              const rawSk = skills.find((s) => s.id === sid) || null;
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
                  key={`${barPage}-${idx}`}
                  type="button"
                  onClick={() => sk && onTriggerSkill(sk.id)}
                  title={
                    sk
                      ? `${sk.name} ${t('common.levelShort')}${sk.level}${titleCost ? ` (${titleCost})` : ''}`
                      : `#${idx + 1}`
                  }
                  className={`relative w-[22px] h-[25px] min-[400px]:w-[25px] min-[400px]:h-[27px] min-[620px]:w-[26px] min-[620px]:h-[28px] lg:w-10 lg:h-10 shrink-0 bg-[#0d0b09] border border-[#524227] rounded-sm flex items-center justify-center hover:border-[#c9a14e] active:scale-95 transition-transform overflow-hidden ${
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
                  <span className="absolute top-0 left-[1px] text-[7px] lg:text-[8px] leading-none font-shaiya-num text-[#e6d5ad] drop-shadow-[0_1px_1px_#000]">
                    {idx === 9 ? '0' : idx + 1}
                  </span>
                  {costBadge && (
                    <span
                      className={`hidden min-[420px]:inline absolute bottom-0 right-[1px] text-[6.5px] lg:text-[8px] leading-none font-shaiya-num font-bold ${costBadge.color} bg-black/75 px-[1px] rounded-tl`}
                    >
                      {costBadge.val}
                    </span>
                  )}
                  {cd > 0 && (
                    <span className="absolute inset-0 bg-black/70 flex items-center justify-center text-[8.5px] lg:text-[10px] font-shaiya-num text-[#ffd66b]">
                      {cd.toFixed(1)}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}

        <button
          type="button"
          onClick={onToggleCollapse}
          className="w-[15px] h-[25px] min-[400px]:w-4 min-[400px]:h-[27px] lg:w-5 lg:h-10 flex items-center justify-center text-[10px] lg:text-xs font-bold text-[#e6c473] bg-[#241d14] border border-[#5d4a28] rounded-sm hover:border-[#cfa754] shrink-0"
          title={collapsed ? t('hud.barExpandTitle') : t('hud.barCollapseTitle')}
        >
          {collapsed ? '+' : '–'}
        </button>
      </div>

      {/* Quick Potion Slots Z / X */}
      <div className="flex items-center bg-[#14110d]/92 border border-[#7c6335] rounded px-0.5 lg:px-1 py-0.5 lg:py-1 gap-0.5 lg:gap-1 shadow-lg shrink-0">
        <button
          type="button"
          onClick={() => onUseQuickPotion('hp')}
          title={t('hud.hpPotTitle')}
          className="relative w-[24px] h-[25px] min-[400px]:w-[26px] min-[400px]:h-[27px] lg:w-10 lg:h-10 bg-[#170d0d] border border-[#5d4a28] rounded-sm flex items-center justify-center hover:border-[#e57373] active:scale-95 overflow-hidden"
        >
          <ShaiyaSpriteIcon sheet="icon_somo" cell={29} className="w-full h-full block" />
          <span className="absolute bottom-0 right-[1px] text-[7px] lg:text-[8.5px] leading-none font-shaiya-num text-[#e6d6b3] bg-black/75 px-[1px] rounded-tl">
            Z·{hpPotQty}
          </span>
        </button>

        <button
          type="button"
          onClick={() => onUseQuickPotion('mp')}
          title={t('hud.mpPotTitle')}
          className="relative w-[24px] h-[25px] min-[400px]:w-[26px] min-[400px]:h-[27px] lg:w-10 lg:h-10 bg-[#0d121d] border border-[#5d4a28] rounded-sm flex items-center justify-center hover:border-[#60a5fa] active:scale-95 overflow-hidden"
        >
          <ShaiyaSpriteIcon sheet="icon_somo" cell={35} className="w-full h-full block" />
          <span className="absolute bottom-0 right-[1px] text-[7px] lg:text-[8.5px] leading-none font-shaiya-num text-[#e6d6b3] bg-black/75 px-[1px] rounded-tl">
            X·{mpPotQty}
          </span>
        </button>
      </div>
    </div>
  );
};
