export const CROSSING={name:'Juniper Crossing',x:-280,z:-211,color:'#ecbd82'};
export const HARBOR={name:'Glasswater Harbor',x:237,z:221,color:'#91d5d8'};
export const RIDGE={name:'Frostline Observatory',x:-179,z:-277,color:'#d2e7ff'};
export const storyMissions=[
 {title:'The missing dispatch',detail:'A storm broke the relay network. The restored signal points to a missing survey dispatch at Juniper Crossing.',action:'Recover the survey dispatch',place:CROSSING},
 {title:'The harbor warning',detail:'The dispatch charts a second surge. Bring its coastal frequency to the Glasswater Harbor signal desk.',action:'Transmit the harbor warning',place:HARBOR},
 {title:'Light on the ridge',detail:'Glasswater has acknowledged the warning. Align the Frostline beacon so the inland settlements can receive it too.',action:'Align the Frostline beacon',place:RIDGE},
] as const;
export function storyIndex(value:unknown){return typeof value==='number'&&Number.isInteger(value)&&value>=0&&value<=storyMissions.length?value:0}
export function advanceStory(stage:number,restored:boolean,station:number){return restored&&stage===station&&storyMissions[stage]?stage+1:stage}

export const harborTasks=[
 {name:'Harbor signal desk',x:HARBOR.x,z:HARBOR.z,color:'#91d5d8',action:'Broadcast the storm warning',detail:'Use the signal desk to warn the harbor before the surge.'},
 {name:'Glasswater moorings',x:236,z:247,color:'#f6c88c',action:'Secure the mooring lines',detail:'Secure the workboats at the moorings before the surge reaches the dock.'},
 {name:'Harbor storm shelter',x:248,z:237,color:'#e8b987',action:'Open the storm shelter',detail:'Open the lodge shelter so the dock crew has somewhere to wait out the storm.'},
 {name:'Harbor signal desk',x:HARBOR.x,z:HARBOR.z,color:'#91d5d8',action:'Confirm the harbor all-clear',detail:'The boats are secured and the crew has shelter. Return to the signal desk to confirm the all-clear.'},
] as const;
const harborBits=[1,2,4,0];
export function decodeHarbor(value:unknown){
 return typeof value==='number'&&Number.isInteger(value)&&[0,1,3,5,7].includes(value)?value:0;
}
export function harborTargets(mask:number):number[]{
 if(!(mask&1))return [0];
 return (mask&6)===6?[3]:[...(mask&2?[]:[1]),...(mask&4?[]:[2])];
}
export function harborAction(mask:number,task:number){return harborTargets(mask).includes(task)?mask|harborBits[task]:mask}
