/**
 * The skating map: a boarded rink with gates onto a network of unfenced ice
 * trails, running round mountains, past odd scenery and out to frozen ponds,
 * with a cliff down the east side. Everything is flat (y = 0) and the same data
 * drives both the meshes and the collisions.
 */
import * as THREE from 'three';
import { mulberry32 } from '../core/math';
import type { Obstacle, ObstacleKind, Pickup, PickupKind } from './Chunk';
import type { Level } from './World';
import { geos, mats } from './props';

const RINK_HALF_W = 42;
const RINK_HALF_L = 70;
const CORNER = 26;
export const RINK_START_Z = 5;

/** Half width of the ice trails. */
export const TRAIL_HALF = 9;
/** Edge of the cliff: nothing gets past this x. */
export const CLIFF_X = 182;
const WORLD_MIN_X = -480;
const WORLD_HALF_Z = 520;

const TRAIL_POINTS: [number, number][][] = [
  // 0-2: loops from the rink (north woods, west woods, cliff overlook).
  [[0, -50], [0, -110], [30, -165], [90, -180], [140, -140], [140, -80], [100, -35], [55, -25], [25, -25]],
  [[-25, -25], [-60, -25], [-115, -40], [-165, 0], [-170, 70], [-135, 135], [-70, 150], [-25, 120], [-12, 90], [-12, 50]],
  [[25, 28], [60, 28], [115, 15], [160, 40], [170, 90], [160, 140], [120, 170], [65, 160], [25, 125], [12, 90], [12, 50]],
  // 3: mountain pass, north woods to west woods.
  [[0, -95], [-3, -160], [-20, -240], [-25, -330], [-70, -405], [-150, -420], [-205, -350], [-205, -250], [-200, -150], [-190, -70], [-165, 0]],
  // 4: cactus garden.
  [[-170, 40], [-180, 100], [-230, 140], [-300, 150], [-370, 120], [-390, 50], [-350, -20], [-270, -35], [-210, -15], [-165, 0]],
  // 5: the weird road, cactus garden round to the cliff loop.
  [[-300, 150], [-345, 215], [-345, 310], [-275, 370], [-180, 350], [-90, 385], [0, 370], [65, 310], [90, 235], [65, 160]],
  // 6-8: dead-end spurs, each finishing on a pond.
  [[-180, 350], [-190, 405], [-230, 455]],
  [[-150, -420], [-235, -440], [-300, -420], [-326, -388]],
  [[-350, -20], [-385, -90], [-390, -170], [-385, -215]],
];

export const TRAILS: THREE.Vector3[][] = TRAIL_POINTS.map((pts) => {
  const curve = new THREE.CatmullRomCurve3(
    pts.map(([x, z]) => new THREE.Vector3(x, 0, z)),
    false,
    'centripetal',
  );
  return curve.getSpacedPoints(Math.round(curve.getLength() / 4));
});

/** Big enough that the chase camera passes under it from anywhere on the ice. */
const ARCH_SCALE = 1.3;

/** Donut arches you skate through, square across their trail. */
export const ARCHES = [[5, 0.35], [5, 0.72], [3, 0.5]].map(([trail, f]) => {
  const pts = TRAILS[trail];
  const i = Math.floor(f * (pts.length - 2));
  return { trail, x: pts[i].x, z: pts[i].z, rot: Math.atan2(pts[i + 1].x - pts[i].x, pts[i + 1].z - pts[i].z) };
});

/** Where the arches meet the ground, so nothing grows through them. */
const ARCH_FEET = ARCHES.flatMap((a) =>
  [-1, 1].map((s) => ({ x: a.x + Math.cos(a.rot) * 12.5 * ARCH_SCALE * s, z: a.z - Math.sin(a.rot) * 12.5 * ARCH_SCALE * s })),
);

/** Frozen ponds at the ends of the spurs, wide enough to turn round in. */
export const PONDS = [
  { x: -240, z: 470, r: 36 }, // UFO
  { x: -345, z: -360, r: 40 }, // rubber duck
  { x: -385, z: -240, r: 38 }, // snowman king
];

/** Solid peaks the trails wind between. */
export const MOUNTAINS = [
  { x: -105, z: -300, r: 52, h: 95 },
  { x: -285, z: -190, r: 46, h: 80 },
  { x: -278, z: 58, r: 34, h: 55 },
  { x: -75, z: 262, r: 46, h: 75 },
  { x: -230, z: 255, r: 36, h: 50 },
  { x: 85, z: -300, r: 55, h: 90 },
];

