"use strict";
/* Builder > Voronoi builder: Voronoi cells drawn as a steel pole frame. Start from a random cell (about 7 x 7 x 5 m)
   with a chosen number of faces, then change it by clicking: grow a new cell off an outside face (the two cells share
   that face), poke a face (adds a joint out or in and turns the face into triangles), draw a pole between two joints
   of a face, drag a joint, skin a face with a façade from the surface tests (foam is shown as the project's fiberglass cloth) or remove poles and joints.
   Joints on the ground stay on it and get a base plate. Mirror copies the whole frame across a vertical plane;
   Jitter moves every joint a little. Hover for pole lengths, angles between faces, face sides and cell volumes.
   Skin numbers: Phase 1 surface tests, far receiver vs the bare corridor, clean runs only (tests #20-#82).
   Lengths are in metres. Shapes are kept in this browser. */
(()=>{
const view=makeView([5.2,3.8,6.2],[0,.8,0]);view.controls.enablePan=true;view.controls.screenSpacePanning=true;   /* Shift + drag (or right drag) pans */
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const GROUND=.02;   /* joints within 2 cm of the ground count as on it */

/* ---------------------------------------------------------------- vector helpers */
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],add=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]],mul=(a,s)=>[a[0]*s,a[1]*s,a[2]*s];
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const len=a=>Math.hypot(a[0],a[1],a[2]),unit=a=>{const l=len(a)||1;return[a[0]/l,a[1]/l,a[2]/l]};
const r4=x=>+x.toFixed(4);
const rngOf=s=>()=>{s|=0;s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};

/* ---------------------------------------------------------------- skins: the façades from the surface tests. Foam stands in for the
   project's cloth, so it is drawn as fiberglass cloth */
const FX={
  'straight-plastic':{high:2.30,mid:1.89,low:2.41,runs:1},'straight-foam':{high:1.64,mid:2.26,low:2.29,runs:3},
  'zigzag-plastic':{high:-0.38,mid:2.05,low:2.50,runs:3},'zigzag-foam':{high:-1.91,mid:2.18,low:2.30,runs:3},
  'convex-plastic':{high:0.51,mid:2.65,low:2.84,runs:2},'convex-foam':{high:0.46,mid:2.00,low:2.57,runs:3},
  'concave-foam':{high:1.52,mid:1.84,low:1.97,runs:3}};   /* concave plastic: no clean runs */
const SKINS={
  plastic:{label:'Plastic',col:0xEFEDE8,fx:'straight-plastic',kind:'plastic'},
  foam:{label:'Foam',col:0xE6E0D0,fx:'straight-foam',kind:'cloth'},
  'zigzag-plastic':{label:'Zigzag plastic',col:0xEFEDE8,fx:'zigzag-plastic',kind:'plastic',zig:true},
  'zigzag-foam':{label:'Zigzag foam',col:0xE6E0D0,fx:'zigzag-foam',kind:'cloth',zig:true},
  'convex-plastic':{label:'Convex plastic',col:0xEFEDE8,fx:'convex-plastic',kind:'plastic',bulge:1},
  'convex-foam':{label:'Convex foam',col:0xE6E0D0,fx:'convex-foam',kind:'cloth',bulge:1},
  'concave-plastic':{label:'Concave plastic',col:0xEFEDE8,fx:null,kind:'plastic',bulge:-1},
  'concave-foam':{label:'Concave foam',col:0xE6E0D0,fx:'concave-foam',kind:'cloth',bulge:-1},
  glass:{label:'Glass',col:0xA9D8FF,fx:null,kind:'glass'},'zigzag-glass':{label:'Zigzag glass',col:0xA9D8FF,fx:null,kind:'glass',zig:true},
  'convex-glass':{label:'Convex glass',col:0xA9D8FF,fx:null,kind:'glass',bulge:1},'concave-glass':{label:'Concave glass',col:0xA9D8FF,fx:null,kind:'glass',bulge:-1},   /* glass: not tested */
  green:{label:'Green wall',col:0x4F8F3A,fx:null,kind:'green'},'zigzag-green':{label:'Zigzag green',col:0x4F8F3A,fx:null,kind:'green',zig:true},
  'convex-green':{label:'Convex green',col:0x4F8F3A,fx:null,kind:'green',bulge:1},'concave-green':{label:'Concave green',col:0x4F8F3A,fx:null,kind:'green',bulge:-1}};   /* planted living wall: not tested */
/* the skin picker is material x shape; flat skins keep their old keys */
const skinKey=(shape,mat)=>shape==='flat'?mat:shape+'-'+mat;
const ZIG={period:.6,fold:90};   /* zigzag skins fold every 0.3 m; 90° between folds, like the tested zigzag. Each face keeps its own fold angle (a) and direction (r) */
const zigDepth=a=>ZIG.period/2/Math.tan((a==null?ZIG.fold:a)*Math.PI/360);

/* ---------------------------------------------------------------- state: joints V, cells C = [{F:[{v:[joint ids], skin}]}] */
let SND=null;   /* sound in the cluster, attached at the end (cluster-sound.js) */
const KEY='sound-syntax-voronoi-v2',SKEY='sound-syntax-voronoi-saved-v1',CKEY='sound-syntax-voronoi-clusters-v1',NKEY='sound-syntax-voronoi-networks-v1';
/* zones (user): each makes its own random clusters from a recipe, pods per type. Defaults are drafts from the user's rules
   (a neighbourhood is Core, Quiet and Collective, with a core for every 6 homes); Commercial is a guess to be corrected */
const ZONES={neigh:{label:'Neighbourhood',want:{core:2,quiet:12,collective:3},n:6},comm:{label:'Commercial',want:{collective:3,civic:1,fab:2},n:2},
  prod:{label:'Production',want:{fab:2,industrial:2,collective:1},n:2},civic:{label:'Civic',want:{civic:2,collective:3,core:1},n:1}};
const st={genFill:40,zones:JSON.parse(JSON.stringify(ZONES)),netSlope:12,netPathW:1.5,genC:4,autoCentre:true,clu:{maxSlope:12,paths:'route',bridgeW:1.5,fit:true,n:25,want:{core:1,quiet:18,collective:3,civic:1,fab:1,industrial:1},seeds:'even',gap:1,seed:1,use:{},units:[]},genMethod:'snake',genN:20,maxH:30,spacing:8,genClear:true,ctx:{streets:true,rail:true,buildings:true},mode:'unit',net:[],netSrc:'random',gap:4,netTool:'add',even:.5,jag:.4,lean:0,leanDir:0,roof:'peaked',roofAng:30,roofDir:0,W:7,D:7,H:5,vol:250,vmode:'persp',vstyle:'dark',dims:true,secAxis:'front',secPos:.5,show:{poles:true,joints:true,skins:true,floors:true,people:true,grid:true},minFloor:15,minWidth:2.5,storey:2.5,minClear:2.2,snap:true,items:[],add:'person',rot:0,nf:10,seed:1,tool:'move',h:.5,mat:'foam',shape:'flat',steep:.5,fold:90,turn:0,grow:5,vary:.5,tri:true,lock:true,jit:.4,V:[],C:[]};
try{const s=JSON.parse(localStorage.getItem(KEY)||'null');if(s&&Array.isArray(s.V)&&Array.isArray(s.C))Object.assign(st,s);
  else{const o=JSON.parse(localStorage.getItem('sound-syntax-voronoi-v1')||'null');if(o&&Array.isArray(o.V)&&Array.isArray(o.F)){st.V=o.V;st.C=[{F:o.F.map(f=>({v:f.v,skin:f.skin?'fabric':null}))}]}}}catch(e){}
const toFoam=C=>(C||[]).forEach(c=>c.F.forEach(f=>{if(f.skin==='fabric')f.skin='foam'}));toFoam(st.C);if(st.mat==='fabric')st.mat='foam';if(!['plastic','foam','glass','green'].includes(st.mat)){const[x,y]=st.mat.split('-');if(y){st.shape=x;st.mat=y}else st.mat='foam'}
if(!['flat','zigzag','convex','concave'].includes(st.shape)||!SKINS[skinKey(st.shape,st.mat)]){st.shape='flat';if(!['plastic','foam','glass','green'].includes(st.mat))st.mat='foam'}   /* a saved pick that no longer exists */   /* fabric was merged into foam */
const KEEP_ITEMS=['person','floor','tree','grass'];st.items=(st.items||[]).filter(it=>KEEP_ITEMS.includes(it.type));if(!KEEP_ITEMS.includes(st.add))st.add='person';   /* doors, windows and stairs were removed */
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(st))}catch(e){}};
let saved=[];try{saved=JSON.parse(localStorage.getItem(SKEY)||'[]')||[]}catch(e){saved=[]}saved.forEach(x=>toFoam(x.C));
/* named clusters (user): [{name, time, clu}], kept like the saved shapes (and in the database with serve.py) */
let savedClu=[];try{savedClu=JSON.parse(localStorage.getItem(CKEY)||'[]')||[]}catch(e){savedClu=[]}
/* named networks (user): [{name, time, net}] */
let savedNet=[];try{savedNet=JSON.parse(localStorage.getItem(NKEY)||'[]')||[]}catch(e){savedNet=[]}
const storeNet=()=>{try{localStorage.setItem(NKEY,JSON.stringify(savedNet));return true}catch(e){return false}};
const storeClu=()=>{try{localStorage.setItem(CKEY,JSON.stringify(savedClu));return true}catch(e){return false}};
const whereSaved=()=>window.STORE&&STORE.server?(STORE.error?`<span style="color:#FF5A5A">Database not reachable (${esc(STORE.error)}): saved in this browser for now</span>`:'Saved to the database (sound-syntax.db)'):'Saved in this browser only. Start serve.py to keep it in the database.';
/* editing the program's examples (user): an edit replaces the example in place (same name and card) and can be restored;
   an example can be hidden from the library, clusters and fill pods. Kept like the saved shapes (and in the database) */
const XKEY='sound-syntax-voronoi-exedits-v1',EX_ORIG=(window.VB_EXAMPLES||[]).slice();
let exOv={edits:{},hidden:[]};try{exOv=Object.assign(exOv,JSON.parse(localStorage.getItem(XKEY)||'{}'))}catch(e){}
const applyEx=()=>{window.VB_EXAMPLES=EX_ORIG.filter(e=>!exOv.hidden.includes(e.name)).map(e=>exOv.edits[e.name]?{...e,...exOv.edits[e.name],edited:true}:e)};applyEx();
const storeEx=()=>{applyEx();try{localStorage.setItem(XKEY,JSON.stringify(exOv));return true}catch(e){return false}};
function saveOverExample(){const n=st.exFrom;if(!n||!EX_ORIG.some(e=>e.name===n))return;const type=($('vb-ptype')||{}).value||podOf(EX_ORIG.find(e=>e.name===n));
  exOv.edits[n]={type,time:new Date().toISOString(),V:clone(st.V),C:clone(st.C),items:clone(st.items)};if(!storeEx()){hint('Not saved: this browser is out of space.');return}hint(`Saved over the example "${n}".`);text()}
const storeSaved=()=>{try{localStorage.setItem(SKEY,JSON.stringify(saved));return true}catch(e){return false}};
let undo=[];const keep=()=>{undo.push(JSON.stringify({V:st.V,C:st.C,items:st.items,net:st.net}));if(undo.length>60)undo.shift()};

/* ---------------------------------------------------------------- face helpers */
const centroidOf=v=>v.reduce((a,i)=>add(a,mul(st.V[i],1/v.length)),[0,0,0]);
/* Newell normal (length = 2 x area), so it works for faces that are no longer flat */
const newell=v=>{const n=[0,0,0];v.forEach((i,k)=>{const a=st.V[i],b=st.V[v[(k+1)%v.length]];n[0]+=(a[1]-b[1])*(a[2]+b[2]);n[1]+=(a[2]-b[2])*(a[0]+b[0]);n[2]+=(a[0]-b[0])*(a[1]+b[1])});return n};
const normalOf=v=>unit(newell(v)),areaOf=v=>len(newell(v))/2;
const sig=v=>v.slice().sort((a,b)=>a-b).join(',');
const cellCentre=c=>{const s=new Set();c.F.forEach(f=>f.v.forEach(i=>s.add(i)));return centroidOf([...s])};
const volume=c=>{let v=0;for(const f of c.F){const o=centroidOf(f.v);f.v.forEach((a,k)=>{const b=f.v[(k+1)%f.v.length];v+=dot(o,cross(st.V[a],st.V[b]))/6})}return Math.abs(v)};
/* point every face of a cell away from its centre */
const orient=c=>{const o=cellCentre(c);for(const f of c.F)if(dot(normalOf(f.v),sub(centroidOf(f.v),o))<0)f.v.reverse()};
/* the same face in another cell (shared wall), as [cell, face] */
const twinOf=(ci,fi)=>{const s=sig(st.C[ci].F[fi].v);for(let c=0;c<st.C.length;c++){if(c===ci)continue;const j=st.C[c].F.findIndex(f=>sig(f.v)===s);if(j>=0)return[c,j]}return null};
/* replace a face with smaller faces (same direction); its twin in the neighbouring cell gets them reversed */
function replaceFace(ci,fi,polys){const f=st.C[ci].F[fi],tw=twinOf(ci,fi);
  st.C[ci].F.splice(fi,1,...polys.map(v=>({...f,v})));
  if(tw){const g=st.C[tw[0]].F[tw[1]];st.C[tw[0]].F.splice(tw[1],1,...polys.map(v=>({...g,v:v.slice().reverse()})))}}
function edges(){const E=new Map();st.C.forEach((c,ci)=>c.F.forEach((f,fi)=>f.v.forEach((a,k)=>{const b=f.v[(k+1)%f.v.length],key=a<b?a+'|'+b:b+'|'+a;
  if(!E.has(key))E.set(key,{a:Math.min(a,b),b:Math.max(a,b),f:[]});E.get(key).f.push([ci,fi])})));return[...E.values()]}
/* angle between two faces of the same cell at a pole, measured through the inside of the cell */
function dihedral(e){for(let ci=0;ci<st.C.length;ci++){const fs=e.f.filter(x=>x[0]===ci);if(fs.length<2)continue;
  const v1=st.C[ci].F[fs[0][1]].v,v2=st.C[ci].F[fs[1][1]].v,n1=normalOf(v1),n2=normalOf(v2),a=Math.acos(clamp(dot(n1,n2),-1,1))*180/Math.PI;
  return dot(n1,sub(centroidOf(v2),st.V[e.a]))<=1e-9?180-a:180+a}return null}
const onGround=i=>st.V[i][2]<GROUND;

/* ---------------------------------------------------------------- a random Voronoi cell: a box cut by the bisector planes
   between the centre and nf neighbours spread over a sphere */
function cutFaces(F,n,d){const out=[],cap=[],s=p=>dot(n,p)-d,E=1e-9;
  for(const P of F){const q=[];
    for(let k=0;k<P.length;k++){const A=P[k],B=P[(k+1)%P.length],sa=s(A),sb=s(B);
      if(sa<=E)q.push(A);if(Math.abs(sa)<=E)cap.push(A);
      if((sa<-E&&sb>E)||(sa>E&&sb<-E)){const t=sa/(sa-sb),X=add(A,mul(sub(B,A),t));q.push(X);cap.push(X)}}
    if(q.length>=3)out.push(q)}
  const u=[];for(const p of cap)if(!u.some(q=>len(sub(p,q))<1e-7))u.push(p);
  if(u.length>=3){const c=u.reduce((a,p)=>add(a,mul(p,1/u.length)),[0,0,0]),ax=sub(u[0],c),ay=cross(n,ax),ang=p=>{const v=sub(p,c);return Math.atan2(dot(v,ay),dot(v,ax))};
    u.sort((a,b)=>ang(a)-ang(b));out.push(u)}
  return out}
/* rules every new cell must meet*: a flat ground floor of at least minFloor m² and minWidth m across, with Min clear
   headroom over at least 60% of it. A shape that fails moves on to the next variation of the same seed */
const HEAD_SHARE=.6;
/* convex outline area and narrowest width of points in plan */
function hull2(pts){pts=pts.slice().sort((p,q)=>p[0]-q[0]||p[1]-q[1]);const cr=(o,a,b)=>(a[0]-o[0])*(b[1]-o[1])-(a[1]-o[1])*(b[0]-o[0]),lo=[],hi=[];
  for(const p of pts){while(lo.length>1&&cr(lo[lo.length-2],lo[lo.length-1],p)<=0)lo.pop();lo.push(p)}
  for(const p of pts.slice().reverse()){while(hi.length>1&&cr(hi[hi.length-2],hi[hi.length-1],p)<=0)hi.pop();hi.push(p)}return lo.slice(0,-1).concat(hi.slice(0,-1))}
function widthOf(P){let w=Infinity;P.forEach((a,k)=>{const b=P[(k+1)%P.length],e=unit([b[0]-a[0],b[1]-a[1],0]),n=[-e[1],e[0]];const d=P.map(p=>(p[0]-a[0])*n[0]+(p[1]-a[1])*n[1]);w=Math.min(w,Math.max(...d)-Math.min(...d))});return w}
const levelArea=(F,z)=>{const pts=[];for(const P of F)P.forEach((A,k)=>{const B=P[(k+1)%P.length];if((A[2]-z)*(B[2]-z)<0){const t=(z-A[2])/(B[2]-A[2]);pts.push([A[0]+(B[0]-A[0])*t,A[1]+(B[1]-A[1])*t])}});return pts.length>2?area2(hull2(pts)):0};
/* the raw cell for a seed variation: a box cut by nf bisector planes from one fixed sequence, so one more face adds one
   cut and keeps the rest. Each cut is the best spread of 8 random directions and only counts if it makes a face */
function rawCell(seed){const rnd=rngOf(seed),B=1.8,c=[[-B,-B,-B],[B,-B,-B],[B,B,-B],[-B,B,-B],[-B,-B,B],[B,-B,B],[B,B,B],[-B,B,B]];
  let F=[[0,3,2,1],[4,5,6,7],[0,1,5,4],[1,2,6,5],[2,3,7,6],[3,0,4,7]].map(f=>f.map(i=>c[i]));
  const used=[];for(let tries=0;used.length<st.nf&&tries<400;tries++){
    let best=null,bs=-1;for(let k=0;k<1+Math.round(st.even*15);k++){   /* Even: more candidates, better spread, faces of similar size */const z=rnd()*2-1,a=rnd()*6.283,r=Math.sqrt(1-z*z),dd=[r*Math.cos(a),r*Math.sin(a),z],sp=used.length?Math.min(...used.map(u=>1-dot(u,dd))):1;if(sp>bs){bs=sp;best=dd}}
    const d=mul(best,2*(1+(rnd()-.5)*1.2*st.jag)),n0=F.length,   /* Jagged: cuts at more varied depths */G=cutFaces(F,d,dot(d,d)/2),cap=G.length&&G[G.length-1].every(p=>Math.abs(dot(d,p)-dot(d,d)/2)<1e-6);
    if(cap&&G.length>=n0-2){F=G;used.push(best)}}
  return F}
/* stretch to 7 x 7 x 5 m standing on z = 0 */
/* size targets (user): W x D x H set the proportions, then the cell is scaled to hold the target volume, so the volume
   wins and the outer box can end up bigger or smaller than W x D x H. Grow doesn't use them (user) */
const fitBox=F=>{const all=F.flat(),lo=[0,1,2].map(a=>Math.min(...all.map(p=>p[a]))),hi=[0,1,2].map(a=>Math.max(...all.map(p=>p[a]))),S=[st.W,st.D,st.H];
  return F.map(P=>P.map(p=>[(p[0]-lo[0])/(hi[0]-lo[0])*S[0]-S[0]/2,(p[1]-lo[1])/(hi[1]-lo[1])*S[1]-S[1]/2,(p[2]-lo[2])/(hi[2]-lo[2])*S[2]]))};
/* volume of a convex cell given as polygons, from its centre */
const polyVol=F=>{const all=F.flat(),c=all.reduce((a,p)=>add(a,mul(p,1/all.length)),[0,0,0]);let v=0;for(const P of F)for(let k=1;k+1<P.length;k++)v+=Math.abs(dot(sub(P[0],c),cross(sub(P[k],c),sub(P[k+1],c))))/6;return v};
const toVolume=F=>{const v=polyVol(F);if(!(st.vol>0)||!v)return F;const s=Math.cbrt(st.vol/v);return F.map(P=>P.map(p=>[p[0]*s,p[1]*s,p[2]*s]))};
/* cut the bottom off level, as low as the rules allow; null if no level works */
/* Form character (user): roof type and lean. Roofs are cut in metres, after the cell is stretched to W x D x H, so
   their angles stay true (the later scaling to the volume is the same in every direction) */
function roofCut(F){const zs=F.flat().map(p=>p[2]),z0=Math.min(...zs),z1=Math.max(...zs),h=z1-z0,dir=st.roofDir*Math.PI/180,a=st.roofAng*Math.PI/180;
  if(st.roof==='flat')return cutFaces(F,[0,0,1],z0+.85*h);
  if(st.roof==='sloped'){const n=[Math.sin(a)*Math.cos(dir),Math.sin(a)*Math.sin(dir),Math.cos(a)];return cutFaces(F,n,dot(n,[0,0,z0+.8*h]))}   /* falls toward Roof direction */
  let G=F;const apex=[0,0,z1];for(let k=0;k<4;k++){const f=dir+k*Math.PI/2,n=[Math.sin(a)*Math.cos(f),Math.sin(a)*Math.sin(f),Math.cos(a)];const H=cutFaces(G,n,dot(n,apex));if(H.length>=4)G=H}
  return G}   /* peaked: four planes at Roof angle from level, meeting at the top */
/* lean: shear the cell so the top moves toward Lean direction; the ground floor stays, and the volume doesn't change */
const leanPts=(p,base)=>{const t=Math.tan(st.lean*Math.PI/180),d=st.leanDir*Math.PI/180,z=p[2]-(base||0);return[p[0]+t*z*Math.cos(d),p[1]+t*z*Math.sin(d),p[2]]};
function withFloor(F){const zs=F.flat().map(p=>p[2]),z0=Math.min(...zs),z1=Math.max(...zs);
  for(let f=.06;f<=.5;f+=.02){const zc=z0+f*(z1-z0),G=toVolume(roofCut(fitBox(cutFaces(F,[0,0,-1],-zc)))).map(P=>P.map(q=>leanPts(q))),base=G.find(P=>P.every(p=>Math.abs(p[2])<1e-6));if(!base)continue;
    const A=area2(base),W=widthOf(hull2(base));if(A<st.minFloor||W<st.minWidth)continue;
    if(levelArea(G,st.minClear)<HEAD_SHARE*A)continue;return{F:G,A,W}}
  return null}
function newCell(){let got=null;for(let v=0;v<40&&!got;v++)got=withFloor(rawCell(st.seed*7919+v*104729));
  if(!got)got={F:toVolume(roofCut(fitBox(rawCell(st.seed*7919)))).map(P=>P.map(q=>leanPts(q))),A:0,W:0};   /* nothing passed: keep the plain cell */
  const V=[],id=p=>{let i=V.findIndex(q=>len(sub(p,q))<1e-6);if(i<0){V.push(p);i=V.length-1}return i};
  const faces=got.F.map(P=>{const v=[];for(const p of P){const i=id(p);if(v[v.length-1]!==i)v.push(i)}if(v.length>1&&v[0]===v[v.length-1])v.pop();return v}).filter(v=>v.length>=3);
  st.V=V.map(p=>[r4(p[0]),r4(p[1]),r4(Math.max(0,p[2]))]);
  st.C=[{F:faces.map(v=>({v,skin:null}))}];orient(st.C[0]);undo=[];
  st.items=(st.items||[]).filter(it=>it.type!=='floor'||it.c<st.C.length);   /* floors of cells that are gone go too */
  return got.A>0}

/* ---------------------------------------------------------------- edits */
function grow(ci,fi){if(twinOf(ci,fi))return'That face is already shared by two cells. Pick an outside face.';
  const f=st.C[ci].F[fi],P=f.v,c=centroidOf(P),n=normalOf(P),rnd=Math.random,vr=st.vary;keep();
  /* the new cell: the face pushed out by Length, scaled, shifted and tilted at random by Variation* */
  const t1=unit(cross(n,Math.abs(n[2])<.9?[0,0,1]:[1,0,0])),t2=cross(n,t1),sc=1+(rnd()-.5)*.9*vr,sh=add(mul(t1,(rnd()-.5)*3*vr),mul(t2,(rnd()-.5)*3*vr)),d=st.grow*(1+(rnd()-.5)*.5*vr);
  const top=P.map(i=>{const p=st.V[i],q=add(add(add(c,mul(sub(p,c),sc)),mul(n,d+(rnd()-.5)*1.6*vr)),add(sh,add(mul(t1,(rnd()-.5)*1.4*vr),mul(t2,(rnd()-.5)*1.4*vr))));
    const jg=(rnd()-.5)*1.6*st.jag;q[0]+=jg*n[0];q[1]+=jg*n[1];q[2]+=jg*n[2];   /* Jagged: joints at uneven depths */
    q[2]=Math.max(0,q[2]);if(onGround(i)&&st.lock&&n[2]<.5)q[2]=0;st.V.push(q.map(r4));return st.V.length-1});
  formGrown(P,top);
  const F=[{v:P.slice().reverse(),skin:null}];
  P.forEach((a,k)=>{const b=P[(k+1)%P.length],A=top[k],B=top[(k+1)%P.length];
    if(st.tri){if(rnd()<.5)F.push({v:[a,b,B],skin:null},{v:[a,B,A],skin:null});else F.push({v:[a,b,A],skin:null},{v:[b,B,A],skin:null})}   /* one diagonal per side, either way */
    else F.push({v:[a,b,B,A],skin:null})});
  const cell={F:F.concat([{v:top.slice(),skin:null}])};orient(cell);
  st.C.push(cell);if(st.roof==='peaked')peakGrown(cell,top);return null}
/* Form character on a grown cell: lean shears its new joints; flat and sloped roofs level or tilt its upper joints */
function formGrown(P,top){const t=Math.tan(st.lean*Math.PI/180),d=st.leanDir*Math.PI/180,zb=Math.min(...P.map(i=>st.V[i][2]));
  for(const i of top){const p=st.V[i];p[0]+=t*(p[2]-zb)*Math.cos(d);p[1]+=t*(p[2]-zb)*Math.sin(d)}
  if(st.roof==='peaked')return;const zs=top.map(i=>st.V[i][2]).sort((a,b)=>a-b),med=zs[Math.floor(zs.length/2)],up=top.filter(i=>st.V[i][2]>=med&&st.V[i][2]>GROUND);if(!up.length)return;
  const lvl=up.reduce((s,i)=>s+st.V[i][2],0)/up.length,cx=up.reduce((s,i)=>s+st.V[i][0],0)/up.length,cy=up.reduce((s,i)=>s+st.V[i][1],0)/up.length,a=Math.tan(st.roofAng*Math.PI/180),rd=st.roofDir*Math.PI/180;
  for(const i of up){const p=st.V[i];p[2]=Math.max(0,st.roof==='flat'?lvl:lvl-a*((p[0]-cx)*Math.cos(rd)+(p[1]-cy)*Math.sin(rd)))}}
/* peaked: the highest face of the new cell gets a point, raised at Roof angle */
function peakGrown(cell,top){const tops=new Set(top);let best=-1,bz=-1e9;cell.F.forEach((f,k)=>{if(!f.v.every(i=>tops.has(i)))return;const z=centroidOf(f.v)[2];if(z>bz){bz=z;best=k}});
  if(best<0){cell.F.forEach((f,k)=>{const z=centroidOf(f.v)[2];if(z>bz&&normalOf(f.v)[2]>.2){bz=z;best=k}})}if(best<0)return;
  const f=cell.F[best],c=centroidOf(f.v),r=Math.sqrt(areaOf(f.v)/Math.PI),pk=add(c,mul(normalOf(f.v),r*Math.tan(st.roofAng*Math.PI/180)));
  st.V.push(pk.map(r4));const id=st.V.length-1;cell.F.splice(best,1,...f.v.map((a,k)=>({v:[a,f.v[(k+1)%f.v.length],id],skin:null})))}
function poke(ci,fi){const f=st.C[ci].F[fi],c=centroidOf(f.v),p=add(c,mul(normalOf(f.v),st.h*Math.sqrt(areaOf(f.v))*.6));p[2]=Math.max(0,p[2]);keep();
  st.V.push(p.map(r4));const n=st.V.length-1;replaceFace(ci,fi,f.v.map((a,k)=>[a,f.v[(k+1)%f.v.length],n]))}
function split(a,b){for(let ci=0;ci<st.C.length;ci++){const fi=st.C[ci].F.findIndex(f=>{const i=f.v.indexOf(a),j=f.v.indexOf(b),m=f.v.length;return i>=0&&j>=0&&(i-j+m)%m!==1&&(j-i+m)%m!==1});
    if(fi<0)continue;const v=st.C[ci].F[fi].v,m=v.length,i=v.indexOf(a),j=v.indexOf(b),A=[],B=[];
    for(let k=i;;k=(k+1)%m){A.push(v[k]);if(k===j)break}for(let k=j;;k=(k+1)%m){B.push(v[k]);if(k===i)break}
    keep();replaceFace(ci,fi,[A,B]);return true}return false}
/* the clicked side decides which way a convex or concave skin bulges; its twin is marked so it isn't drawn twice */
function skinFace(ci,fi){keep();const f=st.C[ci].F[fi],k=skinKey(st.shape,st.mat),same=f.skin===k&&(!SKINS[k].bulge||f.d===st.steep)&&(!SKINS[k].zig||(f.a===st.fold&&(f.r||0)===st.turn)),to=same?null:k,tw=twinOf(ci,fi);
  setSkin(f,tw&&st.C[tw[0]].F[tw[1]],to)}
/* put skin k (or none) on a face and its twin, with the panel's steepness or fold settings */
function setSkin(f,g,k){const sk=k&&SKINS[k];f.skin=k;f.d=sk&&sk.bulge?st.steep:undefined;f.a=sk&&sk.zig?st.fold:undefined;f.r=sk&&sk.zig?st.turn:undefined;delete f.tw;
  if(g){g.skin=k;g.d=f.d;g.a=f.a;g.r=f.r;if(k)g.tw=true;else delete g.tw}}
/* tidy after a removal: drop repeated joints and spikes (x, y, x), faces under 3 joints, faces that cover each other,
   cells with under 4 faces, then joints nothing uses */
function clean(){selJ=null;selF=[];selI=null;for(const c of st.C){const out=[];
    for(const f of c.F){let v=f.v.slice(),ch=true;
      while(ch&&v.length>=3){ch=false;
        for(let k=0;k<v.length;k++){if(v[k]===v[(k+1)%v.length]){v.splice(k,1);ch=true;break}}
        if(!ch)for(let k=0;k<v.length&&v.length>=3;k++){const m=v.length;if(v[(k-1+m)%m]===v[(k+1)%m]){v.splice(Math.max(k,(k+1)%m),1);v.splice(Math.min(k,(k+1)%m),1);ch=true;break}}}
      if(v.length>=3&&new Set(v).size===v.length)out.push({...f,v})}
    const n=new Map();for(const f of out)n.set(sig(f.v),(n.get(sig(f.v))||0)+1);c.F=out.filter(f=>n.get(sig(f.v))===1)}
  const ok=st.C.map(c=>c.F.length>=4),re=[];let n=0;ok.forEach((k,i)=>re[i]=k?n++:-1);
  st.items=(st.items||[]).filter(it=>it.type!=='floor'||re[it.c]>=0).map(it=>it.type==='floor'?{...it,c:re[it.c]}:it);
  st.C=st.C.filter((c,i)=>ok[i]);
  const used=new Set();st.C.forEach(c=>c.F.forEach(f=>f.v.forEach(i=>used.add(i))));const map=new Map(),V=[];
  st.V.forEach((p,i)=>{if(used.has(i)){map.set(i,V.length);V.push(p)}});st.V=V;st.C.forEach(c=>c.F.forEach(f=>f.v=f.v.map(i=>map.get(i))))}
/* remove a pole: in each cell that has it, its two faces become one */
function removeEdge(e){keep();let any=false;
  for(let ci=0;ci<st.C.length;ci++){const fs=e.f.filter(x=>x[0]===ci).map(x=>x[1]);if(fs.length!==2||fs[0]===fs[1])continue;
    const F=st.C[ci].F,[A,B]=fs.map(i=>F[i]),from=(v,s,t)=>{const m=v.length,o=[];for(let k=v.indexOf(s);;k=(k+1)%m){o.push(v[k]);if(v[k]===t)break}return o};
    const[x,y]=A.v[(A.v.indexOf(e.a)+1)%A.v.length]===e.b?[e.a,e.b]:[e.b,e.a];
    const merged=from(A.v,y,x).concat(from(B.v,x,y).slice(1,-1));
    st.C[ci].F=F.filter((f,i)=>i!==fs[0]&&i!==fs[1]);st.C[ci].F.push(A.skin?{...A,v:merged}:{...B,v:merged});any=true}
  if(!any){undo.pop();return false}clean();return true}
/* remove a joint: its poles reconnect to the nearest joint it was joined to */
function removeJoint(v){const nb=[...new Set(E.filter(e=>e.a===v||e.b===v).map(e=>e.a===v?e.b:e.a))];if(!nb.length)return false;
  const w=nb.reduce((b,u)=>len(sub(st.V[u],st.V[v]))<len(sub(st.V[b],st.V[v]))?u:b);keep();
  st.C.forEach(c=>c.F.forEach(f=>f.v=f.v.map(i=>i===v?w:i)));clean();return true}
/* mirror: a copy of the whole frame reflected across the vertical plane at its +x edge, joined where they touch */
function mirror(){keep();const X=Math.max(...st.V.map(p=>p[0])),map=st.V.map((p,i)=>{if(Math.abs(p[0]-X)<1e-3)return i;st.V.push([r4(2*X-p[0]),p[1],p[2]]);return st.V.length-1});
  const copy=st.C.map(c=>({F:c.F.map(f=>({...f,v:f.v.map(i=>map[i]).reverse()}))})),n0=st.C.length;st.C=st.C.concat(copy);
  const fl=p=>[r4(2*X-p[0]),p[1],p[2]],fv=v=>v&&[-v[0],v[1],v[2]];
  st.items=st.items.concat(st.items.map(it=>it.type==='floor'?{...it,c:it.c+n0}:{...it,p:fl(it.p),u:fv(it.u),n:fv(it.n),rot:it.rot!=null?(180-it.rot+360)%360:it.rot}));clean();recentre()}
function jitter(){keep();const r=Math.random,a=st.jit;st.V=st.V.map((p,i)=>{const g=onGround(i)&&st.lock;return[r4(p[0]+(r()-.5)*2*a),r4(p[1]+(r()-.5)*2*a),g?p[2]:r4(Math.max(0,p[2]+(r()-.5)*2*a))]})}
/* keep the frame in the middle of the view */
function recentre(){const n=st.V.length,cx=st.V.reduce((s,p)=>s+p[0],0)/n,cy=st.V.reduce((s,p)=>s+p[1],0)/n;st.V=st.V.map(p=>[r4(p[0]-cx),r4(p[1]-cy),p[2]]);st.items.forEach(it=>{if(it.p)it.p=[r4(it.p[0]-cx),r4(it.p[1]-cy),it.p[2]]})}

/* ---------------------------------------------------------------- 3D: steel poles, nodes, base plates, skins */
const K=1/3,T=p=>new THREE.Vector3(p[0]*K,p[1]*K,p[2]*K);
const g=new THREE.Group();view.root.add(g);
const grid=new THREE.GridHelper(48*K,24,0x2c2c31,0x18181c);grid.rotation.x=Math.PI/2;view.root.add(grid);
const poleGeo=new THREE.CylinderGeometry(.018,.018,1,10);poleGeo.userData.cached=true;
const nodeGeo=new THREE.SphereGeometry(.036,14,10);nodeGeo.userData.cached=true;
const plateGeo=new THREE.CylinderGeometry(.075,.075,.012,20);plateGeo.userData.cached=true;
const mat=o=>{const m=new THREE.MeshStandardMaterial(Object.assign({roughness:.38,metalness:.55},o));m.shared=true;return m};
const steel=mat({color:0xB7BDC4}),steelHi=mat({color:0xffffff,emissive:0x666666}),steelSel=mat({color:0xFF9A4D,emissive:0x552200}),steelDel=mat({color:0xFF5A5A,emissive:0x661111}),plateMat=mat({color:0x7d838a});
/* skins look like the real material: plastic is an opaque satin sheet; foam is drawn as fiberglass cloth, a tight
   off-white plain weave with a slight sheen that lets a little light through. Textures are drawn here, no image files */
const tex=(draw,rep)=>{const c=document.createElement('canvas');c.width=c.height=128;draw(c.getContext('2d'));const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=4;t.userData={rep};return t};
const glass=tex(x=>{x.fillStyle='#ece7da';x.fillRect(0,0,128,128);
  for(let i=0;i<16;i++)for(let j=0;j<16;j++){const over=(i+j)%2,X=i*8,Y=j*8;
    x.fillStyle=over?'rgba(255,255,250,.55)':'rgba(150,140,115,.28)';x.fillRect(X,Y+1,8,6);
    x.fillStyle=over?'rgba(150,140,115,.28)':'rgba(255,255,250,.55)';x.fillRect(X+1,Y,6,8);
    x.fillStyle='rgba(110,100,80,.35)';x.fillRect(X,Y,8,1);x.fillRect(X,Y,1,8)}},.3);
