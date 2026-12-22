/** The action-side save: loadout, health, crops and finished jobs. Coins and carrots stay in Life. */
import {CROP_ORDER, WEAPONS, WEAPON_ORDER, type AmmoId, type CropId, type WeaponId} from './arsenal';

export const JOB_IDS = ['roundup', 'scarecrow', 'badge', 'harbor'] as const;
export type JobId = typeof JOB_IDS[number];

export type Mayhem = {
  weapons: WeaponId[];
  weapon: WeaponId;
  ammo: Record<AmmoId, number>;
  clip: Partial<Record<WeaponId, number>>;
  hp: number;
  armor: number;
  /** Carrot seeds live in Life.seeds; these are the other three. */
  seeds: Record<Exclude<CropId, 'carrot'>, number>;
  produce: Record<Exclude<CropId, 'carrot'> | 'egg', number>;
  crops: CropId[];
  watered: boolean[];
  seed: CropId;
  jobs: JobId[];
  stats: {knockouts: number; busted: number; raids: number};
};

export const blankMayhem = (): Mayhem => ({
  weapons: ['fists', 'bat', 'pistol'],
  weapon: 'fists',
  ammo: {pistol: 36, smg: 0, shells: 0},
  clip: {pistol: 12},
  hp: 100,
  armor: 0,
  seeds: {potato: 4, corn: 2, pumpkin: 0},
  produce: {potato: 0, corn: 0, pumpkin: 0, egg: 0},
  crops: Array(8).fill('carrot'),
  watered: Array(8).fill(false),
  seed: 'carrot',
  jobs: [],
  stats: {knockouts: 0, busted: 0, raids: 0},
});

export function decodeMayhem(input: unknown): Mayhem {
  const base = blankMayhem();
  if (!input || typeof input !== 'object') return base;
  const v = input as Partial<Mayhem>;
  const n = (x: unknown, fallback: number, max = 9999) =>
    typeof x === 'number' && Number.isFinite(x) ? Math.max(0, Math.min(max, Math.floor(x))) : fallback;
  const counts = <T extends Record<string, number>>(from: unknown, shape: T) =>
    Object.fromEntries(Object.entries(shape).map(([k, d]) => [k, n((from as Record<string, unknown> | undefined)?.[k], d)])) as T;
  const weapons = WEAPON_ORDER.filter(w => base.weapons.includes(w) || Array.isArray(v.weapons) && v.weapons.includes(w));
  const clip: Mayhem['clip'] = {};
  for (const w of weapons) {
    const size = WEAPONS[w].clip;
    if (size) clip[w] = Math.min(size, n(v.clip?.[w], base.clip[w] ?? 0));
  }
  return {
    weapons,
    weapon: v.weapon && weapons.includes(v.weapon) ? v.weapon : 'fists',
    ammo: counts(v.ammo, base.ammo),
    clip,
    hp: Math.max(1, n(v.hp, 100, 100)),
    armor: n(v.armor, 0, 100),
    seeds: counts(v.seeds, base.seeds),
    produce: counts(v.produce, base.produce),
    crops: base.crops.map((c, i) => CROP_ORDER.find(k => k === v.crops?.[i]) ?? c),
    watered: base.watered.map((_, i) => v.watered?.[i] === true),
    seed: CROP_ORDER.find(k => k === v.seed) ?? 'carrot',
    jobs: JOB_IDS.filter(j => Array.isArray(v.jobs) && v.jobs.includes(j)),
    stats: counts(v.stats, base.stats),
  };
}
