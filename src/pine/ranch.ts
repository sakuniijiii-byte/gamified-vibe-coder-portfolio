/** What the Willowbend beds look like, and eggs from the village chickens. */
import * as T from 'three';
import {farmPlots, VILLAGE, type Life} from '../worldLife';
import {CROP_ORDER, type CropId} from './arsenal';
import {plotStatus} from './farm';
import type {Mayhem} from './save';
import type {Env} from './types';
import type {Fx} from './fx';
import {makeCrop, makeEgg} from './props';

function badge(draw: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  g.beginPath();
  g.arc(32, 32, 29, 0, Math.PI * 2);
  g.fillStyle = '#14261dd8';
  g.fill();
  draw(g);
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  return t;
}

const DROP = (g: CanvasRenderingContext2D) => {
  g.beginPath();
  g.moveTo(32, 12);
  g.bezierCurveTo(40, 24, 45, 31, 45, 38);
  g.arc(32, 38, 13, 0, Math.PI);
  g.bezierCurveTo(19, 31, 24, 24, 32, 12);
  g.fillStyle = '#7fd0f2';
  g.fill();
};
const CHECK = (g: CanvasRenderingContext2D) => {
  g.beginPath();
  g.moveTo(17, 33);
  g.lineTo(28, 44);
  g.lineTo(47, 21);
  g.lineWidth = 8;
  g.lineCap = 'round';
  g.strokeStyle = '#ffd75e';
  g.stroke();
};

export function createRanch(env: Env, fx: Fx, carrots: T.Group[], chickens: T.Object3D[]) {
  const thirsty = new T.SpriteMaterial({map: badge(DROP), depthWrite: false});
  const ready = new T.SpriteMaterial({map: badge(CHECK), depthWrite: false});
  const wet = new T.MeshBasicMaterial({color: '#1d130d', transparent: true, opacity: .42, depthWrite: false});
  const damp = new T.PlaneGeometry(2.45, 2.8);
  const beds = farmPlots.map(({x, z}, i) => {
    const y = env.height(x, z);
    const soil = new T.Mesh(damp, wet);
    soil.rotation.x = -Math.PI / 2;
    soil.position.set(x, y + .12, z);
    const icon = new T.Sprite(thirsty);
    icon.position.set(x, y + 1.55, z);
    icon.scale.set(.55, .55, 1);
    soil.visible = icon.visible = false;
    env.scene.add(soil, icon);
    return {x, z, y, soil, icon, crops: new Map<CropId, T.Group>([['carrot', carrots[i]]])};
  });
  const eggs: {g: T.Group}[] = [];
  let eggTimer = 8;

  function crop(i: number, id: CropId) {
    const bed = beds[i];
    let g = bed.crops.get(id);
    if (!g) {
      g = makeCrop(id as Exclude<CropId, 'carrot'>);
      g.position.set(bed.x, bed.y + .09, bed.z);
      env.scene.add(g);
      bed.crops.set(id, g);
    }
    return g;
  }

  function update(dt: number, time: number, life: Life, m: Mayhem, collect: () => void) {
    const now = Date.now();
    beds.forEach((bed, i) => {
      const s = plotStatus(life, m, i, now);
      const planted = s.state !== 'empty';
      for (const id of CROP_ORDER) {
        const g = planted && id === s.crop ? crop(i, id) : bed.crops.get(id);
        if (!g) continue;
        g.visible = planted && id === s.crop;
        if (g.visible) g.scale.setScalar(.28 + .72 * s.growth);
      }
      bed.soil.visible = planted && m.watered[i] && s.state !== 'ready';
      bed.icon.visible = s.state === 'thirsty' || s.state === 'ready';
      if (bed.icon.visible) {
        bed.icon.material = s.state === 'ready' ? ready : thirsty;
        bed.icon.position.y = bed.y + (s.crop === 'corn' ? 2.1 : 1.4) + Math.sin(time * 3 + i) * .09;
      }
    });
    // Hens lay now and then while someone's around to collect.
    if (chickens.length && Math.hypot(env.hero.x - VILLAGE.x, env.hero.z - VILLAGE.z) < 90 && (eggTimer -= dt) <= 0) {
      eggTimer = 18 + Math.random() * 22;
      if (eggs.length < 4) {
        const hen = chickens[Math.floor(Math.random() * chickens.length)].position;
        const g = makeEgg();
        g.position.set(hen.x, env.height(hen.x, hen.z) + .02, hen.z);
        env.scene.add(g);
        eggs.push({g});
      }
    }
    const p = env.player();
    for (let i = eggs.length - 1; i >= 0; i--) {
      const g = eggs[i].g;
      g.rotation.y += dt;
      if (p.ride && !p.mounted || Math.hypot(g.position.x - env.hero.x, g.position.z - env.hero.z) > 1.1) continue;
      fx.text(g.position.clone().setY(g.position.y + 1.3), '+1 egg', '#fff3c2', .8);
      g.removeFromParent();
      eggs.splice(i, 1);
      collect();
    }
  }

  return {
    update,
    dispose() {
      thirsty.map?.dispose();
      ready.map?.dispose();
      thirsty.dispose();
      ready.dispose();
    },
  };
}

export type Ranch = ReturnType<typeof createRanch>;
