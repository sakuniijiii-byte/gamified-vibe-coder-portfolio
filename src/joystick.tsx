import {useEffect,useRef,useState,type PointerEvent} from 'react';
export type Direction='left'|'right'|'up'|'down';
const vectors:Record<Direction,[number,number]>={left:[-1,0],right:[1,0],up:[0,-1],down:[0,1]};
export function Joystick({onDirection,horizontal=false,disabled=false}:{onDirection:(direction:Direction|null)=>void,horizontal?:boolean,disabled?:boolean}){
 const [xy,S]=useState([0,0]);const pointer=useRef<number|null>(null),previous=useRef<Direction|null>(null),callback=useRef(onDirection);callback.current=onDirection;
 function send(d:Direction|null){if(d!==previous.current){previous.current=d;callback.current(d)}}
 function end(){pointer.current=null;S([0,0]);send(null)}
 useEffect(()=>{const clear=()=>end();window.addEventListener('blur',clear);document.addEventListener('visibilitychange',clear);return()=>{window.removeEventListener('blur',clear);document.removeEventListener('visibilitychange',clear);send(null)}},[]);
 useEffect(()=>{if(disabled)end()},[disabled]);
 function move(e:PointerEvent<HTMLDivElement>){if(e.pointerId!==pointer.current)return;const r=e.currentTarget.getBoundingClientRect();const x=(e.clientX-r.left-r.width/2)/(r.width/2),y=horizontal?0:(e.clientY-r.top-r.height/2)/(r.height/2);const dist=Math.hypot(x,y),gain=Math.min(1,dist)/Math.max(.001,dist);S([x*gain*24,y*gain*24]);send(dist<.22?null:Math.abs(x)>Math.abs(y)?x>0?'right':'left':y>0?'down':'up')}
 return <div className={'virtual-stick'+(horizontal?' horizontal':'')} role="group" aria-label="Touch joystick" data-disabled={disabled} onPointerDown={e=>{if(disabled||pointer.current!==null||e.button!==0)return;e.preventDefault();pointer.current=e.pointerId;e.currentTarget.setPointerCapture(e.pointerId);move(e)}} onPointerMove={move} onPointerUp={e=>{if(pointer.current===e.pointerId)end()}} onPointerCancel={end} onLostPointerCapture={end}>
 {(horizontal?['left','right'] as const:['up','left','right','down'] as const).map(d=><button type="button" className={'stick-'+d} disabled={disabled} key={d} aria-label={`Joystick ${d}`} tabIndex={-1} onClick={e=>{if(e.detail!==0)return;S(vectors[d].map(v=>v*20));send(d);setTimeout(end,110)}}>{({left:'‹',right:'›',up:'⌃',down:'⌄'})[d]}</button>)}<i aria-hidden="true" style={{transform:`translate(${xy[0]}px, ${xy[1]}px)`}}/></div>
}
