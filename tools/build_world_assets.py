"""Generate the first, placeholder glTF models. Superseded by tools/blender/build_assets.py."""
import json, math, struct, sys
if __name__=='__main__' and '--overwrite' not in sys.argv:
 sys.exit('public/world/*.glb now comes from tools/blender/build_assets.py. Pass --overwrite to replace it with the old placeholders.')
from pathlib import Path
OUT=Path(__file__).resolve().parents[1]/'public/world'; OUT.mkdir(exist_ok=True)

def box(x,y,z,w,h,d):
 v=[(x+a*w/2,y+b*h/2,z+c*d/2) for a,b,c in [(-1,-1,-1),(1,-1,-1),(1,1,-1),(-1,1,-1),(-1,-1,1),(1,-1,1),(1,1,1),(-1,1,1)]]
 return [v[i] for q in [(0,3,2,1),(4,5,6,7),(0,4,7,3),(1,2,6,5),(3,7,6,2),(0,1,5,4)] for i in [q[0],q[1],q[2],q[0],q[2],q[3]]]

def cone(x,y,z,r,h,r2=0,n=8,axis='y'):
 def point(i,top):
  a=2*math.pi*i/n;b=r2 if top else r;u=math.cos(a)*b;v=math.sin(a)*b;t=h if top else 0
  return (x+u,y+t,z+v) if axis=='y' else (x+t,y+u,z+v)
 out=[]
 for i in range(n):
  a,b,c,d=point(i,False),point(i+1,False),point(i+1,True),point(i,True)
  out.extend((a,d,c,a,c,b))
  center=(x,y,z) if axis=='y' else (x,y,z);top=(x,y+h,z) if axis=='y' else (x+h,y,z)
  out.extend((center,a,b,top,c,d))
 return out

def write(name,groups):
 raw=bytearray();views=[];access=[];materials=[];prims=[]
 for item in groups:
  color,vs,*label=item
  offset=len(raw);raw.extend(struct.pack('<'+'f'*len(vs)*3,*(p for v in vs for p in v)));i=len(views);views.append({'buffer':0,'byteOffset':offset,'byteLength':len(raw)-offset,'target':34962});access.append({'bufferView':i,'componentType':5126,'count':len(vs),'type':'VEC3','min':[min(v[j] for v in vs) for j in range(3)],'max':[max(v[j] for v in vs) for j in range(3)]});materials.append({'name':label[0] if label else color,'doubleSided':True,'pbrMetallicRoughness':{'baseColorFactor':[(int(color[k:k+2],16)/255)**2.2 for k in (0,2,4)]+[1],'metallicFactor':0,'roughnessFactor':.9}});prims.append({'attributes':{'POSITION':i},'material':i})
 gltf={'asset':{'version':'2.0','generator':'Ash World Procedural Asset Forge'},'scene':0,'scenes':[{'nodes':[0]}],'nodes':[{'mesh':0,'name':name}],'meshes':[{'primitives':prims}],'buffers':[{'byteLength':len(raw)}],'bufferViews':views,'accessors':access,'materials':materials};data=json.dumps(gltf,separators=(',',':')).encode();data+=b' '*(-len(data)%4);raw.extend(b'\0'*(-len(raw)%4));(OUT/(name+'.glb')).write_bytes(struct.pack('<4sII',b'glTF',2,12+8+len(data)+8+len(raw))+struct.pack('<I4s',len(data),b'JSON')+data+struct.pack('<I4s',len(raw),b'BIN\0')+raw)
write('pine',[
 ('563e34',cone(0,0,0,.16,4.82,.039,9)),
 ('27493c',cone(.03,1.35,0,1.03,1.26,.17,11)+cone(-.12,2.16,.02,.95,1.24,.11,10)),
 ('355c45',cone(.07,1.83,.06,1.05,1.38,.10,11)+cone(.11,2.66,-.03,.81,1.22,.12,10)),
 ('3e6850',cone(-.08,3.05,.09,.72,1.17,.095,11)+cone(.06,3.48,-.09,.61,1.41,.05,10)),
 ('4d7557',cone(.018,3.98,.04,.41,1.25,0,10))])
