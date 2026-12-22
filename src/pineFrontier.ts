import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

// The lightweight tree GLBs did not originally ship with UV coordinates.
export function barkUV(geometry:T.BufferGeometry){
 const pos=geometry.attributes.position,uv=new Float32Array(pos.count*2);
 for(let i=0;i<pos.count;i++){
  uv[i*2]=Math.atan2(pos.getZ(i),pos.getX(i))/Math.PI*2;
  uv[i*2+1]=pos.getY(i)/1.8;
 }
 for(let i=0;i<pos.count-2;i+=3){const a=[uv[i*2],uv[(i+1)*2],uv[(i+2)*2]];if(Math.max(...a)-Math.min(...a)>2)for(let j=i;j<i+3;j++)if(uv[j*2]<0)uv[j*2]+=4}
 geometry.setAttribute('uv',new T.BufferAttribute(uv,2));
}
export type TerrainHeight=(x:number,z:number)=>number;
export function coveredWagon(wood:T.Material){
 const g=new T.Group(),iron=new T.MeshStandardMaterial({color:'#343839',metalness:.35,roughness:.72}),canvas=new T.MeshStandardMaterial({color:'#c0ad8b',roughness:1,side:T.DoubleSide}),pieces:T.BufferGeometry[]=[];
 function plank(x:number,y:number,z:number,w:number,h:number,d:number){pieces.push(new T.BoxGeometry(w,h,d).translate(x,y,z))}
 plank(0,.82,0,1.60,.22,2.43);
 for(const x of [-.75,.75]){for(let i=0;i<3;i++)plank(x,.94+i*.15,0,.12,.13,2.43);plank(x,.72,1.68,.095,.16,1.12);for(const z of [-.98,.98])plank(x,.94,z,.13,.68,.14)}
 plank(0,1.15,1.09,1.22,.14,.48);plank(0,.78,2.26,1.58,.13,.19);
 const bed=new T.Mesh(mergeGeometries(pieces),wood);bed.castShadow=true;bed.receiveShadow=true;g.add(bed);pieces.forEach(p=>p.dispose());
 const top=new T.Mesh(new T.CylinderGeometry(.83,.83,2.29,18,3,true,0,Math.PI).rotateX(Math.PI/2).rotateZ(Math.PI/2),canvas);top.position.set(0,1.31,-.17);top.castShadow=true;g.add(top);
 // Separate hoops read as canvas seams rather than a single unbroken surface.
 for(const z of [-1.23,-.69,-.12,.46,.92]){const bow=new T.Mesh(new T.TorusGeometry(.84,.028,5,15,Math.PI),wood);bow.position.set(0,1.31,z);g.add(bow)}
 const rims:T.BufferGeometry[]=[],spokes:T.BufferGeometry[]=[];
 for(const x of [-.93,.93])for(const z of [-.90,.89]){
  const radius=z<0?.62:.48,y=radius;
  rims.push(new T.TorusGeometry(radius,.044,6,18).rotateY(Math.PI/2).translate(x,y,z));
  rims.push(new T.CylinderGeometry(.11,.11,.24,9).rotateZ(Math.PI/2).translate(x,y,z));
  for(let i=0;i<10;i++){const angle=i*Math.PI/5;spokes.push(new T.BoxGeometry(.060,radius*.88,.058).translate(0,radius*.48,0).rotateX(angle).translate(x,y,z));}
 }
 const wheels=new T.Mesh(mergeGeometries(rims),iron),web=new T.Mesh(mergeGeometries(spokes),wood);wheels.castShadow=web.castShadow=true;g.add(wheels,web);[...rims,...spokes].forEach(p=>p.dispose());return g;
}

export function wagonTracks(routes:number[][][],height:TerrainHeight,mud:T.Texture){
 const points:number[]=[],uv:number[]=[],indices:number[]=[];
 for(const route of routes)for(let i=1;i<route.length;i++){
  const [ax,az]=route[i-1],[bx,bz]=route[i],dx=bx-ax,dz=bz-az,len=Math.hypot(dx,dz),steps=Math.ceil(len/1.3);
  if(len<1)continue;
  for(const tire of [-.77,.77]){
   const root=points.length/3;
   for(let k=0;k<=steps;k++){
    const t=k/steps,drift=Math.sin(k*.41+i)*.075+Math.sin(k*1.7+i)*.04;
    for(const edge of [-.19,.19]){const n=tire+edge+drift,x=ax+dx*t-dz/len*n,z=az+dz*t+dx/len*n;points.push(x,height(x,z)+.069,z);uv.push(edge>0?1:0,t*len*.48)}
    if(k){const j=root+k*2;indices.push(j-2,j,j-1,j-1,j,j+1)}
   }
  }
 }
 const shape=new T.BufferGeometry();shape.setIndex(indices);shape.setAttribute('position',new T.Float32BufferAttribute(points,3));shape.setAttribute('uv',new T.Float32BufferAttribute(uv,2));shape.computeVertexNormals();
 const material=new T.MeshStandardMaterial({map:mud,color:'#77624e',side:T.DoubleSide,transparent:true,opacity:.29,depthWrite:false,roughness:.89,polygonOffset:true,polygonOffsetFactor:-2});
 material.onBeforeCompile=s=>{s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying float trackSide;').replace('#include <begin_vertex>','#include <begin_vertex>\ntrackSide=uv.x;');s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying float trackSide;').replace('#include <alphatest_fragment>','diffuseColor.a*=smoothstep(0.,.28,trackSide)*(1.-smoothstep(.72,1.,trackSide));\n#include <alphatest_fragment>')};
 const mesh=new T.Mesh(shape,material);mesh.receiveShadow=true;return mesh;
}
