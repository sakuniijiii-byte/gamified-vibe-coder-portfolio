/** Ties fights, the law, gangs, robberies, shops and farming into the open world. */
import * as T from 'three';
import {people, farmPlots, FARM} from '../worldLife';
import {
  CROPS, CROP_ORDER, EGG, GARAGE, GOODS, JOBS, RESPRAY, SAFE, SHOPS, TILLS, WEAPONS, WEAPON_ORDER,
  type CropId, type ShopId, type WeaponId,
} from './arsenal';
import type {JobId, Mayhem} from './save';
import type {Actor, Env, Joints, Side, Spot} from './types';
import {createFx} from './fx';
import {createLaw} from './law';
import {clearLine, createCombat} from './combat';
import {createGangs} from './gangs';
import {createRanch} from './ranch';
import {bystander, forgetMark, outlaw, scare, setMark, type Brain} from './crew';
import {arm, dress, forgetLooks, makeActor, placeholder, shove, tumble, type Look} from './people';
import {forgetPaint, makeBandana, makeSafe, makeWeapon} from './props';
import {plotStatus, seedCount, sellAll, tendPlot} from './farm';

export type MayhemHud = {
  hp: number; armor: number; weapon: WeaponId; weaponName: string; gun: boolean;
  clip: number | null; reserve: number | null; reloading: boolean;
  stars: number; seen: boolean; arrest: number; knocked: boolean; raid: boolean;
  holdup: {label: string; progress: number} | null;
  bed: {crop: CropId; count: number} | null;
  food: number;
  dots: {x: number; z: number; kind: 'law' | 'camp' | 'raider' | 'shop'}[];
  jobs: JobId[];
  stats: Mayhem['stats'];
  weapons: WeaponId[];
  seeds: Record<CropId, number>;
  produce: Record<CropId | 'egg', number>;
};
export type Action = {label: string; run: () => void};

type Setup = {
  saved: Mayhem;
  residents: {g: T.Group; joints: Joints}[];
  townsfolk: {g: T.Group; legs: Joints; anchor: number[]}[];
  chickens: T.Object3D[];
  beds: T.Group[];
  vehicles: () => T.Object3D[];
};

type Holdup = {
  kind: 'clerk' | 'till' | 'safe' | 'mug'; key: string; label: string; t: number; need: number; at: Spot; radius: number;
  pay: [number, number]; actor?: Actor; shop?: ShopId; betray?: boolean;
};

const LOOKS: Record<'deputy' | 'bandit' | 'raider' | 'arms' | 'seeds', Look[]> = {
  deputy: [
    {coat: '#2f4366', skin: '#c89478', hair: '#2e2622', acc: ['acc-suri']},
    {coat: '#3a4d70', skin: '#8a5a40', hair: '#1f1a18', acc: ['acc-suri']},
  ],
  bandit: [
    {coat: '#3b3430', skin: '#b98466', hair: '#241d1a', acc: ['acc-oren']},
    {coat: '#5e3326', skin: '#d2a07c', hair: '#4a3526', acc: ['acc-mara']},
  ],
  raider: [
    {coat: '#46523a', skin: '#c28e6c', hair: '#3a2a20', acc: ['acc-mara']},
    {coat: '#4d3b52', skin: '#9a6a4c', hair: '#211b19', acc: ['acc-oren']},
  ],
  arms: [{coat: '#6b4f38', skin: '#c58f6f', hair: '#544437', acc: ['acc-oren']}],
  seeds: [{coat: '#c0687f', skin: '#d9a883', hair: '#6a4a30', acc: ['acc-mara']}],
};
const KO = 2.8;
const range = ([a, b]: [number, number]) => Math.round(a + Math.random() * (b - a));

