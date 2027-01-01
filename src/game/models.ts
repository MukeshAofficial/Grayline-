import * as THREE from 'three';
import { ProceduralTextureSet } from './textures';
import { AABB, EnemyRole, WeaponId } from './types';

export interface SoldierRig {
  group: THREE.Group;
  bodyPivot: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  headGroup: THREE.Group;
  weaponPivot: THREE.Group;
  glintSprite: THREE.Sprite | null;
  hitMeshes: THREE.Mesh[];
  materials: THREE.MeshStandardMaterial[];
}

export interface BuiltStructure {
  group: THREE.Group;
  colliders: AABB[];
  ramps?: Array<{
    minX: number;
    maxX: number;
    minZ: number;
    maxZ: number;
    baseY: number;
    topY: number;
    axis: 'x' | 'z';
    dir: 1 | -1;
  }>;
}

export function createContactShadow(
  textures: ProceduralTextureSet,
  radius: number,
  opacity = 0.42
): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(radius * 2, radius * 2);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({
    map: textures.contactShadowMap,
    transparent: true,
    opacity,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = 0.02;
  mesh.renderOrder = 1;
  return mesh;
}

/**
 * Builds composite first-person weapon viewmodels (original designs).
 * Orient barrel along -Z axis.
 */
export function buildWeaponViewmodel(
  weaponId: WeaponId,
  textures: ProceduralTextureSet
): { group: THREE.Group; muzzleOffset: THREE.Vector3; boltHandle?: THREE.Object3D } {
  const group = new THREE.Group();

  const gunSteel = new THREE.MeshStandardMaterial({
    color: 0x2c3238,
    metalness: 0.82,
    roughness: 0.28,
    map: textures.metalMap,
  });
  const darkMetal = new THREE.MeshStandardMaterial({
    color: 0x1a1e22,
    metalness: 0.78,
    roughness: 0.36,
  });
  const polymerOlive = new THREE.MeshStandardMaterial({
    color: 0x454a3f,
    metalness: 0.08,
    roughness: 0.82,
  });
  const polymerTan = new THREE.MeshStandardMaterial({
    color: 0x7a6b54,
    metalness: 0.06,
    roughness: 0.86,
  });
  const lensGlass = new THREE.MeshPhysicalMaterial({
    color: 0x0d151c,
    metalness: 0.4,
    roughness: 0.06,
    clearcoat: 1.0,
  });
  const gripRubber = new THREE.MeshStandardMaterial({
    color: 0x1d1f21,
    metalness: 0.02,
    roughness: 0.94,
  });

  let muzzleOffset = new THREE.Vector3(0, 0.02, -0.75);
  let boltHandle: THREE.Object3D | undefined;

  if (weaponId === 'sniper') {
    // Chassis / stock
    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.065, 0.42), gunSteel);
    receiver.position.set(0, 0, -0.18);
    group.add(receiver);

    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.085, 0.26), polymerTan);
    stock.position.set(0, -0.025, 0.14);
    group.add(stock);

    const cheekRiser = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.026, 0.13), gripRubber);
    cheekRiser.position.set(0, 0.032, 0.12);
    group.add(cheekRiser);

    const foregrip = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.052, 0.34), polymerTan);
    foregrip.position.set(0, -0.015, -0.45);
    group.add(foregrip);

    // Fluted long barrel + suppressor/brake
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.016, 0.72, 12), gunSteel);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.012, -0.68);
    group.add(barrel);

    const brake = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.09, 10), darkMetal);
    brake.rotation.x = Math.PI / 2;
    brake.position.set(0, 0.012, -1.04);
    group.add(brake);

    // Precision optic scope + rings
    const scopeTube = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.29, 14), darkMetal);
    scopeTube.rotation.x = Math.PI / 2;
    scopeTube.position.set(0, 0.072, -0.18);
    group.add(scopeTube);

    const scopeBell = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.022, 0.085, 14), darkMetal);
    scopeBell.rotation.x = Math.PI / 2;
    scopeBell.position.set(0, 0.072, -0.35);
    group.add(scopeBell);

    const ocularLens = new THREE.Mesh(new THREE.CircleGeometry(0.02, 14), lensGlass);
    ocularLens.position.set(0, 0.072, -0.034);
    group.add(ocularLens);

    for (const z of [-0.1, -0.26]) {
      const ring = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.045, 0.024), gunSteel);
      ring.position.set(0, 0.048, z);
      group.add(ring);
    }

    // Magazine & grip
    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.08, 0.1), darkMetal);
    mag.position.set(0, -0.068, -0.18);
    group.add(mag);

    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.11, 0.045), gripRubber);
    grip.position.set(0, -0.075, 0.02);
    grip.rotation.x = 0.25;
    group.add(grip);

    // Bolt handle pivot
    const boltPivot = new THREE.Group();
    boltPivot.position.set(0.03, 0.008, -0.06);
    const stem = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.012, 0.012), gunSteel);
    stem.position.x = 0.022;
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.014, 10, 8), darkMetal);
    knob.position.set(0.048, -0.012, 0);
    boltPivot.add(stem, knob);
    group.add(boltPivot);
    boltHandle = boltPivot;

    // Folded bipod legs
    for (const side of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.24, 6), darkMetal);
      leg.rotation.x = Math.PI / 2 - 0.08;
      leg.position.set(side * 0.034, -0.038, -0.56);
      group.add(leg);
    }

    muzzleOffset = new THREE.Vector3(0, 0.012, -1.09);
  } else if (weaponId === 'assault') {
    const upper = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.062, 0.42), gunSteel);
    upper.position.set(0, 0.008, -0.18);
    group.add(upper);

    const lower = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.046, 0.24), polymerOlive);
    lower.position.set(0, -0.035, -0.1);
    group.add(lower);

    const handguard = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.054, 0.26), darkMetal);
    handguard.position.set(0, 0.004, -0.44);
    group.add(handguard);

    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.012, 0.34, 10), gunSteel);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.01, -0.62);
    group.add(barrel);

    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.078, 0.22), polymerOlive);
    stock.position.set(0, -0.016, 0.14);
    group.add(stock);

    // Reflex sight housing
    const sightBase = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.022, 0.075), darkMetal);
    sightBase.position.set(0, 0.048, -0.16);
    const sightHood = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.032, 0.04), darkMetal);
    sightHood.position.set(0, 0.072, -0.17);
    const dotGlass = new THREE.Mesh(new THREE.PlaneGeometry(0.028, 0.022), lensGlass);
    dotGlass.position.set(0, 0.072, -0.149);
    group.add(sightBase, sightHood, dotGlass);

    // Curved magazine
    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.14, 0.055), darkMetal);
    mag.position.set(0, -0.1, -0.22);
    mag.rotation.x = -0.18;
    group.add(mag);

    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.105, 0.044), gripRubber);
    grip.position.set(0, -0.088, -0.02);
    grip.rotation.x = 0.22;
    group.add(grip);

    muzzleOffset = new THREE.Vector3(0, 0.01, -0.79);
  } else if (weaponId === 'pistol') {
    const slide = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.038, 0.21), gunSteel);
    slide.position.set(0, 0.02, -0.14);
    group.add(slide);

    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.026, 0.19), darkMetal);
    frame.position.set(0, -0.008, -0.13);
    group.add(frame);

    const suppressor = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.19, 12), darkMetal);
    suppressor.rotation.x = Math.PI / 2;
    suppressor.position.set(0, 0.016, -0.34);
    group.add(suppressor);

    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.11, 0.048), gripRubber);
    grip.position.set(0, -0.06, -0.05);
    grip.rotation.x = 0.2;
    group.add(grip);

    // Iron sights
    const rearSight = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.014, 0.012), darkMetal);
    rearSight.position.set(0, 0.044, -0.055);
    const frontSight = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.014, 0.01), polymerTan);
    frontSight.position.set(0, 0.044, -0.23);
    group.add(rearSight, frontSight);

    muzzleOffset = new THREE.Vector3(0, 0.016, -0.44);
  } else if (weaponId === 'knife') {
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.02, 0.14, 8), gripRubber);
    handle.rotation.x = Math.PI / 2 - 0.35;
    handle.position.set(0, -0.02, -0.05);
    group.add(handle);

    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.016, 0.018), darkMetal);
    guard.position.set(0, 0.005, -0.115);
    guard.rotation.x = -0.35;
    group.add(guard);

    const bladeShape = new THREE.Shape();
    bladeShape.moveTo(0, -0.018);
    bladeShape.lineTo(0.21, -0.014);
    bladeShape.lineTo(0.25, 0.0);
    bladeShape.lineTo(0.18, 0.02);
    bladeShape.lineTo(0, 0.022);
    bladeShape.closePath();

    const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, {
      depth: 0.006,
      bevelEnabled: true,
      bevelThickness: 0.002,
      bevelSize: 0.002,
      bevelSegments: 2,
    });
    const blade = new THREE.Mesh(
      bladeGeo,
      new THREE.MeshStandardMaterial({
        color: 0xc2c8cc,
        metalness: 0.92,
        roughness: 0.2,
      })
    );
    blade.rotation.y = Math.PI / 2;
    blade.rotation.z = 0.25;
    blade.position.set(-0.003, 0.01, -0.115);
    group.add(blade);

    muzzleOffset = new THREE.Vector3(0, 0.02, -0.35);
  } else {
    // Frag grenade
    const body = new THREE.Mesh(
      new THREE.LatheGeometry(
        [
          new THREE.Vector2(0.0, -0.065),
          new THREE.Vector2(0.032, -0.055),
          new THREE.Vector2(0.044, -0.02),
          new THREE.Vector2(0.044, 0.025),
          new THREE.Vector2(0.026, 0.055),
          new THREE.Vector2(0.018, 0.068),
        ],
        12
      ),
      new THREE.MeshStandardMaterial({
        color: 0x4b5740,
        metalness: 0.25,
        roughness: 0.72,
      })
    );
    body.position.set(0, -0.01, -0.12);
    group.add(body);

    const fuse = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.02, 0.045, 10), gunSteel);
    fuse.position.set(0, 0.065, -0.12);
    const lever = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.11, 0.035), darkMetal);
    lever.position.set(0.04, 0.02, -0.12);
    lever.rotation.z = 0.18;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.016, 0.003, 6, 12), gunSteel);
    ring.position.set(-0.025, 0.065, -0.11);
    group.add(fuse, lever, ring);
    muzzleOffset = new THREE.Vector3(0, 0.02, -0.25);
  }

  return { group, muzzleOffset, boltHandle };
}

