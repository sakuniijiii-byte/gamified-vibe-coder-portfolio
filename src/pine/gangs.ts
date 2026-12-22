/** Rustler camps out in the valley, and raids on the Willowbend beds. */
import * as T from 'three';
import {farmPlots, FARM, type Life} from '../worldLife';
import {CAMPS} from './arsenal';
import type {Actor} from './types';
import type {WeaponId} from './arsenal';
import {alert, outlaw, type Brain} from './crew';
import {animate, walk, SWING} from './people';
import {makeStash, makeTent} from './props';

export type GangWorld = Brain & {
  recruit: (side: 'bandit' | 'raider', x: number, z: number, weapon: WeaponId) => Actor;
  remove: (actor: Actor) => void;
  update: (life: Life) => void;
  campCleared: (name: string, guards: number) => void;
  raidStarted: () => void;
  raidOver: (defended: boolean, trampled: number) => void;
};

type Camp = {name: string; x: number; z: number; guns: number; guards: Actor[]; cleared: boolean; wait: number};
const RAID_EVERY = 240;

export function createGangs(world: GangWorld) {
  const {env, fx} = world;
  const camps: Camp[] = CAMPS.map(c => ({...c, guards: [], cleared: false, wait: 0}));
  for (const [i, c] of camps.entries()) {
    const tent = makeTent(), stash = makeStash();
    tent.position.set(c.x - 2.4, env.height(c.x - 2.4, c.z - 2), c.z - 2);
    tent.rotation.y = i * 1.3 + .4;
    stash.position.set(c.x + .4, env.height(c.x + .4, c.z - .6), c.z - .6);
    stash.rotation.y = i * .7;
    env.scene.add(tent, stash);
  }
  const raid = {raiders: [] as Actor[], timer: 45, active: false, trampled: 0, escaped: 0};

  function open(x: number, z: number) {
    for (let k = 0; k < 14; k++) {
      const px = x + Math.cos(k * 2.4) * k * .35, pz = z + Math.sin(k * 2.4) * k * .35;
      if (!env.blocked(px, pz, .45)) return {x: px, z: pz};
    }
    return {x, z};
  }

  function muster(c: Camp) {
    const guns: WeaponId[] = ['pistol', 'pistol', 'smg'];
    for (let k = 0; k <= c.guns; k++) {
      const a = k / (c.guns + 1) * Math.PI * 2 + .6, p = open(c.x + Math.sin(a) * 4.2, c.z + Math.cos(a) * 4.2);
      const g = world.recruit('bandit', p.x, p.z, k === c.guns ? 'bat' : guns[k]);
      g.camp = camps.indexOf(c);
      g.g.rotation.y = a + Math.PI;
      c.guards.push(g);
    }
  }

  function disband(c: Camp) {
    c.guards.forEach(world.remove);
    c.guards = [];
  }

  function updateCamps(dt: number, time: number) {
    for (const c of camps) {
      const d = Math.hypot(env.hero.x - c.x, env.hero.z - c.z);
      if (c.cleared) {
        if ((c.wait -= dt) <= 0 && d > 70) {
          disband(c);
          c.cleared = false;
        }
      } else {
        if (!c.guards.length && d < 95 && d > 28) muster(c);
        else if (c.guards.length && d > 160) disband(c);
        if (c.guards.length && c.guards.every(g => g.mood === 'down')) {
          c.cleared = true;
          c.wait = 300;
          world.campCleared(c.name, c.guards.length);
        }
      }
      for (const g of c.guards) if (g.mood !== 'down') outlaw(world, g, dt, time);
    }
  }

  const planted = () => env.life().plots.map((p, i) => p ? i : -1).filter(i => i >= 0);

  function startRaid() {
    raid.active = true;
    raid.trampled = raid.escaped = 0;
    for (const [k, [x, z]] of ([[-126, 149], [-124, 156], [-131, 160]] as const).entries()) {
      const p = open(x, z), a = world.recruit('raider', p.x, p.z, k === 1 ? 'pistol' : 'bat');
      a.mood = 'trample';
      a.timer = 0;
      a.hp = a.maxHp = 55;
      raid.raiders.push(a);
    }
    world.raidStarted();
  }

  function nextBed(a: Actor) {
    const taken = raid.raiders.map(r => r === a || r.mood === 'down' ? undefined : r.plot);
    const beds = planted().filter(i => !taken.includes(i));
    const at = a.g.position;
    return beds.sort((p, q) => Math.hypot(farmPlots[p].x - at.x, farmPlots[p].z - at.z) - Math.hypot(farmPlots[q].x - at.x, farmPlots[q].z - at.z))[0];
  }

  function trample(a: Actor, dt: number, time: number) {
    const life = env.life(), at = a.g.position;
    a.moved = 0;
    if (a.plot === undefined || !life.plots[a.plot]) a.plot = nextBed(a), a.timer = 0;
    if (a.plot === undefined) {
      a.mood = 'leave';
      a.timer = 0;
      return;
    }
    const bed = farmPlots[a.plot], gap = Math.hypot(bed.x - at.x, bed.z - at.z);
    if (gap > .9) {
      walk(env, a, bed.x, bed.z, 2.9, dt, .6);
      animate(a, 'walk', dt, time);
      return;
    }
    a.timer += dt;
    animate(a, 'guard', dt, time);
    at.y = env.height(at.x, at.z) + Math.abs(Math.sin(a.timer * 9)) * .22;
    if (a.swing <= 0 && a.weapon === 'bat') a.swing = SWING;
    if (Math.sin(a.timer * 9) > .97) fx.puff(at, '#7a5a40', .45, .4, .6, .7);
    if (a.timer < 2.8) return;
    world.update({...life, plots: life.plots.map((p, i) => i === a.plot ? 0 : p)});
    raid.trampled++;
    fx.text(new T.Vector3(bed.x, env.height(bed.x, bed.z) + 1.2, bed.z), 'CRUSHED!', '#ff8a70');
    fx.burst(new T.Vector3(bed.x, env.height(bed.x, bed.z) + .3, bed.z), '#8a6a3f', 16, 4, .09);
    env.sound('thud', .8);
    a.plot = undefined;
  }

  function updateRaid(dt: number, time: number) {
    if (!raid.active) {
      raid.timer -= dt;
      if (raid.timer <= 0 && planted().length >= 3 && Math.hypot(env.hero.x - FARM.x, env.hero.z - FARM.z) < 70) startRaid();
      return;
    }
    for (const a of [...raid.raiders]) {
      if (a.mood === 'down') continue;
      if (a.mood === 'guard') a.mood = 'trample';
      if (a.mood === 'trample') trample(a, dt, time);
      else if (a.mood === 'fight') outlaw(world, a, dt, time);
      else if (a.mood === 'leave') {
        a.timer += dt;
        walk(env, a, a.g.position.x + 10, a.g.position.z - 2, 3.4, dt);
        animate(a, 'walk', dt, time);
        if (a.timer > 9) {
          raid.escaped++;
          raid.raiders.splice(raid.raiders.indexOf(a), 1);
          world.remove(a);
        }
      }
    }
    if (raid.raiders.every(a => a.mood === 'down')) {
      // Knocked-out raiders lie where they fell until the player moves on.
      raid.active = false;
      raid.timer = RAID_EVERY;
      world.raidOver(!raid.escaped && raid.raiders.length > 0, raid.trampled);
    }
  }

  return {
    update(dt: number, time: number) {
      updateCamps(dt, time);
      updateRaid(dt, time);
      if (!raid.active && raid.raiders.length && Math.hypot(env.hero.x - FARM.x, env.hero.z - FARM.z) > 45) {
        raid.raiders.forEach(world.remove);
        raid.raiders = [];
      }
    },
    alert,
    /** After the player is knocked out or arrested, everyone goes back to what they were doing. */
    calm() {
      for (const c of camps) for (const g of c.guards) if (g.mood === 'fight') g.mood = 'guard', g.target = {...g.home};
      for (const a of raid.raiders) if (a.mood === 'fight') a.mood = 'trample';
    },
    camps: () => camps.map(c => ({name: c.name, x: c.x, z: c.z, cleared: c.cleared})),
    get raiding() {
      return raid.active;
    },
  };
}

export type Gangs = ReturnType<typeof createGangs>;