const skinMat={
  plastic:new THREE.MeshStandardMaterial({color:0xEFEDE8,side:THREE.DoubleSide,roughness:.32,metalness:0}),
  glass:new THREE.MeshStandardMaterial({color:0xA9D8FF,transparent:true,opacity:.28,side:THREE.DoubleSide,depthWrite:false,roughness:.05,metalness:.2}),
  cloth:new THREE.MeshStandardMaterial({color:0xffffff,map:glass,bumpMap:glass,bumpScale:.6,transparent:true,opacity:.86,side:THREE.DoubleSide,roughness:.55,metalness:.05})};
/* green wall: a planted living wall, a mottled leaf texture drawn here */
const leaves=tex(x=>{x.fillStyle='#3f7a30';x.fillRect(0,0,128,128);let sd=7;const r=()=>(sd=(sd*16807)%2147483647)/2147483647;
  for(let k=0;k<420;k++){const c=['#5e9e48','#7dba55','#2f5f25','#8fcf62','#4f8f3a'][Math.floor(r()*5)];x.fillStyle=c;x.beginPath();x.ellipse(r()*128,r()*128,2+r()*5,1.5+r()*3,r()*3.14,0,6.283);x.fill()}},.6);
skinMat.green=new THREE.MeshStandardMaterial({color:0xffffff,map:leaves,bumpMap:leaves,bumpScale:1.2,side:THREE.DoubleSide,roughness:1,metalness:0});
for(const m of Object.values(skinMat))m.shared=true;
const pickMat=new THREE.MeshBasicMaterial({transparent:true,opacity:0,depthWrite:false,side:THREE.DoubleSide});pickMat.shared=true;
const selMat=new THREE.MeshBasicMaterial({color:0xFF9A4D,transparent:true,opacity:.3,depthWrite:false,side:THREE.DoubleSide});selMat.shared=true;
const selLine=new THREE.LineBasicMaterial({color:0xFF9A4D});selLine.shared=true;
const hiMat=new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.16,depthWrite:false,side:THREE.DoubleSide});hiMat.shared=true;
let E=[],pick=null,hover=null,selA=null,selJ=null,selF=[];   /* selF: faces picked with Shift + click in Skin, as [cell, face] */   /* selA: first joint of a new pole; selJ: joint picked to move with the keys */
const fan=(list,withIdx)=>{const pos=[],idx=[];for(const[ci,fi]of list){const v=st.C[ci].F[fi].v,c=T(centroidOf(v));
  v.forEach((a,k)=>{pos.push(c,T(st.V[a]),T(st.V[v[(k+1)%v.length]]));if(withIdx)idx.push([ci,fi])})}
  const geo=new THREE.BufferGeometry().setFromPoints(pos);geo.computeVertexNormals();geo.userData.face=idx;return geo};
/* skin geometry: plain faces as they are; zigzag faces folded along the face, in strips between fold lines, each
   strip flat so it triangulates exactly. UVs are metres in the face plane, scaled per material */
function clip2(P,u0,keepAbove){const o=[],s=p=>keepAbove?p[0]-u0:u0-p[0];for(let k=0;k<P.length;k++){const A=P[k],B=P[(k+1)%P.length],sa=s(A),sb=s(B);
  if(sa>=0)o.push(A);if((sa>=0)!==(sb>=0)){const t=sa/(sa-sb);o.push([A[0]+(B[0]-A[0])*t,A[1]+(B[1]-A[1])*t])}}return o}
function skinGeo(list,rep){const pos=[],uv=[],grp=[];   /* grp: which dome each vertex belongs to, for smooth shading (-1: keep flat) */
  for(const[ci,fi]of list){const v=st.C[ci].F[fi].v,sk=SKINS[st.C[ci].F[fi].skin],c=centroidOf(v),n=normalOf(v);let U=unit(cross(n,Math.abs(n[2])<.9?[0,0,1]:[1,0,0])),W=cross(n,U);
    const fc=st.C[ci].F[fi];if(sk.zig&&fc.r){const r=fc.r*Math.PI/180,u2=add(mul(U,Math.cos(r)),mul(W,Math.sin(r)));W=add(mul(U,-Math.sin(r)),mul(W,Math.cos(r)));U=u2}
    const P=v.map(i=>{const d=sub(st.V[i],c);return[dot(d,U),dot(d,W)]}),lift=(q,off)=>T(add(c,add(add(mul(U,q[0]),mul(W,q[1])),mul(n,off))));
    if(sk.bulge){   /* convex or concave: a dome, the face scaled in rings toward a raised (or sunk) centre */
      const f=st.C[ci].F[fi],D=sk.bulge*(f.d==null?.5:f.d)*.45*Math.sqrt(areaOf(v)),R=[];for(let r=0;r<=6;r++){const t=r/6;R.push([t,D*(1-t*t)])}
      const ring=([t,o])=>v.map((i,k)=>t===1?{p:T(st.V[i]),q:P[k]}:{p:lift([P[k][0]*t,P[k][1]*t],o),q:[P[k][0]*t,P[k][1]*t]});
      const top=lift([0,0],D),rs=R.slice(1).map(ring),n0=pos.length;
      rs[0].forEach((a,k)=>{const b=rs[0][(k+1)%v.length];pos.push(top,a.p,b.p);uv.push(0,0,a.q[0]/rep,a.q[1]/rep,b.q[0]/rep,b.q[1]/rep)});
      for(let r=0;r+1<rs.length;r++)rs[r].forEach((a,k)=>{const b=rs[r][(k+1)%v.length],A=rs[r+1][k],B=rs[r+1][(k+1)%v.length];
        pos.push(a.p,A.p,B.p,a.p,B.p,b.p);uv.push(a.q[0]/rep,a.q[1]/rep,A.q[0]/rep,A.q[1]/rep,B.q[0]/rep,B.q[1]/rep,a.q[0]/rep,a.q[1]/rep,B.q[0]/rep,B.q[1]/rep,b.q[0]/rep,b.q[1]/rep)});
      while(grp.length<n0)grp.push(-1);while(grp.length<pos.length)grp.push(fi*1000+ci);continue}
    if(!sk.zig){const c2=[0,0];v.forEach((i,k)=>{const a=st.V[i],b=st.V[v[(k+1)%v.length]];pos.push(T(c),T(a),T(b));uv.push(0,0,P[k][0]/rep,P[k][1]/rep,P[(k+1)%v.length][0]/rep,P[(k+1)%v.length][1]/rep)});continue}
    const off=u=>{const h=ZIG.period/2,t=((u%(2*h))+2*h)%(2*h);return zigDepth(fc.a)*(t<h?t/h:2-t/h)};
    const u0=Math.min(...P.map(p=>p[0])),u1=Math.max(...P.map(p=>p[0])),h=ZIG.period/2;
    for(let a=Math.floor(u0/h)*h;a<u1;a+=h){let S=clip2(clip2(P,a,true),a+h,false);if(S.length<3)continue;
      const m=S.reduce((q,p)=>[q[0]+p[0]/S.length,q[1]+p[1]/S.length],[0,0]);
      S.forEach((p,k)=>{const q=S[(k+1)%S.length];pos.push(lift(m,off(m[0])),lift(p,off(p[0])),lift(q,off(q[0])));uv.push(m[0]/rep,m[1]/rep,p[0]/rep,p[1]/rep,q[0]/rep,q[1]/rep)})}}
  while(grp.length<pos.length)grp.push(-1);
  const geo=new THREE.BufferGeometry().setFromPoints(pos);geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));geo.computeVertexNormals();
  /* domes: average the normals of every corner at the same point of the same dome */
  const N=geo.attributes.normal,acc=new Map(),key=i=>grp[i]+'|'+pos[i].x.toFixed(4)+','+pos[i].y.toFixed(4)+','+pos[i].z.toFixed(4);
  for(let i=0;i<pos.length;i++){if(grp[i]<0)continue;const k=key(i),a=acc.get(k)||[0,0,0];a[0]+=N.getX(i);a[1]+=N.getY(i);a[2]+=N.getZ(i);acc.set(k,a)}
  for(let i=0;i<pos.length;i++){if(grp[i]<0)continue;const a=acc.get(key(i)),l=Math.hypot(a[0],a[1],a[2])||1;N.setXYZ(i,a[0]/l,a[1]/l,a[2]/l)}
  N.needsUpdate=true;return geo}
function draw(){disposeGroup(g);disposeGroup(gHover);if(st.mode==='network'){drawNet();return}if(st.mode==='cluster'){drawCluster();return}E=edges();const up=new THREE.Vector3(0,1,0),del=st.tool==='remove';
  E.forEach((e,i)=>{if(!st.show.poles)return;const a=T(st.V[e.a]),b=T(st.V[e.b]),d=b.clone().sub(a),hot=hover&&hover.type==='edge'&&hover.i===i;
    const m=new THREE.Mesh(poleGeo,hot?(del?steelDel:steelHi):steel);m.position.copy(a).add(b).multiplyScalar(.5);m.quaternion.setFromUnitVectors(up,d.clone().normalize());m.scale.set(1,d.length(),1);g.add(m)});
  st.V.forEach((p,i)=>{if(!st.show.joints)return;const hot=hover&&hover.type==='joint'&&hover.i===i,m=new THREE.Mesh(nodeGeo,selA===i||selJ===i?steelSel:hot?(del?steelDel:steelHi):steel);m.position.copy(T(p));if(hot||selA===i||selJ===i)m.scale.setScalar(1.6);g.add(m);
    if(onGround(i)){const pl=new THREE.Mesh(plateGeo,plateMat);pl.rotation.x=Math.PI/2;pl.position.set(p[0]*K,p[1]*K,.006);g.add(pl)}});
  /* skins: each shared face once */
  const by={},seen=new Set();
  st.C.forEach((c,ci)=>c.F.forEach((f,fi)=>{if(!f.skin||!SKINS[f.skin]||f.tw)return;const s=sig(f.v);if(seen.has(s))return;seen.add(s);(by[SKINS[f.skin].kind]=by[SKINS[f.skin].kind]||[]).push([ci,fi])}));
  const REP={plastic:1,glass:1,green:leaves.userData.rep,cloth:glass.userData.rep};
  if(st.show.skins)for(const[k,list]of Object.entries(by))g.add(new THREE.Mesh(skinGeo(list,REP[k]),skinMat[k]));
  const all=[];st.C.forEach((c,ci)=>c.F.forEach((f,fi)=>all.push([ci,fi])));pick=new THREE.Mesh(fan(all,true),pickMat);g.add(pick);
  const sf=selF.filter(([c,i])=>st.C[c]&&st.C[c].F[i]);if(sf.length){g.add(new THREE.Mesh(fan(sf,false),selMat));
    const L=[];for(const[c,i]of sf){const v=st.C[c].F[i].v;v.forEach((a,k)=>L.push(T(st.V[a]),T(st.V[v[(k+1)%v.length]])))}g.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(L),selLine))}
  drawItems();if(st.utype)tintUnit(st.utype,g);
  if(hover&&hover.type==='face'&&st.C[hover.c]&&st.C[hover.c].F[hover.i])g.add(new THREE.Mesh(fan([[hover.c,hover.i]],false),hiMat))}

/* ---------------------------------------------------------------- building pieces, low poly, in metres: a 1.75 m person and floor slabs
   (a cell cut level at a height, with an optional loft opening) */
/* pod types (user): the kinds of pods the zones will hold, each with a colour. size: draft volume relative to a quiet home */
const PODS={core:{label:'Nature core',col:'#6CFFAE',size:5},quiet:{label:'Quiet home',col:'#43B8FF',size:1},collective:{label:'Collective',col:'#FFD45E',size:1.5},
  civic:{label:'Civic commons',col:'#FF9A4D',size:3},fab:{label:'Fabrication',col:'#FF4F8B',size:4},industrial:{label:'Industrial',col:'#9A72FF',size:6}};
const podOf=s=>PODS[s&&s.type]?s.type:'quiet';
const podMat={};const podJoint=t=>{if(!podMat[t]){podMat[t]=new THREE.MeshStandardMaterial({color:PODS[t].col,emissive:PODS[t].col,emissiveIntensity:.35,roughness:.4,metalness:.3});podMat[t].shared=true}return podMat[t]};
const tintMat={};const podTint=t=>{if(!tintMat[t]){tintMat[t]=new THREE.MeshBasicMaterial({color:PODS[t].col,transparent:true,opacity:.1,depthWrite:false,side:THREE.DoubleSide});tintMat[t].shared=true}return tintMat[t]};
/* a faint wash of the pod type's colour over every face of a unit (user) */
const tintUnit=(t,target)=>{if(!t||!PODS[t])return;const all=[];st.C.forEach((c,ci)=>c.F.forEach((f,fi)=>all.push([ci,fi])));target.add(new THREE.Mesh(fan(all,false),podTint(t)))};
const podDot=t=>`<i class="vb-sw" style="background:${PODS[t].col};border-radius:50%"></i>`;
const ITEMS={person:'Person',floor:'Floor',tree:'Tree',grass:'Grass'};
const SLAB=.2;
/* the person as boxes [w, d, h, x, y, z] in metres (legs, body, arms); the head is drawn on top at 1.62 m */
const PERSON=[[.13,.14,.86,-.09,0,.43],[.13,.14,.86,.09,0,.43],[.4,.22,.6,0,0,1.16],[.09,.11,.6,-.255,0,1.13],[.09,.11,.6,.255,0,1.13],[.2,.2,.22,0,0,1.62]];
const im=o=>{const m=new THREE.MeshStandardMaterial(Object.assign({roughness:.8,metalness:0},o));m.shared=true;return m};
const personMat=im({color:0xE4E4E4}),slabMat=im({color:0x9C9A96}),trunkMat=im({color:0x6B5236}),leafMat=im({color:0x5E9E48,flatShading:true}),leafMat2=im({color:0x7DBA55,flatShading:true}),grassMat=im({color:0x5F9E46,roughness:1});
/* a low-poly tree, about 5 m: a trunk and three leaf clumps */
const TREE=[[.22,2.4,0,0,1.2],[1.5,0,0,0,3.6],[1.1,.7,.4,0,4.3],[1.0,-.6,-.3,.2,4.1]];
/* a level cut through a cell: where its poles cross height z, wrapped in a convex outline */
function section(c,z){const C=st.C[c];if(!C)return[];const pts=[],seen=new Set();
  for(const f of C.F)f.v.forEach((a,k)=>{const b=f.v[(k+1)%f.v.length],key=a<b?a+'|'+b:b+'|'+a;if(seen.has(key))return;seen.add(key);
    const A=st.V[a],B=st.V[b];if((A[2]-z)*(B[2]-z)<0||Math.abs(A[2]-z)<1e-6){const t=Math.abs(B[2]-A[2])<1e-9?0:(z-A[2])/(B[2]-A[2]);pts.push([A[0]+(B[0]-A[0])*t,A[1]+(B[1]-A[1])*t])}});
  if(pts.length<3)return[];pts.sort((p,q)=>p[0]-q[0]||p[1]-q[1]);const cr=(o,a,b)=>(a[0]-o[0])*(b[1]-o[1])-(a[1]-o[1])*(b[0]-o[0]),lo=[],hi=[];
  for(const p of pts){while(lo.length>1&&cr(lo[lo.length-2],lo[lo.length-1],p)<=0)lo.pop();lo.push(p)}
  for(const p of pts.slice().reverse()){while(hi.length>1&&cr(hi[hi.length-2],hi[hi.length-1],p)<=0)hi.pop();hi.push(p)}
  return lo.slice(0,-1).concat(hi.slice(0,-1))}
/* the inside of a convex outline P (counter-clockwise, as section() makes it) along the line a + t·d: [t0, t1], or null */
function chord(P,a,d){let t0=-Infinity,t1=Infinity;
  for(let k=0;k<P.length;k++){const p=P[k],q=P[(k+1)%P.length],ex=q[0]-p[0],ey=q[1]-p[1],c0=ex*(a[1]-p[1])-ey*(a[0]-p[0]),c1=ex*d[1]-ey*d[0];
    if(Math.abs(c1)<1e-12){if(c0<-1e-9)return null;continue}const t=-c0/c1;if(c1>0)t0=Math.max(t0,t);else t1=Math.min(t1,t)}
  return t0<t1?[t0,t1]:null}
/* a convex outline S cut to fit inside the convex outline C (both counter-clockwise) */
function clipConvex(S,C){let out=S;
  for(let k=0;k<C.length&&out.length;k++){const p=C[k],q=C[(k+1)%C.length],sd=x=>(q[0]-p[0])*(x[1]-p[1])-(q[1]-p[1])*(x[0]-p[0]),inp=out;out=[];
    for(let i=0;i<inp.length;i++){const A=inp[i],B=inp[(i+1)%inp.length],da=sd(A),db=sd(B);if(da>=-1e-9)out.push(A);
      if((da>=-1e-9)!==(db>=-1e-9)){const u=da/(da-db);out.push([A[0]+(B[0]-A[0])*u,A[1]+(B[1]-A[1])*u])}}}
  return out}
const ccw=P=>{let a=0;P.forEach((p,k)=>{const q=P[(k+1)%P.length];a+=p[0]*q[1]-q[0]*p[1]});return a<0?P.slice().reverse():P};
const area2=P=>{let a=0;P.forEach((p,k)=>{const q=P[(k+1)%P.length];a+=p[0]*q[1]-q[0]*p[1]});return Math.abs(a/2)};
const box=(w,d,h,m,x,y,z)=>{const b=new THREE.Mesh(new THREE.BoxGeometry(w,d,h),m);b.position.set(x,y,z);return b};
/* a group in metres, placed and turned in the frame's space */
const placed=(p,rot)=>{const g2=new THREE.Group();g2.position.copy(T(p));g2.scale.setScalar(K);if(rot)g2.rotation.z=rot*Math.PI/180;return g2};
let itemMeshes=[],selI=null;   /* selI: floor picked with Shift + click in Add */
const slabSel=im({color:0xFF9A4D,emissive:0x552200}),slabWarn=im({color:0xC0392B,emissive:0x330000}),
  railGlass=im({color:0xA9D8FF,transparent:true,opacity:.3,roughness:.05,depthWrite:false}),railGlassDS=im({color:0xA9D8FF,transparent:true,opacity:.3,roughness:.05,depthWrite:false,side:THREE.DoubleSide}),railSteel=im({color:0xB7BDC4,roughness:.38,metalness:.55});
const RAIL=1.1;   /* glass railing height */
/* a floor: the cell's level cut, minus an opening for a loft. The opening is cut off with a straight edge in a random
   direction (from the floor's seed) and takes the chosen share of the area; the cut edge gets a railing */
function floorShape(it){const P=section(it.c,it.z);if(P.length<3||!(it.open>0))return{P,edge:null,cut:null};
  const a=rngOf((it.seed||1)*7919)()*Math.PI*2,n=[Math.cos(a),Math.sin(a)],A=area2(P),pr=P.map(p=>p[0]*n[0]+p[1]*n[1]);
  const cut=t=>{const o=[],sd=p=>p[0]*n[0]+p[1]*n[1]-t;for(let k=0;k<P.length;k++){const p=P[k],q=P[(k+1)%P.length],a1=sd(p),b1=sd(q);if(a1<=0)o.push(p);if((a1<=0)!==(b1<=0)){const u=a1/(a1-b1);o.push([p[0]+(q[0]-p[0])*u,p[1]+(q[1]-p[1])*u])}}return o};
  let lo=Math.min(...pr),hi=Math.max(...pr);for(let i=0;i<40;i++){const m=(lo+hi)/2,Q=cut(m);if((Q.length>2?area2(Q):0)<A*(1-it.open))lo=m;else hi=m}
  const Q=cut(lo),E=Q.filter(p=>Math.abs(p[0]*n[0]+p[1]*n[1]-lo)<1e-6);return{P:Q,edge:E.length>=2?[E[0],E[E.length-1]]:null,cut:{n,t:lo}}}
/* clear height under and over a floor in its cell: down to the floor below (or the cell's bottom), up to the floor above
   (or the cell's highest point) */
function clear(it){if(!st.C[it.c])return{below:0,above:0};const zs=[...new Set(st.C[it.c].F.flatMap(f=>f.v))].map(i=>st.V[i][2]),others=st.items.filter(o=>o!==it&&o.type==='floor'&&o.c===it.c).map(o=>o.z);
  const below=Math.max(Math.min(...zs),...others.filter(z=>z<it.z)),above=Math.min(Math.max(...zs),...others.filter(z=>z>it.z).map(z=>z-SLAB));
  return{below:it.z-SLAB-below,above:above-it.z}}
/* snap a height to whole storeys, staying inside the cell (lo..hi) */
const cellZ=c=>{if(!st.C[c])return[0,0];const zs=[...new Set(st.C[c].F.flatMap(f=>f.v))].map(i=>st.V[i][2]);return[Math.min(...zs)+.3,Math.max(...zs)-.3]};
const snapZ=(v,c)=>{const[lo,hi]=cellZ(c);if(!st.snap)return clamp(v,lo,hi);let z=Math.round(v/st.storey)*st.storey;if(z>hi)z-=st.storey;if(z<lo)z+=st.storey;return z<lo||z>hi?clamp(v,lo,hi):z};
const tight=it=>{const c=clear(it);return c.below<st.minClear||c.above<st.minClear};
/* the walls a floor meets: every face of the cell as built: its skin (flat, convex, concave or zigzag) where it has one, the
   frame where it does not. Floors, railings and grass are measured to these by rays, so they reach a convex skin and stop at a
   concave one. Rebuilt with each drawing */
const wallHitMat=new THREE.MeshBasicMaterial({side:THREE.DoubleSide}),wRay=new THREE.Raycaster();let wallCache=new Map();
function wallsOf(c){if(wallCache.has(c))return wallCache.get(c);const C=st.C[c];if(!C)return null;const skinned=[],flat=[];
  C.F.forEach((f,i)=>{if(f.skin&&SKINS[f.skin]){const tw=f.tw?twinOf(c,i):null;skinned.push(tw||[c,i])}else flat.push(i)});
  const ms=[];if(skinned.length)ms.push(new THREE.Mesh(skinGeo(skinned,1),wallHitMat));
  if(flat.length){const pos=[];flat.forEach(i=>{const v=C.F[i].v,c0=centroidOf(v);v.forEach((a,k)=>pos.push(T(c0),T(st.V[a]),T(st.V[v[(k+1)%v.length]])))});ms.push(new THREE.Mesh(new THREE.BufferGeometry().setFromPoints(pos),wallHitMat))}
  ms.forEach(m=>m.updateMatrixWorld(true));wallCache.set(c,ms);return ms}
/* metres from p along the level direction d to the first wall of cell c (null if none is hit) */
function wallDist(c,p,d){const ms=wallsOf(c);if(!ms||!ms.length)return null;wRay.set(new THREE.Vector3(p[0]*K,p[1]*K,p[2]*K),new THREE.Vector3(d[0],d[1],0).normalize());wRay.far=1e5;
  const h=wRay.intersectObjects(ms,false);return h.length?h[0].distance/K:null}
/* a floor's outline at height z: rays from its middle to the walls, cut by the opening's straight edge. Same 72 directions
   at every height, so outlines at two heights pair up point by point */
const RING=144,GAP=.03;   /* 144 directions; floors stop 3 cm short of the wall so they never show through a skin */
function floorRing(it,z){const{P,cut}=floorShape(it);if(P.length<3)return null;const cx=P.reduce((a,p)=>a+p[0],0)/P.length,cy=P.reduce((a,p)=>a+p[1],0)/P.length,fr=ccw(section(it.c,z)),R=[];
  for(let k=0;k<RING;k++){const a=k/RING*Math.PI*2,d=[Math.cos(a),Math.sin(a)];let r=wallDist(it.c,[cx,cy,z],d);
    if(r==null){const ch=fr.length>=3?chord(fr,[cx,cy],d):null;r=ch?Math.max(0,ch[1]):0}r=Math.max(0,r-GAP);
    if(cut){const dn=d[0]*cut.n[0]+d[1]*cut.n[1];if(dn>1e-9){const rl=(cut.t-(cx*cut.n[0]+cy*cut.n[1]))/dn;if(rl<r)r=Math.max(0,rl)}}
    R.push([cx+d[0]*r,cy+d[1]*r])}
  return{R,c:[cx,cy],cut}}
/* a slab between two outlines (top at zt, bottom at zb), sides joining them point by point */
function loftGeo(top,bot,ct,zt,zb){const pos=[],N=top.length;
  for(let k=0;k<N;k++){const a=top[k],b=top[(k+1)%N],A=bot[k],B=bot[(k+1)%N];
    pos.push(ct[0],ct[1],zt,a[0],a[1],zt,b[0],b[1],zt, ct[0],ct[1],zb,B[0],B[1],zb,A[0],A[1],zb,
      a[0],a[1],zt,A[0],A[1],zb,B[0],B[1],zb, a[0],a[1],zt,B[0],B[1],zb,b[0],b[1],zt)}
  const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));geo.computeVertexNormals();return geo}
function drawItems(target=g){itemMeshes=[];wallCache.forEach(ms=>ms.forEach(m=>m.geometry.dispose()));wallCache=new Map();
  st.items.forEach((it,idx)=>{let g2;if(it.type==='floor'&&!st.show.floors||it.type==='person'&&!st.show.people)return;
    if(it.type==='person'){g2=placed(it.p,it.rot);   /* 1.75 m */
      for(const b of PERSON)g2.add(box(...b.slice(0,3),personMat,...b.slice(3)));
      const hd=new THREE.Mesh(new THREE.IcosahedronGeometry(.11,0),personMat);hd.position.set(0,0,1.62);g2.add(hd)}
    else if(it.type==='tree'){g2=placed(it.p,it.rot);const t=new THREE.Mesh(new THREE.CylinderGeometry(.11,.16,2.4,7),trunkMat);t.rotation.x=Math.PI/2;t.position.z=1.2;g2.add(t);
      TREE.slice(1).forEach(([r,x,y,dz,z],k)=>{const c=new THREE.Mesh(new THREE.IcosahedronGeometry(r,0),k%2?leafMat2:leafMat);c.position.set(x,y,z+dz);g2.add(c)})}
    else if(it.type==='grass'){const fl=st.items.find(o=>o.type==='floor'&&o.c===it.c&&Math.abs(o.z-it.z)<.01),pi=fl||{c:it.c,z:it.z+.06,open:0},r0=floorRing(pi,it.z+.02),r1=floorRing(pi,it.z+.1);if(!r0||!r1)return;   /* the narrower of its bottom and top, direction by direction */
      const P=r0.R.map((p,k)=>{const q=r1.R[k],d0=Math.hypot(p[0]-r0.c[0],p[1]-r0.c[1]),d1=Math.hypot(q[0]-r1.c[0],q[1]-r1.c[1]);return d0<d1?p:q});if(P.length<3)return;const sh=new THREE.Shape(P.map(q=>new THREE.Vector2(q[0],q[1])));g2=new THREE.Group();g2.scale.setScalar(K);
      const m=new THREE.Mesh(new THREE.ExtrudeGeometry(sh,{depth:.08,bevelEnabled:false}),grassMat);m.position.z=it.z+.01;g2.add(m)}
    else if(it.type==='floor'){const{P,edge}=floorShape(it);if(P.length<3)return;
      /* the slab meets the walls as built (skins included) at its top and at its underside, SLAB lower */
      const rt=floorRing(it,it.z),rb=floorRing(it,it.z-SLAB+.01);if(!rt||!rb)return;
      g2=new THREE.Group();g2.scale.setScalar(K);const m=new THREE.Mesh(loftGeo(rt.R,rb.R,rt.c,it.z,it.z-SLAB),idx===selI?slabSel:tight(it)?slabWarn:slabMat);g2.add(m);
      if(edge&&rt.cut){const n=rt.cut.n,mid=[rt.c[0]-n[0]*(rt.c[0]*n[0]+rt.c[1]*n[1]-rt.cut.t),rt.c[1]-n[1]*(rt.c[0]*n[0]+rt.c[1]*n[1]-rt.cut.t)],d=[-n[1],n[0]],ang=Math.atan2(d[1],d[0]),L=1e4;
        /* the railing stays inside the cell: at several heights up to its top, where the cut line is still inside the walls.
           A short cell gets a lower railing; the glass follows the walls (its sides are always inside, the cell being convex) */
        const zt=Math.max(...[...new Set(st.C[it.c].F.flatMap(f=>f.v))].map(i=>st.V[i][2])),H=Math.min(RAIL,zt-it.z-.05),N=6,side=[];
        if(H>.2){for(let k=0;k<=N;k++){const h=H*k/N,z=it.z+h,f1=wallDist(it.c,[mid[0],mid[1],z],d),f0=wallDist(it.c,[mid[0],mid[1],z],[-d[0],-d[1]]);
          let c=f1!=null&&f0!=null?[-(f0-GAP),f1-GAP]:null;if(!c){const S=section(it.c,z);c=S.length>=3?chord(ccw(S),mid,d):null}if(!c)break;side.push([c[0],c[1],h])}}
        const okS=side.filter(q=>q[1]-q[0]>.1);
        if(okS.length>=2){const r=new THREE.Group();r.position.set(mid[0],mid[1],it.z);r.rotation.z=ang;
          const top=okS[okS.length-1],gl=new THREE.Shape([...okS.map(q=>new THREE.Vector2(q[0],q[2])),...okS.slice().reverse().map(q=>new THREE.Vector2(q[1],q[2]))]);
          const gm=new THREE.Mesh(new THREE.ShapeGeometry(gl),railGlassDS);gm.rotation.x=Math.PI/2;r.add(gm);
          const tl=top[1]-top[0]-.1;if(tl>.05)r.add(box(tl,.05,.05,railSteel,(top[0]+top[1])/2,0,top[2]-.03));   /* ends kept clear of slanted walls */
          /* posts only where they fit from the floor to the handrail */
          const p0=Math.max(...okS.map(q=>q[0]))+.03,p1=Math.min(...okS.map(q=>q[1]))-.03,posts=Math.max(2,Math.ceil((p1-p0)/1.5)+1);
          if(p1>p0)for(let k=0;k<posts;k++)r.add(box(.04,.04,top[2],railSteel,p0+(p1-p0)*k/(posts-1),0,top[2]/2));g2.add(r)}}}
    if(!g2)return;g2.traverse(o=>{if(o.isMesh){o.userData.item=idx;itemMeshes.push(o)}});target.add(g2)})}
/* heights you can stand on in a cell: the ground and its floors */
function placeItem(e){const t=st.add;
  if(t==='person'||t==='tree'){const hit=ray.intersectObjects(itemMeshes.filter(m=>st.items[m.userData.item].type==='floor'));let p;
    if(hit.length){const q=view.root.worldToLocal(hit[0].point.clone());p=[r4(q.x/K),r4(q.y/K),st.items[hit[0].object.userData.item].z]}
    else{const w=new THREE.Vector3();if(!ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0,1,0),0),w))return null;const q=view.root.worldToLocal(w);p=[r4(q.x/K),r4(q.y/K),0]}
    keep();st.items.push({type:t,p,rot:st.rot});return true}
  if(t==='grass'){const h2=find(e,['face']);if(!h2)return null;const hh=ray.intersectObject(pick);if(!hh.length)return null;const q2=view.root.worldToLocal(hh[0].point.clone()),z=q2.z/K;
    const lv=[0,...st.items.filter(it=>it.type==='floor'&&it.c===h2.c).map(it=>it.z)].filter(l=>l<=z+.01),zz=lv.length?Math.max(...lv):0;if(section(h2.c,zz+.06).length<3)return'That cell has no floor there to plant.';
    keep();st.items=st.items.filter(it=>!(it.type==='grass'&&it.c===h2.c&&Math.abs(it.z-zz)<.01));st.items.push({type:'grass',c:h2.c,z:zz});return true}
  const h=find(e,['face']);if(!h)return null;const hit=ray.intersectObject(pick);if(!hit.length)return null;
  const q=view.root.worldToLocal(hit[0].point.clone()),P=[q.x/K,q.y/K,q.z/K],v=st.C[h.c].F[h.i].v,n=normalOf(v);
  if(t==='floor'){const z=snapZ(P[2],h.c);if(z<=0)return'Floors go above the ground: click higher up a wall.';if(section(h.c,z).length<3)return'That cell has no level there.';keep();st.items.push({type:'floor',c:h.c,z:r4(z),open:0,seed:1});return true}
  return null}
const clearTxt=it=>{const c=clear(it),w=v=>v<st.minClear?`<span style="color:#FF5A5A">${v.toFixed(2)} m</span>`:`${v.toFixed(2)} m`;return`Clear below ${w(c.below)} · above ${w(c.above)} (at the highest point)${tight(it)?`<br><span style="color:#FF5A5A">Under ${st.minClear} m clear</span>`:''}`};
function itemTip(i){const it=st.items[i];if(!it)return'';
  if(it.type==='person')return'<b>Person</b>1.75 m tall';
  if(it.type==='tree')return'<b>Tree</b>about 5 m tall';
  if(it.type==='grass')return`<b>Grass</b>planted floor in cell ${it.c+1} at ${it.z.toFixed(1)} m`;
  if(it.type==='floor')return`<b>Floor in cell ${it.c+1}</b>${it.z.toFixed(2)} m up · ${area2(floorShape(it).P).toFixed(1)} m²${it.open>0?` · ${Math.round(it.open*100)}% open (loft)`:''}<br>${clearTxt(it)}`;
  return''}

