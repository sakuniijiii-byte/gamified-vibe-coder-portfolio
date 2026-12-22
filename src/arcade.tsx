import {Joystick,type Direction} from './joystick'
import {approach,circleHit,pilot} from './gamePhysics'
import {useEffect,useRef,useState} from 'react'
import {Pause,Play} from 'lucide-react'

export type Sfx=(hz:number,d?:number,w?:OscillatorType)=>void
type Key='left'|'right'|'up'|'down'|'fire'
interface Engine{
 score:number;info:string;over:boolean
 step(dt:number):void
 draw(c:CanvasRenderingContext2D):void
 key?(k:Key,down:boolean):void
 pointer?(type:'down'|'move'|'up',x:number,y:number):void
}
export interface Spec{id:string;title:string;W:number;H:number;pad:'dpad'|'lr';hint:string;blurb:string;make:(sfx:Sfx)=>Engine}

const rnd=(n:number)=>Math.floor(Math.random()*n)
const clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v))
type Part={x:number,y:number,vx:number,vy:number,life:number,max:number,color:string,size:number}
function burst(ps:Part[],x:number,y:number,color:string,n=10,spd=60){for(let i=0;i<n;i++){const a=Math.random()*6.283,s=spd*(.3+Math.random());ps.push({x,y,vx:Math.cos(a)*s,vy:Math.sin(a)*s,life:.45+Math.random()*.35,max:.8,color,size:2})}}
function stepParts(ps:Part[],dt:number){for(let i=ps.length-1;i>=0;i--){const p=ps[i];p.x+=p.vx*dt;p.y+=p.vy*dt;p.life-=dt;if(p.life<=0)ps.splice(i,1)}}
function drawParts(c:CanvasRenderingContext2D,ps:Part[]){for(const p of ps){c.globalAlpha=Math.max(0,p.life/p.max);c.fillStyle=p.color;c.fillRect(Math.round(p.x),Math.round(p.y),p.size,p.size)}c.globalAlpha=1}
function spr(c:CanvasRenderingContext2D,rows:string[],x:number,y:number,s:number,color:string){c.fillStyle=color;rows.forEach((r,j)=>{for(let i=0;i<r.length;i++)if(r[i]==='X')c.fillRect(Math.round(x)+i*s,Math.round(y)+j*s,s,s)})}
function text(c:CanvasRenderingContext2D,t:string,x:number,y:number,size=14,color='#fff8dd'){c.font=`700 ${size}px "Space Mono", monospace`;c.textAlign='center';c.fillStyle='#000a';c.fillText(t,x+1,y+1);c.fillStyle=color;c.fillText(t,x,y)}

