import {
  AABB,
  DifficultyConfig,
  EnemyAIState,
  EnemyRole,
  HitZone,
  MissionConfig,
  StanceId,
  Vec3,
  WEAPON_SPECS,
  WeaponId,
} from './types';

export const GRAVITY = 9.81;
export const PLAYER_RADIUS = 0.42;

export const STANCE_EYE_HEIGHT: Record<StanceId, number> = {
  stand: 1.72,
  crouch: 1.12,
  prone: 0.48,
  slide: 0.85,
};

export const STANCE_BODY_HEIGHT: Record<StanceId, number> = {
  stand: 1.85,
  crouch: 1.28,
  prone: 0.65,
  slide: 1.0,
};

export interface BallisticState {
  pos: Vec3;
  vel: Vec3;
  age: number;
  distanceTraveled: number;
  gravityScale: number;
  windSensitivity: number;
}

/**
 * Advances a ballistic projectile by `dt` seconds with gravity drop,
 * lateral/longitudinal wind drift, and mild aerodynamic drag.
 */
export function stepBallisticProjectile(
  state: BallisticState,
  windVel: Vec3,
  dt: number
): BallisticState {
  const safeDt = Math.max(0, Math.min(dt, 0.05));
  const drag = 0.04;

  // Relative air velocity drives drag and wind drift.
  const relVx = state.vel.x - windVel.x * state.windSensitivity * 1.45;
  const relVy = state.vel.y;
  const relVz = state.vel.z - windVel.z * state.windSensitivity * 1.45;

  const ax = -relVx * drag + windVel.x * state.windSensitivity * 0.65;
  const ay = -GRAVITY * state.gravityScale - relVy * (drag * 0.35);
  const az = -relVz * drag + windVel.z * state.windSensitivity * 0.65;

  const nvx = state.vel.x + ax * safeDt;
  const nvy = state.vel.y + ay * safeDt;
  const nvz = state.vel.z + az * safeDt;

  const avgVx = (state.vel.x + nvx) * 0.5;
  const avgVy = (state.vel.y + nvy) * 0.5;
  const avgVz = (state.vel.z + nvz) * 0.5;

  const dx = avgVx * safeDt;
  const dy = avgVy * safeDt;
  const dz = avgVz * safeDt;

  return {
    pos: {
      x: state.pos.x + dx,
      y: state.pos.y + dy,
      z: state.pos.z + dz,
    },
    vel: { x: nvx, y: nvy, z: nvz },
    age: state.age + safeDt,
    distanceTraveled: state.distanceTraveled + Math.hypot(dx, dy, dz),
    gravityScale: state.gravityScale,
    windSensitivity: state.windSensitivity,
  };
}

/**
 * Predicts how much a bullet will drop (in meters, positive = downward) over `distance`.
 */
export function estimateBulletDropMeters(
  weaponId: WeaponId,
  distance: number
): number {
  const spec = WEAPON_SPECS[weaponId];
  if (!spec || spec.muzzleVelocity <= 0 || distance <= 0) return 0;
  const t = distance / spec.muzzleVelocity;
  return 0.5 * GRAVITY * spec.gravityScale * t * t;
}

/**
 * Computes lateral wind component relative to camera right vector.
 * Positive means wind blows from left to right (bullet drifts right).
 */
export function computeRelativeCrosswind(
  windVel: Vec3,
  cameraYaw: number
): number {
  // Forward vector in Three.js yaw-around-Y is (-sin(yaw), 0, -cos(yaw)).
  // Right vector is (cos(yaw), 0, -sin(yaw)).
  const rightX = Math.cos(cameraYaw);
  const rightZ = -Math.sin(cameraYaw);
  return windVel.x * rightX + windVel.z * rightZ;
}

/**
 * Calculates damage for a hit based on weapon, body zone, and distance falloff.
 */
export function calculateHitDamage(
  weaponId: WeaponId,
  zone: HitZone,
  distance: number
): number {
  const spec = WEAPON_SPECS[weaponId];
  const zoneMult =
    zone === 'head'
      ? spec.headMultiplier
      : zone === 'torso'
      ? spec.torsoMultiplier
      : spec.limbMultiplier;

  let falloff = 1.0;
  if (weaponId === 'sniper') {
    // Sniper maintains near-full lethality at extreme range.
    falloff = distance <= 160 ? 1.0 : Math.max(0.82, 1 - (distance - 160) * 0.001);
  } else if (weaponId === 'assault') {
    falloff = distance <= 45 ? 1.0 : Math.max(0.55, 1 - (distance - 45) * 0.0045);
  } else if (weaponId === 'pistol') {
    falloff = distance <= 22 ? 1.0 : Math.max(0.45, 1 - (distance - 22) * 0.01);
  } else if (weaponId === 'grenade') {
    // `distance` represents distance from explosion blast center (0..8m)
    const radius = 9.0;
    if (distance >= radius) return 0;
    return Math.round(spec.baseDamage * Math.pow(1 - distance / radius, 1.35));
  }

  return Math.round(spec.baseDamage * zoneMult * falloff);
}

