export type GamePhase = 'title' | 'playing' | 'paused' | 'victory' | 'defeat';

export type WeaponId = 'sniper' | 'assault' | 'pistol' | 'knife' | 'grenade';

export type MapId = 'ruined-city' | 'forest-base' | 'snowy-mountains';

export type MissionId = 'eliminate' | 'protect' | 'stealth' | 'survival';

export type DifficultyId = 'recruit' | 'marksman' | 'veteran';

export type StanceId = 'stand' | 'crouch' | 'prone' | 'slide';

export type HitZone = 'head' | 'torso' | 'limb';

export type EnemyRole = 'patrol' | 'rifleman' | 'sniper' | 'commander';

export type EnemyAIState =
  | 'patrol'
  | 'suspicious'
  | 'search'
  | 'combat'
  | 'cover'
  | 'flank'
  | 'dead';

export type GraphicsQuality = 'low' | 'medium' | 'high';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface AABB {
  minX: number;
  minY: number;
  minZ: number;
  maxX: number;
  maxY: number;
  maxZ: number;
  /** Low cover obstacles that can be climbed/vaulted over */
  climbable?: boolean;
  /** Visual category for minimap rendering */
  kind?: 'building' | 'wall' | 'cover' | 'tower' | 'vehicle' | 'rock' | 'tree' | 'ramp';
}

export interface WeaponSpec {
  id: WeaponId;
  name: string;
  shortName: string;
  role: string;
  slot: number;
  magSize: number;
  reserveAmmo: number;
  fireInterval: number; // seconds between shots
  reloadTime: number; // seconds
  muzzleVelocity: number; // m/s
  gravityScale: number; // multiplier on 9.81 m/s^2
  windSensitivity: number; // lateral drift factor
  baseDamage: number;
  headMultiplier: number;
  torsoMultiplier: number;
  limbMultiplier: number;
  recoilPitch: number; // radians kick per shot
  recoilYaw: number; // radians horizontal spread
  hipSpread: number; // radians
  adsSpread: number; // radians
  soundRadius: number; // meters enemies can hear shot
  range: number; // max meters
  automatic: boolean;
  suppressed?: boolean;
  zoomLevels?: number[]; // e.g. [4, 8, 12] for sniper
  melee?: boolean;
  throwable?: boolean;
}

