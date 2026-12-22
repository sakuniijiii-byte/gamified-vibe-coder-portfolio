import type {CSSProperties, Ref} from 'react';
import {Check, Compass, Lock} from 'lucide-react';
import {cards, looks} from '../catalog';
import {projectArt} from '../projectArt';
import {projectURL} from '../projectPage';
import {plainClick, useReveal} from './hooks';

const rows = [{label: 'ARCADE', from: 10}, {label: 'WORKSHOP', from: 20}];

export function StampBook({ref, mastered, onOpen}: {ref?: Ref<HTMLElement>; mastered: number[]; onOpen: (index: number) => void}) {
  const reveal = useReveal();
  return (
    <section className="lk-stampbook" ref={ref} aria-labelledby="lk-stamps-title">
      <div className="lk-stampbook-inner lk-reveal" ref={reveal}>
        <header>
          <div>
            <span className="lk-eyebrow"><Compass size={15}/> WORLD 02 / EXPEDITION</span>
            <h2 id="lk-stamps-title">Arcade &amp; Workshop</h2>
            <p>Win rounds and put tools to work to earn expedition stamps.</p>
          </div>
          <div className="lk-stamp-total">
            <b>{mastered.length}</b><span>/20</span><small>STAMPS</small>
          </div>
        </header>
        {rows.map(row => {
          const ids = Array.from({length: 10}, (_, n) => row.from + n);
          return (
            <div className="lk-stamp-row" key={row.label}>
              <span className="lk-stamp-label">{row.label}<b>{ids.filter(i => mastered.includes(i)).length}/10</b></span>
              <ul>
                {ids.map(i => {
                  const got = mastered.includes(i);
                  const name = cards[i][0];
                  return (
                    <li key={i}>
                      <a className={`lk-stamp${got ? ' is-got' : ''}`} href={projectURL(name)} style={{'--accent': looks[i][1]} as CSSProperties} onClick={e => { if (plainClick(e)) { e.preventDefault(); onOpen(i); } }} aria-label={`${name}: ${got ? 'stamped' : 'not stamped yet'}`}>
                        <img src={projectArt(i)} alt="" loading="lazy" decoding="async"/>
                        <span aria-hidden="true">{got ? <Check size={11} strokeWidth={4}/> : <Lock size={10}/>}</span>
                        <em aria-hidden="true">{name}</em>
                      </a>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </div>
    </section>
  );
}
