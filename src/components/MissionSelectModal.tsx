import React from 'react';
import { X } from 'lucide-react';
import {
  DIFFICULTY_CONFIGS,
  DifficultyId,
  MAP_CONFIGS,
  MISSION_CONFIGS,
  MapId,
  MissionId,
} from '../game/types';

interface MissionSelectModalProps {
  open: boolean;
  mapId: MapId;
  missionId: MissionId;
  difficulty: DifficultyId;
  onChangeMap: (id: MapId) => void;
  onChangeMission: (id: MissionId) => void;
  onChangeDifficulty: (id: DifficultyId) => void;
  onClose: () => void;
  onDeploy: () => void;
}

export const MissionSelectModal: React.FC<MissionSelectModalProps> = ({
  open,
  mapId,
  missionId,
  difficulty,
  onChangeMap,
  onChangeMission,
  onChangeDifficulty,
  onClose,
  onDeploy,
}) => {
  if (!open) return null;

  const difficulties: DifficultyId[] = ['recruit', 'marksman', 'veteran'];

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-[rgba(10,12,15,0.82)] pointer-events-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Mission Selection"
    >
      <div className="w-full max-w-4xl max-h-[90vh] overflow-y-auto bg-[#15191d] border border-[rgba(236,232,223,0.18)] text-[#ece8df]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[rgba(236,232,223,0.12)]">
          <h2 className="font-display font-semibold text-2xl tracking-wider uppercase">
            Mission Select
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Mission Select"
            className="p-2 text-[#a8a296] hover:text-[#ece8df] cursor-pointer transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-6">
          {/* Maps */}
          <section>
            <h3 className="text-xs font-mono-hud text-[#a8a296] uppercase tracking-widest mb-3">
              Environment
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {MAP_CONFIGS.map((m) => {
                const active = m.id === mapId;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onChangeMap(m.id)}
                    className={`text-left p-4 border transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#20262b] border-[#d99b38]'
                        : 'bg-[#1a1f24] border-[rgba(236,232,223,0.1)] hover:border-[rgba(236,232,223,0.3)]'
                    }`}
                  >
                    <div className="flex items-baseline justify-between gap-2 mb-1">
                      <span className="font-display font-semibold text-lg tracking-wide text-[#ece8df]">
                        {m.name}
                      </span>
                      <span className="text-xs font-mono-hud text-[#d99b38] tabular-nums">
                        {m.windBaseSpeed.toFixed(1)} m/s
                      </span>
                    </div>
                    <p className="text-xs text-[#a8a296] mb-2">
                      {m.timeOfDay} · {m.weatherLabel}
                    </p>
                    <p className="text-xs text-[#cbc5b8] leading-relaxed">{m.description}</p>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Missions */}
          <section>
            <h3 className="text-xs font-mono-hud text-[#a8a296] uppercase tracking-widest mb-3">
              Operation Type
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {MISSION_CONFIGS.map((mis) => {
                const active = mis.id === missionId;
                return (
                  <button
                    key={mis.id}
                    type="button"
                    onClick={() => onChangeMission(mis.id)}
                    className={`text-left p-4 border transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#20262b] border-[#d99b38]'
                        : 'bg-[#1a1f24] border-[rgba(236,232,223,0.1)] hover:border-[rgba(236,232,223,0.3)]'
                    }`}
                  >
                    <div className="font-display font-semibold text-lg tracking-wide text-[#ece8df] mb-1">
                      {mis.name}
                    </div>
                    <p className="text-xs text-[#cbc5b8] leading-relaxed">{mis.summary}</p>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Difficulty */}
          <section>
            <h3 className="text-xs font-mono-hud text-[#a8a296] uppercase tracking-widest mb-3">
              Difficulty
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {difficulties.map((id) => {
                const d = DIFFICULTY_CONFIGS[id];
                const active = id === difficulty;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onChangeDifficulty(id)}
                    className={`text-left p-3.5 border transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#20262b] border-[#d99b38]'
                        : 'bg-[#1a1f24] border-[rgba(236,232,223,0.1)] hover:border-[rgba(236,232,223,0.3)]'
                    }`}
                  >
                    <div className="flex items-baseline justify-between mb-1">
                      <span className="font-display font-semibold text-base tracking-wide">
                        {d.name}
                      </span>
                      <span className="text-xs font-mono-hud text-[#a8a296] tabular-nums">
                        {d.scoreMultiplier.toFixed(1)}x Score
                      </span>
                    </div>
                    <p className="text-xs text-[#b8b2a5]">{d.summary}</p>
                  </button>
                );
              })}
            </div>
          </section>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-[rgba(236,232,223,0.12)]">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 text-sm text-[#cbc5b8] hover:text-[#ece8df] border border-[rgba(236,232,223,0.18)] cursor-pointer transition-colors"
          >
            Back
          </button>
          <button
            type="button"
            onClick={onDeploy}
            className="px-7 py-2.5 bg-[#d99b38] hover:bg-[#e4a947] text-[#111417] font-display font-semibold text-lg tracking-wider uppercase cursor-pointer transition-colors"
          >
            Deploy
          </button>
        </div>
      </div>
    </div>
  );
};
