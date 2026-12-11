"use strict";
/* Network > Network builder (first draft): place zone points on a block plan; each point grows a Voronoi cell and every
   shared edge becomes a façade face chosen from the Phase 1 surface tests. Each pair of zones also needs a distance,
   worked out from the zones' dB ranges, the face between them and spreading with distance. "Safest layout" moves the
   points so as many pairs as possible get their distance and Zone 2 stays enclosed.
   Face numbers: Phase 1 analysis of tests #20-#82 (10-11 Dec 2026), far receiver vs the bare corridor, clean runs only.
   Anything marked * is a draft choice to check, not a test result. Points and rules are kept in this browser. */
(()=>{
const view=makeView([4.9,3.7,5.8],[0,0,0]);   /* no 3D on this page */
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

/* ---------------------------------------------------------------- zones (zone descriptions) */
const ZONES=[
  {id:1,name:'Biophilic core',short:'Core',db:[40,65],plus:false,col:'#6CFFAE'},
  {id:2,name:'Quiet residential',short:'Quiet',db:[30,45],plus:false,col:'#43B8FF'},
  {id:3,name:'Collective & cultural',short:'Collective',db:[45,55],plus:false,col:'#FFD45E'},
  {id:4,name:'District civic & commons',short:'Civic',db:[55,65],plus:true,col:'#FF9A4D'},
  {id:5,name:'Fabrication & repair',short:'Fabrication',db:[65,75],plus:false,col:'#FF4F8B'},
  {id:6,name:'Industrial & infrastructure',short:'Industrial',db:[75,90],plus:true,col:'#9A72FF'}];
const Z=id=>ZONES[id-1],mid=z=>(z.db[0]+z.db[1])/2;
const LOW=new Set([5,6]);
/* which Phase 1 sound group stands in for each zone as a source* (high: birds, leaves, shore · mid: traffic, kids, lake · low: train, machinery, data center, talking) */
const GROUP={1:'high',2:'mid',3:'mid',4:'mid',5:'low',6:'low'};
const T1=5,T2=15;   /* dB gaps between zone middles that switch the face* */

/* ---------------------------------------------------------------- faces (Phase 1, measured or likely only) */
const FACES={
  'straight-plastic':{label:'Straight · plastic',shape:'straight',mat:'plastic',verb:'CARRY',conf:'likely',ev:'High sounds at the far end +2.3 dB vs bare (1 run).',far:{high:2.30,mid:1.89,low:2.41}},
  'straight-foam':{label:'Straight · foam',shape:'straight',mat:'foam',verb:'CARRY',conf:'likely',ev:'High sounds hold level from middle to far, 0.0 dB (3 runs).',far:{high:1.64,mid:2.26,low:2.29}},
  'zigzag-plastic':{label:'Zigzag 90° · plastic',shape:'zigzag',mat:'plastic',verb:'FADE',conf:'measured',ev:'High sounds fade −1.4 dB from middle to far vs bare (3/3 runs).',far:{high:-0.38,mid:2.05,low:2.50}},
  'zigzag-foam':{label:'Zigzag 90° · foam',shape:'zigzag',mat:'foam',verb:'FADE + TRIM',conf:'measured',ev:'High sounds fade −2.1 dB toward far (3/3), ending −1.9 dB under bare. Foam cuts 4000 Hz −4.4 dB vs plastic.',far:{high:-1.91,mid:2.18,low:2.30}},
  'curved-plastic':{label:'Curved · plastic',shape:'curved',mat:'plastic',verb:'PROJECT / FOCUS',conf:'measured',far:{high:0.51,mid:2.65,low:2.84},
    bulge:{verb:'PROJECT',conf:'measured',ev:'+2.3 dB beside it, then −1.8 dB fade (2/2 runs).'},hollow:{verb:'FOCUS',conf:'none',ev:'Concave plastic has no clean runs (they were left out).'}},
  'curved-foam':{label:'Curved · foam',shape:'curved',mat:'foam',verb:'PROJECT / FOCUS',conf:'measured',far:{high:1.52,mid:2.00,low:2.57},
    bulge:{verb:'PROJECT',conf:'measured',ev:'+1.4 dB beside it, then −0.9 dB fade (3/3 runs).'},hollow:{verb:'FOCUS',conf:'likely',ev:'Builds +1.3 dB toward the far end (3/3 runs).'}}};
/* curved faces: the louder of the convex and concave side is used for distances* */
const LOW_NOTE='Zone 5 or 6 on this edge: mostly low sound. Every wall made low sounds +1.2 to +3.0 dB louder at the far end (18/18 runs), and no face changed that.';
const FOAM='#35D8D0',INK='#F2F1EC',WARN='#FFD45E',BAD='#FF3B30';

/* ---------------------------------------------------------------- rules */
const pk=(a,b)=>a<=b?`${a}-${b}`:`${b}-${a}`;
function draftRules(){const r={};
  for(const a of ZONES)for(const b of ZONES){if(a.id>b.id)continue;const g=Math.abs(mid(a)-mid(b));
    r[pk(a.id,b.id)]={face:g<T1?'straight-plastic':g<T2?'zigzag-plastic':'zigzag-foam',into:a.id,star:false,why:'from the dB gap'}}
  r['1-2']={face:'zigzag-plastic',into:1,star:true,why:'Zone 2 is shielded by Zone 3; a softer fade keeps some good sound'};
  r['b-1']={face:'curved-plastic',into:'out',star:true,why:'opens outward to the streets'};
  r['b-2']={face:'zigzag-foam',into:'out',star:true,why:'sensitive zone at the site edge'};
  r['b-3']={face:'curved-plastic',into:'out',star:true,why:'projects good sounds outward at the edge'};
  for(const z of[4,5,6])r['b-'+z]={face:z===4?'straight-plastic':'zigzag-foam',into:'out',star:true,why:'street level not known'};
  return r}

/* ---------------------------------------------------------------- site: stand-in Cerdà block, metres* */
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const S=113.3,C=20/Math.SQRT2,DIAG=Math.hypot(S,S);
const SITE=[[C,0],[S-C,0],[S,C],[S,S-C],[S-C,S],[C,S],[0,S-C],[0,C]];
const inside=(p,m=0)=>{for(let i=0;i<SITE.length;i++){const a=SITE[i],b=SITE[(i+1)%SITE.length];if(((b[0]-a[0])*(p[1]-a[1])-(b[1]-a[1])*(p[0]-a[0]))/dist(a,b)<m-1e-9)return false}return true};
const MARGIN=4;   /* the layout keeps points this far inside the block so cells don't collapse on the edge */
function clip(subject){let out=subject;
  for(let i=0;i<SITE.length&&out.length;i++){const A=SITE[i],B=SITE[(i+1)%SITE.length],inp=out;out=[];
    const side=p=>(B[0]-A[0])*(p[1]-A[1])-(B[1]-A[1])*(p[0]-A[0]);
    const cross=(P,Q)=>{const sp=side(P),sq=side(Q),t=sp/(sp-sq);return[P[0]+(Q[0]-P[0])*t,P[1]+(Q[1]-P[1])*t]};
    for(let k=0;k<inp.length;k++){const P=inp[k],Q=inp[(k+1)%inp.length],ip=side(P)>=0,iq=side(Q)>=0;
      if(ip){out.push(P);if(!iq)out.push(cross(P,Q))}else if(iq)out.push(cross(P,Q))}}
  return out}
const area=p=>Math.abs(p.reduce((s,a,i)=>{const b=p[(i+1)%p.length];return s+a[0]*b[1]-b[0]*a[1]},0))/2;

/* ---------------------------------------------------------------- state */
const KEY='sound-syntax-network-v1';
const st={points:[],rules:draftRules(),zone:1,r0:1,spread:6,counts:null,example:false};
try{const s=JSON.parse(localStorage.getItem(KEY)||'null');if(s&&Array.isArray(s.points)){st.points=s.points;st.rules=Object.assign(draftRules(),s.rules||{});if(s.r0)st.r0=s.r0;if(s.spread)st.spread=s.spread;if(s.counts)st.counts=s.counts}}catch(e){}
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify({points:st.points,rules:st.rules,r0:st.r0,spread:st.spread,counts:st.counts}))}catch(e){}};

