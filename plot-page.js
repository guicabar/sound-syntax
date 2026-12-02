"use strict";
/* Page 5: our plot, the sounds around it, and the pod aggregation floating above its roofs.
   Site geometry: site-geometry.js (from "clean site model.3dm"). Coordinates here are metres from the block centre,
   x towards Carrer de Zamora, y towards Carrer de Pujades, z up from street level.                              */
(()=>{
if(!window.SITE){console.error('site-geometry.js did not load');document.querySelector('[data-page="plot"]').hidden=true;return}
const SITE=window.SITE,M=1/8; /* one world unit = 8 m */

/* ------------------------------------------------------------ field survey, 3 Nov 2026 (iPhone 15 Pro, NIOSH app) */
const SURVEY={ /* position in metres, LAeq and app-reported maximum in dB(A) */
 P1:{at:[-7,63],avg:58.8,max:66.5,street:'Pujades'},P2:{at:[62,0],avg:58.7,max:70.5,street:'Zamora'},
 P3:{at:[1,-63],avg:69.9,max:89.4,street:'Llull'},P4:{at:[-61,0],avg:64.7,max:83.4,street:'Joan d’Austria'},
 P5:{at:[53,55],avg:60.9,max:72.3,street:'Pujades / Zamora'},P6:{at:[53,-54],avg:64.1,max:79.1,street:'Zamora / Llull'},
 P7:{at:[-51,-53],avg:59.7,max:70.1,street:'Llull / Joan d’Austria'},P8:{at:[-53,57],avg:66.2,max:82.8,street:'Joan d’Austria / Pujades'}};
const TRAIN_LEVEL={avg:null,train:72.0,max:77.5}; /* P1 recording with the train passing */
const RAIL=[[-6.5,104],[-6.5,22],[-20,-98]];     /* middle track, simplified from the model */
const SOURCES=[
 {id:'train',name:'Train',col:'#FF5FA8',points:[],what:'Passage heard at P1. Applied along the whole track, which is our assumption.',audio:'audio-train.mp3'},
 {id:'metal',name:'Metal warehouses',col:'#B58CFF',points:['P4','P8'],what:'Metalwork noted at P4 and P8, with hammering at P8.'},
 {id:'logistics',name:'Loading + logistics',col:'#3FE0D8',points:['P3'],what:'Trucks, dock activity and street traffic noted at P3.'},
 {id:'street',name:'Street edges',col:'#9DB8E8',points:['P1','P2','P5','P6','P7'],what:'Readings on the other pavements. P1 is the recording without a train.'},
 {id:'eco',name:'Ecosystem pods',col:'#6CFFAE',nature:true,free:[[-34,-24,50],[28,6,56],[-4,40,46]],assume:60,what:'Nature emitters: birds and plants. A design proposal, not a measured sound. Drag them; hold Shift and drag to change height.',audio:'audio-birds.mp3'},
 {id:'people',name:'People',col:'#FFC9A0',free:[[-57,-12,1.6],[24,-59,1.6]],assume:60,what:'Not measured. Positions and level are assumptions. They can only move along the pavement around our plot.'}];
const byId=Object.fromEntries(SOURCES.map(s=>[s.id,s]));
const HOME={eco:byId.eco.free.map(p=>p.slice()),people:byId.people.free.map(p=>p.slice())};
/* the pavement around our block: centre line and half width of each stretch (from the site model outline, metres) */
const WALK=[{a:[-41,-59],b:[43,-59],w:1.7},{a:[43,-59],b:[58,-45],w:1.7},{a:[58,-45],b:[58,43],w:1.7},{a:[58,43],b:[43,54],w:3},{a:[43,54],b:[-42,54],w:6.5},{a:[-42,54],b:[-57,40],w:2.5},{a:[-57,40],b:[-57,-43],w:1.7},{a:[-57,-43],b:[-41,-59],w:1.7}];
function onPavement(x,y){let best=null,bd=1e18;
  for(const s of WALK){const vx=s.b[0]-s.a[0],vy=s.b[1]-s.a[1],t=clamp(((x-s.a[0])*vx+(y-s.a[1])*vy)/(vx*vx+vy*vy)),cx=s.a[0]+vx*t,cy=s.a[1]+vy*t,d=Math.hypot(x-cx,y-cy),over=Math.max(0,d-s.w);
    if(over<bd){bd=over;best=d<=s.w?[x,y]:[cx+(x-cx)/d*s.w,cy+(y-cy)/d*s.w]}}
  return best}

const st={mode:'train',boost:16,fade:12,sponge:2,spacing:8,levels:3,fill:100,seed:3,on:{train:true,metal:true,logistics:true,street:true,eco:true,people:true},ecoSize:2.5,reach:26,limit:80,round:.7,
  shape:{people:false},solo:null,colour:'layer',pods:true,sleeves:true,stitch:true,uses:false,flow:true,sel:null,eco:0};
const measured=s=>!s.free;
const shapes=s=>!s.nature&&st.on[s.id]&&(measured(s)||st.shape[s.id])&&(!st.solo||st.solo===s.id)&&!(s.id==='train'&&TRAIN_LEVEL[st.mode]===null);
const visible=s=>st.on[s.id]&&(s.nature||!st.solo||st.solo===s.id)&&!(s.id==='train'&&TRAIN_LEVEL[st.mode]===null);
const MAXECO=6;
const ecoRadius=()=>st.ecoSize*.4*st.spacing; /* metres: a normal pod is about 0.4 of the grid spacing in radius */
const ecoPods=()=>st.on.eco?byId.eco.free:[];
/* the ecosystem pod a position feels most: {i, w, dir} */
function natureAt(m){let best={i:-1,w:0,dir:null};ecoPods().forEach((e,i)=>{const v=[e[0]-m[0],e[1]-m[1],e[2]-m[2]],d=Math.hypot(...v),w=natureNear(d-ecoRadius(),st.reach);if(w>best.w)best={i,w,dir:norm(v)}});return best}
const PROBE=SAMPLES.filter((_,i)=>i%12===0);
/* every emitting spot of a source: {at:[x,y,z], db} */
function emitters(s){
  if(s.id==='train')return[{line:RAIL.map(p=>[p[0],p[1],-1]),db:TRAIN_LEVEL[st.mode]}];
  if(s.free)return s.free.map(p=>({at:[p[0],p[1],p[2]],db:s.assume}));
  return s.points.map(k=>({key:k,at:[SURVEY[k].at[0],SURVEY[k].at[1],1.6],db:SURVEY[k][st.mode==='max'?'max':'avg']}))}
function nearestOnLine(line,p){let best=line[0],bd=1e18;for(let i=0;i<line.length-1;i++){const a=line[i],b=line[i+1],v=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],t=clamp(((p[0]-a[0])*v[0]+(p[1]-a[1])*v[1]+(p[2]-a[2])*v[2])/dot(v,v)),q=[a[0]+v[0]*t,a[1]+v[1]*t,a[2]+v[2]*t],d=(p[0]-q[0])**2+(p[1]-q[1])**2+(p[2]-q[2])**2;if(d<bd){bd=d;best=q}}return best}

/* ------------------------------------------------------------ scene */
const view=makeView([15.5,19,23],[0,2.2,0]);
const world=new THREE.Group();world.scale.setScalar(M);view.root.add(world);
const siteGroup=new THREE.Group(),trainGroup=new THREE.Group(),soundGroup=new THREE.Group(),flowGroup=new THREE.Group();
const podGroup=new THREE.Group(),glowGroup=new THREE.Group(),markGroup=new THREE.Group();view.root.add(podGroup,glowGroup,markGroup);world.add(siteGroup,trainGroup,soundGroup,flowGroup);
const bytes=b=>Uint8Array.from(atob(b),c=>c.charCodeAt(0)).buffer;
function siteGeo(k){const g=SITE.groups[k],q=new Int16Array(bytes(g.p)),pos=new Float32Array(q.length);for(let i=0;i<q.length;i++)pos[i]=q[i]*SITE.unit;const G=new THREE.BufferGeometry();G.setAttribute('position',new THREE.BufferAttribute(pos,3));G.setIndex(new THREE.BufferAttribute(new Uint16Array(bytes(g.i)),1));return G}
const STYLE={road:{fill:0x0d0e13,fo:.55,edge:0x3b4152,eo:.55},sidewalk:{fill:0x24252d,fo:.5,edge:0x6c7080,eo:.55},rail:{fill:0xffd58a,fo:.75,edge:0xffe7b8,eo:.9},
 industrial:{fill:0x8d99b8,fo:.09,edge:0xd7def0,eo:.24,use:0xff8a3d},office:{fill:0x8d99b8,fo:.09,edge:0xd7def0,eo:.24,use:0x8fd866},housing:{fill:0x8d99b8,fo:.09,edge:0xd7def0,eo:.24,use:0x4fbfff},mixed:{fill:0x8d99b8,fo:.09,edge:0xd7def0,eo:.24,use:0xc56fff}};
const siteParts={};
for(const[k,sty]of Object.entries(STYLE)){const G=siteGeo(k),flat=G.toNonIndexed();flat.computeVertexNormals();
  const fill=new THREE.Mesh(flat,new THREE.MeshLambertMaterial({color:sty.fill,transparent:true,opacity:sty.fo,depthWrite:k==='rail',side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:1,polygonOffsetUnits:1}));
  const edge=new THREE.LineSegments(new THREE.EdgesGeometry(G,28),new THREE.LineBasicMaterial({color:sty.edge,transparent:true,opacity:sty.eo,depthWrite:false}));siteGroup.add(fill,edge);siteParts[k]={fill,edge,sty}}
/* the train from the model runs along the track */
const trainGeo=siteGeo('train');trainGeo.computeBoundingBox();const trainHome=trainGeo.boundingBox.getCenter(new THREE.Vector3());
const trainFlat=trainGeo.toNonIndexed();trainFlat.computeVertexNormals();trainFlat.translate(-trainHome.x,-trainHome.y,-trainHome.z);
const trainBody=new THREE.Group();trainBody.add(new THREE.Mesh(trainFlat,new THREE.MeshBasicMaterial({color:0xff5fa8,transparent:true,opacity:.55})),new THREE.LineSegments(new THREE.EdgesGeometry(trainFlat,35),new THREE.LineBasicMaterial({color:0xffd0e6,transparent:true,opacity:.8})),halo(0xff5fa8,36,.35));trainGroup.add(trainBody);
const railLen=[0];for(let i=1;i<RAIL.length;i++)railLen.push(railLen[i-1]+Math.hypot(RAIL[i][0]-RAIL[i-1][0],RAIL[i][1]-RAIL[i-1][1]));
function alongRail(s){let i=1;while(i<RAIL.length-1&&s>railLen[i])i++;const t=(s-railLen[i-1])/(railLen[i]-railLen[i-1]),a=RAIL[i-1],b=RAIL[i];return{x:lerp(a[0],b[0],t),y:lerp(a[1],b[1],t),h:Math.atan2(b[1]-a[1],b[0]-a[0])}}
const homeHeading=alongRail(100).h;let trainPos=[trainHome.x,trainHome.y];

/* ------------------------------------------------------------ sound made visible: rings, domes, flowing particles */
let ripples=[],flows=null;
function ringGeo(){const pts=[];for(let i=0;i<=72;i++){const a=i/72*Math.PI*2;pts.push(new THREE.Vector3(Math.cos(a),Math.sin(a),0))}return new THREE.BufferGeometry().setFromPoints(pts)}
const unitRing=ringGeo();
function drawSounds(){
  disposeGroup(soundGroup);ripples=[];
  if(visible(byId.people)){const pts=[];for(const s of WALK){const vx=s.b[0]-s.a[0],vy=s.b[1]-s.a[1],l=Math.hypot(vx,vy),nx=-vy/l*s.w,ny=vx/l*s.w;for(const k of[1,-1])pts.push(s.a[0]+nx*k,s.a[1]+ny*k,.4,s.b[0]+nx*k,s.b[1]+ny*k,.4)}
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pts,3));soundGroup.add(new THREE.LineSegments(g,new THREE.LineBasicMaterial({color:new THREE.Color(byId.people.col),transparent:true,opacity:.35,depthWrite:false})))}
  for(const s of SOURCES){if(!visible(s))continue;const col=new THREE.Color(s.col),quiet=s.free&&!s.nature&&!st.shape[s.id];
    emitters(s).forEach((e,n)=>{
      const g=new THREE.Group();soundGroup.add(g);const strength=clamp((e.db-45)/40,.18,1),reach=(10+34*strength)*(s.free?.55:1);
      if(e.line){const rings=[0,1,2,3].map(()=>{const l=new THREE.Line(unitRing,new THREE.LineBasicMaterial({color:col,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending}));g.add(l);return l});ripples.push({g,rings,reach,follow:true,phase:0,upright:true});
        const path=e.line.map(p=>new THREE.Vector3(p[0],p[1],p[2]+1.5));const tube=new THREE.CurvePath();for(let i=0;i<path.length-1;i++)tube.add(new THREE.LineCurve3(path[i],path[i+1]));
        soundGroup.add(new THREE.Mesh(new THREE.TubeGeometry(tube,60,1.1,8,false),new THREE.MeshBasicMaterial({color:col,transparent:true,opacity:.2,depthWrite:false,blending:THREE.AdditiveBlending})));return}
      g.position.set(...e.at);
      const rings=[0,1,2,3].map(()=>{const l=new THREE.Line(unitRing,new THREE.LineBasicMaterial({color:col,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending}));g.add(l);return l});
      const dome=new THREE.Mesh(new THREE.SphereGeometry(1,24,s.nature?18:10,0,Math.PI*2,0,s.nature?Math.PI:Math.PI/2),new THREE.MeshBasicMaterial({color:col,wireframe:true,transparent:true,opacity:.06,depthWrite:false,blending:THREE.AdditiveBlending}));dome.rotation.x=Math.PI/2;g.add(dome);
      let nest=null;
      if(s.nature){nest=ecoNest();nest.group.scale.setScalar(ecoRadius());g.add(nest.group)}
      else{const ball=new THREE.Mesh(new THREE.SphereGeometry(s.free?1.7:1.35,18,12),new THREE.MeshBasicMaterial({color:col,wireframe:!!s.free}));g.add(ball,halo(s.col,s.free?9:12,quiet?.25:.6))}
      const beam=new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0,0,-e.at[2]),new THREE.Vector3(0,0,s.nature?-ecoRadius():3+16*strength)]),new THREE.LineBasicMaterial({color:col,transparent:true,opacity:.5}));g.add(beam);
      if(s.nature){const foot=new THREE.LineLoop(unitRing,new THREE.LineBasicMaterial({color:col,transparent:true,opacity:.55}));foot.scale.setScalar(ecoRadius()*.6);foot.position.z=-e.at[2]+.3;g.add(foot);
        if(n===st.eco){const pick=new THREE.LineLoop(unitRing,new THREE.LineBasicMaterial({color:0xffffff}));pick.scale.setScalar(ecoRadius()*1.55);g.add(pick)}}
      ripples.push({g,rings,dome,reach:s.nature?ecoRadius()+st.reach:reach,phase:n*.23+SOURCES.indexOf(s)*.11,quiet,nature:s.nature,nest})})}}
