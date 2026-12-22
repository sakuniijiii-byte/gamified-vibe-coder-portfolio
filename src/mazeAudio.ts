/** Original synthesized score. No network assets, and no audio before opt-in. */
const chords=[[45,52,57,60],[43,50,55,59],[41,48,53,57],[40,47,52,56]];
const scales=[[69,72,74,76,79,81],[67,71,74,76,79,83],[65,69,72,74,77,81],[64,68,71,74,76,80]];
const hit=(midi:number)=>440*2**((midi-69)/12);
export class MazeAudio {
 private ctx:AudioContext|null=null;private master:GainNode|null=null;private musicBus:GainNode|null=null;private fxBus:GainNode|null=null;private noise:AudioBuffer|null=null;private timer=0;private step=0;private next=0;private level=0;private music=false;private effects=false;private hidden=false;
 settings(music:boolean,effects:boolean,level:number,hidden=document.hidden){
  this.level=level;this.hidden=hidden;this.effects=effects;
  if((music||effects)&&!hidden&&!this.ctx&&window.AudioContext){try{const c=new AudioContext();this.ctx=c;this.master=c.createGain();this.musicBus=c.createGain();this.fxBus=c.createGain();this.musicBus.connect(this.master);this.fxBus.connect(this.master);this.master.connect(c.destination);this.master.gain.value=.68;const b=c.createBuffer(1,Math.round(c.sampleRate*.2),c.sampleRate),a=b.getChannelData(0);for(let i=0;i<a.length;i++)a[i]=(Math.random()*2-1)*(1-i/a.length);this.noise=b}catch{return}}
  const c=this.ctx;if(!c)return;
  this.musicBus?.gain.setTargetAtTime(music&&!hidden?.55:0,c.currentTime,.035);this.fxBus?.gain.setTargetAtTime(effects&&!hidden?.8:0,c.currentTime,.03);
  if((music||effects)&&!hidden&&c.state==='suspended')void c.resume().catch(()=>{});
  if(music&&!hidden&&!this.music){this.next=c.currentTime+.07;this.step=0;this.timer=window.setInterval(()=>this.schedule(),100);this.schedule()}
  if((!music||hidden)&&this.music)clearInterval(this.timer);
  this.music=music&&!hidden;
 }
 private tone(bus:GainNode,f:number,t:number,d:number,amp:number,wave:OscillatorType='sine',attack=.025,end=f){const c=this.ctx;if(!c)return;const o=c.createOscillator(),v=c.createGain();o.type=wave;o.frequency.setValueAtTime(f,t);o.frequency.exponentialRampToValueAtTime(Math.max(25,end),t+d);v.gain.setValueAtTime(.0001,t);v.gain.exponentialRampToValueAtTime(amp,t+attack);v.gain.exponentialRampToValueAtTime(.0001,t+d);o.connect(v).connect(bus);o.start(t);o.stop(t+d+.03)}
 private schedule(){const c=this.ctx,b=this.musicBus;if(!c||!b||c.state!=='running')return;if(this.next<c.currentTime)this.next=c.currentTime+.05;const tempo=[.35,.32,.29,.34][this.level],shift=[0,2,-2,5][this.level];while(this.next<c.currentTime+.27){const q=Math.floor(this.step/8)%4,i=this.step%8,t=this.next;if(i===0){chords[q].forEach((m,j)=>this.tone(b,hit(m+shift),t,tempo*8.1,j===0?.10:.037,'sine',.28));this.tone(b,hit(chords[q][0]+shift-12),t,tempo*6,.055,'triangle',.25)}if(i===1||i===3||i===4||i===6){const notes=scales[q],j=(this.step*5+q+this.level)%notes.length;this.tone(b,hit(notes[j]+shift),t,tempo*2.3,.048,'triangle',.022);if(i===4)this.tone(b,hit(notes[j]+shift),t+.16,tempo*2,.014)}this.step++;this.next+=tempo}}
 play(kind:'foot'|'wall'|'relic'|'gate',fast=false){const c=this.ctx,b=this.fxBus;if(!c||!b||!this.effects||this.hidden)return;const t=c.currentTime;if(kind==='foot'||kind==='wall'){if(this.noise){const s=c.createBufferSource(),f=c.createBiquadFilter(),v=c.createGain();s.buffer=this.noise;s.playbackRate.value=.82+Math.random()*.38;f.type='lowpass';f.frequency.value=kind==='foot'?880:350;v.gain.setValueAtTime(kind==='foot'?(fast?.14:.093):.13,t);v.gain.exponentialRampToValueAtTime(.001,t+.13);s.connect(f).connect(v).connect(b);s.start(t);s.stop(t+.14)}this.tone(b,kind==='foot'?81:124,t,.12,.071,'sine',.008,43);return}const notes=kind==='relic'?[76,81,86]:[64,71,76,83];notes.forEach((m,j)=>this.tone(b,hit(m),t+j*.073,.72,.099,'triangle',.026));}
 dispose(){clearInterval(this.timer);void this.ctx?.close().catch(()=>{});this.ctx=null}
}
