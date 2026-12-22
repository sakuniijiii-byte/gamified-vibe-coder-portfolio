/** Data for Pinefall's fights, crime and farming: weapons, crops, shops and places. */
export type WeaponId = 'fists' | 'bat' | 'pitchfork' | 'pistol' | 'smg' | 'shotgun' | 'spud';
export type AmmoId = 'pistol' | 'smg' | 'shells';
export type CropId = 'carrot' | 'potato' | 'corn' | 'pumpkin';

export type Weapon = {
  name: string; gun?: boolean; damage: number; range: number; every: number; knock: number;
  auto?: boolean; clip?: number; ammo?: AmmoId | 'potato'; reload?: number; spread?: number;
  pellets?: number; oneHand?: boolean;
};

export const WEAPON_ORDER: WeaponId[] = ['fists', 'bat', 'pitchfork', 'pistol', 'smg', 'shotgun', 'spud'];

export const WEAPONS: Record<WeaponId, Weapon> = {
  fists: {name: 'Fists', damage: 16, range: 1.75, every: .32, knock: 2.4},
  bat: {name: 'Bat', damage: 34, range: 2.25, every: .55, knock: 6},
  pitchfork: {name: 'Pitchfork', damage: 42, range: 2.6, every: .7, knock: 5},
  pistol: {name: 'Pistol', gun: true, damage: 34, range: 60, every: .26, knock: 2.2, clip: 12, ammo: 'pistol', reload: 1.1, spread: .012, oneHand: true},
  smg: {name: 'SMG', gun: true, damage: 15, range: 46, every: .085, knock: 1.1, auto: true, clip: 30, ammo: 'smg', reload: 1.5, spread: .034, oneHand: true},
  shotgun: {name: 'Shotgun', gun: true, damage: 13, range: 26, every: .85, knock: 7, clip: 6, ammo: 'shells', reload: 1.7, spread: .075, pellets: 8},
  spud: {name: 'Spud Launcher', gun: true, damage: 60, range: 42, every: .9, knock: 11, clip: 4, ammo: 'potato', reload: 1.3, spread: .008},
};

export const CROPS: Record<CropId, {name: string; many: string; grow: number; yield: number; sell: number; heal: number}> = {
  carrot: {name: 'Carrot', many: 'carrots', grow: 16_000, yield: 2, sell: 5, heal: 10},
  potato: {name: 'Potato', many: 'potatoes', grow: 22_000, yield: 3, sell: 6, heal: 8},
  corn: {name: 'Corn', many: 'corn', grow: 30_000, yield: 2, sell: 12, heal: 18},
  pumpkin: {name: 'Pumpkin', many: 'pumpkins', grow: 46_000, yield: 1, sell: 34, heal: 36},
};
export const CROP_ORDER: CropId[] = ['carrot', 'potato', 'corn', 'pumpkin'];
export const EGG = {sell: 4, heal: 14};

export type ShopId = 'arms' | 'seeds';
export type Good = {
  id: string; shop: ShopId; title: string; note: string; price: number;
  weapon?: WeaponId; ammo?: [AmmoId, number]; seed?: [CropId, number]; armor?: boolean; heal?: boolean;
};

export const GOODS: Good[] = [
  {id: 'pistol-ammo', shop: 'arms', title: 'Pistol rounds ×24', note: 'For the sidearm', price: 15, ammo: ['pistol', 24]},
  {id: 'smg', shop: 'arms', title: 'SMG', note: 'Full auto · comes with 60 rounds', price: 220, weapon: 'smg'},
  {id: 'smg-ammo', shop: 'arms', title: 'SMG rounds ×60', note: 'Two fresh magazines', price: 25, ammo: ['smg', 60]},
  {id: 'shotgun', shop: 'arms', title: 'Shotgun', note: 'Short range, big knockback · 12 shells', price: 180, weapon: 'shotgun'},
  {id: 'shells', shop: 'arms', title: 'Shells ×12', note: 'For the shotgun', price: 20, ammo: ['shells', 12]},
  {id: 'spud', shop: 'arms', title: 'Spud launcher', note: 'Fires potatoes you grow', price: 90, weapon: 'spud'},
  {id: 'armor', shop: 'arms', title: 'Body armor', note: 'Soaks most of the damage', price: 100, armor: true},
  {id: 'medkit', shop: 'arms', title: 'First aid kit', note: 'Back to full health', price: 30, heal: true},
  {id: 'carrot-seeds', shop: 'seeds', title: 'Carrot seeds ×4', note: 'Quick · sells for 5 each', price: 8, seed: ['carrot', 4]},
  {id: 'potato-seeds', shop: 'seeds', title: 'Seed potatoes ×4', note: 'Food for Ivo, or spud ammo', price: 12, seed: ['potato', 4]},
  {id: 'corn-seeds', shop: 'seeds', title: 'Corn seeds ×4', note: 'Sells for 12 each', price: 18, seed: ['corn', 4]},
  {id: 'pumpkin-seeds', shop: 'seeds', title: 'Pumpkin seeds ×4', note: 'Slow · sells for 34 each', price: 30, seed: ['pumpkin', 4]},
  {id: 'pitchfork', shop: 'seeds', title: 'Pitchfork', note: 'For hay. And rustlers.', price: 25, weapon: 'pitchfork'},
  {id: 'lunch', shop: 'seeds', title: 'Picnic lunch', note: 'Back to full health', price: 15, heal: true},
];

export const CAMPS = [
  {name: 'Rustler Hollow', x: 42, z: -96, guns: 2},
  {name: 'Coyote Gulch', x: -205, z: -118, guns: 3},
  {name: 'Tidewater Scrapyard', x: 150, z: 190, guns: 3},
] as const;

export const SHOPS = [
  {id: 'arms' as const, clerk: 'Hank', name: 'Iron Feather Arms', x: 161, z: -134.7, heading: 0, counter: -133.6},
  {id: 'seeds' as const, clerk: 'Posy', name: 'Willowbend Seed Stall', x: -158, z: 137.2, heading: Math.PI, counter: 136},
];
/** Storefront doors in Northbridge, just outside each shop window. */
export const TILLS = [
  {name: 'Juniper Supply', x: 157, z: -139.1},
  {name: 'Pinefall Garage', x: 151, z: -105.1},
  {name: 'Juniper Supply', x: 189, z: -107.1},
  {name: 'Northbridge Exchange', x: 163, z: -156.6},
  {name: 'Juniper Supply', x: 215, z: -114.6},
  {name: 'Pinefall Garage', x: 164, z: -109.1},
];
export const RESPRAY = 80;
/** The harbour strongroom, inside the lodge nearest the shore road. */
export const SAFE = {x: 226.6, z: 215.6};
export const CRUISER_SPOT = {x: 15.5, z: 15, heading: -.5};
export const GARAGE = {x: -171, z: 157};
export const BARRELS: [number, number][] = [
  [46.5, -93], [38, -101], [-200.5, -114], [-210, -121.5], [155, 187.5], [146, 194], [228, 229], [203, -96],
];

export const JOBS = {
  roundup: {title: 'Rustler roundup', note: 'Clear out three rustler camps.', reward: 150},
  scarecrow: {title: 'Living scarecrow', note: 'Knock out every raider before they flatten your beds.', reward: 80},
  badge: {title: 'Most wanted', note: 'Earn three stars, then shake the law.', reward: 120},
  harbor: {title: 'The Glasswater job', note: 'Crack the strongroom at Glasswater Harbor and get away clean.', reward: 250},
} as const;