/**
 * Resolves a player cylinder (centered at x,z, spanning [y, y+height]) against solid AABBs.
 * Returns adjusted position and whether the player hit a climbable low obstacle.
 */
export function resolveCylinderCollisions(
  pos: Vec3,
  radius: number,
  height: number,
  obstacles: AABB[]
): { pos: Vec3; grounded: boolean; canClimb: boolean; climbTargetY: number } {
  let x = pos.x;
  let y = pos.y;
  let z = pos.z;
  let grounded = false;
  let canClimb = false;
  let climbTargetY = y;

  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < obstacles.length; i++) {
      const box = obstacles[i];

      // Vertical separation check
      if (y >= box.maxY - 0.01) {
        // Check if standing on top of this box
        if (
          x + radius > box.minX &&
          x - radius < box.maxX &&
          z + radius > box.minZ &&
          z - radius < box.maxZ &&
          Math.abs(y - box.maxY) < 0.18
        ) {
          grounded = true;
        }
        continue;
      }
      if (y + height <= box.minY + 0.01) continue;

      // Find closest point on AABB XZ footprint
      const closestX = Math.max(box.minX, Math.min(x, box.maxX));
      const closestZ = Math.max(box.minZ, Math.min(z, box.maxZ));
      const dx = x - closestX;
      const dz = z - closestZ;
      const distSq = dx * dx + dz * dz;

      if (distSq < radius * radius) {
        // Step up automatically for stairs / very low ledges (<= 0.55m)
        const stepHeight = box.maxY - y;
        if (stepHeight > 0 && stepHeight <= 0.58) {
          y = box.maxY;
          grounded = true;
          continue;
        }

        // Flag climbable waist-high obstacles (0.58m to 1.45m)
        if (
          (box.climbable || stepHeight <= 1.38) &&
          stepHeight > 0.58 &&
          stepHeight <= 1.48
        ) {
          canClimb = true;
          climbTargetY = Math.max(climbTargetY, box.maxY + 0.02);
        }

        if (distSq > 0.00001) {
          const dist = Math.sqrt(distSq);
          const overlap = radius - dist;
          x += (dx / dist) * overlap;
          z += (dz / dist) * overlap;
        } else {
          // Center is inside box: push out along shallowest axis
          const penLeft = Math.abs(x - box.minX);
          const penRight = Math.abs(box.maxX - x);
          const penFront = Math.abs(z - box.minZ);
          const penBack = Math.abs(box.maxZ - z);
          const minPen = Math.min(penLeft, penRight, penFront, penBack);
          if (minPen === penLeft) x = box.minX - radius;
          else if (minPen === penRight) x = box.maxX + radius;
          else if (minPen === penFront) z = box.minZ - radius;
          else z = box.maxZ + radius;
        }
      }
    }
  }

  return { pos: { x, y, z }, grounded, canClimb, climbTargetY };
}

/**
 * Checks whether a 3D line segment intersects any solid AABB (used for LOS and bullet occlusion).
 */
export function segmentIntersectsAABB(
  a: Vec3,
  b: Vec3,
  box: AABB
): number | null {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dz = b.z - a.z;

  let tMin = 0;
  let tMax = 1;

  const axes: Array<[number, number, number, number]> = [
    [a.x, dx, box.minX, box.maxX],
    [a.y, dy, box.minY, box.maxY],
    [a.z, dz, box.minZ, box.maxZ],
  ];

  for (let i = 0; i < 3; i++) {
    const [orig, dir, minB, maxB] = axes[i];
    if (Math.abs(dir) < 1e-8) {
      if (orig < minB || orig > maxB) return null;
    } else {
      const ood = 1 / dir;
      let t1 = (minB - orig) * ood;
      let t2 = (maxB - orig) * ood;
      if (t1 > t2) {
        const tmp = t1;
        t1 = t2;
        t2 = tmp;
      }
      tMin = Math.max(tMin, t1);
      tMax = Math.min(tMax, t2);
      if (tMin > tMax) return null;
    }
  }

  return tMin;
}

/**
 * Returns normalized angle difference in [-PI, PI].
 */
