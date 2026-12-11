"use strict";
/* Builder > Pod builder (first draft): a cluster of pods, each a Voronoi cell rounded toward an ovoid, about 7 x 7 m and
   5 m tall. Every pod wall gets a façade from the surface tests (smooth or zigzag, plastic or foam) and doors open routes
   between pods. Sound sources and listeners go on the ground; the page finds the open route from each source to each
   listener and estimates how much the walls along it change each sound group, from the Phase 1 far-receiver results.
   Scale: the test box is 1:17, so the far receiver (41.5 cm) sits about 7 m from the speaker: one pod length.
   Face numbers: Phase 1 analysis of tests #20-#82 (10-11 Dec 2026), far receiver vs the bare corridor, clean runs only.
   Anything marked * is a modelling assumption, not a test result. Layouts are kept in this browser. */
(()=>{
const view=makeView([4.6,4.4,5.6],[0,0,0]);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const H=5,VOL=245,SPACE=7.52,DOOR_W=2.4,DOOR_H=3,LINE=2.55,POD_LEN=7.05,RES=0.35;   /* hex spacing 7.52 m gives about 49 m² a pod; build() then scales it so a pod holds VOL m³ (7 x 7 x 5 m) */
let SC=1;

/* ---------------------------------------------------------------- façade results (far receiver vs bare, dB) */
const FX={
  'straight-plastic':{label:'Straight · plastic',high:2.30,mid:1.89,low:2.41,runs:1},
  'straight-foam':{label:'Straight · foam',high:1.64,mid:2.26,low:2.29,runs:3},
  'zigzag-plastic':{label:'Zigzag · plastic',high:-0.38,mid:2.05,low:2.50,runs:3},
  'zigzag-foam':{label:'Zigzag · foam',high:-1.91,mid:2.18,low:2.30,runs:3},
  'convex-plastic':{label:'Convex · plastic',high:0.51,mid:2.65,low:2.84,runs:2},
  'convex-foam':{label:'Convex · foam',high:0.46,mid:2.00,low:2.57,runs:3},
  'concave-foam':{label:'Concave · foam',high:1.52,mid:1.84,low:1.97,runs:3},
  'concave-plastic':{label:'Concave · plastic',none:true,runs:0}};
const SKINS={
  'smooth-plastic':{label:'Smooth · plastic',short:'Smooth plastic'},
  'smooth-foam':{label:'Smooth · foam',short:'Smooth foam'},
  'zigzag-plastic':{label:'Zigzag · plastic',short:'Zigzag plastic'},
  'zigzag-foam':{label:'Zigzag · foam',short:'Zigzag foam'}};
const GROUPS={high:{label:'High',col:'#7FD3FF'},mid:{label:'Mid',col:'#FFD45E'},low:{label:'Low',col:'#FF4F8B'}};
const KINDS={
  birds:{label:'Birds & water',group:'high',want:true},
  voices:{label:'Voices',group:'mid',want:false},
  machines:{label:'Machines & traffic',group:'low',want:false}};
/* which face a listener on the route sees: inside a rounded pod the wall is concave, outside it is convex */
const faceKey=(skin,inside)=>{const[shape,mat]=skin.split('-');if(shape==='zigzag')return'zigzag-'+mat;if(st.round<.25)return'straight-'+mat;return(inside?'concave-':'convex-')+mat};

/* ---------------------------------------------------------------- state */
const KEY='sound-syntax-pods-v1',SKEY='sound-syntax-pods-saved-v1';
const DEF={n:9,layout:'cluster',seed:1,round:.75,gap:1.5,stretch:1.15,angle:0,irr:.35,skins:{},doors:{},src:null,lis:null,tool:'paint',brush:'zigzag-foam',color:'material',group:'high'};
const st=Object.assign({},DEF);
try{const s=JSON.parse(localStorage.getItem(KEY)||'null');if(s)Object.assign(st,s)}catch(e){}
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(st))}catch(e){}};
let saved=[];try{saved=JSON.parse(localStorage.getItem(SKEY)||'[]')||[]}catch(e){saved=[]}
const storeSaved=()=>{try{localStorage.setItem(SKEY,JSON.stringify(saved))}catch(e){}};
const rngOf=s=>()=>{s|=0;s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};

/* ---------------------------------------------------------------- geometry: seeds, cells, rounding */
function seeds(){const rnd=rngOf(st.seed*7919+st.n),L=[];
  for(let a=-7;a<=7;a++)for(let b=-7;b<=7;b++){const x=SPACE*SC*(a+b/2),y=SPACE*SC*b*Math.sqrt(3)/2,r=Math.hypot(x,y);
    const k=st.layout==='line'?Math.abs(y)*3+Math.abs(x):st.layout==='ring'?(r<SPACE*SC*.9?1e9:r):r;L.push({x,y,k:k+rnd()*.01})}
  L.sort((p,q)=>p.k-q.k);
  const ca=Math.cos(st.angle*Math.PI/180),sa=Math.sin(st.angle*Math.PI/180),sx=Math.sqrt(st.stretch),sy=1/sx;
  const P=L.slice(0,st.n).map(p=>[p.x+(rnd()-.5)*SPACE*SC*.5*st.irr,p.y+(rnd()-.5)*SPACE*SC*.5*st.irr]);
  const cx=P.reduce((s,p)=>s+p[0],0)/P.length,cy=P.reduce((s,p)=>s+p[1],0)/P.length;
  return P.map(([x,y])=>{x=(x-cx)*sx;y=(y-cy)*sy;return[x*ca-y*sa,x*sa+y*ca]})}
const sx_=()=>Math.sqrt(st.stretch);
/* clip polygon (with a tag on each edge) to n·p <= d; the new edge carries tag t */
function clipTag(V,n,d,t){const out=[],s=p=>n[0]*p[0]+n[1]*p[1]-d;
  for(let k=0;k<V.length;k++){const A=V[k],B=V[(k+1)%V.length],sa=s(A.p),sb=s(B.p);
    if(sa<=0)out.push({p:A.p,t:A.t});
    if((sa<=0)!==(sb<=0)){const u=sa/(sa-sb),X=[A.p[0]+(B.p[0]-A.p[0])*u,A.p[1]+(B.p[1]-A.p[1])*u];out.push({p:X,t:sa<=0?t:A.t})}}
  return out}
