/** On-screen pieces for fights, crime and farming. */
import {useState} from 'react';
import {Crosshair, Heart, RotateCw, Shield, Star, Swords, Utensils, X} from 'lucide-react';
import {CROPS, GOODS, JOBS, SHOPS, WEAPON_ORDER, WEAPONS, type ShopId} from './arsenal';
import type {MayhemHud} from './mayhem';
import {Hold} from '../worldControls';

export type BannerState = {id: number; title: string; note?: string; tone: 'bad' | 'good' | 'law'};

function blur(e: {currentTarget: HTMLElement}) {
  e.currentTarget.blur();
}

export function FightHud({fight, coins, onCycle, onEat, onSeed, onReload}: {
  fight: MayhemHud; coins: number; onCycle: () => void; onEat: () => void; onSeed: () => void; onReload: () => void;
}) {
  return <>
    {fight.stars > 0 && <div className="pine-stars" data-hidden={!fight.seen} aria-label={`Wanted level ${fight.stars} of 6${fight.seen ? '' : ', out of sight'}`}>
      {Array.from({length: 6}, (_, i) => <Star key={i} size={17} data-on={i < fight.stars}/>)}
      {!fight.seen && <small>LYING LOW</small>}
    </div>}
    <section className="pine-fight" aria-label="Health and weapon">
      <div className="pine-bar" data-kind="hp" data-low={fight.hp <= 30}><Heart size={12}/><i style={{width: `${fight.hp}%`}}/><b>{fight.hp}</b></div>
      {fight.armor > 0 && <div className="pine-bar" data-kind="armor"><Shield size={12}/><i style={{width: `${fight.armor}%`}}/><b>{fight.armor}</b></div>}
      <div className="pine-gear">
        <button type="button" onClick={e => (blur(e), onCycle())} title="Next weapon (Q)" aria-label={`Weapon: ${fight.weaponName}. Next weapon`}>
          <Swords size={13}/> {fight.weaponName}
        </button>
        {fight.clip !== null && <button type="button" className="pine-ammo" data-empty={!fight.clip} onClick={e => (blur(e), onReload())} title="Reload (R)" aria-label="Reload">
          {fight.reloading ? <RotateCw size={13} className="pine-spin"/> : <><b>{fight.clip}</b>/{fight.reserve}</>}
        </button>}
      </div>
      <div className="pine-purse">
        <span className="pine-coins">{coins} coins</span>
        {fight.food > 0 && <button type="button" onClick={e => (blur(e), onEat())} title="Eat (H)" aria-label={`Eat, ${fight.food} in the pantry`}><Utensils size={12}/> {fight.food}</button>}
        {fight.bed && <button type="button" onClick={e => (blur(e), onSeed())} title="Change seed (X)">Seed: {CROPS[fight.bed.crop].name} ×{fight.bed.count}</button>}
      </div>
    </section>
    {fight.arrest > 0 && <div className="pine-progress" data-tone="law" role="status"><span>Don’t move… you’re being arrested</span><i style={{width: `${fight.arrest * 100}%`}}/></div>}
    {fight.holdup && <div className="pine-progress" role="status"><span>{fight.holdup.label}…</span><i style={{width: `${Math.min(1, fight.holdup.progress) * 100}%`}}/></div>}
  </>;
}

/** Fire and switch buttons for thumbs, hidden on mouse-and-keyboard screens. */
export function TouchFight({fight, ride, press, cycle, leftHanded}: {fight: MayhemHud; ride: boolean; press: (on: boolean) => void; cycle: () => void; leftHanded: boolean}) {
  return <div className="pine-combat-touch" data-ride={ride} data-handed={leftHanded ? 'left' : 'right'}>
    <Hold label={fight.gun ? `Fire the ${fight.weaponName}` : `Attack with ${fight.weaponName}`} kind="pine-fire" press={press}>
      {fight.gun ? <Crosshair size={24}/> : <Swords size={23}/>}<span>{fight.gun ? 'FIRE' : 'HIT'}</span>
    </Hold>
    <button type="button" className="pine-touch-key pine-swap" onClick={cycle} aria-label="Next weapon">
      <RotateCw size={16}/><span>{fight.weaponName.split(' ')[0].toUpperCase()}</span>
    </button>
  </div>;
}