export const WEAPON_SPECS: Record<WeaponId, WeaponSpec> = {
  sniper: {
    id: 'sniper',
    name: 'M42 Vesper .338',
    shortName: 'M42',
    role: 'Long-Range Bolt Action',
    slot: 1,
    magSize: 5,
    reserveAmmo: 25,
    fireInterval: 1.15,
    reloadTime: 2.6,
    muzzleVelocity: 210, // tuned for satisfying visible drop/travel over 40-180m arena
    gravityScale: 0.95,
    windSensitivity: 1.0,
    baseDamage: 92,
    headMultiplier: 2.5,
    torsoMultiplier: 1.15,
    limbMultiplier: 0.65,
    recoilPitch: 0.048,
    recoilYaw: 0.008,
    hipSpread: 0.045,
    adsSpread: 0.0004,
    soundRadius: 115,
    range: 420,
    automatic: false,
    zoomLevels: [4, 8, 12],
  },
  assault: {
    id: 'assault',
    name: 'Kestrel-17 Carbine',
    shortName: 'K-17',
    role: 'Tactical Select-Fire',
    slot: 2,
    magSize: 28,
    reserveAmmo: 112,
    fireInterval: 0.11,
    reloadTime: 2.0,
    muzzleVelocity: 175,
    gravityScale: 1.1,
    windSensitivity: 1.2,
    baseDamage: 26,
    headMultiplier: 2.1,
    torsoMultiplier: 1.0,
    limbMultiplier: 0.7,
    recoilPitch: 0.013,
    recoilYaw: 0.006,
    hipSpread: 0.025,
    adsSpread: 0.004,
    soundRadius: 72,
    range: 220,
    automatic: true,
    zoomLevels: [2],
  },
  pistol: {
    id: 'pistol',
    name: 'Sable-9S Sidearm',
    shortName: 'S-9S',
    role: 'Suppressed Backup',
    slot: 3,
    magSize: 12,
    reserveAmmo: 48,
    fireInterval: 0.2,
    reloadTime: 1.45,
    muzzleVelocity: 145,
    gravityScale: 1.35,
    windSensitivity: 1.4,
    baseDamage: 28,
    headMultiplier: 2.3,
    torsoMultiplier: 1.0,
    limbMultiplier: 0.75,
    recoilPitch: 0.018,
    recoilYaw: 0.005,
    hipSpread: 0.02,
    adsSpread: 0.005,
    soundRadius: 24,
    range: 120,
    automatic: false,
    suppressed: true,
    zoomLevels: [1.5],
  },
  knife: {
    id: 'knife',
    name: 'Kodiak Field Blade',
    shortName: 'Knife',
    role: 'Silent Close Quarters',
    slot: 4,
    magSize: 1,
    reserveAmmo: 0,
    fireInterval: 0.45,
    reloadTime: 0,
    muzzleVelocity: 0,
    gravityScale: 0,
    windSensitivity: 0,
    baseDamage: 90,
    headMultiplier: 1.6,
    torsoMultiplier: 1.2,
    limbMultiplier: 0.9,
    recoilPitch: 0.01,
    recoilYaw: 0.01,
    hipSpread: 0,
    adsSpread: 0,
    soundRadius: 5,
    range: 3.1,
    automatic: false,
    suppressed: true,
    melee: true,
  },
  grenade: {
    id: 'grenade',
    name: 'M84 Frag Charge',
    shortName: 'Frag',
    role: 'Area Denial Explosive',
    slot: 5,
    magSize: 3,
    reserveAmmo: 0,
    fireInterval: 0.9,
    reloadTime: 0,
    muzzleVelocity: 22,
    gravityScale: 1.0,
    windSensitivity: 0.35,
    baseDamage: 145,
    headMultiplier: 1,
    torsoMultiplier: 1,
    limbMultiplier: 1,
    recoilPitch: 0.02,
    recoilYaw: 0,
    hipSpread: 0,
    adsSpread: 0,
    soundRadius: 130,
    range: 40,
    automatic: false,
    throwable: true,
  },
};

export const WEAPON_ORDER: WeaponId[] = ['sniper', 'assault', 'pistol', 'knife', 'grenade'];

export interface MapConfig {
  id: MapId;
  name: string;
  location: string;
  weatherLabel: string;
  skyTop: number;
  skyHorizon: number;
  fogColor: number;
  fogDensity: number;
  sunColor: number;
  sunIntensity: number;
  sunPosition: Vec3;
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  groundColor: number;
  windBaseSpeed: number; // m/s
  weatherType: 'dust' | 'mist' | 'snow';
  timeOfDay: string;
  description: string;
}