/**
 * Builds composite soldier/enemy/ally figure pivoted at bottom center (feet at y=0).
 */
export function buildSoldierRig(
  role: EnemyRole | 'ally',
  textures: ProceduralTextureSet
): SoldierRig {
  const group = new THREE.Group();
  const bodyPivot = new THREE.Group();
  group.add(bodyPivot);

  const isAlly = role === 'ally';
  const isCommander = role === 'commander';
  const isSniper = role === 'sniper';

  const uniformColor = isAlly
    ? 0x3f6e82
    : isCommander
    ? 0x4b3b34
    : isSniper
    ? 0x485041
    : 0x565047;
  const vestColor = isAlly
    ? 0x2c4b59
    : isCommander
    ? 0x28211f
    : isSniper
    ? 0x383e32
    : 0x3a3731;
  const helmetColor = isAlly
    ? 0x2e6478
    : isCommander
    ? 0x8f3428
    : isSniper
    ? 0x3d4436
    : 0x413c35;

  const uniformMat = new THREE.MeshStandardMaterial({
    color: uniformColor,
    roughness: 0.88,
    metalness: 0.05,
  });
  const vestMat = new THREE.MeshStandardMaterial({
    color: vestColor,
    roughness: 0.72,
    metalness: 0.14,
  });
  const helmetMat = new THREE.MeshStandardMaterial({
    color: helmetColor,
    roughness: 0.45,
    metalness: 0.25,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xc4a287,
    roughness: 0.75,
    metalness: 0.02,
  });
  const bootMat = new THREE.MeshStandardMaterial({
    color: 0x1e1d1a,
    roughness: 0.85,
    metalness: 0.1,
  });
  const gunMat = new THREE.MeshStandardMaterial({
    color: 0x22262a,
    roughness: 0.34,
    metalness: 0.78,
  });

  const materials = [uniformMat, vestMat, helmetMat, skinMat, bootMat, gunMat];
  const hitMeshes: THREE.Mesh[] = [];

  const tagHit = (mesh: THREE.Mesh, zone: 'head' | 'torso' | 'limb') => {
    mesh.userData.hitZone = zone;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    hitMeshes.push(mesh);
    return mesh;
  };

  // Legs
  const buildLeg = (xOff: number) => {
    const legPivot = new THREE.Group();
    legPivot.position.set(xOff, 0.86, 0);
    const thigh = tagHit(new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.44, 0.19), uniformMat), 'limb');
    thigh.position.y = -0.22;
    const shin = tagHit(new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.34, 0.17), uniformMat), 'limb');
    shin.position.y = -0.58;
    const boot = tagHit(new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.12, 0.25), bootMat), 'limb');
    boot.position.set(0, -0.8, -0.03);
    legPivot.add(thigh, shin, boot);
    return legPivot;
  };

  const leftLeg = buildLeg(-0.14);
  const rightLeg = buildLeg(0.14);
  bodyPivot.add(leftLeg, rightLeg);

  // Pelvis & torso
  const pelvis = tagHit(new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.16, 0.24), uniformMat), 'torso');
  pelvis.position.y = 0.88;
  bodyPivot.add(pelvis);

  const chest = tagHit(new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.52, 0.28), vestMat), 'torso');
  chest.position.y = 1.22;
  bodyPivot.add(chest);

  const pack = tagHit(new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.36, 0.16), uniformMat), 'torso');
  pack.position.set(0, 1.24, 0.2);
  bodyPivot.add(pack);

  // Shoulder pads
  for (const side of [-1, 1]) {
    const pad = tagHit(new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.22), isCommander ? helmetMat : vestMat), 'torso');
    pad.position.set(side * 0.29, 1.44, 0);
    bodyPivot.add(pad);
  }

  // Head + helmet + goggles
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.54, 0);
  const neck = tagHit(new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.1, 8), skinMat), 'head');
  neck.position.y = 0.02;
  const head = tagHit(new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.26, 0.24), skinMat), 'head');
  head.position.y = 0.16;
  const helmet = tagHit(
    new THREE.Mesh(
      new THREE.SphereGeometry(0.155, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.62),
      helmetMat
    ),
    'head'
  );
  helmet.position.set(0, 0.2, 0);
  helmet.scale.set(1.02, 1.0, 1.08);
  const visor = tagHit(
    new THREE.Mesh(
      new THREE.BoxGeometry(0.22, 0.06, 0.05),
      new THREE.MeshStandardMaterial({
        color: isAlly ? 0x7dd3fc : 0x1a1e24,
        roughness: 0.15,
        metalness: 0.65,
      })
    ),
    'head'
  );
  visor.position.set(0, 0.18, -0.125);
  headGroup.add(neck, head, helmet, visor);

  if (isCommander) {
    // High-visibility officer accent shoulder/crest so target stands out cleanly at range
    const crest = tagHit(
      new THREE.Mesh(
        new THREE.BoxGeometry(0.14, 0.07, 0.16),
        new THREE.MeshStandardMaterial({ color: 0xd99b38, roughness: 0.35, metalness: 0.6 })
      ),
      'head'
    );
    crest.position.set(0, 0.36, -0.02);
    headGroup.add(crest);
  }
  bodyPivot.add(headGroup);

  // Arms + rifle
  const weaponPivot = new THREE.Group();
  weaponPivot.position.set(0.2, 1.32, -0.06);

  const rightArm = tagHit(new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.13, 0.42), uniformMat), 'limb');
  rightArm.position.set(0.08, 0.0, -0.18);
  const leftArm = tagHit(new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.13, 0.44), uniformMat), 'limb');
  leftArm.position.set(-0.28, -0.02, -0.26);
  leftArm.rotation.y = -0.35;

  const rifleLen = isSniper ? 1.15 : 0.72;
  const gunBody = tagHit(new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.1, 0.48), gunMat), 'limb');
  gunBody.position.set(-0.02, -0.02, -0.34);
  const gunBarrel = tagHit(
    new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, rifleLen * 0.65, 8), gunMat),
    'limb'
  );
  gunBarrel.rotation.x = Math.PI / 2;
  gunBarrel.position.set(-0.02, 0.0, -0.58 - rifleLen * 0.18);
  weaponPivot.add(rightArm, leftArm, gunBody, gunBarrel);

  let glintSprite: THREE.Sprite | null = null;
  if (isSniper) {
    const scope = tagHit(new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.028, 0.24, 8), gunMat), 'limb');
    scope.rotation.x = Math.PI / 2;
    scope.position.set(-0.02, 0.065, -0.36);
    weaponPivot.add(scope);

    const glintMat = new THREE.SpriteMaterial({
      map: textures.glintMap,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      color: 0xfff3c8,
    });
    glintSprite = new THREE.Sprite(glintMat);
    glintSprite.position.set(-0.02, 0.065, -0.5);
    glintSprite.scale.set(0.95, 0.95, 1);
    glintSprite.visible = false;
    weaponPivot.add(glintSprite);
  }

  bodyPivot.add(weaponPivot);

  // Ground contact shadow
  group.add(createContactShadow(textures, 0.65, 0.45));

  return {
    group,
    bodyPivot,
    leftLeg,
    rightLeg,
    headGroup,
    weaponPivot,
    glintSprite,
    hitMeshes,
    materials,
  };
}