/* ---------------------------------------------------------------- pointer */
const tip=document.createElement('div');tip.className='vb-tip';tip.hidden=true;stage.appendChild(tip);
stage.addEventListener('mouseleave',()=>{tip.hidden=true;clearTimeout(gTimer)});   /* the tooltip goes when the mouse leaves the view (user) */
const ray=new THREE.Raycaster(),mv=new THREE.Vector2();let downAt=null,dragging=null,shown=false;
const aim=e=>{const r=canvas.getBoundingClientRect();mv.set((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1);ray.setFromCamera(mv,view.camera);return r};
const screen=(p,r)=>{const w=view.root.localToWorld(T(p)).project(view.camera);return[(w.x+1)/2*r.width,(1-w.y)/2*r.height]};
function find(e,want){const r=aim(e),m=[e.clientX-r.left,e.clientY-r.top];
  if(want.includes('item')&&itemMeshes.length){const h=ray.intersectObjects(itemMeshes);if(h.length)return{type:'item',i:h[0].object.userData.item}}
  if(want.includes('joint')){let best=-1,bd=14;st.V.forEach((p,i)=>{const s=screen(p,r),d=Math.hypot(s[0]-m[0],s[1]-m[1]);if(d<bd){bd=d;best=i}});if(best>=0)return{type:'joint',i:best}}
  if(want.includes('edge')){let best=-1,bd=6;E.forEach((ed,i)=>{const a=screen(st.V[ed.a],r),b=screen(st.V[ed.b],r),dx=b[0]-a[0],dy=b[1]-a[1],L=dx*dx+dy*dy,u=L?clamp(((m[0]-a[0])*dx+(m[1]-a[1])*dy)/L,0,1):0,d=Math.hypot(m[0]-a[0]-u*dx,m[1]-a[1]-u*dy);if(d<bd){bd=d;best=i}});if(best>=0)return{type:'edge',i:best}}
  if(want.includes('face')&&pick){const h=ray.intersectObject(pick);if(h.length){const[c,i]=pick.geometry.userData.face[h[0].faceIndex];return{type:'face',c,i}}}
  return null}
const fmt=v=>(v>0?'+':v<0?'−':'')+Math.abs(v).toFixed(1);
function tipHtml(h){if(!h)return'';if(h.type==='ground'){if(!gPrev)return'';return gPrev.cell&&!gPrev.bad?`<b>${gPrev.bld?'Existing building':'Plot'}</b>Click to place ${cluSrc()?`the cluster here (${srcUnits().length} pieces)`:st.netSrc==='random'?`the cell shown: ${gPrev.cell.C[0].F.length} faces, ${Math.round(cellVol(gPrev.cell))} m³`:'this unit here'}`:`<b>${gPrev.bld?'Existing building':'Plot'}</b><span style="color:#FF5A5A">${esc(gPrev.msg)}</span>`}if(h.type==='net'){const u=st.net[h.u];return st.netTool==='remove'?`<b>Unit ${h.u+1}</b>Click to remove it`:`<b>Unit ${h.u+1}</b>${unitOk(u)?'':'<span style="color:#FF5A5A">Outside the plot</span><br>'}${st.net[h.u]&&withUnit(st.net[h.u],()=>normalOf(st.net[h.u].C[h.c].F[h.i].v))[2]<-.5?'This face points down: nothing can go below it':(st.netSrc==='random'&&st.netTool==='add'?(()=>{const pv=previewFor(h);if(!pv||!pv.cell)return pv?pv.msg:'';const n=pv.cell.C[0].F.length;return`Click to place the cell shown: ${n} faces, ${Math.round(cellVol(pv.cell))} m³${pv.cell.full?'':' (less than the target: not more room here)'}`})():`Click to add a unit off this face, ${st.gap} m away`)}<br><small>Double-click to fly to this unit</small>`}if(h.type==='item')return itemTip(h.i);
  if(h.type==='joint'){const n=E.filter(e=>e.a===h.i||e.b===h.i).length;return`<b>Joint ${h.i+1}</b>${n} poles meet here · ${onGround(h.i)?'on the ground (base plate)':st.V[h.i][2].toFixed(2)+' m above ground'}`}
  if(h.type==='edge'){const e=E[h.i],L=len(sub(st.V[e.a],st.V[e.b])),d=dihedral(e);return`<b>Pole ${e.a+1}–${e.b+1}</b>${L.toFixed(2)} m${d==null?'':`<br>${d.toFixed(0)}° between its two faces${d>180?' (folds in)':''}`}`}
  const f=st.C[h.c].F[h.i],tw=twinOf(h.c,h.i),sk=f.skin&&SKINS[f.skin],fx=sk&&sk.fx&&FX[sk.fx];
  return`<b>Cell ${h.c+1} · face with ${f.v.length} sides</b>${areaOf(f.v).toFixed(1)} m²${tw?` · shared with cell ${tw[0]+1}`:''} · cell ${Math.round(volume(st.C[h.c]))} m³`+
    (sk?`<br>Skin: ${esc(sk.label)}${sk.zig?` · folds ${f.a==null?ZIG.fold:f.a}°, ${zigDepth(f.a).toFixed(2)} m deep${f.r?`, turned ${f.r}°`:''}`:''}${sk.bulge?` · steepness ${(f.d==null?.5:f.d).toFixed(2)}, ${sk.bulge>0?'bulges out':'dips in'} ${((f.d==null?.5:f.d)*.45*Math.sqrt(areaOf(f.v))).toFixed(2)} m`:''}${sk.kind==='cloth'?' (drawn as fiberglass cloth)':''}`+(fx?`<br>In the surface tests: high ${fmt(fx.high)} · mid ${fmt(fx.mid)} · low ${fmt(fx.low)} dB<br><small>far mic vs bare corridor, about 7 m of wall · ${fx.runs} run${fx.runs>1?'s':''}</small>`:sk.bulge?'<br>No clean test runs for this one.':' (not tested)'):'')}
function showTip(e,h){if(!h){tip.hidden=true;return}tip.innerHTML=tipHtml(h);const r=stage.getBoundingClientRect();tip.hidden=false;
  let x=e.clientX-r.left+14,y=e.clientY-r.top+14;if(x+tip.offsetWidth>r.width-panelWidth())x=e.clientX-r.left-tip.offsetWidth-14;tip.style.left=x+'px';tip.style.top=y+'px'}
const WANT={grow:['face'],poke:['face'],line:['joint'],move:['joint'],skin:['face'],add:['face'],remove:['item','joint','edge']};
const unitDrag={
  down(e){downAt=[e.clientX,e.clientY];if(st.tool!=='move'||e.shiftKey)return false;const h=find(e,['joint']);if(!h)return false;
    keep();const w=view.root.localToWorld(T(st.V[h.i])),n=new THREE.Vector3();view.camera.getWorldDirection(n);
    /* a joint on the ground slides on the ground */
    const flat=onGround(h.i)&&st.lock;dragging={i:h.i,flat,moved:false,plane:flat?new THREE.Plane(new THREE.Vector3(0,1,0),0):new THREE.Plane().setFromNormalAndCoplanarPoint(n,w)};
    view.controls.enabled=false;tip.hidden=true;return true},
  move(e){if(!shown)return;
    if(dragging){if(!dragging.moved&&Math.hypot(e.clientX-downAt[0],e.clientY-downAt[1])<4)return;dragging.moved=true;aim(e);const hit=new THREE.Vector3();if(ray.ray.intersectPlane(dragging.plane,hit)){const p=view.root.worldToLocal(hit);
      st.V[dragging.i]=[r4(p.x/K),r4(p.y/K),dragging.flat?0:r4(Math.max(0,p.z/K))];hover={type:'joint',i:dragging.i};draw()}return}
    const h=find(e,['item','joint','edge','face'].filter(t=>WANT[st.tool].includes(t)||t==='edge'||t==='item'));
    if(JSON.stringify(h)!==JSON.stringify(hover)){hover=h;draw()}showTip(e,h)},
  up(e){if(dragging){if(!dragging.moved)undo.pop();selJ=dragging.i;dragging=null;downAt=null;view.controls.enabled=true;changed();return}
    if(!e||!downAt||Math.hypot(e.clientX-downAt[0],e.clientY-downAt[1])>5){downAt=null;return}downAt=null;
    if(e.shiftKey){if(st.tool==='skin'){const h=find(e,['face']);if(h)toggleSel(h.c,h.i)}
      if(st.tool==='add'){const h=find(e,['item']);selI=h&&st.items[h.i].type==='floor'?(selI===h.i?null:h.i):null;draw();renderOpts();hint()}return}   /* Shift + drag pans; Shift + click selects */
    if(st.tool==='add'&&selI!=null){selI=null;draw();renderOpts();hint();return}   /* clicking away lets go of the floor */
    if(st.tool==='add'){const r=placeItem(e);if(typeof r==='string'){hint(r);return}if(r){hover=null;changed()}return}
    const h=find(e,WANT[st.tool]);if(!h){if(st.tool==='move'&&selJ!=null){selJ=null;draw();hint()}if(st.tool==='skin'&&selF.length){selF=[];draw();renderOpts();hint()}return}   /* clicking empty space lets go */
    if(st.tool==='grow'){const msg=grow(h.c,h.i);if(msg){hint(msg);return}}
    else if(st.tool==='poke')poke(h.c,h.i);
    else if(st.tool==='skin')skinFace(h.c,h.i);
    else if(st.tool==='remove'&&h.type==='item'){keep();st.items.splice(h.i,1)}
    else if(st.tool==='remove'){const ok=h.type==='edge'?removeEdge(E[h.i]):removeJoint(h.i);if(!ok){hint('That one can\'t be removed.');return}}
    else if(st.tool==='line'){if(selA==null||selA===h.i){selA=selA===h.i?null:h.i;draw();hint();return}
      const ok=split(selA,h.i);selA=null;if(!ok){draw();hint('Those two joints are not on the same face, or a pole already joins them.');return}}
    hover=null;changed()}};

/* ---------------------------------------------------------------- selected faces: the panel edits them live */
let sliding=false;
function toggleSel(c,i){const tw=twinOf(c,i),same=s=>(s[0]===c&&s[1]===i)||(tw&&s[0]===tw[0]&&s[1]===tw[1]),k=selF.findIndex(same);
  if(k>=0)selF.splice(k,1);else{selF.push([c,i]);const f=st.C[c].F[i],sk=f.skin&&SKINS[f.skin];   /* the panel takes this face's skin */
    if(sk){st.mat=sk.kind==='cloth'?'foam':sk.kind;st.shape=sk.bulge?(sk.bulge>0?'convex':'concave'):sk.zig?'zigzag':'flat';if(f.d!=null)st.steep=f.d;if(f.a!=null)st.fold=f.a;if(f.r!=null)st.turn=f.r}}
  draw();renderOpts();hint()}
function applySel(off){const k=skinKey(st.shape,st.mat);
  for(const[c,i]of selF){const f=st.C[c]&&st.C[c].F[i];if(!f)continue;const tw=twinOf(c,i);
    setSkin(f,tw&&st.C[tw[0]].F[tw[1]],off?null:k)}
  draw();renderStats();save()}
addEventListener('keydown',e=>{if(!shown||e.key!=='Escape')return;if(st.tool==='skin'&&selF.length){selF=[];draw();renderOpts();hint()}if(st.tool==='add'&&selI!=null){selI=null;draw();renderOpts();hint()}});

const cluDrag={down(e){return SND?SND.down(e):false},move(){},up(){}};   /* placing a speaker or mic (cluster-sound.js) */
const drag={down:e=>(st.mode==='network'?netDrag:st.mode==='cluster'?cluDrag:unitDrag).down(e),move:e=>(st.mode==='network'?netDrag:st.mode==='cluster'?cluDrag:unitDrag).move(e),up:e=>(st.mode==='network'?netDrag:st.mode==='cluster'?cluDrag:unitDrag).up(e)};

/* ---------------------------------------------------------------- panel */
const style=document.createElement('style');
style.textContent=`.vb-tip{position:absolute;z-index:5;max-width:300px;background:rgba(6,6,8,.94);border:1px solid #3a3a40;padding:8px 10px;font-size:12px;line-height:1.45;color:#cfcec8;pointer-events:none}
.vb-tip[hidden]{display:none}.vb-help>span:first-child::after,.vb-chk.vb-help::after{content:' ⓘ';color:#77767A;font-size:10px}
.vb-tut{position:absolute;z-index:6;left:24px;bottom:24px;width:min(380px,calc(100% - 48px));background:rgba(6,6,8,.96);border:1px solid #F2F1EC;padding:14px 16px;color:#cfcec8;font-size:13px;line-height:1.5}.vb-tut[hidden]{display:none}.vb-tut>b{display:block;color:#fff;font-size:15px;margin:2px 0 6px}.vb-tut p b{color:#fff}.vb-tut small{color:#77767A;letter-spacing:.1em}.vb-tut p{margin:0 0 10px}
.vb-tip b{display:block;color:#fff;font-size:12.5px;margin-bottom:2px}.vb-tip small{color:#77767A}
.vb-seg{display:flex;flex-wrap:wrap;gap:4px;margin:4px 0 8px}.vb-seg button{border:1px solid #2a2a30;padding:7px 10px;font-size:11px;letter-spacing:.08em;color:#cfcec8}
.vb-seg button[aria-pressed="true"]{background:#F2F1EC;color:#000;border-color:#F2F1EC;font-weight:700}.vb-seg button:hover{border-color:#fff}
.vb-n{display:flex;align-items:center;gap:8px;font-size:12px;color:var(--mute);margin-bottom:8px}.vb-n b{font:700 15px var(--wide);color:#fff;min-width:24px;text-align:center}.vb-n button{border:1px solid #2a2a30;padding:2px 9px;font-size:14px}
.vb-row{display:grid;grid-template-columns:78px 1fr 44px;gap:8px;align-items:center;font-size:12px;color:var(--mute)}.vb-row b{color:#fff;text-align:right;font-variant-numeric:tabular-nums}.vb-row input{width:100%}
.vb-chk{display:flex;align-items:center;gap:8px;font-size:12px;color:var(--mute);margin:4px 0}
.vb-hint{font-size:12.5px;color:var(--mute);margin:0 0 6px;min-height:1.4em}.vb-hint.warn{color:#FFD45E}
.vb-sw{display:inline-block;width:9px;height:9px;border-radius:2px;margin-right:6px;vertical-align:-1px}
.vb-stats{display:grid;grid-template-columns:repeat(4,1fr);gap:4px}.vb-stats div{border:1px solid #1f1f24;padding:8px 6px;display:grid;gap:2px}.vb-stats b{font:700 15px var(--wide);color:#fff;font-variant-numeric:tabular-nums}.vb-stats span{font-size:10px;color:#77767A;letter-spacing:.06em;text-transform:uppercase}
.vb-layers{display:grid;grid-template-columns:repeat(3,1fr);gap:0 8px;margin:4px 0 8px}
#vb-dims{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:2;overflow:visible}#vb-dims line,#vb-dims path{stroke:#cfcec8;stroke-width:.8;fill:none}#vb-dims .ext{stroke-opacity:.5}#vb-dims .gl{stroke-width:1.4}#vb-dims .lv{fill:#cfcec8;stroke:none}#vb-dims text{fill:#cfcec8;font-size:11px;font-family:var(--sans)}
body.vb-white #vb-dims line,body.vb-white #vb-dims path{stroke:#111}body.vb-white #vb-dims .lv{fill:#111}body.vb-white #vb-dims text{fill:#111}body.vb-white #hudL,body.vb-white #hudL *,body.vb-white #hudB{color:#222!important}body.vb-white #frame{opacity:.25}
.vb-fold{border:1px solid #1f1f24;margin:6px 0;padding:0 8px}.vb-fold>summary{display:flex;gap:8px;align-items:center;cursor:pointer;list-style:none;padding:8px 0;font-size:12px;color:var(--mute)}.vb-fold>summary::-webkit-details-marker{display:none}.vb-fold>summary b{color:#fff;font-weight:600;flex:1;font-variant-numeric:tabular-nums}.vb-fold>summary i{font-style:normal;font-size:10.5px;letter-spacing:.12em;text-transform:uppercase;border:1px solid #3a3a40;padding:3px 8px;color:#cfcec8}.vb-fold>summary .op,.vb-fold[open]>summary .cl{display:none}.vb-fold[open]>summary .op{display:inline}.vb-fold[open]>summary i{background:#F2F1EC;color:#000;border-color:#F2F1EC}.vb-fold h3{margin-top:10px}
.vb-unitonly[hidden]{display:none}#vb-mode{margin-bottom:10px}#vb-mode button{flex:1}
.vb-icons button{padding:7px 9px;display:inline-flex;align-items:center;justify-content:center}.vb-ptt{position:fixed;z-index:80;max-width:260px;background:rgba(6,6,8,.96);border:1px solid #3a3a40;padding:8px 10px;font-size:12px;line-height:1.45;color:#cfcec8;pointer-events:none}.vb-ptt[hidden]{display:none}.vb-ptt b{display:block;color:#fff;margin-bottom:2px;letter-spacing:.04em}
.vb-rules summary{cursor:pointer;font-size:12px;color:var(--mute);margin:2px 0 6px}.vb-kv{font-size:12.5px;color:#cfcec8;line-height:1.6;margin:8px 0 0}.vb-kv span{color:var(--mute)}
.vb-save{display:flex;gap:6px;margin:4px 0}.vb-save input{flex:1;min-width:0;background:#000;color:#fff;border:1px solid #3a3a3f;padding:6px 8px;font:inherit;font-size:13px}.vb-save button{border:1px solid #55545a;color:#fff;padding:6px 10px}
.vb-grid{max-height:460px;overflow-y:auto;scrollbar-width:thin;scrollbar-color:#333 transparent}.vb-gr{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;margin-bottom:8px}
.vb-pc .tick{position:absolute;top:4px;left:4px;width:16px;height:16px;border:1px solid #fff;background:#000a;font-size:11px;line-height:14px;text-align:center;color:#6CFFAE}.vb-pc .cnt{position:absolute;top:4px;right:5px;font-size:11px;font-weight:700;text-shadow:0 0 3px #000}.vb-pc.off{opacity:.38}.vb-pc.off:hover{opacity:.7}
.vb-card{position:relative;border:1px solid #1f1f24;background:#0b0b0e;cursor:pointer;border-top:2px solid var(--c)}.vb-card:hover{border-color:#fff}.vb-card img{display:block;width:100%;aspect-ratio:4/3;object-fit:cover;background:radial-gradient(#17171c,#0b0b0e)}
.vb-card .cap{display:flex;align-items:center;gap:2px;padding:4px 5px;font-size:11px;color:#cfcec8;white-space:nowrap;overflow:hidden}.vb-card .cap span{overflow:hidden;text-overflow:ellipsis}
.vb-card .dl{position:absolute;top:3px;right:3px;background:rgba(0,0,0,.6);color:#bbb;padding:1px 5px;font-size:10px}.vb-card .dl:hover,.vb-card .dl.arm{color:#FF5A5A}
.vb-lib-h{font-size:10.5px;letter-spacing:.14em;text-transform:uppercase;color:#77767A;margin:6px 0 4px}.vb-lib-f{display:flex;flex-wrap:wrap;gap:3px;margin:4px 0 6px}.vb-lib-f button{border:1px solid #2a2a30;padding:3px 7px;font-size:10.5px;color:#cfcec8}.vb-lib-f button[aria-pressed="true"]{border-color:#fff;color:#fff}
.vb-list{list-style:none;margin:0;padding:0;max-height:220px;overflow-y:auto}.vb-list li{display:grid;grid-template-columns:minmax(0,1fr) auto auto;gap:6px;align-items:center;padding:5px 0;border-bottom:1px solid #1a1a1e;font-size:12.5px}
.vb-list .ld{text-align:left;text-transform:none;letter-spacing:.02em;color:#F2F1EC;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.vb-list small{color:#77767A;margin-left:6px}
.vb-list .dl{color:#77767A;padding:2px 6px}.vb-list .dl:hover,.vb-list .dl.arm{color:#FF5A5A}`;
document.head.appendChild(style);
/* the tools, each with its icon and exactly what a click does */
const TOOLS={   /* in order of use: the everyday tools first */
  move:{name:'Move',svg:'<path d="M8 1.5v13M1.5 8h13M8 1.5L6.2 3.3M8 1.5l1.8 1.8M8 14.5l-1.8-1.8M8 14.5l1.8-1.8M1.5 8l1.8-1.8M1.5 8l1.8 1.8M14.5 8l-1.8-1.8M14.5 8l-1.8 1.8"/>',tip:'Drag a joint, or click it and use the arrow keys (Shift + up/down to lift, Alt for 1 cm steps). Joints on the ground slide along it.'},
  grow:{name:'Grow',svg:'<path d="M2.5 10.5l3-6h5l3 6-5.5 3z"/><path d="M8 4.5V1.2M6.3 2.8L8 1.2l1.7 1.6"/>',tip:'Click an outside face: a new cell grows out of it and the two cells share that face. Length and Variation set how far and how irregular.'},
  skin:{name:'Skin',svg:'<path d="M2.5 11.5l3-8h7l1 8z" fill="currentColor" fill-opacity=".35"/><path d="M2.5 11.5l3-8h7l1 8z"/>',tip:'Click a face to cover it with the chosen material and shape; click again to take it off. Shift + click faces to select them and change them live.'},
  poke:{name:'Poke',svg:'<path d="M2 12.5h12L8 3z"/><path d="M8 3v9.5M2 12.5l6-3 6 3"/>',tip:'Click a face: a new joint is pulled out of its centre (or pushed in) and the face becomes triangles. In / out sets how far.'},
  line:{name:'Line',svg:'<circle cx="3.5" cy="12.5" r="1.6"/><circle cx="12.5" cy="3.5" r="1.6"/><path d="M4.7 11.3l6.6-6.6"/>',tip:'Click two joints on the same face: a pole is added between them and the face splits in two.'},
  add:{name:'Add',svg:'<circle cx="8" cy="3" r="1.6"/><path d="M8 5v5M5.2 7h5.6M8 10l-2 4.5M8 10l2 4.5"/>',tip:'Click the ground or a floor to stand a 1.75 m person there, or click a wall to add a floor slab that fills the cell at a storey height.'},
  remove:{name:'Remove',svg:'<path d="M3 4.5h10M6.3 4.5V3h3.4v1.5M4.4 4.5l.7 9h5.8l.7-9"/>',tip:'Click a pole (its two faces join into one), a joint (its poles reconnect to the nearest joint), or a person or floor to delete it.'}};
const ticon=d=>`<svg width="18" height="18" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;

/* help on every control (user): title|text, by element id (or id:data-v for a button in a group). Put on the control (or
   its slider row / tick box label) whenever the panel is drawn, unless it already has its own; an ⓘ marks rows that have it */
const HELP={
 'vb-mode:unit':'Unit|Design one pod: its cells, skins, floors and people.','vb-mode:cluster':'Cluster|Pack saved pods into a dodecahedron, with even voids and a walkable path.','vb-mode:network':'Network|Place units and clusters on the Poblenou plot, or generate them.',
 'vb-new':'New cell|A fresh random cell that follows the rules (flat floor, headroom, size). Undo brings the old one back.','vb-undo':'Undo|Steps back one change.',
 'vb-mirror':'Mirror|Copies the whole frame across a vertical plane and joins the copy to it.','vb-jit':'Jitter|Moves every joint a little at random, by up to Jitter metres.','vb-j':'Jitter|How far Jitter moves each joint, at most.',
 'vb-lock':'Keep ground joints on the ground|Joints on the ground stay there when you move or jitter them, so the floor stays flat.',
 'vb-obj':'Export OBJ|Joints, poles and faces as an .obj file to open in Rhino.','vb-png':'Export PNG|The drawing area as a high-resolution picture, with dimensions if they are on.','vb-pngclr':'Transparent|Export the PNG with no background: only the shape (and the grid and dimensions, if they are on), to lay over other images.','vb-svg':'Export SVG|Linework for Illustrator; save as PDF from there.',
 'vb-dimchk':'Dimensions|Shows lengths and heights on the drawing.','vb-centre':'Centre (F)|Flies the camera to the middle of what you are working on.','vb-auto':'Centre on new shapes|Re-centres the camera when you make or load a shape or a cluster.',
 'vb-secax':'Section direction|Which way the section cuts through the shape.','vb-sp':'Cut at|Where the section cuts, from one side (0) to the other (1).',
 'vb-g':'Length|How far a grown cell reaches out from the face you click.','vb-v':'Variation|How much grown cells vary in shape: 0 is regular, 1 is wild.','vb-tri':'Triangulate the new cell|Splits the new cell\'s faces into triangles, for a faceted look.',
 'vb-h':'In / out|How far Poke pushes a face: below 0 pulls it in, above 0 pushes it out.','vb-st':'Steepness|How deep the convex or concave skin bulges.','vb-fa':'Fold angle|The angle of each zigzag fold: 90° is square, smaller is sharper.','vb-fr':'Fold turn|Turns the direction the zigzag folds run across the face.',
 'vb-unskin':'Remove skin from selected|Takes the skin off the faces you Shift-clicked.',
 'vb-sty':'Storey|The height from one floor to the next.','vb-min':'Min clear|The headroom a floor needs above it: lofts lower than this are not allowed.','vb-snap':'Snap floors to whole storeys|New floors go at whole storeys above the ground floor.',
 'vb-rot':'Turn|Which way the person or tree you place faces.','vb-fz':'Height|The height of the selected floor.','vb-fo':'Opening|How much of the floor is cut open, as a loft or a void with a glass railing.',
 'vb-fseed':'Shuffle opening|Cuts the floor opening in a new direction.','vb-fdel':'Delete floor|Removes the selected floor and what stands on it.',
 'vb-vol':'Volume|The size of new cells in cubic metres; their proportions are kept.',
 'vb-even':'Even|How regular new cells are: 1 spreads the points evenly, 0 leaves them random.','vb-jag':'Jagged|How sharp and irregular the faces of new cells are.',
 'vb-lean':'Lean|Tilts new cells by up to this angle.','vb-ld':'Lean dir|The compass direction new cells lean towards.','vb-roof':'Roof|The roof of new cells: peaked, flat or sloped.','vb-ra':'Roof angle|How steep a peaked or sloped roof is.','vb-rd':'Roof dir|The compass direction a sloped roof faces.',
 'vb-mf':'Floor at least|The smallest ground floor a new cell may have.','vb-mw':'Width at least|The narrowest the ground floor may be, so a person fits.',
 'vb-ptype':'Pod type|What kind of pod this is (home, collective, nature core...). It sets the colour and how clusters use it.','vb-name':'Name|A name for the shape you save.','vb-save':'Save|Saves the shape in the editor to your library as a new card.',
 'vb-libf':'Filter|Shows only one pod type in the library.',
 'vb-cg':'Void width|The even gap between pods inside a cluster.','vb-cfit':'Fit pods to each other|Trims each pod to its share of the dodecahedron, so neighbours have parallel walls and even voids, with floors at every storey.',
 'vb-cnew':'New cluster|A new random cluster from the same counts.','vb-cms':'Max slope|The steepest the path may climb. Steeper stretches are left out, so the path stops at a pod and starts again.','vb-cbw':'Path width|How wide the path deck is.',
 'vb-cpeople':'People|Shows or hides the people.','vb-cname':'Cluster name|A name for the cluster you save.','vb-csave':'Save cluster|Keeps this cluster in Saved clusters, to load again or place on the plot.',
 'vb-src':'Add|What a click on the plot, a roof or a unit adds.','vb-gap':'Gap|The clear space kept around every unit, from other units and existing buildings.',
 'vb-gn':'Units|How many units Generate makes.','vb-gh':'Max height|How high generated units may go (not used by Clusters).','vb-gs':'Spacing|The extra space between clusters, or between units for Spacious.','vb-gf':'Fill pods|How many library pods go into the gaps after the clusters.',
 'vb-gc':'Clear the network first|Starts Generate from an empty plot; untick to add to what is there.','vb-go':'Generate|Runs the chosen method. Press again to stop.',
 'vb-nundo':'Undo|Steps back one change to the network.','vb-nclear':'Clear network|Removes every unit (click twice).',
 'vb-nms':'Max slope|The steepest the network path may climb.','vb-npw':'Path width|How wide the network path deck is.','vb-npeople':'People|Shows or hides the people.',
 'vb-views:persp':'3D|The perspective view you can orbit.','vb-views:axo':'Axo|An axonometric drawing: parallel lines stay parallel.','vb-views:plan':'Plan|Looking straight down.','vb-views:front':'Front|The front elevation.','vb-views:right':'Right|The right side elevation.','vb-views:back':'Back|The back elevation.','vb-views:left':'Left|The left side elevation.','vb-views:section':'Section|Cuts through the shape to show inside; set the cut below.',
 'vb-style:dark':'Dark|Dark background, for working.','vb-style:white':'White|White background with dark lines, for drawings and exports.',
 'vb-W':'Width (W)|The width of new cells, in metres.','vb-D':'Depth (D)|The depth of new cells, in metres.','vb-H':'Height (H)|The height of new cells, in metres.',
 'layer:poles':'Poles|Shows or hides the steel poles.','layer:joints':'Joints|Shows or hides the joints.','layer:skins':'Skins|Shows or hides the skins on the faces.','layer:floors':'Floors|Shows or hides the floors.','layer:people':'People|Shows or hides the people and trees.','layer:paths':'Paths|Shows or hides the walkable path.','layer:grid':'Grid|Shows or hides the ground grid.',
 'vb-nname':'Network name|A name for the network you save.','vb-nsave':'Save network|Keeps this network in Saved networks, to load again.'};
const helpFor=el=>{const g=el.closest&&el.closest('[id]');if(el.dataset&&el.dataset.v!==undefined&&el.parentElement&&el.parentElement.id&&HELP[el.parentElement.id+':'+el.dataset.v])return HELP[el.parentElement.id+':'+el.dataset.v];return el.id?HELP[el.id]:null};
function applyHelp(root){root.querySelectorAll('[id^="vb-"],[id^="vb-"] > button,input[data-l],input[data-ctx],button[aria-label]').forEach(el=>{let h=helpFor(el);
    if(!h&&el.dataset.l)h=HELP['layer:'+el.dataset.l];if(!h&&el.dataset.ctx)h=(el.closest('label')||el).textContent.trim()+'|Shows or hides this part of the site model.';if(!h&&el.getAttribute('aria-label'))h=el.getAttribute('aria-label')+'|';if(!h)return;
  const t=el.type==='range'||el.type==='checkbox'?el.closest('label')||el:el;if(t.dataset.tt)return;t.dataset.tt=h;t.removeAttribute('title');t.classList.add('vb-help')})}
new MutationObserver(()=>{if(!helpQ){helpQ=true;requestAnimationFrame(()=>{helpQ=false;applyHelp(panel)})}}).observe(panel,{childList:true,subtree:true});let helpQ=false;

/* a short tutorial (user): shown once, the first time the builder opens; ? Tutorial brings it back */
const TUT=[['Voronoi builder','Three tabs, in order of scale. <b>Unit</b>: design one pod. <b>Cluster</b>: pack pods into a dodecahedron. <b>Network</b>: place units and clusters on the Poblenou plot.'],
 ['Moving around','Drag to orbit, Shift + drag to pan, scroll to zoom. Press <b>F</b> (or Centre) to fly back to the middle. The views (3D, Plan, Elevations, Section) are under Drawing.'],
 ['Unit: shape a pod','<b>New cell</b> makes a pod that follows the rules (flat floor, headroom). The tools, in order of use: move joints, grow, poke, skin, add floors and people. Shift + click a face or floor to select it and change it live.'],
 ['Your library','Pick a pod type, name it and <b>Save</b>. Click a card to load it. Examples can be edited (<b>Save over example</b>, ↺ restores) or hidden (✕).'],
 ['Cluster','Pick a zone at the top (Neighbourhood, Commercial...) and set its pods. Tick the pieces to use. <b>Fit</b> gives even voids, the path walks past every pod, and <b>Save</b> keeps the cluster.'],
 ['Network','Pick what to <b>Add</b> and click the plot, a roof or a unit. Or <b>Generate</b>: Clusters builds the clusters of every zone across the plot, then fills the gaps with library pods. Fit, floors, path and Save are below.'],
 ['Help everywhere','Hover anything marked ⓘ (or any button) for what it does. With serve.py running, everything you save goes into the database.']];
let tutI=-1;const tutBox=document.createElement('div');tutBox.className='vb-tut';tutBox.hidden=true;stage.appendChild(tutBox);
function tut(i){tutI=i;if(i<0||i>=TUT.length){tutBox.hidden=true;st.tutDone=true;save();return}const[t,b]=TUT[i];tutBox.hidden=false;
  tutBox.innerHTML=`<small>${i+1} / ${TUT.length}</small><b>${t}</b><p>${b}</p><div class="vb-seg"><button data-t="skip">${i===TUT.length-1?'Done':'Skip'}</button>${i?'<button data-t="back">Back</button>':''}${i<TUT.length-1?'<button data-t="next" style="background:#F2F1EC;color:#000;border-color:#F2F1EC;font-weight:700">Next</button>':''}</div>`;
  tutBox.querySelectorAll('[data-t]').forEach(bt=>bt.onclick=()=>tut(bt.dataset.t==='next'?i+1:bt.dataset.t==='back'?i-1:-1))}

/* panel tooltips: any element with data-tt="Title|text" */
const ptt=document.createElement('div');ptt.className='vb-ptt';ptt.hidden=true;document.body.appendChild(ptt);
document.addEventListener('mouseover',e=>{const el=e.target.closest&&e.target.closest('[data-tt]');if(!el||!shown){ptt.hidden=true;return}const[t,b]=el.dataset.tt.split('|');ptt.innerHTML=`<b>${t}</b>${b||''}`;ptt.hidden=false;
  const r=el.getBoundingClientRect();let x=r.left+r.width/2-ptt.offsetWidth/2;x=Math.max(8,Math.min(innerWidth-ptt.offsetWidth-8,x));ptt.style.left=x+'px';ptt.style.top=(r.bottom+8)+'px'});
document.addEventListener('mouseout',e=>{if(e.target.closest&&e.target.closest('[data-tt]'))ptt.hidden=true});
const HINT={add:'',grow:'Click an outside face to grow a new cell from it. The two cells share that face.',poke:'Click a face to pull a joint out of it. It turns into triangles.',line:'Click two joints on the same face to add a pole between them.',
  move:'Click a joint to select it and move it with the arrow keys, or drag it. Joints on the ground slide along it.',skin:'Click a face to put this skin on it (again to take it off). Shift + click faces to select them, then change their skin and steepness live. Esc clears.',remove:'Click a pole to remove it: its two faces become one. Click a joint to remove it: its poles reconnect to the nearest joint.'};
const ADDHINT={tree:'Click the ground or a floor to plant a tree there (about 5 m).',grass:'Click a wall of a cell: its floor at that level (the ground or the floor below) is planted with grass.',person:'Click the ground or a floor to stand a 1.75 m person there.',floor:'Click a wall of a cell near the height you want a floor. It fills the cell, level, snapped to a whole storey. Red means too little clear height. Shift + click a floor to set its height or cut a loft opening.'};
function hint(warn){if(!warn&&st.tool==='add'&&selI!=null&&st.items[selI]){const el=$('vb-hint');if(el){el.className='vb-hint';el.innerHTML=`<b style="color:#FF9A4D">Floor selected</b>. Height moves it live; it keeps filling the cell. Click away or Esc to let go.`}return}
  if(!warn&&st.tool==='add'){const el=$('vb-hint');if(el){el.className='vb-hint';el.textContent=ADDHINT[st.add]+' Remove takes pieces away.'}return}if(!warn&&st.tool==='skin'&&selF.length){const el=$('vb-hint');if(el){el.className='vb-hint';el.innerHTML=`<b style="color:#FF9A4D">${selF.length} face${selF.length>1?'s':''} selected</b>. Material, shape and steepness change ${selF.length>1?'them':'it'} live. Shift + click to add or drop a face, Esc to clear.`}return}
if(!warn&&st.tool==='move'&&selJ!=null&&st.V[selJ]){const p=st.V[selJ],el=$('vb-hint');if(el){el.className='vb-hint';el.innerHTML=`<b style="color:#FF9A4D">Joint ${selJ+1}</b> · x ${p[0].toFixed(2)} · y ${p[1].toFixed(2)} · z ${p[2].toFixed(2)} m<br>← → ↑ ↓ move it across, Shift + ↑ ↓ moves it up or down. 10 cm a press, hold Alt for 1 cm. Esc lets go.`}return}
const el=$('vb-hint');if(!el)return;el.className='vb-hint'+(warn?' warn':'');el.textContent=warn||(st.tool==='line'&&selA!=null?`Joint ${selA+1} picked. Now click another joint on the same face.`:HINT[st.tool]);if(!warn&&TOOLS[st.tool])el.insertAdjacentHTML('afterbegin',`<b style="color:#fff">${TOOLS[st.tool].name}</b> · `)}
const slider=(id,label,min,max,step,val,unit)=>`<label class="vb-row"><span>${label}</span><input type="range" id="${id}" min="${min}" max="${max}" step="${step}" value="${val}"><b id="${id}-v">${val}${unit||''}</b></label>`;
/* the side panel is rebuilt on every change; it keeps its scroll (user) unless the tab (unit, cluster, network) changed */
let textMode=null;
function text(){const m=st.mode,top=panel.scrollTop,same=m===textMode;textMode=m;text0();if(same){panel.scrollTop=top;requestAnimationFrame(()=>{panel.scrollTop=top})}}
function text0(){
  hudL.innerHTML=st.mode==='cluster'?`<div class="layername">Voronoi cluster</div><div style="color:var(--mute)">${st.clu.units.length} saved shapes in a dodecahedron</div>`:st.mode==='network'?`<div class="layername">Voronoi network</div><div style="color:var(--mute)">Units on the Poblenou plot, ${Math.round(SITE_AREA).toLocaleString()} m²</div>`:'<div class="layername">Voronoi builder</div><div style="color:var(--mute)">Steel pole frame · cells about 7 × 7 × 5 m</div>';hudR.innerHTML='';
  hudB.textContent='Drag to orbit · Shift + drag to pan · scroll to zoom · hover for lengths and angles';
  panel.innerHTML=`<h2>Voronoi builder</h2>
  <p class="lead">${st.mode==='network'?'Place units on the plot, each with a void around it.':'Voronoi cells as a steel pole frame. Click to change them.'}</p>
  <div class="vb-seg" id="vb-mode"><button data-v="unit" aria-pressed="${st.mode==='unit'}" data-tt="Unit|Shape one unit: its cells, skins, floors and people.">Unit</button><button data-v="cluster" aria-pressed="${st.mode==='cluster'}" data-tt="Cluster|Pack saved shapes into a dodecahedron (25 by default), with your gap between them.">Cluster</button><button data-v="network" aria-pressed="${st.mode==='network'}" data-tt="Network|Place many units on the real plot, with a gap (void) between them.">Network</button></div>
  <div class="vb-seg"><button id="vb-tut" data-tt="Tutorial|A short walk through the builder, a step at a time.">? Tutorial</button></div>
  <div id="vb-net"></div><div id="vb-clu"></div>
  <div class="vb-unitonly">
  <h3>Start</h3>
  <div class="vb-n"><span>Faces</span><button data-n="-1" aria-label="Fewer faces">−</button><b>${st.nf}</b><button data-n="1" aria-label="More faces">+</button>
    <span style="flex:1"></span><button id="vb-new" style="font-size:11px;letter-spacing:.08em;padding:6px 10px">New cell</button></div>
  <details class="vb-fold" data-fold="size" ${st.ui&&st.ui.size?'open':''}><summary><span>Size</span><b id="vb-sizesum">${st.W} × ${st.D} × ${st.H} m · ${st.vol} m³</b><i><span class="cl">Edit</span><span class="op">Done</span></i></summary>
  ${slider('vb-W','W',2,30,.5,st.W,' m')}${slider('vb-D','D',2,30,.5,st.D,' m')}${slider('vb-H','H',2,30,.5,st.H,' m')}
  <label class="vb-row"><span>Volume</span><input type="number" id="vb-vol" min="1" step="1" value="${st.vol}" style="width:100%;background:#000;color:#fff;border:1px solid #3a3a3f;padding:4px 6px;font:inherit;font-size:12px"><b>m³</b></label>
  <p class="vb-hint">W × D × H set the proportions; the cell is then scaled to hold the volume. Used by the next New cell (Grow keeps its own Length).</p></details>
  <details class="vb-fold" data-fold="adv" ${st.ui&&st.ui.adv?'open':''}><summary><span>Advanced options</span><b></b><i><span class="cl">Show</span><span class="op">Hide</span></i></summary>
  <h3>Form</h3>
  ${slider('vb-even','Even',0,1,.05,st.even)}${slider('vb-jag','Jagged',0,1,.05,st.jag)}${slider('vb-lean','Lean',0,30,1,st.lean,'°')}${slider('vb-ld','Lean dir',0,355,5,st.leanDir,'°')}
  <div class="vb-seg" id="vb-roof">${[['peaked','Peaked'],['flat','Flat'],['sloped','Sloped']].map(([v,l])=>`<button data-v="${v}" aria-pressed="${v===st.roof}">${l} roof</button>`).join('')}</div>
  <div id="vb-roofopts"></div>
  <p class="vb-hint">Used by the next New cell and Grow (Even only shapes new cells).</p>
  <h3>Rules for new cells <span style="color:#FFD45E">*</span></h3><div>
  ${slider('vb-mf','Floor at least',8,30,1,st.minFloor,' m²')}${slider('vb-mw','Width at least',2,4,.1,st.minWidth,' m')}
  <p class="vb-hint">A flat floor on the ground, and at least ${Math.round(HEAD_SHARE*100)}% of it with ${st.minClear} m clear above (Min clear, under Add → Floor).</p></div></details>
  <p class="vb-hint" id="vb-rule"></p>
  <h3>Tool</h3>
  <div class="vb-seg vb-icons" id="vb-tools">${Object.entries(TOOLS).map(([v,t])=>`<button data-v="${v}" aria-pressed="${v===st.tool}" aria-label="${t.name}" data-tt="${esc(t.name)}|${esc(t.tip)}">${ticon(t.svg)}</button>`).join('')}</div>
  <p class="vb-hint" id="vb-hint"></p>
  <div id="vb-opts"></div>
  <div class="vb-seg"><button id="vb-undo">Undo</button><button id="vb-mirror" title="Copy the whole frame across a vertical plane and join it">Mirror</button><button id="vb-jit" title="Move every joint a little at random">Jitter</button><button id="vb-obj" title="Joints, poles and faces as an .obj file for Rhino">Export OBJ</button></div>
  ${slider('vb-j','Jitter',.1,1.5,.1,st.jit,' m')}
  <label class="vb-chk"><input type="checkbox" id="vb-lock" ${st.lock?'checked':''}> Keep ground joints on the ground</label>
  </div>
  <h3>Drawing</h3>
  <div class="vb-seg" id="vb-views">${Object.entries(VIEWS).map(([k,l])=>`<button data-v="${k}" aria-pressed="${k===st.vmode}">${l}</button>`).join('')}</div>
  <div class="vb-seg"><button id="vb-centre" data-tt="Centre (F)|Fly the camera to the middle of the shape, cluster or network and frame it. Works in every view.">Centre (F)</button></div>
  <label class="vb-chk"><input type="checkbox" id="vb-auto" ${st.autoCentre!==false?'checked':''}> Centre on new shapes</label>
  <div id="vb-sec"></div>
  <div class="vb-seg" id="vb-style"><button data-v="dark" aria-pressed="${st.vstyle==='dark'}">Dark</button><button data-v="white" aria-pressed="${st.vstyle==='white'}">Drawing</button></div>
  <div class="vb-layers">${[['poles','Poles'],['joints','Joints'],['skins','Skins'],['floors','Floors'],['people','People'],['paths','Paths'],['grid','Grid']].map(([k,l])=>`<label class="vb-chk"><input type="checkbox" data-l="${k}" ${st.show[k]?'checked':''}> ${l}</label>`).join('')}<label class="vb-chk"><input type="checkbox" id="vb-dimchk" ${st.dims?'checked':''}> Dimensions</label></div>
  <div class="vb-seg"><button id="vb-png" title="The drawing area as a high-resolution picture, with dimensions">Export PNG</button><button id="vb-pngclr" aria-pressed="${!!st.pngClear}">Transparent</button><button id="vb-svg" title="Linework for Illustrator; save as PDF from there">Export SVG</button></div>
  <div class="vb-unitonly">
  <h3>Shape</h3><div id="vb-stats"></div>
  <h3>Saved shapes</h3>
  <div class="vb-save"><select id="vb-ptype" aria-label="Pod type" style="background:#000;color:#fff;border:1px solid #3a3a3f;padding:4px;font:inherit;font-size:12px">${Object.entries(PODS).map(([k,v])=>`<option value="${k}"${k===(st.ptype||"quiet")?" selected":""}>${v.label}</option>`).join("")}</select><input id="vb-name" placeholder="Name this shape" maxlength="40"><button id="vb-save">Save</button></div>${st.exFrom&&EX_ORIG.some(e=>e.name===st.exFrom)?`<div class="vb-seg"><button id="vb-saveex" data-tt="Save over the example|Replaces the example &quot;${esc(st.exFrom)}&quot; with what's in the editor (same name and card). Its ↺ button brings the original back." style="background:#F2F1EC;color:#000;border-color:#F2F1EC;font-weight:700">Save over example: ${esc(st.exFrom)}</button></div>`:''}<div class="vb-lib-f" id="vb-libf"></div><div class="vb-grid" id="vb-list"></div></div>`;
  panel.querySelectorAll('.vb-unitonly').forEach(d=>d.hidden=st.mode!=='unit');renderClu();
  $('vb-mode').querySelectorAll('button').forEach(b=>b.onclick=()=>setMode(b.dataset.v));$('vb-tut').onclick=()=>tut(0);renderNet();
  panel.querySelectorAll('[data-n]').forEach(b=>b.onclick=()=>{const n=clamp(st.nf+ +b.dataset.n,4,24);if(n===st.nf)return;st.nf=n;const u=undo.slice();keep();const last=undo.pop();fresh();undo=u.concat([last]);text()});   /* same seed: one cut more or less; Undo brings back what was there */
  $('vb-new').onclick=()=>{st.seed++;fresh()};
  panel.querySelectorAll('[data-fold]').forEach(d=>d.ontoggle=()=>{st.ui=Object.assign({},st.ui,{[d.dataset.fold]:d.open});save()});
  const sizeSum=()=>{const el=$('vb-sizesum');if(el)el.textContent=`${st.W} × ${st.D} × ${st.H} m · ${st.vol} m³`};
  for(const[id,k,u]of[['vb-even','even',''],['vb-jag','jag',''],['vb-lean','lean','°'],['vb-ld','leanDir','°']]){const el=$(id);el.oninput=()=>{st[k]=+el.value;$(id+'-v').textContent=st[k]+u;save()}}
  $('vb-roof').querySelectorAll('button').forEach(b=>b.onclick=()=>{st.roof=b.dataset.v;$('vb-roof').querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));renderRoof();save()});renderRoof();
  for(const k of['W','D','H'])$('vb-'+k).oninput=()=>{st[k]=+$('vb-'+k).value;$('vb-'+k+'-v').textContent=st[k]+' m';sizeSum();save()};
  $('vb-vol').onchange=()=>{const v=+$('vb-vol').value;if(v>0){st.vol=v;sizeSum();save()}else $('vb-vol').value=st.vol};
  $('vb-centre').onclick=centreView;$('vb-auto').onchange=()=>{st.autoCentre=$('vb-auto').checked;save()};
  $('vb-views').querySelectorAll('button').forEach(b=>b.onclick=()=>{setView(b.dataset.v);$('vb-views').querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));renderSec();save()});
  $('vb-style').querySelectorAll('button').forEach(b=>b.onclick=()=>{st.vstyle=b.dataset.v;$('vb-style').querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));applyStyle();save()});
  panel.querySelectorAll('[data-l]').forEach(el=>el.onchange=()=>{st.show[el.dataset.l]=el.checked;applyStyle();draw();save()});
  $('vb-dimchk').onchange=()=>{st.dims=$('vb-dimchk').checked;save()};
  $('vb-png').onclick=exportPng;$('vb-pngclr').onclick=()=>{st.pngClear=!st.pngClear;save();text()};$('vb-svg').onclick=exportSvg;renderSec();
  $('vb-mf').oninput=()=>{st.minFloor=+$('vb-mf').value;$('vb-mf-v').textContent=st.minFloor+' m²';save()};
  $('vb-mw').oninput=()=>{st.minWidth=+$('vb-mw').value;$('vb-mw-v').textContent=st.minWidth+' m';save()};
  ruleTxt();
  $('vb-tools').querySelectorAll('button').forEach(b=>b.onclick=()=>{st.tool=b.dataset.v;selA=null;selJ=null;selF=[];selI=null;$('vb-tools').querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));renderOpts();hint();draw();save()});
  $('vb-undo').onclick=()=>{const s=undo.pop();if(!s)return;Object.assign(st,JSON.parse(s));selA=null;selJ=null;selF=[];selI=null;hover=null;changed()};
  $('vb-mirror').onclick=()=>{selF=[];mirror();hover=null;changed()};
  $('vb-jit').onclick=()=>{jitter();hover=null;changed()};
  $('vb-j').oninput=()=>{st.jit=+$('vb-j').value;$('vb-j-v').textContent=st.jit+' m';save()};
  $('vb-lock').onchange=()=>{st.lock=$('vb-lock').checked;save()};
  $('vb-obj').onclick=exportObj;
  $('vb-save').onclick=saveShape;if($('vb-saveex'))$('vb-saveex').onclick=saveOverExample;$('vb-name').onkeydown=e=>{if(e.key==='Enter')saveShape()};
  renderOpts();hint();renderStats();renderSaved()}
function renderRoof(){const box=$('vb-roofopts');if(!box)return;if(st.roof==='flat'){box.innerHTML='';return}
  box.innerHTML=slider('vb-ra','Roof angle',5,60,1,st.roofAng,'°')+slider('vb-rd','Roof dir',0,355,5,st.roofDir,'°');
  $('vb-ra').oninput=()=>{st.roofAng=+$('vb-ra').value;$('vb-ra-v').textContent=st.roofAng+'°';save()};$('vb-rd').oninput=()=>{st.roofDir=+$('vb-rd').value;$('vb-rd-v').textContent=st.roofDir+'°';save()}}
function renderSec(){const box=$('vb-sec');if(!box)return;if(st.vmode!=='section'){box.innerHTML='';return}
  box.innerHTML=`<div class="vb-seg" id="vb-secax"><button data-v="front" aria-pressed="${st.secAxis==='front'}">Cut front to back</button><button data-v="right" aria-pressed="${st.secAxis==='right'}">Cut side to side</button></div>`+slider('vb-sp','Cut at',0,1,.01,st.secPos);
  $('vb-secax').querySelectorAll('button').forEach(b=>b.onclick=()=>{st.secAxis=b.dataset.v;setView('section');renderSec();save()});
  $('vb-sp').oninput=()=>{st.secPos=+$('vb-sp').value;const{pos}=secPlane();$('vb-sp-v').textContent=pos.toFixed(1)+' m';clipSection();save()}}
function renderOpts(){const box=$('vb-opts');if(!box)return;
  if(st.tool==='grow'){box.innerHTML=slider('vb-g','Length',2,10,.5,st.grow,' m')+slider('vb-v','Variation',0,1,.05,st.vary)+`<label class="vb-chk"><input type="checkbox" id="vb-tri" ${st.tri?'checked':''}> Triangulate the new cell</label>`;
    $('vb-g').oninput=()=>{st.grow=+$('vb-g').value;$('vb-g-v').textContent=st.grow+' m';save()};
    $('vb-v').oninput=()=>{st.vary=+$('vb-v').value;$('vb-v-v').textContent=st.vary;save()};
    $('vb-tri').onchange=()=>{st.tri=$('vb-tri').checked;save()};return}
  if(st.tool==='add'&&selI!=null&&st.items[selI]){const it=st.items[selI],zs=[...new Set(st.C[it.c].F.flatMap(f=>f.v))].map(i=>st.V[i][2]),lo=Math.ceil((Math.min(...zs)+.3)*10)/10,hi=Math.floor((Math.max(...zs)-.3)*10)/10;
    box.innerHTML=slider('vb-fz','Height',lo,hi,.1,it.z,' m')+slider('vb-fo','Opening',0,.7,.05,it.open||0)+`<p class="vb-hint" id="vb-fa"></p><div class="vb-seg"><button id="vb-fseed" title="Cut the opening in a new direction">Shuffle opening</button><button id="vb-fdel">Delete floor</button></div>`;
    const info=()=>{$('vb-fa').innerHTML=`${area2(floorShape(it).P).toFixed(1)} m²${it.open>0?`, ${Math.round(it.open*100)}% open with a glass railing`:''}<br>${clearTxt(it)}`};info();
    const live=(id,fn)=>{const el=$(id);el.oninput=()=>{if(!sliding){keep();sliding=true}fn(+el.value);info();draw();renderStats();save()};el.onchange=()=>{sliding=false}};
    live('vb-fz',v=>{it.z=r4(snapZ(v,it.c));$('vb-fz-v').textContent=it.z+' m'});
    live('vb-fo',v=>{it.open=v;$('vb-fo-v').textContent=Math.round(v*100)+'%'});
    $('vb-fseed').onclick=()=>{keep();it.seed=(it.seed||1)+1;if(!(it.open>0)){it.open=.35;$('vb-fo').value=.35}info();draw();renderStats();save()};
    $('vb-fdel').onclick=()=>{keep();st.items.splice(selI,1);selI=null;changed();renderOpts()};return}
  if(st.tool==='add'){box.innerHTML=`<div class="vb-seg" id="vb-items">${Object.entries(ITEMS).map(([k,l])=>`<button data-v="${k}" aria-pressed="${k===st.add}">${l}</button>`).join('')}</div>`+
      (st.add==='floor'?slider('vb-sty','Storey',2.2,4.5,.1,st.storey,' m')+slider('vb-min','Min clear',1.8,3.2,.1,st.minClear,' m')+`<label class="vb-chk"><input type="checkbox" id="vb-snap" ${st.snap?'checked':''}> Snap floors to whole storeys</label>`:'')+
      (st.add==='person'||st.add==='tree'?slider('vb-rot','Turn',0,345,15,st.rot,'°'):'');
    $('vb-items').querySelectorAll('button').forEach(b=>b.onclick=()=>{st.add=b.dataset.v;renderOpts();hint();save()});
    if($('vb-sty')){$('vb-sty').oninput=()=>{st.storey=+$('vb-sty').value;$('vb-sty-v').textContent=st.storey+' m';save()};
      $('vb-min').oninput=()=>{st.minClear=+$('vb-min').value;$('vb-min-v').textContent=st.minClear+' m';draw();save()};$('vb-snap').onchange=()=>{st.snap=$('vb-snap').checked;save()}}
    if($('vb-rot'))$('vb-rot').oninput=()=>{st.rot=+$('vb-rot').value;$('vb-rot-v').textContent=st.rot+'°';save()};
    return}
  if(st.tool==='poke'){box.innerHTML=slider('vb-h','In / out',-1,1.5,.05,st.h);$('vb-h').oninput=()=>{st.h=+$('vb-h').value;$('vb-h-v').textContent=st.h;save()};return}
  if(st.tool==='skin'){const k=skinKey(st.shape,st.mat),sk=SKINS[k];
    box.innerHTML=`<div class="vb-seg" id="vb-mats">${[['plastic','Plastic','#EFEDE8'],['foam','Foam','#E6E0D0'],['glass','Glass','#A9D8FF'],['green','Green wall','#4F8F3A']].map(([v,l,c])=>`<button data-v="${v}" aria-pressed="${v===st.mat}"${v==='foam'?' title="Tested as foam; drawn as fiberglass cloth"':''}><i class="vb-sw" style="background:${c}"></i>${l}</button>`).join('')}</div>
    <div class="vb-seg" id="vb-shapes">${[['flat','Flat'],['zigzag','Zigzag'],['convex','Convex'],['concave','Concave']].map(([v,l])=>`<button data-v="${v}" aria-pressed="${v===st.shape}">${l}</button>`).join('')}</div>
    ${sk.bulge?slider('vb-st','Steepness',.1,1.5,.05,st.steep):''}${sk.zig?slider('vb-fa','Fold angle',60,170,5,st.fold,'°')+slider('vb-fr','Fold turn',0,180,15,st.turn,'°'):''}
    <p class="vb-hint" style="margin-top:4px">${sk.fx?`${esc(sk.label)} in the surface tests: high ${fmt(FX[sk.fx].high)} · mid ${fmt(FX[sk.fx].mid)} · low ${fmt(FX[sk.fx].low)} dB (${FX[sk.fx].runs} run${FX[sk.fx].runs>1?'s':''})`:`${esc(sk.label)}: no clean test runs.`}</p>`;
    if(selF.length)box.insertAdjacentHTML('beforeend','<div class="vb-seg"><button id="vb-unskin">Remove skin from selected</button></div>');
    $('vb-mats').querySelectorAll('button').forEach(b=>b.onclick=()=>{st.mat=b.dataset.v;if(selF.length){keep();applySel()}renderOpts();save()});
    $('vb-shapes').querySelectorAll('button').forEach(b=>b.onclick=()=>{st.shape=b.dataset.v;if(selF.length){keep();applySel()}renderOpts();save()});
    const live=(id,key,unit)=>{const el=$(id);if(!el)return;el.oninput=()=>{st[key]=+el.value;$(id+'-v').textContent=st[key]+(unit||'');if(selF.length){if(!sliding){keep();sliding=true}applySel()}save()};el.onchange=()=>{sliding=false}};
    live('vb-st','steep');live('vb-fa','fold','°');live('vb-fr','turn','°');
    if(selF.length)$('vb-unskin').onclick=()=>{keep();applySel(true)};return}
  box.innerHTML=''}
function renderStats(){const box=$('vb-stats');if(!box)return;const L=E.map(e=>len(sub(st.V[e.a],st.V[e.b]))),sides={},seen=new Set();let faces=0,skins={};
  st.C.forEach(c=>c.F.forEach(f=>{const s=sig(f.v);if(seen.has(s))return;seen.add(s);faces++;sides[f.v.length]=(sides[f.v.length]||0)+1;if(f.skin)skins[f.skin]=(skins[f.skin]||0)+1}));
  const ext=a=>Math.max(...st.V.map(p=>p[a]))-Math.min(...st.V.map(p=>p[a])),vols=st.C.map(volume);
  box.innerHTML=`<div class="vb-stats"><div><b>${st.C.length}</b><span>Cells</span></div><div><b>${st.V.length}</b><span>Joints</span></div><div><b>${E.length}</b><span>Poles</span></div><div><b>${faces}</b><span>Faces</span></div></div>
  <p class="vb-kv"><span>Size</span> ${ext(0).toFixed(1)} × ${ext(1).toFixed(1)} × ${ext(2).toFixed(1)} m<br>
  <span>Cells</span> ${vols.length>1?`${Math.round(Math.min(...vols))} to ${Math.round(Math.max(...vols))} m³ · total ${Math.round(vols.reduce((a,b)=>a+b,0))} m³`:`${Math.round(vols[0]||0)} m³`}<br>
  <span>Poles</span> ${L.length?`${Math.min(...L).toFixed(2)} to ${Math.max(...L).toFixed(2)} m · ${L.reduce((a,b)=>a+b,0).toFixed(1)} m of steel`:'none'}<br>
  <span>Ground</span> ${(()=>{const gf=groundFloor();return gf?`floor ${gf.A.toFixed(1)} m² · `:''})()}${st.V.filter((p,i)=>onGround(i)).length} joints with base plates<br>
  <span>Faces</span> ${Object.keys(sides).sort((a,b)=>a-b).map(n=>`${sides[n]} × ${n} sides`).join(' · ')}<br>
  <span>Floors</span> ${(()=>{const fl=st.items.filter(i=>i.type==='floor');return fl.length?`${fl.length} · ${fl.reduce((a,i)=>a+area2(floorShape(i).P),0).toFixed(0)} m²${fl.some(tight)?` · <span style="color:#FF5A5A">${fl.filter(tight).length} under ${st.minClear} m clear</span>`:''}`:'none'})()} · <span>pieces</span> ${['person','tree','grass'].map(t=>[t,st.items.filter(i=>i.type===t).length]).filter(x=>x[1]).map(([t,n])=>`${n} ${ITEMS[t].toLowerCase()}${n>1&&t!=='stairs'?'s':''}`).join(' · ')||'none'}<br>
  <span>Skins</span> ${Object.keys(skins).length?Object.entries(skins).map(([k,n])=>`${n} ${SKINS[k].label.toLowerCase()}`).join(' · '):'none'}</p>`}
function saveShape(){const el=$('vb-name'),name=(el.value||'').trim()||'Shape '+(saved.length+1);
  const type=($('vb-ptype')||{}).value||'quiet';st.ptype=type;st.utype=type;saved.unshift({name,type,time:new Date().toISOString(),V:st.V,C:st.C,items:st.items});saved=saved.slice(0,40);draw();if(!storeSaved()){saved.shift();hint('Not saved: this browser is out of space.');return}el.value='';renderSaved()}
let armed=-1,xArmed=null;
/* the saved shapes as an asset library (user): a grid of cards, each with a small 3D picture of the shape rendered once in
   the background, its name and pod type; filter by type. Click a card to load the shape; your own cards can be deleted */
let thumbR=null;const thumbs=new Map();let thumbQ=[];
function thumbOf(shape){if(!thumbR){thumbR={r:new THREE.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true}),scene:new THREE.Scene(),cam:new THREE.PerspectiveCamera(30,4/3,.05,500)};thumbR.r.setPixelRatio(1);thumbR.r.setSize(240,180,false);
    thumbR.scene.add(new THREE.HemisphereLight(0xfff4e4,0x2a2622,.8));const k=new THREE.DirectionalLight(0xffffff,.8);k.position.set(-4,8,5);thumbR.scene.add(k);const root=new THREE.Group();root.rotation.x=-Math.PI/2;thumbR.scene.add(root);thumbR.root=root}
  const grp=new THREE.Group();thumbR.root.add(grp);const up=new THREE.Vector3(0,1,0);
  withUnit({...shape,pos:[0,0,0]},()=>{for(const e of edges()){const a=T(st.V[e.a]),b2=T(st.V[e.b]),d=b2.clone().sub(a),m=new THREE.Mesh(poleGeo,steel);m.position.copy(a).add(b2).multiplyScalar(.5);m.quaternion.setFromUnitVectors(up,d.clone().normalize());m.scale.set(1.6,d.length(),1.6);grp.add(m)}
    const by={},seen=new Set();st.C.forEach((c,ci)=>c.F.forEach((f,fi)=>{if(!f.skin||!SKINS[f.skin]||f.tw)return;const k2=sig(f.v);if(seen.has(k2))return;seen.add(k2);(by[SKINS[f.skin].kind]=by[SKINS[f.skin].kind]||[]).push([ci,fi])}));
    const REP={plastic:1,glass:1,green:leaves.userData.rep,cloth:glass.userData.rep};for(const[k2,list]of Object.entries(by))grp.add(new THREE.Mesh(skinGeo(list,REP[k2]),skinMat[k2]));drawItems(grp);tintUnit(podOf(shape),grp)});
  itemMeshes=[];
  const xs=shape.V.map(q=>q[0]),ys=shape.V.map(q=>q[1]),zs=shape.V.map(q=>q[2]),c=[(Math.min(...xs)+Math.max(...xs))/2,(Math.min(...ys)+Math.max(...ys))/2,(Math.min(...zs)+Math.max(...zs))/2],R=Math.max(Math.max(...xs)-Math.min(...xs),Math.max(...ys)-Math.min(...ys),Math.max(...zs)-Math.min(...zs))*K;
  const t=new THREE.Vector3(c[0]*K,c[2]*K,-c[1]*K);thumbR.cam.position.set(t.x+R*1.25,t.y+R*.95,t.z+R*1.55);thumbR.cam.lookAt(t);thumbR.r.render(thumbR.scene,thumbR.cam);
  const url=thumbR.r.domElement.toDataURL('image/png');disposeGroup(grp);thumbR.root.remove(grp);return url}
function pumpThumbs(){const job=thumbQ.shift();if(!job)return;if(!thumbs.has(job.key))try{thumbs.set(job.key,thumbOf(job.shape))}catch(e){thumbs.set(job.key,'')}
  document.querySelectorAll(`img[data-k="${CSS.escape(job.key)}"]`).forEach(im=>{const u=thumbs.get(job.key);if(u)im.src=u});setTimeout(pumpThumbs,16)}
const libKey=(s,ex)=>(ex?'ex:':'sv:')+s.name+'|'+(s.time||'')+'|'+s.V.length;
function renderSaved(){const box=$('vb-list');if(!box)return;const EX=window.VB_EXAMPLES||[],f=st.libF||'all';
  const fb=$('vb-libf');if(fb){fb.innerHTML=[['all','All'],...Object.entries(PODS).map(([k,v])=>[k,v.label])].map(([k,l])=>`<button data-lf="${k}" aria-pressed="${k===f}">${k==='all'?'':podDot(k)}${l}</button>`).join('');
    fb.querySelectorAll('[data-lf]').forEach(b=>b.onclick=()=>{st.libF=b.dataset.lf;save();renderSaved()})}
  const card=(s,i,ex)=>{const t=podOf(s),k=libKey(s,ex),u=thumbs.get(k);if(!u&&!thumbQ.some(j=>j.key===k))thumbQ.push({key:k,shape:s});
    return`<div class="vb-card" ${ex?`data-ex="${i}"`:`data-i="${i}"`} data-tt="${esc(s.name)} · ${PODS[t].label}|${esc(s.about||('Saved '+new Date(s.time).toLocaleDateString()))}" style="--c:${PODS[t].col}">
      <img data-k="${esc(k)}" alt="${esc(s.name)}" ${u?`src="${u}"`:''}><div class="cap">${podDot(t)}<span>${esc(s.name)}${s.edited?' <small style="color:#6CFFAE">edited</small>':''}</span></div>${ex?`${s.edited?`<button class="dl" style="right:auto;left:3px" data-xr="${esc(s.name)}" aria-label="Restore the original ${esc(s.name)}" title="Restore the original">↺</button>`:''}<button class="dl${xArmed===s.name?' arm':''}" data-xh="${esc(s.name)}" aria-label="Hide ${esc(s.name)}">${xArmed===s.name?'Hide?':'✕'}</button>`:''}${ex?'':`<button class="dl${armed===i?' arm':''}" data-del="${i}" aria-label="Delete ${esc(s.name)}">${armed===i?'Delete?':'✕'}</button>`}</div>`};
  const mine=saved.map((s,i)=>[s,i]).filter(([s])=>f==='all'||podOf(s)===f),exs=EX.map((s,i)=>[s,i]).filter(([s])=>f==='all'||podOf(s)===f);
  box.innerHTML=`<p class="vb-hint" style="margin:0 0 4px">${whereSaved()}</p>`+(mine.length?`<p class="vb-lib-h">Your shapes</p><div class="vb-gr">${mine.map(([s,i])=>card(s,i,false)).join('')}</div>`:'')+(exs.length?`<p class="vb-lib-h">Examples</p><div class="vb-gr">${exs.map(([s,i])=>card(s,i,true)).join('')}</div>`:'')+(exOv.hidden.length?`<p class="vb-hint"><a href="#" id="vb-xshow" style="color:inherit">${st.xShow?'Hide':'Show'} hidden examples (${exOv.hidden.length})</a></p>${st.xShow?`<ul class="vb-list">${exOv.hidden.map(n=>`<li><span style="flex:1">${esc(n)}</span><button data-xu="${esc(n)}">Bring back</button></li>`).join('')}</ul>`:''}`:'')+(!mine.length&&!exs.length?'<p class="vb-hint">Nothing of this type yet.</p>':'');
  box.querySelectorAll('[data-ex]').forEach(b=>b.onclick=e=>{if(e.target.closest('[data-xh],[data-xr]'))return;const s=EX[+b.dataset.ex];keep();st.exFrom=s.name;text();st.ptype=podOf(s);st.utype=podOf(s);st.V=JSON.parse(JSON.stringify(s.V));st.C=JSON.parse(JSON.stringify(s.C));st.items=JSON.parse(JSON.stringify(s.items||[]));selA=null;selJ=null;selF=[];selI=null;hover=null;changed();if(st.vmode!=='persp')setView(st.vmode);autoCentre()});
  box.querySelectorAll('[data-i]').forEach(b=>b.onclick=e=>{if(e.target.closest('[data-del]'))return;st.exFrom=null;setTimeout(autoCentre,0);const s=saved[+b.dataset.i];keep();st.ptype=podOf(s);st.utype=podOf(s);st.V=JSON.parse(JSON.stringify(s.V));st.C=JSON.parse(JSON.stringify(s.C));st.items=JSON.parse(JSON.stringify(s.items||[])).filter(it=>KEEP_ITEMS.includes(it.type));selA=null;hover=null;changed()});
  box.querySelectorAll('[data-xh]').forEach(b=>b.onclick=e=>{e.stopPropagation();const n=b.dataset.xh;if(xArmed!==n){xArmed=n;renderSaved();return}xArmed=null;if(!exOv.hidden.includes(n))exOv.hidden.push(n);if(st.exFrom===n)st.exFrom=null;storeEx();text()});
  box.querySelectorAll('[data-xr]').forEach(b=>b.onclick=e=>{e.stopPropagation();delete exOv.edits[b.dataset.xr];storeEx();text()});
  box.querySelectorAll('[data-xu]').forEach(b=>b.onclick=()=>{exOv.hidden=exOv.hidden.filter(n=>n!==b.dataset.xu);storeEx();text()});
  if($('vb-xshow'))$('vb-xshow').onclick=e=>{e.preventDefault();st.xShow=!st.xShow;renderSaved()};
  box.querySelectorAll('[data-del]').forEach(b=>b.onclick=e=>{e.stopPropagation();const i=+b.dataset.del;if(armed!==i){armed=i;renderSaved();return}armed=-1;saved.splice(i,1);storeSaved();renderSaved()});
  setTimeout(pumpThumbs,30)}
function exportObj(){let s='# Sound Syntax Voronoi builder, metres, z up\n';st.V.forEach(p=>s+=`v ${p[0]} ${p[1]} ${p[2]}\n`);
  E.forEach(e=>s+=`l ${e.a+1} ${e.b+1}\n`);st.C.forEach((c,ci)=>{s+=`g cell_${ci+1}\n`;c.F.forEach(f=>s+=`f ${f.v.map(i=>i+1).join(' ')}\n`)});
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([s],{type:'text/plain'}));a.download='voronoi-frame.obj';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}
function changed(){draw();renderStats();hint();save()}
let lastOk=true;
/* the ground floor of cell 1: the face that lies on the ground */
function groundFloor(){const c=st.C[0];if(!c)return null;const f=c.F.find(f=>f.v.every(i=>st.V[i][2]<GROUND));if(!f)return null;const P=f.v.map(i=>st.V[i]);return{A:area2(P),W:widthOf(hull2(P))}}
function ruleTxt(){const el=$('vb-rule');if(!el)return;const g=groundFloor();
  el.className='vb-hint'+(lastOk?'':' warn');el.textContent=lastOk?(g?`Ground floor ${g.A.toFixed(1)} m², ${g.W.toFixed(1)} m across at the narrowest.`:'This cell has no flat ground floor.'):'No variation of this seed met the rules, so this is the plain cell. Try New cell, more faces, or looser rules.'}
function fresh(){st.utype=null;st.exFrom=null;lastOk=newCell();ruleTxt();selA=null;selJ=null;selF=[];hover=null;changed();autoCentre()}

/* ---------------------------------------------------------------- keys: move the picked joint. The arrows follow the view, snapped
   to the nearest plan axis, so ↑ always moves it away from you; Shift + ↑ ↓ moves it up or down */
let lastKey=0;
addEventListener('keydown',e=>{if(!shown||st.tool!=='move'||selJ==null||!st.V[selJ])return;if(e.target.tagName==='INPUT'||e.target.tagName==='SELECT'||e.ctrlKey||e.metaKey)return;
  if(e.key==='Escape'){selJ=null;draw();hint();return}
  if(!['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key))return;e.preventDefault();
  const step=e.altKey?.01:.1,p=st.V[selJ].slice();
  if(e.shiftKey&&(e.key==='ArrowUp'||e.key==='ArrowDown')){
    if(onGround(selJ)&&st.lock&&e.key==='ArrowUp'){hint('This joint is held on the ground. Untick "Keep ground joints on the ground" to lift it.');return}
    p[2]=Math.max(0,p[2]+(e.key==='ArrowUp'?step:-step))}
  else{const w=new THREE.Vector3();view.camera.getWorldDirection(w);const f=w.applyQuaternion(view.root.quaternion.clone().invert());
    const fw=Math.abs(f.x)>Math.abs(f.y)?[Math.sign(f.x),0]:[0,Math.sign(f.y)],rt=[fw[1],-fw[0]];
    const d=e.key==='ArrowUp'?fw:e.key==='ArrowDown'?[-fw[0],-fw[1]]:e.key==='ArrowRight'?rt:[-rt[0],-rt[1]];
    p[0]+=d[0]*step;p[1]+=d[1]*step}
  const now=performance.now();if(now-lastKey>800)keep();lastKey=now;
  st.V[selJ]=p.map(r4);changed()});

/* ---------------------------------------------------------------- drawings: flat true-scale views (axo, plan, four elevations, a
   section), a white drawing style, dimensions, layers, and PNG / SVG export of what is on screen */
const persp=view.camera,ortho=new THREE.OrthographicCamera(-1,1,1,-1,.01,500);
const VIEWS={persp:'3D',axo:'Axo',plan:'Plan',front:'Front',right:'Right',back:'Back',left:'Left',section:'Section'};
/* where each flat view looks from, in the frame's own axes (z up), and which way is up on screen */
const LOOK={axo:{d:[1,-1,1],up:[0,0,1]},plan:{d:[0,0,1],up:[0,1,0]},front:{d:[0,-1,0],up:[0,0,1]},right:{d:[1,0,0],up:[0,0,1]},back:{d:[0,1,0],up:[0,0,1]},left:{d:[-1,0,0],up:[0,0,1]}};
const toWorld=v=>new THREE.Vector3(v[0],v[2],-v[1]);   /* the frame's z-up axes in the scene's y-up axes */
let perspSaved=null,orthoHalf=1;
/* centre the camera on what is being worked on (user): the shape, the cluster, or the network's units (else the plot) */
function centreView(){let b;if(st.mode==='network'&&st.net.length){const P=st.net.flatMap(u=>u.V.map(q=>[q[0]+P3(u)[0],q[1]+P3(u)[1],q[2]+P3(u)[2]]));const lo=[0,1,2].map(a=>Math.min(...P.map(p=>p[a]))),hi=[0,1,2].map(a=>Math.max(...P.map(p=>p[a])));b={lo,hi}}else b=bounds();
  startFly(flyGoal(b.lo,b.hi))}
const autoCentre=()=>{if(st.autoCentre!==false&&shown)setTimeout(centreView,30)};
addEventListener('keydown',e=>{if(!shown||e.ctrlKey||e.metaKey||e.altKey)return;if(['INPUT','SELECT','TEXTAREA'].includes(e.target.tagName))return;if(e.key==='f'||e.key==='F'){e.preventDefault();centreView()}});
function bounds(){if(st.mode==='cluster'&&st.clu.units.length){const P=st.clu.units.flatMap(u=>u.V.map(q=>[q[0]+u.pos[0],q[1]+u.pos[1],q[2]+u.pos[2]]));const lo=[0,1,2].map(a=>Math.min(...P.map(p=>p[a]))),hi=[0,1,2].map(a=>Math.max(...P.map(p=>p[a])));return{lo,hi,c:lo.map((v,a)=>(v+hi[a])/2)}}
  if(st.mode==='network'){const P=[...SITE.map(q=>[q[0],q[1],0]),...st.net.flatMap(u=>u.V.map(q=>[q[0]+u.pos[0],q[1]+u.pos[1],q[2]]))];const lo=[0,1,2].map(a=>Math.min(...P.map(p=>p[a]))),hi=[0,1,2].map(a=>Math.max(...P.map(p=>p[a])));return{lo,hi,c:lo.map((v,a)=>(v+hi[a])/2)}}
  const P=st.V.concat(st.items.filter(i=>i.p).map(i=>i.p));const lo=[0,1,2].map(a=>Math.min(...P.map(p=>p[a]))),hi=[0,1,2].map(a=>Math.max(...P.map(p=>p[a])));return{lo,hi,c:lo.map((v,a)=>(v+hi[a])/2)}}
function secPlane(){const b=bounds(),a=st.secAxis==='front'?1:0,pos=b.lo[a]+(b.hi[a]-b.lo[a])*st.secPos;return{a,pos}}
function setView(m){const was=st.vmode;st.vmode=m;renderer.clippingPlanes=[];
  if(was==='persp'&&m!=='persp')perspSaved={p:persp.position.clone(),t:view.controls.target.clone()};
  if(m==='persp'){persp.up.set(0,1,0);view.camera=persp;view.controls.object=persp;view.controls.enableRotate=true;if(perspSaved){persp.position.copy(perspSaved.p);view.controls.target.copy(perspSaved.t)}view.controls.update();resize();applyStyle();return}
  const b=bounds(),L=LOOK[m==='section'?st.secAxis:m],c=view.root.localToWorld(T(b.c)),dw=toWorld(L.d).normalize(),R=Math.max(...[0,1,2].map(a=>b.hi[a]-b.lo[a]))*K;
  ortho.up.copy(toWorld(L.up));ortho.position.copy(c).addScaledVector(dw,60);ortho.zoom=1;orthoHalf=R*.85;view.camera=ortho;view.controls.object=ortho;view.controls.target.copy(c);view.controls.enableRotate=m==='axo';ortho.lookAt(c);view.controls.update();
  if(m==='section')clipSection();resize();applyStyle()}
function clipSection(){const{a,pos}=secPlane(),n=a===1?[0,1,0]:[-1,0,0],wn=toWorld(n),pl=new THREE.Plane(wn,0);pl.constant=-wn.dot(toWorld(a===1?[0,pos*K,0]:[pos*K,0,0]));renderer.clippingPlanes=[pl]}
/* keep the flat camera's frustum matched to the canvas */
function fitOrtho(){if(view.camera!==ortho)return;const w=canvas.clientWidth||1,h=canvas.clientHeight||1,a=w/h;if(ortho.top!==orthoHalf||Math.abs(ortho.right-orthoHalf*a)>1e-9){ortho.top=orthoHalf;ortho.bottom=-orthoHalf;ortho.left=-orthoHalf*a;ortho.right=orthoHalf*a;ortho.updateProjectionMatrix()}}
/* drawing style: white background, near-black poles, white model */
const STYLE_MATS=()=>[[steel,{color:0x1b1c1f,metalness:0,roughness:1}],[plateMat,{color:0x1b1c1f,metalness:0}],[skinMat.plastic,{color:0xffffff,roughness:1}],[skinMat.cloth,{map:null,bumpMap:null,color:0xf1efe9,opacity:.95}],[skinMat.glass,{color:0xcfe6f7,opacity:.45}],[slabMat,{color:0xdedcd8}],[personMat,{color:0xffffff}]];
let styleSaved=null;
function applyStyle(){const white=st.vstyle==='white';
  if(!styleSaved)styleSaved=STYLE_MATS().map(([m,o])=>[m,Object.fromEntries(Object.keys(o).map(k=>[k,m[k]&&m[k].isColor?m[k].getHex():m[k]]))]);
  STYLE_MATS().forEach(([m,o],i)=>{const src=white?o:styleSaved[i][1];for(const[k,v]of Object.entries(src)){if(k==='color')m.color.setHex(v);else m[k]=v}m.needsUpdate=true});
  view.scene.background=white?new THREE.Color(0xffffff):null;grid.material.transparent=true;grid.material.opacity=white?.12:.6;grid.visible=st.show.grid&&st.mode!=='network';
  document.body.classList.toggle('vb-white',white&&shown);styleCtx()}
/* dimensions on the flat views: overall sizes and floor levels */
const dimSvg=document.createElementNS('http://www.w3.org/2000/svg','svg');dimSvg.id='vb-dims';stage.appendChild(dimSvg);
const scr=p=>{const r=canvas.getBoundingClientRect(),w=view.root.localToWorld(T(p)).project(view.camera);return[(w.x+1)/2*r.width,(1-w.y)/2*r.height,w.z]};
/* a dimension from screen point a to b, set off by off px to the right of the direction a -> b, with slash ticks,
   extension lines back to the object and the label outside */
function dimLine(a,b,label,off){const dx=b[0]-a[0],dy=b[1]-a[1],L=Math.hypot(dx,dy)||1,ux=dx/L,uy=dy/L,nx=-uy,ny=ux,A=[a[0]+nx*off,a[1]+ny*off],B=[b[0]+nx*off,b[1]+ny*off],e=Math.sign(off)*5,t=4;
  const ang=Math.atan2(dy,dx)*180/Math.PI,rot=ang>90?ang-180:ang<-90?ang+180:ang,mx=(A[0]+B[0])/2+nx*Math.sign(off)*11,my=(A[1]+B[1])/2+ny*Math.sign(off)*11;
  const sl=P=>`<line x1="${P[0]-(ux-nx)*t}" y1="${P[1]-(uy-ny)*t}" x2="${P[0]+(ux-nx)*t}" y2="${P[1]+(uy-ny)*t}"/>`;
  return`<line x1="${A[0]-ux*6}" y1="${A[1]-uy*6}" x2="${B[0]+ux*6}" y2="${B[1]+uy*6}"/>`+
    `<line class="ext" x1="${a[0]+nx*e}" y1="${a[1]+ny*e}" x2="${A[0]+nx*e}" y2="${A[1]+ny*e}"/><line class="ext" x1="${b[0]+nx*e}" y1="${b[1]+ny*e}" x2="${B[0]+nx*e}" y2="${B[1]+ny*e}"/>`+sl(A)+sl(B)+
    `<text x="${mx}" y="${my}" transform="rotate(${rot} ${mx} ${my})" text-anchor="middle" dominant-baseline="middle">${label}</text>`}
function drawDims(){const m=st.vmode,flat=m!=='persp'&&m!=='axo';if(!shown||!st.dims||!flat||!st.V.length){dimSvg.innerHTML='';return}
  const b=bounds(),{lo,hi}=b,f=n=>n.toFixed(2)+' m';let o='';
  if(m==='plan'){o+=dimLine(scr([lo[0],lo[1],0]),scr([hi[0],lo[1],0]),f(hi[0]-lo[0]),28);o+=dimLine(scr([hi[0],lo[1],0]),scr([hi[0],hi[1],0]),f(hi[1]-lo[1]),28)}
  else{const ax=m==='front'||m==='back'||(m==='section'&&st.secAxis==='front')?0:1,o2=ax?0:1,side=(m==='back'||m==='left')?-1:1,mid=(lo[o2]+hi[o2])/2,P=(t,z)=>{const q=[0,0,z];q[ax]=t;q[o2]=mid;return q};
    const A=scr(P(lo[ax],0)),B=scr(P(hi[ax],0)),[l,r]=A[0]<B[0]?[lo[ax],hi[ax]]:[hi[ax],lo[ax]];
    o+=dimLine(scr(P(l,0)),scr(P(r,0)),f(hi[ax]-lo[ax]),30);o+=dimLine(scr(P(r,0)),scr(P(r,hi[2])),f(hi[2]),30);
    const lv=[0,...st.items.filter(i=>i.type==='floor').map(i=>i.z)],G=scr(P(l,0)),G2=scr(P(r,0));o+=`<line x1="${G[0]-30}" y1="${G[1]}" x2="${G2[0]+30}" y2="${G2[1]}" class="gl"/>`;
    for(const z of[...new Set(lv)]){const q=scr(P(l,z));o+=`<path d="M${q[0]-20} ${q[1]}l-6 -8h12z" class="lv"/><line x1="${q[0]-40}" y1="${q[1]}" x2="${q[0]-8}" y2="${q[1]}"/><text x="${q[0]-44}" y="${q[1]-4}" text-anchor="end">${z?'+'+z.toFixed(2):'±0.00'}</text>`}}
  dimSvg.innerHTML=o}
/* export: a picture of the drawing area (the canvas left of the panel), with the dimensions */
const download=(href,name)=>{const a=document.createElement('a');a.href=href;a.download=name;document.body.appendChild(a);a.click();a.remove()};
function exportPng(){const pr=renderer.getPixelRatio(),clear=!!st.pngClear,bg0=view.scene.background;if(clear)view.scene.background=null;   /* transparent: nothing behind the shape */
  renderer.setPixelRatio(pr*2);resize();fitOrtho();view.controls.update();renderer.render(view.scene,view.camera);
  const W=canvas.width,H=canvas.height,cw=canvas.clientWidth,dw=Math.round(W*(cw-panelWidth())/cw),c2=document.createElement('canvas');c2.width=dw;c2.height=H;const x=c2.getContext('2d');
  if(!clear){x.fillStyle=st.vstyle==='white'?'#fff':'#000';x.fillRect(0,0,dw,H)}x.drawImage(canvas,0,0,dw,H,0,0,dw,H);view.scene.background=bg0;renderer.setPixelRatio(pr);resize();
  const col=st.vstyle==='white'?'#111':'#cfcec8',img=new Image(),svg=`<svg xmlns="http://www.w3.org/2000/svg" width="${cw}" height="${canvas.clientHeight}"><style>line,path{stroke:${col};stroke-width:.8;fill:none}.ext{stroke-opacity:.5}.gl{stroke-width:1.4}.lv{fill:${col};stroke:none}text{fill:${col};font:11px Helvetica,Arial,sans-serif}</style>${dimSvg.innerHTML}</svg>`;
  img.onload=()=>{x.drawImage(img,0,0,cw*W/cw,canvas.clientHeight*H/canvas.clientHeight);download(c2.toDataURL('image/png'),`voronoi-${st.vmode}${clear?'-transparent':''}.png`)};
  img.onerror=()=>download(c2.toDataURL('image/png'),`voronoi-${st.vmode}${clear?'-transparent':''}.png`);img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg)}
/* SVG linework: skins, floors, people and poles projected from the current view, drawn back to front; a section drops
   (or cuts) what lies in front of the cut */
function exportSvg(){if(st.mode==='network'){netMsg='SVG export works on one unit for now; use Export PNG for the network.';renderNet();return}const cw=canvas.clientWidth-panelWidth(),ch=canvas.clientHeight,els=[];
  const sec=st.vmode==='section'?secPlane():null,keepSide=p=>!sec||(sec.a===1?p[1]>=sec.pos-1e-9:p[0]<=sec.pos+1e-9);
  const sd=p=>sec?(sec.a===1?p[1]-sec.pos:sec.pos-p[0]):1,clipPoly=P=>{if(!sec)return P;const o=[];P.forEach((A,k)=>{const B=P[(k+1)%P.length],a=sd(A),b=sd(B);if(a>=0)o.push(A);if((a>=0)!==(b>=0)){const t=a/(a-b);o.push([A[0]+(B[0]-A[0])*t,A[1]+(B[1]-A[1])*t,A[2]+(B[2]-A[2])*t])}});return o};
  const poly=(P,fill,stroke,op)=>{P=clipPoly(P);if(P.length<3)return;const S=P.map(scr),z=S.reduce((a,q)=>a+q[2],0)/S.length;els.push({z,s:`<polygon points="${S.map(q=>q[0].toFixed(1)+','+q[1].toFixed(1)).join(' ')}" fill="${fill}"${op?` fill-opacity="${op}"`:''} stroke="${stroke}" stroke-width=".6"/>`})};
  const FILL={plastic:'#ffffff',cloth:'#efece4',glass:'#d6ebfa'};
  if(st.show.skins){const seen=new Set();st.C.forEach(c=>c.F.forEach(f=>{if(!f.skin||!SKINS[f.skin]||f.tw)return;const k=sig(f.v);if(seen.has(k))return;seen.add(k);const kd=SKINS[f.skin].kind;poly(f.v.map(i=>st.V[i]),FILL[kd],'#555',kd==='glass'?.6:0)}))}
  if(st.show.floors)st.items.filter(i=>i.type==='floor').forEach(it=>{const P=floorShape(it).P;if(P.length>2)poly(P.map(q=>[q[0],q[1],it.z]),'#d9d7d2','#222')});
  if(st.show.people)st.items.filter(i=>i.type==='person').forEach(it=>{const r=(it.rot||0)*Math.PI/180,cs=Math.cos(r),sn=Math.sin(r);
    for(const[w,d,h,x,y,z]of PERSON){const C=[];for(const sx of[-1,1])for(const sy of[-1,1])for(const sz of[-1,1]){const lx=x+sx*w/2,ly=y+sy*d/2;C.push([it.p[0]+lx*cs-ly*sn,it.p[1]+lx*sn+ly*cs,it.p[2]+z+sz*h/2])}
      if(!C.every(keepSide))continue;const S=C.map(scr),H2=hull2(S.map(q=>[q[0],q[1]]));els.push({z:S.reduce((a,q)=>a+q[2],0)/8,s:`<polygon points="${H2.map(q=>q[0].toFixed(1)+','+q[1].toFixed(1)).join(' ')}" fill="#fff" stroke="#111" stroke-width=".8"/>`})}});
  if(st.show.poles)E.forEach(e=>{let A=st.V[e.a],B=st.V[e.b];if(sec){const a=sd(A),b=sd(B);if(a<0&&b<0)return;if(a<0||b<0){const t=a/(a-b),X=[A[0]+(B[0]-A[0])*t,A[1]+(B[1]-A[1])*t,A[2]+(B[2]-A[2])*t];if(a<0)A=X;else B=X}}
    const a=scr(A),b=scr(B);els.push({z:(a[2]+b[2])/2-1e-4,s:`<line x1="${a[0].toFixed(1)}" y1="${a[1].toFixed(1)}" x2="${b[0].toFixed(1)}" y2="${b[1].toFixed(1)}" stroke="#111" stroke-width="1.4" stroke-linecap="round"/>`})});
  els.sort((p,q)=>q.z-p.z);
  const dims=st.dims&&dimSvg.innerHTML?`<g class="dims" fill="none" stroke="#111" stroke-width=".8" font-family="Helvetica, Arial, sans-serif" font-size="11">${dimSvg.innerHTML.replace(/<text /g,'<text fill="#111" stroke="none" ').replace(/class="lv"/g,'fill="#111" stroke="none"')}</g>`:'';
  const out=`<svg xmlns="http://www.w3.org/2000/svg" width="${cw}" height="${ch}" viewBox="0 0 ${cw} ${ch}"><rect width="100%" height="100%" fill="#fff"/>${els.map(e=>e.s).join('')}${dims}</svg>`;
  download(URL.createObjectURL(new Blob([out],{type:'image/svg+xml'})),`voronoi-${st.vmode}.svg`)}

/* ---------------------------------------------------------------- network: many units on the real plot. A unit is a whole shape
   (joints, cells, floors, people) placed at pos [x, y] in plot metres. Click a side of a unit to add another beyond it
   with an empty gap between (the void), or click empty ground. Connections between units come later (user) */
/* the plot and its surroundings come from Gui's site model (site-geometry.js, from "clean site model.3dm"): metres from the
   block centre, x toward Carrer de Zamora, y toward Carrer de Pujades, z up from street level. The plot is the block's
   buildings' outer edge. Without the model, the site.gpkg block outline is used */
const MODEL=window.SITE&&window.SITE.groups?window.SITE:null;
const mBuf=b=>Uint8Array.from(atob(b),c=>c.charCodeAt(0)).buffer;
const mPts=k=>{const g=MODEL.groups[k],q=new Int16Array(mBuf(g.p)),o=[];for(let i=0;i<q.length;i+=3)o.push([q[i]*MODEL.unit,q[i+1]*MODEL.unit,q[i+2]*MODEL.unit]);return o};
/* where units may go (user): any open ground in the block, out to the curb line; existing buildings and the rail trench
   are obstacles (OB below). INNER, the buildings' outer edge, is drawn faintly for context */
const CURB=MODEL?hull2(['industrial','office','housing','mixed'].flatMap(k=>mPts(k).map(p=>[p[0],p[1]]))).map(p=>[+p[0].toFixed(2),+p[1].toFixed(2)]):null;   /* the buildings' outer edge */
const SITE=MODEL?hull2(['sidewalk','industrial','office','housing','mixed'].flatMap(k=>mPts(k).map(p=>[p[0],p[1]]))).map(p=>[+p[0].toFixed(2),+p[1].toFixed(2)]):[[-55.63,-20.26],[-55.7,-8.36],[-55.65,4.44],[-55.63,16.21],[-55.69,28.48],[-55.67,36.73],[-51.11,41.3],[-41.56,50.89],[-35.75,50.91],[-22.81,51.14],[-13.55,51.3],[0.34,51.22],[5.7,51.3],[13.68,51.41],[23.32,51.55],[32.45,51.76],[32.46,50.32],[41.56,50.46],[44.68,47.46],[54.39,38.14],[54.67,20.46],[54.78,13.51],[55.05,0.28],[55.34,-18.65],[55.7,-37.43],[43.89,-49.4],[41.56,-51.76],[20.44,-51.26],[-6.09,-50.71],[-23.35,-50.29],[-41.7,-49.73],[-44.94,-46.43],[-55.64,-35.51],[-55.63,-31.95]];
const SITE_AREA=area2(SITE);
/* obstacles: the existing buildings and the rail trench, as a 0.5 m grid of their footprints with the lowest and highest
   point over each square. Units keep the gap from them in plan where their heights overlap (within the gap) */
const OB=(()=>{if(!MODEL)return null;const R=.5,xs=SITE.map(p=>p[0]),ys=SITE.map(p=>p[1]),x0=Math.min(...xs)-2,y0=Math.min(...ys)-2,W=Math.ceil((Math.max(...xs)+2-x0)/R),H=Math.ceil((Math.max(...ys)+2-y0)/R);
  const top=new Float32Array(W*H).fill(-1e9),bot=new Float32Array(W*H).fill(1e9),kind=new Uint8Array(W*H),sg=(p,a,b)=>(p[0]-b[0])*(a[1]-b[1])-(a[0]-b[0])*(p[1]-b[1]);
  for(const k of['industrial','office','housing','mixed','rail']){const g=MODEL.groups[k];if(!g)continue;const q=new Int16Array(mBuf(g.p)),I=new Uint16Array(mBuf(g.i)),P=i=>[q[3*i]*MODEL.unit,q[3*i+1]*MODEL.unit,q[3*i+2]*MODEL.unit];
    for(let t=0;t<I.length;t+=3){const a=P(I[t]),b=P(I[t+1]),c=P(I[t+2]),zt=Math.max(a[2],b[2],c[2]),zb=Math.min(a[2],b[2],c[2]);
      if(k!=='rail'){const nz=(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]),nl=len(cross(sub(b,a),sub(c,a)));if(!nl||Math.abs(nz)/nl<.3)continue}   /* buildings: roofs and floors only, so walls don't spill past the edge */
      const i0=Math.max(0,Math.floor((Math.min(a[0],b[0],c[0])-x0)/R)),i1=Math.min(W-1,Math.floor((Math.max(a[0],b[0],c[0])-x0)/R)),j0=Math.max(0,Math.floor((Math.min(a[1],b[1],c[1])-y0)/R)),j1=Math.min(H-1,Math.floor((Math.max(a[1],b[1],c[1])-y0)/R));
      for(let i=i0;i<=i1;i++)for(let j=j0;j<=j1;j++){const p=[x0+(i+.5)*R,y0+(j+.5)*R],d1=sg(p,a,b),d2=sg(p,b,c),d3=sg(p,c,a);if((d1<0||d2<0||d3<0)&&(d1>0||d2>0||d3>0))continue;const u=j*W+i;if(zt>top[u])top[u]=zt;if(zb<bot[u])bot[u]=zb;if(k==='rail')kind[u]=2;else if(!kind[u])kind[u]=1}}}
  return{R,x0,y0,W,H,top,bot,kind}})();
/* do these points (a convex cell) clash with the existing site? A building square under or within the gap of the cell
   clashes if it rises above the cell's floor (so a cell can sit on a roof, or beside a lower roof); the rail trench
   clashes with anything at street level */
function obClash(pts){if(!OB)return false;const F=hull2(pts.map(p=>[p[0],p[1]])),z0=Math.min(...pts.map(p=>p[2])),z1=Math.max(...pts.map(p=>p[2])),g=st.gap,{R,x0,y0,W,H,top,bot,kind}=OB;
  const xs=F.map(p=>p[0]),ys=F.map(p=>p[1]),i0=Math.max(0,Math.floor((Math.min(...xs)-g-x0)/R)),i1=Math.min(W-1,Math.floor((Math.max(...xs)+g-x0)/R)),j0=Math.max(0,Math.floor((Math.min(...ys)-g-y0)/R)),j1=Math.min(H-1,Math.floor((Math.max(...ys)+g-y0)/R));
  const inside=p=>F.every((a,k)=>{const b=F[(k+1)%F.length];return(b[0]-a[0])*(p[1]-a[1])-(b[1]-a[1])*(p[0]-a[0])>=0}),dist=p=>Math.min(...F.map((a,k)=>{const b=F[(k+1)%F.length],dx=b[0]-a[0],dy=b[1]-a[1],L=dx*dx+dy*dy,t=L?clamp(((p[0]-a[0])*dx+(p[1]-a[1])*dy)/L,0,1):0;return Math.hypot(p[0]-a[0]-t*dx,p[1]-a[1]-t*dy)}));
  for(let i=i0;i<=i1;i++)for(let j=j0;j<=j1;j++){const u=j*W+i;if(top[u]<-1e8)continue;const hit=kind[u]===2?z0<.5:top[u]>z0+.05&&bot[u]<z1+g;if(!hit)continue;const p=[x0+(i+.5)*R,y0+(j+.5)*R];if(inside(p)||dist(p)<g)return true}
  return false}
/* the building top under a plan point (or -inf) */
const obTop=p=>{if(!OB)return-1e9;const i=Math.floor((p[0]-OB.x0)/OB.R),j=Math.floor((p[1]-OB.y0)/OB.R);if(i<0||j<0||i>=OB.W||j>=OB.H)return-1e9;const u=j*OB.W+i;return OB.kind[u]===1?OB.top[u]:-1e9};
/* share of a floor (plan outline at height z) that stands on roof squares at that height */
function roofSupport(S,z){if(S.length<3)return 0;const xs=S.map(p=>p[0]),ys=S.map(p=>p[1]);let n=0,on=0;for(let x=Math.min(...xs)+.25;x<Math.max(...xs);x+=.5)for(let y=Math.min(...ys)+.25;y<Math.max(...ys);y+=.5){if(!S.every((a,k)=>{const b=S[(k+1)%S.length];return(b[0]-a[0])*(y-a[1])-(b[1]-a[1])*(x-a[0])>=0}))continue;n++;const t=obTop([x,y]);if(t>z-.35&&t<z+.06)on++}return n?on/n:0}
const CTX={streets:{label:'Streets',keys:['road','sidewalk']},rail:{label:'Rail',keys:['rail','train']},buildings:{label:'Existing buildings',keys:['industrial','office','housing','mixed']}};
const CTXSTYLE={road:{dark:[0x0d0e13,.6,0x3b4152,.5],white:[0xe6e6e6,.6,0xb5b5b5,.6]},sidewalk:{dark:[0x24252d,.55,0x6c7080,.5],white:[0xf2f2f2,.7,0x9a9a9a,.6]},
  rail:{dark:[0xffd58a,.7,0xffe7b8,.8],white:[0xcfa64a,.7,0x8a6a20,.8]},train:{dark:[0xff5fa8,.5,0xffd0e6,.6],white:[0xd04080,.45,0x80204a,.6]},
  industrial:{dark:[0x8d99b8,.08,0xd7def0,.25],white:[0xd9dde6,.35,0x555c6b,.45]},office:{dark:[0x8d99b8,.08,0xd7def0,.25],white:[0xd9dde6,.35,0x555c6b,.45]},
  housing:{dark:[0x8d99b8,.08,0xd7def0,.25],white:[0xd9dde6,.35,0x555c6b,.45]},mixed:{dark:[0x8d99b8,.08,0xd7def0,.25],white:[0xd9dde6,.35,0x555c6b,.45]}};
const ctxGroup=new THREE.Group();ctxGroup.visible=false;ctxGroup.scale.setScalar(K);view.root.add(ctxGroup);const ctxParts={};
if(MODEL)for(const[layer,c]of Object.entries(CTX))for(const k of c.keys){const g=MODEL.groups[k];if(!g)continue;const q=new Int16Array(mBuf(g.p)),pos=new Float32Array(q.length);for(let i=0;i<q.length;i++)pos[i]=q[i]*MODEL.unit;
  const G=new THREE.BufferGeometry();G.setAttribute('position',new THREE.BufferAttribute(pos,3));G.setIndex(new THREE.BufferAttribute(new Uint16Array(mBuf(g.i)),1));const flat=G.toNonIndexed();flat.computeVertexNormals();
  const fill=new THREE.Mesh(flat,new THREE.MeshLambertMaterial({transparent:true,depthWrite:k==='rail'||k==='road'||k==='sidewalk',side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:1,polygonOffsetUnits:1}));
  const edge=new THREE.LineSegments(new THREE.EdgesGeometry(G,28),new THREE.LineBasicMaterial({transparent:true,depthWrite:false}));const grp=new THREE.Group();grp.add(fill,edge);ctxGroup.add(grp);ctxParts[k]={grp,fill,edge,layer}}
function styleCtx(){const w=st.vstyle==='white'?'white':'dark';for(const[k,p]of Object.entries(ctxParts)){const[fc,fo,ec,eo]=CTXSTYLE[k][w];p.fill.material.color.setHex(fc);p.fill.material.opacity=fo;p.edge.material.color.setHex(ec);p.edge.material.opacity=eo;p.grp.visible=st.ctx[p.layer]!==false}
  ctxGroup.visible=st.mode==='network'&&shown}
const inPlot=p=>{let c=false;for(let i=0,j=SITE.length-1;i<SITE.length;j=i++){const a=SITE[i],b=SITE[j];if((a[1]>p[1])!==(b[1]>p[1])&&p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0])c=!c}return c};
let netPicks=[],netHover=null,netMsg='';
const clone=o=>JSON.parse(JSON.stringify(o));
/* run fn with the editor's state swapped for a unit's, so the editor's drawing and geometry code works on it */
/* run fn with the editor's state swapped for a unit's (moved to its place), so the editor's drawing and geometry code works on it */
const P3=u=>u.pos?[u.pos[0],u.pos[1],u.pos[2]||0]:[0,0,0];
function withUnit(u,fn){const keepV=st.V,keepC=st.C,keepI=st.items,o=P3(u);st.V=u.V.map(q=>[q[0]+o[0],q[1]+o[1],q[2]+o[2]]);st.C=u.C;st.items=(u.items||[]).map(it=>it.p?{...it,p:[it.p[0]+o[0],it.p[1]+o[1],it.p[2]+o[2]]}:it.type==='floor'?{...it,z:it.z+o[2]}:it);
  try{return fn()}finally{st.V=keepV;st.C=keepC;st.items=keepI}}
/* a unit's shape centred on its plan footprint with its lowest point at 0; returns it with pos = where it was */
function normUnit(src){const V=clone(src.V),C=clone(src.C),items=clone(src.items||[]);const cx=(Math.min(...V.map(q=>q[0]))+Math.max(...V.map(q=>q[0])))/2,cy=(Math.min(...V.map(q=>q[1]))+Math.max(...V.map(q=>q[1])))/2,z0=Math.min(...V.map(q=>q[2]));
  return{type:src.type,V:V.map(q=>[r4(q[0]-cx),r4(q[1]-cy),r4(q[2]-z0)]),C,items:items.map(it=>it.p?{...it,p:[r4(it.p[0]-cx),r4(it.p[1]-cy),r4(it.p[2]-z0)]}:it.type==='floor'?{...it,z:r4(it.z-z0)}:it),pos:[r4(cx),r4(cy),r4(z0)]}}
const footprint=u=>{const o=P3(u);return hull2(u.V.map(q=>[q[0]+o[0],q[1]+o[1]]))};
const zSpan=u=>{const o=P3(u);return[Math.min(...u.V.map(q=>q[2]))+o[2],Math.max(...u.V.map(q=>q[2]))+o[2]]};
/* two footprints closer than the gap? (separating-axis test on their outlines) */
function tooClose(A,B,gap){for(const P of[A,B])for(let k=0;k<P.length;k++){const a=P[k],b=P[(k+1)%P.length],n=unit([b[1]-a[1],a[0]-b[0],0]);
    const pa=A.map(q=>q[0]*n[0]+q[1]*n[1]),pb=B.map(q=>q[0]*n[0]+q[1]*n[1]);if(Math.min(...pb)-Math.max(...pa)>=gap-1e-6||Math.min(...pa)-Math.max(...pb)>=gap-1e-6)return false}return true}
/* units clash when they come within the gap in plan and their heights overlap within the gap, so stacking is allowed */
const clashes=(u,skip)=>{const F=footprint(u),Z=zSpan(u),g=Math.max(.01,st.gap-.05);if(obClash(withUnit(u,()=>st.V.map(q=>q.slice()))))return true;return st.net.some(o=>{if(o===u||o===skip)return false;const Zo=zSpan(o);if(Z[0]>=Zo[1]+g-1e-6||Zo[0]>=Z[1]+g-1e-6)return false;return tooClose(F,footprint(o),g)})};
/* the unit a click adds: a new random cell, a copy of the clicked unit, the unit in the editor, an example or a saved shape */
function sourceUnit(clicked){const s=st.netSrc,np=u=>u&&(delete u.pos,u);return np(sourceUnit0(clicked,s))}
function sourceUnit0(clicked,s){
  if(s==='copy')return clicked?normUnit(withUnit(clicked,()=>({V:st.V,C:st.C,items:st.items}))):null;
  if(s==='editor')return normUnit(st);
  if(s.startsWith('ex:')){const e=(window.VB_EXAMPLES||[])[+s.slice(3)];return e?normUnit(e):null}
  if(s.startsWith('saved:')){const e=saved[+s.slice(6)];return e?normUnit(e):null}
  /* random: run New cell on the side, without touching the editor */
  const keepV=st.V,keepC=st.C,keepI=st.items,keepU=undo;st.seed++;let out;try{st.items=[];newCell();out=normUnit({V:st.V,C:st.C,items:[]})}finally{st.V=keepV;st.C=keepC;st.items=keepI;undo=keepU}return out}
/* 3D convex hull, plainly: every plane through three points with all the others behind it is a face; points on the same
   plane become one polygon. Returns the points used and the faces as polygons of their indices, pointing outward */
function hull3(P){const n=P.length,E=1e-5,planes=[];
  for(let i=0;i<n;i++)for(let j=i+1;j<n;j++)for(let k=j+1;k<n;k++){const nr=cross(sub(P[j],P[i]),sub(P[k],P[i]));if(len(nr)<1e-9)continue;const u=unit(nr),d=dot(u,P[i]);
    let pos=false,neg=false;for(let m=0;m<n&&!(pos&&neg);m++){const s2=dot(u,P[m])-d;if(s2>E)pos=true;else if(s2<-E)neg=true}if(pos&&neg)continue;
    const o=pos?mul(u,-1):u,od=pos?-d:d;if(!planes.some(q=>dot(q.n,o)>1-1e-6&&Math.abs(q.d-od)<1e-4))planes.push({n:o,d:od})}   /* nearly the same plane: one face */
  const used=new Map(),V=[],F=[];const id=i=>{if(!used.has(i)){used.set(i,V.length);V.push(P[i])}return used.get(i)};
  for(const{n:nr,d}of planes){const on=[];for(let m=0;m<n;m++)if(Math.abs(dot(nr,P[m])-d)<1e-4)on.push(m);if(on.length<3)continue;
    const c=on.reduce((a,m)=>add(a,mul(P[m],1/on.length)),[0,0,0]),ax=unit(sub(P[on[0]],c)),ay=cross(nr,ax),ang=m=>{const v=sub(P[m],c);return Math.atan2(dot(v,ay),dot(v,ax))};
    on.sort((a,b)=>ang(a)-ang(b));const ring=[];for(const m of on){if(ring.length>=2){const a=P[ring[ring.length-2]],b=P[ring[ring.length-1]];if(len(cross(sub(b,a),sub(P[m],b)))<1e-9){ring[ring.length-1]=m;continue}}ring.push(m)}
    F.push(ring.map(id))}
  return{V,F}}
/* a new random cell that mirrors the clicked side: its facing face is that side moved straight out by the gap, so the two
   faces are parallel with an even void between, like neighbours in a Voronoi structure. The rest is a New cell (size,
   form, rules) set beyond that face and wrapped together with it, scaled so the whole cell holds the target volume */
/* a New cell made on the side, without touching the editor */
function sourceUnitRandom(){const keepV=st.V,keepC=st.C,keepI=st.items,keepU=undo,keepN=st.nf;st.seed++;let out;try{st.items=[];st.nf=5+Math.floor(rngOf(st.seed)()*3);newCell();out=normUnit({V:st.V,C:st.C,items:[]})}finally{st.V=keepV;st.C=keepC;st.items=keepI;undo=keepU;st.nf=keepN}return out}
/* add next to a face, in any direction: beside, on top, or off an upper side. Faces pointing down can't take a unit */
/* a new random cell off a face, made to fit (user: like Tetris): the face is copied out by the gap and flattened, then
   pushed outward into a simple solid whose far end is that face scaled and shifted a little (about the ground, so a
   floor on the ground stays flat). A 3- or 4-sided face gives 5 or 6 faces. The solid is then trimmed so it keeps the
   gap from every nearby unit (cut parallel to that unit's nearest face), stays inside the plot and above the ground,
   and is pushed out until it holds the target volume or there is no more room */
const hullCache=new WeakMap();
function unitHull(u){const key=JSON.stringify(P3(u));const c=hullCache.get(u);if(c&&c.key===key)return c.h;
  const W=withUnit(u,()=>st.V.map(q=>q.slice())),h=hull3(W),faces=h.F.map(f=>{const P=f.map(i=>h.V[i]),n=unit(P.reduce((a,p,k)=>{const q=P[(k+1)%P.length];return add(a,[(p[1]-q[1])*(p[2]+q[2]),(p[2]-q[2])*(p[0]+q[0]),(p[0]-q[0])*(p[1]+q[1])])},[0,0,0]));return{n,d:dot(n,P[0])}});
  const lo=[0,1,2].map(a=>Math.min(...W.map(q=>q[a]))),hi=[0,1,2].map(a=>Math.max(...W.map(q=>q[a]))),out={faces,lo,hi};hullCache.set(u,{key,h:out});return out}
/* trim a cell (convex, as polygons) to the site: above the ground, inside the plot, and the gap from every nearby unit
   except skip (cut parallel to that unit's nearest face) */
function fitClip(F,skip,base=0){F=cutFaces(F,[0,0,-1],-base);
  SITE.forEach((a,k)=>{if(!F.length)return;const b=SITE[(k+1)%SITE.length],o=unit([b[1]-a[1],a[0]-b[0],0]),s0=dot(o,[a[0],a[1],0]);const inner=dot(o,[0,0,0])<s0?1:-1;F=cutFaces(F,mul(o,inner),inner*s0)});
  if(!F.length)return F;const all0=F.flat(),lo=[0,1,2].map(a=>Math.min(...all0.map(p=>p[a]))),hi=[0,1,2].map(a=>Math.max(...all0.map(p=>p[a])));
  for(let i=0;i<st.net.length;i++){if(i===skip||!F.length)continue;const H=unitHull(st.net[i]),g=st.gap;
    if(H.lo[0]>hi[0]+g||H.hi[0]<lo[0]-g||H.lo[1]>hi[1]+g||H.hi[1]<lo[1]-g||H.lo[2]>hi[2]+g||H.hi[2]<lo[2]-g)continue;
    const all=F.flat();let best=null,bs=-1e9;for(const f of H.faces){const v=Math.min(...all.map(p=>dot(f.n,p)-f.d));if(v>bs){bs=v;best=f}}
    if(best&&bs<g)F=cutFaces(F,mul(best.n,-1),-(best.d+g))}
  return F}
/* level cut through polygons at height z: its plan outline */
const levelPts=(F,z)=>{const pts=[];for(const P of F)P.forEach((A,k)=>{const B=P[(k+1)%P.length];if((A[2]-z)*(B[2]-z)<0){const t=(z-A[2])/(B[2]-A[2]);pts.push([A[0]+(B[0]-A[0])*t,A[1]+(B[1]-A[1])*t])}});return pts.length>2?hull2(pts):[]};
/* a reasonable floor (user): a flat floor of at least the floor rules' size and width, with Min clear headroom over most
   of it. On the ground the floor is the ground; higher up the cell is cut level where the floor is big enough */
function floorCut(F,base=0,lift=false){if(F.length<4)return[];   /* lift: a cell on the ground with too small a ground floor may take its floor higher up instead */const zs=F.flat().map(p=>p[2]),z0=Math.min(...zs),z1=Math.max(...zs);
  const ok=z=>{const S=levelPts(F,z+.02);if(S.length<3)return false;const A=area2(S);return A>=st.minFloor&&widthOf(S)>=st.minWidth&&levelArea(F,z+st.minClear)>=HEAD_SHARE*A};
  if(z0<base+.05){if(ok(base))return F;if(!lift)return[]}
  for(let z=z0;z<=z0+.5*(z1-z0);z+=.2)if(ok(z))return cutFaces(F,[0,0,-1],-z);
  return[]}
/* weld polygons into a unit */
function polysToUnit(F){const Vv=[],id=p=>{let i=Vv.findIndex(q=>len(sub(p,q))<1e-6);if(i<0){Vv.push(p);i=Vv.length-1}return i};
  const faces=F.map(P=>{const v=[];for(const p of P){const i=id(p);if(v[v.length-1]!==i)v.push(i)}if(v.length>1&&v[0]===v[v.length-1])v.pop();return v}).filter(v=>v.length>=3);
  const u={V:Vv.map(p=>p.map(r4)),C:[{F:faces.map(v=>({v,skin:null}))}],items:[]};withUnit(u,()=>orient(st.C[0]));return normUnit(u)}
const volOf=F=>F.length>=4?polyVol(F):0;
/* a cell much bigger than the target loses its top, cut level, down to the target volume, keeping Min clear + 0.5 m of headroom */
function trimTop(F,base){if(volOf(F)<=1.2*st.vol)return F;const z1=Math.max(...F.flat().map(p=>p[2])),zmin=base+st.minClear+.5;if(zmin>=z1)return F;
  let lo=zmin,hi=z1;if(volOf(cutFaces(F,[0,0,1],lo))>=st.vol)hi=lo;else for(let it=0;it<20;it++){const m=(lo+hi)/2;if(volOf(cutFaces(F,[0,0,1],m))>=st.vol)hi=m;else lo=m}
  return cutFaces(F,[0,0,1],hi)}
/* volume of a new (convex) cell, as the fitting measures it */
const cellVol=u=>volOf(u.C[0].F.map(f=>f.v.map(i=>u.V[i])));
/* a new random cell off a face, made to fit (user: like Tetris): the face is copied out by the gap and flattened, then
   pushed outward into a solid whose far end is that face scaled and shifted a little (about the ground, so a floor on the
   ground stays flat). 2-4 random cuts on its far side make it a Voronoi-like cell, not a box. It is trimmed to the site
   (fitClip), given a reasonable floor (floorCut) and pushed out until it holds the target volume or there's no more room */
function tetrisCell(ui,fv,rnd){const host=st.net[ui],n=withUnit(host,()=>normalOf(fv)),P0=withUnit(host,()=>fv.map(i=>add(st.V[i],mul(n,st.gap)))),pc=P0.reduce((a,p)=>add(a,mul(p,1/P0.length)),[0,0,0]);
  return tetrisFrom(P0.map(q=>sub(q,mul(n,dot(n,sub(q,pc))))),n,ui,0,rnd)}   /* a copy that dips below the ground is trimmed by it */
function tetrisFrom(Pf,n,skip,base,rnd){const pc=Pf.reduce((a,p)=>add(a,mul(p,1/Pf.length)),[0,0,0]);
  const onGround=Pf.some(p=>p[2]<base+.05)&&Math.abs(n[2])<.5,centre=onGround?[pc[0],pc[1],base]:pc;
  const e=n[2]>.7?[0,0,1]:unit([n[0],n[1],0]);   /* grow straight: out level from a side, up from a roof */
  const side=unit(Math.abs(n[2])<.9?[-n[1],n[0],0]:[1,0,0]),sc=.85+rnd()*.4,sh=(rnd()-.5)*.4*Math.sqrt(Math.max(1,areaPoly(Pf)));
  const cuts=[];for(let k=0,m=1+Math.floor(rnd()*3);k<m;k++){let d;do{const z=rnd()*1.4-.3,a=rnd()*6.283,r=Math.sqrt(Math.max(0,1-z*z));d=[r*Math.cos(a),r*Math.sin(a),z]}while(dot(d,e)<.25);cuts.push({d:unit(d),f:.12+rnd()*.25})}
  const make=D=>{const far=Pf.map(q=>add(add(add(centre,mul(sub(q,centre),sc)),mul(e,D)),mul(side,sh)));
    let F=[Pf.slice(),far.slice()];Pf.forEach((a,k)=>{const b=Pf[(k+1)%Pf.length];F.push([a,b,far[(k+1)%Pf.length],far[k]])});
    for(const c of cuts){if(F.length<4)break;const pr=F.flat().map(p=>dot(c.d,p)),hi=Math.max(...pr),lo=Math.min(...pr);F=cutFaces(F,c.d,hi-c.f*(hi-lo))}   /* corners off the far side */
    F=floorCut(fitClip(F,skip,base),base);return F.length&&obClash(F.flat())?[]:F};
  const Dmax=Math.max(4,1.8*Math.cbrt(st.vol));   /* no longer than about 1.8 x the side of a cube of the target volume */
  let lo=1,hi=1,V=0;for(;hi<=Dmax;hi+=.5){V=volOf(make(hi));if(V>=st.vol)break;lo=hi}
  let F;if(V>=st.vol){for(let it=0;it<12;it++){const m=(lo+hi)/2;if(volOf(make(m))>=st.vol)hi=m;else lo=m}F=make(hi)}else{let best=null,bv=0;for(let D=2;D<=Dmax;D+=.5){const G=make(D),v=volOf(G);if(v>bv){bv=v;best=G}}F=best||[]}
  const got=volOf(F);if(got<Math.min(40,.35*st.vol))return null;
  const nu=polysToUnit(F);nu.plane=Pf;nu.full=got>=st.vol-1;return nu}
/* a new random cell on the plot surface at p (user: the plot is a surface to build on too): a New cell with 7-10 cuts set
   there, trimmed to the site, given a reasonable floor and scaled until it holds the target volume. Tries a few cells */
function groundCell(p){return cellAt(p,0)}
/* on a roof at height base, a cell must stand mostly (60%) on the roof */
/* a pool of ready-made New cells for the current settings, reused turned to a random angle, so placing and generating
   don't build a new cell from scratch every time. Refreshed when a setting changes or after 30 uses */
let pool=null;
function poolCell(){const key=JSON.stringify([st.W,st.D,st.H,st.vol,st.even,st.jag,st.lean,st.leanDir,st.roof,st.roofAng,st.roofDir,st.minFloor,st.minWidth,st.minClear]);
  if(!pool||pool.key!==key||pool.uses>30){pool={key,uses:0,cells:[]};for(let k=0;k<12;k++){const c=sourceUnitRandom();if(c)pool.cells.push(c)}}
  pool.uses++;const c=pool.cells[Math.floor(Math.random()*pool.cells.length)];if(!c)return null;const a=Math.random()*Math.PI*2,ca=Math.cos(a),sa=Math.sin(a);
  return{...c,V:c.V.map(q=>[q[0]*ca-q[1]*sa,q[0]*sa+q[1]*ca,q[2]])}}
/* clear ground around a point: no building or rail within the gap + 2 m */
const roomy=(p,base)=>!obClash([[p[0]-st.gap-2,p[1]-st.gap-2,base],[p[0]+st.gap+2,p[1]-st.gap-2,base],[p[0]+st.gap+2,p[1]+st.gap+2,base+2.5],[p[0]-st.gap-2,p[1]+st.gap+2,base+2.5]].map((q,k)=>k<2?q:q));
function cellAt(p,base){for(let t=0;t<4;t++){const raw=poolCell();if(!raw)continue;const P=raw.C[0].F.map(f=>f.v.map(i=>raw.V[i]));
    const make=s=>{const F=floorCut(fitClip(P.map(Q=>Q.map(q=>[p[0]+q[0]*s,p[1]+q[1]*s,base+q[2]*s])),-1,base),base);if(!F.length||obClash(F.flat()))return[];if(base>.05&&roofSupport(levelPts(F,base+.02),base)<.6)return[];return F};
    let best=null,bv=0,hits=0;for(let s=.5;s<=2.2;s+=.1){const F=make(s),v=volOf(F);if(v>=st.vol)return polysToUnit(trimTop(F,base));if(v>bv){bv=v;best=F}if(!F.length&&s>.8&&++hits>2)break}   /* growing further won't help once it keeps hitting things */
    if(best&&bv>=Math.min(40,.35*st.vol))return polysToUnit(best)}
  return null}
const areaPoly=P=>len(P.reduce((a,p,k)=>{const q=P[(k+1)%P.length];return add(a,[(p[1]-q[1])*(p[2]+q[2]),(p[2]-q[2])*(p[0]+q[0]),(p[0]-q[0])*(p[1]+q[1])])},[0,0,0]))/2;
/* the cell shown while hovering is the cell a click places */
let preview=null;
function previewFor(h){if(!h||st.netTool!=='add'||st.netSrc!=='random')return null;const k=h.u+'/'+h.c+'/'+h.i+'/'+st.gap+'/'+st.vol+'/'+st.net.length;
  if(preview&&preview.k===k)return preview;const n=withUnit(st.net[h.u],()=>normalOf(st.net[h.u].C[h.c].F[h.i].v));
  if(n[2]<-.5){preview={k,cell:null,msg:'That face points down: nothing can go below it.'};return preview}
  const rnd=rngOf((st.seed+1)*7919+st.net.length*104729+h.i*131+h.u*31);const cell=tetrisCell(h.u,st.net[h.u].C[h.c].F[h.i].v,rnd);
  preview={k,cell,msg:cell?'':'Not enough room off this face.'};return preview}
function addBeside(ui,fv){if(st.net.length>=MAXU)return`${MAXU} units is the most a network can have.`;const host=st.net[ui],n=withUnit(host,()=>normalOf(fv)),c=withUnit(host,()=>centroidOf(fv));
  if(n[2]<-.5)return'That face points down: there is nothing to stand on below it.';
  let u;
  if(st.netSrc==='random'){const h=netHover&&netHover.u===ui?netHover:null,pv=h?previewFor(h):null;u=pv&&pv.cell?clone(pv.cell):null;
    if(!u){const rnd=rngOf((st.seed+1)*7919+st.net.length*104729);u=tetrisCell(ui,fv,rnd)}if(!u)return(pv&&pv.msg)||'Not enough room off this face.';delete u.plane;delete u.full;st.seed++;preview=null;keep();st.net.push(u);flyTo(u);return null}
  else{u=sourceUnit(host);if(!u)return'Pick something to add first.';
    /* examples, saved shapes and copies keep their own shape: set beyond the face by the gap, centred on it */
    const W=withUnit({...u,pos:[0,0,0]},()=>st.V),A=withUnit(host,()=>st.V),maxA=Math.max(...A.map(q=>dot(n,q))),minB=Math.min(...W.map(q=>dot(n,q))),cB=W.reduce((a,q)=>add(a,mul(q,1/W.length)),[0,0,0]);
    let o=add(mul(n,maxA+st.gap-minB),sub(c,mul(n,dot(n,c))));o=sub(o,sub(cB,mul(n,dot(n,cB))));if(Math.abs(n[2])<.5)o[2]=Math.max(0,c[2]-(Math.max(...W.map(q=>q[2]))/2));
    o[2]=Math.max(0,o[2]);u.pos=o.map(r4);
    for(let k=0;k<200&&clashes(u,host)&&unitOk(u);k++)u.pos=add(u.pos,mul(n,.5)).map(r4)}
  if(clashes(u,host))return`Too close to another unit (gap ${st.gap} m).`;
  if(!unitOk(u))return'That would go past the edge of the plot. Units must stay inside it.';
  keep();st.net.push(u);flyTo(u);return null}
function addOnBuilding(b){if(st.net.length>=MAXU)return`${MAXU} units is the most a network can have.`;if(cluSrc()){gPrev=null;return b.n[2]>.7?addCluster([b.p[0],b.p[1]],b.p[2]):'A cluster goes on open ground or a roof.'}const near=gPrev&&gPrev.bld&&Math.hypot(b.p[0]-gPrev.p[0],b.p[1]-gPrev.p[1],b.p[2]-gPrev.p[2])<=1.5?gPrev:bldPreview(b);gPrev=null;
  if(!near||!near.cell||near.bad)return near?near.msg:'';const u=clone(near.cell);delete u.plane;delete u.full;if(st.netSrc==='random')st.seed++;keep();st.net.push(u);flyTo(u);return null}
function addAt(p){if(st.net.length>=MAXU)return`${MAXU} units is the most a network can have.`;if(cluSrc())return addCluster(p);const near=gPrev&&Math.hypot(p[0]-gPrev.p[0],p[1]-gPrev.p[1])<=1.5?gPrev:null;gPrev=null;
  if(near&&near.cell&&!near.bad){const u=clone(near.cell);if(st.netSrc==='random')st.seed++;keep();st.net.push(u);flyTo(u);return null}if(near&&!near.cell)return near.msg;
  if(st.netSrc==='random'){const u=groundCell(p);if(!u)return'Not enough room here for a cell with a reasonable floor.';st.seed++;keep();st.net.push(u);flyTo(u);return null}
  const u=sourceUnit(null);if(!u)return st.netSrc==='copy'?'Copy needs a unit to copy.':'Pick something to add first.';u.pos=[r4(p[0]),r4(p[1]),0];
  if(!unitOk(u))return'That would go past the curb line. Click further inside the block.';
  if(clashes(u))return`Too close to another unit (gap ${st.gap} m). Click somewhere with more room.`;
  keep();st.net.push(u);flyTo(u);return null}
const nearEdge=p=>SITE.some((a,k)=>{const b=SITE[(k+1)%SITE.length],dx=b[0]-a[0],dy=b[1]-a[1],L=dx*dx+dy*dy,t=L?clamp(((p[0]-a[0])*dx+(p[1]-a[1])*dy)/L,0,1):0;return Math.hypot(p[0]-a[0]-t*dx,p[1]-a[1]-t*dy)<.05});
const unitOk=u=>footprint(u).every(p=>inPlot(p)||nearEdge(p));   /* the plot is convex, so the footprint's corners inside means all of it is */
/* fly the camera: to one unit (unit scale) or out to the whole plot; in the flat views it pans and zooms */
let fly=null;
function flyGoal(lo,hi){const c=[(lo[0]+hi[0])/2,(lo[1]+hi[1])/2,(lo[2]+hi[2])/2],R=Math.max(hi[0]-lo[0],hi[1]-lo[1],hi[2]-lo[2],4)*K,t=new THREE.Vector3(c[0]*K,c[2]*K,-c[1]*K);
  if(view.camera===ortho){const d=ortho.position.clone().sub(view.controls.target);return{t,p:t.clone().add(d),zoom:Math.max(.05,orthoHalf/(R*.75))}}
  const dir=persp.position.clone().sub(view.controls.target).normalize();return{t,p:t.clone().addScaledVector(dir,R*2.3)}}
function flyTo(u){const o=P3(u),lo=[0,1,2].map(a=>Math.min(...u.V.map(q=>q[a]))+o[a]),hi=[0,1,2].map(a=>Math.max(...u.V.map(q=>q[a]))+o[a]);startFly(flyGoal(lo,hi))}
function flyPlot(){const b=bounds();startFly(flyGoal(b.lo,[b.hi[0],b.hi[1],Math.max(b.hi[2],10)]))}
function startFly(goal){fly={t0:performance.now(),from:{t:view.controls.target.clone(),p:view.camera.position.clone(),zoom:view.camera.zoom},goal}}
function stepFly(){if(!fly)return;const k=Math.min(1,(performance.now()-fly.t0)/650),e=k<.5?2*k*k:1-Math.pow(-2*k+2,2)/2;
  view.controls.target.lerpVectors(fly.from.t,fly.goal.t,e);view.camera.position.lerpVectors(fly.from.p,fly.goal.p,e);
  if(fly.goal.zoom){view.camera.zoom=fly.from.zoom+(fly.goal.zoom-fly.from.zoom)*e;view.camera.updateProjectionMatrix()}view.controls.update();if(k>=1)fly=null}
canvas.addEventListener('dblclick',e=>{if(!shown||st.mode!=='network')return;const h=netFind(e);if(h)flyTo(st.net[h.u])});
function drawNet(){netPicks=[];
  if(CURB)g.add(new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(CURB.map(q=>T([q[0],q[1],.05]))),new THREE.LineBasicMaterial({color:st.vstyle==='white'?0x999999:0x55545a,transparent:true,opacity:.6})));

  if(!MODEL){const fill=new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape(SITE.map(q=>new THREE.Vector2(q[0]*K,q[1]*K)))),new THREE.MeshBasicMaterial({color:st.vstyle==='white'?0xf2f2f2:0x15151a,transparent:true,opacity:.9,depthWrite:false}));fill.position.z=.005;g.add(fill)}
  /* all the steel of the network in three instanced meshes, so hundreds of units stay quick to draw */
  const poleM=[],nodeM=[],plateM=[],typed={},o3=new THREE.Object3D(),up=new THREE.Vector3(0,1,0);
  st.net.forEach((u,ui)=>withUnit(u,()=>{const E2=edges(),jl=u.type&&PODS[u.type]?(typed[u.type]=typed[u.type]||[]):nodeM;
    if(st.show.poles)E2.forEach(e=>{const a=T(st.V[e.a]),b=T(st.V[e.b]),d=b.clone().sub(a);o3.position.copy(a).add(b).multiplyScalar(.5);o3.quaternion.setFromUnitVectors(up,d.clone().normalize());o3.scale.set(1,d.length(),1);o3.updateMatrix();poleM.push(o3.matrix.clone())});
    if(st.show.joints)st.V.forEach(p=>{o3.position.copy(T(p));o3.quaternion.identity();o3.scale.set(1,1,1);o3.updateMatrix();jl.push(o3.matrix.clone());if(p[2]<GROUND){o3.position.set(p[0]*K,p[1]*K,.006);o3.rotation.set(Math.PI/2,0,0);o3.updateMatrix();plateM.push(o3.matrix.clone());o3.rotation.set(0,0,0)}});
    const by={},seen=new Set();st.C.forEach((c,ci)=>c.F.forEach((f,fi)=>{if(!f.skin||!SKINS[f.skin]||f.tw)return;const k=sig(f.v);if(seen.has(k))return;seen.add(k);(by[SKINS[f.skin].kind]=by[SKINS[f.skin].kind]||[]).push([ci,fi])}));
    const REP={plastic:1,glass:1,green:leaves.userData.rep,cloth:glass.userData.rep};if(st.show.skins)for(const[k,list]of Object.entries(by))g.add(new THREE.Mesh(skinGeo(list,REP[k]),skinMat[k]));
    drawItems(g);tintUnit(u.type,g);
    const all=[];st.C.forEach((c,ci)=>c.F.forEach((f,fi)=>all.push([ci,fi])));const pk=new THREE.Mesh(fan(all,true),pickMat);pk.userData.unit=ui;g.add(pk);netPicks.push(pk);
    const F=hull2(st.V.map(q=>[q[0],q[1]])),zb=Math.min(...st.V.map(q=>q[2]));if(st.net.length<=150)g.add(new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(F.map(q=>T([q[0],q[1],zb+.04]))),new THREE.LineBasicMaterial({color:!unitOk(u)?0xFF5A5A:u.type&&PODS[u.type]?PODS[u.type].col:0x6CFFAE,transparent:true,opacity:.8})))}));
  for(const[geo,mat,list]of[[poleGeo,steel,poleM],[nodeGeo,steel,nodeM],[plateGeo,plateMat,plateM],...Object.entries(typed).map(([t,l])=>[nodeGeo,podJoint(t),l])]){if(!list.length)continue;const im=new THREE.InstancedMesh(geo,mat,list.length);list.forEach((m,k)=>im.setMatrixAt(k,m));im.instanceMatrix.needsUpdate=true;g.add(im)}
  if(st.show.paths!==false&&st.netRoute&&st.netRoute.sig===netSig())drawRoute(g,st.netRoute,st.netPathW);
  itemMeshes=[]}
/* the hover highlight lives in its own group, so moving the mouse doesn't rebuild the network */
const gHover=new THREE.Group();view.root.add(gHover);
const ghostMat=new THREE.MeshBasicMaterial({color:0x6CFFAE,transparent:true,opacity:.18,depthWrite:false,side:THREE.DoubleSide});ghostMat.shared=true;
const ghostLine=new THREE.LineBasicMaterial({color:0x6CFFAE,transparent:true,opacity:.9});ghostLine.shared=true;const planeLine=new THREE.LineBasicMaterial({color:0xFF9A4D});planeLine.shared=true;
/* hovering the plot: once the mouse rests, the cell a click would place there, in green (red: it doesn't fit) */
let gPrev=null,gTimer=null;const badMat=new THREE.MeshBasicMaterial({color:0xFF5A5A,transparent:true,opacity:.18,depthWrite:false,side:THREE.DoubleSide});badMat.shared=true;
const badLine=new THREE.LineBasicMaterial({color:0xFF5A5A});badLine.shared=true;
function groundPreview(p){if(st.netTool!=='add')return null;if(cluSrc()){const r=clusterAt(p);return{p,cell:r.merged,bad:r.bad,msg:r.bad||''}}if(!inPlot(p))return{p,cell:null,msg:'Outside the block: place units inside the curb line.'};
  if(obClash([[p[0],p[1],0],[p[0]+.01,p[1],0],[p[0],p[1]+.01,.1]]))return{p,cell:null,msg:'That is an existing building or the rail: pick open ground.'};
  if(st.netSrc==='random'){const c=groundCell(p);return{p,cell:c,msg:c?'':'Not enough room here for a cell with a reasonable floor.'}}
  const u=sourceUnit(null);if(!u)return{p,cell:null,msg:st.netSrc==='copy'?'Copy needs a unit: click one of its faces.':'Pick something to add first.'};
  u.pos=[r4(p[0]),r4(p[1]),0];const bad=!unitOk(u)?'That would go past the curb line.':clashes(u)?`Too close to another unit or an existing building (gap ${st.gap} m).`:'';return{p,cell:u,bad,msg:bad}}
function drawGround(){if(!gPrev||!gPrev.cell)return;const u=gPrev.cell,bad=!!gPrev.bad;withUnit(u,()=>{const all=[];st.C.forEach((c,ci)=>c.F.forEach((f,fi)=>all.push([ci,fi])));gHover.add(new THREE.Mesh(fan(all,false),bad?badMat:ghostMat));
    const L=[];for(const e of edges())L.push(T(st.V[e.a]),T(st.V[e.b]));gHover.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(L),bad?badLine:ghostLine));
    const F=hull2(st.V.map(q=>[q[0],q[1]]));gHover.add(new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(F.map(q=>T([q[0],q[1],.08]))),bad?badLine:planeLine))})}
function drawHover(){disposeGroup(gHover);if(!netHover){drawGround();return}const h=netHover;if(st.mode!=='network'||!st.net[h.u])return;
  const pv=previewFor(h);if(pv&&pv.cell){const u=pv.cell;withUnit(u,()=>{const all=[];st.C.forEach((c,ci)=>c.F.forEach((f,fi)=>all.push([ci,fi])));gHover.add(new THREE.Mesh(fan(all,false),ghostMat));
      const L=[];for(const e of edges())L.push(T(st.V[e.a]),T(st.V[e.b]));gHover.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(L),ghostLine))});
    gHover.add(new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(u.plane.map(p=>T(p))),planeLine))}
  withUnit(st.net[h.u],()=>{const all=[];st.C.forEach((c,ci)=>c.F.forEach((f,fi)=>all.push([ci,fi])));gHover.add(new THREE.Mesh(fan(st.netTool==='remove'?all:[[h.c,h.i]],false),st.netTool==='remove'?selMat:hiMat))})}
/* existing buildings are surfaces to build on (user): the roof under the mouse takes a cell on top; a wall takes a cell
   against it with the gap between, standing on the ground or a lower roof */
function bldFind(e){if(!MODEL||st.ctx.buildings===false)return null;aim(e);const meshes=['industrial','office','housing','mixed'].map(k=>ctxParts[k]&&ctxParts[k].fill).filter(Boolean);
  const h=ray.intersectObjects(meshes);if(!h.length)return null;const q=view.root.worldToLocal(h[0].point.clone()),p=[q.x/K,q.y/K,q.z/K];
  const d=ray.ray.direction.clone().applyQuaternion(view.root.quaternion.clone().invert());let n=[h[0].face.normal.x,h[0].face.normal.y,h[0].face.normal.z];if(n[0]*d.x+n[1]*d.y+n[2]*d.z>0)n=mul(n,-1);
  return{type:'bld',p,n:unit(n)}}
function wallCell(b,rnd){const n=unit([b.n[0],b.n[1],0]),a=[-n[1],n[0],0],out=add(b.p,mul(n,st.gap+.6)),below=obTop(out),base=Math.max(0,below<b.p[2]-.5?below:0),wallTop=obTop(sub(b.p,mul(n,.3)));
  const topZ=Math.min(base+Math.max(st.H,3),Math.max(base+2.5,wallTop)),w=st.W/2;
  const Pf=[[-w,base],[w,base],[w,topZ],[-w,topZ]].map(([t,z])=>[b.p[0]+a[0]*t+n[0]*st.gap,b.p[1]+a[1]*t+n[1]*st.gap,z]);
  const c=tetrisFrom(Pf,n,-1,base,rnd);if(c){c.plane=Pf;return c}
  /* why not: how deep the open ground in front of the wall is (out to the curb or the next thing in the way) */
  let F=[Pf.slice(),Pf.map(q=>add(q,mul(n,30)))];Pf.forEach((x,k)=>{const y=Pf[(k+1)%4];F.push([x,y,add(y,mul(n,30)),add(x,mul(n,30))])});F=fitClip(F,-1,base);
  let depth=F.length?Math.max(...F.flat().map(q=>dot(n,q)))-dot(n,Pf[0]):0;for(let d=.5;d<depth;d+=.5){const G=fitClip([Pf.map(q=>add(q,mul(n,d-.5))),Pf.map(q=>add(q,mul(n,d)))].concat(Pf.map((x,k)=>{const y=Pf[(k+1)%4];return[add(x,mul(n,d-.5)),add(y,mul(n,d-.5)),add(y,mul(n,d)),add(x,mul(n,d))]})),-1,base);if(G.length&&obClash(G.flat())){depth=d-.5;break}}
  return{none:true,depth:Math.max(0,depth)}}
function bldPreview(b){if(st.netTool!=='add')return null;const roof=b.n[2]>.7,wall=Math.abs(b.n[2])<.45;
  if(cluSrc()){if(!roof)return{p:b.p,cell:null,msg:'A cluster goes on open ground or a roof.'};const r=clusterAt([b.p[0],b.p[1]],b.p[2]);return{p:b.p,cell:r.merged,bad:r.bad,msg:r.bad||'',clu:[b.p[0],b.p[1],b.p[2]]}}
  if(!roof&&!wall)return{p:b.p,cell:null,msg:'Pick a roof or a wall of the building.'};
  if(st.netSrc==='random'){const rnd=rngOf((st.seed+1)*7919+Math.round(b.p[0]*3)*31+Math.round(b.p[1]*3)*17);let c=roof?cellAt([b.p[0],b.p[1]],b.p[2]):wallCell(b,rnd),why='';
    if(c&&c.none){why=`Only ${c.depth.toFixed(1)} m of open ground in front of this wall after the ${st.gap} m gap; a floor needs ${st.minWidth} m. Try a roof.`;c=null}
    return{p:b.p,cell:c,msg:c?'':roof?'Not enough roof here for a cell with a reasonable floor.':why||'Not enough room against this wall.'}}
  const u=sourceUnit(null);if(!u)return{p:b.p,cell:null,msg:'Pick something to add first.'};
  if(roof)u.pos=[r4(b.p[0]),r4(b.p[1]),r4(b.p[2])];else{const n=unit([b.n[0],b.n[1],0]),ext=Math.max(...u.V.map(q=>Math.hypot(q[0],q[1])));u.pos=[r4(b.p[0]+n[0]*(st.gap+ext)),r4(b.p[1]+n[1]*(st.gap+ext)),0]}
  const bad=!unitOk(u)?'That would go past the curb line.':clashes(u)?`Too close to another unit or the building (gap ${st.gap} m).`:'';return{p:b.p,cell:u,bad,msg:bad}}
function netFind(e){aim(e);const h=ray.intersectObjects(netPicks);if(!h.length)return null;const o=h[0].object,[c,i]=o.geometry.userData.face[h[0].faceIndex];return{u:o.userData.unit,c,i}}
const groundAt=e=>{aim(e);const w=new THREE.Vector3();if(!ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0,1,0),0),w))return null;const q=view.root.worldToLocal(w);return[q.x/K,q.y/K]};
const netDrag={down(e){downAt=[e.clientX,e.clientY];return false},
  move(e){if(!shown)return;const h=netFind(e);if(JSON.stringify(h)!==JSON.stringify(netHover)){netHover=h;drawHover()}const pv=h&&previewFor(h);
    if(!h&&st.netTool==='add'){const b=bldFind(e),p=b?b.p:groundAt(e);clearTimeout(gTimer);if(!p){tip.hidden=true;if(gPrev){gPrev=null;drawHover()}return}   /* off the plot (the sky): no tooltip (user) */
      if(!gPrev||Math.hypot(p[0]-gPrev.p[0],p[1]-gPrev.p[1],(p[2]||0)-(gPrev.p[2]||0))>1.5){tip.hidden=true;gTimer=setTimeout(()=>{gPrev=b?bldPreview(b):groundPreview(p);if(gPrev)gPrev.bld=!!b;drawHover();if(gPrev)showTip(e,{type:'ground'})},220)}
      else if(gPrev)showTip(e,{type:'ground'});return}
    showTip(e,h?{type:'net',...h}:null)},
  up(e){if(!e||!downAt||Math.hypot(e.clientX-downAt[0],e.clientY-downAt[1])>5||e.shiftKey){downAt=null;return}downAt=null;const h=netFind(e);let msg=null;
    if(st.netTool==='remove'){if(!h)return;keep();st.net.splice(h.u,1)}
    else if(h)msg=addBeside(h.u,st.net[h.u].C[h.c].F[h.i].v);
    else{const b=bldFind(e);if(b)msg=addOnBuilding(b);else{const p=groundAt(e);if(!p)return;msg=addAt(p)}}
    netMsg=msg||'';netHover=null;draw();renderNet();save()}};
/* ---------------------------------------------------------------- seeding (user): generate many units at once by a method.
   Every unit is a random cell made with the same fitting as a click (gap, plot, buildings, floor rules), and none may
   reach above Max height. At most MAXU units in a network */
/* the plot's height limit (user): the Sagrada Família, 172.5 m. Clusters may go over it, with a warning */
const PLOT_MAXH=172.5,MAXU=900,GEN={snake:'Snake',greedy:'Greedy',spacious:'Spacious',random:'Random',clusters:'Clusters'};
const GENTIP={snake:'Starts on the ground, then grows off the last unit, turning each step and stepping up every few, so it snakes and spirals upward.',
  greedy:'Tries several spots each step and keeps the biggest, lowest cell closest to the rest, filling the space from the bottom up.',
  spacious:'Only on open ground and roofs, always as far as possible from the other units, and never closer than Spacing.',
  random:'Each step picks a random spot (a face of a unit, open ground or a roof) and keeps the cell if it fits.',
  clusters:'A new random cluster for each zone from its recipe (set in the Cluster tab), dropped in like pieces in a box: each lands as low as it can anywhere on the plot (ground, roofs, or settled into the dips between clusters, Spacing apart), so the plot fills out in width and length before it thickens, as high as needed (a warning above the Sagrada Família, 172.5 m). Then Fill pods: pods from your library (saved shapes and examples, the ones ticked in the Cluster tab) go into the gaps, lowest first.'};
let gen=null;
const topOf=u=>P3(u)[2]+Math.max(...u.V.map(q=>q[2])),baseOf=u=>P3(u)[2]+Math.min(...u.V.map(q=>q[2]));
const centreOf=u=>{const F=footprint(u);return[F.reduce((a,q)=>a+q[0],0)/F.length,F.reduce((a,q)=>a+q[1],0)/F.length]};
const obKind=p=>{if(!OB)return 0;const i=Math.floor((p[0]-OB.x0)/OB.R),j=Math.floor((p[1]-OB.y0)/OB.R);if(i<0||j<0||i>=OB.W||j>=OB.H)return 0;return OB.top[j*OB.W+i]<-1e8?0:OB.kind[j*OB.W+i]};
function plotPoint(want){const xs=SITE.map(q=>q[0]),ys=SITE.map(q=>q[1]);for(let t=0;t<200;t++){const p=[Math.min(...xs)+Math.random()*(Math.max(...xs)-Math.min(...xs)),Math.min(...ys)+Math.random()*(Math.max(...ys)-Math.min(...ys))];
    if(!inPlot(p))continue;const k=obKind(p);if(want==='ground'&&k===0)return p;if(want==='roof'&&k===1)return p}return null}
const fits=c=>c&&!c.none&&topOf(c)<=st.maxH+1e-6?c:null;
function tryFace(ui,ci,fi){const f=st.net[ui].C[ci].F[fi],n=withUnit(st.net[ui],()=>normalOf(f.v));if(n[2]<-.5)return null;const c=fits(tetrisCell(ui,f.v,rngOf((++st.seed)*7919)));if(c){delete c.plane;delete c.full}return c}
function tryAt(p){if(!p)return null;const k=obKind(p),base=k===1?obTop(p):0;if(k===0&&!roomy(p,0))return null;return fits(k===1?cellAt(p,base):k===0?groundCell(p):null)}
const facesOf=ui=>st.net[ui].C.flatMap((c,ci)=>c.F.map((f,fi)=>[ci,fi]));
const shuffle=a=>{for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
/* fill pods (user): real pods from the library (saved shapes and the program's examples, the ones ticked in the Cluster tab),
   with their type, floors and people, at a random turn. A dozen tries a step, beside the clusters and pods already there
   or on open ground or a roof, each lowered until it's the gap from what is below or beside it; like Greedy, the lowest
   is kept, then the one closest to the middle */
function libFill(){const P=cluPieces();if(!P.length)return null;const pc=P[Math.floor(Math.random()*P.length)],k=Math.floor(Math.random()*8),a=k*Math.PI/4,ca=Math.cos(a),sa=Math.sin(a);
  const u0={...clone(pc.u),name:pc.name,type:pc.type};u0.V=u0.V.map(q=>[q[0]*ca-q[1]*sa,q[0]*sa+q[1]*ca,q[2]]);
  u0.items=(u0.items||[]).map(it=>it.p?{...it,p:[it.p[0]*ca-it.p[1]*sa,it.p[0]*sa+it.p[1]*ca,it.p[2]],rot:((it.rot||0)+k*45)%360}:it);
  const pr=Math.max(...u0.V.map(q=>Math.hypot(q[0],q[1]))),ph=Math.max(...u0.V.map(q=>q[2])),N=st.net;
  const cen=N.length?N.map(centreOf).reduce((s2,q)=>[s2[0]+q[0]/N.length,s2[1]+q[1]/N.length],[0,0]):[0,0];
  const mk=(p,z)=>({...u0,pos:[r4(p[0]),r4(p[1]),r4(z)]});let best=null;
  for(let t=0;t<12;t++){let p,z;
    if(N.length&&Math.random()<.75){const G=unitGeo(N[Math.floor(Math.random()*N.length)]),c=[0,1,2].map(i=>(G.lo[i]+G.hi[i])/2),R=Math.hypot(G.hi[0]-G.lo[0],G.hi[1]-G.lo[1])/2,th=Math.random()*Math.PI*2,el=Math.random()*1.3-.3,D=R+pr+st.gap;
      p=[c[0]+Math.cos(th)*Math.cos(el)*D,c[1]+Math.sin(th)*Math.cos(el)*D];z=Math.max(0,c[2]+Math.sin(el)*D-ph/2)}
    else{p=plotPoint(Math.random()<.5?'ground':'roof');if(!p)continue;z=obKind(p)===1?obTop(p):0}
    const fl=obKind(p)===1?obTop(p):0;z=Math.max(z,fl);let u=mk(p,z);if(!unitOk(u)||clash3(u))continue;
    let lo=fl,hi=z;if(!clash3(mk(p,lo)))hi=lo;else for(let it=0;it<7;it++){const mid=(lo+hi)/2;if(clash3(mk(p,mid)))lo=mid;else hi=mid}
    u=mk(p,hi);const sc=Math.round(hi/3)*1000+Math.hypot(p[0]-cen[0],p[1]-cen[1]);if(!best||sc<best.sc)best={u,sc}}
  return best?best.u:null}
function genStep(){const m=st.genMethod,N=st.net.length;
  if(m==='clusters'){if(!gen.queue){const Z=Object.keys(st.zones),left=Z.map(z=>st.zones[z].n|0),q=[];while(left.some(x=>x>0))Z.forEach((z,i)=>{if(left[i]>0){q.push(z);left[i]--}});gen.queue=q;gen.placed=[];gen.k=0;gen.skipped=[];gen.madeC=0;gen.filled=0}
    /* then the gaps: single pods with the Greedy method */
    if(gen.k>=gen.queue.length){if(gen.filled>=st.genFill){gen.fails=39;return null}const c=libFill();if(c)gen.filled++;return c}
    const zone=gen.queue[gen.k];if(!gen.next||gen.next.k!==gen.k)gen.next={zone,k:gen.k,units:zoneCluster(zone,Math.floor(Math.random()*1e6))};
    const units=gen.next.units;if(!units.length||N+units.length>MAXU){gen.k=gen.queue.length;return null}
    /* spread out, then thicken (user): like dropping pieces in a box. Spots every 3 m over the plot; at each, this cluster
       (its own width, so small ones use the edges) drops onto whatever is there (ground, a roof, clusters), then settles
       down into the dips until it's Spacing from them (a true 3D test). The lowest landing wins, then the closest to the
       others, so the ground layer covers the plot before anything stacks, and layers sit staggered in the dips */
    const gap0=st.gap,sep=Math.max(st.gap,st.spacing),R=Math.max(...units.flatMap(u=>u.V.map(q=>Math.hypot(q[0]+u.pos[0],q[1]+u.pos[1])))),G=2;
    if(!gen.hf){gen.hf=new Map();const xs=SITE.map(q=>q[0]),ys=SITE.map(q=>q[1]),S=[];for(let x=Math.min(...xs);x<=Math.max(...xs);x+=3)for(let y=Math.min(...ys);y<=Math.max(...ys);y+=3)if(inPlot([x,y]))S.push([x,y]);gen.grid=S}
    const hk=q=>Math.round(q[0]/G)*100003+Math.round(q[1]/G);
    const ring=[];for(let rr=0;rr<=R+sep;rr+=2.5)for(let m2=0,n2=rr?Math.max(8,Math.round(rr*1.2)):1;m2<n2;m2++){const a2=m2*Math.PI*2/n2;ring.push([Math.cos(a2)*rr,Math.sin(a2)*rr,rr<=R])}
    const inCurb=p=>{for(let m2=0;m2<16;m2++){const a2=m2*Math.PI/8;if(!inPlot([p[0]+Math.cos(a2)*R*.85,p[1]+Math.sin(a2)*R*.85]))return false}return true};
    const placedC=st.net.length?st.net.map(centreOf).reduce((a2,q)=>[a2[0]+q[0]/st.net.length,a2[1]+q[1]/st.net.length],[0,0]):null;
    /* the buildings under each spot never change: worked out once per spot and cluster width */
    gen.bc=gen.bc||new Map();const Rk=Math.round(R);
    const cand=[];for(let gi=0;gi<gen.grid.length;gi++){const p=gen.grid[gi],ck=gi*1000+Rk;let B=gen.bc.get(ck);
      if(!B){B={ok:inCurb(p),top:0,floor:0,keys:[]};if(B.ok)for(const q of ring){const x=[p[0]+q[0],p[1]+q[1]],b2=obKind(x)===1?obTop(x):0;if(b2>B.top)B.top=b2;if(q[2]&&b2>B.floor)B.floor=b2;B.keys.push(hk(x))}B.keys=[...new Set(B.keys)];gen.bc.set(ck,B)}
      if(!B.ok)continue;let top=B.top;const floor=B.floor;for(const k of B.keys){const h=gen.hf.get(k);if(h>top)top=h}
      const stacked=top>floor+.05,zhi=stacked?top+sep:top;cand.push({p,zhi,floor,stacked,sc:Math.round(zhi/4)*1e5+(placedC?Math.hypot(p[0]-placedC[0],p[1]-placedC[1]):Math.random())})}
    cand.sort((a2,b2)=>a2.sc-b2.sc);gen.why=cand.length?'':'room';
    st.gap=sep;try{for(const c of cand.slice(0,15)){let best=clusterAt(c.p,c.zhi,units,true),zf=c.zhi;
        if(best.bad){gen.why=best.bad.replace(/^The cluster would /,'').replace(/\.$/,'');continue}
        if(c.stacked){let lo=c.floor,hi=c.zhi;for(let it=0;it<6;it++){const mid=(lo+hi)/2,rm=clusterAt(c.p,mid,units,true);if(rm.bad)lo=mid;else{hi=mid;best=rm;zf=mid}}}
        /* mark what it covers, so the next ones land on it */
        for(const u of best.U){const g2=unitGeo(u);for(let x=Math.floor(g2.lo[0]/G);x<=Math.ceil(g2.hi[0]/G);x++)for(let y=Math.floor(g2.lo[1]/G);y<=Math.ceil(g2.hi[1]/G);y++){const k=x*100003+y;if((gen.hf.get(k)||0)<g2.hi[2])gen.hf.set(k,g2.hi[2])}}
        gen.lay=(gen.lay||0)+(c.stacked?0:1);gen.next=null;gen.k++;gen.madeC++;return best.U.map(u=>(delete u.name,u))}}finally{st.gap=gap0}
    /* no room for this one: skip it and go on with the next zone's cluster */
    gen.skipped.push({zone,why:!cand.length&&needH<Infinity?'height':gen.why||'room',needH,hc});gen.next=null;gen.k++;gen.fails=-1;return null}
  if(m==='snake'){if(!gen.chain.length||gen.restart){gen.restart=false;for(let t=0;t<10;t++){const c=tryAt(plotPoint('ground'))||(t>5?tryAt(plotPoint('roof')):null);if(c){gen.chain.push(N);return c}}return null}
    const climb=gen.step%4===3;
    for(let back=0;back<Math.min(6,gen.chain.length);back++){const ui=gen.chain[gen.chain.length-1-back],d=[Math.cos(gen.theta),Math.sin(gen.theta)];
      const fs=facesOf(ui).map(([ci,fi])=>{const n=withUnit(st.net[ui],()=>normalOf(st.net[ui].C[ci].F[fi].v)),h=Math.hypot(n[0],n[1])||1;return{ci,fi,sc:(n[0]*d[0]+n[1]*d[1])/h*(1-Math.abs(n[2]))+(climb?2:.15)*n[2]}}).sort((a,b)=>b.sc-a.sc).slice(0,4);
      for(const f of fs){const c=tryFace(ui,f.ci,f.fi);if(c){gen.chain.push(N);gen.theta+=Math.PI*50/180;gen.step++;return c}}}
    gen.restart=true;return null}
  if(m==='random'){const r=Math.random();if(N&&r<.6){const ui=Math.floor(Math.random()*N),fs=facesOf(ui),[ci,fi]=fs[Math.floor(Math.random()*fs.length)];return tryFace(ui,ci,fi)}return tryAt(plotPoint(r<.8?'ground':'roof'))}
  const cands=[];
  if(m==='greedy'){const cen=N?st.net.map(centreOf).reduce((a,q)=>[a[0]+q[0]/N,a[1]+q[1]/N],[0,0]):[0,0];
    if(N){const low=st.net.map((u,i)=>[baseOf(u),i]).sort((a,b)=>a[0]-b[0]).slice(0,Math.max(3,Math.ceil(N*.3)));for(let k=0;k<3;k++){const ui=low[Math.floor(Math.random()*low.length)][1],fs=facesOf(ui),[ci,fi]=fs[Math.floor(Math.random()*fs.length)];const c=tryFace(ui,ci,fi);if(c)cands.push(c)}}
    for(const w of['ground','roof']){const c=tryAt(plotPoint(w));if(c)cands.push(c)}
    let best=null,bs=-1e9;for(const c of cands){const q=centreOf(c),sc=cellVol(c)-3*baseOf(c)-.3*Math.hypot(q[0]-cen[0],q[1]-cen[1]);if(sc>bs){bs=sc;best=c}}return best}
  /* spacious: the farthest open spot, then the farthest cell that keeps Spacing */
  const cs=st.net.map(centreOf),far=p=>cs.length?Math.min(...cs.map(q=>Math.hypot(q[0]-p[0],q[1]-p[1]))):1e9;
  const pts=[];for(let k=0;k<10;k++){const p=plotPoint(Math.random()<.5?'ground':'roof');if(p&&far(p)>=st.spacing)pts.push(p)}
  pts.sort((a,b)=>far(b)-far(a));for(const p of pts.slice(0,3)){const c=tryAt(p);if(c&&(!cs.length||Math.min(...st.net.map(o=>{const A=footprint(c),B=footprint(o);let d=1e9;for(const a of A)for(const b of B)d=Math.min(d,Math.hypot(a[0]-b[0],a[1]-b[1]));return d}))>=st.spacing))return c}
  return null}
function clusterMsg(g2){const sk=g2.skipped||[],by={};sk.forEach(x=>{(by[x.why]=by[x.why]||[]).push(st.zones[x.zone].label)});
  const top=st.net.length?Math.max(...st.net.map(topOf)):0;
  return`Clusters: placed ${g2.madeC||0} of ${(g2.queue||[]).length} (${g2.lay||0} on the ground or roofs, the rest stacked)${st.genFill?`, then ${g2.filled||0} of ${st.genFill} fill pods`:''}; top at ${top.toFixed(1)} m.`+
    (sk.length?` ${sk.length} found no room: `+Object.entries(by).map(([w,L])=>`${L.length} would ${w==='room'||w==='height'?'not fit anywhere':w}`).join('; ')+'.':'')+
    (top>PLOT_MAXH?` ⚠ Potentially over height: the top is above the plot's limit (the Sagrada Família, ${PLOT_MAXH} m).`:'')}
function runGen(){if(gen){gen.stop=true;return}const want=st.genMethod==='clusters'?Object.values(st.zones).reduce((a,z)=>a+(z.n|0),0)+(st.genFill|0):Math.min(st.genN,MAXU-(st.genClear?0:st.net.length));if(want<=0){netMsg=`The network already has ${MAXU} units, the most it can have.`;renderNet();return}
  keep();if(st.genClear)st.net=[];gen={stop:false,made:0,fails:0,chain:[],theta:Math.random()*Math.PI*2,step:0,restart:false,want};gPrev=null;netHover=null;renderNet();
  const tick=()=>{if(!gen)return;if(gen.stop||gen.made>=gen.want||gen.fails>=40||st.net.length>=MAXU){const g2=gen;gen=null;netMsg=st.genMethod==='clusters'&&!g2.stop?clusterMsg(g2):`${GEN[st.genMethod]}: made ${g2.made} of ${g2.want} ${st.genMethod==='clusters'?'cluster':'unit'}${g2.want>1?'s':''}${g2.made<g2.want&&!g2.stop?(g2.why?` (no room left: the last spot tried would ${g2.why})`:' (no more room that fits the rules and the max height)'):g2.stop?' (stopped)':''}.`;draw();renderNet();save();return}
    const t0=performance.now();while(performance.now()-t0<120&&gen.made<gen.want&&gen.fails<40){const c=genStep();if(c){if(Array.isArray(c))st.net.push(...c);else st.net.push(c);gen.made++;gen.fails=0}else gen.fails++}
    if(performance.now()-(gen.drawn||0)>1500){gen.drawn=performance.now();draw()}renderNet();setTimeout(tick,0)};setTimeout(tick,30)}
/* fit the network (user, as in the cluster): each unit is cut by the planes between it and the units around it (power
   planes: a bigger unit gets the bigger share), half the gap from each, so neighbours face each other with parallel
   walls and an even void. Units keep their size otherwise. Floors then go in at every storey with room */
function netFit(){const U=st.net;if(!U.length)return'Add some units first.';keep();
  const W=U.map(u=>{const o=P3(u);return u.V.map(q=>[q[0]+o[0],q[1]+o[1],q[2]+o[2]])}),cen=W.map(P=>P.reduce((a,q)=>add(a,mul(q,1/P.length)),[0,0,0]));
  const bb=W.map(P=>[0,1,2].map(a=>[Math.min(...P.map(q=>q[a])),Math.max(...P.map(q=>q[a]))])),wt=U.map(u=>{const v=withUnit(u,()=>st.C.reduce((a,c)=>a+volume(c),0));return Math.pow(3*Math.max(v,1)/(4*Math.PI),2/3)});
  const near=(i,j)=>[0,1,2].every(a=>bb[i][a][0]<=bb[j][a][1]+st.gap+.5&&bb[j][a][0]<=bb[i][a][1]+st.gap+.5);let cut=0,fl=0;
  st.net=U.map((u,i)=>{const planes=[];U.forEach((o,j)=>{if(j===i||!near(i,j))return;const v=sub(cen[j],cen[i]),L=len(v);if(L<1e-6)return;planes.push({n:mul(v,1/L),d:(dot(cen[j],cen[j])-dot(cen[i],cen[i])-wt[j]+wt[i])/(2*L)-st.gap/2})});
    if(!planes.length){const nu=clone(u);fl+=withUnit(nu,()=>storeyFloors(nu));return nu}
    const fu=fitPod({...clone(u),pos:P3(u)},planes,[W[i]]);if(!fu)return u;cut++;fu.type=u.type;if(u.name)fu.name=u.name;else delete fu.name;fu.items=fu.items||[];withUnit(fu,()=>storeyFloors(fu));
    fl+=fu.items.filter(it=>it.type==='floor').length-(u.items||[]).filter(it=>it.type==='floor').length;return fu});
  st.netRoute=null;return`Fitted ${cut} unit${cut===1?'':'s'} to their neighbours; floors ${fl>=0?'+':''}${fl} (lofts that lost their headroom go, new ones at every storey with room).`}
function netFloors(){if(!st.net.length)return'Add some units first.';keep();let n=0;st.net=st.net.map(u=>{const nu=clone(u);nu.items=nu.items||[];n+=withUnit(nu,()=>storeyFloors(nu));return nu});return`Added ${n} floor${n===1?'':'s'} at whole storeys.`}
const netSig=()=>st.net.length+'|'+st.net.map(u=>P3(u).map(x=>x.toFixed(1)).join(',')+':'+u.V.length+':'+(u.items||[]).length).join(';');
/* the network's path: one per group of units that touch (within the gap and a bit), each starting from the ground or
   roof the group stands on, so it never bridges the open air between separate groups */
function netGroups(){const U=st.net,bb=U.map(u=>{const o=P3(u);return[0,1,2].map(a=>[Math.min(...u.V.map(q=>q[a]+o[a])),Math.max(...u.V.map(q=>q[a]+o[a]))])}),m=st.gap+1.5;
  const par=U.map((u,i)=>i),f=x=>par[x]===x?x:(par[x]=f(par[x]));
  for(let i=0;i<U.length;i++)for(let j=i+1;j<U.length;j++)if([0,1,2].every(a=>bb[i][a][0]<=bb[j][a][1]+m&&bb[j][a][0]<=bb[i][a][1]+m))par[f(i)]=f(j);
  const G={};U.forEach((u,i)=>(G[f(i)]=G[f(i)]||[]).push(u));return Object.values(G)}
function netPath(){if(!st.net.length)return'Add some units first.';const G=netGroups(),R={pieces:[],pts:[],touched:0,len:0,rise:0,maxS:0,avgS:0,groups:G.length};
  for(const g2 of G){if(g2.length<2)continue;const r=cluRoute(g2,st.netSlope);if(!r)continue;R.pieces.push(...r.pieces);R.touched+=r.touched;R.len+=r.len;R.rise+=r.rise;R.maxS=Math.max(R.maxS,r.maxS)}
  R.pts=R.pieces.flat();R.avgS=R.rise/Math.max(1,R.len);R.sig=netSig();st.netRoute=R;return`Path: ${R.len.toFixed(0)} m in ${R.pieces.length} piece${R.pieces.length===1?'':'s'} over ${G.length} group${G.length===1?'':'s'} of units, reaches ${R.touched} of ${st.net.length} units (single units on their own get none).`}
function netStats(){let vol=0,foot=0,floor=0,out=0;
  for(const u of st.net){withUnit(u,()=>{vol+=st.C.reduce((a,c)=>a+volume(c),0);const zb=Math.min(...st.V.map(q=>q[2]));floor+=st.C.reduce((a,c,ci)=>{const gf=c.F.find(f=>f.v.every(i=>st.V[i][2]<zb+GROUND));return a+(gf?area2(gf.v.map(i=>st.V[i])):0)},0)+st.items.filter(i=>i.type==='floor').reduce((a,it)=>a+area2(floorShape(it).P),0)});
    if(P3(u)[2]<GROUND)foot+=area2(footprint(u));if(!unitOk(u))out++}
  return{n:st.net.length,vol,foot,floor,out}}
function renderNet(){const box=$('vb-net');if(!box)return;if(st.mode!=='network'){box.innerHTML='';return}const s=netStats(),EX=window.VB_EXAMPLES||[];
  const opts=[['random','New random cell'],...(st.clu.units.length?[['cluster',`The cluster in the Cluster tab (${st.clu.units.length} pods)`]]:[]),...savedClu.map((c,i)=>['clu:'+i,`Saved cluster: ${c.name} (${(c.clu.units||[]).length} pods)`]),['copy','Copy of the side you click'],['editor','The unit in the editor'],...EX.map((e,i)=>['ex:'+i,'Example: '+e.name]),...saved.map((e,i)=>['saved:'+i,'Saved: '+e.name])];
  box.innerHTML=`<h3>Add</h3><select id="vb-src" style="width:100%;background:#000;color:#fff;border:1px solid #3a3a3f;padding:6px;font:inherit;font-size:12.5px;margin-bottom:8px">${opts.map(([v,l])=>`<option value="${v}"${v===st.netSrc?' selected':''}>${esc(l)}</option>`).join('')}</select>
    ${slider('vb-gap','Gap',.5,10,.5,st.gap,' m')}
    <div class="vb-seg" id="vb-ntool"><button data-v="add" aria-pressed="${st.netTool==='add'}" data-tt="Add|Click a side of a unit: the new one goes beyond it with the gap between. Click empty ground to put one there.">Add</button><button data-v="remove" aria-pressed="${st.netTool==='remove'}" data-tt="Remove|Click a unit to take it out of the network.">Remove</button></div>
    <p class="vb-hint${netMsg?' warn':''}">${esc(netMsg||(st.netTool==='remove'?'Click a unit to remove it.':st.netSrc==='random'?'Click the plot or a face of a unit: a new cell is fitted there, the gap from everything around it. Off a face, its facing face mirrors that one.':'Click the plot, or a face of a unit to put this one beyond it with the gap between.'))}</p>
    <div class="vb-seg"><button id="vb-flyplot" data-tt="Whole plot|Fly out to see the whole plot.">Whole plot</button><button id="vb-flyunit" data-tt="Last unit|Fly to the unit added last. Double-click any unit to fly to it.">Last unit</button></div>
    <div class="vb-seg"><button id="vb-nundo">Undo</button><button id="vb-nclear">${clearArm?'Clear all?':'Clear network'}</button></div>
    <h3>Generate</h3>
    <div class="vb-seg" id="vb-gm">${Object.entries(GEN).map(([k,l])=>`<button data-v="${k}" aria-pressed="${k===st.genMethod}" data-tt="${l}|${esc(GENTIP[k])}">${l}</button>`).join('')}</div>
    ${st.genMethod==='clusters'?`<div class="vb-types">${Object.entries(st.zones).map(([k,z])=>`<div class="vb-n" style="margin:2px 0"><span style="flex:1">${z.label}</span><button data-zn="${k}" data-d="-1" aria-label="Fewer ${z.label} clusters">−</button><b>${z.n|0}</b><button data-zn="${k}" data-d="1" aria-label="More ${z.label} clusters">+</button><small style="width:52px;text-align:right;color:#77767A">clusters</small></div>`).join('')}</div>
    <p class="vb-hint">${Object.values(st.zones).map(z=>`${z.label}: ${Object.entries(z.want).filter(([t,n])=>n).map(([t,n])=>n+' '+PODS[t].label.toLowerCase()).join(', ')}`).join('<br>')}<br>Edit these recipes in the Cluster tab (pick the zone at the top).</p>`:slider('vb-gn','Units',1,MAXU,1,st.genN)}${st.genMethod==='clusters'?slider('vb-gf','Fill pods',0,300,5,st.genFill)+`<p class="vb-hint">Fill pods come from your library (the pieces ticked in the Cluster tab), with their floors and people. Clusters stack as high as they need; you get a warning above the Sagrada Família (${PLOT_MAXH} m).</p>`:slider('vb-gh','Max height',5,PLOT_MAXH,.5,st.maxH,' m')}${st.genMethod==='spacious'||st.genMethod==='clusters'?slider('vb-gs','Spacing',2,30,.5,st.spacing,' m'):''}
    <label class="vb-chk"><input type="checkbox" id="vb-gc" ${st.genClear?'checked':''}> Clear the network first</label>
    <div class="vb-seg"><button id="vb-go" class="${gen?'':''}" style="${gen?'':'background:#F2F1EC;color:#000;border-color:#F2F1EC;font-weight:700'}">${gen?'Stop':'Generate'}</button></div>
    ${gen?`<p class="vb-hint">Generating… ${gen.made} of ${gen.want}</p>`:''}
    <h3>Fit and paths</h3>
    <div class="vb-seg"><button id="vb-nfit" data-tt="Fit units together|Cuts each unit by the planes between it and the units around it, half the gap from each, so neighbours have parallel walls and an even void, then adds floors at every storey. Undo puts it back.">Fit units together</button><button id="vb-nfl" data-tt="Add floors|Adds a level floor at every whole storey with room and headroom, in every unit.">Add floors</button></div>
    ${slider('vb-nms','Max slope',5,25,1,st.netSlope,'%')}${slider('vb-npw','Path width',1,4,.25,st.netPathW,' m')}
    <div class="vb-seg"><button id="vb-npath" data-tt="Make path|One walkable path from the ground past every unit, spiralling up; stretches steeper than Max slope are left out, so it stops at a unit and starts again from the next.">${st.netRoute&&st.netRoute.sig===netSig()?'Update path':'Make path'}</button></div>
    ${st.netRoute?(st.netRoute.sig===netSig()?`<p class="vb-kv"><span>Path</span> ${st.netRoute.len.toFixed(0)} m in ${st.netRoute.pieces.length} piece${st.netRoute.pieces.length===1?'':'s'}, up to ${(st.netRoute.pts.length?Math.max(...st.netRoute.pts.map(p=>p[2])):0).toFixed(1)} m high<br><span>Slope</span> average ${(st.netRoute.avgS*100).toFixed(0)}%, steepest ${(st.netRoute.maxS*100).toFixed(0)}%<br><span>Units</span> reaches ${st.netRoute.touched} of ${st.net.length}</p>`:'<p class="vb-hint">The network changed: Update path to redraw it.</p>'):''}
    <label class="vb-chk"><input type="checkbox" id="vb-npeople" ${st.show.people?'checked':''}> People</label>
    <h3>Saved networks</h3><div class="vb-n" style="gap:4px"><input id="vb-nname" type="text" placeholder="Network ${savedNet.length+1}" style="flex:1;min-width:0;background:transparent;border:1px solid #3a3a3f;color:inherit;padding:4px 6px;font:inherit"><button id="vb-nsave">Save</button></div>
    ${savedNet.length?`<ul class="vb-list">${savedNet.map((c,i)=>`<li><span style="flex:1">${esc(c.name)} <span style="color:#77767A">· ${(c.net||[]).length} units</span></span><button data-nl="${i}">Load</button><button data-ndel="${i}" aria-label="Delete ${esc(c.name)}">×</button></li>`).join('')}</ul>`:''}
    <p class="vb-hint">${whereSaved()}</p>
    <h3>Network</h3><div class="vb-stats"><div><b>${s.n}</b><span>Units</span></div><div><b>${Math.round(s.vol).toLocaleString()}</b><span>m³</span></div><div><b>${Math.round(s.floor).toLocaleString()}</b><span>Floor m²</span></div><div><b>${(s.foot/SITE_AREA*100).toFixed(1)}%</b><span>of plot</span></div></div>
    <div class="vb-layers">${MODEL?Object.entries(CTX).map(([k,c])=>`<label class="vb-chk"><input type="checkbox" data-ctx="${k}" ${st.ctx[k]!==false?'checked':''}> ${c.label}</label>`).join(''):''}</div>
    <p class="vb-kv"><span>Plot</span> ${Math.round(SITE_AREA).toLocaleString()} m² ${MODEL?'(the block to the curb, from Gui\'s site model; units go on open ground, the gap away from existing buildings and the rail)':'(site.gpkg block)'} · units cover ${Math.round(s.foot).toLocaleString()} m² of ground${s.out?` · <span style="color:#FF5A5A">${s.out} unit${s.out>1?'s':''} outside the plot</span>`:''}<br><span>Outlines</span> green inside the plot, red outside</p>`;
  box.querySelectorAll('[data-ctx]').forEach(el=>el.onchange=()=>{st.ctx[el.dataset.ctx]=el.checked;styleCtx();save()});
  $('vb-src').onchange=()=>{st.netSrc=$('vb-src').value;netMsg='';save();renderNet()};
  $('vb-gap').oninput=()=>{st.gap=+$('vb-gap').value;$('vb-gap-v').textContent=st.gap+' m';save()};
  $('vb-ntool').querySelectorAll('button').forEach(b=>b.onclick=()=>{st.netTool=b.dataset.v;netMsg='';netHover=null;draw();renderNet();save()});
  $('vb-gm').querySelectorAll('button').forEach(b=>b.onclick=()=>{st.genMethod=b.dataset.v;save();renderNet()});
  for(const[id,k,u]of[['vb-gf','genFill',''],['vb-gcn','genC',''],['vb-gn','genN',''],['vb-gh','maxH',' m'],['vb-gs','spacing',' m']]){const el=$(id);if(el)el.oninput=()=>{st[k]=+el.value;$(id+'-v').textContent=st[k]+u;save()}}
  $('vb-gc').onchange=()=>{st.genClear=$('vb-gc').checked;save()};$('vb-go').onclick=runGen;
  box.querySelectorAll('[data-zn]').forEach(bt=>bt.onclick=()=>{const z=st.zones[bt.dataset.zn];z.n=clamp((z.n|0)+(+bt.dataset.d),0,40);save();renderNet()});
  const act=f=>()=>{netMsg=f()||'';draw();renderNet();save()};
  $('vb-nfit').onclick=act(netFit);$('vb-nfl').onclick=act(netFloors);$('vb-npath').onclick=act(netPath);
  $('vb-nms').oninput=()=>{st.netSlope=+$('vb-nms').value;$('vb-nms-v').textContent=st.netSlope+'%'};$('vb-nms').onchange=()=>{if(st.netRoute)netMsg=netPath();draw();renderNet();save()};
  $('vb-npw').oninput=()=>{st.netPathW=+$('vb-npw').value;$('vb-npw-v').textContent=st.netPathW+' m'};$('vb-npw').onchange=()=>{draw();save()};
  $('vb-npeople').onchange=()=>{st.show.people=$('vb-npeople').checked;const lb=document.querySelector('[data-l=people]');if(lb)lb.checked=st.show.people;draw();save()};
  $('vb-nsave').onclick=()=>{if(!st.net.length){netMsg='Add some units first.';renderNet();return}const name=$('vb-nname').value.trim()||'Network '+(savedNet.length+1);savedNet.push({name,time:new Date().toISOString(),net:clone(st.net)});
    netMsg=storeNet()?`Saved "${name}".`:(savedNet.pop(),'Too big to save in this browser.');renderNet()};
  box.querySelectorAll('[data-nl]').forEach(b=>b.onclick=()=>{const c=savedNet[+b.dataset.nl];if(!c)return;keep();st.net=clone(c.net);st.netRoute=null;netMsg=`Loaded "${c.name}".`;draw();renderNet();save();autoCentre()});
  box.querySelectorAll('[data-ndel]').forEach(b=>b.onclick=()=>{savedNet.splice(+b.dataset.ndel,1);storeNet();renderNet()});
  $('vb-flyplot').onclick=flyPlot;$('vb-flyunit').onclick=()=>{if(st.net.length)flyTo(st.net[st.net.length-1])};
  $('vb-nundo').onclick=()=>{const u=undo.pop();if(!u)return;Object.assign(st,JSON.parse(u));netMsg='';draw();renderNet();save()};
  $('vb-nclear').onclick=()=>{if(!clearArm){clearArm=true;renderNet();return}clearArm=false;keep();st.net=[];draw();renderNet();save()}}
let clearArm=false;
/* switch between editing one unit and the network; each keeps its own camera */
const cams={};
function setMode(m){if(m===st.mode)return;cams[st.mode]={p:view.camera.position.clone(),t:view.controls.target.clone(),v:st.vmode};st.mode=m;selA=selJ=selI=null;selF=[];hover=netHover=null;
  text();draw();const c=cams[m];if(c&&c.v===st.vmode){view.camera.position.copy(c.p);view.controls.target.copy(c.t);view.controls.update()}
  else if(st.vmode==='persp'&&m==='network'){const b=bounds(),R=Math.max(b.hi[0]-b.lo[0],b.hi[1]-b.lo[1])*K;view.controls.target.set(b.c[0]*K,0,-b.c[1]*K);persp.position.set(b.c[0]*K+R*.55,R*.75,-b.c[1]*K+R*.85);view.controls.update();if(st.net.length)flyTo(st.net[st.net.length-1])}
  else if(m==='cluster'){if(!st.clu.units.length){makeCluster();text()}draw();setView(st.vmode);const b=bounds();startFly(flyGoal(b.lo,b.hi))}
  else setView(st.vmode);applyStyle();save()}

/* ---------------------------------------------------------------- cluster (user): a dodecahedron filled with Voronoi cells.
   The dodecahedron stands on a face. n seeds inside it (Even: relaxed so the cells come out a similar size; Random;
   Layered: seeds in storey layers so floors line up). Each cell is the part of the dodecahedron closer to its seed than
   to any other, less half the gap on each shared side, so the cells fill it with the gap between them. The whole
   cluster is sized so the cells hold the target volume on average. With Floors on, each cell gets a reasonable floor
   (the floor rules); a cell that can't is kept and shown in red */
const PHI=(1+Math.sqrt(5))/2;
function dodecaPlanes(){let N=[];for(const a of[1,-1])for(const b of[1,-1])N.push([0,a,b*PHI],[a,b*PHI,0],[b*PHI,0,a]);N=N.map(unit);
  /* turn it so one face points straight down */
  const f=N[0],t=[0,0,-1],v=cross(f,t),c=dot(f,t),sx=len(v);let R=[[1,0,0],[0,1,0],[0,0,1]];
  if(sx>1e-9){const k=mul(v,1/sx),K2=[[0,-k[2],k[1]],[k[2],0,-k[0]],[-k[1],k[0],0]],KK=K2.map(r=>[0,1,2].map(j=>r[0]*K2[0][j]+r[1]*K2[1][j]+r[2]*K2[2][j]));R=R.map((r,i)=>r.map((x,j)=>x+sx*K2[i][j]+(1-c)*KK[i][j]))}
  return N.map(n=>[0,1,2].map(i=>R[i][0]*n[0]+R[i][1]*n[1]+R[i][2]*n[2]))}
const DODN=dodecaPlanes();
function dodecaPolys(r){const B=3*r;let F=[[[-B,-B,-B],[-B,B,-B],[B,B,-B],[B,-B,-B]],[[-B,-B,B],[B,-B,B],[B,B,B],[-B,B,B]],[[-B,-B,-B],[B,-B,-B],[B,-B,B],[-B,-B,B]],[[B,-B,-B],[B,B,-B],[B,B,B],[B,-B,B]],[[B,B,-B],[-B,B,-B],[-B,B,B],[B,B,B]],[[-B,B,-B],[-B,-B,-B],[-B,-B,B],[-B,B,B]]];
  for(const n of DODN)F=cutFaces(F,n,dot(n,[0,0,r])+r);return F}   /* centred at (0,0,r): the bottom face on the ground */
const insideDod=(p,r)=>DODN.every(n=>dot(n,sub(p,[0,0,r]))<=r-1e-6);
function cluCells(seeds,r,gap){const E=dodecaPolys(r);return seeds.map((pi,i)=>{let F=E;seeds.forEach((pj,j)=>{if(j===i||!F.length)return;const n=unit(sub(pj,pi));F=cutFaces(F,n,dot(n,mul(add(pi,pj),.5))-gap/2)});return F})}
const centroidP=F=>{const all=F.flat();return all.reduce((a,p)=>add(a,mul(p,1/all.length)),[0,0,0])};
/* the pieces a cluster is built from (user): only saved shapes, the examples and your own, each centred on its footprint
   and standing at 0, with its volume. Untick a shape in the Cluster tab to leave it out */
function cluWant(){const C=st.clu;if(C.zone&&st.zones[C.zone])return st.zones[C.zone].want;if(!C.want)C.want={core:1,quiet:18,collective:3,civic:1,fab:1,industrial:1};return C.want}
function cluPieces(){const all=[...(window.VB_EXAMPLES||[]).map(e=>({...e,ex:true})),...saved];
  return all.filter(e=>(st.clu.use||{})[e.name]!==false).map(e=>{const u=normUnit(e);delete u.pos;return{name:e.name,type:podOf(e),u,vol:withUnit({...u,pos:[0,0,0]},()=>st.C.reduce((a,c)=>a+volume(c),0))}}).sort((a,b)=>b.vol-a.vol)}
/* a piece turned by angle, placed at plan point xy, fits a region (planes n·x <= d) if some height works; returns the
   lowest such height, so pieces rest on the bottom of their region */
function fitHeight(V,planes,x,y){let lo=-1e9,hi=1e9;for(const{n,d}of planes)for(const v of V){const a=n[0]*(v[0]+x)+n[1]*(v[1]+y)+n[2]*v[2];
    if(n[2]>1e-9)hi=Math.min(hi,(d-a)/n[2]);else if(n[2]<-1e-9)lo=Math.max(lo,(d-a)/n[2]);else if(a>d+1e-9)return null;if(lo>hi+1e-9)return null}
  return lo>-1e8?lo:null}
/* the cluster: seeds spread in the dodecahedron (Even: relaxed; Random; Layered: in storey layers), each seed's region
   (closer to it than to any other seed, less half the gap) takes the biggest saved shape that fits inside it at one of
   8 turns. The dodecahedron is made as small as it can be while all the asked-for pieces fit */
/* power cells: like Voronoi cells, but each seed has a weight w, so a heavier seed gets a bigger region. Region i keeps
   2(pj-pi)·x <= |pj|²-|pi|²-wj+wi, less half the gap */
function powerPlanes(S,w,i,r,gap){const pl=DODN.map(nn=>({n:nn,d:dot(nn,[0,0,r])+r}));S.forEach((pj,j)=>{if(j===i)return;const v=sub(pj,S[i]),L=len(v);if(L<1e-9)return;
    pl.push({n:mul(v,1/L),d:(dot(pj,pj)-dot(S[i],S[i])-w[j]+w[i])/(2*L)-gap/2})});return pl}
function powerCells(S,w,r,gap){const E=dodecaPolys(r);return S.map((q,i)=>{let F=E;for(const{n,d}of powerPlanes(S,w,i,r,gap)){if(!F.length)break;F=cutFaces(F,n,d)}return F})}
/* fitted cluster (user: pods fit together with even paths): each wanted pod gets a region sized to its own volume (power
   cells solved over a few rounds), the heaviest types in the lowest regions (zone text: fabrication and industrial at
   the base), and is then fitted to its region (fitPod) */
function makeClusterFit(slots,P){const C=st.clu,n=slots.length,rnd=rngOf(C.seed*7919+n*13);
  const pick={};const chosen=slots.map(t=>{const L=P.filter(pc=>pc.type===t);pick[t]=(pick[t]||0)+1;return L[(pick[t]-1+Math.floor(rnd()*L.length))%L.length]});
  const target=chosen.map(pc=>pc.vol),tot=target.reduce((a,b)=>a+b,0),Venv=tot/.6,a0=Math.cbrt(Venv/7.663),r=a0*PHI*PHI/(2*Math.sqrt(3-PHI));
  let S=[];for(let t=0;t<20000&&S.length<n;t++){const q=[(rnd()*2-1)*r*1.3,(rnd()*2-1)*r*1.3,rnd()*2*r];if(insideDod(q,r))S.push(q)}
  /* heaviest pods to the lowest seeds */
  const bySize=chosen.map((pc,i)=>i).sort((i,j)=>target[j]-target[i]),byZ=S.map((q,i)=>i).sort((i,j)=>S[i][2]-S[j][2]),S2=[];bySize.forEach((ci,k)=>S2[ci]=S[byZ[k]]);S=S2;
  let w=S.map(()=>0);const goal=target.map(v=>v/tot*Venv);
  for(let it=0;it<14;it++){const cells=powerCells(S,w,r,0),vols=cells.map(volOf);
    w=w.map((wi,i)=>wi+.9*(Math.pow(goal[i],2/3)-Math.pow(Math.max(vols[i],1),2/3)));
    S=cells.map((F,i)=>F.length?centroidP(F):S[i])}
  C.r=r;const out=[];
  S.forEach((q,i)=>{const planes=powerPlanes(S,w,i,r,C.gap);let F=dodecaPolys(r);for(const{n:nn,d}of planes){if(!F.length)break;F=cutFaces(F,nn,d)}if(F.length<4)return;
    const pc=chosen[i],k=Math.floor(rnd()*8),a=k*Math.PI/4,ca=Math.cos(a),sa=Math.sin(a),V=pc.u.V.map(p=>[p[0]*ca-p[1]*sa,p[0]*sa+p[1]*ca,p[2]]),cc=centroidP(F),zb=Math.min(...F.flat().map(p=>p[2]));
    const u={...clone(pc.u),V,pos:[cc[0],cc[1],zb],name:pc.name,type:pc.type};u.items=(u.items||[]).map(it=>it.p?{...it,p:[it.p[0]*ca-it.p[1]*sa,it.p[0]*sa+it.p[1]*ca,it.p[2]],rot:((it.rot||0)+k*45)%360}:it);
    const fu=fitPod(u,planes,F);if(fu){fu.seed=i;out.push(fu)}});
  C.S=S;C.w=w;return out}
function zoneCluster(z,seed){const keep0=st.clu;st.clu={...clone(keep0),zone:z,want:{...st.zones[z].want},seed,units:[],route:null};
  try{makeCluster();const U=st.clu.units.map(u=>({...u,zone:z}));U.r=st.clu.r;return U}finally{st.clu=keep0}}
function makeCluster(){const C=st.clu,W2=cluWant(),P=cluPieces(),slots=Object.keys(PODS).flatMap(t=>Array(Math.max(0,W2[t]||0)).fill(t)).filter(t=>P.some(pc=>pc.type===t));
  const n=Math.max(1,slots.length),rnd=rngOf(C.seed*7919+n);C.n=slots.length;C.units=[];C.counts={};C.typeCounts={};if(!P.length||!slots.length){C.r=0;return}
  if(C.fit!==false){C.units=makeClusterFit(slots,P);for(const u of C.units){C.counts[u.name]=(C.counts[u.name]||0)+1;C.typeCounts[u.type]=(C.typeCounts[u.type]||0)+1}C.paths='route';C.links=[];C.route=cluRoute();return}
  C.links=[]
  const r1=1,seeds=[];const R2=r1*1.3;
  if(C.seeds==='layered'){const L=Math.max(1,Math.round(Math.cbrt(n)*.9)),per=Array(L).fill(0);for(let k=0;k<n;k++)per[k%L]++;
    for(let l=0;l<L;l++){const z=(l+.5)*2*r1/L;let k=0;for(let t=0;t<5000&&k<per[l];t++){const q=[(rnd()*2-1)*R2,(rnd()*2-1)*R2,z];if(insideDod(q,r1)){seeds.push(q);k++}}}}
  else for(let t=0;t<20000&&seeds.length<n;t++){const q=[(rnd()*2-1)*R2,(rnd()*2-1)*R2,rnd()*2*r1];if(insideDod(q,r1))seeds.push(q)}
  let S=seeds;if(C.seeds!=='random')for(let it=0;it<4;it++){const cells=cluCells(S,r1,0);S=cells.map((F,i)=>{if(!F.length)return S[i];const q=centroidP(F);return C.seeds==='layered'?[q[0],q[1],S[i][2]]:q})}
  const rots=[...Array(8).keys()].map(k=>{const a=k*Math.PI/4,ca=Math.cos(a),sa=Math.sin(a);return P.map(pc=>pc.u.V.map(q=>[q[0]*ca-q[1]*sa,q[0]*sa+q[1]*ca,q[2]]))});
  /* each wanted pod, biggest types first, takes the roomiest free region it fits in, with one of its type's saved shapes */
  const typeSize=t=>{const L=P.filter(pc=>pc.type===t);return L.reduce((a,pc)=>a+pc.vol,0)/L.length};
  const order=slots.map((t,i)=>i).sort((i,j)=>typeSize(slots[j])-typeSize(slots[i]));
  const pack=r=>{const Sr=S.map(q=>mul(q,r)),out=[];const base=DODN.map(nn=>({n:nn,d:dot(nn,[0,0,r])+r}));const regions=cluCells(Sr,r,C.gap),rv=regions.map(volOf),free=new Set(Sr.map((q,i)=>i));
    for(const si of order){const t=slots[si],cands=P.map((pc,pi)=>[pc,pi]).filter(([pc])=>pc.type===t);let done=false;
      for(const ri of[...free].sort((i,j)=>rv[j]-rv[i])){if(done)break;const F=regions[ri];if(!F.length)continue;
        const planes=base.slice();Sr.forEach((pj,j)=>{if(j===ri)return;const nn=unit(sub(pj,Sr[ri]));planes.push({n:nn,d:dot(nn,mul(add(Sr[ri],pj),.5))-C.gap/2})});
        const cc=centroidP(F),spots=[[cc[0],cc[1]],[Sr[ri][0],Sr[ri][1]]];
        for(const[pc,pi]of cands){if(done)break;for(let k=0;k<8&&!done;k++)for(const[x,y]of spots){const z=fitHeight(rots[k][pi],planes,x,y);if(z===null)continue;out.push({pi,k,pos:[x,y,z],planes,region:F});free.delete(ri);done=true;break}}}}
    return out};
  const tot=slots.reduce((a,t)=>a+typeSize(t),0)/n;let r0=Math.cbrt(n*tot/.3/7.663)*PHI*PHI/(2*Math.sqrt(3-PHI)),best=null;
  for(let f=.7;f<=2.6;f+=.1){const r=r0*f,o=pack(r);if(!best||o.length>best.o.length)best={r,o};if(o.length>=n){best={r,o};break}}
  C.r=best.r;for(const{pi,k,pos,planes,region}of best.o.slice(0,n)){const pc=P[pi];let u={...clone(pc.u),V:rots[k][pi].map(q=>q.map(r4)),pos:pos.map(r4),name:pc.name,type:pc.type};
    const a=k*Math.PI/4,ca=Math.cos(a),sa=Math.sin(a);u.items=(u.items||[]).map(it=>it.p?{...it,p:[r4(it.p[0]*ca-it.p[1]*sa),r4(it.p[0]*sa+it.p[1]*ca),it.p[2]],rot:((it.rot||0)+k*45)%360}:it);
    if(C.fit){const fu=fitPod(u,planes,region);if(fu)u=fu}
    C.units.push(u);C.counts[pc.name]=(C.counts[pc.name]||0)+1;C.typeCounts[pc.type]=(C.typeCounts[pc.type]||0)+1}}
/* cut convex polygons (each with its face data) to n·p <= d; the new face takes capMeta */
function cutMeta(F,M,n,d,capMeta){const out=[],om=[],cap=[],s2=p=>dot(n,p)-d,E=1e-9;
  F.forEach((P,fi)=>{const q=[];for(let k=0;k<P.length;k++){const A=P[k],B=P[(k+1)%P.length],sa=s2(A),sb=s2(B);if(sa<=E)q.push(A);if(Math.abs(sa)<=E)cap.push(A);
      if((sa<-E&&sb>E)||(sa>E&&sb<-E)){const t=sa/(sa-sb),X=add(A,mul(sub(B,A),t));q.push(X);cap.push(X)}}if(q.length>=3){out.push(q);om.push(M[fi])}});
  const u=[];for(const p of cap)if(!u.some(q=>len(sub(p,q))<1e-7))u.push(p);
  if(u.length>=3){const c=u.reduce((a,p)=>add(a,mul(p,1/u.length)),[0,0,0]),ax=sub(u[0],c),ay=cross(n,ax),ang=p=>{const v=sub(p,c);return Math.atan2(dot(v,ay),dot(v,ax))};u.sort((a,b)=>ang(a)-ang(b));out.push(u);om.push({...capMeta})}
  return{F:out,M:om}}
/* fit a placed pod to its region (user: even, parallel pathways): stretch it to fill the region in plan (a little in height,
   so storeys stay true), cut it by the region's walls, which sit half the path width from the midway plane to each
   neighbour, so neighbours face each other with parallel walls and an even path between. The new walls take the pod's
   main wall skin; it keeps a level floor (the floor rules); people and trees left outside are dropped */
/* floors at whole storeys wherever a unit has room for them (the floor and headroom rules); call inside withUnit */
function storeyFloors(nu){let n=0;st.C.forEach((c,ci)=>{const zs=[...new Set(c.F.flatMap(f=>f.v))].map(i=>st.V[i][2]),zb=Math.min(...zs),zt=Math.max(...zs);
      for(let z=zb+st.storey;z+st.minClear<=zt;z+=st.storey){if(nu.items.some(it=>it.type==='floor'&&it.c===ci&&Math.abs(it.z-z)<1))continue;const it={type:'floor',c:ci,z:r4(z),open:.3,seed:ci+3};
        const S=floorShape(it).P;if(S.length<3||area2(S)<st.minFloor||tight(it))continue;nu.items.push(it);n++}});return n}
function fitPod(u,planes,region){const o=u.pos,W=u.V.map(q=>[q[0]+o[0],q[1]+o[1],q[2]+o[2]]),RA=region.flat();
  const ext=P=>[0,1,2].map(a=>Math.max(...P.map(q=>q[a]))-Math.min(...P.map(q=>q[a])));const er=ext(RA),ep=ext(W);
  const sxy=clamp(Math.max(er[0]/ep[0],er[1]/ep[1]),.5,2.5),sz=clamp(er[2]/ep[2],.85,1.3),cx=o[0],cy=o[1],z0=Math.min(...W.map(q=>q[2]));
  const S=q=>[cx+(q[0]-cx)*sxy,cy+(q[1]-cy)*sxy,z0+(q[2]-z0)*sz];
  const skins={};for(const c of u.C)for(const f of c.F)if(f.skin)skins[f.skin]=(skins[f.skin]||0)+1;
  const main=Object.entries(skins).sort((a,b)=>b[1]-a[1])[0];const capMeta=main?{skin:main[0],...(SKINS[main[0]]&&SKINS[main[0]].zig?{a:90,r:90}:{}),...(SKINS[main[0]]&&SKINS[main[0]].bulge?{d:.3}:{})}:{skin:null};
  const cells=[];
  for(const c of u.C){let F=c.F.map(f=>f.v.map(i=>S(W[i]))),M=c.F.map(f=>{const{v,...m}=f;delete m.tw;return m});
    for(const{n,d}of planes){if(!F.length)break;const r=cutMeta(F,M,n,d,capMeta);F=r.F;M=r.M}
    if(F.length<4)continue;const zs=F.flat().map(p=>p[2]),zb=Math.min(...zs);
    const fc=floorCut(F,zb,true);if(fc.length&&fc.length!==F.length){const r=cutMeta(F,M,[0,0,-1],-Math.min(...fc.flat().map(p=>p[2])),{skin:null});F=r.F;M=r.M}
    cells.push({F,M})}
  if(!cells.length)return null;
  const Vv=[],id=p=>{let i=Vv.findIndex(q=>len(sub(p,q))<1e-6);if(i<0){Vv.push(p);i=Vv.length-1}return i};
  const C=cells.map(({F,M})=>({F:F.map((P,k)=>{const v=[];for(const p of P){const i=id(p);if(v[v.length-1]!==i)v.push(i)}if(v.length>1&&v[0]===v[v.length-1])v.pop();return{...M[k],v}}).filter(f=>f.v.length>=3)}));
  const nu={V:Vv.map(p=>p.map(r4)),C,items:[],type:u.type,name:u.name};withUnit(nu,()=>st.C.forEach(c=>orient(c)));
  const inside=p=>planes.every(({n,d})=>dot(n,p)<=d+1e-6);
  nu.items=(u.items||[]).map(it=>{if(it.p){const q=S([it.p[0]+o[0],it.p[1]+o[1],it.p[2]+o[2]]);return{...it,p:[q[0],q[1],it.p[2]+o[2]]}}if(it.type==='floor'||it.type==='grass')return{...it,z:it.z+o[2]};return it})
    .filter(it=>!it.p||inside([it.p[0],it.p[1],it.p[2]+.5]));
  /* a loft that lost its headroom in the fitting goes, with what stood on it */
  withUnit({...nu,pos:[0,0,0]},()=>{const bad=nu.items.filter(it=>it.type==='floor'&&(!st.C[it.c]||floorShape(it).P.length<3||tight(it))).map(it=>[it.c,it.z]);
    nu.items=nu.items.filter(it=>!(it.type==='floor'||it.type==='grass')||!bad.some(([c,z])=>c===it.c&&Math.abs(z-it.z)<.01)).filter(it=>!it.p||!bad.some(([c,z])=>Math.abs(it.p[2]-z)<.05));
    storeyFloors(nu)});
  const out=normUnit(nu);out.name=u.name;return out}
/* ---- one continuous path through the voids (user): it starts on the ground outside the cluster and visits every pod,
   by height and round the cluster at each level, so it spirals up. At each pod it passes the edge of that pod's lowest
   floor nearest the path so far (where a door would be). A smooth curve runs through those points and is pushed out of
   any pod it would cross (0.5 m clear), then smoothed again, over a few rounds */
function cluRoute(U0,ms){const C=st.clu,U=U0||C.units;if(!U||!U.length)return null;const clr=.5;
  const H=U.map(u=>unitHull(u)),cen=U.map(u=>{const o=P3(u);const P=u.V;return[P.reduce((a,q)=>a+q[0],0)/P.length+o[0],P.reduce((a,q)=>a+q[1],0)/P.length+o[1]]});
  const cc=cen.reduce((a,q)=>[a[0]+q[0]/cen.length,a[1]+q[1]/cen.length],[0,0]);
  const low=U.map(u=>withUnit(u,()=>{const zb=Math.min(...st.V.map(q=>q[2]));const P=levelPts(st.C[0].F.map(f=>f.v.map(i=>st.V[i])),zb+.05);return{z:zb,P}}));
  const band=Math.max(2.5,st.storey||2.5),ang=i=>Math.atan2(cen[i][1]-cc[1],cen[i][0]-cc[0]);
  const bands={};U.forEach((u,i)=>{const b=Math.floor(low[i].z/band);(bands[b]=bands[b]||[]).push(i)});const order=[];let at=null;
  for(const b of Object.keys(bands).map(Number).sort((x,y)=>x-y)){const L=bands[b].slice();if(at===null)L.sort((i,j)=>ang(i)-ang(j));
    while(L.length){let k=0;if(at!==null){let bd=1e9;L.forEach((i,m)=>{const d=Math.hypot(cen[i][0]-cen[at][0],cen[i][1]-cen[at][1]);if(d<bd){bd=d;k=m}})}at=L.splice(k,1)[0];order.push(at)}}
  const edgeNear=(P,t)=>{let best=null,bd=1e9;P.forEach((a,k)=>{const b=P[(k+1)%P.length],dx=b[0]-a[0],dy=b[1]-a[1],L2=dx*dx+dy*dy,u=L2?clamp(((t[0]-a[0])*dx+(t[1]-a[1])*dy)/L2,0,1):0,q=[a[0]+u*dx,a[1]+u*dy],d=Math.hypot(q[0]-t[0],q[1]-t[1]);if(d<bd){bd=d;best=q}});return best};
  const f0=order[0],out0=unit([cen[f0][0]-cc[0],cen[f0][1]-cc[1],0]),start0=edgeNear(low[f0].P.length?low[f0].P:[cen[f0]],[cen[f0][0]+out0[0]*60,cen[f0][1]+out0[1]*60]);
  const z0=Math.min(...low.map(l=>l.z)),way=[[start0[0]+out0[0]*6,start0[1]+out0[1]*6,z0<.3?0:z0]],owner=[-1];let prev=way[0];
  for(const i of order){if(low[i].P.length<3)continue;const q=edgeNear(low[i].P,prev);const pt=[q[0],q[1],low[i].z+.05];way.push(pt);owner.push(i);prev=pt}
  /* a smooth curve through the waypoints (Catmull-Rom), about one point every 0.6 m */
  const pts=[],own=[],leg=[];const W2=[way[0],...way,way[way.length-1]];
  for(let k=1;k<W2.length-2;k++){const p0=W2[k-1],p1=W2[k],p2=W2[k+1],p3=W2[k+2],n=Math.max(2,Math.ceil(len(sub(p2,p1))/.6));
    for(let t=0;t<n;t++){const u=t/n,u2=u*u,u3=u2*u;pts.push([0,1,2].map(a=>.5*(2*p1[a]+(-p0[a]+p2[a])*u+(2*p0[a]-5*p1[a]+4*p2[a]-p3[a])*u2+(-p0[a]+3*p1[a]-3*p2[a]+p3[a])*u3)));own.push(t===0?owner[k-1]:null);leg.push(k-1)}}
  pts.push(way[way.length-1]);own.push(owner[owner.length-1]);leg.push(way.length-2);
  const fixed=own.map(o=>o!==null);
  for(let it=0;it<30;it++){
    for(let k=0;k<pts.length;k++){if(fixed[k])continue;let p=pts[k];
      for(let m=0;m<U.length;m++){const h=H[m];if(p[0]<h.lo[0]-clr||p[0]>h.hi[0]+clr||p[1]<h.lo[1]-clr||p[1]>h.hi[1]+clr||p[2]<h.lo[2]-clr-1||p[2]>h.hi[2]+clr)continue;
        let mx=-1e9,mf=null;for(const f of h.faces){const v=dot(f.n,p)-f.d;if(v>mx){mx=v;mf=f}}if(mx<clr)p=add(p,mul(mf.n,clr-mx+.01))}
      p[2]=Math.max(0,p[2]);pts[k]=p}
    for(let k=1;k<pts.length-1;k++){if(fixed[k])continue;pts[k]=pts[k].map((v,a)=>.5*v+.25*(pts[k-1][a]+pts[k+1][a]))}}
  /* walkable (user): within each leg (pod to pod) the climb is spread evenly along its length, so the leg has one grade.
     A leg steeper than the max slope is not built: the path stops at that pod and starts again from the next one, so
     it is really several pieces that read as one route */
  const nL=way.length-1,first=[],last=[];leg.forEach((l,k)=>{if(first[l]===undefined)first[l]=k;last[l]=k});
  const grade=[];for(let l=0;l<nL;l++){const i0=first[l],i1=Math.min(pts.length-1,last[l]+1);if(i0===undefined){grade[l]=Infinity;continue}let h=0;const sl=[0];
    for(let k=i0+1;k<=i1;k++){h+=Math.hypot(pts[k][0]-pts[k-1][0],pts[k][1]-pts[k-1][1]);sl.push(h)}const z0=way[l][2],z1=way[l+1][2];
    for(let k=i0+1;k<i1;k++)pts[k][2]=z0+(z1-z0)*sl[k-i0]/Math.max(h,1e-6);grade[l]=Math.abs(z1-z0)/Math.max(h,1e-6)}
  const maxG=(ms||C.maxSlope||12)/100,ok=grade.map(g2=>g2<=maxG+1e-9),pieces=[];let cur=null;
  for(let l=0;l<nL;l++){if(!ok[l]){cur=null;continue}const i0=first[l],i1=Math.min(pts.length-1,last[l]+1),seg=pts.slice(i0,i1+1);if(!cur){cur=seg;pieces.push(cur)}else cur.push(...seg.slice(1))}
  const touched=new Set();for(let l=0;l<nL;l++)if(ok[l]){if(owner[l]>=0)touched.add(owner[l]);touched.add(owner[l+1])}
  let Lt=0,rise=0,maxS=0;for(const P of pieces)for(let k=1;k<P.length;k++){const h=Math.hypot(P[k][0]-P[k-1][0],P[k][1]-P[k-1][1]),dz=P[k][2]-P[k-1][2];Lt+=Math.hypot(h,dz);rise+=Math.abs(dz);if(h>.05)maxS=Math.max(maxS,Math.abs(dz)/h)}
  return{pieces,pts:pieces.flat(),touched:touched.size,legs:nL,dropped:ok.filter(x=>!x).length,len:Lt,rise,maxS,avgS:rise/Math.max(1,Lt)}}
const routeMats={deck:new THREE.MeshStandardMaterial({color:0xD8D4CA,roughness:.6,metalness:0,side:THREE.DoubleSide}),rail:new THREE.MeshStandardMaterial({color:0xA9D8FF,transparent:true,opacity:.3,roughness:.05,side:THREE.DoubleSide,depthWrite:false}),top:new THREE.LineBasicMaterial({color:0xB7BDC4})};
for(const m of Object.values(routeMats))m.shared=true;
function drawRoute(target,R=st.clu.route,w=st.clu.bridgeW){if(!R)return;for(const P of R.pieces||[R.pts])if(P.length>1)drawRibbon(target,P,w)}
function drawRibbon(target,P,w){const W=(w||1.5)/2,deck=[],rails=[],top=[],idx=[],ridx=[];let pL=null,pR=null;
  for(let k=0;k<P.length;k++){const a=P[Math.max(0,k-1)],b=P[Math.min(P.length-1,k+1)],t=unit([b[0]-a[0],b[1]-a[1],0]),sd=[-t[1],t[0],0],p=P[k];
    const L=add(p,mul(sd,W)),R2=sub(p,mul(sd,W));deck.push(T(L),T(R2));rails.push(T(L),T(add(L,[0,0,1])),T(R2),T(add(R2,[0,0,1])));
    if(k){const i=2*k;idx.push(i-2,i-1,i,i-1,i+1,i);const r=4*k;ridx.push(r-4,r,r-3,r-3,r,r+1,r-2,r+2,r-1,r-1,r+2,r+3);top.push(T(add(pL,[0,0,1])),T(add(L,[0,0,1])),T(add(pR,[0,0,1])),T(add(R2,[0,0,1])))}pL=L;pR=R2}
  const dg=new THREE.BufferGeometry().setFromPoints(deck);dg.setIndex(idx);dg.computeVertexNormals();target.add(new THREE.Mesh(dg,routeMats.deck));
  const rg=new THREE.BufferGeometry().setFromPoints(rails);rg.setIndex(ridx);rg.computeVertexNormals();target.add(new THREE.Mesh(rg,routeMats.rail));
  target.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(top),routeMats.top))}
