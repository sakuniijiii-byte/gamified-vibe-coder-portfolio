import * as T from 'three';
const shared=`varying vec3 vWorld; uniform float time; uniform float day; uniform vec3 air; uniform vec3 sunDir;`;
const vertex=`varying vec3 vWorld; void main(){vec4 p=modelMatrix*vec4(position,1.0);vWorld=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}`;
export function atmosphere(scene:T.Scene){
 const uniforms={time:{value:0},day:{value:1},air:{value:new T.Color('#d9b6a8')},sunDir:{value:new T.Vector3(-.78,.42,.36).normalize()}};
 const sky=new T.Mesh(new T.SphereGeometry(440,32,18),new T.ShaderMaterial({uniforms,vertexShader:vertex,side:T.BackSide,depthWrite:false,fragmentShader:`${shared}
 float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
 float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
 void main(){vec3 d=normalize(vWorld-cameraPosition);float h=max(d.y,0.);vec3 zen=mix(vec3(.022,.026,.078),vec3(.16,.24,.42),day);vec3 horizon=mix(air,vec3(.92,.62,.48),smoothstep(0.,.18,1.-h)*.32*day);vec3 col=mix(horizon,zen,pow(h,.50));float sun=dot(d,sunDir);float dusk=1.-smoothstep(.28,.72,day);col+=vec3(.95,.42,.18)*pow(max(sun,0.),5.5)*(.28+dusk*.28);col+=vec3(1.,.80,.46)*smoothstep(.9980,.9994,sun)*2.1;
 vec2 cloud=d.xz/(max(h,.08)+.14)*3.7+vec2(time*.018,-time*.01);float density=noise(cloud)*.62+noise(cloud*2.15)*.29+noise(cloud*4.6)*.09;float c=smoothstep(.52,.73,density)*smoothstep(.06,.24,h)*(.64+.32*day);vec3 cloudDay=mix(vec3(.98,.78,.68),vec3(.98,.92,.86),smoothstep(.1,.6,h));col=mix(col,mix(vec3(.12,.11,.18),cloudDay,day),c*.78);
 float st=step(.994,hash(floor(d.xz/(.15+h)*490.)))*smoothstep(.11,.43,h)*(1.-smoothstep(.13,.46,day));col+=vec3(.70,.79,1.)*st*.66;float moon=dot(d,normalize(vec3(.52,.57,-.58)));col+=vec3(.48,.62,.86)*smoothstep(.999,.9996,moon)*(1.-day)*.9;gl_FragColor=vec4(col,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }`}));sky.frustumCulled=false;sky.renderOrder=-100;scene.add(sky);
 const water=new T.Mesh(new T.CircleGeometry(1,70),new T.ShaderMaterial({uniforms,vertexShader:vertex,transparent:true,depthWrite:false,fragmentShader:`${shared}
 void main(){vec2 p=vWorld.xz;float w1=sin(p.x*.72+p.y*.36+time*1.45),w2=sin(p.y*1.06-p.x*.56-time*1.1),w3=sin(p.x*2.1+p.y*1.25-time*2.2);vec3 N=normalize(vec3(w1*.17+w3*.034,1.,w2*.15));vec3 view=normalize(cameraPosition-vWorld);float rim=pow(1.-max(dot(N,view),0.),3.);vec3 col=mix(vec3(.028,.125,.132),air,rim*.79+.10);float spec=pow(max(dot(reflect(-sunDir,N),view),0.),28.);col+=vec3(1.,.78,.46)*spec*.70*day;col+=.024*w3*vec3(.5,.85,.8);float fog=1.-exp(-.000051*pow(distance(cameraPosition,vWorld),2.));gl_FragColor=vec4(mix(col,air,fog),.89);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }`}));water.rotation.x=-Math.PI/2;water.scale.set(29,39,1);water.position.set(67,-1.8,74);scene.add(water);
 const points=new T.BufferGeometry(),n=96,values=new Float32Array(n*4);for(let i=0;i<n;i++){values[i*4]=i;values[i*4+1]=(i*23%23);values[i*4+2]=i*13%31;values[i*4+3]=i*19%67}points.setAttribute('position',new T.BufferAttribute(new Float32Array(n*3),3));points.setAttribute('seed',new T.BufferAttribute(values,4));const flies=new T.Points(points,new T.ShaderMaterial({uniforms,transparent:true,depthWrite:false,vertexShader:`attribute vec4 seed;uniform float time;uniform float day;varying float vPulse;void main(){float t=seed.x;vec3 p=t<32.?vec3(-151.,2.,149.):t<64.?vec3(76.,-1.,100.):vec3(7.,2.,-2.);p.x+=(fract(sin(t*43.17)*1465.3)-.5)*38.+sin(time*.39+t)*2.;p.z+=(fract(sin(t*7.19)*994.7)-.5)*33.+cos(time*.47+t)*1.7;p.y+=.55+sin(time*.72+t)*.72+fract(t*.17)*1.8;vec4 mv=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*mv;gl_PointSize=clamp(85./max(1.,-mv.z),1.5,5.5);vPulse=(1.-smoothstep(.31,.7,day))*(.22+.78*pow(max(sin(time*2.+t*1.8),0.),3.));}`,fragmentShader:`varying float vPulse;void main(){float r=length(gl_PointCoord-.5);gl_FragColor=vec4(.76,1.,.43,max(0.,1.-2.*r)*vPulse);}`}));flies.frustumCulled=false;scene.add(flies);
 return {update(t:number,day:number,air:T.Color,camera:T.Camera){uniforms.time.value=t;uniforms.day.value=day;uniforms.air.value.copy(air);sky.position.copy(camera.position);flies.visible=day<.72}};
}