/**
 * Helper to create a box mesh with world-space collider registered.
 */
function addSolidBox(
  parent: THREE.Group,
  colliders: AABB[],
  cx: number,
  by: number,
  cz: number,
  w: number,
  h: number,
  d: number,
  mat: THREE.Material,
  originX: number,
  originY: number,
  originZ: number,
  opts?: { climbable?: boolean; kind?: AABB['kind']; castShadow?: boolean }
): THREE.Mesh {
  const geo = new THREE.BoxGeometry(w, h, d);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(cx, by + h * 0.5, cz);
  mesh.castShadow = opts?.castShadow ?? true;
  mesh.receiveShadow = true;
  parent.add(mesh);

  colliders.push({
    minX: originX + cx - w * 0.5,
    minY: originY + by,
    minZ: originZ + cz - d * 0.5,
    maxX: originX + cx + w * 0.5,
    maxY: originY + by + h,
    maxZ: originZ + cz + d * 0.5,
    climbable: opts?.climbable,
    kind: opts?.kind ?? 'building',
  });

  return mesh;
}

/**
 * Enterable two-story ruined concrete building with doorway openings, interior cover,
 * windows, and an accessible rooftop/upper deck via ramp.
 */
export function buildEnterableBuilding(
  x: number,
  y: number,
  z: number,
  w: number,
  d: number,
  stories: number,
  textures: ProceduralTextureSet,
  style: 'concrete' | 'brick' | 'timber' | 'snow-bunker'
): BuiltStructure {
  const group = new THREE.Group();
  group.position.set(x, y, z);
  const colliders: AABB[] = [];
  const wallT = 0.45;
  const floorH = 3.6;

  const wallMat = new THREE.MeshStandardMaterial({
    color: style === 'snow-bunker' ? 0xc6cdd4 : style === 'timber' ? 0x8d7252 : 0xffffff,
    map:
      style === 'brick'
        ? textures.brickMap
        : style === 'timber'
        ? textures.woodMap
        : textures.concreteMap,
    bumpMap: textures.concreteBump,
    bumpScale: 0.08,
    roughness: 0.88,
    metalness: 0.05,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: style === 'snow-bunker' ? 0x626e78 : 0x565049,
    roughness: 0.72,
    metalness: 0.16,
  });
  const floorMat = new THREE.MeshStandardMaterial({
    color: style === 'timber' ? 0x765e44 : 0x6b6760,
    roughness: 0.92,
    metalness: 0.04,
  });

  // Ground floor slab slightly raised to prevent Z-fighting
  const slab = new THREE.Mesh(new THREE.BoxGeometry(w, 0.14, d), floorMat);
  slab.position.set(0, 0.07, 0);
  slab.receiveShadow = true;
  group.add(slab);

  const totalH = stories * floorH;
  const doorW = 2.6;
  const doorH = 2.4;

  for (let s = 0; s < stories; s++) {
    const by = s * floorH;
    const isGround = s === 0;

    // Front wall (-Z) with central doorway/window
    const sideW = (w - doorW) * 0.5;
    addSolidBox(group, colliders, -(doorW * 0.5 + sideW * 0.5), by, -d * 0.5 + wallT * 0.5, sideW, floorH, wallT, wallMat, x, y, z);
    addSolidBox(group, colliders, doorW * 0.5 + sideW * 0.5, by, -d * 0.5 + wallT * 0.5, sideW, floorH, wallT, wallMat, x, y, z);
    addSolidBox(group, colliders, 0, by + doorH, -d * 0.5 + wallT * 0.5, doorW, floorH - doorH, wallT, wallMat, x, y, z);
    if (!isGround) {
      // Window sill
      addSolidBox(group, colliders, 0, by, -d * 0.5 + wallT * 0.5, doorW, 1.0, wallT, trimMat, x, y, z, { climbable: true });
    }

    // Back wall (+Z) with central doorway/window
    addSolidBox(group, colliders, -(doorW * 0.5 + sideW * 0.5), by, d * 0.5 - wallT * 0.5, sideW, floorH, wallT, wallMat, x, y, z);
    addSolidBox(group, colliders, doorW * 0.5 + sideW * 0.5, by, d * 0.5 - wallT * 0.5, sideW, floorH, wallT, wallMat, x, y, z);
    addSolidBox(group, colliders, 0, by + doorH, d * 0.5 - wallT * 0.5, doorW, floorH - doorH, wallT, wallMat, x, y, z);
    if (!isGround) {
      addSolidBox(group, colliders, 0, by, d * 0.5 - wallT * 0.5, doorW, 1.0, wallT, trimMat, x, y, z, { climbable: true });
    }

    // Side walls (left/right with sniper window openings on upper floor)
    const sideWinW = 3.2;
    const flankD = (d - sideWinW) * 0.5;
    for (const side of [-1, 1]) {
      const wx = side * (w * 0.5 - wallT * 0.5);
      addSolidBox(group, colliders, wx, by, -(sideWinW * 0.5 + flankD * 0.5), wallT, floorH, flankD, wallMat, x, y, z);
      addSolidBox(group, colliders, wx, by, sideWinW * 0.5 + flankD * 0.5, wallT, floorH, flankD, wallMat, x, y, z);
      addSolidBox(group, colliders, wx, by + 2.5, 0, wallT, floorH - 2.5, sideWinW, wallMat, x, y, z);
      addSolidBox(group, colliders, wx, by, 0, wallT, 1.05, sideWinW, trimMat, x, y, z, { climbable: true });
    }

    // Upper floor slab with stair cutout
    if (s < stories - 1) {
      const slabY = by + floorH;
      addSolidBox(group, colliders, 0, slabY - 0.16, 0, w - wallT * 2, 0.24, d - wallT * 2, floorMat, x, y, z);
    }
  }

  // Roof deck parapet cover (ruined asymmetric silhouette)
  const parapetH = 1.08;
  addSolidBox(group, colliders, -w * 0.22, totalH, -d * 0.5 + wallT * 0.5, w * 0.48, parapetH, wallT, trimMat, x, y, z, { climbable: true });
  addSolidBox(group, colliders, w * 0.28, totalH, d * 0.5 - wallT * 0.5, w * 0.36, parapetH, wallT, trimMat, x, y, z, { climbable: true });

  // Corner rebar / pilaster accents
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const pilaster = new THREE.Mesh(new THREE.BoxGeometry(0.65, totalH + 0.35, 0.65), trimMat);
      pilaster.position.set(sx * (w * 0.5 - 0.15), (totalH + 0.35) * 0.5, sz * (d * 0.5 - 0.15));
      pilaster.castShadow = true;
      pilaster.receiveShadow = true;
      group.add(pilaster);
    }
  }

  // Interior cover crates
  addSolidBox(group, colliders, -w * 0.25, 0, 0, 1.5, 1.05, 1.0, trimMat, x, y, z, { climbable: true, kind: 'cover' });

  return { group, colliders };
}