function animateSounds(t){
  const T=reduceMotion?0:t*.001;
  for(const r of ripples){
    if(r.follow)r.g.position.set(trainPos[0],trainPos[1],0);
    if(r.nest)r.nest.update(T);
    r.rings.forEach((l,i)=>{const k=(T*(r.nature?.22:.38)+i/4+r.phase)%1;
      const on=k>0&&k<1;l.visible=on;if(!on)return;l.scale.setScalar(2+k*r.reach);l.material.opacity=(1-k)*(r.quiet?.35:.85)});
    if(r.dome){const k=(T*.38+r.phase)%1;r.dome.scale.setScalar(2+k*r.reach);r.dome.material.opacity=(1-k)*(r.nature?.028:r.quiet?.03:.1)}}
  if(flows){const{geo,list}=flows,pos=geo.attributes.position;
    list.forEach((f,i)=>{const k=(T*f.speed+f.offset)%1,a=f.from,b=f.to,mx=(a[0]+b[0])/2,my=(a[1]+b[1])/2,mz=Math.max(a[2],b[2])+9,u=1-k;
      pos.setXYZ(i,u*u*a[0]+2*u*k*mx+k*k*b[0],u*u*a[1]+2*u*k*my+k*k*b[1],u*u*a[2]+2*u*k*mz+k*k*b[2])});pos.needsUpdate=true}}
