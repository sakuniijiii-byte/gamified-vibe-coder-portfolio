/** What the open-world scene lends to the action systems, and what they share with each other. */
import type * as T from 'three';
import type {Shape} from '../pinePhysics';
import type {Life} from '../worldLife';
import type {DispatchId} from '../pineDialogue';
import type {Sfx} from '../pineAudio';
import type {ShopId, WeaponId} from './arsenal';

export type Joints = [T.Group, number][];
export type Spot = {x: number; z: number};
export type Vehicle = {g: T.Group; driver: T.Group; spin: T.Group[]};
export type Banner = {title: string; note?: string; tone: 'bad' | 'good' | 'law'};

export type Player = {ride: boolean; mounted: boolean; speed: number; heading: number; yaw: number; pitch: number; indoors: boolean};

export type Env = {
  scene: T.Scene;
  camera: T.PerspectiveCamera;
  height: (x: number, z: number) => number;
  blocked: (x: number, z: number, r: number, y?: number) => boolean;
  nearby: (x: number, z: number) => Shape[];
  asset: (name: string, apply: (o: T.Object3D) => void) => void;
  rig: (o: T.Object3D) => Joints;
  hero: T.Vector3;
  car: T.Vector3;
  player: () => Player;
  face: (angle: number) => void;
  teleport: (x: number, z: number) => void;
  shoveCar: (dx: number, dz: number) => void;
  life: () => Life;
  update: (life: Life) => void;
  makeCruiser: () => Vehicle;
  sound: (kind: Sfx, volume?: number) => void;
  siren: (level: number) => void;
  chopper: (level: number) => void;
  notice: (text: string) => void;
  radio: (id: DispatchId) => void;
  banner: (banner: Banner) => void;
  openShop: (shop: ShopId) => void;
  hit: (kill: boolean) => void;
  hurt: (strength: number) => void;
  touch: boolean;
};

export type Side = 'civilian' | 'clerk' | 'law' | 'bandit' | 'raider';
export type Mood = 'calm' | 'guard' | 'flee' | 'cower' | 'report' | 'fight' | 'hunt' | 'leave' | 'trample' | 'down';

export type Actor = {
  id: number;
  side: Side;
  name: string;
  g: T.Group;
  joints: Joints;
  mood: Mood;
  timer: number;
  hp: number;
  maxHp: number;
  weapon: WeaponId;
  cooldown: number;
  swing: number;
  phase: number;
  moved: number;
  /** Knockback velocity, decays quickly. */
  vx: number;
  vz: number;
  home: Spot;
  target?: Spot;
  tough: boolean;
  veer: number;
  /** Heat this witness will report when the call goes through. */
  report: number;
  /** Seconds since the player last hurt this actor. */
  struck: number;
  held?: T.Object3D;
  mark?: T.Object3D;
  halo?: T.Object3D;
  camp?: number;
  plot?: number;
};