function chaikin(V,q,it){for(let r=0;r<it;r++){const o=[];
    for(let k=0;k<V.length;k++){const A=V[k].p,B=V[(k+1)%V.length].p,t=V[k].t;
      o.push({p:[A[0]+(B[0]-A[0])*q,A[1]+(B[1]-A[1])*q],t},{p:[A[0]+(B[0]-A[0])*(1-q),A[1]+(B[1]-A[1])*(1-q)],t})}
    V=o}return V}
const areaOf=P=>{let a=0;for(let k=0;k<P.length;k++){const p=P[k],q=P[(k+1)%P.length];a+=p[0]*q[1]-q[0]*p[1]}return Math.abs(a/2)};
const inPoly=(p,P)=>{let c=false;for(let i=0,j=P.length-1;i<P.length;j=i++){const a=P[i],b=P[j];if((a[1]>p[1])!==(b[1]>p[1])&&p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0])c=!c}return c};
const segDist=(p,a,b)=>{const dx=b[0]-a[0],dy=b[1]-a[1],L=dx*dx+dy*dy,u=L?clamp(((p[0]-a[0])*dx+(p[1]-a[1])*dy)/L,0,1):0;return Math.hypot(p[0]-a[0]-u*dx,p[1]-a[1]-u*dy)};
/* the roof: walls rise straight, then curve in to a crown; round 0 gives a flat-roofed prism */
const zBend=()=>H*(1-.55*st.round);
const prof=z=>{const zb=zBend();if(st.round<=0||z<=zb)return 1;const t=(z-zb)/(H-zb);return Math.sqrt(Math.max(0,1-t*t))};
let PODS=[],SEGS=[];
function build(){SC=1;for(let it=0;it<3;it++){build1();const a=PODS.reduce((s,p)=>s+p.area,0)/PODS.length;SC*=Math.sqrt(VOL/(a*volF()))}build1()}
function build1(){const S=seeds(),ca=Math.cos(st.angle*Math.PI/180),sa=Math.sin(st.angle*Math.PI/180),sx=sx_(),sy=1/sx,R=SPACE*SC*.6-st.gap/2;
  PODS=S.map((c,i)=>{let V=[];for(let k=0;k<24;k++){const a=k/24*2*Math.PI,x=R*Math.cos(a)*sx,y=R*Math.sin(a)*sy;V.push({p:[c[0]+x*ca-y*sa,c[1]+x*sa+y*ca],t:-1})}
    S.forEach((o,j)=>{if(j===i)return;const dx=o[0]-c[0],dy=o[1]-c[1],L=Math.hypot(dx,dy),n=[dx/L,dy/L];V=clipTag(V,n,n[0]*(c[0]+o[0])/2+n[1]*(c[1]+o[1])/2-st.gap/2,j)});
    if(st.round>0)V=chaikin(V,.25*st.round,3);
    const P=V.map(v=>v.p),cen=[P.reduce((s,p)=>s+p[0],0)/P.length,P.reduce((s,p)=>s+p[1],0)/P.length];
    return{i,c,cen,V,P,area:areaOf(P)}});
  /* wall skins: each pod's run of outline facing one neighbour (or the outside) */
  SEGS=[];
  for(const pod of PODS){const V=pod.V,m=V.length;let s0=0;for(let k=0;k<m;k++)if(V[k].t!==V[(k-1+m)%m].t){s0=k;break}
    const runs={};for(let r=0;r<m;r++){const k=(s0+r)%m,t=V[k].t;(runs[t]=runs[t]||[]).push(k)}
    pod.skins=[];
    for(const t of Object.keys(runs)){const ks=runs[t],tag=+t,key=pod.i+'>'+(tag<0?'o':tag),door=tag<0?pod.i+'|o':Math.min(pod.i,tag)+'|'+Math.max(pod.i,tag);
      let L=0;const lens=ks.map(k=>{const a=V[k].p,b=V[(k+1)%m].p,l=Math.hypot(b[0]-a[0],b[1]-a[1]),mid=L+l/2;L+=l;return mid});
      const sk={key,pod:pod.i,tag,door,len:L,segs:[]};pod.skins.push(sk);
      ks.forEach((k,q)=>{const sg={a:V[k].p,b:V[(k+1)%m].p,pod:pod.i,skin:sk,k,doorway:Math.abs(lens[q]-L/2)<DOOR_W/2&&L>DOOR_W+.6};sk.segs.push(sg);SEGS.push(sg)})}}}
const skinOf=sk=>SKINS[st.skins[sk.key]]?st.skins[sk.key]:'smooth-plastic';
const isOpen=sk=>!!st.doors[sk.door];
/* first doors: every pod opens to the outside, or toward the neighbour furthest out */
function defaults(){st.skins={};st.doors={};
  const fits=s=>s.segs.some(g=>g.doorway);
  for(const p of PODS){const out=p.skins.find(s=>s.tag<0&&fits(s));if(out){st.doors[out.door]=true;continue}
    let best=null,bd=-1;for(const s of p.skins){if(s.tag<0||!fits(s)||!PODS[s.tag].skins.some(o=>o.door===s.door&&fits(o)))continue;const o=PODS[s.tag],d=Math.hypot(o.cen[0],o.cen[1]);if(d>bd){bd=d;best=s}}if(best)st.doors[best.door]=true}
  if(!st.src||!st.lis)placeDefaults()}
function bbox(){let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;for(const p of PODS)for(const q of p.P){x0=Math.min(x0,q[0]);y0=Math.min(y0,q[1]);x1=Math.max(x1,q[0]);y1=Math.max(y1,q[1])}return{x0,y0,x1,y1}}
function placeDefaults(){const b=bbox(),inner=PODS.slice().sort((p,q)=>Math.hypot(...p.cen)-Math.hypot(...q.cen));
  st.src=[{x:+(b.x1+8).toFixed(1),y:0,kind:'machines',want:false},{x:+(b.x0-8).toFixed(1),y:+(b.y0/2).toFixed(1),kind:'birds',want:true}];
  st.lis=inner.slice(0,2).map(p=>({x:+p.cen[0].toFixed(1),y:+p.cen[1].toFixed(1)}))}