const cluMats={env:new THREE.LineBasicMaterial({color:0x77767A,transparent:true,opacity:.45})};for(const m of Object.values(cluMats))m.shared=true;
/* the cluster drawn like the network: steel in instanced meshes, skins, floors and people, each following the layer boxes */
/* the cluster's surfaces for the sound simulation (cluster-sound.js): each unit's skins by skin key (each shared face once)
   and its floor slabs; frame units, like the drawing. Faces without a skin are left out: open frames let sound through */
function acousticParts(){const out=[];
  st.clu.units.forEach((u,ui)=>withUnit(u,()=>{wallCache=new Map();const seen=new Set();   /* one part per skinned face, so sound on the skins can be shown face by face */
    st.C.forEach((c,ci)=>c.F.forEach((f,fi)=>{if(!f.skin||!SKINS[f.skin]||f.tw)return;const k=sig(f.v);if(seen.has(k))return;seen.add(k);out.push({skin:f.skin,unit:ui,geo:skinGeo([[ci,fi]],1)})}));
    for(const it of st.items){if(it.type!=='floor')continue;const r=floorRing(it,it.z);if(!r)continue;const pos=[];
      r.R.forEach((p,k)=>{const q=r.R[(k+1)%r.R.length];pos.push(T([r.c[0],r.c[1],it.z]),T([p[0],p[1],it.z]),T([q[0],q[1],it.z]))});out.push({skin:'floor',unit:ui,floor:true,geo:new THREE.BufferGeometry().setFromPoints(pos)})}}));
  wallCache=new Map();return out}
