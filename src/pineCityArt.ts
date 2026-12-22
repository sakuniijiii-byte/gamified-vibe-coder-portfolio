import * as T from 'three';

/** Keep texel density consistent on walls of different dimensions. */
export function tiledBox(w:number,h:number,d:number,meters:number){
 const shape=new T.BoxGeometry(w,h,d),uv=shape.attributes.uv;
 const sizes=[[d,h],[d,h],[w,d],[w,d],[w,h],[w,h]];
 for(let i=0;i<uv.count;i++){const [sx,sy]=sizes[Math.floor(i/4)];uv.setXY(i,uv.getX(i)*sx/meters,uv.getY(i)*sy/meters)}
 return shape;
}
type Piece={x:number;y:number;z:number;w:number;h:number;d:number;angle:number;color?:string};
export function cityBatch(scene:T.Scene,material:T.Material,parts:Piece[],shadows=false){
 if(!parts.length)return;
 const batch=new T.InstancedMesh(new T.BoxGeometry(1,1,1),material,parts.length),pose=new T.Object3D(),tint=new T.Color();
 parts.forEach((p,i)=>{pose.position.set(p.x,p.y,p.z);pose.rotation.y=p.angle;pose.scale.set(p.w,p.h,p.d);pose.updateMatrix();batch.setMatrixAt(i,pose.matrix);if(p.color)batch.setColorAt(i,tint.set(p.color))});
 batch.receiveShadow=true;batch.castShadow=shadows;batch.computeBoundingSphere();scene.add(batch);
}
export function storefrontSign(title:string,subtitle:string,base:string){
 const canvas=document.createElement('canvas');canvas.width=512;canvas.height=128;
 const ctx=canvas.getContext('2d')!;
 ctx.fillStyle=base;ctx.fillRect(0,0,512,128);ctx.strokeStyle='#c9ae7b';ctx.lineWidth=3;ctx.strokeRect(11,11,490,106);
 ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#fff0ca';ctx.font='700 44px Georgia, serif';ctx.fillText(title,256,50,473);
 ctx.fillStyle='#e8c995';ctx.font='700 16px sans-serif';ctx.fillText(subtitle,256,94,456);
 const tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace;return tex;
}
export function buildingGlass(){
 const m=new T.MeshStandardMaterial({color:'#dce9ec',roughness:.08,metalness:.68,envMapIntensity:1.8});
 // Sky sheen + Fresnel reflection combined with the scene PMREM environment map.
 m.onBeforeCompile=s=>{
  s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec2 paneUV;').replace('#include <begin_vertex>','#include <begin_vertex>\npaneUV=uv;');
  s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying vec2 paneUV;').replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
   float fres=pow(1.-abs(dot(normalize(vNormal),normalize(vViewPosition))),2.4);
   float sheen=smoothstep(.15,.95,paneUV.y)*.38+fres*.42;
   float blind=step(.13,fract(paneUV.y*13.))*.018;
   totalEmissiveRadiance+=diffuseColor.rgb*(.08+sheen+blind);
  `);
 };
 return m;
}