/**
 * Elevated sniper/guard watchtower (4 legs, bracing, platform, sandbag rails, roof).
 */
export function buildWatchtower(
  x: number,
  y: number,
  z: number,
  height: number,
  textures: ProceduralTextureSet,
  woodStyle: boolean
): BuiltStructure {
  const group = new THREE.Group();
  group.position.set(x, y, z);
  const colliders: AABB[] = [];
  const half = 2.0;

  const legMat = new THREE.MeshStandardMaterial({
    color: woodStyle ? 0x7b5c3c : 0x4c5258,
    map: woodStyle ? textures.woodMap : textures.metalMap,
    roughness: woodStyle ? 0.85 : 0.42,
    metalness: woodStyle ? 0.05 : 0.68,
  });
  const platMat = new THREE.MeshStandardMaterial({
    color: 0x6f5a42,
    map: textures.woodMap,
    roughness: 0.88,
    metalness: 0.05,
  });
  const bagMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.sandbagMap,
    roughness: 0.94,
    metalness: 0.02,
  });

  // 4 structural legs
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.28, height + 2.8, 0.28), legMat);
      leg.position.set(sx * half, (height + 2.8) * 0.5, sz * half);
      leg.castShadow = true;
      leg.receiveShadow = true;
      group.add(leg);
    }
  }

  // Cross-braces
  for (const level of [height * 0.35, height * 0.72]) {
    for (const sz of [-1, 1]) {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(half * 2, 0.18, 0.18), legMat);
      beam.position.set(0, level, sz * half);
      group.add(beam);
    }
    for (const sx of [-1, 1]) {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, half * 2), legMat);
      beam.position.set(sx * half, level, 0);
      group.add(beam);
    }
  }

  // Platform deck (solid collision for sniper & player)
  addSolidBox(group, colliders, 0, height - 0.25, 0, 4.6, 0.28, 4.6, platMat, x, y, z, { kind: 'tower' });

  // Sandbag perimeter rails
  addSolidBox(group, colliders, 0, height, -2.05, 4.3, 0.95, 0.45, bagMat, x, y, z, { climbable: true, kind: 'tower' });
  addSolidBox(group, colliders, 0, height, 2.05, 4.3, 0.95, 0.45, bagMat, x, y, z, { climbable: true, kind: 'tower' });
  addSolidBox(group, colliders, -2.05, height, 0, 0.45, 0.95, 3.6, bagMat, x, y, z, { climbable: true, kind: 'tower' });
  addSolidBox(group, colliders, 2.05, height, 0, 0.45, 0.95, 3.6, bagMat, x, y, z, { climbable: true, kind: 'tower' });

  // Sloped corrugated roof
  const roof = new THREE.Mesh(new THREE.BoxGeometry(5.1, 0.2, 5.1), legMat);
  roof.position.set(0, height + 2.85, 0);
  roof.rotation.x = 0.08;
  roof.castShadow = true;
  group.add(roof);

  // Base footprint collider (compact center block so player can walk near legs without clipping)
  colliders.push({
    minX: x - 0.7,
    minY: y,
    minZ: z - 0.7,
    maxX: x + 0.7,
    maxY: y + height,
    maxZ: z + 0.7,
    kind: 'tower',
  });

  group.add(createContactShadow(textures, 3.4, 0.42));

  return { group, colliders };
}

