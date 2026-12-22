import {useEffect,useRef,useState,type CSSProperties,type FormEvent,type ReactNode} from 'react'
import {Backpack,Check,ChevronDown,Clock,Coffee,Flame,Heart,ListChecks,MapPin,Minus,Plus,Rocket,Search,ShoppingBag,Shirt,Sparkles,Star,Tent,Truck,X,Leaf,Wheat,RotateCcw} from 'lucide-react'
import './sites.css'

const cash=(n:number)=>'$'+n.toFixed(2)
const whole=(n:number)=>'$'+Math.round(n)

/* Crop one cell of a 2x3 photo sheet so it fills a box of a known aspect ratio */
export function photoStyle(n:number,ratio:number,file='photos.jpg'):CSSProperties{
 const s=Math.max(2,3/ratio)*1.06,c=n%2,r=Math.floor(n/2)
 const px=(c*s/2+(s/2-1)/2)/(s-1)*100
 const py=(r*s/3+(s/3-1/ratio)/2)/(s-1/ratio)*100
 return {backgroundImage:`url(/${file})`,backgroundSize:`${s*100}% auto`,backgroundPosition:`${px}% ${py}%`,aspectRatio:String(ratio)}
}
function Photo({n,wide,narrow=wide,label,children}:{n:number,wide:number,narrow?:number,label:string,children?:ReactNode}){
 return <div className="phwrap" role="img" aria-label={label}><div className="ph d" style={photoStyle(n,wide)}/><div className="ph mo" style={photoStyle(n,narrow)}/>{children&&<div className="phover">{children}</div>}</div>
}

type Jump=(section:string)=>void
function Browser({theme,overlay,children}:{theme:string,overlay?:ReactNode,children:(jump:Jump)=>ReactNode}){
 const view=useRef<HTMLDivElement>(null);
 function show(name:string,smooth:boolean){const behavior=smooth&&!window.matchMedia('(prefers-reduced-motion: reduce)').matches?'smooth':'auto';if(!name||name==='top'){window.scrollTo({top:0,behavior});return}Array.from(view.current?.querySelectorAll<HTMLElement>('[data-s]')||[]).find(el=>el.dataset.s===name)?.scrollIntoView({block:'start',behavior})}
 const jump:Jump=name=>{const hash=name==='top'?'':`#${name}`;if(location.hash!==hash)history.pushState(null,'',location.pathname+hash);show(name,true)};
 useEffect(()=>{const sync=()=>show(location.hash.slice(1),false);const frame=requestAnimationFrame(sync);window.addEventListener('popstate',sync);return()=>{cancelAnimationFrame(frame);window.removeEventListener('popstate',sync)}},[]);
 return <div className="browser"><div className="stage"><div className={`frame ${theme}`}><div className="viewport" ref={view}>{children(jump)}</div>{overlay}</div></div></div>
}
function useToast():[string,(m:string)=>void]{
 const [msg,set]=useState(''),t=useRef(0)
 useEffect(()=>()=>clearTimeout(t.current),[])
 return [msg,(m:string)=>{set(m);clearTimeout(t.current);t.current=window.setTimeout(()=>set(''),2200)}]
}
const validEmail=(v:string)=>/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim())

