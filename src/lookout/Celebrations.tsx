import {useEffect, useRef} from 'react';
import {useReducedMotion} from './hooks';
import {Sprite} from './sprites';
import './celebrations.css';

export interface Toast {
  id: number;
  kind: 'quest' | 'stamp' | 'info';
  title: string;
  detail?: string;
}

export interface LevelUp {
  id: number;
  level: number;
  rank: string;
}

interface Particle { x: number; y: number; vx: number; vy: number; size: number; color: string; life: number; angle: number; spin: number; drag: number }

const colors = ['#83f4ce', '#ffd675', '#ba9bf5', '#ff8fb1', '#7fd6ff', '#fff6e3'];

interface Props {
  toasts: Toast[];
  onExpire: (id: number) => void;
  levelUp: LevelUp | null;
  onLevelUpDone: () => void;
  rain: number;
}

export function Celebrations({toasts, onExpire, levelUp, onLevelUpDone, rain}: Props) {
  const reduced = useReducedMotion();
  const layer = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const particles = useRef<Particle[]>([]);
  const frame = useRef(0);
  const seen = useRef(new Set<number>());
  const timers = useRef(new Map<number, number>());
  const idle = useRef(true);
  idle.current = !toasts.length && !levelUp;

  /* The popover lives in the browser's top layer, so celebrations stay visible above dialogs. */
  function show(raise = false) {
    const el = layer.current;
    if (!el?.showPopover) return;
    const open = el.matches(':popover-open');
    if (open && raise) el.hidePopover();
    if (!open || raise) el.showPopover();
  }

  /* Nothing left on screen: leave the top layer so the full-screen canvas costs nothing. */
  function hideWhenIdle() {
    const el = layer.current;
    if (!idle.current || particles.current.length || !el?.hidePopover) return;
    if (el.matches(':popover-open')) el.hidePopover();
  }

  function animate() {
    if (frame.current) return;
    let last = performance.now();
    const draw = (now: number) => {
      const dt = Math.min(.033, (now - last) / 1000);
      last = now;
      const el = canvas.current;
      const ctx = el?.getContext('2d');
      if (!el || !ctx) { frame.current = 0; return; }
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const width = window.innerWidth;
      const height = window.innerHeight;
      if (el.width !== Math.round(width * dpr) || el.height !== Math.round(height * dpr)) {
        el.width = Math.round(width * dpr);
        el.height = Math.round(height * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);
      particles.current = particles.current.filter(p => p.life > 0 && p.y < height + 20);
      for (const p of particles.current) {
        p.vy += 900 * dt * p.drag;
        p.vx *= 1 - 1.2 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.life -= dt;
        p.angle += p.spin * dt;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.angle);
        ctx.globalAlpha = Math.min(1, p.life * 2);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * .66);
        ctx.restore();
      }
      frame.current = particles.current.length ? requestAnimationFrame(draw) : 0;
      hideWhenIdle();
    };
    frame.current = requestAnimationFrame(draw);
  }

  function emit(x: number, y: number, count: number, power: number, angle = -Math.PI / 2, spread = 1.3) {
    for (let i = 0; i < count; i++) {
      const a = angle + (Math.random() - .5) * spread;
      const speed = power * (.35 + Math.random() * .65);
      particles.current.push({x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, size: 5 + Math.random() * 6, color: colors[i % colors.length], life: 1.3 + Math.random() * .9, angle: Math.random() * 6, spin: (Math.random() - .5) * 14, drag: 1});
    }
    animate();
  }

  useEffect(() => {
    const raise = () => show(true);
    window.addEventListener('lk-raise', raise);
    return () => {
      window.removeEventListener('lk-raise', raise);
      cancelAnimationFrame(frame.current);
      frame.current = 0;
    };
  }, []);

  useEffect(() => {
    if (toasts.length) show();
    for (const toast of toasts) {
      if (seen.current.has(toast.id)) continue;
      seen.current.add(toast.id);
      if (toast.kind !== 'info' && !reduced) emit(window.innerWidth - 160, window.innerHeight - 70, 34, 620);
    }
    for (const toast of toasts) {
      if (timers.current.has(toast.id)) continue;
      timers.current.set(toast.id, window.setTimeout(() => {
        timers.current.delete(toast.id);
        onExpire(toast.id);
      }, toast.kind === 'info' ? 3000 : 3800));
    }
  }, [toasts, onExpire]);

  useEffect(() => () => {
    timers.current.forEach(t => window.clearTimeout(t));
    timers.current.clear();
  }, []);

  useEffect(() => {
    if (!levelUp) return;
    show();
    if (!reduced) {
      emit(window.innerWidth * .18, window.innerHeight * .78, 60, 950, -Math.PI / 3, .8);
      emit(window.innerWidth * .82, window.innerHeight * .78, 60, 950, -2 * Math.PI / 3, .8);
    }
    const timer = window.setTimeout(onLevelUpDone, 3000);
    return () => window.clearTimeout(timer);
  }, [levelUp]);

  useEffect(() => {
    if (!rain || reduced) return;
    show();
    for (let i = 0; i < 150; i++) {
      particles.current.push({x: Math.random() * window.innerWidth, y: -Math.random() * window.innerHeight * .6, vx: (Math.random() - .5) * 60, vy: 60 + Math.random() * 120, size: 6 + Math.random() * 6, color: colors[i % colors.length], life: 3.2, angle: Math.random() * 6, spin: (Math.random() - .5) * 10, drag: .25});
    }
    animate();
  }, [rain]);

  useEffect(() => { hideWhenIdle(); }, [toasts, levelUp]);

  const latest = toasts[toasts.length - 1];

  return (
    <>
      {/* Announced separately: the popover itself may not be in the accessibility tree yet. */}
      <div className="sr-only" role="status" aria-live="polite">
        {levelUp ? `Level up! Level ${levelUp.level}, ${levelUp.rank}. ` : ''}{latest ? `${latest.title}${latest.detail ? `, ${latest.detail}` : ''}` : ''}
      </div>
      <div ref={layer} popover="manual" className="lk-celebrate" aria-hidden="true">
        <canvas ref={canvas}/>
        {levelUp && (
          <div className="lk-levelup" key={levelUp.id}>
            <span>✦ LEVEL UP ✦</span>
            <b>LV {levelUp.level}</b>
            <em>New rank: {levelUp.rank}</em>
          </div>
        )}
        <div className="lk-toasts">
          {toasts.map(toast => (
            <div key={toast.id} className={`lk-toast lk-toast-${toast.kind}`}>
              <span className="lk-toast-icon">{toast.kind === 'quest' ? <Sprite name="trophy" size={28}/> : toast.kind === 'stamp' ? <Sprite name="star" size={26}/> : '✦'}</span>
              <span className="lk-toast-text">
                {toast.kind !== 'info' && <small>{toast.kind === 'quest' ? 'QUEST COMPLETE' : 'STAMP EARNED'}</small>}
                <strong>{toast.title}</strong>
                {toast.detail && <em>{toast.detail}</em>}
              </span>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