/** Things too big to be ordinary obstacles: you just slide round them. */
const SOLIDS = [
  ...MOUNTAINS.map((m) => ({ x: m.x, z: m.z, r: m.r * 0.95 })),
  { x: PONDS[1].x, z: PONDS[1].z, r: 4.5 },
  { x: PONDS[2].x, z: PONDS[2].z, r: 3 },
  { x: PONDS[0].x, z: PONDS[0].z, r: 7 },
];

/** Distance to the nearest trail centre line. */
function trailDistance(x: number, z: number): number {
  let best = Infinity;
  for (const trail of TRAILS) {
    for (let i = 1; i < trail.length; i++) {
      const a = trail[i - 1];
      const b = trail[i];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz)));
      best = Math.min(best, (x - a.x - dx * t) ** 2 + (z - a.z - dz * t) ** 2);
    }
  }
  return Math.sqrt(best);
}

/** How far a point is from the edge of the outdoor ice (negative on it). */
function iceGap(x: number, z: number): number {
  let gap = trailDistance(x, z) - TRAIL_HALF;
  for (const p of PONDS) gap = Math.min(gap, Math.hypot(x - p.x, z - p.z) - p.r);
  return gap;
}

/** Signed distance to the board line (negative inside) and the outward normal. */
function boards(x: number, z: number): { d: number; nx: number; nz: number } {
  const qx = Math.abs(x) - (RINK_HALF_W - CORNER);
  const qz = Math.abs(z) - (RINK_HALF_L - CORNER);
  const ox = Math.max(qx, 0);
  const oz = Math.max(qz, 0);
  const len = Math.hypot(ox, oz);
  const d = len + Math.min(Math.max(qx, qz), 0) - CORNER;
  const sx = Math.sign(x) || 1;
  const sz = Math.sign(z) || 1;
  if (len > 0) return { d, nx: (sx * ox) / len, nz: (sz * oz) / len };
  return qx > qz ? { d, nx: sx, nz: 0 } : { d, nx: 0, nz: sz };
}

export type Surface = 'rink' | 'trail' | 'snow';

export function surfaceAt(x: number, z: number): Surface {
  if (boards(x, z).d <= 0.4) return 'rink';
  return iceGap(x, z) <= 0 ? 'trail' : 'snow';
}

/** Keep a point off the cliff, out of mountains and inside the map. Returns the wall normal if it hit. */
export function keepInWorld(pos: THREE.Vector3, margin: number): { x: number; z: number } | null {
  let n: { x: number; z: number } | null = null;
  for (const s of SOLIDS) {
    const dx = pos.x - s.x;
    const dz = pos.z - s.z;
    const d = Math.hypot(dx, dz);
    if (d >= s.r + margin || d < 0.001) continue;
    pos.x = s.x + (dx / d) * (s.r + margin);
    pos.z = s.z + (dz / d) * (s.r + margin);
    n = { x: -dx / d, z: -dz / d };
  }
  if (pos.x > CLIFF_X - margin) {
    pos.x = CLIFF_X - margin;
    n = { x: 1, z: 0 };
  } else if (pos.x < WORLD_MIN_X) {
    pos.x = WORLD_MIN_X;
    n = { x: -1, z: 0 };
  }
  if (Math.abs(pos.z) > WORLD_HALF_Z) {
    n = { x: 0, z: Math.sign(pos.z) };
    pos.z = n.z * WORLD_HALF_Z;
  }
  return n;
}

/** Board faces: how close you can get from inside, and from outside. */
const INNER = -0.5;
const OUTER = 1.3;

/**
 * Boards are solid from both sides except at the gates. `prev` says which side
 * you came from. Returns the normal pointing into whatever blocked you.
 */
export function blockAtBoards(prevX: number, prevZ: number, pos: THREE.Vector3): { x: number; z: number } | null {
  const now = boards(pos.x, pos.z);
  const was = boards(prevX, prevZ).d;
  const fromInside = was <= INNER || (was < OUTER && was < (INNER + OUTER) / 2);
  if (fromInside ? now.d <= INNER : now.d >= OUTER) return null;
  if (trailDistance(pos.x, pos.z) < TRAIL_HALF - 0.4) return null;
  const push = (fromInside ? INNER : OUTER) - now.d;
  pos.x += now.nx * push;
  pos.z += now.nz * push;
  const s = fromInside ? 1 : -1;
  return { x: now.nx * s, z: now.nz * s };
}