export function Banner({banner}: {banner: BannerState}) {
  return <div key={banner.id} className="pine-banner" data-tone={banner.tone} role="status">
    <strong>{banner.title}</strong>{banner.note && <span>{banner.note}</span>}
  </div>;
}

export function ShopPanel({shop, fight, coins, buy, close}: {shop: ShopId; fight: MayhemHud; coins: number; buy: (id: string) => string; close: () => void}) {
  const [said, say] = useState('');
  const info = SHOPS.find(s => s.id === shop)!;
  return <article className="world3d-paper pine-shop" role="dialog" aria-modal="true" aria-label={info.name} onClick={e => e.stopPropagation()}>
    <header><div><span>{info.clerk} behind the counter</span><h2>{info.name}</h2></div><button autoFocus aria-label="Leave shop" onClick={close}><X size={20}/></button></header>
    <p className="pine-shop-purse" role="status"><b>{coins} coins</b>{said && <> · {said}</>}</p>
    <ul>{GOODS.filter(g => g.shop === shop).map(g => {
      const owned = !!g.weapon && fight.weapons.includes(g.weapon);
      return <li key={g.id}><div><b>{g.title}</b><small>{g.note}</small></div>
        <button type="button" disabled={owned || coins < g.price} onClick={() => say(buy(g.id))}>{owned ? 'Owned' : `${g.price}c`}</button></li>;
    })}</ul>
    <p><small>{shop === 'arms' ? 'Holding a weapon at the counter turns this into a holdup.' : 'Sell what you grow to Ivo at Northbridge Market.'}</small></p>
  </article>;
}

export function TroubleLog({fight}: {fight: MayhemHud}) {
  const {stats, produce, seeds, weapons} = fight;
  return <>
    <section><h3>Jobs on the side</h3>{Object.entries(JOBS).map(([id, job]) => <p key={id}>{fight.jobs.includes(id as keyof typeof JOBS) ? '✓' : '○'} <b>{job.title}</b> · {job.note} <small>+{job.reward}c</small></p>)}
      <small>{stats.knockouts} knocked out · {stats.raids} camps cleared · {stats.busted} arrests</small></section>
    <section><h3>Pantry and seed bag</h3>
      <small>Harvest: {produce.carrot} carrots · {produce.potato} potatoes · {produce.corn} corn · {produce.pumpkin} pumpkins · {produce.egg} eggs</small><br/>
      <small>Seeds: {seeds.carrot} carrot · {seeds.potato} potato · {seeds.corn} corn · {seeds.pumpkin} pumpkin</small></section>
    <section><h3>Arsenal</h3><small>{WEAPON_ORDER.filter(w => weapons.includes(w)).map(w => `${WEAPON_ORDER.indexOf(w) + 1} ${WEAPONS[w].name}`).join(' · ')}</small>
      <p>Police only react to crimes someone sees or hears. Knock out a witness before they finish calling, or get out of sight and lie low.</p></section>
  </>;
}

const DOT: Record<MayhemHud['dots'][number]['kind'], string> = {law: '#57a5ff', camp: '#ff6b57', raider: '#ff9a3d', shop: '#ffd75e'};

export function MapDots({fight, big}: {fight: MayhemHud; big: boolean}) {
  const size = big ? 6 : 11;
  return <>{fight.dots.map((d, i) => d.kind === 'camp'
    ? <path key={i} d={`M${d.x} ${d.z - size} L${d.x + size} ${d.z + size * .8} L${d.x - size} ${d.z + size * .8}Z`} fill={DOT.camp} stroke="#2b120d" strokeWidth="2"/>
    : d.kind === 'shop'
      ? <rect key={i} x={d.x - size * .7} y={d.z - size * .7} width={size * 1.4} height={size * 1.4} fill={DOT.shop} stroke="#3a2a0c" strokeWidth="2"/>
      : <circle key={i} cx={d.x} cy={d.z} r={size * .8} fill={DOT[d.kind]} stroke="#0b1830" strokeWidth="2" className={d.kind === 'law' ? 'pine-dot-law' : undefined}/>)}</>;
}
