import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, Footprints, Lock, Move, Unlock, Wind } from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';
import { ChatChannel, ChatMessage } from '../types/shaiya';

export type AutoMoveMode = 'none' | 'walk' | 'run';

export const AutoMoveBar: React.FC<{
  autoMoveMode: AutoMoveMode;
  onToggleAutoMove: (mode: 'walk' | 'run') => void;
}> = ({ autoMoveMode, onToggleAutoMove }) => {
  const { t } = useI18n();
  const walking = autoMoveMode === 'walk';
  const running = autoMoveMode === 'run';

  return (
    <div
      className="pointer-events-auto flex items-center gap-1.5 mb-1 select-none"
      onPointerDown={(e) => e.stopPropagation()}
    >
      <button
        type="button"
        onClick={() => onToggleAutoMove('walk')}
        aria-pressed={walking}
        title={walking ? t('chat.walkTitleActive') : t('chat.walkTitleIdle')}
        className={`flex items-center gap-1 px-2.5 py-1 rounded-sm border text-[10.5px] lg:text-[11px] font-semibold leading-none transition-all active:scale-95 ${
          walking
            ? 'bg-gradient-to-b from-[#2f4b28] to-[#192b15] border-[#4ade80] text-[#dcfce7] shadow-[0_0_10px_rgba(74,222,128,0.4)]'
            : 'shaiya-btn opacity-95'
        }`}
      >
        <Footprints className="w-3 h-3 shrink-0" />
        <span>{t('chat.walkBtn')}</span>
      </button>

      <button
        type="button"
        onClick={() => onToggleAutoMove('run')}
        aria-pressed={running}
        title={running ? t('chat.runTitleActive') : t('chat.runTitleIdle')}
        className={`flex items-center gap-1 px-2.5 py-1 rounded-sm border text-[10.5px] lg:text-[11px] font-semibold leading-none transition-all active:scale-95 ${
          running
            ? 'bg-gradient-to-b from-[#5e4014] to-[#2e1d08] border-[#facc15] text-[#fef08a] shadow-[0_0_10px_rgba(250,204,21,0.45)]'
            : 'shaiya-btn opacity-95'
        }`}
      >
        <Wind className="w-3 h-3 shrink-0" />
        <span>{t('chat.runBtn')}</span>
      </button>
    </div>
  );
};

interface ChatPanelProps {
  messages: ChatMessage[];
  open: boolean;
  onMinimize: () => void;
  onSendMessage: (channel: Exclude<ChatChannel, 'todo'>, text: string) => void;
  whisperTargetName?: string | null;
  autoMoveMode?: AutoMoveMode;
  onToggleAutoMove?: (mode: 'walk' | 'run') => void;
}

interface ChatLayoutState {
  x: number | null;
  y: number | null;
  locked: boolean;
}

const CHAT_LAYOUT_STORAGE_KEY = 'shaiya_chat_layout_v1';

const CHANNEL_IDS: ChatChannel[] = ['todo', 'normal', 'grupo', 'gremio', 'susurro'];

function loadChatLayout(): ChatLayoutState {
  if (typeof window === 'undefined') return { x: null, y: null, locked: false };
  try {
    const raw = window.localStorage.getItem(CHAT_LAYOUT_STORAGE_KEY);
    if (!raw) return { x: null, y: null, locked: false };
    const parsed = JSON.parse(raw) as Partial<ChatLayoutState>;
    return {
      x: typeof parsed.x === 'number' && Number.isFinite(parsed.x) ? parsed.x : null,
      y: typeof parsed.y === 'number' && Number.isFinite(parsed.y) ? parsed.y : null,
      locked: Boolean(parsed.locked),
    };
  } catch {
    return { x: null, y: null, locked: false };
  }
}

function clampChatPos(x: number, y: number, w: number, h: number): { x: number; y: number } {
  const maxX = Math.max(4, window.innerWidth - w - 4);
  const maxY = Math.max(4, window.innerHeight - h - 4);
  return {
    x: Math.max(4, Math.min(maxX, Math.round(x))),
    y: Math.max(4, Math.min(maxY, Math.round(y))),
  };
}

