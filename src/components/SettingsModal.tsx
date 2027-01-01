import React from 'react';
import { X } from 'lucide-react';
import { GameSettings, GraphicsQuality } from '../game/types';

interface SettingsModalProps {
  open: boolean;
  settings: GameSettings;
  onChange: (next: GameSettings) => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  settings,
  onChange,
  onClose,
}) => {
  if (!open) return null;

  const update = <K extends keyof GameSettings>(key: K, value: GameSettings[K]) => {
    onChange({ ...settings, [key]: value });
  };

  const qualities: GraphicsQuality[] = ['low', 'medium', 'high'];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[rgba(10,12,15,0.84)] pointer-events-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Settings"
    >
      <div className="w-full max-w-lg bg-[#15191d] border border-[rgba(236,232,223,0.18)] text-[#ece8df]">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[rgba(236,232,223,0.12)]">
          <h2 className="font-display font-semibold text-2xl tracking-wider uppercase">
            Settings
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Settings"
            className="p-2 text-[#a8a296] hover:text-[#ece8df] cursor-pointer transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {/* Mouse Sensitivity */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label htmlFor="set-sens" className="text-sm text-[#dcd6c9]">
                Mouse Sensitivity
              </label>
              <span className="text-xs font-mono-hud text-[#d99b38]">
                {settings.sensitivity.toFixed(2)}
              </span>
            </div>
            <input
              id="set-sens"
              type="range"
              min={0.3}
              max={2.4}
              step={0.05}
              value={settings.sensitivity}
              onChange={(e) => update('sensitivity', parseFloat(e.target.value))}
              className="w-full tactical-slider"
            />
          </div>

          {/* Scope Sensitivity */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label htmlFor="set-ads" className="text-sm text-[#dcd6c9]">
                Scope Sensitivity
              </label>
              <span className="text-xs font-mono-hud text-[#d99b38]">
                {settings.adsSensitivity.toFixed(2)}
              </span>
            </div>
            <input
              id="set-ads"
              type="range"
              min={0.2}
              max={1.4}
              step={0.05}
              value={settings.adsSensitivity}
              onChange={(e) => update('adsSensitivity', parseFloat(e.target.value))}
              className="w-full tactical-slider"
            />
          </div>

          {/* Master Volume */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label htmlFor="set-vol" className="text-sm text-[#dcd6c9]">
                Audio Volume
              </label>
              <span className="text-xs font-mono-hud text-[#d99b38]">
                {settings.muted ? 'Muted' : `${Math.round(settings.volume * 100)}%`}
              </span>
            </div>
            <input
              id="set-vol"
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={settings.volume}
              onChange={(e) => update('volume', parseFloat(e.target.value))}
              className="w-full tactical-slider"
            />
          </div>

          {/* Graphics Quality */}
          <div>
            <div className="text-sm text-[#dcd6c9] mb-2">Graphics Quality</div>
            <div className="grid grid-cols-3 gap-2">
              {qualities.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => update('graphics', q)}
                  className={`py-2 text-xs font-medium uppercase tracking-wider border cursor-pointer transition-colors ${
                    settings.graphics === q
                      ? 'bg-[#d99b38] text-[#111417] border-[#d99b38]'
                      : 'bg-[#1a1f24] text-[#cbc5b8] border-[rgba(236,232,223,0.14)] hover:border-[rgba(236,232,223,0.3)]'
                  }`}
                >
                  {q}
                </button>
              ))}
            </div>
          </div>

          {/* Toggles */}
          <div className="space-y-3 pt-1">
            <label className="flex items-center justify-between cursor-pointer text-sm text-[#dcd6c9]">
              <span>Long-Range Bullet Camera</span>
              <input
                type="checkbox"
                checked={settings.bulletCam}
                onChange={(e) => update('bulletCam', e.target.checked)}
                className="w-4 h-4 accent-[#d99b38] cursor-pointer"
              />
            </label>
            <label className="flex items-center justify-between cursor-pointer text-sm text-[#dcd6c9]">
              <span>Invert Vertical Look</span>
              <input
                type="checkbox"
                checked={settings.invertY}
                onChange={(e) => update('invertY', e.target.checked)}
                className="w-4 h-4 accent-[#d99b38] cursor-pointer"
              />
            </label>
            <label className="flex items-center justify-between cursor-pointer text-sm text-[#dcd6c9]">
              <span>Mute All Audio</span>
              <input
                type="checkbox"
                checked={settings.muted}
                onChange={(e) => update('muted', e.target.checked)}
                className="w-4 h-4 accent-[#d99b38] cursor-pointer"
              />
            </label>
          </div>
        </div>

        <div className="flex justify-end px-6 py-4 border-t border-[rgba(236,232,223,0.12)]">
          <button
            type="button"
            onClick={onClose}
            className="px-6 py-2 bg-[#d99b38] hover:bg-[#e4a947] text-[#111417] font-display font-semibold text-base tracking-wider uppercase cursor-pointer transition-colors"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
