import React from 'react';
import { Volume2, VolumeX, Pause, RotateCcw } from 'lucide-react';
import { HudSnapshot, WEAPON_ORDER, WEAPON_SPECS, WeaponId } from '../game/types';

interface HudOverlayProps {
  hud: HudSnapshot;
  muted: boolean;
  onToggleMute: () => void;
  onPause: () => void;
  onRestart: () => void;
  onSelectWeapon: (id: WeaponId) => void;
}

function normalizeBearingDiff(targetDeg: number, currentDeg: number): number {
  let d = (targetDeg - currentDeg) % 360;
  if (d > 180) d -= 360;
  if (d < -180) d += 360;
  return d;
}

export const HudOverlay: React.FC<HudOverlayProps> = ({
  hud,
  muted,
  onToggleMute,
  onPause,
  onRestart,
  onSelectWeapon,
}) => {
  const playerHeadingDeg = ((-hud.playerYaw * 180) / Math.PI + 360) % 360;
  const spec = WEAPON_SPECS[hud.weaponId];
  const curAmmo = hud.ammo[hud.weaponId];
  const showSniperScope = hud.scoped && hud.weaponId === 'sniper' && hud.adsAlpha > 0.42;

  // Minimap coordinate transform (centered on player, rotated so up = player facing)
  const mapRadiusPx = 56;
  const mapScale = 0.92; // px per world meter
  const rotRad = hud.playerYaw;
  const cosR = Math.cos(rotRad);
  const sinR = Math.sin(rotRad);
  const toMap = (wx: number, wz: number) => {
    const dx = wx - hud.playerX;
    const dz = wz - hud.playerZ;
    const rx = dx * cosR - dz * sinR;
    const rz = dx * sinR + dz * cosR;
    return {
      x: rx * mapScale,
      y: rz * mapScale,
    };
  };

  // Compass ticks
  const compassTicks: Array<{ deg: number; label: string }> = [
    { deg: 0, label: 'N' },
    { deg: 45, label: 'NE' },
    { deg: 90, label: 'E' },
    { deg: 135, label: 'SE' },
    { deg: 180, label: 'S' },
    { deg: 225, label: 'SW' },
    { deg: 270, label: 'W' },
    { deg: 315, label: 'NW' },
  ];

  const objDiff =
    hud.objectiveBearingDeg !== null
      ? normalizeBearingDiff(hud.objectiveBearingDeg, playerHeadingDeg)
      : null;

  const windDirArrow = hud.windRelativeCross >= 0 ? '→' : '←';
  const healthPct = Math.max(0, Math.min(100, (hud.health / hud.maxHealth) * 100));

  return (
    <div className="fixed inset-0 z-10 pointer-events-none overflow-hidden">
      {/* Low-HP & Hit Damage Edge Vignette */}
      {(hud.damageFlash > 0.02 || hud.health < 35) && (
        <div
          className="absolute inset-0 pointer-events-none transition-opacity duration-100"
          style={{
            background:
              'radial-gradient(circle, rgba(160,32,28,0) 48%, rgba(155,28,24,0.68) 100%)',
            opacity: Math.max(hud.damageFlash * 0.8, hud.health < 35 ? (35 - hud.health) / 55 : 0),
          }}
        />
      )}

      {/* Damage Direction Arc */}
      {hud.damageDirectionDeg !== null && (
        <div
          className="fixed left-1/2 top-1/2 w-40 h-40 -ml-20 -mt-20 pointer-events-none"
          style={{ transform: `rotate(${hud.damageDirectionDeg}deg)` }}
        >
          <div className="w-10 h-1.5 bg-[#d94d42] mx-auto mt-1 rounded-xs opacity-90" />
        </div>
      )}

      {/* Realistic Mil-Dot Sniper Scope Overlay */}
      {showSniperScope && (
        <div className="fixed inset-0 pointer-events-none flex items-center justify-center">
          {/* Outer black scope tube vignette */}
          <div
            className="absolute inset-0"
            style={{
              background:
                'radial-gradient(circle at center, rgba(0,0,0,0) 34vh, rgba(0,0,0,0.45) 36.5vh, rgba(5,7,9,0.98) 38.5vh, #040507 100%)',
            }}
          />
          <svg
            viewBox="-260 -260 520 520"
            className="relative w-[78vh] h-[78vh] max-w-[92vw] max-h-[92vh]"
            aria-hidden="true"
          >
            <circle cx="0" cy="0" r="244" fill="none" stroke="rgba(12,15,18,0.95)" strokeWidth="14" />
            <circle cx="0" cy="0" r="236" fill="none" stroke="rgba(236,232,223,0.18)" strokeWidth="1" />

            {/* Fine crosshairs */}
            <line x1="-236" y1="0" x2="-16" y2="0" stroke="rgba(12,15,18,0.92)" strokeWidth="1.3" />
            <line x1="16" y1="0" x2="236" y2="0" stroke="rgba(12,15,18,0.92)" strokeWidth="1.3" />
            <line x1="0" y1="-236" x2="0" y2="-16" stroke="rgba(12,15,18,0.92)" strokeWidth="1.3" />
            <line x1="0" y1="16" x2="0" y2="236" stroke="rgba(12,15,18,0.92)" strokeWidth="1.3" />

            {/* Center hairline & amber aiming dot */}
            <line x1="-16" y1="0" x2="16" y2="0" stroke="rgba(18,20,22,0.85)" strokeWidth="0.7" />
            <line x1="0" y1="-16" x2="0" y2="16" stroke="rgba(18,20,22,0.85)" strokeWidth="0.7" />
            <circle cx="0" cy="0" r="2.2" fill="#d99b38" />

            {/* Thick outer duplex stadia posts */}
            <line x1="-236" y1="0" x2="-115" y2="0" stroke="#08090b" strokeWidth="4.2" />
            <line x1="115" y1="0" x2="236" y2="0" stroke="#08090b" strokeWidth="4.2" />
            <line x1="0" y1="115" x2="0" y2="236" stroke="#08090b" strokeWidth="4.2" />

            {/* Mil-dots for bullet drop & wind holdover */}
            {[-90, -60, -30, 30, 60, 90].map((pos) => (
              <React.Fragment key={pos}>
                <circle cx={pos} cy="0" r="2.1" fill="#0b0d10" />
                <circle cx="0" cy={pos} r="2.1" fill="#0b0d10" />
              </React.Fragment>
            ))}

            {/* Rangefinder & Zoom subtle optic etchings with crisp dark stroke halos */}
            <text
              x="-160"
              y="-14"
              fill="#ece8df"
              fontSize="14"
              fontWeight="600"
              fontFamily="IBM Plex Mono, monospace"
              style={{ paintOrder: 'stroke', stroke: 'rgba(8,10,12,0.92)', strokeWidth: '4px' }}
            >
              {hud.zoomLevel}X
            </text>
            <text
              x="120"
              y="-14"
              fill="#e4a947"
              fontSize="14"
              fontWeight="600"
              fontFamily="IBM Plex Mono, monospace"
              textAnchor="start"
              style={{ paintOrder: 'stroke', stroke: 'rgba(8,10,12,0.92)', strokeWidth: '4px' }}
            >
              {hud.rangeMeters}m
            </text>
            <text
              x="118"
              y="26"
              fill="#ece8df"
              fontSize="12"
              fontWeight="500"
              fontFamily="IBM Plex Mono, monospace"
              textAnchor="start"
              style={{ paintOrder: 'stroke', stroke: 'rgba(8,10,12,0.92)', strokeWidth: '3.5px' }}
            >
              WIND {windDirArrow} {Math.abs(hud.windRelativeCross).toFixed(1)}
            </text>
          </svg>

          {/* Breath hold gauge directly beneath reticle center */}
          <div className="fixed bottom-[16%] left-1/2 -translate-x-1/2 flex flex-col items-center gap-1">
            <div className="w-36 h-1.5 bg-[rgba(14,17,20,0.82)] border border-[rgba(236,232,223,0.22)]">
              <div
                className="h-full transition-all duration-75"
                style={{
                  width: `${hud.breath}%`,
                  backgroundColor: hud.holdingBreath ? '#d99b38' : '#ece8df',
                }}
              />
            </div>
            <span className="text-[10px] font-mono-hud text-[#dcd6c9] tracking-widest uppercase hud-text-shadow">
              {hud.holdingBreath ? 'Breath Held' : 'Hold Shift to Steady'}
            </span>
          </div>
        </div>
      )}

      {/* Bullet Camera Slow-Motion Letterbox */}
      {hud.bulletCamActive && (
        <>
          <div className="fixed top-0 left-0 right-0 h-14 bg-[#07090b] pointer-events-none" />
          <div className="fixed bottom-0 left-0 right-0 h-16 bg-[#07090b] pointer-events-none flex items-center justify-between px-8">
            <span className="font-display font-semibold tracking-[0.16em] uppercase text-[#d99b38] text-lg">
              Impact Cam · {hud.bulletCamDistance}m
            </span>
            <span className="font-mono-hud text-xs text-[#9a9488]">
              Click or Space to skip
            </span>
          </div>
        </>
      )}

      {/* Standard Hip Crosshair */}
      {!showSniperScope && !hud.bulletCamActive && hud.weaponId !== 'knife' && (
        <div className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none">
          <div className="relative w-8 h-8">
            <span className="absolute left-1/2 top-0 -translate-x-1/2 w-[1.5px] h-2 bg-[#ece8df]/85" />
            <span className="absolute left-1/2 bottom-0 -translate-x-1/2 w-[1.5px] h-2 bg-[#ece8df]/85" />
            <span className="absolute top-1/2 left-0 -translate-y-1/2 h-[1.5px] w-2 bg-[#ece8df]/85" />
            <span className="absolute top-1/2 right-0 -translate-y-1/2 h-[1.5px] w-2 bg-[#ece8df]/85" />
            <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[2.5px] h-[2.5px] bg-[#d99b38]" />
          </div>
        </div>
      )}

      {/* Hit Marker Flash */}
      {hud.hitMarker !== 'none' && (
        <div className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none">
          <svg viewBox="-18 -18 36 36" className="w-9 h-9" aria-hidden="true">
            <g
              stroke={
                hud.hitMarker === 'kill'
                  ? '#e05a4d'
                  : hud.hitMarker === 'head'
                  ? '#d99b38'
                  : '#f2eee6'
              }
              strokeWidth="2.2"
            >
              <line x1="-12" y1="-12" x2="-5" y2="-5" />
              <line x1="12" y1="-12" x2="5" y2="-5" />
              <line x1="-12" y1="12" x2="-5" y2="5" />
              <line x1="12" y1="12" x2="5" y2="5" />
            </g>
          </svg>
        </div>
      )}

      {/* Top-Left Minimap (real level obstacles + entities) */}
      {!hud.bulletCamActive && (
        <div className="fixed top-4 left-4 flex flex-col items-start gap-2">
          <div className="relative w-32 h-32 rounded-full bg-[rgba(14,18,22,0.82)] border border-[rgba(236,232,223,0.22)] overflow-hidden">
            <svg
              viewBox={`${-mapRadiusPx} ${-mapRadiusPx} ${mapRadiusPx * 2} ${mapRadiusPx * 2}`}
              className="w-full h-full"
              aria-label="Tactical Minimap"
            >
              {/* Subtle range rings */}
              <circle cx="0" cy="0" r="24" fill="none" stroke="rgba(236,232,223,0.1)" strokeWidth="0.8" />
              <circle cx="0" cy="0" r="46" fill="none" stroke="rgba(236,232,223,0.1)" strokeWidth="0.8" />

              {/* Facing FOV cone */}
              <path d="M0,0 L-16,-34 L16,-34 Z" fill="rgba(217,155,56,0.14)" />

              {/* Level obstacles */}
              {hud.minimapObstacles.map((o, idx) => {
                const pt = toMap(o.x, o.z);
                if (Math.hypot(pt.x, pt.y) > mapRadiusPx + 8) return null;
                return (
                  <rect
                    key={idx}
                    x={pt.x - (o.w * mapScale) * 0.5}
                    y={pt.y - (o.d * mapScale) * 0.5}
                    width={Math.max(1.8, o.w * mapScale)}
                    height={Math.max(1.8, o.d * mapScale)}
                    fill={o.kind === 'tower' ? 'rgba(217,155,56,0.45)' : 'rgba(182,178,168,0.42)'}
                  />
                );
              })}

              {/* Entities */}
              {hud.minimapEntities.map((ent, idx) => {
                const pt = toMap(ent.x, ent.z);
                const dist = Math.hypot(pt.x, pt.y);
                const clampScale = dist > mapRadiusPx - 5 ? (mapRadiusPx - 5) / dist : 1;
                const px = pt.x * clampScale;
                const py = pt.y * clampScale;
                const color =
                  ent.kind === 'ally'
                    ? '#5cb8e4'
                    : ent.kind === 'commander'
                    ? '#d99b38'
                    : ent.kind === 'sniper'
                    ? '#e26a5a'
                    : ent.alerted
                    ? '#ef6351'
                    : '#c8b89f';
                return (
                  <circle
                    key={idx}
                    cx={px}
                    cy={py}
                    r={ent.kind === 'commander' ? 3.5 : 2.5}
                    fill={color}
                  />
                );
              })}

              {/* Player arrow */}
              <polygon points="0,-4 3.2,3.5 0,1.6 -3.2,3.5" fill="#f5f1e8" />
            </svg>
          </div>
          {hud.alarmActive && (
            <div className="px-2.5 py-0.5 bg-[#9e2b25] text-[#f5f1e8] text-[10px] font-mono-hud uppercase tracking-widest">
              Alarm Active
            </div>
          )}
        </div>
      )}

      {/* Top-Center Compass Strip */}
      {!hud.bulletCamActive && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 flex flex-col items-center">
          <div className="relative w-72 sm:w-80 h-7 bg-[rgba(14,18,22,0.72)] border border-[rgba(236,232,223,0.16)] overflow-hidden">
            {compassTicks.map((t) => {
              const diff = normalizeBearingDiff(t.deg, playerHeadingDeg);
              if (Math.abs(diff) > 70) return null;
              const pct = 50 + (diff / 70) * 50;
              return (
                <div
                  key={t.deg}
                  className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 text-[11px] font-mono-hud text-[#dcd6c9]"
                  style={{ left: `${pct}%` }}
                >
                  {t.label}
                </div>
              );
            })}

            {/* Objective diamond marker */}
            {objDiff !== null && (
              <div
                className="absolute top-0.5 -translate-x-1/2 w-2 h-2 rotate-45 bg-[#d99b38]"
                style={{ left: `${Math.max(4, Math.min(96, 50 + (objDiff / 70) * 50))}%` }}
              />
            )}

            {/* Center tick */}
            <div className="absolute left-1/2 bottom-0 -translate-x-1/2 w-[2px] h-2 bg-[#d99b38]" />
          </div>
          <div className="text-[10px] font-mono-hud text-[#dcd6c9] mt-0.5 hud-text-shadow tabular-nums">
            {Math.round(playerHeadingDeg).toString().padStart(3, '0')}°
            {hud.objectiveDistance !== null && (
              <span className="ml-2 text-[#d99b38]">OBJ {hud.objectiveDistance}m</span>
            )}
          </div>
        </div>
      )}

      {/* Top-Right Utility Controls & Objective Progress */}
      {!hud.bulletCamActive && (
        <div className="fixed top-4 right-4 flex flex-col items-end gap-2">
          <div className="flex items-center gap-1.5 pointer-events-auto">
            <button
              type="button"
              tabIndex={-1}
              aria-label={muted ? 'Unmute Audio' : 'Mute Audio'}
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleMute();
              }}
              className="w-8 h-8 flex items-center justify-center bg-[rgba(14,18,22,0.82)] hover:bg-[rgba(32,38,44,0.92)] border border-[rgba(236,232,223,0.18)] text-[#ece8df] cursor-pointer"
            >
              {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
            <button
              type="button"
              tabIndex={-1}
              aria-label="Restart Mission"
              onClick={(e) => {
                e.currentTarget.blur();
                onRestart();
              }}
              className="w-8 h-8 flex items-center justify-center bg-[rgba(14,18,22,0.82)] hover:bg-[rgba(32,38,44,0.92)] border border-[rgba(236,232,223,0.18)] text-[#ece8df] cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              tabIndex={-1}
              aria-label="Pause Game"
              onClick={(e) => {
                e.currentTarget.blur();
                onPause();
              }}
              className="w-8 h-8 flex items-center justify-center bg-[rgba(14,18,22,0.82)] hover:bg-[rgba(32,38,44,0.92)] border border-[rgba(236,232,223,0.18)] text-[#ece8df] cursor-pointer"
            >
              <Pause className="w-4 h-4" />
            </button>
          </div>
          <div className="text-right hud-text-shadow">
            <div className="font-display font-semibold text-base tracking-wide text-[#ece8df]">
              {hud.objectiveProgress}
            </div>
            <div className="text-[11px] font-mono-hud text-[#c5bfb2] tabular-nums">
              Score {hud.score}
            </div>
          </div>
        </div>
      )}

      {/* Brief tactical event callout */}
      {hud.callouts && !hud.bulletCamActive && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 text-center hud-text-shadow">
          <span className="text-xs font-mono-hud uppercase tracking-[0.16em] text-[#ece8df] bg-[rgba(14,18,22,0.72)] px-3 py-1 border border-[rgba(236,232,223,0.16)]">
            {hud.callouts}
          </span>
        </div>
      )}

      {/* Climb / Vault Prompt */}
      {hud.canClimb && !hud.bulletCamActive && (
        <div className="fixed bottom-28 left-1/2 -translate-x-1/2">
          <span className="text-xs font-mono-hud text-[#111417] bg-[#d99b38] px-2.5 py-1 font-semibold uppercase tracking-wider">
            Space · Vault
          </span>
        </div>
      )}

      {/* Bottom-Left Health, Stamina & Stance Cluster */}
      {!hud.bulletCamActive && (
        <div className="fixed bottom-5 left-5 flex flex-col gap-1.5 min-w-[184px] bg-[rgba(12,16,20,0.78)] border border-[rgba(236,232,223,0.16)] px-3.5 py-2.5">
          <div className="flex items-baseline justify-between">
            <span className="font-display font-bold text-3xl leading-none tabular-nums text-[#ece8df]">
              {hud.health}
            </span>
            <span className="text-[11px] font-mono-hud uppercase tracking-widest text-[#cfc9bc]">
              {hud.stance}
            </span>
          </div>
          <div className="w-full h-2 bg-[rgba(236,232,223,0.12)]">
            <div
              className="h-full transition-all duration-100"
              style={{
                width: `${healthPct}%`,
                backgroundColor: hud.health < 35 ? '#d94d42' : '#ece8df',
              }}
            />
          </div>
          <div className="w-full h-1 bg-[rgba(236,232,223,0.08)]">
            <div
              className="h-full bg-[#d99b38] transition-all duration-100"
              style={{ width: `${hud.stamina}%` }}
            />
          </div>
          {hud.allyHealth !== null && (
            <div className="text-[11px] font-mono-hud text-[#7cc4ea] mt-0.5 tabular-nums">
              Ally HP {hud.allyHealth}
            </div>
          )}
        </div>
      )}

      {/* Bottom-Right Ammo, Wind & Weapon Slot Strip */}
      {!hud.bulletCamActive && (
        <div className="fixed bottom-5 right-5 flex flex-col items-end gap-2">
          <div className="flex items-end gap-5 bg-[rgba(12,16,20,0.82)] border border-[rgba(236,232,223,0.18)] px-3.5 py-2">
            <div className="text-right">
              <div className="text-[10px] font-mono-hud uppercase tracking-widest text-[#bfb9ab]">
                Wind {windDirArrow}
              </div>
              <div className="text-sm font-mono-hud font-semibold text-[#ece8df] tabular-nums">
                {hud.windSpeed.toFixed(1)} m/s
              </div>
            </div>
            <div className="text-right">
              {hud.reloading ? (
                <div className="font-display font-semibold text-xl tracking-wider uppercase text-[#d99b38]">
                  Reloading
                </div>
              ) : (
                <div className="flex items-baseline justify-end gap-1.5">
                  <span className="font-display font-bold text-4xl leading-none tabular-nums text-[#ece8df]">
                    {spec.melee ? '—' : curAmmo.mag}
                  </span>
                  {!spec.melee && !spec.throwable && (
                    <span className="font-mono-hud text-sm text-[#bfb9ab] tabular-nums">
                      / {curAmmo.reserve}
                    </span>
                  )}
                </div>
              )}
              <div className="text-[10px] font-mono-hud uppercase tracking-widest text-[#d99b38]">
                {spec.name}
              </div>
            </div>
          </div>

          {/* Interactive 5-weapon selector strip */}
          <div className="flex items-center gap-1 pointer-events-auto">
            {WEAPON_ORDER.map((id) => {
              const ws = WEAPON_SPECS[id];
              const active = id === hud.weaponId;
              return (
                <button
                  key={id}
                  type="button"
                  tabIndex={-1}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onSelectWeapon(id);
                  }}
                  aria-label={`Select ${ws.name}`}
                  className={`px-2 py-1 text-[10px] font-mono-hud border cursor-pointer transition-colors ${
                    active
                      ? 'bg-[#d99b38] text-[#111417] border-[#d99b38] font-semibold'
                      : 'bg-[rgba(14,18,22,0.82)] text-[#c5bfb2] border-[rgba(236,232,223,0.18)] hover:border-[rgba(236,232,223,0.45)]'
                  }`}
                >
                  {ws.slot} {ws.shortName}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