function moveTrain(t){
  const on=TRAIN_LEVEL[st.mode]!==null&&st.on.train;trainBody.children.forEach(c=>c.visible=true);
  let x=trainHome.x,y=trainHome.y,h=homeHeading;
  if(on&&!reduceMotion){const L=railLen[railLen.length-1],k=(t*.000075)%1,q=alongRail(k*L);x=q.x;y=q.y;h=q.h}
  trainPos=[x,y];trainBody.position.set(x,y,trainHome.z);trainBody.rotation.z=h-homeHeading;
  trainBody.children[0].material.opacity=on?.7:.18;trainBody.children[1].material.opacity=on?.9:.25;trainBody.children[2].visible=on&&visible(byId.train)}

/* ------------------------------------------------------------ pods above the roofs */
const OUTLINE=[[-42,-61],[44,-61],[60,-46],[60,44],[42,62],[-56,62],[-59,59],[-59,-44]];
const inside=(x,y)=>{let c=false;for(let i=0,j=OUTLINE.length-1;i<OUTLINE.length;j=i++){const a=OUTLINE[i],b=OUTLINE[j];if((a[1]>y)!==(b[1]>y)&&x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0])c=!c}return c};
const BASE=Math.ceil(SITE.roof+4); /* first pod level: just above the tallest existing roof */
let stats=null,clusters=[],selected=null,selUse=null;
function loudest(p){
  let best=null;
  for(const s of SOURCES){if(!shapes(s))continue;
    for(const e of emitters(s)){const q=e.line?nearestOnLine(e.line,p):e.at,d=Math.hypot(p[0]-q[0],p[1]-q[1],p[2]-q[2]),db=e.db+st.boost-st.fade*Math.max(0,d-35)/10;if(!best||db>best.db)best={db,src:s,from:q}}}
  return best||{db:20,src:null,from:null}}