/* ---------------------------------------------------------------- distance each pair of zones needs*
   source = the louder zone's top level, target = the quieter zone's top level (worst case). The level falls by
   `spread` dB per doubling of distance from r0 (point source in the open), and the face between them adds its
   Phase 1 change vs the bare corridor for the source's sound group (walls usually make it louder). */
function need(a,b){const A=Z(a),B=Z(b);let s=A,r=B;if(B.db[1]>A.db[1]){s=B;r=A}
  const drop=s.db[1]-r.db[1];if(drop<=0)return{m:0,drop:0,face:0,src:s.id,rcv:r.id};
  const f=FACES[st.rules[pk(a,b)].face],face=f.far[GROUP[s.id]];
  return{m:st.r0*Math.pow(2,(drop+face)/st.spread),drop,face,src:s.id,rcv:r.id}}

/* ---------------------------------------------------------------- example */
function examplePoints(){const pts=[],add=(x,y,z)=>{const p=[x,y];if(inside(p)&&!pts.some(q=>dist([q.x,q.y],p)<4))pts.push({x,y,zone:z})};
  const hood=(cx,cy)=>{add(cx,cy,1);for(let k=0;k<4;k++){const a=k*Math.PI/2+Math.PI/4;add(cx+11*Math.cos(a),cy+11*Math.sin(a),2)}
    for(let k=0;k<7;k++){const a=k*2*Math.PI/7;add(cx+24*Math.cos(a),cy+24*Math.sin(a),3)}};
  hood(34,38);hood(80,78);add(84,26,4);add(28,88,4);add(104,48,5);add(52,106,5);add(8,62,6);add(100,100,6);
  return pts.map(p=>({x:+p.x.toFixed(2),y:+p.y.toFixed(2),zone:p.zone}))}
if(!st.points.length){st.points=examplePoints();st.example=true}
const countsNow=()=>ZONES.map(z=>st.points.filter(p=>p.zone===z.id).length);
if(!st.counts)st.counts=countsNow();

/* ---------------------------------------------------------------- geometry */
let G={cells:[],edges:[]};
/* clipped Voronoi cells and their edges for points [{x,y,zone}] */
function geom(P){const cells=[],edges=[];if(!P.length)return{cells,edges};
  const sites=P.map(p=>[p.x,p.y]);let polys;
  if(P.length===1)polys=[SITE.slice()];
  else{const v=d3.Delaunay.from(sites).voronoi([-1,-1,S+1,S+1]);polys=sites.map((_,i)=>{const c=v.cellPolygon(i);return c?clip(c.slice(0,-1)):[]})}
  polys.forEach((poly,i)=>cells.push({i,zone:P[i].zone,poly,area:poly.length>2?area(poly):0}));
  const seen=new Set();
  polys.forEach((poly,i)=>{for(let k=0;k<poly.length;k++){const a=poly[k],b=poly[(k+1)%poly.length],len=dist(a,b);if(len<1e-3)continue;
    const m=[(a[0]+b[0])/2,(a[1]+b[1])/2],di=dist(m,sites[i]);let j=-1,best=Infinity;
    sites.forEach((s,n)=>{if(n===i)return;const d=Math.abs(dist(m,s)-di);if(d<best){best=d;j=n}});
    if(j>=0&&best<1e-4){const key=i<j?i+':'+j:j+':'+i;if(seen.has(key))continue;seen.add(key);edges.push({a,b,i,j,len,boundary:false})}
    else edges.push({a,b,i,j:-1,len,boundary:true})}});
  for(const e of edges){e.zi=P[e.i].zone;e.zj=e.boundary?null:P[e.j].zone}
  return{cells,edges}}
function build(){G=geom(st.points);
  for(const e of G.edges){e.key=e.boundary?'b-'+e.zi:pk(e.zi,e.zj);e.rule=st.rules[e.key];e.face=FACES[e.rule.face];e.low=LOW.has(e.zi)||(e.zj!=null&&LOW.has(e.zj))}}
/* edges where a Zone 2 cell meets anything but Zones 1-3, or the block edge */
const badZ2=e=>(e.zi===2&&(e.boundary||![1,2,3].includes(e.zj)))||(e.zj===2&&![1,2,3].includes(e.zi));
function exposed(i){return G.edges.filter(e=>(e.i===i||e.j===i)&&(e.boundary||![1,2,3].includes(e.i===i?e.zj:e.zi)))}
/* every pair of points from different zones that is closer than it needs to be */
function pairs(){const P=st.points,out=[];
  for(let i=0;i<P.length;i++)for(let j=i+1;j<P.length;j++){if(P[i].zone===P[j].zone)continue;const n=need(P[i].zone,P[j].zone);if(!n.m)continue;
    const d=dist([P[i].x,P[i].y],[P[j].x,P[j].y]);out.push({i,j,d,n,ok:d>=n.m})}
  return out}