/**
 * Armored tactical vehicle (6 wheels, sloped hull, turret, antenna, armor slits).
 */
export function buildArmoredVehicle(
  x: number,
  y: number,
  z: number,
  rotY: number,
  textures: ProceduralTextureSet,
  snowTint = false
): BuiltStructure {
  const group = new THREE.Group();
  group.position.set(x, y, z);
  group.rotation.y = rotY;
  const colliders: AABB[] = [];

  const hullMat = new THREE.MeshStandardMaterial({
    color: snowTint ? 0xbec5c8 : 0x5c604e,
    map: textures.metalMap,
    roughness: 0.62,
    metalness: 0.35,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x26292c,
    roughness: 0.42,
    metalness: 0.72,
  });
  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x1b1c1e,
    roughness: 0.94,
    metalness: 0.04,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x243440,
    roughness: 0.14,
    metalness: 0.6,
  });

  const hull = new THREE.Mesh(new THREE.BoxGeometry(2.55, 1.15, 5.4), hullMat);
  hull.position.set(0, 1.05, 0);
  hull.castShadow = true;
  hull.receiveShadow = true;
  group.add(hull);

  const upperDeck = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.55, 3.8), hullMat);
  upperDeck.position.set(0, 1.85, 0.2);
  upperDeck.castShadow = true;
  group.add(upperDeck);

  const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.35, 0.12), glassMat);
  windshield.position.set(0, 1.85, -1.72);
  group.add(windshield);

  const bumper = new THREE.Mesh(new THREE.BoxGeometry(2.62, 0.32, 0.45), trimMat);
  bumper.position.set(0, 0.68, -2.75);
  group.add(bumper);

  // Turret ring & barrel
  const turret = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.78, 0.42, 10), trimMat);
  turret.position.set(0, 2.32, 0.25);
  turret.castShadow = true;
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.075, 1.8, 8), trimMat);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 2.34, -0.85);
  group.add(turret, barrel);

  // 6 heavy wheels
  for (const sx of [-1.28, 1.28]) {
    for (const sz of [-1.75, 0.0, 1.75]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.56, 0.38, 12), tireMat);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(sx, 0.56, sz);
      wheel.castShadow = true;
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.42, 8), hullMat);
      hub.rotation.z = Math.PI / 2;
      hub.position.set(sx, 0.56, sz);
      group.add(wheel, hub);
    }
  }

  // Radio whip antenna
  const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.022, 2.2, 5), trimMat);
  antenna.position.set(-0.9, 3.0, 1.8);
  group.add(antenna);

  group.add(createContactShadow(textures, 3.6, 0.48));

  // World-axis bounding box scaled modestly for clean rotation coverage
  const cos = Math.abs(Math.cos(rotY));
  const sin = Math.abs(Math.sin(rotY));
  const halfX = (2.6 * cos + 5.4 * sin) * 0.5;
  const halfZ = (2.6 * sin + 5.4 * cos) * 0.5;
  colliders.push({
    minX: x - halfX,
    minY: y,
    minZ: z - halfZ,
    maxX: x + halfX,
    maxY: y + 2.2,
    maxZ: z + halfZ,
    kind: 'vehicle',
  });

  return { group, colliders };
}