function compute(){
  const S=st.spacing,nx=Math.floor(124/S)+1,ny=Math.floor(124/S)+1,nz=st.levels,x0=-(nx-1)*S/2,y0=-(ny-1)*S/2;
  const nodes=new Map(),key=(i,j,k)=>i+j*64+k*4096,DENS=[.15,.2,.27,.4];let total=0;
  const hash=(i,j,k)=>rng(((i*73856093)^(j*19349663)^(k*83492791)^(st.seed*2654435761))|0)();
  const clear=ecoRadius()+.45*S;
  for(let k=0;k<nz;k++)for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){const m=[x0+i*S,y0+j*S,BASE+k*S];if(!inside(m[0],m[1]))continue;total++;
    if(ecoPods().some(e=>Math.hypot(e[0]-m[0],e[1]-m[1],e[2]-m[2])<clear))continue; /* the nest takes this space */
    const h=loudest(m);if(hash(i,j,k)<DENS[layerOf(h.db)]*st.fill/100)nodes.set(key(i,j,k),{i,j,k,m,h,p:[m[0]*M,m[1]*M,m[2]*M]})}
  for(const n of nodes.values()){let blocked=0;
    if(n.h.from){const v=[n.h.from[0]-n.m[0],n.h.from[1]-n.m[1],n.h.from[2]-n.m[2]],len=Math.hypot(...v),seen=new Set();
      for(let t=S*.4;t<len;t+=S*.3){const q=[n.m[0]+v[0]*t/len,n.m[1]+v[1]*t/len,n.m[2]+v[2]*t/len];if(q[2]<BASE-S/2)break;const id=key(Math.round((q[0]-x0)/S),Math.round((q[1]-y0)/S),Math.round((q[2]-BASE)/S));if(id!==key(n.i,n.j,n.k)&&nodes.has(id))seen.add(id)}blocked=seen.size}
    n.db=Math.max(25,n.h.db-st.sponge*blocked);n.L=layerOf(n.db); /* 25 dB floor: the straight-line fading has no meaning below this */
    n.toNoise=n.h.from?norm([n.h.from[0]-n.m[0],n.h.from[1]-n.m[1],n.h.from[2]-n.m[2]]):null;
    n.eco=natureAt(n.m);n.maxOpen=0;if(n.eco.w>.02)for(const u of PROBE)n.maxOpen=Math.max(n.maxOpen,natureOpen(u,n.eco.dir,n.eco.w,n.db,n.toNoise,st.limit).open);
    n.opened=n.maxOpen>.25;n.held=n.eco.w>.15&&!n.opened}
  const parent=new Map([...nodes.keys()].map(k=>[k,k])),find=k=>{while(parent.get(k)!==k){parent.set(k,parent.get(parent.get(k)));k=parent.get(k)}return k},links=[],touch=[];
  for(const[k,n]of nodes)for(const d of[[1,0,0],[0,1,0],[0,0,1]]){const id=key(n.i+d[0],n.j+d[1],n.k+d[2]),m=nodes.get(id);if(!m)continue;if(m.L===n.L){links.push([k,id]);parent.set(find(k),find(id))}else if(Math.abs(m.L-n.L)===1)touch.push([k,id])}
  const groups=new Map();for(const k of nodes.keys()){const r=find(k);if(!groups.has(r))groups.set(r,{keys:[],links:[]});groups.get(r).keys.push(k)}for(const l of links)groups.get(find(l[0])).links.push(l);
  clusters=[...groups.values()].map(g=>{const set=new Set(g.keys);let sq=0;for(const k of g.keys)for(const[a,b]of[[1,64],[1,4096],[64,4096]])if(set.has(k+a)&&set.has(k+b)&&set.has(k+a+b))sq++;
    const n=g.keys.length,L=nodes.get(g.keys[0]).L,ring=n>=4&&g.links.length-n+1-sq>0,c=n<2?-1:ring?3:n===2?0:n<=4?1:2;return{...g,n,L,c,db:g.keys.reduce((a,k)=>a+nodes.get(k).db,0)/n,use:c<0?'Single pod':CELLS[L][c][0]}});
  const size=new Map();for(const k of nodes.keys())size.set(find(k),(size.get(find(k))||0)+1);
  const marks=new Map();for(const[a,b]of touch){if(size.get(find(a))<2||size.get(find(b))<2)continue; /* only sleeves can be sewn */
    const A=nodes.get(a),B=nodes.get(b),id=[find(a),find(b)].sort().join('-');if(!marks.has(id))marks.set(id,{pts:[]});
    marks.get(id).pts.push([(A.p[0]+B.p[0])/2,(A.p[1]+B.p[1])/2,(A.p[2]+B.p[2])/2,B.p[0]-A.p[0],B.p[1]-A.p[1],B.p[2]-A.p[2]])}
  /* thread size follows the pod spacing */
  const unit=st.spacing*M;for(const m of marks.values())m.pts=m.pts.map(q=>q.map((v,i)=>i<3?v/unit:v));
  stats={nodes,total,marks:[...marks.values()],thresholds:marks.size,top:BASE+(nz-1)*S}}
function buildPods(){
  compute();disposeGroup(podGroup);disposeGroup(glowGroup);disposeGroup(flowGroup);flows=null;
  const count=stats.nodes.size,h=count>520?.19:count>380?.17:count>260?.15:count>150?.125:.105,unit=st.spacing*M; /* pod engine works with grid spacing = 1 */
  if(st.pods)clusters.forEach((cl,ci)=>{
    const pods=cl.keys.map(k=>{const n=stats.nodes.get(k);return{node:n,p:[n.p[0]/unit,n.p[1]/unit,n.p[2]/unit],L:n.L,shape:podShape(natureShapeDb(n.db,n.eco.w,st.round),(n.i*7+n.j*3+n.k)%4),col:new THREE.Color(st.colour==='source'&&n.h.src?n.h.src.col:LAYERS[n.L].col)}});
    const at=new Map(cl.keys.map((k,i)=>[k,i])),shared=bodyMatPlot(),w=wrapCluster(pods,cl.links.map(l=>[at.get(l[0]),at.get(l[1])]),h,shared,{sleeve:st.sleeves});
    openUp(pods,w,shared);
    const unitGroup=new THREE.Group();unitGroup.scale.setScalar(unit);unitGroup.userData.ci=ci;for(const m of w.bodies){m.material=shared;unitGroup.add(m)}if(w.sleeve)unitGroup.add(w.sleeve);podGroup.add(unitGroup);
    for(const p of pods){const a=halo(p.col,1.6*unit,count>200?.045:.07);a.position.set(p.p[0]*unit,p.p[1]*unit,p.p[2]*unit);a.userData.ci=ci;glowGroup.add(a)}});
  if(st.pods&&st.sleeves&&st.stitch&&stats.marks.length){const thread=stitches(stats.marks,st.spacing*M);glowGroup.add(thread);thread.userData.thread=true}
  if(st.flow){ /* particles travel from each sound to the pods it shapes */
    const list=[],pos=[],col=[],per=new Map();let r=rng(11);
    for(const n of stats.nodes.values()){if(!n.h.src)continue;const c=new THREE.Color(n.h.src.col),amount=clamp((n.db-40)/45,.15,1);
      for(let j=0;j<(count>200?2:3);j++){if(r()>amount)continue;list.push({from:n.h.from,to:n.m,speed:.16+r()*.12,offset:r()});pos.push(...n.h.from);col.push(c.r,c.g,c.b)}}
    const green=new THREE.Color(ECO_COL);for(const n of stats.nodes.values()){if(!n.opened)continue;const from=byId.eco.free[n.eco.i];for(let j=0;j<3;j++){if(r()>n.maxOpen)continue;list.push({from,to:n.m,speed:.12+r()*.1,offset:r()});pos.push(...from);col.push(green.r,green.g,green.b)}}
    const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));geo.setAttribute('color',new THREE.Float32BufferAttribute(col,3));
    const pts=new THREE.Points(geo,new THREE.PointsMaterial({size:5.5,sizeAttenuation:false,map:haloTex,vertexColors:true,transparent:true,opacity:.95,depthWrite:false,blending:THREE.AdditiveBlending}));pts.frustumCulled=false;flowGroup.add(pts);flows={geo,list}}
  paint();readout()}
