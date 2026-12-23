import {useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type CSSProperties, type MouseEvent, type PointerEvent, type ReactNode, type Ref} from 'react';
import {Cat, Check, ChevronLeft, ChevronRight, Gamepad2, Hammer, Keyboard, Laptop, Mail, User, Wrench} from 'lucide-react';
import {Q, type StationId} from '../quests';
import {isTouch, scatter, useReducedMotion} from './hooks';
import {Sprite} from './sprites';

/*
 * Every position is in the artwork's own 1280×720 pixel space. The scene is scaled to cover the
 * map and a camera follows the player on narrow screens, so markers stay glued to the picture.
 */
const ART_W = 1280;
const ART_H = 720;
const BOUNDS = {left: 60, right: 1222, top: 300, bottom: 690};
const SPEED = 420; // art pixels per second
const START = {x: 752, y: 650};

interface Station {
  id: StationId;
  name: string;
  verb: string;
  quest: number;
  icon: typeof User;
  x: number; // marker
  y: number;
  sx: number; // where the player stands to use it
  sy: number;
}

const stations: Station[] = [
  {id: 'ash', name: 'Ash', verb: 'Talk', quest: Q.meetAsh, icon: User, x: 902, y: 178, sx: 815, sy: 548},
  {id: 'toolkit', name: 'Toolkit', verb: 'Inspect', quest: Q.toolkit, icon: Wrench, x: 650, y: 420, sx: 662, sy: 505},
  {id: 'cat', name: 'Cat', verb: 'Pet', quest: Q.cat, icon: Cat, x: 1118, y: 322, sx: 1106, sy: 545},
  {id: 'arcade', name: 'Arcade', verb: 'Enter', quest: Q.arcade, icon: Gamepad2, x: 500, y: 505, sx: 500, sy: 572},
  {id: 'mailbox', name: 'Mailbox', verb: 'Open', quest: Q.mailbox, icon: Mail, x: 258, y: 590, sx: 270, sy: 655},
  {id: 'workshop', name: 'Workshop', verb: 'Enter', quest: Q.useful, icon: Hammer, x: 938, y: 615, sx: 930, sy: 672},
  {id: 'computer', name: 'Laptop', verb: 'Open', quest: Q.toolkit, icon: Laptop, x: 785, y: 492, sx: 785, sy: 550},
];

const SHARDS: [number, number][] = [[150, 522], [505, 350], [570, 668], [1214, 660], [1194, 418]];
export const SHARD_COUNT = SHARDS.length;

const STARS = Array.from({length: 46}, (_, i) => ({x: 10 + scatter(i, 1) * 1260, y: 8 + scatter(i, 2) * 230, delay: scatter(i, 3) * 4, big: i % 9 === 0}));
const GLINTS: [number, number][] = [[556, 468], [522, 497], [492, 530], [470, 556], [545, 452], [436, 572], [506, 515]];
const FIREFLIES = Array.from({length: 20}, (_, i) => ({left: scatter(i, 4) * 98, top: 35 + scatter(i, 5) * 62, delay: scatter(i, 6) * 8}));

const DIRS: Record<string, [number, number]> = {
  arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0],
  arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1],
};

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));
const at = (x: number, y: number): CSSProperties => ({left: `${x / ART_W * 100}%`, top: `${y / ART_H * 100}%`});
const dist = (ax: number, ay: number, bx: number, by: number) => Math.hypot(ax - bx, ay - by);

export interface WorldHandle {
  visit(id: StationId): void;
}

interface Fx {
  id: number;
  kind: 'heart' | 'spark' | 'ripple' | 'text';
  x: number;
  y: number;
  dx?: number;
  dy?: number;
  delay?: number;
  text?: string;
}

interface Props {
  ref?: Ref<WorldHandle>;
  paused: boolean;
  won: number[];
  shards: number[];
  wishes: number;
  onStation: (id: StationId) => void;
  onShard: (index: number) => void;
  onWish: () => void;
  onControls: () => void;
  children: ReactNode;
}