/* ---------------------------------------------------------------- SNAKE */
function snake(sfx:Sfx):Engine{
 const N=20,S=16,W=N*S
 type P={x:number,y:number}
 let body:P[]=[{x:9,y:10},{x:8,y:10},{x:7,y:10}],dir:P={x:1,y:0}
 const queue:P[]=[]
 let food:P={x:15,y:10},bonus:(P&{t:number})|null=null,acc=0,t=0,eaten=0,sw:P|null=null
 const ps:Part[]=[]
 const free=(x:number,y:number)=>!body.some(b=>b.x===x&&b.y===y)&&!(food.x===x&&food.y===y)&&!(bonus&&bonus.x===x&&bonus.y===y)
 const spawn=():P=>{for(let i=0;i<300;i++){const p={x:rnd(N),y:rnd(N)};if(free(p.x,p.y))return p}return {x:0,y:0}}
 const dirs:Record<string,P|undefined>={left:{x:-1,y:0},right:{x:1,y:0},up:{x:0,y:-1},down:{x:0,y:1}}
 function turn(k:string){const d=dirs[k];if(!d)return;const last=queue.length?queue[queue.length-1]:dir;if((d.x===-last.x&&d.y===-last.y)||(d.x===last.x&&d.y===last.y))return;if(queue.length<2)queue.push(d)}
 function tick(){
  if(queue.length)dir=queue.shift()!
  const h={x:body[0].x+dir.x,y:body[0].y+dir.y}
  const hitSelf=body.slice(0,-1).some(b=>b.x===h.x&&b.y===h.y)
  if(h.x<0||h.y<0||h.x>=N||h.y>=N||hitSelf){e.over=true;sfx(110,.55,'sawtooth');burst(ps,body[0].x*S+8,body[0].y*S+8,'#79ffdc',24,90);return}
  body.unshift(h)
  if(h.x===food.x&&h.y===food.y){
   eaten++;e.score+=10;sfx(660,.08,'square');burst(ps,h.x*S+8,h.y*S+8,'#ff647c',10)
   food=spawn()
   if(eaten%5===0&&!bonus)bonus={...spawn(),t:6}
  }else if(bonus&&h.x===bonus.x&&h.y===bonus.y){
   e.score+=50;sfx(990,.2,'square');burst(ps,h.x*S+8,h.y*S+8,'#ffda66',18,90);bonus=null
  }else body.pop()
  e.info=`Length ${body.length}`
 }
 const e:Engine={score:0,info:'Length 3',over:false,
  key(k,down){if(down)turn(k)},
  pointer(type,x,y){
   if(type==='down'){sw={x,y};return}
   if(type==='up'){sw=null;return}
   if(!sw)return
   const dx=x-sw.x,dy=y-sw.y
   if(Math.hypot(dx,dy)>16){turn(Math.abs(dx)>Math.abs(dy)?(dx>0?'right':'left'):(dy>0?'down':'up'));sw={x,y}}
  },
  step(dt){
   t+=dt;acc+=dt
   const iv=Math.max(.065,.13-eaten*.0025)
   while(acc>=iv&&!e.over){acc-=iv;tick()}
   if(bonus){bonus.t-=dt;if(bonus.t<=0)bonus=null}
   stepParts(ps,dt)
  },
  draw(c){
   for(let y=0;y<N;y++)for(let x=0;x<N;x++){c.fillStyle=(x+y)%2?'#1b1433':'#150f27';c.fillRect(x*S,y*S,S,S)}
   c.strokeStyle='#4a3a7a';c.lineWidth=2;c.strokeRect(1,1,W-2,W-2)
   // apple
   const fx=food.x*S,fy=food.y*S
   c.fillStyle='#ff4d6d';c.fillRect(fx+3,fy+4,10,9);c.fillRect(fx+2,fy+6,12,5)
   c.fillStyle='#ffb3c1';c.fillRect(fx+5,fy+6,2,2)
   c.fillStyle='#8a5a2b';c.fillRect(fx+7,fy+1,2,3)
   c.fillStyle='#79ffdc';c.fillRect(fx+9,fy+2,3,2)
   if(bonus&&(bonus.t>2||Math.floor(t*8)%2)){
    const bx=bonus.x*S,by=bonus.y*S,pulse=Math.floor(t*6)%2
    c.fillStyle='#ffda66';c.fillRect(bx+6,by+1,4,14);c.fillRect(bx+1,by+6,14,4)
    c.fillStyle='#fff8dd';c.fillRect(bx+6+pulse,by+6,3,3)
   }
   body.forEach((b,i)=>{
    c.fillStyle=i===0?'#d6fff4':i%2?'#79ffdc':'#4be3bf'
    c.fillRect(b.x*S+1,b.y*S+1,S-2,S-2)
    if(i>0){c.fillStyle='#ffffff22';c.fillRect(b.x*S+3,b.y*S+3,4,3)}
   })
   const h=body[0],cx=h.x*S+8,cy=h.y*S+8,px=-dir.y,py=dir.x
   c.fillStyle='#211634'
   c.fillRect(cx+dir.x*3+px*3-1,cy+dir.y*3+py*3-1,3,3)
   c.fillRect(cx+dir.x*3-px*3-1,cy+dir.y*3-py*3-1,3,3)
   drawParts(c,ps)
  }}
 return e
}

