/** Exponential response keeps acceleration consistent across frame rates. */
export function approach(current:number,target:number,rate:number,dt:number){return target+(current-target)*Math.exp(-rate*dt)}
export function circleHit(ax:number,ay:number,ar:number,bx:number,by:number,br:number){const x=ax-bx,y=ay-by;return x*x+y*y<(ar+br)*(ar+br)}
export function pilot(c:CanvasRenderingContext2D,x:number,y:number,phase:number,lean=0,tint='#83f4ce'){
 c.save();c.translate(Math.round(x),Math.round(y));c.rotate(lean*.17);const p=(color:string,x:number,y:number,w:number,h:number)=>{c.fillStyle=color;c.fillRect(x,y,w,h)};
 p('#261a44',-12,-4,24,15);p('#635d9f',-11,-3,22,11);p(tint,-8,1,16,6);p('#e4eafa',-4,-11,8,17);p('#92a8df',-5,-7,10,9);p('#182b54',-2,-6,4,6);p('#d8fbff',-1,-6,2,2);p('#fff0c7',-7,8,3,3);p('#fff0c7',4,8,3,3);p('#ff9a6f',-7,11,3,phase%2?6:3);p('#ff9a6f',4,11,3,phase%2?3:6);c.restore();
}
export function explorer(c:CanvasRenderingContext2D,x:number,y:number,phase:number){
 const p=(col:string,dx:number,dy:number,w:number,h:number)=>{c.fillStyle=col;c.fillRect(Math.round(x)+dx,Math.round(y)+dy,w,h)};const stride=phase%2;
 p('#111924',-7,0,14,3);p('#15212f',-5,-3+stride,3,5);p('#15212f',2,-2-stride,3,5);p('#794639',-7,-13,14,12);p('#bd754d',-5,-12,10,11);p('#dd9e65',-4,-17,8,8);p('#713c34',-5,-20,10,5);p('#45303b',-6,-16,12,2);p('#f1ca86',2,-13,2,2);p('#4b3541',-7,-11,4,8);p('#72533a',6,-9,4,5);p('#ffdda2',7,-8,3,3);
}
