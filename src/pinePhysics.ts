export type Shape={x:number,z:number,r:number,h?:number,halfX?:number,halfZ?:number,y?:number};
export const FIXED_STEP=1/120;
const clip=(n:number,min:number,max:number)=>Math.max(min,Math.min(max,n));
const drift=(a:number,b:number,r:number,dt:number)=>b+(a-b)*Math.exp(-r*dt);
export function overlaps(body:Shape,x:number,z:number,r:number){
 if(body.halfX!==undefined&&body.halfZ!==undefined){const dx=Math.max(0,Math.abs(x-body.x)-body.halfX),dz=Math.max(0,Math.abs(z-body.z)-body.halfZ);return dx*dx+dz*dz<r*r}
 return (body.x-x)**2+(body.z-z)**2<(body.r+r)**2;
}
export interface Motor{speed:number;steer:number;lateral:number}
export function motorTick(m:Motor,throttle:number,turn:number,brake:boolean,grip:number,slope:number,dt:number){
 m.steer=drift(m.steer,turn,12,dt);
 const opposition=throttle*m.speed<0&&Math.abs(m.speed)>1;
 const a=brake?22:opposition?12:0;
 const rolling=(Math.abs(throttle)<.03?.72:.29)*(1.05-grip*.22);
 if(a){const q=Math.min(Math.abs(m.speed),a*dt);m.speed-=Math.sign(m.speed)*q}
 else {const max=throttle<0?8.2:24;const power=throttle*(throttle<0?6.1:10.7)*(1-.72*Math.min(1,Math.abs(m.speed)/max));m.speed+=(power-(rolling*m.speed+.008*m.speed*Math.abs(m.speed))-slope*7.2)*dt;if(!throttle&&Math.abs(m.speed)<.035)m.speed=0;m.speed=clip(m.speed,-8.2,24);}
 const yaw=m.steer*m.speed*.126/(1+Math.abs(m.speed)*.073)*grip;
 m.lateral=drift(m.lateral,-yaw*m.speed*(1-grip)*.25,grip*7+1,dt);
 return yaw;
}
export interface Air{y:number;v:number;grounded:boolean;buffer:number;grace:number}
export function jumpTick(a:Air,ground:number,jumpPressed:boolean,dt:number){
 if(jumpPressed)a.buffer=.125;else a.buffer=Math.max(0,a.buffer-dt);
 a.grace=a.grounded?.105:Math.max(0,a.grace-dt);
 if(a.buffer>0&&a.grace>0){a.v=5.7;a.buffer=0;a.grace=0;a.grounded=false}
 if(a.grounded&&ground>=a.y-.10){a.y=ground;a.v=0;return false}
 a.grounded=false;a.v-=15.9*dt;a.y+=a.v*dt;
 if(a.y<=ground&&a.v<=0){const landed=a.v<-2.1;a.y=ground;a.v=0;a.grounded=true;return landed}
 return false;
}

/** Probe along the camera boom at a consistent world-space interval. */
export function cameraClearance(distance:number,blocked:(distance:number)=>boolean){
 const steps=Math.ceil(distance/.3);
 for(let i=1;i<=steps;i++){
  const at=distance*i/steps;
  if(blocked(at))return Math.max(.08,at-distance/steps-.12);
 }
 return distance;
}
