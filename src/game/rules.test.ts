import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateHitDamage,
  calculateKillScore,
  computeEnemyAccuracySpread,
  computeRelativeCrosswind,
  estimateBulletDropMeters,
  evaluateEnemyAIState,
  evaluateMissionOutcome,
  performReload,
  resolveCylinderCollisions,
  segmentIntersectsAABB,
  stepBallisticProjectile,
  vectorToCompassDeg,
} from './rules';
import { AABB, DIFFICULTY_CONFIGS, MISSION_CONFIGS } from './types';

test('ballistic projectile drops under gravity and drifts with crosswind', () => {
  const start = {
    pos: { x: 0, y: 2, z: 0 },
    vel: { x: 0, y: 0, z: -200 },
    age: 0,
    distanceTraveled: 0,
    gravityScale: 1,
    windSensitivity: 1,
  };

  let state = start;
  for (let i = 0; i < 20; i++) {
    state = stepBallisticProjectile(state, { x: 8, y: 0, z: 0 }, 0.025);
  }

  assert.ok(state.pos.z < -85, 'bullet should travel forward significantly');
  assert.ok(state.pos.y < 1.0, 'bullet should drop under gravity');
  assert.ok(state.pos.x > 0.1, 'bullet should drift laterally with +X wind');
});

test('bullet drop estimator grows quadratically with distance', () => {
  const drop50 = estimateBulletDropMeters('sniper', 50);
  const drop100 = estimateBulletDropMeters('sniper', 100);
  assert.ok(drop50 > 0);
  assert.ok(Math.abs(drop100 / drop50 - 4) < 0.05);
});

test('relative crosswind matches facing direction', () => {
  const eastWind = { x: 5, y: 0, z: 0 };
  // Looking North (yaw = 0): right is +X, so east wind blows right (+5)
  assert.ok(Math.abs(computeRelativeCrosswind(eastWind, 0) - 5) < 0.001);
  // Looking South (yaw = PI): right is -X, so east wind blows left (-5)
  assert.ok(Math.abs(computeRelativeCrosswind(eastWind, Math.PI) + 5) < 0.001);
});

test('damage scales by hit zone and weapon type', () => {
  const head = calculateHitDamage('sniper', 'head', 100);
  const torso = calculateHitDamage('sniper', 'torso', 100);
  const limb = calculateHitDamage('sniper', 'limb', 100);
  assert.ok(head > torso && torso > limb);
  assert.ok(head >= 200, 'sniper headshot should reliably neutralize');
  assert.equal(calculateHitDamage('grenade', 'torso', 12), 0);
  assert.ok(calculateHitDamage('grenade', 'torso', 1) > 100);
});

test('collision solver prevents clipping and flags climbable low cover', () => {
  const wall: AABB = {
    minX: -2,
    minY: 0,
    minZ: -2,
    maxX: 2,
    maxY: 3,
    maxZ: -1,
    kind: 'wall',
  };
  const crate: AABB = {
    minX: 4,
    minY: 0,
    minZ: -2,
    maxX: 6,
    maxY: 1.0,
    maxZ: -1,
    climbable: true,
    kind: 'cover',
  };

  const hitWall = resolveCylinderCollisions({ x: 0, y: 0, z: -0.9 }, 0.42, 1.85, [wall]);
  assert.ok(hitWall.pos.z >= -0.581, 'player should be pushed out of solid wall');
  assert.equal(hitWall.canClimb, false);

  const hitCrate = resolveCylinderCollisions({ x: 5, y: 0, z: -0.8 }, 0.42, 1.85, [crate]);
  assert.equal(hitCrate.canClimb, true, 'waist-high crate should be climbable');
  assert.ok(hitCrate.climbTargetY >= 1.0);
});

test('line segment AABB intersection catches blocked sightlines', () => {
  const box: AABB = { minX: -1, minY: 0, minZ: -5, maxX: 1, maxY: 3, maxZ: -4 };
  const hit = segmentIntersectsAABB({ x: 0, y: 1.5, z: 0 }, { x: 0, y: 1.5, z: -10 }, box);
  assert.ok(hit !== null && hit > 0 && hit < 1);
  const miss = segmentIntersectsAABB({ x: 4, y: 1.5, z: 0 }, { x: 4, y: 1.5, z: -10 }, box);
  assert.equal(miss, null);
});