/* for the sound visuals: every home (cell) of every pod with its middle (m) and a listening radius; each pod's faces as one
   shell (frame units) to tint; each pod's plan points (m) for its footprint */
function cluHomes(){const out=[];st.clu.units.forEach((u,ui)=>withUnit(u,()=>st.C.forEach((c,ci)=>{const vs=[...new Set(c.F.flatMap(f=>f.v))].map(i=>st.V[i]);if(!vs.length)return;
  const m=[0,1,2].map(a=>vs.reduce((s2,v)=>s2+v[a],0)/vs.length),r=Math.max(.6,Math.min(1.6,Math.min(...vs.map(v=>Math.hypot(v[0]-m[0],v[1]-m[1],v[2]-m[2])))*.6));out.push({unit:ui,cell:ci,p:m,r})})));return out}
function cluShells(){return st.clu.units.map((u,ui)=>withUnit(u,()=>{const all=[];st.C.forEach((c,ci)=>c.F.forEach((f,fi)=>all.push([ci,fi])));return{unit:ui,geo:fan(all)}}))}
function cluFootprints(){return st.clu.units.map(u=>withUnit(u,()=>st.V.map(v=>[v[0],v[1]])))}
function drawCluster(){const C=st.clu;if(!C.units.length)return;const poleM=[],nodeM=[],typed={},o3=new THREE.Object3D(),up=new THREE.Vector3(0,1,0);
  for(const u of C.units)withUnit(u,()=>{if(st.show.poles)for(const e of edges()){const a=T(st.V[e.a]),b=T(st.V[e.b]),d=b.clone().sub(a);o3.position.copy(a).add(b).multiplyScalar(.5);o3.quaternion.setFromUnitVectors(up,d.clone().normalize());o3.scale.set(1,d.length(),1);o3.updateMatrix();poleM.push(o3.matrix.clone())}
    const jl=u.type&&PODS[u.type]?(typed[u.type]=typed[u.type]||[]):nodeM;if(st.show.joints)for(const p of st.V){o3.position.copy(T(p));o3.quaternion.identity();o3.scale.set(1,1,1);o3.updateMatrix();jl.push(o3.matrix.clone())}
    const by={},seen=new Set();st.C.forEach((c,ci)=>c.F.forEach((f,fi)=>{if(!f.skin||!SKINS[f.skin]||f.tw)return;const k=sig(f.v);if(seen.has(k))return;seen.add(k);(by[SKINS[f.skin].kind]=by[SKINS[f.skin].kind]||[]).push([ci,fi])}));
    const REP={plastic:1,glass:1,green:leaves.userData.rep,cloth:glass.userData.rep};if(st.show.skins)for(const[k,list]of Object.entries(by))g.add(new THREE.Mesh(skinGeo(list,REP[k]),skinMat[k]));
    drawItems(g);tintUnit(u.type,g)});
  for(const[geo,list,mat]of[[poleGeo,poleM,steel],[nodeGeo,nodeM,steel],...Object.entries(typed).map(([t,l])=>[nodeGeo,l,podJoint(t)])]){if(!list.length)continue;const im=new THREE.InstancedMesh(geo,mat,list.length);list.forEach((m,k)=>im.setMatrixAt(k,m));im.instanceMatrix.needsUpdate=true;g.add(im)}
  itemMeshes=[];if(st.show.paths!==false)drawRoute(g)
  const L=[];for(const P of dodecaPolys(C.r))P.forEach((a,k)=>L.push(T(a),T(P[(k+1)%P.length])));g.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(L),cluMats.env));
  if(SND)SND.onDraw(g)}