/* ============================================================ CAFÉ */
const menu:Record<string,{n:string,p:number,d:string,t?:string}[]>={
 Coffee:[
  {n:'Flat White',p:4.2,d:'Double ristretto with silky steamed milk.'},
  {n:'Oat Milk Latte',p:4.8,d:'Smooth espresso, toasted oat milk.',t:'Vegan'},
  {n:'Cold Brew',p:4.5,d:'Steeped for 18 hours, served over ice.',t:'Vegan'},
  {n:'Honey Cinnamon Latte',p:5.2,d:'Local honey, warm spice, espresso.'}],
 Bakes:[
  {n:'Butter Croissant',p:3.6,d:'Laminated by hand, baked at 5 AM.'},
  {n:'Almond Croissant',p:4.2,d:'Twice-baked with frangipane and toasted almonds.'},
  {n:'Cardamom Bun',p:3.9,d:'Soft, sticky, and sprinkled with pearl sugar.',t:'Vegan'},
  {n:'Brown Butter Cookie',p:3.2,d:'Crisp edges, gooey center, flaky salt.',t:'Gluten-free'}],
 Seasonal:[
  {n:'Lavender Latte',p:5.4,d:'Floral, creamy, and lightly sweet.'},
  {n:'Peach Iced Tea',p:4.4,d:'Black tea, ripe peach, a squeeze of lemon.',t:'Vegan'},
  {n:'Maple Pecan Scone',p:4,d:'Buttery scone with a maple glaze.'}]
}
const hours=[['Mon – Fri','7 AM – 5 PM'],['Saturday','8 AM – 6 PM'],['Sunday','8 AM – 3 PM']]
export function Cafe(){
 const [tab,setTab]=useState('Coffee'),[cart,setCart]=useState<Record<string,number>>({}),[sheet,setSheet]=useState(false)
 const [order,setOrder]=useState(''),[pickup,setPickup]=useState('ASAP · 10 min')
 const all=Object.values(menu).flat()
 const lines=Object.entries(cart).filter(([,q])=>q>0).map(([n,q])=>({n,q,p:all.find(i=>i.n===n)!.p}))
 const count=lines.reduce((s,l)=>s+l.q,0),total=lines.reduce((s,l)=>s+l.q*l.p,0)
 const h=new Date().getHours(),isOpen=h>=7&&h<17
 const add=(n:string,d:number)=>setCart(c=>({...c,[n]:Math.max(0,(c[n]||0)+d)}))
 function place(){setOrder('EB-'+(100+Math.floor(Math.random()*900)));setCart({})}
 const overlay=<div className="dock">
  {sheet&&<div className="sheet" role="dialog" aria-label="Your order">
   <div className="sheet-head"><b>{order?'Order placed':'Your order'}</b><button aria-label="Close order" onClick={()=>setSheet(false)}><X size={18}/></button></div>
   {order?<div className="fin"><span><Check size={26}/></span><h4>Order #{order} is in!</h4><p>We’ll have it ready for pickup shortly. See you soon.</p><small>Demo only — no payment taken.</small><button className="btn" onClick={()=>{setOrder('');setSheet(false)}}>Start a new order</button></div>
   :<>{lines.length===0&&<p className="empty">Your order is empty. Add something tasty!</p>}
    {lines.map(l=><div className="line" key={l.n}><span>{l.n}</span><span className="qty"><button aria-label={'Remove one '+l.n} onClick={()=>add(l.n,-1)}><Minus size={14}/></button>{l.q}<button aria-label={'Add one '+l.n} onClick={()=>add(l.n,1)}><Plus size={14}/></button></span><b>{cash(l.p*l.q)}</b></div>)}
    {lines.length>0&&<><label className="field-l">Pickup<select value={pickup} onChange={e=>setPickup(e.target.value)}>{['ASAP · 10 min','In 20 min','In 30 min','In 1 hour'].map(o=><option key={o}>{o}</option>)}</select></label>
     <button className="btn wide" onClick={place}>Place order · {cash(total)}</button></>}</>}
  </div>}
  {count>0&&!sheet&&<button className="dockbar" onClick={()=>{setOrder('');setSheet(true)}}><span><ShoppingBag size={17}/> View order · {count} {count===1?'item':'items'}</span><b>{cash(total)}</b></button>}
 </div>
 return <Browser theme="cafe" overlay={overlay}>{jump=><>
  <div className="nav"><b className="logo">Ember <i>&amp;</i> Bean</b><span className="links"><button onClick={()=>jump('menu')}>Menu</button><button onClick={()=>jump('story')}>Our story</button><button onClick={()=>jump('visit')}>Visit</button></span><button className="btn sm" onClick={()=>{setOrder('');setSheet(true)}}><ShoppingBag size={15}/> Order{count>0&&<em>{count}</em>}</button></div>
  <div className="hero">
   <div className="copy">
    <span className={'pill'+(isOpen?' on':'')}><i/>{isOpen?'Open now · until 5 PM':'Closed · opens 7 AM'}</span>
    <h1>Slow mornings, <em>good</em> coffee.</h1>
    <p>A neighborhood café serving small-batch espresso and pastries baked before sunrise.</p>
    <div className="cta"><button className="btn" onClick={()=>jump('menu')}>Order ahead</button><button className="btn ghost" onClick={()=>jump('visit')}>Find us</button></div>
    <ul className="perks"><li><Leaf size={14}/>Oat milk by default</li><li><Wheat size={14}/>Baked daily</li></ul>
   </div>
   <Photo n={0} wide={1.2} narrow={1.5} label="Heart-shaped latte art in a white cup"/>
  </div>
  <section className="sec" data-s="menu">
   <h2>Today’s menu</h2>
   <div className="tabs" role="tablist">{Object.keys(menu).map(t=><button key={t} role="tab" aria-selected={tab===t} onClick={()=>setTab(t)}>{t}</button>)}</div>
   <div className="items">{menu[tab].map(i=><div className="item" key={i.n}>
    <div><h3>{i.n}{i.t&&<span className="tag">{i.t}</span>}</h3><p>{i.d}</p></div>
    <div className="buy"><b>{cash(i.p)}</b>{cart[i.n]?<span className="qty"><button aria-label={'Remove one '+i.n} onClick={()=>add(i.n,-1)}><Minus size={14}/></button>{cart[i.n]}<button aria-label={'Add one '+i.n} onClick={()=>add(i.n,1)}><Plus size={14}/></button></span>:<button className="add" aria-label={'Add '+i.n} onClick={()=>add(i.n,1)}><Plus size={16}/></button>}</div>
   </div>)}</div>
  </section>
  <section className="sec split" data-s="story">
   <Photo n={1} wide={1.5} narrow={1.8} label="Golden croissants on a ceramic plate"/>
   <div><span className="eyebrow">Our story</span><h2>Baked at 5 AM, gone by noon.</h2><p>We started with one oven and one espresso machine. Today we still bake in small batches, roast with a local partner, and know most of our regulars by name.</p></div>
  </section>
  <section className="sec" data-s="visit">
   <Photo n={4} wide={2.4} narrow={1.6} label="Cozy café interior with a wooden bar and plants"/>
   <div className="visit">
    <div><span className="eyebrow">Visit</span><h2>Come say hi.</h2><p className="addr"><MapPin size={15}/>24 Linden Street, Portland</p></div>
    <dl>{hours.map(([d,t])=><div key={d}><dt><Clock size={13}/>{d}</dt><dd>{t}</dd></div>)}</dl>
   </div>
  </section>
  <div className="foot2"><b className="logo">Ember <i>&amp;</i> Bean</b><span>Concept website · designed &amp; built by Ash</span></div>
  <div style={{height:count>0?64:0}}/>
 </>}</Browser>
}

