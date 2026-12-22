import * as T from 'three';
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js';
import {ShaderPass} from 'three/addons/postprocessing/ShaderPass.js';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';
export function pineMaterials(renderer:T.WebGLRenderer){
 const loader=new T.TextureLoader(); const assets:T.Texture[]=[];
 function load(name:string,repeat=1,linear=false){const t=loader.load(`/world/${name}.webp`);t.wrapS=t.wrapT=T.RepeatWrapping;t.colorSpace=linear?T.NoColorSpace:T.SRGBColorSpace;t.repeat.setScalar(repeat);t.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());assets.push(t);return t}
 const grass=load('ground-meadow'),dirt=load('ground-trail'),wood=load('wall-timber',2.6),woodNormal=load('wall-timber-normal',2.6,true),slate=load('wall-stone',2.2);
 const asphalt=load('city-asphalt');
 const frontier={mud:load('frontier-mud'),bark:load('frontier-bark'),barkRelief:load('frontier-bark-relief',1,true),granite:load('frontier-granite'),rockRelief:load('frontier-granite-relief',1,true),graniteNormal:load('frontier-granite-normal',1,true)};
 const city={brick:load('city-brick'),brickRelief:load('city-brick-relief',1,true),brickNormal:load('city-brick-normal',1,true),brickRough:load('city-brick-rough',1,true),concrete:load('city-concrete'),concreteRelief:load('city-concrete-relief',1,true),concreteNormal:load('city-concrete-normal',1,true),concreteRough:load('city-concrete-rough',1,true),roof:load('city-roof'),roofRelief:load('city-roof-relief',1,true)};
 const terrain=new T.MeshStandardMaterial({vertexColors:true,roughness:.93,metalness:0});
 terrain.onBeforeCompile=shader=>{shader.uniforms.pineMeadow={value:grass};shader.uniforms.pineDirt={value:dirt};shader.uniforms.cityAsphalt={value:asphalt};shader.uniforms.frontierMud={value:frontier.mud};shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nattribute float roadMix; attribute float urbanMix; varying float urbanV; varying vec2 groundUV; varying float roadV;').replace('#include <begin_vertex>','#include <begin_vertex>\ngroundUV=position.xz*.24; roadV=roadMix; urbanV=urbanMix;');shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nuniform sampler2D pineMeadow; uniform sampler2D pineDirt; uniform sampler2D cityAsphalt; uniform sampler2D frontierMud; varying float urbanV; varying vec2 groundUV; varying float roadV;').replace('#include <color_fragment>',`#include <color_fragment>
 vec3 meadow=texture2D(pineMeadow,groundUV).rgb;
 vec3 dirt=texture2D(pineDirt,groundUV*.91).rgb;
 float edge=clamp(roadV+(meadow.g-.21)*.14,0.,1.);
 vec3 mud=texture2D(frontierMud,groundUV*1.09).rgb;
 vec3 detail=mix(meadow*1.65,mix(dirt*1.33,mud*2.4,.63),smoothstep(.25,.79,edge));
 float macro=sin(groundUV.x*.27+sin(groundUV.y*.18))*sin(groundUV.y*.31);
 vec3 asphalt=texture2D(cityAsphalt,groundUV*.78).rgb;
 float cityMask=smoothstep(.06,.91,urbanV);
 detail=mix(detail,asphalt*1.55,cityMask);
 diffuseColor.rgb=mix(diffuseColor.rgb*mix(vec3(.91),detail,.67)*(.98+.12*macro),asphalt*.72,cityMask*.93);
 `).replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
 float asphaltGrain=dot(detail,vec3(.3,.5,.2));
 float puddleNoise=sin(groundUV.x*.55+sin(groundUV.y*.42))*cos(groundUV.y*.63-sin(groundUV.x*.37));
 float puddle=smoothstep(.46,.76,puddleNoise)*cityMask;
 diffuseColor.rgb*=1.-puddle*.28;
 float dryRough=clamp(.58+asphaltGrain*.22,.50,.88);
 roughnessFactor=mix(roughnessFactor,mix(dryRough,.11,puddle),cityMask*.92);
 `).replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
 float relief=dot(detail,vec3(.25,.6,.15));
 vec3 sx=dFdx(vViewPosition),sy=dFdy(vViewPosition);
 vec3 rx=cross(sy,normal),ry=cross(normal,sx);
 float det=dot(sx,rx);
 vec3 grad=sign(det)*(dFdx(relief)*rx+dFdy(relief)*ry);
 normal=normalize(max(abs(det),1e-8)*normal+grad*.14);
 `)};
 terrain.customProgramCacheKey=()=> 'pine-estate-terrain-v7';
 return {terrain,wood,woodNormal,slate,city,frontier,dispose(){assets.forEach(t=>t.dispose())}};
}
export function postFX(renderer:T.WebGLRenderer,scene:T.Scene,camera:T.Camera){
 const compose=new EffectComposer(renderer),rp=new RenderPass(scene,camera),output=new OutputPass();
 const filter=new ShaderPass({uniforms:{tDiffuse:{value:null},inv:{value:new T.Vector2(1/900,1/500)},strength:{value:.22}},vertexShader:`varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,fragmentShader:`uniform sampler2D tDiffuse;uniform vec2 inv;uniform float strength;varying vec2 u;
 vec3 bloom(vec2 v){vec3 c=texture2D(tDiffuse,v).rgb;return c*max(0.,max(max(c.r,c.g),c.b)-.82);}
 void main(){vec3 c=texture2D(tDiffuse,u).rgb;vec3 b=vec3(0.);
 b+=bloom(u+inv*vec2(5.,2.));b+=bloom(u-inv*vec2(5.,2.));b+=bloom(u+inv*vec2(-2.,5.));b+=bloom(u-inv*vec2(-2.,5.));b+=bloom(u+inv*vec2(11.,-5.))*.65;b+=bloom(u-inv*vec2(11.,-5.))*.65;
 c+=min(b*.17,vec3(1.0))*strength;
 // Subtle filmic contrast + warm golden-peach highlights / cool twilight-violet shadows.
 float l=dot(c,vec3(.2126,.7152,.0722));
 c=mix(vec3(l),c,1.15);
 vec3 shadowTint=vec3(.93,.935,1.06);
 vec3 highTint=vec3(1.07,1.00,.91);
 c*=mix(shadowTint,highTint,smoothstep(.12,.82,l));
 c=max((c-.018)*1.08,vec3(0.));
 c*=1.-smoothstep(.24,.80,length((u-.5)*vec2(.92,1.)))*.20;
 gl_FragColor=vec4(max(c,vec3(0.)),1.);}`});
 compose.addPass(rp);compose.addPass(filter);compose.addPass(output);
 return {resize(w:number,h:number,ratio:number){compose.setPixelRatio(ratio);compose.setSize(w,h);filter.uniforms.inv.value.set(1/(w*ratio),1/(h*ratio))},render(){compose.render()},dispose(){filter.dispose();output.dispose();compose.dispose()}};
}