function renderClu(){const box=$('vb-clu');if(!box)return;if(st.mode!=='cluster'){box.innerHTML='';return}const C=st.clu,U=C.units,r=C.r||0,all=[...(window.VB_EXAMPLES||[]),...saved];
  const vol=U.reduce((a,u)=>a+withUnit(u,()=>st.C.reduce((s2,c)=>s2+volume(c),0)),0),env=r?7.663*Math.pow(r/(PHI*PHI/(2*Math.sqrt(3-PHI))),3):0;
  const W2=cluWant(),tc=C.typeCounts||{};
  box.innerHTML=`<h3>Cluster</h3><div class="vb-seg" id="vb-czone">${[['','Free'],...Object.entries(st.zones).map(([k,z])=>[k,z.label])].map(([k,l])=>`<button data-v="${k}" aria-pressed="${(C.zone||'')===k}" data-tt="${l}|${k?`The ${l.toLowerCase()} recipe: the counts below are this zone's, the same ones the Network uses to generate ${l.toLowerCase()} clusters.`:'Your own counts, not tied to a zone.'}">${l}</button>`).join('')}</div>
    ${C.zone&&st.zones[C.zone]?`<p class="vb-hint" style="margin:2px 0 4px">Editing the ${st.zones[C.zone].label} recipe (used by Network → Generate → Clusters). <a href="#" id="vb-zdraft" style="color:inherit">Reset to the draft</a></p>`:''}<div class="vb-types">${Object.entries(PODS).map(([t,v])=>`<div class="vb-n" style="margin:2px 0">${podDot(t)}<span style="flex:1">${v.label}</span><button data-w="${t}" data-d="-1" aria-label="Fewer ${v.label}">−</button><b>${W2[t]||0}</b><button data-w="${t}" data-d="1" aria-label="More ${v.label}">+</button><small style="width:44px;text-align:right;color:${(tc[t]||0)<(W2[t]||0)?'#FF5A5A':'#77767A'}">${tc[t]||0} in</small></div>`).join('')}</div>
    <div class="vb-seg" id="vb-cs">${[['even','Even','Seeds relaxed, so pieces spread evenly.'],['random','Random','Seeds anywhere: tight spots and open ones.'],['layered','Layered','Seeds in storey layers, so pieces stack in levels.']].map(([v,l,t])=>`<button data-v="${v}" aria-pressed="${v===C.seeds}" data-tt="${l} seeds|${t}">${l}</button>`).join('')}</div>
    ${slider('vb-cg','Void width',0,4,.25,C.gap,' m')}
    <h3>Paths</h3>${C.fit===false?'<p class="vb-hint">Paths need Fit on.</p>':`${slider('vb-cms','Max slope',5,25,1,C.maxSlope||12,'%')}
    <label class="vb-chk"><input type="checkbox" id="vb-cpeople" ${st.show.people?'checked':''}> People</label>
    ${slider('vb-cbw','Path width',1,4,.25,C.bridgeW||1.5,' m')}
    ${(()=>{if(U.length&&C.route!==null&&!(C.route&&C.route.pieces))C.route=cluRoute();const R=C.route;return R&&R.pieces?`<p class="vb-kv"><span>Path</span> ${R.len.toFixed(0)} m in ${R.pieces.length} piece${R.pieces.length===1?'':'s'}, up to ${(R.pts.length?Math.max(...R.pts.map(p=>p[2])):0).toFixed(1)} m high<br><span>Slope</span> average ${(R.avgS*100).toFixed(0)}%, steepest ${(R.maxS*100).toFixed(0)}% (max ${C.maxSlope||12}%)<br><span>Pods</span> reaches ${R.touched} of ${U.length} · ${R.dropped} of ${R.legs} stretches too steep, left out`:''})()}`}
    <label class="vb-chk"><input type="checkbox" id="vb-cfit" ${C.fit!==false?'checked':''}> Fit pods to each other: even, parallel paths</label>
    <div class="vb-seg"><button id="vb-cnew" style="background:#F2F1EC;color:#000;border-color:#F2F1EC;font-weight:700">New cluster</button></div>
    <h3>Saved clusters</h3><div class="vb-n" style="gap:4px"><input id="vb-cname" type="text" placeholder="Cluster ${savedClu.length+1}" style="flex:1;min-width:0;background:transparent;border:1px solid #3a3a3f;color:inherit;padding:4px 6px;font:inherit"><button id="vb-csave">Save</button></div>
    ${savedClu.length?`<ul class="vb-list">${savedClu.map((c,i)=>`<li><span style="flex:1">${esc(c.name)} <span style="color:#77767A">· ${c.clu.zone&&st.zones[c.clu.zone]?st.zones[c.clu.zone].label+' · ':''}${(c.clu.units||[]).length} pods</span></span><button data-cl="${i}">Load</button><button data-cdel="${i}" aria-label="Delete ${esc(c.name)}">×</button></li>`).join('')}</ul>`:''}
    <p class="vb-hint">${whereSaved()}</p>
    <div class="vb-stats"><div><b>${U.length}/${C.n}</b><span>Pods</span></div><div><b>${Math.round(vol).toLocaleString()}</b><span>m³</span></div><div><b>${(2*r).toFixed(1)}</b><span>m high</span></div><div><b>${env?Math.round(vol/env*100):0}%</b><span>filled</span></div></div>
    ${U.length<C.n?`<p class="vb-hint warn">Only ${U.length} of ${C.n} pods fit. Tick more shapes, save smaller ones, or lower the gap.</p>`:''}${Object.keys(PODS).filter(t=>(W2[t]||0)>0&&!cluPieces().some(pc=>pc.type===t)).map(t=>`<p class="vb-hint warn">No ${PODS[t].label} shapes are ticked, so none are in.</p>`).join('')}
    <h3>Pieces: saved shapes</h3><div class="vb-gr">${all.map((e,i)=>{const ex=i<(window.VB_EXAMPLES||[]).length,k=libKey(e,ex),u=thumbs.get(k),t=podOf(e),on=(C.use||{})[e.name]!==false,used=(C.counts||{})[e.name]||0;if(!u&&!thumbQ.some(j=>j.key===k))thumbQ.push({key:k,shape:e});
      return`<div class="vb-card vb-pc${on?'':' off'}" data-use="${esc(e.name)}" role="checkbox" aria-checked="${on}" tabindex="0" data-tt="${esc(e.name)} · ${PODS[t].label}|${on?'Used in the cluster: click to leave it out.':'Left out: click to use it.'}" style="--c:${PODS[t].col}">
        <img data-k="${esc(k)}" alt="${esc(e.name)}" ${u?`src="${u}"`:''}><span class="tick">${on?'✓':''}</span><span class="cnt" style="color:${used?'#6CFFAE':'#77767A'}">${used?'× '+used:'–'}</span><div class="cap">${podDot(t)}<span>${esc(e.name)}</span></div></div>`}).join('')}</div>
    ${SND?SND.panel():''}
    <p class="vb-hint">A cluster only uses saved shapes. Save your own in Unit → Saved shapes and they appear here. Add the cluster to the plot from Network → Add → "The cluster".</p>`;
  const again=()=>{makeCluster();draw();text();save();autoCentre()};
  box.querySelectorAll('[data-w]').forEach(bt=>bt.onclick=()=>{const t=bt.dataset.w,W3=cluWant(),tot=Object.values(W3).reduce((a,b)=>a+b,0)+(+bt.dataset.d);if(tot>60&&+bt.dataset.d>0)return;W3[t]=clamp((W3[t]||0)+(+bt.dataset.d),0,40);again()});
  $('vb-cg').oninput=()=>{C.gap=+$('vb-cg').value;$('vb-cg-v').textContent=C.gap+' m'};$('vb-cg').onchange=again;
  $('vb-cs').querySelectorAll('button').forEach(b=>b.onclick=()=>{C.seeds=b.dataset.v;again()});
  const quiet=()=>{makeCluster();draw();text();save()};   /* ticking pieces (user): the camera stays where it is */
  box.querySelectorAll('[data-use]').forEach(el=>{const tg=()=>{C.use=C.use||{};C.use[el.dataset.use]=(C.use[el.dataset.use]===false);quiet()};el.onclick=tg;el.onkeydown=e=>{if(e.key===' '||e.key==='Enter'){e.preventDefault();tg()}}});
  setTimeout(pumpThumbs,30);
  if($('vb-cms')){$('vb-cms').oninput=()=>{C.maxSlope=+$('vb-cms').value;$('vb-cms-v').textContent=C.maxSlope+'%'};$('vb-cms').onchange=()=>{C.route=cluRoute();draw();renderClu();save()};
    $('vb-cbw').oninput=()=>{C.bridgeW=+$('vb-cbw').value;$('vb-cbw-v').textContent=C.bridgeW+' m'};$('vb-cbw').onchange=()=>{draw();save()};
    $('vb-cpeople').onchange=()=>{st.show.people=$('vb-cpeople').checked;const lb=document.querySelector('[data-l=people]');if(lb)lb.checked=st.show.people;draw();save()}}
  $('vb-cfit').onchange=()=>{C.fit=$('vb-cfit').checked;again()};
  $('vb-cnew').onclick=()=>{C.seed++;again()};
  $('vb-czone').querySelectorAll('button').forEach(b=>b.onclick=()=>{C.zone=b.dataset.v||'';again()});
  if($('vb-zdraft'))$('vb-zdraft').onclick=e=>{e.preventDefault();st.zones[C.zone].want={...ZONES[C.zone].want};again()};
  $('vb-csave').onclick=()=>{if(!U.length)return;const name=$('vb-cname').value.trim()||'Cluster '+(savedClu.length+1);savedClu.push({name,time:new Date().toISOString(),clu:clone(C),sound:SND?SND.record():null});   /* with its sound settings and method, if sound is on */storeClu();renderClu()};
  box.querySelectorAll('[data-cl]').forEach(b=>b.onclick=()=>{const c=savedClu[+b.dataset.cl];if(!c)return;st.clu=clone(c.clu);if(st.clu.route&&!st.clu.route.pieces)delete st.clu.route;draw();text();renderClu();save();autoCentre()});
  box.querySelectorAll('[data-cdel]').forEach(b=>b.onclick=()=>{savedClu.splice(+b.dataset.cdel,1);storeClu();renderClu()});
  if(SND)SND.wire()}