export const ChatPanel: React.FC<ChatPanelProps> = ({
  messages,
  open,
  onMinimize,
  onSendMessage,
  whisperTargetName = null,
  autoMoveMode = 'none',
  onToggleAutoMove,
}) => {
  const { t } = useI18n();
  const [activeTab, setActiveTab] = useState<ChatChannel>('todo');
  const [channelMenuOpen, setChannelMenuOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const [expandedHeight, setExpandedHeight] = useState(false);
  const [layout, setLayout] = useState<ChatLayoutState>(loadChatLayout);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{
    active: boolean;
    pointerId: number;
    offsetX: number;
    offsetY: number;
  } | null>(null);

  const visibleMessages =
    activeTab === 'todo'
      ? messages
      : messages.filter((m) => m.channel === activeTab);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [visibleMessages.length, open]);

  useEffect(() => {
    try {
      window.localStorage.setItem(CHAT_LAYOUT_STORAGE_KEY, JSON.stringify(layout));
    } catch {
      // ignore storage errors
    }
  }, [layout]);

  useEffect(() => {
    const onResize = () => {
      setLayout((prev) => {
        if (prev.x === null || prev.y === null || !panelRef.current) return prev;
        const rect = panelRef.current.getBoundingClientRect();
        const clamped = clampChatPos(prev.x, prev.y, rect.width || 300, rect.height || 140);
        if (clamped.x === prev.x && clamped.y === prev.y) return prev;
        return { ...prev, x: clamped.x, y: clamped.y };
      });
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    if (!channelMenuOpen) return;
    const onOutside = (e: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setChannelMenuOpen(false);
      }
    };
    window.addEventListener('pointerdown', onOutside);
    return () => window.removeEventListener('pointerdown', onOutside);
  }, [channelMenuOpen]);

  if (!open) return null;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const txt = draft.trim();
    if (!txt) return;
    const sendChan: Exclude<ChatChannel, 'todo'> = activeTab === 'todo' ? 'normal' : activeTab;
    onSendMessage(sendChan, txt);
    setDraft('');
  };

  const handleHeaderPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (layout.locked) return;
    if ((e.target as HTMLElement).closest('button')) return;
    const el = panelRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    dragRef.current = {
      active: true,
      pointerId: e.pointerId,
      offsetX: e.clientX - rect.left,
      offsetY: e.clientY - rect.top,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleHeaderPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d || !d.active || d.pointerId !== e.pointerId || !panelRef.current) return;
    const rect = panelRef.current.getBoundingClientRect();
    const clamped = clampChatPos(
      e.clientX - d.offsetX,
      e.clientY - d.offsetY,
      rect.width || 300,
      rect.height || 140
    );
    setLayout((prev) => ({ ...prev, x: clamped.x, y: clamped.y }));
  };

  const handleHeaderPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragRef.current && dragRef.current.pointerId === e.pointerId) {
      dragRef.current = null;
    }
  };

  const channelLabel = (ch: ChatChannel): string => t(`chat.channel.${ch}`);
  const isCustomPositioned = layout.x !== null && layout.y !== null;
  const activeChannelLabel = channelLabel(activeTab);

  return (
    <div
      ref={panelRef}
      style={
        isCustomPositioned
          ? {
              position: 'fixed',
              left: `${layout.x}px`,
              top: `${layout.y}px`,
              zIndex: 25,
            }
          : undefined
      }
      className={`select-none ${
        isCustomPositioned ? 'w-[min(310px,84vw)] md:w-[340px]' : 'w-full max-w-[340px]'
      }`}
    >
      {onToggleAutoMove && (
        <AutoMoveBar autoMoveMode={autoMoveMode} onToggleAutoMove={onToggleAutoMove} />
      )}

      <div className="pointer-events-auto relative hud-landscape-chat rounded bg-black/15 border border-[#8e6f38]/35 shadow-sm">
        {/* Header: Drag Handle + Compact Channel Dropdown + Lock / Expand / Minimize */}
      <div
        onPointerDown={handleHeaderPointerDown}
        onPointerMove={handleHeaderPointerMove}
        onPointerUp={handleHeaderPointerUp}
        onPointerCancel={handleHeaderPointerUp}
        className={`flex items-center justify-between gap-1 px-1.5 py-0.5 lg:py-1 bg-black/35 border-b border-[#6e562b]/40 rounded-t touch-none ${
          layout.locked ? 'cursor-default' : 'cursor-move'
        }`}
        title={layout.locked ? t('chat.unlockTitle') : t('chat.dragHeaderTitle')}
      >
        <div className="flex items-center gap-1 min-w-0">
          {!layout.locked && (
            <span
              className="px-0.5 text-[#e8c670]/80 shrink-0 pointer-events-none"
              aria-hidden="true"
            >
              <Move className="w-3 h-3" />
            </span>
          )}

          {/* Single Channel Selector Dropdown (replaces horizontal tab bar & scrollbar) */}
          <div ref={menuRef} className="relative">
            <button
              type="button"
              onClick={() => setChannelMenuOpen((v) => !v)}
              className="flex items-center gap-1 px-2 py-0.5 text-[10px] lg:text-[10.5px] font-semibold rounded-sm bg-[#695228]/75 border border-[#9b7a3c]/70 text-[#fff2cc] hover:bg-[#7d6230]/85 whitespace-nowrap"
            >
              <span>{activeChannelLabel}</span>
              <ChevronDown className="w-3 h-3 opacity-85" />
            </button>

            {channelMenuOpen && (
              <div className="absolute left-0 bottom-full mb-1 z-40 min-w-[96px] rounded bg-[#14100b]/95 border border-[#7c6131] shadow-lg py-0.5">
                {CHANNEL_IDS.map((cid) => (
                  <button
                    key={cid}
                    type="button"
                    onClick={() => {
                      setActiveTab(cid);
                      setChannelMenuOpen(false);
                    }}
                    className={`w-full text-left px-2.5 py-1 text-[10.5px] transition-colors ${
                      activeTab === cid
                        ? 'bg-[#695228]/80 text-[#fff2cc] font-semibold'
                        : 'text-[#dfd1b2] hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    {channelLabel(cid)}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setLayout((p) => ({ ...p, locked: !p.locked }))}
            className={`w-5 h-5 lg:w-6 lg:h-6 flex items-center justify-center rounded-sm border transition-colors ${
              layout.locked
                ? 'bg-[#7c2d12]/70 border-[#f59e0b]/80 text-[#fde68a]'
                : 'bg-black/45 border-[#5a4728]/70 text-[#d6c49d] hover:text-[#fde68a]'
            }`}
            title={layout.locked ? t('chat.unlockTitle') : t('chat.lockTitle')}
          >
            {layout.locked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
          </button>
          <button
            type="button"
            onClick={() => setExpandedHeight((v) => !v)}
            className="w-5 h-5 lg:w-6 lg:h-6 flex items-center justify-center rounded-sm bg-black/45 border border-[#5a4728]/70 text-[10px] lg:text-[11px] text-[#e8c670]"
            title={expandedHeight ? t('chat.shrinkTitle') : t('chat.expandTitle')}
          >
            {expandedHeight ? '▾' : '▴'}
          </button>
          <button
            type="button"
            onClick={onMinimize}
            className="w-5 h-5 lg:w-6 lg:h-6 flex items-center justify-center rounded-sm bg-black/45 border border-[#5a4728]/70 text-xs font-bold text-[#e8c670]"
            title={t('chat.hideTitle')}
          >
            –
          </button>
        </div>
      </div>

      {/* Transparent Scrollable Chat History */}
      <div
        ref={scrollRef}
        className={`shaiya-scroll overflow-y-auto px-2 py-1 space-y-0.5 text-[10.5px] lg:text-[11.5px] leading-snug bg-transparent ${
          expandedHeight ? 'h-36 lg:h-44' : 'h-16 md:h-24 lg:h-28 hud-landscape-chat-body'
        }`}
      >
        {visibleMessages.map((m) => (
          <div
            key={m.id}
            style={{ color: m.color }}
            className="break-words drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)] font-medium"
          >
            {m.sender ? <span className="font-bold">[{m.sender}] </span> : null}
            <span>{m.text}</span>
          </div>
        ))}
      </div>

      {/* Translucent Input Row */}
      <form
        onSubmit={submit}
        className="flex items-center gap-1 px-1.5 py-1 bg-black/30 border-t border-[#42351f]/45 rounded-b"
      >
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={
            activeTab === 'todo'
              ? t('chat.placeholder.todo')
              : activeTab === 'susurro'
                ? whisperTargetName
                  ? t('chat.placeholder.susurroTarget', { name: whisperTargetName })
                  : t('chat.placeholder.susurro')
                : t('chat.placeholder.other', { channel: activeChannelLabel })
          }
          className="flex-1 min-w-0 bg-black/35 border border-[#6e562b]/50 rounded-sm px-2 py-0.5 lg:py-1 text-[11px] text-[#fff6dc] placeholder-[#d6c49d]/65 focus:outline-none focus:border-[#c69d49]"
        />
        <button
          type="submit"
          className="px-2 py-0.5 lg:px-2.5 lg:py-1 text-[10.5px] lg:text-[11px] font-medium shaiya-btn rounded-sm whitespace-nowrap shrink-0"
        >
          {t('chat.sendBtn')}
        </button>
      </form>
      </div>
    </div>
  );
};
