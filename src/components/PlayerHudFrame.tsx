import React from 'react';
import { translateClassName, translateRaceLabel } from '../i18n/gameEntities';
import { useI18n } from '../i18n/I18nContext';
import { getPvpRankInfo } from '../shaiya/pvpRanks';
import { CharacterPrefix, PlayerStats } from '../types/shaiya';

interface PlayerHudFrameProps {
  player: PlayerStats;
  prefix?: CharacterPrefix;
  onClickPortrait: () => void;
}

function normalizeClassKey(className: string): string {
  return className
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function resolveRaceAndFaction(prefix?: CharacterPrefix, classKey?: string): {
  raceLabel: string;
  isFury: boolean;
} {
  if (prefix) {
    if (prefix.startsWith('el')) return { raceLabel: prefix[2] === 'w' ? 'Elfa' : 'Elfo', isFury: false };
    if (prefix.startsWith('hu')) return { raceLabel: prefix[2] === 'w' ? 'Humana' : 'Humano', isFury: false };
    if (prefix.startsWith('de')) return { raceLabel: 'Deatheater', isFury: true };
    if (prefix.startsWith('vi')) return { raceLabel: 'Vail', isFury: true };
  }
  const furyClasses = ['guerrero', 'guardian', 'asesino', 'cazador', 'pagano', 'oraculo'];
  if (classKey && furyClasses.some((c) => classKey.includes(c))) {
    const vail =
      classKey.includes('pagano') ||
      classKey.includes('oraculo') ||
      classKey.includes('asesino') ||
      classKey.includes('assassin');
    return { raceLabel: vail ? 'Vail' : 'Deatheater', isFury: true };
  }
  const elf = classKey ? classKey.includes('mago') || classKey.includes('ranger') || classKey.includes('arquero') : true;
  return { raceLabel: elf ? 'Elfo' : 'Humano', isFury: false };
}

const ClassInsigniaSvg: React.FC<{ classKey: string; isFury: boolean }> = ({
  classKey,
  isFury,
}) => {
  const rim = isFury ? '#d9534f' : '#e0b85c';
  const bg = isFury ? '#1f0d10' : '#161b26';

  // Mago (Elfo)
  if (classKey.includes('mago') || classKey.includes('mage')) {
    return (
      <svg viewBox="0 0 40 40" className="w-[86%] h-[86%]">
        <polygon points="20,3 35,11.5 35,28.5 20,37 5,28.5 5,11.5" fill={bg} stroke={rim} strokeWidth="1.5" />
        <polygon points="20,8 29,24 11,24" fill="none" stroke="#60a5fa" strokeWidth="1.4" opacity="0.85" />
        <polygon points="20,31 29,15 11,15" fill="none" stroke="#93c5fd" strokeWidth="1.4" opacity="0.85" />
        <line x1="12" y1="30" x2="27" y2="12" stroke="#d4af37" strokeWidth="2.2" strokeLinecap="round" />
        <circle cx="27.5" cy="11.5" r="3.6" fill="#38bdf8" stroke="#fff7d6" strokeWidth="1.2" />
      </svg>
    );
  }

  // Pagano (Vail)
  if (classKey.includes('pagano') || classKey.includes('pagan')) {
    return (
      <svg viewBox="0 0 40 40" className="w-[86%] h-[86%]">
        <polygon points="20,3 35,11.5 35,28.5 20,37 5,28.5 5,11.5" fill="#1b0e1e" stroke={rim} strokeWidth="1.5" />
        <circle cx="20" cy="20" r="10.5" fill="none" stroke="#a855f7" strokeWidth="1.3" />
        <path
          d="M20 9c2.5 4.2 6.5 6.4 6.5 11.2a6.5 6.5 0 1 1-13 0c0-3 1.8-5.5 3.8-7.4 0 2.2 1.2 3.2 2.2 3.2 1-1.3 1-4 .5-7z"
          fill="#e11d48"
          stroke="#fde68a"
          strokeWidth="0.9"
        />
      </svg>
    );
  }

  // Luchador (Humano)
  if (classKey.includes('luchador') || classKey.includes('fighter')) {
    return (
      <svg viewBox="0 0 40 40" className="w-[86%] h-[86%]">
        <path d="M8 6h24v16c0 7-12 13-12 13S8 29 8 22V6z" fill="#2b1713" stroke={rim} strokeWidth="1.5" />
        <path d="M11 29L27 11M27 11l2-2M13 24l3 3" stroke="#f3f4f6" strokeWidth="2.3" strokeLinecap="round" />
        <path d="M29 29L13 11M13 11l-2-2M27 24l-3 3" stroke="#fbbf24" strokeWidth="2.3" strokeLinecap="round" />
        <circle cx="20" cy="20" r="3" fill="#dc2626" stroke="#fde68a" strokeWidth="1.1" />
      </svg>
    );
  }

  // Guerrero (Deatheater)
  if (classKey.includes('guerrero') || classKey.includes('warrior')) {
    return (
      <svg viewBox="0 0 40 40" className="w-[86%] h-[86%]">
        <path d="M7 6l13 3 13-3v15c0 8-13 14-13 14S7 29 7 21V6z" fill="#240b0e" stroke={rim} strokeWidth="1.5" />
        <path d="M20 8v23M14 25h12" stroke="#cbd5e1" strokeWidth="2.4" strokeLinecap="round" />
        <path d="M12 11c3 2 4 6 0 9M28 11c-3 2-4 6 0 9" fill="none" stroke="#ef4444" strokeWidth="2.2" strokeLinecap="round" />
        <circle cx="20" cy="16" r="2.6" fill="#f97316" stroke="#fde68a" strokeWidth="1" />
      </svg>
    );
  }

  // Defensor (Humano)
  if (classKey.includes('defensor') || classKey.includes('defender')) {
    return (
      <svg viewBox="0 0 40 40" className="w-[86%] h-[86%]">
        <path d="M8 6h24v15c0 8-12 13.5-12 13.5S8 29 8 21V6z" fill="#17253d" stroke="#f4c553" strokeWidth="1.8" />
        <path d="M13 11h14v9c0 5-7 8.5-7 8.5S13 25 13 20v-9z" fill="#2563eb" stroke="#fde68a" strokeWidth="1.2" />
        <path d="M20 12v14M15 17h10" stroke="#fff7d6" strokeWidth="2" strokeLinecap="round" />
      </svg>
    );
  }

  // Guardián (Deatheater)
  if (classKey.includes('guardian')) {
    return (
      <svg viewBox="0 0 40 40" className="w-[86%] h-[86%]">
        <path d="M7 8l5-3 8 2 8-2 5 3v13c0 8-13 14-13 14S7 29 7 21V8z" fill="#231417" stroke={rim} strokeWidth="1.7" />
        <path d="M13 12l7-2 7 2v9c0 5-7 8.5-7 8.5S13 26 13 21v-9z" fill="#7f1d1d" stroke="#fca5a5" strokeWidth="1.1" />
        <circle cx="20" cy="19" r="3" fill="#f59e0b" />
      </svg>
    );
  }

  // Ranger (Elfo/Elfa)
  if (classKey.includes('ranger')) {
    return (
      <svg viewBox="0 0 40 40" className="w-[86%] h-[86%]">
        <circle cx="20" cy="20" r="15.5" fill="#10251c" stroke={rim} strokeWidth="1.5" />
        <path d="M12 28l15-17-2 8-8 8z" fill="#34d399" stroke="#ecfdf5" strokeWidth="1.1" strokeLinejoin="round" />
        <path d="M28 28L13 11l2 8 8 8z" fill="#a7f3d0" stroke="#065f46" strokeWidth="1" strokeLinejoin="round" />
        <circle cx="20" cy="24" r="2.2" fill="#facc15" />
      </svg>
    );
  }

  // Asesino (Vail)
  if (classKey.includes('asesino') || classKey.includes('assassin')) {
    return (
      <svg viewBox="0 0 40 40" className="w-[86%] h-[86%]">
        <circle cx="20" cy="20" r="15.5" fill="#190e20" stroke={rim} strokeWidth="1.5" />
        <path d="M11 29l17-18-3 9-8 7z" fill="#c084fc" stroke="#f5d0fe" strokeWidth="1" strokeLinejoin="round" />
        <path d="M29 29L12 11l3 9 8 7z" fill="#e11d48" stroke="#ffe4e6" strokeWidth="1" strokeLinejoin="round" />
        <path d="M16 10a5 5 0 0 0 8 0" fill="none" stroke="#facc15" strokeWidth="1.4" />
      </svg>
    );
  }

  // Arquero / Cazador
  if (classKey.includes('arquero') || classKey.includes('archer') || classKey.includes('cazador') || classKey.includes('hunter')) {
    const bowAccent = isFury ? '#fb7185' : '#4ade80';
    return (
      <svg viewBox="0 0 40 40" className="w-[86%] h-[86%]">
        <circle cx="20" cy="20" r="15.5" fill={bg} stroke={rim} strokeWidth="1.5" />
        <path d="M13 8c8 4 11 8.5 11 12s-3 8-11 12" fill="none" stroke="#e0b85c" strokeWidth="2.3" strokeLinecap="round" />
        <line x1="13" y1="8" x2="13" y2="32" stroke="#cbd5e1" strokeWidth="1.1" />
        <path d="M9 20h21m-4-3.5L30.5 20 26 23.5" fill="none" stroke={bowAccent} strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }

  // Curandero (Humano)
  if (classKey.includes('curandero') || classKey.includes('priest')) {
    return (
      <svg viewBox="0 0 40 40" className="w-[86%] h-[86%]">
        <circle cx="20" cy="20" r="15.5" fill="#172133" stroke="#f6d57a" strokeWidth="1.5" />
        <path d="M8 18c3-4 6-4 8-1M32 18c-3-4-6-4-8-1" fill="none" stroke="#fde68a" strokeWidth="1.7" strokeLinecap="round" />
        <rect x="18" y="9" width="4" height="22" rx="1" fill="#38bdf8" stroke="#fffbeb" strokeWidth="0.9" />
        <rect x="11" y="16" width="18" height="4" rx="1" fill="#38bdf8" stroke="#fffbeb" strokeWidth="0.9" />
      </svg>
    );
  }

  // Oráculo (Vail)
  return (
    <svg viewBox="0 0 40 40" className="w-[86%] h-[86%]">
      <circle cx="20" cy="20" r="15.5" fill="#1d1129" stroke={rim} strokeWidth="1.5" />
      <path d="M23 9a10 10 0 1 0 0 22 7.5 7.5 0 1 1 0-22z" fill="#c084fc" stroke="#f3e8ff" strokeWidth="1.1" />
      <circle cx="25" cy="20" r="3.4" fill="#38bdf8" stroke="#fff" strokeWidth="1" />
    </svg>
  );
};

export const PlayerHudFrame: React.FC<PlayerHudFrameProps> = ({
  player,
  prefix,
  onClickPortrait,
}) => {
  const { lang, t } = useI18n();
  const hpPct = Math.max(0, Math.min(100, (player.hp / player.maxHp) * 100));
  const mpPct = Math.max(0, Math.min(100, (player.mp / player.maxMp) * 100));
  const spPct = Math.max(0, Math.min(100, (player.sp / player.maxSp) * 100));

  const classKey = normalizeClassKey(player.className);
  const { raceLabel, isFury } = resolveRaceAndFaction(prefix, classKey);
  const locClass = translateClassName(player.className, lang);
  const locRace = translateRaceLabel(raceLabel, lang);

  return (
    <button
      type="button"
      onClick={onClickPortrait}
      title={t('hud.playerFrameTitle', {
        name: player.name,
        level: player.level,
        className: locClass,
        raceLabel: locRace,
      })}
      className="pointer-events-auto flex items-center gap-1.5 rounded bg-[#14110d]/90 border border-[#7c6335] px-1.5 py-1 shadow-lg hover:border-[#cfa754] transition-colors text-left shrink-0"
    >
      {/* Class & Race Insignia */}
      <div
        className={`relative w-9 h-9 min-[420px]:w-10 min-[420px]:h-10 lg:w-12 lg:h-12 shrink-0 rounded border flex items-center justify-center overflow-hidden ${
          isFury
            ? 'border-[#b9443e] bg-gradient-to-b from-[#2b1416] to-[#130a0b]'
            : 'border-[#c49a45] bg-gradient-to-b from-[#2c2418] to-[#14100b]'
        }`}
      >
        <ClassInsigniaSvg classKey={classKey} isFury={isFury} />
        <img
          src={isFury ? '/shaiya/faction_furia.png' : '/shaiya/faction_luz.png'}
          alt={isFury ? 'Furia' : 'Luz'}
          className="absolute top-0 left-0 w-3.5 h-3.5 lg:w-4 lg:h-4 object-contain drop-shadow"
        />
        <span className="absolute bottom-0 right-0 px-0.5 text-[7.5px] lg:text-[8.5px] font-shaiya-num bg-black/85 text-[#f3cd6d] border-tl border-[#7c6335] leading-tight">
          {locClass.slice(0, 3)}
        </span>
      </div>

      {/* Name + Level + HP/MP/SP Bars */}
      <div className="w-[106px] min-[420px]:w-28 md:w-36 lg:w-44 space-y-[2px] lg:space-y-[3px]">
        <div className="flex items-center justify-between gap-1 text-[10px] lg:text-[11px] leading-none px-0.5">
          {(() => {
            const rankInfo = getPvpRankInfo(player.kill, player.death);
            return (
              <div
                className="flex items-center gap-1 shrink-0"
                title={`Rango PvP: ${rankInfo.title} (K:${player.kill} D:${player.death})`}
              >
                {rankInfo.badgeUrl && (
                  <img
                    src={rankInfo.badgeUrl}
                    alt={rankInfo.title}
                    className="h-3 lg:h-3.5 w-auto object-contain drop-shadow"
                  />
                )}
                <span className="text-[#f3cf72] font-semibold">{rankInfo.title}</span>
              </div>
            );
          })()}
          <span className="text-[#f7f2e6] font-semibold truncate max-w-[68px] lg:max-w-[92px]">
            {player.name}
          </span>
        </div>

        {/* HP Bar */}
        <div className="relative h-[10px] lg:h-[12px] bg-[#1a0b0b] border border-[#5e4b2b] rounded-[2px] overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-[#8f1d1d] via-[#cf2e2e] to-[#eb4b4b] transition-[width] duration-150"
            style={{ width: `${hpPct}%` }}
          />
          <span className="absolute inset-0 flex items-center justify-center text-[8.5px] lg:text-[9.5px] font-shaiya-num text-white drop-shadow-[0_1px_1px_rgba(0,0,0,0.95)]">
            {player.hp}/{player.maxHp}
          </span>
        </div>

        {/* MP Bar */}
        <div className="relative h-[10px] lg:h-[12px] bg-[#091220] border border-[#5e4b2b] rounded-[2px] overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-[#14478c] via-[#1f6fd4] to-[#3a90f5] transition-[width] duration-150"
            style={{ width: `${mpPct}%` }}
          />
          <span className="absolute inset-0 flex items-center justify-center text-[8.5px] lg:text-[9.5px] font-shaiya-num text-white drop-shadow-[0_1px_1px_rgba(0,0,0,0.95)]">
            {player.mp}/{player.maxMp}
          </span>
        </div>

        {/* SP Bar */}
        <div className="relative h-[10px] lg:h-[12px] bg-[#1c1607] border border-[#5e4b2b] rounded-[2px] overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-[#9c7211] via-[#d9a621] to-[#f4ca49] transition-[width] duration-150"
            style={{ width: `${spPct}%` }}
          />
          <span className="absolute inset-0 flex items-center justify-center text-[8.5px] lg:text-[9.5px] font-shaiya-num text-white drop-shadow-[0_1px_1px_rgba(0,0,0,0.95)]">
            {player.sp}/{player.maxSp}
          </span>
        </div>
      </div>
    </button>
  );
};