/* ------------------------------------------------------------- BREAKOUT */
function breakout(sfx:Sfx):Engine{
 const W=320,H=400,cols=8,rows=6,bw=34,bh=12,gap=4,ox=(W-(cols*bw+(cols-1)*gap))/2,oy=52,pw=56,py=H-34,r=4
 const colors=['#ff647c','#ff9b54','#ffda66','#79ffdc','#59a8ff','#a687ff']
 type B={x:number,y:number,c:string,pts:number,hp:number}
 let level=1,lives=3,px=W/2,paddleV=0,target=W/2,usePtr=false,stuck=true,vx=0,vy=0,bx=W/2,by=py-r-1,bricks:B[]=[]
 const held={left:false,right:false},trail:{x:number,y:number}[]=[],ps:Part[]=[]
 const stars=Array.from({length:36},()=>({x:rnd(W),y:rnd(H),b:Math.random()}))
 const total=cols*rows
 const speed=()=>Math.min(420,190+level*18+(total-bricks.length)*.9)
 function build(){bricks=[];for(let rr=0;rr<rows;rr++)for(let c=0;c<cols;c++)bricks.push({x:ox+c*(bw+gap),y:oy+rr*(bh+gap),c:colors[rr],pts:(rows-rr)*10,hp:level>1&&rr<2?2:1})}
 build()
 function launch(){if(!stuck)return;stuck=false;const a=(Math.random()-.5)*.7;vx=Math.sin(a)*speed();vy=-Math.cos(a)*speed();sfx(440,.06,'square')}
 function norm(){const s=speed(),m=Math.hypot(vx,vy)||1;vx*=s/m;vy*=s/m}
 function move(dt:number){
  bx+=vx*dt;by+=vy*dt
  if(bx<4+r){bx=4+r;vx=Math.abs(vx);sfx(220,.04,'square')}
  if(bx>W-4-r){bx=W-4-r;vx=-Math.abs(vx);sfx(220,.04,'square')}
  if(by<4+r){by=4+r;vy=Math.abs(vy);sfx(220,.04,'square')}
  if(vy>0&&by+r>=py&&by+r<=py+10&&bx>=px-pw/2-r&&bx<=px+pw/2+r){
   const hit=clamp((bx-px)/(pw/2),-1,1),a=hit*1.05,s=speed()
   vx=Math.sin(a)*s;vy=-Math.cos(a)*s;by=py-r;sfx(330,.05,'square')
  }
  for(let i=0;i<bricks.length;i++){
   const b=bricks[i]
   if(bx+r>b.x&&bx-r<b.x+bw&&by+r>b.y&&by-r<b.y+bh){
    const ol=bx+r-b.x,or=b.x+bw-(bx-r),ot=by+r-b.y,ob=b.y+bh-(by-r),m=Math.min(ol,or,ot,ob)
    if(m===ol||m===or){vx=m===ol?-Math.abs(vx):Math.abs(vx);bx=m===ol?b.x-r-.05:b.x+bw+r+.05}else{vy=m===ot?-Math.abs(vy):Math.abs(vy);by=m===ot?b.y-r-.05:b.y+bh+r+.05}
    b.hp--
    if(b.hp<=0){bricks.splice(i,1);e.score+=b.pts;burst(ps,b.x+bw/2,b.y+bh/2,b.c,12,80);sfx(300+b.pts*7,.07,'square')}
    else sfx(200,.05,'square')
    norm();break
   }
  }
  if(by>H+10){
   lives--;sfx(140,.4,'sawtooth')
   if(lives<=0)e.over=true
   else{stuck=true;vx=vy=0}
  }
 }
 const e:Engine={score:0,info:'Lives ♥♥♥ · Lv 1',over:false,
  key(k,down){
   if(k==='left')held.left=down
   if(k==='right')held.right=down
   if(k==='fire'&&down)launch()
  },
  pointer(type,x){if(type==='up')return;usePtr=true;target=x;if(type==='down')launch()},
  step(dt){
   const dir=(held.right?1:0)-(held.left?1:0)
   if(dir)usePtr=false;const want=usePtr?clamp((target-px)*20,-700,700):dir*270;paddleV=approach(paddleV,want,dir||usePtr?24:34,dt);px+=paddleV*dt
   px=clamp(px,pw/2+3,W-pw/2-3)
   if(stuck){bx=px;by=py-r-1}
   else{
    trail.push({x:bx,y:by});if(trail.length>7)trail.shift()
    for(let s=0;s<3&&!stuck&&!e.over;s++)move(dt/3)
   }
   if(!bricks.length){
    level++;e.score+=50;build();stuck=true;vx=vy=0;trail.length=0
    ;[523,659,784].forEach((f,i)=>setTimeout(()=>sfx(f,.12,'square'),i*110))
   }
   stepParts(ps,dt)
   e.info=`Lives ${'♥'.repeat(Math.max(lives,0))} · Lv ${level}`
  },
  draw(c){
   c.fillStyle='#120d24';c.fillRect(0,0,W,H)
   for(const s of stars){c.globalAlpha=.25+.35*s.b;c.fillStyle='#d9ccff';c.fillRect(s.x,s.y,s.b>.8?2:1,s.b>.8?2:1)}
   c.globalAlpha=1
   c.strokeStyle='#4a3a7a';c.lineWidth=2;c.strokeRect(1,1,W-2,H-2)
   for(const b of bricks){
    c.fillStyle=b.c;c.fillRect(b.x,b.y,bw,bh)
    c.fillStyle='#ffffff55';c.fillRect(b.x,b.y,bw,2)
    c.fillStyle='#00000044';c.fillRect(b.x,b.y+bh-3,bw,3)
    if(b.hp>1){c.strokeStyle='#fff8dd';c.lineWidth=1;c.strokeRect(b.x+.5,b.y+.5,bw-1,bh-1)}
   }
   trail.forEach((p,i)=>{c.globalAlpha=(i+1)/trail.length*.35;c.fillStyle='#d9ccff';c.fillRect(Math.round(p.x-2),Math.round(p.y-2),4,4)})
   c.globalAlpha=1
   c.fillStyle='#a687ff';c.fillRect(px-pw/2,py,pw,8)
   c.fillStyle='#e9ddff';c.fillRect(px-pw/2+4,py,pw-8,8)
   c.fillStyle='#ffffff99';c.fillRect(px-pw/2+4,py,pw-8,2)
   c.fillStyle='#fff8dd';c.fillRect(Math.round(bx-r),Math.round(by-r),r*2,r*2)
   drawParts(c,ps)
   if(stuck&&!e.over)text(c,'TAP OR SPACE TO LAUNCH',W/2,H/2+50,12)
  }}
 return e
}

