/** Code-built props for the action systems: weapons, the helicopter, barrels, loot and crops. */
import * as T from 'three';
import type {CropId, WeaponId} from './arsenal';

const materials = new Map<string, T.MeshStandardMaterial>();
export function paint(color: string, roughness = .7, metalness = 0, glow = 0) {
  const key = `${color}|${roughness}|${metalness}|${glow}`;
  let m = materials.get(key);
  if (!m) materials.set(key, m = new T.MeshStandardMaterial({color, roughness, metalness, emissive: glow ? color : '#000000', emissiveIntensity: glow}));
  return m;
}
/** The scene disposes materials on unmount; start fresh next time. */
export const forgetPaint = () => materials.clear();

function mesh(parent: T.Object3D, geometry: T.BufferGeometry, material: T.Material, x = 0, y = 0, z = 0) {
  const q = new T.Mesh(geometry, material);
  q.position.set(x, y, z);
  q.castShadow = true;
  parent.add(q);
  return q;
}
const box = (p: T.Object3D, w: number, h: number, d: number, m: T.Material, x = 0, y = 0, z = 0) => mesh(p, new T.BoxGeometry(w, h, d), m, x, y, z);
const tube = (p: T.Object3D, r0: number, r1: number, length: number, m: T.Material, x = 0, y = 0, z = 0, sides = 10) => {
  const q = mesh(p, new T.CylinderGeometry(r0, r1, length, sides), m, x, y, z);
  q.rotation.x = Math.PI / 2;
  return q;
};

/** Grip at the origin, barrel along +z and up +y, matching the arm joint it hangs from. */
export function makeWeapon(id: WeaponId): T.Group | null {
  if (id === 'fists') return null;
  const g = new T.Group(), steel = paint('#33383d', .45, .55), dark = paint('#1f2124', .6, .3), wood = paint('#8a5a34', .85), pale = paint('#c9b083', .9);
  if (id === 'bat') {
    const bat = new T.Group();
    tube(bat, .056, .028, .82, wood, 0, 0, .34);
    tube(bat, .031, .031, .2, dark, 0, 0, .02);
    bat.rotation.x = -.95;
    g.add(bat);
  } else if (id === 'pitchfork') {
    const fork = new T.Group();
    tube(fork, .024, .024, 1.3, pale, 0, 0, .28);
    box(fork, .3, .035, .035, steel, 0, 0, .94);
    for (const x of [-.13, 0, .13]) box(fork, .024, .024, .3, steel, x, 0, 1.08);
    fork.rotation.x = -1.15;
    g.add(fork);
  } else if (id === 'pistol') {
    box(g, .058, .085, .28, steel, 0, .055, .09);
    box(g, .05, .14, .075, dark, 0, -.035, -.01).rotation.x = .22;
    box(g, .014, .03, .02, dark, 0, .11, .2);
  } else if (id === 'smg') {
    box(g, .075, .115, .34, steel, 0, .055, .08);
    tube(g, .022, .022, .17, dark, 0, .07, .32);
    box(g, .05, .15, .07, dark, 0, -.045, -.02).rotation.x = .2;
    box(g, .048, .22, .06, dark, 0, -.08, .14);
    box(g, .05, .06, .2, dark, 0, .045, -.17);
  } else if (id === 'shotgun') {
    tube(g, .028, .028, .62, steel, 0, .075, .36);
    tube(g, .033, .033, .28, wood, 0, .03, .3);
    box(g, .07, .11, .22, steel, 0, .045, .02);
    box(g, .058, .12, .3, wood, 0, -.005, -.23).rotation.x = -.18;
  } else {
    tube(g, .085, .085, .72, paint('#d9d4c4', .6), 0, .08, .3, 14);
    tube(g, .1, .1, .09, paint('#c8553d', .6), 0, .08, .65, 14);
    tube(g, .11, .11, .22, paint('#c8553d', .6), 0, .08, -.1, 14);
    box(g, .05, .14, .07, dark, 0, -.045, .02).rotation.x = .18;
  }
  return g;
}

