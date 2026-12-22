import {BookOpen, Check, ChevronRight, Lock, Star} from 'lucide-react';
import {levelInfo, Q, quests, XP_PER_QUEST} from '../quests';
import {Sprite} from './sprites';

export function LevelCard({done}: {done: number}) {
  const {level, rank, nextRank, into, size, toNext, maxed, xp} = levelInfo(done);
  return (
    <div className="lk-levelcard">
      <span className="lk-badge lk-badge-lg" key={level} aria-hidden="true"><small>LV</small><b>{level}</b></span>
      <div>
        <strong>{rank}</strong>
        <span className="lk-bar" role="progressbar" aria-label={`Level ${level} progress`} aria-valuemin={0} aria-valuemax={size} aria-valuenow={into}>
          <i style={{width: `${into / size * 100}%`}}/>
        </span>
        <small>{maxed ? `${xp} XP · every quest complete` : `${toNext} XP to ${nextRank}`}</small>
      </div>
    </div>
  );
}

/** Open quests first, then completed ones; picking any quest takes you to it. */
export function QuestList({won, onPick}: {won: number[]; onPick: (index: number) => void}) {
  const order = quests.map((_, i) => i).sort((a, b) => Number(won.includes(a)) - Number(won.includes(b)) || a - b);
  return (
    <ul className="lk-quests">
      {order.map(i => {
        const quest = quests[i];
        const done = won.includes(i);
        const hidden = quest.secret && !done;
        return (
          <li key={i}>
            <button type="button" className={`lk-quest${done ? ' is-done' : ''}`} onClick={() => onPick(i)}>
              <span className="lk-quest-icon" aria-hidden="true">{done ? <Check size={14} strokeWidth={3}/> : quest.secret ? <Lock size={12}/> : <Star size={13}/>}</span>
              <span className="lk-quest-text">
                <strong>{hidden ? '???' : quest.name}</strong>
                <small>{hidden ? 'Hidden quest. Some codes never die.' : quest.desc}</small>
              </span>
              <span className="lk-quest-xp">{done && <span className="sr-only">Completed, </span>}+{XP_PER_QUEST}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

export function QuestLog({won, onPick, onOpen}: {won: number[]; onPick: (index: number) => void; onOpen: () => void}) {
  let next = quests.findIndex((q, i) => !won.includes(i) && !q.secret);
  if (next < 0 && !won.includes(Q.secret)) next = Q.secret;
  const secretNext = next === Q.secret;
  return (
    <aside className="lk-journal" aria-label="Quest log">
      <header>
        <BookOpen size={17}/>
        <h2>QUEST LOG</h2>
        <span>{won.length}/{quests.length}</span>
      </header>
      <LevelCard done={won.length}/>
      {next >= 0 ? (
        <button type="button" className="lk-next" onClick={() => onPick(next)}>
          <span>
            <small>NEXT QUEST</small>
            <strong>{secretNext ? '???' : quests[next].name}</strong>
            <em>{secretNext ? 'One secret remains.' : quests[next].desc}</em>
          </span>
          <b>GO<ChevronRight size={14}/></b>
        </button>
      ) : (
        <div className="lk-next is-complete">
          <Sprite name="trophy" size={30}/>
          <span><small>LEGEND</small><strong>Every quest complete!</strong></span>
        </div>
      )}
      <div className="lk-journal-scroll">
        <QuestList won={won} onPick={onPick}/>
      </div>
      <button type="button" className="lk-journal-foot" onClick={onOpen}>✦ Open full quest log →</button>
    </aside>
  );
}