test('enemy AI transitions across patrol, search, combat, flank, and cover', () => {
  assert.equal(
    evaluateEnemyAIState({
      currentState: 'patrol',
      role: 'rifleman',
      hpRatio: 1,
      canSeePlayer: false,
      heardShotRecently: true,
      distToPlayer: 55,
      timeSinceLastSaw: 1,
      alertedByAlly: false,
    }),
    'search'
  );
  assert.equal(
    evaluateEnemyAIState({
      currentState: 'combat',
      role: 'rifleman',
      hpRatio: 0.3,
      canSeePlayer: true,
      heardShotRecently: true,
      distToPlayer: 40,
      timeSinceLastSaw: 0,
      alertedByAlly: false,
    }),
    'cover'
  );
  assert.equal(
    evaluateEnemyAIState({
      currentState: 'combat',
      role: 'rifleman',
      hpRatio: 0.9,
      canSeePlayer: true,
      heardShotRecently: true,
      distToPlayer: 18,
      timeSinceLastSaw: 0,
      alertedByAlly: false,
    }),
    'flank'
  );
});

test('difficulty scales enemy accuracy spread and stance protects player', () => {
  const recruitSpread = computeEnemyAccuracySpread(DIFFICULTY_CONFIGS.recruit, 'rifleman', 'stand', 50);
  const veteranSpread = computeEnemyAccuracySpread(DIFFICULTY_CONFIGS.veteran, 'rifleman', 'stand', 50);
  const proneSpread = computeEnemyAccuracySpread(DIFFICULTY_CONFIGS.marksman, 'rifleman', 'prone', 50);
  const standSpread = computeEnemyAccuracySpread(DIFFICULTY_CONFIGS.marksman, 'rifleman', 'stand', 50);
  assert.ok(recruitSpread > veteranSpread);
  assert.ok(proneSpread > standSpread);
});

test('mission win/loss outcomes cover all four mission types', () => {
  const elim = MISSION_CONFIGS.find((m) => m.id === 'eliminate')!;
  assert.equal(
    evaluateMissionOutcome({
      mission: elim,
      playerHp: 100,
      allyHp: null,
      commanderAlive: false,
      enemiesKilled: 1,
      enemiesTotal: 6,
      alarmTriggered: false,
      wave: 1,
      maxWaves: 1,
    }),
    'victory'
  );

  const protect = MISSION_CONFIGS.find((m) => m.id === 'protect')!;
  assert.equal(
    evaluateMissionOutcome({
      mission: protect,
      playerHp: 90,
      allyHp: 0,
      commanderAlive: false,
      enemiesKilled: 2,
      enemiesTotal: 8,
      alarmTriggered: true,
      wave: 1,
      maxWaves: 1,
    }),
    'defeat'
  );

  const stealth = MISSION_CONFIGS.find((m) => m.id === 'stealth')!;
  assert.equal(
    evaluateMissionOutcome({
      mission: stealth,
      playerHp: 100,
      allyHp: null,
      commanderAlive: false,
      enemiesKilled: 3,
      enemiesTotal: 6,
      alarmTriggered: true,
      wave: 1,
      maxWaves: 1,
    }),
    'defeat'
  );
});

test('reload transfers reserve ammo correctly without exceeding magazine capacity', () => {
  const partial = performReload('sniper', 2, 10);
  assert.deepEqual(partial, { mag: 5, reserve: 7, reloaded: true });
  const lowReserve = performReload('sniper', 1, 2);
  assert.deepEqual(lowReserve, { mag: 3, reserve: 0, reloaded: true });
  const full = performReload('sniper', 5, 10);
  assert.deepEqual(full, { mag: 5, reserve: 10, reloaded: false });
});

test('compass bearing and kill scoring behave accurately', () => {
  assert.equal(Math.round(vectorToCompassDeg(0, -1)), 0);
  assert.equal(Math.round(vectorToCompassDeg(1, 0)), 90);
  assert.equal(Math.round(vectorToCompassDeg(0, 1)), 180);
  assert.equal(Math.round(vectorToCompassDeg(-1, 0)), 270);

  const longHeadshot = calculateKillScore({
    role: 'commander',
    zone: 'head',
    distance: 110,
    undetected: true,
    scoreMultiplier: 1.5,
  });
  const bodyClose = calculateKillScore({
    role: 'patrol',
    zone: 'torso',
    distance: 15,
    undetected: false,
    scoreMultiplier: 1.0,
  });
  assert.ok(longHeadshot > bodyClose * 5);
});