/* give every vertex of the pods and their sleeve its "open" value */
function openAttribute(G,pick){
  const P=G.attributes.position,N=G.attributes.normal,open=new Float32Array(P.count);let any=false;
  for(let i=0;i<P.count;i++){const q=pick(i,P);if(!q||q.node.eco.w<.02)continue;const v=natureOpen([N.getX(i),N.getY(i),N.getZ(i)],q.node.eco.dir,q.node.eco.w,q.node.db,q.node.toNoise,st.limit).open;open[i]=v;if(v>.05)any=true}
  G.setAttribute('open',new THREE.BufferAttribute(open,1));return any}
function openUp(pods,w,shared){
  let any=false;
  w.bodies.forEach((m,i)=>{const q=pods[i];if(q.node.eco.w<.02)return;const G=m.geometry.clone();G.userData={};if(openAttribute(G,()=>q)){m.geometry=G;any=true}else G.dispose()});
  if(any)shared.side=THREE.DoubleSide;
  if(w.sleeve&&pods.some(q=>q.node.eco.w>=.02)){if(openAttribute(w.sleeve.geometry,(i,P)=>{let best=null,bd=1e9;for(const q of pods){const d=(P.getX(i)-q.p[0])**2+(P.getY(i)-q.p[1])**2+(P.getZ(i)-q.p[2])**2;if(d<bd){bd=d;best=q}}return best}))w.sleeve.material.side=THREE.DoubleSide}}
let LOOKplot='glass';const bodyMatPlot=()=>LOOKplot==='glass'?glassMat():solidMat();
const isOn=ci=>selected!==null?ci===selected:selUse?clusters[ci].use===selUse:true;
function paint(){podGroup.children.forEach(g=>{const on=isOn(g.userData.ci);if(!g.userData.own){g.userData.own=true;const mats=new Map();g.children.forEach(m=>{if(!m.material.uniforms||!m.material.uniforms.shown){if(!mats.has(m.material))mats.set(m.material,cloneMat(m.material));m.material=mats.get(m.material)}})}g.children.forEach(m=>setFade(m,on?1:.08))});
  glowGroup.children.forEach(a=>a.visible=a.userData.thread?selected===null&&!selUse:isOn(a.userData.ci))}
function paintSite(){for(const[k,p]of Object.entries(siteParts))if(p.sty.use){p.fill.material.color.set(st.uses?p.sty.use:p.sty.fill);p.fill.material.opacity=st.uses?.34:p.sty.fo;p.edge.material.color.set(st.uses?p.sty.use:p.sty.edge)}}

/* ------------------------------------------------------------ audio (our two recordings) */
const players={};let actx=null,playing=null;
function toggleAudio(id){
  const s=byId[id];let p=players[id];
  if(playing&&playing!==id){players[playing].el.pause()}
  if(!p){const el=new Audio(s.audio);el.loop=true;p=players[id]={el,an:null};el.addEventListener('error',()=>{p.failed=true;playing=null;drawPanel()})}
  if(playing===id){p.el.pause();playing=null;drawPanel();return}
  if(!p.an&&location.protocol!=='file:'){try{actx=actx||new(window.AudioContext||window.webkitAudioContext)();const src=actx.createMediaElementSource(p.el);p.an=actx.createAnalyser();p.an.fftSize=1024;src.connect(p.an);p.an.connect(actx.destination)}catch(e){p.an=null}}
  if(actx&&actx.state==='suspended')actx.resume();
  p.el.play().then(()=>{playing=id;drawPanel()},()=>{playing=null;drawPanel()})}
function stopAudio(){if(playing){players[playing].el.pause();playing=null}}
const wave=new Uint8Array(1024);
function drawWave(){
  const c=$('pl-wave');if(!c||!playing)return;const p=players[playing],x=c.getContext('2d'),w=c.width,h=c.height;x.clearRect(0,0,w,h);x.strokeStyle=byId[playing].col;x.lineWidth=1.5;x.beginPath();
  if(p.an){p.an.getByteTimeDomainData(wave);for(let i=0;i<wave.length;i++){const X=i/(wave.length-1)*w,Y=h/2+(wave[i]-128)/128*h*1.6;i?x.lineTo(X,Y):x.moveTo(X,Y)}}
  else{const k=(p.el.currentTime/(p.el.duration||1))*w;x.moveTo(0,h/2);x.lineTo(k,h/2)}x.stroke()}

