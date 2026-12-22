/** The player's weapons: aim assist, bullets, melee, lobbed potatoes and exploding barrels. */
import * as T from 'three';
import {BARRELS, WEAPONS, type WeaponId} from './arsenal';
import type {Mayhem} from './save';
import type {Actor, Env, Joints} from './types';
import type {Fx} from './fx';
import type {Law} from './law';
import {HAND, SWING} from './people';
import {makeBarrel, makeSpud, makeWeapon} from './props';
import {clamp, rayCylinder, rayShape, type Ray} from './space';

/** How far a ray gets before a wall, tree, rock or the ground stops it. */
export function worldHit(env: Env, ray: Ray, max: number) {
  let best = max;
  const seen = new Set<object>();
  for (let t = 0; ; t += 10) {
    const s = Math.min(t, best);
    for (const o of env.nearby(ray.ox + ray.dx * s, ray.oz + ray.dz * s)) {
      if (seen.has(o)) continue;
      seen.add(o);
      const d = rayShape(ray, o, o.y ?? env.height(o.x, o.z), best);
      if (d !== null && d < best) best = d;
    }
    if (t >= best) break;
  }
  for (let t = 1.2; t < best; t += 1.2) {
    if (ray.oy + ray.dy * t < env.height(ray.ox + ray.dx * t, ray.oz + ray.dz * t)) return t;
  }
  return best;
}

export function clearLine(env: Env, from: T.Vector3, to: T.Vector3) {
  const dx = to.x - from.x, dy = to.y - from.y, dz = to.z - from.z, length = Math.hypot(dx, dy, dz);
  if (length < .5) return true;
  const ray = {ox: from.x, oy: from.y, oz: from.z, dx: dx / length, dy: dy / length, dz: dz / length};
  return worldHit(env, ray, length - .3) >= length - .35;
}

export type CombatWorld = {
  env: Env;
  fx: Fx;
  actors: Actor[];
  law: Law;
  state: () => Mayhem;
  onHit: (actor: Actor, downed: boolean, gun: boolean) => void;
  noise: (x: number, z: number) => void;
  hurtPlayer: (damage: number, x: number, z: number) => void;
  /** Other vehicles that stop bullets. */
  vehicles: () => T.Object3D[];
};

type Target = {kind: 'actor'; actor: Actor} | {kind: 'barrel'; index: number} | {kind: 'car'; index: number};
type Barrel = {g: T.Group; x: number; z: number; live: boolean; fuse: number; back: number};
type Lob = {g: T.Group; p: T.Vector3; v: T.Vector3; life: number};