/* ------------------------------------------------------------ INVADERS */
const alienSprites=[
 [['...XX...','..XXXX..','.XXXXXX.','XX.XX.XX','XXXXXXXX','..X..X..','.X.XX.X.','X.X..X.X'],['...XX...','..XXXX..','.XXXXXX.','XX.XX.XX','XXXXXXXX','.X.XX.X.','X......X','.X....X.']],
 [['..X..X..','...XX...','..XXXX..','.XX..XX.','XXXXXXXX','X.XXXX.X','X.X..X.X','...XX...'],['..X..X..','X..XX..X','X.XXXX.X','XXX..XXX','XXXXXXXX','.XXXXXX.','..X..X..','.X....X.']],
 [['..XXXX..','.XXXXXX.','XXXXXXXX','XX.XX.XX','XXXXXXXX','..X..X..','.XX..XX.','XX....XX'],['..XXXX..','.XXXXXX.','XXXXXXXX','XX.XX.XX','XXXXXXXX','.XX..XX.','XX.XX.XX','.X....X.']]
]
const alienColors=['#79ffdc','#ffda66','#ff8cac']
const bunker=['..XXXXXXX..','.XXXXXXXXX.','XXXXXXXXXXX','XXXXXXXXXXX','XXXXXXXXXXX','XXX.....XXX','XX.......XX']
function invaders(sfx:Sfx):Engine{
 const W=320,H=380,cols=8,rows=5,sx=28,sy=22,total=cols*rows
 type A={c:number,r:number,alive:boolean}
 let level=1,lives=3,px=W/2,shipV=0,shipTime=0,target=W/2,usePtr=false,cd=0,fx=28,fy=44,fdir=1,stepT=0,frame=0,note=0,bombT=1.2,ufoT=14,dead=0,clear=0
 const held={left:false,right:false,fire:false}
 let aliens:A[]=[],bullets:{x:number,y:number}[]=[],bombs:{x:number,y:number}[]=[],shields:{x:number,y:number}[]=[],ufo:{x:number,dir:number}|null=null
 const ps:Part[]=[]
 const stars=Array.from({length:40},()=>({x:rnd(W),y:rnd(H),b:Math.random()}))
 const ax=(a:A)=>fx+a.c*sx,ay=(a:A)=>fy+a.r*sy,kind=(r:number)=>r===0?0:r<3?1:2
 function wave(){
  aliens=[];for(let r=0;r<rows;r++)for(let c=0;c<cols;c++)aliens.push({c,r,alive:true})
  fx=28;fy=44+Math.min(level-1,4)*8;fdir=1;bullets=[];bombs=[];stepT=0;shields=[]
  for(let s=0;s<4;s++)bunker.forEach((row,j)=>[...row].forEach((ch,i)=>{if(ch==='X')shields.push({x:W*(s+.5)/4-16+i*3,y:H-84+j*3})}))
 }
 wave()
 function shoot(){if(cd>0||bullets.length>=2||dead>0)return;bullets.push({x:px,y:H-30});cd=.38;sfx(880,.05,'square')}
 function hitShield(x:number,y:number){
  const h=shields.find(s=>x>=s.x-1&&x<=s.x+4&&y>=s.y-1&&y<=s.y+4)
  if(!h)return false
  burst(ps,h.x,h.y,'#8fe388',5,40)
  shields=shields.filter(s=>Math.hypot(s.x-h.x,s.y-h.y)>6)
  return true
 }
 function march(){
  const alive=aliens.filter(a=>a.alive)
  if(!alive.length)return
  const l=Math.min(...alive.map(ax)),r=Math.max(...alive.map(a=>ax(a)+16))
  if((fdir>0&&r+4>W-6)||(fdir<0&&l-4<6)){fy+=10;fdir=-fdir}else fx+=4*fdir
  frame^=1;sfx([98,87,78,69][note++%4],.07,'square')
  if(alive.some(a=>ay(a)+16>=H-48)){e.over=true;sfx(90,.6,'sawtooth')}
 }
 const e:Engine={score:0,info:'Lives ♥♥♥ · Wave 1',over:false,
  key(k,down){if(k==='left'||k==='right'||k==='fire')held[k]=down},
  pointer(type,x){if(type==='up'){held.fire=false;return}usePtr=true;target=x;if(type==='down')held.fire=true},
  step(dt){
   stepParts(ps,dt);shipTime+=dt
   if(clear>0){clear-=dt;if(clear<=0)wave();return}
   cd-=dt
   if(dead>0){dead-=dt}
   else{
    const dir=(held.right?1:0)-(held.left?1:0)
    if(dir)usePtr=false;shipV=approach(shipV,usePtr?clamp((target-px)*16,-500,500):dir*186,dir||usePtr?14:21,dt);px+=shipV*dt
    px=clamp(px,14,W-14)
    if(held.fire)shoot()
   }
   stepT+=dt
   const alive=aliens.filter(a=>a.alive).length
   const iv=Math.max(.04,.7*alive/total)*(1-Math.min(level-1,4)*.1)
   if(stepT>=iv&&alive){stepT=0;march()}
   bombT-=dt
   if(bombT<=0&&alive){
    bombT=Math.max(.35,1.1-level*.1)*(.6+Math.random()*.8)
    const col=aliens.filter(a=>a.alive)[rnd(alive)].c
    const low=aliens.filter(a=>a.alive&&a.c===col).sort((a,b)=>b.r-a.r)[0]
    bombs.push({x:ax(low)+8,y:ay(low)+16})
   }
   ufoT-=dt
   if(ufoT<=0&&!ufo){const d=Math.random()<.5?1:-1;ufo={x:d>0?-26:W+2,dir:d};ufoT=15+Math.random()*10}
   if(ufo){ufo.x+=55*ufo.dir*dt;if(ufo.x>W+30||ufo.x<-30)ufo=null}
   for(let i=bullets.length-1;i>=0;i--){
    const b=bullets[i];b.y-=300*dt
    let gone=b.y<-8
    if(!gone){
     const a=aliens.find(a=>a.alive&&b.x>=ax(a)&&b.x<=ax(a)+16&&b.y>=ay(a)&&b.y<=ay(a)+16)
     if(a){a.alive=false;e.score+=[30,20,20,10,10][a.r];burst(ps,ax(a)+8,ay(a)+8,alienColors[kind(a.r)],12,70);sfx(220,.09,'sawtooth');gone=true}
    }
    if(!gone&&ufo&&b.y<30&&b.y>12&&Math.abs(b.x-(ufo.x+12))<14){e.score+=[100,150,300][rnd(3)];burst(ps,ufo.x+12,20,'#ff8cac',20,90);ufo=null;sfx(1200,.25,'square');gone=true}
    if(!gone)gone=hitShield(b.x,b.y)
    if(gone)bullets.splice(i,1)
   }
   for(let i=bombs.length-1;i>=0;i--){
    const b=bombs[i];b.y+=(110+level*8)*dt
    let gone=b.y>H
    if(!gone&&dead<=0&&b.x>px-9&&b.x<px+9&&b.y>H-26&&b.y<H-14){
     gone=true;lives--;burst(ps,px,H-20,'#ff647c',26,100);burst(ps,px,H-20,'#fff8dd',10,60);sfx(120,.6,'sawtooth')
     bombs.length=0;bullets.length=0
     if(lives<=0)e.over=true;else dead=1.3
     break
    }
    if(!gone)gone=hitShield(b.x,b.y+6)
    if(gone)bombs.splice(i,1)
   }
   if(!aliens.some(a=>a.alive)){level++;e.score+=100;clear=1.5;bombs.length=0;bullets.length=0;[523,659,784,1047].forEach((f,i)=>setTimeout(()=>sfx(f,.12,'square'),i*100))}
   e.info=`Lives ${'♥'.repeat(Math.max(lives,0))} · Wave ${level}`
  },
  draw(c){
   c.fillStyle='#0d0a1e';c.fillRect(0,0,W,H)
   for(const s of stars){c.globalAlpha=.2+.4*s.b;c.fillStyle='#d9ccff';c.fillRect(s.x,s.y,s.b>.85?2:1,s.b>.85?2:1)}
   c.globalAlpha=1
   c.fillStyle='#3d2d63';c.fillRect(0,H-12,W,2)
   c.fillStyle='#8fe388';for(const s of shields)c.fillRect(s.x,s.y,3,3)
   for(const a of aliens)if(a.alive)spr(c,alienSprites[kind(a.r)][frame],ax(a),ay(a),2,alienColors[kind(a.r)])
   if(ufo){c.fillStyle='#ff8cac';c.fillRect(ufo.x+6,14,12,4);c.fillRect(ufo.x+2,18,20,5);c.fillRect(ufo.x+8,23,8,2);c.fillStyle='#fff8dd';c.fillRect(ufo.x+8,19,2,2);c.fillRect(ufo.x+14,19,2,2)}
   if(dead<=0&&!e.over)pilot(c,px,H-20,Math.floor(shipTime*16),clamp(shipV/220,-1,1))
   c.fillStyle='#fff8dd';for(const b of bullets)c.fillRect(Math.round(b.x)-1,Math.round(b.y),2,8)
   c.fillStyle='#ff8cac';for(const b of bombs){const z=Math.floor(b.y/4)%2;c.fillRect(Math.round(b.x)-1+z,Math.round(b.y),2,4);c.fillRect(Math.round(b.x)-z,Math.round(b.y)+4,2,4)}
   drawParts(c,ps)
   if(clear>0)text(c,`WAVE ${level-1} CLEARED`,W/2,H/2,16,'#ffda66')
  }}
 return e
}