export function makeSpud() {
  const g = new T.Group();
  mesh(g, new T.DodecahedronGeometry(.12, 0), paint('#b98b4e', .95)).scale.set(.85, .85, 1.3);
  return g;
}

export function makeHelicopter() {
  const group = new T.Group(), rotor = new T.Group(), tail = new T.Group();
  const navy = paint('#2b3c5e', .45, .2), white = paint('#e8e4d8', .55), glass = paint('#7fb4c9', .15, .4), dark = paint('#24282d', .6, .3);
  const body = mesh(group, new T.SphereGeometry(1, 18, 12), navy, 0, 1.2, .15);
  body.scale.set(.82, .86, 1.45);
  const nose = mesh(group, new T.SphereGeometry(.72, 16, 10, 0, Math.PI * 2, 0, Math.PI * .62), glass, 0, 1.3, .9);
  nose.rotation.x = Math.PI / 2;
  nose.scale.set(.96, 1.02, .9);
  box(group, 1.5, .2, 1.3, white, 0, 1.0, -.05);
  tube(group, .16, .3, 2.6, navy, 0, 1.45, -2.3);
  box(group, .09, .9, .42, white, 0, 1.75, -3.55);
  box(group, .95, .06, .3, navy, 0, 1.45, -3.2);
  for (const side of [-1, 1]) {
    tube(group, .06, .06, 2.4, dark, side * .72, .12, .1);
    for (const z of [-.4, .65]) box(group, .06, .62, .06, dark, side * .6, .42, z).rotation.z = side * .32;
  }
  box(group, .14, .32, .14, dark, 0, 2.12, .0);
  rotor.position.set(0, 2.3, 0);
  for (let i = 0; i < 2; i++) box(rotor, 6.2, .035, .24, dark).rotation.y = i * Math.PI / 2;
  tail.position.set(.16, 1.75, -3.6);
  for (let i = 0; i < 2; i++) box(tail, .03, 1.1, .11, dark).rotation.x = i * Math.PI / 2;
  group.add(rotor, tail);
  return {group, rotor, tail};
}

/** Roof bar with two lamps; returns their materials so they can flash. */
export function makeLightBar() {
  const g = new T.Group();
  box(g, 1.06, .07, .26, paint('#202328', .5, .4));
  const lamps = ['#ff3b30', '#2f7bff'].map((color, i) => {
    const m = new T.MeshStandardMaterial({color, emissive: color, emissiveIntensity: .15, roughness: .3});
    box(g, .4, .15, .22, m, i ? .29 : -.29, .1, 0);
    return m;
  });
  return {group: g, lamps};
}

export function makeBarrel() {
  const g = new T.Group();
  mesh(g, new T.CylinderGeometry(.42, .42, 1.05, 14), paint('#b8392c', .55, .25), 0, .53, 0);
  for (const y of [.2, .86]) mesh(g, new T.CylinderGeometry(.445, .445, .07, 14), paint('#5c2a22', .6, .3), 0, y, 0);
  mesh(g, new T.CylinderGeometry(.428, .428, .17, 14), paint('#e9b53c', .6), 0, .53, 0);
  return g;
}

export function makeSafe() {
  const g = new T.Group(), shell = paint('#39434b', .4, .65), brass = paint('#d4a94f', .35, .7);
  box(g, 1.0, 1.15, .8, shell, 0, .58, 0);
  box(g, .8, .92, .05, paint('#4a5660', .45, .6), 0, .6, .41);
  const dial = mesh(g, new T.CylinderGeometry(.14, .14, .07, 16), brass, -.12, .66, .46);
  dial.rotation.x = Math.PI / 2;
  box(g, .06, .28, .06, brass, .2, .6, .47);
  return g;
}

export function makeStash() {
  const g = new T.Group(), wood = paint('#6f4a2b', .9), gold = paint('#e4b64a', .35, .7, .12);
  box(g, 1.05, .52, .7, wood, 0, .26, 0);
  box(g, 1.09, .1, .74, paint('#463021', .9), 0, .55, 0);
  for (let i = 0; i < 9; i++) mesh(g, new T.CylinderGeometry(.11, .11, .04, 10), gold, -.36 + i % 5 * .18, .63 + Math.floor(i / 5) * .04, -.12 + i % 2 * .2);
  return g;
}

