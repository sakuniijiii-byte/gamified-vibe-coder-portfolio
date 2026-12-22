/** Wanted level, witnesses, deputies on foot, patrol cars and the helicopter. */
import * as T from 'three';
import type {Actor, Env, Vehicle} from './types';
import type {Fx} from './fx';
import {animate, facing, gunshot, turn, walk, SWING} from './people';
import {makeHelicopter} from './props';
import {calm, pursue, report, type Wanted} from './wanted';
import {angleTo, clamp} from './space';
import type {DispatchId} from '../pineDialogue';

export type Crime = 'gunfire' | 'assault' | 'knockout' | 'carjack' | 'robbery' | 'heist' | 'explosion' | 'cophit' | 'copdown' | 'copcar';
export const HEAT: Record<Crime, number> = {
  gunfire: 1, assault: 1, knockout: 3, carjack: 2, robbery: 6, heist: 10, explosion: 4, cophit: 4, copdown: 5, copcar: 4,
};
const LOUD = new Set<Crime>(['gunfire', 'explosion']);
const FOOT = [0, 2, 3, 4, 5, 6, 8], CARS = [0, 0, 1, 2, 3, 3, 4];

export type LawWorld = {
  env: Env;
  fx: Fx;
  actors: Actor[];
  spawnDeputy: (x: number, z: number, stars: number) => Actor | null;
  remove: (actor: Actor) => void;
  /** True when nothing solid stands between the two points. */
  sight: (from: T.Vector3, to: T.Vector3) => boolean;
  hurtPlayer: (damage: number, x: number, z: number) => void;
  busted: () => void;
  /** Fired or swung recently, or aiming a gun. */
  hostile: () => boolean;
};

type Cruiser = {v: Vehicle; heading: number; speed: number; state: 'idle' | 'chase' | 'parked' | 'leave' | 'wreck'; timer: number; hp: number; ram: number; dropped: boolean; smoke: number};

