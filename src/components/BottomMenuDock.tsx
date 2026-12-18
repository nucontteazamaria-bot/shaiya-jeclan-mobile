import React, { useState } from 'react';
import { LogOut, Users } from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';
import { EmoteId, WindowId } from '../types/shaiya';
import { DockButtonIcon } from './SkillIconSvg';

export type WindowStateMap = Record<WindowId, 'closed' | 'open' | 'minimized'>;

interface BottomMenuDockProps {
  windowStates: WindowStateMap;
  chatOpen: boolean;
  onToggleWindow: (id: WindowId) => void;
  onToggleChat: () => void;
  onEmote: (emote: EmoteId) => void;
  onOpenBlacksmith: () => void;
  onExitToCharacterSelect: () => void;
  onExitGame: () => void;
}

export const BottomMenuDock: React.FC<BottomMenuDockProps> = ({
  windowStates,
  chatOpen,
  onToggleWindow,
  onToggleChat,
  onEmote,
  onOpenBlacksmith,
  onExitToCharacterSelect,
  onExitGame,
}) => {
  const { t } = useI18n();
  const [hoveredId, setHoveredId] = useState<WindowId | 'chat' | 'emotes' | 'system' | null>(null);
  const [emotesOpen, setEmotesOpen] = useState(false);
  const [systemOpen, setSystemOpen] = useState(false);

  const dockItems: { id: WindowId | 'chat'; label: string; hotkey?: string }[] = [
    { id: 'mall', label: t('dock.mall') },
    { id: 'status', label: t('dock.status'), hotkey: 'T' },
    { id: 'inventory', label: t('dock.inventory'), hotkey: 'I' },
    { id: 'skill', label: t('dock.skill'), hotkey: 'K' },
    { id: 'quest', label: t('dock.quest'), hotkey: 'U' },
    { id: 'guild', label: t('dock.guild') },
    { id: 'blacksmith', label: t('win.blacksmith') },
    { id: 'chat', label: t('chat.openChat') },
    { id: 'options', label: t('dock.options') },
  ];

  const emoteButtons: { id: EmoteId; label: string }[] = [
    { id: 'sentar', label: t('dock.emote.sentar') },
    { id: 'saludo', label: t('dock.emote.saludo') },
    { id: 'suplicar', label: t('dock.emote.suplicar') },
    { id: 'triunfo', label: t('dock.emote.triunfo') },
    { id: 'provocar', label: t('dock.emote.provocar') },
  ];

  return (
    <div className="pointer-events-auto relative flex flex-col items-start">
      {/* Emotes Drawer above dock when Gestos toggled */}
      {emotesOpen && (
        <div className="mb-1 flex flex-wrap gap-1 p-1.5 rounded-md shaiya-panel border border-[#8e6f38] max-w-[230px] z-30">
          {emoteButtons.map((em) => (
            <button
              key={em.id}
              type="button"
              onClick={() => {
                onEmote(em.id);
                setEmotesOpen(false);
              }}
              className="min-h-[28px] px-2 rounded shaiya-btn text-[10px] font-semibold active:scale-95"
            >
              {em.label}
            </button>
          ))}
        </div>
      )}

      {/* System / Exit & NPC Services Drawer */}
      {systemOpen && (
        <div className="mb-1 flex flex-col gap-1 p-1.5 rounded-md shaiya-panel border border-[#8e6f38] w-[228px] z-30 shadow-[0_8px_24px_rgba(0,0,0,0.85)]">
          <div className="text-[10px] uppercase tracking-wider text-[#d9bc7a] font-semibold px-1 pb-0.5 border-b border-[#4b3c23]">
            {t('dock.systemMenuTitle')}
          </div>
          <button
            type="button"
            onClick={() => {
              setSystemOpen(false);
              onOpenBlacksmith();
            }}
            className="min-h-[30px] px-2.5 rounded shaiya-btn text-[10.5px] font-semibold flex items-center gap-2 text-left active:scale-95"
          >
            <img src="/shaiya/ui/dock_blacksmith.png" alt="" aria-hidden="true" className="w-4 h-4 object-contain shrink-0" />
            <span className="truncate">{t('dock.blacksmithItem')}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setSystemOpen(false);
              onToggleWindow('warehouse');
            }}
            className="min-h-[30px] px-2.5 rounded shaiya-btn text-[10.5px] font-semibold flex items-center gap-2 text-left active:scale-95"
          >
            <img src="/shaiya/ui/dock_warehouse.png" alt="" aria-hidden="true" className="w-4 h-4 object-contain shrink-0" />
            <span className="truncate">{t('dock.warehouseItem')}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setSystemOpen(false);
              onToggleWindow('itemmail');
            }}
            className="min-h-[30px] px-2.5 rounded shaiya-btn text-[10.5px] font-semibold flex items-center gap-2 text-left active:scale-95"
          >
            <img src="/shaiya/ui/dock_itemmail.png" alt="" aria-hidden="true" className="w-4 h-4 object-contain shrink-0" />
            <span className="truncate">{t('dock.itemmailItem')}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setSystemOpen(false);
              onToggleWindow('guild');
            }}
            className="min-h-[30px] px-2.5 rounded shaiya-btn text-[10.5px] font-semibold flex items-center gap-2 text-left active:scale-95"
          >
            <span
              aria-hidden="true"
              className="w-4 h-4 shrink-0 inline-block"
              style={{
                backgroundImage: 'url(/shaiya/ui/dock_guild.png)',
                backgroundSize: '200% 100%',
                backgroundPosition: '0% 0%',
              }}
            />
            <span className="truncate">{t('dock.guild')}</span>
          </button>
          <div className="border-t border-[#4b3c23] my-0.5" />
          <button
            type="button"
            onClick={() => {
              setSystemOpen(false);
              onExitToCharacterSelect();
            }}
            className="min-h-[30px] px-2.5 rounded shaiya-btn text-[10.5px] font-semibold flex items-center gap-2 text-left active:scale-95"
          >
            <Users className="w-3.5 h-3.5 text-[#fde68a] shrink-0" />
            <span className="truncate">{t('opt.returnCharSelect')}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setSystemOpen(false);
              onExitGame();
            }}
            className="min-h-[30px] px-2.5 rounded bg-gradient-to-b from-[#6e2420] to-[#3d110f] border border-[#b4534a] text-[#fee2e2] hover:border-[#f87171] text-[10.5px] font-semibold flex items-center gap-2 text-left active:scale-95"
          >
            <LogOut className="w-3.5 h-3.5 text-[#fca5a5] shrink-0" />
            <span className="truncate">{t('opt.logoutAccount')}</span>
          </button>
        </div>
      )}

      {/* Tooltip above hovered dock icon */}
      {hoveredId && !emotesOpen && !systemOpen && (
        <div className="mb-1 px-2.5 py-0.5 rounded bg-[#18130d]/95 border border-[#8a6d38] text-[11px] text-[#f5d57d] shadow-md whitespace-nowrap">
          {hoveredId === 'emotes'
            ? t('dock.emote.saludo')
            : hoveredId === 'system'
              ? `${t('opt.returnCharSelect')} / ${t('opt.logoutAccount')}`
              : dockItems.find((d) => d.id === hoveredId)?.label}
        </div>
      )}

      {/* GameUSA Bottom Menu Strip */}
      <div className="flex items-center gap-0.5 lg:gap-1 px-1 min-[420px]:px-1.5 py-0.5 rounded-full bg-[#15110d]/95 border border-[#8a6b35] shadow-[0_4px_16px_rgba(0,0,0,0.82),inset_0_1px_0_rgba(255,220,140,0.18)] max-w-[calc(100vw-16px)]">
        {dockItems.map((item) => {
          const isChat = item.id === 'chat';
          const state = isChat
            ? chatOpen
              ? 'open'
              : 'minimized'
            : windowStates[item.id as WindowId];
          const isOpen = state === 'open';
          const isMinimized = state === 'minimized';

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setEmotesOpen(false);
                setSystemOpen(false);
                if (isChat) onToggleChat();
                else if (item.id === 'blacksmith') onOpenBlacksmith();
                else onToggleWindow(item.id as WindowId);
              }}
              onMouseEnter={() => setHoveredId(item.id)}
              onMouseLeave={() => setHoveredId(null)}
              title={`${item.label}${item.hotkey ? ` [${item.hotkey}]` : ''}`}
              className={`relative w-[24px] h-[24px] min-[420px]:w-[27px] min-[420px]:h-[27px] lg:w-[34px] lg:h-[34px] shrink-0 rounded-full flex items-center justify-center border transition-transform active:scale-95 ${
                isOpen
                  ? 'bg-gradient-to-b from-[#5d4723] to-[#2e2212] border-[#ebc262] shadow-[0_0_8px_rgba(235,194,98,0.4)]'
                  : isMinimized
                  ? 'bg-gradient-to-b from-[#3b2f1c] to-[#1d1710] border-[#b48b44]'
                  : 'bg-gradient-to-b from-[#2c2419] to-[#17120c] border-[#6b542b] hover:border-[#c9a14e]'
              }`}
            >
              <DockButtonIcon id={item.id} active={isOpen || isMinimized || hoveredId === item.id} />

              {(isOpen || isMinimized) && (
                <span
                  className={`absolute -bottom-0.5 left-1/2 -translate-x-1/2 h-[2.5px] rounded-full ${
                    isOpen ? 'w-3.5 lg:w-4 bg-[#ffd966]' : 'w-2 lg:w-2.5 bg-[#b3893c]'
                  }`}
                />
              )}
            </button>
          );
        })}

        {/* Integrated Gestos button (GameUSA PNG sprite) */}
        <button
          type="button"
          onClick={() => {
            setSystemOpen(false);
            setEmotesOpen((v) => !v);
          }}
          onMouseEnter={() => setHoveredId('emotes')}
          onMouseLeave={() => setHoveredId(null)}
          title={t('dock.emote.saludo')}
          className={`relative w-[24px] h-[24px] min-[420px]:w-[27px] min-[420px]:h-[27px] lg:w-[34px] lg:h-[34px] shrink-0 rounded-full flex items-center justify-center border transition-transform active:scale-95 ${
            emotesOpen
              ? 'bg-gradient-to-b from-[#5d4723] to-[#2e2212] border-[#ebc262]'
              : 'bg-gradient-to-b from-[#2c2419] to-[#17120c] border-[#6b542b] hover:border-[#c9a14e]'
          }`}
        >
          <span
            aria-hidden="true"
            className="w-[74%] h-[74%] block pointer-events-none select-none"
            style={{
              backgroundImage: 'url(/shaiya/ui/dock_emotes.png)',
              backgroundSize: '200% 100%',
              backgroundPosition: emotesOpen || hoveredId === 'emotes' ? '100% 0%' : '0% 0%',
              backgroundRepeat: 'no-repeat',
            }}
          />
        </button>

        {/* Sistema / Servicios / Salir */}
        <button
          type="button"
          onClick={() => {
            setEmotesOpen(false);
            setSystemOpen((v) => !v);
          }}
          onMouseEnter={() => setHoveredId('system')}
          onMouseLeave={() => setHoveredId(null)}
          title={t('dock.systemMenuTitle')}
          className={`relative w-[24px] h-[24px] min-[420px]:w-[27px] min-[420px]:h-[27px] lg:w-[34px] lg:h-[34px] shrink-0 rounded-full flex items-center justify-center border transition-transform active:scale-95 ${
            systemOpen
              ? 'bg-gradient-to-b from-[#7a2923] to-[#3c120e] border-[#f87171] text-[#fee2e2] shadow-[0_0_8px_rgba(248,113,113,0.35)]'
              : 'bg-gradient-to-b from-[#3d1c19] to-[#1d0d0b] border-[#8b453c] text-[#fca5a5] hover:border-[#f87171]'
          }`}
        >
          <LogOut className="w-3.5 h-3.5 lg:w-4 lg:h-4" />
        </button>
      </div>
    </div>
  );
};
