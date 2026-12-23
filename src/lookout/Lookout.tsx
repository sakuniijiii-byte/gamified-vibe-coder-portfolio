import {useEffect, useRef, useState, type CSSProperties} from 'react';
import {ArrowDown, ArrowUpRight, BookOpen, Bot, Check, ChevronRight, Code2, Compass, Copy, Dices, Gamepad2, Mail, Map as MapIcon, Monitor, Palette, Play, RotateCcw, Sparkles, Volume2, VolumeX, X} from 'lucide-react';
import Pixel from '../Pixel';
import {cards, descriptions, kindLabel, looks, projectKind} from '../catalog';
import {projectArt} from '../projectArt';
import {levelInfo, Q, quests, type Filter, type StationId} from '../quests';
import {sfx} from './audio';
import {ComputerModal} from './ComputerModal';
import {Directory} from './Directory';
import {loadIds, plainClick, storage, usePersisted, useReducedMotion, useReveal} from './hooks';
import {LevelCard, QuestList, QuestLog} from './QuestLog';
import {StampBook} from './StampBook';
import {SHARD_COUNT, WorldMap, type WorldHandle} from './WorldMap';
import './lookout.css';

type Modal = 'ash' | 'toolkit' | 'mailbox' | 'quests' | 'controls' | 'roulette' | 'computer' | null;

const titles: Record<Exclude<Modal, null>, string> = {
  ash: 'Meet Ash', toolkit: 'The Toolkit', mailbox: 'Mailbox', quests: 'Quest Log', controls: 'Controls', roulette: 'Surprise cartridge', computer: 'Computer',
};

const konami = ['arrowup', 'arrowup', 'arrowdown', 'arrowdown', 'arrowleft', 'arrowright', 'arrowleft', 'arrowright', 'b', 'a'];

const typing = (t: EventTarget | null) => t instanceof Element && !!t.closest('input,textarea,select,[contenteditable]');

interface Props {
  won: number[];
  mastered: number[];
  finish: (...ids: number[]) => void;
  notify: (text: string) => void;
  navigate: (path: string) => void;
  openProject: (index: number) => void;
  sound: boolean;
  toggleSound: () => void;
  waiting: boolean;
  makeItRain: () => void;
  replayIntro: () => void;
}

