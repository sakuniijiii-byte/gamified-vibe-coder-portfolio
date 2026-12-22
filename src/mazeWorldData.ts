export const realms=[
 {name:'Mossgate',size:9,wall:'#425948',floor:'#253d32',light:'#ffe39a',relic:'Moss Lantern',story:'The wardens left their first lantern beside the route. Recover it to wake the gate.'},
 {name:'Moonroot',size:11,wall:'#44506a',floor:'#273246',light:'#9ce5ff',relic:'Moonroot Lens',story:'Blue roots grew through the old observatory. Its lost lens lies off the main route.'},
 {name:'Ember Hollow',size:13,wall:'#654651',floor:'#49323c',light:'#ffc17d',relic:'Ember Seal',story:'The forge went quiet, but its seal is still warm. Search a side passage.'},
 {name:'Starfall Keep',size:15,wall:'#56517a',floor:'#332e50',light:'#e6baff',relic:'Starfall Crown',story:'The last keep remembers the other three. Recover its crown to reopen the road home.'}
] as const;
export const directions=[[0,-1],[1,0],[0,1],[-1,0]] as const;
export function neighbors(i:number,n:number){return directions.map(([dx,dy])=>[i%n+dx,Math.floor(i/n)+dy]).filter(([x,y])=>x>=0&&y>=0&&x<n&&y<n).map(([x,y])=>y*n+x)}
function paths(grid:number[],n:number,start:number){const prev=grid.map(()=>-1),dist=[...prev],q=[start];dist[start]=0;for(let k=0;k<q.length;k++){const a=q[k];for(const b of neighbors(a,n))if(grid[b]&&dist[b]<0){prev[b]=a;dist[b]=dist[a]+1;q.push(b)}}return {prev,dist}}
export function buildRealm(seed:number,level:number){
 const n=realms[level].size,grid=Array<number>(n*n).fill(0);let state=(seed^(0x9e3779b9*(level+1)))>>>0||1;function rand(){state^=state<<13;state^=state>>>17;state^=state<<5;return (state>>>0)/4294967296}function dig(x:number,y:number){grid[y*n+x]=1;const ordered=[...directions];for(let i=3;i>0;i--){const j=Math.floor(rand()*(i+1));[ordered[i],ordered[j]]=[ordered[j],ordered[i]]}for(const [dx,dy] of ordered){const u=x+2*dx,v=y+2*dy;if(u<0||v<0||u>=n||v>=n||grid[v*n+u])continue;grid[(y+dy)*n+x+dx]=1;dig(u,v)}}dig(0,0);
 const exit=n*n-1;const {prev,dist}=paths(grid,n,0),critical:number[]=[];for(let i=exit;i>=0;i=prev[i])critical.unshift(i);
 const fromExit=paths(grid,n,exit).dist;const branches=grid.flatMap((v,i)=>v&&!critical.includes(i)&&neighbors(i,n).filter(j=>grid[j]).length===1?[i]:[]).sort((a,b)=>(dist[a]+fromExit[a])-(dist[b]+fromExit[b]));
 const relic=level===0?critical[Math.max(2,Math.floor(critical.length*.4))]:branches[Math.floor((branches.length-1)*(.35+level*.14))]??critical[Math.floor(critical.length*.5)];
 return {grid,exit,relic,par:dist[relic]+fromExit[relic],critical};
}
/** Grid DDA; visit only crossed cells, not fine-grained sample points. */
export function cast(grid:number[],n:number,x:number,y:number,dx:number,dy:number){let mx=Math.floor(x),my=Math.floor(y);const sx=dx<0?-1:1,sy=dy<0?-1:1;const ix=1/Math.max(Math.abs(dx),1e-9),iy=1/Math.max(Math.abs(dy),1e-9);let tx=(dx<0?x-mx:mx+1-x)*ix,ty=(dy<0?y-my:my+1-y)*iy,d=.04,side=false;for(let i=0;i<2*n+2;i++){side=tx<ty;if(side){d=tx;tx+=ix;mx+=sx}else{d=ty;ty+=iy;my+=sy}if(mx<0||my<0||mx>=n||my>=n||!grid[my*n+mx])break}const hit=side?y+dy*d:x+dx*d;return {d:Math.max(.04,d),mx,my,side,frac:hit-Math.floor(hit)}}
