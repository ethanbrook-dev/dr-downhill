/**
 * The ice rink: a flat, enclosed rounded rectangle with boards, a few things to
 * dodge, and pickups that respawn so you can keep lapping it.
 */
import * as THREE from 'three';
import type { Obstacle, ObstacleKind, Pickup, PickupKind } from './Chunk';
import type { Level } from './World';
import { geos, mats } from './props';

export const RINK_HALF_W = 42;
export const RINK_HALF_L = 70;
const CORNER = 26;
export const RINK_START_Z = 5;

/**
 * Keep a point `margin` metres inside the boards. Returns the outward wall
 * normal if it had to be pushed back, otherwise null.
 */
export function confineToRink(pos: THREE.Vector3, margin: number): { x: number; z: number } | null {
  const cx = Math.max(-(RINK_HALF_W - CORNER), Math.min(RINK_HALF_W - CORNER, pos.x));
  const cz = Math.max(-(RINK_HALF_L - CORNER), Math.min(RINK_HALF_L - CORNER, pos.z));
  const dx = pos.x - cx;
  const dz = pos.z - cz;
  const d = Math.hypot(dx, dz);
  const limit = CORNER - margin;
  if (d <= limit) return null;
  const n = { x: dx / d, z: dz / d };
  pos.x = cx + n.x * limit;
  pos.z = cz + n.z * limit;
  return n;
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

const NITROS: [number, number][] = [
  [0, -30],
  [30, 20],
  [-30, -18],
  [0, 52],
  [-18, 14],
  [18, -56],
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
    this.buildSurface();
    this.buildBoards();
    this.buildScenery();
    for (const [kind, x, z] of OBSTACLES) this.addObstacle(kind, x, z);
    for (const [x, z] of NITROS) this.addPickup('nitro', x, z);
    // A big loop of coins to lap.
    for (let i = 0; i < 32; i++) {
      const a = (i / 32) * Math.PI * 2;
      this.addPickup('coin', Math.sin(a) * 33, Math.cos(a) * 58);
    }
    this.addPickup('medkit', 0, 22);
  }

  /** Add a mesh built in the XY plane, laid down flat at height y. */
  private flat(geo: THREE.BufferGeometry, color: number, y: number, x = 0, z = 0): void {
    const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color }));
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, y, z);
    m.receiveShadow = true;
    this.group.add(m);
  }

  private buildSurface(): void {
    // Snowy ground, then the ice, then painted markings, stacked a hair apart.
    this.flat(new THREE.PlaneGeometry(1600, 1600), 0xeef5ff, -0.08);
    this.flat(new THREE.ShapeGeometry(outline(), 24), 0xbfe6fa, 0);
    this.flat(new THREE.PlaneGeometry(RINK_HALF_W * 2, 1.2), 0xe8404f, 0.02);
    for (const z of [-26, 26]) this.flat(new THREE.PlaneGeometry(RINK_HALF_W * 2, 1.2), 0x3a7bff, 0.02, 0, z);
    this.flat(new THREE.RingGeometry(10, 10.8, 48), 0x3a7bff, 0.03);
    for (const x of [-22, 22]) {
      for (const z of [-46, 46]) this.flat(new THREE.RingGeometry(7, 7.5, 36), 0xe8404f, 0.03, x, z);
    }
  }

  private buildBoards(): void {
    const wall = (inner: number, outer: number, y: number, height: number, color: number): void => {
      const shape = outline(outer);
      shape.holes.push(outline(inner));
      const geo = new THREE.ExtrudeGeometry(shape, { depth: height, bevelEnabled: false, curveSegments: 24 });
      this.flat(geo, color, y);
    };
    wall(0, 0.8, 0.2, 0.9, 0xffffff);
    wall(-0.05, 0.85, 1.1, 0.25, 0xff3b6b);
    wall(-0.05, 0.85, 0, 0.2, 0xffc928);
  }

  private buildScenery(): void {
    const place = (geo: THREE.BufferGeometry, x: number, z: number, scale: number): void => {
      const m = new THREE.Mesh(geo, mats.prop);
      m.position.set(x, 0, z);
      m.scale.setScalar(scale);
      m.castShadow = true;
      this.group.add(m);
    };
    // Pine forest ringing the rink, and flags along the sides.
    for (let i = 0; i < 90; i++) {
      const a = (i / 90) * Math.PI * 2;
      const out = 18 + ((i * 37) % 23);
      place(geos.trees[i % geos.trees.length], Math.sin(a) * (RINK_HALF_W + out), Math.cos(a) * (RINK_HALF_L + out), 1 + (i % 4) * 0.2);
    }
    for (let z = -40; z <= 40; z += 16) {
      place(geos.flag, -(RINK_HALF_W + 2), z, 1.4);
      place(geos.flagAlt, RINK_HALF_W + 2, z, 1.4);
    }
  }

  private addObstacle(kind: ObstacleKind, x: number, z: number): void {
    const mesh = new THREE.Mesh(kind === 'cone' ? geos.cone : geos.snowman, mats.prop);
    mesh.position.set(x, 0, z);
    mesh.castShadow = true;
    this.group.add(mesh);
    const [r, h] = kind === 'cone' ? [0.6, 1.2] : [0.85, 3.3];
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
    o.mesh.rotation.set(0, 0, 0);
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