/* ---------------------------------------------------------------- routes and the sound estimate* */
let GRID=null;
function grid(){const b=bbox(),pts=[...(st.src||[]),...(st.lis||[])];
  for(const p of pts){b.x0=Math.min(b.x0,p.x);b.y0=Math.min(b.y0,p.y);b.x1=Math.max(b.x1,p.x);b.y1=Math.max(b.y1,p.y)}
  const x0=b.x0-12,y0=b.y0-12,W=Math.ceil((b.x1+12-x0)/RES),Hh=Math.ceil((b.y1+12-y0)/RES),block=new Uint8Array(W*Hh);
  const mark=(x,y)=>{const i=Math.floor((x-x0)/RES),j=Math.floor((y-y0)/RES);if(i>=0&&j>=0&&i<W&&j<Hh)block[j*W+i]=1};
  for(const s of SEGS){if(s.doorway&&isOpen(s.skin))continue;const L=Math.hypot(s.b[0]-s.a[0],s.b[1]-s.a[1]),n=Math.max(1,Math.ceil(L/.15));for(let k=0;k<=n;k++)mark(s.a[0]+(s.b[0]-s.a[0])*k/n,s.a[1]+(s.b[1]-s.a[1])*k/n)}
  /* buckets of lining segments (doorways are open, so they don't line the route) */
  const B=new Map(),bk=(x,y)=>Math.floor(x/3)+','+Math.floor(y/3);
  for(const s of SEGS){if(s.doorway&&isOpen(s.skin))continue;const m=[(s.a[0]+s.b[0])/2,(s.a[1]+s.b[1])/2],k=bk(m[0],m[1]);if(!B.has(k))B.set(k,[]);B.get(k).push(s)}
  GRID={x0,y0,W,H:Hh,block,B,bk};return GRID}
const cellOf=p=>[clamp(Math.floor((p.x-GRID.x0)/RES),0,GRID.W-1),clamp(Math.floor((p.y-GRID.y0)/RES),0,GRID.H-1)];
function dijkstra(from){const{W,H:Hh,block}=GRID,N=W*Hh,dist=new Float64Array(N).fill(Infinity),prev=new Int32Array(N).fill(-1),[si,sj]=cellOf(from),s=sj*W+si;
  dist[s]=0;const heap=[[0,s]],push=e=>{heap.push(e);let i=heap.length-1;while(i){const p=(i-1)>>1;if(heap[p][0]<=heap[i][0])break;[heap[p],heap[i]]=[heap[i],heap[p]];i=p}},
  pop=()=>{const top=heap[0],last=heap.pop();if(heap.length){heap[0]=last;let i=0;for(;;){const l=2*i+1,r=l+1;let m=i;if(l<heap.length&&heap[l][0]<heap[m][0])m=l;if(r<heap.length&&heap[r][0]<heap[m][0])m=r;if(m===i)break;[heap[m],heap[i]]=[heap[i],heap[m]];i=m}}return top};
  const D=[[1,0,1],[-1,0,1],[0,1,1],[0,-1,1],[1,1,Math.SQRT2],[1,-1,Math.SQRT2],[-1,1,Math.SQRT2],[-1,-1,Math.SQRT2]];
  while(heap.length){const[d,u]=pop();if(d>dist[u])continue;const ui=u%W,uj=(u-ui)/W;
    for(const[di,dj,c]of D){const a=ui+di,b=uj+dj;if(a<0||b<0||a>=W||b>=Hh)continue;const v=b*W+a;if(block[v]&&v!==s)continue;
      if(di&&dj&&(block[uj*W+a]||block[b*W+ui]))continue;const nd=d+c*RES;if(nd<dist[v]){dist[v]=nd;prev[v]=u;push([nd,v])}}}
  return{dist,prev}}
/* walk the route; every metre lined by a wall changes the sound by that wall's far result / 7 m (half for one side)* */
function estimate(src,lis,D){const{W,x0,y0,B,bk}=GRID,[li,lj]=cellOf(lis),t=lj*W+li;
  const direct=Math.max(1,Math.hypot(src.x-lis.x,src.y-lis.y));
  if(!isFinite(D.dist[t]))return{sealed:true,direct};
  const path=[];for(let u=t;u>=0;u=D.prev[u]){const i=u%W,j=(u-i)/W;path.push([x0+(i+.5)*RES,y0+(j+.5)*RES])}path.reverse();
  path[0]=[src.x,src.y];path[path.length-1]=[lis.x,lis.y];
  const g=KINDS[src.kind].group,faces={};let len=0,walls=0,unknown=0;
  for(let k=1;k<path.length;k++){const p=path[k],step=Math.hypot(p[0]-path[k-1][0],p[1]-path[k-1][1]);len+=step;
    const near=new Map(),[bx,by]=bk(p[0],p[1]).split(',').map(Number);
    for(let a=-1;a<=1;a++)for(let c=-1;c<=1;c++)for(const s of B.get((bx+a)+','+(by+c))||[]){const d=segDist(p,s.a,s.b);if(d<LINE&&(!near.has(s.skin.key)||near.get(s.skin.key).d>d))near.set(s.skin.key,{d,s})}
    const two=[...near.values()].sort((a,b)=>a.d-b.d).slice(0,2);
    for(const{s}of two){const fk=faceKey(skinOf(s.skin),inPoly(p,PODS[s.pod].P)),f=FX[fk];faces[fk]=(faces[fk]||0)+step/2;
      if(f.none){unknown+=step/2;continue}walls+=.5*f[g]*step/POD_LEN}}
  const spread=-20*Math.log10(Math.max(1,len)/direct);
  return{len,direct,spread,walls,total:spread+walls,faces,unknown,path}}
let RES_=null;
function analyse(){grid();const rows=[];
  (st.src||[]).forEach((s,si)=>{const D=dijkstra(s);(st.lis||[]).forEach((l,li)=>rows.push(Object.assign({si,li,g:KINDS[s.kind].group,want:s.want},estimate(s,l,D))))});
  const ok=rows.filter(r=>!r.sealed),ctl=ok.map(r=>r.want?r.total:-r.total);
  RES_={rows,score:ctl.length?ctl.reduce((a,b)=>a+b,0)/ctl.length:null,sealed:rows.length-ok.length};return RES_}

