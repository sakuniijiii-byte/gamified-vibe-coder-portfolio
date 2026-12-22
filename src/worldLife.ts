import {decodeHarbor,storyIndex} from './pineStory';
export const VILLAGE={name:'Willowbend Village',x:-164,z:126,color:'#edc78a'};
export const CITY={name:'Northbridge City',x:175,z:-127,color:'#a9dcf3'};
export const FARM={x:-150,z:151};
export const farmPlots=Array.from({length:8},(_,i)=>({x:FARM.x+(i%4)*3.1,z:FARM.z+Math.floor(i/4)*4}));
export const people=[
 {name:'Mara',role:'Grower',x:-148,z:140,color:'#cb8c58',lines:['These beds are ready. Plant a seed and come back when the stalk turns gold.','Bring four carrots to Ivo at Northbridge Market. There are spare seeds at my stall.']},
 {name:'Ivo',role:'Market keeper',x:177,z:-122,color:'#578475',lines:['Welcome to Northbridge. I buy Willowbend carrots for five coins each.','Four carrots fill my first order. After that, bring as many as you like.']},
 {name:'Lin',role:'Field naturalist',x:-156,z:125,color:'#9876a2',lines:['Deer browse near Slatewatch, sheep graze by Willowbend, and ducks gather at Ember Shore.','Walk close and use Observe. I’m recording one sighting of each species.']},
 {name:'Oren',role:'Village carpenter',x:-172,z:134,color:'#7c8c56',lines:['I left a few crates by the road. Walk into one to push it, or give it a nudge with the rover.','The road east leads back to the outpost. Take the northwest fork for the summit.']},
 {name:'Ren',role:'Courier',x:162,z:-137,color:'#c68565',lines:['I take the ridge road when the lake road is too quiet. The market is just south of the central tower.']},
 {name:'Tessa',role:'Mechanic',x:194,z:-106,color:'#6e9cac',lines:['The rover has a handbrake. Brake before a sharp turn, and stay out of deep water.']},
 {name:'Suri',role:'Ranger',x:1,z:15,color:'#837b58',lines:['Three relays went dark, but the district never stopped moving. Restore them when you’re ready.']}
];
export type Species='Deer'|'Sheep'|'Duck'|'Fox'|'Hare';
export const species:Species[]=['Deer','Sheep','Duck','Fox','Hare'];
export const growMs=16_000;
export type Life={plots:number[],seeds:number,carrots:number,coins:number,delivered:number,seen:Species[],talked:string[],visited:string[],story:number,harbor:number};
export const blankLife=():Life=>({plots:Array(8).fill(0),seeds:8,carrots:0,coins:0,delivered:0,seen:[],talked:[],visited:[],story:0,harbor:0});
export function decodeLife(input:Partial<Life>|undefined):Life{const base=blankLife();if(!input)return base;const n=(v:unknown,f=0)=>typeof v==='number'&&Number.isFinite(v)?Math.max(0,Math.floor(v)):f;return {plots:base.plots.map((_,i)=>n(input.plots?.[i])),seeds:n(input.seeds,8),carrots:n(input.carrots),coins:n(input.coins),delivered:n(input.delivered),seen:species.filter(s=>input.seen?.includes(s)),talked:people.map(x=>x.name).filter(s=>input.talked?.includes(s)),story:storyIndex(input.story),harbor:decodeHarbor(input.harbor),visited:[VILLAGE.name,CITY.name].filter(s=>input.visited?.includes(s))}}
export function farmAction(l:Life,i:number,now:number){const v=l.plots[i];if(v===undefined)return l;if(!v&&l.seeds>0)return {...l,seeds:l.seeds-1,plots:l.plots.map((p,j)=>j===i?now:p)};if(v&&now-v>=growMs)return {...l,carrots:l.carrots+2,seeds:l.seeds+1,plots:l.plots.map((p,j)=>j===i?0:p)};return l}
