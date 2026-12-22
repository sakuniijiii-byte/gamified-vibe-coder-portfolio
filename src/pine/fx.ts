/** Pooled effects: tracers, muzzle flashes, debris, smoke, floating text and camera shake. */
import * as T from 'three';

function dot(stops: [number, string][]) {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!, r = g.createRadialGradient(32, 32, 1, 32, 32, 31);
  for (const [at, color] of stops) r.addColorStop(at, color);
  g.fillStyle = r;
  g.fillRect(0, 0, 64, 64);
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  return t;
}

export function textTexture(text: string, color: string, size = 44) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const g = c.getContext('2d')!;
  g.font = `800 ${size}px Inter, system-ui, sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineWidth = 8;
  g.strokeStyle = '#1b1a17';
  g.strokeText(text, 128, 34, 244);
  g.fillStyle = color;
  g.fillText(text, 128, 34, 244);
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  return t;
}

type Timed = {life: number; max: number};

export function createFx(scene: T.Scene) {
  const root = new T.Group();
  root.name = 'mayhem-fx';
  scene.add(root);
  const soft = dot([[0, '#ffffffff'], [.5, '#ffffff88'], [1, '#ffffff00']]);
  const flare = dot([[0, '#ffffffff'], [.25, '#ffd27acc'], [1, '#ff8a2a00']]);

  const streak = new T.BoxGeometry(1, 1, 1);
  const tracers = Array.from({length: 28}, () => {
    const m = new T.Mesh(streak, new T.MeshBasicMaterial({color: '#ffe6a3', transparent: true, depthWrite: false, blending: T.AdditiveBlending}));
    m.visible = false;
    root.add(m);
    return {m, life: 0, max: .08};
  });
  const sprite = (map: T.Texture, additive = false) => {
    const s = new T.Sprite(new T.SpriteMaterial({map, transparent: true, depthWrite: false, blending: additive ? T.AdditiveBlending : T.NormalBlending}));
    s.visible = false;
    root.add(s);
    return s;
  };
  const flashes = Array.from({length: 10}, () => ({s: sprite(flare, true), life: 0, max: .06}));
  const puffs = Array.from({length: 40}, () => ({s: sprite(soft), life: 0, max: 1, rise: 0, grow: 0, from: 0, alpha: 0}));
  const labels = Array.from({length: 14}, () => ({s: sprite(soft), life: 0, max: 1.1}));
  const cache = new Map<string, T.CanvasTexture>();

  const BITS = 320, bits = new T.InstancedMesh(new T.TetrahedronGeometry(1), new T.MeshBasicMaterial(), BITS);
  bits.frustumCulled = false;
  root.add(bits);
  const bit = Array.from({length: BITS}, () => ({life: 0, max: 1, size: 0, p: new T.Vector3(), v: new T.Vector3()}));
  const dummy = new T.Object3D(), tint = new T.Color(), hidden = new T.Matrix4().makeScale(0, 0, 0);
  for (let i = 0; i < BITS; i++) {
    bits.setMatrixAt(i, hidden);
    bits.setColorAt(i, tint.set('#ffffff'));
  }

  const ball = new T.IcosahedronGeometry(1, 2);
  const blasts = Array.from({length: 4}, () => {
    const m = new T.Mesh(ball, new T.MeshBasicMaterial({color: '#ffb347', transparent: true, depthWrite: false, blending: T.AdditiveBlending}));
    m.visible = false;
    root.add(m);
    return {m, life: 0, max: .45};
  });

  let next = {tracer: 0, flash: 0, puff: 0, label: 0, bit: 0, blast: 0}, shake = 0, floor = (_x: number, _z: number) => 0;
  const age = (e: Timed, dt: number) => (e.life -= dt) > 0;

  const api = {
    ground(height: (x: number, z: number) => number) {
      floor = height;
    },
    tracer(from: T.Vector3, to: T.Vector3, color = '#ffe6a3') {
      const t = tracers[next.tracer++ % tracers.length], length = from.distanceTo(to);
      t.m.position.lerpVectors(from, to, .5);
      t.m.lookAt(to);
      t.m.scale.set(.035, .035, Math.max(.1, length));
      (t.m.material as T.MeshBasicMaterial).color.set(color);
      t.m.visible = true;
      t.life = t.max;
    },
    flash(at: T.Vector3, size = .9) {
      const f = flashes[next.flash++ % flashes.length];
      f.s.position.copy(at);
      f.s.scale.setScalar(size);
      f.s.material.rotation = next.flash * 2.1;
      f.s.visible = true;
      f.life = f.max;
    },
    burst(at: T.Vector3, color: string, count = 9, speed = 4, size = .07) {
      for (let k = 0; k < count; k++) {
        const i = next.bit++ % BITS, b = bit[i], a = Math.random() * Math.PI * 2, up = Math.random();
        b.p.copy(at);
        b.v.set(Math.cos(a) * speed * (.3 + Math.random() * .7), speed * (.25 + up), Math.sin(a) * speed * (.3 + Math.random() * .7));
        b.size = size * (.6 + Math.random() * .8);
        b.life = b.max = .45 + Math.random() * .4;
        bits.setColorAt(i, tint.set(color).multiplyScalar(.8 + Math.random() * .35));
      }
      if (bits.instanceColor) bits.instanceColor.needsUpdate = true;
    },
    puff(at: T.Vector3, color: string, size = .8, rise = .6, seconds = .9, alpha = .6) {
      const p = puffs[next.puff++ % puffs.length];
      p.s.position.copy(at);
      p.s.material.color.set(color);
      p.from = size;
      p.grow = size * 1.4;
      p.rise = rise;
      p.alpha = alpha;
      p.life = p.max = seconds;
      p.s.visible = true;
    },
    text(at: T.Vector3, text: string, color = '#ffe08a', scale = 1) {
      const key = `${text}|${color}`;
      let map = cache.get(key);
      if (!map) {
        if (cache.size > 40) {
          const [old, tex] = cache.entries().next().value!;
          tex.dispose();
          cache.delete(old);
        }
        cache.set(key, map = textTexture(text, color));
      }
      const l = labels[next.label++ % labels.length];
      l.s.material.map = map;
      l.s.material.depthTest = false;
      l.s.position.copy(at);
      l.s.scale.set(2.2 * scale, .55 * scale, 1);
      l.s.renderOrder = 10;
      l.s.visible = true;
      l.life = l.max;
    },
    explosion(at: T.Vector3) {
      const e = blasts[next.blast++ % blasts.length];
      e.m.position.copy(at);
      e.m.visible = true;
      e.life = e.max;
      api.flash(at, 7);
      api.burst(at, '#ffb13b', 40, 9, .14);
      api.burst(at, '#3d3430', 26, 7, .16);
      for (let k = 0; k < 7; k++) {
        const p = at.clone().add(new T.Vector3((Math.random() - .5) * 2.5, Math.random() * 1.2, (Math.random() - .5) * 2.5));
        api.puff(p, k < 3 ? '#ffd08a' : '#4b4540', 1.5 + Math.random(), 1.6, 1.4 + Math.random(), .8);
      }
    },
    shake(amount: number) {
      shake = Math.min(.55, Math.max(shake, amount));
    },
    /** Apply after the camera has been positioned. */
    jitter(camera: T.Camera, time: number) {
      if (shake < .004) return;
      camera.position.x += Math.sin(time * 91) * shake * .5;
      camera.position.y += Math.sin(time * 77 + 1) * shake * .4;
      camera.position.z += Math.cos(time * 83) * shake * .5;
    },
    update(dt: number) {
      shake *= Math.exp(-dt * 7);
      for (const t of tracers) if (t.m.visible) {
        if (!age(t, dt)) t.m.visible = false;
        else (t.m.material as T.MeshBasicMaterial).opacity = t.life / t.max;
      }
      for (const f of flashes) if (f.s.visible && !age(f, dt)) f.s.visible = false;
      for (const p of puffs) if (p.s.visible) {
        if (!age(p, dt)) {
          p.s.visible = false;
          continue;
        }
        const k = 1 - p.life / p.max;
        p.s.position.y += p.rise * dt;
        p.s.scale.setScalar(p.from + p.grow * k);
        p.s.material.opacity = p.alpha * (1 - k);
      }
      for (const l of labels) if (l.s.visible) {
        if (!age(l, dt)) {
          l.s.visible = false;
          continue;
        }
        l.s.position.y += dt * .9;
        l.s.material.opacity = Math.min(1, l.life * 2.4);
      }
      let moved = false;
      for (let i = 0; i < BITS; i++) {
        const b = bit[i];
        if (b.life <= 0) continue;
        moved = true;
        if ((b.life -= dt) <= 0) {
          bits.setMatrixAt(i, hidden);
          continue;
        }
        b.v.y -= 16 * dt;
        b.p.addScaledVector(b.v, dt);
        const ground = floor(b.p.x, b.p.z) + .03;
        if (b.p.y < ground) {
          b.p.y = ground;
          b.v.set(b.v.x * .4, -b.v.y * .25, b.v.z * .4);
        }
        dummy.position.copy(b.p);
        dummy.rotation.set(b.life * 9, b.life * 7, 0);
        dummy.scale.setScalar(b.size * Math.min(1, b.life / b.max * 2));
        dummy.updateMatrix();
        bits.setMatrixAt(i, dummy.matrix);
      }
      if (moved) bits.instanceMatrix.needsUpdate = true;
      for (const e of blasts) if (e.m.visible) {
        if (!age(e, dt)) {
          e.m.visible = false;
          continue;
        }
        const k = 1 - e.life / e.max;
        e.m.scale.setScalar(.6 + k * 4.4);
        (e.m.material as T.MeshBasicMaterial).opacity = (1 - k) * .9;
      }
    },
    dispose() {
      cache.forEach(t => t.dispose());
      cache.clear();
      soft.dispose();
      flare.dispose();
    },
  };
  return api;
}

export type Fx = ReturnType<typeof createFx>;
