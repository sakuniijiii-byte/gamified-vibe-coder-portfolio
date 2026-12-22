/** How bystanders, clerks and outlaws react. Deputies live in law.ts. */
import * as T from 'three';
import type {Actor, Env} from './types';
import type {Fx} from './fx';
import type {Law} from './law';
import {animate, facing, gunshot, turn, walk, SWING} from './people';
import {textTexture} from './fx';

export type Brain = {
  env: Env;
  fx: Fx;
  law: Law;
  actors: Actor[];
  sight: (from: T.Vector3, to: T.Vector3) => boolean;
  hurt: (damage: number, x: number, z: number) => void;
  hostile: () => boolean;
};

let exclaim: T.SpriteMaterial | null = null;
/** A bouncing "!" over whoever is calling the sheriff. */
export function setMark(a: Actor, on: boolean) {
  if (!on) {
    a.mark?.removeFromParent();
    a.mark = undefined;
    return;
  }
  if (a.mark) return;
  exclaim ??= new T.SpriteMaterial({map: textTexture('!', '#ffd54a', 62), depthTest: false, transparent: true});
  const s = new T.Sprite(exclaim);
  s.scale.set(2.2, .55, 1);
  s.position.y = 2.25;
  s.renderOrder = 9;
  a.g.add(s);
  a.mark = s;
}
export const forgetMark = () => {
  exclaim = null;
};

export function scare(a: Actor, mood: 'flee' | 'cower', seconds: number) {
  if (a.mood === 'down' || a.mood === 'fight') return;
  setMark(a, false);
  a.report = 0;
  a.mood = mood;
  a.timer = seconds;
}

export function bystander(w: Brain, a: Actor, dt: number, time: number) {
  const {env} = w, hero = env.hero, at = a.g.position, dist = Math.hypot(hero.x - at.x, hero.z - at.z);
  a.moved = 0;
  if (a.mark) a.mark.position.y = 2.25 + Math.abs(Math.sin(time * 6)) * .14;
  if (a.mood === 'flee') {
    a.timer -= dt;
    walk(env, a, at.x * 2 - hero.x, at.z * 2 - hero.z, 4.9, dt);
    animate(a, 'walk', dt, time);
    if (a.timer <= 0) a.mood = 'leave', a.timer = 0;
  } else if (a.mood === 'cower') {
    turn(a, facing(a, hero.x, hero.z), dt, 10);
    animate(a, 'cower', dt, time);
    if ((a.timer -= dt) <= 0) scare(a, 'flee', dist < 14 ? 5 : 2);
  } else if (a.mood === 'report') {
    turn(a, facing(a, hero.x, hero.z), dt, 4);
    setMark(a, true);
    animate(a, 'phone', dt, time);
    if ((a.timer -= dt) <= 0) {
      w.law.informed(a);
      scare(a, 'flee', 6);
    }
  } else if (a.mood === 'leave') {
    // Head home once the coast is clear.
    a.timer += dt;
    const away = Math.hypot(a.home.x - at.x, a.home.z - at.z);
    if (away < .7) a.mood = 'calm';
    else if (a.timer > 25 && dist > 35) {
      at.set(a.home.x, env.height(a.home.x, a.home.z), a.home.z);
      a.mood = 'calm';
    } else {
      walk(env, a, a.home.x, a.home.z, 1.7, dt, .5);
      animate(a, 'walk', dt, time);
    }
  } else {
    // Clerks idle behind their counters and watch customers.
    if (dist < 7) turn(a, facing(a, hero.x, hero.z), dt, 5);
    animate(a, 'walk', dt, time);
  }
}

export function alert(actors: Actor[], from: Actor, range = 24) {
  for (const a of actors) {
    if (a.side !== from.side || a.mood === 'down' || a.mood === 'fight' || a.mood === 'leave') continue;
    if (a === from || a.g.position.distanceTo(from.g.position) < range) a.mood = 'fight', a.timer = 0;
  }
}

const eye = new T.Vector3(), target = new T.Vector3();

export function outlaw(w: Brain, a: Actor, dt: number, time: number) {
  const {env} = w, hero = env.hero, at = a.g.position;
  const dist = Math.hypot(hero.x - at.x, hero.z - at.z), strayed = Math.hypot(a.home.x - at.x, a.home.z - at.z);
  const sees = () => {
    eye.copy(at).y += 1.5;
    target.copy(hero).y += 1.1;
    return w.sight(eye, target);
  };
  a.moved = 0;
  if (a.mood === 'guard') {
    if (!a.target || Math.hypot(a.target.x - at.x, a.target.z - at.z) < .3) {
      if ((a.timer -= dt) <= 0) {
        a.timer = 1.5 + Math.random() * 3;
        a.target = {x: a.home.x + (Math.random() - .5) * 5, z: a.home.z + (Math.random() - .5) * 5};
      }
    } else walk(env, a, a.target.x, a.target.z, 1.1, dt);
    if ((dist < 13 || w.hostile() && dist < 34) && strayed < 30 && sees()) alert(w.actors, a);
    animate(a, 'walk', dt, time);
    return;
  }
  if (a.mood !== 'fight') return;
  a.timer += dt;
  if (dist > 55 || a.camp !== undefined && strayed > 48) {
    a.mood = 'guard';
    a.timer = 0;
    a.target = {...a.home};
    return;
  }
  const gun = a.weapon === 'pistol' || a.weapon === 'smg' || a.weapon === 'shotgun';
  if (gun) {
    const close = a.weapon === 'shotgun' ? 7 : 13;
    if (dist > close + 2) walk(env, a, hero.x, hero.z, 3.6, dt, close);
    else if (dist < close - 6) walk(env, a, at.x * 2 - hero.x, at.z * 2 - hero.z, 2.4, dt);
    else {
      // Keep shuffling sideways so they're harder to hit.
      const side = Math.sin(time * .9 + a.id * 2.1) > 0 ? 1 : -1;
      walk(env, a, at.x + (hero.z - at.z) / dist * side * 2, at.z - (hero.x - at.x) / dist * side * 2, 1.5, dt);
    }
    turn(a, facing(a, hero.x, hero.z), dt, 9);
    if (a.timer > .9 && a.cooldown <= 0 && dist < 34) gunshot(env, w.fx, a, dist, w.sight, w.hurt);
    animate(a, a.weapon === 'pistol' ? 'aim' : 'aim-two', dt, time);
  } else {
    if (dist > 1.45) walk(env, a, hero.x, hero.z, 4.3, dt, 1.35);
    turn(a, facing(a, hero.x, hero.z), dt, 10);
    if (dist < 1.9 && a.cooldown <= 0 && a.timer > .4) {
      a.swing = SWING;
      a.cooldown = 1.15 + Math.random() * .4;
      env.sound('thud', .7);
      w.hurt(a.weapon === 'fists' ? 7 : 11, at.x, at.z);
    }
    animate(a, dist < 3 ? 'guard' : 'walk', dt, time);
  }
}
