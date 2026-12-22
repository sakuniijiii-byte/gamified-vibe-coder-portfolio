/** Pinefall's sound: the synthesised score plus sampled ambience and effects. Silent until opted in. */
import {MazeAudio} from './mazeAudio';

export type Sfx='grass'|'dirt'|'hoof'|'relic'|'gate'|'harvest'|'plant'|'journal'
 |'pistol'|'smg'|'shotgun'|'spud'|'swing'|'punch'|'thud'|'click'|'reload'|'explosion'|'crash'|'cash'|'hurt'|'wanted'|'wasted'|'splash'|'eat';
export type Ride='rover'|'horse'|null;

// The loop files (tools/audio/synth_sfx.py) repeat their first .6 s, so [LEAD, LEAD+period] is seamless.
const LEAD=.3, LOOPS={meadow:32,shore:16,engine:2,siren:4.8,chopper:2} as const;
const SETS:Record<Sfx,{files:string[];gain:number;spread:number}>={
 grass:{files:['grass-1','grass-2','grass-3','grass-4'],gain:.34,spread:.1},
 dirt:{files:['dirt-1','dirt-2','dirt-3','dirt-4'],gain:.3,spread:.1},
 hoof:{files:['hoof-1','hoof-2','hoof-3'],gain:.45,spread:.08},
 relic:{files:['relay'],gain:.6,spread:0},
 gate:{files:['restored'],gain:.65,spread:0},
 harvest:{files:['harvest'],gain:.6,spread:.03},
 plant:{files:['plant'],gain:.55,spread:.06},
 journal:{files:['journal'],gain:.55,spread:0},
 pistol:{files:['pistol'],gain:.5,spread:.05},
 smg:{files:['smg'],gain:.42,spread:.07},
 shotgun:{files:['shotgun'],gain:.62,spread:.04},
 spud:{files:['spud'],gain:.55,spread:.06},
 swing:{files:['swing'],gain:.4,spread:.15},
 punch:{files:['punch'],gain:.6,spread:.12},
 thud:{files:['thud'],gain:.6,spread:.1},
 click:{files:['click'],gain:.4,spread:.05},
 reload:{files:['reload'],gain:.5,spread:0},
 explosion:{files:['explosion'],gain:.8,spread:.05},
 crash:{files:['crash'],gain:.65,spread:.08},
 cash:{files:['cash'],gain:.5,spread:0},
 hurt:{files:['hurt'],gain:.55,spread:.1},
 wanted:{files:['wanted'],gain:.55,spread:0},
 wasted:{files:['wasted'],gain:.7,spread:0},
 splash:{files:['splash'],gain:.45,spread:.1},
 eat:{files:['eat'],gain:.45,spread:.08},
};
type Loop={gain:GainNode;source:AudioBufferSourceNode};

export class PineAudio{
 private score=new MazeAudio();
 private ctx:AudioContext|null=null;
 private master:GainNode|null=null;
 private buffers=new Map<string,AudioBuffer>();
 private loops=new Map<string,Loop>();
 private enabled=false;private water=0;private ducked=false;private turn=0;private sleep=0;

 settings(music:boolean,effects:boolean,level:number,hidden=document.hidden){
  this.score.settings(music,false,level,hidden);
  this.enabled=effects&&!hidden;
  if(this.enabled&&!this.ctx&&window.AudioContext){
   try{this.ctx=new AudioContext();this.master=this.ctx.createGain();this.master.gain.value=0;this.master.connect(this.ctx.destination);void this.load()}catch{this.ctx=null}
  }
  const c=this.ctx;if(!c)return;
  window.clearTimeout(this.sleep);
  this.master?.gain.setTargetAtTime(this.enabled?.9:0,c.currentTime,.06);
  if(this.enabled){if(c.state==='suspended')void c.resume().catch(()=>{})}
  // Loops keep running at zero volume, so suspend the context once the fade is done.
  else this.sleep=window.setTimeout(()=>{if(!this.enabled)void c.suspend().catch(()=>{})},400);
 }

 private async load(){
  const names=[...Object.keys(LOOPS),...Object.values(SETS).flatMap(s=>s.files)];
  await Promise.all(names.map(async name=>{
   try{
    const data=await(await fetch(`/world/sfx/${name}.mp3`)).arrayBuffer(),c=this.ctx;if(!c)return;
    this.buffers.set(name,await c.decodeAudioData(data));
    if(name in LOOPS)this.start(name as keyof typeof LOOPS);
   }catch{/* a missing effect is not worth interrupting play */}
  }));
 }

 private start(name:keyof typeof LOOPS){
  const c=this.ctx,buffer=this.buffers.get(name);if(!c||!buffer||!this.master)return;
  const source=c.createBufferSource(),gain=c.createGain();
  source.buffer=buffer;source.loop=true;source.loopStart=LEAD;source.loopEnd=LEAD+LOOPS[name];
  gain.gain.value=0;source.connect(gain);gain.connect(this.master);source.start(0,LEAD);
  this.loops.set(name,{source,gain});this.ambience();
 }

 private level(name:string,value:number,speed=.4){
  const c=this.ctx,loop=this.loops.get(name);if(c&&loop)loop.gain.gain.setTargetAtTime(value,c.currentTime,speed);
 }

 private ambience(){
  const k=this.ducked?.35:1;
  this.level('meadow',(.5-this.water*.2)*k);this.level('shore',this.water*.75*k);
 }

 /** 0 inland … 1 surrounded by water. */
 shore(amount:number){if(Math.abs(amount-this.water)>.04){this.water=amount;this.ambience()}}

 /** Lower the ambience while someone is speaking. */
 duck(on:boolean){if(on!==this.ducked){this.ducked=on;this.ambience()}}

 /** Call every frame: the rover's engine follows its speed. */
 mix(speed:number,ride:Ride){
  const c=this.ctx,engine=this.loops.get('engine');if(!c||!engine||!this.enabled)return;
  const pace=Math.min(1,Math.abs(speed)/17),on=ride==='rover';
  engine.source.playbackRate.setTargetAtTime(.78+pace*1.05,c.currentTime,.09);
  engine.gain.gain.setTargetAtTime(on?(.16+pace*.2)*(this.ducked?.5:1):0,c.currentTime,on?.12:.25);
 }

 /** Police siren and helicopter rotor, 0 (gone) … 1 (right on top of you). */
 siren(level:number){this.level('siren',level*.3*(this.ducked?.45:1),.2)}
 chopper(level:number){this.level('chopper',level*.45*(this.ducked?.5:1),.3)}

 play(kind:Sfx,fast=false,volume=1){
  const c=this.ctx,set=SETS[kind];if(!c||!this.master||!this.enabled)return;
  const buffer=this.buffers.get(set.files[this.turn++%set.files.length]);if(!buffer)return;
  const source=c.createBufferSource(),gain=c.createGain();
  source.buffer=buffer;source.playbackRate.value=(fast?1.08:1)*(1+(Math.random()*2-1)*set.spread);
  gain.gain.value=set.gain*(fast?1.15:1)*volume;source.connect(gain);gain.connect(this.master);source.start();
 }

 dispose(){
  window.clearTimeout(this.sleep);this.score.dispose();
  void this.ctx?.close().catch(()=>{});this.ctx=null;this.loops.clear();this.buffers.clear();
 }
}