/* ------------------------------------------------------------ interface */
const MODES={avg:'Average, no train',train:'Average, with train',max:'Maximum'};
const levelText=s=>{if(s.nature)return 'nature sound, a design proposal';if(s.free)return st.shape[s.id]?'assumed '+s.assume+' dB':'not measured';if(s.id==='train')return TRAIN_LEVEL[st.mode]===null?'off in this setting':TRAIN_LEVEL[st.mode].toFixed(1)+' dB(A)';const v=emitters(s).map(e=>e.db),a=Math.min(...v),b=Math.max(...v);return(a===b?a.toFixed(1):a.toFixed(1)+'–'+b.toFixed(1))+' dB(A)'};
function drawPanel(){
  const keep=panel.scrollTop,share=new Map();let N=0;if(stats)for(const n of stats.nodes.values()){N++;if(n.h.src)share.set(n.h.src.id,(share.get(n.h.src.id)||0)+1);if(n.opened)share.set('eco',(share.get('eco')||0)+1)}
  const sel=byId.eco.free[st.eco];
  panel.innerHTML=`<h2>Our plot listens</h2><p>The block between Pujades, Zamora, Llull and Joan d’Austria, with the sounds around it and the pods floating above its roofs.</p>
  <h3>Ecosystem pods · nature sound</h3><p id="pe-count"></p>
  <div class="row">${byId.eco.free.map((p,i)=>`<button data-eco="${i}" aria-pressed="${st.eco===i}">Eco pod ${i+1}</button>`).join('')}</div>
  <div class="row"><button id="pe-add"${byId.eco.free.length>=MAXECO?' disabled':''}>+ Add</button><button id="pe-remove"${byId.eco.free.length<2?' disabled':''}>Remove selected</button><button data-on="eco" aria-pressed="${st.on.eco}">Show ecosystem pods</button></div>
  <p>Drag a nest to move it. Hold Shift and drag to lift or lower it.</p>
  ${slider('pe-x','Eco pod '+(st.eco+1)+': east–west (X)',-90,90,1,Math.round(sel[0]),' m')}${slider('pe-y','Eco pod '+(st.eco+1)+': north–south (Y)',-90,90,1,Math.round(sel[1]),' m')}${slider('pe-z','Eco pod '+(st.eco+1)+': height (Z)',2,125,1,Math.round(sel[2]),' m')}
  ${slider('pe-size','Size, times a normal pod',2,3.5,.1,st.ecoSize,'×')}${slider('pe-reach','Nature reach from the nest',5,60,1,st.reach,' m')}${slider('pe-limit','Openings close when noise on that side reaches',55,100,1,st.limit,' dB')}${slider('pe-round','Rounder near nature',0,1,.05,st.round,'')}
  <h3>Survey readings, 3 Nov</h3><div class="row">${Object.entries(MODES).map(([k,v])=>`<button data-mode="${k}" aria-pressed="${st.mode===k}">${v}</button>`).join('')}</div>
  ${slider('pl-boost','Design boost added to every sound',0,30,1,st.boost,' dB')}<p>${st.boost?`<b style="color:#FFD45E">Pods use readings + ${st.boost} dB.</b> The boost is a design choice, not a measurement.`:'Pods use the readings with no boost.'}</p>
  <h3>Sounds around our plot</h3>${SOURCES.map(s=>{const off=s.id==='train'&&TRAIN_LEVEL[st.mode]===null,n=share.get(s.id)||0;return`<div class="snd${st.on[s.id]&&!off?'':' off'}">
    <button class="dotb" data-on="${s.id}" aria-pressed="${st.on[s.id]}" aria-label="Show ${s.name}" style="--c:${s.col}"></button>
    <div><b>${s.name}</b><span>${levelText(s)}${s.points&&s.points.length?' · '+s.points.join(' '):''}</span><i><u style="width:${N?n/N*100:0}%;background:${s.col}"></u></i></div>
    <div class="acts">${s.nature?'':`<button data-solo="${s.id}" aria-pressed="${st.solo===s.id}">Solo</button>`}${s.audio?`<button data-audio="${s.id}" aria-pressed="${playing===s.id}">${playing===s.id?'Stop':'Listen'}</button>`:''}</div>
    ${st.solo===s.id||playing===s.id?`<p class="what">${s.what}</p>`:''}${s.free&&!s.nature?`<label class="chk"><input type="checkbox" data-shape="${s.id}"${st.shape[s.id]?' checked':''}> Let it shape the pods (assumed ${s.assume} dB)</label>`:''}</div>`}).join('')}
  <p>Noise bars show how many pods each noise shapes: the loudest wins. The green bar shows how many pods open towards nature.</p>
  ${playing?`<canvas id="pl-wave" width="320" height="46" style="width:100%;height:46px"></canvas><p>Playing our ${playing==='train'?'train':'bird'} recording. Its volume is not calibrated and does not change the pods.</p>`:''}
  <h3>View</h3><div class="row"><button data-colour="layer" aria-pressed="${st.colour==='layer'}">Colour by layer</button><button data-colour="source" aria-pressed="${st.colour==='source'}">Colour by loudest sound</button></div>
  <div class="row"><button data-flag="pods" aria-pressed="${st.pods}">Pods</button><button data-flag="sleeves" aria-pressed="${st.sleeves}">Textile sleeves</button><button data-flag="stitch" aria-pressed="${st.stitch}">Stitches</button><button data-flag="flow" aria-pressed="${st.flow}">Sound particles</button><button data-flag="uses" aria-pressed="${st.uses}">Building uses</button><button data-look="glass" aria-pressed="${LOOKplot==='glass'}">Glass</button><button data-look="solid" aria-pressed="${LOOKplot==='solid'}">Solid</button></div>
  <div class="row">${clothButtons()}</div>
  <p>Cream zig-zags are stitches: they sew together the sleeves of neighbouring layers.</p>
  ${st.uses?'<p><span style="color:#ff8a3d">Industrial</span> · <span style="color:#8fd866">Office</span> · <span style="color:#4fbfff">Housing</span> · <span style="color:#c56fff">Affordable housing / mixed</span></p>':''}
  <h3>Aggregation above the roofs</h3>${slider('pl-spacing','Grid spacing',7,12,1,st.spacing,' m')}${slider('pl-levels','Levels',1,10,1,st.levels,'')}<p id="pl-height"></p>${slider('pl-fill','How full',40,160,5,st.fill,'%')}${slider('pl-fade','Fading per 10 m after 35 m',0,16,.5,st.fade,' dB')}${slider('pl-sponge','Sponge: loss per pod in the way',0,5,.5,st.sponge,' dB')}
  <div class="row"><button id="pl-shuffle">Shuffle</button><button id="pl-reset">Reset</button></div>
  <h3>Spaces above our plot</h3><div id="pl-detail"></div><div id="pl-tally"></div>
  <div class="note">Geometry: our site model. Readings: our field survey of 3 Nov 2026, 15:30–16:30, iPhone 15 Pro with the NIOSH app, 2.5–3 minutes each, calibration not recorded. They are readings at pavement points, not isolated source levels, and individual maxima are not source-verified. Distance fading, sponge loss, boost and the pod rules are design assumptions, not an acoustic simulation. Pod levels stop at a 25 dB floor. High up, pods turn quiet mostly because of the strong fading chosen here. Ecosystem pods and their rules are design proposals: noise sets each pod’s layer and use, nature only makes it rounder and opens it. An opening lets in any sound, noise included. First pod level: ${BASE} m above the street.</div>`;
  panel.scrollTop=keep;bindPanel();readout()}
