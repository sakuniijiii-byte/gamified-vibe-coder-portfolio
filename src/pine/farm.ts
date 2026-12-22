/** Planting, watering and harvesting. Plot timestamps stay in Life so old saves keep working. */
import type {Life} from '../worldLife';
import {CROPS, CROP_ORDER, type CropId} from './arsenal';
import type {Mayhem} from './save';

export const seedCount = (life: Life, m: Mayhem, crop: CropId) => crop === 'carrot' ? life.seeds : m.seeds[crop];

/** The selected seed if you have any, otherwise the next kind you do have. */
export function chooseSeed(life: Life, m: Mayhem): CropId {
  if (seedCount(life, m, m.seed)) return m.seed;
  return CROP_ORDER.find(c => seedCount(life, m, c)) ?? m.seed;
}

export function plotStatus(life: Life, m: Mayhem, i: number, now: number) {
  const planted = life.plots[i];
  if (!planted) return {crop: chooseSeed(life, m), state: 'empty' as const, growth: 0, left: 0};
  const crop = m.crops[i], left = Math.max(0, CROPS[crop].grow - (now - planted));
  const growth = 1 - left / CROPS[crop].grow;
  return {crop, state: left ? (m.watered[i] ? 'growing' as const : 'thirsty' as const) : 'ready' as const, growth, left};
}

export type Tended = {life: Life; mayhem: Mayhem; event: 'planted' | 'watered' | 'harvested' | 'wait' | 'noseed'; crop: CropId};

const set = <T,>(list: T[], i: number, value: T) => list.map((v, j) => j === i ? value : v);

export function tendPlot(life: Life, m: Mayhem, i: number, now: number): Tended {
  const {state, crop, left} = plotStatus(life, m, i, now);
  if (state === 'empty') {
    if (!seedCount(life, m, crop)) return {life, mayhem: m, event: 'noseed', crop};
    const mayhem = {...m, crops: set(m.crops, i, crop), watered: set(m.watered, i, false), seed: crop};
    if (crop === 'carrot') return {life: {...life, seeds: life.seeds - 1, plots: set(life.plots, i, now)}, mayhem, event: 'planted', crop};
    return {life: {...life, plots: set(life.plots, i, now)}, mayhem: {...mayhem, seeds: {...m.seeds, [crop]: m.seeds[crop] - 1}}, event: 'planted', crop};
  }
  if (state === 'thirsty') {
    // Water halves the wait that is left.
    return {life: {...life, plots: set(life.plots, i, life.plots[i] - Math.floor(left / 2))}, mayhem: {...m, watered: set(m.watered, i, true)}, event: 'watered', crop};
  }
  if (state !== 'ready') return {life, mayhem: m, event: 'wait', crop};
  const plots = set(life.plots, i, 0), count = CROPS[crop].yield;
  // Each harvest saves a seed, so the beds can never run dry for good.
  if (crop === 'carrot') return {life: {...life, plots, carrots: life.carrots + count, seeds: life.seeds + 1}, mayhem: m, event: 'harvested', crop};
  return {
    life: {...life, plots},
    mayhem: {...m, produce: {...m.produce, [crop]: m.produce[crop] + count}, seeds: {...m.seeds, [crop]: m.seeds[crop] + 1}},
    event: 'harvested', crop,
  };
}

/** Everything Ivo will buy, and what it's worth. */
export function sellAll(life: Life, m: Mayhem) {
  const gold = life.carrots * CROPS.carrot.sell + m.produce.potato * CROPS.potato.sell + m.produce.corn * CROPS.corn.sell
    + m.produce.pumpkin * CROPS.pumpkin.sell + m.produce.egg * 4;
  if (!gold) return null;
  return {
    gold,
    life: {...life, carrots: 0, coins: life.coins + gold, delivered: life.delivered + life.carrots},
    mayhem: {...m, produce: {potato: 0, corn: 0, pumpkin: 0, egg: 0}},
  };
}
