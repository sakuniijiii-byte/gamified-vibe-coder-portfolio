/** Dressing, moving and posing the people the action systems drive. */
import * as T from 'three';
import type {Actor, Env, Joints, Side} from './types';
import type {Fx} from './fx';
import {angleTo, clamp} from './space';
import type {WeaponId} from './arsenal';

export type Look = {coat: string; skin: string; hair: string; acc: string[]};
export type Pose = 'walk' | 'aim' | 'aim-two' | 'cower' | 'phone' | 'guard';
/** Grip position inside the right-arm joint, whose pivot is the shoulder. */
export const HAND = new T.Vector3(-.045, -.51, .03);
export const SWING = .36;
const KINDS = new Map<string, T.Material>();

let serial = 1;

export function makeActor(side: Side, name: string, g: T.Group, joints: Joints, extra: Partial<Actor> = {}): Actor {
  g.rotation.order = 'YXZ';
  return {
    id: serial++, side, name, g, joints, mood: 'calm', timer: 0, hp: 60, maxHp: 60, weapon: 'fists', cooldown: 0, swing: 0,
    phase: Math.random() * 6, moved: 0, vx: 0, vz: 0, home: {x: g.position.x, z: g.position.z}, tough: false,
    veer: Math.random() < .5 ? 1 : -1, report: 0, struck: 99, ...extra,
  };
}

/** A copy of the villager model in new colours, keeping only the accessories asked for. */
export function dress(template: T.Object3D, look: Look, rig: Env['rig']) {
  const model = template.clone(true), drop: T.Object3D[] = [];
  model.traverse(q => {
    if (!(q instanceof T.Mesh) || Array.isArray(q.material)) return;
    const label = q.material.name;
    if (label.startsWith('acc-') && !look.acc.includes(label)) drop.push(q);
    const color = label === 'coat' || label.startsWith('arm-') ? look.coat : label === 'skin' || label.startsWith('hand-') ? look.skin : label === 'hair' ? look.hair : null;
    if (!color) return;
    const key = `${label}|${color}`;
    let mat = KINDS.get(key);
    if (!mat) {
      const copy = (q.material as T.MeshStandardMaterial).clone();
      copy.color.set(color);
      KINDS.set(key, mat = copy);
    }
    q.material = mat;
  });
  drop.forEach(q => q.removeFromParent());
  return {model, joints: rig(model)};
}

/** The scene disposes its materials on unmount, so cached copies must not survive it. */
export const forgetLooks = () => KINDS.clear();

export function placeholder(color: string) {
  const g = new T.Group();
  const body = new T.Mesh(new T.CapsuleGeometry(.22, .9, 3, 8), new T.MeshStandardMaterial({color, roughness: 1}));
  body.position.y = .72;
  body.castShadow = true;
  g.add(body);
  return g;
}

export function arm(actor: Actor, weapon: WeaponId, model: T.Object3D | null) {
  if (actor.held) actor.held.removeFromParent();
  actor.weapon = weapon;
  actor.held = undefined;
  const hand = actor.joints[1]?.[0];
  if (!model || !hand) return;
  const held = model.clone(true);
  held.position.copy(HAND);
  held.rotation.x = Math.PI / 2;
  hand.add(held);
  actor.held = held;
}

export function turn(actor: Actor, heading: number, dt: number, rate = 9) {
  actor.g.rotation.y += angleTo(actor.g.rotation.y, heading) * Math.min(1, dt * rate);
}

export const facing = (actor: Actor, x: number, z: number) => Math.atan2(x - actor.g.position.x, z - actor.g.position.z);

/** Step toward a point, sliding round whatever is in the way. */
export function walk(env: Env, actor: Actor, x: number, z: number, speed: number, dt: number, stopAt = .1) {
  const at = actor.g.position, dx = x - at.x, dz = z - at.z, gap = Math.hypot(dx, dz);
  if (gap <= stopAt) return 0;
  const step = Math.min(speed * dt, gap - stopAt), base = Math.atan2(dx, dz);
  for (const off of [0, .75, -.75, 1.45, -1.45, 2.3]) {
    const h = base + off * actor.veer, nx = at.x + Math.sin(h) * step, nz = at.z + Math.cos(h) * step;
    if (env.blocked(nx + Math.sin(h) * .22, nz + Math.cos(h) * .22, .26)) continue;
    at.x = nx;
    at.z = nz;
    at.y = env.height(nx, nz);
    turn(actor, h, dt, 10);
    actor.moved += step;
    return step;
  }
  actor.veer *= -1;
  return 0;
}