/* ======================================================= OUTFITTER */
type Gear={id:number,name:string,cat:string,price:number,rating:number,reviews:number,colors:string[],sizes?:string[],tag?:string,desc:string,Icon:typeof Tent}
const gear:Gear[]=[
 {id:1,name:'Alpine 2P Tent',cat:'Shelter',price:289,rating:4.8,reviews:212,colors:['#ff8a3d','#2f6f4f','#3b5b8c'],tag:'Bestseller',desc:'A freestanding, four-season shelter that packs down to 1.9 kg.',Icon:Tent},
 {id:2,name:'Basecamp 4P Tent',cat:'Shelter',price:379,rating:4.7,reviews:96,colors:['#2f6f4f','#c4a35a'],desc:'Room for the whole crew, with a vestibule big enough for the gear.',Icon:Tent},
 {id:3,name:'Trailhead 40L Pack',cat:'Packs',price:169,rating:4.6,reviews:158,colors:['#355c7d','#e07b39','#4a4a4a'],sizes:['S','M','L'],tag:'New',desc:'Weekend-ready pack with an adjustable back panel and a rain cover.',Icon:Backpack},
 {id:4,name:'Daypack 22L',cat:'Packs',price:89,rating:4.5,reviews:301,colors:['#e07b39','#355c7d'],sizes:['One size'],desc:'A light, comfortable daypack with an easy-reach bottle pocket.',Icon:Backpack},
 {id:5,name:'Stormline Shell Jacket',cat:'Layers',price:199,rating:4.9,reviews:187,colors:['#2f6f4f','#e07b39','#232a3b'],sizes:['S','M','L','XL'],tag:'Top rated',desc:'Waterproof, breathable, and made from recycled fabrics.',Icon:Shirt},
 {id:6,name:'Merino Base Layer',cat:'Layers',price:85,rating:4.7,reviews:243,colors:['#6a7b8c','#a3573a'],sizes:['S','M','L','XL'],desc:'Soft, odor-resistant merino for everyday adventures.',Icon:Shirt},
 {id:7,name:'Pocket Stove Kit',cat:'Kitchen',price:59,rating:4.4,reviews:129,colors:['#8a8f98'],desc:'Boils a liter of water in under three minutes.',Icon:Flame},
 {id:8,name:'Insulated Camp Mug',cat:'Kitchen',price:24,rating:4.8,reviews:410,colors:['#e07b39','#2f6f4f','#232a3b'],desc:'Keeps your coffee hot until the summit. Dishwasher safe.',Icon:Coffee}
]
const FREE=150
export function Outfitter(){
 const [cat,setCat]=useState('All'),[sort,setSort]=useState('featured'),[q,setQ]=useState('')
 const [wish,setWish]=useState<number[]>([]),[bag,setBag]=useState<{key:string,g:Gear,size?:string,color:string,qty:number}[]>([])
 const [view,setView]=useState<Gear|null>(null),[color,setColor]=useState(''),[size,setSize]=useState(''),[qty,setQty]=useState(1),[err,setErr]=useState('')
 const [sheet,setSheet]=useState(false),[checkout,setCheckout]=useState(false),[toast,flash]=useToast()
 const [email,setEmail]=useState(''),[sub,setSub]=useState<'idle'|'bad'|'ok'>('idle')
 const list=gear.filter(g=>(cat==='All'||g.cat===cat)&&g.name.toLowerCase().includes(q.trim().toLowerCase())).sort((a,b)=>sort==='low'?a.price-b.price:sort==='high'?b.price-a.price:sort==='rated'?b.rating-a.rating:a.id-b.id)
 const count=bag.reduce((s,l)=>s+l.qty,0),total=bag.reduce((s,l)=>s+l.qty*l.g.price,0)
 function open(g:Gear){setView(g);setColor(g.colors[0]);setSize('');setQty(1);setErr('')}
 function addBag(){
  if(!view)return
  if(view.sizes&&!size){setErr('Please choose a size.');return}
  const key=`${view.id}-${size}-${color}`
  setBag(b=>b.some(l=>l.key===key)?b.map(l=>l.key===key?{...l,qty:l.qty+qty}:l):[...b,{key,g:view,size:size||undefined,color,qty}])
  setView(null);flash(`${view.name} added to your bag`)
 }
 const tile=(c:string):CSSProperties=>({background:`linear-gradient(145deg,${c},#1c2a22)`})
 const overlay=<>
  {view&&<div className="modalbg" onClick={e=>{if(e.target===e.currentTarget)setView(null)}}><div className="modal" role="dialog" aria-label={view.name}>
   <button className="x" aria-label="Close" onClick={()=>setView(null)}><X size={18}/></button>
   <div className="art" style={tile(color)}><view.Icon size={84} strokeWidth={1.4}/></div>
   <div className="pinfo">
    <span className="eyebrow">{view.cat}</span><h3>{view.name}</h3>
    <p className="rate"><Star size={14} fill="currentColor"/> {view.rating} <small>({view.reviews} reviews)</small></p>
    <b className="price">{whole(view.price)}</b><p>{view.desc}</p>
    <div className="opt"><span>Color</span><div>{view.colors.map(c=><button key={c} aria-label={'Color '+c} aria-pressed={color===c} className="sw" style={{background:c}} onClick={()=>setColor(c)}/>)}</div></div>
    {view.sizes&&<div className="opt"><span>Size</span><div>{view.sizes.map(s=><button key={s} className="chip" aria-pressed={size===s} onClick={()=>{setSize(s);setErr('')}}>{s}</button>)}</div></div>}
    {err&&<p className="err" role="alert">{err}</p>}
    <div className="buyrow"><span className="qty"><button aria-label="Decrease quantity" onClick={()=>setQty(Math.max(1,qty-1))}><Minus size={14}/></button>{qty}<button aria-label="Increase quantity" onClick={()=>setQty(qty+1)}><Plus size={14}/></button></span><button className="btn" onClick={addBag}>Add to bag · {whole(view.price*qty)}</button></div>
   </div></div></div>}
  <div className="dock">
   {sheet&&<div className="sheet" role="dialog" aria-label="Your bag">
    <div className="sheet-head"><b>Your bag ({count})</b><button aria-label="Close bag" onClick={()=>setSheet(false)}><X size={18}/></button></div>
    {checkout?<div className="fin"><span><Check size={26}/></span><h4>Thanks for trying the demo!</h4><p>A real store would take payment here. No order was placed.</p><button className="btn" onClick={()=>{setCheckout(false);setBag([]);setSheet(false)}}>Clear bag</button></div>:<>
    {bag.length===0&&<p className="empty">Your bag is empty.</p>}
    {bag.map(l=><div className="line" key={l.key}><span><i className="sw sm" style={{background:l.color}}/>{l.g.name}{l.size&&<small> · {l.size}</small>}</span><span className="qty"><button aria-label={'Remove one '+l.g.name} onClick={()=>setBag(b=>b.flatMap(x=>x.key===l.key?(x.qty>1?[{...x,qty:x.qty-1}]:[]):[x]))}><Minus size={14}/></button>{l.qty}<button aria-label={'Add one '+l.g.name} onClick={()=>setBag(b=>b.map(x=>x.key===l.key?{...x,qty:x.qty+1}:x))}><Plus size={14}/></button></span><b>{whole(l.g.price*l.qty)}</b></div>)}
    {bag.length>0&&<><div className="ship"><p><Truck size={14}/>{total>=FREE?'You’ve unlocked free shipping!':`${whole(FREE-total)} away from free shipping`}</p><div className="meter"><i style={{width:Math.min(100,total/FREE*100)+'%'}}/></div></div>
     <button className="btn wide" onClick={()=>setCheckout(true)}>Checkout · {whole(total)}</button></>}</>}
   </div>}
   {count>0&&!sheet&&<button className="dockbar" onClick={()=>{setCheckout(false);setSheet(true)}}><span><ShoppingBag size={17}/> Bag · {count} {count===1?'item':'items'}</span><b>{whole(total)}</b></button>}
   {toast&&<div className="toast" role="status"><Check size={15}/>{toast}</div>}
  </div></>
 return <Browser theme="trail" overlay={overlay}>{jump=><>
  <div className="announce"><Truck size={13}/>Free shipping over {whole(FREE)} · 30-day returns</div>
  <div className="nav"><b className="logo">Trailhead Supply</b><span className="links"><button onClick={()=>jump('shop')}>Shop</button><button onClick={()=>jump('why')}>Why Trailhead Supply</button><button onClick={()=>jump('news')}>Journal</button></span><button className="btn sm" aria-label="Open bag" onClick={()=>{setCheckout(false);setSheet(true)}}><ShoppingBag size={15}/>{count>0?<em>{count}</em>:'Bag'}</button></div>
  <div className="hero"><Photo n={2} wide={2.1} narrow={1.1} label="Orange tent glowing at sunrise in an alpine meadow">
   <div className="copy"><span className="eyebrow">Spring collection</span><h1>Gear for the long way round.</h1><p>Lightweight, repairable equipment built for the miles between trailheads.</p><button className="btn" onClick={()=>jump('shop')}>Shop the collection</button></div>
  </Photo></div>
  <section className="sec" data-s="shop">
   <div className="shop-head"><h2>Shop gear <small>{list.length} {list.length===1?'item':'items'}</small></h2>
    <div className="tools"><label className="search"><Search size={15}/><input placeholder="Search gear…" aria-label="Search gear" value={q} onChange={e=>setQ(e.target.value)}/></label>
     <select aria-label="Sort products" value={sort} onChange={e=>setSort(e.target.value)}><option value="featured">Featured</option><option value="low">Price: low to high</option><option value="high">Price: high to low</option><option value="rated">Top rated</option></select></div></div>
   <div className="chips">{['All','Shelter','Packs','Layers','Kitchen'].map(c=><button key={c} className="chip" aria-pressed={cat===c} onClick={()=>setCat(c)}>{c}</button>)}</div>
   {list.length===0?<p className="empty">No gear matches “{q}”. <button className="link" onClick={()=>{setQ('');setCat('All')}}>Clear filters</button></p>
   :<div className="grid">{list.map(g=><div className="card" key={g.id}>
    <button className="art" style={tile(g.colors[0])} onClick={()=>open(g)} aria-label={'Quick view '+g.name}><g.Icon size={56} strokeWidth={1.5}/>{g.tag&&<span className="badge">{g.tag}</span>}</button>
    <button className="heart" aria-label={wish.includes(g.id)?'Remove from wishlist':'Add to wishlist'} aria-pressed={wish.includes(g.id)} onClick={()=>setWish(w=>w.includes(g.id)?w.filter(x=>x!==g.id):[...w,g.id])}><Heart size={16} fill={wish.includes(g.id)?'currentColor':'none'}/></button>
    <div className="meta"><h3>{g.name}</h3><p className="rate"><Star size={12} fill="currentColor"/>{g.rating}<small>({g.reviews})</small></p><div className="pfoot"><b>{whole(g.price)}</b><span className="dots">{g.colors.map(c=><i key={c} style={{background:c}}/>)}</span></div></div>
   </div>)}</div>}
  </section>
  <section className="sec why" data-s="why"><h2>Built to last</h2><div className="trio">
   {[[RotateCcw,'Lifetime repairs','Rip it? We’ll stitch it. Send gear back for a free repair.'],[Leaf,'Made responsibly','Recycled fabrics and PFC-free waterproofing across the range.'],[MapPin,'Field tested','Every product is tested on real trails before it ships.']].map(([I,t,d])=>{const Ic=I as typeof Tent;return <div key={t as string}><Ic size={22}/><h3>{t as string}</h3><p>{d as string}</p></div>})}
  </div></section>
  <section className="sec split" data-s="news">
   <Photo n={3} wide={1.5} narrow={1.8} label="Hiking boots, rain jacket, map and compass on a wooden table"/>
   <div><span className="eyebrow">The Trailhead Supply journal</span><h2>Trail notes, in your inbox.</h2><p>Packing lists, route ideas, and the occasional discount. One email a month.</p>
    {sub==='ok'?<p className="ok"><Check size={16}/>You’re in! Check your inbox.</p>:
    <form onSubmit={(e:FormEvent)=>{e.preventDefault();setSub(validEmail(email)?'ok':'bad')}} noValidate><input type="email" aria-label="Email address" placeholder="you@trailmail.com" value={email} onChange={e=>{setEmail(e.target.value);setSub('idle')}} aria-invalid={sub==='bad'}/><button className="btn">Subscribe</button></form>}
    {sub==='bad'&&<p className="err" role="alert">Please enter a valid email address.</p>}</div>
  </section>
  <div className="foot2"><b className="logo">Trailhead Supply</b><span>Concept website · designed &amp; built by Ash</span></div>
  <div style={{height:count>0?64:0}}/>
 </>}</Browser>
}