/**
 * Low cover cluster (concrete barrier, sandbags, wooden crate, or boulder).
 */
export function buildCoverProp(
  kind: 'barrier' | 'sandbags' | 'crate' | 'rock' | 'container',
  x: number,
  y: number,
  z: number,
  rotY: number,
  textures: ProceduralTextureSet,
  scale = 1
): BuiltStructure {
  const group = new THREE.Group();
  group.position.set(x, y, z);
  group.rotation.y = rotY;
  const colliders: AABB[] = [];

  let w = 2.6;
  let h = 1.1;
  let d = 0.7;
  let climbable = true;

  if (kind === 'barrier') {
    const mat = new THREE.MeshStandardMaterial({
      color: 0xd0ccc4,
      map: textures.concreteMap,
      roughness: 0.9,
      metalness: 0.05,
    });
    const base = new THREE.Mesh(new THREE.BoxGeometry(3.2 * scale, 0.42 * scale, 0.85 * scale), mat);
    base.position.y = 0.21 * scale;
    const top = new THREE.Mesh(new THREE.BoxGeometry(3.15 * scale, 0.72 * scale, 0.44 * scale), mat);
    top.position.y = 0.76 * scale;
    base.castShadow = top.castShadow = true;
    base.receiveShadow = top.receiveShadow = true;
    group.add(base, top);
    w = 3.2 * scale;
    h = 1.12 * scale;
    d = 0.85 * scale;
  } else if (kind === 'sandbags') {
    const mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.sandbagMap,
      roughness: 0.95,
      metalness: 0.02,
    });
    const stack1 = new THREE.Mesh(new THREE.BoxGeometry(3.0 * scale, 0.52 * scale, 0.8 * scale), mat);
    stack1.position.y = 0.26 * scale;
    const stack2 = new THREE.Mesh(new THREE.BoxGeometry(2.7 * scale, 0.48 * scale, 0.65 * scale), mat);
    stack2.position.y = 0.74 * scale;
    stack1.castShadow = stack2.castShadow = true;
    group.add(stack1, stack2);
    w = 3.0 * scale;
    h = 0.98 * scale;
    d = 0.82 * scale;
  } else if (kind === 'crate') {
    const mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.woodMap,
      roughness: 0.84,
      metalness: 0.05,
    });
    const trim = new THREE.MeshStandardMaterial({ color: 0x3b352c, roughness: 0.6, metalness: 0.4 });
    const box = new THREE.Mesh(new THREE.BoxGeometry(1.4 * scale, 1.15 * scale, 1.4 * scale), mat);
    box.position.y = 0.575 * scale;
    const band = new THREE.Mesh(new THREE.BoxGeometry(1.46 * scale, 0.14 * scale, 1.46 * scale), trim);
    band.position.y = 0.58 * scale;
    box.castShadow = true;
    box.receiveShadow = true;
    group.add(box, band);
    w = 1.45 * scale;
    h = 1.16 * scale;
    d = 1.45 * scale;
  } else if (kind === 'container') {
    const mat = new THREE.MeshStandardMaterial({
      color: 0x4b5c58,
      map: textures.metalMap,
      roughness: 0.68,
      metalness: 0.45,
    });
    const trim = new THREE.MeshStandardMaterial({ color: 0x2a3130, roughness: 0.5, metalness: 0.65 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(6.0 * scale, 2.7 * scale, 2.5 * scale), mat);
    body.position.y = 1.35 * scale;
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);
    for (let i = -2; i <= 2; i++) {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.2 * scale, 2.76 * scale, 2.58 * scale), trim);
      rib.position.set(i * 1.2 * scale, 1.35 * scale, 0);
      group.add(rib);
    }
    w = 6.0 * scale;
    h = 2.7 * scale;
    d = 2.55 * scale;
    climbable = false;
  } else {
    // Rock boulder cluster
    const mat = new THREE.MeshStandardMaterial({
      color: 0x7a7d80,
      map: textures.concreteMap,
      roughness: 0.92,
      metalness: 0.04,
    });
    const main = new THREE.Mesh(new THREE.DodecahedronGeometry(1.5 * scale, 0), mat);
    main.position.y = 0.72 * scale;
    main.scale.set(1.2, 0.78, 1.0);
    main.castShadow = true;
    main.receiveShadow = true;
    const sub = new THREE.Mesh(new THREE.DodecahedronGeometry(0.85 * scale, 0), mat);
    sub.position.set(1.1 * scale, 0.42 * scale, 0.5 * scale);
    sub.castShadow = true;
    group.add(main, sub);
    w = 2.9 * scale;
    h = 1.65 * scale;
    d = 2.4 * scale;
    climbable = scale < 0.95;
  }

  group.add(createContactShadow(textures, Math.max(w, d) * 0.62, 0.36));

  const cos = Math.abs(Math.cos(rotY));
  const sin = Math.abs(Math.sin(rotY));
  const hw = (w * cos + d * sin) * 0.5;
  const hd = (w * sin + d * cos) * 0.5;
  colliders.push({
    minX: x - hw,
    minY: y,
    minZ: z - hd,
    maxX: x + hw,
    maxY: y + h,
    maxZ: z + hd,
    climbable,
    kind: kind === 'rock' ? 'rock' : kind === 'container' ? 'building' : 'cover',
  });

  return { group, colliders };
}