export function createLaw(world: LawWorld) {
  const {env, fx, actors} = world;
  let wanted: Wanted = calm(), seen = false, seeTimer = 0, arrest = 0, footTimer = 0, carTimer = 0, clock = 0, radioQuiet = 0, lostQuiet = 0;
  let alarms: {t: number; heat: number; x: number; z: number; line: DispatchId}[] = [];
  const cruisers: Cruiser[] = [];
  const recent = new Map<string, number>();
  const eye = new T.Vector3(), mark = new T.Vector3(), from = new T.Vector3(), to = new T.Vector3();
  const sightings = new Map<number, {at: number; ok: boolean}>();

  // The helicopter, built once and hidden until the heat is high enough.
  const {group: heli, rotor, tail} = makeHelicopter();
  heli.visible = false;
  env.scene.add(heli);
  const beam = new T.Mesh(new T.ConeGeometry(3.6, 1, 20, 1, true).translate(0, -.5, 0),
    new T.MeshBasicMaterial({color: '#fff3c4', transparent: true, opacity: .09, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending}));
  beam.visible = false;
  env.scene.add(beam);

  const deputies = () => actors.filter(a => a.side === 'law');
  const radio = (id: DispatchId) => {
    if (radioQuiet > 0) return;
    radioQuiet = 9;
    env.radio(id);
  };

  function commit(heat: number, x: number, z: number, line: DispatchId) {
    const before = wanted.stars;
    wanted = report(wanted, heat, x, z);
    if (wanted.stars > before) {
      env.sound('wanted');
      if (!before) env.banner({title: `${'★'.repeat(wanted.stars)} WANTED`, note: 'The sheriff knows. Lose them, or give yourself up.', tone: 'law'});
      radio(before ? 'law-shots' : line);
    }
  }

  /** Can anyone in uniform see this spot right now? */
  function lawSees(x: number, z: number) {
    mark.set(x, env.height(x, z) + 1.1, z);
    for (const a of deputies()) {
      if (a.mood === 'down' || a.g.position.distanceTo(mark) > 46) continue;
      eye.copy(a.g.position).y += 1.5;
      if (world.sight(eye, mark)) return true;
    }
    for (const c of cruisers) {
      if (c.state === 'idle' || c.state === 'wreck' || c.v.g.position.distanceTo(mark) > 38) continue;
      eye.copy(c.v.g.position).y += 1.6;
      if (world.sight(eye, mark)) return true;
    }
    return heli.visible && !env.player().indoors && Math.hypot(heli.position.x - x, heli.position.z - z) < 26;
  }

  /**
   * A crime only counts once someone knows about it. The law reports what it
   * sees at once; otherwise the nearest witness has to get a call through.
   */
  function crime(kind: Crime, x: number, z: number, victim?: Actor) {
    const key = `${kind}:${victim?.id ?? ''}`, last = recent.get(key);
    if (last !== undefined && clock - last < 7) return;
    recent.set(key, clock);
    const heat = HEAT[kind], line: DispatchId = kind === 'gunfire' ? 'law-shots' : kind === 'robbery' || kind === 'heist' ? 'law-robbery' : 'law-report';
    if (victim?.side === 'law' || lawSees(x, z)) {
      commit(heat, x, z, line);
      return;
    }
    if (kind === 'robbery' || kind === 'heist') {
      alarms.push({t: kind === 'heist' ? .4 : 2.2, heat, x, z, line});
      return;
    }
    const range = LOUD.has(kind) ? 40 : 20;
    mark.set(x, env.height(x, z) + 1.1, z);
    let witness: Actor | undefined, best = range;
    for (const a of actors) {
      if (a === victim || (a.side !== 'civilian' && a.side !== 'clerk') || a.mood === 'down' || a.mood === 'cower' || a.mood === 'fight' || !a.g.visible) continue;
      const d = a.g.position.distanceTo(mark);
      if (d > best) continue;
      eye.copy(a.g.position).y += 1.5;
      if (!LOUD.has(kind) && !world.sight(eye, mark)) continue;
      // Anyone already on the phone takes the extra detail; otherwise the closest.
      if (a.mood === 'report') {
        a.report = Math.min(20, a.report + heat);
        return;
      }
      best = d;
      witness = a;
    }
    if (!witness) return;
    witness.mood = 'report';
    witness.timer = 3.6;
    witness.report = heat;
    env.notice(`${witness.name || 'A witness'} is calling the sheriff — stop them!`);
  }

  function informed(a: Actor) {
    const hero = env.hero;
    commit(a.report, hero.x, hero.z, 'law-report');
    a.report = 0;
  }

  /** Reinforcements arrive round the player while they're seen, otherwise round the last sighting. */
  function spawnPoint(min: number, max: number, radius: number) {
    const cam = env.camera, cx = seen ? env.hero.x : wanted.x, cz = seen ? env.hero.z : wanted.z;
    if (Math.hypot(cx - env.hero.x, cz - env.hero.z) > 70) return null;
    cam.getWorldDirection(to);
    for (let i = 0; i < 20; i++) {
      const a = Math.random() * Math.PI * 2, d = min + Math.random() * (max - min);
      const x = cx + Math.sin(a) * d, z = cz + Math.cos(a) * d;
      if (env.blocked(x, z, radius)) continue;
      // Prefer somewhere the player isn't looking.
      if (i < 12 && (x - cam.position.x) * to.x + (z - cam.position.z) * to.z > d * .45) continue;
      return {x, z};
    }
    return null;
  }

  function cruiser() {
    let c = cruisers.find(v => v.state === 'idle');
    if (!c) {
      if (cruisers.length >= 5) return;
      c = {v: env.makeCruiser(), heading: 0, speed: 0, state: 'idle', timer: 0, hp: 220, ram: 0, dropped: false, smoke: 0};
      cruisers.push(c);
    }
    const at = spawnPoint(42, 62, 1.6);
    if (!at) return;
    c.v.g.position.set(at.x, env.height(at.x, at.z), at.z);
    c.heading = Math.atan2(env.hero.x - at.x, env.hero.z - at.z);
    Object.assign(c, {speed: 4, state: 'chase', timer: 0, hp: 220, ram: 0, dropped: false});
    c.v.g.visible = true;
  }

  function park(c: Cruiser) {
    c.state = 'idle';
    c.v.g.visible = false;
    c.v.g.position.set(0, -50, 0);
  }

  function officer(a: Actor, dt: number) {
    const hero = env.hero, at = a.g.position, dist = Math.hypot(hero.x - at.x, hero.z - at.z), p = env.player();
    a.moved = 0;
    if (!wanted.stars && a.mood !== 'leave') {
      a.mood = 'leave';
      a.timer = 0;
    }
    if (a.mood === 'leave') {
      a.timer += dt;
      walk(env, a, at.x + (at.x - hero.x), at.z + (at.z - hero.z), 2.6, dt);
      animate(a, 'walk', dt, clock);
      if (a.timer > 7 || dist > 65) world.remove(a);
      return;
    }
    let s = sightings.get(a.id);
    if (!s || clock - s.at > .3) {
      eye.copy(at).y += 1.5;
      mark.copy(hero).y += 1.1;
      sightings.set(a.id, s = {at: clock, ok: dist < 48 && world.sight(eye, mark)});
    }
    const armed = world.hostile() || wanted.stars >= 3;
    if (s.ok && armed && wanted.stars >= 2 && dist < 24 && dist > 2.1) {
      turn(a, facing(a, hero.x, hero.z), dt, 8);
      a.timer += dt;
      if (a.timer > .8 && a.cooldown <= 0) gunshot(env, fx, a, dist, world.sight, world.hurtPlayer);
      if (dist > 13) walk(env, a, hero.x, hero.z, 2.8, dt, 2);
      animate(a, a.weapon === 'smg' ? 'aim-two' : 'aim', dt, clock);
      return;
    }
    a.timer = 0;
    if (s.ok && dist <= 2.1) {
      turn(a, facing(a, hero.x, hero.z), dt, 10);
      if (dist > 1.5) walk(env, a, hero.x, hero.z, 3, dt, 1.4);
      // Resist and they use their fists; stand still and they reach for the cuffs.
      if (world.hostile() && !p.ride && a.cooldown <= 0) {
        a.swing = SWING;
        a.cooldown = 1.05;
        env.sound('punch', .7);
        world.hurtPlayer(7, at.x, at.z);
      }
      animate(a, 'guard', dt, clock);
      return;
    }
    // Out of sight they sweep the last place anyone saw you.
    const spread = s.ok ? 0 : 7, gx = s.ok ? hero.x : wanted.x + Math.sin(a.id * 2.4 + clock * .15) * spread, gz = s.ok ? hero.z : wanted.z + Math.cos(a.id * 1.7 + clock * .12) * spread;
    walk(env, a, gx, gz, dist > 11 ? 6.4 : 4.6, dt, 1.2);
    animate(a, 'walk', dt, clock);
    // Stragglers who fall far behind are replaced by closer units.
    if (dist > 85) world.remove(a);
  }

  function drive(c: Cruiser, dt: number) {
    const g = c.v.g, at = g.position, hero = env.hero, p = env.player(), dist = Math.hypot(hero.x - at.x, hero.z - at.z);
    c.ram = Math.max(0, c.ram - dt);
    const lights = g.userData.lights as T.MeshStandardMaterial[] | undefined;
    if (lights) {
      const beat = Math.floor(clock * 6) % 2, live = c.state === 'chase' || c.state === 'parked';
      lights[0].emissiveIntensity = live && beat ? 2.4 : .15;
      lights[1].emissiveIntensity = live && !beat ? 2.4 : .15;
    }
    if (c.state === 'wreck') {
      c.timer += dt;
      if ((c.smoke -= dt) <= 0) {
        c.smoke = .18;
        mark.copy(at).y += 1.1;
        fx.puff(mark, '#353233', .9, 1.3, 1.5, .7);
      }
      if (c.timer > 14) park(c);
      return;
    }
    if (!wanted.stars && c.state !== 'leave') {
      c.state = 'leave';
      c.timer = 0;
    }
    if (c.state === 'parked') {
      c.speed = 0;
      if (dist > 19) c.state = 'chase';
      return;
    }
    let want: number, top: number;
    if (c.state === 'leave') {
      c.timer += dt;
      want = Math.atan2(at.x - hero.x, at.z - hero.z);
      top = 9;
      if (c.timer > 8 || dist > 80) return park(c);
    } else {
      const tx = seen ? hero.x : wanted.x, tz = seen ? hero.z : wanted.z, gap = Math.hypot(tx - at.x, tz - at.z);
      want = Math.atan2(tx - at.x, tz - at.z);
      top = gap > 16 ? 13.5 : p.ride ? 11 : 5;
      if (!p.ride && dist < 9.5) {
        c.state = 'parked';
        if (!c.dropped) {
          c.dropped = true;
          const side = Math.cos(c.heading), ahead = -Math.sin(c.heading);
          world.spawnDeputy(at.x + side * 1.8, at.z + ahead * 1.8, wanted.stars);
        }
        return;
      }
      if (!seen && gap < 5) top = 0;
      if (dist > 130) return park(c);
    }
    let pick: number | null = null;
    for (const off of [0, .45, -.45, .95, -.95, 1.6, -1.6]) {
      const h = want + off;
      if (!env.blocked(at.x + Math.sin(h) * 3, at.z + Math.cos(h) * 3, 1.05) && !env.blocked(at.x + Math.sin(h) * 5.5, at.z + Math.cos(h) * 5.5, 1.05)) {
        pick = h;
        break;
      }
    }
    if (pick === null) c.speed += (-3.5 - c.speed) * Math.min(1, dt * 3);
    else {
      c.heading += angleTo(c.heading, pick) * Math.min(1, dt * 2.8);
      c.speed += (top - c.speed) * Math.min(1, dt * 1.4);
    }
    const nx = at.x + Math.sin(c.heading) * c.speed * dt, nz = at.z + Math.cos(c.heading) * c.speed * dt;
    if (env.blocked(nx, nz, 1.05)) c.speed *= -.35;
    else {
      at.x = nx;
      at.z = nz;
    }
    const sn = Math.sin(c.heading), cs = Math.cos(c.heading);
    const front = env.height(at.x + sn * 1.2, at.z + cs * 1.2), back = env.height(at.x - sn * 1.2, at.z - cs * 1.2);
    at.y = (front + back) / 2;
    g.rotation.set(-Math.atan2(front - back, 2.4), c.heading, 0, 'YXZ');
    for (const w of c.v.spin) w.rotation.x += c.speed * dt / .34;
    const now = Math.hypot(env.hero.x - at.x, env.hero.z - at.z);
    if (c.ram <= 0 && Math.abs(c.speed) > 3.5) {
      if (p.ride && now < 3.2) {
        c.ram = 1;
        env.shoveCar(sn * 1.1, cs * 1.1);
        world.hurtPlayer(6, at.x, at.z);
        fx.shake(.35);
        env.sound('crash', .7);
        c.speed *= .35;
      } else if (!p.ride && now < 1.7) {
        c.ram = 1.2;
        world.hurtPlayer(14, at.x, at.z);
        env.sound('thud');
        c.speed *= .4;
      }
    }
  }

  function damageCruiser(index: number, damage: number) {
    const c = cruisers[index];
    if (!c || c.state === 'idle' || c.state === 'wreck') return;
    c.hp -= damage;
    crime('cophit', c.v.g.position.x, c.v.g.position.z);
    if (c.hp > 0) return;
    if (!c.dropped) world.spawnDeputy(c.v.g.position.x + 2, c.v.g.position.z, wanted.stars);
    c.state = 'wreck';
    c.timer = 0;
    mark.copy(c.v.g.position).y += .9;
    fx.explosion(mark);
    env.sound('explosion', .8);
    commit(HEAT.copcar, env.hero.x, env.hero.z, 'law-shots');
  }

  function helicopter(dt: number) {
    const want = wanted.stars >= 4;
    env.chopper(heli.visible ? clamp(1 - Math.hypot(heli.position.x - env.hero.x, heli.position.z - env.hero.z) / 70, .2, 1) * (want ? 1 : .4) : 0);
    if (want && !heli.visible) heli.position.set(env.hero.x + 45, env.height(env.hero.x, env.hero.z) + 34, env.hero.z + 20);
    if (!want && heli.visible) {
      heli.position.y += dt * 9;
      beam.visible = false;
      rotor.rotation.y += dt * 30;
      if (heli.position.y > 60) heli.visible = false;
      return;
    }
    heli.visible = want;
    if (!want) return;
    const orbit = clock * .35, hero = env.hero;
    const tx = hero.x + Math.sin(orbit) * 11, tz = hero.z + Math.cos(orbit) * 11, ty = env.height(hero.x, hero.z) + 17;
    const step = Math.min(1, dt * .9);
    heli.position.x += clamp((tx - heli.position.x) * step, -22 * dt, 22 * dt);
    heli.position.z += clamp((tz - heli.position.z) * step, -22 * dt, 22 * dt);
    heli.position.y += (ty - heli.position.y) * step;
    heli.rotation.y = Math.atan2(hero.x - heli.position.x, hero.z - heli.position.z);
    heli.rotation.x = .08;
    rotor.rotation.y += dt * 34;
    tail.rotation.x += dt * 40;
    const lit = !env.player().indoors && seen;
    mark.set(seen ? hero.x : wanted.x + Math.sin(clock) * 8, 0, seen ? hero.z : wanted.z + Math.cos(clock * .8) * 8);
    mark.y = env.height(mark.x, mark.z);
    beam.visible = true;
    beam.position.copy(heli.position);
    beam.scale.set(1, beam.position.distanceTo(mark), 1);
    beam.quaternion.setFromUnitVectors(new T.Vector3(0, -1, 0), to.copy(mark).sub(heli.position).normalize());
    (beam.material as T.MeshBasicMaterial).opacity = lit ? .11 : .05;
    if (wanted.stars >= 6 && lit && Math.random() < dt * .5) {
      from.copy(heli.position);
      to.copy(hero).add(new T.Vector3((Math.random() - .5) * 2, .8, (Math.random() - .5) * 2));
      fx.tracer(from, to, '#ffc9a0');
      env.sound('smg', .35);
      if (Math.random() < .35) world.hurtPlayer(7, heli.position.x, heli.position.z);
    }
  }

  function clear() {
    wanted = calm();
    arrest = 0;
    alarms = [];
    seen = false;
    sightings.clear();
    for (const a of deputies()) world.remove(a);
    for (const c of cruisers) park(c);
    heli.visible = beam.visible = false;
    for (const a of actors) if (a.mood === 'report') a.mood = 'flee', a.timer = 4, a.report = 0;
    env.siren(0);
    env.chopper(0);
  }

  function update(dt: number) {
    clock += dt;
    radioQuiet = Math.max(0, radioQuiet - dt);
    lostQuiet = Math.max(0, lostQuiet - dt);
    alarms = alarms.filter(a => {
      if ((a.t -= dt) > 0) return true;
      commit(a.heat, a.x, a.z, a.line);
      return false;
    });
    const hero = env.hero;
    if (wanted.stars) {
      if ((seeTimer -= dt) <= 0) {
        seeTimer = .25;
        const was = seen;
        seen = lawSees(hero.x, hero.z);
        if (was && !seen && lostQuiet <= 0) {
          lostQuiet = 25;
          radio('law-lost');
        }
      }
      wanted = pursue(wanted, dt, seen, hero.x, hero.z);
      if (!wanted.stars) {
        env.banner({title: 'You lost them', note: 'The trail has gone cold.', tone: 'good'});
        env.sound('journal');
        radio('law-clear');
        seen = false;
      }
    } else seen = false;
    const stars = wanted.stars, out = deputies().filter(a => a.mood !== 'down' && a.mood !== 'leave').length;
    if ((footTimer -= dt) <= 0 && out < FOOT[stars]) {
      footTimer = 3.4 - stars * .35;
      const at = spawnPoint(24, 38, .5);
      if (at) world.spawnDeputy(at.x, at.z, stars);
    }
    const rolling = cruisers.filter(c => c.state === 'chase' || c.state === 'parked').length;
    if ((carTimer -= dt) <= 0 && rolling < CARS[stars]) {
      carTimer = 5.5 - stars * .5;
      cruiser();
    }
    for (const a of deputies()) if (a.mood !== 'down') officer(a, dt);
    let near = 999;
    for (const c of cruisers) if (c.state !== 'idle') {
      drive(c, dt);
      if (c.state === 'chase' || c.state === 'parked') near = Math.min(near, c.v.g.position.distanceTo(hero));
    }
    helicopter(dt);
    env.siren(near < 999 && stars ? clamp(1 - near / 90, 0, 1) : 0);
    // An officer within arm's reach of someone standing still makes the arrest.
    const p = env.player(), held = stars > 0 && !world.hostile() && Math.abs(p.speed) < 2.6 && deputies().some(a => a.mood === 'hunt' && a.g.position.distanceTo(hero) < (p.ride ? 3 : 1.9));
    arrest = clamp(arrest + (held ? dt : -dt * 2), 0, 2);
    if (arrest >= 1.5) {
      arrest = 0;
      world.busted();
    }
  }

  return {
    update, crime, informed, clear, damageCruiser,
    get wanted() {
      return wanted;
    },
    get seen() {
      return seen;
    },
    get arrest() {
      return arrest / 1.5;
    },
    /** Patrol cars a bullet could hit. */
    targets() {
      return cruisers.map((c, index) => ({index, at: c.v.g.position, live: c.state !== 'idle' && c.state !== 'wreck'}));
    },
    dispose() {
      env.siren(0);
      env.chopper(0);
    },
  };
}

export type Law = ReturnType<typeof createLaw>;