function comet(sfx:Sfx):Engine{
 let x=160,vx=0,target:number|null=null,clock=0,spawn=0,left=false,right=false,lives=3,inv=0;
 const rocks:{x:number,y:number,r:number,v:number}[]=[];const fx:Part[]=[];
 const e:Engine={score:0,info:'♥ ♥ ♥',over:false,step(dt){if(e.over)return;clock+=dt;spawn-=dt;inv-=dt;const aim=(Number(right)-Number(left));if(aim)target=null;vx=approach(vx,target===null?aim*242:clamp((target-x)*18,-440,440),aim||target!==null?14:22,dt);x=clamp(x+vx*dt,14,306);if(spawn<=0){spawn=Math.max(.23,.73-clock*.009);rocks.push({x:14+rnd(292),y:-18,r:9+rnd(10),v:110+rnd(65)+clock*3})}
 for(let i=rocks.length-1;i>=0;i--){const r=rocks[i];r.y+=r.v*dt;if(inv<=0&&circleHit(r.x,r.y,r.r*.83,x,288,9)){rocks.splice(i,1);lives--;e.info='♥ '.repeat(lives)||'NO LIVES';burst(fx,x,288,'#ff9e79',20);sfx(120,.25,'sawtooth');inv=1;e.over=lives===0}else if(r.y>345){rocks.splice(i,1);e.score+=10}}stepParts(fx,dt)},draw(c){c.fillStyle='#100923';c.fillRect(0,0,320,320);for(let i=0;i<42;i++){c.fillStyle=i%7?'#684d9d':'#f9daff';c.fillRect((i*71)%320,(i*47+clock*(12+i%4))%320,i%7?1:2,2)}for(const r of rocks){c.fillStyle='#ac4968';c.fillRect(r.x-r.r*.75,r.y-r.r,r.r*1.5,r.r*2);c.fillRect(r.x-r.r,r.y-r.r*.6,r.r*2,r.r*1.2);c.fillStyle='#ffc183';c.fillRect(r.x-r.r*.5,r.y-r.r*.8,r.r*.65,4)}if(inv<=0||Math.floor(inv*14)%2===0)pilot(c,x,288,Math.floor(clock*18),clamp(vx/225,-1,1),'#80f7d2');drawParts(c,fx)},key(k,d){if(k==='left')left=d;if(k==='right')right=d},pointer(t,px){target=t==='up'?null:clamp(px,14,306)}};return e;
}
function memory(sfx:Sfx):Engine{
 const colors=['#83f4ce','#ffd675','#f793d5','#aa95ff','#7ad7ff','#ffa18c'];const deck=[0,1,2,3,4,5,0,1,2,3,4,5];for(let i=deck.length-1;i>0;i--){const j=rnd(i+1);[deck[i],deck[j]]=[deck[j],deck[i]]}
 const matched=new Set<number>();let a=-1,b=-1,wait=0,cursor=0,moves=0;function flip(i:number){if(e.over||wait>0||matched.has(i)||i===a)return;if(a<0){a=i;sfx(470);return}moves++;b=i;if(deck[a]===deck[b]){matched.add(a);matched.add(b);e.score+=Math.max(20,120-moves*5);e.info=`${matched.size/2}/6 PAIRS`;sfx(820);a=b=-1;if(matched.size===12)e.over=true}else{wait=.72;sfx(250)}}
 const e:Engine={score:0,info:'0/6 PAIRS',over:false,step(dt){if(wait>0){wait-=dt;if(wait<=0)a=b=-1}},draw(c){c.fillStyle='#100923';c.fillRect(0,0,320,320);text(c,'MATCH ALL SIX PAIRS',160,40,13,'#ccb2f7');deck.forEach((v,i)=>{const x=22+i%4*70,y=64+Math.floor(i/4)*72,show=i===a||i===b||matched.has(i);c.fillStyle=cursor===i?'#f8e4ff':'#694f91';c.fillRect(x,y,64,64);c.fillStyle=show?colors[v]:'#30204c';c.fillRect(x+3,y+3,58,58);text(c,show?['◆','✦','●','▲','♥','■'][v]:'?',x+32,y+42,25,show?'#211435':'#c6a1fc')});text(c,`MOVES: ${moves}`,160,306,12)},key(k,d){if(!d)return;if(k==='fire')flip(cursor);else cursor=(cursor+({left:-1,right:1,up:-4,down:4}[k])+12)%12},pointer(t,x,y){const col=Math.floor((x-22)/70),row=Math.floor((y-64)/72);if(t==='down'&&col>=0&&col<4&&row>=0&&row<3){cursor=row*4+col;flip(cursor)}}};return e;
}

