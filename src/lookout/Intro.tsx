import {useEffect, useRef, useState, type CSSProperties} from 'react';
import {FastForward} from 'lucide-react';
import {sfx} from './audio';
import {scatter, useReducedMotion} from './hooks';
import './intro.css';

type Phase = 'boot' | 'title' | 'cover' | 'reveal';
export type IntroTarget = 'world' | 'projects';

const COLS = 12;
const ROWS = 8;
const WIPE_MS = 660;
const stars = Array.from({length: 40}, (_, i) => ({left: scatter(i, 7) * 100, top: scatter(i, 8) * 48, delay: scatter(i, 9) * 3}));

interface Props {
  save: {level: number; rank: string; done: number; total: number} | null;
  sound: boolean;
  onToggleSound: () => void;
  onCovered: (target: IntroTarget) => void;
  onDone: () => void;
}

/** Boot log → title screen → pixel wipe into the lookout. Fully skippable. */
export function Intro({save, sound, onToggleSound, onCovered, onDone}: Props) {
  const reduced = useReducedMotion();
  const [phase, setPhase] = useState<Phase>(reduced ? 'title' : 'boot');
  const [line, setLine] = useState(0);
  const choice = useRef<IntroTarget>('world');
  const menu = useRef<HTMLDivElement>(null);
  const log: [string, string][] = [
    ['mounting the lookout', 'OK'],
    ['loading 30 cartridges', 'OK'],
    ['waking up the cat', 'OK'],
    save ? ['restoring save file', `LV ${save.level}`] : ['creating save file', 'OK'],
  ];

  useEffect(() => {
    if (phase !== 'boot') return;
    const timer = window.setTimeout(() => (line < log.length ? setLine(line + 1) : setPhase('title')), line < log.length ? 300 : 450);
    return () => window.clearTimeout(timer);
  }, [phase, line]);

  useEffect(() => {
    if (phase === 'title') menu.current?.querySelector('button')?.focus({preventScroll: true});
  }, [phase]);

  const locked = phase !== 'reveal';
  useEffect(() => {
    if (!locked) return;
    const root = document.documentElement;
    const previous = root.style.overflow;
    root.style.overflow = 'hidden';
    window.scrollTo(0, 0);
    return () => { root.style.overflow = previous; };
  }, [locked]);

  useEffect(() => {
    if (phase !== 'cover' && phase !== 'reveal') return;
    const timer = window.setTimeout(() => {
      if (phase === 'reveal') { onDone(); return; }
      onCovered(choice.current);
      setPhase('reveal');
    }, WIPE_MS);
    return () => window.clearTimeout(timer);
  }, [phase]);

  function leave(target: IntroTarget) {
    choice.current = target;
    sfx('start');
    if (reduced) {
      onCovered(target);
      onDone();
      return;
    }
    setPhase('cover');
  }

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (phase === 'boot') {
        if (e.key === 'Tab' || e.key === 'Shift') return;
        e.preventDefault();
        setPhase('title');
        return;
      }
      if (phase !== 'title') return;
      if (e.key === 'Escape') {
        e.preventDefault();
        leave('world');
      } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        const items = [...(menu.current?.querySelectorAll('button') ?? [])];
        const current = items.indexOf(document.activeElement as HTMLButtonElement);
        const step = e.key === 'ArrowDown' ? 1 : -1;
        items[(current + step + items.length) % items.length]?.focus();
        sfx('tick');
      }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });

  const letters = (word: string, offset: number) => [...word].map((c, i) => <i key={i} style={{'--i': offset + i} as CSSProperties}>{c}</i>);

  return (
    <div className={`lk-intro lk-intro-${phase}`} role="dialog" aria-modal="true" aria-label="Welcome to Ash’s World">
      {phase === 'boot' && (
        <div className="lk-boot" onClick={() => setPhase('title')}>
          <div className="lk-boot-screen">
            <p className="lk-boot-head"><b>ASH.OS</b> v2.6 · lookout edition</p>
            {log.slice(0, line).map(([text, result]) => <p key={text}><span>&gt; {text}</span><i/><em>{result}</em></p>)}
            <p className="lk-boot-cursor">▮</p>
            <div className="lk-boot-bar"><i style={{width: `${line / log.length * 100}%`}}/></div>
          </div>
          <button type="button" className="lk-skip" onClick={() => setPhase('title')}>Skip <FastForward size={14}/></button>
        </div>
      )}
      {(phase === 'title' || phase === 'cover') && (
        <div className="lk-title">
          <div className="lk-title-art" aria-hidden="true"><img src="/spawn.webp" alt=""/></div>
          <div className="lk-title-stars" aria-hidden="true">
            {stars.map((s, i) => <i key={i} style={{left: `${s.left}%`, top: `${s.top}%`, animationDelay: `-${s.delay}s`}}/>)}
            <b/>
          </div>
          <div className="lk-title-content">
            <span className="lk-title-kicker">★ PLAYER ONE ★</span>
            <h1 aria-label="Ash’s World">
              <span aria-hidden="true">{letters('ASH’S', 0)}</span>
              <em aria-hidden="true">{letters('WORLD', 5)}</em>
            </h1>
            <p>A PLAYABLE PORTFOLIO</p>
            <div className="lk-menu" ref={menu}>
              <button type="button" onClick={() => leave('world')}>{save ? 'CONTINUE' : 'PRESS START'}</button>
              <button type="button" onClick={() => leave('projects')}>SKIP TO PROJECTS</button>
              <button type="button" aria-pressed={sound} onClick={onToggleSound}>SOUND: {sound ? 'ON' : 'OFF'}</button>
            </div>
            {save && <small className="lk-save">LV {save.level} · {save.rank.toUpperCase()} · {save.done}/{save.total} QUESTS</small>}
          </div>
          <span className="lk-title-hint" aria-hidden="true">↑ ↓ CHOOSE · ENTER SELECT · ESC SKIP</span>
        </div>
      )}
      {(phase === 'cover' || phase === 'reveal') && (
        <div className="lk-wipe" aria-hidden="true">
          {Array.from({length: COLS * ROWS}, (_, i) => <i key={i} style={{'--d': `${(i % COLS + Math.floor(i / COLS)) * 24}ms`} as CSSProperties}/>)}
        </div>
      )}
    </div>
  );
}
