import {test} from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
const dir=mkdtempSync(join(tmpdir(),'pine-physics-'));
let physics;
try {
 execFileSync(process.execPath,['node_modules/typescript/bin/tsc','src/pinePhysics.ts','--skipLibCheck','--target','ES2022','--module','ESNext','--outDir',dir]);
 writeFileSync(join(dir,'package.json'),'{"type":"module"}');
 physics=await import(pathToFileURL(join(dir,'pinePhysics.js')));
}finally{rmSync(dir,{recursive:true,force:true});}
const {cameraClearance,FIXED_STEP:dt,jumpTick,motorTick,overlaps}=physics;
const standing=()=>({y:0,v:0,grounded:true,buffer:0,grace:0});
test('camera retracts before a wall and reaches full distance in open space',()=>{
 assert.equal(cameraClearance(10,()=>false),10);
 const near=cameraClearance(6.6,d=>d>=2.2&&d<=2.6);
 assert.ok(near>1.6&&near<2.2);
});
test('rectangular collision distinguishes faces and corners',()=>{
 const box={x:0,z:0,r:3,halfX:2,halfZ:1};
 assert.equal(overlaps(box,2.2,.7,.3),true);
 assert.equal(overlaps(box,2.25,1.25,.3),false);
});
test('jump input is buffered until landing',()=>{
 const a={...standing(),y:.19,v:-3,grounded:false};
 jumpTick(a,0,true,dt);
 let landed=false;
 for(let i=0;i<14;i++)landed=jumpTick(a,0,false,dt)||landed;
 assert.ok(landed&&a.y>.1&&a.v>0);
});
test('a short drop permits coyote time, but a long drop does not',()=>{
 for(const steps of [6,18]){
  const a={...standing(),y:2};
  for(let i=0;i<steps;i++)jumpTick(a,0,false,dt);
  jumpTick(a,0,true,dt);
  assert.equal(a.v>0,steps===6);
 }
});
test('rover accelerates, brakes without reversing, then backs up',()=>{
 const m={speed:0,steer:0,lateral:0};
 const run=(seconds,throttle,brake)=>{for(let i=0;i<seconds/dt;i++)motorTick(m,throttle,.4,brake,.96,0,dt)};
 run(3,1,false);assert.ok(m.speed>8&&m.speed<=24);
 run(2,1,true);assert.equal(m.speed,0);
 run(4,-1,false);assert.ok(m.speed< -1&&m.speed>=-8.2);
});