export function makeEgg() {
  const g = new T.Group();
  mesh(g, new T.SphereGeometry(.11, 10, 8), paint('#f4ead6', .65, 0, .1), 0, .11, 0).scale.set(1, 1.3, 1);
  return g;
}

/** Five plants of one crop, sized for a Willowbend bed. Carrots are drawn by the farm itself. */
export function makeCrop(id: Exclude<CropId, 'carrot'>) {
  const g = new T.Group();
  const leaf = paint('#4f8a3d', .9), deep = paint('#3c6d33', .9), stalk = paint('#7a9a45', .9);
  for (let j = 0; j < 5; j++) {
    const u = (j % 2 - .5) * .9 + (j === 4 ? .45 : 0), v = (Math.floor(j / 2) - 1) * .78;
    if (id === 'potato') {
      mesh(g, new T.IcosahedronGeometry(.24, 0), j % 2 ? leaf : deep, u, .19, v).scale.set(1, .75, 1);
      mesh(g, new T.IcosahedronGeometry(.055, 0), paint('#f1ecf7', .8), u + .07, .4, v - .05);
      mesh(g, new T.DodecahedronGeometry(.1, 0), paint('#c29a5b', .95), u - .18, .05, v + .12).scale.set(1.2, .8, 1);
    } else if (id === 'corn') {
      mesh(g, new T.CylinderGeometry(.028, .04, 1.25, 6), stalk, u, .62, v);
      for (let k = 0; k < 4; k++) {
        const blade = mesh(g, new T.ConeGeometry(.055, .55, 4), leaf, u + Math.cos(k * 2.3 + j) * .15, .35 + k * .24, v + Math.sin(k * 2.3 + j) * .15);
        blade.rotation.set(Math.sin(k * 2.3 + j) * .9, 0, -Math.cos(k * 2.3 + j) * .9);
      }
      const cob = mesh(g, new T.CylinderGeometry(.04, .07, .27, 8), paint('#f3c73f', .75), u + .09, .82, v);
      cob.rotation.z = -.35;
      mesh(g, new T.ConeGeometry(.05, .24, 5), paint('#d9c27a', .9), u, 1.33, v);
    } else {
      if (j % 2 === 0) {
        const fruit = mesh(g, new T.SphereGeometry(.3, 12, 8), paint(j ? '#e2761f' : '#ee8a26', .7), u, .22, v);
        fruit.scale.set(1, .76, 1);
        mesh(g, new T.CylinderGeometry(.03, .045, .12, 6), deep, u, .48, v);
      }
      for (let k = 0; k < 3; k++) mesh(g, new T.CylinderGeometry(.17, .17, .025, 7), k % 2 ? leaf : deep, u + Math.cos(k * 2.1 + j) * .36, .1 + k * .02, v + Math.sin(k * 2.1 + j) * .34);
    }
  }
  return g;
}

/** A red bandana over the mouth and nose, so rustlers read as rustlers. */
export function makeBandana(color = '#a8322a') {
  const g = new T.Group();
  box(g, .235, .09, .045, paint(color, .9), 0, 1.545, .137);
  const knot = mesh(g, new T.ConeGeometry(.085, .13, 4), paint(color, .9), 0, 1.45, .14);
  knot.rotation.x = Math.PI;
  knot.scale.z = .35;
  return g;
}

/** A canvas lean-to so rustler camps can be spotted from a distance. */
export function makeTent() {
  const g = new T.Group(), canvas = paint('#8d7a55', .95), pole = paint('#4b3322', .9);
  for (const side of [-1, 1]) {
    const flap = box(g, 1.75, .06, 2.4, canvas, side * .62, .82, 0);
    flap.rotation.z = -side * .93;
  }
  for (const z of [-1.2, 1.2]) box(g, .09, 1.55, .09, pole, 0, .77, z);
  box(g, .08, .08, 2.6, pole, 0, 1.52, 0);
  return g;
}