export function createCombat(world: CombatWorld) {
  const {env, fx, actors, law} = world;
  const barrels: Barrel[] = BARRELS.map(([x, z]) => {
    const g = makeBarrel();
    g.position.set(x, env.height(x, z), z);
    env.scene.add(g);
    return {g, x, z, live: true, fuse: 0, back: 0};
  });
  const lobs: Lob[] = [];
  let held: T.Object3D | null = null, heldId: WeaponId | null = null;
  let trigger = false, queued = 0, aimHeld = false, cooldown = 0, reloading = 0, reloadFor: WeaponId = 'fists';
  let swing = 0, landed = true, swingAngle = 0, hand = 1, combo = 0, comboTimer = 0;
  let sinceShot = 99, raise = 0, assistTimer = 0;
  let locked: Target | null = null;
  const reticle = new T.Vector3(), muzzle = new T.Vector3(), end = new T.Vector3(), aim = new T.Vector3(), probe = new T.Vector3();

  const state = () => world.state();
  const weapon = () => WEAPONS[state().weapon];
  const forward = (out: T.Vector3) => {
    const yaw = env.player().yaw;
    return out.set(-Math.sin(yaw), 0, -Math.cos(yaw));
  };
  function fromMuzzle(out: T.Vector3) {
    const p = env.player(), dir = forward(probe);
    // Slightly to the weapon-arm side, at shoulder height.
    out.copy(env.hero);
    out.y += p.mounted ? 2.05 : p.ride ? 1.35 : 1.3;
    out.x += dir.x * .6 - dir.z * .28;
    out.z += dir.z * .6 + dir.x * .28;
    return out;
  }
  function point(t: Target, out: T.Vector3) {
    if (t.kind === 'actor') return out.copy(t.actor.g.position).setY(t.actor.g.position.y + 1.1);
    if (t.kind === 'barrel') return out.set(barrels[t.index].x, barrels[t.index].g.position.y + .6, barrels[t.index].z);
    const c = law.targets()[t.index];
    return out.copy(c.at).setY(c.at.y + .9);
  }

  /** The most sensible thing to shoot near the middle of the view. */
  function assist(range: number, cone: number): Target | null {
    const dir = forward(new T.Vector3()), from = fromMuzzle(new T.Vector3());
    let best = 9, pick: Target | null = null;
    const consider = (t: Target, x: number, y: number, z: number, limit: number, penalty: number) => {
      const dx = x - env.hero.x, dz = z - env.hero.z, dist = Math.hypot(dx, dz);
      if (dist > range || dist < .5) return;
      const angle = Math.acos(clamp((dx * dir.x + dz * dir.z) / dist, -1, 1));
      if (angle > limit * (1 + Math.max(0, 5 - dist) * .2)) return;
      const score = angle + dist * .004 + penalty;
      if (score >= best || !clearLine(env, from, end.set(x, y, z))) return;
      best = score;
      pick = t;
    };
    for (const a of actors) {
      if (a.mood === 'down' || !a.g.visible || a.side === 'law' && a.mood === 'leave') continue;
      const civil = a.side === 'civilian' || a.side === 'clerk';
      // Bystanders only lock when you point right at them.
      const limit = civil ? Math.min(cone, .09) : cone;
      const penalty = civil ? .16 : a.side === 'law' && !law.wanted.stars ? .1 : 0;
      consider({kind: 'actor', actor: a}, a.g.position.x, a.g.position.y + 1.1, a.g.position.z, limit, penalty);
    }
    barrels.forEach((b, index) => b.live && consider({kind: 'barrel', index}, b.x, b.g.position.y + .6, b.z, cone * .7, .05));
    for (const c of law.targets()) if (c.live) consider({kind: 'car', index: c.index}, c.at.x, c.at.y + .9, c.at.z, cone * .7, .04);
    return pick;
  }

  function damage(a: Actor, amount: number, fromX: number, fromZ: number, knock: number, gun: boolean) {
    if (a.mood === 'down') return;
    a.hp -= amount;
    const dx = a.g.position.x - fromX, dz = a.g.position.z - fromZ, d = Math.hypot(dx, dz) || 1;
    a.vx += dx / d * knock;
    a.vz += dz / d * knock;
    a.struck = 0;
    end.copy(a.g.position).y += 1.25;
    fx.burst(end, '#ffe7a3', gun ? 5 : 8, 3.2, .06);
    world.onHit(a, a.hp <= 0, gun);
  }

  function explode(index: number) {
    const b = barrels[index];
    if (!b.live) return;
    b.live = false;
    b.g.visible = false;
    b.back = 90;
    blast(b.x, b.g.position.y + .7, b.z, 5.6, 95, 11);
    law.crime('explosion', b.x, b.z);
    world.noise(b.x, b.z);
  }

  function blast(x: number, y: number, z: number, radius: number, power: number, knock: number) {
    fx.explosion(end.set(x, y, z));
    const near = Math.hypot(env.hero.x - x, env.hero.z - z);
    env.sound('explosion', clamp(1.1 - near / 80, .15, 1));
    fx.shake(clamp(.55 - near / 60, 0, .55));
    for (const a of actors) {
      if (!a.g.visible) continue;
      const d = Math.hypot(a.g.position.x - x, a.g.position.z - z);
      if (d < radius) damage(a, power * (1 - d / radius * .6), x, z, knock * (1 - d / radius * .5), true);
    }
    barrels.forEach(b => {
      if (b.live && !b.fuse && Math.hypot(b.x - x, b.z - z) < radius) b.fuse = .18 + Math.random() * .12;
    });
    for (const c of law.targets()) if (c.live && Math.hypot(c.at.x - x, c.at.z - z) < radius + 1) law.damageCruiser(c.index, power * 2);
    if (near < radius) world.hurtPlayer(power * .45 * (1 - near / radius), x, z);
  }

  function hitscan(from: T.Vector3, dir: T.Vector3, range: number, amount: number, knock: number, color: string) {
    const ray = {ox: from.x, oy: from.y, oz: from.z, dx: dir.x, dy: dir.y, dz: dir.z};
    let best = worldHit(env, ray, range);
    let hit: Target | 'steel' | null = null;
    for (const a of actors) {
      if (a.mood === 'down' || !a.g.visible) continue;
      const at = a.g.position, d = rayCylinder(ray, at.x, at.z, .42, at.y - .1, at.y + 1.85, best);
      if (d !== null && d < best) best = d, hit = {kind: 'actor', actor: a};
    }
    barrels.forEach((b, index) => {
      if (!b.live) return;
      const d = rayCylinder(ray, b.x, b.z, .46, b.g.position.y, b.g.position.y + 1.1, best);
      if (d !== null && d < best) best = d, hit = {kind: 'barrel', index};
    });
    for (const c of law.targets()) {
      if (!c.live) continue;
      const d = rayCylinder(ray, c.at.x, c.at.z, 1.25, c.at.y, c.at.y + 1.75, best);
      if (d !== null && d < best) best = d, hit = {kind: 'car', index: c.index};
    }
    for (const v of world.vehicles()) {
      const d = rayCylinder(ray, v.position.x, v.position.z, 1.2, v.position.y, v.position.y + 1.6, best);
      if (d !== null && d < best) best = d, hit = 'steel';
    }
    end.set(from.x + dir.x * best, from.y + dir.y * best, from.z + dir.z * best);
    fx.tracer(from, end, color);
    const h = hit as Target | 'steel' | null;
    if (h === null) {
      if (best < range) fx.burst(end, '#d9cdb5', 4, 2.2, .045);
    } else if (h === 'steel') fx.burst(end, '#ffd27a', 5, 3, .035);
    else if (h.kind === 'actor') damage(h.actor, amount, from.x, from.z, knock, true);
    else if (h.kind === 'barrel') explode(h.index);
    else {
      fx.burst(end, '#ffd27a', 5, 3, .035);
      law.damageCruiser(h.index, amount);
    }
  }

  function meleeTargets(reach: number, spread: number, angle: number) {
    const found: {a: Actor; d: number}[] = [];
    for (const a of actors) {
      if (a.mood === 'down' || !a.g.visible) continue;
      const dx = a.g.position.x - env.hero.x, dz = a.g.position.z - env.hero.z, d = Math.hypot(dx, dz);
      if (d > reach + .35) continue;
      const off = Math.abs(Math.atan2(Math.sin(Math.atan2(dx, dz) - angle), Math.cos(Math.atan2(dx, dz) - angle)));
      if (off < spread || d < .7) found.push({a, d: d + off * .5});
    }
    return found.sort((p, q) => p.d - q.d).map(f => f.a);
  }

  function startSwing() {
    const w = weapon(), p = env.player();
    swing = SWING;
    landed = false;
    cooldown = w.every;
    hand = hand === 1 && state().weapon === 'fists' ? 3 : 1;
    const dir = forward(aim), view = Math.atan2(dir.x, dir.z);
    // Turn to whoever is closest to the way you're looking or facing.
    const near = meleeTargets(w.range + .9, 1.9, view)[0] ?? meleeTargets(w.range + .5, 1.6, p.heading)[0];
    swingAngle = near ? Math.atan2(near.g.position.x - env.hero.x, near.g.position.z - env.hero.z) : p.heading;
    env.face(swingAngle);
    env.sound('swing', .5);
  }

  function land() {
    const w = weapon(), id = state().weapon;
    const targets = meleeTargets(w.range, 1.2, swingAngle).slice(0, id === 'fists' ? 1 : 3);
    let struck = false;
    if (targets.length) {
      combo = comboTimer > 0 ? combo + 1 : 1;
      comboTimer = 1.3;
      const finisher = combo % 3 === 0;
      for (const a of targets) damage(a, w.damage * (finisher ? 1.6 : 1), env.hero.x, env.hero.z, w.knock * (finisher ? 2.1 : 1), false);
      if (finisher) {
        end.copy(targets[0].g.position).y += 2.15;
        fx.text(end, id === 'fists' ? 'POW!' : 'WHACK!', '#ffd54a', 1.1);
      }
      struck = true;
      fx.shake(finisher ? .28 : .12);
    }
    for (const c of law.targets()) {
      if (!c.live || Math.hypot(c.at.x - env.hero.x, c.at.z - env.hero.z) > w.range + 1.2) continue;
      law.damageCruiser(c.index, w.damage * .5);
      end.copy(c.at).y += 1;
      fx.burst(end, '#ffd27a', 7, 3, .05);
      struck = true;
    }
    if (struck) env.sound(id === 'fists' ? 'punch' : 'thud');
  }

  function reload() {
    const id = state().weapon, w = WEAPONS[id];
    if (!w.clip || reloading > 0 || (state().clip[id] ?? 0) >= w.clip) return;
    if (!reserve()) {
      if (!(state().clip[id] ?? 0)) env.notice(w.ammo === 'potato' ? 'No potatoes — grow some in the Willowbend beds' : `Out of ${w.name.toLowerCase()} ammo — Iron Feather Arms sells it`);
      return;
    }
    reloading = w.reload ?? 1;
    reloadFor = id;
    env.sound('reload', .6);
  }

  function reserve(id = state().weapon) {
    const pool = WEAPONS[id].ammo;
    return !pool ? 0 : pool === 'potato' ? state().produce.potato : state().ammo[pool];
  }

  function finishReload() {
    const m = state(), id = m.weapon, w = WEAPONS[id];
    if (!w.clip || !w.ammo) return;
    const take = Math.min(w.clip - (m.clip[id] ?? 0), reserve());
    if (w.ammo === 'potato') m.produce.potato -= take;
    else m.ammo[w.ammo] -= take;
    m.clip[id] = (m.clip[id] ?? 0) + take;
  }

  function shoot() {
    const m = state(), id = m.weapon, w = WEAPONS[id];
    if (reloading > 0) return;
    if (!(m.clip[id] ?? 0)) {
      env.sound('click', .7);
      cooldown = .35;
      reload();
      return;
    }
    m.clip[id] = (m.clip[id] ?? 0) - 1;
    sinceShot = 0;
    cooldown = w.every;
    const target = assist(w.range, env.touch ? .45 : aimHeld ? .17 : .24);
    locked = target;
    fromMuzzle(muzzle);
    if (target) point(target, aim);
    else {
      const dir = forward(aim);
      aim.set(env.hero.x + dir.x * 22, env.hero.y + 1.05, env.hero.z + dir.z * 22);
    }
    env.face(Math.atan2(aim.x - env.hero.x, aim.z - env.hero.z));
    const color = id === 'shotgun' ? '#ffd9a0' : '#ffeeb0';
    if (id === 'spud') {
      const g = makeSpud(), dist = Math.hypot(aim.x - muzzle.x, aim.z - muzzle.z), time = clamp(dist / 24, .12, 1.4);
      const v = new T.Vector3((aim.x - muzzle.x) / time, (aim.y - muzzle.y + 7 * time * time) / time, (aim.z - muzzle.z) / time);
      g.position.copy(muzzle);
      env.scene.add(g);
      lobs.push({g, p: muzzle.clone(), v, life: 3});
    } else {
      const base = aim.sub(muzzle).normalize().clone();
      for (let i = 0; i < (w.pellets ?? 1); i++) {
        const dir = base.clone(), spread = w.spread ?? 0;
        dir.x += (Math.random() - .5) * spread * 2;
        dir.y += (Math.random() - .5) * spread;
        dir.z += (Math.random() - .5) * spread * 2;
        hitscan(muzzle, dir.normalize(), w.range, w.damage, w.knock, color);
      }
    }
    fx.flash(muzzle, id === 'shotgun' ? 1.5 : id === 'spud' ? 1.1 : .8);
    fx.shake(id === 'shotgun' ? .2 : id === 'spud' ? .14 : .05);
    env.sound(id === 'spud' ? 'spud' : id as 'pistol' | 'smg' | 'shotgun', 1);
    world.noise(env.hero.x, env.hero.z);
    if (!m.clip[id] && reserve()) reload();
  }

  function updateLobs(dt: number) {
    for (let i = lobs.length - 1; i >= 0; i--) {
      const s = lobs[i];
      s.v.y -= 14 * dt;
      s.life -= dt;
      const step = s.v.length() * dt;
      if (!step) continue;
      const ray = {ox: s.p.x, oy: s.p.y, oz: s.p.z, dx: s.v.x / (step / dt), dy: s.v.y / (step / dt), dz: s.v.z / (step / dt)};
      let hit = worldHit(env, ray, step) < step;
      s.p.addScaledVector(s.v, dt);
      hit ||= s.p.y < env.height(s.p.x, s.p.z) + .1;
      hit ||= actors.some(a => a.mood !== 'down' && a.g.visible && Math.hypot(a.g.position.x - s.p.x, a.g.position.z - s.p.z) < .6 && s.p.y - a.g.position.y > -.1 && s.p.y - a.g.position.y < 1.9);
      hit ||= barrels.some(b => b.live && Math.hypot(b.x - s.p.x, b.z - s.p.z) < .6 && s.p.y - b.g.position.y < 1.2);
      hit ||= law.targets().some(c => c.live && Math.hypot(c.at.x - s.p.x, c.at.z - s.p.z) < 1.3 && s.p.y - c.at.y < 1.8);
      s.g.position.copy(s.p);
      s.g.rotation.x += dt * 11;
      if (hit || s.life <= 0) {
        lobs.splice(i, 1);
        s.g.removeFromParent();
        s.g.traverse(q => q instanceof T.Mesh && q.geometry.dispose());
        const {x, z} = s.p;
        fx.burst(s.p, '#e8c98a', 22, 6, .11);
        fx.puff(s.p, '#efe2c2', 1.1, .7, .8, .75);
        env.sound('thud');
        fx.shake(.16);
        for (const a of actors) {
          if (!a.g.visible) continue;
          const d = Math.hypot(a.g.position.x - x, a.g.position.z - z);
          if (d < 2.7) damage(a, WEAPONS.spud.damage * (1 - d / 6), x, z, WEAPONS.spud.knock * (1 - d / 5), true);
        }
        barrels.forEach((b, k) => b.live && Math.hypot(b.x - x, b.z - z) < 1.6 && explode(k));
        for (const c of law.targets()) if (c.live && Math.hypot(c.at.x - x, c.at.z - z) < 2.6) law.damageCruiser(c.index, 70);
      }
    }
  }

  function update(dt: number, frozen: boolean) {
    sinceShot += dt;
    cooldown = Math.max(0, cooldown - dt);
    comboTimer = Math.max(0, comboTimer - dt);
    queued = Math.max(0, queued - dt);
    const m = state(), w = weapon();
    if (swing > 0) {
      swing = Math.max(0, swing - dt);
      if (!landed && swing <= SWING * .55) {
        landed = true;
        land();
      }
    }
    if (reloading > 0 && (reloading -= dt) <= 0) finishReload();
    if (frozen) trigger = false, queued = 0;
    else if (cooldown <= 0 && (queued > 0 || trigger && (w.auto || !w.gun))) {
      queued = 0;
      if (w.gun) shoot();
      else startSwing();
    }
    updateLobs(dt);
    barrels.forEach((b, i) => {
      if (b.fuse && (b.fuse -= dt) <= 0) {
        b.fuse = 0;
        explode(i);
      }
      if (!b.live && (b.back -= dt) <= 0 && Math.hypot(env.hero.x - b.x, env.hero.z - b.z) > 35) {
        b.live = true;
        b.g.visible = true;
      }
    });
    if (w.gun) {
      if ((assistTimer -= dt) <= 0) {
        assistTimer = .09;
        locked = assist(w.range, env.touch ? .45 : aimHeld ? .17 : .24);
      }
      if (locked && (locked.kind === 'actor' && locked.actor.mood === 'down' || locked.kind === 'barrel' && !barrels[locked.index].live)) locked = null;
      if (locked) point(locked, reticle);
      else {
        const dir = forward(aim);
        reticle.set(env.hero.x + dir.x * 14, env.hero.y + 1.15, env.hero.z + dir.z * 14);
      }
    } else locked = null;
    if (reloading > 0 && m.weapon !== reloadFor) reloading = 0;
  }

  /** Runs after the walk cycle, so arms can be overridden. */
  function pose(limbs: Joints, dt: number) {
    if (limbs.length < 4) return;
    const id = state().weapon, w = WEAPONS[id];
    if (id !== heldId || held && held.parent !== limbs[1][0]) {
      held?.removeFromParent();
      held?.traverse(q => q instanceof T.Mesh && q.geometry.dispose());
      held = makeWeapon(id);
      heldId = id;
      if (held) {
        held.position.copy(HAND);
        held.rotation.x = Math.PI / 2;
        limbs[1][0].add(held);
      }
    }
    const up = w.gun && !swing && (aimHeld || trigger || sinceShot < 1.1) ? 1 : 0;
    raise += (up - raise) * Math.min(1, dt * 16);
    const two = w.gun && !w.oneHand, main = limbs[1][0], other = limbs[3][0];
    main.rotation.z = other.rotation.z = 0;
    const kick = sinceShot < .09 ? (w.pellets || id === 'spud' ? .32 : .16) : 0;
    const mix = (j: T.Object3D, x: number, z: number, k: number) => {
      j.rotation.x += (x - j.rotation.x) * k;
      j.rotation.z += (z - j.rotation.z) * k;
    };
    if (two) {
      // Long guns are carried across the body until you bring them up.
      mix(main, -.5, 0, .75);
      mix(other, -.8, -.5, .75);
    }
    mix(main, -1.55 - kick, 0, raise);
    if (two) mix(other, -1.38, -.55, raise);
    if (reloading > 0) {
      mix(main, -.95, 0, 1);
      mix(other, -.95 + Math.sin(reloading * 17) * .2, -.6, 1);
    }
    if (swing > 0) {
      const s = Math.sin((1 - swing / SWING) * Math.PI);
      if (id === 'fists') mix(limbs[hand][0], -.55 - s * 1.2, hand === 1 ? s * .25 : -s * .25, 1);
      else mix(main, -.4 - s * 2.1, 0, 1);
    }
  }

  return {
    update, pose, reload, reserve, damage, explode,
    press(on: boolean) {
      trigger = on;
      if (on) queued = .25;
    },
    aimAt(on: boolean) {
      aimHeld = on;
    },
    /** Which way the body should face while fighting, or null to leave it alone. */
    heading() {
      if (swing > 0) return swingAngle;
      const w = weapon();
      if (!w.gun || !(aimHeld || trigger || sinceShot < .6)) return null;
      return Math.atan2(reticle.x - env.hero.x, reticle.z - env.hero.z);
    },
    get aiming() {
      return !!weapon().gun && (aimHeld || sinceShot < .5 || trigger);
    },
    get hostile() {
      return sinceShot < 4 || swing > 0 || aimHeld && !!weapon().gun;
    },
    get reloading() {
      return reloading > 0;
    },
    reticle,
    get locked() {
      return locked !== null;
    },
    get target() {
      return locked?.kind === 'actor' ? locked.actor : null;
    },
    holster() {
      trigger = false;
      queued = 0;
      aimHeld = false;
      reloading = 0;
      sinceShot = 99;
    },
    dispose() {
      held?.removeFromParent();
    },
  };
}

export type Combat = ReturnType<typeof createCombat>;