export function Lookout({won, mastered, finish, notify, navigate, openProject, sound, toggleSound, waiting, makeItRain, replayIntro}: Props) {
  const reduced = useReducedMotion();
  const reveal = useReveal();
  const [filter, setFilter] = useState<Filter>('All projects');
  const [query, setQuery] = useState('');
  const [modal, setModal] = useState<Modal>(null);
  const [section, setSection] = useState<'world' | 'arcade'>('world');
  const [shards, setShards, shardsRef] = usePersisted('ash-shards', () => loadIds('ash-shards', n => n >= 0 && n < SHARD_COUNT));
  const [wishes, setWishes, wishesRef] = usePersisted('ash-wishes', () => Number(storage.read('ash-wishes')) || 0);
  const [, setPets, petsRef] = usePersisted('ash-pets', () => Number(storage.read('ash-pets')) || 0);
  const [spin, setSpin] = useState({index: 0, done: true});
  const spinTimer = useRef(0);
  const [warp, setWarp] = useState<{x: number; y: number} | null>(null);
  const warpTimer = useRef(0);
  const world = useRef<WorldHandle>(null);
  const directory = useRef<HTMLElement>(null);
  const stamps = useRef<HTMLElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const taps = useRef<number[]>([]);
  const code = useRef(0);
  const {level, rank, into, size, xp} = levelInfo(won.length);

  const behavior: ScrollBehavior = reduced ? 'auto' : 'smooth';
  const scrollTo = (el: HTMLElement | null) => el?.scrollIntoView({behavior, block: 'start'});
  const showMap = () => window.scrollTo({top: 0, behavior});

  function closeModal() {
    // Close first so the browser restores focus before we scroll anywhere else.
    dialog.current?.close();
    window.clearTimeout(spinTimer.current);
    setModal(null);
  }

  /* The portal swallows the screen, then Pinefall loads behind it. */
  function enterPinefall(x = window.innerWidth / 2, y = window.innerHeight / 2) {
    if (reduced) { navigate('/pinefall'); return; }
    if (warp) return;
    sfx('portal');
    setWarp({x, y});
    warpTimer.current = window.setTimeout(() => navigate('/pinefall'), 660);
  }

  function goDirectory(next: Filter) {
    finish(Q.arcade);
    setFilter(next);
    setQuery('');
    scrollTo(directory.current);
  }

  function onStation(id: StationId) {
    if (id === 'arcade') return goDirectory('All projects');
    if (id === 'workshop') return goDirectory('Workshop');
    if (id === 'computer') { sfx('select'); setModal('computer'); return; }
    if (id === 'cat') {
      const pets = petsRef.current + 1;
      setPets(pets);
      sfx('pet');
      if (won.includes(Q.cat)) notify(pets < 5 ? '♥ The cat purrs.' : '♥ The cat purrs. Loudly.');
      finish(...(pets >= 5 ? [Q.cat, Q.catFriend] : [Q.cat]));
      return;
    }
    sfx('select');
    finish(id === 'ash' ? Q.meetAsh : id === 'toolkit' ? Q.toolkit : Q.mailbox);
    setModal(id);
  }

  function onShard(index: number) {
    if (shardsRef.current.includes(index)) return;
    const next = [...shardsRef.current, index];
    setShards(next);
    sfx('collect');
    if (next.length === SHARD_COUNT) finish(Q.shards);
    else notify(`Pixel shard found · ${next.length}/${SHARD_COUNT}`);
  }

  function onWish() {
    const total = wishesRef.current + 1;
    setWishes(total);
    sfx('wish');
    if (total >= 3 && !won.includes(Q.wishes)) finish(Q.wishes);
    else notify(total < 3 ? `Wish caught · ${total}/3` : '✦ Wish made.');
  }

  function unlockSecret() {
    makeItRain();
    sfx('levelUp');
    if (won.includes(Q.secret)) notify('✦ Star shower!');
    finish(Q.secret);
  }

  function pickQuest(index: number) {
    if (modal) closeModal();
    const target = quests[index].target;
    switch (target.to) {
      case 'station': showMap(); world.current?.visit(target.id); break;
      case 'project': openProject(target.index); break;
      case 'filter': goDirectory(target.filter); break;
      case 'stamps': scrollTo(stamps.current); break;
      case 'map': showMap(); notify(target.hint); break;
      case 'pinefall': enterPinefall(); break;
    }
  }

  function startQuest() {
    if (!won.includes(Q.meetAsh)) { world.current?.visit('ash'); return; }
    const next = quests.findIndex((q, i) => !won.includes(i) && !q.secret);
    if (next < 0) setModal('quests');
    else pickQuest(next);
  }

  function brandClick() {
    const now = Date.now();
    taps.current = [...taps.current.filter(t => now - t < 4000), now];
    if (taps.current.length >= 7) {
      taps.current = [];
      unlockSecret();
    }
    showMap();
  }

  /* A little slot machine that lands on a random project. */
  function surprise() {
    window.clearTimeout(spinTimer.current);
    setModal('roulette');
    let final = Math.floor(Math.random() * cards.length);
    if (final === spin.index) final = (final + 1) % cards.length;
    if (reduced) { setSpin({index: final, done: true}); return; }
    let step = 0;
    const roll = () => {
      step++;
      if (step >= 14) { setSpin({index: final, done: true}); sfx('collect'); return; }
      setSpin({index: Math.floor(Math.random() * cards.length), done: false});
      sfx('tick');
      spinTimer.current = window.setTimeout(roll, 50 + step * step * 1.1);
    };
    roll();
  }

  useEffect(() => () => {
    window.clearTimeout(spinTimer.current);
    window.clearTimeout(warpTimer.current);
  }, []);

  useEffect(() => {
    const el = dialog.current!;
    if (modal && modal !== 'computer' && !el.open) {
      el.showModal();
      window.dispatchEvent(new Event('lk-raise'));
    } else if ((!modal || modal === 'computer') && el.open) el.close();
  }, [modal]);

  useEffect(() => {
    const pop = () => setModal(null);
    window.addEventListener('popstate', pop);
    if (location.hash === '#project-directory') requestAnimationFrame(() => directory.current?.scrollIntoView({block: 'start'}));
    const spy = new IntersectionObserver(([entry]) => setSection(entry.isIntersecting ? 'arcade' : 'world'), {rootMargin: '-45% 0px -50% 0px'});
    spy.observe(directory.current!);
    return () => {
      window.removeEventListener('popstate', pop);
      spy.disconnect();
    };
  }, []);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (waiting || e.ctrlKey || e.metaKey || e.altKey || typing(e.target)) return;
      const k = e.key.toLowerCase();
      code.current = k === konami[code.current] ? code.current + 1 : k === konami[0] ? (code.current === 2 ? 2 : 1) : 0;
      if (code.current === konami.length) {
        code.current = 0;
        unlockSecret();
      }
      if (modal) return;
      if (e.key === '?') setModal('controls');
      else if (k === 'm') toggleSound();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });

  const soundIcon = sound ? <Volume2 size={18}/> : <VolumeX size={18}/>;

  return (
    <div className={`lk${waiting ? ' is-waiting' : ''}`} inert={waiting}>
      <header className="lk-top">
        <div className="lk-shell lk-topin">
          <button type="button" className="lk-brand" onClick={brandClick} aria-label="ASH.DEV, back to the top"><Pixel id={6}/>ASH<span>.DEV</span></button>
          <nav className="lk-nav" aria-label="Main">
            <button type="button" aria-current={section === 'world' && modal !== 'quests'} onClick={showMap}><MapIcon size={16}/>World</button>
            <button type="button" aria-current={section === 'arcade' && modal !== 'quests'} onClick={() => goDirectory('All projects')}><Gamepad2 size={16}/>Arcade</button>
            <button type="button" aria-current={modal === 'computer'} onClick={() => setModal('computer')}><Monitor size={16}/>Computer</button>
            <button type="button" aria-current={modal === 'quests'} onClick={() => setModal('quests')}><BookOpen size={16}/>Quest log</button>
          </nav>
          <div className="lk-topright">
            <button type="button" className="lk-hud" onClick={() => setModal('quests')} aria-label={`Level ${level} ${rank}, ${xp} XP. Open quest log`}>
              <span className="lk-badge" key={level}><small>LV</small><b>{level}</b></span>
              <span className="lk-hud-info">
                <span><b>{rank}</b><em>{xp} XP</em></span>
                <span className="lk-bar"><i style={{width: `${into / size * 100}%`}}/></span>
              </span>
            </button>
            <button type="button" className="lk-icon lk-sound" aria-label={sound ? 'Mute sound' : 'Enable sound'} aria-pressed={sound} onClick={toggleSound}>{soundIcon}</button>
          </div>
        </div>
      </header>

      <main className="lk-shell">
        <div className="lk-crumb">
          <Compass size={15}/> ADVENTURE MODE <ChevronRight size={13}/> <span>THE LOOKOUT</span>
          <span className="lk-online"><i/> WORLD ONLINE</span>
        </div>

        <div className="lk-worldgrid">
          <WorldMap ref={world} paused={waiting || modal !== null} won={won} shards={shards} wishes={wishes} onStation={onStation} onShard={onShard} onWish={onWish} onControls={() => setModal('controls')}>
            <span className="lk-kicker">✦ PLAYER ONE · LV {level}</span>
            <h1><span>ASH’S</span><em>WORLD</em></h1>
            <p>A playable portfolio.<br/>Explore, play, and earn XP.</p>
            <div className="lk-cta">
              <button type="button" className="lk-btn" onClick={startQuest}>{won.length ? 'CONTINUE QUEST' : 'START QUEST'} <ChevronRight size={17}/></button>
              <button type="button" className="lk-btn lk-btn-ghost" onClick={() => goDirectory('All projects')}>PROJECTS <ArrowDown size={15}/></button>
            </div>
          </WorldMap>
          <QuestLog won={won} onPick={pickQuest} onOpen={() => setModal('quests')}/>
        </div>

        <a className="lk-portal lk-reveal" ref={reveal} href="/pinefall" onClick={e => {
          if (!plainClick(e)) return;
          e.preventDefault();
          const box = e.currentTarget.getBoundingClientRect();
          enterPinefall(e.clientX || box.left + box.width / 2, e.clientY || box.top + box.height / 2); // keyboard clicks report 0,0
        }}>
          <img src="/art/pinefall.webp" alt="" loading="lazy" decoding="async"/>
          <span className="lk-portal-copy">
            <span className="lk-portal-badge">✦ 3D OPEN WORLD</span>
            <strong>Pinefall · Open World</strong>
            <small>Explore the valley on foot, by rover, or on horseback.</small>
          </span>
          <span className="lk-portal-enter"><span className="lk-ring" aria-hidden="true"/>ENTER PORTAL <ArrowUpRight size={18}/></span>
        </a>

        <StampBook ref={stamps} mastered={mastered} onOpen={openProject}/>

        <Directory ref={directory} mastered={mastered} filter={filter} setFilter={setFilter} query={query} setQuery={setQuery} onOpen={openProject} onSurprise={surprise}/>

        <footer className="lk-footer">
          <span>ASH.DEV &nbsp;/&nbsp; A PLAYABLE PORTFOLIO</span>
          <span className="lk-saved"><Check size={13}/> Progress saves on this device</span>
          <span className="lk-footer-actions">
            <button type="button" onClick={replayIntro}><RotateCcw size={12}/> Replay intro</button>
            <button type="button" onClick={showMap}>BACK TO THE LOOKOUT ↑</button>
          </span>
        </footer>
      </main>

      <nav className="lk-tabbar" aria-label="Quick navigation">
        <button type="button" aria-current={section === 'world' && modal !== 'quests'} onClick={showMap}><MapIcon size={19}/>World</button>
        <button type="button" aria-current={section === 'arcade' && modal !== 'quests'} onClick={() => goDirectory('All projects')}><Gamepad2 size={19}/>Arcade</button>
        <button type="button" aria-current={modal === 'quests'} onClick={() => setModal('quests')}><BookOpen size={19}/>Quests <em>{won.length}/{quests.length}</em></button>
        <button type="button" aria-pressed={sound} onClick={toggleSound}>{soundIcon}Sound</button>
      </nav>

      {modal === 'computer' && (
        <ComputerModal
          won={won}
          shards={shards}
          level={level}
          xp={xp}
          onClose={closeModal}
          onOpenProject={openProject}
          onEnterPinefall={enterPinefall}
          onOpenStation={id => setModal(id)}
          onGoDirectory={goDirectory}
        />
      )}
      <dialog ref={dialog} className={`lk-dialog${modal ? ` lk-dialog-${modal}` : ''}`} aria-labelledby="lk-dialog-title" onCancel={e => { e.preventDefault(); closeModal(); }} onClick={e => { if (e.target === e.currentTarget) closeModal(); }}>
        {modal && modal !== 'computer' && (
          <>
            <div className="lk-dialog-head">
              <h2 id="lk-dialog-title">{titles[modal]}</h2>
              <button type="button" className="lk-icon" aria-label="Close" onClick={closeModal}><X size={19}/></button>
            </div>
            <div className="lk-dialog-body">
              {modal === 'ash' && (
                <>
                  <div className="lk-talk">
                    <span className="lk-portrait" aria-hidden="true"/>
                    <div>
                      <span className="lk-nameplate">ASH</span>
                      <Typewriter text="Hey, I’m Ash! I build playful websites, apps, and small worlds for the web. My favorite projects start with a rough sketch and a late-night playlist."/>
                    </div>
                  </div>
                  <div className="lk-choices">
                    <button type="button" onClick={() => { closeModal(); goDirectory('All projects'); }}>Show me the arcade</button>
                    <button type="button" onClick={() => { finish(Q.toolkit); setModal('toolkit'); }}>What’s in your toolkit?</button>
                    <button type="button" onClick={() => { finish(Q.mailbox); setModal('mailbox'); }}>How do I reach you?</button>
                    <button type="button" onClick={() => { closeModal(); showMap(); world.current?.visit('cat'); }}>Can I pet your cat?</button>
                  </div>
                </>
              )}
              {modal === 'toolkit' && (
                <ul className="lk-inventory">
                  {([
                    [Code2, 'Frontend', 'React, TypeScript, Tailwind CSS', '#83f4ce'],
                    [Palette, 'Design', 'Figma, UI design, pixel art', '#ffd675'],
                    [Sparkles, 'Creative coding', 'Web Audio, animation, games', '#ff8fb1'],
                    [Bot, 'AI workflow', 'Prototyping and debugging', '#7fd6ff'],
                  ] as const).map(([Icon, name, detail, color], i) => (
                    <li key={name} style={{'--accent': color, '--i': i} as CSSProperties}>
                      <span><Icon size={24}/></span>
                      <strong>{name}</strong>
                      <small>{detail}</small>
                    </li>
                  ))}
                </ul>
              )}
              {modal === 'mailbox' && <Mailbox/>}
              {modal === 'quests' && (
                <>
                  <LevelCard done={won.length}/>
                  <p className="lk-dialog-note">{won.length} of {quests.length} quests complete · pick one to jump straight to it.</p>
                  <QuestList won={won} onPick={pickQuest}/>
                </>
              )}
              {modal === 'controls' && (
                <>
                  <dl className="lk-controls-list">
                    <div><dt><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> / arrows</dt><dd>Walk (hold to keep going)</dd></div>
                    <div><dt>Click / tap</dt><dd>Walk there, or visit a marker</dd></div>
                    <div><dt><kbd>E</kbd></dt><dd>Interact when you’re next to a marker</dd></div>
                    <div><dt><kbd>Space</kbd></dt><dd>Catch a falling star</dd></div>
                    <div><dt><kbd>M</kbd></dt><dd>Toggle sound</dd></div>
                    <div><dt><kbd>?</kbd> · <kbd>Esc</kbd></dt><dd>Controls · close windows</dd></div>
                  </dl>
                  <p className="lk-dialog-note">Arcade cabinets show their own keyboard and touch controls.</p>
                </>
              )}
              {modal === 'roulette' && (
                <div className={`lk-roulette${spin.done ? ' is-done' : ''}`} style={{'--accent': looks[spin.index][1]} as CSSProperties}>
                  <div className="lk-reel"><img key={spin.index} src={projectArt(spin.index)} alt=""/></div>
                  <small>{spin.done ? kindLabel[projectKind(spin.index)] : 'SHUFFLING CARTRIDGES…'}</small>
                  <h3 aria-live="polite">{spin.done ? cards[spin.index][0] : '• • •'}</h3>
                  <p>{spin.done ? descriptions[spin.index] : ' '}</p>
                  <div className="lk-cta">
                    <button type="button" className="lk-btn" disabled={!spin.done} onClick={() => openProject(spin.index)}><Play size={14} fill="currentColor"/> {projectKind(spin.index) === 'arcade' ? 'PLAY THIS' : 'OPEN THIS'}</button>
                    <button type="button" className="lk-btn lk-btn-ghost" disabled={!spin.done} onClick={surprise}><Dices size={16}/> SPIN AGAIN</button>
                  </div>
                </div>
              )}
            </div>
          </>
        )}
      </dialog>

      {warp && (
        <div className="lk-warp" style={{'--x': `${warp.x}px`, '--y': `${warp.y}px`} as CSSProperties} aria-hidden="true">
          <img src="/art/pinefall.webp" alt=""/>
        </div>
      )}
    </div>
  );
}