export const MAP_CONFIGS: MapConfig[] = [
  {
    id: 'ruined-city',
    name: 'Ruined City',
    location: 'Sector 04 — Old Foundry',
    weatherLabel: 'Dry Dust Haze',
    skyTop: 0x3b4f66,
    skyHorizon: 0xb9aa96,
    fogColor: 0xb1a492,
    fogDensity: 0.0046,
    sunColor: 0xffdfba,
    sunIntensity: 2.35,
    sunPosition: { x: 65, y: 78, z: -48 },
    hemiSky: 0x8ea9c4,
    hemiGround: 0x5c5042,
    hemiIntensity: 1.15,
    groundColor: 0x6b645a,
    windBaseSpeed: 4.5,
    weatherType: 'dust',
    timeOfDay: 'Late Afternoon',
    description: 'Fractured concrete towers, enterable tenement shells, armored wrecks, and long boulevard sightlines.',
  },
  {
    id: 'forest-base',
    name: 'Forest Base',
    location: 'Outpost Kestrel — Pine Valley',
    weatherLabel: 'Overcast Mist',
    skyTop: 0x3a4d4c,
    skyHorizon: 0x8ea096,
    fogColor: 0x85968d,
    fogDensity: 0.0052,
    sunColor: 0xfff0d4,
    sunIntensity: 2.0,
    sunPosition: { x: -55, y: 82, z: -40 },
    hemiSky: 0x8fb3aa,
    hemiGround: 0x3d4834,
    hemiIntensity: 1.25,
    groundColor: 0x4b583e,
    windBaseSpeed: 3.2,
    weatherType: 'mist',
    timeOfDay: 'Early Morning',
    description: 'Timber barracks, elevated watchtowers, sandbagged checkpoints, and dense conifer ridgelines.',
  },
  {
    id: 'snowy-mountains',
    name: 'Snowy Mountains',
    location: 'Ridge 12 — Boreal Pass',
    weatherLabel: 'Light Snowfall',
    skyTop: 0x416080,
    skyHorizon: 0xc8d4de,
    fogColor: 0xc1ced9,
    fogDensity: 0.0042,
    sunColor: 0xfff7ec,
    sunIntensity: 2.55,
    sunPosition: { x: 48, y: 66, z: 58 },
    hemiSky: 0xb7cde0,
    hemiGround: 0x708090,
    hemiIntensity: 1.3,
    groundColor: 0xd4dde4,
    windBaseSpeed: 7.4,
    weatherType: 'snow',
    timeOfDay: 'Midday Sun',
    description: 'Alpine radar bunkers, rocky crags, strong crosswinds, and high-visibility glacial approaches.',
  },
];

export interface MissionConfig {
  id: MissionId;
  name: string;
  objectiveLabel: string;
  summary: string;
  targetKills: number;
  allowAlarm: boolean;
  hasAlly?: boolean;
  waves?: number;
}

export const MISSION_CONFIGS: MissionConfig[] = [
  {
    id: 'eliminate',
    name: 'Eliminate Target',
    objectiveLabel: 'Neutralize the high-value commander',
    summary: 'Locate and neutralize the armored field commander and escort snipers guarding the compound.',
    targetKills: 1,
    allowAlarm: true,
  },
  {
    id: 'protect',
    name: 'Protect Ally',
    objectiveLabel: 'Defend the field medic until extraction',
    summary: 'Hold overwatch as advancing squads converge on your pinned ally near the central landmark.',
    targetKills: 8,
    allowAlarm: true,
    hasAlly: true,
  },
  {
    id: 'stealth',
    name: 'Stealth Infiltration',
    objectiveLabel: 'Clear outposts without triggering alarm',
    summary: 'Use suppressed fire, close blades, and careful timing to neutralize all guards undetected.',
    targetKills: 6,
    allowAlarm: false,
  },
  {
    id: 'survival',
    name: 'Survival Waves',
    objectiveLabel: 'Survive 3 escalating hostile waves',
    summary: 'Repel rifle squads, flankers, and tower snipers across three intensifying assaults.',
    targetKills: 18,
    allowAlarm: true,
    waves: 3,
  },
];

export interface DifficultyConfig {
  id: DifficultyId;
  name: string;
  reactionTime: number; // seconds before firing after spotting player
  accuracySpread: number; // radians enemy aim error
  damageScale: number;
  hearingScale: number;
  windMultiplier: number;
  scoreMultiplier: number;
  summary: string;
}