function bindPanel(){
  panel.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>{st.mode=b.dataset.mode;if(TRAIN_LEVEL[st.mode]===null&&playing==='train')stopAudio();all()});
  panel.querySelectorAll('[data-on]').forEach(b=>b.onclick=()=>{const k=b.dataset.on;st.on[k]=!st.on[k];if(st.solo===k&&!st.on[k])st.solo=null;all()});
  panel.querySelectorAll('[data-solo]').forEach(b=>b.onclick=()=>{const k=b.dataset.solo;st.solo=st.solo===k?null:k;if(st.solo){st.on[k]=true;if(byId[k].free)st.shape[k]=true;if(k==='train'&&TRAIN_LEVEL[st.mode]===null)st.mode='train'}all()});
  panel.querySelectorAll('[data-shape]').forEach(b=>b.onchange=()=>{st.shape[b.dataset.shape]=b.checked;if(b.checked)st.on[b.dataset.shape]=true;all()});
  panel.querySelectorAll('[data-eco]').forEach(b=>b.onclick=()=>{st.eco=+b.dataset.eco;drawSounds();drawPanel()});
  $('pe-add').onclick=()=>{const L=byId.eco.free;if(L.length>=MAXECO)return;const spots=[[30,-34,48],[-36,22,56],[6,-14,60],[40,38,48],[-20,-48,54],[0,16,64]];
    const far=p=>Math.min(...L.map(e=>Math.hypot(e[0]-p[0],e[1]-p[1],e[2]-p[2])));L.push(spots.slice().sort((a,b)=>far(b)-far(a))[0].slice());st.eco=L.length-1;st.on.eco=true;all()};
  $('pe-remove').onclick=()=>{const L=byId.eco.free;if(L.length<2)return;L.splice(st.eco,1);st.eco=Math.max(0,st.eco-1);all()};
  for(const[id,axis]of[['pe-x',0],['pe-y',1],['pe-z',2]]){bind(id,' m',v=>{byId.eco.free[st.eco][axis]=v;st.on.eco=true;drawSounds();dirty=true});$(id).addEventListener('change',()=>drawPanel())}
  for(const[id,k,u]of[['pe-size','ecoSize','×'],['pe-reach','reach',' m'],['pe-limit','limit',' dB'],['pe-round','round','']]){bind(id,u,v=>{st[k]=v;if(k==='ecoSize'||k==='reach')drawSounds();dirty=true});$(id).addEventListener('change',()=>drawPanel())}
  bindCloth(()=>{st.sleeves=true;all()});
  panel.querySelectorAll('[data-audio]').forEach(b=>b.onclick=()=>toggleAudio(b.dataset.audio));
  panel.querySelectorAll('[data-colour]').forEach(b=>b.onclick=()=>{st.colour=b.dataset.colour;all()});
  panel.querySelectorAll('[data-flag]').forEach(b=>b.onclick=()=>{st[b.dataset.flag]=!st[b.dataset.flag];paintSite();all()});
  panel.querySelectorAll('[data-look]').forEach(b=>b.onclick=()=>{LOOKplot=b.dataset.look;all()});
  for(const[id,k,u]of[['pl-boost','boost',' dB'],['pl-spacing','spacing',' m'],['pl-levels','levels',''],['pl-fill','fill','%'],['pl-fade','fade',' dB'],['pl-sponge','sponge',' dB']]){bind(id,u,v=>{st[k]=v;selected=selUse=null;dirty=true});$(id).addEventListener('change',()=>{if(id==='pl-levels'||id==='pl-spacing')frameHeight();drawPanel()})}
  $('pl-shuffle').onclick=()=>{st.seed++;all()};
  $('pl-reset').onclick=()=>{Object.assign(st,{mode:'train',boost:16,fade:12,sponge:2,spacing:8,levels:3,fill:100,seed:3,solo:null,colour:'layer',pods:true,uses:false,flow:true});for(const k in st.on)st.on[k]=true;st.shape.people=false;byId.eco.free=HOME.eco.map(p=>p.slice());byId.people.free=HOME.people.map(p=>p.slice());st.eco=0;Object.assign(st,{ecoSize:2.5,reach:26,limit:80,round:.7});st.sleeves=true;st.stitch=true;stopAudio();paintSite();view.camera.position.set(15.5,19,23);view.controls.target.set(0,2.2,0);framedTop=BASE+16;all()}}
function readout(){
  if(!stats)return;const dbs=[...stats.nodes.values()].map(n=>n.db),fused=clusters.filter(c=>c.n>1).length;
  hudL.innerHTML=`<div class="big">${stats.nodes.size}<small>pods above our plot</small></div><div style="color:var(--mute)">${fused} sleeved spaces · ${stats.thresholds} stitched · ${MODES[st.mode]}${st.boost?' + '+st.boost+' dB':''}</div>`;
  hudR.innerHTML=dbs.length&&Math.max(...dbs)>21?`<div class="layername">${Math.round(Math.max(...dbs))} → ${Math.round(Math.min(...dbs))} dB</div><div style="color:var(--mute)">design level, loudest to quietest pod</div>`:'<div style="color:var(--mute)">No sound is shaping the pods.</div>';
  if($('pe-count')){let o=0,c=0;for(const n of stats.nodes.values()){if(n.opened)o++;if(n.held)c++}
    $('pe-count').innerHTML=st.on.eco?`<b style="color:${ECO_COL}">${o} pods open</b> towards nature. ${c} near a nest stay closed.`:'Ecosystem pods are hidden: no pod opens or rounds.'}
  if($('pl-height'))$('pl-height').innerHTML=`Top pod level: <b style="color:var(--fg)">${stats.top} m</b> above the street.${stats.top>100?' <b style="color:#FFD45E">Above the studio’s limit of about 100 m.</b>':''}`;
  if(!$('pl-tally'))return;
  const tally=new Map();for(const c of clusters){if(c.c<0)continue;const t=tally.get(c.use)||{n:0,L:c.L};t.n++;tally.set(c.use,t)}
  $('pl-tally').innerHTML=`<table>${[...tally].sort((a,b)=>b[1].L-a[1].L||b[1].n-a[1].n).map(([u,t])=>`<tr class="use${selUse===u?' on':''}" tabindex="0" data-use="${u}"><td>${dot_(LAYERS[t.L].col)}${u}</td><td class="n">${t.n}</td></tr>`).join('')||'<tr><td>No sleeved spaces.</td></tr>'}</table>`;
  $('pl-tally').querySelectorAll('[data-use]').forEach(r=>{r.onclick=()=>{selUse=selUse===r.dataset.use?null:r.dataset.use;selected=null;paint();readout()};r.onkeydown=e=>{if(e.key==='Enter')r.onclick()}});
  const c=selected!==null?clusters[selected]:selUse?clusters.find(c=>c.use===selUse):null,cell=c&&c.c>=0?CELLS[c.L][c.c]:null;
  $('pl-detail').innerHTML=c?`<div class="card"><h4 style="color:${LAYERS[c.L].col}">${c.use}</h4><p>${LAYERS[c.L].name} · ${c.n} ${c.n>1?'pods':'pod'} · ${Math.round(c.db)} dB</p><p style="color:var(--fg)">${cell?cell[1]:'One pod alone, with no sleeve.'}</p>${cell&&cell[2]?`<p class="eco"><b>Interspecies:</b> ${cell[2]}</p>`:''}</div>`:'<p>Click a pod above the plot, or a use below.</p>'}
