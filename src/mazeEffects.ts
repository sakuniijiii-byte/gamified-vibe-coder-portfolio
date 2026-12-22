import {vistaGeometry} from './mazeVista';
type Particle={x:number,y:number,vx:number,vy:number,t:number,life:number,color:string,size:number};
export type EffectKind='dust'|'wall'|'relic'|'gate';
export class MazeEffects {
 private list:Particle[]=[];
 clear(){this.list=[]}
 fire(kind:EffectKind,x:number,y:number,n:number,first:boolean,color:string){if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;const [u,v]=first?[380,kind==='dust'?420:255]:vistaGeometry(n).project(x,y);const power=kind==='dust'?20:kind==='wall'?45:98,count=kind==='gate'?52:kind==='relic'?31:kind==='wall'?9:7;for(let i=0;i<count;i++){const a=Math.random()*Math.PI*2,s=power*(.25+Math.random()*.85),life=(kind==='dust'?.27:kind==='wall'?.35:.67)+Math.random()*.3;this.list.push({x:u+(Math.random()-.5)*9,y:v-4,vx:Math.cos(a)*s,vy:Math.sin(a)*s-(kind==='dust'?14:38),t:life,life,color,size:1+Math.random()*2.7})}if(this.list.length>120)this.list.splice(0,this.list.length-120)}
 get active(){return this.list.length>0}
 render(g:CanvasRenderingContext2D,dt:number){for(const p of this.list){p.t-=dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=96*dt;p.vx*=Math.exp(-2.2*dt);g.globalAlpha=Math.max(0,p.t/p.life);g.fillStyle=p.color;g.fillRect(Math.round(p.x),Math.round(p.y),p.size,p.size)}g.globalAlpha=1;this.list=this.list.filter(p=>p.t>0)}
}