/* ======================================================== PLOTLINE */
const tiers=[
 {n:'Hobby',p:0,d:'For side projects and curious minds.',f:['3 plans per month','Basic templates','Community support']},
 {n:'Maker',p:12,d:'For solo builders who ship often.',f:['Unlimited plans','Export to Markdown','Task estimates','Priority support'],hot:true},
 {n:'Studio',p:32,d:'For small teams building together.',f:['Everything in Maker','5 team seats','Shared workspaces','Custom templates']}
]
const faqs=[
 ['Do I need to know how to code?','Not at all. Plotline turns plain-language ideas into a clear plan you can hand to a developer, or to an AI pair-programmer.'],
 ['Can I export my plans?','Yes. Export any plan as Markdown or copy tasks into your favorite project tracker.'],
 ['Is there a free plan?','The Hobby plan is free forever, with three plans a month and no credit card required.'],
 ['When does the beta open?','We’re inviting waitlist members in small batches. Join now to get early access.']
]
export function Plotline(){
 const [tab,setTab]=useState(0),[yearly,setYearly]=useState(true),[open,setOpen]=useState(0),[done,setDone]=useState([true,true,false,false,false])
 const [email,setEmail]=useState(''),[state,setState]=useState<'idle'|'bad'|'ok'>('idle'),[spot,setSpot]=useState(0)
 const tasks=['Sketch the landing page','Set up the project','Build the hero section','Add the waitlist form','Deploy to production']
 const pct=Math.round(done.filter(Boolean).length/tasks.length*100)
 function join(e:FormEvent){e.preventDefault();if(!validEmail(email)){setState('bad');return}setSpot(1000+(email.length*137)%900);setState('ok')}
 const form=(id:string)=>state==='ok'?<p className="ok"><Check size={16}/>You’re <b>#{spot}</b> on the list. We’ll be in touch!</p>:<>
  <form onSubmit={join} noValidate><input type="email" aria-label={'Email address '+id} placeholder="you@email.com" value={email} onChange={e=>{setEmail(e.target.value);setState('idle')}} aria-invalid={state==='bad'}/><button className="btn">Join the waitlist</button></form>
  {state==='bad'&&<p className="err" role="alert">Please enter a valid email address.</p>}</>
 return <Browser theme="saas">{jump=><>
  <div className="nav"><b className="logo"><span className="gem"/>Plotline</b><span className="links"><button onClick={()=>jump('features')}>Features</button><button onClick={()=>jump('pricing')}>Pricing</button><button onClick={()=>jump('faq')}>FAQ</button></span><button className="btn sm" onClick={()=>jump('top')}>Get early access</button></div>
  <div className="hero" data-s="top">
   <span className="pill"><Sparkles size={13}/>Public beta coming soon</span>
   <h1>Turn rough ideas into <em>build plans.</em></h1>
   <p>Describe what you want to make. Plotline breaks it into clear steps, estimates the effort, and helps you ship.</p>
   <div className="signup">{form('hero')}</div>
   <small className="note">Free to join · No credit card required</small>
  </div>
  <section className="sec" data-s="features">
   <div className="app" aria-label="Plotline app preview">
    <div className="app-tabs" role="tablist">{['Brief','Plan','Ship'].map((t,i)=><button key={t} role="tab" aria-selected={tab===i} onClick={()=>setTab(i)}>{t}</button>)}</div>
    <div className="app-body">
     {tab===0&&<><label>Your idea</label><div className="prompt">A tiny site where friends can share their favorite playlists and vote on the best one.</div><div className="chips">{['Web app','Social','Weekend project'].map(c=><span key={c}>{c}</span>)}</div><button className="btn sm" onClick={()=>setTab(1)}><Sparkles size={14}/>Generate plan</button></>}
     {tab===1&&<><div className="prow"><label>Build plan</label><b>{pct}% done</b></div><div className="meter"><i style={{width:pct+'%'}}/></div>
      {tasks.map((t,i)=><button key={t} className="ptask" aria-pressed={done[i]} onClick={()=>setDone(d=>d.map((v,j)=>j===i?!v:v))}><span>{done[i]&&<Check size={12}/>}</span>{t}<small>{[1,1,3,2,1][i]}h</small></button>)}</>}
     {tab===2&&<><label>Ready to launch</label>{['Build passes','Accessibility checked','Domain connected'].map(s=><div key={s} className="step"><Check size={14}/>{s}</div>)}<button className="btn sm" onClick={()=>jump('pricing')}><Rocket size={14}/>See plans</button></>}
    </div>
   </div>
   <div className="trio">{[[Sparkles,'Describe it','Write your idea in plain language. No jargon needed.'],[ListChecks,'Get a plan','Receive clear tasks with realistic time estimates.'],[Rocket,'Ship it','Track progress and launch with a built-in checklist.']].map(([I,t,d])=>{const Ic=I as typeof Tent;return <div key={t as string}><Ic size={22}/><h3>{t as string}</h3><p>{d as string}</p></div>})}</div>
  </section>
  <section className="sec" data-s="pricing"><h2>Simple pricing</h2>
   <div className="toggle" role="group" aria-label="Billing period"><button aria-pressed={!yearly} onClick={()=>setYearly(false)}>Monthly</button><button aria-pressed={yearly} onClick={()=>setYearly(true)}>Yearly <em>−20%</em></button></div>
   <div className="tiers">{tiers.map(t=><div key={t.n} className={'tier'+(t.hot?' hot':'')}>
    {t.hot&&<span className="badge">Most popular</span>}
    <h3>{t.n}</h3><p className="price"><b>${yearly?Math.round(t.p*.8):t.p}</b>/mo</p><small>{t.p===0?'Free forever':yearly?'Billed yearly':'Billed monthly'}</small><p>{t.d}</p>
    <ul>{t.f.map(f=><li key={f}><Check size={14}/>{f}</li>)}</ul>
    <button className={'btn'+(t.hot?'':' ghost')} onClick={()=>jump('top')}>{t.p===0?'Start free':'Join the waitlist'}</button>
   </div>)}</div>
  </section>
  <section className="sec faq" data-s="faq"><h2>Questions</h2>{faqs.map(([q,a],i)=><div key={q} className="qa"><button aria-expanded={open===i} onClick={()=>setOpen(open===i?-1:i)}>{q}<ChevronDown size={18}/></button>{open===i&&<p>{a}</p>}</div>)}</section>
  <section className="sec cta-band"><h2>Your next idea deserves a plan.</h2>{form('footer')}</section>
  <div className="foot2"><b className="logo"><span className="gem"/>Plotline</b><span>Concept website · designed &amp; built by Ash</span></div>
 </>}</Browser>
}