/* ---------------------------------------------------------------- safest layout: simulated annealing */
function cost(P){let c=0;const n=P.length;
  for(let i=0;i<n;i++)for(let j=i+1;j<n;j++){const d=Math.hypot(P[i][0]-P[j][0],P[i][1]-P[j][1]);
    if(P[i][2]!==P[j][2]){const q=NEED[P[i][2]][P[j][2]];if(q>0){const v=Math.max(0,Math.min(q,DIAG)-d)/Math.min(q,DIAG);c+=v*v*(q>DIAG?1:10)}}   /* pairs that can't fit anyway count less */
    c+=0.4/(1+d*d/36)}   /* keep points from bunching so cells stay usable */
  if(P.some(p=>p[2]===2))for(const e of geom(P.map(p=>({x:p[0],y:p[1],zone:p[2]}))).edges)if(badZ2(e))c+=30;   /* Zone 2 enclosed by Zones 1-3 comes first */
  return c}
let NEED=null;
const needTable=()=>{NEED={};for(const a of ZONES){NEED[a.id]={};for(const b of ZONES)NEED[a.id][b.id]=a.id===b.id?0:need(a.id,b.id).m}};
/* start like the zone text: each Zone 1 core with Zone 2 around it and Zone 3 around that; the rest anywhere */
function seed(zones){const n=k=>zones.filter(z=>z===k).length,cores=n(1),out=[];
  const centres=[];for(let k=0;k<cores;k++)centres.push(randomIn());
  centres.forEach(c=>out.push([...c,1]));
  const ring=(z,r)=>{const m=n(z);for(let k=0;k<m;k++){const c=centres.length?centres[k%centres.length]:randomIn(),per=Math.ceil(m/Math.max(1,centres.length)),a=2*Math.PI*Math.floor(k/Math.max(1,centres.length))/per+Math.random()*.3;
    let p=[c[0]+r*Math.cos(a),c[1]+r*Math.sin(a)];if(!inside(p,MARGIN))p=randomIn();out.push([...p,z])}};
  ring(2,12);ring(3,26);for(const z of[4,5,6])for(let k=0;k<n(z);k++)out.push([...randomIn(),z]);
  return out}
function randomIn(){for(;;){const p=[Math.random()*S,Math.random()*S];if(inside(p,MARGIN))return p}}
function anneal(P,iters){let c=cost(P),best=P.map(p=>p.slice()),bc=c;
  for(let k=0;k<iters;k++){const T=1.2*Math.pow(0.003,k/iters),i=Math.floor(Math.random()*P.length),o=P[i].slice();
    if(Math.random()<.3){const j=Math.floor(Math.random()*P.length);if(P[j][2]===P[i][2])continue;   /* swap two zones */
      [P[i][2],P[j][2]]=[P[j][2],P[i][2]];const n=cost(P);
      if(n<=c||Math.random()<Math.exp((c-n)/Math.max(T,1e-4))){c=n;if(c<bc){bc=c;best=P.map(p=>p.slice())}}else[P[i][2],P[j][2]]=[P[j][2],P[i][2]];continue}
    const s=4+T*30;P[i][0]+= (Math.random()+Math.random()+Math.random()-1.5)*s;P[i][1]+=(Math.random()+Math.random()+Math.random()-1.5)*s;
    if(!inside(P[i],MARGIN)){P[i][0]=o[0];P[i][1]=o[1];continue}
    const n=cost(P);if(n<=c||Math.random()<Math.exp((c-n)/Math.max(T,1e-4))){c=n;if(c<bc){bc=c;best=P.map(p=>p.slice())}}else{P[i][0]=o[0];P[i][1]=o[1]}}
  return{P:best,c:bc}}
function layout(fresh){needTable();
  let zones=[];if(fresh)st.counts.forEach((n,k)=>{for(let q=0;q<n;q++)zones.push(k+1)});else zones=st.points.map(p=>p.zone);
  if(!zones.length)return'Set how many points of each zone to place.';
  let best=null;
  for(let r=0;r<(fresh?5:1);r++){const P=fresh?seed(zones):st.points.map(p=>[p.x,p.y,p.zone]);
    const res=anneal(P,fresh?2600:2200);if(!best||res.c<best.c)best=res}
  st.points=best.P.map(p=>({x:+p[0].toFixed(2),y:+p[1].toFixed(2),zone:p[2]}));st.example=false;
  return null}

