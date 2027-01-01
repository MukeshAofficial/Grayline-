import React from 'react';
import { DIFFICULTY_CONFIGS, DifficultyId, MAP_CONFIGS, MISSION_CONFIGS, MapId, MissionId } from '../game/types';

interface TitleMenuProps {
  mapId: MapId;
  missionId: MissionId;
  difficulty: DifficultyId;
  onStart: () => void;
  onOpenMissions: () => void;
  onOpenSettings: () => void;
}

export const TitleMenu: React.FC<TitleMenuProps> = ({
  mapId,
  missionId,
  difficulty,
  onStart,
  onOpenMissions,
  onOpenSettings,
}) => {
  const map = MAP_CONFIGS.find((m) => m.id === mapId) ?? MAP_CONFIGS[0];
  const mission = MISSION_CONFIGS.find((m) => m.id === missionId) ?? MISSION_CONFIGS[0];
  const diff = DIFFICULTY_CONFIGS[difficulty];

  return (
    <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between">
      {/* Subtle left-side scrim so title sits cleanly over calm negative space */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'linear-gradient(95deg, rgba(12,15,18,0.82) 0%, rgba(12,15,18,0.48) 38%, rgba(12,15,18,0.08) 72%, rgba(12,15,18,0.22) 100%)',
        }}
      />

      {/* Top empty spacer for balanced vertical rhythm */}
      <div className="h-10" />

      {/* Asymmetric left-third title lockup & primary action */}
      <div className="relative z-10 px-10 md:px-16 max-w-xl pointer-events-auto">
        {/* Bespoke inline SVG tactical crosshair emblem + wordmark */}
        <svg
          viewBox="0 0 380 86"
          className="w-[300px] sm:w-[360px] h-auto mb-3 overflow-visible"
          aria-label="Grayline"
          role="img"
        >
          {/* Minimalist optic reticle crest */}
          <g stroke="#d99b38" strokeWidth="1.6" fill="none">
            <circle cx="32" cy="43" r="24" strokeOpacity="0.92" />
            <circle cx="32" cy="43" r="14" strokeOpacity="0.45" strokeDasharray="3 4" />
            <line x1="2" y1="43" x2="21" y2="43" />
            <line x1="43" y1="43" x2="62" y2="43" />
            <line x1="32" y1="13" x2="32" y2="32" />
            <line x1="32" y1="54" x2="32" y2="73" />
            <circle cx="32" cy="43" r="2.2" fill="#d99b38" stroke="none" />
          </g>
          {/* Crisp military display wordmark */}
          <text
            x="76"
            y="60"
            fill="#ece8df"
            fontFamily="Barlow Condensed, sans-serif"
            fontWeight="700"
            fontSize="60"
            letterSpacing="6"
          >
            GRAYLINE
          </text>
          <line x1="78" y1="71" x2="318" y2="71" stroke="#ece8df" strokeOpacity="0.28" strokeWidth="1" />
        </svg>

        {/* Quiet unboxed current operation line */}
        <p className="text-sm text-[#cfc9bc] tracking-wide mb-7 hud-text-shadow">
          <span>{map.name}</span>
          <span className="mx-2 text-[#8f897e]" aria-hidden="true">·</span>
          <span>{mission.name}</span>
          <span className="mx-2 text-[#8f897e]" aria-hidden="true">·</span>
          <span>{diff.name}</span>
        </p>

        {/* Primary CTA + 2 clean secondary actions (<= 3 menu actions) */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <button
            type="button"
            data-start="true"
            onClick={onStart}
            className="px-8 py-3.5 bg-[#d99b38] hover:bg-[#e4a947] active:bg-[#c88d2f] text-[#111417] font-display font-semibold text-xl tracking-[0.14em] uppercase transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ece8df]"
          >
            Deploy
          </button>

          <button
            type="button"
            onClick={onOpenMissions}
            className="px-6 py-3.5 bg-[rgba(18,22,26,0.82)] hover:bg-[rgba(32,38,44,0.92)] text-[#ece8df] border border-[rgba(236,232,223,0.22)] font-medium text-sm tracking-wide transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#d99b38]"
          >
            Missions
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            className="px-6 py-3.5 bg-[rgba(18,22,26,0.82)] hover:bg-[rgba(32,38,44,0.92)] text-[#ece8df] border border-[rgba(236,232,223,0.22)] font-medium text-sm tracking-wide transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#d99b38]"
          >
            Settings
          </button>
        </div>
      </div>

      {/* Single flat borderless control-hint line in bottom safe margin */}
      <div
        className="relative z-10 px-10 md:px-16 pb-7 pt-8"
        style={{
          background:
            'linear-gradient(180deg, rgba(12,15,18,0) 0%, rgba(12,15,18,0.68) 100%)',
        }}
      >
        <p className="text-xs text-[#e0dacd] font-mono-hud tracking-wide hud-text-shadow">
          WASD Move · LMB Fire · RMB/F Scope · V Zoom · Shift Sprint/Breath · C Crouch/Slide · Z Prone · Q/E Lean · G Grenade · Esc Pause
        </p>
      </div>
    </div>
  );
};