export const DIFFICULTY_CONFIGS: Record<DifficultyId, DifficultyConfig> = {
  recruit: {
    id: 'recruit',
    name: 'Recruit',
    reactionTime: 1.25,
    accuracySpread: 0.085,
    damageScale: 0.65,
    hearingScale: 0.78,
    windMultiplier: 0.55,
    scoreMultiplier: 1.0,
    summary: 'Forgiving reaction windows and lighter wind drift.',
  },
  marksman: {
    id: 'marksman',
    name: 'Marksman',
    reactionTime: 0.75,
    accuracySpread: 0.048,
    damageScale: 1.0,
    hearingScale: 1.0,
    windMultiplier: 1.0,
    scoreMultiplier: 1.5,
    summary: 'Balanced enemy timing, realistic ballistics, and full wind.',
  },
  veteran: {
    id: 'veteran',
    name: 'Veteran',
    reactionTime: 0.42,
    accuracySpread: 0.026,
    damageScale: 1.35,
    hearingScale: 1.22,
    windMultiplier: 1.35,
    scoreMultiplier: 2.2,
    summary: 'Fast flanking AI, sharp snipers, and demanding crosswinds.',
  },
};

export interface GameSettings {
  sensitivity: number; // 0.3 - 2.5
  adsSensitivity: number; // 0.2 - 1.5
  invertY: boolean;
  graphics: GraphicsQuality;
  volume: number; // 0 - 1
  muted: boolean;
  bulletCam: boolean;
}

export const DEFAULT_SETTINGS: GameSettings = {
  sensitivity: 1.0,
  adsSensitivity: 0.6,
  invertY: false,
  graphics: 'medium',
  volume: 0.75,
  muted: false,
  bulletCam: true,
};

export interface WeaponAmmoState {
  mag: number;
  reserve: number;
}

export interface MinimapEntity {
  x: number;
  z: number;
  kind: 'enemy' | 'commander' | 'sniper' | 'ally';
  alerted: boolean;
  heading?: number;
}

export interface MinimapObstacle {
  x: number;
  z: number;
  w: number;
  d: number;
  kind: string;
}

export interface HudSnapshot {
  phase: GamePhase;
  mapId: MapId;
  missionId: MissionId;
  difficulty: DifficultyId;
  health: number;
  maxHealth: number;
  stamina: number;
  breath: number;
  holdingBreath: boolean;
  stance: StanceId;
  weaponId: WeaponId;
  ammo: Record<WeaponId, WeaponAmmoState>;
  reloading: boolean;
  reloadProgress: number;
  scoped: boolean;
  adsAlpha: number;
  zoomLevel: number;
  rangeMeters: number;
  windSpeed: number; // m/s
  windDirectionDeg: number; // world bearing wind blows toward
  windRelativeCross: number; // -1..1 relative to camera right (+ = blows right)
  playerX: number;
  playerY: number;
  playerZ: number;
  playerYaw: number; // radians
  objectiveBearingDeg: number | null;
  objectiveDistance: number | null;
  objectiveText: string;
  objectiveProgress: string;
  enemiesRemaining: number;
  enemiesTotal: number;
  alarmActive: boolean;
  wave: number;
  maxWaves: number;
  allyHealth: number | null;
  score: number;
  bestScore: number;
  headshots: number;
  kills: number;
  shotsFired: number;
  shotsHit: number;
  longestShot: number;
  elapsedSec: number;
  hitMarker: 'none' | 'body' | 'head' | 'kill';
  damageDirectionDeg: number | null; // relative angle to attacker
  damageFlash: number; // 0..1
  canClimb: boolean;
  pointerLocked: boolean;
  bulletCamActive: boolean;
  bulletCamDistance: number;
  minimapEntities: MinimapEntity[];
  minimapObstacles: MinimapObstacle[];
  outcomeTitle: string;
  outcomeReason: string;
  callouts: string | null;
}

export interface EndStatsSnapshot {
  victory: boolean;
  title: string;
  reason: string;
  score: number;
  bestScore: number;
  elapsedSec: number;
  kills: number;
  headshots: number;
  accuracy: number;
  longestShot: number;
  objectiveSummary: string;
}