function Typewriter({text}: {text: string}) {
  const reduced = useReducedMotion();
  const [count, setCount] = useState(reduced ? text.length : 0);
  useEffect(() => {
    if (count >= text.length) return;
    const timer = window.setTimeout(() => setCount(count + 1), 18);
    return () => window.clearTimeout(timer);
  }, [count, text]);
  return (
    <p className="lk-typed" onClick={() => setCount(text.length)}>
      <span aria-hidden="true">{text.slice(0, count)}<span className="lk-untyped">{text.slice(count)}</span></span>
      <span className="sr-only">{text}</span>
    </p>
  );
}

function Mailbox() {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText('hello@ash.dev');
      setCopied(true);
    } catch {
      window.prompt('Copy Ash’s address:', 'hello@ash.dev');
    }
  }
  return (
    <div className="lk-letter">
      <span className="lk-envelope" aria-hidden="true"><Mail size={46}/></span>
      <p>Have a project in mind or just want to say hi?</p>
      <p className="lk-address">hello@ash.dev</p>
      <div className="lk-cta">
        <a className="lk-btn" href="mailto:hello@ash.dev">EMAIL ASH <Mail size={16}/></a>
        <button type="button" className="lk-btn lk-btn-ghost" onClick={copy}>{copied ? <><Check size={15}/> COPIED</> : <><Copy size={15}/> COPY ADDRESS</>}</button>
      </div>
    </div>
  );
}
