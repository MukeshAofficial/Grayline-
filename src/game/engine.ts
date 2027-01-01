import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { TacticalAudio } from './audio';
import { BuiltMap, buildMap } from './maps';
import { SoldierRig, buildSoldierRig, buildWeaponViewmodel } from './models';
import {
  BallisticState,
  PLAYER_RADIUS,
  STANCE_BODY_HEIGHT,
  STANCE_EYE_HEIGHT,
  calculateHitDamage,
  calculateKillScore,
  computeEnemyAccuracySpread,
  computeRelativeCrosswind,
  evaluateEnemyAIState,
  evaluateMissionOutcome,
  normalizeAngleDiff,
  performReload,
  resolveCylinderCollisions,
  segmentIntersectsAABB,
  stepBallisticProjectile,
  vectorToCompassDeg,
} from './rules';
import { ProceduralTextureSet, createProceduralTextures } from './textures';
import {
  DIFFICULTY_CONFIGS,
  DifficultyId,
  EndStatsSnapshot,
  EnemyAIState,
  EnemyRole,
  GamePhase,
  GameSettings,
  HitZone,
  HudSnapshot,
  MISSION_CONFIGS,
  MapId,
  MinimapEntity,
  MinimapObstacle,
  MissionId,
  StanceId,
  Vec3,
  WEAPON_ORDER,
  WEAPON_SPECS,
  WeaponAmmoState,
  WeaponId,
} from './types';

// Pre-allocated scratch helpers (zero GC inside animation loop)
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _right = new THREE.Vector3();
const _euler = new THREE.Euler(0, 0, 0, 'YXZ');
const _raycaster = new THREE.Raycaster();
const _ndcCenter = new THREE.Vector2(0, 0);

interface EnemyActor {
  id: number;
  role: EnemyRole;
  rig: SoldierRig;
  pos: THREE.Vector3;
  yaw: number;
  hp: number;
  maxHp: number;
  state: EnemyAIState;
  patrol: Vec3[];
  patrolIdx: number;
  lastKnownPlayerPos: THREE.Vector3;
  spotTimer: number;
  timeSinceLastSaw: number;
  heardShotTimer: number;
  alertedByAllyTimer: number;
  fireCooldown: number;
  flashTimer: number;
  walkPhase: number;
  deadTimer: number;
  hasCalledBackup: boolean;
  flankSide: number;
  strafeTimer: number;
  aimingAtPlayer: boolean;
  coverTarget: THREE.Vector3 | null;
}

interface ActiveProjectile {
  ballistic: BallisticState;
  weaponId: WeaponId;
  fromPlayer: boolean;
  shooterId: number;
  mesh: THREE.Mesh;
  maxLife: number;
}

interface ActiveGrenade {
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  fuse: number;
  mesh: THREE.Mesh;
}

interface PooledParticle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  active: boolean;
}

interface BulletCamState {
  active: boolean;
  projectile: ActiveProjectile | null;
  targetPos: THREE.Vector3;
  hitZone: HitZone;
  distance: number;
  timer: number;
  impactHold: number;
}

export interface EngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onPhaseChange: (phase: GamePhase, endStats?: EndStatsSnapshot) => void;
}