/* ---------------------------------------------------------------- stage */
const style=document.createElement('style');
style.textContent=`#nwk{position:absolute;left:0;top:0;bottom:0;right:var(--panelw);padding:118px 24px 44px;z-index:1}
#nwk[hidden]{display:none}#nwk canvas{display:block;width:100%;height:100%;touch-action:none;cursor:crosshair}
#nwk .nw-tip{position:absolute;pointer-events:none;background:#08080a;border:1px solid #3a3a40;padding:7px 10px;font-size:12px;line-height:1.45;max-width:280px;color:#F2F1EC;z-index:3}
#nwk .nw-tip b{font:700 10px/1.4 var(--wide);letter-spacing:.16em;text-transform:uppercase;display:block;margin-bottom:2px}
.nw-z{display:grid;grid-template-columns:1fr 1fr;gap:4px 10px;margin-bottom:6px}
.nw-z button{display:flex;align-items:center;gap:8px;text-align:left;padding:6px 4px;font-size:11px;letter-spacing:.08em}
.nw-z button i{width:9px;height:9px;border-radius:50%;flex:none;box-shadow:0 0 8px currentColor}
.nw-z button small{margin-left:auto;color:#77767A;letter-spacing:0;font-size:10.5px}
.nw-cnt{display:grid;grid-template-columns:repeat(6,1fr);gap:6px;margin-bottom:8px}
.nw-cnt div{display:grid;justify-items:center;gap:2px;font-size:11px;color:var(--mute)}
.nw-cnt i{width:8px;height:8px;border-radius:50%}.nw-cnt b{font:700 15px var(--wide);color:#fff}
.nw-cnt button{padding:0 6px;font-size:14px;line-height:1.2}
.nw-sum{list-style:none;margin:0 0 10px;padding:0;font-size:13px}.nw-sum li{display:flex;justify-content:space-between;gap:10px;padding:5px 0;border-bottom:1px solid var(--line)}
.nw-sum b{font-variant-numeric:tabular-nums;color:#fff}.nw-sum .bad{color:${BAD}}.nw-sum .ok{color:#6CFFAE}.nw-sum .wn{color:${WARN}}
.nw-kv{display:grid;grid-template-columns:auto 1fr;gap:4px 12px;font-size:13px;margin:0 0 8px}.nw-kv dt{color:var(--mute)}.nw-kv dd{margin:0}
.nw-pill{display:inline-block;padding:0 7px;border:1px solid #3a3a40;font-size:10.5px;letter-spacing:.08em;text-transform:uppercase;margin-left:6px}
.nw-pill.measured{border-color:#6CFFAE;color:#6CFFAE}.nw-pill.likely{border-color:#43B8FF;color:#43B8FF}.nw-pill.none{border-color:${BAD};color:${BAD}}
.nw-need{width:100%;border-collapse:collapse;font-size:12px;font-variant-numeric:tabular-nums;margin-bottom:8px}
.nw-need th,.nw-need td{padding:4px 3px;text-align:right;border-bottom:1px solid #1a1a1e}.nw-need th{color:#8d8c92;font-weight:600}
.nw-need th:first-child{text-align:left}.nw-need td.far{color:${BAD}}.nw-need td.z{color:#4a4a4e}
.nw-need i{display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:4px}
.nw-rules{display:grid;gap:0;max-height:330px;overflow-y:auto;scrollbar-width:thin;scrollbar-color:#333 transparent}
.nw-r{display:grid;grid-template-columns:62px minmax(0,1fr);gap:2px 8px;align-items:center;padding:6px 0;border-bottom:1px solid #1a1a1e;font-size:12px}
.nw-r select{width:100%;background:#000;color:#fff;border:1px solid #3a3a3f;padding:4px;font:inherit;font-size:12px;min-width:0}
.nw-r .pr{display:flex;align-items:center;gap:3px;font-variant-numeric:tabular-nums}.nw-r .pr i{width:8px;height:8px;border-radius:50%}
.nw-r small{grid-column:2;color:#77767A;font-size:11px}
.nw-star{color:#FFD45E;font-weight:700}
.nw-seg{display:flex;gap:4px;align-items:center;margin-bottom:8px;font-size:12px;color:var(--mute)}
@media (max-width:860px){#nwk{right:0;padding:64px 8px 8px}body.pg-net .stage{height:min(100vw + 70px,80vh)}}`;
document.head.appendChild(style);
const host=document.createElement('div');host.id='nwk';host.hidden=true;
host.innerHTML='<canvas aria-label="Block plan with zone points, Voronoi cells and faces"></canvas><div class="nw-tip" hidden></div>';
stage.appendChild(host);
const cv=host.querySelector('canvas'),ctx=cv.getContext('2d'),tip=host.querySelector('.nw-tip');
let V={s:1,ox:0,oy:0,W:0,H:0},sel=null,hover=null,drag=null,ghost=null;
const toPx=p=>[V.ox+p[0]*V.s,V.oy+p[1]*V.s],toM=(x,y)=>[(x-V.ox)/V.s,(y-V.oy)/V.s];
function fit(){const W=cv.clientWidth,H=cv.clientHeight;if(!W||!H)return;const dpr=devicePixelRatio||1;cv.width=W*dpr;cv.height=H*dpr;ctx.setTransform(dpr,0,0,dpr,0,0);
  const s=Math.min((W-16)/S,(H-34)/S);V={s,ox:(W-S*s)/2,oy:(H-22-S*s)/2,W,H};draw()}

function strokeFace(c,e,color,w,T=toPx){const[ax,ay]=T(e.a),[bx,by]=T(e.b),dx=bx-ax,dy=by-ay,L=Math.hypot(dx,dy);if(L<.5)return;
  const ux=dx/L,uy=dy/L,nx=-uy,ny=ux;c.strokeStyle=color;c.lineWidth=w;c.lineJoin='round';c.lineCap='round';c.beginPath();
  if(e.face.shape==='zigzag'){const n=Math.max(2,Math.round(L/7)),step=L/n,amp=step/2*.9;c.moveTo(ax,ay);
    for(let k=0;k<n;k++){const t=(k+.5)*step;c.lineTo(ax+ux*t+nx*amp,ay+uy*t+ny*amp);c.lineTo(ax+ux*(k+1)*step,ay+uy*(k+1)*step)}}
  else if(e.face.shape==='curved'){const mx=(ax+bx)/2,my=(ay+by)/2,si=e.i>=0?T([st.points[e.i].x,st.points[e.i].y]):[mx,my+1];
    let toward;if(e.boundary)toward=e.rule.into==='out'?-1:1;else{const cell=e.rule.into===e.zi?e.i:e.j;toward=cell===e.i?1:-1}
    const sideI=Math.sign((si[0]-mx)*nx+(si[1]-my)*ny)||1,k=Math.min(L*.09,9)*sideI*toward;c.moveTo(ax,ay);c.quadraticCurveTo(mx+nx*k*2,my+ny*k*2,bx,by)}
  else{c.moveTo(ax,ay);c.lineTo(bx,by)}
  c.stroke()}

