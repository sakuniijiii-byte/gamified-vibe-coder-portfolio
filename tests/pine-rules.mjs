// Rules that don't need the 3D world: wanted stars, farming, saves and bullet hits.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

const dir=mkdtempSync(join(tmpdir(),'pine-rules-'));
let wanted,farm,save,space,arsenal,life;
try{
 execFileSync(process.execPath,['node_modules/typescript/bin/tsc','src/pine/wanted.ts','src/pine/farm.ts','src/pine/save.ts','src/pine/space.ts','src/worldLife.ts',
  '--skipLibCheck','--strict','--target','ES2022','--module','commonjs','--outDir',dir,'--rootDir','src']);
 writeFileSync(join(dir,'package.json'),'{"type":"commonjs"}');
 const load=createRequire(join(dir,'package.json'));
 [wanted,farm,save,space,arsenal,life]=['./pine/wanted','./pine/farm','./pine/save','./pine/space','./pine/arsenal','./worldLife'].map(load);
}finally{rmSync(dir,{recursive:true,force:true});}

const {blankLife}=life,{blankMayhem,decodeMayhem}=save,{CROPS}=arsenal;

test('heat becomes stars and more crime only adds to it',()=>{
 let w=wanted.calm();
 assert.equal(w.stars,0);
 w=wanted.report(w,1,5,6);
 assert.deepEqual([w.stars,w.x,w.z],[1,5,6]);
 w=wanted.report(w,10,0,0);
 assert.equal(w.stars,3);
 assert.equal(wanted.report(w,1000,0,0).stars,6);
});

test('the trail stays fresh while seen and goes cold out of sight',()=>{
 let w=wanted.report(wanted.calm(),4,0,0);
 for(let i=0;i<200;i++)w=wanted.pursue(w,.1,true,3,4);
 assert.deepEqual([w.stars,w.unseen,w.x],[2,0,3]);
 const near=wanted.searchTime(2);
 let t=0;
 while(w.stars&&t<100){w=wanted.pursue(w,.1,false,3,4);t+=.1}
 assert.ok(Math.abs(t-near)<.2,`hiding nearby took ${t}`);
 w=wanted.report(wanted.calm(),4,0,0);t=0;
 while(w.stars&&t<100){w=wanted.pursue(w,.1,false,200,0);t+=.1}
 assert.ok(t<near,'leaving the search area clears it sooner');
});

test('a bed is planted, watered for half the wait, then harvested for produce and a seed',()=>{
 let l={...blankLife(),seeds:0},m={...blankMayhem(),seed:'corn'},r;
 r=farm.tendPlot(l,m,2,1000);
 assert.deepEqual([r.event,r.crop,r.mayhem.seeds.corn],['planted','corn',1]);
 ({life:l,mayhem:m}=r);
 r=farm.tendPlot(l,m,2,1000);
 assert.equal(r.event,'watered');
 ({life:l,mayhem:m}=r);
 assert.equal(farm.plotStatus(l,m,2,1000).left,CROPS.corn.grow/2);
 assert.equal(farm.tendPlot(l,m,2,2000).event,'wait');
 r=farm.tendPlot(l,m,2,1000+CROPS.corn.grow/2);
 assert.deepEqual([r.event,r.mayhem.produce.corn,r.mayhem.seeds.corn,r.life.plots[2]],['harvested',CROPS.corn.yield,2,0]);
});

test('carrots keep using the old save fields, and seeds are chosen from what you have',()=>{
 const l={...blankLife(),seeds:1},m=blankMayhem();
 const r=farm.tendPlot(l,m,0,5000);
 assert.deepEqual([r.life.seeds,r.life.plots[0]],[0,5000]);
 assert.equal(farm.chooseSeed(r.life,r.mayhem),'potato','falls back to the next seed you own');
 const ripe=farm.tendPlot(r.life,r.mayhem,0,5000+CROPS.carrot.grow);
 assert.deepEqual([ripe.life.carrots,ripe.life.seeds],[2,1]);
 const empty={...blankMayhem(),seeds:{potato:0,corn:0,pumpkin:0}};
 assert.equal(farm.tendPlot({...blankLife(),seeds:0},empty,0,1).event,'noseed');
});

test('Ivo buys the whole harvest',()=>{
 const l={...blankLife(),carrots:2,coins:1},m={...blankMayhem(),produce:{potato:1,corn:1,pumpkin:1,egg:1}};
 const sale=farm.sellAll(l,m);
 const gold=2*CROPS.carrot.sell+CROPS.potato.sell+CROPS.corn.sell+CROPS.pumpkin.sell+4;
 assert.deepEqual([sale.gold,sale.life.coins,sale.life.carrots,sale.life.delivered,sale.mayhem.produce.egg],[gold,1+gold,0,2,0]);
 assert.equal(farm.sellAll(blankLife(),blankMayhem()),null);
});

test('saves are repaired rather than trusted',()=>{
 assert.deepEqual(decodeMayhem(null),blankMayhem());
 const m=decodeMayhem({weapons:['shotgun','laser'],weapon:'smg',hp:-20,armor:500,clip:{shotgun:99},ammo:{pistol:'lots'},crops:['corn','weed'],jobs:['harbor','heist'],watered:[1,true]});
 assert.deepEqual(m.weapons,['fists','bat','pistol','shotgun']);
 assert.equal(m.weapon,'fists','a weapon you don’t own is not equipped');
 assert.deepEqual([m.hp,m.armor,m.clip.shotgun,m.ammo.pistol],[1,100,6,36]);
 assert.deepEqual([m.crops[0],m.crops[1],m.watered[0],m.watered[1]],['corn','carrot',false,true]);
 assert.deepEqual(m.jobs,['harbor']);
});

test('bullets stop at walls and miss what they pass over',()=>{
 const ray={ox:0,oy:1.4,oz:0,dx:1,dy:0,dz:0};
 assert.equal(space.rayCylinder(ray,10,0,.5,0,2,40),9.5);
 assert.equal(space.rayCylinder(ray,10,2,.5,0,2,40),null);
 assert.equal(space.rayCylinder(ray,10,0,.5,0,1,40),null,'over its head');
 assert.equal(space.rayShape(ray,{x:5,z:0,r:3,halfX:1,halfZ:2,h:3},0,40),4);
 assert.equal(space.rayShape(ray,{x:5,z:0,r:3,halfX:1,halfZ:2,h:1},0,40),null,'clears a low wall');
});
