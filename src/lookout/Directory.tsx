import type {CSSProperties, PointerEvent, Ref} from 'react';
import {Dices, Gamepad2, Play, Search} from 'lucide-react';
import {cards, descriptions, kindLabel, looks, projectKind} from '../catalog';
import {projectArt} from '../projectArt';
import {projectURL} from '../projectPage';
import type {Filter} from '../quests';
import {plainClick, useReducedMotion, useReveal} from './hooks';

const filters: Filter[] = ['All projects', 'New', 'Games', 'Workshop', 'Interactive demos'];

interface Props {
  ref?: Ref<HTMLElement>;
  mastered: number[];
  filter: Filter;
  setFilter: (filter: Filter) => void;
  query: string;
  setQuery: (query: string) => void;
  onOpen: (index: number) => void;
  onSurprise: () => void;
}

export function Directory({ref, mastered, filter, setFilter, query, setQuery, onOpen, onSurprise}: Props) {
  const reveal = useReveal();
  const reduced = useReducedMotion();
  const needle = query.trim().toLowerCase();
  const visible = cards.map((card, i) => ({card, i})).filter(({card, i}) =>
    (filter === 'All projects' || (filter === 'New' && i >= 10) || (filter === 'Games' ? !!card[2] : filter === 'Workshop' ? i >= 20 : filter === 'Interactive demos' && !card[2] && i < 20))
    && `${card[0]} ${card[1]} ${descriptions[i]}`.toLowerCase().includes(needle));

  function tilt(e: PointerEvent<HTMLAnchorElement>) {
    if (reduced || e.pointerType !== 'mouse') return;
    const el = e.currentTarget;
    const box = el.getBoundingClientRect();
    const x = (e.clientX - box.left) / box.width;
    const y = (e.clientY - box.top) / box.height;
    el.style.setProperty('--rx', `${((.5 - y) * 7).toFixed(2)}deg`);
    el.style.setProperty('--ry', `${((x - .5) * 9).toFixed(2)}deg`);
    el.style.setProperty('--gx', `${(x * 100).toFixed(1)}%`);
    el.style.setProperty('--gy', `${(y * 100).toFixed(1)}%`);
  }

  function untilt(e: PointerEvent<HTMLAnchorElement>) {
    for (const name of ['--rx', '--ry', '--gx', '--gy']) e.currentTarget.style.removeProperty(name);
  }

  return (
    <section className="lk-directory" id="project-directory" ref={ref} aria-labelledby="lk-directory-title">
      <div className="lk-colhead lk-reveal" ref={reveal}>
        <div>
          <div className="lk-eyebrow"><Gamepad2 size={16}/> PROJECT DIRECTORY <span className="lk-count">{visible.length}/{cards.length} PROJECTS</span></div>
          <h2 id="lk-directory-title">Choose your next play.</h2>
        </div>
        <div className="lk-controls">
          <div className="lk-searchrow">
            <label className="lk-search">
              <Search size={15}/>
              <input type="search" placeholder="Search projects…" aria-label="Search projects" value={query} onChange={e => setQuery(e.target.value)}/>
            </label>
            <button type="button" className="lk-surprise" onClick={onSurprise}><Dices size={16}/> Surprise me</button>
          </div>
          <div className="lk-filters" role="group" aria-label="Filter projects">
            {filters.map(name => <button type="button" key={name} aria-pressed={filter === name} onClick={() => setFilter(name)}>{name}</button>)}
          </div>
        </div>
      </div>

      {!visible.length && (
        <p className="lk-empty">No projects match. <button type="button" onClick={() => { setQuery(''); setFilter('All projects'); }}>Clear search and filters</button></p>
      )}

      <div className="lk-cards">
        {visible.map(({card: [name, genre], i}, order) => {
          const kind = projectKind(i);
          const cleared = mastered.includes(i);
          return (
            <a key={name} ref={reveal} className="lk-card lk-reveal" href={projectURL(name)} style={{'--accent': looks[i][1], '--delay': `${(order % 4) * 70}ms`} as CSSProperties} onClick={e => { if (plainClick(e)) { e.preventDefault(); onOpen(i); } }} onPointerMove={tilt} onPointerLeave={untilt}>
              <div className="lk-card-art">
                <img src={projectArt(i)} alt="" loading={order < 4 ? 'eager' : 'lazy'} decoding="async"/>
                <span className="lk-card-genre">{genre}</span>
                {cleared && <span className="lk-card-cleared">✓ CLEARED</span>}
                <span className="lk-card-cta" aria-hidden="true"><Play size={12} fill="currentColor"/>{kind === 'arcade' ? 'PLAY' : 'OPEN'}</span>
              </div>
              <div className="lk-card-body">
                <div className="lk-card-meta"><small>{kindLabel[kind]}</small><b aria-hidden="true">#{String(i + 1).padStart(2, '0')}</b></div>
                <h3>{name}</h3>
                <p>{descriptions[i]}</p>
              </div>
            </a>
          );
        })}
      </div>
    </section>
  );
}