/** Tapered, bent ribbon blades; one instanced draw with world-space wind. */
export function meadowBlades(){
 const geometry=new T.BufferGeometry(),positions:number[]=[],indices:number[]=[];
 for(let blade=0;blade<7;blade++){
  const angle=blade*2.399,dx=Math.cos(angle),dz=Math.sin(angle),base=positions.length/3;
  const root=.02+.1*((blade*3)%7)/6,tall=.2+(blade%4)*.07,lean=.06+(blade%3)*.05;
  for(let level=0;level<3;level++){
   const t=level/2,w=.034*(1-t)+.002,bend=root+lean*t*t;
   for(const sign of [-1,1])positions.push(dx*bend-dz*w*sign,tall*(t-.1*t*t),dz*bend+dx*w*sign);
   if(level){const n=base+level*2;indices.push(n-2,n-1,n,n,n-1,n+1)}
  }
 }
 geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));geometry.setIndex(indices);
 // Light the blades like the ground under them; face normals leave half of every tuft nearly black.
 geometry.setAttribute('normal',new T.Float32BufferAttribute(positions.map((_,i)=>i%3===1?1:0),3));
 const clock={value:0},material=new T.MeshStandardMaterial({color:'#8caa60',roughness:.91,side:T.DoubleSide});
 material.onBeforeCompile=s=>{
  s.uniforms.windTime=clock;
  s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nuniform float windTime; varying float bladeHeight;').replace('#include <begin_vertex>',`#include <begin_vertex>
   bladeHeight=position.y;
   vec2 at=instanceMatrix[3].xz;
   float wave=sin(dot(at,vec2(.27,.16))+windTime*2.4)*.55+sin(dot(at,vec2(-.12,.33))+windTime*1.3)*.35;
   transformed.xz+=vec2(.71,.39)*wave*position.y*position.y*.38;`);
  s.fragmentShader=s.fragmentShader.replace('#include <normal_fragment_begin>','#include <normal_fragment_begin>\nnormal*=faceDirection;').replace('#include <common>','#include <common>\nvarying float bladeHeight;').replace('#include <color_fragment>',`#include <color_fragment>
   diffuseColor.rgb*=mix(vec3(.5,.6,.46),vec3(.9,.9,.66),smoothstep(0.,.36,bladeHeight));`);
 };
 return {geometry,material,clock};
}