write('shrine',[('626a72',sum([box(0,y,0,w,.22,w) for y,w in [(.11,3.8),(.32,3.2),(.53,2.6),(.74,2)]],[])),('414e56',sum([box(x,.85,z,.34,1.7,.34) for x in [-1.35,1.35] for z in [-1.35,1.35]],[])),('75ffdd',cone(0,1.65,0,.38,.68,0,4)+cone(0,1.12,0,0,.53,.38,4))])
rover=[('26313b',box(0,.58,0,1.63,.34,2.46)+box(0,.62,1.29,1.88,.16,.17)+box(0,.60,-1.24,1.84,.17,.16),'underbody'),('a78d64',box(0,.87,.10,1.47,.47,2.13)+box(0,1.06,.80,1.42,.18,.81)+box(0,.89,-1.10,1.43,.24,.21),'body'),('56757b',box(0,1.27,.045,1.14,.48,1.07),'glass'),('202f35',box(0,1.57,.027,1.27,.14,1.19)+box(0,.94,1.24,1.08,.19,.04),'roof-and-grille'),('81837c',sum([box(x,1.66,0,.075,.12,1.03) for x in [-.51,.51]],[])+sum([box(0,1.67,z,1.06,.07,.06) for z in [-.44,.44]],[]),'roof-rails'),('5d5b4c',box(0,1.68,-.16,.69,.20,.53),'cargo'),('e5d6a5',box(-.52,.93,1.246,.25,.15,.07)+box(.52,.93,1.246,.25,.15,.07),'headlamps'),('a44439',box(-.57,.86,-1.219,.22,.14,.07)+box(.57,.86,-1.219,.22,.14,.07),'tail-lights'),('41443d',box(.72,.74,0,.07,.065,.68)+box(-.72,.74,0,.07,.065,.68),'sill-guards')]
for xi,x in enumerate([-.91,.91]):
 for zi,z in enumerate([-.79,.79]):
  xs=x-.16;name=f'wheel-{xi}-{zi}';rover.extend([('1b2326',cone(xs,.38,z,.37,.32,.37,14,'x'),name),('736f60',cone(xs-.011,.38,z,.215,.343,.215,12,'x'),name),('363b39',cone(xs-.015,.38,z,.105,.351,.105,9,'x'),name)])
write('rover',rover)
def oval(x,y,z,rx,ry,rz,n=10,m=7):
 def at(j,i):
  t=math.pi*j/m; a=math.tau*i/n
  return (x+rx*math.sin(t)*math.cos(a),y+ry*math.cos(t),z+rz*math.sin(t)*math.sin(a))
 out=[]
 for j in range(m):
  for i in range(n):
   a,b,c,d=at(j,i),at(j,i+1),at(j+1,i+1),at(j+1,i)
   if j:out.extend((a,b,d))
   if j<m-1:out.extend((b,c,d))
 return out

