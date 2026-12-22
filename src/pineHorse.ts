import {approach} from './gamePhysics';

export function horseStep(speed:number,forward:number,steer:number,brake:boolean,gallop:boolean,dt:number){
 const target=brake?0:forward<0?forward*1.45:forward*(gallop?10.9:6.3);
 const next=approach(speed,target,brake?12:target===0?5:3.7,dt);
 const turn=steer*(.84+Math.min(Math.abs(next),5)*.11)*(next<-.16?-1:1);
 return {speed:Math.abs(next)<.035?0:next,turn};
}
export function horseGait(speed:number){const n=Math.abs(speed);return n<.25?'Standing':n<2.9?'Walk':n<7.2?'Trot':'Gallop'}