export function normalizeAngleDiff(target: number, current: number): number {
  let diff = (target - current) % (Math.PI * 2);
  if (diff > Math.PI) diff -= Math.PI * 2;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

/**
 * Converts a world direction vector (dx, dz) into compass degrees [0..360)
 * where 0 = North (-Z), 90 = East (+X), 180 = South (+Z), 270 = West (-X).
 */
export function vectorToCompassDeg(dx: number, dz: number): number {
  const rad = Math.atan2(dx, -dz);
  return ((rad * 180) / Math.PI + 360) % 360;
}

/**
 * Determines enemy AI next state based on perception, role, health, and difficulty.
 */
export function evaluateEnemyAIState(input: {
  currentState: EnemyAIState;
  role: EnemyRole;
  hpRatio: number;
  canSeePlayer: boolean;
  heardShotRecently: boolean;
  distToPlayer: number;
  timeSinceLastSaw: number;
  alertedByAlly: boolean;
}): EnemyAIState {
  if (input.hpRatio <= 0) return 'dead';

  // Snipers hold elevated perches unless very low HP or flanked closely
  if (input.role === 'sniper') {
    if (input.canSeePlayer) return 'combat';
    if (input.heardShotRecently || input.alertedByAlly) return 'search';
    if (input.currentState === 'combat' && input.timeSinceLastSaw > 8) {
      return 'patrol';
    }
    return input.currentState === 'search' && input.timeSinceLastSaw > 11
      ? 'patrol'
      : input.currentState;
  }

  if (input.canSeePlayer) {
    if (input.hpRatio < 0.42) return 'cover';
    if (input.distToPlayer < 24 && input.role === 'rifleman') return 'flank';
    return 'combat';
  }

  if (input.heardShotRecently || input.alertedByAlly) {
    return input.currentState === 'combat' || input.currentState === 'flank'
      ? 'flank'
      : 'search';
  }

  if (
    input.currentState === 'combat' ||
    input.currentState === 'flank' ||
    input.currentState === 'cover'
  ) {
    if (input.timeSinceLastSaw > 2.2) return 'search';
  }

  if (input.currentState === 'search' && input.timeSinceLastSaw > 12) {
    return 'patrol';
  }

  if (input.currentState === 'suspicious' && input.timeSinceLastSaw > 6) {
    return 'patrol';
  }

  return input.currentState;
}

/**
 * Computes enemy accuracy spread adjusted by range, player stance, and difficulty.
 */
export function computeEnemyAccuracySpread(
  difficulty: DifficultyConfig,
  role: EnemyRole,
  playerStance: StanceId,
  distance: number
): number {
  const roleFactor = role === 'sniper' ? 0.55 : role === 'commander' ? 0.78 : 1.0;
  const stanceFactor =
    playerStance === 'prone' ? 1.45 : playerStance === 'crouch' ? 1.2 : 1.0;
  const distFactor = Math.min(1.8, 0.85 + distance / 140);
  return difficulty.accuracySpread * roleFactor * stanceFactor * distFactor;
}

/**
 * Evaluates mission victory or defeat conditions cleanly.
 */
export function evaluateMissionOutcome(params: {
  mission: MissionConfig;
  playerHp: number;
  allyHp: number | null;
  commanderAlive: boolean;
  enemiesKilled: number;
  enemiesTotal: number;
  alarmTriggered: boolean;
  wave: number;
  maxWaves: number;
}): 'playing' | 'victory' | 'defeat' {
  if (params.playerHp <= 0) return 'defeat';

  if (params.mission.id === 'protect') {
    if (params.allyHp !== null && params.allyHp <= 0) return 'defeat';
    if (params.enemiesKilled >= params.enemiesTotal && params.enemiesTotal > 0) {
      return 'victory';
    }
    return 'playing';
  }

  if (params.mission.id === 'stealth') {
    if (params.alarmTriggered) return 'defeat';
    if (params.enemiesKilled >= params.enemiesTotal && params.enemiesTotal > 0) {
      return 'victory';
    }
    return 'playing';
  }

  if (params.mission.id === 'survival') {
    if (params.wave >= params.maxWaves && params.enemiesKilled >= params.enemiesTotal) {
      return 'victory';
    }
    return 'playing';
  }

  // Default: eliminate high-value commander target
  if (!params.commanderAlive) {
    return 'victory';
  }
  return 'playing';
}

/**
 * Calculates score awarded for neutralizing a hostile.
 */
export function calculateKillScore(params: {
  role: EnemyRole;
  zone: HitZone;
  distance: number;
  undetected: boolean;
  scoreMultiplier: number;
}): number {
  const base =
    params.role === 'commander'
      ? 500
      : params.role === 'sniper'
      ? 250
      : params.role === 'rifleman'
      ? 150
      : 100;
  const headshotBonus = params.zone === 'head' ? 120 : 0;
  const rangeBonus = params.distance >= 40 ? Math.round((params.distance - 30) * 3) : 0;
  const stealthBonus = params.undetected ? 75 : 0;
  return Math.round((base + headshotBonus + rangeBonus + stealthBonus) * params.scoreMultiplier);
}

/**
 * Detects whether a reload can begin and returns the updated magazine/reserve ammo.
 */
export function performReload(
  weaponId: WeaponId,
  currentMag: number,
  currentReserve: number
): { mag: number; reserve: number; reloaded: boolean } {
  const spec = WEAPON_SPECS[weaponId];
  if (spec.melee || spec.throwable) {
    return { mag: currentMag, reserve: currentReserve, reloaded: false };
  }
  if (currentMag >= spec.magSize || currentReserve <= 0) {
    return { mag: currentMag, reserve: currentReserve, reloaded: false };
  }
  const needed = spec.magSize - currentMag;
  const taken = Math.min(needed, currentReserve);
  return {
    mag: currentMag + taken,
    reserve: currentReserve - taken,
    reloaded: true,
  };
}
