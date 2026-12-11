"use strict";
/* Network > Network builder (first draft): place zone points on a block plan; each point grows a Voronoi cell and every
   shared edge becomes a façade face chosen from the Phase 1 surface tests. Each pair of zones also needs a distance,
   worked out from the zones' dB ranges, the face between them and spreading with distance. "Safest layout" moves the
   points so as many pairs as possible get their distance and Zone 2 stays enclosed. Generate tries random zone mixes;
   starter layers are fixed mixes with a fixed random seed; saved layers and a step-by-step guide live in this browser.
   Face numbers: Phase 1 analysis of tests #20-#82 (10-11 Dec 2026), far receiver vs the bare corridor, clean runs only.
   Anything marked * is a draft choice to check, not a test result. Points and rules are kept in this browser. */
(()=>{
const view=makeView([4.9,3.7,5.8],[0,0,0]);   /* no 3D on this page */
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

/* ---------------------------------------------------------------- zones (zone descriptions) */
const ZONES=[
  {id:1,name:'Biophilic core',short:'Core',db:[40,65],plus:false,col:'#6CFFAE',kind:'Good sound',
    what:'Forest pockets, bird habitat walls, pollinator gardens, rain cascades and pools, children\'s playgrounds.',
    job:'Makes the good sounds (birds, leaves, water, play) and sends them out toward the streets. The centre of each neighbourhood.'},
  {id:2,name:'Quiet residential',short:'Quiet',db:[30,45],plus:false,col:'#43B8FF',kind:'Homes and calm',
    what:'Apartments (80 m², 2–3 people), a branch library, study pods, meditation halls, yoga studios, sensory refuges.',
    job:'The most sensitive zone. It sits right around the Core and must be wrapped by Core and Collective, never touching louder zones or the street.'},
  {id:3,name:'Collective & cultural',short:'Collective',db:[45,55],plus:false,col:'#FFD45E',kind:'Shared living',
    what:'Shared kitchens, dining halls, daycare and nurseries, playrooms, community classrooms, craft studios.',
    job:'The buffer ring. It wraps Quiet to block outside noise and, at the block edge, lets good sound out.'},
  {id:4,name:'District civic & commons',short:'Civic',db:[55,65],plus:true,col:'#FF9A4D',kind:'Active commons',
    what:'Sports courts, sewing co-ops, tailoring ateliers, fashion incubators, co-working, galleries, textile bazaar, upcycled market, terraces.',
    job:'The shared hub of a district, one for every 3–5 neighbourhoods. Lively and loud by day.'},
  {id:5,name:'Fabrication & utilities',short:'Fabrication',db:[65,75],plus:false,col:'#FF4F8B',kind:'Making and utilities',
    what:'Public makerspaces, the acoustic prototyping workshop, a live performance venue, high-noise civic utilities.',
    job:'Every network needs at least one. Loud, with a lot of low sound (machines, bass).'},
  {id:6,name:'Industrial & infrastructure',short:'Industrial',db:[75,90],plus:true,col:'#9A72FF',kind:'Heavy industry',
    what:'Rail hoist and textile intake, sorting and shredding, acoustic wall manufacturing, steel assembly, data center, MEP plant.',
    job:'The loudest zone and mostly deep rumble, which no wall in the tests could control. Keep it far from Quiet.'}];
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

/* ---------------------------------------------------------------- site: the real plot
   site_block from the Poblenou QGIS project (Pujades / Joan d'Àustria / Llull / Zamora, ETRS89 UTM 31N), centred on
   432398.06, 4582805.65 and turned 43.7° so the block sits square on screen (north is not up). Rails: Ramal de Glòries
   tracks from the project's OSM data, u:1 = underground. Metres. */
const SITE=[[0.07, 72.02], [0.0, 60.12], [0.05, 47.32], [0.07, 35.55], [0.01, 23.28], [0.03, 15.03], [4.59, 10.46], [14.14, 0.87], [19.95, 0.84], [32.89, 0.62], [42.15, 0.45], [56.04, 0.54], [61.4, 0.46], [69.38, 0.35], [79.02, 0.21], [88.15, 0.0], [88.16, 1.44], [97.26, 1.3], [100.38, 4.3], [110.09, 13.62], [110.37, 31.3], [110.48, 38.25], [110.75, 51.48], [111.04, 70.41], [111.4, 89.18], [99.59, 101.15], [97.26, 103.51], [76.14, 103.01], [49.61, 102.47], [32.35, 102.04], [14.0, 101.49], [10.76, 98.18], [0.06, 87.26], [0.07, 83.71]];
const RAILS=[{"u":1,"p":[[40.66,90.73],[31.4,130]]},{"u":1,"p":[[37.02,90.21],[27.79,130]]},{"u":1,"p":[[46.56,-25],[47.78,2.12]]},{"u":0,"p":[[47.78,2.12],[46.23,43.58],[40.66,90.73]]},{"u":1,"p":[[43.29,-25],[44.08,2.32]]},{"u":1,"p":[[51.48,2.42],[50.26,-25]]},{"u":0,"p":[[44.49,91.28],[50.33,43.95],[51.48,2.42]]},{"u":0,"p":[[44.08,2.32],[42.57,43.95],[37.02,90.21]]},{"u":1,"p":[[35.97,130],[44.49,91.28]]}];
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const SW=Math.max(...SITE.map(p=>p[0])),SH=Math.max(...SITE.map(p=>p[1])),DIAG=Math.hypot(SW,SH);
const near=(p,a,b)=>{const dx=b[0]-a[0],dy=b[1]-a[1],L2=dx*dx+dy*dy,t=L2?clamp(((p[0]-a[0])*dx+(p[1]-a[1])*dy)/L2,0,1):0;return[a[0]+dx*t,a[1]+dy*t]};
const edgeDist=p=>{let m=Infinity;for(let i=0;i<SITE.length;i++)m=Math.min(m,dist(p,near(p,SITE[i],SITE[(i+1)%SITE.length])));return m};
const inPoly=(p,P)=>{let c=false;for(let i=0,j=P.length-1;i<P.length;j=i++){const a=P[i],b=P[j];if((a[1]>p[1])!==(b[1]>p[1])&&p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0])c=!c}return c};
const inside=(p,m=0)=>inPoly(p,SITE)&&(m<=0||edgeDist(p)>=m);
const MARGIN=4;   /* the layout keeps points this far inside the plot so cells don't collapse on the edge */
/* the plot cut by one convex Voronoi cell */
function clip(cell){const sg=Math.sign(cell.reduce((s,a,i)=>{const b=cell[(i+1)%cell.length];return s+a[0]*b[1]-b[0]*a[1]},0))||1;let out=SITE.slice();
  for(let i=0;i<cell.length&&out.length;i++){const A=cell[i],B=cell[(i+1)%cell.length],inp=out;out=[];
    const side=p=>sg*((B[0]-A[0])*(p[1]-A[1])-(B[1]-A[1])*(p[0]-A[0]));
    const cross=(P,Q)=>{const sp=side(P),sq=side(Q),t=sp/(sp-sq);return[P[0]+(Q[0]-P[0])*t,P[1]+(Q[1]-P[1])*t]};
    for(let k=0;k<inp.length;k++){const P=inp[k],Q=inp[(k+1)%inp.length],ip=side(P)>=0,iq=side(Q)>=0;
      if(ip){out.push(P);if(!iq)out.push(cross(P,Q))}else if(iq)out.push(cross(P,Q))}}
  return out}
/* the railway as a sound source*: tracks at ground level only (underground ones are drawn, not counted) */
const GRADE=RAILS.filter(r=>!r.u).flatMap(r=>r.p.slice(1).map((b,k)=>[r.p[k],b]));
const railNear=p=>{let best=null,bd=Infinity;for(const[a,b]of GRADE){const q=near(p,a,b),d=dist(p,q);if(d<bd){bd=d;best=q}}return{d:bd,q:best}};
const RAILMAX=(()=>{let m=0;for(let x=0;x<=SW;x+=2)for(let y=0;y<=SH;y+=2)if(inside([x,y]))m=Math.max(m,railNear([x,y]).d);return m})();
const STOREY=5,CAP=172.5;   /* 5 m a storey (housing height from the brief); nothing taller than the Sagrada Família's 172.5 m */
const area=p=>Math.abs(p.reduce((s,a,i)=>{const b=p[(i+1)%p.length];return s+a[0]*b[1]-b[0]*a[1]},0))/2;

/* ---------------------------------------------------------------- state */
const KEY='sound-syntax-network-v2';
const st={points:[],rules:draftRules(),zone:1,r0:1,spread:6,counts:null,name:'',railDb:85,storeys:[12,10,8,6,4,3],cut:null,view:'plan'};
try{const s=JSON.parse(localStorage.getItem(KEY)||'null');if(s&&Array.isArray(s.points)){st.points=s.points;st.rules=Object.assign(draftRules(),s.rules||{});if(s.r0)st.r0=s.r0;if(s.spread)st.spread=s.spread;if(s.counts)st.counts=s.counts;st.name=s.name||'';for(const k of['railDb','storeys','cut','view'])if(s[k]!=null)st[k]=s[k]}}catch(e){}
if(!st.cut)st.cut={a:[-6,SH/2],b:[SW+6,SH/2]};
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify({points:st.points,rules:st.rules,r0:st.r0,spread:st.spread,counts:st.counts,name:st.name,railDb:st.railDb,storeys:st.storeys,cut:st.cut,view:st.view}))}catch(e){}};

/* ---------------------------------------------------------------- distance each pair of zones needs*
   source = the louder zone's top level, target = the quieter zone's top level (worst case). The level falls by
   `spread` dB per doubling of distance from r0 (point source in the open), and the face between them adds its
   Phase 1 change vs the bare corridor for the source's sound group (walls usually make it louder). */
/* the railway's level* minus the zone's top level, spread the same way; no wall counted between them */
function needRail(z){const drop=st.railDb-Z(z).db[1];return drop<=0?0:st.r0*Math.pow(2,drop/st.spread)}
function need(a,b){const A=Z(a),B=Z(b);let s=A,r=B;if(B.db[1]>A.db[1]){s=B;r=A}
  const drop=s.db[1]-r.db[1];if(drop<=0)return{m:0,drop:0,face:0,src:s.id,rcv:r.id};
  const f=FACES[st.rules[pk(a,b)].face],face=f.far[GROUP[s.id]];
  return{m:st.r0*Math.pow(2,(drop+face)/st.spread),drop,face,src:s.id,rcv:r.id}}

/* ---------------------------------------------------------------- example */
function examplePoints(){const pts=[],add=(x,y,z)=>{const p=[x,y];if(inside(p)&&!pts.some(q=>dist([q.x,q.y],p)<4))pts.push({x,y,zone:z})};
  const hood=(cx,cy)=>{add(cx,cy,1);for(let k=0;k<4;k++){const a=k*Math.PI/2+Math.PI/4;add(cx+11*Math.cos(a),cy+11*Math.sin(a),2)}
    for(let k=0;k<7;k++){const a=k*2*Math.PI/7;add(cx+24*Math.cos(a),cy+24*Math.sin(a),3)}};
  const k=[SW/113.3,SH/113.3],H=(x,y)=>hood(x*k[0],y*k[1]),A=(x,y,z)=>add(x*k[0],y*k[1],z);
  H(28,38);H(80,74);A(84,22,4);A(26,86,4);A(102,48,5);A(56,100,5);A(48,30,6);A(50,70,6);
  return pts.map(p=>({x:+p.x.toFixed(2),y:+p.y.toFixed(2),zone:p.zone}))}
if(!st.points.length){st.points=examplePoints();st.name='Example'}
const countsNow=()=>ZONES.map(z=>st.points.filter(p=>p.zone===z.id).length);
if(!st.counts)st.counts=countsNow();

