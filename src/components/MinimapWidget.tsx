import React, { useState } from 'react';
import { translateMapName } from '../i18n/gameEntities';
import { useI18n } from '../i18n/I18nContext';
import { MinimapMarker } from '../types/shaiya';

interface MinimapWidgetProps {
  playerPos: { x: number; z: number; yaw: number };
  markers: MinimapMarker[];
  minimapUrl?: string;
  hHalf?: number;
  mapName?: string;
  onExpandMap?: () => void;
}

export const MinimapWidget: React.FC<MinimapWidgetProps> = ({
  playerPos,
  markers,
  minimapUrl,
  hHalf = 1024,
  mapName = 'Erina (Bosque Ráfaga)',
  onExpandMap,
}) => {
  const { lang, t } = useI18n();
  const [zoom, setZoom] = useState(1.25);
  const localizedMapName = translateMapName(mapName, lang);

  const scale = 1.45 * zoom;
  const clampCoord = (v: number) => Math.max(-44, Math.min(44, v));

  // Real terrain image mapping: full 2*hHalf world mapped onto 100%x100% image.
  // In SVG viewBox [-50..50], 1 unit = 1/scale meters in world space.
  // World full size in viewBox units = (2 * hHalf) * scale.
  const worldSpanPx = 2 * hHalf * scale;
  const imgX = -((playerPos.x + hHalf) / (2 * hHalf)) * worldSpanPx;
  const imgY = -(((playerPos.z + hHalf) / (2 * hHalf)) * worldSpanPx);

  return (
    <div className="pointer-events-auto flex flex-col items-center">
      <div
        onClick={() => onExpandMap?.()}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onExpandMap?.();
          }
        }}
        title={t('minimap.worldMapTitle')}
        className="relative w-[72px] h-[72px] min-[420px]:w-20 min-[420px]:h-20 lg:w-28 lg:h-28 rounded-full border-2 border-[#a8833e] hover:border-[#f4c553] bg-[#24321d] shadow-[0_6px_18px_rgba(0,0,0,0.7)] overflow-hidden cursor-pointer transition-colors"
      >
        <svg viewBox="-50 -50 100 100" className="w-full h-full">
          <defs>
            <radialGradient id="shaiyaMapBg" cx="50%" cy="50%" r="55%">
              <stop offset="0%" stopColor="#6a5e42" />
              <stop offset="65%" stopColor="#4c4a2e" />
              <stop offset="100%" stopColor="#2c331f" />
            </radialGradient>
            <clipPath id="minimapCircleClip">
              <circle cx="0" cy="0" r="50" />
            </clipPath>
          </defs>

          <circle cx="0" cy="0" r="50" fill="url(#shaiyaMapBg)" />

          {minimapUrl ? (
            <g clipPath="url(#minimapCircleClip)">
              <image
                href={minimapUrl}
                x={imgX}
                y={imgY}
                width={worldSpanPx}
                height={worldSpanPx}
                preserveAspectRatio="none"
              />
            </g>
          ) : (
            <path
              d="M 8 -50 Q -12 -10 5 50"
              fill="none"
              stroke="#9a825b"
              strokeWidth="7"
              strokeOpacity="0.65"
            />
          )}

          {/* World Markers (mobs red, NPCs cyan, portals purple, party green, ally blue, enemy crimson) */}
          {markers.map((m) => {
            const dx = clampCoord((m.x - playerPos.x) * scale);
            const dz = clampCoord((m.z - playerPos.z) * scale);
            const fill =
              m.kind === 'party'
                ? '#4ade80'
                : m.kind === 'ally'
                  ? '#60a5fa'
                  : m.kind === 'enemy'
                    ? '#f43f5e'
                    : m.kind === 'npc'
                      ? '#38bdf8'
                      : m.kind === 'portal'
                        ? '#c084fc'
                        : '#ef4444';
            const stroke = m.kind === 'enemy' ? '#fef08a' : m.kind === 'ally' ? '#082f49' : '#0f0a06';
            const radius =
              m.kind === 'portal' || m.kind === 'party' || m.kind === 'enemy'
                ? 2.9
                : m.kind === 'ally'
                  ? 2.6
                  : m.kind === 'npc'
                    ? 2.3
                    : 2.0;
            return (
              <circle
                key={`${m.kind}-${m.id}`}
                cx={dx}
                cy={dz}
                r={radius}
                fill={fill}
                stroke={stroke}
                strokeWidth={m.kind === 'enemy' ? '0.9' : '0.6'}
              />
            );
          })}

          {/* Player Glow + Directional Arrow */}
          <circle cx="0" cy="0" r="7.5" fill="rgba(250,204,21,0.22)" />
          <g transform={`rotate(${180 - (playerPos.yaw * 180) / Math.PI})`}>
            <polygon points="0,-6 4.2,4.5 0,2.2 -4.2,4.5" fill="#ffe17d" stroke="#241808" strokeWidth="0.9" />
          </g>
        </svg>

        {/* Compass North */}
        <span className="pointer-events-none absolute top-0.5 left-1/2 -translate-x-1/2 text-[8.5px] lg:text-[10px] font-shaiya-title font-bold text-[#ffdf7c] drop-shadow-[0_1px_2px_#000]">
          N
        </span>

        {/* Zone name tag */}
        <span className="pointer-events-none hidden lg:block absolute bottom-1.5 left-1/2 -translate-x-1/2 text-[8.5px] font-medium text-[#f8ecd0] bg-black/65 px-1.5 rounded whitespace-nowrap max-w-[96px] truncate">
          {localizedMapName}
        </span>

        {/* Expand Map button */}
        {onExpandMap && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onExpandMap();
            }}
            className="absolute left-0.5 top-3.5 lg:top-5 w-4 h-4 lg:w-5 lg:h-5 rounded-full bg-[#2b2217]/95 border border-[#a8833e] text-[9px] lg:text-[10px] leading-none text-[#ffe17d] flex items-center justify-center"
            title={t('minimap.worldMapTitle')}
          >
            ⛶
          </button>
        )}

        {/* Zoom + / - */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setZoom((z) => Math.min(2.4, z + 0.3));
          }}
          className="absolute right-0.5 top-3.5 lg:top-5 w-4 h-4 lg:w-5 lg:h-5 rounded-full bg-[#2b2217] border border-[#8e6f38] text-[10px] lg:text-[11px] leading-none text-[#f4d786] flex items-center justify-center"
          title="+"
        >
          +
        </button>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setZoom((z) => Math.max(0.55, z - 0.3));
          }}
          className="absolute right-0.5 bottom-3.5 lg:bottom-5 w-4 h-4 lg:w-5 lg:h-5 rounded-full bg-[#2b2217] border border-[#8e6f38] text-[10px] lg:text-[11px] leading-none text-[#f4d786] flex items-center justify-center"
          title="-"
        >
          –
        </button>
      </div>

      <button
        type="button"
        onClick={() => onExpandMap?.()}
        className="mt-0.5 text-[9px] lg:text-[10px] font-shaiya-num text-[#ede1c3] hover:text-[#ffe17d] bg-black/55 px-1.5 rounded leading-tight"
        title={t('minimap.worldMapTitle')}
      >
        {Math.round(playerPos.x + hHalf)}, {Math.round(playerPos.z + hHalf)} ⛶
      </button>
    </div>
  );
};