/* the cluster on the plot: centred on p, every cell inside the curb, clear of the site and the network */
/* the cluster the network places: the one in the Cluster tab, or a saved one (Add list 'clu:i') */
const cluSrc=()=>cluSrc()||/^clu:/.test(st.netSrc||'');
const srcUnits=()=>{const m=/^clu:(\d+)$/.exec(st.netSrc||'');if(m){const c=savedClu[+m[1]];return c?c.clu.units||[]:[]}return st.clu.units};
/* a true 3D test for clusters (their pods meet on slanted faces, where the footprint-and-height test sees a clash that
   isn't there): two pods are clear when some face direction of either separates them by the gap. Existing buildings
   still use the plot's obstacle grid */
const geo3=new WeakMap();
function unitGeo(u){let g2=geo3.get(u);if(g2)return g2;const o=P3(u),P=u.V.map(q=>[q[0]+o[0],q[1]+o[1],q[2]+o[2]]),N=[];
  for(const c of u.C)for(const f of c.F){const a=P[f.v[0]],b=P[f.v[1]],d=P[f.v[2]];if(!a||!b||!d)continue;const n=cross(sub(b,a),sub(d,a)),L=len(n);if(L>1e-9)N.push(mul(n,1/L))}
  g2={P,N,lo:[0,1,2].map(k=>Math.min(...P.map(q=>q[k]))),hi:[0,1,2].map(k=>Math.max(...P.map(q=>q[k])))};geo3.set(u,g2);return g2}