function draw(){if(host.hidden)return;const{W,H}=V;ctx.clearRect(0,0,W,H);
  /* cells */
  for(const c of G.cells){if(c.poly.length<3)continue;ctx.beginPath();c.poly.forEach((p,k)=>{const[x,y]=toPx(p);k?ctx.lineTo(x,y):ctx.moveTo(x,y)});ctx.closePath();
    ctx.globalAlpha=sel&&sel.type==='point'&&sel.i===c.i?.3:.15;ctx.fillStyle=Z(c.zone).col;ctx.fill();ctx.globalAlpha=1}
  /* site */
  ctx.setLineDash([3,5]);ctx.strokeStyle='#5d5c62';ctx.lineWidth=1;ctx.beginPath();SITE.forEach((p,k)=>{const[x,y]=toPx(p);k?ctx.lineTo(x,y):ctx.moveTo(x,y)});ctx.closePath();ctx.stroke();ctx.setLineDash([]);
  /* keep-out rings while placing: where the chosen zone would sit too close to an existing point */
  if(ghost){for(const p of st.points){if(p.zone===st.zone)continue;const m=NEED[p.zone][st.zone];if(!m)continue;const[x,y]=toPx([p.x,p.y]);
      ctx.beginPath();ctx.arc(x,y,Math.min(m,DIAG*1.5)*V.s,0,Math.PI*2);ctx.fillStyle='rgba(255,59,48,.06)';ctx.fill();ctx.strokeStyle='rgba(255,59,48,.35)';ctx.lineWidth=1;ctx.stroke()}}
  /* selected point: its distance needs to every other zone */
  if(sel&&sel.type==='point'){const p=st.points[sel.i],[x,y]=toPx([p.x,p.y]);ctx.save();ctx.setLineDash([2,4]);
    for(const z of ZONES){if(z.id===p.zone)continue;const m=NEED[p.zone][z.id];if(!m||m>DIAG*1.5)continue;ctx.beginPath();ctx.arc(x,y,m*V.s,0,Math.PI*2);ctx.strokeStyle=z.col;ctx.globalAlpha=.55;ctx.lineWidth=1;ctx.stroke()}
    ctx.restore()}
  /* faces */
  for(const e of G.edges){const on=(hover&&hover.type==='edge'&&hover.e===e)||(sel&&sel.type==='edge'&&sel.e===e);
    if(on)strokeFace(ctx,e,'rgba(255,255,255,.28)',7);strokeFace(ctx,e,e.face.mat==='foam'?FOAM:INK,e.face.mat==='foam'?2:1.4)}
  for(const e of G.edges){if(!e.low||e.len*V.s<10)continue;const[mx,my]=toPx([(e.a[0]+e.b[0])/2,(e.a[1]+e.b[1])/2]);
    ctx.fillStyle=WARN;ctx.beginPath();ctx.moveTo(mx,my-3.5);ctx.lineTo(mx+3.5,my);ctx.lineTo(mx,my+3.5);ctx.lineTo(mx-3.5,my);ctx.closePath();ctx.fill()}
  /* pairs that are too close (for the selected point, or all when nothing is selected) */
  const pr=PR.filter(q=>!q.ok&&(!sel||sel.type!=='point'||q.i===sel.i||q.j===sel.i));
  ctx.save();ctx.setLineDash([4,4]);ctx.strokeStyle=BAD;ctx.lineWidth=1.2;ctx.globalAlpha=sel&&sel.type==='point'?.9:.28;
  for(const q of pr){const a=toPx([st.points[q.i].x,st.points[q.i].y]),b=toPx([st.points[q.j].x,st.points[q.j].y]);ctx.beginPath();ctx.moveTo(...a);ctx.lineTo(...b);ctx.stroke()}
  ctx.restore();
  if(sel&&sel.type==='point'){ctx.font="600 11px 'Space Grotesk',sans-serif";ctx.textAlign='center';ctx.textBaseline='middle';
    for(const q of pr){const a=toPx([st.points[q.i].x,st.points[q.i].y]),b=toPx([st.points[q.j].x,st.points[q.j].y]),t=`${Math.round(q.d)} / ${q.n.m>999?'999+':Math.round(q.n.m)} m`;
      const mx=(a[0]+b[0])/2,my=(a[1]+b[1])/2,w=ctx.measureText(t).width+8;ctx.fillStyle='#000';ctx.fillRect(mx-w/2,my-8,w,16);ctx.fillStyle=BAD;ctx.fillText(t,mx,my)}}
  /* points */
  st.points.forEach((p,i)=>{const[x,y]=toPx([p.x,p.y]),on=sel&&sel.type==='point'&&sel.i===i,col=Z(p.zone).col;
    ctx.save();ctx.shadowColor=col;ctx.shadowBlur=on?16:9;ctx.beginPath();ctx.arc(x,y,on?8:6.5,0,Math.PI*2);ctx.fillStyle=col;ctx.fill();ctx.restore();
    if(on){ctx.beginPath();ctx.arc(x,y,12,0,Math.PI*2);ctx.strokeStyle='#fff';ctx.lineWidth=1.2;ctx.stroke()}
    ctx.fillStyle='#000';ctx.font="700 8.5px Syncopate,'Space Grotesk',sans-serif";ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(String(p.zone),x+.5,y+.5)});
  /* ghost point under the cursor */
  if(ghost){const[x,y]=toPx(ghost),ok=!st.points.some(p=>p.zone!==st.zone&&dist([p.x,p.y],ghost)<NEED[p.zone][st.zone]);
    ctx.beginPath();ctx.arc(x,y,7,0,Math.PI*2);ctx.strokeStyle=ok?Z(st.zone).col:BAD;ctx.lineWidth=1.5;ctx.setLineDash([2,2]);ctx.stroke();ctx.setLineDash([])}
  /* scale bar */
  const sx=V.ox,sy=V.oy+S*V.s+14,L=20*V.s;ctx.strokeStyle='#F2F1EC';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(sx,sy);ctx.lineTo(sx+L,sy);ctx.moveTo(sx,sy-4);ctx.lineTo(sx,sy+4);ctx.moveTo(sx+L,sy-4);ctx.lineTo(sx+L,sy+4);ctx.stroke();
  ctx.fillStyle='#8d8c92';ctx.font="11px 'Space Grotesk',sans-serif";ctx.textAlign='left';ctx.textBaseline='middle';ctx.fillText('20 m · block 113.3 m*',sx+L+8,sy);
  if(st.example){ctx.textAlign='right';ctx.fillText('EXAMPLE NETWORK',V.ox+S*V.s,sy)}}

/* ---------------------------------------------------------------- hit testing and tooltips */
function hit(x,y){for(let i=st.points.length-1;i>=0;i--){const[px,py]=toPx([st.points[i].x,st.points[i].y]);if(Math.hypot(px-x,py-y)<=11)return{type:'point',i}}
  let best=null,bd=7;for(const e of G.edges){const[ax,ay]=toPx(e.a),[bx,by]=toPx(e.b),dx=bx-ax,dy=by-ay,L2=dx*dx+dy*dy,t=L2?clamp(((x-ax)*dx+(y-ay)*dy)/L2,0,1):0,d=Math.hypot(ax+dx*t-x,ay+dy*t-y);if(d<bd){bd=d;best={type:'edge',e}}}
  return best}
const zl=z=>z==null?'site edge':'Zone '+z;
const conf=c=>c==='none'?'no data':c;
function sides(e){const f=e.face;if(f.shape!=='curved')return[{side:'Both sides',verb:f.verb,conf:f.conf,ev:f.ev}];
  if(e.boundary){const o=e.rule.into==='out';return[{side:o?'Street side':`Zone ${e.zi} side`,...f.bulge},{side:o?`Zone ${e.zi} side`:'Street side',...f.hollow}]}
  const other=e.rule.into===e.zi?e.zj:e.zi;return[{side:`Zone ${e.rule.into} side`,...f.bulge},{side:`Zone ${other} side`,...f.hollow}]}