let dirty=true,last=0;
let framedTop=BASE+16;
function frameHeight(){const top=BASE+(st.levels-1)*st.spacing;if(top===framedTop)return;
  const off=view.camera.position.clone().sub(view.controls.target),size=t=>Math.max(1,(t+75)/(BASE+16+75));
  off.multiplyScalar(size(top)/size(framedTop));view.controls.target.y=2.2+Math.max(0,top-(BASE+16))*M*.46;view.camera.position.copy(view.controls.target).add(off);framedTop=top}
function all(){selected=selUse=null;frameHeight();drawSounds();buildPods();drawPanel();dirty=false}

/* drag the unmeasured sounds; click pods */
const ray=new THREE.Raycaster();let downAt=null,held=null;
function cast(e){const r=canvas.getBoundingClientRect(),m=new THREE.Vector2((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1);view.scene.updateMatrixWorld(true);view.camera.updateMatrixWorld();ray.setFromCamera(m,view.camera);return r}
const toScreen=(p,r)=>{const v=world.localToWorld(new THREE.Vector3(...p)).project(view.camera);return{x:(v.x+1)/2*r.width+r.left,y:(1-v.y)/2*r.height+r.top}};
const drag={
  down(e){downAt=[e.clientX,e.clientY];const r=cast(e);let best=null,bd=26;
    for(const s of SOURCES)if(s.free&&visible(s))s.free.forEach((q,i)=>{const sc=toScreen([q[0],q[1],q[2]],r);let grab=26;if(s.nature){const edge=toScreen([q[0],q[1],q[2]+ecoRadius()],r);grab=Math.max(26,Math.hypot(edge.x-sc.x,edge.y-sc.y))}
      const d=Math.hypot(sc.x-e.clientX,sc.y-e.clientY)/grab;if(d<1&&(!best||d<best.d))best={s,i,d}});
    if(!best)return false;held=best;if(best.s.nature){st.eco=best.i;drawSounds();drawPanel()}view.controls.enabled=false;return true},
  move(e){if(!held)return;if(!held.moved&&Math.hypot(e.clientX-downAt[0],e.clientY-downAt[1])<4)return;held.moved=true;cast(e);const pt=held.s.free[held.i],hit=new THREE.Vector3();
    if(held.s.nature&&e.shiftKey){ /* up and down: a vertical plane through the nest, facing the camera */
      const here=world.localToWorld(new THREE.Vector3(...pt)),face=view.camera.getWorldDirection(new THREE.Vector3());face.y=0;face.normalize();
      if(!ray.ray.intersectPlane(new THREE.Plane().setFromNormalAndCoplanarPoint(face,here),hit))return;pt[2]=clamp(world.worldToLocal(hit).z,2,125);setSlider('pe-z',Math.round(pt[2]),' m')}
    else{const level=world.localToWorld(new THREE.Vector3(0,0,pt[2])).y;if(!ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0,1,0),-level),hit))return;const q=world.worldToLocal(hit);
      const xy=held.s.id==='people'?onPavement(q.x,q.y):[clamp(q.x,-90,90),clamp(q.y,-90,90)];pt[0]=xy[0];pt[1]=xy[1];if(held.s.nature){setSlider('pe-x',Math.round(pt[0]),' m');setSlider('pe-y',Math.round(pt[1]),' m')}}
    drawSounds()},
  up(e){if(held){const moved=held.s,changed=held.moved;held=null;view.controls.enabled=true;if(changed){if(st.shape[moved.id]||moved.nature)all();else{buildPods();drawPanel()}}return}
    if(!downAt||!e||Math.hypot(e.clientX-downAt[0],e.clientY-downAt[1])>5)return;cast(e);const hit=ray.intersectObjects(podGroup.children,true)[0];selected=hit?hit.object.parent.userData.ci:null;selUse=null;paint();readout();
    if(selected!==null)$('pl-detail')&&$('pl-detail').scrollIntoView({block:'nearest'})}};

/* shared with the 'Inside the pods' page: the surveyed sources and the way their level fades */
window.SOUNDSCAPE={SURVEY,RAIL,TRAIN_LEVEL,WALK,SOURCES,BASE,OUTLINE,railLen,alongRail,homeHeading};
PAGES.plot={view,drag,
  show(){paintSite();hudB.innerHTML='<span>Drag the green nests · Shift + drag = height · people stay on the pavement</span>';all()},
  hide(){stopAudio()},
  trackers(){
    const out=[],tag=(at,title,sub)=>out.push({pos:[at[0]*M,at[1]*M,at[2]*M],r:.22,title,sub,small:true});
    if(visible(byId.train))tag([trainPos[0],trainPos[1],0],'TRAIN',TRAIN_LEVEL[st.mode].toFixed(1)+' dB(A) at P1');
    if(visible(byId.metal))tag([...SURVEY.P8.at,1.6],'METALWORK · P8',SURVEY.P8[st.mode==='max'?'max':'avg']+' dB(A)');
    if(visible(byId.logistics))tag([...SURVEY.P3.at,1.6],'LOADING · P3',SURVEY.P3[st.mode==='max'?'max':'avg']+' dB(A)');
    if(visible(byId.street))tag([...SURVEY.P2.at,1.6],'STREET · P2',SURVEY.P2[st.mode==='max'?'max':'avg']+' dB(A)');
    if(visible(byId.eco)&&stats){const b=byId.eco.free[st.eco];let o=0;for(const n of stats.nodes.values())if(n.opened&&n.eco.i===st.eco)o++;tag([b[0],b[1],b[2]],'ECO POD '+(st.eco+1),Math.round(b[2])+' m high · opens '+o+' pods')}
    if(visible(byId.people))tag([...byId.people.free[1]],'PEOPLE · PAVEMENT','position assumed');
    const names=[['PUJADES',[34,86,0]],['ZAMORA',[88,22,0]],['LLULL',[30,-88,0]],['JOAN D’AUSTRIA',[-90,-18,0]]];
    for(const[t,p]of names)out.push({pos:[p[0]*M,p[1]*M,p[2]*M],label:t});
    return out},
  tick(t){moveTrain(t);animateSounds(t);drawWave();if(dirty&&t-last>180){dirty=false;last=t;buildPods()}},
  api:{st,all,ecoRadius,natureAt,onPavement,WALK,SOURCES,SURVEY,loudest,stats:()=>stats,clusters:()=>clusters,toggleAudio}};
if(location.hash==='#plot')show('plot');
resize();
})();