/* ---------------------------------------------------------------- 3D */
const K=1/8,T3=(x,y,z)=>new THREE.Vector3(x*K,y*K,z*K);
const g3=new THREE.Group();view.root.add(g3);
const gm=new THREE.Group();view.root.add(gm);   /* sources, listeners, routes */
const gridH=new THREE.GridHelper(90*K,Math.round(90/SPACE*2),0x2c2c31,0x18181c);gridH.rotation.x=Math.PI/2;gridH.material.transparent=true;gridH.material.opacity=.6;view.root.add(gridH);
const podMat=new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:.85,metalness:0,transparent:true,opacity:.86});podMat.shared=true;
const hex=c=>new THREE.Color(c);
const effCol=v=>{const a=hex('#3D7BFF'),m=hex('#5d5c62'),b=hex('#FF9A4D');return v<0?m.clone().lerp(a,clamp(-v/2,0,1)):m.clone().lerp(b,clamp(v/3,0,1))};
function skinCol(sk){const s=skinOf(sk);if(st.color==='effect'){const f=FX[faceKey(s,false)];return f.none?hex('#3a3a40'):effCol(f[st.group])}
  return hex(s.endsWith('foam')?'#35D8D0':'#E9E7E0')}
let meshes=[],sel=null;
function build3(){disposeGroup(g3);meshes=[];
  const zs=[];for(let z=0;z<=H+1e-6;z+=.25)zs.push(+z.toFixed(2));
  for(const pod of PODS){const P=pod.P,m=P.length,c=pod.cen,pos=[],col=[],tri=[];
    const at=(k,z)=>{const s=prof(z),p=P[k%m];return T3(c[0]+(p[0]-c[0])*s,c[1]+(p[1]-c[1])*s,z)};
    const segOf=k=>{for(const sk of pod.skins)for(const s of sk.segs)if(s.k===k)return s};
    for(let k=0;k<m;k++){const s=segOf(k),open=s.doorway&&isOpen(s.skin),cl=skinCol(s.skin),hl=sel&&sel===s.skin?hex('#ffffff'):null;
      for(let r=0;r+1<zs.length;r++){if(open&&zs[r+1]<=DOOR_H)continue;if(prof(zs[r])<=0)continue;
        const a=at(k,zs[r]),b=at(k+1,zs[r]),d=at(k+1,zs[r+1]),e=at(k,zs[r+1]);pos.push(a,b,d,a,d,e);
        const cc=hl?cl.clone().lerp(hl,.45):cl;for(let q=0;q<6;q++)col.push(cc.r,cc.g,cc.b);tri.push(s,s)}}
    if(st.round<=0){const top=T3(c[0],c[1],H),cc=hex('#8d8c92');for(let k=0;k<m;k++){pos.push(at(k,H),at(k+1,H),top);for(let q=0;q<3;q++)col.push(cc.r,cc.g,cc.b);tri.push(null)}}
    const g=new THREE.BufferGeometry().setFromPoints(pos);g.setAttribute('color',new THREE.Float32BufferAttribute(col,3));g.computeVertexNormals();
    const mesh=new THREE.Mesh(g,podMat);mesh.userData={pod,tri};g3.add(mesh);meshes.push(mesh);
    /* zigzag skins: vertical fold lines */
    const zz=[];for(const sk of pod.skins){if(!skinOf(sk).startsWith('zigzag'))continue;let acc=0;
      for(const s of sk.segs){acc+=Math.hypot(s.b[0]-s.a[0],s.b[1]-s.a[1]);if(acc<.7)continue;acc=0;if(s.doorway&&isOpen(sk))continue;
        const zt=Math.min(zBend()+.3*(H-zBend()),H);zz.push(at(s.k,s.doorway&&isOpen(sk)?DOOR_H:0),at(s.k,zt))}}
    if(zz.length)g3.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(zz),new THREE.LineBasicMaterial({color:0x111114,transparent:true,opacity:.55})));
    g3.add(new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(P.map(p=>T3(p[0],p[1],.02))),new THREE.LineBasicMaterial({color:0x77767A})))}}
function buildMarks(){disposeGroup(gm);
  (st.src||[]).forEach((s,i)=>{const m=makeSource(),k=KINDS[s.kind];m.position.copy(T3(s.x,s.y,1.6));m.scale.setScalar(.75);m.children[0].material.color.set(GROUPS[k.group].col);m.userData.src=i;gm.add(m)});
  (st.lis||[]).forEach((l,i)=>{const g=new THREE.Group();g.position.copy(T3(l.x,l.y,0));
    const cone=new THREE.Mesh(new THREE.ConeGeometry(.09,.32,20),new THREE.MeshBasicMaterial({color:0xffffff}));cone.rotation.x=-Math.PI/2;cone.position.z=.16;g.add(cone);
    const ring=new THREE.Mesh(new THREE.RingGeometry(.14,.17,32),new THREE.MeshBasicMaterial({color:0xffffff,side:THREE.DoubleSide}));ring.position.z=.01;g.add(ring);g.userData.lis=i;gm.add(g)});
  if(RES_)for(const r of RES_.rows){if(r.sealed)continue;const pts=r.path.map(p=>T3(p[0],p[1],1.6));
    gm.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts),new THREE.LineBasicMaterial({color:GROUPS[r.g].col,transparent:true,opacity:.75})))}}
function refresh(full){if(full)build();analyse();build3();buildMarks();renderResults();save()}

/* ---------------------------------------------------------------- pointer: paint walls, open doors, place sources and listeners */
const tip=document.createElement('div');tip.className='pb-tip';tip.hidden=true;stage.appendChild(tip);
const ray=new THREE.Raycaster(),mv=new THREE.Vector2();let downAt=null,shown=false;
const aim=e=>{const r=canvas.getBoundingClientRect();mv.set((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1);ray.setFromCamera(mv,view.camera)};
const hitWall=()=>{const h=ray.intersectObjects(meshes);if(!h.length)return null;const s=h[0].object.userData.tri[h[0].faceIndex];return s?{s,pod:h[0].object.userData.pod}:null};
const hitGround=()=>{const hit=new THREE.Vector3();if(!ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0,1,0),0),hit))return null;const p=view.root.worldToLocal(hit);return{x:+(p.x/K).toFixed(1),y:+(p.y/K).toFixed(1)}};
const fmt=v=>(v>0?'+':v<0?'−':'')+Math.abs(v).toFixed(1);
function wallTip(s){const sk=s.skin,skin=skinOf(sk),fo=FX[faceKey(skin,false)],fi=FX[faceKey(skin,true)],to=sk.tag<0?'the outside':'pod '+(sk.tag+1);
  const row=f=>f.none?'no clean runs':Object.keys(GROUPS).map(g=>`${GROUPS[g].label} ${fmt(f[g])}`).join(' · ');
  return`<b>Pod ${sk.pod+1} → ${to}</b>${esc(SKINS[skin].label)}${isOpen(sk)?' · door open':''}<br><span>Outside (${esc(fo.label)}): ${row(fo)}</span><br><span>Inside (${esc(fi.label)}): ${row(fi)}</span><br><small>dB at the far mic vs bare, ≈ one pod length · ${fo.runs} run${fo.runs===1?'':'s'}</small>`}
