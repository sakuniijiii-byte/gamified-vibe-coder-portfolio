import {lazy, Suspense, useCallback, useEffect, useRef, useState} from 'react';
import {Arcade, arcade} from './arcade';
import {Cafe, Outfitter, Plotline} from './sites';
import {Synth, Paint} from './studios';
import {ExpansionGame} from './expansionGames';
import {ExpansionTool} from './expansionTools';
import {ProjectPage, projectSlug, projectURL} from './projectPage';
import {cards, descriptions} from './catalog';
import {levelInfo, Q, quests, XP_PER_QUEST} from './quests';
import {beep, setSoundEnabled, sfx} from './lookout/audio';
import {Celebrations, type LevelUp, type Toast} from './lookout/Celebrations';
import {loadIds, storage, usePersisted} from './lookout/hooks';
import {Intro, type IntroTarget} from './lookout/Intro';
import {Lookout} from './lookout/Lookout';

const OpenWorld = lazy(() => import('./openWorld'));

function routeFromURL() {
  const parts = location.pathname.split('/').filter(Boolean);
  const index = parts[0] === 'projects' ? cards.findIndex(([name]) => projectSlug(name) === parts[1]) : -1;
  return {index, guide: index >= 0 && parts[2] === 'guide', world: parts[0] === 'pinefall'};
}

/* The intro greets first-time arrivals at the lookout, once per browser session. Deep links skip it. */
function shouldPlayIntro(route: ReturnType<typeof routeFromURL>) {
  return route.index < 0 && !route.world && location.hash !== '#project-directory' && !storage.read('ash-intro-seen', true);
}