export function WorldMap({ref, paused, won, shards, wishes, onStation, onShard, onWish, onControls, children}: Props) {
  const reduced = useReducedMotion();
  const land = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({w: 0, h: 0});
  const [player, setPlayer] = useState({...START, face: 1, walking: false});
  const [fx, setFx] = useState<Fx[]>([]);
  const [star, setStar] = useState<{id: number; x: number; y: number} | null>(null);
  const starRef = useRef<HTMLButtonElement>(null);

  const pos = useRef({...START});
  const target = useRef<{x: number; y: number; speed: number; arrive?: () => void} | null>(null);
  const keys = useRef(new Set<string>());
  const pressedAt = useRef(new Map<string, number>());
  const releases = useRef(new Map<string, number>());
  const frame = useRef(0);
  const last = useRef(0);
  const inView = useRef(true);
  const collected = useRef(new Set(shards));
  const fxId = useRef(0);

  const sw = Math.max(size.w, size.h * ART_W / ART_H);
  const sh = sw * ART_H / ART_W;
  const k = sw / ART_W || 1;
  const camX = clamp(size.w / 2 - player.x * k, size.w - sw, 0);
  const camY = (size.h - sh) * .65;

  const latest = useRef({paused, onStation, onShard, onWish, camX, camY, k, w: size.w});
  useLayoutEffect(() => { latest.current = {paused, onStation, onShard, onWish, camX, camY, k, w: size.w}; });
  useLayoutEffect(() => { collected.current = new Set(shards); }, [shards]);

  useLayoutEffect(() => {
    const el = land.current!;
    const measure = () => setSize({w: el.clientWidth, h: el.clientHeight});
    measure();
    const resize = new ResizeObserver(measure);
    resize.observe(el);
    const visible = new IntersectionObserver(([entry]) => {
      inView.current = entry.intersectionRatio >= .35;
      if (!inView.current) keys.current.clear();
    }, {threshold: [0, .35, 1]});
    visible.observe(el);
    return () => {
      resize.disconnect();
      visible.disconnect();
      cancelAnimationFrame(frame.current);
      frame.current = 0;
    };
  }, []);

  useEffect(() => { if (paused) keys.current.clear(); }, [paused]);

  /* ---------- effects ---------- */
  function addFx(items: Omit<Fx, 'id'>[], life = 1100) {
    const added = items.map(item => ({...item, id: ++fxId.current}));
    setFx(list => [...list, ...added]);
    window.setTimeout(() => setFx(list => list.filter(f => !added.includes(f))), life);
  }

  function burst(x: number, y: number, text?: string) {
    const sparks: Omit<Fx, 'id'>[] = reduced ? [] : Array.from({length: 10}, (_, i) => {
      const angle = i / 10 * Math.PI * 2;
      return {kind: 'spark', x, y, dx: Math.cos(angle) * 34, dy: Math.sin(angle) * 34};
    });
    addFx(text ? [...sparks, {kind: 'text', x, y, text}] : sparks);
  }

  function hearts() {
    addFx(Array.from({length: 7}, (_, i) => ({kind: 'heart' as const, x: 1082 + Math.random() * 76, y: 388 + Math.random() * 30, dx: (Math.random() - .5) * 50, delay: i * .09})), 2100);
  }

  /* ---------- movement ---------- */
  function collect(x: number, y: number) {
    SHARDS.forEach(([sx, sy], i) => {
      if (collected.current.has(i) || dist(x, y, sx, sy) > 46) return;
      collected.current.add(i);
      burst(sx, sy, '+1 shard');
      latest.current.onShard(i);
    });
  }

  function tick(now: number) {
    const dt = Math.min(.1, (now - last.current) / 1000); // capped so a background tab can't teleport you
    last.current = now;
    let {x, y} = pos.current;
    let face = 0;
    let kx = 0;
    let ky = 0;
    let arrived: (() => void) | undefined;
    keys.current.forEach(key => { kx += DIRS[key][0]; ky += DIRS[key][1]; });

    if (kx || ky) {
      const length = Math.hypot(kx, ky);
      x += kx / length * SPEED * dt;
      y += ky / length * SPEED * .8 * dt;
      face = Math.sign(kx);
    } else if (target.current) {
      const goal = target.current;
      const d = dist(x, y, goal.x, goal.y);
      const move = goal.speed * dt;
      face = Math.abs(goal.x - x) > 2 ? Math.sign(goal.x - x) : 0;
      if (d <= move) {
        x = goal.x;
        y = goal.y;
        arrived = goal.arrive;
        target.current = null;
      } else {
        x += (goal.x - x) / d * move;
        y += (goal.y - y) / d * move;
      }
    }

    x = clamp(x, BOUNDS.left, BOUNDS.right);
    y = clamp(y, BOUNDS.top, BOUNDS.bottom);
    pos.current = {x, y};
    collect(x, y);
    const walking = keys.current.size > 0 || target.current !== null;
    setPlayer(p => ({x, y, face: face || p.face, walking}));
    frame.current = walking ? requestAnimationFrame(tick) : 0;
    arrived?.();
  }

  function run() {
    if (frame.current) return;
    last.current = performance.now();
    frame.current = requestAnimationFrame(tick);
  }

  function walkTo(x: number, y: number, arrive?: () => void) {
    x = clamp(x, BOUNDS.left, BOUNDS.right);
    y = clamp(y, BOUNDS.top, BOUNDS.bottom);
    keys.current.clear();
    const d = dist(pos.current.x, pos.current.y, x, y);
    if (reduced || d < 4) {
      target.current = null;
      pos.current = {x, y};
      setPlayer(p => ({x, y, face: p.face, walking: false}));
      collect(x, y);
      arrive?.();
      return;
    }
    // Long trips speed up so no marker is ever more than a moment away.
    target.current = {x, y, speed: Math.max(SPEED, d / .85), arrive};
    run();
  }

  function interact(station: Station) {
    setPlayer(p => ({...p, face: station.x < pos.current.x ? -1 : 1}));
    if (station.id === 'cat') hearts();
    latest.current.onStation(station.id);
  }

  function visit(id: StationId) {
    const station = stations.find(s => s.id === id)!;
    walkTo(station.sx, station.sy, () => interact(station));
  }

  useImperativeHandle(ref, () => ({visit}));

  const near = stations
    .map(s => ({s, d: dist(player.x, player.y, s.sx, s.sy)}))
    .filter(o => o.d < 80)
    .sort((a, b) => a.d - b.d)[0]?.s;

  /* ---------- shooting stars ---------- */
  function catchStar() {
    const el = starRef.current;
    const box = land.current;
    if (!el || !box) return;
    const a = el.getBoundingClientRect();
    const b = box.getBoundingClientRect();
    const {camX, camY, k} = latest.current;
    setStar(null);
    burst((a.left + a.width / 2 - b.left - camX) / k, (a.top + a.height / 2 - b.top - camY) / k, '✦ wish');
    latest.current.onWish();
  }

  useEffect(() => {
    if (paused) return;
    const spawn = () => {
      if (!document.hidden && inView.current) {
        setStar(current => {
          if (current) return current;
          // Start in the visible part of the sky, far enough right to fly left across it.
          const {camX, camY, k, w} = latest.current;
          const left = -camX / k;
          const span = w / k;
          const from = w < 700 ? .72 : .45;
          return {id: performance.now(), x: left + span * (from + Math.random() * (.93 - from)), y: -camY / k + 36 + Math.random() * 100};
        });
      }
      timer = window.setTimeout(spawn, reduced ? 1600 : 4500 + Math.random() * 4500);
    };
    let timer = window.setTimeout(spawn, reduced ? 300 : 2600);
    return () => window.clearTimeout(timer);
  }, [paused, reduced]);

  /* ---------- input ---------- */
  useEffect(() => {
    const typing = (t: EventTarget | null) => t instanceof Element && !!t.closest('input,textarea,select,[contenteditable]');
    const down = (e: KeyboardEvent) => {
      if (latest.current.paused || !inView.current || e.ctrlKey || e.metaKey || e.altKey || typing(e.target)) return;
      const key = e.key.toLowerCase();
      if (DIRS[key]) {
        e.preventDefault();
        window.clearTimeout(releases.current.get(key));
        if (!e.repeat) pressedAt.current.set(key, performance.now());
        target.current = null;
        keys.current.add(key);
        run();
      } else if (key === 'e' && near && !e.repeat) {
        e.preventDefault();
        interact(near);
      } else if (key === ' ' && starRef.current && !(e.target instanceof Element && e.target.closest('button,a'))) {
        e.preventDefault();
        catchStar();
      }
    };
    const up = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      if (!keys.current.has(key)) return;
      // A quick tap still takes a visible step.
      const wait = Math.max(0, 90 - (performance.now() - (pressedAt.current.get(key) ?? 0)));
      releases.current.set(key, window.setTimeout(() => keys.current.delete(key), wait));
    };
    const blur = () => keys.current.clear();
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', blur);
    };
  });

  function walkClick(e: MouseEvent<HTMLDivElement>) {
    if ((e.target as Element).closest('button,a')) return;
    const box = e.currentTarget.getBoundingClientRect();
    const x = clamp((e.clientX - box.left - camX) / k, BOUNDS.left, BOUNDS.right);
    const y = clamp((e.clientY - box.top - camY) / k, BOUNDS.top, BOUNDS.bottom);
    addFx([{kind: 'ripple', x, y}], 700);
    walkTo(x, y);
  }

  function parallax(e: PointerEvent<HTMLDivElement>) {
    if (reduced || e.pointerType !== 'mouse') return;
    const box = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty('--mx', ((e.clientX - box.left) / box.width * 2 - 1).toFixed(3));
    e.currentTarget.style.setProperty('--my', ((e.clientY - box.top) / box.height * 2 - 1).toFixed(3));
  }

  function settle(e: PointerEvent<HTMLDivElement>) {
    e.currentTarget.style.removeProperty('--mx');
    e.currentTarget.style.removeProperty('--my');
  }

  const sceneStyle: CSSProperties = {width: sw, height: sh, transform: `translate3d(${camX}px, ${camY}px, 0)`, visibility: size.w ? undefined : 'hidden'};

  /* Markers the camera has scrolled away from get an arrow on the edge of the map. */
  const offscreen = size.w ? stations.map(s => ({s, x: camX + s.x * k, y: camY + s.y * k})).filter(o => o.x < 44 || o.x > size.w - 44) : [];
  const hidden = new Set(offscreen.map(o => o.s.id));
  const edges = (['left', 'right'] as const).flatMap(side => {
    let floor = size.h * .45;
    return offscreen.filter(o => (side === 'left') === o.x < 44).sort((a, b) => a.y - b.y).map(o => {
      const top = clamp(Math.max(o.y - 16, floor), 40, size.h - 40);
      floor = top + 36;
      return {side, top, station: o.s};
    });
  });

  return (
    <section className="lk-world" aria-label="The lookout world map">
      <div className="lk-mapbar">
        <span className="lk-mapbar-title"><i/>WORLD 01 <b>/</b> THE LOOKOUT</span>
        <span className="lk-mapbar-tools">
          <span className="lk-counter" title="Pixel shards collected"><Sprite name="shard" size={11}/><span className="sr-only">Pixel shards: </span>{shards.length}/{SHARDS.length}</span>
          <span className="lk-counter" title="Wishes caught"><Sprite name="star" size={13}/><span className="sr-only">Wishes: </span>{wishes}</span>
          <button type="button" onClick={onControls}><Keyboard size={15}/><span>Controls</span></button>
        </span>
      </div>

      <div className="lk-land" ref={land} onClick={walkClick} onPointerMove={parallax} onPointerLeave={settle}>
        {/* The painting and the actors are separate layers so the hero shading only darkens the painting. */}
        <div className="lk-scene" style={sceneStyle} aria-hidden="true">
          <div className="lk-art"><img src="/spawn.webp" alt="" draggable={false} fetchPriority="high"/></div>
          <div className="lk-sky">
            {STARS.map((s, i) => <i key={i} className={s.big ? 'big' : undefined} style={{...at(s.x, s.y), animationDelay: `-${s.delay}s`}}/>)}
          </div>
          <span className="lk-sun" style={at(541, 369)}/>
          {GLINTS.map(([x, y], i) => <span key={i} className="lk-glint" style={{...at(x, y), animationDelay: `-${i * .7}s`}}/>)}
        </div>
        <div className="lk-shade" aria-hidden="true"/>
        <div className="lk-hero">{children}</div>
        <div className="lk-scene lk-actors" style={sceneStyle}>
          {stations.map((s, i) => {
            const done = won.includes(s.quest);
            const close = near?.id === s.id;
            return (
              <button key={s.id} type="button" className={`lk-marker${close ? ' is-near' : ''}${done ? ' is-done' : ''}${hidden.has(s.id) ? ' is-offscreen' : ''}`} style={{...at(s.x, s.y), '--i': i} as CSSProperties} onClick={() => visit(s.id)} aria-label={`${s.verb}: ${s.name}${done ? ' (done)' : ' (quest available)'}`}>
                <span className="lk-flag" aria-hidden="true">{done ? <Check size={11} strokeWidth={4}/> : '!'}</span>
                <span className="lk-pill"><s.icon size={14}/>{s.name}</span>
                {close && <span className="lk-prompt" aria-hidden="true">{!isTouch() && <kbd>E</kbd>}{s.verb}</span>}
              </button>
            );
          })}
          {SHARDS.map(([x, y], i) => !shards.includes(i) && (
            <button key={i} type="button" className="lk-shard" style={{...at(x, y), animationDelay: `-${i * .45}s`}} onClick={() => walkTo(x, y)} aria-label={`Pixel shard ${i + 1} of ${SHARDS.length}. Walk over to collect it.`}>
              <Sprite name="shard" size={20}/>
            </button>
          ))}
          {star && (
            <button key={star.id} ref={starRef} type="button" className="lk-shooting" style={at(star.x, star.y)} onClick={catchStar} onAnimationEnd={e => { if (e.target === e.currentTarget) setStar(null); }} aria-label="Catch the shooting star">
              <Sprite name="star" size={17}/>
            </button>
          )}
          <div className={`lk-player${player.walking ? ' is-walking' : ''}`} style={at(player.x, player.y)}>
            <span className="lk-you" aria-hidden="true">YOU</span>
            <span className="lk-dust" aria-hidden="true"><i/><i/><i/></span>
            <span className="lk-avatar" style={{transform: `scaleX(${player.face})`}}>
              <img src="/sprites/lookout-explorer.svg" alt="Your player" width="30" height="36" draggable={false}/>
            </span>
          </div>
          {fx.map(f => (
            <span key={f.id} className={`lk-fx lk-fx-${f.kind}`} style={{...at(f.x, f.y), '--dx': `${f.dx ?? 0}px`, '--dy': `${f.dy ?? 0}px`, animationDelay: f.delay ? `${f.delay}s` : undefined} as CSSProperties} aria-hidden="true">
              {f.kind === 'heart' ? <Sprite name="heart" size={15}/> : f.text}
            </span>
          ))}
        </div>

        <div className="lk-fireflies" aria-hidden="true">
          {FIREFLIES.map((f, i) => <i key={i} style={{left: `${f.left}%`, top: `${f.top}%`, animationDelay: `-${f.delay}s`}}/>)}
        </div>
        {edges.map(({side, top, station}) => (
          <button key={station.id} type="button" className={`lk-edge lk-edge-${side}`} style={{top}} onClick={() => visit(station.id)} aria-label={`Walk to ${station.name}`}>
            {side === 'left' && <ChevronLeft size={14}/>}<station.icon size={13}/>{side === 'right' && <ChevronRight size={14}/>}
          </button>
        ))}
      </div>

      <div className="lk-mapfoot">
        <span className="lk-keys"><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> Move</span>
        <span className="lk-keys"><kbd>E</kbd> {near ? `${near.verb} ${near.id === 'cat' ? 'the cat' : near.name}` : 'Interact'}</span>
        <Tips/>
      </div>
      <div className="lk-travel" role="group" aria-label="Fast travel">
        {stations.map(s => (
          <button key={s.id} type="button" className={won.includes(s.quest) ? 'is-done' : undefined} onClick={() => visit(s.id)}>
            <s.icon size={15}/>{s.name}
          </button>
        ))}
      </div>
    </section>
  );
}

function Tips() {
  const verb = isTouch() ? 'Tap' : 'Click';
  const tips = [
    `${verb} anywhere on the map to walk there.`,
    'Walk over the glowing shards to collect them.',
    'Catch a shooting star before it fades.',
    'The cat enjoys attention. Maybe too much.',
    'A “!” means there is a quest waiting.',
    'Stamp all twenty challenges in the stamp book.',
  ];
  const [index, setIndex] = useState(0);
  const [held, setHeld] = useState(false);
  useEffect(() => {
    if (held) return;
    const timer = window.setInterval(() => setIndex(i => (i + 1) % tips.length), 6000);
    return () => window.clearInterval(timer);
  }, [held, tips.length]);
  return (
    <button type="button" className="lk-tip" title="Next tip" onClick={() => setIndex(i => (i + 1) % tips.length)} onMouseEnter={() => setHeld(true)} onMouseLeave={() => setHeld(false)} onFocus={() => setHeld(true)} onBlur={() => setHeld(false)}>
      <b>TIP</b><span key={index}>{tips[index]}</span>
    </button>
  );
}
