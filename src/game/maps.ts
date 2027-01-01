import * as THREE from 'three';
import {
  buildArmoredVehicle,
  buildCoverProp,
  buildEnterableBuilding,
  buildPineTree,
  buildWatchtower,
} from './models';
import { ProceduralTextureSet } from './textures';
import { AABB, EnemyRole, MAP_CONFIGS, MapConfig, MapId, Vec3 } from './types';

export interface EnemySpawnPoint {
  pos: Vec3;
  role: EnemyRole;
  patrol: Vec3[];
}

export interface BuiltMap {
  config: MapConfig;
  root: THREE.Group;
  colliders: AABB[];
  coverNodes: Vec3[];
  enemySpawns: EnemySpawnPoint[];
  allySpawn: Vec3;
  playerSpawn: Vec3;
  playerStartYaw: number;
  boundaryRadius: number;
  weatherPoints: THREE.Points;
  groundHeightAt: (x: number, z: number) => number;
  dispose: () => void;
}

function createSkyDome(
  topColor: number,
  horizonColor: number,
  sunPos: Vec3,
  sunColor: number
): THREE.Mesh {
  const geo = new THREE.SphereGeometry(420, 32, 20);
  const sunDir = new THREE.Vector3(sunPos.x, sunPos.y, sunPos.z).normalize();
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    toneMapped: false,
    uniforms: {
      topColor: { value: new THREE.Color(topColor) },
      midColor: { value: new THREE.Color(topColor).lerp(new THREE.Color(horizonColor), 0.45) },
      horizonColor: { value: new THREE.Color(horizonColor) },
      sunDir: { value: sunDir },
      sunColor: { value: new THREE.Color(sunColor) },
    },
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 midColor;
      uniform vec3 horizonColor;
      uniform vec3 sunDir;
      uniform vec3 sunColor;
      varying vec3 vWorldDir;
      void main() {
        float h = clamp(vWorldDir.y, 0.0, 1.0);
        vec3 col = mix(horizonColor, midColor, smoothstep(0.0, 0.28, h));
        col = mix(col, topColor, smoothstep(0.24, 0.85, h));
        // Soft atmospheric sun glow
        float sunAmt = max(dot(normalize(vWorldDir), normalize(sunDir)), 0.0);
        col += sunColor * pow(sunAmt, 14.0) * 0.32;
        col += sunColor * pow(sunAmt, 220.0) * 0.9;
        // Subtle wispy horizon haze bands
        float band = sin(vWorldDir.x * 7.0 + vWorldDir.z * 5.0) * 0.5 + 0.5;
        col = mix(col, horizonColor * 1.06, band * 0.09 * (1.0 - smoothstep(0.04, 0.35, h)));
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }
    `,
  });
  return new THREE.Mesh(geo, mat);
}

function createWeatherParticles(
  type: 'dust' | 'mist' | 'snow',
  textures: ProceduralTextureSet
): THREE.Points {
  const count = type === 'snow' ? 680 : 380;
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    positions[i * 3] = (Math.random() - 0.5) * 190;
    positions[i * 3 + 1] = Math.random() * 44;
    positions[i * 3 + 2] = (Math.random() - 0.5) * 190;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

  const mat = new THREE.PointsMaterial({
    map: textures.particleSoftMap,
    color: type === 'snow' ? 0xf2f6fa : type === 'mist' ? 0xd2ddd6 : 0xcab89d,
    size: type === 'snow' ? 0.58 : 0.44,
    transparent: true,
    opacity: type === 'snow' ? 0.68 : 0.34,
    depthWrite: false,
  });

  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  return pts;
}

export function buildMap(
  mapId: MapId,
  textures: ProceduralTextureSet
): BuiltMap {
  const config = MAP_CONFIGS.find((m) => m.id === mapId) ?? MAP_CONFIGS[0];
  const root = new THREE.Group();
  const colliders: AABB[] = [];
  const coverNodes: Vec3[] = [];
  const enemySpawns: EnemySpawnPoint[] = [];

  const groundHeightAt = (x: number, z: number): number => {
    const dist = Math.hypot(x, z);
    const rim = dist > 92 ? (dist - 92) * 0.14 : 0;
    if (mapId === 'snowy-mountains') {
      const undul =
        Math.sin(x * 0.032) * Math.cos(z * 0.028) * 1.45 +
        Math.sin(x * 0.015 - z * 0.02) * 1.1;
      const flattenCenter = Math.min(1, Math.max(0, (dist - 22) / 55));
      return undul * flattenCenter + rim * 1.8;
    }
    if (mapId === 'forest-base') {
      const undul = Math.sin(x * 0.028) * Math.sin(z * 0.03) * 0.85;
      const flattenCenter = Math.min(1, Math.max(0, (dist - 26) / 60));
      return undul * flattenCenter + rim * 1.3;
    }
    // Ruined city: mostly flat plaza/avenue rising to natural rubble berms at perimeter
    return rim * 1.1;
  };

  // Sky dome
  root.add(createSkyDome(config.skyTop, config.skyHorizon, config.sunPosition, config.sunColor));

  // Extended terrain plane beyond playable bounds (no floating box edges)
  const terrainSize = 520;
  const segs = 48;
  const groundGeo = new THREE.PlaneGeometry(terrainSize, terrainSize, segs, segs);
  groundGeo.rotateX(-Math.PI / 2);
  const posAttr = groundGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < posAttr.count; i++) {
    const vx = posAttr.getX(i);
    const vz = posAttr.getZ(i);
    posAttr.setY(i, groundHeightAt(vx, vz));
  }
  groundGeo.computeVertexNormals();

  const groundTex =
    mapId === 'snowy-mountains'
      ? textures.groundSnowMap
      : mapId === 'forest-base'
      ? textures.groundForestMap
      : textures.groundCityMap;

  const groundMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: groundTex,
    bumpMap: textures.groundBump,
    bumpScale: 0.12,
    roughness: mapId === 'snowy-mountains' ? 0.82 : 0.94,
    metalness: 0.02,
  });
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.receiveShadow = true;
  root.add(ground);

  const registerCover = (x: number, z: number) => {
    coverNodes.push({ x, y: groundHeightAt(x, z), z });
  };

  const addStruct = (s: { group: THREE.Group; colliders: AABB[] }) => {
    root.add(s.group);
    colliders.push(...s.colliders);
  };

  // Spawn setup: player starts south facing north (-Z) toward main compound & sniper tower vista
  const playerSpawn = { x: 0, y: groundHeightAt(0, 62), z: 62 };
  const playerStartYaw = 0;
  let allySpawn: Vec3 = { x: -10, y: groundHeightAt(-10, 12), z: 12 };

  if (mapId === 'ruined-city') {
    // Weathered asphalt road strip with procedural cracks, tire tracks & dust edges
    const roadMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.asphaltMap,
      roughness: 0.92,
      metalness: 0.04,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    const road = new THREE.Mesh(new THREE.PlaneGeometry(14.5, 196), roadMat);
    road.rotation.x = -Math.PI / 2;
    road.position.set(0, 0.03, -5);
    road.receiveShadow = true;
    root.add(road);

    // Concrete road curbs & subtle weathered streetlamps for foreground depth
    const curbMat = new THREE.MeshStandardMaterial({ color: 0x7a756c, roughness: 0.9 });
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x383c40, roughness: 0.45, metalness: 0.72 });
    for (const side of [-1, 1]) {
      const curb = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.18, 192), curbMat);
      curb.position.set(side * 7.55, 0.09, -5);
      curb.receiveShadow = true;
      root.add(curb);

      for (let lz = -50; lz <= 54; lz += 26) {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.13, 6.2, 6), poleMat);
        pole.position.set(side * 8.2, 3.1, lz);
        pole.castShadow = true;
        const arm = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.12, 0.14), poleMat);
        arm.position.set(side * 7.6, 6.1, lz);
        root.add(pole, arm);
      }
    }

    // Subtle faded road center dashes
    const stripeMat = new THREE.MeshBasicMaterial({ color: 0xd8c9a3, transparent: true, opacity: 0.48 });
    for (let z = -80; z <= 70; z += 10) {
      const dash = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 3.6), stripeMat);
      dash.rotation.x = -Math.PI / 2;
      dash.position.set(0, 0.048, z);
      root.add(dash);
    }

    // Enterable multi-story buildings flanking the avenue
    addStruct(buildEnterableBuilding(-18, 0, -26, 13, 12, 2, textures, 'concrete'));
    addStruct(buildEnterableBuilding(19, 0, -18, 13, 11, 2, textures, 'brick'));
    addStruct(buildEnterableBuilding(-21, 0, 18, 11, 10, 1, textures, 'brick'));
    addStruct(buildEnterableBuilding(22, 0, 24, 12, 10, 1, textures, 'concrete'));
    // Central north command ruin (commander HQ)
    addStruct(buildEnterableBuilding(0, 0, -56, 18, 12, 2, textures, 'concrete'));

    // Elevated sniper watchtower framing spawn vista
    addStruct(buildWatchtower(14, 0, -48, 7.2, textures, false));
    addStruct(buildWatchtower(-24, 0, -46, 6.2, textures, false));

    // Armored vehicles & shipping containers
    addStruct(buildArmoredVehicle(-5.5, 0, 28, 0.32, textures, false));
    addStruct(buildArmoredVehicle(7.5, 0, -34, -0.55, textures, false));
    addStruct(buildCoverProp('container', -14, 0, -4, 0.15, textures, 1));
    addStruct(buildCoverProp('container', 15, 0, 4, -0.22, textures, 1));

    // Street cover barriers & sandbags
    const barriers: Array<[number, number, number, 'barrier' | 'sandbags' | 'crate']> = [
      [-2.5, 48, 0.12, 'barrier'],
      [3.8, 42, -0.2, 'sandbags'],
      [-6.5, 16, 0.25, 'barrier'],
      [5.5, 12, -0.1, 'crate'],
      [-2.0, -8, 0.05, 'barrier'],
      [8.0, -12, 0.35, 'sandbags'],
      [-10.5, -36, -0.18, 'barrier'],
      [2.5, -40, 0.08, 'sandbags'],
      [0, 24, 0.2, 'barrier'],
      [-12, 34, -0.4, 'crate'],
      [11, 38, 0.3, 'barrier'],
    ];
    for (const [bx, bz, rot, kind] of barriers) {
      addStruct(buildCoverProp(kind, bx, 0, bz, rot, textures, 1));
      registerCover(bx, bz + 1.8);
    }

    // Perimeter distant skyscraper silhouettes with procedural window facades
    const rimMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.skylineWindowMap,
      roughness: 0.92,
      metalness: 0.08,
    });
    const count = 26;
    const rimGeo = new THREE.BoxGeometry(1, 1, 1);
    const rimInst = new THREE.InstancedMesh(rimGeo, rimMat, count);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      const dist = 108 + (i % 3) * 16;
      const h = 16 + ((i * 19) % 30);
      const w = 13 + ((i * 7) % 11);
      dummy.position.set(Math.cos(a) * dist, h * 0.5 - 1, Math.sin(a) * dist);
      dummy.scale.set(w, h, 10 + (i % 4) * 3);
      dummy.rotation.y = a + Math.PI * 0.5;
      dummy.updateMatrix();
      rimInst.setMatrixAt(i, dummy.matrix);
    }
    rimInst.computeBoundingSphere();
    root.add(rimInst);

    // Enemy spawns (clear sightlines from spawn + compound patrols + tower snipers)
    enemySpawns.push(
      {
        pos: { x: 0, y: 0, z: -48 },
        role: 'commander',
        patrol: [
          { x: -6, y: 0, z: -46 },
          { x: 6, y: 0, z: -46 },
          { x: 0, y: 0, z: -54 },
        ],
      },
      {
        pos: { x: 14, y: 7.3, z: -48 },
        role: 'sniper',
        patrol: [{ x: 14, y: 7.3, z: -48 }],
      },
      {
        pos: { x: -24, y: 6.3, z: -46 },
        role: 'sniper',
        patrol: [{ x: -24, y: 6.3, z: -46 }],
      },
      {
        pos: { x: -6, y: 0, z: 8 },
        role: 'patrol',
        patrol: [
          { x: -6, y: 0, z: 8 },
          { x: 8, y: 0, z: 6 },
        ],
      },
      {
        pos: { x: 10, y: 0, z: -18 },
        role: 'rifleman',
        patrol: [
          { x: 10, y: 0, z: -18 },
          { x: 4, y: 0, z: -28 },
        ],
      },
      {
        pos: { x: -12, y: 0, z: -24 },
        role: 'rifleman',
        patrol: [
          { x: -12, y: 0, z: -24 },
          { x: -6, y: 0, z: -36 },
        ],
      },
      {
        pos: { x: -18, y: 3.7, z: -26 },
        role: 'sniper',
        patrol: [{ x: -18, y: 3.7, z: -26 }],
      },
      {
        pos: { x: 2, y: 0, z: -26 },
        role: 'patrol',
        patrol: [
          { x: -4, y: 0, z: -22 },
          { x: 7, y: 0, z: -24 },
        ],
      }
    );

    allySpawn = { x: -4, y: 0, z: 24 };
  } else if (mapId === 'forest-base') {
    // Timber military base compounds
    addStruct(buildEnterableBuilding(0, groundHeightAt(0, -48), -48, 16, 11, 1, textures, 'timber'));
    addStruct(buildEnterableBuilding(-20, groundHeightAt(-20, -14), -14, 12, 10, 1, textures, 'timber'));
    addStruct(buildEnterableBuilding(20, groundHeightAt(20, -10), -10, 12, 10, 1, textures, 'timber'));

    addStruct(buildWatchtower(14, groundHeightAt(14, -40), -40, 7.0, textures, true));
    addStruct(buildWatchtower(-18, groundHeightAt(-18, -42), -42, 6.5, textures, true));
    addStruct(buildArmoredVehicle(-6, groundHeightAt(-6, -24), -24, 0.4, textures, false));
    addStruct(buildArmoredVehicle(10, groundHeightAt(10, 16), 16, -0.35, textures, false));

    const props: Array<[number, number, number, 'sandbags' | 'crate' | 'container' | 'rock']> = [
      [-3, 46, 0.1, 'sandbags'],
      [5, 36, -0.15, 'crate'],
      [-8, 22, 0.25, 'sandbags'],
      [6, 2, -0.1, 'sandbags'],
      [-10, -4, 0.1, 'container'],
      [9, -28, -0.3, 'crate'],
      [-4, -36, 0.0, 'sandbags'],
      [14, 28, 0.4, 'rock'],
      [-15, 30, -0.5, 'rock'],
    ];
    for (const [bx, bz, rot, kind] of props) {
      addStruct(buildCoverProp(kind, bx, groundHeightAt(bx, bz), bz, rot, textures, 1));
      registerCover(bx, bz + 1.6);
    }

    // Lush conifer grove encircling playable perimeter
    for (let i = 0; i < 64; i++) {
      const angle = (i / 64) * Math.PI * 2 + (i % 3) * 0.04;
      const dist = 48 + (i % 4) * 14 + (i % 7) * 2.5;
      const tx = Math.cos(angle) * dist;
      const tz = Math.sin(angle) * dist;
      // Keep direct spawn corridor open
      if (Math.abs(tx) < 12 && tz > 25) continue;
      const sc = 0.85 + ((i * 13) % 45) / 100;
      const tree = buildPineTree(tx, groundHeightAt(tx, tz), tz, sc, textures, false);
      root.add(tree.group);
      if (dist < 85) colliders.push(tree.collider);
    }
    // Mid-field tactical pine clusters
    const midTrees = [
      [-12, 38], [16, 40], [-28, 6], [28, 12], [-30, -28], [30, -26],
    ];
    for (const [tx, tz] of midTrees) {
      const tree = buildPineTree(tx, groundHeightAt(tx, tz), tz, 1.08, textures, false);
      root.add(tree.group);
      colliders.push(tree.collider);
    }

    enemySpawns.push(
      {
        pos: { x: 0, y: groundHeightAt(0, -40), z: -40 },
        role: 'commander',
        patrol: [
          { x: -7, y: groundHeightAt(-7, -38), z: -38 },
          { x: 7, y: groundHeightAt(7, -38), z: -38 },
        ],
      },
      {
        pos: { x: 14, y: groundHeightAt(14, -40) + 7.1, z: -40 },
        role: 'sniper',
        patrol: [{ x: 14, y: groundHeightAt(14, -40) + 7.1, z: -40 }],
      },
      {
        pos: { x: -18, y: groundHeightAt(-18, -42) + 6.6, z: -42 },
        role: 'sniper',
        patrol: [{ x: -18, y: groundHeightAt(-18, -42) + 6.6, z: -42 }],
      },
      {
        pos: { x: -8, y: groundHeightAt(-8, 10), z: 10 },
        role: 'patrol',
        patrol: [
          { x: -8, y: groundHeightAt(-8, 10), z: 10 },
          { x: 5, y: groundHeightAt(5, 8), z: 8 },
        ],
      },
      {
        pos: { x: 12, y: groundHeightAt(12, -16), z: -16 },
        role: 'rifleman',
        patrol: [
          { x: 12, y: groundHeightAt(12, -16), z: -16 },
          { x: 2, y: groundHeightAt(2, -26), z: -26 },
        ],
      },
      {
        pos: { x: -14, y: groundHeightAt(-14, -22), z: -22 },
        role: 'rifleman',
        patrol: [
          { x: -14, y: groundHeightAt(-14, -22), z: -22 },
          { x: -6, y: groundHeightAt(-6, -32), z: -32 },
        ],
      },
      {
        pos: { x: 4, y: groundHeightAt(4, -28), z: -28 },
        role: 'patrol',
        patrol: [
          { x: 4, y: groundHeightAt(4, -28), z: -28 },
          { x: -5, y: groundHeightAt(-5, -20), z: -20 },
        ],
      }
    );
    allySpawn = { x: -5, y: groundHeightAt(-5, 22), z: 22 };
  } else {
    // Snowy Mountains: alpine radar bunker, ridges, crags, snow-dusted pines
    addStruct(buildEnterableBuilding(0, groundHeightAt(0, -54), -54, 18, 12, 2, textures, 'snow-bunker'));
    addStruct(buildEnterableBuilding(-20, groundHeightAt(-20, -16), -16, 11, 9, 1, textures, 'snow-bunker'));
    addStruct(buildWatchtower(18, groundHeightAt(18, -42), -42, 7.6, textures, false));
    addStruct(buildArmoredVehicle(7, groundHeightAt(7, -26), -26, -0.42, textures, true));
    addStruct(buildArmoredVehicle(-8, groundHeightAt(-8, 18), 18, 0.28, textures, true));

    // Iconic ridge radar dome landmark on top of main bunker
    const domeMat = new THREE.MeshStandardMaterial({
      color: 0xe6edf2,
      roughness: 0.35,
      metalness: 0.2,
    });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(3.2, 16, 12), domeMat);
    dome.position.set(0, groundHeightAt(0, -54) + 9.2, -54);
    dome.castShadow = true;
    root.add(dome);

    const rocks: Array<[number, number, number, 'rock' | 'barrier' | 'sandbags']> = [
      [-4, 46, 0.2, 'barrier'],
      [6, 38, -0.3, 'rock'],
      [-10, 26, 0.5, 'rock'],
      [9, 10, -0.2, 'sandbags'],
      [-6, -4, 0.3, 'rock'],
      [14, -18, 0.6, 'rock'],
      [-12, -36, -0.25, 'barrier'],
      [4, -38, 0.1, 'sandbags'],
      [0, 14, 0.05, 'rock'],
    ];
    for (const [rx, rz, rot, kind] of rocks) {
      addStruct(buildCoverProp(kind, rx, groundHeightAt(rx, rz), rz, rot, textures, kind === 'rock' ? 0.92 : 1));
      registerCover(rx, rz + 1.8);
    }

    // Alpine snow peaks framing horizon
    const peakMat = new THREE.MeshStandardMaterial({
      color: 0xcbd6e0,
      roughness: 0.85,
      metalness: 0.05,
    });
    const peakGeo = new THREE.ConeGeometry(28, 52, 6);
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2;
      const d = 132 + (i % 3) * 18;
      const peak = new THREE.Mesh(peakGeo, peakMat);
      peak.position.set(Math.cos(a) * d, 18 + (i % 4) * 5, Math.sin(a) * d);
      peak.rotation.y = a;
      peak.scale.set(1 + (i % 3) * 0.25, 0.85 + (i % 4) * 0.2, 1);
      root.add(peak);
    }

    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * Math.PI * 2;
      const d = 54 + (i % 3) * 14;
      const tx = Math.cos(a) * d;
      const tz = Math.sin(a) * d;
      if (Math.abs(tx) < 14 && tz > 25) continue;
      const tree = buildPineTree(tx, groundHeightAt(tx, tz), tz, 0.9 + (i % 3) * 0.15, textures, true);
      root.add(tree.group);
      if (d < 80) colliders.push(tree.collider);
    }

    enemySpawns.push(
      {
        pos: { x: 0, y: groundHeightAt(0, -45), z: -45 },
        role: 'commander',
        patrol: [
          { x: -6, y: groundHeightAt(-6, -44), z: -44 },
          { x: 6, y: groundHeightAt(6, -44), z: -44 },
        ],
      },
      {
        pos: { x: 18, y: groundHeightAt(18, -42) + 7.7, z: -42 },
        role: 'sniper',
        patrol: [{ x: 18, y: groundHeightAt(18, -42) + 7.7, z: -42 }],
      },
      {
        pos: { x: 0, y: groundHeightAt(0, -54) + 7.3, z: -50 },
        role: 'sniper',
        patrol: [{ x: 0, y: groundHeightAt(0, -54) + 7.3, z: -50 }],
      },
      {
        pos: { x: -7, y: groundHeightAt(-7, 4), z: 4 },
        role: 'patrol',
        patrol: [
          { x: -7, y: groundHeightAt(-7, 4), z: 4 },
          { x: 6, y: groundHeightAt(6, 2), z: 2 },
        ],
      },
      {
        pos: { x: 10, y: groundHeightAt(10, -22), z: -22 },
        role: 'rifleman',
        patrol: [
          { x: 10, y: groundHeightAt(10, -22), z: -22 },
          { x: 2, y: groundHeightAt(2, -34), z: -34 },
        ],
      },
      {
        pos: { x: -12, y: groundHeightAt(-12, -16), z: -16 },
        role: 'rifleman',
        patrol: [
          { x: -12, y: groundHeightAt(-12, -16), z: -16 },
          { x: -5, y: groundHeightAt(-5, -32), z: -32 },
        ],
      }
    );
    allySpawn = { x: -4, y: groundHeightAt(-4, 24), z: 24 };
  }

  const weatherPoints = createWeatherParticles(config.weatherType, textures);
  root.add(weatherPoints);

  const dispose = () => {
    root.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.geometry) mesh.geometry.dispose();
      if (mesh.material) {
        if (Array.isArray(mesh.material)) {
          mesh.material.forEach((m) => m.dispose());
        } else {
          mesh.material.dispose();
        }
      }
    });
  };

  return {
    config,
    root,
    colliders,
    coverNodes,
    enemySpawns,
    allySpawn,
    playerSpawn,
    playerStartYaw,
    boundaryRadius: 86,
    weatherPoints,
    groundHeightAt,
    dispose,
  };
}