/** Knockback slides the body and dies away quickly. */
export function shove(env: Env, actor: Actor, dt: number) {
  if (Math.abs(actor.vx) + Math.abs(actor.vz) < .05) return;
  const at = actor.g.position, nx = at.x + actor.vx * dt, nz = at.z + actor.vz * dt;
  if (!env.blocked(nx, at.z, .26)) at.x = nx; else actor.vx *= -.3;
  if (!env.blocked(at.x, nz, .26)) at.z = nz; else actor.vz *= -.3;
  at.y = env.height(at.x, at.z);
  const k = Math.exp(-6 * dt);
  actor.vx *= k;
  actor.vz *= k;
}

export function animate(actor: Actor, pose: Pose, dt: number, time: number) {
  const pace = Math.min(1, actor.moved / Math.max(dt, .001) / 3.4);
  actor.phase += actor.moved * 4.4;
  const blend = 1 - Math.exp(-16 * dt), swing = actor.swing > 0 ? Math.sin((1 - actor.swing / SWING) * Math.PI) : -1;
  for (let i = 0; i < actor.joints.length; i++) {
    const [joint, sign] = actor.joints[i], isArm = i % 2 === 1, right = i === 1;
    let x = Math.sin(actor.phase) * sign * .66 * pace, z = 0;
    if (isArm) {
      if ((pose === 'aim' || pose === 'aim-two') && right) x = -1.55;
      else if (pose === 'aim-two') {
        x = -1.35;
        z = -.55;
      } else if (pose === 'cower') {
        x = -2.85 + Math.sin(time * 14 + actor.id) * .08;
        z = right ? -.3 : .3;
      } else if (pose === 'phone' && right) {
        x = -2.25;
        z = .42;
      } else if (pose === 'guard') {
        x = -1.05 + Math.sin(time * 6 + i + actor.id) * .08;
        z = right ? .25 : -.25;
      }
      if (swing >= 0 && right) x = -.5 - swing * (actor.weapon === 'fists' ? 1.3 : 2);
    }
    joint.rotation.x += (x - joint.rotation.x) * blend;
    joint.rotation.z += (z - joint.rotation.z) * blend;
  }
}

/** Lie flat on your back, then climb up again in the last half second. */
export function tumble(env: Env, actor: Actor, dt: number) {
  const flat = actor.timer > .55 ? 1 : Math.max(0, actor.timer / .55);
  const blend = 1 - Math.exp(-13 * dt);
  actor.g.rotation.x += (-Math.PI / 2 * flat - actor.g.rotation.x) * blend;
  actor.g.rotation.z *= 1 - blend;
  actor.g.position.y = env.height(actor.g.position.x, actor.g.position.z) + .2 * flat;
  for (const [joint] of actor.joints) {
    joint.rotation.x += (0 - joint.rotation.x) * blend;
    joint.rotation.z += (0 - joint.rotation.z) * blend;
  }
}

const SHOTS: Partial<Record<WeaponId, {damage: number; every: number; odds: number; reach: number}>> = {
  pistol: {damage: 7, every: 1.3, odds: .5, reach: 30},
  smg: {damage: 4, every: .3, odds: .34, reach: 30},
  shotgun: {damage: 17, every: 1.9, odds: .7, reach: 15},
};
const muzzle = new T.Vector3(), aim = new T.Vector3();

/** One shot at the player. The odds fall with distance and when you're moving fast. */
export function gunshot(env: Env, fx: Fx, a: Actor, dist: number, sight: (from: T.Vector3, to: T.Vector3) => boolean, hurt: (damage: number, x: number, z: number) => void) {
  const gun = SHOTS[a.weapon] ?? SHOTS.pistol!, p = env.player();
  a.cooldown = gun.every * (.85 + Math.random() * .4);
  muzzle.copy(a.g.position).y += 1.3;
  muzzle.x += Math.sin(a.g.rotation.y) * .6;
  muzzle.z += Math.cos(a.g.rotation.y) * .6;
  aim.copy(env.hero).y += p.mounted ? 1.8 : 1.05;
  if (!sight(muzzle, aim)) return;
  const fast = Math.abs(p.speed) > 7 ? .5 : 1;
  const hit = Math.random() < gun.odds * clamp(1.3 - dist / gun.reach, .2, 1) * fast * (p.ride ? .65 : 1);
  if (!hit) aim.add(new T.Vector3((Math.random() - .5) * 2.4, (Math.random() - .3) * 1.2, (Math.random() - .5) * 2.4));
  fx.tracer(muzzle, aim, '#ffc9a0');
  fx.flash(muzzle, a.weapon === 'shotgun' ? 1.3 : .7);
  env.sound(a.weapon === 'smg' ? 'smg' : a.weapon === 'shotgun' ? 'shotgun' : 'pistol', clamp(1 - dist / 55, .12, .7));
  if (hit) hurt(gun.damage, a.g.position.x, a.g.position.z);
}