/** Outline of the rink in the XY plane (Y maps to world -Z). */
function outline(grow = 0): THREE.Shape {
  const w = RINK_HALF_W + grow;
  const l = RINK_HALF_L + grow;
  const r = CORNER + grow;
  const s = new THREE.Shape();
  s.absarc(w - r, l - r, r, 0, Math.PI / 2, false);
  s.absarc(-(w - r), l - r, r, Math.PI / 2, Math.PI, false);
  s.absarc(-(w - r), -(l - r), r, Math.PI, Math.PI * 1.5, false);
  s.absarc(w - r, -(l - r), r, Math.PI * 1.5, Math.PI * 2, false);
  s.closePath();
  return s;
}

const RINK_OBSTACLES: ['cone' | 'snowman', number, number][] = [
  ['cone', -14, -22],
  ['cone', 14, -22],
  ['cone', -26, 4],
  ['cone', 26, -4],
  ['cone', -12, 30],
  ['cone', 14, 34],
  ['cone', -8, -56],
  ['snowman', -22, -44],
  ['snowman', 22, 46],
  ['snowman', 10, -8],
  ['snowman', -24, 38],
  ['snowman', 24, -40],
];

const RINK_NITROS: [number, number][] = [
  [0, -30],
  [30, 6],
  [-30, 10],
  [0, 40],
];

/** A kind of thing you can bump into: its look, collider radius and height. */
interface Prop {
  kind: ObstacleKind;
  geo: THREE.BufferGeometry;
  r: number;
  h: number;
}

const CACTUS: Prop = { kind: 'cactus', geo: geos.cactus, r: 0.8, h: 4.5 };
const MUSHROOM: Prop = { kind: 'weird', geo: geos.mushroom, r: 0.9, h: 4 };
const CANDY: Prop = { kind: 'weird', geo: geos.candyCane, r: 0.5, h: 5 };
const FLAMINGO: Prop = { kind: 'weird', geo: geos.flamingo, r: 0.5, h: 3 };
const PINES: Prop[] = geos.trees.map((geo) => ({ kind: 'tree', geo, r: 0.9, h: 6 }));

/** What grows beside the ice depends on where you are. */
function sceneryAt(x: number, z: number, roll: number): Prop {
  const pine = PINES[Math.floor(roll * 997) % PINES.length];
  // Cactus garden out west.
  if (x < -192 && z > -70 && z < 185) return roll < 0.85 ? CACTUS : roll < 0.93 ? FLAMINGO : pine;
  // The weird road down south.
  if (z > 195) return roll < 0.4 ? MUSHROOM : roll < 0.65 ? CANDY : roll < 0.75 ? FLAMINGO : roll < 0.82 ? CACTUS : pine;
  return pine;
}

/** Seconds before a collected pickup comes back. */
const RESPAWN: Record<PickupKind, number> = { coin: 9, nitro: 7, medkit: 25, syringe: 25 };

/** Size of the squares the forest is batched into, so off-screen ones are skipped. */
const BATCH_CELL = 140;

export class Rink implements Level {
  private readonly group = new THREE.Group();
  private readonly obstacles: Obstacle[] = [];
  private readonly pickups: Pickup[] = [];
  private readonly timers = new Map<Obstacle | Pickup, number>();
  /** Stand-in mesh for batched scenery, which never moves on its own. */
  private readonly still = new THREE.Mesh();
  private readonly batches = new Map<string, { geo: THREE.BufferGeometry; matrices: THREE.Matrix4[] }>();
  private readonly dummy = new THREE.Object3D();
  private saucer: THREE.Mesh | null = null;