function showTip(e,html){if(!html){tip.hidden=true;return}tip.innerHTML=html;const r=stage.getBoundingClientRect();tip.hidden=false;
  let x=e.clientX-r.left+14,y=e.clientY-r.top+14;if(x+tip.offsetWidth>r.width-panelWidth())x=e.clientX-r.left-tip.offsetWidth-14;tip.style.left=x+'px';tip.style.top=y+'px'}
const near=(arr,p,d)=>(arr||[]).findIndex(q=>Math.hypot(q.x-p.x,q.y-p.y)<d);
const drag={down(e){downAt=[e.clientX,e.clientY];return false},
  move(e){if(!shown)return;aim(e);if(st.tool==='source'||st.tool==='listener'){showTip(e,null);return}const h=hitWall();showTip(e,h?wallTip(h.s):null)},
  up(e){if(!e||!downAt||Math.hypot(e.clientX-downAt[0],e.clientY-downAt[1])>5){downAt=null;return}downAt=null;aim(e);
    if(st.tool==='paint'||st.tool==='door'){const h=hitWall();if(!h)return;const sk=h.s.skin;
      if(st.tool==='paint')st.skins[sk.key]=st.brush;else st.doors[sk.door]=!st.doors[sk.door];sel=sk;refresh(false);renderSel();return}
    const p=hitGround();if(!p)return;const arr=st.tool==='source'?st.src:st.lis,i=near(arr,p,2);
    if(i>=0)arr.splice(i,1);else if(arr.length<(st.tool==='source'?4:6))arr.push(st.tool==='source'?{x:p.x,y:p.y,kind:st.kind||'machines',want:KINDS[st.kind||'machines'].want}:p);
    refresh(false);renderSound()}};

