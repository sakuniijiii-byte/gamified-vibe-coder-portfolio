/** Ray tests against the world's upright colliders, for bullets and lines of sight. */
import type {Shape} from '../pinePhysics';

export type Ray = {ox: number; oy: number; oz: number; dx: number; dy: number; dz: number};

/** The [enter, exit] distances of one slab, or null when the ray misses it. */
function slab(o: number, d: number, min: number, max: number): [number, number] | null {
  if (Math.abs(d) < 1e-9) return o >= min && o <= max ? [-Infinity, Infinity] : null;
  const a = (min - o) / d, b = (max - o) / d;
  return a < b ? [a, b] : [b, a];
}

function circle(r: Ray, cx: number, cz: number, radius: number): [number, number] | null {
  const px = r.ox - cx, pz = r.oz - cz, A = r.dx * r.dx + r.dz * r.dz;
  const C = px * px + pz * pz - radius * radius;
  if (A < 1e-9) return C <= 0 ? [-Infinity, Infinity] : null;
  const B = px * r.dx + pz * r.dz, disc = B * B - A * C;
  if (disc < 0) return null;
  const root = Math.sqrt(disc);
  return [(-B - root) / A, (-B + root) / A];
}

function overlap(spans: ([number, number] | null)[], max: number) {
  let near = 0, far = max;
  for (const s of spans) {
    if (!s) return null;
    near = Math.max(near, s[0]);
    far = Math.min(far, s[1]);
  }
  return near <= far ? near : null;
}

/** Distance to an upright cylinder spanning y0..y1, or null. The direction must be a unit vector. */
export function rayCylinder(r: Ray, cx: number, cz: number, radius: number, y0: number, y1: number, max: number) {
  return overlap([circle(r, cx, cz, radius), slab(r.oy, r.dy, y0, y1)], max);
}

/** Distance to a world collider whose base sits at `base`. */
export function rayShape(r: Ray, o: Shape, base: number, max: number) {
  const top = base + (o.h ?? 1);
  if (o.halfX !== undefined && o.halfZ !== undefined) {
    return overlap([slab(r.ox, r.dx, o.x - o.halfX, o.x + o.halfX), slab(r.oz, r.dz, o.z - o.halfZ, o.z + o.halfZ), slab(r.oy, r.dy, base - 1, top)], max);
  }
  return rayCylinder(r, o.x, o.z, o.r, base - 1, top, max);
}

export const angleTo = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));
export const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));