def character(player=True):
 parts=[('b46740',oval(0,1.13,0,.295,.36,.185),'coat'),
 ('dac7ab',oval(0,1.36,.015,.19,.085,.166),'collar'),
 ('cf9975',oval(0,1.57,.03,.143,.182,.138)+oval(0,1.545,.163,.030,.039,.030)+oval(-.14,1.55,.03,.027,.043,.027)+oval(.14,1.55,.03,.027,.043,.027),'skin'),
 ('302d2c',oval(0,1.685,.005,.149,.084,.143)+oval(0,1.61,-.066,.143,.125,.078),'hair'),
 ('352d28',oval(-.057,1.585,.155,.016,.012,.010)+oval(.057,1.585,.155,.016,.012,.010),'eyes'),
 ('392e28',box(0,.91,.014,.42,.047,.29)+box(0,1.14,.184,.018,.39,.018),'trim'),
 ('d5ad68',box(0,.91,.164,.076,.061,.023)+box(-.12,1.22,.17,.072,.035,.023),'hardware')]
 if player:parts.extend([('785640',oval(0,1.13,-.199,.214,.254,.142),'pack'),('b28b5f',oval(0,1.29,-.252,.204,.091,.114)+oval(0,1.06,-.299,.145,.099,.055),'pack-flap'),('503a31',box(-.116,1.18,-.363,.030,.24,.023)+box(.116,1.18,-.363,.030,.24,.023),'pack-straps'),('a86739',oval(0,1.724,0,.158,.059,.150)+oval(0,1.704,.11,.146,.025,.113),'cap')])
 for x,side in [(-.125,'left'),(.125,'right')]:
  ax=x*2.4
  parts.extend([('334954',oval(x,.46,0,.105,.388,.105),'leg-'+side),('594134',oval(x,.138,.040,.110,.131,.147)+oval(x,.077,.115,.107,.066,.133),'boot-'+side),('b46740',oval(ax,1.12,0,.092,.224,.096)+oval(ax,.985,.015,.081,.154,.083),'arm-'+side),('cf9975',oval(ax,.816,.017,.061,.078,.059),'hand-'+side)])
 return parts