/* ---------------------------------------------------------------- geometry */
let G={cells:[],edges:[]};
/* clipped Voronoi cells and their edges for points [{x,y,zone}] */
function geom(P){const cells=[],edges=[];if(!P.length)return{cells,edges};
  const sites=P.map(p=>[p.x,p.y]);let polys;
  if(P.length===1)polys=[SITE.slice()];
  else{const v=d3.Delaunay.from(sites).voronoi([-1,-1,SW+1,SH+1]);polys=sites.map((_,i)=>{const c=v.cellPolygon(i);return c?clip(c.slice(0,-1)):[]})}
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
    const d=dist([P[i].x,P[i].y],[P[j].x,P[j].y]);out.push({i,j,d,n,ok:d>=n.m,lim:DIAG})}
  if(GRADE.length)P.forEach((p,i)=>{const m=needRail(p.zone);if(!m)return;const r=railNear([p.x,p.y]);out.push({i,j:-1,rail:true,q:r.q,d:r.d,n:{m},ok:r.d>=m,lim:RAILMAX})});
  return out}

/* ---------------------------------------------------------------- safest layout: simulated annealing */
let rnd=Math.random;   /* swapped for a seeded generator so starter layers come out the same every time */
const seeded=s=>()=>{s|=0;s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
function cost(P){let c=0;const n=P.length;
  for(let i=0;i<n;i++)for(let j=i+1;j<n;j++){const d=Math.hypot(P[i][0]-P[j][0],P[i][1]-P[j][1]);
    if(P[i][2]!==P[j][2]){const q=NEED[P[i][2]][P[j][2]];if(q>0){const v=Math.max(0,Math.min(q,DIAG)-d)/Math.min(q,DIAG);c+=v*v*(q>DIAG?1:10)}}   /* pairs that can't fit anyway count less */
    c+=0.4/(1+d*d/36)}   /* keep points from bunching so cells stay usable */
  if(GRADE.length)for(const p of P){const q=NEEDR[p[2]];if(q>0){const L=Math.min(q,RAILMAX),v=Math.max(0,L-railNear(p).d)/L;c+=v*v*(q>RAILMAX?1:10)}}
  if(P.some(p=>p[2]===2))for(const e of geom(P.map(p=>({x:p[0],y:p[1],zone:p[2]}))).edges)if(badZ2(e))c+=30;   /* Zone 2 enclosed by Zones 1-3 comes first */
  return c}
let NEED=null,NEEDR=null;
const needTable=()=>{NEED={};NEEDR={};for(const a of ZONES){NEED[a.id]={};NEEDR[a.id]=needRail(a.id);for(const b of ZONES)NEED[a.id][b.id]=a.id===b.id?0:need(a.id,b.id).m}};
/* start like the zone text: each Zone 1 core with Zone 2 around it and Zone 3 around that; the rest anywhere */
function seed(zones){const n=k=>zones.filter(z=>z===k).length,cores=n(1),out=[];
  const centres=[];for(let k=0;k<cores;k++)centres.push(randomIn());
  centres.forEach(c=>out.push([...c,1]));
  const ring=(z,r)=>{const m=n(z);for(let k=0;k<m;k++){const c=centres.length?centres[k%centres.length]:randomIn(),per=Math.ceil(m/Math.max(1,centres.length)),a=2*Math.PI*Math.floor(k/Math.max(1,centres.length))/per+rnd()*.3;
    let p=[c[0]+r*Math.cos(a),c[1]+r*Math.sin(a)];if(!inside(p,MARGIN))p=randomIn();out.push([...p,z])}};
  ring(2,12);ring(3,26);for(const z of[4,5,6])for(let k=0;k<n(z);k++)out.push([...randomIn(),z]);
  return out}
function randomIn(){for(;;){const p=[rnd()*SW,rnd()*SH];if(inside(p,MARGIN))return p}}
function anneal(P,iters){let c=cost(P),best=P.map(p=>p.slice()),bc=c;
  for(let k=0;k<iters;k++){const T=1.2*Math.pow(0.003,k/iters),i=Math.floor(rnd()*P.length),o=P[i].slice();
    if(rnd()<.3){const j=Math.floor(rnd()*P.length);if(P[j][2]===P[i][2])continue;   /* swap two zones */
      [P[i][2],P[j][2]]=[P[j][2],P[i][2]];const n=cost(P);
      if(n<=c||rnd()<Math.exp((c-n)/Math.max(T,1e-4))){c=n;if(c<bc){bc=c;best=P.map(p=>p.slice())}}else[P[i][2],P[j][2]]=[P[j][2],P[i][2]];continue}
    const s=4+T*30;P[i][0]+= (rnd()+rnd()+rnd()-1.5)*s;P[i][1]+=(rnd()+rnd()+rnd()-1.5)*s;
    if(!inside(P[i],MARGIN)){P[i][0]=o[0];P[i][1]=o[1];continue}
    const n=cost(P);if(n<=c||rnd()<Math.exp((c-n)/Math.max(T,1e-4))){c=n;if(c<bc){bc=c;best=P.map(p=>p.slice())}}else{P[i][0]=o[0];P[i][1]=o[1]}}
  return{P:best,c:bc}}
function layout(fresh,restarts=5){needTable();
  let zones=[];if(fresh)st.counts.forEach((n,k)=>{for(let q=0;q<n;q++)zones.push(k+1)});else zones=st.points.map(p=>p.zone);
  if(!zones.length)return'Add some points to the mix first.';
  let best=null;
  for(let r=0;r<(fresh?restarts:1);r++){const P=fresh?seed(zones):st.points.map(p=>[p.x,p.y,p.zone]);
    const res=anneal(P,fresh?2600:2200);if(!best||res.c<best.c)best=res}
  st.points=best.P.map(p=>({x:+p[0].toFixed(2),y:+p[1].toFixed(2),zone:p[2]}));
  return null}

/* ---------------------------------------------------------------- safety score */
/* Safe: every Zone 2 cell wrapped by Zones 1-3, and every pair that can fit in the block is at its distance */
function score(){const fit=PR.filter(q=>q.n.m<=q.lim),ok=fit.filter(q=>q.ok).length;
  const z2=st.points.map((p,i)=>i).filter(i=>st.points[i].zone===2),z2ok=z2.filter(i=>!exposed(i).length).length;
  const cant=[...new Set(PR.filter(q=>q.n.m>q.lim).map(q=>q.rail?`${Z(st.points[q.i].zone).short} ↔ rail`:pk(st.points[q.i].zone,st.points[q.j].zone).split('-').map(z=>Z(+z).short).join(' ↔ ')))];
  const all6=ZONES.every(z=>st.points.some(p=>p.zone===z.id));
  const label=!st.points.length?'Empty':z2ok<z2.length?'Unsafe':ok<fit.length?'Close':'Safe';
  return{label,ok,fit:fit.length,z2:z2.length,z2ok,cant,low:G.edges.filter(e=>e.low).length,all6}}

/* ---------------------------------------------------------------- starter layers and saved layers */
/* zone mixes for one block* (every layer has all six zones, at least one Fabrication & utilities) */
const STARTERS=[
  {id:'hood',name:'Neighbourhood',counts:[2,8,12,1,1,1],seed:11,tip:'Mostly living: two cores, each with homes around them and a shared-living ring. One of each loud zone.'},
  {id:'civic',name:'Commercial',counts:[1,4,8,4,2,1],seed:23,tip:'A district hub: four civic commons, a smaller neighbourhood, two fabrication points.'},
  {id:'ind',name:'Industrial',counts:[1,3,7,2,4,3],seed:37,tip:'Making and industry first, with a small protected neighbourhood.'},
  {id:'mix',name:'Balanced',counts:[2,6,10,2,2,2],seed:53,tip:'An even mix of every zone.'}];
const SKEY='sound-syntax-network-saved-v1';
let saved=[];try{saved=JSON.parse(localStorage.getItem(SKEY)||'[]')||[]}catch(e){saved=[]}
const storeSaved=()=>{try{localStorage.setItem(SKEY,JSON.stringify(saved));return true}catch(e){return false}};
/* random mix for Generate*: every zone at least once */
const RANGE=[[1,3],[3,10],[6,16],[1,3],[1,3],[1,2]];
const randMix=()=>RANGE.map(([a,b])=>a+Math.floor(Math.random()*(b-a+1)));

/* ---------------------------------------------------------------- icons */
const IC={
  gen:'<path d="M8 1.5l1.6 4.2 4.4 1.3-4.4 1.3L8 12.5 6.4 8.3 2 7l4.4-1.3z"/><path d="M13 11.5l.6 1.4 1.4.6-1.4.6-.6 1.4-.6-1.4-1.4-.6 1.4-.6z"/>',
  safe:'<path d="M8 1.5l5.5 2v4.2c0 3.3-2.4 5.7-5.5 6.8-3.1-1.1-5.5-3.5-5.5-6.8V3.5z"/><path d="M5.4 8.1l1.9 1.9 3.4-3.6"/>',
  imp:'<path d="M13.2 6.2A5.4 5.4 0 1 0 13.5 9"/><path d="M13.6 2.6v3.8H9.8"/>',
  clear:'<path d="M3 4.5h10M6.2 4.5V3h3.6v1.5M4.4 4.5l.7 9h5.8l.7-9"/>',
  copy:'<rect x="5.5" y="5.5" width="8" height="8"/><path d="M10.5 5.5v-3h-8v8h3"/>',
  save:'<path d="M4 2h8v12l-4-3-4 3z"/>',
  help:'<circle cx="8" cy="8" r="6.3"/><path d="M6.2 6.3a1.9 1.9 0 1 1 2.6 1.8c-.6.3-.8.7-.8 1.4"/><circle cx="8" cy="11.6" r=".35" fill="currentColor"/>',
  pairs:'<circle cx="4" cy="8" r="2"/><circle cx="12" cy="8" r="2"/><path d="M6 8h4" stroke-dasharray="1.5 1.5"/>',
  wrap:'<circle cx="8" cy="8" r="2.2"/><circle cx="8" cy="8" r="5.8"/>',
  low:'<path d="M8 2.5l5.5 5.5L8 13.5 2.5 8z"/>',
  cant:'<path d="M3 13L13 3M3 3l10 10"/>',
  x:'<path d="M4 4l8 8M12 4l-8 8"/>'};
const icon=(k,s=16)=>`<svg width="${s}" height="${s}" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IC[k]}</svg>`;

/* ---------------------------------------------------------------- stage */
const style=document.createElement('style');
style.textContent=`#nwk{position:absolute;left:0;top:0;bottom:0;right:var(--panelw);padding:118px 24px 44px;z-index:1}
#nwk[hidden]{display:none}#nwk canvas{display:block;width:100%;height:100%;touch-action:none;cursor:crosshair}
#nwk .nw-view{position:absolute;top:84px;right:24px;display:flex;gap:4px;z-index:2}#nwk .nw-view button{border:1px solid #3a3a40;padding:6px 12px;font-size:11px}#nwk .nw-view button[aria-pressed="true"]{background:#F2F1EC;color:#000;border-color:#F2F1EC}
.nw-hts{display:grid;grid-template-columns:repeat(6,1fr);gap:4px;margin:4px 0 6px}.nw-hts div{display:grid;justify-items:center;gap:1px;border-top:2px solid var(--c);padding-top:5px}.nw-hts b{font:700 13px var(--wide);color:#fff;font-variant-numeric:tabular-nums}.nw-hts small{color:#77767A;font-size:10.5px}.nw-hts span{display:flex}.nw-hts button{padding:0 6px;font-size:15px;line-height:1.1;color:#8d8c92}.nw-hts button:hover{color:#fff}
#nwk .nw-tip{position:absolute;pointer-events:none;background:#08080a;border:1px solid #3a3a40;padding:7px 10px;font-size:12px;line-height:1.45;max-width:280px;color:#F2F1EC;z-index:3}
#nwk .nw-tip b{font:700 10px/1.4 var(--wide);letter-spacing:.16em;text-transform:uppercase;display:block;margin-bottom:2px}
#nw-tt{position:fixed;z-index:80;pointer-events:none;background:#08080a;border:1px solid #4a4a50;padding:8px 11px;font:13px/1.45 var(--sans);color:#F2F1EC;max-width:290px;box-shadow:0 10px 30px rgba(0,0,0,.7)}
#nw-tt[hidden]{display:none}#nw-tt b{font:700 10px/1.5 var(--wide);letter-spacing:.16em;text-transform:uppercase;display:block;margin-bottom:3px}
.nw-head{display:flex;justify-content:space-between;align-items:center;gap:10px}.nw-head h2{margin:0}
.nw-ic{display:inline-flex;align-items:center;justify-content:center;width:30px;height:30px;padding:0;border:1px solid #3a3a40;color:#fff}.nw-ic:hover{border-color:#fff}
.nw-z{display:grid;grid-template-columns:repeat(3,1fr);gap:4px}
.nw-z button{display:grid;justify-items:start;gap:3px;padding:7px 6px;border:1px solid #1f1f24;font-size:10.5px;letter-spacing:.1em;text-align:left}
.nw-z button i{width:9px;height:9px;border-radius:50%;box-shadow:0 0 8px currentColor}
.nw-z button small{color:#77767A;letter-spacing:.02em;font-size:10.5px;text-transform:none}
.nw-z button[aria-pressed="true"]{border:1px solid #fff;border-bottom:1px solid #fff}
.nw-mix{display:grid;grid-template-columns:repeat(6,1fr);gap:4px;margin:4px 0 10px}
.nw-mix div{display:grid;justify-items:center;gap:1px;border-top:2px solid var(--c);padding-top:5px}
.nw-mix b{font:700 15px var(--wide);color:#fff;font-variant-numeric:tabular-nums}
.nw-mix span{display:flex}.nw-mix button{padding:0 6px;font-size:15px;line-height:1.1;color:#8d8c92}.nw-mix button:hover{color:#fff}
.nw-acts{display:grid;grid-template-columns:1.6fr 1fr 1fr 1fr;gap:4px;margin-bottom:6px}
.nw-acts button{display:flex;flex-direction:column;align-items:center;gap:4px;padding:9px 2px;border:1px solid #2a2a30;font-size:10px;letter-spacing:.12em;color:#cfcec8}
.nw-acts button:hover{border-color:#fff;color:#fff}.nw-acts button.main{background:#F2F1EC;color:#000;border-color:#F2F1EC;font-weight:700}.nw-acts button.main:hover{color:#000}
.nw-starters{display:flex;flex-wrap:wrap;gap:4px}.nw-starters button{border:1px solid #2a2a30;padding:6px 9px;font-size:11px}.nw-starters button:hover{border-color:#fff}
.nw-badge{display:inline-block;font:700 11px/1 var(--wide);letter-spacing:.16em;padding:6px 9px;text-transform:uppercase}
.nw-badge.Safe{background:#6CFFAE;color:#000}.nw-badge.Close{background:#FFD45E;color:#000}.nw-badge.Unsafe{background:${BAD};color:#000}.nw-badge.Empty{border:1px solid #3a3a40;color:#8d8c92}
.nw-tiles{display:grid;grid-template-columns:repeat(4,1fr);gap:4px;margin-top:8px}
.nw-tiles div{display:grid;justify-items:center;gap:4px;padding:8px 2px;border:1px solid #1f1f24;color:#8d8c92}
.nw-tiles b{font:700 13px var(--sans);color:#fff;font-variant-numeric:tabular-nums}.nw-tiles .bad b,.nw-tiles .bad{color:${BAD}}.nw-tiles .wn b{color:${WARN}}.nw-tiles .ok b{color:#6CFFAE}
.nw-save{display:flex;gap:6px;margin-bottom:6px}.nw-save input{flex:1;min-width:0;background:#000;color:#fff;border:1px solid #3a3a3f;padding:6px 8px;font:inherit;font-size:13px}
.nw-save button{border:1px solid #55545a;color:#fff;display:inline-flex;align-items:center;gap:6px}
.nw-list{list-style:none;margin:0;padding:0;max-height:220px;overflow-y:auto;scrollbar-width:thin;scrollbar-color:#333 transparent}
.nw-list li{display:grid;grid-template-columns:minmax(0,1fr) auto auto;gap:8px;align-items:center;border-bottom:1px solid #1a1a1e}
.nw-list .ld{text-align:left;padding:8px 2px;font-size:12.5px;letter-spacing:.02em;text-transform:none;color:#F2F1EC;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.nw-list .ld small{color:#77767A;margin-left:6px}.nw-list .dl{padding:4px;color:#77767A}.nw-list .dl:hover{color:${BAD}}.nw-list .dl.arm{color:${BAD};font-size:10.5px}
.nw-list .nw-badge{font-size:9px;padding:4px 6px}
.nw-kv{display:grid;grid-template-columns:auto 1fr;gap:4px 12px;font-size:13px;margin:0 0 8px}.nw-kv dt{color:var(--mute)}.nw-kv dd{margin:0}
.nw-pill{display:inline-block;padding:0 7px;border:1px solid #3a3a40;font-size:10.5px;letter-spacing:.08em;text-transform:uppercase;margin-left:6px}
.nw-pill.measured{border-color:#6CFFAE;color:#6CFFAE}.nw-pill.likely{border-color:#43B8FF;color:#43B8FF}.nw-pill.none{border-color:${BAD};color:${BAD}}
.nw-need{width:100%;border-collapse:collapse;font-size:12px;font-variant-numeric:tabular-nums;margin-bottom:8px}
.nw-need th,.nw-need td{padding:4px 3px;text-align:right;border-bottom:1px solid #1a1a1e}.nw-need th{color:#8d8c92;font-weight:600}
.nw-need th:first-child{text-align:left}.nw-need td.far{color:${BAD}}.nw-need td.z{color:#4a4a4e}
.nw-need i{display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:4px}
.nw-rules{display:grid;max-height:330px;overflow-y:auto;scrollbar-width:thin;scrollbar-color:#333 transparent}
.nw-r{display:grid;grid-template-columns:62px minmax(0,1fr);gap:2px 8px;align-items:center;padding:6px 0;border-bottom:1px solid #1a1a1e;font-size:12px}
.nw-r select{width:100%;background:#000;color:#fff;border:1px solid #3a3a3f;padding:4px;font:inherit;font-size:12px;min-width:0}
.nw-r .pr{display:flex;align-items:center;gap:3px;font-variant-numeric:tabular-nums}.nw-r .pr i{width:8px;height:8px;border-radius:50%}
.nw-r small{grid-column:2;color:#77767A;font-size:11px}
.nw-star{color:#FFD45E;font-weight:700}
.nw-seg{display:flex;gap:4px;align-items:center;margin-bottom:8px;font-size:12px;color:var(--mute)}
#panel details.nw-more{border-top:1px solid var(--line);margin-top:14px}#panel details.nw-more summary{cursor:pointer;font:700 10px/1.4 var(--wide);letter-spacing:.2em;text-transform:uppercase;padding:14px 0 4px;list-style:none}
#panel details.nw-more summary::before{content:'+ ';color:#77767A}#panel details.nw-more[open] summary::before{content:'– '}
#nw-msg{min-height:1.4em;font-size:12.5px}
/* guide */
#nw-tour{position:fixed;inset:0;z-index:70;display:grid;place-items:center;padding:20px}#nw-tour[hidden]{display:none}
#nw-tour .bk{position:absolute;inset:0;background:rgba(0,0,0,.72);backdrop-filter:blur(3px)}
#nw-tour .bx{position:relative;width:min(760px,100%);max-height:calc(100vh - 40px);overflow:auto;background:#060608;border:1px solid #3a3a40;padding:24px 28px 20px;box-shadow:0 24px 80px rgba(0,0,0,.85);display:grid;gap:14px;align-content:start}
#nw-tour .st{font:700 10px/1.4 var(--wide);letter-spacing:.22em;color:#77767A;text-transform:uppercase}
#nw-tour h2{font:700 20px/1.35 var(--wide);letter-spacing:.08em;text-transform:uppercase;margin:0}
#nw-tour p{margin:0;color:#cfcec8;font-size:15px;line-height:1.55;max-width:62ch}
#nw-tour .ill{display:flex;justify-content:center;padding:6px 0}#nw-tour .ill svg{max-width:100%;height:auto}
#nw-tour .cards{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}
#nw-tour .cd{border-top:3px solid var(--c);padding-top:10px;display:grid;gap:6px;align-content:start}
#nw-tour .cd h4{margin:0;font:700 13px/1.3 var(--wide);letter-spacing:.12em;text-transform:uppercase;color:var(--c)}
#nw-tour .cd .db{font:600 12px var(--sans);color:#fff;letter-spacing:.06em}
#nw-tour .cd p{font-size:13px;line-height:1.45}#nw-tour .cd p.j{color:#F2F1EC}
#nw-tour .faces{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px}
#nw-tour .faces div{display:grid;gap:6px;justify-items:center;text-align:center}#nw-tour .faces b{font:700 11px var(--wide);letter-spacing:.14em}#nw-tour .faces span{font-size:12.5px;color:#cfcec8;line-height:1.4}
#nw-tour .nav{display:flex;align-items:center;gap:10px;border-top:1px solid #1d1d22;padding-top:14px}
#nw-tour .dots{display:flex;gap:6px;margin-right:auto}#nw-tour .dots i{width:7px;height:7px;border-radius:50%;background:#2e2e34}#nw-tour .dots i.on{background:#fff}
#nw-tour .nav button{border:1px solid #3a3a40;color:#fff;padding:8px 14px}#nw-tour .nav button.go{background:#F2F1EC;color:#000;font-weight:700;border-color:#F2F1EC}
@media (max-width:640px){#nw-tour{padding:0}#nw-tour .bx{max-height:100%;height:100%;border:0;padding:18px 16px}#nw-tour .cards,#nw-tour .faces{grid-template-columns:1fr 1fr}}
@media (max-width:860px){#nwk{right:0;padding:108px 8px 8px}#nwk .nw-view{top:70px;right:8px}body.pg-net .stage{height:min(100vw + 70px,80vh)}}`;
document.head.appendChild(style);
const host=document.createElement('div');host.id='nwk';host.hidden=true;
host.innerHTML='<div class="nw-view" role="group" aria-label="View"><button data-v="plan">Plan</button><button data-v="section">Section A–A′</button></div><canvas aria-label="Plot plan or section with zone cells and faces"></canvas><div class="nw-tip" hidden></div>';
stage.appendChild(host);
const tt=document.createElement('div');tt.id='nw-tt';tt.hidden=true;tt.setAttribute('role','tooltip');document.body.appendChild(tt);
const cv=host.querySelector('canvas'),ctx=cv.getContext('2d'),tip=host.querySelector('.nw-tip');
host.querySelectorAll('.nw-view button').forEach(b=>b.onclick=()=>{st.view=b.dataset.v;ghost=null;hover=null;tip.hidden=true;save();draw()});
const viewBtns=()=>host.querySelectorAll('.nw-view button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.v===st.view)));
let V={s:1,ox:0,oy:0,W:0,H:0},sel=null,hover=null,drag=null,ghost=null,busy=false;
const toPx=p=>[V.ox+p[0]*V.s,V.oy+p[1]*V.s],toM=(x,y)=>[(x-V.ox)/V.s,(y-V.oy)/V.s];
function fit(){const W=cv.clientWidth,H=cv.clientHeight;if(!W||!H)return;const dpr=devicePixelRatio||1;cv.width=W*dpr;cv.height=H*dpr;ctx.setTransform(dpr,0,0,dpr,0,0);
  const s=Math.min((W-16)/SW,(H-34)/SH);V={s,ox:(W-SW*s)/2,oy:(H-22-SH*s)/2,W,H};draw()}

/* tooltips: any element with data-nt="Title|Text" in the panel or the guide */
function ttShow(el){const[h,b]=(el.dataset.nt||'').split('|');tt.innerHTML=(b!=null?`<b>${esc(h)}</b>${esc(b)}`:esc(h)).replace(/\n/g,'<br>');tt.hidden=false;
  const r=el.getBoundingClientRect(),w=tt.offsetWidth,hh=tt.offsetHeight;let x=r.left+r.width/2-w/2,y=r.bottom+8;
  x=clamp(x,8,innerWidth-w-8);if(y+hh>innerHeight-8)y=r.top-hh-8;tt.style.left=x+'px';tt.style.top=y+'px'}
const ttHide=()=>{tt.hidden=true};
for(const ev of['pointerover','focusin'])document.addEventListener(ev,e=>{const el=e.target.closest&&e.target.closest('[data-nt]');if(el&&!host.hidden)ttShow(el)});
for(const ev of['pointerout','focusout'])document.addEventListener(ev,e=>{const el=e.target.closest&&e.target.closest('[data-nt]');if(el)ttHide()});
const nt=(h,b)=>`data-nt="${esc(b==null?h:h+'|'+b)}"`;

function strokeFace(c,e,color,w,T=toPx){const[ax,ay]=T(e.a),[bx,by]=T(e.b),dx=bx-ax,dy=by-ay,L=Math.hypot(dx,dy);if(L<.5)return;
  const ux=dx/L,uy=dy/L,nx=-uy,ny=ux;c.strokeStyle=color;c.lineWidth=w;c.lineJoin='round';c.lineCap='round';c.beginPath();
  if(e.face.shape==='zigzag'){const n=Math.max(2,Math.round(L/7)),step=L/n,amp=step/2*.9;c.moveTo(ax,ay);
    for(let k=0;k<n;k++){const t=(k+.5)*step;c.lineTo(ax+ux*t+nx*amp,ay+uy*t+ny*amp);c.lineTo(ax+ux*(k+1)*step,ay+uy*(k+1)*step)}}
  else if(e.face.shape==='curved'){const mx=(ax+bx)/2,my=(ay+by)/2,si=e.i>=0?T([st.points[e.i].x,st.points[e.i].y]):[mx,my+1];
    let toward;if(e.boundary)toward=e.rule.into==='out'?-1:1;else{const cell=e.rule.into===e.zi?e.i:e.j;toward=cell===e.i?1:-1}
    const sideI=Math.sign((si[0]-mx)*nx+(si[1]-my)*ny)||1,k=Math.min(L*.09,9)*sideI*toward;c.moveTo(ax,ay);c.quadraticCurveTo(mx+nx*k*2,my+ny*k*2,bx,by)}
  else{c.moveTo(ax,ay);c.lineTo(bx,by)}
  c.stroke()}

function draw(){if(host.hidden)return;ctx.clearRect(0,0,V.W,V.H);if(st.view==='section')drawSection();else drawPlan();viewBtns()}
function drawPlan(){
  for(const c of G.cells){if(c.poly.length<3)continue;ctx.beginPath();c.poly.forEach((p,k)=>{const[x,y]=toPx(p);k?ctx.lineTo(x,y):ctx.moveTo(x,y)});ctx.closePath();
    ctx.globalAlpha=sel&&sel.type==='point'&&sel.i===c.i?.3:.15;ctx.fillStyle=Z(c.zone).col;ctx.fill();ctx.globalAlpha=1}
  ctx.setLineDash([3,5]);ctx.strokeStyle='#5d5c62';ctx.lineWidth=1;ctx.beginPath();SITE.forEach((p,k)=>{const[x,y]=toPx(p);k?ctx.lineTo(x,y):ctx.moveTo(x,y)});ctx.closePath();ctx.stroke();ctx.setLineDash([]);
  /* railway: ground-level tracks solid, underground dashed */
  ctx.save();ctx.lineCap='round';for(const r of RAILS){ctx.beginPath();r.p.forEach((p,k)=>{const[x,y]=toPx(p);k?ctx.lineTo(x,y):ctx.moveTo(x,y)});
    ctx.strokeStyle=r.u?'#55545a':'#bdbcc0';ctx.lineWidth=r.u?1:1.6;ctx.setLineDash(r.u?[5,4]:[]);ctx.stroke()}ctx.restore();
  /* keep-out rings while placing */
  if(ghost){for(const p of st.points){if(p.zone===st.zone)continue;const m=NEED[p.zone][st.zone];if(!m)continue;const[x,y]=toPx([p.x,p.y]);
      ctx.beginPath();ctx.arc(x,y,Math.min(m,DIAG*1.5)*V.s,0,Math.PI*2);ctx.fillStyle='rgba(255,59,48,.06)';ctx.fill();ctx.strokeStyle='rgba(255,59,48,.35)';ctx.lineWidth=1;ctx.stroke()}}
  if(sel&&sel.type==='point'){const p=st.points[sel.i],[x,y]=toPx([p.x,p.y]);ctx.save();ctx.setLineDash([2,4]);
    for(const z of ZONES){if(z.id===p.zone)continue;const m=NEED[p.zone][z.id];if(!m||m>DIAG*1.5)continue;ctx.beginPath();ctx.arc(x,y,m*V.s,0,Math.PI*2);ctx.strokeStyle=z.col;ctx.globalAlpha=.55;ctx.lineWidth=1;ctx.stroke()}
    ctx.restore()}
  for(const e of G.edges){const on=(hover&&hover.type==='edge'&&hover.e===e)||(sel&&sel.type==='edge'&&sel.e===e);
    if(on)strokeFace(ctx,e,'rgba(255,255,255,.28)',7);strokeFace(ctx,e,e.face.mat==='foam'?FOAM:INK,e.face.mat==='foam'?2:1.4)}
  for(const e of G.edges){if(!e.low||e.len*V.s<10)continue;const[mx,my]=toPx([(e.a[0]+e.b[0])/2,(e.a[1]+e.b[1])/2]);
    ctx.fillStyle=WARN;ctx.beginPath();ctx.moveTo(mx,my-3.5);ctx.lineTo(mx+3.5,my);ctx.lineTo(mx,my+3.5);ctx.lineTo(mx-3.5,my);ctx.closePath();ctx.fill()}
  const pr=PR.filter(q=>!q.ok&&(!sel||sel.type!=='point'||q.i===sel.i||q.j===sel.i));
  const ends=q=>[toPx([st.points[q.i].x,st.points[q.i].y]),toPx(q.rail?q.q:[st.points[q.j].x,st.points[q.j].y])];
  ctx.save();ctx.setLineDash([4,4]);ctx.strokeStyle=BAD;ctx.lineWidth=1.2;ctx.globalAlpha=sel&&sel.type==='point'?.9:.28;
  for(const q of pr){const[a,b]=ends(q);ctx.beginPath();ctx.moveTo(...a);ctx.lineTo(...b);ctx.stroke()}
  ctx.restore();
  if(sel&&sel.type==='point'){ctx.font="600 11px 'Space Grotesk',sans-serif";ctx.textAlign='center';ctx.textBaseline='middle';
    for(const q of pr){const[a,b]=ends(q),t=`${q.rail?'rail ':''}${Math.round(q.d)} / ${q.n.m>999?'999+':Math.round(q.n.m)} m`;
      const mx=(a[0]+b[0])/2,my=(a[1]+b[1])/2,w=ctx.measureText(t).width+8;ctx.fillStyle='#000';ctx.fillRect(mx-w/2,my-8,w,16);ctx.fillStyle=BAD;ctx.fillText(t,mx,my)}}
  st.points.forEach((p,i)=>{const[x,y]=toPx([p.x,p.y]),on=sel&&sel.type==='point'&&sel.i===i,col=Z(p.zone).col;
    ctx.save();ctx.shadowColor=col;ctx.shadowBlur=on?16:9;ctx.beginPath();ctx.arc(x,y,on?8:6.5,0,Math.PI*2);ctx.fillStyle=col;ctx.fill();ctx.restore();
    if(on){ctx.beginPath();ctx.arc(x,y,12,0,Math.PI*2);ctx.strokeStyle='#fff';ctx.lineWidth=1.2;ctx.stroke()}
    ctx.fillStyle='#000';ctx.font="700 8.5px Syncopate,'Space Grotesk',sans-serif";ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(String(p.zone),x+.5,y+.5)});
  if(ghost){const[x,y]=toPx(ghost),ok=!st.points.some(p=>p.zone!==st.zone&&dist([p.x,p.y],ghost)<NEED[p.zone][st.zone])&&(!GRADE.length||railNear(ghost).d>=NEEDR[st.zone]);
    ctx.beginPath();ctx.arc(x,y,7,0,Math.PI*2);ctx.strokeStyle=ok?Z(st.zone).col:BAD;ctx.lineWidth=1.5;ctx.setLineDash([2,2]);ctx.stroke();ctx.setLineDash([])}
  /* section cut A-A' */
  {const a=toPx(st.cut.a),b=toPx(st.cut.b);ctx.save();ctx.strokeStyle='#fff';ctx.globalAlpha=.75;ctx.lineWidth=1;ctx.setLineDash([10,4,2,4]);ctx.beginPath();ctx.moveTo(...a);ctx.lineTo(...b);ctx.stroke();ctx.setLineDash([]);
    for(const[p,l]of[[a,'A'],[b,"A′"]]){ctx.globalAlpha=1;ctx.beginPath();ctx.arc(p[0],p[1],9,0,Math.PI*2);ctx.fillStyle='#000';ctx.fill();ctx.stroke();
      ctx.fillStyle='#fff';ctx.font="700 9px Syncopate,'Space Grotesk',sans-serif";ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(l,p[0]+.5,p[1]+.5)}ctx.restore()}
  const sx=V.ox,sy=V.oy+SH*V.s+14,L=20*V.s;ctx.strokeStyle='#F2F1EC';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(sx,sy);ctx.lineTo(sx+L,sy);ctx.moveTo(sx,sy-4);ctx.lineTo(sx,sy+4);ctx.moveTo(sx+L,sy-4);ctx.lineTo(sx+L,sy+4);ctx.stroke();
  ctx.fillStyle='#8d8c92';ctx.font="11px 'Space Grotesk',sans-serif";ctx.textAlign='left';ctx.textBaseline='middle';ctx.fillText('20 m · Poblenou plot, turned 43.7°',sx+L+8,sy);
  if(st.name){ctx.textAlign='right';ctx.fillText(st.name.toUpperCase(),V.ox+SW*V.s,sy)}}

/* ---------------------------------------------------------------- section A-A' */
const height=z=>st.storeys[z-1]*STOREY;
/* what the cut crosses: runs of one cell (nearest point = its Voronoi cell), plot edges and rail crossings, in metres along A-A' */
function cutRuns(){const A=st.cut.a,B=st.cut.b,L=dist(A,B),step=.25,runs=[],P=st.points;let cur=null;
  for(let s=0;s<=L+1e-9;s+=step){const p=[A[0]+(B[0]-A[0])*s/L,A[1]+(B[1]-A[1])*s/L];let c=-2;
    if(inside(p)){c=-1;let bd=Infinity;P.forEach((q,i)=>{const d=dist(p,[q.x,q.y]);if(d<bd){bd=d;c=i}})}
    if(!cur||cur.c!==c){if(cur)cur.s1=s;cur={c,s0:s,s1:s};runs.push(cur)}}
  if(cur)cur.s1=L;
  const rails=[];for(const r of RAILS)for(let k=1;k<r.p.length;k++){const a=r.p[k-1],b=r.p[k],d1=[B[0]-A[0],B[1]-A[1]],d2=[b[0]-a[0],b[1]-a[1]],den=d1[0]*d2[1]-d1[1]*d2[0];if(Math.abs(den)<1e-9)continue;
    const u=((a[0]-A[0])*d2[1]-(a[1]-A[1])*d2[0])/den,v=((a[0]-A[0])*d1[1]-(a[1]-A[1])*d1[0])/den;if(u>=0&&u<=1&&v>=0&&v<=1)rails.push({s:u*L,u:r.u})}
  return{L,runs,rails}}
let SV=null;
function drawSection(){const{W,H}=V,{L,runs,rails}=cutRuns(),P=st.points;
  const tops=runs.filter(r=>r.c>=0).map(r=>height(P[r.c].zone)),top=Math.max(30,...tops,0),under=rails.some(r=>r.u)?14:6;
  const lo=-under,hi=top*1.18+6,s=Math.min((W-80)/(L+4),(H-70)/(hi-lo)),ox=56+((W-80)-(L+4)*s)/2+2*s,gy=20+(hi)*s;
  const X=m=>ox+m*s,Y=h=>gy-h*s;SV={X,Y,s,runs,L,ox,gy};
  /* ground and soil */
  ctx.fillStyle='#0c0c0f';ctx.fillRect(X(-2),Y(0),(L+4)*s,under*s);
  ctx.save();ctx.beginPath();ctx.rect(X(-2),Y(0),(L+4)*s,under*s);ctx.clip();ctx.strokeStyle='#1d1d22';ctx.lineWidth=1;for(let x=X(-2)-under*s;x<X(L+2);x+=7){ctx.beginPath();ctx.moveTo(x,Y(-under));ctx.lineTo(x+under*s,Y(0));ctx.stroke()}ctx.restore();
  ctx.strokeStyle='#F2F1EC';ctx.lineWidth=1.4;ctx.beginPath();ctx.moveTo(X(-2),Y(0));ctx.lineTo(X(L+2),Y(0));ctx.stroke();
  /* height grid every 10 m */
  ctx.font="10.5px 'Space Grotesk',sans-serif";ctx.textBaseline='middle';
  for(let h=10;h<hi;h+=10){ctx.strokeStyle='#17171b';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(X(-2),Y(h));ctx.lineTo(X(L+2),Y(h));ctx.stroke();ctx.fillStyle='#5d5c62';ctx.textAlign='right';ctx.fillText(h+' m',X(-2)-6,Y(h))}
  /* columns */
  for(const r of runs){if(r.c<0)continue;const z=P[r.c].zone,h=height(z),col=Z(z).col,x0=X(r.s0),x1=X(r.s1),y=Y(h);
    ctx.globalAlpha=sel&&sel.type==='point'&&sel.i===r.c?.42:.24;ctx.fillStyle=col;ctx.fillRect(x0,y,x1-x0,Y(0)-y);ctx.globalAlpha=.16;ctx.strokeStyle=col;ctx.lineWidth=1;
    for(let k=STOREY;k<h;k+=STOREY){ctx.beginPath();ctx.moveTo(x0,Y(k));ctx.lineTo(x1,Y(k));ctx.stroke()}
    ctx.globalAlpha=1;ctx.strokeStyle=col;ctx.lineWidth=1.6;ctx.beginPath();ctx.moveTo(x0,y);ctx.lineTo(x1,y);ctx.stroke();
    if(x1-x0>34){ctx.fillStyle=col;ctx.textAlign='center';ctx.font="700 9px Syncopate,'Space Grotesk',sans-serif";ctx.fillText(Z(z).short.toUpperCase(),(x0+x1)/2,y-16);
      ctx.fillStyle='#cfcec8';ctx.font="11px 'Space Grotesk',sans-serif";ctx.fillText(h+' m',(x0+x1)/2,y-5)}}
  /* walls where the cut passes from one cell to the next, drawn with their face */
  const T=p=>[X(p[0]),Y(p[1])];
  for(let k=1;k<runs.length;k++){const a=runs[k-1],b=runs[k];if(a.c<0&&b.c<0)continue;
    let e=null;if(a.c>=0&&b.c>=0)e=G.edges.find(q=>!q.boundary&&((q.i===a.c&&q.j===b.c)||(q.i===b.c&&q.j===a.c)));
    else{const c=a.c>=0?a.c:b.c;e=G.edges.find(q=>q.boundary&&q.i===c)}
    if(!e)continue;const hgt=Math.max(a.c>=0?height(P[a.c].zone):0,b.c>=0?height(P[b.c].zone):0);
    strokeFace(ctx,{a:[b.s0,0],b:[b.s0,hgt],face:e.face,rule:{into:'out'},boundary:true,i:-1},e.face.mat==='foam'?FOAM:INK,e.face.mat==='foam'?2:1.4,T)}
  /* plot edges */
  ctx.save();ctx.setLineDash([3,4]);ctx.strokeStyle='#8d8c92';ctx.lineWidth=1;ctx.font="700 8.5px Syncopate,'Space Grotesk',sans-serif";ctx.fillStyle='#8d8c92';ctx.textAlign='center';
  for(let k=1;k<runs.length;k++){const a=runs[k-1],b=runs[k];if((a.c===-2)!==(b.c===-2)){const x=X(b.s0);ctx.beginPath();ctx.moveTo(x,Y(-under));ctx.lineTo(x,Y(hi-4));ctx.stroke();ctx.fillText('PLOT EDGE',x,Y(hi-2))}}
  ctx.restore();
  for(const r of runs)if(r.c===-2&&r.s1-r.s0>3){ctx.fillStyle='#5d5c62';ctx.textAlign='center';ctx.font="700 8.5px Syncopate,'Space Grotesk',sans-serif";ctx.fillText('STREET',X((r.s0+r.s1)/2),Y(0)+10)}
  /* rail */
  for(const r of rails){const x=X(r.s);if(r.u){ctx.save();ctx.setLineDash([3,3]);ctx.strokeStyle='#8d8c92';ctx.strokeRect(x-2.2*s,Y(-4.5),4.4*s,4*s);ctx.restore()}
    else{ctx.fillStyle='#000';ctx.strokeStyle='#bdbcc0';ctx.lineWidth=1.2;ctx.fillRect(x-1.6*s,Y(4),3.2*s,4*s);ctx.strokeRect(x-1.6*s,Y(4),3.2*s,4*s)}}
  if(rails.length){const x=X(rails[0].s);ctx.fillStyle='#bdbcc0';ctx.textAlign='center';ctx.font="700 8.5px Syncopate,'Space Grotesk',sans-serif";ctx.fillText(rails.some(r=>!r.u)?'RAIL':'RAIL (UNDERGROUND)',x,rails.some(r=>!r.u)?Y(4)-9:Y(-under)+8)}
  /* height cap */
  if(CAP<hi){ctx.save();ctx.setLineDash([6,4]);ctx.strokeStyle=BAD;ctx.beginPath();ctx.moveTo(X(-2),Y(CAP));ctx.lineTo(X(L+2),Y(CAP));ctx.stroke();ctx.restore()}
  ctx.fillStyle='#8d8c92';ctx.font="11px 'Space Grotesk',sans-serif";ctx.textAlign='right';ctx.textBaseline='middle';
  ctx.fillText(W<600?`Cap ${CAP} m · tallest ${Math.max(0,...tops)} m`:`Height cap ${CAP} m (Sagrada Família)${CAP<hi?'':' · above this view'} · tallest here ${Math.max(0,...tops)} m`,X(L+2),14);
  /* A and A', scale */
  ctx.font="700 11px Syncopate,'Space Grotesk',sans-serif";ctx.fillStyle='#fff';ctx.textAlign='center';ctx.fillText('A',X(0),Y(-under)+18);ctx.fillText('A′',X(L),Y(-under)+18);
  const sb=Y(-under)+18;ctx.strokeStyle='#F2F1EC';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(X(4),sb);ctx.lineTo(X(14),sb);ctx.moveTo(X(4),sb-4);ctx.lineTo(X(4),sb+4);ctx.moveTo(X(14),sb-4);ctx.lineTo(X(14),sb+4);ctx.stroke();
  ctx.fillStyle='#8d8c92';ctx.font="11px 'Space Grotesk',sans-serif";ctx.textAlign='left';ctx.fillText('10 m · section A–A′, true scale',X(14)+8,sb)}
function sectionHit(x){if(!SV)return null;const m=(x-SV.ox)/SV.s;return SV.runs.find(r=>m>=r.s0&&m<r.s1)||null}

/* ---------------------------------------------------------------- hit testing and plan tooltips */
function hit(x,y){for(const k of['a','b']){const[px,py]=toPx(st.cut[k]);if(Math.hypot(px-x,py-y)<=11)return{type:'cut',k}}
  for(let i=st.points.length-1;i>=0;i--){const[px,py]=toPx([st.points[i].x,st.points[i].y]);if(Math.hypot(px-x,py-y)<=11)return{type:'point',i}}
  let best=null,bd=7;for(const e of G.edges){const[ax,ay]=toPx(e.a),[bx,by]=toPx(e.b),dx=bx-ax,dy=by-ay,L2=dx*dx+dy*dy,t=L2?clamp(((x-ax)*dx+(y-ay)*dy)/L2,0,1):0,d=Math.hypot(ax+dx*t-x,ay+dy*t-y);if(d<bd){bd=d;best={type:'edge',e}}}
  return best}
const zl=z=>z==null?'site edge':`${Z(z).short} (${z})`;
const conf=c=>c==='none'?'no data':c;
function sides(e){const f=e.face;if(f.shape!=='curved')return[{side:'Both sides',verb:f.verb,conf:f.conf,ev:f.ev}];
  if(e.boundary){const o=e.rule.into==='out';return[{side:o?'Street side':`${zl(e.zi)} side`,...f.bulge},{side:o?`${zl(e.zi)} side`:'Street side',...f.hollow}]}
  const other=e.rule.into===e.zi?e.zj:e.zi;return[{side:`${zl(e.rule.into)} side`,...f.bulge},{side:`${zl(other)} side`,...f.hollow}]}
function showTip(ev,h){if(!h){tip.hidden=true;return}
  if(h.type==='cut'){tip.innerHTML=`<b>Section ${h.k==='a'?'A':'A′'}</b>Drag to move the cut. Switch to Section to see it.`}
  else if(h.type==='run'){const r=h.r;if(r.c<0){tip.innerHTML=r.c===-2?'<b>Street</b>Outside the plot':'<b>Plot</b>No point here yet'}
    else{const z=Z(st.points[r.c].zone);tip.innerHTML=`<b style="color:${z.col}">${esc(z.short)} · ${height(z.id)} m</b>${st.storeys[z.id-1]} storeys of ${STOREY} m · ${(r.s1-r.s0).toFixed(1)} m along the cut`}}
  else if(h.type==='point'){const p=st.points[h.i],z=Z(p.zone);tip.innerHTML=`<b style="color:${z.col}">${esc(z.short)} · ${z.db[0]}–${z.db[1]}${z.plus?'+':''} dB</b>${esc(z.name)}`}
  else{const e=h.e;tip.innerHTML=`<b>${esc(zl(e.zi))} ↔ ${esc(zl(e.zj))} · ${e.len.toFixed(1)} m</b>${esc(e.face.label)}${e.rule.star?' <span class="nw-star">*</span>':''}`+sides(e).map(l=>`<div>${esc(l.side)}: ${esc(l.verb)} (${conf(l.conf)})</div>`).join('')+(e.low?`<div style="color:${WARN}">◆ low sound not controlled by faces</div>`:'')}
  const r=host.getBoundingClientRect();tip.hidden=false;let x=ev.clientX-r.left+14,y=ev.clientY-r.top+14;
  if(x+tip.offsetWidth>r.width)x=Math.max(4,ev.clientX-r.left-tip.offsetWidth-14);if(y+tip.offsetHeight>r.height)y=Math.max(4,ev.clientY-r.top-tip.offsetHeight-14);
  tip.style.left=x+'px';tip.style.top=y+'px'}

/* ---------------------------------------------------------------- panel */
let PR=[];
const dot=z=>`<i style="background:${Z(z).col};color:${Z(z).col}"></i>`;
const zoneTip=z=>nt(`${z.short} · ${z.db[0]}–${z.db[1]}${z.plus?'+':''} dB`,`${z.name}. ${z.what}\n${z.job}`);
function text(){
  hudL.innerHTML='<div class="layername">Network builder</div><div style="color:var(--mute)">First draft · zones, cells and faces from Phase 1</div>';hudR.innerHTML='';hudB.innerHTML='';
  panel.innerHTML=`<div class="nw-head"><h2>Network builder</h2><button class="nw-ic" id="nw-help" aria-label="How it works" ${nt('How it works','Step-by-step guide to the zones, cells, walls and safety checks.')}>${icon('help',18)}</button></div>
  <h3>Zones</h3><div class="nw-z" id="nw-zones"></div>
  <h3>Mix</h3><div class="nw-mix" id="nw-mix"></div>
  <div class="nw-acts">
    <button class="main" id="nw-safe" ${nt('Safest layout','Places this mix on the block: Quiet wrapped by Core and Collective first, then every zone pair as far apart as it needs.')}>${icon('safe',18)}Safest layout</button>
    <button id="nw-gen" ${nt('Generate','Picks a random mix with every zone (at least one Fabrication & utilities), runs Safest layout four times and keeps the safest. Press again for another.')}>${icon('gen',18)}Generate</button>
    <button id="nw-improve" ${nt('Improve','Nudges the points you have now toward a safer layout without starting over.')}>${icon('imp',18)}Improve</button>
    <button id="nw-clear" ${nt('Clear','Removes every point so you can place your own.')}>${icon('clear',18)}Clear</button></div>
  <p id="nw-msg" role="status"></p>
  <h3>Safety</h3><div id="nw-sum"></div>
  <h3>Heights <span class="nw-star" ${nt('Draft heights','Storeys per zone are a draft. 5 m a storey from the housing height; nothing above 172.5 m, the Sagrada Família.')}>*</span></h3><div class="nw-hts" id="nw-hts"></div>
  <h3>Layers</h3>
  <div class="nw-save"><input id="nw-name" placeholder="Name this layer" aria-label="Layer name" maxlength="40"><button id="nw-savebtn" ${nt('Save layer','Keeps this layout, its mix and its wall rules in this browser.')}>${icon('save',14)}Save</button></div>
  <ul class="nw-list" id="nw-list"></ul>
  <h3>Selected</h3><div id="nw-insp"></div>
  <details class="nw-more" id="nw-dist"><summary>Distances <span class="nw-star">*</span></summary><div id="nw-need"></div></details>
  <details class="nw-more" id="nw-rulesbox"><summary>Wall rules</summary><p>Gap between zone levels: under ${T1} dB → straight plastic, under ${T2} dB → zigzag plastic, otherwise zigzag foam<span class="nw-star">*</span>.</p><div class="nw-rules" id="nw-rules"></div>
    <div class="row" style="margin-top:8px"><button id="nw-reset">Reset rules</button><button id="nw-copy">${icon('copy',13)} Copy JSON</button></div></details>
  <details class="nw-more"><summary>Draft choices <span class="nw-star">*</span></summary><p><span class="nw-star">*</span> Not test results yet: the railway's level and treating only ground-level tracks as a source, the storeys per zone, the dB thresholds, the site-edge walls, the Core–Quiet wall, which test sounds stand for each zone, the distance model, the starter mixes and Generate's ranges. Wall effects come from the 1:17 corridor tests.</p></details>`;
  $('nw-help').onclick=()=>tour(0);
  $('nw-safe').onclick=()=>run('safe');$('nw-improve').onclick=()=>run('improve');$('nw-gen').onclick=()=>run('gen');
  $('nw-clear').onclick=()=>{st.points=[];st.name='';sel=null;commit();say('Cleared. Pick a zone and click the plan.')};
  $('nw-savebtn').onclick=saveLayer;$('nw-name').onkeydown=e=>{if(e.key==='Enter')saveLayer()};
  $('nw-reset').onclick=()=>{st.rules=draftRules();commit();say('Wall rules reset.')};
  $('nw-copy').onclick=copyJson;
  renderZones();renderMix();renderSum();renderHeights();renderList();renderInsp();renderNeed();renderRules()}
let sayT=0;const say=t=>{const m=$('nw-msg');if(m)m.textContent=t;clearTimeout(sayT);sayT=setTimeout(()=>{const m=$('nw-msg');if(m)m.textContent=''},6000)};
const mixTxt=c=>c.map((n,k)=>n+' '+ZONES[k].short).join(' · ');
function setBusy(b,label){busy=b;for(const id of['nw-safe','nw-gen','nw-improve','nw-clear'])if($(id))$(id).disabled=b;if(label)say(label)}
function run(kind){if(busy)return;setBusy(true,kind==='gen'?'Generating…':'Working…');
  if(kind==='gen'){let best=null,k=0;const step=()=>{const counts=randMix();st.counts=counts;layout(true,2);needTable();build();PR=pairs();const s=score();
      const rank=(s.label==='Safe'?2:s.label==='Close'?1:0)*1e3+s.z2ok/Math.max(1,s.z2)*100+s.ok/Math.max(1,s.fit);
      if(!best||rank>best.rank)best={rank,pts:st.points.slice(),counts,s};
      if(++k<4){say(`Generating… ${k} of 4`);setTimeout(step,20);return}
      st.points=best.pts;st.counts=best.counts;st.name='Generated';sel=null;commit();setBusy(false);
      say(`${best.s.label}: ${mixTxt(best.counts)}.`)};setTimeout(step,30);return}
  setTimeout(()=>{rnd=Math.random;const err=layout(kind==='safe');if(kind==='safe')st.name='Safest layout';sel=null;commit();setBusy(false);
    if(err)say(err);else{const s=score();say(`${s.label}: ${s.ok} of ${s.fit} zone pairs at their distance.`)}},30)}
function loadStarter(sx){if(busy)return;setBusy(true,`Building ${sx.name}…`);
  setTimeout(()=>{st.counts=sx.counts.slice();rnd=seeded(sx.seed);layout(true,3);rnd=Math.random;st.name=sx.name;sel=null;commit();setBusy(false);
    const s=score();say(`${sx.name}: ${s.label}.`)},30)}
function renderZones(){const box=$('nw-zones');if(!box)return;
  box.innerHTML=ZONES.map(z=>`<button data-z="${z.id}" aria-pressed="${st.zone===z.id}" ${zoneTip(z)}>${dot(z.id)}${z.id} ${esc(z.short)}<small>${z.db[0]}–${z.db[1]}${z.plus?'+':''} dB</small></button>`).join('');
  box.querySelectorAll('button').forEach(b=>b.onclick=()=>{st.zone=+b.dataset.z;renderZones();draw()})}
function renderMix(){const box=$('nw-mix');if(!box)return;
  box.innerHTML=ZONES.map((z,k)=>`<div style="--c:${z.col}" ${nt(z.short,`How many ${z.short} points Safest layout places.`)}><b>${st.counts[k]}</b><span><button data-k="${k}" data-d="-1" aria-label="Fewer ${z.short}">−</button><button data-k="${k}" data-d="1" aria-label="More ${z.short}">+</button></span></div>`).join('');
  box.querySelectorAll('button').forEach(b=>b.onclick=()=>{const k=+b.dataset.k;st.counts[k]=clamp(st.counts[k]+ +b.dataset.d,0,20);save();renderMix()})}
function renderHeights(){const box=$('nw-hts');if(!box)return;
  box.innerHTML=ZONES.map((z,k)=>{const h=st.storeys[k]*STOREY;return`<div style="--c:${z.col}" ${nt(`${z.short}: ${h} m`,`${st.storeys[k]} storeys of ${STOREY} m. Shown in Section A–A′.`)}><b>${h}</b><small>${st.storeys[k]} fl</small><span><button data-k="${k}" data-d="-1" aria-label="Lower ${z.short}">−</button><button data-k="${k}" data-d="1" aria-label="Taller ${z.short}">+</button></span></div>`}).join('');
  box.querySelectorAll('button').forEach(b=>b.onclick=()=>{const k=+b.dataset.k,n=st.storeys[k]+ +b.dataset.d;if(n<1)return;
    if(n*STOREY>CAP){say(`${ZONES[k].short} can't go above ${CAP} m (Sagrada Família).`);return}st.storeys[k]=n;save();renderHeights();draw()})}
function renderSum(){const box=$('nw-sum');if(!box)return;const s=score();
  const why=s.label==='Safe'?'Every Quiet cell is wrapped by Core and Collective, and every zone pair that can fit in the block has its distance.':s.label==='Close'?'Quiet is wrapped, but some zone pairs are closer than they need to be.':s.label==='Unsafe'?'A Quiet cell touches a louder zone or the street.':'No points yet.';
  box.innerHTML=`<span class="nw-badge ${s.label}" ${nt(s.label,why)}>${s.label}</span>${s.all6||!st.points.length?'':` <span class="nw-star" ${nt('Missing zones','A full network has all six zones, including at least one Fabrication & utilities.')}>missing zones</span>`}
  ${s.cant.length?`<p style="margin:8px 0 0;color:${BAD};font-size:12.5px">Except ${s.cant.join(', ')}: they need more room than the plot has.</p>`:''}
  <div class="nw-tiles">
    <div class="${s.ok===s.fit?'ok':'bad'}" ${nt('Distances',`${s.ok} of ${s.fit} zone pairs are at least as far apart as they need to be. Select a point to see its red links.`)}>${icon('pairs')}<b>${s.ok}/${s.fit}</b></div>
    <div class="${s.z2ok===s.z2?'ok':'wn'}" ${nt('Quiet wrapped',`${s.z2ok} of ${s.z2} Quiet cells touch only Core, Quiet or Collective.`)}>${icon('wrap')}<b>${s.z2ok}/${s.z2}</b></div>
    <div class="${s.low?'wn':''}" ${nt('Low rumble ◆',`${s.low} walls sit next to Fabrication or Industrial. Their sound is mostly low, and no tested wall controlled low sound.`)}>${icon('low')}<b>${s.low}</b></div>
    <div class="${s.cant.length?'bad':''}" ${nt("Can't fit",s.cant.length?`These need more distance than the plot has: ${s.cant.join(', ')}. Distance alone can't protect them.`:'Every zone pair can fit its distance in this plot.')}>${icon('cant')}<b>${s.cant.length}</b></div></div>`}
function renderList(){const box=$('nw-list');if(!box)return;
  box.innerHTML=STARTERS.map(sx=>`<li><button class="ld" data-s="${sx.id}" ${nt(sx.name+' (starter)',sx.tip+'\n'+mixTxt(sx.counts))}>${esc(sx.name)}<small>starter</small></button><span></span><span></span></li>`).join('')+
    saved.map((L,i)=>`<li><button class="ld" data-i="${i}" ${nt(L.name,`${mixTxt(L.counts)}\nSaved ${new Date(L.time).toLocaleString()}`)}>${esc(L.name)}<small>${new Date(L.time).toLocaleDateString()}</small></button><span class="nw-badge ${L.label}">${L.label}</span><button class="dl" data-del="${i}" aria-label="Delete ${esc(L.name)}">${icon('x',12)}</button></li>`).join('');
  box.querySelectorAll('[data-s]').forEach(b=>b.onclick=()=>loadStarter(STARTERS.find(s=>s.id===b.dataset.s)));
  box.querySelectorAll('[data-i]').forEach(b=>b.onclick=()=>{const L=saved[+b.dataset.i];st.points=L.points.map(p=>({...p}));st.counts=L.counts.slice();st.rules=Object.assign(draftRules(),L.rules||{});
    if(L.r0)st.r0=L.r0;if(L.spread)st.spread=L.spread;st.name=L.name;sel=null;commit();say(`Loaded ${L.name}.`)});
  box.querySelectorAll('[data-del]').forEach(b=>b.onclick=()=>{if(!b.classList.contains('arm')){b.classList.add('arm');b.textContent='Delete?';setTimeout(()=>{if(b.isConnected){b.classList.remove('arm');b.innerHTML=icon('x',12)}},3000);return}
    const L=saved.splice(+b.dataset.del,1)[0];storeSaved();renderList();say(`Deleted ${L.name}.`)})}
function saveLayer(){if(!st.points.length){say('Nothing to save yet.');return}const inp=$('nw-name'),s=score();
  const name=(inp.value||'').trim()||`Layer ${saved.length+1}`;
  saved.unshift({name,time:new Date().toISOString(),points:st.points.map(p=>({...p})),counts:countsNow(),rules:st.rules,r0:st.r0,spread:st.spread,label:s.label});
  if(!storeSaved()){saved.shift();say('This browser would not save it (storage full or blocked).');return}
  st.name=name;inp.value='';renderList();draw();say(`Saved ${name}.`)}
function renderInsp(){const box=$('nw-insp');if(!box)return;
  if(!sel){box.innerHTML='<p>Click a point or a wall on the plan.</p>';return}
  if(sel.type==='point'){const p=st.points[sel.i],z=Z(p.zone),c=G.cells[sel.i];
    const rows=ZONES.filter(o=>o.id!==p.zone&&NEED[p.zone][o.id]>0).map(o=>{const near=st.points.filter(q=>q.zone===o.id).map(q=>dist([q.x,q.y],[p.x,p.y]));const n=NEED[p.zone][o.id],d=near.length?Math.min(...near):null;
      return`<dt><i style="display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:5px;background:${o.col}"></i>${esc(o.short)}</dt><dd>${d==null?'—':`${Math.round(d)} m`} of ${n>999?'999+':Math.round(n)} m ${d==null?'':d>=n?'<span style="color:#6CFFAE">✓</span>':'<span style="color:'+BAD+'">✗</span>'}</dd>`}).join('');
    const rn=NEEDR[p.zone],rd=GRADE.length?railNear([p.x,p.y]).d:null;
    const railRow=rn&&rd!=null?`<dt>Rail</dt><dd>${Math.round(rd)} m of ${rn>999?'999+':Math.round(rn)} m ${rd>=rn?'<span style="color:#6CFFAE">✓</span>':'<span style="color:'+BAD+'">✗</span>'}</dd>`:'';
    box.innerHTML=`<dl class="nw-kv"><dt>Zone</dt><dd style="color:${z.col}" ${zoneTip(z)}>${esc(z.short)} · ${z.db[0]}–${z.db[1]}${z.plus?'+':''} dB</dd><dt>Cell</dt><dd>${c?Math.round(c.area):'—'} m² · ${height(z.id)} m tall</dd>${rows}${railRow}</dl>
      <div class="sel"><select id="nw-pz" aria-label="Change zone">${ZONES.map(o=>`<option value="${o.id}"${o.id===p.zone?' selected':''}>${o.id} · ${esc(o.short)}</option>`).join('')}</select><button id="nw-del">Delete</button></div>`+
      (p.zone===2?(()=>{const ex=exposed(sel.i);return ex.length?`<p style="color:${WARN}">Not wrapped: touches ${[...new Set(ex.map(e=>zl(e.i===sel.i?e.zj:e.zi)))].join(', ')}.</p>`:''})():'');
    $('nw-pz').onchange=e=>{p.zone=+e.target.value;commit()};
    $('nw-del').onclick=()=>{st.points.splice(sel.i,1);sel=null;commit()};return}
  const e=sel.e;box.innerHTML=`<dl class="nw-kv"><dt>Wall</dt><dd>${esc(zl(e.zi))} ↔ ${esc(zl(e.zj))} · ${e.len.toFixed(1)} m</dd><dt>Face</dt><dd>${esc(e.face.label)}${e.rule.star?' <span class="nw-star">*</span>':''}</dd></dl>`+
    sides(e).map(l=>`<dl class="nw-kv"><dt>${esc(l.side)}</dt><dd><b>${esc(l.verb)}</b><span class="nw-pill ${l.conf}">${conf(l.conf)}</span><br><span style="color:var(--mute)">${esc(l.ev)}</span></dd></dl>`).join('')+
    (e.low?`<p style="color:${WARN}">◆ ${LOW_NOTE}</p>`:'')}
function renderNeed(){const box=$('nw-need');if(!box)return;
  box.innerHTML=`<table class="nw-need"><thead><tr><th></th>${ZONES.map(z=>`<th ${nt(z.short)}><i style="background:${z.col}"></i>${z.id}</th>`).join('')}</tr></thead><tbody>`+
    ZONES.map(a=>`<tr><th ${nt(a.short)}><i style="background:${a.col}"></i>${a.id}</th>${ZONES.map(b=>{const m=NEED[a.id][b.id];return a.id===b.id||!m?'<td class="z">·</td>':`<td class="${m>DIAG?'far':''}" tabindex="0" ${nt(`${a.short} ↔ ${b.short}: ${m.toFixed(1)} m`,tipNeed(a.id,b.id))}>${m>999?'999+':m<10?m.toFixed(1):Math.round(m)}</td>`}).join('')}</tr>`).join('')+'</tbody></table>'+
    `<table class="nw-need"><tbody><tr><th ${nt('Railway','Ramal de Glòries, tracks at ground level. Draft level, set below.')}>Rail</th>${ZONES.map(z=>{const m=NEEDR[z.id];return!m?'<td class="z">·</td>':`<td class="${m>RAILMAX?'far':''}" tabindex="0" ${nt(`${z.short} ↔ rail: ${m.toFixed(1)} m`,`Rail ${st.railDb} dB, ${z.short} up to ${z.db[1]} dB: ${st.railDb-z.db[1]} dB to lose at ${st.spread} dB per doubling from ${st.r0} m. The farthest any spot in the plot is from the tracks: ${Math.round(RAILMAX)} m.`)}>${m>999?'999+':m<10?m.toFixed(1):Math.round(m)}</td>`}).join('')}</tr></tbody></table>
    <p>Metres each pair needs. Hover a number for the working. Red: more than the plot allows.</p>
    <div class="nw-seg"><span ${nt('Spreading','How fast sound fades with distance. 6 dB per doubling: a single source in the open. 3 dB: a long source such as a road.')}>Fades</span><button id="nw-sp6" aria-pressed="${st.spread===6}">6 dB</button><button id="nw-sp3" aria-pressed="${st.spread===3}">3 dB</button></div>
    <div class="ctl"><label for="nw-rail" ${nt('Railway level','Draft level of the Ramal de Glòries at the tracks.')}>Railway <span class="nw-star">*</span></label><output id="nw-rail-o">${st.railDb} dB</output><input type="range" id="nw-rail" min="60" max="100" step="1" value="${st.railDb}"></div>
    <div class="ctl"><label for="nw-r0" ${nt('Level measured at','Distance from a zone at which its dB range applies.')}>Level at</label><output id="nw-r0-o">${st.r0} m</output><input type="range" id="nw-r0" min="1" max="10" step="1" value="${st.r0}"></div>`;
  $('nw-sp6').onclick=()=>{st.spread=6;commit()};$('nw-sp3').onclick=()=>{st.spread=3;commit()};
  const r=$('nw-r0');r.oninput=()=>{$('nw-r0-o').textContent=r.value+' m'};r.onchange=()=>{st.r0=+r.value;commit()}
  const rl=$('nw-rail');rl.oninput=()=>{$('nw-rail-o').textContent=rl.value+' dB'};rl.onchange=()=>{st.railDb=+rl.value;commit()}}
function tipNeed(a,b){const n=need(a,b);return`${Z(n.src).short} up to ${Z(n.src).db[1]} dB, ${Z(n.rcv).short} up to ${Z(n.rcv).db[1]} dB: ${n.drop} dB to lose. The wall between them adds ${n.face>0?'+':''}${n.face.toFixed(1)} dB (${GROUP[n.src]} sounds in the tests). Losing ${(n.drop+n.face).toFixed(1)} dB at ${st.spread} dB per doubling from ${st.r0} m takes ${n.m.toFixed(1)} m.`}
function renderRules(){const box=$('nw-rules');if(!box)return;const keys=[];
  for(let a=1;a<=6;a++)for(let b=a;b<=6;b++)keys.push(pk(a,b));for(let a=1;a<=6;a++)keys.push('b-'+a);
  box.innerHTML=keys.map(k=>{const r=st.rules[k],[x,y]=k.startsWith('b-')?[+k.slice(2),null]:k.split('-').map(Number);const opts=[];
    for(const[fk,f]of Object.entries(FACES)){if(f.shape!=='curved')opts.push([fk+'|',f.label]);
      else if(y==null){opts.push([fk+'|out',f.label+', bulging out']);opts.push([fk+'|'+x,f.label+', bulging in'])}
      else if(x===y)opts.push([fk+'|'+x,f.label]);else{opts.push([fk+'|'+x,`${f.label}, into ${Z(x).short}`]);opts.push([fk+'|'+y,`${f.label}, into ${Z(y).short}`])}}
    const cur=r.face+'|'+(FACES[r.face].shape==='curved'?r.into:''),gap=y==null?null:Math.abs(mid(Z(x))-mid(Z(y)));
    return`<div class="nw-r"><span class="pr" ${nt(`${Z(x).short} ↔ ${y==null?'street edge':Z(y).short}`,(gap!=null?`Gap ${gap.toFixed(1)} dB. `:'')+(r.star?'Draft choice: ':'')+r.why)}>${dot(x)}${x}↔${y==null?'edge':dot(y)+y}${r.star?'<span class="nw-star">*</span>':''}${LOW.has(x)||LOW.has(y)?`<span style="color:${WARN}">◆</span>`:''}</span><select data-k="${k}" aria-label="Wall between ${zl(x)} and ${zl(y)}">${opts.map(([v,t])=>`<option value="${v}"${v===cur?' selected':''}>${esc(t)}</option>`).join('')}</select></div>`}).join('');
  box.querySelectorAll('select').forEach(s=>s.onchange=()=>{const k=s.dataset.k,[face,into]=s.value.split('|'),x=k.startsWith('b-')?+k.slice(2):+k.split('-')[0];
    st.rules[k]={face,into:into==='out'?'out':into?+into:x,star:false,why:'set by you'};commit()})}
function copyJson(){const out={name:st.name||null,units:'m',site:SITE,site_source:'site_block, Poblenou QGIS project; local metres, centred on UTM 31N 432398.06 4582805.65, turned 43.7°',rails:RAILS,rail_db:st.railDb,storey_m:STOREY,height_cap_m:CAP,heights_m:Object.fromEntries(ZONES.map(z=>[z.id,height(z.id)])),cut:st.cut,distance_model:{source:'louder zone top level',target:'quieter zone top level',spread_db_per_doubling:st.spread,r0_m:st.r0},
    points:st.points.map((p,i)=>({id:i,x:p.x,y:p.y,zone:p.zone})),
    cells:G.cells.map(c=>({point:c.i,zone:c.zone,area_m2:+c.area.toFixed(1),polygon:c.poly.map(p=>p.map(v=>+v.toFixed(2)))})),
    edges:G.edges.map(e=>({a:e.a.map(v=>+v.toFixed(2)),b:e.b.map(v=>+v.toFixed(2)),cells:e.boundary?[e.i]:[e.i,e.j],zones:e.boundary?[e.zi,'edge']:[e.zi,e.zj],length_m:+e.len.toFixed(2),face:e.rule.face,bulges_into:e.face.shape==='curved'?e.rule.into:null,low_sound:e.low,draft_choice:!!e.rule.star})),
    pairs:PR.map(q=>({a:q.i,b:q.j,distance_m:+q.d.toFixed(1),needs_m:+q.n.m.toFixed(1),ok:q.ok}))};
  navigator.clipboard.writeText(JSON.stringify(out,null,1)).then(()=>say('Network copied as JSON.'),()=>say('Copy was blocked by this browser.'))}

/* ---------------------------------------------------------------- guide */
const tourBox=document.createElement('div');tourBox.id='nw-tour';tourBox.hidden=true;tourBox.setAttribute('role','dialog');tourBox.setAttribute('aria-modal','true');tourBox.setAttribute('aria-label','How the network builder works');
tourBox.innerHTML='<div class="bk"></div><div class="bx"></div>';document.body.appendChild(tourBox);
const svgW=(w,h,inner)=>`<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img">${inner}</svg>`;
const zc=id=>Z(id).col;
function card(id){const z=Z(id);return`<div class="cd" style="--c:${z.col}"><h4>${esc(z.short)}</h4><div class="db">${z.db[0]}–${z.db[1]}${z.plus?'+':''} dB · ${esc(z.kind)}</div><p>${esc(z.what)}</p><p class="j">${esc(z.job)}</p></div>`}
function steps(){const n26=need(2,6).m,n25=need(2,5).m;return[
  {t:'One block, six kinds of sound',b:`<p>A city block can hold a bedroom and a rail hoist. They make very different sound. This builder helps you arrange them so loud activities don't spill into quiet ones.</p><p>You work on the real Poblenou plot (Pujades, Joan d'Àustria, Llull, Zamora), about ${Math.round(SW)} × ${Math.round(SH)} m. The Ramal de Glòries railway runs through it.</p>`,
    ill:svgW(300,170,`<path d="M74 10H226L262 46V124L226 160H74L38 124V46Z" fill="none" stroke="#5d5c62" stroke-dasharray="3 5"/>${[[110,60,1],[150,52,2],[190,70,3],[120,118,4],[170,120,5],[215,110,6]].map(([x,y,z])=>`<circle cx="${x}" cy="${y}" r="7" fill="${zc(z)}"/><text x="${x}" y="${y+3.5}" text-anchor="middle" font-size="9" font-weight="700" fill="#000">${z}</text>`).join('')}`)},
  {t:'The neighbourhood: Core, Quiet, Collective',b:`<p>Three zones make a neighbourhood. They sit in rings: the Core in the middle, Quiet homes around it, Collective life around those.</p><div class="cards">${card(1)}${card(2)}${card(3)}</div>`,
    ill:svgW(220,150,`<circle cx="110" cy="75" r="68" fill="${zc(3)}" opacity=".22" stroke="${zc(3)}"/><circle cx="110" cy="75" r="44" fill="${zc(2)}" opacity=".3" stroke="${zc(2)}"/><circle cx="110" cy="75" r="19" fill="${zc(1)}" opacity=".55" stroke="${zc(1)}"/><text x="110" y="79" text-anchor="middle" font-size="9" font-weight="700" fill="#000">CORE</text><text x="110" y="47" text-anchor="middle" font-size="9" fill="#fff">QUIET</text><text x="110" y="20" text-anchor="middle" font-size="9" fill="#fff">COLLECTIVE</text>`)},
  {t:'The district: Civic, Fabrication, Industrial',b:`<p>Three louder zones serve many neighbourhoods. They can sit anywhere in the network, but they need room.</p><div class="cards">${card(4)}${card(5)}${card(6)}</div>`},
  {t:'A point becomes a cell',b:`<p>Every point you place claims the ground that is closer to it than to any other point. That area is its cell (a Voronoi cell). Move a point and every cell around it reshapes.</p>`,
    ill:svgW(300,150,`<path d="M20 10H280V140H20Z" fill="none" stroke="#5d5c62" stroke-dasharray="3 5"/><path d="M120 10L135 70L20 95M135 70L200 85L210 10M200 85L190 140M135 70L120 140" fill="none" stroke="#F2F1EC"/>${[[70,45,1],[170,40,2],[245,60,3],[75,120,4],[160,110,3],[240,115,2]].map(([x,y,z])=>`<path d="" /><circle cx="${x}" cy="${y}" r="6" fill="${zc(z)}"/>`).join('')}`)},
  {t:'Where two cells meet, a wall forms',b:`<p>The edge between two cells becomes a wall. Its shape and material come from our Phase 1 tests in the 1:17 box, picked by how different the two zones are.</p>
    <div class="faces"><div>${svgW(90,26,'<path d="M5 13H85" stroke="#F2F1EC" stroke-width="1.6"/>')}<b>CARRY</b><span>Straight. Lets sound travel along it.</span></div>
    <div>${svgW(90,26,'<path d="M5 13l5-5 5 5 5-5 5 5 5-5 5 5 5-5 5 5 5-5 5 5 5-5 5 5 5-5 5 5 5-5 5 5" fill="none" stroke="#F2F1EC" stroke-width="1.6"/>')}<b>FADE</b><span>Zigzag. Sound dies away along it.</span></div>
    <div>${svgW(90,26,'<path d="M5 20Q45 0 85 20" fill="none" stroke="#F2F1EC" stroke-width="1.6"/>')}<b>PROJECT · FOCUS</b><span>Curved. Pushes sound out on the bulging side, gathers it on the hollow side.</span></div>
    <div>${svgW(90,26,`<path d="M5 13H85" stroke="${FOAM}" stroke-width="2.2"/>`)}<b>TRIM</b><span>Foam (cyan). Takes off the highest pitches.</span></div></div>`},
  {t:'Loud needs distance',b:`<p>The louder a neighbour, the further away it must be. When you choose a zone and move over the plan, red rings show where it would be too close.</p><p>Some pairs can't fit at all: Quiet and Industrial need about ${Math.round(n26)} m, more than the plot. The railway counts as a loud source too. Quiet and Fabrication need about ${Math.round(n25)} m. Distance alone can't protect Quiet from Industrial.</p>`,
    ill:svgW(300,130,`<circle cx="90" cy="65" r="55" fill="rgba(255,59,48,.08)" stroke="rgba(255,59,48,.5)"/><circle cx="90" cy="65" r="7" fill="${zc(5)}"/><circle cx="125" cy="60" r="7" fill="none" stroke="${BAD}" stroke-dasharray="2 2"/><circle cx="230" cy="70" r="7" fill="${zc(2)}"/><path d="M97 65H223" stroke="#F2F1EC" stroke-dasharray="3 3"/><text x="160" y="86" text-anchor="middle" font-size="10" fill="#cfcec8">${Math.round(n25)} m needed</text>`)},
  {t:'Is it safe?',b:`<p><b style="color:#6CFFAE">Safe</b> means every Quiet cell is wrapped by Core and Collective (never touching a loud zone or the street), and every pair that can fit in the block has its distance.</p><p><span style="color:${WARN}">◆</span> marks walls next to Fabrication or Industrial. Their sound is mostly low rumble, and no wall in the tests controlled it. That is the next thing to test on the 3 × 3 grid.</p>`},
  {t:'Build',b:`<p><b>Pick a zone and click the plan</b> to place it. Drag to move, click to inspect.</p><p><b>Safest layout</b> arranges your mix of zones. <b>Generate</b> picks a new random mix and makes it as safe as it can. <b>Starter layers</b> (Neighbourhood, Commercial, Industrial, Balanced) give you a place to begin.</p><p><b>Plan / Section</b> at the top of the drawing switches views. Drag the A and A′ handles in plan to move the cut. Set each zone's height under Heights.</p><p><b>Save</b> the ones you like. Hover any icon for help, and reopen this guide with ?.</p>`}]}
let tourAt=0;
function tour(i){const S=steps();tourAt=clamp(i,0,S.length-1);const s=S[tourAt],last=tourAt===S.length-1;
  tourBox.querySelector('.bx').innerHTML=`<div class="st">Step ${tourAt+1} of ${S.length}</div><h2>${s.t}</h2>${s.ill?`<div class="ill">${s.ill}</div>`:''}${s.b}
    <div class="nav"><div class="dots">${S.map((_,k)=>`<i class="${k===tourAt?'on':''}"></i>`).join('')}</div>${tourAt?'<button id="nw-tb">Back</button>':'<button id="nw-ts">Skip</button>'}<button class="go" id="nw-tn">${last?'Start building':'Next'}</button></div>`;
  tourBox.hidden=false;ttHide();
  const b=$('nw-tb');if(b)b.onclick=()=>tour(tourAt-1);const sk=$('nw-ts');if(sk)sk.onclick=endTour;
  $('nw-tn').onclick=()=>last?endTour():tour(tourAt+1);$('nw-tn').focus()}
function endTour(){tourBox.hidden=true;try{localStorage.setItem('sound-syntax-network-guide','seen')}catch(e){}}
tourBox.querySelector('.bk').onclick=endTour;
addEventListener('keydown',e=>{if(tourBox.hidden)return;if(e.key==='Escape')endTour();else if(e.key==='ArrowRight')$('nw-tn').click();else if(e.key==='ArrowLeft'&&tourAt)tour(tourAt-1);e.stopPropagation()},true);

function commit(){needTable();build();PR=pairs();
  if(sel&&sel.type==='edge'){const o=sel.e;sel=null;const m=G.edges.find(e=>e.i===o.i&&e.j===o.j);if(m)sel={type:'edge',e:m}}
  if(sel&&sel.type==='point'&&!st.points[sel.i])sel=null;
  save();draw();renderSum();renderInsp();renderNeed();renderRules();renderMix()}

/* ---------------------------------------------------------------- pointer */
const pos=ev=>{const r=cv.getBoundingClientRect();return[ev.clientX-r.left,ev.clientY-r.top]};
cv.addEventListener('pointerdown',ev=>{if(busy)return;const[x,y]=pos(ev);
  if(st.view==='section'){const r=sectionHit(x);if(r&&r.c>=0){sel={type:'point',i:r.c};renderInsp();draw()}return}
  const h=hit(x,y);cv.setPointerCapture(ev.pointerId);
  if(h&&h.type==='cut'){drag={cut:h.k,moved:false,x0:x,y0:y};return}
  if(h&&h.type==='point'){drag={i:h.i,moved:false,x0:x,y0:y};sel=h;ghost=null;renderInsp();draw();return}
  if(h&&h.type==='edge'){sel=h;renderInsp();draw();showTip(ev,h);return}
  const m=toM(x,y);if(!inside(m)){sel=null;renderInsp();draw();return}
  if(st.points.some(p=>dist([p.x,p.y],m)<1))return;
  st.points.push({x:+m[0].toFixed(2),y:+m[1].toFixed(2),zone:st.zone});st.counts=countsNow();sel={type:'point',i:st.points.length-1};ghost=null;commit()});
cv.addEventListener('pointermove',ev=>{const[x,y]=pos(ev);
  if(st.view==='section'){const r=sectionHit(x);cv.style.cursor=r&&r.c>=0?'pointer':'default';showTip(ev,r?{type:'run',r}:null);return}
  if(drag&&drag.cut){drag.moved=true;const m=toM(x,y);st.cut[drag.cut]=[clamp(m[0],-30,SW+30),clamp(m[1],-30,SH+30)];draw();return}
  if(drag){if(!drag.moved&&Math.hypot(x-drag.x0,y-drag.y0)<3)return;drag.moved=true;const m=toM(x,y);
    if(inside(m)){st.points[drag.i].x=+m[0].toFixed(2);st.points[drag.i].y=+m[1].toFixed(2);build();PR=pairs();draw();renderInsp()}return}
  const h=hit(x,y),m=toM(x,y);cv.style.cursor=h?(h.type==='edge'?'pointer':'grab'):'crosshair';
  ghost=!h&&ev.pointerType==='mouse'&&inside(m)?m:null;hover=h;draw();showTip(ev,h)});
const end=()=>{if(drag){if(drag.cut)save();else if(drag.moved)commit();drag=null}};
cv.addEventListener('pointerup',end);cv.addEventListener('pointercancel',end);
cv.addEventListener('pointerleave',()=>{hover=null;ghost=null;tip.hidden=true;draw()});
addEventListener('keydown',ev=>{if(host.hidden||!tourBox.hidden||!sel||sel.type!=='point'||/SELECT|INPUT|TEXTAREA/.test(document.activeElement.tagName))return;
  if(ev.key==='Delete'||ev.key==='Backspace'){ev.preventDefault();st.points.splice(sel.i,1);sel=null;commit()}});

needTable();build();PR=pairs();
new ResizeObserver(()=>{if(!host.hidden)fit()}).observe(host);
let seenGuide=false;try{seenGuide=localStorage.getItem('sound-syntax-network-guide')==='seen'}catch(e){}
PAGES.network={view,drag:null,
  show(){host.hidden=false;document.body.classList.add('pg-net');text();fit();if(!seenGuide){seenGuide=true;tour(0)}},
  hide(){host.hidden=true;tip.hidden=true;ttHide();tourBox.hidden=true;document.body.classList.remove('pg-net')},
  trackers(){return[]},
  tick(){}};
resize();
})();