export const arcade:Record<string,Spec>={
 comet:{id:'comet',title:'Comet Drift',W:320,H:320,pad:'lr',make:comet,hint:'← → / A D or drag to dodge · P to pause',blurb:'Dodge falling comets. Every comet you outlast earns 10 points.'},
 memory:{id:'memory',title:'Pixel Memory',W:320,H:320,pad:'dpad',make:memory,hint:'Tap a tile or use arrows + Space to flip · P to pause',blurb:'Find all six matching pairs. Fewer moves earn more points.'},
 snake:{id:'snake',title:'Neon Snake',W:320,H:320,pad:'dpad',make:snake,hint:'Arrows / WASD or swipe to steer · P to pause',blurb:'Eat apples, snag golden stars for bonus points, and never bite your own tail.'},
 breakout:{id:'breakout',title:'Brick Breaker',W:320,H:400,pad:'lr',make:breakout,hint:'← → / mouse / drag to move · Space or tap to launch · P to pause',blurb:'Smash the rainbow wall. Clear a level and the bricks come back tougher.'},
 invaders:{id:'invaders',title:'Pixel Invaders',W:320,H:380,pad:'lr',make:invaders,hint:'← → / drag to move · Space or tap to fire · P to pause',blurb:'Defend the planet. Hide behind the bunkers and shoot the mystery saucer for big points.'}
}