/* ---------------------------------------------------------------- panel */
const style=document.createElement('style');
style.textContent=`.pb-tip{position:absolute;z-index:5;max-width:300px;background:rgba(6,6,8,.94);border:1px solid #3a3a40;padding:8px 10px;font-size:12px;line-height:1.45;color:#cfcec8;pointer-events:none}
.pb-tip[hidden]{display:none}.pb-tip b{display:block;color:#fff;font-size:12.5px;margin-bottom:2px}.pb-tip small{color:#77767A}
.pb-row{display:grid;grid-template-columns:86px 1fr 44px;gap:8px;align-items:center;font-size:12px;color:var(--mute);margin:2px 0}.pb-row b{color:#fff;font-weight:600;text-align:right;font-variant-numeric:tabular-nums}
.pb-row input{width:100%}
.pb-seg{display:flex;flex-wrap:wrap;gap:4px;margin:4px 0 8px}.pb-seg button{border:1px solid #2a2a30;padding:6px 9px;font-size:11px;letter-spacing:.06em;color:#cfcec8}
.pb-seg button[aria-pressed="true"]{background:#F2F1EC;color:#000;border-color:#F2F1EC;font-weight:700}.pb-seg button:hover{border-color:#fff}
.pb-sw{display:inline-block;width:9px;height:9px;border-radius:2px;margin-right:6px;vertical-align:-1px}
.pb-n{display:flex;align-items:center;gap:8px;font-size:12px;color:var(--mute)}.pb-n b{font:700 15px var(--wide);color:#fff;min-width:24px;text-align:center}.pb-n button{border:1px solid #2a2a30;padding:2px 9px;font-size:14px}
.pb-score{display:flex;align-items:baseline;gap:10px;margin:4px 0 6px}.pb-score b{font:700 26px var(--wide);font-variant-numeric:tabular-nums}.pb-score span{font-size:12px;color:var(--mute)}
.pb-t{width:100%;border-collapse:collapse;font-size:12px;font-variant-numeric:tabular-nums;margin:4px 0 8px}.pb-t th,.pb-t td{padding:5px 4px;border-bottom:1px solid #1a1a1e;text-align:right}.pb-t th{color:#8d8c92;font-weight:600}.pb-t th:first-child,.pb-t td:first-child{text-align:left}
.pb-t .good{color:#6CFFAE}.pb-t .bad{color:#FF5A5A}.pb-t .na{color:#55545a}
.pb-ins{margin:4px 0 0;padding-left:16px;font-size:12.5px;line-height:1.5;color:#cfcec8}.pb-ins li{margin-bottom:5px}
.pb-list{list-style:none;margin:0;padding:0}.pb-list li{display:grid;grid-template-columns:auto 1fr auto auto;gap:6px;align-items:center;padding:4px 0;border-bottom:1px solid #1a1a1e;font-size:12px}
.pb-list select{background:#000;color:#fff;border:1px solid #3a3a3f;padding:3px;font:inherit;font-size:12px;min-width:0}
.pb-list button{border:1px solid #2a2a30;padding:3px 7px;font-size:10.5px;color:#cfcec8}.pb-list button[aria-pressed="true"]{border-color:#6CFFAE;color:#6CFFAE}
.pb-save{display:flex;gap:6px;margin:4px 0}.pb-save input{flex:1;min-width:0;background:#000;color:#fff;border:1px solid #3a3a3f;padding:6px 8px;font:inherit;font-size:13px}.pb-save button{border:1px solid #55545a;color:#fff;padding:6px 10px}
#panel details.pb-more{border-top:1px solid var(--line);margin-top:14px}#panel details.pb-more summary{cursor:pointer;font:700 10px/1.4 var(--wide);letter-spacing:.2em;text-transform:uppercase;padding:14px 0 4px;list-style:none}
#panel details.pb-more summary::before{content:'+ ';color:#77767A}#panel details.pb-more[open] summary::before{content:'– '}
.pb-star{color:#FFD45E;font-weight:700}#pb-sel{font-size:12.5px;color:#cfcec8;min-height:1.4em}`;
document.head.appendChild(style);
const slider=(id,label,min,max,step,val,unit)=>`<label class="pb-row"><span>${label}</span><input type="range" id="${id}" min="${min}" max="${max}" step="${step}" value="${val}"><b id="${id}-v">${val}${unit||''}</b></label>`;
const seg=(name,opts,cur)=>`<div class="pb-seg" data-seg="${name}">${opts.map(([v,l,t])=>`<button data-v="${v}" aria-pressed="${v===cur}"${t?` title="${esc(t)}"`:''}>${l}</button>`).join('')}</div>`;
function text(){
  hudL.innerHTML='<div class="layername">Pod builder</div><div style="color:var(--mute)">Pods about 7 × 7 m, 5 m tall · façades from the surface tests</div>';hudR.innerHTML='';
  hudB.textContent='Drag to orbit · scroll to zoom · click a wall to paint it or open a door · click the ground to place sound';
  const avg=PODS.length?PODS.reduce((s,p)=>s+p.area,0)/PODS.length:0;
  panel.innerHTML=`<h2>Pod builder</h2>
  <p class="lead">Shape a cluster of pods, give each wall a tested façade, then place sound and see what the walls do to it.</p>
  <h3>Pods</h3>
  <div class="pb-n"><span>Pods</span><button data-n="-1" aria-label="Fewer pods">−</button><b id="pb-n">${st.n}</b><button data-n="1" aria-label="More pods">+</button><span id="pb-size" style="margin-left:auto">≈ ${avg.toFixed(0)} m² · ${Math.round(avg*volF())} m³ each</span></div>
  ${seg('layout',[['cluster','Cluster'],['line','Line'],['ring','Ring','Pods around an open courtyard']],st.layout)}
  ${slider('pb-round','Ovoid',0,1,.05,st.round)}
  ${slider('pb-gap','Gap',0,4,.25,st.gap,' m')}
  ${slider('pb-stretch','Stretch',1,1.8,.05,st.stretch)}
  ${slider('pb-angle','Turn',0,180,5,st.angle,'°')}
  ${slider('pb-irr','Irregular',0,1,.05,st.irr)}
  <div class="pb-seg"><button id="pb-shuffle" title="New random arrangement with the same settings">Shuffle</button><button id="pb-reset" title="Reset walls and doors to plain plastic with one door each">Reset walls</button></div>
  <h3>Tool</h3>
  ${seg('tool',[['paint','Paint wall'],['door','Door'],['source','Sound'],['listener','Listener']],st.tool)}
  <div id="pb-tool"></div>
  <div id="pb-sel"></div>
  <h3>Show walls as</h3>
  ${seg('color',[['material','Material'],['effect','Effect']],st.color)}
  <div id="pb-group"></div>
  <h3>Sound</h3><div id="pb-sound"></div>
  <h3>Result</h3><div id="pb-res"></div>
  <h3>Compare</h3>
  <div class="pb-save"><input id="pb-name" placeholder="Name this layout" maxlength="40"><button id="pb-save">Save</button></div><div id="pb-cmp"></div>
  <details class="pb-more"><summary>How the estimate works <span class="pb-star">*</span></summary>
  <p style="font-size:12.5px;color:#cfcec8;line-height:1.5">At the test's 1:17 scale the far mic sits about 7 m from the speaker, about one pod length.</p>
  <ul class="pb-ins"><li>Sound reaches a listener only along open routes, through doors and the gaps between pods. Sound through walls was not tested.</li>
  <li>Every metre of route lined by a wall changes the sound by that wall's far-mic result ÷ 7 m. Lined on both sides counts in full, one side counts half.*</li>
  <li>A longer route than the straight line loses 6 dB for each doubling.*</li>
  <li>Inside a rounded pod a smooth wall is concave; outside it is convex. With Ovoid under 0.25 it counts as straight. Concave plastic has no clean runs, so it counts as 0.</li>
  <li>Results are relative to open ground with no pods, not absolute levels.</li></ul></details>`;
  panel.querySelectorAll('[data-n]').forEach(b=>b.onclick=()=>{st.n=clamp(st.n+ +b.dataset.n,2,24);regen()});
  panel.querySelectorAll('[data-seg]').forEach(box=>box.querySelectorAll('button').forEach(b=>b.onclick=()=>{const k=box.dataset.seg;st[k]=b.dataset.v;
    box.querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));
    if(k==='layout')regen();else if(k==='color'){build3();renderGroup()}else{renderTool();showTip(null,null)}save()}));
  for(const[id,k,u]of[['pb-round','round',''],['pb-gap','gap',' m'],['pb-stretch','stretch',''],['pb-angle','angle','°'],['pb-irr','irr','']]){const el=$(id);
    el.oninput=()=>{st[k]=+el.value;$(id+'-v').textContent=el.value+u;refresh(true);sizeTxt()}}
  $('pb-shuffle').onclick=()=>{st.seed=(st.seed%9973)+1;regen()};
  $('pb-reset').onclick=()=>{const s=st.src,l=st.lis;defaults();st.src=s;st.lis=l;sel=null;refresh(false);renderSel()};
  $('pb-save').onclick=saveLayout;$('pb-name').onkeydown=e=>{if(e.key==='Enter')saveLayout()};
  renderTool();renderGroup();renderSound();renderResults();renderSel()}