function apart3(A,B,g){if([0,1,2].some(k=>A.lo[k]>B.hi[k]+g||B.lo[k]>A.hi[k]+g))return true;
  for(const n of A.N.concat(B.N)){let a1=-1e9,a0=1e9,b1=-1e9,b0=1e9;for(const q of A.P){const v=dot(n,q);if(v>a1)a1=v;if(v<a0)a0=v}for(const q of B.P){const v=dot(n,q);if(v>b1)b1=v;if(v<b0)b0=v}if(b0-a1>=g||a0-b1>=g)return true}
  return false}
const clash3=u=>{if(obClash(withUnit(u,()=>st.V.map(q=>q.slice()))))return true;const A=unitGeo(u),g=Math.max(.01,st.gap-.05);return st.net.some(o=>!apart3(A,unitGeo(o),g))};
function clusterAt(p,z=0,units=srcUnits(),stacked=false){const U=units.map(u=>({...clone(u),pos:[u.pos[0]+p[0],u.pos[1]+p[1],u.pos[2]+z]}));
  const low=U.filter(u=>baseOf(u)<z+.05),sup=z>.05&&low.length?low.reduce((a,u)=>a+roofSupport(levelPts(u.C[0].F.map(f=>f.v.map(i=>[u.V[i][0]+u.pos[0],u.V[i][1]+u.pos[1],u.V[i][2]+u.pos[2]])),z+.02),z),0)/low.length:1;
  const bad=U.some(u=>!unitOk(u))?'The cluster would go past the curb line.':!stacked&&sup<.6?'The cluster would not stand mostly on this roof.':U.some(u=>clash3(u))?`The cluster would come within the gap of a unit or an existing building.`:'';
  const V=[],C=[];for(const u of U){const o=V.length;withUnit(u,()=>{V.push(...st.V.map(q=>q.slice()));for(const c of st.C)C.push({F:c.F.map(f=>({v:f.v.map(i=>i+o),skin:null}))})})}
  return{U,bad,merged:{V,C,items:[],pos:[0,0,0]}}}
function addCluster(p,z=0){const SU=srcUnits();if(!SU.length)return'Make a cluster first, in the Cluster tab.';if(st.net.length+SU.length>MAXU)return`That would pass ${MAXU} units.`;
  const r=clusterAt(p,z);gPrev=null;if(r.bad)return r.bad;keep();for(const u of r.U){delete u.name;st.net.push(u)}flyTo(r.merged);return null}

/* ---------------------------------------------------------------- page */
if(!st.V.length||!st.C.length)newCell();
/* sound in the cluster (cluster-sound.js) */
SND=window.ClusterSound?ClusterSound.attach({st,THREE,K,view,canvas,SKINS,FX,acousticParts,cluHomes,cluShells,cluFootprints,save,redraw:()=>draw()}):null;
PAGES.shape={view,drag,
  /* read-only peek for scripted checks: the state, and metres → frame units */
  api:{state:()=>st,K:()=>K,sound:()=>SND&&SND.results(),soundPods:()=>SND&&SND.pods(),soundEchoes:()=>SND&&SND.echoes()},
  show(){shown=true;draw();text();setView(st.vmode);applyStyle();if(!st.tutDone&&tutI<0)tut(0)},
  hide(){shown=false;if(SND)SND.stop();tutBox.hidden=true;tutI=-1;ctxGroup.visible=false;selJ=null;ptt.hidden=true;tip.hidden=true;hudB.textContent='';renderer.clippingPlanes=[];view.scene.background=null;document.body.classList.remove('vb-white');dimSvg.innerHTML='';if(dragging){dragging=null;view.controls.enabled=true}},
  trackers(){return[]},
  tick(t){stepFly();fitOrtho();if(st.mode==='unit')drawDims();else dimSvg.innerHTML='';if(SND&&st.mode==='cluster')SND.tick(t)}};
resize();
})();