export default function App() {
  const [route, setRoute] = useState(routeFromURL);
  const [won, setWon, wonRef] = usePersisted('ash-quests', () => loadIds('ash-quests', n => n >= 0 && n < quests.length));
  const [mastered, setMastered, masteredRef] = usePersisted('ash-expedition', () => loadIds('ash-expedition', i => i >= 10 && i < 30));
  const [sound, setSound] = useState(false);
  const [intro, setIntro] = useState<'playing' | 'revealing' | null>(() => shouldPlayIntro(route) ? 'playing' : null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [levelUp, setLevelUp] = useState<LevelUp | null>(null);
  const [rain, setRain] = useState(0);
  const toastId = useRef(0);

  function addToast(toast: Omit<Toast, 'id'>) {
    const id = ++toastId.current;
    // A new hint replaces the previous one; quest and stamp popups stack.
    setToasts(list => [...list.filter(t => toast.kind !== 'info' || t.kind !== 'info'), {...toast, id}].slice(-3));
  }
  const notify = (text: string) => addToast({kind: 'info', title: text});
  const expireToast = useCallback((id: number) => setToasts(list => list.filter(t => t.id !== id)), []);
  const clearLevelUp = useCallback(() => setLevelUp(null), []);

  function finish(...ids: number[]) {
    const earned = [...new Set(ids)].filter(i => !wonRef.current.includes(i));
    if (!earned.length) return;
    const before = levelInfo(wonRef.current.length).level;
    const next = [...wonRef.current, ...earned];
    setWon(next);
    addToast({kind: 'quest', title: earned.length === 1 ? quests[earned[0]].name : `${earned.length} quests complete`, detail: `+${earned.length * XP_PER_QUEST} XP`});
    const after = levelInfo(next.length);
    if (after.level > before) {
      setLevelUp({id: Date.now(), level: after.level, rank: after.rank});
      sfx('levelUp');
    } else sfx('quest');
  }

  function master(i: number) {
    if (masteredRef.current.includes(i)) return;
    const next = [...masteredRef.current, i];
    setMastered(next);
    const game = i < 20;
    const count = next.filter(n => game ? n < 20 : n >= 20).length;
    addToast({kind: 'stamp', title: `${cards[i][0]} cleared`, detail: `${next.length}/20 expedition stamps`});
    finish(
      game ? Q.firstClear : Q.useful,
      ...(game ? [Q.playCabinet, Q.highScore] : []),
      ...(count >= 5 ? [game ? Q.explorer : Q.regular] : []),
      ...(next.length === 20 ? [Q.expedition] : []),
    );
  }

  function navigate(path: string) {
    if (location.pathname + location.hash !== path) history.pushState(null, '', path);
    setRoute(routeFromURL());
    window.scrollTo(0, 0);
  }

  function openProject(i: number) {
    sfx('select');
    navigate(projectURL(cards[i][0]));
  }

  function toggleSound() {
    const next = !sound;
    setSoundEnabled(next);
    setSound(next);
    if (next) sfx('select');
  }

  function introCovered(target: IntroTarget) {
    storage.write('ash-intro-seen', '1', true);
    setIntro('revealing');
    if (target === 'projects') {
      finish(Q.arcade);
      document.getElementById('project-directory')?.scrollIntoView({block: 'start'});
    }
  }

  function replayIntro() {
    window.scrollTo(0, 0);
    setIntro('playing');
  }

  useEffect(() => {
    const pop = () => setRoute(routeFromURL());
    window.addEventListener('popstate', pop);
    return () => window.removeEventListener('popstate', pop);
  }, []);

  useEffect(() => {
    const i = route.index;
    if (i >= 0) finish(...(i === 8 || i === 9 ? [Q.arcade, Q.liveDemo, Q.studio] : cards[i][2] ? [Q.arcade] : [Q.arcade, Q.liveDemo]));
    if (route.world) finish(Q.pinefall);
  }, [route.index, route.world]);

  const demo = route.index;
  const onLookout = demo < 0 && !route.world;
  let page;

  if (route.world) {
    page = (
      <Suspense fallback={<main className="lk-loading"><img src="/art/pinefall.webp" alt=""/><p>Entering Pinefall…</p></main>}>
        <OpenWorld/>
      </Suspense>
    );
  } else if (demo >= 0) {
    const spec = arcade[cards[demo][2]];
    page = (
      <ProjectPage key={demo} index={demo} name={cards[demo][0]} genre={cards[demo][1]} description={descriptions[demo]} isGame={Boolean(cards[demo][2])} sound={sound} toggleSound={toggleSound} stamped={mastered.includes(demo)} guide={route.guide} onGuide={v => navigate(projectURL(cards[demo][0]) + (v ? '/guide' : ''))} onReturn={() => navigate('/#project-directory')}>
        {spec && <Arcade key={spec.id} spec={spec} sfx={beep} onPlay={() => finish(...(demo === 6 || demo === 7 ? [Q.playCabinet, Q.newCabinet] : [Q.playCabinet]))} onScore={() => finish(Q.highScore)}/>}
        {demo === 3 && <Cafe/>}
        {demo === 4 && <Outfitter/>}
        {demo === 5 && <Plotline/>}
        {demo === 8 && <Synth/>}
        {demo === 9 && <Paint/>}
        {demo >= 10 && demo < 20 && <ExpansionGame key={demo} id={cards[demo][2]} onComplete={() => master(demo)}/>}
        {demo >= 20 && <ExpansionTool key={demo} index={demo - 20} onComplete={() => master(demo)}/>}
      </ProjectPage>
    );
  } else {
    page = <Lookout won={won} mastered={mastered} finish={finish} notify={notify} navigate={navigate} openProject={openProject} sound={sound} toggleSound={toggleSound} waiting={intro === 'playing'} makeItRain={() => setRain(n => n + 1)} replayIntro={replayIntro}/>;
  }

  const level = levelInfo(won.length);

  return (
    <>
      {page}
      {intro && onLookout && (
        <Intro
          save={won.length ? {level: level.level, rank: level.rank, done: won.length, total: quests.length} : null}
          sound={sound}
          onToggleSound={toggleSound}
          onCovered={introCovered}
          onDone={() => setIntro(null)}
        />
      )}
      {/* Stays mounted across routes so popups survive navigation. Pinefall has its own HUD, so hold them there. */}
      <Celebrations toasts={route.world ? [] : toasts} onExpire={expireToast} levelUp={route.world ? null : levelUp} onLevelUpDone={clearLevelUp} rain={rain}/>
    </>
  );
}