write('explorer',character())
write('resident',character(False))
# Roaming wildlife silhouettes. +Z is forward.
write('deer',[('996a4a',box(0,.89,0,.42,.39,.93)+box(0,1.13,.39,.24,.53,.27)+box(0,1.44,.59,.27,.28,.40)),('704a3a',sum([box(x,.43,z,.085,.85,.085) for x in [-.145,.145] for z in [-.31,.31]],[])),('e1ba89',box(0,1.18,.45,.16,.32,.12)),('422e26',box(-.14,1.66,.51,.06,.33,.07)+box(.14,1.66,.51,.06,.33,.07)+box(-.20,1.80,.51,.17,.057,.07)+box(.20,1.80,.51,.17,.057,.07))])
write('sheep',[('e2d9bd',box(0,.62,0,.63,.54,.92)+box(0,.77,.39,.38,.32,.31)),('554f4d',box(0,.68,.56,.29,.31,.32)+sum([box(x,.21,z,.12,.4,.12) for x in [-.21,.21] for z in [-.31,.24]],[])),('aaa08b',box(-.21,.78,.53,.14,.12,.21)+box(.21,.78,.53,.14,.12,.21))])
write('duck',[('ddd7bc',box(0,.20,0,.32,.25,.53)+box(0,.26,-.23,.18,.16,.22)),('466d55',box(0,.43,.21,.23,.25,.23)),('db9b4d',box(0,.40,.36,.14,.065,.17)),('384847',box(.10,.47,.25,.035,.035,.05)+box(-.10,.47,.25,.035,.035,.05))])
write('chicken',[('c39964',box(0,.23,0,.30,.28,.44)+box(0,.36,.18,.20,.23,.22)),('edbc78',box(0,.27,-.17,.25,.27,.22)),('c65443',box(0,.50,.19,.09,.10,.12)),('e2a047',box(0,.38,.33,.12,.05,.13)+box(-.075,.055,.07,.035,.12,.17)+box(.075,.055,.07,.035,.12,.17))])
# Regional tree silhouettes and wildlife.
def crown(x,y,z,r,sy=1):return oval(x,y,z,r,r*sy,r,9,6)
write('aspen',[('e2d6ae',cone(0,0,0,.105,4.2,.047,8)),('665143',sum((cone(.012,j*.53,0,.095-j*.006,.058,.095-j*.006,8) for j in range(1,7)),[])),('b39049',crown(-.37,3.10,0,.65,1.31)+crown(.34,3.41,.05,.64,1.25)),('e8bd59',crown(0,4.12,0,.72,1.34)+crown(-.24,3.72,.30,.50,1.1))])
write('cedar',[('594435',cone(0,0,0,.19,4.3,.07,8)),('34504b',cone(0,1.13,0,1.31,2.24,.13,11)+cone(.1,2.07,0,1.14,2.32,.04,11)),('527970',cone(-.08,3.18,.03,.92,2.15,0,10)+cone(.12,2.73,.33,.56,1.45,.07,8))])
write('willow',[('634939',cone(0,0,0,.22,3.45,.115,9)),('456451',crown(0,3.02,0,1.45,.74)),('648560',sum((crown(x,2.52,z,.56,1.41) for x,z in [(-1.14,0),(1.14,0),(0,-1.08),(0,1.13),(.72,.76),(-.77,-.75)]),[]))])
write('fox',[('bb6d3c',oval(0,.49,0,.17,.24,.40)+oval(0,.64,.31,.144,.17,.181)+oval(0,.46,-.47,.135,.115,.37)),('ead4ad',oval(0,.598,.44,.11,.079,.15)+oval(0,.46,-.71,.10,.082,.15)+oval(0,.47,.24,.13,.16,.12)),('743f31',cone(-.084,.72,.31,.067,.21,0,6)+cone(.084,.72,.31,.067,.21,0,6)),('352e2d',oval(0,.62,.562,.038,.032,.041)+sum((oval(x,.22,z,.044,.22,.046) for x in [-.106,.106] for z in [-.22,.24]),[]))])
write('hare',[('947a69',oval(0,.26,0,.14,.22,.235)+oval(0,.43,.157,.106,.142,.12)+oval(-.051,.60,.13,.037,.16,.036)+oval(.051,.61,.13,.036,.17,.035)),('d3b5a4',oval(0,.28,-.201,.081,.08,.081)+oval(0,.37,.231,.075,.058,.06)),('3e3334',oval(-.064,.465,.246,.019,.02,.014)+oval(.064,.465,.246,.019,.02,.014))])
# Stock horse, standing tack-free beside the frontier camp.
write('horse',[
 ('82503b',oval(0,1.17,-.11,.32,.42,.76,14,9)+oval(0,1.18,-.58,.32,.37,.39,14,8)+oval(0,1.18,.43,.30,.36,.34,14,8)+oval(0,1.58,.54,.20,.49,.25,14,8)+oval(0,1.82,.75,.159,.23,.29,14,8)),
 ('aa7e62',oval(0,1.70,.94,.128,.145,.21,12,7)+oval(0,1.56,.66,.112,.35,.14,12,7)),
 ('49352e',oval(0,1.70,.35,.102,.48,.14,12,7)+oval(0,.98,-.94,.105,.39,.18,10,7)+cone(-.092,1.95,.67,.058,.23,0,7)+cone(.092,1.95,.67,.058,.23,0,7)),
 ('382e2c',oval(-.128,1.88,.879,.018,.024,.023)+oval(.128,1.88,.879,.018,.024,.023)+oval(-.066,1.72,1.097,.021,.027,.016)+oval(.066,1.72,1.097,.021,.027,.016)),
 ('563a2d',oval(0,1.49,-.11,.28,.152,.40)+oval(0,1.60,-.36,.22,.108,.22),'saddle'),
 ('766b53',oval(0,1.46,-.10,.334,.084,.44),'blanket'),
 ('dbbc9b',oval(0,1.91,.926,.030,.12,.032)),
]+[('755146',oval(x,.66,z,.080,.59,.092,10,7),f'horse-leg-{i}') for i,(x,z) in enumerate([(x,z) for x in [-.20,.20] for z in [-.59,.42]])]+[('382e2c',oval(x,.095,z,.084,.091,.108,10,6),f'horse-leg-{i}') for i,(x,z) in enumerate([(x,z) for x in [-.20,.20] for z in [-.59,.42]])])
