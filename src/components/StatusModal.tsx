import React from 'react';
import { EndStatsSnapshot, GamePhase } from '../game/types';

interface StatusModalProps {
  phase: GamePhase;
  endStats: EndStatsSnapshot | null;
  onResume: () => void;
  onRestart: () => void;
  onOpenSettings: () => void;
  onTitle: () => void;
}

function formatTime(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${rem.toString().padStart(2, '0')}`;
}

export const StatusModal: React.FC<StatusModalProps> = ({
  phase,
  endStats,
  onResume,
  onRestart,
  onOpenSettings,
  onTitle,
}) => {
  if (phase === 'paused') {
    return (
      <div
        className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-[rgba(10,12,15,0.72)] pointer-events-auto"
        role="dialog"
        aria-modal="true"
        aria-label="Game Paused"
      >
        <div className="w-full max-w-sm bg-[#15191d] border border-[rgba(236,232,223,0.18)] p-7 text-[#ece8df]">
          <h2 className="font-display font-bold text-4xl tracking-[0.12em] uppercase text-center mb-6">
            Paused
          </h2>
          <div className="flex flex-col gap-2.5">
            <button
              type="button"
              onClick={onResume}
              className="w-full py-3 bg-[#d99b38] hover:bg-[#e4a947] text-[#111417] font-display font-semibold text-lg tracking-wider uppercase cursor-pointer transition-colors"
            >
              Resume
            </button>
            <button
              type="button"
              onClick={onRestart}
              className="w-full py-2.5 bg-[#1e2429] hover:bg-[#272f35] border border-[rgba(236,232,223,0.16)] text-[#ece8df] text-sm font-medium cursor-pointer transition-colors"
            >
              Restart Mission
            </button>
            <button
              type="button"
              onClick={onOpenSettings}
              className="w-full py-2.5 bg-[#1e2429] hover:bg-[#272f35] border border-[rgba(236,232,223,0.16)] text-[#ece8df] text-sm font-medium cursor-pointer transition-colors"
            >
              Settings
            </button>
            <button
              type="button"
              onClick={onTitle}
              className="w-full py-2.5 text-[#a8a296] hover:text-[#ece8df] text-sm font-medium cursor-pointer transition-colors"
            >
              Main Menu
            </button>
          </div>
        </div>
      </div>
    );
  }

  if ((phase === 'victory' || phase === 'defeat') && endStats) {
    return (
      <div
        className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-[rgba(10,12,15,0.78)] pointer-events-auto"
        role="dialog"
        aria-modal="true"
        aria-label={endStats.title}
      >
        <div className="w-full max-w-md bg-[#15191d] border border-[rgba(236,232,223,0.2)] p-7 text-[#ece8df]">
          <div className="text-center mb-6">
            <h2
              className={`font-display font-bold text-4xl tracking-[0.1em] uppercase mb-1 ${
                endStats.victory ? 'text-[#d99b38]' : 'text-[#d65b4f]'
              }`}
            >
              {endStats.title}
            </h2>
            <p className="text-sm text-[#b8b2a5]">{endStats.reason}</p>
          </div>

          <div className="grid grid-cols-3 gap-3 mb-6 py-4 border-y border-[rgba(236,232,223,0.12)]">
            <div className="text-center">
              <div className="font-display font-bold text-2xl tabular-nums">
                {endStats.score}
              </div>
              <div className="text-[11px] font-mono-hud text-[#9a9488] uppercase">
                Score · Best {endStats.bestScore}
              </div>
            </div>
            <div className="text-center">
              <div className="font-display font-bold text-2xl tabular-nums">
                {endStats.kills} / {endStats.headshots}
              </div>
              <div className="text-[11px] font-mono-hud text-[#9a9488] uppercase">
                Kills · Heads
              </div>
            </div>
            <div className="text-center">
              <div className="font-display font-bold text-2xl tabular-nums">
                {formatTime(endStats.elapsedSec)}
              </div>
              <div className="text-[11px] font-mono-hud text-[#9a9488] uppercase">
                {endStats.accuracy}% Acc · {endStats.longestShot}m
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-2.5">
            <button
              type="button"
              data-start="true"
              onClick={onRestart}
              className="w-full py-3 bg-[#d99b38] hover:bg-[#e4a947] text-[#111417] font-display font-semibold text-lg tracking-wider uppercase cursor-pointer transition-colors"
            >
              {endStats.victory ? 'Play Again' : 'Try Again'}
            </button>
            <button
              type="button"
              onClick={onTitle}
              className="w-full py-2.5 bg-[#1e2429] hover:bg-[#272f35] border border-[rgba(236,232,223,0.16)] text-[#ece8df] text-sm font-medium cursor-pointer transition-colors"
            >
              Main Menu
            </button>
          </div>
        </div>
      </div>
    );
  }

  return null;
};