/**
 * Builds a conifer pine tree (trunk + 3 tiered needle crowns) with snow option.
 */
export function buildPineTree(
  x: number,
  y: number,
  z: number,
  scale: number,
  textures: ProceduralTextureSet,
  snowy: boolean
): { group: THREE.Group; collider: AABB } {
  const group = new THREE.Group();
  group.position.set(x, y, z);

  const trunkMat = new THREE.MeshStandardMaterial({
    color: 0x4f3a28,
    map: textures.woodMap,
    roughness: 0.94,
    metalness: 0.02,
  });
  const needleMat = new THREE.MeshStandardMaterial({
    color: snowy ? 0x3b524a : 0x2e4c36,
    roughness: 0.88,
    metalness: 0.02,
  });
  const capMat = new THREE.MeshStandardMaterial({
    color: 0xdce6ed,
    roughness: 0.82,
    metalness: 0.04,
  });

  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22 * scale, 0.36 * scale, 3.6 * scale, 7), trunkMat);
  trunk.position.y = 1.8 * scale;
  trunk.castShadow = true;
  group.add(trunk);

  const tiers = [
    { y: 3.6, r: 2.35, h: 3.2 },
    { y: 5.5, r: 1.85, h: 2.9 },
    { y: 7.2, r: 1.25, h: 2.5 },
  ];
  for (const t of tiers) {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(t.r * scale, t.h * scale, 8), needleMat);
    cone.position.y = t.y * scale;
    cone.castShadow = true;
    cone.receiveShadow = true;
    group.add(cone);

    if (snowy) {
      const cap = new THREE.Mesh(new THREE.ConeGeometry(t.r * 0.76 * scale, t.h * 0.45 * scale, 8), capMat);
      cap.position.y = (t.y + t.h * 0.28) * scale;
      group.add(cap);
    }
  }

  group.add(createContactShadow(textures, 2.2 * scale, 0.34));

  return {
    group,
    collider: {
      minX: x - 0.48 * scale,
      minY: y,
      minZ: z - 0.48 * scale,
      maxX: x + 0.48 * scale,
      maxY: y + 6.5 * scale,
      maxZ: z + 0.48 * scale,
      kind: 'tree',
    },
  };
}