  constructor(scene: THREE.Scene) {
    this.group.visible = false;
    scene.add(this.group);
    this.buildGround();
    this.buildIce();
    this.buildMarkings();
    this.buildBoards();
    this.buildMountains();
    this.buildCliff();
    this.buildForest();
    this.buildLandmarks();
    this.flushBatches();
    for (const [kind, x, z] of RINK_OBSTACLES) {
      const cone = kind === 'cone';
      this.addObstacle({ kind, geo: cone ? geos.cone : geos.snowman, r: cone ? 0.6 : 0.85, h: cone ? 1.2 : 3.3 }, x, z);
    }
    for (const [x, z] of RINK_NITROS) this.addPickup('nitro', x, z);
    // A loop of coins to lap inside the rink.
    for (let i = 0; i < 32; i++) {
      const a = (i / 32) * Math.PI * 2;
      this.addPickup('coin', Math.sin(a) * 33, Math.cos(a) * 58);
    }
    this.addTrailPickups();
  }

  /** Add a mesh built in the XY plane, laid down flat at height y. */
  private flat(geo: THREE.BufferGeometry, color: number, y: number, x = 0, z = 0): void {
    const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color }));
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, y, z);
    m.receiveShadow = true;
    this.group.add(m);
  }

  private buildGround(): void {
    // The snow stops dead at the cliff edge.
    const w = CLIFF_X + 900;
    this.flat(new THREE.PlaneGeometry(w, 1800), 0xeef5ff, -0.24, CLIFF_X - w / 2, 0);
    this.flat(new THREE.ShapeGeometry(outline(), 24), 0xbfe6fa, 0);
  }

  /** Trails and ponds. A darker rim under the ice shows exactly where you'll fall off. */
  private buildIce(): void {
    const ice = new THREE.MeshLambertMaterial({ color: 0xbfe6fa, side: THREE.DoubleSide });
    const rim = new THREE.MeshLambertMaterial({ color: 0x6fb2e0, side: THREE.DoubleSide });
    const ribbon = (trail: THREE.Vector3[], half: number, y: number, mat: THREE.Material): void => {
      const verts: number[] = [];
      const index: number[] = [];
      trail.forEach((p, i) => {
        const a = trail[Math.max(0, i - 1)];
        const b = trail[Math.min(trail.length - 1, i + 1)];
        const len = Math.hypot(b.x - a.x, b.z - a.z);
        const rx = (-(b.z - a.z) / len) * half;
        const rz = ((b.x - a.x) / len) * half;
        verts.push(p.x - rx, y, p.z - rz, p.x + rx, y, p.z + rz);
        if (i > 0) {
          const k = i * 2;
          index.push(k - 2, k - 1, k, k - 1, k + 1, k);
        }
      });
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
      geo.setIndex(index);
      geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo, mat);
      mesh.receiveShadow = true;
      this.group.add(mesh);
    };
    for (const trail of TRAILS) {
      ribbon(trail, TRAIL_HALF + 0.8, -0.15, rim);
      ribbon(trail, TRAIL_HALF, -0.06, ice);
    }
    for (const p of PONDS) {
      this.flat(new THREE.CircleGeometry(p.r + 0.8, 48), 0x6fb2e0, -0.14, p.x, p.z);
      this.flat(new THREE.CircleGeometry(p.r, 48), 0xbfe6fa, -0.05, p.x, p.z);
    }
  }

  private buildMarkings(): void {
    this.flat(new THREE.PlaneGeometry(RINK_HALF_W * 2, 1.2), 0xe8404f, 0.02);
    for (const z of [-26, 26]) this.flat(new THREE.PlaneGeometry(RINK_HALF_W * 2, 1.2), 0x3a7bff, 0.02, 0, z);
    this.flat(new THREE.RingGeometry(10, 10.8, 48), 0x3a7bff, 0.03);
    for (const x of [-22, 22]) {
      for (const z of [-46, 46]) this.flat(new THREE.RingGeometry(7, 7.5, 36), 0xe8404f, 0.03, x, z);
    }
  }

  private buildBoards(): void {
    const pts = outline(0.4).getSpacedPoints(180).map((p) => new THREE.Vector2(p.x, -p.y));
    const open = pts.slice(1).map((b, i) => trailDistance((pts[i].x + b.x) / 2, (pts[i].y + b.y) / 2) < TRAIL_HALF);
    const layers: [number, number, number, number][] = [
      // y, height, thickness, colour
      [0.1, 0.2, 0.9, 0xffc928],
      [0.65, 0.9, 0.8, 0xffffff],
      [1.22, 0.25, 0.9, 0xff3b6b],
    ];
    const box = new THREE.BoxGeometry(1, 1, 1);
    const dummy = new THREE.Object3D();
    for (const [y, height, thick, color] of layers) {
      const mesh = new THREE.InstancedMesh(box, new THREE.MeshLambertMaterial({ color }), open.length);
      let n = 0;
      open.forEach((gap, i) => {
        if (gap) return;
        const a = pts[i];
        const b = pts[i + 1];
        dummy.position.set((a.x + b.x) / 2, y, (a.y + b.y) / 2);
        dummy.rotation.y = -Math.atan2(b.y - a.y, b.x - a.x);
        dummy.scale.set(a.distanceTo(b) + 0.1, height, thick);
        dummy.updateMatrix();
        mesh.setMatrixAt(n++, dummy.matrix);
      });
      mesh.count = n;
      mesh.receiveShadow = true;
      this.group.add(mesh);
    }
    // Flags on both sides of every gate.
    open.forEach((gap, i) => {
      if (gap !== open[(i + 1) % open.length]) this.decorate(geos.flag, pts[i + 1].x, pts[i + 1].y, 1.4);
    });
  }

  private buildMountains(): void {
    const peak = (x: number, z: number, r: number, h: number, i: number): void => {
      const m = this.decorate(geos.mountains[i % geos.mountains.length], x, z, 1);
      m.scale.set(r, h, r);
      m.position.y = -1;
      m.rotation.y = i * 1.7;
    };
    MOUNTAINS.forEach((m, i) => peak(m.x, m.z, m.r, m.h, i));
    // A mountain range closes off the other three sides of the map.
    let i = 0;
    for (let z = -WORLD_HALF_Z; z <= WORLD_HALF_Z; z += 75) peak(WORLD_MIN_X - 55, z, 55, 75 + ((i * 29) % 50), i++);
    for (let x = WORLD_MIN_X; x < CLIFF_X - 60; x += 75) {
      for (const side of [-1, 1]) peak(x, side * (WORLD_HALF_Z + 55), 55, 75 + ((i * 29) % 50), i++);
    }
  }

  private buildCliff(): void {
    const face = new THREE.Mesh(new THREE.BoxGeometry(4, 90, 1800), new THREE.MeshLambertMaterial({ color: 0x66728a }));
    face.position.set(CLIFF_X - 1, -45.2, 0);
    this.group.add(face);
    this.flat(new THREE.PlaneGeometry(900, 1800), 0x9db8d8, -90, CLIFF_X + 450, 0);
    // Valley forest far below sells the drop.
    const rng = mulberry32(7);
    for (let i = 0; i < 200; i++) {
      this.batch(geos.trees[i % geos.trees.length], CLIFF_X + 25 + rng() * 200, -90, (rng() - 0.5) * 1000, 2, 0);
    }
    // A knee-high lip of rocks marks the edge.
    for (let z = -WORLD_HALF_Z; z <= WORLD_HALF_Z; z += 3.2) {
      this.batch(geos.rocks[Math.floor(rng() * geos.rocks.length)], CLIFF_X + 0.2, 0, z, 1 + rng() * 0.5, rng() * 6);
    }
  }

  private buildForest(): void {
    const rng = mulberry32(2024);
    for (let i = 0, planted = 0; i < 40000 && planted < 1400; i++) {
      const x = WORLD_MIN_X + rng() * (CLIFF_X - 5 - WORLD_MIN_X);
      const z = (rng() * 2 - 1) * WORLD_HALF_Z;
      const roll = rng();
      const scale = 0.85 + rng() * 0.6;
      const gap = iceGap(x, z);
      // Line the ice, leaving a margin, and keep clear of the rink and anything huge.
      if (gap < 4 || gap > 34 || boards(x, z).d < 14) continue;
      if (SOLIDS.some((s) => Math.hypot(x - s.x, z - s.z) < s.r + 4)) continue;
      if (ARCH_FEET.some((a) => Math.hypot(x - a.x, z - a.z) < 5)) continue;
      this.addScenery(sceneryAt(x, z, roll), x, z, scale, roll * 6);
      planted++;
    }
  }

  /** The really odd stuff. */
  private buildLandmarks(): void {
    const [ufoPond, duckPond, kingPond] = PONDS;

    const duck = this.decorate(geos.duck, duckPond.x, duckPond.z, 3);
    duck.castShadow = true;
    duck.rotation.y = -2;

    const king = this.decorate(geos.snowman, kingPond.x, kingPond.z, 2.7);
    king.castShadow = true;
    king.rotation.y = 0.2;
    const crown = new THREE.Mesh(
      new THREE.CylinderGeometry(1.4, 1, 1.1, 7, 1, true),
      new THREE.MeshLambertMaterial({ color: 0xffc928, emissive: 0x553300, side: THREE.DoubleSide }),
    );
    crown.position.set(kingPond.x, 9.8, kingPond.z);
    this.group.add(crown);

    this.saucer = this.decorate(geos.ufo, ufoPond.x, ufoPond.z, 0.9);
    this.saucer.position.y = 3.4;
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(2.4, 5, 3.4, 24, 1, true),
      new THREE.MeshBasicMaterial({ color: 0x7dffb0, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide }),
    );
    beam.position.set(ufoPond.x, 1.7, ufoPond.z);
    this.group.add(beam);

    for (const a of ARCHES) this.decorate(geos.donut, a.x, a.z, ARCH_SCALE).rotation.y = a.rot;

    // A few strays that wandered onto the ice, off the centre line.
    const strays: [number, number, number, Prop][] = [
      [4, 0.32, 5, CACTUS],
      [4, 0.62, -5, CACTUS],
      [5, 0.18, -5, MUSHROOM],
      [5, 0.55, 5, FLAMINGO],
      [5, 0.84, -5, CANDY],
      [3, 0.3, 5, FLAMINGO],
    ];
    for (const [trail, f, off, prop] of strays) {
      const pts = TRAILS[trail];
      const i = Math.floor(f * (pts.length - 2));
      const len = Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].z - pts[i].z);
      this.addObstacle(prop, pts[i].x - ((pts[i + 1].z - pts[i].z) / len) * off, pts[i].z + ((pts[i + 1].x - pts[i].x) / len) * off);
    }
  }

  private decorate(geo: THREE.BufferGeometry, x: number, z: number, scale: number): THREE.Mesh {
    const m = new THREE.Mesh(geo, mats.prop);
    m.position.set(x, 0, z);
    m.scale.setScalar(scale);
    this.group.add(m);
    return m;
  }

  private batch(geo: THREE.BufferGeometry, x: number, y: number, z: number, scale: number, rotY: number): void {
    const key = `${geo.uuid}:${Math.floor(x / BATCH_CELL)}:${Math.floor(z / BATCH_CELL)}`;
    let b = this.batches.get(key);
    if (!b) this.batches.set(key, (b = { geo, matrices: [] }));
    this.dummy.position.set(x, y, z);
    this.dummy.rotation.set(0, rotY, 0);
    this.dummy.scale.setScalar(scale);
    this.dummy.updateMatrix();
    b.matrices.push(this.dummy.matrix.clone());
  }

  private flushBatches(): void {
    for (const { geo, matrices } of this.batches.values()) {
      const mesh = new THREE.InstancedMesh(geo, mats.prop, matrices.length);
      matrices.forEach((m, i) => mesh.setMatrixAt(i, m));
      mesh.castShadow = true;
      mesh.computeBoundingSphere();
      this.group.add(mesh);
    }
    this.batches.clear();
  }

  private collider(prop: Prop, x: number, z: number, scale: number, mesh: THREE.Mesh): void {
    const { kind } = prop;
    this.obstacles.push({ kind, x, z, y: 0, r: prop.r * scale, h: prop.h * scale, halfLen: 0, mesh, alive: true, struck: false, shake: 0, cooldown: 0 });
  }

  /** Batched scenery you can still crash into. */
  private addScenery(prop: Prop, x: number, z: number, scale: number, rotY: number): void {
    this.batch(prop.geo, x, 0, z, scale, rotY);
    this.collider(prop, x, z, scale, this.still);
  }

  /** An obstacle with its own mesh, so it can shake or be smashed. */
  private addObstacle(prop: Prop, x: number, z: number): void {
    const mesh = this.decorate(prop.geo, x, z, 1);
    mesh.castShadow = true;
    this.collider(prop, x, z, 1, mesh);
  }

  private addPickup(kind: 'coin' | 'nitro' | 'medkit', x: number, z: number): void {
    const mesh = new THREE.Mesh(geos[kind], kind === 'coin' ? mats.coin : mats.pickup);
    const y = kind === 'nitro' ? 1.6 : 1.3;
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    this.group.add(mesh);
    this.pickups.push({ kind, x, y, z, mesh, taken: false, phase: (x + z) % 6 });
  }

  /** Coin runs and nitro out on the trails, so exploring pays. */
  private addTrailPickups(): void {
    TRAILS.forEach((trail, t) => {
      for (const f of [0.28, 0.7]) {
        const start = Math.floor(f * (trail.length - 1));
        for (const p of trail.slice(start, start + 8)) this.addPickup('coin', p.x, p.z);
      }
      // Nitro only where the next stretch is fairly straight, or it throws you off.
      const heading = (k: number): number => Math.atan2(trail[k + 1].x - trail[k].x, trail[k + 1].z - trail[k].z);
      for (let i = 14, last = 0, placed = 0; i < trail.length - 22 && placed < 2; i++) {
        const turn = Math.abs(Math.atan2(Math.sin(heading(i + 12) - heading(i)), Math.cos(heading(i + 12) - heading(i))));
        if (turn > 0.5 || i - last < 30) continue;
        this.addPickup('nitro', trail[i].x, trail[i].z);
        last = i;
        placed++;
      }
      // Only a few medkits, far apart, or the clown never gets angry.
      if (t === 0 || t === 2 || t === 5) {
        const mid = trail[Math.floor(trail.length / 2)];
        this.addPickup('medkit', mid.x, mid.z);
      }
    });
    // A ring of coins round each landmark pays for the trip.
    for (const pond of PONDS) {
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2;
        this.addPickup('coin', pond.x + Math.sin(a) * pond.r * 0.65, pond.z + Math.cos(a) * pond.r * 0.65);
      }
    }
  }

  setVisible(visible: boolean): void {
    this.group.visible = visible;
  }

  reset(): void {
    this.timers.clear();
    for (const o of this.obstacles) this.restoreObstacle(o);
    for (const p of this.pickups) {
      p.taken = false;
      p.mesh.visible = true;
    }
  }

  private restoreObstacle(o: Obstacle): void {
    o.alive = o.mesh.visible = true;
    o.struck = false;
    o.shake = o.cooldown = 0;
    o.mesh.rotation.x = o.mesh.rotation.z = 0;
  }

  /** True once `item` has been waiting `seconds`. */
  private due(item: Obstacle | Pickup, seconds: number, dt: number): boolean {
    const t = (this.timers.get(item) ?? 0) + dt;
    if (t < seconds) {
      this.timers.set(item, t);
      return false;
    }
    this.timers.delete(item);
    return true;
  }

  update(_playerZ: number, dt: number, time: number): void {
    if (this.saucer) {
      this.saucer.rotation.y = time * 0.8;
      this.saucer.position.y = 3.4 + Math.sin(time * 1.3) * 0.35;
    }
    for (const p of this.pickups) {
      if (p.taken) {
        if (this.due(p, RESPAWN[p.kind], dt)) {
          p.taken = false;
          p.mesh.visible = true;
        }
        continue;
      }
      p.mesh.rotation.y += dt * (p.kind === 'coin' ? 3.5 : 1.8);
      p.mesh.position.y = p.y + Math.sin(time * 3 + p.phase) * 0.18;
    }
    for (const o of this.obstacles) {
      if (o.cooldown > 0) o.cooldown -= dt;
      if (o.shake > 0) {
        o.shake = Math.max(0, o.shake - dt * 1.6);
        o.mesh.rotation.z = Math.sin(time * 45) * o.shake * 0.12;
      }
      // Unlike the slope you pass these again, so they re-arm (smashed snowmen rebuild).
      if (!o.alive) {
        if (this.due(o, 12, dt)) this.restoreObstacle(o);
      } else if (o.struck && this.due(o, 3, dt)) {
        o.struck = false;
      }
    }
  }

  forObstaclesNear(z: number, fn: (o: Obstacle) => void): void {
    for (const o of this.obstacles) if (o.alive && Math.abs(o.z - z) < 8) fn(o);
  }

  forPickupsNear(z: number, fn: (p: Pickup) => void): void {
    for (const p of this.pickups) if (!p.taken && Math.abs(p.z - z) < 4) fn(p);
  }
}