function showTip(ev,h){if(!h||h.type!=='edge'){tip.hidden=true;return}const e=h.e;
  tip.innerHTML=`<b>${zl(e.zi)} ↔ ${zl(e.zj)} · ${e.len.toFixed(1)} m</b>${esc(e.face.label)}${e.rule.star?' <span class="nw-star">*</span>':''}`+sides(e).map(l=>`<div>${esc(l.side)}: ${esc(l.verb)} (${conf(l.conf)})</div>`).join('')+(e.low?`<div style="color:${WARN}">◆ low sound not controlled by faces</div>`:'');
  const r=host.getBoundingClientRect();tip.hidden=false;let x=ev.clientX-r.left+14,y=ev.clientY-r.top+14;
  if(x+tip.offsetWidth>r.width)x=Math.max(4,ev.clientX-r.left-tip.offsetWidth-14);if(y+tip.offsetHeight>r.height)y=Math.max(4,ev.clientY-r.top-tip.offsetHeight-14);
  tip.style.left=x+'px';tip.style.top=y+'px'}

/* ---------------------------------------------------------------- panel */
let PR=[];
const dot=z=>`<i style="background:${Z(z).col};color:${Z(z).col}"></i>`;
function text(){
  hudL.innerHTML='<div class="layername">Network builder</div><div style="color:var(--mute)">First draft · zones, cells and faces from Phase 1</div>';hudR.innerHTML='';hudB.innerHTML='';
  panel.innerHTML=`<h2>Network builder</h2><p class="lead">Place zone points on the block. Each grows a cell, every shared edge becomes a tested face, and each pair of zones gets the distance it needs.</p>
  <h3>Place a point</h3><div class="nw-z" id="nw-zones"></div>
  <p>Click the plan to place. Red rings show where the chosen zone would be too close. Drag a point to move it, click it to inspect.</p>
  <h3>Safest layout</h3><div class="nw-cnt" id="nw-cnt"></div>
  <div class="row"><button id="nw-safe">Safest layout</button><button id="nw-improve">Improve current</button><button id="nw-ex">Example</button><button id="nw-clear">Clear</button></div>
  <p id="nw-msg" role="status"></p>
  <h3>Safety</h3><ul class="nw-sum" id="nw-sum"></ul>
  <h3>Selected</h3><div id="nw-insp"></div>
  <h3>Distance each pair needs (m)<span class="nw-star"> *</span></h3><div id="nw-need"></div>
  <h3>Edge rules</h3><p>From each zone's dB range (middle). Gap under ${T1} dB → straight plastic, under ${T2} dB → zigzag plastic, otherwise zigzag foam<span class="nw-star">*</span>.</p><div class="nw-rules" id="nw-rules"></div>
  <div class="row" style="margin-top:8px"><button id="nw-reset">Reset rules</button><button id="nw-copy">Copy network JSON</button></div>
  <h3>Faces</h3><p><span style="color:${INK}">White</span> = plastic, <span style="color:${FOAM}">cyan</span> = foam. Straight, zigzag or curved as drawn. <span style="color:${WARN}">◆</span> = edge next to Zone 5 or 6, mostly low sound, which no tested face controlled.</p>
  <p class="note"><span class="nw-star">*</span> Draft choices to check, not test results: the block outline (a 113.3 m Cerdà block with 20 m chamfers, not the real site), the dB thresholds, the site-edge faces, the 1–2 edge, which sound group stands for each zone, and the distance model. Face effects come from the 1:17 corridor tests, far receiver vs the bare corridor.</p>`;
  $('nw-safe').onclick=()=>run(true);$('nw-improve').onclick=()=>run(false);
  $('nw-ex').onclick=()=>{st.points=examplePoints();st.example=true;st.counts=countsNow();sel=null;commit();say('Example loaded.')};
  $('nw-clear').onclick=()=>{st.points=[];st.example=false;sel=null;commit();say('Cleared. Click the plan to place a point.')};
  $('nw-reset').onclick=()=>{st.rules=draftRules();commit();say('Rules reset to the draft.')};
  $('nw-copy').onclick=copyJson;
  renderZones();renderCounts();renderSum();renderInsp();renderNeed();renderRules()}
let sayT=0;const say=t=>{const m=$('nw-msg');if(m)m.textContent=t;clearTimeout(sayT);sayT=setTimeout(()=>{const m=$('nw-msg');if(m)m.textContent=''},5000)};
function run(fresh){const b=$(fresh?'nw-safe':'nw-improve');if(b){b.disabled=true;b.textContent='Working…'}
  setTimeout(()=>{const err=layout(fresh);sel=null;commit();if(b){b.disabled=false;b.textContent=fresh?'Safest layout':'Improve current'}
    if(err)say(err);else{const p=PR.length,ok=PR.filter(q=>q.ok).length;say(`${ok} of ${p} zone pairs now get their distance.`)}},30)}
function renderZones(){const box=$('nw-zones');if(!box)return;
  box.innerHTML=ZONES.map(z=>`<button data-z="${z.id}" aria-pressed="${st.zone===z.id}">${dot(z.id)}${z.id} ${esc(z.short)}<small>${z.db[0]}–${z.db[1]}${z.plus?'+':''}</small></button>`).join('');
  box.querySelectorAll('button').forEach(b=>b.onclick=()=>{st.zone=+b.dataset.z;renderZones();draw()})}
function renderCounts(){const box=$('nw-cnt');if(!box)return;
  box.innerHTML=ZONES.map((z,k)=>`<div>${dot(z.id).replace('<i','<i title="'+esc(z.name)+'"')}<b>${st.counts[k]}</b><span><button data-k="${k}" data-d="-1" aria-label="Fewer zone ${z.id}">−</button><button data-k="${k}" data-d="1" aria-label="More zone ${z.id}">+</button></span></div>`).join('');
  box.querySelectorAll('button').forEach(b=>b.onclick=()=>{const k=+b.dataset.k;st.counts[k]=clamp(st.counts[k]+ +b.dataset.d,0,20);save();renderCounts()})}
