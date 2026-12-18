import React, { useState, useEffect } from 'react';
import { Sparkles } from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';
import { FactionId } from '../types/shaiya';
import { shaiyaClient } from '../net/shaiyaClient';

interface GoddessBlessingBarProps {
  luzPoints: number;
  furiaPoints: number;
  playerFaction: FactionId;
}

export const GoddessBlessingBar: React.FC<GoddessBlessingBarProps> = ({
  luzPoints,
  furiaPoints,
  playerFaction,
}) => {
  const { lang, t } = useI18n();
  const [expanded, setExpanded] = useState(false);
  const total = Math.max(1, luzPoints + furiaPoints);
  const luzPct = Math.round((luzPoints / total) * 100);
  const furiaPct = 100 - luzPct;
  const leader: FactionId = luzPoints >= furiaPoints ? 'luz' : 'furia';
  const playerHasBuff = leader === playerFaction;

  const lightShort = lang === 'en' ? 'Light' : lang === 'ro' ? 'Lumină' : 'Luz';
  const furyShort = lang === 'en' ? 'Fury' : lang === 'ro' ? 'Furie' : 'Furia';

  return (
    <div className="pointer-events-auto relative flex flex-col items-center">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        title={t('hud.blessingTitle', { luz: luzPct, furia: furiaPct })}
        className="flex flex-col items-center gap-0.5 px-2 py-0.5 rounded bg-[#14100c]/88 border border-[#7c6335] hover:border-[#e6be69] shadow-md transition-colors"
      >
        <div className="flex items-center gap-1.5 text-[9px] lg:text-[10px] leading-none font-semibold">
          <span className="inline-flex items-center gap-1 text-[#7dd3fc]">
            <img src="/shaiya/faction_luz.png" alt={lightShort} className="w-3.5 h-3.5 object-contain shrink-0" />
            <span>{luzPct}%</span>
          </span>
          <span className="flex items-center gap-0.5 text-[#f7d87c]">
            <Sparkles className="w-2.5 h-2.5 text-[#fde047]" />
            {t('hud.blessingLabel')}
          </span>
          <span className="inline-flex items-center gap-1 text-[#fca5a5]">
            <span>{furiaPct}%</span>
            <img src="/shaiya/faction_furia.png" alt={furyShort} className="w-3.5 h-3.5 object-contain shrink-0" />
          </span>
        </div>

        {/* Dual Faction Tug-of-War Gauge */}
        <div className="relative w-[176px] min-[480px]:w-[220px] lg:w-[270px] h-[7px] lg:h-[8px] rounded-full bg-[#1a1110] border border-[#5f4c29] overflow-hidden flex">
          <div
            className="h-full bg-gradient-to-r from-[#1d4ed8] via-[#38bdf8] to-[#93c5fd] transition-[width] duration-300"
            style={{ width: `${luzPct}%` }}
          />
          <div
            className="h-full bg-gradient-to-r from-[#f87171] via-[#dc2626] to-[#7f1d1d] transition-[width] duration-300"
            style={{ width: `${furiaPct}%` }}
          />
          {/* Goddess Etain Center Emblem */}
          <span
            className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-2.5 h-2.5 rotate-45 bg-[#fde047] border border-[#1a130b] shadow-[0_0_6px_#fde047]"
            style={{ left: `${luzPct}%` }}
          />
        </div>
      </button>

      {expanded && (
        <div className="mt-1 w-[245px] p-2 rounded shaiya-panel border border-[#8e6f38] text-[10.5px] space-y-1 z-40 shadow-xl">
          <div className="font-semibold text-[#fde68a] flex items-center justify-between">
            <span>{t('hud.blessingLabel')}</span>
            <span className={playerHasBuff ? 'text-[#4ade80]' : 'text-[#fca5a5]'}>
              {playerHasBuff ? t('common.on') : t('common.off')}
            </span>
          </div>
          <div className="flex justify-between text-[#bae6fd]">
            <span>{t('map.faction.luz')}:</span>
            <span className="font-shaiya-num">{luzPoints.toLocaleString()} {t('common.pointsShort')} ({luzPct}%)</span>
          </div>
          <div className="flex justify-between text-[#fecaca]">
            <span>{t('map.faction.furia')}:</span>
            <span className="font-shaiya-num">{furiaPoints.toLocaleString()} {t('common.pointsShort')} ({furiaPct}%)</span>
          </div>
        </div>
      )}
    </div>
  );
};

interface ExpProgressBarProps {
  exp: number;
  maxExp: number;
  level: number;
}

export const ExpProgressBar: React.FC<ExpProgressBarProps> = ({ exp, maxExp, level }) => {
  const { t } = useI18n();
  const safeMax = Math.max(1, maxExp);
  const pct = Math.max(0, Math.min(100, (exp / safeMax) * 100));

  return (
    <div className="pointer-events-auto w-full pt-0.5">
      <div className="relative w-full h-[14px] lg:h-[16px] rounded-[3px] bg-[#0e0b08]/92 border border-[#7c6335] overflow-hidden shadow-[0_2px_8px_rgba(0,0,0,0.85)]">
        {/* Sapphire-Gold Shaiya EXP Fill */}
        <div
          className="h-full bg-gradient-to-r from-[#243b8a] via-[#3d64d8] to-[#f4c553] transition-[width] duration-200"
          style={{ width: `${pct}%` }}
        />

        {/* Classic 10-segment Shaiya tick dividers */}
        <div className="pointer-events-none absolute inset-0 flex">
          {Array.from({ length: 10 }, (_, idx) => (
            <div
              key={idx}
              className="flex-1 border-r border-black/45 last:border-r-0"
            />
          ))}
        </div>

        {/* Centered EXP Text */}
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center px-2 text-[9px] lg:text-[10px] font-shaiya-num font-semibold text-white drop-shadow-[0_1px_2px_rgba(0,0,0,1)]">
          {t('hud.expLabel')} {exp.toLocaleString()} / {safeMax.toLocaleString()} ({pct.toFixed(2)}%) · {t('common.levelShort')}{level}
        </div>
      </div>
    </div>
  );
};

export const ServerStatusButton: React.FC = () => {
  const { lang } = useI18n();
  const [online, setOnline] = useState(shaiyaClient.online);
  useEffect(() => {
    const timer = window.setInterval(() => {
      setOnline(shaiyaClient.online);
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <button
      type="button"
      onClick={() => {
        if (!shaiyaClient.online && shaiyaClient.hasActiveSession) {
          shaiyaClient.enterWorld('srv-1').catch(() => {});
        }
      }}
      title={online ? (lang === 'en' ? 'Server Connected (Online)' : lang === 'ro' ? 'Server Conectat (Online)' : 'Servidor Conectado (Online)') : (lang === 'en' ? 'Server Disconnected (Server Off) - Click to reconnect' : lang === 'ro' ? 'Server Deconectat (Server Off) - Apasă pentru reconectare' : 'Servidor Desconectado (Server Off) - Haz clic para reconectar')}
      className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[10px] lg:text-[11px] font-semibold transition-all shadow-md pointer-events-auto ${
        online
          ? 'bg-[#0f291e]/92 border-[#10b981] text-[#34d399] hover:border-[#34d399]'
          : 'bg-[#2b1111]/92 border-[#ef4444] text-[#f87171] hover:border-[#f87171]'
      }`}
    >
      <span className={`w-2 h-2 rounded-full animate-pulse ${online ? 'bg-[#10b981] shadow-[0_0_6px_#10b981]' : 'bg-[#ef4444] shadow-[0_0_6px_#ef4444]'}`} />
      <span>{online ? 'Server On' : 'Server Off'}</span>
    </button>
  );
};

