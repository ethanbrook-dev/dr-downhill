/**
 * The skating map: a boarded rink with gates onto unfenced ice trails that loop
 * through the forest, one of them along a cliff. Everything is flat (y = 0) and
 * the same data drives both the meshes and the collisions.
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

/** Half width of the forest ice trails. */
export const TRAIL_HALF = 9;
/** Edge of the cliff: nothing gets past this x. */
export const CLIFF_X = 182;
const WORLD_MIN_X = -230;
const WORLD_HALF_Z = 230;

/** Each trail leaves the rink through one gate and loops back in through another. */
const TRAIL_POINTS: [number, number][][] = [
  // North woods.
  [[0, -50], [0, -110], [30, -165], [90, -180], [140, -140], [140, -80], [100, -35], [55, -25], [25, -25]],
  // West woods.
  [[-25, -25], [-60, -25], [-115, -40], [-165, 0], [-170, 70], [-135, 135], [-70, 150], [-25, 120], [-12, 90], [-12, 50]],
  // Cliff overlook.
  [[25, 28], [60, 28], [115, 15], [160, 40], [170, 90], [160, 140], [120, 170], [65, 160], [25, 125], [12, 90], [12, 50]],
];

export const TRAILS: THREE.Vector3[][] = TRAIL_POINTS.map((pts) => {
  const curve = new THREE.CatmullRomCurve3(
    pts.map(([x, z]) => new THREE.Vector3(x, 0, z)),
    false,
    'centripetal',
  );
  return curve.getSpacedPoints(Math.round(curve.getLength() / 4));
});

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
  return trailDistance(x, z) <= TRAIL_HALF ? 'trail' : 'snow';
}

/** Keep a point off the cliff and inside the map. Returns the wall normal if it hit. */
export function keepInWorld(pos: THREE.Vector3, margin: number): { x: number; z: number } | null {
  let n: { x: number; z: number } | null = null;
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

const OBSTACLES: [ObstacleKind, number, number][] = [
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

/** Seconds before a collected pickup comes back. */
const RESPAWN: Record<PickupKind, number> = { coin: 9, nitro: 7, medkit: 25, syringe: 25 };

export class Rink implements Level {
  private readonly group = new THREE.Group();
  private readonly obstacles: Obstacle[] = [];
  private readonly pickups: Pickup[] = [];
  private readonly timers = new Map<Obstacle | Pickup, number>();

  constructor(scene: THREE.Scene) {
    this.group.visible = false;
    scene.add(this.group);
    this.buildGround();
    this.buildTrails();
    this.buildMarkings();
    this.buildBoards();
    this.buildCliff();
    this.buildForest();
    for (const [kind, x, z] of OBSTACLES) this.addObstacle(kind, x, z);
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

  private buildTrails(): void {
    const ribbon = (trail: THREE.Vector3[], half: number, y: number, color: number): void => {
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
      const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide }));
      mesh.receiveShadow = true;
      this.group.add(mesh);
    };
    TRAILS.forEach((trail, i) => {
      // A darker rim under the ice shows exactly where you'll fall off.
      ribbon(trail, TRAIL_HALF + 0.8, -0.15 + i * 0.012, 0x6fb2e0);
      ribbon(trail, TRAIL_HALF, -0.07 + i * 0.015, 0xbfe6fa);
    });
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

  private buildCliff(): void {
    const face = new THREE.Mesh(new THREE.BoxGeometry(4, 90, 1800), new THREE.MeshLambertMaterial({ color: 0x66728a }));
    face.position.set(CLIFF_X - 1, -45.2, 0);
    this.group.add(face);
    this.flat(new THREE.PlaneGeometry(900, 1800), 0x9db8d8, -90, CLIFF_X + 450, 0);
    // Valley forest far below sells the drop.
    const rng = mulberry32(7);
    for (let i = 0; i < 90; i++) {
      const tree = this.decorate(geos.trees[i % geos.trees.length], CLIFF_X + 25 + rng() * 200, (rng() - 0.5) * 500, 2);
      tree.position.y = -90;
    }
    // A knee-high lip of rocks marks the edge.
    for (let z = -WORLD_HALF_Z; z <= WORLD_HALF_Z; z += 3.2) {
      const rock = this.decorate(geos.rocks[Math.floor(rng() * geos.rocks.length)], CLIFF_X + 0.2, z, 1 + rng() * 0.5);
      rock.rotation.y = rng() * 6;
    }
  }

  private buildForest(): void {
    const rng = mulberry32(2024);
    for (let i = 0, planted = 0; i < 8000 && planted < 520; i++) {
      const x = WORLD_MIN_X + rng() * (CLIFF_X - 5 - WORLD_MIN_X);
      const z = (rng() * 2 - 1) * WORLD_HALF_Z;
      const d = trailDistance(x, z);
      if (d < TRAIL_HALF + 4 || boards(x, z).d < 14) continue;
      this.addObstacle('tree', x, z, geos.trees[i % geos.trees.length], 0.85 + rng() * 0.6, d < 26);
      planted++;
    }
  }

  private decorate(geo: THREE.BufferGeometry, x: number, z: number, scale: number): THREE.Mesh {
    const m = new THREE.Mesh(geo, mats.prop);
    m.position.set(x, 0, z);
    m.scale.setScalar(scale);
    this.group.add(m);
    return m;
  }

  private addObstacle(kind: ObstacleKind, x: number, z: number, geo?: THREE.BufferGeometry, scale = 1, shadow = true): void {
    const mesh = this.decorate(geo ?? (kind === 'cone' ? geos.cone : geos.snowman), x, z, scale);
    mesh.castShadow = shadow;
    const [r, h] = kind === 'cone' ? [0.6, 1.2] : kind === 'tree' ? [0.9 * scale, 6 * scale] : [0.85, 3.3];
    this.obstacles.push({ kind, x, z, y: 0, r, h, halfLen: 0, mesh, alive: true, struck: false, shake: 0, cooldown: 0 });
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
    for (const trail of TRAILS) {
      const at = (f: number): THREE.Vector3 => trail[Math.floor(f * (trail.length - 1))];
      for (const f of [0.28, 0.7]) {
        const start = Math.floor(f * (trail.length - 1));
        for (let i = 0; i < 8; i++) this.addPickup('coin', trail[start + i].x, trail[start + i].z);
      }
      // Nitro only where the next stretch is fairly straight, or it throws you off.
      let placed = 0;
      for (let i = 14, last = 0; i < trail.length - 22 && placed < 2; i++) {
        const heading = (k: number): number => Math.atan2(trail[k + 1].x - trail[k].x, trail[k + 1].z - trail[k].z);
        const turn = Math.abs(Math.atan2(Math.sin(heading(i + 12) - heading(i)), Math.cos(heading(i + 12) - heading(i))));
        if (turn > 0.5 || i - last < 30) continue;
        this.addPickup('nitro', trail[i].x, trail[i].z);
        last = i;
        placed++;
      }
      this.addPickup('medkit', at(0.5).x, at(0.5).z);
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