function renderSum(){const box=$('nw-sum');if(!box)return;
  const ok=PR.filter(q=>q.ok).length,worst=PR.filter(q=>!q.ok).sort((a,b)=>b.n.m-b.d-(a.n.m-a.d))[0];
  const cant=new Set(PR.filter(q=>q.n.m>DIAG).map(q=>pk(st.points[q.i].zone,st.points[q.j].zone)));
  const z2=st.points.map((p,i)=>i).filter(i=>st.points[i].zone===2),z2x=z2.filter(i=>exposed(i).length),low=G.edges.filter(e=>e.low).length;
  box.innerHTML=`<li><span>Zone pairs at their distance</span><b class="${ok===PR.length?'ok':'bad'}">${ok} / ${PR.length}</b></li>`+
    (worst?`<li><span>Worst: Zone ${st.points[worst.i].zone} ↔ ${st.points[worst.j].zone}</span><b class="bad">${Math.round(worst.d)} of ${worst.n.m>999?'999+':Math.round(worst.n.m)} m</b></li>`:'')+
    (cant.size?`<li><span>Can't fit in the block at all</span><b class="bad">${[...cant].map(k=>k.replace('-','↔')).join(', ')}</b></li>`:'')+
    (z2.length?`<li><span>Zone 2 cells enclosed by Zones 1–3</span><b class="${z2x.length?'wn':'ok'}">${z2.length-z2x.length} / ${z2.length}</b></li>`:'')+
    `<li><span>Edges next to Zone 5 or 6 ◆</span><b class="${low?'wn':''}">${low}</b></li>`}
function renderInsp(){const box=$('nw-insp');if(!box)return;
  if(!sel){box.innerHTML='<p>Nothing selected. Click a point or an edge on the plan.</p>';return}
  if(sel.type==='point'){const p=st.points[sel.i],z=Z(p.zone),c=G.cells[sel.i];
    const rows=ZONES.filter(o=>o.id!==p.zone&&NEED[p.zone][o.id]>0).map(o=>{const near=st.points.filter(q=>q.zone===o.id).map(q=>dist([q.x,q.y],[p.x,p.y]));const n=NEED[p.zone][o.id],d=near.length?Math.min(...near):null;
      return`<dt>${dot(o.id).replace('<i','<i style="display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:5px;background:'+o.col+'"')} Zone ${o.id}</dt><dd>needs ${n>999?'999+':Math.round(n)} m · ${d==null?'none placed':`nearest ${Math.round(d)} m ${d>=n?'<span style="color:#6CFFAE">✓</span>':'<span style="color:'+BAD+'">✗</span>'}`}</dd>`}).join('');
    box.innerHTML=`<dl class="nw-kv"><dt>Zone</dt><dd>${z.id} · ${esc(z.name)}</dd><dt>Target</dt><dd>${z.db[0]}–${z.db[1]}${z.plus?'+':''} dB</dd><dt>Cell</dt><dd>${c?Math.round(c.area):'—'} m² · at ${p.x.toFixed(1)}, ${p.y.toFixed(1)} m</dd>${rows}</dl>
      <div class="sel"><select id="nw-pz" aria-label="Change zone">${ZONES.map(o=>`<option value="${o.id}"${o.id===p.zone?' selected':''}>Zone ${o.id} · ${esc(o.name)}</option>`).join('')}</select><button id="nw-del">Delete</button></div>`+
      (p.zone===2?(()=>{const ex=exposed(sel.i);return`<p style="color:${ex.length?WARN:'var(--mute)'}">${ex.length?`Not enclosed: touches ${[...new Set(ex.map(e=>zl(e.i===sel.i?e.zj:e.zi)))].join(', ')}. Zone 2 should only meet Zones 1 and 3.`:'Enclosed: meets only Zones 1–3.'}</p>`})():'');
    $('nw-pz').onchange=e=>{p.zone=+e.target.value;st.example=false;commit()};
    $('nw-del').onclick=()=>{st.points.splice(sel.i,1);sel=null;st.example=false;commit()};return}
  const e=sel.e;box.innerHTML=`<dl class="nw-kv"><dt>Edge</dt><dd>${zl(e.zi)} ↔ ${zl(e.zj)} · ${e.len.toFixed(1)} m</dd><dt>Face</dt><dd>${esc(e.face.label)}${e.rule.star?' <span class="nw-star">*</span>':''}</dd><dt>Rule</dt><dd>${esc(e.rule.why)}</dd></dl>`+
    sides(e).map(l=>`<dl class="nw-kv"><dt>${esc(l.side)}</dt><dd><b>${esc(l.verb)}</b><span class="nw-pill ${l.conf}">${conf(l.conf)}</span><br><span style="color:var(--mute)">${esc(l.ev)}</span></dd></dl>`).join('')+
    (e.low?`<p style="color:${WARN}">◆ ${LOW_NOTE}</p>`:'')}
function renderNeed(){const box=$('nw-need');if(!box)return;
  box.innerHTML=`<table class="nw-need"><thead><tr><th></th>${ZONES.map(z=>`<th>${dot(z.id).replace('<i','<i style="background:'+z.col+'"')}${z.id}</th>`).join('')}</tr></thead><tbody>`+
    ZONES.map(a=>`<tr><th>${dot(a.id).replace('<i','<i style="background:'+a.col+'"')}${a.id}</th>${ZONES.map(b=>{const m=NEED[a.id][b.id];return a.id===b.id||!m?'<td class="z">·</td>':`<td class="${m>DIAG?'far':''}" title="${esc(tipNeed(a.id,b.id))}">${m>999?'999+':m<10?m.toFixed(1):Math.round(m)}</td>`}).join('')}</tr>`).join('')+'</tbody></table>'+
    `<p>Louder zone's top level minus the quieter zone's top level, plus the face's Phase 1 change for the louder zone's sounds; the level falls <b>${st.spread} dB</b> each time the distance from <b>${st.r0} m</b> doubles. Red: longer than the block's diagonal.</p>
    <div class="nw-seg">Spreading <button id="nw-sp6" aria-pressed="${st.spread===6}">6 dB · point</button><button id="nw-sp3" aria-pressed="${st.spread===3}">3 dB · line</button></div>
    <div class="ctl"><label for="nw-r0">Level measured at</label><output id="nw-r0-o">${st.r0} m</output><input type="range" id="nw-r0" min="1" max="10" step="1" value="${st.r0}"></div>`;
  $('nw-sp6').onclick=()=>{st.spread=6;commit()};$('nw-sp3').onclick=()=>{st.spread=3;commit()};
  const r=$('nw-r0');r.oninput=()=>{$('nw-r0-o').textContent=r.value+' m'};r.onchange=()=>{st.r0=+r.value;commit()}}