export class SniperGameEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private weaponCamera: THREE.PerspectiveCamera;
  private weaponScene: THREE.Scene;
  private textures: ProceduralTextureSet;
  private audio = new TacticalAudio();
  private isSoftwareGl: boolean;

  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private muzzleLight: THREE.PointLight;
  private muzzleMesh: THREE.Mesh;
  private muzzleTimer = 0;

  private currentMap: BuiltMap | null = null;
  private minimapObstacles: MinimapObstacle[] = [];
  private enemies: EnemyActor[] = [];
  private enemyHitMeshes: THREE.Object3D[] = [];
  private allyRig: SoldierRig | null = null;
  private allyPos = new THREE.Vector3();
  private allyHp: number | null = null;
  private allyMaxHp = 160;
  private nextEnemyId = 1;

  // Viewmodels
  private viewmodels: Partial<
    Record<WeaponId, { group: THREE.Group; muzzleOffset: THREE.Vector3; boltHandle?: THREE.Object3D }>
  > = {};
  private weaponAnchor = new THREE.Group();
  private activeWeaponId: WeaponId = 'sniper';
  private weaponEquipAlpha = 1;
  private boltCycleTimer = 0;
  private knifeSwingTimer = 0;

  // Game & selection state
  private phase: GamePhase = 'title';
  private mapId: MapId = 'ruined-city';
  private missionId: MissionId = 'eliminate';
  private difficulty: DifficultyId = 'marksman';
  private settings: GameSettings;
  private bestScores: Record<string, number> = {};

  // Player physics & stance
  private playerPos = new THREE.Vector3(0, 0, 62);
  private playerVel = new THREE.Vector3();
  private yaw = 0;
  private pitch = 0;
  private recoilPitchOffset = 0;
  private recoilYawOffset = 0;
  private stance: StanceId = 'stand';
  private eyeHeight = STANCE_EYE_HEIGHT.stand;
  private grounded = true;
  private coyoteTimer = 0;
  private jumpBufferTimer = 0;
  private slideTimer = 0;
  private slideDir = new THREE.Vector3();
  private leanCurrent = 0;
  private headBobPhase = 0;
  private footstepAccum = 0;
  private landDip = 0;
  private canClimb = false;
  private climbTargetY = 0;
  private health = 100;
  private maxHealth = 100;
  private stamina = 100;
  private breath = 100;
  private holdingBreath = false;
  private heartbeatTimer = 0;

  // Weapons & ADS
  private ammo: Record<WeaponId, WeaponAmmoState> = this.createInitialAmmo();
  private fireCooldown = 0;
  private reloading = false;
  private reloadTimer = 0;
  private scoped = false;
  private adsAlpha = 0;
  private zoomIndex = 0;
  private hitstopTimer = 0;
  private trauma = 0;

  // Wind & combat telemetry
  private windAngle = Math.PI * 0.35;
  private windSpeed = 4.5;
  private windGustPhase = 0;
  private windVel: Vec3 = { x: 4, y: 0, z: 1.5 };
  private elapsedSec = 0;
  private titleTourTime = 0;
  private score = 0;
  private kills = 0;
  private headshots = 0;
  private shotsFired = 0;
  private shotsHit = 0;
  private longestShot = 0;
  private enemiesTotal = 0;
  private alarmActive = false;
  private wave = 1;
  private maxWaves = 1;
  private hitMarker: 'none' | 'body' | 'head' | 'kill' = 'none';
  private hitMarkerTimer = 0;
  private damageFlash = 0;
  private damageDirectionDeg: number | null = null;
  private damageDirTimer = 0;
  private calloutText: string | null = null;
  private calloutTimer = 0;
  private outcomeTitle = '';
  private outcomeReason = '';
  private pendingDefeatTimer = 0;

  // Projectiles, particles, decals
  private projectiles: ActiveProjectile[] = [];
  private grenades: ActiveGrenade[] = [];
  private particlePool: PooledParticle[] = [];
  private decals: THREE.Mesh[] = [];
  private decalGeo: THREE.PlaneGeometry;
  private decalMat: THREE.MeshBasicMaterial;
  private tracerGeo: THREE.BoxGeometry;
  private tracerPlayerMat: THREE.MeshBasicMaterial;
  private tracerEnemyMat: THREE.MeshBasicMaterial;

  // Bullet cam
  private bulletCam: BulletCamState = {
    active: false,
    projectile: null,
    targetPos: new THREE.Vector3(),
    hitZone: 'torso',
    distance: 0,
    timer: 0,
    impactHold: 0,
  };

  // Input state
  private keys = new Set<string>();
  private mouseDownLeft = false;
  private dragLookActive = false;
  private pointerLocked = false;
  private lastHudPush = 0;
  private frameId = 0;
  private lastFrameTime = 0;
  private disposed = false;

  constructor(
    container: HTMLElement,
    initialSettings: GameSettings,
    callbacks: EngineCallbacks
  ) {
    this.container = container;
    this.settings = { ...initialSettings };
    this.callbacks = callbacks;

    // Load best scores from localStorage safely
    try {
      const saved = localStorage.getItem('grayline_best_scores');
      if (saved) this.bestScores = JSON.parse(saved);
    } catch {
      this.bestScores = {};
    }

    // Software WebGL detection per threejs skill
    this.isSoftwareGl = (() => {
      const probe = document.createElement('canvas').getContext('webgl2');
      if (!probe) return true;
      const ext = probe.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
      const gpu = String(probe.getParameter(param));
      probe.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl && this.settings.graphics !== 'low',
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.autoClear = false;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && this.settings.graphics !== 'low';
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.applyGraphicsPixelRatio();

    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);
    this.renderer.setSize(w, h);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.setAttribute('data-testid', 'game-canvas');
    container.appendChild(this.renderer.domElement);

    // Main world scene
    this.scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = envTex;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(68, w / h, 0.1, 520);

    // Separate viewmodel scene so weapon never clips into walls
    this.weaponScene = new THREE.Scene();
    this.weaponScene.environment = envTex;
    this.weaponCamera = new THREE.PerspectiveCamera(60, w / h, 0.05, 10);
    const wpSun = new THREE.DirectionalLight(0xfff1dc, 1.8);
    wpSun.position.set(2, 4, 2);
    const wpHemi = new THREE.HemisphereLight(0xb8cbe0, 0x454139, 1.15);
    this.weaponScene.add(wpSun, wpHemi, this.weaponAnchor);

    // Lighting rig
    this.sunLight = new THREE.DirectionalLight(0xffdfba, 2.35);
    this.sunLight.castShadow = !this.isSoftwareGl;
    const shadowSize = this.settings.graphics === 'high' ? 2048 : 1024;
    this.sunLight.shadow.mapSize.set(shadowSize, shadowSize);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 230;
    const d = 78;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.025;
    this.scene.add(this.sunLight);

    this.hemiLight = new THREE.HemisphereLight(0x8ea9c4, 0x5c5042, 1.15);
    this.scene.add(this.hemiLight);

    // Muzzle flash
    this.muzzleLight = new THREE.PointLight(0xffb854, 0, 12);
    this.weaponScene.add(this.muzzleLight);
    this.muzzleMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.085, 8, 6),
      new THREE.MeshBasicMaterial({
        color: 0xffd27a,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
      })
    );
    this.muzzleMesh.visible = false;
    this.weaponAnchor.add(this.muzzleMesh);

    // Textures & shared pools
    this.textures = createProceduralTextures(this.renderer);
    this.decalGeo = new THREE.PlaneGeometry(0.24, 0.24);
    this.decalMat = new THREE.MeshBasicMaterial({
      color: 0x181715,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    this.tracerGeo = new THREE.BoxGeometry(0.032, 0.032, 1.45);
    this.tracerPlayerMat = new THREE.MeshBasicMaterial({ color: 0xffdfa0 });
    this.tracerEnemyMat = new THREE.MeshBasicMaterial({ color: 0xff8c66 });

    // Pre-allocated particle ring buffer
    const pGeo = new THREE.BoxGeometry(0.14, 0.14, 0.14);
    for (let i = 0; i < 64; i++) {
      const pMat = new THREE.MeshBasicMaterial({ color: 0xc8b99e, transparent: true, opacity: 0.9 });
      const mesh = new THREE.Mesh(pGeo, pMat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.particlePool.push({
        mesh,
        vel: new THREE.Vector3(),
        life: 0,
        maxLife: 0.5,
        active: false,
      });
    }

    // Build all 5 weapon viewmodels once
    for (const id of WEAPON_ORDER) {
      const vm = buildWeaponViewmodel(id, this.textures);
      vm.group.visible = id === this.activeWeaponId;
      this.weaponAnchor.add(vm.group);
      this.viewmodels[id] = vm;
    }

    // Build initial map for live title flyover
    this.loadMap(this.mapId);
    this.spawnMissionEntities();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.lastFrameTime = performance.now();
    this.pushHud(true);
    this.loop();
  }

  private createInitialAmmo(): Record<WeaponId, WeaponAmmoState> {
    return {
      sniper: { mag: WEAPON_SPECS.sniper.magSize, reserve: WEAPON_SPECS.sniper.reserveAmmo },
      assault: { mag: WEAPON_SPECS.assault.magSize, reserve: WEAPON_SPECS.assault.reserveAmmo },
      pistol: { mag: WEAPON_SPECS.pistol.magSize, reserve: WEAPON_SPECS.pistol.reserveAmmo },
      knife: { mag: 1, reserve: 0 },
      grenade: { mag: WEAPON_SPECS.grenade.magSize, reserve: 0 },
    };
  }

  private applyGraphicsPixelRatio(): void {
    if (this.isSoftwareGl) {
      this.renderer.setPixelRatio(1);
    } else if (this.settings.graphics === 'low') {
      this.renderer.setPixelRatio(1);
    } else if (this.settings.graphics === 'medium') {
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    } else {
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    }
  }

  private loadMap(mapId: MapId): void {
    if (this.currentMap) {
      this.scene.remove(this.currentMap.root);
      this.currentMap.dispose();
    }
    this.mapId = mapId;
    const built = buildMap(mapId, this.textures);
    this.currentMap = built;
    this.scene.add(built.root);

    // Apply atmospheric fog & lighting contrast matching horizon
    this.scene.background = new THREE.Color(built.config.fogColor);
    this.scene.fog = new THREE.FogExp2(built.config.fogColor, built.config.fogDensity);
    this.sunLight.color.setHex(built.config.sunColor);
    this.sunLight.intensity = built.config.sunIntensity;
    this.sunLight.position.set(
      built.config.sunPosition.x,
      built.config.sunPosition.y,
      built.config.sunPosition.z
    );
    this.hemiLight.color.setHex(built.config.hemiSky);
    this.hemiLight.groundColor.setHex(built.config.hemiGround);
    this.hemiLight.intensity = built.config.hemiIntensity;

    // Cache minimap footprints from actual colliders
    this.minimapObstacles = built.colliders
      .filter((c) => c.maxY - c.minY > 0.6)
      .map((c) => ({
        x: (c.minX + c.maxX) * 0.5,
        z: (c.minZ + c.maxZ) * 0.5,
        w: Math.max(0.8, c.maxX - c.minX),
        d: Math.max(0.8, c.maxZ - c.minZ),
        kind: c.kind ?? 'building',
      }));

    this.windAngle = mapId === 'snowy-mountains' ? Math.PI * 0.42 : Math.PI * 0.28;
    this.windSpeed =
      built.config.windBaseSpeed * DIFFICULTY_CONFIGS[this.difficulty].windMultiplier;
  }

  private clearActorsAndProjectiles(): void {
    for (const e of this.enemies) {
      this.scene.remove(e.rig.group);
    }
    this.enemies = [];
    this.enemyHitMeshes = [];

    if (this.allyRig) {
      this.scene.remove(this.allyRig.group);
      this.allyRig = null;
    }

    for (const p of this.projectiles) {
      this.scene.remove(p.mesh);
    }
    this.projectiles = [];

    for (const g of this.grenades) {
      this.scene.remove(g.mesh);
    }
    this.grenades = [];

    for (const dec of this.decals) {
      this.scene.remove(dec);
    }
    this.decals = [];

    this.bulletCam.active = false;
    this.bulletCam.projectile = null;
  }

  private spawnEnemy(pos: Vec3, role: EnemyRole, patrol: Vec3[]): void {
    const rig = buildSoldierRig(role, this.textures);
    rig.group.position.set(pos.x, pos.y, pos.z);
    for (const m of rig.hitMeshes) {
      m.userData.enemyId = this.nextEnemyId;
      this.enemyHitMeshes.push(m);
    }
    this.scene.add(rig.group);

    const maxHp =
      role === 'commander' ? 165 : role === 'sniper' ? 85 : role === 'rifleman' ? 105 : 85;
    this.enemies.push({
      id: this.nextEnemyId++,
      role,
      rig,
      pos: new THREE.Vector3(pos.x, pos.y, pos.z),
      yaw: 0,
      hp: maxHp,
      maxHp,
      state: 'patrol',
      patrol,
      patrolIdx: 0,
      lastKnownPlayerPos: new THREE.Vector3(this.playerPos.x, this.playerPos.y, this.playerPos.z),
      spotTimer: 0,
      timeSinceLastSaw: 99,
      heardShotTimer: 0,
      alertedByAllyTimer: 0,
      fireCooldown: 0.9 + Math.random() * 0.9,
      flashTimer: 0,
      walkPhase: Math.random() * 6.28,
      deadTimer: 0,
      hasCalledBackup: false,
      flankSide: Math.random() > 0.5 ? 1 : -1,
      strafeTimer: 2 + Math.random() * 2,
      aimingAtPlayer: false,
      coverTarget: null,
    });
  }

  private spawnMissionEntities(): void {
    if (!this.currentMap) return;
    this.clearActorsAndProjectiles();

    const mission = MISSION_CONFIGS.find((m) => m.id === this.missionId) ?? MISSION_CONFIGS[0];
    this.maxWaves = mission.waves ?? 1;
    this.wave = 1;

    if (mission.id === 'protect') {
      this.allyRig = buildSoldierRig('ally', this.textures);
      this.allyPos.set(
        this.currentMap.allySpawn.x,
        this.currentMap.allySpawn.y,
        this.currentMap.allySpawn.z
      );
      this.allyRig.group.position.copy(this.allyPos);
      this.allyHp = this.allyMaxHp;
      this.scene.add(this.allyRig.group);
    } else {
      this.allyHp = null;
    }

    const spawns = this.currentMap.enemySpawns;
    const countLimit = mission.id === 'stealth' ? Math.min(6, spawns.length) : spawns.length;
    for (let i = 0; i < countLimit; i++) {
      const s = spawns[i];
      // For stealth mission replace commander with patrol/rifleman if desired
      const role = mission.id === 'survival' && s.role === 'commander' ? 'rifleman' : s.role;
      this.spawnEnemy(s.pos, role, s.patrol);
    }

    this.enemiesTotal =
      mission.id === 'survival' ? this.maxWaves * 5 : this.enemies.length;
  }

  private spawnSurvivalWave(waveNum: number): void {
    if (!this.currentMap) return;
    const spawns = this.currentMap.enemySpawns;
    const waveCount = 5;
    for (let i = 0; i < waveCount; i++) {
      const base = spawns[(i + waveNum) % spawns.length];
      const jitterX = (Math.random() - 0.5) * 6;
      const jitterZ = (Math.random() - 0.5) * 4;
      const px = base.pos.x + jitterX;
      const pz = base.pos.z + jitterZ;
      const py = base.role === 'sniper' ? base.pos.y : this.currentMap.groundHeightAt(px, pz);
      const role: EnemyRole = i === 0 ? 'sniper' : waveNum >= 2 && i === 1 ? 'rifleman' : 'patrol';
      this.spawnEnemy({ x: px, y: py, z: pz }, role, base.patrol);
    }
    this.showCallout(`Wave ${waveNum} approaching`);
  }

  // ---- PUBLIC API FOR REACT SHELL ----

  public setSelection(mapId: MapId, missionId: MissionId, difficulty: DifficultyId): void {
    const mapChanged = mapId !== this.mapId;
    this.missionId = missionId;
    this.difficulty = difficulty;
    if (mapChanged) {
      this.loadMap(mapId);
    } else if (this.currentMap) {
      this.windSpeed =
        this.currentMap.config.windBaseSpeed * DIFFICULTY_CONFIGS[this.difficulty].windMultiplier;
    }
    this.spawnMissionEntities();
    this.pushHud(true);
  }

  public updateSettings(next: GameSettings): void {
    this.settings = { ...next };
    this.audio.setVolume(next.volume, next.muted);
    this.applyGraphicsPixelRatio();
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && next.graphics !== 'low';
    this.sunLight.castShadow = !this.isSoftwareGl && next.graphics !== 'low';
    this.pushHud(true);
  }

  public startMission(fromUserGesture = true): void {
    if (fromUserGesture) {
      this.audio.unlock();
      this.audio.setPaused(false);
    }
    this.keys.clear();
    this.mouseDownLeft = false;
    this.dragLookActive = false;

    if (this.currentMap) {
      this.playerPos.set(
        this.currentMap.playerSpawn.x,
        this.currentMap.playerSpawn.y,
        this.currentMap.playerSpawn.z
      );
      this.yaw = this.currentMap.playerStartYaw;
      this.pitch = 0.02;
    }

    this.playerVel.set(0, 0, 0);
    this.recoilPitchOffset = 0;
    this.recoilYawOffset = 0;
    this.stance = 'stand';
    this.eyeHeight = STANCE_EYE_HEIGHT.stand;
    this.leanCurrent = 0;
    this.grounded = true;
    this.health = this.maxHealth;
    this.stamina = 100;
    this.breath = 100;
    this.holdingBreath = false;
    this.ammo = this.createInitialAmmo();
    this.activeWeaponId = 'sniper';
    this.updateViewmodelVisibility();
    this.reloading = false;
    this.reloadTimer = 0;
    this.fireCooldown = 0.15;
    this.scoped = false;
    this.adsAlpha = 0;
    this.zoomIndex = 0;
    this.elapsedSec = 0;
    this.score = 0;
    this.kills = 0;
    this.headshots = 0;
    this.shotsFired = 0;
    this.shotsHit = 0;
    this.longestShot = 0;
    this.alarmActive = false;
    this.damageFlash = 0;
    this.damageDirectionDeg = null;
    this.pendingDefeatTimer = 0;
    this.hitMarker = 'none';
    this.outcomeTitle = '';
    this.outcomeReason = '';
    this.spawnMissionEntities();

    this.phase = 'playing';
    document.body.dataset.state = 'playing';
    this.callbacks.onPhaseChange('playing');
    this.showCallout(this.getMissionObjectiveText());
    this.pushHud(true);

    // Request pointer lock cleanly only after a real user gesture
    if (fromUserGesture) {
      try {
        this.renderer.domElement.requestPointerLock?.();
      } catch {
        // Fallback click-drag/keyboard look works seamlessly
      }
    }
  }

  public pauseGame(): void {
    if (this.phase !== 'playing') return;
    this.phase = 'paused';
    this.keys.clear();
    this.mouseDownLeft = false;
    this.scoped = false;
    this.audio.setPaused(true);
    try {
      document.exitPointerLock?.();
    } catch {
      // ignore
    }
    document.body.dataset.state = 'paused';
    this.callbacks.onPhaseChange('paused');
    this.pushHud(true);
  }

  public resumeGame(): void {
    if (this.phase !== 'paused') return;
    this.phase = 'playing';
    this.audio.setPaused(false);
    document.body.dataset.state = 'playing';
    this.callbacks.onPhaseChange('playing');
    this.pushHud(true);
    try {
      this.renderer.domElement.requestPointerLock?.();
    } catch {
      // ignore
    }
  }

  public returnToTitle(): void {
    this.phase = 'title';
    this.keys.clear();
    this.mouseDownLeft = false;
    this.scoped = false;
    this.bulletCam.active = false;
    this.audio.setPaused(false);
    try {
      document.exitPointerLock?.();
    } catch {
      // ignore
    }
    this.spawnMissionEntities();
    document.body.dataset.state = 'title';
    this.callbacks.onPhaseChange('title');
    this.pushHud(true);
  }

  public toggleMute(): void {
    this.settings.muted = !this.settings.muted;
    this.audio.setVolume(this.settings.volume, this.settings.muted);
    this.pushHud(true);
  }

  public selectWeapon(id: WeaponId): void {
    if (this.activeWeaponId === id) return;
    this.activeWeaponId = id;
    this.reloading = false;
    this.reloadTimer = 0;
    this.weaponEquipAlpha = 0;
    if (id !== 'sniper' && this.scoped) {
      this.scoped = false;
    }
    this.zoomIndex = 0;
    this.updateViewmodelVisibility();
    this.pushHud(true);
  }

  private updateViewmodelVisibility(): void {
    for (const id of WEAPON_ORDER) {
      const vm = this.viewmodels[id];
      if (vm) vm.group.visible = id === this.activeWeaponId;
    }
  }

  private getMissionObjectiveText(): string {
    const m = MISSION_CONFIGS.find((item) => item.id === this.missionId) ?? MISSION_CONFIGS[0];
    return m.objectiveLabel;
  }

  private showCallout(text: string): void {
    this.calloutText = text;
    this.calloutTimer = 3.0;
  }

  // ---- INPUT BINDING ----

  private onKeyDown = (e: KeyboardEvent) => {
    const code = e.code;
    if (
      code === 'Space' ||
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight'
    ) {
      e.preventDefault();
    }

    if (this.phase === 'title') {
      if (code === 'Enter' || code === 'Space') {
        this.startMission();
      }
      return;
    }

    if (code === 'Escape' || code === 'KeyP') {
      if (this.phase === 'playing') this.pauseGame();
      else if (this.phase === 'paused') this.resumeGame();
      return;
    }

    if (code === 'KeyM') {
      this.toggleMute();
      return;
    }

    if (this.phase !== 'playing') return;

    this.keys.add(code);

    if (code === 'Space') {
      if (this.bulletCam.active) {
        this.bulletCam.active = false;
        this.bulletCam.projectile = null;
        return;
      }
      this.jumpBufferTimer = 0.14;
    }
    if (code === 'KeyC') {
      if (this.stance === 'stand' && this.isSprinting()) {
        // Tactical slide!
        this.stance = 'slide';
        this.slideTimer = 0.62;
        this.slideDir.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
      } else {
        this.stance = this.stance === 'crouch' ? 'stand' : 'crouch';
      }
    }
    if (code === 'KeyZ') {
      this.stance = this.stance === 'prone' ? 'stand' : 'prone';
    }
    if (code === 'KeyR') {
      this.tryStartReload();
    }
    if (code === 'KeyF') {
      this.toggleScope();
    }
    if (code === 'KeyV') {
      this.cycleZoom(1);
    }
    if (code === 'KeyG') {
      this.throwGrenadeQuick();
    }
    if (code === 'Digit1') this.selectWeapon('sniper');
    if (code === 'Digit2') this.selectWeapon('assault');
    if (code === 'Digit3') this.selectWeapon('pistol');
    if (code === 'Digit4') this.selectWeapon('knife');
    if (code === 'Digit5') this.selectWeapon('grenade');
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private onMouseDown = (e: MouseEvent) => {
    if (this.phase !== 'playing') return;
    if ((e.target as HTMLElement)?.closest('button')) return;
    this.audio.unlock();

    if (this.bulletCam.active) {
      this.bulletCam.active = false;
      this.bulletCam.projectile = null;
      return;
    }

    if (e.button === 0) {
      this.mouseDownLeft = true;
      if (!this.pointerLocked) {
        this.dragLookActive = true;
        try {
          this.renderer.domElement.requestPointerLock?.();
        } catch {
          // ignore
        }
      }
      this.tryFireWeapon();
    } else if (e.button === 2) {
      this.toggleScope();
    }
  };

  private onMouseUp = (e: MouseEvent) => {
    if (e.button === 0) {
      this.mouseDownLeft = false;
      this.dragLookActive = false;
    }
  };

  private onMouseMove = (e: MouseEvent) => {
    if (this.phase !== 'playing') return;
    if (!this.pointerLocked && !this.dragLookActive) return;

    const sens = this.scoped
      ? 0.0012 * this.settings.adsSensitivity * (4 / this.getCurrentZoom())
      : 0.0024 * this.settings.sensitivity;
    const inv = this.settings.invertY ? -1 : 1;

    this.yaw -= e.movementX * sens;
    this.pitch = THREE.MathUtils.clamp(
      this.pitch - e.movementY * sens * inv,
      -Math.PI * 0.46,
      Math.PI * 0.46
    );
  };

  private onWheel = (e: WheelEvent) => {
    if (this.phase !== 'playing') return;
    e.preventDefault();
    const dir = e.deltaY > 0 ? 1 : -1;
    if (this.scoped && WEAPON_SPECS[this.activeWeaponId].zoomLevels) {
      this.cycleZoom(-dir);
    } else {
      const idx = WEAPON_ORDER.indexOf(this.activeWeaponId);
      const next = (idx + dir + WEAPON_ORDER.length) % WEAPON_ORDER.length;
      this.selectWeapon(WEAPON_ORDER[next]);
    }
  };

  private onContextMenu = (e: MouseEvent) => {
    if (this.phase === 'playing') e.preventDefault();
  };

  private onPointerLockChange = () => {
    this.pointerLocked = document.pointerLockElement === this.renderer.domElement;
    this.pushHud(true);
  };

  private onBlur = () => {
    this.keys.clear();
    this.mouseDownLeft = false;
    this.dragLookActive = false;
  };

  private onResize = () => {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.weaponCamera.aspect = w / h;
    this.weaponCamera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private bindEvents(): void {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    this.renderer.domElement.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mouseup', this.onMouseUp);
    window.addEventListener('mousemove', this.onMouseMove);
    this.renderer.domElement.addEventListener('wheel', this.onWheel, { passive: false });
    this.renderer.domElement.addEventListener('contextmenu', this.onContextMenu);
    document.addEventListener('pointerlockchange', this.onPointerLockChange);
    window.addEventListener('blur', this.onBlur);
    window.addEventListener('resize', this.onResize);
  }

  // ---- COMBAT & BALLISTICS ----

  private getCurrentZoom(): number {
    const levels = WEAPON_SPECS[this.activeWeaponId].zoomLevels;
    if (!levels || levels.length === 0) return 1;
    return levels[this.zoomIndex % levels.length];
  }

  private toggleScope(): void {
    if (this.activeWeaponId === 'knife' || this.activeWeaponId === 'grenade') return;
    this.scoped = !this.scoped;
    if (this.scoped && this.stance === 'slide') {
      this.stance = 'crouch';
    }
    this.pushHud(true);
  }

  private cycleZoom(delta: number): void {
    const levels = WEAPON_SPECS[this.activeWeaponId].zoomLevels;
    if (!levels || levels.length <= 1) return;
    this.zoomIndex = (this.zoomIndex + delta + levels.length) % levels.length;
    this.pushHud(true);
  }

  private tryStartReload(): void {
    if (this.reloading) return;
    const spec = WEAPON_SPECS[this.activeWeaponId];
    const st = this.ammo[this.activeWeaponId];
    if (spec.melee || spec.throwable || st.mag >= spec.magSize || st.reserve <= 0) return;
    this.reloading = true;
    this.reloadTimer = spec.reloadTime;
    this.scoped = false;
    this.audio.playReload();
    this.pushHud(true);
  }

  private throwGrenadeQuick(): void {
    const gState = this.ammo.grenade;
    if (gState.mag <= 0 || this.fireCooldown > 0) return;
    gState.mag--;
    this.fireCooldown = 0.7;
    this.audio.playWeaponFire('grenade');
    this.spawnGrenadeProjectile();
    this.pushHud(true);
  }

  private spawnGrenadeProjectile(): void {
    const geo = new THREE.SphereGeometry(0.11, 8, 8);
    const mat = new THREE.MeshStandardMaterial({ color: 0x4b5740, roughness: 0.7 });
    const mesh = new THREE.Mesh(geo, mat);
    _euler.set(this.pitch, this.yaw, 0, 'YXZ');
    _dir.set(0, 0, -1).applyEuler(_euler).normalize();
    const start = this.getEyeWorldPos(_v1).addScaledVector(_dir, 0.7);
    mesh.position.copy(start);
    this.scene.add(mesh);

    const vel = _dir.clone().multiplyScalar(22);
    vel.y += 4.2;
    this.grenades.push({ pos: start.clone(), vel, fuse: 2.35, mesh });
    this.alertEnemiesBySound(this.playerPos, 18);
  }

  private tryFireWeapon(): void {
    if (this.reloading || this.fireCooldown > 0 || this.phase !== 'playing') return;
    const spec = WEAPON_SPECS[this.activeWeaponId];
    const state = this.ammo[this.activeWeaponId];

    if (spec.melee) {
      this.fireCooldown = spec.fireInterval;
      this.knifeSwingTimer = 0.28;
      this.audio.playWeaponFire('knife');
      this.performKnifeSlash();
      return;
    }

    if (spec.throwable) {
      if (state.mag <= 0) return;
      state.mag--;
      this.fireCooldown = spec.fireInterval;
      this.audio.playWeaponFire('grenade');
      this.spawnGrenadeProjectile();
      this.pushHud(true);
      return;
    }

    if (state.mag <= 0) {
      this.tryStartReload();
      return;
    }

    state.mag--;
    this.shotsFired++;
    this.fireCooldown = spec.fireInterval;
    if (this.activeWeaponId === 'sniper') {
      this.boltCycleTimer = 0.85;
    }

    // Audio & muzzle flash
    this.audio.playWeaponFire(this.activeWeaponId);
    this.muzzleTimer = 0.055;
    this.muzzleLight.intensity = spec.suppressed ? 1.0 : 4.5;
    const vm = this.viewmodels[this.activeWeaponId];
    if (vm) {
      this.muzzleMesh.position.copy(vm.muzzleOffset);
      this.muzzleMesh.visible = true;
      this.muzzleMesh.scale.setScalar(spec.suppressed ? 0.55 : 1.0 + Math.random() * 0.45);
    }

    // Camera recoil & sway
    const recoilScale = this.stance === 'prone' ? 0.55 : this.stance === 'crouch' ? 0.78 : 1.0;
    this.recoilPitchOffset += spec.recoilPitch * recoilScale;
    this.recoilYawOffset += (Math.random() - 0.5) * 2 * spec.recoilYaw * recoilScale;
    this.trauma = Math.min(1, this.trauma + (this.activeWeaponId === 'sniper' ? 0.36 : 0.14));

    // Compute exact ray direction from eye including spread
    const eye = this.getEyeWorldPos(_v1);
    const spread = this.scoped ? spec.adsSpread : spec.hipSpread;
    _euler.set(
      this.pitch + (Math.random() - 0.5) * spread,
      this.yaw + (Math.random() - 0.5) * spread,
      0,
      'YXZ'
    );
    _dir.set(0, 0, -1).applyEuler(_euler).normalize();

    const mesh = new THREE.Mesh(this.tracerGeo, this.tracerPlayerMat);
    mesh.position.copy(eye).addScaledVector(_dir, 1.2);
    mesh.lookAt(eye.x + _dir.x * 20, eye.y + _dir.y * 20, eye.z + _dir.z * 20);
    this.scene.add(mesh);

    const proj: ActiveProjectile = {
      ballistic: {
        pos: { x: eye.x, y: eye.y, z: eye.z },
        vel: {
          x: _dir.x * spec.muzzleVelocity,
          y: _dir.y * spec.muzzleVelocity,
          z: _dir.z * spec.muzzleVelocity,
        },
        age: 0,
        distanceTraveled: 0,
        gravityScale: spec.gravityScale,
        windSensitivity: spec.windSensitivity,
      },
      weaponId: this.activeWeaponId,
      fromPlayer: true,
      shooterId: -1,
      mesh,
      maxLife: 3.2,
    };
    this.projectiles.push(proj);

    // Check if this sniper shot will deliver a dramatic long-range kill for bullet cam
    if (this.settings.bulletCam && this.activeWeaponId === 'sniper' && !this.isSoftwareGl) {
      const pred = this.predictBulletCamKill(proj);
      if (pred) {
        this.bulletCam.active = true;
        this.bulletCam.projectile = proj;
        this.bulletCam.targetPos.copy(pred.pos);
        this.bulletCam.hitZone = pred.zone;
        this.bulletCam.distance = pred.distance;
        this.bulletCam.timer = 0;
        this.bulletCam.impactHold = 0;
        this.scoped = false;
      }
    }

    // Alert nearby enemies who heard gunshot
    this.alertEnemiesBySound(this.playerPos, spec.soundRadius * DIFFICULTY_CONFIGS[this.difficulty].hearingScale);

    if (state.mag === 0 && state.reserve > 0) {
      this.tryStartReload();
    }
    this.pushHud(true);
  }

  private predictBulletCamKill(
    proj: ActiveProjectile
  ): { pos: THREE.Vector3; zone: HitZone; distance: number } | null {
    let sim: BallisticState = {
      pos: { ...proj.ballistic.pos },
      vel: { ...proj.ballistic.vel },
      age: 0,
      distanceTraveled: 0,
      gravityScale: proj.ballistic.gravityScale,
      windSensitivity: proj.ballistic.windSensitivity,
    };
    const dt = 0.025;
    for (let i = 0; i < 65; i++) {
      const prev = sim.pos;
      sim = stepBallisticProjectile(sim, this.windVel, dt);
      for (const e of this.enemies) {
        if (e.state === 'dead') continue;
        const dx = sim.pos.x - e.pos.x;
        const dz = sim.pos.z - e.pos.z;
        if (dx * dx + dz * dz < 0.72 * 0.72 && sim.pos.y >= e.pos.y && sim.pos.y <= e.pos.y + 1.98) {
          const dist = sim.distanceTraveled;
          if (dist < 38) return null;
          const zone: HitZone = sim.pos.y >= e.pos.y + 1.48 ? 'head' : sim.pos.y >= e.pos.y + 0.85 ? 'torso' : 'limb';
          const dmg = calculateHitDamage('sniper', zone, dist);
          if (dmg >= e.hp) {
            return { pos: new THREE.Vector3(sim.pos.x, sim.pos.y, sim.pos.z), zone, distance: dist };
          }
          return null;
        }
      }
      // Stop if hits terrain
      if (this.currentMap && sim.pos.y <= this.currentMap.groundHeightAt(sim.pos.x, sim.pos.z)) {
        return null;
      }
      // Quick wall check
      if (this.currentMap) {
        for (let c = 0; c < this.currentMap.colliders.length; c++) {
          if (segmentIntersectsAABB(prev, sim.pos, this.currentMap.colliders[c]) !== null) {
            return null;
          }
        }
      }
    }
    return null;
  }

  private performKnifeSlash(): void {
    const eye = this.getEyeWorldPos(_v1);
    _euler.set(this.pitch, this.yaw, 0, 'YXZ');
    _dir.set(0, 0, -1).applyEuler(_euler).normalize();
    let hitAny = false;
    for (const e of this.enemies) {
      if (e.state === 'dead') continue;
      _v2.set(e.pos.x, e.pos.y + 1.2, e.pos.z).sub(eye);
      const dist = _v2.length();
      if (dist <= WEAPON_SPECS.knife.range) {
        _v2.normalize();
        if (_v2.dot(_dir) > 0.55) {
          this.applyEnemyDamage(e, calculateHitDamage('knife', 'torso', dist), 'torso', dist, true);
          hitAny = true;
          break;
        }
      }
    }
    if (hitAny) {
      this.shotsHit++;
      this.shotsFired++;
    }
  }

  private alertEnemiesBySound(origin: THREE.Vector3, radius: number): void {
    const rSq = radius * radius;
    for (const e of this.enemies) {
      if (e.state === 'dead') continue;
      const distSq = e.pos.distanceToSquared(origin);
      if (distSq <= rSq) {
        e.heardShotTimer = 7.5;
        e.lastKnownPlayerPos.copy(origin);
      }
    }
  }

  private applyEnemyDamage(
    enemy: EnemyActor,
    amount: number,
    zone: HitZone,
    distance: number,
    silent = false
  ): void {
    if (enemy.state === 'dead') return;
    enemy.hp -= amount;
    enemy.flashTimer = 0.085;
    enemy.lastKnownPlayerPos.copy(this.playerPos);
    enemy.heardShotTimer = 8;

    const killed = enemy.hp <= 0;
    this.hitMarker = killed ? 'kill' : zone === 'head' ? 'head' : 'body';
    this.hitMarkerTimer = killed ? 0.34 : 0.2;
    this.audio.playHitMarker(zone === 'head', killed);

    // Hitstop on crisp sniper/kill impacts
    if (killed || zone === 'head') {
      this.hitstopTimer = this.activeWeaponId === 'sniper' ? 0.055 : 0.032;
    }

    // Spawn tactical spark/dust hit burst (non-graphic)
    this.spawnBurst(
      _v3.set(enemy.pos.x, enemy.pos.y + (zone === 'head' ? 1.65 : 1.15), enemy.pos.z),
      killed ? 14 : 6,
      zone === 'head' ? 0xffd27a : 0xd6cfc2
    );

    if (killed) {
      enemy.hp = 0;
      enemy.state = 'dead';
      enemy.deadTimer = 0.001;
      enemy.aimingAtPlayer = false;
      if (enemy.rig.glintSprite) enemy.rig.glintSprite.visible = false;

      this.kills++;
      if (zone === 'head') this.headshots++;
      if (distance > this.longestShot) this.longestShot = Math.round(distance);
      const bonus = calculateKillScore({
        role: enemy.role,
        zone,
        distance,
        undetected: !this.alarmActive,
        scoreMultiplier: DIFFICULTY_CONFIGS[this.difficulty].scoreMultiplier,
      });
      this.score += bonus;
      this.showCallout(
        enemy.role === 'commander'
          ? `Target neutralized · ${Math.round(distance)}m`
          : zone === 'head'
          ? `Headshot · ${Math.round(distance)}m`
          : `Hostile neutralized · ${Math.round(distance)}m`
      );
      this.checkWaveAndOutcome();
    } else if (!silent && !enemy.hasCalledBackup) {
      enemy.hasCalledBackup = true;
      this.callBackupNear(enemy.pos);
    }
  }

  private callBackupNear(pos: THREE.Vector3): void {
    for (const other of this.enemies) {
      if (other.state === 'dead') continue;
      if (other.pos.distanceTo(pos) < 34) {
        other.alertedByAllyTimer = 8.0;
        other.lastKnownPlayerPos.copy(this.playerPos);
      }
    }
  }

  private spawnBurst(origin: THREE.Vector3, count: number, colorHex: number): void {
    let spawned = 0;
    for (let i = 0; i < this.particlePool.length && spawned < count; i++) {
      const p = this.particlePool[i];
      if (p.active) continue;
      p.active = true;
      p.life = 0;
      p.maxLife = 0.35 + Math.random() * 0.35;
      p.mesh.position.copy(origin);
      (p.mesh.material as THREE.MeshBasicMaterial).color.setHex(colorHex);
      p.mesh.scale.setScalar(0.5 + Math.random() * 0.9);
      p.mesh.visible = true;
      p.vel.set(
        (Math.random() - 0.5) * 6.5,
        1.2 + Math.random() * 4.5,
        (Math.random() - 0.5) * 6.5
      );
      spawned++;
    }
  }

  private addImpactDecal(pos: Vec3): void {
    const mesh = new THREE.Mesh(this.decalGeo, this.decalMat);
    mesh.position.set(pos.x, pos.y + 0.03, pos.z);
    mesh.lookAt(this.playerPos.x, pos.y + 0.03, this.playerPos.z);
    this.scene.add(mesh);
    this.decals.push(mesh);
    if (this.decals.length > 36) {
      const old = this.decals.shift()!;
      this.scene.remove(old);
    }
  }

  // ---- SIMULATION UPDATE ----

  private isSprinting(): boolean {
    return (
      this.keys.has('ShiftLeft') &&
      !this.scoped &&
      this.stance === 'stand' &&
      this.stamina > 8 &&
      (this.keys.has('KeyW') || this.keys.has('ArrowUp'))
    );
  }

  private getEyeWorldPos(out: THREE.Vector3): THREE.Vector3 {
    const leanOffset = this.leanCurrent * 0.42;
    const rightX = Math.cos(this.yaw);
    const rightZ = -Math.sin(this.yaw);
    return out.set(
      this.playerPos.x + rightX * leanOffset,
      this.playerPos.y + this.eyeHeight + this.landDip,
      this.playerPos.z + rightZ * leanOffset
    );
  }

  private stepWind(dt: number): void {
    if (!this.currentMap) return;
    this.windGustPhase += dt * 0.35;
    const base =
      this.currentMap.config.windBaseSpeed * DIFFICULTY_CONFIGS[this.difficulty].windMultiplier;
    const gust = Math.sin(this.windGustPhase) * 0.25 + Math.sin(this.windGustPhase * 2.1) * 0.1;
    this.windSpeed = Math.max(0.5, base * (1 + gust));
    this.windAngle += Math.sin(this.windGustPhase * 0.4) * dt * 0.04;
    this.windVel.x = Math.cos(this.windAngle) * this.windSpeed;
    this.windVel.z = Math.sin(this.windAngle) * this.windSpeed;
    this.audio.setWindIntensity(this.windSpeed / 9);
  }

  private stepWeather(dt: number): void {
    if (!this.currentMap) return;
    const attr = this.currentMap.weatherPoints.geometry.attributes.position as THREE.BufferAttribute;
    const isSnow = this.currentMap.config.weatherType === 'snow';
    const fallSpeed = isSnow ? 3.2 : 0.45;
    const wx = this.windVel.x * (isSnow ? 0.55 : 0.35);
    const wz = this.windVel.z * (isSnow ? 0.55 : 0.35);

    for (let i = 0; i < attr.count; i++) {
      let x = attr.getX(i) + wx * dt;
      let y = attr.getY(i) - fallSpeed * dt;
      let z = attr.getZ(i) + wz * dt;
      if (y < 0.2) y = 42;
      if (x > 95) x = -95;
      else if (x < -95) x = 95;
      if (z > 95) z = -95;
      else if (z < -95) z = 95;
      attr.setXYZ(i, x, y, z);
    }
    attr.needsUpdate = true;
  }

  private stepPlayer(dt: number): void {
    if (!this.currentMap) return;

    // Input direction
    let moveFwd = 0;
    let moveRight = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) moveFwd += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) moveFwd -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) moveRight += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) moveRight -= 1;

    // Lean target
    const leanTarget = (this.keys.has('KeyE') ? 1 : 0) - (this.keys.has('KeyQ') ? 1 : 0);
    this.leanCurrent = THREE.MathUtils.damp(this.leanCurrent, leanTarget, 10, dt);

    // Slide decay
    if (this.stance === 'slide') {
      this.slideTimer -= dt;
      if (this.slideTimer <= 0) {
        this.stance = 'crouch';
      }
    }

    const sprinting = this.isSprinting();
    if (sprinting && (moveFwd !== 0 || moveRight !== 0)) {
      this.stamina = Math.max(0, this.stamina - dt * 22);
    } else {
      this.stamina = Math.min(100, this.stamina + dt * 16);
    }

    // Breath holding while scoped
    this.holdingBreath = this.scoped && this.keys.has('ShiftLeft') && this.breath > 2;
    if (this.holdingBreath) {
      this.breath = Math.max(0, this.breath - dt * 26);
      this.heartbeatTimer -= dt;
      if (this.heartbeatTimer <= 0) {
        this.audio.playHeartbeat();
        this.heartbeatTimer = 0.85;
      }
    } else {
      this.breath = Math.min(100, this.breath + dt * 19);
      this.heartbeatTimer = 0.1;
    }

    const speedBase =
      this.stance === 'prone'
        ? 2.2
        : this.stance === 'crouch'
        ? 3.8
        : sprinting
        ? 8.4
        : 5.5;
    const speed = this.scoped ? speedBase * 0.56 : speedBase;

    _dir.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    _right.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));

    if (this.stance === 'slide') {
      const slideSpeed = 9.2 * Math.max(0.2, this.slideTimer / 0.62);
      this.playerVel.x = this.slideDir.x * slideSpeed;
      this.playerVel.z = this.slideDir.z * slideSpeed;
    } else {
      const wishLen = Math.hypot(moveFwd, moveRight);
      if (wishLen > 0) {
        const nx = (moveFwd * _dir.x + moveRight * _right.x) / wishLen;
        const nz = (moveFwd * _dir.z + moveRight * _right.z) / wishLen;
        this.playerVel.x = THREE.MathUtils.damp(this.playerVel.x, nx * speed, 14, dt);
        this.playerVel.z = THREE.MathUtils.damp(this.playerVel.z, nz * speed, 14, dt);
      } else {
        this.playerVel.x = THREE.MathUtils.damp(this.playerVel.x, 0, 14, dt);
        this.playerVel.z = THREE.MathUtils.damp(this.playerVel.z, 0, 14, dt);
      }
    }

    // Coyote time & jump buffer
    if (this.grounded) this.coyoteTimer = 0.12;
    else this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);

    if (this.jumpBufferTimer > 0) {
      this.jumpBufferTimer -= dt;
      if (this.canClimb) {
        // Vault / climb onto low obstacle
        this.playerPos.y = this.climbTargetY + 0.05;
        this.playerVel.y = 2.6;
        this.grounded = false;
        this.jumpBufferTimer = 0;
        this.audio.playFootstep(true, this.mapId !== 'ruined-city');
      } else if (this.coyoteTimer > 0) {
        if (this.stance !== 'stand') this.stance = 'stand';
        this.playerVel.y = 5.6;
        this.grounded = false;
        this.coyoteTimer = 0;
        this.jumpBufferTimer = 0;
        this.audio.playFootstep(true, this.mapId !== 'ruined-city');
      }
    }

    // Gravity
    this.playerVel.y -= 14.5 * dt;

    const nextPos: Vec3 = {
      x: this.playerPos.x + this.playerVel.x * dt,
      y: this.playerPos.y + this.playerVel.y * dt,
      z: this.playerPos.z + this.playerVel.z * dt,
    };

    // Keep within natural outdoor valley perimeter
    const distFromOrigin = Math.hypot(nextPos.x, nextPos.z);
    if (distFromOrigin > this.currentMap.boundaryRadius) {
      const pull = this.currentMap.boundaryRadius / distFromOrigin;
      nextPos.x *= pull;
      nextPos.z *= pull;
    }

    const groundY = this.currentMap.groundHeightAt(nextPos.x, nextPos.z);
    const bodyH = STANCE_BODY_HEIGHT[this.stance];
    const col = resolveCylinderCollisions(nextPos, PLAYER_RADIUS, bodyH, this.currentMap.colliders);

    const wasGrounded = this.grounded;
    this.playerPos.set(col.pos.x, col.pos.y, col.pos.z);
    this.canClimb = col.canClimb;
    this.climbTargetY = col.climbTargetY;

    if (this.playerPos.y <= groundY) {
      if (!wasGrounded && this.playerVel.y < -4.5) {
        this.landDip = -0.14;
        this.audio.playFootstep(true, this.mapId !== 'ruined-city');
      }
      this.playerPos.y = groundY;
      this.playerVel.y = 0;
      this.grounded = true;
    } else if (col.grounded && this.playerVel.y <= 0) {
      this.playerVel.y = 0;
      this.grounded = true;
    } else {
      this.grounded = false;
    }

    // Eye height damping
    this.eyeHeight = THREE.MathUtils.damp(this.eyeHeight, STANCE_EYE_HEIGHT[this.stance], 12, dt);
    this.landDip = THREE.MathUtils.damp(this.landDip, 0, 14, dt);

    // Distance-synced head bob & footsteps
    const horizSpeed = Math.hypot(this.playerVel.x, this.playerVel.z);
    if (this.grounded && horizSpeed > 0.6 && this.stance !== 'slide') {
      this.headBobPhase += horizSpeed * dt * 1.95;
      this.footstepAccum += horizSpeed * dt;
      const stepStride = sprinting ? 2.55 : 1.9;
      if (this.footstepAccum >= stepStride) {
        this.footstepAccum = 0;
        this.audio.playFootstep(sprinting, this.mapId !== 'ruined-city');
      }
    }

    // Recoil recovery & weapon timers
    this.recoilPitchOffset = THREE.MathUtils.damp(this.recoilPitchOffset, 0, 10, dt);
    this.recoilYawOffset = THREE.MathUtils.damp(this.recoilYawOffset, 0, 10, dt);
    this.fireCooldown = Math.max(0, this.fireCooldown - dt);
    this.trauma = Math.max(0, this.trauma - dt * 1.65);

    if (this.reloading) {
      this.reloadTimer -= dt;
      if (this.reloadTimer <= 0) {
        const cur = this.ammo[this.activeWeaponId];
        const res = performReload(this.activeWeaponId, cur.mag, cur.reserve);
        cur.mag = res.mag;
        cur.reserve = res.reserve;
        this.reloading = false;
      }
    }

    // Continuous automatic weapon fire when held
    if (this.mouseDownLeft && WEAPON_SPECS[this.activeWeaponId].automatic) {
      this.tryFireWeapon();
    }

    this.adsAlpha = THREE.MathUtils.damp(this.adsAlpha, this.scoped ? 1 : 0, 14, dt);
    this.weaponEquipAlpha = THREE.MathUtils.damp(this.weaponEquipAlpha, 1, 11, dt);
    this.boltCycleTimer = Math.max(0, this.boltCycleTimer - dt);
    this.knifeSwingTimer = Math.max(0, this.knifeSwingTimer - dt);
  }

  private stepProjectiles(dt: number): void {
    if (!this.currentMap) return;

    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      const prev = { ...p.ballistic.pos };
      p.ballistic = stepBallisticProjectile(p.ballistic, this.windVel, dt);
      p.mesh.position.set(p.ballistic.pos.x, p.ballistic.pos.y, p.ballistic.pos.z);
      p.mesh.lookAt(
        p.ballistic.pos.x + p.ballistic.vel.x,
        p.ballistic.pos.y + p.ballistic.vel.y,
        p.ballistic.pos.z + p.ballistic.vel.z
      );

      let remove = p.ballistic.age >= p.maxLife;

      // Ground collision
      const groundY = this.currentMap.groundHeightAt(p.ballistic.pos.x, p.ballistic.pos.z);
      if (!remove && p.ballistic.pos.y <= groundY) {
        this.spawnBurst(_v1.set(p.ballistic.pos.x, groundY + 0.08, p.ballistic.pos.z), 5, 0xbab1a0);
        this.addImpactDecal({ x: p.ballistic.pos.x, y: groundY, z: p.ballistic.pos.z });
        remove = true;
      }

      // Solid obstacle collision
      if (!remove) {
        for (let c = 0; c < this.currentMap.colliders.length; c++) {
          const t = segmentIntersectsAABB(prev, p.ballistic.pos, this.currentMap.colliders[c]);
          if (t !== null) {
            const hx = prev.x + (p.ballistic.pos.x - prev.x) * t;
            const hy = prev.y + (p.ballistic.pos.y - prev.y) * t;
            const hz = prev.z + (p.ballistic.pos.z - prev.z) * t;
            this.spawnBurst(_v1.set(hx, hy, hz), 6, 0xd4ccbd);
            this.addImpactDecal({ x: hx, y: hy, z: hz });
            remove = true;
            break;
          }
        }
      }

      // Actor collision
      if (!remove && p.fromPlayer) {
        for (const e of this.enemies) {
          if (e.state === 'dead') continue;
          const hit = this.checkSegmentHitSoldier(prev, p.ballistic.pos, e.pos);
          if (hit) {
            this.shotsHit++;
            const dmg = calculateHitDamage(p.weaponId, hit.zone, p.ballistic.distanceTraveled);
            this.applyEnemyDamage(e, dmg, hit.zone, p.ballistic.distanceTraveled);
            if (this.bulletCam.projectile === p) {
              this.bulletCam.impactHold = 0.72;
            }
            remove = true;
            break;
          }
        }
      } else if (!remove && !p.fromPlayer) {
        // Check hit on player
        const bodyH = STANCE_BODY_HEIGHT[this.stance];
        const dx = p.ballistic.pos.x - this.playerPos.x;
        const dz = p.ballistic.pos.z - this.playerPos.z;
        if (
          dx * dx + dz * dz < 0.55 * 0.55 &&
          p.ballistic.pos.y >= this.playerPos.y &&
          p.ballistic.pos.y <= this.playerPos.y + bodyH
        ) {
          const base = p.weaponId === 'sniper' ? 30 : 12;
          const dmg = Math.round(base * DIFFICULTY_CONFIGS[this.difficulty].damageScale);
          this.damagePlayer(dmg, prev);
          remove = true;
        }
        // Check hit on ally
        if (!remove && this.allyHp !== null && this.allyHp > 0) {
          const adx = p.ballistic.pos.x - this.allyPos.x;
          const adz = p.ballistic.pos.z - this.allyPos.z;
          if (
            adx * adx + adz * adz < 0.65 * 0.65 &&
            p.ballistic.pos.y >= this.allyPos.y &&
            p.ballistic.pos.y <= this.allyPos.y + 1.9
          ) {
            this.allyHp = Math.max(0, this.allyHp - 11);
            this.spawnBurst(_v1.set(this.allyPos.x, this.allyPos.y + 1.2, this.allyPos.z), 4, 0x93c5fd);
            remove = true;
            this.checkWaveAndOutcome();
          }
        }
      }

      if (remove) {
        this.scene.remove(p.mesh);
        this.projectiles.splice(i, 1);
      }
    }
  }

  private checkSegmentHitSoldier(
    a: Vec3,
    b: Vec3,
    soldierPos: THREE.Vector3
  ): { zone: HitZone } | null {
    const midX = (a.x + b.x) * 0.5;
    const midY = (a.y + b.y) * 0.5;
    const midZ = (a.z + b.z) * 0.5;
    const box: { minX: number; minY: number; minZ: number; maxX: number; maxY: number; maxZ: number } = {
      minX: soldierPos.x - 0.52,
      minY: soldierPos.y,
      minZ: soldierPos.z - 0.52,
      maxX: soldierPos.x + 0.52,
      maxY: soldierPos.y + 1.98,
      maxZ: soldierPos.z + 0.52,
    };
    const t = segmentIntersectsAABB(a, b, box);
    if (t === null) return null;
    const hitY = a.y + (b.y - a.y) * t || midY;
    void midX;
    void midZ;
    const relY = hitY - soldierPos.y;
    const zone: HitZone = relY >= 1.48 ? 'head' : relY >= 0.82 ? 'torso' : 'limb';
    return { zone };
  }

  private stepGrenades(dt: number): void {
    if (!this.currentMap) return;
    for (let i = this.grenades.length - 1; i >= 0; i--) {
      const g = this.grenades[i];
      g.fuse -= dt;
      g.vel.y -= 9.81 * dt;
      g.pos.addScaledVector(g.vel, dt);
      const gy = this.currentMap.groundHeightAt(g.pos.x, g.pos.z) + 0.12;
      if (g.pos.y < gy) {
        g.pos.y = gy;
        g.vel.y *= -0.4;
        g.vel.x *= 0.72;
        g.vel.z *= 0.72;
      }
      g.mesh.position.copy(g.pos);
      g.mesh.rotation.x += dt * 7;

      if (g.fuse <= 0) {
        this.audio.playExplosion();
        this.trauma = Math.min(1, this.trauma + 0.65);
        this.spawnBurst(g.pos, 26, 0xffaa44);
        this.addImpactDecal({ x: g.pos.x, y: gy - 0.08, z: g.pos.z });
        this.alertEnemiesBySound(g.pos, 130);

        for (const e of this.enemies) {
          if (e.state === 'dead') continue;
          const dist = e.pos.distanceTo(g.pos);
          const dmg = calculateHitDamage('grenade', 'torso', dist);
          if (dmg > 0) this.applyEnemyDamage(e, dmg, 'torso', dist);
        }
        const playerDist = this.playerPos.distanceTo(g.pos);
        if (playerDist < 7.5) {
          this.damagePlayer(Math.round(calculateHitDamage('grenade', 'torso', playerDist) * 0.45), g.pos);
        }

        this.scene.remove(g.mesh);
        this.grenades.splice(i, 1);
      }
    }
  }

  private damagePlayer(amount: number, fromPos: Vec3): void {
    if (this.phase !== 'playing' || amount <= 0) return;
    this.health = Math.max(0, this.health - amount);
    this.damageFlash = 0.85;
    this.trauma = Math.min(1, this.trauma + 0.34);
    this.audio.playPlayerHurt();

    const toAttacker = vectorToCompassDeg(fromPos.x - this.playerPos.x, fromPos.z - this.playerPos.z);
    const playerHeading = ((-this.yaw * 180) / Math.PI + 360) % 360;
    this.damageDirectionDeg = (toAttacker - playerHeading + 360) % 360;
    this.damageDirTimer = 1.6;

    if (this.health <= 0 && this.pendingDefeatTimer <= 0) {
      this.pendingDefeatTimer = 0.52;
      this.outcomeTitle = 'Operator Down';
      this.outcomeReason = 'Overwhelmed by hostile fire.';
    }
    this.pushHud(true);
  }

  private hasLineOfSight(from: Vec3, to: Vec3): boolean {
    if (!this.currentMap) return true;
    for (let i = 0; i < this.currentMap.colliders.length; i++) {
      const box = this.currentMap.colliders[i];
      if (box.maxY - box.minY < 1.25) continue;
      if (segmentIntersectsAABB(from, to, box) !== null) return false;
    }
    return true;
  }

  private stepEnemies(dt: number): void {
    const diff = DIFFICULTY_CONFIGS[this.difficulty];
    const mission = MISSION_CONFIGS.find((m) => m.id === this.missionId) ?? MISSION_CONFIGS[0];
    const eye = this.getEyeWorldPos(_v1);
    let activeShooters = 0;
    const maxConcurrentShooters = this.difficulty === 'veteran' ? 3 : 2;

    for (const e of this.enemies) {
      if (e.state === 'dead') {
        e.deadTimer = Math.min(1, e.deadTimer + dt * 2.4);
        e.rig.bodyPivot.rotation.x = THREE.MathUtils.damp(e.rig.bodyPivot.rotation.x, Math.PI * 0.48, 8, dt);
        e.rig.group.position.y = e.pos.y - e.deadTimer * 0.08;
        continue;
      }

      // Hit flash feedback
      if (e.flashTimer > 0) {
        e.flashTimer -= dt;
        e.rig.materials.forEach((m) => m.emissive.setHex(e.flashTimer > 0 ? 0x6b5c42 : 0x000000));
      }

      e.heardShotTimer = Math.max(0, e.heardShotTimer - dt);
      e.alertedByAllyTimer = Math.max(0, e.alertedByAllyTimer - dt);
      e.fireCooldown = Math.max(0, e.fireCooldown - dt);

      const eEye: Vec3 = { x: e.pos.x, y: e.pos.y + 1.55, z: e.pos.z };
      const targetPos =
        mission.id === 'protect' && this.allyHp !== null && this.allyHp > 0 && Math.random() < 0.35
          ? { x: this.allyPos.x, y: this.allyPos.y + 1.2, z: this.allyPos.z }
          : { x: eye.x, y: eye.y - 0.15, z: eye.z };

      const distToPlayer = Math.hypot(eye.x - e.pos.x, eye.z - e.pos.z);
      const canSee =
        distToPlayer < (e.role === 'sniper' ? 145 : 88) &&
        this.hasLineOfSight(eEye, { x: eye.x, y: eye.y, z: eye.z });

      if (canSee) {
        e.timeSinceLastSaw = 0;
        e.spotTimer += dt;
        e.lastKnownPlayerPos.copy(this.playerPos);
        if (mission.id === 'stealth' && e.spotTimer > diff.reactionTime + 0.55) {
          this.alarmActive = true;
          this.checkWaveAndOutcome();
        }
        if (e.spotTimer > diff.reactionTime && !e.hasCalledBackup) {
          e.hasCalledBackup = true;
          this.callBackupNear(e.pos);
        }
      } else {
        e.timeSinceLastSaw += dt;
        e.spotTimer = Math.max(0, e.spotTimer - dt * 0.6);
      }

      e.state = evaluateEnemyAIState({
        currentState: e.state,
        role: e.role,
        hpRatio: e.hp / e.maxHp,
        canSeePlayer: canSee,
        heardShotRecently: e.heardShotTimer > 0,
        distToPlayer,
        timeSinceLastSaw: e.timeSinceLastSaw,
        alertedByAlly: e.alertedByAllyTimer > 0,
      });

      let moveSpeed = 0;
      let moveTarget: Vec3 | null = null;
      let lookTarget: Vec3 = e.lastKnownPlayerPos;

      if (e.state === 'patrol' && e.patrol.length > 0 && e.role !== 'sniper') {
        const wp = e.patrol[e.patrolIdx % e.patrol.length];
        moveTarget = wp;
        lookTarget = wp;
        moveSpeed = 1.9;
        if (Math.hypot(wp.x - e.pos.x, wp.z - e.pos.z) < 1.2) {
          e.patrolIdx = (e.patrolIdx + 1) % e.patrol.length;
        }
      } else if (e.state === 'search') {
        if (e.role !== 'sniper') {
          moveTarget = e.lastKnownPlayerPos;
          moveSpeed = 3.1;
        }
        lookTarget = e.lastKnownPlayerPos;
      } else if (e.state === 'cover' && this.currentMap && this.currentMap.coverNodes.length > 0) {
        if (!e.coverTarget) {
          let best = this.currentMap.coverNodes[0];
          let bestD = Infinity;
          for (const node of this.currentMap.coverNodes) {
            const d = Math.hypot(node.x - e.pos.x, node.z - e.pos.z);
            if (d < bestD && d > 2) {
              bestD = d;
              best = node;
            }
          }
          e.coverTarget = new THREE.Vector3(best.x, best.y, best.z);
        }
        moveTarget = e.coverTarget;
        moveSpeed = 4.2;
        lookTarget = e.lastKnownPlayerPos;
      } else if (e.state === 'flank' && e.role !== 'sniper') {
        e.strafeTimer -= dt;
        if (e.strafeTimer <= 0) {
          e.strafeTimer = 2.4;
          e.flankSide *= -1;
        }
        const dx = this.playerPos.x - e.pos.x;
        const dz = this.playerPos.z - e.pos.z;
        const len = Math.max(0.01, Math.hypot(dx, dz));
        const perpX = (-dz / len) * e.flankSide;
        const perpZ = (dx / len) * e.flankSide;
        moveTarget = { x: e.pos.x + perpX * 8, y: e.pos.y, z: e.pos.z + perpZ * 8 };
        moveSpeed = 3.8;
        lookTarget = this.playerPos;
      } else if (e.state === 'combat') {
        lookTarget = targetPos;
        if (mission.id === 'protect' && this.allyHp !== null && e.role !== 'sniper' && distToPlayer > 14) {
          moveTarget = this.allyPos;
          moveSpeed = 2.8;
        }
      }

      // Move actor smoothly with ground snapping & wall clamping
      if (moveTarget && moveSpeed > 0 && this.currentMap) {
        const dx = moveTarget.x - e.pos.x;
        const dz = moveTarget.z - e.pos.z;
        const d = Math.hypot(dx, dz);
        if (d > 0.6) {
          const stepX = e.pos.x + (dx / d) * moveSpeed * dt;
          const stepZ = e.pos.z + (dz / d) * moveSpeed * dt;
          const resolved = resolveCylinderCollisions(
            { x: stepX, y: e.pos.y, z: stepZ },
            0.42,
            1.8,
            this.currentMap.colliders
          );
          e.pos.x = resolved.pos.x;
          e.pos.z = resolved.pos.z;
          e.pos.y = this.currentMap.groundHeightAt(e.pos.x, e.pos.z);
          e.walkPhase += moveSpeed * dt * 2.8;
        }
      }

      // Smooth facing rotation
      const targetYaw = Math.atan2(-(lookTarget.x - e.pos.x), -(lookTarget.z - e.pos.z));
      e.yaw += normalizeAngleDiff(targetYaw, e.yaw) * Math.min(1, dt * 6.5);
      e.rig.group.position.copy(e.pos);
      e.rig.group.rotation.y = e.yaw;

      // Leg stride animation
      const swing = moveSpeed > 0.2 ? Math.sin(e.walkPhase) * 0.45 : 0;
      e.rig.leftLeg.rotation.x = swing;
      e.rig.rightLeg.rotation.x = -swing;

      // Sniper scope glint visibility (core telegraph!)
      e.aimingAtPlayer = e.state === 'combat' && canSee;
      if (e.rig.glintSprite) {
        const showGlint = e.role === 'sniper' && (e.aimingAtPlayer || distToPlayer < 130);
        e.rig.glintSprite.visible = showGlint;
        if (showGlint) {
          const pulse = 0.85 + Math.sin(performance.now() * 0.008 + e.id) * 0.22;
          const distScale = THREE.MathUtils.clamp(distToPlayer / 60, 0.75, 1.9);
          e.rig.glintSprite.scale.set(pulse * distScale, pulse * distScale, 1);
        }
      }

      // Enemy firing with fair attack token pool
      if (
        e.aimingAtPlayer &&
        e.spotTimer >= diff.reactionTime &&
        e.fireCooldown <= 0 &&
        activeShooters < maxConcurrentShooters
      ) {
        activeShooters++;
        e.fireCooldown = e.role === 'sniper' ? 2.85 + Math.random() * 0.9 : 1.15 + Math.random() * 0.85;
        this.fireEnemyProjectile(e, targetPos, distToPlayer);
      }
    }
  }

  private fireEnemyProjectile(e: EnemyActor, target: Vec3, dist: number): void {
    const diff = DIFFICULTY_CONFIGS[this.difficulty];
    const spread = computeEnemyAccuracySpread(diff, e.role, this.stance, dist);
    const start = { x: e.pos.x, y: e.pos.y + 1.48, z: e.pos.z };
    _dir
      .set(target.x - start.x, target.y - start.y, target.z - start.z)
      .normalize();
    _dir.x += (Math.random() - 0.5) * spread * 2;
    _dir.y += (Math.random() - 0.5) * spread * 1.4;
    _dir.z += (Math.random() - 0.5) * spread * 2;
    _dir.normalize();

    const speed = e.role === 'sniper' ? 145 : 95;
    const mesh = new THREE.Mesh(this.tracerGeo, this.tracerEnemyMat);
    mesh.position.set(start.x, start.y, start.z);
    mesh.lookAt(start.x + _dir.x * 10, start.y + _dir.y * 10, start.z + _dir.z * 10);
    this.scene.add(mesh);

    this.projectiles.push({
      ballistic: {
        pos: start,
        vel: { x: _dir.x * speed, y: _dir.y * speed, z: _dir.z * speed },
        age: 0,
        distanceTraveled: 0,
        gravityScale: 0.25,
        windSensitivity: 0.2,
      },
      weaponId: e.role === 'sniper' ? 'sniper' : 'assault',
      fromPlayer: false,
      shooterId: e.id,
      mesh,
      maxLife: 2.2,
    });

    // Stereo pan for directional gunfire audio
    const rightX = Math.cos(this.yaw);
    const rightZ = -Math.sin(this.yaw);
    const pan =
      ((start.x - this.playerPos.x) * rightX + (start.z - this.playerPos.z) * rightZ) /
      Math.max(10, dist);
    this.audio.playEnemyShot(pan, dist);
  }

  private checkWaveAndOutcome(): void {
    const mission = MISSION_CONFIGS.find((m) => m.id === this.missionId) ?? MISSION_CONFIGS[0];
    const commander = this.enemies.find((e) => e.role === 'commander');
    const alive = this.enemies.filter((e) => e.state !== 'dead').length;

    if (mission.id === 'survival' && alive === 0 && this.wave < this.maxWaves) {
      this.wave++;
      this.spawnSurvivalWave(this.wave);
      return;
    }

    const res = evaluateMissionOutcome({
      mission,
      playerHp: this.health,
      allyHp: this.allyHp,
      commanderAlive: commander ? commander.state !== 'dead' : false,
      enemiesKilled: this.kills,
      enemiesTotal: this.enemiesTotal,
      alarmTriggered: this.alarmActive,
      wave: this.wave,
      maxWaves: this.maxWaves,
    });

    if (res === 'victory') {
      this.finishMission(true, 'Mission Complete', mission.objectiveLabel);
    } else if (res === 'defeat') {
      const reason =
        mission.id === 'stealth' && this.alarmActive
          ? 'Alarm triggered by hostile lookout.'
          : mission.id === 'protect' && this.allyHp !== null && this.allyHp <= 0
          ? 'Protected field medic was lost.'
          : 'Operator incapacitated.';
      this.finishMission(false, 'Mission Failed', reason);
    }
  }

  private finishMission(victory: boolean, title: string, reason: string): void {
    if (this.phase === 'victory' || this.phase === 'defeat') return;
    this.phase = victory ? 'victory' : 'defeat';
    this.outcomeTitle = title;
    this.outcomeReason = reason;
    this.scoped = false;
    this.bulletCam.active = false;
    this.keys.clear();
    this.mouseDownLeft = false;
    try {
      document.exitPointerLock?.();
    } catch {
      // ignore
    }

    const key = `${this.mapId}_${this.missionId}`;
    const prevBest = this.bestScores[key] ?? 0;
    if (this.score > prevBest) {
      this.bestScores[key] = this.score;
      try {
        localStorage.setItem('grayline_best_scores', JSON.stringify(this.bestScores));
      } catch {
        // ignore storage quota
      }
    }

    this.audio.playOutcome(victory);
    document.body.dataset.state = 'gameover';
    const accuracy = this.shotsFired > 0 ? Math.round((this.shotsHit / this.shotsFired) * 100) : 0;
    this.callbacks.onPhaseChange(this.phase, {
      victory,
      title,
      reason,
      score: this.score,
      bestScore: Math.max(prevBest, this.score),
      elapsedSec: this.elapsedSec,
      kills: this.kills,
      headshots: this.headshots,
      accuracy,
      longestShot: this.longestShot,
      objectiveSummary: `${this.kills}/${this.enemiesTotal} Hostiles`,
    });
    this.pushHud(true);
  }

  private stepParticles(dt: number): void {
    for (let i = 0; i < this.particlePool.length; i++) {
      const p = this.particlePool[i];
      if (!p.active) continue;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        p.mesh.visible = false;
        continue;
      }
      p.vel.y -= 9.5 * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      const t = 1 - p.life / p.maxLife;
      (p.mesh.material as THREE.MeshBasicMaterial).opacity = t;
      p.mesh.scale.setScalar(t * 0.9);
    }
  }

  // ---- MAIN LOOP ----

  private loop = () => {
    if (this.disposed) return;
    const now = performance.now();
    const rawDt = (now - this.lastFrameTime) / 1000;
    this.lastFrameTime = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

    this.updateFrame(dt);
    this.renderFrame();

    if (this.isSoftwareGl) {
      this.afterDraw(this.loop);
    } else {
      this.frameId = requestAnimationFrame(this.loop);
    }
  };

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private updateFrame(dt: number): void {
    this.stepWind(dt);
    this.stepWeather(dt);

    if (this.phase === 'title') {
      this.titleTourTime += dt;
      const angle = this.titleTourTime * 0.085;
      const cx = Math.sin(angle) * 44;
      const cz = 18 + Math.cos(angle) * 28;
      const cy = 14 + Math.sin(this.titleTourTime * 0.25) * 2.5;
      this.camera.position.set(cx, cy, cz);
      this.camera.lookAt(0, 4.5, -36);
      this.camera.fov = 58;
      this.camera.updateProjectionMatrix();
      // Gently animate patrolling enemies during title tour
      for (const e of this.enemies) {
        if (e.role === 'sniper' && e.rig.glintSprite) {
          e.rig.glintSprite.visible = true;
          const p = 0.8 + Math.sin(this.titleTourTime * 3 + e.id) * 0.35;
          e.rig.glintSprite.scale.set(p * 1.4, p * 1.4, 1);
        }
      }
      return;
    }

    if (this.phase === 'paused' || this.phase === 'victory' || this.phase === 'defeat') {
      return;
    }

    // Active play timers
    this.elapsedSec += dt;
    this.damageFlash = Math.max(0, this.damageFlash - dt * 2.1);
    if (this.hitMarkerTimer > 0) {
      this.hitMarkerTimer -= dt;
      if (this.hitMarkerTimer <= 0) this.hitMarker = 'none';
    }
    if (this.damageDirTimer > 0) {
      this.damageDirTimer -= dt;
      if (this.damageDirTimer <= 0) this.damageDirectionDeg = null;
    }
    if (this.calloutTimer > 0) {
      this.calloutTimer -= dt;
      if (this.calloutTimer <= 0) this.calloutText = null;
    }
    if (this.muzzleTimer > 0) {
      this.muzzleTimer -= dt;
      if (this.muzzleTimer <= 0) {
        this.muzzleMesh.visible = false;
        this.muzzleLight.intensity = 0;
      }
    }

    if (this.pendingDefeatTimer > 0) {
      this.pendingDefeatTimer -= dt;
      if (this.pendingDefeatTimer <= 0) {
        this.finishMission(false, this.outcomeTitle, this.outcomeReason);
      }
    }

    // Hitstop freeze for crisp heavy impact feel
    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      this.stepParticles(dt);
      return;
    }

    // Bullet cam slow motion
    let timeScale = 1.0;
    if (this.bulletCam.active) {
      this.bulletCam.timer += dt;
      if (this.bulletCam.impactHold > 0) {
        this.bulletCam.impactHold -= dt;
        timeScale = 0.25;
        if (this.bulletCam.impactHold <= 0) {
          this.bulletCam.active = false;
          this.bulletCam.projectile = null;
        }
      } else if (this.bulletCam.projectile) {
        timeScale = 0.26;
      } else {
        this.bulletCam.active = false;
      }
    }

    const simDt = dt * timeScale;

    if (!this.bulletCam.active) {
      this.stepPlayer(simDt);
    }
    this.stepProjectiles(simDt);
    this.stepGrenades(simDt);
    this.stepEnemies(simDt);
    this.stepParticles(simDt);

    // Update camera
    if (this.bulletCam.active) {
      const p = this.bulletCam.projectile;
      const focus = p
        ? _v1.set(p.ballistic.pos.x, p.ballistic.pos.y, p.ballistic.pos.z)
        : this.bulletCam.targetPos;
      const backDir = p
        ? _dir.set(p.ballistic.vel.x, p.ballistic.vel.y, p.ballistic.vel.z).normalize()
        : _dir.set(0, 0, -1);
      _right.set(-backDir.z, 0, backDir.x).normalize();
      this.camera.position
        .copy(focus)
        .addScaledVector(backDir, -4.2)
        .addScaledVector(_right, 1.35);
      this.camera.position.y += 0.65;
      this.camera.lookAt(focus);
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 42, 10, dt);
      this.camera.updateProjectionMatrix();
    } else {
      const eye = this.getEyeWorldPos(_v1);
      // Scope breathing sway (reduced significantly when holding breath or prone)
      const swayAmt = this.scoped
        ? (this.holdingBreath ? 0.0005 : this.stance === 'prone' ? 0.0018 : 0.0046)
        : 0;
      const t = this.elapsedSec;
      const swayPitch = Math.sin(t * 1.45) * swayAmt;
      const swayYaw = Math.cos(t * 0.92) * swayAmt * 1.25;

      // Distance-synced head bob
      const horizSpeed = Math.hypot(this.playerVel.x, this.playerVel.z);
      const bobY = this.grounded && !this.scoped ? Math.sin(this.headBobPhase) * 0.032 * Math.min(1, horizSpeed / 5) : 0;

      // Trauma shake
      const shake = this.trauma * this.trauma * 0.032;
      const shakeP = (Math.random() - 0.5) * shake;
      const shakeY = (Math.random() - 0.5) * shake;

      this.camera.position.set(eye.x, eye.y + bobY, eye.z);
      _euler.set(
        this.pitch + this.recoilPitchOffset + swayPitch + shakeP,
        this.yaw + this.recoilYawOffset + swayYaw + shakeY,
        -this.leanCurrent * 0.14 + (this.stance === 'slide' ? -0.07 : 0),
        'YXZ'
      );
      this.camera.quaternion.setFromEuler(_euler);

      const targetFov = this.scoped
        ? 68 / this.getCurrentZoom()
        : this.isSprinting()
        ? 74
        : 68;
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 14, dt);
      this.camera.updateProjectionMatrix();
    }

    // Update viewmodel weapon position/animations
    const bobX = Math.cos(this.headBobPhase * 0.5) * 0.01 * Math.min(1, Math.hypot(this.playerVel.x, this.playerVel.z) / 5);
    const bobW = Math.sin(this.headBobPhase) * 0.012 * Math.min(1, Math.hypot(this.playerVel.x, this.playerVel.z) / 5);
    const equipDrop = (1 - this.weaponEquipAlpha) * -0.28;
    const reloadDrop = this.reloading ? Math.sin(Math.min(1, this.reloadTimer / 1.0) * Math.PI) * -0.18 : 0;
    const swing = this.knifeSwingTimer > 0 ? Math.sin((1 - this.knifeSwingTimer / 0.28) * Math.PI) : 0;

    this.weaponAnchor.position.set(
      THREE.MathUtils.lerp(0.26, 0.0, this.adsAlpha) + bobX - swing * 0.22,
      THREE.MathUtils.lerp(-0.26, -0.075, this.adsAlpha) + bobW + equipDrop + reloadDrop,
      THREE.MathUtils.lerp(-0.26, -0.18, this.adsAlpha) + this.recoilPitchOffset * 0.9 - swing * 0.16
    );
    this.weaponAnchor.rotation.set(
      this.recoilPitchOffset * 1.4 - swing * 0.45 + (this.reloading ? -0.3 : 0),
      THREE.MathUtils.lerp(0.06, 0.0, this.adsAlpha) + swing * 0.55,
      this.reloading ? 0.28 : 0
    );

    const sniperVm = this.viewmodels.sniper;
    if (sniperVm?.boltHandle) {
      const boltAnim = this.boltCycleTimer > 0 ? Math.sin((this.boltCycleTimer / 0.85) * Math.PI) : 0;
      sniperVm.boltHandle.rotation.z = boltAnim * 0.95;
      sniperVm.boltHandle.position.z = -0.06 + boltAnim * 0.07;
    }

    // Throttle React HUD snapshot updates (~12Hz)
    const nowMs = performance.now();
    if (nowMs - this.lastHudPush >= 80) {
      this.lastHudPush = nowMs;
      this.pushHud(false);
    }
  }

  private renderFrame(): void {
    this.renderer.clear();
    this.renderer.render(this.scene, this.camera);
    // Render crisp first-person weapon overlay when playing & not fully inside sniper scope or bullet cam
    if (this.phase === 'playing' && !this.bulletCam.active && !(this.scoped && this.activeWeaponId === 'sniper' && this.adsAlpha > 0.7)) {
      this.renderer.clearDepth();
      this.renderer.render(this.weaponScene, this.weaponCamera);
    }
  }

  private computeRangefinderMeters(): number {
    if (!this.currentMap) return 0;
    _raycaster.setFromCamera(_ndcCenter, this.camera);
    const hits = _raycaster.intersectObjects(this.enemyHitMeshes, false);
    if (hits.length > 0 && hits[0].distance < 320) {
      return Math.round(hits[0].distance);
    }
    const eye = this.getEyeWorldPos(_v1);
    _dir.set(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();
    let closest = 220;
    const far: Vec3 = {
      x: eye.x + _dir.x * 220,
      y: eye.y + _dir.y * 220,
      z: eye.z + _dir.z * 220,
    };
    for (let i = 0; i < this.currentMap.colliders.length; i++) {
      const t = segmentIntersectsAABB(eye, far, this.currentMap.colliders[i]);
      if (t !== null && t * 220 < closest) {
        closest = t * 220;
      }
    }
    return Math.round(closest);
  }

  private pushHud(force: boolean): void {
    if (!force && this.phase === 'title') return;
    const mission = MISSION_CONFIGS.find((m) => m.id === this.missionId) ?? MISSION_CONFIGS[0];
    const spec = WEAPON_SPECS[this.activeWeaponId];
    const commander = this.enemies.find((e) => e.role === 'commander' && e.state !== 'dead');
    const firstAlive = this.enemies.find((e) => e.state !== 'dead');
    const objActor = commander ?? (mission.id === 'protect' && this.allyHp !== null ? null : firstAlive);

    let objBearing: number | null = null;
    let objDist: number | null = null;
    if (objActor) {
      objBearing = vectorToCompassDeg(objActor.pos.x - this.playerPos.x, objActor.pos.z - this.playerPos.z);
      objDist = Math.round(Math.hypot(objActor.pos.x - this.playerPos.x, objActor.pos.z - this.playerPos.z));
    } else if (mission.id === 'protect' && this.allyHp !== null) {
      objBearing = vectorToCompassDeg(this.allyPos.x - this.playerPos.x, this.allyPos.z - this.playerPos.z);
      objDist = Math.round(Math.hypot(this.allyPos.x - this.playerPos.x, this.allyPos.z - this.playerPos.z));
    }

    const minimapEntities: MinimapEntity[] = this.enemies
      .filter((e) => e.state !== 'dead')
      .map((e) => ({
        x: e.pos.x,
        z: e.pos.z,
        kind: e.role === 'commander' ? 'commander' : e.role === 'sniper' ? 'sniper' : 'enemy',
        alerted: e.state === 'combat' || e.state === 'flank' || e.state === 'search',
      }));
    if (this.allyHp !== null && this.allyHp > 0) {
      minimapEntities.push({ x: this.allyPos.x, z: this.allyPos.z, kind: 'ally', alerted: false });
    }

    const key = `${this.mapId}_${this.missionId}`;
    const aliveCount = this.enemies.filter((e) => e.state !== 'dead').length;
    const progressText =
      mission.id === 'eliminate'
        ? commander
          ? '1 Target Active'
          : 'Target Down'
        : mission.id === 'survival'
        ? `Wave ${this.wave}/${this.maxWaves} · ${aliveCount} left`
        : `${this.kills}/${this.enemiesTotal} cleared`;

    this.callbacks.onHudUpdate({
      phase: this.phase,
      mapId: this.mapId,
      missionId: this.missionId,
      difficulty: this.difficulty,
      health: Math.round(this.health),
      maxHealth: this.maxHealth,
      stamina: Math.round(this.stamina),
      breath: Math.round(this.breath),
      holdingBreath: this.holdingBreath,
      stance: this.stance,
      weaponId: this.activeWeaponId,
      ammo: {
        sniper: { ...this.ammo.sniper },
        assault: { ...this.ammo.assault },
        pistol: { ...this.ammo.pistol },
        knife: { ...this.ammo.knife },
        grenade: { ...this.ammo.grenade },
      },
      reloading: this.reloading,
      reloadProgress: this.reloading ? 1 - this.reloadTimer / Math.max(0.1, spec.reloadTime) : 0,
      scoped: this.scoped,
      adsAlpha: this.adsAlpha,
      zoomLevel: this.getCurrentZoom(),
      rangeMeters: this.scoped ? this.computeRangefinderMeters() : 0,
      windSpeed: this.windSpeed,
      windDirectionDeg: vectorToCompassDeg(this.windVel.x, this.windVel.z),
      windRelativeCross: computeRelativeCrosswind(this.windVel, this.yaw),
      playerX: this.playerPos.x,
      playerY: this.playerPos.y,
      playerZ: this.playerPos.z,
      playerYaw: this.yaw,
      objectiveBearingDeg: objBearing,
      objectiveDistance: objDist,
      objectiveText: mission.objectiveLabel,
      objectiveProgress: progressText,
      enemiesRemaining: aliveCount,
      enemiesTotal: this.enemiesTotal,
      alarmActive: this.alarmActive,
      wave: this.wave,
      maxWaves: this.maxWaves,
      allyHealth: this.allyHp !== null ? Math.round(this.allyHp) : null,
      score: this.score,
      bestScore: Math.max(this.bestScores[key] ?? 0, this.score),
      headshots: this.headshots,
      kills: this.kills,
      shotsFired: this.shotsFired,
      shotsHit: this.shotsHit,
      longestShot: this.longestShot,
      elapsedSec: this.elapsedSec,
      hitMarker: this.hitMarker,
      damageDirectionDeg: this.damageDirectionDeg,
      damageFlash: this.damageFlash,
      canClimb: this.canClimb,
      pointerLocked: this.pointerLocked,
      bulletCamActive: this.bulletCam.active,
      bulletCamDistance: Math.round(this.bulletCam.distance),
      minimapEntities,
      minimapObstacles: this.minimapObstacles,
      outcomeTitle: this.outcomeTitle,
      outcomeReason: this.outcomeReason,
      callouts: this.calloutText,
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    this.renderer.domElement.removeEventListener('mousedown', this.onMouseDown);
    window.removeEventListener('mouseup', this.onMouseUp);
    window.removeEventListener('mousemove', this.onMouseMove);
    this.renderer.domElement.removeEventListener('wheel', this.onWheel);
    this.renderer.domElement.removeEventListener('contextmenu', this.onContextMenu);
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);
    window.removeEventListener('blur', this.onBlur);
    window.removeEventListener('resize', this.onResize);
    if (this.currentMap) this.currentMap.dispose();
    this.textures.dispose();
    this.audio.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