const volF=()=>{let v=0;for(let z=0;z<H;z+=.05)v+=prof(z+.025)**2*.05;return v};
const sizeTxt=()=>{const a=PODS.reduce((s,p)=>s+p.area,0)/PODS.length,el=$('pb-size');if(el)el.textContent=`≈ ${a.toFixed(0)} m² · ${Math.round(a*volF())} m³ each`};
function renderTool(){const box=$('pb-tool');if(!box)return;
  if(st.tool==='paint'){box.innerHTML=seg('brush',Object.entries(SKINS).map(([k,s])=>[k,`<i class="pb-sw" style="background:${k.endsWith('foam')?'#35D8D0':'#E9E7E0'}"></i>${s.short}`]),st.brush)+
    `<div class="pb-seg"><button id="pb-all" title="Paint every wall with this façade">Paint all walls</button></div>`;
    box.querySelectorAll('button[data-v]').forEach(b=>b.onclick=()=>{st.brush=b.dataset.v;renderTool();save()});
    $('pb-all').onclick=()=>{for(const p of PODS)for(const s of p.skins)st.skins[s.key]=st.brush;refresh(false)};return}
  if(st.tool==='door'){box.innerHTML='<p style="font-size:12.5px;color:var(--mute);margin:0 0 6px">Click a wall to open or close a 2.4 m door in its middle. Between two pods it opens both walls.</p>';return}
  if(st.tool==='source'){box.innerHTML=seg('kind',Object.entries(KINDS).map(([k,s])=>[k,`<i class="pb-sw" style="background:${GROUPS[s.group].col}"></i>${s.label}`]),st.kind||'machines')+'<p style="font-size:12.5px;color:var(--mute);margin:0 0 6px">Click the ground to add (up to 4). Click one again to remove it.</p>';
    box.querySelectorAll('button[data-v]').forEach(b=>b.onclick=()=>{st.kind=b.dataset.v;renderTool();save()});return}
  box.innerHTML='<p style="font-size:12.5px;color:var(--mute);margin:0 0 6px">Click the ground, inside or outside a pod, to add a listener (up to 6). Click one again to remove it.</p>'}
function renderGroup(){const box=$('pb-group');if(!box)return;
  if(st.color!=='effect'){box.innerHTML='<p style="font-size:12px;color:var(--mute);margin:0"><i class="pb-sw" style="background:#E9E7E0"></i>plastic <i class="pb-sw" style="background:#35D8D0;margin-left:8px"></i>foam · dark folds = zigzag</p>';return}
  box.innerHTML=seg('group',Object.entries(GROUPS).map(([k,g])=>[k,g.label+' sound']),st.group)+`<p style="font-size:12px;color:var(--mute);margin:0"><i class="pb-sw" style="background:#3D7BFF"></i>fades (−2 dB) <i class="pb-sw" style="background:#5d5c62;margin-left:8px"></i>0 <i class="pb-sw" style="background:#FF9A4D;margin-left:8px"></i>carries (+3 dB) · outside face, per pod length</p>`;
  box.querySelectorAll('button[data-v]').forEach(b=>b.onclick=()=>{st.group=b.dataset.v;renderGroup();build3();save()})}
function renderSel(){const box=$('pb-sel');if(!box)return;if(!sel){box.innerHTML='';return}
  const sk=sel,skin=skinOf(sk),to=sk.tag<0?'the outside':'pod '+(sk.tag+1);box.innerHTML=`Last changed: pod ${sk.pod+1} → ${to} · ${esc(SKINS[skin].label)}${isOpen(sk)?' · door open':''}`}
function renderSound(){const box=$('pb-sound');if(!box)return;
  const S=st.src||[],L=st.lis||[];
  box.innerHTML=`<ul class="pb-list">${S.map((s,i)=>`<li><i class="pb-sw" style="background:${GROUPS[KINDS[s.kind].group].col}"></i><select data-k="${i}" aria-label="Sound ${i+1}">${Object.entries(KINDS).map(([k,v])=>`<option value="${k}"${k===s.kind?' selected':''}>S${i+1} · ${v.label}</option>`).join('')}</select>
    <button data-w="${i}" aria-pressed="${s.want}" title="Wanted sound should reach listeners; unwanted should be cut">${s.want?'Wanted':'Unwanted'}</button><button data-x="${i}" aria-label="Remove">✕</button></li>`).join('')}
    ${L.map((l,i)=>`<li><i class="pb-sw" style="background:#fff;border-radius:50%"></i><span>L${i+1} · listener at ${l.x.toFixed(0)}, ${l.y.toFixed(0)} m</span><span></span><button data-lx="${i}" aria-label="Remove">✕</button></li>`).join('')}</ul>
    ${S.length&&L.length?'':'<p style="font-size:12.5px;color:var(--mute)">Add at least one sound and one listener with the tools above.</p>'}`;
  box.querySelectorAll('select[data-k]').forEach(el=>el.onchange=()=>{const s=S[+el.dataset.k];s.kind=el.value;s.want=KINDS[el.value].want;refresh(false);renderSound()});
  box.querySelectorAll('[data-w]').forEach(b=>b.onclick=()=>{const s=S[+b.dataset.w];s.want=!s.want;refresh(false);renderSound()});
  box.querySelectorAll('[data-x]').forEach(b=>b.onclick=()=>{S.splice(+b.dataset.x,1);refresh(false);renderSound()});
  box.querySelectorAll('[data-lx]').forEach(b=>b.onclick=()=>{L.splice(+b.dataset.lx,1);refresh(false);renderSound()})}
const cellTxt=r=>r.sealed?'<td class="na" title="No open route: only through walls, which was not tested">sealed</td>':
  `<td class="${(r.want?r.total:-r.total)>=0?'good':'bad'}" title="Route ${r.len.toFixed(1)} m (straight ${r.direct.toFixed(1)} m) · distance ${fmt(r.spread)} dB · walls ${fmt(r.walls)} dB">${fmt(r.total)}</td>`;
