/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState } from 'react';
import { HudOverlay } from './components/HudOverlay';
import { MissionSelectModal } from './components/MissionSelectModal';
import { SettingsModal } from './components/SettingsModal';
import { StatusModal } from './components/StatusModal';
import { TitleMenu } from './components/TitleMenu';
import { SniperGameEngine } from './game/engine';
import {
  DEFAULT_SETTINGS,
  DifficultyId,
  EndStatsSnapshot,
  GamePhase,
  GameSettings,
  HudSnapshot,
  MapId,
  MissionId,
  WeaponId,
} from './game/types';

function loadSavedSettings(): GameSettings {
  try {
    const raw = localStorage.getItem('grayline_settings');
    if (raw) {
      return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
    }
  } catch {
    // ignore invalid storage
  }
  return DEFAULT_SETTINGS;
}

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<SniperGameEngine | null>(null);

  const [phase, setPhase] = useState<GamePhase>('title');
  const [mapId, setMapId] = useState<MapId>('ruined-city');
  const [missionId, setMissionId] = useState<MissionId>('eliminate');
  const [difficulty, setDifficulty] = useState<DifficultyId>('marksman');
  const [settings, setSettings] = useState<GameSettings>(() => loadSavedSettings());
  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [endStats, setEndStats] = useState<EndStatsSnapshot | null>(null);
  const [missionsOpen, setMissionsOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  // Mount Three.js engine exactly once inside isolated ref container
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const engine = new SniperGameEngine(container, loadSavedSettings(), {
      onHudUpdate: (snap) => setHud(snap),
      onPhaseChange: (nextPhase, stats) => {
        setPhase(nextPhase);
        if (stats) setEndStats(stats);
      },
    });
    engineRef.current = engine;

    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      engine.startMission(false);
    }

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const handleSettingsChange = (next: GameSettings) => {
    setSettings(next);
    try {
      localStorage.setItem('grayline_settings', JSON.stringify(next));
    } catch {
      // ignore storage quota
    }
    engineRef.current?.updateSettings(next);
  };

  const handleMapChange = (nextMap: MapId) => {
    setMapId(nextMap);
    engineRef.current?.setSelection(nextMap, missionId, difficulty);
  };

  const handleMissionChange = (nextMission: MissionId) => {
    setMissionId(nextMission);
    engineRef.current?.setSelection(mapId, nextMission, difficulty);
  };

  const handleDifficultyChange = (nextDiff: DifficultyId) => {
    setDifficulty(nextDiff);
    engineRef.current?.setSelection(mapId, missionId, nextDiff);
  };

  const handleStart = () => {
    (document.activeElement as HTMLElement | null)?.blur?.();
    setMissionsOpen(false);
    setSettingsOpen(false);
    engineRef.current?.startMission();
  };

  const handleResume = () => {
    setSettingsOpen(false);
    engineRef.current?.resumeGame();
  };

  const handlePause = () => {
    engineRef.current?.pauseGame();
  };

  const handleTitle = () => {
    setSettingsOpen(false);
    setMissionsOpen(false);
    engineRef.current?.returnToTitle();
  };

  const handleToggleMute = () => {
    engineRef.current?.toggleMute();
    setSettings((prev) => {
      const next = { ...prev, muted: !prev.muted };
      try {
        localStorage.setItem('grayline_settings', JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const handleSelectWeapon = (id: WeaponId) => {
    engineRef.current?.selectWeapon(id);
  };

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-[#0e1114]">
      {/* Isolated full-bleed WebGL canvas container */}
      <div ref={mountRef} className="w-full h-full" />

      {/* Title Screen */}
      {phase === 'title' && (
        <TitleMenu
          mapId={mapId}
          missionId={missionId}
          difficulty={difficulty}
          onStart={handleStart}
          onOpenMissions={() => setMissionsOpen(true)}
          onOpenSettings={() => setSettingsOpen(true)}
        />
      )}

      {/* Active Gameplay HUD */}
      {phase === 'playing' && hud && (
        <HudOverlay
          hud={hud}
          muted={settings.muted}
          onToggleMute={handleToggleMute}
          onPause={handlePause}
          onRestart={handleStart}
          onSelectWeapon={handleSelectWeapon}
        />
      )}

      {/* Pause / Victory / Defeat Status Modal */}
      {(phase === 'paused' || phase === 'victory' || phase === 'defeat') && (
        <StatusModal
          phase={phase}
          endStats={endStats}
          onResume={handleResume}
          onRestart={handleStart}
          onOpenSettings={() => setSettingsOpen(true)}
          onTitle={handleTitle}
        />
      )}

      {/* Mission Selection Modal */}
      <MissionSelectModal
        open={missionsOpen}
        mapId={mapId}
        missionId={missionId}
        difficulty={difficulty}
        onChangeMap={handleMapChange}
        onChangeMission={handleMissionChange}
        onChangeDifficulty={handleDifficultyChange}
        onClose={() => setMissionsOpen(false)}
        onDeploy={handleStart}
      />

      {/* Settings Modal */}
      <SettingsModal
        open={settingsOpen}
        settings={settings}
        onChange={handleSettingsChange}
        onClose={() => setSettingsOpen(false)}
      />
    </main>
  );
}