export function createMayhem(env: Env, setup: Setup) {
  let state = setup.saved;
  const fx = createFx(env.scene);
  fx.ground(env.height);
  const actors: Actor[] = [];
  const byGroup = new Map<T.Object3D, Actor>();
  const sight = (a: T.Vector3, b: T.Vector3) => clearLine(env, a, b);
  let template: T.Object3D | null = null, clock = 0, knocked = 0, fate: 'ko' | 'bust' = 'ko', calmFor = 0;
  let holdup: Holdup | null = null, peak = 0, prevStars = 0, safePending = false, spooked = 0, aimHeld = false, rideMode = false;
  const spookAt = {x: 0, z: 0};
  const readyAt = new Map<string, number>();
  const ready = (key: string) => clock >= (readyAt.get(key) ?? 0);
  const head = new T.Vector3();

  const spawn = (side: Side, name: string, x: number, z: number, look: Look, extra: Partial<Actor>) => {
    const g = new T.Group();
    g.position.set(x, env.height(x, z), z);
    env.scene.add(g);
    let joints: Joints = [];
    if (template) {
      const made = dress(template, look, env.rig);
      joints = made.joints;
      g.add(made.model);
    } else g.add(placeholder(look.coat));
    const actor = makeActor(side, name, g, joints, extra);
    actors.push(actor);
    return actor;
  };
  const armory = new Map<WeaponId, T.Group | null>();
  const equip = (a: Actor, id: WeaponId) => {
    if (!armory.has(id)) armory.set(id, makeWeapon(id));
    arm(a, id, armory.get(id)!);
  };

  function remove(a: Actor) {
    const i = actors.indexOf(a);
    if (i >= 0) actors.splice(i, 1);
    setMark(a, false);
    a.halo?.removeFromParent();
    a.g.removeFromParent();
  }

  // Townspeople keep their own routines until something happens to them.
  for (const [i, r] of setup.residents.entries()) {
    const a = makeActor('civilian', people[i].name, r.g, r.joints, {hp: 60, maxHp: 60, home: {x: people[i].x, z: people[i].z}});
    actors.push(a);
    byGroup.set(r.g, a);
  }
  for (const t of setup.townsfolk) {
    const a = makeActor('civilian', '', t.g, t.legs, {hp: 45, maxHp: 45, home: {x: t.anchor[0], z: t.anchor[1]}});
    actors.push(a);
    byGroup.set(t.g, a);
  }
  const tagShape = new T.OctahedronGeometry(.14), tagPaint = new T.MeshBasicMaterial({color: '#ffcf5a'});
  const clerks = SHOPS.map(s => {
    const a = spawn('clerk', s.clerk, s.x, s.z, LOOKS[s.id][0], {hp: 80, maxHp: 80, mood: 'calm'});
    a.g.rotation.y = s.heading;
    const tag = new T.Mesh(tagShape, tagPaint);
    tag.position.y = 2.15;
    a.g.add(tag);
    return {a, shop: s, tag};
  });

  const safe = makeSafe();
  safe.position.set(SAFE.x, env.height(SAFE.x, SAFE.z), SAFE.z);
  safe.rotation.y = -Math.PI / 2;
  const pad = new T.Mesh(new T.RingGeometry(2.1, 2.5, 36), new T.MeshBasicMaterial({color: '#f2c14e', transparent: true, opacity: .8, depthWrite: false}));
  pad.rotation.x = -Math.PI / 2;
  pad.position.set(GARAGE.x, env.height(GARAGE.x, GARAGE.z) + .09, GARAGE.z);
  env.scene.add(safe, pad);

  const haloShape = new T.OctahedronGeometry(.09), haloPaint = new T.MeshBasicMaterial({color: '#ffe35c'});
  function addHalo(a: Actor) {
    if (a.halo) return;
    const g = new T.Group();
    for (let i = 0; i < 3; i++) {
      const s = new T.Mesh(haloShape, haloPaint);
      s.position.set(Math.cos(i * 2.1) * .34, 0, Math.sin(i * 2.1) * .34);
      g.add(s);
    }
    env.scene.add(g);
    a.halo = g;
  }

  function loot(at: T.Vector3, coins: number, extra = '') {
    const life = env.life();
    env.update({...life, coins: life.coins + coins});
    fx.text(head.copy(at).setY(at.y + 1.9), `+${coins}${extra}`, '#ffd75e', .9);
    env.sound('cash', .5);
  }

  function hurtPlayer(damage: number, _x: number, _z: number) {
    if (knocked > 0) return;
    const absorbed = Math.min(state.armor, damage * .7);
    state.armor -= absorbed;
    state.hp -= damage - absorbed;
    calmFor = 0;
    env.hurt(Math.min(1, .35 + damage / 40));
    env.sound('hurt', .5);
    fx.shake(Math.min(.3, damage / 55));
    if (state.hp <= 0) {
      state.hp = 0;
      collapse('ko');
    }
  }

  function collapse(kind: 'ko' | 'bust') {
    if (knocked > 0) return;
    knocked = KO;
    fate = kind;
    holdup = null;
    combat.holster();
    env.sound('wasted', .9);
    env.banner(kind === 'ko'
      ? {title: 'KNOCKED OUT', note: 'Someone is dragging you back to the outpost…', tone: 'bad'}
      : {title: 'BUSTED', note: 'The sheriff takes a cut of your coins.', tone: 'law'});
  }

  function recover() {
    const life = env.life(), fee = Math.min(life.coins, Math.ceil(life.coins * (fate === 'bust' ? .25 : .1)));
    env.update({...life, coins: life.coins - fee});
    state.hp = 100;
    if (fate === 'bust') state.stats.busted++;
    peak = prevStars = 0;
    safePending = false;
    law.clear();
    gangs.calm();
    env.teleport(0, 22);
    env.notice(fate === 'bust' ? `Released at the outpost · fine ${fee} coins` : `Patched up at the outpost · bill ${fee} coins`);
  }

  function noise(x: number, z: number) {
    // Nobody calls the sheriff on someone defending the farm.
    if (!(gangs.raiding && Math.hypot(x - FARM.x, z - FARM.z) < 30)) law.crime('gunfire', x, z);
    spooked = 5;
    spookAt.x = x;
    spookAt.z = z;
    for (const a of actors) {
      const d = Math.hypot(a.g.position.x - x, a.g.position.z - z);
      if ((a.side === 'civilian' || a.side === 'clerk') && d < 18 && (a.mood === 'calm' || a.mood === 'leave') && holdup?.actor !== a) scare(a, d < 9 ? 'cower' : 'flee', d < 9 ? 3 : 6);
      else if ((a.side === 'bandit' || a.side === 'raider') && d < 26 && (a.mood === 'guard' || a.mood === 'trample')) gangs.alert(actors, a);
    }
  }

  function onHit(a: Actor, downed: boolean) {
    env.hit(downed);
    const at = a.g.position;
    setMark(a, false);
    a.report = 0;
    if (downed) {
      a.hp = 0;
      a.mood = 'down';
      a.moved = 0;
      addHalo(a);
    }
    if (holdup?.actor === a) holdup = null;
    if (a.side === 'civilian' || a.side === 'clerk') {
      if (downed) {
        a.timer = 14;
        state.stats.knockouts++;
        loot(at, range([3, 12]));
      } else scare(a, 'flee', 7);
      law.crime(downed ? 'knockout' : 'assault', at.x, at.z, a);
    } else if (a.side === 'law') {
      if (downed) {
        a.timer = 12;
        state.ammo.pistol = Math.min(999, state.ammo.pistol + 8);
        fx.text(head.copy(at).setY(at.y + 1.6), '+8 rounds', '#cfe7ff', .8);
      } else a.mood = 'hunt';
      law.crime(downed ? 'copdown' : 'cophit', at.x, at.z, a);
    } else if (downed) {
      a.timer = 999;
      state.stats.knockouts++;
      const spoils = a.weapon === 'smg' ? (state.ammo.smg += 15, ' · SMG rounds') : a.weapon === 'pistol' ? (state.ammo.pistol += 6, ' · rounds') : '';
      loot(at, range([8, 22]), spoils);
    } else {
      if (a.mood === 'guard' || a.mood === 'trample') gangs.alert(actors, a);
      a.mood = 'fight';
      a.timer = Math.max(a.timer, .5);
    }
  }

  const law = createLaw({
    env, fx, actors, sight, remove,
    hurtPlayer,
    busted: () => collapse('bust'),
    hostile: () => combat.hostile,
    spawnDeputy(x, z, stars) {
      let px = x, pz = z;
      for (let k = 1; k < 10 && env.blocked(px, pz, .4); k++) px = x + Math.cos(k * 2.4) * k * .4, pz = z + Math.sin(k * 2.4) * k * .4;
      if (env.blocked(px, pz, .4)) return null;
      const hp = 70 + stars * 9;
      const a = spawn('law', 'Deputy', px, pz, LOOKS.deputy[stars > 3 ? 1 : 0], {hp, maxHp: hp, mood: 'hunt'});
      equip(a, stars >= 5 ? 'smg' : 'pistol');
      return a;
    },
  });
  const combat = createCombat({env, fx, actors, law, state: () => state, onHit, noise, hurtPlayer, vehicles: setup.vehicles});
  const brain: Brain = {env, fx, law, actors, sight, hurt: hurtPlayer, hostile: () => combat.hostile};
  const bandana = makeBandana();
  const gangs = createGangs({
    ...brain,
    recruit(side, x, z, weapon) {
      const look = LOOKS[side][actors.length % 2];
      const a = spawn(side, side === 'raider' ? 'Raider' : 'Rustler', x, z, look, {hp: 70, maxHp: 70, mood: 'guard'});
      a.g.add(bandana.clone(true));
      equip(a, weapon);
      return a;
    },
    remove,
    update: env.update,
    campCleared(name, guards) {
      state.stats.raids++;
      const coins = 60 + guards * 20;
      state.ammo.pistol = Math.min(999, state.ammo.pistol + 18);
      const life = env.life();
      env.update({...life, coins: life.coins + coins});
      env.sound('journal');
      env.sound('cash');
      env.banner({title: 'CAMP CLEARED', note: `${name} · +${coins} coins and ammo`, tone: 'good'});
    },
    raidStarted() {
      env.notice('Rustlers are raiding your Willowbend beds!');
      env.radio('raid');
      env.sound('wanted', .6);
    },
    raidOver(defended, trampled) {
      if (!defended) {
        env.notice(trampled ? 'The rustlers got away with your harvest' : 'The rustlers fled');
        return;
      }
      const life = env.life();
      env.update({...life, coins: life.coins + 40});
      env.sound('cash');
      env.banner({title: 'FARM DEFENDED', note: '+40 coins', tone: 'good'});
      complete('scarecrow');
    },
  });
  const ranch = createRanch(env, fx, setup.beds, setup.chickens);

  function complete(job: JobId) {
    if (state.jobs.includes(job)) return;
    state.jobs = [...state.jobs, job];
    const {title, reward} = JOBS[job], life = env.life();
    env.update({...life, coins: life.coins + reward});
    env.sound('journal');
    env.banner({title: 'JOB DONE', note: `${title} · +${reward} coins`, tone: 'good'});
  }

  function getUp(a: Actor) {
    a.g.rotation.set(0, a.g.rotation.y, 0);
    a.g.position.y = env.height(a.g.position.x, a.g.position.z);
    a.halo?.removeFromParent();
    a.halo = undefined;
    if (a.side === 'law') {
      fx.puff(head.copy(a.g.position).setY(a.g.position.y + .5), '#d9d4c4', .9, .5, .7, .5);
      remove(a);
      return;
    }
    a.hp = a.maxHp;
    a.mood = 'flee';
    a.timer = 4;
  }

  function updateHoldup(dt: number) {
    const h = holdup;
    if (!h) return;
    const p = env.player(), gap = Math.hypot(env.hero.x - h.at.x, env.hero.z - h.at.z);
    const quit = gap > h.radius + .8 || p.ride ? 'You walked away with nothing'
      : h.kind !== 'safe' && state.weapon === 'fists' ? 'Hard to rob anyone empty-handed'
      : h.actor && (h.actor.mood === 'down' || h.actor.mood === 'fight') ? '' : null;
    if (quit !== null) {
      holdup = null;
      if (quit) env.notice(quit);
      if (h.actor?.mood === 'cower') scare(h.actor, 'flee', 4);
      return;
    }
    h.t += dt;
    if (h.actor) {
      h.actor.mood = 'cower';
      h.actor.timer = 3;
      if (h.betray && h.t > h.need * .45) {
        const a = h.actor;
        holdup = null;
        a.mood = 'fight';
        a.timer = 0;
        a.hp = a.maxHp;
        equip(a, 'shotgun');
        fx.text(head.copy(a.g.position).setY(a.g.position.y + 2.3), 'NOT TODAY!', '#ff8a70');
        env.notice(`${a.name} pulled a shotgun!`);
        return;
      }
    }
    if (h.t < h.need) return;
    holdup = null;
    const coins = range(h.pay);
    loot(env.hero, coins);
    env.sound('cash');
    if (h.kind === 'safe') {
      safePending = true;
      readyAt.set(h.key, clock + 300);
      env.banner({title: 'STRONGROOM CRACKED', note: `+${coins} coins. Now get away clean.`, tone: 'good'});
    } else {
      readyAt.set(h.key, clock + (h.kind === 'mug' ? 90 : 150));
      env.notice(h.kind === 'mug' ? `Mugged · +${coins} coins` : `${h.label.replace(/^Holding up /, '')} paid out · +${coins} coins`);
      if (h.actor) scare(h.actor, 'flee', h.kind === 'mug' ? 6 : 5);
    }
  }

  function begin(h: Holdup) {
    holdup = h;
    combat.press(false);
    if (h.actor) scare(h.actor, 'cower', h.need + 1);
    const crime = h.kind === 'safe' ? 'heist' : h.kind === 'mug' ? 'assault' : 'robbery';
    law.crime(crime, h.at.x, h.at.z, h.actor);
    if (h.actor) env.face(Math.atan2(h.actor.g.position.x - env.hero.x, h.actor.g.position.z - env.hero.z));
    else if (h.kind === 'till') env.face(Math.PI);
    env.sound('reload', .5);
  }

  const close = (p: Spot, r: number) => Math.hypot(env.hero.x - p.x, env.hero.z - p.z) < r;

  /** Things only the action systems offer. `mode` says how the player is travelling. */
  function context(mode: 'foot' | 'car' | 'horse'): Action | null {
    if (knocked > 0) return null;
    if (law.wanted.stars && !law.seen && close(GARAGE, 5)) {
      return {label: `Respray and change · ${RESPRAY} coins`, run: () => {
        const life = env.life();
        if (life.coins < RESPRAY) return env.notice(`You need ${RESPRAY} coins to lie low`);
        env.update({...life, coins: life.coins - RESPRAY});
        law.clear();
        env.sound('plant');
        env.banner({title: 'CLEAN SLATE', note: 'New paint, new hat. The deputies are baffled.', tone: 'good'});
      }};
    }
    if (mode !== 'foot') return null;
    if (holdup) return {label: `${holdup.label} · ${Math.round(holdup.t / holdup.need * 100)}%`, run: () => {}};
    const armed = state.weapon !== 'fists';
    if (close(SAFE, 2) && ready('safe')) {
      return {label: 'Crack the strongroom', run: () => begin({kind: 'safe', key: 'safe', label: 'Cracking the strongroom', t: 0, need: 6, at: SAFE, radius: 2, pay: [350, 450]})};
    }
    for (const {a, shop} of clerks) {
      if (a.mood !== 'calm' || !close(shop, 2.9)) continue;
      const key = `shop-${shop.id}`;
      if (!ready(key)) return {label: `${shop.clerk} has closed up`, run: () => env.notice(`${shop.name} reopens in a couple of minutes`)};
      if (armed) return {label: `Stick up ${shop.clerk}`, run: () => begin({
        kind: 'clerk', key, label: `Holding up ${shop.clerk}`, t: 0, need: 3.2, at: {x: env.hero.x, z: env.hero.z}, radius: 1.6,
        pay: shop.id === 'arms' ? [90, 160] : [40, 85], actor: a, shop: shop.id, betray: shop.id === 'arms' && Math.random() < .35,
      })};
      return {label: `Shop with ${shop.clerk}`, run: () => env.openShop(shop.id)};
    }
    if (armed && WEAPONS[state.weapon].gun) {
      const i = TILLS.findIndex(t => close(t, 2));
      if (i >= 0 && ready(`till-${i}`)) {
        const till = TILLS[i];
        return {label: `Stick up ${till.name}`, run: () => begin({kind: 'till', key: `till-${i}`, label: `Holding up ${till.name}`, t: 0, need: 3.4, at: till, radius: 2, pay: [35, 90]})};
      }
    }
    if (armed) {
      const mark = actors.find(a => a.side === 'civilian' && !a.name && (a.mood === 'calm' || a.mood === 'cower' || a.mood === 'leave') && close(a.g.position, 2.4) && ready(`mug-${a.id}`));
      if (mark) return {label: 'Mug this passer-by', run: () => begin({kind: 'mug', key: `mug-${mark.id}`, label: 'Mugging', t: 0, need: 1.3, at: {x: env.hero.x, z: env.hero.z}, radius: 1.4, pay: [8, 28], actor: mark})};
    }
    return null;
  }

  function update(dt: number, time: number, frozen: boolean) {
    if (frozen) {
      env.siren(0);
      env.chopper(0);
      return;
    }
    clock += dt;
    spooked = Math.max(0, spooked - dt);
    if (knocked > 0 && (knocked -= dt) <= 0) recover();
    calmFor += dt;
    if (calmFor > 7 && state.hp < 60 && knocked <= 0) state.hp = Math.min(60, state.hp + dt * 3);
    combat.update(dt, knocked > 0);
    law.update(dt);
    gangs.update(dt, time);
    for (const a of [...actors]) {
      a.cooldown = Math.max(0, a.cooldown - dt);
      a.swing = Math.max(0, a.swing - dt);
      a.struck += dt;
      shove(env, a, dt);
      if (a.mood === 'down') {
        a.timer -= dt;
        tumble(env, a, dt);
        if (a.halo) {
          const h = a.g.rotation.y;
          a.halo.position.set(a.g.position.x - Math.sin(h) * 1.6, a.g.position.y + .55, a.g.position.z - Math.cos(h) * 1.6);
          a.halo.rotation.y = time * 5;
        }
        if (a.timer <= 0) getUp(a);
        continue;
      }
      if (a.side === 'civilian' && a.mood !== 'calm' || a.side === 'clerk') {
        if (a.mood === 'fight') {
          outlaw(brain, a, dt, time);
          if ((a.mood as string) === 'guard') {
            a.mood = 'leave';
            a.timer = 0;
            equip(a, 'fists');
          }
        } else bystander(brain, a, dt, time);
      }
    }
    for (const c of clerks) c.tag.visible = c.a.mood === 'calm';
    const target = combat.target;
    if (aimHeld && target && target.side === 'civilian' && WEAPONS[state.weapon].gun && target.g.position.distanceTo(env.hero) < 11) scare(target, 'cower', 2);
    updateHoldup(dt);
    const stars = law.wanted.stars;
    if (knocked <= 0) {
      if (stars) peak = Math.max(peak, stars);
      else if (prevStars) {
        if (peak >= 3) complete('badge');
        if (safePending) complete('harbor');
        safePending = false;
        peak = 0;
      }
      prevStars = stars;
    }
    if (state.stats.raids >= 3) complete('roundup');
    ranch.update(dt, time, env.life(), state, () => {
      state.produce.egg++;
      env.sound('plant', .6);
    });
    fx.update(dt);
  }

  function bedStatus(i: number) {
    return plotStatus(env.life(), state, i, Date.now());
  }

  function hud(): MayhemHud {
    const w = WEAPONS[state.weapon], life = env.life(), p = env.player();
    const bed = !p.ride ? farmPlots.findIndex(q => Math.hypot(env.hero.x - q.x, env.hero.z - q.z) < 1.62) : -1;
    const near = bed >= 0 ? bedStatus(bed) : null;
    const dots: MayhemHud['dots'] = [];
    for (const s of SHOPS) dots.push({x: s.x, z: s.z, kind: 'shop'});
    for (const c of gangs.camps()) if (!c.cleared) dots.push({x: c.x, z: c.z, kind: 'camp'});
    for (const a of actors) {
      if (a.mood === 'down') continue;
      if (a.side === 'law') dots.push({x: a.g.position.x, z: a.g.position.z, kind: 'law'});
      if (a.side === 'raider') dots.push({x: a.g.position.x, z: a.g.position.z, kind: 'raider'});
    }
    for (const c of law.targets()) if (c.live) dots.push({x: c.at.x, z: c.at.z, kind: 'law'});
    return {
      hp: Math.ceil(state.hp), armor: Math.ceil(state.armor), weapon: state.weapon, weaponName: w.name, gun: !!w.gun,
      clip: w.clip ? state.clip[state.weapon] ?? 0 : null, reserve: w.ammo ? combat.reserve() : null, reloading: combat.reloading,
      stars: law.wanted.stars, seen: law.seen, arrest: law.arrest, knocked: knocked > 0, raid: gangs.raiding,
      holdup: holdup ? {label: holdup.label, progress: holdup.t / holdup.need} : null,
      bed: near && near.state === 'empty' ? {crop: near.crop, count: seedCount(life, state, near.crop)} : null,
      food: life.carrots + state.produce.potato + state.produce.corn + state.produce.pumpkin + state.produce.egg,
      dots, jobs: state.jobs, stats: {...state.stats}, weapons: [...state.weapons],
      seeds: {carrot: life.seeds, ...state.seeds}, produce: {carrot: life.carrots, ...state.produce},
    };
  }

  function select(id: WeaponId) {
    if (!state.weapons.includes(id) || id === state.weapon) return;
    if (rideMode && !(WEAPONS[id].gun && WEAPONS[id].oneHand)) return env.notice('Only pistols and SMGs while riding');
    state.weapon = id;
    combat.holster();
    env.sound('click', .5);
  }

  return {
    get state() {
      return state;
    },
    update,
    hud,
    context,
    /** The villager model, once it has loaded, so clerks and outlaws can wear it. */
    setTemplate(o: T.Object3D) {
      template = o;
      for (const {a, shop, tag} of clerks) {
        const made = dress(o, LOOKS[shop.id][0], env.rig);
        a.g.clear();
        a.g.add(made.model, tag);
        a.joints.splice(0, a.joints.length, ...made.joints);
      }
    },
    /** True while the action systems are moving someone the scene would otherwise drive. */
    busy(g: T.Object3D) {
      const a = byGroup.get(g);
      return !!a && a.mood !== 'calm';
    },
    spooked(at: Spot) {
      return spooked > 0 && Math.hypot(at.x - spookAt.x, at.z - spookAt.z) < 34;
    },
    riding(on: boolean) {
      if (on && !rideMode) {
        rideMode = true;
        const w = WEAPONS[state.weapon];
        if (!(w.gun && w.oneHand)) state.weapon = state.weapons.includes('smg') && (state.clip.smg || state.ammo.smg) ? 'smg' : 'pistol';
      } else if (!on) rideMode = false;
    },
    press(on: boolean) {
      if (on && (knocked > 0 || holdup)) return;
      combat.press(on);
    },
    aim(on: boolean) {
      aimHeld = on;
      combat.aimAt(on);
    },
    select,
    cycle(step: number) {
      const list = WEAPON_ORDER.filter(w => state.weapons.includes(w) && (!rideMode || WEAPONS[w].gun && WEAPONS[w].oneHand));
      const i = list.indexOf(state.weapon);
      select(list[(i + step + list.length) % list.length]);
    },
    reload: () => combat.reload(),
    pose(limbs: Joints, dt: number) {
      combat.pose(limbs, dt);
      if (knocked > 0 && fate === 'bust' && limbs.length > 3) {
        for (const i of [1, 3]) {
          limbs[i][0].rotation.x = -2.85;
          limbs[i][0].rotation.z = i === 1 ? -.3 : .3;
        }
      }
    },
    heading: () => knocked > 0 ? null : combat.heading(),
    /** Stars currently on the player, which also blocks fast travel. */
    get wanted() {
      return law.wanted.stars;
    },
    carjacked() {
      law.crime('carjack', env.hero.x, env.hero.z);
    },
    get aiming() {
      return combat.aiming && knocked <= 0;
    },
    get frozen() {
      return knocked > 0;
    },
    /** 0 standing … 1 flat on the ground after a knockout. */
    get fallen() {
      return knocked > 0 && fate === 'ko' ? Math.min(1, (KO - knocked) / .35) : 0;
    },
    reticle(camera: T.Camera, width: number, height: number) {
      if (!WEAPONS[state.weapon].gun || knocked > 0) return null;
      head.copy(combat.reticle).project(camera);
      if (head.z > 1) return null;
      return {x: (head.x + 1) / 2 * width, y: (1 - head.y) / 2 * height, locked: combat.locked};
    },
    jitter: (camera: T.Camera, time: number) => fx.jitter(camera, time),
    plotLabel(i: number) {
      const s = bedStatus(i), crop = CROPS[s.crop];
      if (s.state === 'empty') return seedCount(env.life(), state, s.crop) ? `Plant ${crop.name.toLowerCase()}` : 'Out of seeds';
      if (s.state === 'thirsty') return `Water the ${crop.many}`;
      if (s.state === 'growing') return `Growing · ${Math.ceil(s.left / 1000)}s`;
      return `Harvest ${crop.many}`;
    },
    tend(i: number) {
      const before = env.life(), r = tendPlot(before, state, i, Date.now()), crop = CROPS[r.crop], bed = farmPlots[i];
      state = r.mayhem;
      if (r.life !== before) env.update(r.life);
      head.set(bed.x, env.height(bed.x, bed.z) + 1.2, bed.z);
      if (r.event === 'planted') {
        env.sound('plant');
        env.notice(`Planted ${crop.name.toLowerCase()} · water it to grow faster`);
      } else if (r.event === 'watered') {
        env.sound('splash');
        fx.burst(head, '#8fd3f4', 18, 2.4, .05);
        env.notice(`Watered · ready in ${Math.ceil(bedStatus(i).left / 1000)}s`);
      } else if (r.event === 'harvested') {
        env.sound('harvest');
        fx.text(head, `+${crop.yield} ${crop.yield > 1 ? crop.many : crop.name.toLowerCase()}`, '#c9f59a', .9);
        env.notice(`Harvested ${crop.yield} ${crop.yield > 1 ? crop.many : crop.name.toLowerCase()} · seed saved`);
      } else if (r.event === 'noseed') env.notice('No seeds. Posy sells them, or ask Mara');
      else env.notice(`Give the ${crop.many} a little more time`);
    },
    cycleSeed() {
      const life = env.life(), from = CROP_ORDER.indexOf(state.seed);
      const next = [1, 2, 3, 4].map(k => CROP_ORDER[(from + k) % CROP_ORDER.length]).find(c => seedCount(life, state, c));
      if (!next) return env.notice('No seeds. Posy sells them');
      state.seed = next;
      env.notice(`Seed: ${CROPS[next].name} ×${seedCount(life, state, next)}`);
    },
    /** Eat whatever wastes least. */
    eat() {
      const life = env.life(), missing = 100 - state.hp;
      if (missing < 1) return env.notice('You’re not hungry');
      const pantry = [
        {name: 'carrot', heal: CROPS.carrot.heal, have: life.carrots, take: () => env.update({...life, carrots: life.carrots - 1})},
        ...(['potato', 'corn', 'pumpkin'] as const).map(c => ({name: CROPS[c].name.toLowerCase(), heal: CROPS[c].heal, have: state.produce[c], take: () => void state.produce[c]--})),
        {name: 'egg', heal: EGG.heal, have: state.produce.egg, take: () => void state.produce.egg--},
      ].filter(f => f.have > 0).sort((a, b) => a.heal - b.heal);
      const food = pantry.find(f => f.heal >= missing) ?? pantry[pantry.length - 1];
      if (!food) return env.notice('Nothing to eat. Harvest a crop or buy a picnic from Posy');
      food.take();
      state.hp = Math.min(100, state.hp + food.heal);
      env.sound('eat', .7);
      fx.text(head.copy(env.hero).setY(env.hero.y + 2), `+${Math.round(Math.min(food.heal, missing))} health`, '#a6f0a0', .9);
      env.notice(`Ate ${food.name === 'egg' ? 'an egg' : `a ${food.name}`}`);
    },
    sellable() {
      const p = state.produce;
      return env.life().carrots + p.potato + p.corn + p.pumpkin + p.egg > 0;
    },
    sell() {
      const r = sellAll(env.life(), state);
      if (!r) return 0;
      env.update(r.life);
      state = r.mayhem;
      env.sound('cash');
      fx.text(head.copy(env.hero).setY(env.hero.y + 2), `+${r.gold} coins`, '#ffd75e');
      return r.gold;
    },
    buy(id: string) {
      const g = GOODS.find(x => x.id === id);
      if (!g) return 'Sold out';
      const life = env.life();
      if (g.weapon && state.weapons.includes(g.weapon)) return 'That one is already yours';
      if (g.armor && state.armor >= 100) return 'Your armor is already full';
      if (g.heal && state.hp >= 100) return 'You’re feeling fine already';
      if (life.coins < g.price) return `You need ${g.price - life.coins} more coins`;
      let next = {...life, coins: life.coins - g.price};
      if (g.weapon) {
        state.weapons = WEAPON_ORDER.filter(w => w === g.weapon || state.weapons.includes(w));
        state.weapon = g.weapon;
        if (g.weapon === 'smg') state.clip.smg = 30, state.ammo.smg += 30;
        if (g.weapon === 'shotgun') state.clip.shotgun = 6, state.ammo.shells += 6;
        if (g.weapon === 'spud') state.clip.spud = 0;
      }
      if (g.ammo) state.ammo[g.ammo[0]] = Math.min(999, state.ammo[g.ammo[0]] + g.ammo[1]);
      if (g.seed) {
        const [crop, n] = g.seed;
        if (crop === 'carrot') next = {...next, seeds: next.seeds + n};
        else state.seeds[crop] += n;
      }
      if (g.armor) state.armor = 100;
      if (g.heal) state.hp = 100;
      env.update(next);
      env.sound('cash');
      return g.weapon === 'spud' ? 'Yours. Load it with potatoes (R)' : 'Sold!';
    },
    dispose() {
      law.dispose();
      combat.dispose();
      ranch.dispose();
      fx.dispose();
      forgetLooks();
      forgetPaint();
      forgetMark();
    },
  };
}

export type MayhemSystem = ReturnType<typeof createMayhem>;