/* ----------------------------------------------------------- COMPONENT */
const pad=(n:number)=>String(n).padStart(5,'0')
type Status='ready'|'play'|'pause'|'over'
export function Arcade({spec,sfx,onPlay,onScore}:{spec:Spec,sfx:Sfx,onPlay:()=>void,onScore:(s:number)=>void}){
 const {id,W,H}=spec
 const canvas=useRef<HTMLCanvasElement>(null),engine=useRef<Engine|null>(null)
 const [status,setStatus]=useState<Status>('ready'),statusRef=useRef<Status>('ready')
 const [hud,setHud]=useState({score:0,info:''}),[fresh,setFresh]=useState(false)
 const bestRef=useRef(0)
 const [best,setBest]=useState(()=>{try{bestRef.current=Number(localStorage.getItem('ash-hi-'+id))||0}catch{bestRef.current=0}return bestRef.current})
 const sfxRef=useRef(sfx),scoreRef=useRef(onScore)
 useEffect(()=>{sfxRef.current=sfx;scoreRef.current=onScore})
 function release(){(['left','right','up','down','fire'] as Key[]).forEach(k=>engine.current?.key?.(k,false));engine.current?.pointer?.('up',0,0)}
 function set(s:Status){if(s!=='play')release();statusRef.current=s;setStatus(s)}
 function start(){
  engine.current=spec.make((a,b,c)=>sfxRef.current(a,b,c))
  setFresh(false);setHud({score:0,info:engine.current.info});set('play');onPlay()
  if(document.activeElement instanceof HTMLElement)document.activeElement.blur()
 }
 function toggle(){if(statusRef.current==='play')set('pause');else if(statusRef.current==='pause'){set('play');if(document.activeElement instanceof HTMLElement)document.activeElement.blur()}}
 const act=useRef({start,toggle});useEffect(()=>{act.current={start,toggle}})

 useEffect(()=>{
  const ctx=canvas.current!.getContext('2d')!
  ctx.imageSmoothingEnabled=false
  let raf=0,last=performance.now(),shown=''
  const frame=(now:number)=>{
   raf=requestAnimationFrame(frame)
   const dt=Math.min(.05,(now-last)/1000);last=now
   const e=engine.current
   if(!e){ctx.fillStyle='#0f0a20';ctx.fillRect(0,0,W,H);return}
   if(statusRef.current==='play'){
    e.step(dt)
    const sig=e.score+'|'+e.info
    if(sig!==shown){shown=sig;setHud({score:e.score,info:e.info})}
    if(e.over){
     const nb=e.score>bestRef.current
     if(nb){bestRef.current=e.score;setBest(e.score);try{localStorage.setItem('ash-hi-'+id,String(e.score))}catch{/* ignore */}}
     setFresh(nb);statusRef.current='over';setStatus('over')
     if(nb)scoreRef.current(e.score)
    }
   }
   e.draw(ctx)
  }
  raf=requestAnimationFrame(frame)
  const vis=()=>{if(document.hidden&&statusRef.current==='play')set('pause')}
  const blur=()=>{if(statusRef.current==='play')set('pause')};window.addEventListener('blur',blur);document.addEventListener('visibilitychange',vis)
  return()=>{cancelAnimationFrame(raf);document.removeEventListener('visibilitychange',vis);window.removeEventListener('blur',blur)}
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[])

 useEffect(()=>{
  const map:Record<string,Key>={ArrowLeft:'left',a:'left',A:'left',ArrowRight:'right',d:'right',D:'right',ArrowUp:'up',w:'up',W:'up',ArrowDown:'down',s:'down',S:'down',' ':'fire'}
  const ignore=(e:KeyboardEvent)=>{const t=e.target;if(!(t instanceof Element))return false;if(t.closest('input,textarea,select'))return true;return !!t.closest('button,a')&&!t.closest('.arcade')}
  const down=(e:KeyboardEvent)=>{
   if(e.ctrlKey||e.metaKey||e.altKey||ignore(e))return
   const st=statusRef.current
   if(e.key==='p'||e.key==='P'){if(!e.repeat)act.current.toggle();return}
   if(e.key==='Enter'&&(st==='ready'||st==='over')){e.preventDefault();act.current.start();return}
   const k=map[e.key];if(!k)return
   if(k!=='fire'&&st!=='play')return
   e.preventDefault()
   if(k==='fire'&&!e.repeat){if(st==='ready'||st==='over'){act.current.start();return}if(st==='pause'){act.current.toggle();return}}
   if(st==='play'&&!(id==='memory'&&k==='fire'&&e.repeat))engine.current?.key?.(k,true)
  }
  const up=(e:KeyboardEvent)=>{const k=map[e.key];if(!k)return;if(k==='fire')e.preventDefault();engine.current?.key?.(k,false)}
  window.addEventListener('keydown',down);window.addEventListener('keyup',up)
  return()=>{window.removeEventListener('keydown',down);window.removeEventListener('keyup',up)}
 },[])

 const stickDirection=useRef<Direction|null>(null);
 function useStick(d:Direction|null){if(stickDirection.current)engine.current?.key?.(stickDirection.current,false);stickDirection.current=d;if(d&&statusRef.current==='play')engine.current?.key?.(d,true)}
 const pos=(e:React.PointerEvent)=>{const r=canvas.current!.getBoundingClientRect();return [(e.clientX-r.left)/r.width*W,(e.clientY-r.top)/r.height*H] as const}
 const press=(k:Key,d:boolean)=>({
  onPointerDown:(e:React.PointerEvent)=>{e.preventDefault();if(statusRef.current==='play')engine.current?.key?.(k,d)},
  onPointerUp:()=>engine.current?.key?.(k,!d),
  onPointerLeave:()=>engine.current?.key?.(k,!d),
  onPointerCancel:()=>engine.current?.key?.(k,!d)
 })
 const label={left:'←',right:'→',up:'↑',down:'↓',fire:'●'}
 const keys:Key[]=id==='memory'?['up','left','down','right','fire']:id==='comet'?['left','right']:spec.pad==='dpad'?['up','left','down','right']:['left','fire','right']
 return <div className="arcade">
  <div className="hud"><span>SCORE <b>{pad(hud.score)}</b></span><span className="info">{hud.info}</span><span>BEST <b>{pad(best)}</b></span>
   <button aria-label={status==='pause'?'Resume':'Pause'} disabled={status!=='play'&&status!=='pause'} onClick={toggle}>{status==='pause'?<Play size={16}/>:<Pause size={16}/>}</button></div>
  <div className="crt" style={{maxWidth:`min(100%, ${(60*W/H).toFixed(1)}svh)`}}>
   <canvas ref={canvas} width={W} height={H} aria-label={spec.title+' game'}
    onPointerDown={e=>{if(statusRef.current!=='play')return;e.currentTarget.setPointerCapture(e.pointerId);const [x,y]=pos(e);engine.current?.pointer?.('down',x,y)}}
    onPointerMove={e=>{if(statusRef.current!=='play')return;const [x,y]=pos(e);engine.current?.pointer?.('move',x,y)}}
    onPointerUp={e=>{const [x,y]=pos(e);engine.current?.pointer?.('up',x,y)}} onPointerCancel={release} onLostPointerCapture={release}/>
   {status!=='play'&&<div className="screen">
    <h4>{status==='over'?(id==='memory'?'All Pairs Found!':'Game Over'):status==='pause'?'Paused':spec.title}</h4>
    {status==='over'&&<p className="final">Score <b>{hud.score}</b>{fresh&&<em>New high score!</em>}</p>}
    {status==='ready'&&<p>{spec.blurb}</p>}
    <button className="primary" onClick={status==='pause'?toggle:start}>{status==='pause'?'Resume':status==='over'?'Play again':'Insert coin'}</button>
    <small>{status==='ready'?'Press Space or Enter':status==='pause'?'Press P or Space':'Press Enter'}</small>
   </div>}
  </div>
  <p className="hint">{spec.hint}</p>
  <div className="controller-deck"><Joystick horizontal={spec.pad==='lr'} onDirection={useStick} disabled={status!=='play'}/><div className={'pad '+spec.pad}>{keys.map(k=><button key={k} aria-label={k==='fire'?'Fire':k} className={k} {...press(k,true)}>{label[k]}</button>)}</div></div>
 </div>
}