function tipNeed(a,b){const n=need(a,b);return`Zone ${n.src} top ${Z(n.src).db[1]} dB to Zone ${n.rcv} top ${Z(n.rcv).db[1]} dB = ${n.drop} dB drop; face ${n.face>0?'+':''}${n.face.toFixed(1)} dB (${GROUP[n.src]} sounds); ${st.r0} m × 2^(${(n.drop+n.face).toFixed(1)} / ${st.spread}) = ${n.m.toFixed(1)} m`}
function renderRules(){const box=$('nw-rules');if(!box)return;const keys=[];
  for(let a=1;a<=6;a++)for(let b=a;b<=6;b++)keys.push(pk(a,b));for(let a=1;a<=6;a++)keys.push('b-'+a);
  box.innerHTML=keys.map(k=>{const r=st.rules[k],[x,y]=k.startsWith('b-')?[+k.slice(2),null]:k.split('-').map(Number);const opts=[];
    for(const[fk,f]of Object.entries(FACES)){if(f.shape!=='curved')opts.push([fk+'|',f.label]);
      else if(y==null){opts.push([fk+'|out',f.label+', bulging out']);opts.push([fk+'|'+x,f.label+', bulging in'])}
      else if(x===y)opts.push([fk+'|'+x,f.label]);else{opts.push([fk+'|'+x,`${f.label}, into ${x}`]);opts.push([fk+'|'+y,`${f.label}, into ${y}`])}}
    const cur=r.face+'|'+(FACES[r.face].shape==='curved'?r.into:''),gap=y==null?null:Math.abs(mid(Z(x))-mid(Z(y)));
    return`<div class="nw-r"><span class="pr">${dot(x)}${x} ↔ ${y==null?'edge':dot(y)+y}</span><select data-k="${k}" aria-label="Face for ${zl(x)} and ${zl(y)}">${opts.map(([v,t])=>`<option value="${v}"${v===cur?' selected':''}>${esc(t)}</option>`).join('')}</select>
      <small>${gap!=null?`gap ${gap.toFixed(1)} dB · `:''}${r.star?'<span class="nw-star">* </span>':''}${esc(r.why)}${LOW.has(x)||LOW.has(y)?` · <span style="color:${WARN}">◆ low</span>`:''}</small></div>`}).join('');
  box.querySelectorAll('select').forEach(s=>s.onchange=()=>{const k=s.dataset.k,[face,into]=s.value.split('|'),x=k.startsWith('b-')?+k.slice(2):+k.split('-')[0];
    st.rules[k]={face,into:into==='out'?'out':into?+into:x,star:false,why:'set by you'};commit()})}
function copyJson(){const out={units:'m',site:SITE,distance_model:{source:'louder zone top level',target:'quieter zone top level',spread_db_per_doubling:st.spread,r0_m:st.r0},
    points:st.points.map((p,i)=>({id:i,x:p.x,y:p.y,zone:p.zone})),
    cells:G.cells.map(c=>({point:c.i,zone:c.zone,area_m2:+c.area.toFixed(1),polygon:c.poly.map(p=>p.map(v=>+v.toFixed(2)))})),
    edges:G.edges.map(e=>({a:e.a.map(v=>+v.toFixed(2)),b:e.b.map(v=>+v.toFixed(2)),cells:e.boundary?[e.i]:[e.i,e.j],zones:e.boundary?[e.zi,'edge']:[e.zi,e.zj],length_m:+e.len.toFixed(2),face:e.rule.face,bulges_into:e.face.shape==='curved'?e.rule.into:null,low_sound:e.low,draft_choice:!!e.rule.star})),
    pairs:PR.map(q=>({a:q.i,b:q.j,distance_m:+q.d.toFixed(1),needs_m:+q.n.m.toFixed(1),ok:q.ok}))};
  navigator.clipboard.writeText(JSON.stringify(out,null,1)).then(()=>say('Network copied as JSON.'),()=>say('Copy was blocked by this browser.'))}

function commit(){needTable();build();PR=pairs();
  if(sel&&sel.type==='edge'){const o=sel.e;sel=null;const m=G.edges.find(e=>e.i===o.i&&e.j===o.j);if(m)sel={type:'edge',e:m}}
  if(sel&&sel.type==='point'&&!st.points[sel.i])sel=null;
  save();draw();renderSum();renderInsp();renderNeed();renderRules();renderCounts()}

/* ---------------------------------------------------------------- pointer */
const pos=ev=>{const r=cv.getBoundingClientRect();return[ev.clientX-r.left,ev.clientY-r.top]};
cv.addEventListener('pointerdown',ev=>{const[x,y]=pos(ev),h=hit(x,y);cv.setPointerCapture(ev.pointerId);
  if(h&&h.type==='point'){drag={i:h.i,moved:false,x0:x,y0:y};sel=h;ghost=null;renderInsp();draw();return}
  if(h&&h.type==='edge'){sel=h;renderInsp();draw();showTip(ev,h);return}
  const m=toM(x,y);if(!inside(m)){sel=null;renderInsp();draw();return}
  if(st.points.some(p=>dist([p.x,p.y],m)<1))return;
  st.example=false;st.points.push({x:+m[0].toFixed(2),y:+m[1].toFixed(2),zone:st.zone});st.counts=countsNow();sel={type:'point',i:st.points.length-1};ghost=null;commit()});
cv.addEventListener('pointermove',ev=>{const[x,y]=pos(ev);
  if(drag){if(!drag.moved&&Math.hypot(x-drag.x0,y-drag.y0)<3)return;drag.moved=true;const m=toM(x,y);
    if(inside(m)){st.points[drag.i].x=+m[0].toFixed(2);st.points[drag.i].y=+m[1].toFixed(2);st.example=false;build();PR=pairs();draw();renderInsp()}return}
  const h=hit(x,y),m=toM(x,y);cv.style.cursor=h?(h.type==='point'?'grab':'pointer'):'crosshair';
  ghost=!h&&ev.pointerType==='mouse'&&inside(m)?m:null;hover=h;draw();showTip(ev,h)});
const end=()=>{if(drag){if(drag.moved)commit();drag=null}};
cv.addEventListener('pointerup',end);cv.addEventListener('pointercancel',end);
cv.addEventListener('pointerleave',()=>{hover=null;ghost=null;tip.hidden=true;draw()});
addEventListener('keydown',ev=>{if(host.hidden||!sel||sel.type!=='point'||/SELECT|INPUT|TEXTAREA/.test(document.activeElement.tagName))return;
  if(ev.key==='Delete'||ev.key==='Backspace'){ev.preventDefault();st.points.splice(sel.i,1);sel=null;commit()}});

needTable();build();PR=pairs();
new ResizeObserver(()=>{if(!host.hidden)fit()}).observe(host);
PAGES.network={view,drag:null,
  show(){host.hidden=false;document.body.classList.add('pg-net');text();fit()},
  hide(){host.hidden=true;tip.hidden=true;document.body.classList.remove('pg-net')},
  trackers(){return[]},
  tick(){}};
resize();
})();
