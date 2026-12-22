import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {mergeVertices} from 'three/addons/utils/BufferGeometryUtils.js';
import {useEffect,useRef,useState} from 'react';
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import {ArrowLeft,BookOpen,Compass,Flag,Gamepad2,LocateFixed,MapPin,Navigation,Map as MapIcon,RotateCcw,Radio,SlidersHorizontal,Sprout,Volume2,VolumeX,X} from "lucide-react";
import {ControlPanel,WorldControls,loadControls,neutral,saveControls} from './worldControls';
import {approach} from './gamePhysics';
import {PineAudio} from './pineAudio';
import {atmosphere} from './worldAtmosphere';
import {meadowBlades,pineMaterials,postFX} from './pineVisuals';
import {cameraClearance,FIXED_STEP,jumpTick,motorTick,overlaps,type Shape,type Air,type Motor} from './pinePhysics';
import {blankLife,CITY,decodeLife,FARM,farmPlots,people,species,VILLAGE,type Life} from './worldLife';
import {recordings,dispatchLines,type Recording,type DispatchId} from './pineDialogue';
import {advanceStory,CROSSING,HARBOR,RIDGE,storyMissions,harborAction,harborTargets,harborTasks} from './pineStory';
import {buildingGlass,cityBatch,storefrontSign,tiledBox} from './pineCityArt';
import {barkUV,coveredWagon,wagonTracks} from './pineFrontier';
import {horseGait,horseStep} from './pineHorse';
import './openWorld.css';
import './pine/mayhem.css';
import {createMayhem,type MayhemHud,type MayhemSystem} from './pine/mayhem';
import {blankMayhem,decodeMayhem} from './pine/save';
import {CAMPS,GARAGE,SAFE,WEAPON_ORDER,type ShopId} from './pine/arsenal';
import {Banner,FightHud,MapDots,ShopPanel,TouchFight,TroubleLog,type BannerState} from './pine/hud';
import {makeLightBar} from './pine/props';
import type {Env} from './pine/types';
const LIMIT=340, SAVE='ash-pinefall-1';
const sites=[{name:'Pinefall Outpost',x:0,z:12,desc:'Ranger camp',color:'#f5c987'},{name:'Mossgate Ruins',x:79,z:-44,desc:'Forest relay',color:'#8aedbe'},{name:'Slatewatch Peak',x:-70,z:-116,desc:'Summit relay',color:'#9dddf7'},{name:'Ember Shore',x:109,z:80,desc:'Lakeside relay',color:'#ffa17c'}];
const rng=(k:number)=>{const a=Math.sin(k*127.1+311.7)*43758.5453;return a-Math.floor(a)};
const naturalHeight=(x:number,z:number)=>Math.sin(x*.022)*2.9+Math.cos(z*.031)*2.3+Math.sin((x+z)*.063)*.58+Math.max(0,1-Math.hypot((x+70)/72,(z+116)/75))*15-Math.max(0,1-Math.hypot((x-67)/36,(z-74)/48))*10;
const influence=(x:number,z:number,p:{x:number;z:number},radius:number)=>Math.max(0,1-Math.hypot(x-p.x,z-p.z)/radius);
const basin=(x:number,z:number)=>Math.hypot((x-236)/23,(z-260)/14);
const height=(x:number,z:number)=>{const natural=naturalHeight(x,z);const c=Math.max(0,Math.min(1,(73-Math.hypot(x-CITY.x,(z-CITY.z)*.94))/24)),v=Math.max(0,Math.min(1,(46-Math.hypot(x-VILLAGE.x,(z-VILLAGE.z)*.9))/17));const plateau=influence(x,z,RIDGE,105),harbor=Math.min(1,influence(x,z,HARBOR,55)*2);return T.MathUtils.lerp(T.MathUtils.lerp(T.MathUtils.lerp(natural,1.1,v),2.25,c)+plateau*plateau*22,1.30,harbor)-Math.max(0,1-basin(x,z))*5.4};
const HIGHLANDS=CROSSING;
const landmarks=[...sites,VILLAGE,CITY,HIGHLANDS,HARBOR,RIDGE,harborTasks[1],harborTasks[2]];
const wet=(x:number,z:number)=>basin(x,z)<.82||Math.hypot((x-67)/36,(z-74)/48)<.79&&height(x,z)<-1.8;
const tracks=[[[0,12],[21,-17],[51,-25],[79,-44]],[[0,12],[-21,-21],[-31,-51],[-66,-79],[-70,-116]],[[0,12],[17,48],[23,79],[42,115],[91,115],[109,80]],[[0,12],[-34,36],[-75,74],[-119,122],[-164,126],[-164,151],[-150,151]],[ [79,-44],[114,-64],[142,-92],[175,-127],[175,-157] ],[[175,-127],[175,-102],[207,-102],[207,-157],[175,-157]],[[175,-127],[148,-127],[148,-157],[175,-157]],[[-70,-116],[-123,-145],[-210,-163],[-280,-207],[-305,-221]],[[-210,-163],[-198,-225],[-179,-277]],[[109,80],[157,131],[194,184],[237,221]]];
/** 0 inland … 1 by open water, from a ring of samples around the listener. */
function nearWater(x:number,z:number){let hits=0;for(let k=0;k<16;k++){const a=k*Math.PI/8,r=k%2?16:7;if(wet(x+Math.sin(a)*r,z+Math.cos(a)*r))hits++}return Math.min(1,hits/6)}
/** Dissolve foliage that drifts right in front of the camera instead of letting one leaf fill the view. */
function clearLens(m:T.Material){m.onBeforeCompile=s=>{s.fragmentShader=s.fragmentShader.replace('#include <clipping_planes_fragment>','#include <clipping_planes_fragment>\nif(fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))>smoothstep(1.6,4.6,vViewPosition.z))discard;')}}
function trail(x:number,z:number){return tracks.some(line=>line.slice(1).some(([bx,bz],i)=>{const [ax,az]=line[i],dx=bx-ax,dz=bz-az,t=T.MathUtils.clamp(((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz),0,1);return Math.hypot(x-ax-t*dx,z-az-t*dz)<3.1}))}
function saved(){
 const defaults={x:0,z:22,relays:[] as number[],won:false,life:blankLife(),rover:{x:6,z:19,heading:0,kind:0},horses:[] as {x:number;z:number;heading:number}[],mayhem:blankMayhem()};
 const coordinate=(value:unknown,fallback:number)=>typeof value==='number'&&Number.isFinite(value)?T.MathUtils.clamp(value,-LIMIT,LIMIT):fallback;
 try{
  const d=JSON.parse(localStorage.getItem(SAVE)||'null'),heading=d?.rover?.heading;
  return {x:coordinate(d?.x,0),z:coordinate(d?.z,22),relays:Array.isArray(d?.relays)?Array.from(new Set<number>(d.relays.filter((i:unknown)=>i===1||i===2||i===3))):[],won:d?.won===true,life:decodeLife(d?.life),mayhem:decodeMayhem(d?.mayhem),rover:{x:coordinate(d?.rover?.x,6),z:coordinate(d?.rover?.z,19),heading:Number.isFinite(heading)?heading%(2*Math.PI):0,kind:[1,2,3].includes(d?.rover?.kind)?Number(d.rover.kind):0},horses:Array.isArray(d?.horses)?d.horses.slice(0,2).map((v:unknown)=>{const p=v as Partial<{x:number;z:number;heading:number}>|null;return {x:coordinate(p?.x,NaN),z:coordinate(p?.z,NaN),heading:coordinate(p?.heading,0)%(2*Math.PI)}}):defaults.horses};
 }catch{return defaults}
}
interface View{ x:number;z:number;yaw:number;target:number;found:number[];won:boolean;ride:boolean;mounted:boolean;gait:string;speed:number;prompt:string;name:string;day:string;life:Life;fight:MayhemHud|null }
const mat=(color:string)=>new T.MeshStandardMaterial({color,roughness:1});
export default function OpenWorld(){
 const root=useRef<HTMLDivElement>(null),jumpQueued=useRef(false),motion=useRef(new Set<string>()),touch=useRef(neutral()),recenter=useRef(false),action=useRef(()=>{}),reset=useRef(()=>{}),travel=useRef<(where:'outpost'|'village'|'city')=>void>(()=>{}),look=useRef({x:0,y:0,id:-1,lx:0,ly:0});const [initial]=useState(saved);
 const [view,V]=useState<View>({x:initial.x,z:initial.z,yaw:0,target:1,found:initial.relays,won:initial.won,ride:false,mounted:false,gait:'Standing',speed:0,prompt:'',name:'Pinefall Outpost',day:'Morning',life:initial.life,fight:null}),[dialog,D]=useState<{title:string,role:string,clip:Recording}|null>(null),[journal,J]=useState(false),[waypoint,W]=useState<number|null>(null),[toast,N]=useState(''),[map,M]=useState(false),[running,R]=useState(false),[error,E]=useState(''),[loaded,L]=useState(false),[controlOpen,C]=useState(false),[controls,Controls]=useState(loadControls),[audio,A]=useState(false),[detail,Detail]=useState(()=>{try{return localStorage.getItem('ash-pinefall-graphics')!=='performance'}catch{return true}});const [shop,S]=useState<ShopId|null>(null),[banner,B]=useState<BannerState|null>(null),[hurt,H]=useState(0),game=useRef<MayhemSystem|null>(null),reticle=useRef<HTMLDivElement>(null),pointer=useRef({x:0,y:0,t:0,mouse:false,button:0}),rightAim=useRef(false),wheelAt=useRef(0),hitTimer=useRef(0),bannerTimer=useRef(0);const high=useRef(detail);high.current=detail;const tune=useRef(controls);tune.current=controls;const liveRun=useRef(false),mapOpen=useRef(false),sound=useRef<PineAudio|null>(null);liveRun.current=running;mapOpen.current=map||journal||controlOpen||Boolean(dialog)||Boolean(shop);const voice=useRef<HTMLAudioElement|null>(null),speaker=useRef(-1);const [voiceState,setVoiceState]=useState<'loading'|'playing'|'ready'|'error'>('ready');
 function showBanner(b:Omit<BannerState,'id'>){clearTimeout(bannerTimer.current);B({...b,id:Date.now()});bannerTimer.current=window.setTimeout(()=>B(null),3200)}
 useEffect(()=>()=>{clearTimeout(bannerTimer.current);clearTimeout(hitTimer.current)},[]);
 function playConversation(i:number,clip:Recording){
  endRadio();voice.current?.pause();const track=new Audio(`/world/voices/${clip}.mp3`);voice.current=track;speaker.current=i;
  track.volume=.9;setVoiceState('loading');
  const report=(status:typeof voiceState)=>{if(voice.current===track)setVoiceState(status)};
  track.onplaying=()=>report('playing');track.onpause=()=>report('ready');track.onended=()=>report('ready');track.onerror=()=>report('error');
  D({title:people[i].name,role:people[i].role,clip});void track.play().catch(()=>report('error'));
 }
 const [call,Call]=useState<{id:DispatchId,playing:boolean}|null>(null),radioTrack=useRef<HTMLAudioElement|null>(null),radioTimer=useRef(0),soundOn=useRef(false);soundOn.current=audio;
 function endRadio(){clearTimeout(radioTimer.current);radioTrack.current?.pause();radioTrack.current=null;Call(null)}
 function radio(id:DispatchId,hear=soundOn.current){
  endRadio();const track=new Audio(`/world/voices/dispatch-${id}.mp3`);radioTrack.current=track;track.volume=.85;
  const current=()=>radioTrack.current===track;
  // Captions stay up long enough to read, with or without sound.
  const hold=(ms:number)=>{clearTimeout(radioTimer.current);radioTimer.current=window.setTimeout(()=>{if(current())endRadio()},ms)};
  Call({id,playing:false});hold(Math.max(6000,dispatchLines[id].length*75));
  if(!hear)return;
  track.onplaying=()=>{if(current()){clearTimeout(radioTimer.current);Call({id,playing:true})}};
  track.onpause=track.onended=()=>{if(current()){Call({id,playing:false});hold(2500)}};
  void track.play().catch(()=>{});
 }
 useEffect(()=>()=>{clearTimeout(radioTimer.current);radioTrack.current?.pause();radioTrack.current=null},[]);
 useEffect(()=>{sound.current?.duck(Boolean(dialog)&&voiceState==='playing'||Boolean(call?.playing))},[dialog,voiceState,call]);
 function replayVoice(){const track=voice.current;if(track){track.currentTime=0;void track.play().catch(()=>setVoiceState('error'))}}
 useEffect(()=>{if(!dialog){speaker.current=-1;const track=voice.current;voice.current=null;track?.pause()}},[dialog]);
 useEffect(()=>()=>{voice.current?.pause();voice.current=null},[]);
 const toastTimer=useRef(0);function notice(s:string){N(s);clearTimeout(toastTimer.current);toastTimer.current=window.setTimeout(()=>N(''),2600)}useEffect(()=>()=>clearTimeout(toastTimer.current),[]);useEffect(()=>saveControls(controls),[controls]);useEffect(()=>{try{localStorage.setItem('ash-pinefall-graphics',detail?'detailed':'performance')}catch{}},[detail]);
 function toggleAudio(){const a=sound.current??=new PineAudio();a.settings(!audio,!audio,0);A(v=>!v);if(audio)radioTrack.current?.pause()}
 useEffect(()=>{const vis=()=>sound.current?.settings(audio,audio,0,document.hidden);document.addEventListener('visibilitychange',vis);return()=>document.removeEventListener('visibilitychange',vis)},[audio]);
 useEffect(()=>()=>{sound.current?.dispose();sound.current=null},[]);
 useEffect(()=>{const old=document.title;document.title='Pinefall · Open World';return()=>{document.title=old}},[]);
 useEffect(()=>{
  const mount=root.current;if(!mount)return;let renderer:T.WebGLRenderer;try{renderer=new T.WebGLRenderer({antialias:true,powerPreference:'high-performance'})}catch{E('WebGL is unavailable on this device. Enable hardware acceleration or try a browser with WebGL 2.');return}
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.25));renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.02;renderer.shadowMap.type=T.PCFShadowMap;mount.appendChild(renderer.domElement);renderer.domElement.setAttribute('aria-label','Pinefall 3D game world');
  const scene=new T.Scene();scene.background=new T.Color('#d9b6a8');scene.fog=new T.FogExp2('#d9b6a8',.0082);const pmrem=new T.PMREMGenerator(renderer);const envTarget=pmrem.fromScene(new RoomEnvironment(),.04);scene.environment=envTarget.texture;scene.environmentIntensity=.20;pmrem.dispose();const camera=new T.PerspectiveCamera(59,1,.2,510);
  const hemi=new T.HemisphereLight('#c8b6d6','#3e3942',1.02);scene.add(hemi);const sun=new T.DirectionalLight('#ffb87a',3.45);sun.position.set(-105,62,48);scene.add(sun,sun.target);sun.shadow.mapSize.set(2048,2048);sun.shadow.camera.left=-46;sun.shadow.camera.right=46;sun.shadow.camera.top=46;sun.shadow.camera.bottom=-46;sun.shadow.camera.near=2;sun.shadow.camera.far=190;sun.shadow.bias=-.00018;sun.shadow.normalBias=.11;sun.shadow.radius=2.1;sun.shadow.autoUpdate=false;const weather=atmosphere(scene);const surface=pineMaterials(renderer);let composite:ReturnType<typeof postFX>|null=null;let postFailed=false;
  const terrain=new T.PlaneGeometry(720,720,207,207);terrain.rotateX(-Math.PI/2);const a=terrain.attributes.position,colors:number[]=[],roads:number[]=[],urbanRoad:number[]=[];
  for(let i=0;i<a.count;i++){const x=a.getX(i),z=a.getZ(i),h=height(x,z);a.setY(i,h);const track=trail(x,z),urban=Math.hypot(x-CITY.x,z-CITY.z)<44,shore=wet(x,z)||Math.hypot((x-67)/40,(z-74)/51)<.94;const dry=Math.sin(x*.061+z*.053)*.5+.5;const color=new T.Color(urban?(track?'#7d8587':'#9b998d'):track?'#b7a181':shore?'#a19a80':h>12&&z<-215?'#dce5de':influence(x,z,HARBOR,94)>.25?'#a7a579':influence(x,z,CROSSING,99)>.18?'#a88b58':h>10?'#a0a189':'#718d5e').multiplyScalar(.85+dry*.22+rng(i*2)*.10);colors.push(color.r,color.g,color.b);roads.push(urban||track||shore||h>15&&z<-215?.85:0);urbanRoad.push(urban&&track?1:0)}
  terrain.setAttribute('color',new T.Float32BufferAttribute(colors,3));terrain.setAttribute('roadMix',new T.Float32BufferAttribute(roads,1));terrain.setAttribute('urbanMix',new T.Float32BufferAttribute(urbanRoad,1));terrain.computeVertexNormals();const ground=new T.Mesh(terrain,surface.terrain);ground.receiveShadow=true;scene.add(ground);
  const colliders:Shape[]=[];const wallMat=new T.MeshStandardMaterial({color:'#c4b29e',map:surface.wood,normalMap:surface.woodNormal,normalScale:new T.Vector2(1.05,1.05),roughness:.88}),roofMat=new T.MeshStandardMaterial({color:'#909795',map:surface.city.roof,bumpMap:surface.city.roofRelief,bumpScale:.057,roughness:.62}),rockMat=new T.MeshStandardMaterial({map:surface.frontier.granite,normalMap:surface.frontier.graniteNormal,normalScale:new T.Vector2(1.2,1.2),color:'#a6a89b',roughness:.94}),stone=new T.MeshStandardMaterial({color:'#9daaa4',map:surface.slate,roughness:.94}),lamp=new T.MeshStandardMaterial({color:'#ffe4b4',emissive:'#ffb65b',emissiveIntensity:1.15,roughness:.49});
  function box(x:number,y:number,z:number,w:number,h:number,d:number,m:T.Material,tile=0){const q=new T.Mesh(tile?tiledBox(w,h,d,tile):new T.BoxGeometry(w,h,d),m);q.position.set(x,y,z);q.castShadow=h>.38&&w>.19;q.receiveShadow=true;scene.add(q);return q}
  const interiors:{x:number;z:number;w:number;d:number;roof:T.Object3D}[]=[];
  const plaster=mat('#c3ae91'),trim=mat('#44372f'),linen=mat('#847d62'),glassHouse=mat('#779a9e');
  function lodge(x:number,z:number,w:number,d:number,style=0){
   const y=height(x,z),h=style===1?4.8:style===2?3.75:3.3,wall=style===1?stone:style===2?plaster:wallMat;
   function solid(px:number,pz:number,pw:number,pd:number){colliders.push({x:px,z:pz,r:Math.hypot(pw,pd)/2,halfX:pw/2,halfZ:pd/2,y,h})}
   box(x,y-.08,z,w+.3,.23,d+.3,wallMat);
   for(const side of [-1,1]){
    box(x+side*w/2,y+h/2,z,.24,h,d,wall);solid(x+side*w/2,z,.24,d);
    const width=(w-1.65)/2,px=x+side*(w+1.65)/4;
    box(px,y+h/2,z+d/2,width,h,.24,wall);solid(px,z+d/2,width,.24);
    box(px,y+1.88,z+d/2+.134,1.01,1.08,.09,trim);
    box(px,y+1.88,z+d/2+.194,.83,.89,.035,glassHouse);
    box(px,y+1.88,z+d/2+.224,.055,.91,.04,trim);
    box(px,y+1.4,z+d/2+.21,1.15,.105,.23,trim);
   }
   box(x,y+h/2,z-d/2,w,h,.24,wall);solid(x,z-d/2,w,.24);
   box(x,y+(h+2.4)/2,z+d/2,1.65,h-2.4,.24,wall);
   for(const dx of [-.84,.84])box(x+dx,y+1.22,z+d/2+.08,.115,2.46,.31,trim);
   box(x,y+2.43,z+d/2+.08,1.8,.14,.28,trim);
   box(x,y+.035,z+d/2+.65,2.18,.16,1.65,stone);
   const roof=new T.Group();scene.add(roof);
   if(style===2){roof.attach(box(x,y+h+.13,z,w+.56,.29,d+.60,roofMat));roof.attach(box(x,y+h+.36,z,w+.72,.16,d+.76,wallMat));}
   else{for(const side of [-1,1]){const panel=box(x+side*w*.256,y+h+.47,z,w*.58,.19,d+.66,roofMat,3.1);panel.rotation.z=-side*.39;roof.attach(panel)}roof.attach(box(x+w*.31,y+h+1.18,z-d*.27,.65,1.97,.66,stone));}
   interiors.push({x,z,w,d,roof});
   box(x-w*.26,y+.18,z-d*.18,1.22,.28,1.94,trim);box(x-w*.26,y+.41,z-d*.18,1.15,.23,1.8,linen);box(x-w*.26,y+.55,z-d*.43,.85,.13,.40,plaster);
   box(x+w*.24,y+.78,z-d*.23,1.35,.13,.85,wallMat);for(const dx of [-.52,.52])for(const dz of [-.30,.30])box(x+w*.24+dx,y+.39,z-d*.23+dz,.095,.78,.095,trim);
   box(x,y+.045,z+.18,1.8,.032,1.34,linen);
  }
  colliders.push({x:SAFE.x,z:SAFE.z,r:.65,h:1.2,y:height(SAFE.x,SAFE.z)});
  lodge(-8,8,8,6);lodge(9,5,7.5,6.5,1);lodge(-11,18,5.7,5.2,2);lodge(105,87,7,6);
  for(const [i,[x,z,w,d]] of [[-176,118,8,7],[-173,145,8,8],[-155,114,9,8],[-142,133,7,7],[-182,129,9,8],[-278,-218,11,8],[-291,-212,9,9],[-302,-233,12,9],[-267,-229,8,8],[224,214,9,8],[250,210,9,8],[248,232,8,8],[224,235,8,7],[-186,-282,8,7]].entries())lodge(x,z,w,d,i%3);
  const market=mat('#9b5a4f'),canvasRoof=mat('#d3a45e'),brick=mat('#9d827b'),metal=mat('#53616f');
  for(const m of [{x:-158,z:136},{x:181,z:-119},{x:161,z:-133.6}]){const y=height(m.x,m.z);box(m.x,y+.61,m.z,2.8,1.2,1.08,wallMat);for(const dx of [-1.25,1.25])for(const dz of [-.4,.4])box(m.x+dx,y+1.18,m.z+dz,.10,2.36,.1,wallMat);for(let i=0;i<7;i++)box(m.x-1.23+i*.41,y+2.35,m.z,.41,.11,1.48,i%2?canvasRoof:market)}
  const masonry=new T.MeshStandardMaterial({map:surface.city.brick,normalMap:surface.city.brickNormal,normalScale:new T.Vector2(1.15,1.15),roughnessMap:surface.city.brickRough,color:'#c4b1a1',roughness:1});
  const concrete=new T.MeshStandardMaterial({map:surface.city.concrete,normalMap:surface.city.concreteNormal,normalScale:new T.Vector2(.95,.95),roughnessMap:surface.city.concreteRough,color:'#b4bab6',roughness:1});
  const lightConcrete=concrete.clone();lightConcrete.color.set('#c5c0b2');
  const cityMetal=new T.MeshStandardMaterial({color:'#44535a',roughness:.36,metalness:.62,envMapIntensity:1.35});
  type Block={x:number;y:number;z:number;w:number;h:number;d:number;angle:number;color?:string};
  const windows:Block[]=[],frames:Block[]=[],sills:Block[]=[],facadeTrim:Block[]=[],fixtures:Block[]=[],streetMetal:Block[]=[],laneExtras:Block[]=[];
  const shopNames=[['JUNIPER SUPPLY','TOOLS AND TRAIL GOODS','#304b43'],['NORTHBRIDGE EXCHANGE','MARKET AND OFFICES','#334957'],['GLASSWATER COFFEE','ROASTED IN THE VALLEY','#5b4139'],['PINEFALL GARAGE','DISTRICT MOTOR SERVICE','#464b36']];
  function storefront(i:number,x:number,y:number,z:number,w:number){
   const [title,sub,color]=shopNames[i%shopNames.length],face=z+.12;
   box(x,y+1.47,z,w*.83,2.86,.13,cityMetal);
   for(let j=-2;j<=2;j++){
    const px=x+j*w*.145;
    windows.push({x:px,y:y+1.37,z:face,w:w*.13,h:1.91,d:.06,angle:0,color:j===0?'#759997':'#739396'});
    frames.push({x:px,y:y+1.37,z:face-.018,w:w*.145,h:2.03,d:.11,angle:0});
   }
   const map=storefrontSign(title,sub,color);
   const sign=new T.Mesh(new T.PlaneGeometry(w*.77,.91),new T.MeshStandardMaterial({map,emissiveMap:map,emissive:'#fff4df',emissiveIntensity:.26,roughness:.86}));
   sign.position.set(x,y+3.0,face+.16);scene.add(sign);
   const awning=box(x,y+2.53,face+.47,w*.83,.11,1.0,i%2?market:cityMetal);awning.rotation.x=.14;
   for(const dx of [-.31,.31])fixtures.push({x:x+dx*w,y:y+2.39,z:face+.67,w:.23,h:.10,d:.19,angle:0});
  }
  function pane(x:number,y:number,z:number,angle:number,side:number,idx:number){
   const dx=Math.sin(angle)*side,dz=Math.cos(angle)*side;
   frames.push({x:x+dx*.08,y,z:z+dz*.08,w:1.18,h:1.44,d:.15,angle});
   windows.push({x:x+dx*.17,y,z:z+dz*.17,w:1.00,h:1.24,d:.06,angle,color:idx%7===0?'#e4bb83':idx%3?'#638f9e':'#466571'});
   sills.push({x:x+dx*.09,y:y-.75,z:z+dz*.09,w:1.36,h:.09,d:.40,angle});
  }
  for(const [i,x,z,w,d,h] of [[0,157,-145,10,10,15],[1,190,-149,11,12,25],[2,202,-134,9,12,17],[3,151,-110,9,8,11],[4,189,-113,8,10,12],[5,163,-162,11,9,7],[6,177,-150,7,8,17],[7,198,-164,9,8,12],[8,215,-120,9,9,9],[9,210,-150,10,8,14],[10,138,-139,8,10,9],[11,164,-114,6,8,8]]){
   const y=height(x,z),walls=i%3===0?masonry:i%3===1?concrete:lightConcrete;
   box(x,y+h/2,z,w,h,d,walls,2.85);box(x,y+h+.27,z,w+.42,.54,d+.42,roofMat,3.0);
   for(const side of [-1,1]){
    facadeTrim.push({x:x+side*(w/2-.24),y:y+h*.51,z:z+d/2+.12,w:.43,h:h*.98,d:.28,angle:0});
    for(const level of [3.7,h-.31])facadeTrim.push({x,y:y+level,z:z+side*(d/2+.12),w:w+.14,h:.14,d:.31,angle:0});
   }
   box(x-w*.20,y+h+.68,z+d*.19,1.75,.77,1.22,cityMetal);box(x-w*.20,y+h+1.09,z+d*.19,1.56,.13,1.02,concrete,1.22);
   box(x+w*.22,y+h+.49,z-d*.17,1.62,.43,1.07,cityMetal);
   if(h>18){box(x,y+h+2,z,.17,4,.17,cityMetal);box(x,y+h+3.45,z,1.24,.11,.11,cityMetal);fixtures.push({x,y:y+h+4,z,w:.20,h:.22,d:.20,angle:0})}
   colliders.push({x,z,r:Math.hypot(w,d)/2,halfX:w*.5,halfZ:d*.5,h:h+.55,y});
   if(i===0||i===3||i===4||i===5||i===8||i===11)storefront(i,x,y,z+d/2,w);
   for(let f=4.7;f<h-.75;f+=2.55){
    for(let dx=-w/2+1.4;dx<w/2-1;dx+=2.04){pane(x+dx,y+f,z+d/2,0,1,windows.length);pane(x+dx,y+f,z-d/2,0,-1,windows.length)}
    for(let dz=-d/2+1.4;dz<d/2-1;dz+=2.04){pane(x+w/2,y+f,z+dz,Math.PI/2,1,windows.length);pane(x-w/2,y+f,z+dz,Math.PI/2,-1,windows.length)}
   }
  }
  cityBatch(scene,cityMetal,frames);cityBatch(scene,buildingGlass(),windows);cityBatch(scene,lightConcrete,sills);cityBatch(scene,lightConcrete,facadeTrim,true);
  for(const [x,z,dir] of [[172,-130,1],[178,-124,-1],[204,-127,1],[151,-127,-1],[172,-105,1]]){
   const y=height(x,z);
   streetMetal.push({x,y:y+2.12,z,w:.15,h:4.24,d:.15,angle:0},{x:x+dir*.68,y:y+4.16,z,w:1.35,h:.12,d:.14,angle:0},{x:x+dir*1.28,y:y+3.83,z,w:.34,h:.69,d:.25,angle:0});
   for(const [offset,color] of [[.21,'#d35a4e'],[0,'#e6bb64'],[-.21,'#76af80']] as const)fixtures.push({x:x+dir*1.28,y:y+3.83+offset,z:z+.139,w:.16,h:.145,d:.05,angle:0,color});
  }
  for(const [x,z] of [[168,-132],[183,-125],[199,-119],[153,-122]]){
   const y=height(x,z);
   streetMetal.push({x,y:y+.42,z,w:.51,h:.84,d:.48,angle:0},{x,y:y+.86,z,w:.63,h:.09,d:.60,angle:0});
   laneExtras.push({x:x+2,y:y+.034,z,w:.68,h:.045,d:.46,angle:0});
  }
  cityBatch(scene,cityMetal,streetMetal,true);cityBatch(scene,new T.MeshStandardMaterial({color:'white',emissive:'#ddd0ab',emissiveIntensity:.3,roughness:.64}),fixtures.map(p=>({...p,color:p.color??'#f5d49f'})));cityBatch(scene,cityMetal,laneExtras);
  // Textured place signs, village gardens, and city street furniture.
  function sign(text:string,x:number,z:number,angle=0){const y=height(x,z),g=new T.Group();g.position.set(x,y,z);g.rotation.y=angle;for(const dx of [-1.22,1.22]){const p=new T.Mesh(new T.BoxGeometry(.12,2.15,.14),wallMat);p.position.set(dx,1.03,0);p.castShadow=true;g.add(p)}const cv=document.createElement('canvas');cv.width=384;cv.height=96;const ctx=cv.getContext('2d')!;ctx.fillStyle='#2b4037';ctx.fillRect(0,0,384,96);ctx.strokeStyle='#d3b27d';ctx.lineWidth=5;ctx.strokeRect(7,7,370,82);ctx.fillStyle='#ffedc4';ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='bold 30px Georgia';ctx.fillText(text,192,48,306);const tx=new T.CanvasTexture(cv);tx.colorSpace=T.SRGBColorSpace;const m=new T.Mesh(new T.PlaneGeometry(2.8,.67),new T.MeshBasicMaterial({map:tx,side:T.DoubleSide}));m.position.y=1.98;g.add(m);scene.add(g)}
  sign('GLASSWATER HARBOR',236,213);sign('STORM SHELTER',251,238);sign('FROSTLINE OBSERVATORY',-177,-273);sign('JUNIPER CROSSING',-276,-203);sign('WILLOWBEND',-151,124);sign('NORTHBRIDGE',142,-125);sign('FARM & SEEDS',-148,143);sign('MARKET SQUARE',180,-122);sign('PINEFALL RANGER STATION',-1,7);sign('IRON FEATHER ARMS',161,-137.4);sign('SEEDS · TOOLS · LUNCH',-158,140.4,Math.PI);sign('SAM’S RESPRAY',GARAGE.x,GARAGE.z+3.6,Math.PI);
  const planter=mat('#815346'),cushion=mat('#916a52'),decorLeaf=mat('#567f51'),decorFlower=mat('#ddaa7c');
  for(const [x,z] of [[168,-122],[181,-130],[183,-113],[149,-125],[199,-111],[-153,120],[-169,122],[-174,137],[-144,137]]){const y=height(x,z);box(x,y+.23,z,.87,.45,.85,planter);const shrub=new T.Mesh(new T.DodecahedronGeometry(.56,0),decorLeaf);shrub.position.set(x,y+.69,z);shrub.scale.set(1,.76,1);shrub.castShadow=true;scene.add(shrub);for(let j=0;j<3;j++){const q=new T.Mesh(new T.IcosahedronGeometry(.10,0),decorFlower);q.position.set(x+(rng(j+x)-.5)*.63,y+.98,z+(rng(j+z)-.5)*.52);scene.add(q)}}
  for(const [x,z] of [[166,-119],[186,-133],[-159,129],[-170,123]]){const y=height(x,z);box(x,y+.48,z,1.7,.12,.49,cushion);box(x,y+.71,z-.23,1.7,.36,.085,cushion);for(const w of [-.61,.61])box(x+w,y+.22,z,.10,.44,.26,metal)}
  // Painted lane markers and raised sidewalks make the urban district readable at speed.
  for(const [x,z,w,d] of [[169,-135,1.5,49],[181,-137,1.5,46],[154,-121,14,1.3],[192,-122,18,1.3]]){const y=height(x,z);box(x,y+.055,z,w,.14,d,lightConcrete,2.35)}
  for(const z of [-131.5,-123.5])for(let i=0;i<7;i++)box(172.4+i*.85,height(175,z)+.047,z,.43,.055,1.12,mat('#ded8b8'));
  for(let i=0;i<21;i++){const z=-168+i*3.2;if(Math.abs(z+127)<3)continue;box(175,height(175,z)+.027,z,.11,.05,1.3,canvasRoof)}
  for(const [x,z] of [[172,-115],[180,-140],[194,-102],[154,-127],[-159,127],[-144,145],[3,13]]){const y=height(x,z);box(x,y+1.5,z,.13,3,.13,metal);box(x,y+2.92,z,.43,.26,.37,lamp)}
  const soil=mat('#684c38'),stalk=mat('#54783e'),crop=mat('#f19a49');const beds=farmPlots.map(({x,z})=>{const y=height(x,z);box(x,y+.022,z,2.5,.09,2.85,soil);for(let r=-1;r<=1;r++)box(x+r*.65,y+.08,z,.16,.07,2.57,wallMat);const group=new T.Group();group.position.set(x,y+.09,z);for(let j=0;j<5;j++){const u=(j%2-.5)*.76,v=(Math.floor(j/2)-1)*.73;const foliage=new T.Mesh(new T.ConeGeometry(.18,.52,5),stalk);foliage.position.set(u,.28,v);group.add(foliage);const root=new T.Mesh(new T.ConeGeometry(.12,.27,5),crop);root.rotation.z=Math.PI;root.position.set(u,.12,v);group.add(root)}group.visible=false;scene.add(group);return group});
  const crates=[[-163,133],[-161,133],[-168,132],[5,17],[180,-117],[184,-119]].map(([x,z],i)=>{const q=box(x,height(x,z)+.42,z,.84,.84,.84,wallMat);q.rotation.y=i*.29;const brace=new T.Mesh(new T.BoxGeometry(.69,.11,.025),roofMat);brace.position.set(0,0,.424);brace.rotation.z=.7;q.add(brace);return {q,vx:0,vz:0}});

  for(let i=0;i<22;i++){const x=-20+i*1.8,z=-.8;if(i===10||i===11||i===12)continue;box(x,height(x,z)+.62,z,.16,1.28,.18,wallMat);if(i<21&&i!==9)box(x+.9,height(x,z)+.70,z,1.82,.12,.16,wallMat)}
  const missionProps=storyMissions.map(({place},i)=>{
   const y=height(place.x,place.z),g=new T.Group();g.position.set(place.x,y,place.z);scene.add(g);
   const stand=box(place.x,y+.58,place.z,i===0?1.15:1.65,1.16,i===0?.76:1.12,i===0?wallMat:stone);g.attach(stand);
   const gem=new T.Mesh(new T.OctahedronGeometry(.33),new T.MeshStandardMaterial({color:place.color,emissive:place.color,emissiveIntensity:.45,roughness:.36}));gem.position.y=1.66;g.add(gem);
   if(i===2){for(const side of [-1,1])g.attach(box(place.x+side*.75,y+1.75,place.z,.18,3.5,.18,metal));g.attach(box(place.x,y+3.4,place.z,1.75,.18,.19,metal))}
   return gem;
  });
  // Raised waterfront promenade, mooring posts and dock lamps.
  for(let i=0;i<17;i++){const z=241+i*.66;box(236,height(236,z)+.27,z,4.9,.20,.61,wallMat);if(i%4===0)for(const side of [-1,1]){box(236+side*2.32,height(236,z)+.64,z,.22,1.29,.22,trim);box(236+side*2.32,height(236,z)+1.39,z,.30,.28,.30,lamp)}}
  const harborWater=new T.Mesh(new T.CircleGeometry(1,52),new T.MeshStandardMaterial({color:'#3b7b85',metalness:.3,roughness:.32,transparent:true,opacity:.88}));harborWater.rotation.x=-Math.PI/2;harborWater.scale.set(20.3,12.3,1);harborWater.position.set(236,.35,260);scene.add(harborWater);
  const lanternMat=new T.MeshStandardMaterial({color:'#f2c886',emissive:'#e6a550',emissiveIntensity:.78});
  const shelterLamp=box(248,height(248,236)+2.32,236.6,.37,.42,.33,lanternMat);
  const dockGateA=box(236,height(236,249.8)+.89,249.8,4.7,.17,.22,trim),dockGateB=box(236,height(236,249.8)+1.01,249.8,4.6,.09,.21,lanternMat);
  const dockFlag=box(238,height(238,245)+2.15,245,.86,.48,.075,market),weatherPole=box(238,height(238,245)+1.3,245,.13,2.6,.13,metal);
  weatherPole.castShadow=true;
  const boats=[-1,1].map((side,i)=>{
   const g=new T.Group();g.position.set(236+side*3.4,.42,252.5-i*1.6);scene.add(g);
   const hull=new T.Mesh(new T.CylinderGeometry(.58,.32,3.6,8),i?brick:metal);hull.rotation.x=Math.PI/2;hull.scale.set(1,.88,.46);g.add(hull);
   for(const x of [-.45,.45]){const edge=new T.Mesh(new T.BoxGeometry(.11,.15,2.85),wallMat);edge.position.set(x,.31,0);g.add(edge)}
   const seat=new T.Mesh(new T.BoxGeometry(.84,.12,.42),trim);seat.position.y=.24;g.add(seat);return g;
  });
  const ropeGeo=new T.BufferGeometry(),ropeCoords=new Float32Array(12);ropeGeo.setAttribute('position',new T.BufferAttribute(ropeCoords,3));const ropes=new T.LineSegments(ropeGeo,new T.LineBasicMaterial({color:'#dfc498'}));ropes.frustumCulled=false;scene.add(ropes);
  const rainGeo=new T.BufferGeometry(),rainData=new Float32Array(1800);rainGeo.setAttribute('position',new T.BufferAttribute(rainData,3));
  const rainMat=new T.LineBasicMaterial({color:'#b8d7e7',transparent:true,opacity:0,depthWrite:false});const rain=new T.LineSegments(rainGeo,rainMat);rain.frustumCulled=false;scene.add(rain);
  const stormMarker=new T.Mesh(new T.OctahedronGeometry(.26),new T.MeshStandardMaterial({color:'#ffc479',emissive:'#e9a34c',emissiveIntensity:.65}));scene.add(stormMarker);
  // Frontier camps are built from the same timber and fieldstone as the rural buildings.
  scene.add(wagonTracks([tracks[0],tracks[1],tracks[2],tracks[3],tracks[7],tracks[8],tracks[9]],height,surface.frontier.mud));
  const camps=[{x:-36,z:45,heading:.48},{x:-264,z:-221,heading:2.12}],campSmoke=new T.Group();scene.add(campSmoke);
  const campWood=new T.MeshStandardMaterial({color:'#88705a',map:surface.wood,roughness:.95});
  const coal=new T.MeshStandardMaterial({color:'#b06733',emissive:'#e67427',emissiveIntensity:.92});
  for(const [idx,c] of camps.entries()){
   const wagon=coveredWagon(campWood);wagon.position.set(c.x,height(c.x,c.z),c.z);wagon.rotation.y=c.heading;scene.add(wagon);
   colliders.push({x:c.x,z:c.z,r:1.32,h:2.2,y:wagon.position.y});
   const fx=c.x-3.25,fz=c.z+3,fy=height(fx,fz);
   for(let j=0;j<9;j++){
    const a=j*Math.PI*2/9,p=new T.Mesh(new T.DodecahedronGeometry(.22,0),rockMat);p.position.set(fx+Math.cos(a)*.51,fy+.13,fz+Math.sin(a)*.51);p.scale.set(1.1,.74,.93);p.castShadow=true;scene.add(p);
   }
   const ember=new T.Mesh(new T.IcosahedronGeometry(.31,1),coal);ember.position.set(fx,fy+.10,fz);ember.scale.y=.44;scene.add(ember);
   for(const a of [.32,1.8,2.91]){const log=box(fx,fy+.17,fz,.71,.13,.14,trim);log.rotation.y=a;}
   for(const side of [-1,1]){const x=fx+side*1.25;box(x,height(x,fz)+.25,fz,.35,.54,1.33,campWood,1.4)}
   for(let j=0;j<3;j++){const px=c.x+3.7+j*1.5,z=c.z+2.2+Math.sin(j)*.31,y=height(px,z);box(px,y+.53,z,.14,1.10,.14,campWood,1.6);if(j<2)for(const level of [.43,.79])box(px+.74,y+level,z,1.51,.12,.115,campWood,1.6)}
   const count=19,smokeGeo=new T.BufferGeometry(),seeds=new Float32Array(count*3);for(let j=0;j<count;j++)seeds.set([j/count,rng(j+idx*106+770),rng(j+540)],j*3);smokeGeo.setAttribute('position',new T.BufferAttribute(seeds,3));
   const smokeMat=new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{time:{value:0}},vertexShader:`uniform float time;varying float fade;void main(){float phase=fract(position.x+time*.24);vec3 drift=vec3(phase*phase*1.85+sin(phase*6.+position.y*6.)*phase*.30,phase*5.3,phase*phase*.74);vec4 v=modelViewMatrix*vec4(drift,1.);gl_Position=projectionMatrix*v;gl_PointSize=clamp((50.+phase*335.)/max(1.,-v.z),2.,68.);fade=sin(phase*3.14159)*(1.-phase*.83);}`,fragmentShader:`varying float fade;void main(){vec2 p=gl_PointCoord-.5;float a=1.-smoothstep(.11,.49,length(p));gl_FragColor=vec4(.61,.64,.62,a*fade*.17);}`});
   const plume=new T.Points(smokeGeo,smokeMat);plume.position.set(fx,fy+.18,fz);plume.frustumCulled=false;campSmoke.add(plume);
  }
  // Wind-scoured basalt and snow caps give the ridge a distinct silhouette.
  const frostStone=rockMat.clone();frostStone.color.set('#758695');const frostSnow=mat('#d8e5e5'),outcrop=new T.DodecahedronGeometry(1,0);
  for(let i=0;i<31;i++){
   const a=i*2.399,r=17+rng(i+69)*55,x=RIDGE.x+Math.cos(a)*r,z=RIDGE.z+Math.sin(a)*r;
   if(trail(x,z)||i%3===0&&z>RIDGE.z)continue;
   const y=height(x,z),size=.65+rng(i+38)*2.7,g=new T.Mesh(outcrop,frostStone),cap=new T.Mesh(outcrop,frostSnow);
   g.position.set(x,y+size*.38,z);g.scale.set(size,size*.76,size*.83);g.rotation.y=a;g.castShadow=true;g.receiveShadow=true;
   cap.position.set(x+.09,y+size*.83,z);cap.scale.set(size*.67,size*.24,size*.55);cap.rotation.y=a;scene.add(g,cap);
   if(size>1.3)colliders.push({x,z,r:size*.57,h:size*.94,y});
  }
  const instRock=new T.InstancedMesh(new T.DodecahedronGeometry(1,0),rockMat,120),dummy=new T.Object3D();for(let i=0;i<120;i++){const x=(rng(i+200)-.5)*660,z=(rng(i+900)-.5)*660,s=.45+rng(i+191)*1.8;dummy.position.set(x,height(x,z)+s*.18,z);dummy.rotation.set(rng(i)*2,rng(i+1)*7,0);const size=Math.hypot(x-CITY.x,z-CITY.z)<47||CAMPS.some(c=>Math.hypot(x-c.x,z-c.z)<9)?.001:s;dummy.scale.set(size,size*.7,size*.8);dummy.updateMatrix();instRock.setMatrixAt(i,dummy.matrix);if(s>1.4&&size===s&&Math.hypot(x-CITY.x,z-CITY.z)>48&&Math.hypot(x-VILLAGE.x,z-VILLAGE.z)>30&&!trail(x,z)&&Math.hypot(x,z)>24&&!sites.some(b=>Math.hypot(x-b.x,z-b.z)<7))colliders.push({x,z,r:s*.65,h:s*.86,y:height(x,z)})}scene.add(instRock);
  const rings:{block:T.Mesh,x:number,z:number,tall:number,face:number}[]=[];
  for(const i of [1,2,3]){const b=sites[i];for(let k=0;k<12;k++){const angle=k/12*Math.PI*2,x=b.x+Math.cos(angle)*7,z=b.z+Math.sin(angle)*7;if(k===2||k===3)continue;const h=1.3+rng(i+k)*1.25;rings.push({block:box(x,height(x,z)+.65,z,.75,h,.8,stone),x,z,tall:.65+h/2,face:Math.atan2(b.x-x,b.z-z)})}}
  const explorer=new T.Group(),rover=new T.Group(),beacons:T.Mesh[]=[];scene.add(explorer,rover);const fallback=new T.Mesh(new T.CapsuleGeometry(.28,.96,3,6),mat('#ac673e'));fallback.position.y=.77;explorer.add(fallback);const roverBody=new T.Mesh(new T.BoxGeometry(1.65,.85,2.55),mat('#b98c56'));roverBody.position.y=.64;rover.add(roverBody);
  const start=initial,hero=new T.Vector3(start.x,height(start.x,start.z),start.z),car=new T.Vector3(start.rover.x,height(start.rover.x,start.rover.z),start.rover.z);let life=start.life,ticks=0;const motor:Motor={speed:0,lateral:0,steer:0},air:Air={y:hero.y,v:0,grounded:true,buffer:0,grace:0};let accumulator=0,jumpHeld=false,pendingJump=false;const wheels:{g:T.Group,spin:T.Group,front:boolean,at:[number,number]}[]=[];let axlePitch=0,axleRoll=0,bodyY=car.y;let aimBlend=0,facing=Math.PI,carAngle=start.rover.heading,yaw=0,pitch=.48,ride=false,speed=0,jump=0,walkPhase=0,lastFoot=0,lookStamp=-100,found=[...start.relays],won=start.won,alive=true,frame=0,saveClock=0,ui=0,last=performance.now();const velocity=new T.Vector3(),wish=new T.Vector3(),focal=new T.Vector3(),cam=new T.Vector3();const limbs:[T.Group,number][]=[];const shadowTex=document.createElement('canvas');shadowTex.width=shadowTex.height=64;const sg=shadowTex.getContext('2d')!,gr=sg.createRadialGradient(32,32,2,32,32,31);gr.addColorStop(0,'#0009');gr.addColorStop(1,'#0000');sg.fillStyle=gr;sg.fillRect(0,0,64,64);const shadowMap=new T.CanvasTexture(shadowTex);const shadow=(w:number,d:number)=>{const s=new T.Mesh(new T.PlaneGeometry(w,d),new T.MeshBasicMaterial({map:shadowMap,transparent:true,depthWrite:false}));s.rotation.x=-Math.PI/2;scene.add(s);return s};const personShadow=shadow(1.6,1.45),carShadow=shadow(3.4,4.25);explorer.rotation.order='YXZ';explorer.rotation.y=facing;
  const foliage=meadowBlades(),grass=new T.InstancedMesh(foliage.geometry,foliage.material,6400);
  let planted=0;
  for(let i=0;i<8600&&planted<6400;i++){
   const close=i<1150,local=i<4400,x=close?(rng(i+4012)-.5)*53:local?(rng(i+4012)-.5)*160:(rng(i+4012)-.5)*660,z=close?21+(rng(i+2291)-.5)*53:local?19+(rng(i+2291)-.5)*155:(rng(i+2291)-.5)*660;
   if(trail(x,z)||wet(x,z)||Math.hypot(x-CITY.x,z-CITY.z)<47||Math.hypot(x-FARM.x,z-FARM.z)<12||sites.some(b=>Math.hypot(x-b.x,z-b.z)<7))continue;
   dummy.position.set(x,height(x,z)-.045,z);dummy.rotation.set(0,rng(i)*6.283,0);
   const scale=.55+rng(i+77)*.85;dummy.scale.set(scale,scale*(.65+rng(i+621)*.44),scale);dummy.updateMatrix();
   grass.setMatrixAt(planted,dummy.matrix);grass.setColorAt(planted,new T.Color().setHSL(.16+rng(i+11)*.10,.24+rng(i+5)*.24,.40+rng(i+810)*.24));planted++;
  }
  grass.count=planted;grass.receiveShadow=true;grass.computeBoundingSphere();scene.add(grass);
  const hills=new T.InstancedMesh(new T.ConeGeometry(1,1,5,1),mat('#78928d'),19);for(let i=0;i<19;i++){const a=i/19*Math.PI*2;dummy.position.set(Math.cos(a)*420,18+rng(i+44)*11,Math.sin(a)*420);dummy.rotation.set(0,rng(i+9)*6,0);dummy.scale.set(35+rng(i+3)*38,45+rng(i+22)*52,35+rng(i+9)*32);dummy.updateMatrix();hills.setMatrixAt(i,dummy.matrix)}scene.add(hills);
  const trees:{x:number,z:number,s:number,kind:string}[]=[];for(let i=0;i<1780;i++){const x=(rng(i+7772)-.5)*685,z=(rng(i+4444)-.5)*685;if(wet(x,z)||trail(x,z)||camps.some(c=>Math.hypot(x-c.x,z-c.z)<6)||CAMPS.some(c=>Math.hypot(x-c.x,z-c.z)<10)||Math.hypot(x-GARAGE.x,z-GARAGE.z)<6||Math.hypot(x-CITY.x,z-CITY.z)<57||Math.hypot(x-VILLAGE.x,z-VILLAGE.z)<35||Math.hypot(x-HIGHLANDS.x,z-HIGHLANDS.z)<31||sites.some(b=>Math.hypot(b.x-x,b.z-z)<(b===sites[0]?25:11)))continue;const s=.80+rng(i+17)*1.55;const kind=Math.hypot(x-67,z-74)<64||influence(x,z,HARBOR,90)>.28?'willow':influence(x,z,CROSSING,125)>.18||x<-40&&z>25&&rng(i+9)>.61?'aspen':z<-200||height(x,z)>9?'cedar':rng(i+66)>.88?'aspen':'pine';trees.push({x,z,s,kind});colliders.push({x,z,r:s*.24,h:s*4.8,y:height(x,z)})}
  for(let i=1;i<sites.length;i++){const s=sites[i];const beam=new T.Mesh(new T.CylinderGeometry(.095,.28,13,7,1,true),new T.MeshBasicMaterial({color:s.color,transparent:true,opacity:.45,depthWrite:false}));beam.position.set(s.x,height(s.x,s.z)+7.5,s.z);scene.add(beam);beacons.push(beam);const gem=new T.Mesh(new T.OctahedronGeometry(.51),new T.MeshBasicMaterial({color:s.color}));gem.position.set(s.x,height(s.x,s.z)+2.6,s.z);beam.add(gem);gem.position.set(0,-4.9,0)}
  const residents=people.map((p,i)=>{const g=new T.Group();g.position.set(p.x,height(p.x,p.z),p.z);const body=new T.Mesh(new T.CapsuleGeometry(.22,.53,2,5),mat(p.color));body.position.y=.99;g.add(body);const head=new T.Mesh(new T.BoxGeometry(.31,.32,.30),mat(i%2?'#b67b59':'#d7a681'));head.position.y=1.50;g.add(head);const marker=new T.Mesh(new T.OctahedronGeometry(.13),new T.MeshBasicMaterial({color:i<3?'#fee095':'#c5ded6'}));marker.position.y=2.08;g.add(marker);scene.add(g);return {g,marker,body,head,joints:[] as [T.Group,number][],phase:0}});
  const animals=([['Chicken',-160,136],['Chicken',-157,137],['Chicken',-158,132],['Deer',-44,-84],['Deer',-51,-88],['Deer',93,-60],['Sheep',-137,151],['Sheep',-135,156],['Sheep',-139,161],['Duck',91,86],['Duck',88,91],['Duck',81,93],['Fox',-261,-198],['Fox',-216,-164],['Hare',-170,-266],['Hare',223,228],['Hare',244,214]] as const).map(([kind,x,z],i)=>{const g=new T.Group();g.position.set(x,height(x,z),z);const body=new T.Mesh(new T.BoxGeometry(.55,.55,.66),mat(kind==='Sheep'?'#dbd1bd':kind==='Duck'?'#557958':'#a27050'));body.position.y=.31;g.add(body);scene.add(g);return {kind,x,z,g,body,i}});
  const wing=new T.BufferGeometry();wing.setAttribute('position',new T.Float32BufferAttribute([0,0,-.23,0,0,.25,.78,0,-.11],3));wing.computeVertexNormals();const flock=new T.InstancedMesh(wing,new T.MeshBasicMaterial({color:'#334949',side:T.DoubleSide}),24);scene.add(flock);
  const fleetSpecs=[{name:'rover',color:'#a78d64',width:1.7,length:2.73,cab:1.04},{name:'delivery van',color:'#d2bc88',width:1.79,length:3.15,cab:1.32},{name:'touring car',color:'#527f99',width:1.54,length:3.18,cab:.79},{name:'pickup',color:'#a5523e',width:1.80,length:3.43,cab:1.02}] as const;
  function makeVehicle(kind:number,color?:string){
   const spec=fleetSpecs[kind],g=new T.Group(),driver=new T.Group();
   const win=new T.MeshStandardMaterial({color:'#1b2c36',roughness:.06,metalness:.85,envMapIntensity:2.0});
   const rubber=new T.MeshStandardMaterial({color:'#1e2326',roughness:.88,metalness:.05});
   const alloy=new T.MeshStandardMaterial({color:'#c2c9c8',roughness:.22,metalness:.88,envMapIntensity:1.5});
   const paint=new T.MeshPhysicalMaterial({color:color??spec.color,roughness:.28,metalness:.45,clearcoat:.9,clearcoatRoughness:.08,envMapIntensity:1.5});
   const {width:w,length:l,cab}=spec,spin:T.Group[]=[];
   function part(x:number,y:number,z:number,sx:number,sy:number,sz:number,m:T.Material,parent=g){const mesh=new T.Mesh(m===paint&&Math.min(sx,sy,sz)>.16?new RoundedBoxGeometry(sx,sy,sz,1,Math.min(.12,sx*.24,sy*.24,sz*.24)):new T.BoxGeometry(sx,sy,sz),m);mesh.position.set(x,y,z);mesh.castShadow=true;parent.add(mesh);return mesh}
   part(0,.64,0,w,.45,l,paint);part(0,.88,l*.27,w*.94,.15,l*.45,paint);
   const cz=kind===3?.34:kind===2?-.14:-.13,cl=l*(kind===1?.76:kind===3?.37:.49),cy=.82+cab*.46;
   part(0,cy,cz,w*.83,cab*.71,cl,paint);
   part(0,cy+cab*.26,cz+cl/2+.012,w*.70,cab*.32,.023,win).rotation.x=-.16;
   part(0,cy+cab*.26,cz-cl/2-.012,w*.70,cab*.32,.023,win).rotation.x=.12;
   part(0,cy+cab*.47,cz,w*.87,.09,cl+.11,paint);
   const reflector=new T.MeshStandardMaterial({color:'#fff6dd',emissive:'#ffe6b5',emissiveIntensity:1.4,roughness:.18});
   const red=new T.MeshStandardMaterial({color:'#e03a2d',emissive:'#ff2d1a',emissiveIntensity:1.35,roughness:.25});
   for(const side of [-1,1]){
    part(side*w*.419,cy+cab*.25,cz,w*.028,cab*.31,cl*.77,win);
    part(side*w*.438,cy+cab*.25,cz+.045,.035,cab*.37,.098,paint);
    part(side*w*.49,.87,cz-.23,.047,.043,.14,alloy);
    part(side*w*.51,cy+cab*.09,cz+cl*.42,.14,.09,.14,rubber);
    part(side*w*.32,.73,l/2+.016,w*.19,.105,.049,reflector);
    part(side*w*.38,.73,-l/2-.022,.15,.12,.047,red);
    for(const end of [-1,1]){
     const wheel=new T.Group();wheel.position.set(side*w*.48,.34,end*l*.31);g.add(wheel);spin.push(wheel);
     for(const [radius,depth,m] of [[.34,.23,rubber],[.195,.246,alloy],[.08,.26,rubber]] as const){const q=new T.Mesh(new T.CylinderGeometry(radius,radius,depth,16),m);q.rotation.z=Math.PI/2;q.castShadow=true;wheel.add(q)}
    }
   }
   for(const end of [-1,1])part(0,.49,end*l*.51,w*.94,.14,.14,rubber);
   const plateTexture=storefrontSign(`PF ${301+kind*17}`,'PINEFALL DISTRICT','#26363a'),plateMaterial=new T.MeshStandardMaterial({map:plateTexture,roughness:.64});
   const plate=new T.Mesh(new T.PlaneGeometry(.46,.16),plateMaterial);plate.rotation.y=Math.PI;plate.position.set(0,.57,-l*.52);g.add(plate);
   if(kind===1){for(const side of [-1,1]){part(side*w*.45,cy+.08,cz-cl*.49,.035,.37,.035,rubber);part(side*w*.46,cy-.22,cz-cl*.49,.11,.044,.051,alloy)}part(0,cy+.03,cz-cl*.51,.035,cab*.62,.029,alloy);}
   if(kind===2){part(0,.86,-l*.40,w*.71,.068,l*.165,paint);part(0,.53,-l*.513,w*.69,.045,.034,alloy)}
   for(let i=0;i<5;i++)part(0,.63+i*.035,l/2+.024,w*.33,.018,.04,i%2?alloy:rubber);
   if(kind===3)for(const side of [-1,1])part(side*w*.45,.99,-l*.29,.10,.21,l*.39,paint);
   const face=new T.Mesh(new T.SphereGeometry(.092,8,6),mat('#c49773'));face.position.set(-w*.19,cy+cab*.23,cz+cl*.502);driver.add(face);g.add(driver);scene.add(g);return {g,driver,spin};
  }
  function makeCruiser(){
   const v=makeVehicle(2,'#1c2531'),bar=makeLightBar(),white=mat('#e8e5da');bar.group.position.set(0,1.66,-.14);v.g.add(bar.group);
   for(const side of [-1,1]){const door=new T.Mesh(new T.BoxGeometry(.03,.34,.98),white);door.position.set(side*.782,.69,-.16);v.g.add(door)}
   v.g.userData.lights=bar.lamps;v.g.visible=false;return v;
  }
  const routes=[[],[[175,-127],[175,-157],[207,-157],[207,-102],[175,-102]],[[207,-102],[175,-102],[175,-127],[148,-127],[148,-157],[175,-157],[207,-157]],[]];
  const fleet=fleetSpecs.map((_,i)=>{const v=makeVehicle(i),route=routes[i],at=route[0]??(i===3?[-272,-204]:[6,19]);v.g.position.set(at[0],height(at[0],at[1]),at[1]);return {...v,route,segment:0,t:0,occupied:route.length>0}});
  const horses=camps.map((c,i)=>{
   const savedHorse=start.horses[i],x=Number.isFinite(savedHorse?.x)?savedHorse.x:c.x+3.4,z=Number.isFinite(savedHorse?.z)?savedHorse.z:c.z+1.05;
   const g=new T.Group(),body=new T.Group();g.add(body);g.position.set(x,height(x,z),z);g.rotation.y=savedHorse?savedHorse.heading:c.heading+.78-i*.34;scene.add(g);
   return {g,body,legs:[] as T.Group[],phase:0,loaded:false};
  });
  let mounted=-1,ridingModel:T.Object3D|null=null;
  let activeCar=start.rover.kind;
  fleet[activeCar].occupied=false;
  function takeCar(i:number){
   const next=fleet[i],old=fleet[activeCar];old.g.position.copy(car);old.g.rotation.set(0,carAngle,0);old.occupied=false;
   car.copy(next.g.position);carAngle=next.g.rotation.y;
   if(next.occupied){const driver=new T.Mesh(new T.CapsuleGeometry(.18,.85,4,7),mat('#52675d'));const side=Math.cos(carAngle),forward=Math.sin(carAngle);driver.position.set(car.x-side*2.55,height(car.x-side*2.55,car.z+forward*2.55)+.66,car.z+forward*2.55);scene.add(driver);departing.push({g:driver,x:-side,z:forward,age:0});notice(`Driver stepped out · ${fleetSpecs[i].name} taken`)}
   next.occupied=false;activeCar=i;
  }
  const departing:{g:T.Mesh;x:number;z:number;age:number}[]=[];
  const townsfolk=Array.from({length:12},(_,i)=>{const g=new T.Group(),isCity=i<7;const anchor=i>=10?[235+(i-10)*3,243+(i-10)*1.5]:isCity?[171+i%4*3,-125+(i%3-1)*6]:[-165+(i-7)*4,122+(i%3)*4];g.position.set(anchor[0],height(...anchor as [number,number]),anchor[1]);const body=new T.Mesh(new T.CapsuleGeometry(.20,.64,2,6),mat(['#638889','#985e57','#b3915d','#586c9d','#9d7d9b'][i%5]));body.position.y=.82;body.castShadow=true;g.add(body);const head=new T.Mesh(new T.BoxGeometry(.29,.28,.27),mat(i%2?'#97654e':'#d3a886'));head.position.y=1.34;g.add(head);scene.add(g);return {g,anchor,body,head,legs:[] as [T.Group,number][]}});
  const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);function disposeObject(o:T.Object3D){o.traverse(q=>{if(q instanceof T.Mesh){q.geometry.dispose();const m=Array.isArray(q.material)?q.material:[q.material];m.forEach(v=>{if(v instanceof T.MeshStandardMaterial&&v.map instanceof T.CanvasTexture)v.map.dispose();v.dispose()})}})}
  const asset=(name:string,apply:(obj:T.Object3D)=>void)=>loader.load(`/world/${name}.glb`,result=>{const obj=result.scene;obj.traverse(q=>{if(q instanceof T.Mesh&&!q.geometry.attributes.normal){if(name==='explorer'||name==='resident'||name==='horse'){const original=q.geometry;q.geometry=mergeVertices(original);original.dispose()}q.geometry.computeVertexNormals()}});if(alive)apply(obj);else disposeObject(obj)},undefined,()=>{});
  const unseen=new T.MeshBasicMaterial({visible:false}),shaded=(o:T.Object3D)=>{o.traverse(q=>{if(q instanceof T.Mesh){q.castShadow=true;q.receiveShadow=true}});return o};
  asset('mountain',o=>{o.updateMatrixWorld(true);o.traverse(q=>{if(!(q instanceof T.Mesh))return;const rock=q.material as T.MeshStandardMaterial;
   // Keep some shape in the far ranges: cap the haze, less at the summits, but let storms swallow them.
   rock.onBeforeCompile=sh=>{sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nvarying float vRise;').replace('#include <begin_vertex>','#include <begin_vertex>\nvRise=position.y+.5;');sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\nvarying float vRise;').replace('#include <fog_fragment>','float cap=mix(mix(.92,.6,smoothstep(.02,.7,vRise)),1.,clamp((fogDensity-.0078)*90.,0.,1.));gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor,min(1.-exp(-fogDensity*fogDensity*vFogDepth*vFogDepth),cap));')};
   (hills.material as T.Material).dispose();hills.geometry.dispose();hills.geometry=q.geometry.applyMatrix4(q.matrixWorld);hills.material=rock;hills.boundingSphere=null})});
  asset('crate',o=>{for(const c of crates){c.q.children.forEach(b=>(b as T.Mesh).geometry.dispose());c.q.clear();const model=shaded(o.clone(true));model.position.y=-.42;c.q.add(model);c.q.material=unseen}});
  asset('menhir',o=>{for(const r of rings){const model=shaded(o.clone(true));model.position.set(r.x,height(r.x,r.z)-.08,r.z);model.rotation.y=r.face;model.scale.set(1,r.tall+.08,1);scene.add(model);r.block.visible=false}});
  function rig(o:T.Object3D){
   const pieces:T.Mesh[]=[];const joints:[T.Group,number][]=[];
   o.traverse(q=>{if(q instanceof T.Mesh){q.castShadow=true;if(!Array.isArray(q.material)&&/^(leg|boot|arm|hand)-/.test(q.material.name))pieces.push(q)}});
   for(const [side,sign] of [['left',1],['right',-1]] as const)for(const arm of [false,true]){
    const joint=new T.Group();joint.position.set(-sign*(arm?.29:.125),arm?1.31:.79,0);o.add(joint);
    for(const q of pieces){const name=(q.material as T.Material).name;if(name.endsWith(side)&&/^(arm|hand)-/.test(name)===arm)joint.attach(q)}
    joints.push([joint,sign*(arm?-.78:1)]);
   }
   return joints;
  }
  asset('explorer',o=>{explorer.remove(fallback);disposeObject(fallback);ridingModel=o.clone(true);ridingModel.scale.setScalar(.92);const seated=rig(ridingModel);for(let i=0;i<seated.length;i++){const [joint,sign]=seated[i];joint.rotation.x=i%2?-1.12:-.70;joint.rotation.z=i%2?0:sign*.45}ridingModel.visible=false;scene.add(ridingModel);explorer.add(o);limbs.push(...rig(o))});
  asset('resident',o=>{
   const coats=['#6e9995','#ad7a62','#c5a06d','#667ba6','#a7809b'],skins=['#ac765b','#d5a582','#865839','#c69570'],hair=['#322922','#554539','#312c2b','#82716a'];
   for(const [i,person] of [...residents,...townsfolk].entries()){
    const model=o.clone(true),coat=i<residents.length?people[i].color:coats[i%coats.length],skin=skins[i%skins.length];
    // Each named villager keeps one signature item (acc-mara, acc-ivo…); townsfolk keep none.
    const own=i<residents.length?`acc-${people[i].name.toLowerCase()}`:'',extra:T.Object3D[]=[];
    model.traverse(q=>{if(q instanceof T.Mesh&&!Array.isArray(q.material)&&q.material.name.startsWith('acc-')&&q.material.name!==own)extra.push(q)});
    extra.forEach(q=>q.removeFromParent());
    model.scale.set(.92+i%4*.037,.91+i%5*.036,.92+i%4*.037);
    model.traverse(q=>{if(q instanceof T.Mesh&&!Array.isArray(q.material)){
     const label=q.material.name,next=label==='coat'||label.startsWith('arm-')?coat:label==='skin'||label.startsWith('hand-')?skin:label==='hair'?hair[i%hair.length]:null;
     if(next){const m=q.material.clone() as T.MeshStandardMaterial;m.color.set(next);q.material=m}
    }});
    person.g.remove(person.body,person.head);disposeObject(person.body);disposeObject(person.head);
    const joints=rig(model);person.g.add(model);if('legs' in person)person.legs.push(...joints);else person.joints.push(...joints);
   }
   game.current?.setTemplate(o);
  });asset('rover',o=>{const parts:T.Mesh[]=[];o.traverse(q=>{if(q instanceof T.Mesh){q.castShadow=true;if(!Array.isArray(q.material)&&q.material.name.startsWith('wheel-'))parts.push(q)}});rover.remove(roverBody);disposeObject(roverBody);rover.add(o);for(let a=0;a<2;a++)for(let b=0;b<2;b++){const x=a===0?-.91:.91,z=b===0?-.79:.79,g=new T.Group(),spin=new T.Group();g.position.set(x,.38,z);g.add(spin);o.add(g);o.updateMatrixWorld(true);for(const piece of parts)if((piece.material as T.Material).name===`wheel-${a}-${b}`)spin.attach(piece);wheels.push({g,spin,front:b===1,at:[x,z]})}});asset('shrine',o=>{o.traverse(q=>{if(q instanceof T.Mesh){q.castShadow=true;q.receiveShadow=true}});for(const s of sites.slice(1)){const copy=o.clone(true);copy.position.set(s.x,height(s.x,s.z),s.z);scene.add(copy)}});
  for(const kind of [...species,'Chicken'] as const)asset(kind.toLowerCase(),o=>animals.filter(a=>a.kind===kind).forEach(a=>{a.g.remove(a.body);disposeObject(a.body);const model=o.clone(true);model.traverse(q=>{if(q instanceof T.Mesh)q.castShadow=true});a.g.add(model)}));
  asset('horse',o=>{for(const stall of horses){
   const horse=o.clone(true),parts:T.Mesh[]=[];horse.traverse(q=>{if(q instanceof T.Mesh){q.castShadow=true;q.receiveShadow=true;if(!Array.isArray(q.material)&&q.material.name.startsWith('horse-leg-'))parts.push(q)}});
   for(let i=0;i<4;i++){const joint=new T.Group();joint.position.set(i<2?-.2:.2,1.04,i%2?.42:-.59);horse.add(joint);for(const p of parts)if((p.material as T.Material).name===`horse-leg-${i}`)joint.attach(p);stall.legs.push(joint)}
   stall.body.add(horse);stall.loaded=true;
  }});
  for(const kind of ['pine','aspen','cedar','willow'])asset(kind,o=>{const patch=trees.filter(t=>t.kind===kind);if(!patch.length){disposeObject(o);return}o.updateMatrixWorld(true);o.traverse(q=>{if(!(q instanceof T.Mesh))return;const label=!Array.isArray(q.material)?q.material.name:'';
  if(['563e34','594435','634939','e2d6ae'].includes(label)){
   // barkUV walks the vertices triangle by triangle; vertex colours carry baked occlusion.
   if(q.geometry.index){const indexed=q.geometry;q.geometry=indexed.toNonIndexed();indexed.dispose()}
   barkUV(q.geometry);q.material=new T.MeshStandardMaterial({map:surface.frontier.bark,bumpMap:surface.frontier.barkRelief,bumpScale:.097,color:kind==='aspen'?'#d5c3a2':'#857568',roughness:.95,vertexColors:!!q.geometry.attributes.color});
  }
  clearLens(q.material as T.Material);
  const inst=new T.InstancedMesh(q.geometry,q.material,patch.length);inst.receiveShadow=true;patch.forEach(({x,z,s},i)=>{dummy.position.set(x,height(x,z),z);dummy.rotation.set(0,rng(i)*6.28,0);dummy.scale.set(s,s,s);dummy.updateMatrix();inst.setMatrixAt(i,dummy.matrix.clone().multiply(q.matrixWorld));inst.setColorAt(i,new T.Color().setScalar(.77+rng(i+24)*.32))});inst.castShadow=true;scene.add(inst)})});
  const resize=()=>{const w=mount.clientWidth,h=mount.clientHeight;if(!w||!h)return;const ratio=Math.min(devicePixelRatio,high.current?1.5:1.22,Math.sqrt((high.current?1350000:760000)/(w*h)));renderer.setPixelRatio(ratio);renderer.setSize(w,h);composite?.resize(w,h,ratio);camera.aspect=w/h;camera.updateProjectionMatrix()};const obs=new ResizeObserver(resize);obs.observe(mount);resize();
  const mark=()=>{try{localStorage.setItem(SAVE,JSON.stringify({x:hero.x,z:hero.z,relays:found,won,life,rover:{x:car.x,z:car.z,heading:carAngle,kind:activeCar},horses:horses.map(({g})=>({x:g.position.x,z:g.position.z,heading:g.rotation.y})),mayhem:game.current?.state??start.mayhem}))}catch{}};
  const hash=new Map<string,typeof colliders>();const bucket=(x:number,z:number)=>`${Math.floor(x/12)}:${Math.floor(z/12)}`;for(const o of colliders){const k=bucket(o.x,o.z),row=hash.get(k)||[];row.push(o);hash.set(k,row)}
  function nearby(x:number,z:number){const list:typeof colliders=[];for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)list.push(...hash.get(bucket(x+i*12,z+j*12))||[]);return list}
  function blocked(x:number,z:number,r:number,y?:number){return (won&&life.story===1&&(life.harbor&2)!==0&&Math.abs(x-236)<2.4+r&&Math.abs(z-249.8)<.16+r)|| Math.abs(x)>LIMIT||Math.abs(z)>LIMIT||wet(x,z)||nearby(x,z).some(o=>(y===undefined||y<(o.y??height(o.x,o.z))+(o.h??1))&&overlaps(o,x,z,r))}
  function step(p:T.Vector3,dx:number,dz:number,r:number,y?:number){let hits=0;const nx=p.x+dx,nz=p.z+dz;for(const c of crates){const at=c.q.position;if((at.x-nx)**2+(at.z-nz)**2<(r+.62)**2){const d=Math.hypot(dx,dz);const force=r>.7?3.4:1.2;if(d>.0001){const impulse=Math.min(.28,d*force*1.75);c.vx+=dx/d*impulse;c.vz+=dz/d*impulse;if(Math.hypot(at.x-p.x,at.z-p.z)>Math.hypot(at.x-nx,at.z-nz)){dx*=.27;dz*=.27}}}}if(!blocked(p.x+dx,p.z,r,y))p.x+=dx;else hits++;if(!blocked(p.x,p.z+dz,r,y))p.z+=dz;else hits++;p.y=height(p.x,p.z);return hits}
  function near(){return sites.findIndex(s=>Math.hypot(s.x-hero.x,s.z-hero.z)<(s===sites[0]?5.5:4.2))}
  type Use={type:string;i:number;label:string;run?:()=>void};
  const special=(mode:'foot'|'car'|'horse'):Use|null=>{const a=game.current?.context(mode);return a?{type:'mayhem',i:0,label:a.label,run:a.run}:null};
  function context():Use|null{if(mounted>=0)return special('horse')??{type:'dismount',i:mounted,label:'Dismount horse'};if(ride)return special('car')??{type:'ride',i:0,label:`Exit ${fleetSpecs[activeCar].name}`};const i=near();if(i>0&&!found.includes(i))return {type:'relay',i,label:'Activate relay'};if(i===0&&found.length===3&&!won)return {type:'report',i,label:'Report to outpost'};const mission=won?storyMissions[life.story]:null;if(won&&life.story===1){const task=harborTargets(life.harbor).find(n=>Math.hypot(hero.x-harborTasks[n].x,hero.z-harborTasks[n].z)<3.2);if(task!==undefined)return {type:'harbor',i:task,label:harborTasks[task].action}}if(mission&&life.story!==1&&Math.hypot(hero.x-mission.place.x,hero.z-mission.place.z)<4.2)return {type:'mission',i:life.story,label:mission.action};const extra=special('foot');if(extra)return extra;const d=(x:number,z:number)=>Math.hypot(x-hero.x,z-hero.z);const bed=farmPlots.findIndex(p=>d(p.x,p.z)<1.62);if(bed>=0)return {type:'plot',i:bed,label:game.current?.plotLabel(bed)??''};
   const mount=horses.findIndex(h=>h.loaded&&d(h.g.position.x,h.g.position.z)<2.85);if(mount>=0)return {type:'mount',i:mount,label:'Mount horse'};
   const npc=residents.findIndex(o=>d(o.g.position.x,o.g.position.z)<2.4&&!game.current?.busy(o.g));if(npc>=0)return {type:'npc',i:npc,label:people[npc].name==='Ivo'&&game.current?.sellable()?'Sell harvest to Ivo':`Talk to ${people[npc].name}`};const animal=animals.findIndex(o=>o.kind!=='Chicken'&&!life.seen.includes(o.kind)&&d(o.g.position.x,o.g.position.z)<8.5);if(animal>=0)return {type:'animal',i:animal,label:`Observe ${animals[animal].kind.toLowerCase()}`};const other=fleet.findIndex((v,j)=>j!==activeCar&&d(v.g.position.x,v.g.position.z)<3.45);if(other>=0&&d(fleet[other].g.position.x,fleet[other].g.position.z)<d(car.x,car.z))return {type:'take',i:other,label:`${fleet[other].occupied?'Take over':'Enter'} ${fleetSpecs[other].name}`};return d(car.x,car.z)<3.8?{type:'ride',i:0,label:`Enter ${fleetSpecs[activeCar].name}`}:null}
  function update(v:Life){life=v;mark()}
  action.current=()=>{if(mapOpen.current||game.current?.frozen)return;const q=context();if(!q)return;const i=q.i;if(q.type==='mayhem'){q.run?.();return}if(q.type==='relay'){found=[...found,i];sound.current?.play('relic');radio(`relay-${found.length}` as DispatchId);mark();return}if(q.type==='report'){won=true;sound.current?.play('gate');radio('restored');mark();return}
   if(q.type==='harbor'){
    if(i===3){update({...life,story:advanceStory(life.story,won,1)});radio('harbor-clear')}
    else {const harbor=harborAction(life.harbor,i);update({...life,harbor});if(i===0)radio('harbor-warned');else if(harbor===7)radio('harbor-ready');else notice(i===1?'Boats secured · outer dock closed until all-clear':'Shelter opened · crew heading indoors')}
    sound.current?.play(i===3?'gate':'relic');return;
   }
   if(q.type==='mission'){const story=advanceStory(life.story,won,i);if(story!==life.story){update({...life,story});sound.current?.play('relic');radio(story===1?'crossing':'beacon')}return}
   if(q.type==='plot'){game.current?.tend(i);return}
   if(q.type==='npc'){
    const npc=people[i];let clip=npc.name.toLowerCase() as Recording,next={...life,talked:Array.from(new Set([...life.talked,npc.name]))};
    if(npc.name==='Mara'&&!life.seeds){next={...next,seeds:6};clip='mara-seeds'}
    if(npc.name==='Ivo'&&game.current?.sellable()){const carrots=life.carrots,gold=game.current.sell();update({...life,talked:next.talked});notice(`Sold your harvest · +${gold} coins`);if(carrots)playConversation(i,'ivo-sale');return}
    if(npc.name==='Lin'&&['Deer','Sheep','Duck'].every(s=>life.seen.some(kind=>kind===s)))clip='lin-complete';
    update(next);playConversation(i,clip);return;
   }
   if(q.type==='animal'){const kind=animals[i].kind;if(kind==='Chicken')return;update({...life,seen:[...life.seen,kind]});notice(`${kind} recorded in your field journal`);sound.current?.play('journal');return}
   if(q.type==='mount'){
    mounted=i;ride=true;hero.copy(horses[i].g.position);yaw=horses[i].g.rotation.y+Math.PI;pitch=.39;syncMotion();camera.userData.ready=false;mark();return;
   }
   if(q.type==='dismount'){
    const horse=horses[i].g,foundSpot=[1,-1].map(side=>({x:horse.position.x+Math.cos(horse.rotation.y)*side*1.46,z:horse.position.z-Math.sin(horse.rotation.y)*side*1.46})).find(p=>!blocked(p.x,p.z,.35));
    if(!foundSpot){notice('Move the horse into an open spot to dismount');return}
    mounted=-1;ride=false;hero.set(foundSpot.x,height(foundSpot.x,foundSpot.z),foundSpot.z);syncMotion();mark();return;
   }
   if(q.type==='take'){const stolen=fleet[i].occupied;takeCar(i);ride=true;hero.copy(car);syncMotion();yaw=carAngle+Math.PI;mark();if(stolen)game.current?.carjacked();return}
   if(ride){const nx=car.x+Math.cos(carAngle)*1.9,nz=car.z-Math.sin(carAngle)*1.9;if(!blocked(nx,nz,.36)){ride=false;hero.set(nx,height(nx,nz),nz);syncMotion();mark()}else{const u=car.x-Math.cos(carAngle)*1.9,v=car.z+Math.sin(carAngle)*1.9;if(!blocked(u,v,.36)){ride=false;hero.set(u,height(u,v),v);syncMotion();mark()}}}else{ride=true;syncMotion();yaw=carAngle+Math.PI}};
  travel.current=(where)=>{if(game.current?.frozen)return;if(game.current?.wanted){notice('No fast travel while the law is after you');M(false);return}const p=where==='village'?VILLAGE:where==='city'?CITY:sites[0];if(where!=='outpost'&&!life.visited.includes(p.name))return;const z=p.z+5;hero.set(p.x,height(p.x,z),z);mounted=-1;ride=false;syncMotion();camera.userData.ready=false;mark();M(false);notice(`Arrived at ${p.name}`)};
  function syncMotion(){speed=motor.speed=motor.steer=motor.lateral=0;air.y=hero.y;air.v=air.buffer=jump=0;air.grounded=true;velocity.set(0,0,0);bodyY=car.y;aimBlend=0;axlePitch=axleRoll=0;accumulator=0;pendingJump=false;}
  reset.current=()=>{if(game.current?.frozen)return;if(game.current?.wanted){notice('Lose the law before heading home');return}mounted=-1;ride=false;activeCar=0;hero.set(0,height(0,22),22);car.set(6,height(6,19),19);carAngle=0;yaw=0;syncMotion();camera.userData.ready=false;mark()};
  if(blocked(hero.x,hero.z,.28)){const origin=hero.clone();for(let i=1;i<18;i++){const x=origin.x+Math.cos(i*2.399)*i*.65,z=origin.z+Math.sin(i*2.399)*i*.65;if(!blocked(x,z,.28)){hero.set(x,height(x,z),z);break}}syncMotion()}

  const env:Env={scene,camera,height,blocked,nearby,asset,rig,hero,car,makeCruiser,update,notice,
   player:()=>({ride,mounted:mounted>=0,speed,heading:mounted>=0?horses[mounted].g.rotation.y:ride?carAngle:facing,yaw,pitch,indoors:interiors.some(r=>Math.abs(hero.x-r.x)<r.w/2&&Math.abs(hero.z-r.z)<r.d/2)}),
   face:angle=>{facing=angle},
   teleport:(x,z)=>{mounted=-1;ride=false;hero.set(x,height(x,z),z);syncMotion();camera.userData.ready=false;mark()},
   shoveCar:(dx,dz)=>{if(!blocked(car.x+dx,car.z+dz,1.02)){car.x+=dx;car.z+=dz}},
   life:()=>life,
   sound:(kind,volume=1)=>sound.current?.play(kind,false,volume),siren:level=>sound.current?.siren(level),chopper:level=>sound.current?.chopper(level),
   radio:id=>radio(id),banner:showBanner,
   openShop:id=>{M(false);J(false);D(null);C(false);S(id)},
   hit:kill=>{const el=reticle.current;if(!el)return;el.dataset.hit=kill?'down':'yes';clearTimeout(hitTimer.current);hitTimer.current=window.setTimeout(()=>{delete el.dataset.hit},150)},
   hurt:()=>H(n=>n+1),touch:matchMedia('(pointer:coarse)').matches};
  const mayhem=createMayhem(env,{saved:start.mayhem,residents,townsfolk,chickens:animals.filter(a=>a.kind==='Chicken').map(a=>a.g),beds,vehicles:()=>fleet.filter((v,i)=>i!==activeCar&&v.g.visible).map(v=>v.g)});
  game.current=mayhem;

  function tick(now:number){if(!alive)return;frame=requestAnimationFrame(tick);const dt=Math.min(.045,(now-last)/1000);last=now;if(document.hidden)return;ticks+=dt;for(const plume of campSmoke.children)if(plume instanceof T.Points){const p=plume.material as T.ShaderMaterial;p.uniforms.time.value=ticks;plume.visible=Math.hypot(hero.x-plume.position.x,hero.z-plume.position.z)<100}const wantShadow=high.current;foliage.clock.value=ticks;grass.count=wantShadow?planted:Math.min(2050,planted);if(renderer.shadowMap.enabled!==wantShadow){renderer.shadowMap.enabled=wantShadow;sun.castShadow=wantShadow;scene.traverse(o=>{if(o instanceof T.Mesh)(Array.isArray(o.material)?o.material:[o.material]).forEach(m=>m.needsUpdate=true)});sun.shadow.needsUpdate=true;resize()}const stormDist=Math.hypot(hero.x-HARBOR.x,hero.z-HARBOR.z),storm=won&&life.story===1?Math.max(0,Math.min(1,(121-stormDist)/65))*(life.harbor&1?1:.53):0;const cycle=(ticks*.0048+.16)%1,daylight=(.5+.5*Math.sin(cycle*Math.PI*2))*(1-.63*storm);const daytime=storm>.25?'Storm warning':daylight>.74?'Daylight':daylight>.41?'Golden hour':'Nightfall';const cday=new T.Color('#a9cbd0').lerp(new T.Color('#304958'),Math.max(0,1-daylight)*.83).lerp(new T.Color('#536d7d'),storm*.7);(scene.background as T.Color).copy(cday);(scene.fog as T.FogExp2).color.copy(cday);(scene.fog as T.FogExp2).density=.0078+storm*.011;hemi.intensity=1.04+daylight*.86;sun.intensity=.73+daylight*2.65;sun.color.set('#c1d7ff').lerp(new T.Color('#ffe1b0'),daylight);if(wantShadow&&ui<.018){const sx=Math.round(hero.x/3)*3,sz=Math.round(hero.z/3)*3;sun.target.position.set(sx,0,sz);sun.position.set(sx-54,87,sz+37);sun.shadow.needsUpdate=true}
   for(const [i,gem] of missionProps.entries()){gem.visible=won&&life.story===i&&(i!==1||harborTargets(life.harbor).some(n=>n===0||n===3));gem.rotation.y=ticks*1.25;gem.position.y=1.65+Math.sin(ticks*2.5)*.13;}
   const harborOpen=life.story>1,secured=(life.harbor&2)!==0,docked=secured||harborOpen,dockClosed=won&&life.story===1&&secured;
   dockGateA.visible=dockGateB.visible=dockClosed;shelterLamp.visible=(life.harbor&4)!==0;dockFlag.visible=storm>.19;dockFlag.rotation.y=Math.sin(ticks*7)*.32;
   harborWater.material.roughness=.32+storm*.35;
   for(const [i,boat] of boats.entries()){
    const side=i?1:-1;boat.position.x=236+side*(docked?3.06:3.50+Math.sin(ticks*1.7+i)*storm*.47);boat.position.y=.56+Math.sin(ticks*2+i)*(.052+storm*.12);boat.rotation.z=Math.sin(ticks*2.3+i)*(.04+storm*(docked?.12:.31));
    ropeCoords.set([236+side*2.28,height(236,249)+.80,249,boat.position.x,boat.position.y+.23,boat.position.z],i*6);
   }
   ropes.visible=docked;ropeGeo.attributes.position.needsUpdate=docked;
   const nextHarbor=harborTargets(life.harbor)[0];stormMarker.visible=won&&life.story===1&&(nextHarbor===1||nextHarbor===2);
   if(stormMarker.visible){const task=harborTasks[nextHarbor];stormMarker.position.set(task.x,height(task.x,task.z)+2.1+Math.sin(ticks*3)*.15,task.z);stormMarker.rotation.y=ticks*1.7}
   rain.visible=storm>.04;rainMat.opacity=storm*.43;
   if(rain.visible){const drops=wantShadow?300:135;rainGeo.setDrawRange(0,drops*2);for(let i=0;i<drops;i++){
    const x=hero.x+(rng(i*3+8901)-.5)*35,z=hero.z+(rng(i*3+8902)-.5)*35,y=hero.y+13-(rng(i*3+8903)*20+ticks*15)%20;
    rainData.set([x,y,z,x+.20,y-.76,z+.14],i*6);
   }rainGeo.attributes.position.needsUpdate=true}
   for(const [i,o] of residents.entries()){
    if(mayhem.busy(o.g)){o.marker.visible=false;continue}
    const p=people[i],at=o.g.position,gap=Math.hypot(at.x-hero.x,at.z-hero.z),near=gap<4.1,chat=speaker.current===i,voicing=chat&&!!voice.current&&!voice.current.paused&&!voice.current.ended;
    const work=(ticks+i*4)%24,walking=!near&&!chat&&(work<8||work>15),legSpeed=i===4?1.5:.85;
    let angle=o.g.rotation.y,moved=0;
    if((near||chat)&&gap>.1)angle=Math.atan2(hero.x-at.x,hero.z-at.z);
    else if(walking){const radius=[1.6,1.2,2.1,1.7,3.3,2.3,2.5][i],swing=(ticks*.18+i)+(work>15?Math.PI:0),x=p.x+Math.sin(swing)*radius,z=p.z+Math.cos(swing)*radius*.76,dx=x-at.x,dz=z-at.z,len=Math.hypot(dx,dz);
     if(len>.15){const stride=Math.min(len,legSpeed*dt),nx=at.x+dx/len*stride,nz=at.z+dz/len*stride;if(!blocked(nx,nz,.24)){at.x=nx;at.z=nz;moved=stride;angle=Math.atan2(dx,dz)}}
    }
    o.phase+=moved*6.4;at.y=height(at.x,at.z)+(moved?Math.abs(Math.sin(o.phase))*.032:Math.sin(ticks*1.9+i)*.012);
    o.g.rotation.y+=Math.atan2(Math.sin(angle-o.g.rotation.y),Math.cos(angle-o.g.rotation.y))*Math.min(1,dt*8);
    o.marker.rotation.y=ticks*1.5;o.marker.position.y=2.08+Math.sin(ticks*2+i)*.09;o.marker.visible=!chat;
    const voiceTime=voice.current?.currentTime??0,wave=near&&!chat&&work<1.6;
    for(const [index,[joint,sign]] of o.joints.entries()){
     const arm=index%2===1;
     const gesture=voicing&&arm?-.43+Math.sin(voiceTime*(i%3+3)+index)*(.16+(i%3)*.065):wave&&index===1?-1.17+Math.sin(work*13)*.27:!near&&!walking&&arm?-.19+Math.sin(ticks*(i===3?4.8:2.1)+index)*.14:0;
     joint.rotation.x=approach(joint.rotation.x,moved?Math.sin(o.phase)*sign*.57:gesture,11,dt);
     joint.rotation.z=approach(joint.rotation.z,voicing&&arm?sign*.15:wave&&index===1?-.42:0,8,dt);
    }
   }
   for(const a of animals){const time=ticks*(a.kind==='Duck'?.51:.22)+a.i*1.78;const radius=a.kind==='Deer'?5.6:a.kind==='Sheep'?3.3:a.kind==='Chicken'?2.8:4.3;const close=Math.hypot(hero.x-a.g.position.x,hero.z-a.g.position.z)<5.3&&(a.kind==='Deer'||a.kind==='Fox'||a.kind==='Hare')||mayhem.spooked(a.g.position);const x=a.x+Math.sin(time)*radius,z=a.z+Math.cos(time*.83)*radius*.8;const dx=close?(a.g.position.x-hero.x)*.67:x-a.g.position.x,dz=close?(a.g.position.z-hero.z)*.67:z-a.g.position.z;const speed=close?3.9:a.kind==='Duck'?1.3:a.kind==='Fox'?1.85:a.kind==='Hare'?1.45:1.05;const mag=Math.hypot(dx,dz);if(mag>.16){const u=a.g.position.x+dx/mag*speed*dt,v=a.g.position.z+dz/mag*speed*dt;if(a.kind==='Duck'||!blocked(u,v,.25)){a.g.position.x=u;a.g.position.z=v;a.g.rotation.y=Math.atan2(dx,dz)}}a.g.position.y=(a.kind==='Duck'&&wet(a.g.position.x,a.g.position.z)?-1.79:height(a.g.position.x,a.g.position.z))+(a.kind==='Hare'?.16:.04)*Math.abs(Math.sin(ticks*8+a.i));}
   for(const c of crates){const p=c.q.position,u=p.x+c.vx*dt,v=p.z+c.vz*dt;if(blocked(u,v,.40)){c.vx*=-.24;c.vz*=-.24}else{p.x=u;p.z=v}p.y=height(p.x,p.z)+.42;c.q.rotation.y+=(c.vx-c.vz)*dt*.15;c.vx*=Math.exp(-3.1*dt);c.vz*=Math.exp(-3.1*dt);c.vx=T.MathUtils.clamp(c.vx,-8,8);c.vz=T.MathUtils.clamp(c.vz,-8,8)}
   for(const [i,v] of fleet.entries()){
    v.g.visible=i!==activeCar||i!==0;v.driver.visible=v.occupied;
    if(i===activeCar)continue;
    if(!v.occupied)continue;
    const a=v.route[v.segment],b=v.route[(v.segment+1)%v.route.length],len=Math.hypot(b[0]-a[0],b[1]-a[1]);
    const x=T.MathUtils.lerp(a[0],b[0],v.t),z=T.MathUtils.lerp(a[1],b[1],v.t),heading=Math.atan2(b[0]-a[0],b[1]-a[1]);
    const pace=i===1?5.3:7.4,clear=Math.hypot(x-hero.x,z-hero.z)>5.6&&Math.hypot(x-car.x,z-car.z)>4.4&&fleet.every((other,j)=>j===i||j===activeCar||Math.hypot(x+Math.sin(heading)*2-other.g.position.x,z+Math.cos(heading)*2-other.g.position.z)>2.9);
    if(clear){v.t+=dt*pace/len;v.spin.forEach(w=>w.rotation.x+=dt*pace/.34);if(v.t>=1){v.segment=(v.segment+1)%v.route.length;v.t=0}}
    v.g.position.set(x,height(x,z),z);v.g.rotation.y+=Math.atan2(Math.sin(heading-v.g.rotation.y),Math.cos(heading-v.g.rotation.y))*Math.min(1,dt*9);
   }
   for(let i=departing.length-1;i>=0;i--){const d=departing[i],p=d.g.position;d.age+=dt;if(d.age>5){scene.remove(d.g);disposeObject(d.g);departing.splice(i,1);continue}const x=p.x+d.x*dt*1.25,z=p.z+d.z*dt*1.25;if(!blocked(x,z,.24))p.set(x,height(x,z)+.66,z)}
   for(const [i,o] of townsfolk.entries()){if(mayhem.busy(o.g))continue;const t=ticks*(.27+i%3*.07)+i*3;if(i<10&&Math.sin(t*.43)<-.48){for(const [limb] of o.legs)limb.rotation.x*=.85;continue}const shelter=i>=10&&life.story===1&&(life.harbor&4)!==0;const entrance=shelter&&Math.abs(o.g.position.x-248)>.68;const x=shelter?(entrance?248:248+(i===10?-.42:.40)):o.anchor[0]+Math.sin(t)*3.6,z=shelter?(entrance?238:235.3):o.anchor[1]+Math.cos(t*.8)*(i>=10?1.05:2.35);if(!blocked(x,z,.24)&&Math.hypot(hero.x-x,hero.z-z)>.75){const dx=x-o.g.position.x,dz=z-o.g.position.z,mag=Math.hypot(dx,dz);if(mag>.06){o.g.rotation.y=Math.atan2(dx,dz);o.g.position.x+=dx/mag*Math.min(mag,1.4*dt);o.g.position.z+=dz/mag*Math.min(mag,1.4*dt);o.g.position.y=height(o.g.position.x,o.g.position.z)+.03*Math.abs(Math.sin(ticks*9+i));for(const [limb,sign] of o.legs)limb.rotation.x=Math.sin(ticks*9+i)*.37*sign}}}
   if(ui<.07){for(let j=0;j<24;j++){const bird=Math.floor(j/2),a=ticks*.19+bird*.078,isLeft=j%2===0;dummy.position.set(-26+Math.sin(a)*87+bird%4*3,26+Math.sin(a*2+bird)*1.6+bird*.22,60+Math.cos(a)*72+bird*1.4);dummy.rotation.set(0,-a,(isLeft?1:-1)*Math.sin(ticks*9+bird)*.72,'YXZ');dummy.scale.set(isLeft?1:-1,1,1);dummy.updateMatrix();flock.setMatrixAt(j,dummy.matrix)}flock.instanceMatrix.needsUpdate=true;}
   const stopped=mapOpen.current||mayhem.frozen,k=stopped?null:motion.current,m=!stopped?touch.current:null;const kb= (key:string)=>k?.has(key)||false;const wasdY=Number(kb('w')||kb('arrowup'))-Number(kb('s')||kb('arrowdown')),wasdX=Number(kb('d')||kb('arrowright'))-Number(kb('a')||kb('arrowleft'));const fw=T.MathUtils.clamp(wasdY+(ride?(m?.gas||0)-(m?.reverse||0):-(m?.y||0)),-1,1),sd=T.MathUtils.clamp(wasdX+(m?.x||0),-1,1);const dx=look.current.x,dy=look.current.y;look.current.x=0;look.current.y=0;
   if(dx||dy){yaw-=dx*.0038*tune.current.sensitivity;pitch=T.MathUtils.clamp(pitch+dy*.00325*tune.current.sensitivity*(tune.current.invertY?-1:1),.13,1.11);lookStamp=ticks}
   if(recenter.current){recenter.current=false;const goal=(mounted>=0?horses[mounted].g.rotation.y:ride?carAngle:facing)+Math.PI;yaw=goal;pitch=ride?.42:.47;lookStamp=ticks;}
   if(ride&&Math.abs(speed)>3.2&&fw>.09&&ticks-lookStamp>1.6){const goal=(mounted>=0?horses[mounted].g.rotation.y:carAngle)+Math.PI,diff=Math.atan2(Math.sin(goal-yaw),Math.cos(goal-yaw));yaw+=diff*(1-Math.exp(-1.9*dt));pitch=approach(pitch,.40,1.65,dt)}
   const pressed=!ride&&(kb(' ')||jumpQueued.current);if(pressed&&!jumpHeld&&!stopped)pendingJump=true;jumpHeld=pressed;jumpQueued.current=false;
   if(stopped){accumulator=0;pendingJump=false;velocity.set(0,0,0);motor.speed=speed=0;motor.lateral=0}
   else{
    accumulator=Math.min(.083,accumulator+dt);
    while(accumulator>=FIXED_STEP){const f=FIXED_STEP;accumulator-=f;
     if(mounted>=0){
      const h=horses[mounted],g=h.g,at=g.position,wasX=at.x,wasZ=at.z,oldPhase=h.phase;
      const gait=horseStep(speed,fw,sd,kb(' ')||!!m?.brake,kb('shift')||!!m?.gas&&speed>5.6,f);
      speed=gait.speed;g.rotation.y-=gait.turn*f;const angle=g.rotation.y;
      const hits=step(at,Math.sin(angle)*speed*f,Math.cos(angle)*speed*f,.48);if(hits)speed*=.78;
      h.phase+=Math.hypot(at.x-wasX,at.z-wasZ)*(Math.abs(speed)>7?2.7:3.6);
      if(Math.floor(oldPhase/Math.PI)!==Math.floor(h.phase/Math.PI))sound.current?.play('hoof',speed>6.4);
      hero.copy(at);
     }else if(ride){const sn=Math.sin(carAngle),cs=Math.cos(carAngle),front=height(car.x+sn*1.16,car.z+cs*1.16),back=height(car.x-sn*1.16,car.z-cs*1.16),slope=(front-back)/2.32;const grip=trail(car.x,car.z)||Math.hypot(car.x-CITY.x,car.z-CITY.z)<42?.96:.72;
      const yawRate=motorTick(motor,fw*[1,.80,1,.91][activeCar],sd*[1,.78,1.13,.88][activeCar],kb(' ')||!!m?.brake,grip,slope,f);carAngle-=yawRate*f;
      const oldX=car.x,oldZ=car.z,hits=step(car,(sn*motor.speed+cs*motor.lateral)*f,(cs*motor.speed-sn*motor.lateral)*f,1.02);
      if(activeCar)fleet[activeCar].spin.forEach(w=>w.rotation.x+=((car.x-oldX)*sn+(car.z-oldZ)*cs)/.34);
      if(hits){motor.speed*=hits===2?.56:.84;motor.lateral*=.54}
      const rolled=(car.x-oldX)*sn+(car.z-oldZ)*cs;for(const wheel of wheels)wheel.spin.rotation.x+=rolled/.37;
      hero.copy(car);speed=motor.speed;
     }else{
      wish.set(-Math.sin(yaw)*fw+Math.cos(yaw)*sd,0,-Math.cos(yaw)*fw-Math.sin(yaw)*sd);const magnitude=Math.min(1,wish.length()),moving=magnitude>.07;const sprint=kb('shift')||liveRun.current||tune.current.autoSprint&&Math.hypot(m?.x||0,m?.y||0)>.93;if(moving){wish.normalize().multiplyScalar((sprint?9.9:5.9)*magnitude);facing=Math.atan2(wish.x,wish.z)}else wish.set(0,0,0);
      const accel=air.grounded?(moving?13:18):4.7;velocity.x=approach(velocity.x,wish.x,accel,f);velocity.z=approach(velocity.z,wish.z,accel,f);
      const bx=hero.x,bz=hero.z;step(hero,velocity.x*f,velocity.z*f,.30,air.y);const dist=Math.hypot(hero.x-bx,hero.z-bz);walkPhase+=dist*5;
      if(jumpTick(air,hero.y,pendingJump,f))sound.current?.play(footing());pendingJump=false;jump=Math.max(0,air.y-hero.y);
      if(air.grounded&&dist>.0005&&walkPhase-lastFoot>Math.PI){lastFoot=walkPhase;sound.current?.play(footing(),sprint)}
     }
    }
   }
   const aimTo=mayhem.heading();if(aimTo!=null&&!ride)facing=aimTo;
   const sn=Math.sin(carAngle),cs=Math.cos(carAngle);const front=height(car.x+sn,car.z+cs),back=height(car.x-sn,car.z-cs),right=height(car.x+cs*.83,car.z-sn*.83),left=height(car.x-cs*.83,car.z+sn*.83);bodyY=approach(bodyY,(front+back+right+left)/4,15,dt);
   axlePitch=approach(axlePitch,-Math.atan2(front-back,2),11,dt);axleRoll=approach(axleRoll,Math.atan2(right-left,1.66)-motor.steer*Math.min(.07,Math.abs(speed)*.0038),10,dt);rover.rotation.set(axlePitch,carAngle,axleRoll,'YXZ');for(const wheel of wheels){wheel.g.rotation.y=wheel.front?-motor.steer*.38:0;const [x,z]=wheel.at,wX=car.x+x*cs+z*sn,wZ=car.z+z*cs-x*sn;wheel.g.position.y=.38+T.MathUtils.clamp(height(wX,wZ)-bodyY+axlePitch*z-axleRoll*x,-.20,.20)*.72;}
   const faceDiff=Math.atan2(Math.sin(facing-explorer.rotation.y),Math.cos(facing-explorer.rotation.y));explorer.rotation.y+=faceDiff*(1-Math.exp(-14*dt));
   for(const [i,h] of horses.entries()){
    const active=mounted===i,n=active?Math.abs(speed):0,amp=Math.min(1,n/5.5),t=h.phase;
    h.body.position.y=amp*(.025+.059*Math.abs(Math.sin(t)))+.014*Math.sin(ticks*2.5+i);
    h.body.rotation.x=amp*Math.sin(t)*.065;
    for(const [j,joint] of h.legs.entries())joint.rotation.x=approach(joint.rotation.x,amp*.53*Math.sin(t+([0,Math.PI,Math.PI,0][j])+(n>7?j*.35:0)),17,dt);
   }
   if(ridingModel){ridingModel.visible=mounted>=0;if(mounted>=0){const h=horses[mounted];ridingModel.position.copy(h.g.position);ridingModel.position.y+=.89+h.body.position.y;ridingModel.position.z-=.10*Math.cos(h.g.rotation.y);ridingModel.position.x-=.10*Math.sin(h.g.rotation.y);ridingModel.rotation.set(-.10+h.body.rotation.x,h.g.rotation.y,0,'YXZ')}}
   rover.visible=activeCar===0;if(activeCar){const v=fleet[activeCar];v.g.position.copy(rover.position);v.g.rotation.copy(rover.rotation)}
   const moveBlend=Math.min(1,velocity.length()/4);
   const breath=Math.sin(ticks*2.1)*(1-moveBlend);
   explorer.visible=!ride;explorer.position.copy(hero);explorer.position.y+=jump+Math.abs(Math.sin(walkPhase))*.063*moveBlend+breath*.012;for(const [limb,sign] of limbs)limb.rotation.x=approach(limb.rotation.x,Math.sin(walkPhase)*.53*sign*moveBlend*(jump?.3:1)+breath*.028*sign,18,dt);personShadow.visible=!ride;personShadow.position.set(hero.x,hero.y+.05,hero.z);carShadow.position.set(car.x,car.y+.055,car.z);explorer.rotation.z=ride?0:Math.sin(now*.018)*.035*moveBlend+breath*.008;rover.position.copy(car);rover.position.y=bodyY;
   mayhem.riding(ride);mayhem.update(dt,ticks,mapOpen.current);mayhem.pose(limbs,dt);const fallen=mayhem.fallen;explorer.rotation.x=-Math.PI/2*fallen;explorer.position.y+=.2*fallen;
   for(let i=0;i<beacons.length;i++){const beam=beacons[i];beam.visible=!found.includes(i+1);beam.children[0].rotation.y=now*.0012;(beam.material as T.MeshBasicMaterial).opacity=.35+Math.sin(now*.002+i)*.13}
   focal.copy(hero);focal.y+=mounted>=0?1.75:ride?1.25:1.45+jump*.72;
   const room=!ride&&interiors.find(r=>Math.abs(hero.x-r.x)<r.w/2-.15&&Math.abs(hero.z-r.z)<r.d/2-.15);
   for(const r of interiors)r.roof.visible=r!==room;
   const talking=speaker.current<0?null:residents[speaker.current].g.position;
   if(talking){focal.x=approach(focal.x,talking.x,2,.8);focal.z=approach(focal.z,talking.z,2,.8);focal.y=talking.y+1.23;}
   const aimNow=!ride&&!talking&&mayhem.aiming;aimBlend=approach(aimBlend,aimNow?1:0,9,dt);if(aimNow&&pitch>.34)pitch=approach(pitch,.34,2.5,dt);focal.x+=Math.cos(yaw)*.75*aimBlend;focal.z-=Math.sin(yaw)*.75*aimBlend;
   const distance=talking?4.1:mounted>=0?7.8:ride?10:room?3.15:T.MathUtils.lerp(6.6,4.4,aimBlend);
   if(talking){const angle=Math.atan2(hero.x-talking.x,hero.z-talking.z)+.64;cam.set(Math.sin(angle)*.98,.18,Math.cos(angle)*.98).normalize()}
   else cam.set(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch));
   // Retract immediately against cover; extend slowly to avoid popping at corners.
   const safe=cameraClearance(distance,d=>{
    const x=focal.x+cam.x*d,y=focal.y+cam.y*d,z=focal.z+cam.z*d,ground=height(x,z);
    return y<ground+.26||nearby(x,z).some(o=>o.r>.55&&y<(o.y??height(o.x,o.z))+(o.h??.8)+.24&&overlaps(o,x,z,.28));
   });
   const previous=camera.userData.boom as number|undefined;
   const boom=!camera.userData.ready||previous===undefined?safe:Math.min(safe,approach(previous,safe,6,dt));
   camera.userData.boom=boom;camera.userData.ready=true;
   camera.position.copy(focal).addScaledVector(cam,boom);camera.lookAt(focal);mayhem.jitter(camera,ticks);
   sound.current?.mix(speed,stopped||!ride?null:mounted>=0?'horse':'rover');
   hills.position.set(camera.position.x*.8,0,camera.position.z*.8);// a horizon: always beyond reach, with a little parallax
   weather.update(ticks,daylight,cday,camera);if(wantShadow&&!postFailed){try{if(!composite){composite=postFX(renderer,scene,camera);resize()}composite.render()}catch{postFailed=true;composite?.dispose();composite=null;renderer.render(scene,camera)}}else renderer.render(scene,camera);
   const dot=reticle.current;if(dot){const at=talking||mapOpen.current?null:mayhem.reticle(camera,renderer.domElement.clientWidth,renderer.domElement.clientHeight);if(at){dot.style.display='block';dot.style.transform=`translate(${at.x}px,${at.y}px)`;dot.dataset.locked=String(at.locked)}else dot.style.display='none'}
   if((ui+=dt)>.10){ui=0;if(soundOn.current)sound.current?.shore(nearWater(hero.x,hero.z));for(const town of [VILLAGE,CITY])if(!life.visited.includes(town.name)&&Math.hypot(town.x-hero.x,town.z-hero.z)<25){update({...life,visited:[...life.visited,town.name]});notice(`Discovered ${town.name} · fast travel unlocked`)}const harborTarget=harborTargets(life.harbor)[0];const target=won&&life.story===1?(harborTarget===1?9:harborTarget===2?10:7):won&&storyMissions[life.story]?6+life.story:found.length===3?0:[1,2,3].filter(k=>!found.includes(k)).sort((a,b)=>Math.hypot(hero.x-sites[a].x,hero.z-sites[a].z)-Math.hypot(hero.x-sites[b].x,hero.z-sites[b].z))[0],nearest=landmarks.find(s=>Math.hypot(s.x-hero.x,s.z-hero.z)<(s===CITY?47:s===VILLAGE?39:27));V({x:hero.x,z:hero.z,yaw,target,found,won,ride,mounted:mounted>=0,gait:horseGait(speed),speed:Math.round(Math.abs(speed)*3.6),prompt:context()?.label||'',name:nearest?.name||(wet(hero.x+4,hero.z+4)?'Pinefall Lake':'Pinefall Valley'),day:daytime,life,fight:mayhem.hud()})}if((saveClock+=dt)>4){saveClock=0;mark()}}
  const footing=()=>trail(hero.x,hero.z)||Math.hypot(hero.x-CITY.x,hero.z-CITY.z)<30?'dirt' as const:'grass' as const;
  const input=(e:KeyboardEvent,on:boolean)=>{const key=e.key.toLowerCase();if(!on){motion.current.delete(key);if(key==='f')mayhem.press(false);return}if(e.ctrlKey||e.altKey||e.metaKey){return}if(key==='escape'&&on){D(null);J(false);M(false);C(false);S(null);return}if(key==='c'&&on&&!e.repeat&&!mapOpen.current){recenter.current=true;return}if(key==='j'&&on&&!e.repeat){C(false);M(false);D(null);S(null);J(v=>!v);return}if(on&&key.length===1&&'fqrhx1234567'.includes(key)){if(mapOpen.current||e.target instanceof Element&&e.target.closest('input,textarea,select'))return;e.preventDefault();if(e.repeat)return;if(key==='f')mayhem.press(true);else if(key==='q')mayhem.cycle(1);else if(key==='r')mayhem.reload();else if(key==='h')mayhem.eat();else if(key==='x')mayhem.cycleSeed();else mayhem.select(WEAPON_ORDER[Number(key)-1]);return}if(!['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright','shift',' ','e','m'].includes(key)||e.ctrlKey||e.altKey||e.metaKey||e.target instanceof Element&&e.target.closest('input,textarea,select'))return;if(e.target instanceof HTMLButtonElement&&key===' ')return;e.preventDefault();if(key==='e'&&on&&!e.repeat)action.current();if(key==='m'&&on&&!e.repeat){D(null);J(false);C(false);S(null);M(v=>!v)};motion.current.add(key)};
  const down=(e:KeyboardEvent)=>input(e,true),up=(e:KeyboardEvent)=>input(e,false),clear=()=>{motion.current.clear();touch.current=neutral();look.current.id=-1;rightAim.current=false;mayhem.press(false);mayhem.aim(false)};window.addEventListener('keydown',down);window.addEventListener('keyup',up);window.addEventListener('blur',clear);const checkpoint=()=>{clear();if(document.hidden)mark()};document.addEventListener('visibilitychange',checkpoint);window.addEventListener('pagehide',mark);frame=requestAnimationFrame(tick);L(true);
  return()=>{alive=false;cancelAnimationFrame(frame);mark();mayhem.dispose();game.current=null;obs.disconnect();window.removeEventListener('keydown',down);window.removeEventListener('keyup',up);window.removeEventListener('blur',clear);document.removeEventListener('visibilitychange',checkpoint);window.removeEventListener('pagehide',mark);composite?.dispose();disposeObject(scene);surface.dispose();shadowMap.dispose();renderer.dispose();renderer.domElement.remove()};
 },[]);
 const point=landmarks[waypoint??view.target],headingTo=Math.atan2(point.x-view.x,-(point.z-view.z)),compass=(headingTo+view.yaw)*180/Math.PI,meters=Math.round(Math.hypot(view.x-point.x,view.z-point.z));
 const mapBody=(big=false)=><svg viewBox="-350 -350 700 700" role="img" aria-label="Pinefall map"><rect x="-350" y="-350" width="700" height="700" fill="#273d38"/><ellipse cx="67" cy="74" rx="30" ry="41" fill="#447f87"/><rect x={FARM.x-4} y={FARM.z-4} width="16" height="12" rx="2" fill="#8cb56e"/>{big&&<text x={FARM.x+14} y={FARM.z+10} fill="#d9f2c5" fontSize="10">Crop beds</text>}{tracks.map((l,i)=><polyline key={i} points={l.map(j=>j.join(',')).join(' ')} fill="none" stroke="#ad9f7b" strokeWidth={big?3:6}/>)}{landmarks.map((s,i)=><g key={s.name}><circle cx={s.x} cy={s.z} r={big?6:9} fill={view.found.includes(i)?'#687f75':s.color} stroke={waypoint===i?'#fff2bc':'none'} strokeWidth="3"/>{big&&<text x={s.x+10} y={s.z-8} fill="#f1f2e8" fontSize="11">{s.name}</text>}</g>)}{view.fight&&<MapDots fight={view.fight} big={big}/>}<path transform={`translate(${view.x} ${view.z}) rotate(${-view.yaw*180/Math.PI})`} d="M0 -12 L8 8 L0 3 L-8 8Z" fill="#fff"/></svg>;
 return <div className="world3d"><header className="world3d-top"><a href="/#project-directory"><ArrowLeft size={16}/> Ash’s World</a><span><Compass size={18}/> PINEFALL <small>OPEN-WORLD PROTOTYPE</small></span><div className="world3d-tools"><button onClick={()=>{M(false);J(false);D(null);C(v=>!v)}} aria-label="Control settings" aria-pressed={controlOpen} title="Control settings"><Gamepad2 size={17}/></button><button onClick={()=>Detail(v=>!v)} aria-label={detail?'Switch to performance graphics':'Enable detailed graphics'} aria-pressed={detail} title={detail?'Detailed graphics':'Performance graphics'}><SlidersHorizontal size={16}/></button><button onClick={toggleAudio} aria-label={audio?'Mute sound':'Enable sound'} aria-pressed={audio}>{audio?<Volume2 size={17}/>:<VolumeX size={17}/>}</button><button onClick={()=>{J(false);D(null);C(false);M(v=>!v)}} aria-pressed={map}><MapIcon size={17}/> Map</button><button onClick={()=>{M(false);D(null);C(false);J(v=>!v)}} aria-pressed={journal}><BookOpen size={16}/> <span>Journal</span></button></div></header><main className="world3d-stage" aria-label="Pinefall game"><div className="world3d-canvas" ref={root} onContextMenu={e=>e.preventDefault()} onPointerDown={e=>{if(e.button!==0&&e.button!==2||look.current.id>=0||mapOpen.current)return;e.currentTarget.setPointerCapture(e.pointerId);look.current.id=e.pointerId;look.current.lx=e.clientX;look.current.ly=e.clientY;pointer.current={x:e.clientX,y:e.clientY,t:performance.now(),mouse:e.pointerType==='mouse',button:e.button}}} onMouseDown={e=>{if(mapOpen.current)return;if(e.button===2){rightAim.current=true;game.current?.aim(true)}else if(e.button===0&&rightAim.current)game.current?.press(true)}} onMouseUp={e=>{if(e.button===2){rightAim.current=false;game.current?.aim(false);game.current?.press(false)}else if(e.button===0)game.current?.press(false)}} onWheel={e=>{if(mapOpen.current||Math.abs(e.deltaY)<20||performance.now()-wheelAt.current<160)return;wheelAt.current=performance.now();game.current?.cycle(e.deltaY>0?1:-1)}} onPointerMove={e=>{if(look.current.id!==e.pointerId||mapOpen.current)return;look.current.x+=e.clientX-look.current.lx;look.current.y+=e.clientY-look.current.ly;look.current.lx=e.clientX;look.current.ly=e.clientY}} onLostPointerCapture={()=>{look.current.id=-1}} onPointerUp={e=>{look.current.id=-1;const p=pointer.current;if(p.mouse&&p.button===0&&!rightAim.current&&!mapOpen.current&&Math.hypot(e.clientX-p.x,e.clientY-p.y)<6&&performance.now()-p.t<300){game.current?.press(true);game.current?.press(false)}}} onPointerCancel={()=>{look.current.id=-1}}/>{loaded&&<><div className="world3d-location"><span><Flag size={15}/> PINEFALL DISTRICT · {view.day}</span><h1>{view.name}</h1></div><aside className="world3d-quest"><span><Radio size={14}/> FIELD OBJECTIVE</span><h2>{view.won?(storyMissions[view.life.story]?.title||'The valley is listening'):view.found.length===3?'Report back to the outpost':'Restore the relay network'}</h2><p>{view.won?((view.life.story===1?harborTasks[harborTargets(view.life.harbor)[0]].detail:storyMissions[view.life.story]?.detail)||'Frostline is broadcasting. Explore the region or finish your wildlife journal.'):`${view.found.length}/3 relays · ${landmarks[view.target].name}`}</p>{view.won&&view.life.story===1&&<div className="pine-storm-steps" aria-label="Harbor checklist">{['Warning','Boats','Shelter'].map((label,i)=><span key={label}>{view.life.harbor&(1<<i)?'✓':'○'} {label}</span>)}</div>}<div className="world3d-inventory"><Sprout size={14}/> {view.life.carrots} carrots · {view.life.seeds} seeds · {view.life.coins} coins</div><div className="world3d-checks">{[1,2,3].map(i=><i key={i} data-done={view.found.includes(i)}/>)}</div></aside><div className="pine-pin" aria-label={waypoint===null?'Current objective':'Tracked waypoint'}><Navigation size={15} style={{transform:`rotate(${compass}deg)`}}/><span>{point.name}</span><b>{meters} m</b></div><button className="world3d-mini" onClick={()=>M(v=>!v)} aria-label="Open map">{mapBody()}<span>N ↑</span></button><div className="pine-reticle" ref={reticle} aria-hidden="true"><i/><i/><i/><i/></div>{view.fight&&<FightHud fight={view.fight} coins={view.life.coins} onCycle={()=>game.current?.cycle(1)} onEat={()=>game.current?.eat()} onSeed={()=>game.current?.cycleSeed()} onReload={()=>game.current?.reload()}/>}{view.fight&&!(map||journal||controlOpen||dialog||shop)&&<TouchFight fight={view.fight} ride={view.ride} leftHanded={controls.leftHanded} press={on=>game.current?.press(on)} cycle={()=>game.current?.cycle(1)}/>}{view.prompt&&<button className="world3d-context pine-desktop" onClick={()=>action.current()}><kbd>E</kbd> {view.prompt}</button>}<WorldControls input={touch} ride={view.ride} mounted={view.mounted} gait={view.gait} run={running} switchRun={()=>R(r=>!r)} onAction={()=>action.current()} prompt={view.prompt} onJump={()=>{jumpQueued.current=true}} recenter={()=>{recenter.current=true}} leftHanded={controls.leftHanded} disabled={mapOpen.current} speed={view.speed}/><div className="pine-desktop pine-desktop-actions">{view.ride&&<span>{view.speed} km/h</span>}<button aria-label="Recenter camera" title="Recenter camera (C)" onClick={()=>{recenter.current=true}}><LocateFixed size={17}/></button><button aria-label="Return to outpost" title="Return to outpost" onClick={()=>reset.current()}><RotateCcw size={17}/></button></div><div className="world3d-key pine-desktop">{view.ride?'W/S throttle · A/D steer · Space brake · E exit · F fire':'WASD move · Shift sprint · E interact · Click or F attack · Right-drag aim'} · Q weapons · M map</div></>}{!loaded&&<div className="world3d-overlay"><div><h1>Pinefall</h1><p>{error||'Loading the valley…'}</p></div></div>}{map&&loaded&&<div className="world3d-overlay" onClick={()=>M(false)}><div className="world3d-map" onClick={e=>e.stopPropagation()}><header><h2>Pinefall District</h2><button autoFocus onClick={()=>M(false)}>Close</button></header>{mapBody(true)}<p>White arrow: you · Circles: relays and settlements · Green: farm · Red triangles: rustlers · Gold squares: shops · Blue: the law</p><div className="world3d-travel"><button onClick={()=>travel.current('outpost')}>Outpost</button><button onClick={()=>travel.current('village')} disabled={!view.life.visited.includes(VILLAGE.name)}>Willowbend</button><button onClick={()=>travel.current('city')} disabled={!view.life.visited.includes(CITY.name)}>Northbridge</button></div><p>Visit settlements once to unlock fast travel.</p><div className="pine-destinations"><label><MapPin size={15}/> Track a destination <select value={waypoint??''} onChange={e=>W(e.target.value===''?null:Number(e.target.value))}><option value="">Current relay objective</option>{landmarks.map((p,i)=><option value={i} key={p.name}>{p.name}</option>)}</select></label></div></div></div>}{controlOpen&&loaded&&<div className="world3d-overlay" onClick={()=>C(false)}><ControlPanel settings={controls} onChange={Controls} close={()=>C(false)}/></div>}{toast&&<div role="status" className="world3d-toast">{toast}</div>}{hurt>0&&<div key={hurt} className="pine-hurt" aria-hidden="true"/>}{banner&&<Banner banner={banner}/>}{shop&&loaded&&view.fight&&<div className="world3d-overlay" onClick={()=>S(null)}><ShopPanel shop={shop} fight={view.fight} coins={view.life.coins} buy={id=>game.current?.buy(id)??''} close={()=>S(null)}/></div>}{call&&!dialog&&<aside className="pine-radio" data-playing={call.playing}><img src="/world/portraits/dispatch.webp" alt="" width={52} height={52}/><div role="status"><b>Dispatch · field radio</b><p>{dispatchLines[call.id]}</p></div><span className="pine-radio-actions"><button type="button" aria-label="Play radio message" title="Play message" onClick={()=>radio(call.id,true)}><Volume2 size={15}/></button><button type="button" aria-label="Dismiss radio message" title="Dismiss" onClick={endRadio}><X size={15}/></button></span></aside>}{dialog&&<div className="world3d-overlay pine-conversation" onClick={()=>D(null)}><article className="world3d-paper" role="dialog" aria-modal="true" aria-label={dialog.title} onClick={e=>e.stopPropagation()}><header><img className="pine-portrait" data-speaking={voiceState==='playing'} src={`/world/portraits/${dialog.title.toLowerCase()}.webp`} alt="" width={64} height={64}/><div><span>{dialog.role}</span><h2>{dialog.title}</h2></div><button autoFocus aria-label="Close conversation" onClick={()=>D(null)}><X size={20}/></button></header><div className="pine-voice-player"><div className="pine-voice-wave" data-playing={voiceState==='playing'} aria-hidden="true">{[0,1,2,3,4,5,6].map(i=><i key={i} style={{animationDelay:`${i*-.12}s`}}/>)}</div><span role="status">{voiceState==='playing'?'Speaking':voiceState==='loading'?'Loading voice…':voiceState==='error'?'Audio unavailable. Try replay or open the transcript.':'Voice ready'}</span><button className="world3d-done" onClick={voiceState==='playing'?()=>voice.current?.pause():replayVoice}>{voiceState==='playing'?'Pause voice':'Replay voice'}</button></div><details key={dialog.clip} open={voiceState==='error'||undefined}><summary>Transcript</summary><p>{recordings[dialog.clip]}</p></details><button className="world3d-done" onClick={()=>D(null)}>Back to the world</button></article></div>}{journal&&<div className="world3d-overlay" onClick={()=>J(false)}><article className="world3d-paper" role="dialog" aria-modal="true" aria-label="Field journal" onClick={e=>e.stopPropagation()}><header><div><span>District activities</span><h2>Field journal</h2></div><button autoFocus aria-label="Close journal" onClick={()=>J(false)}><X size={20}/></button></header><section><h3>Willowbend harvest</h3><p>Plant and harvest carrots in Willowbend, then sell four to Ivo at Northbridge Market. Water a bed to halve its wait; Posy sells potatoes, corn and pumpkins.</p><meter max={4} value={Math.min(4,view.life.delivered)}/><small>{Math.min(4,view.life.delivered)}/4 delivered · {view.life.coins} coins earned</small></section><section><h3>The Valley Is Listening</h3>{!view.won?<p>Restore the three relays and report to the outpost to investigate the storm signal.</p>:storyMissions.map((m,i)=><p key={m.title}>{i<view.life.story?'✓':i===view.life.story?'→':'○'} {m.title}{i===view.life.story?` · ${m.place.name}`:''}</p>)}</section><section><h3>Wildlife survey</h3><p>Observe deer, sheep, and ducks for Lin’s survey. Look for foxes in Juniper’s woods and hares around Frostline and Glasswater.</p><small>{species.map(s=>`${view.life.seen.includes(s)?'✓':'○'} ${s}`).join(' · ')}</small></section><section><h3>Meet the district</h3><small>{view.life.talked.length}/{people.length} residents met · {view.life.visited.length}/2 settlements visited</small></section>{view.fight&&<TroubleLog fight={view.fight}/>}</article></div>}</main></div>
}