function insights(R){const out=[],ok=R.rows.filter(r=>!r.sealed);if(!ok.length)return out;
  for(const g of Object.keys(GROUPS)){const rs=ok.filter(r=>r.g===g);if(!rs.length)continue;const w=rs.reduce((s,r)=>s+r.walls,0)/rs.length;
    if(g==='low'&&w>.2)out.push(`Walls add ${fmt(w)} dB to low sound along its routes. Every tested wall carried low sound further (18 of 18 runs), so walls alone won't cut it. Distance and fewer open routes will.`);
    else if(g!=='low'&&Math.abs(w)>.2)out.push(`${GROUPS[g].label} sound: walls along the routes ${w<0?'cut':'add'} ${fmt(w)} dB on average.`)}
  const unwantedHigh=ok.filter(r=>r.g==='high'&&!r.want);
  if(unwantedHigh.length&&!unwantedHigh.some(r=>r.faces['zigzag-foam']))out.push('Zigzag foam on the walls along these routes would cut high sound the most (−1.9 dB per pod length in the tests).');
  const wantedOk=ok.filter(r=>r.want);if(wantedOk.some(r=>r.faces['concave-foam']))out.push('Smooth foam inside rounded pods is concave: it built high sound up toward the far end (+1.5 dB per pod length). Good for wanted sound.');
  if(ok.some(r=>r.unknown>1))out.push('Part of a route runs inside rounded pods with smooth plastic walls (concave plastic). It has no clean runs, so it counts as 0.');
  const worst=ok.filter(r=>!r.want).sort((a,b)=>b.total-a.total)[0];if(worst&&worst.total>-3)out.push(`L${worst.li+1} gets the most unwanted sound (S${worst.si+1}, ${fmt(worst.total)} dB vs open ground). Close a door on its route or make the route longer.`);
  if(R.sealed)out.push(`${R.sealed} pair${R.sealed>1?'s have':' has'} no open route, so ${R.sealed>1?'they rely':'it relies'} on sound through walls, which wasn't tested.`);
  return out.slice(0,5)}
function renderResults(){const box=$('pb-res');if(!box||!RES_)return;const R=RES_,S=st.src||[],L=st.lis||[];
  if(!S.length||!L.length){box.innerHTML='<p style="font-size:12.5px;color:var(--mute)">No sound or listener yet.</p>';renderCmp();return}
  const sc=R.score;
  box.innerHTML=`<div class="pb-score"><b style="color:${sc==null?'#77767A':sc>=0?'#6CFFAE':'#FF5A5A'}">${sc==null?'—':fmt(sc)+' dB'}</b><span title="Average over every sound and listener: unwanted sound cut counts plus, wanted sound kept counts plus">control vs open ground*</span></div>
  <table class="pb-t"><tr><th>dB vs open ground</th>${S.map((s,i)=>`<th style="color:${GROUPS[KINDS[s.kind].group].col}">S${i+1}${s.want?' ✓':''}</th>`).join('')}</tr>
  ${L.map((l,li)=>`<tr><td>L${li+1}</td>${S.map((s,si)=>cellTxt(R.rows.find(r=>r.si===si&&r.li===li))).join('')}</tr>`).join('')}</table>
  <p style="font-size:11.5px;color:#77767A;margin:0 0 6px">Green: unwanted sound cut, or wanted sound kept. Hover a number for the route.</p>
  <ul class="pb-ins">${insights(R).map(t=>`<li>${esc(t)}</li>`).join('')}</ul>`;renderCmp()}
function snapshot(){return{n:st.n,layout:st.layout,seed:st.seed,round:st.round,gap:st.gap,stretch:st.stretch,angle:st.angle,irr:st.irr,skins:{...st.skins},doors:{...st.doors},src:JSON.parse(JSON.stringify(st.src||[])),lis:JSON.parse(JSON.stringify(st.lis||[]))}}
function saveLayout(){const el=$('pb-name'),name=(el.value||'').trim()||'Layout '+(saved.length+1);
  saved.unshift({name,time:new Date().toISOString(),state:snapshot(),score:RES_?RES_.score:null,rows:RES_?RES_.rows.map(r=>({si:r.si,li:r.li,total:r.sealed?null:r.total})):[]});saved=saved.slice(0,30);storeSaved();el.value='';renderCmp()}
let cmpWith=null;
function renderCmp(){const box=$('pb-cmp');if(!box)return;
  if(!saved.length){box.innerHTML='<p style="font-size:12.5px;color:var(--mute)">Save a layout, change something, then compare the two.</p>';return}
  const A=cmpWith!=null?saved[cmpWith]:null,R=RES_;
  box.innerHTML=`<ul class="pb-list">${saved.map((L,i)=>`<li><span></span><span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(L.name)} <small style="color:#77767A">${L.score==null?'—':fmt(L.score)+' dB'}</small></span>
    <button data-c="${i}" aria-pressed="${cmpWith===i}">Compare</button><button data-ld="${i}">Load</button></li>`).join('')}</ul>
    ${A&&R?`<table class="pb-t"><tr><th></th><th>${esc(A.name)}</th><th>Now</th><th>Change</th></tr>
      <tr><td>Control</td><td>${A.score==null?'—':fmt(A.score)}</td><td>${R.score==null?'—':fmt(R.score)}</td><td>${A.score==null||R.score==null?'—':fmt(R.score-A.score)}</td></tr>
      ${R.rows.map(r=>{const o=A.rows.find(q=>q.si===r.si&&q.li===r.li),a=o?o.total:null,b=r.sealed?null:r.total,w=(st.src[r.si]||{}).want,d=a!=null&&b!=null?b-a:null;
        return`<tr><td>S${r.si+1} → L${r.li+1}</td><td>${a==null?'—':fmt(a)}</td><td>${b==null?'—':fmt(b)}</td><td class="${d==null?'na':(w?d:-d)>=0?'good':'bad'}">${d==null?'—':fmt(d)}</td></tr>`}).join('')}</table>
      <p style="font-size:11.5px;color:#77767A;margin:0">Pairs match by number (S1 → L1 …), so keep sounds and listeners in the same places to compare walls.</p>`:''}`;
  box.querySelectorAll('[data-c]').forEach(b=>b.onclick=()=>{cmpWith=cmpWith===+b.dataset.c?null:+b.dataset.c;renderCmp()});
  box.querySelectorAll('[data-ld]').forEach(b=>b.onclick=()=>{Object.assign(st,JSON.parse(JSON.stringify(saved[+b.dataset.ld].state)));sel=null;refresh(true);text()})}
function regen(){const s=st.src,l=st.lis;build();defaults();st.src=s;st.lis=l;sel=null;refresh(false);text()}

/* ---------------------------------------------------------------- page */
build();if(!Object.keys(st.doors).length)defaults();if(!st.src||!st.lis)placeDefaults();
let t0=0;
PAGES.pods={view,drag,
  show(){shown=true;document.body.classList.add('pg-pods');refresh(false);text()},
  hide(){shown=false;tip.hidden=true;hudB.textContent='';document.body.classList.remove('pg-pods')},
  trackers(){return[]},
  tick(t){t0=t;for(const m of gm.children)if(m.userData&&m.userData.rings)pulse(m,t)}};
resize();
})();
