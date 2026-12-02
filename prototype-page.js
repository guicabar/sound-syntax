"use strict";
/* Prototype section: Simulation and Results share this scene. The printed prototype as a glass grid; the Rhino model holds 3x3x3. Geometry: prototype-geometry.js (from the Rhino model).
   Data format (CSV): run,pod,frequency_hz,level_db                                                         */
(()=>{
if(!window.PROTO){console.error('prototype-geometry.js did not load');return}
const P=window.PROTO,U=1/P.pitch;
const FAC={zigzag:{name:'Zigzag',col:'#FF4F8B'},convex:{name:'Convex',col:'#9A72FF'},spherical:{name:'Spherical',col:'#35D8D0'},concave:{name:'Concave',col:'#FFD45E'}};
const TEST_HZ=[125,250,500,1000,2000]; /* proposed test tones, covering our midterm bands */
const podById=new Map(P.pods.map((p,i)=>[p.id,i]));
let pods=[],byId=new Map(),built='';
const size=()=>[st.nx,st.ny,st.nz];
/* every position of the chosen grid. Inside 3x3x3 it is the pod from the model; beyond that, the model pattern repeats */
function layout(){
  pods=[];byId=new Map();const n=size();
  for(let i=0;i<n[0];i++)for(let j=0;j<n[1];j++)for(let k=0;k<n[2];k++){
    const tpl=podById.get('P'+(i%3)+(j%3)+(k%3)),base=P.pods[tpl],ijk=[i,j,k],id='P'+i+j+k;
    byId.set(id,pods.length);pods.push({id,ijk,tpl,facade:base.facade,faces:base.faces,receiver:base.receiver,repeat:i>2||j>2||k>2,from:base.id,mm:ijk.map((v,a)=>(v-(n[a]-1)/2)*P.pitch)})}}
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

/* ---------------------------------------------------------------- data */
const KEY='sound-sponge-proto-data';
let rows=[];            /* {run,pod,hz,db} */
try{rows=JSON.parse(localStorage.getItem(KEY)||'[]')}catch(e){rows=[]}
const MAX=6;
const st={nx:3,ny:3,nz:3,view:'glass',parts:'all',explode:0,axis:'x',layer:0,box:true,spin:!reduceMotion,filter:null,sel:null,run:null,ref:'',hz:1000,demo:false,message:'',mode:'sim',fac:{},tp:{},facVer:0,sim:false,simSrc:'side'};
layout();
/* the facade type of a pod: the model's, unless we changed it */
/* a slot is empty until we choose what goes in it: a facade type, or a bare pod without facade panels */
const typeOf=i=>st.fac[pods[i].id]||null;
/* which printed pod sits in a slot: the model's, until a layer has been twisted */
const tplOf=i=>st.tp[pods[i].id]??pods[i].tpl;
const sfx=(n,...a)=>{try{window.SFX&&window.SFX[n]&&window.SFX[n](...a)}catch(e){}};
const filled=i=>!!st.fac[pods[i].id];
const nFilled=()=>pods.filter((_,i)=>filled(i)).length;
const TCOL=t=>t==='bare'?'#C9C4B8':t?FAC[t].col:'#8FA3B8';
const TNAME=t=>t==='bare'?'Bare pod':t?FAC[t].name:'Empty';
const modelMix=()=>pods.every((p,i)=>typeOf(i)===p.facade);
const runLabel=()=>{const n=nFilled(),t=new Set(pods.map((_,i)=>typeOf(i)).filter(Boolean));return '3x3x3 '+(n===0?'empty':n===pods.length&&t.size===1?'all '+[...t][0]:modelMix()?'mixed':'custom ('+n+' pods)')};
function demoRows(){const out=[];for(const p of pods)if(st.fac[p.id])for(const hz of TEST_HZ){const[i,j,k]=p.ijk;
  /* depends on position and tone only, never on facade type, so it cannot suggest that one facade works better */
  out.push({run:'placeholder',pod:p.id,hz,db:Math.round((80-i*(4+Math.log2(hz/125)*1.6)-Math.abs(j-(st.ny-1)/2)*1.8-Math.abs(k-(st.nz-1)/2)*1.2)*10)/10})}return out}
const activeRows=()=>st.demo?demoRows():rows;
const runs=()=>[...new Set(activeRows().map(r=>r.run))];
const freqs=()=>{const f=[...new Set(activeRows().map(r=>r.hz))].sort((a,b)=>a-b);return f.length?f:TEST_HZ};
const table=run=>new Map(activeRows().filter(r=>r.run===run).map(r=>[r.pod+'|'+r.hz,r.db]));
function normaliseChoices(){const R=runs();if(!R.includes(st.run))st.run=R[0]||null;if(!R.includes(st.ref)||st.ref===st.run)st.ref='';if(!freqs().includes(st.hz))st.hz=freqs().includes(1000)?1000:freqs()[0]}
/* value shown on each pod: measured level, or change against a reference run */
function values(){const out=new Map();if(!st.run)return out;const A=table(st.run),B=st.ref?table(st.ref):null;
  for(const p of pods){if(!st.fac[p.id])continue;const k=p.id+'|'+st.hz;if(!A.has(k))continue;if(B){if(B.has(k))out.set(p.id,A.get(k)-B.get(k))}else out.set(p.id,A.get(k))}return out}
/* one colour scale for the whole run, so tones can be compared */
function scale(){if(!st.run)return[0,1];const A=table(st.run),B=st.ref?table(st.ref):null,v=[];for(const[k,x]of A){if(!st.fac[k.split('|')[0]])continue;if(B){if(B.has(k))v.push(x-B.get(k))}else v.push(x)}
  if(!v.length)return[0,1];if(B){const m=Math.max(1,...v.map(Math.abs));return[-m,m]}let a=Math.min(...v),b=Math.max(...v);if(b-a<1){a-=.5;b+=.5}return[a,b]}
const RAMP=['#3322A8','#8E2FC4','#E5397F','#FF8A3D','#FFF0A8'],DIVERGE=['#2F8CFF','#62C4FF','#8C8A86','#FF9A4D','#FF4A32'];
function ramp(stops,t){t=clamp(t)*(stops.length-1);const i=Math.min(t|0,stops.length-2);return new THREE.Color(stops[i]).lerp(new THREE.Color(stops[i+1]),t-i)}
function parseCSV(text){
  const lines=text.replace(/^﻿/,'').split(/\r?\n/).filter(l=>l.trim());if(lines.length<2)throw new Error('The file has no data rows.');
  const sep=lines[0].includes(';')?';':lines[0].includes('\t')?'\t':',';
  const head=lines[0].split(sep).map(h=>h.trim().toLowerCase()),col=n=>{const i=head.indexOf(n);if(i<0)throw new Error('Missing column "'+n+'". The first line must be: run,pod,frequency_hz,level_db');return i};
  const ir=col('run'),ip=col('pod'),ih=col('frequency_hz'),il=col('level_db'),fi=head.indexOf('facade'),facs={},sum=new Map();let empty=0,repeats=0;
  for(let n=1;n<lines.length;n++){const c=lines[n].split(sep).map(x=>x.trim().replace(/^"|"$/g,''));if(!c[il]){empty++;continue}
    const num=x=>Number(sep===','?x:String(x).replace(',','.'));
    let pod=(c[ip]||'').toUpperCase();if(/^\d{1,3}$/.test(pod))pod=pod.padStart(3,'0');if(!pod.startsWith('P'))pod='P'+pod;
    const hz=num(c[ih]),db=num(c[il]),run=c[ir]||'run 1';
    if(!/^P[0-2]{3}$/.test(pod))throw new Error('Line '+(n+1)+': unknown pod "'+c[ip]+'". Use P000 to P222: the X, Y and Z positions, counted from 0.');
    if(!(hz>0))throw new Error('Line '+(n+1)+': frequency_hz must be a number above 0.');
    if(!(db>-20&&db<160))throw new Error('Line '+(n+1)+': level_db "'+c[il]+'" is not a believable decibel value.');
    if(fi>=0){const f=(c[fi]||'').toLowerCase();if(FAC[f]||f==='bare')facs[pod]=f}
    const k=JSON.stringify([run,pod,hz]),o=sum.get(k)||{run,pod,hz,total:0,n:0};if(o.n)repeats++;o.total+=db;o.n++;sum.set(k,o)}
  if(!sum.size)throw new Error('No readings found: every level_db cell is empty.');
  return{rows:[...sum.values()].map(o=>({run:o.run,pod:o.pod,hz:o.hz,db:Math.round(o.total/o.n*100)/100})),empty,repeats,facs}}
const templateText=()=>{const L=runLabel();return'run,pod,frequency_hz,level_db,facade\n'+TEST_HZ.map(h=>pods.filter((p,i)=>filled(i)).map(p=>L+','+p.id+','+h+',,'+st.fac[p.id]).join('\n')).filter(Boolean).join('\n')+'\n'};

/* ---------------------------------------------------------------- scene */
const view=makeView([5.2,3.9,6.2],[0,-.2,0]);
const bytes=b=>Uint8Array.from(atob(b),c=>c.charCodeAt(0)).buffer;
const geos=P.geos.map(g=>{const q=new Int16Array(bytes(g.p)),pos=new Float32Array(q.length),G=new THREE.BufferGeometry();for(let i=0;i<q.length;i++)pos[i]=q[i]*.01*U;
  G.setAttribute('position',new THREE.BufferAttribute(pos,3));G.setIndex(new THREE.BufferAttribute(new Uint16Array(bytes(g.i)),1));G.computeBoundingBox();return G});
const VERT=`attribute vec3 tint;attribute float alpha;varying vec3 vT;varying float vA;varying vec3 vV;
void main(){vT=tint;vA=alpha;vec4 mv=modelViewMatrix*instanceMatrix*vec4(position,1.0);vV=-mv.xyz;gl_Position=projectionMatrix*mv;}`;
const FRAG=`uniform float solid;varying vec3 vT;varying float vA;varying vec3 vV;
void main(){vec3 n=normalize(cross(dFdx(vV),dFdy(vV)));vec3 v=normalize(vV);float f=1.0-abs(dot(n,v));
 float key=max(dot(n,normalize(vec3(-0.45,0.75,0.55))),0.0);
 if(solid>0.5){gl_FragColor=vec4(vT*(0.38+0.62*key)+pow(f,3.0)*0.10,1.0);if(vA<0.5)discard;}
 else{float rim=pow(f,2.2);vec3 c=vT*(0.28+0.36*key+1.05*rim)+vec3(1.0)*pow(key,14.0)*0.18;gl_FragColor=vec4(c,vA*(0.18+0.62*rim));}}`;
const glass=new THREE.ShaderMaterial({vertexShader:VERT,fragmentShader:FRAG,uniforms:{solid:{value:0}},transparent:true,depthWrite:false,side:THREE.DoubleSide,blending:THREE.AdditiveBlending});
const solid=new THREE.ShaderMaterial({vertexShader:VERT,fragmentShader:FRAG,uniforms:{solid:{value:1}},side:THREE.DoubleSide});
glass.extensions.derivatives=solid.extensions.derivatives=true;glass.shared=solid.shared=true;
/* parts of each pod in the model, plus one rod per direction used to join any two neighbours */
const partOf=([g,pid,kind,axis,role,face,ftype,wire])=>{const c=geos[g].boundingBox.getCenter(new THREE.Vector3()),a=[Math.abs(c.x),Math.abs(c.y),Math.abs(c.z)],m=a.indexOf(Math.max(...a)),out=new THREE.Vector3();out.setComponent(m,Math.sign(c.getComponent(m)));
  return{g,kind,axis,role,face,ftype,wire,centre:c,out,len:geos[g].boundingBox.getSize(new THREE.Vector3())}};
const modelParts=P.pods.map(()=>[]),rods={};
for(const e of P.inst){const[,pid,kind,axis]=e,part=partOf(e);if(kind==='dowel'){if(pid==='000')rods[axis]=part}else modelParts[podById.get('P'+pid)].push(part)}
/* one facade panel of every type for every face, so any pod can wear any type */
const libF={};for(const e of P.inst){if(e[2]!=='facade')continue;const part=partOf(e),k=part.face+'|'+part.wire;(libF[e[6]]=libF[e[6]]||{});if(!libF[e[6]][k])libF[e[6]][k]=part}
window.PROTOKIT={P,U,geos,FAC,libF,modelParts,rods,podById,partOf};
for(const g of geos)g.userData.cached=true;
let meshes=[];
function buildMeshes(lite,keep){
  for(const m of meshes){view.root.remove(m);m.geometry.dispose()}meshes=[];
  const batches=geos.map(()=>[]);
  pods.forEach((p,i)=>{
    if(!filled(i))return;const type=typeOf(i);
    for(const part of modelParts[tplOf(i)]){if(lite&&i!==keep&&part.kind!=='facade')continue;let use=part;
      if(part.kind==='facade'){if(type==='bare')continue;if(part.ftype!==type){const alt=(libF[type]||{})[part.face+'|'+part.wire];if(alt)use=alt}}
      batches[use.g].push({...use,pod:i})}
    for(const axis of'XYZ'){const j=p.ijk.slice();j['XYZ'.indexOf(axis)]++;const nb=byId.get('P'+j.join(''));if(nb!==undefined&&filled(nb))batches[rods[axis].g].push({...rods[axis],pod:i})}});
  batches.forEach((list,g)=>{if(!list.length)return;const G=geos[g].clone(),n=list.length;G.setAttribute('tint',new THREE.InstancedBufferAttribute(new Float32Array(n*3),3));G.setAttribute('alpha',new THREE.InstancedBufferAttribute(new Float32Array(n),1));
    const m=new THREE.InstancedMesh(G,glass,n);m.frustumCulled=false;m.userData.list=list;view.root.add(m);meshes.push(m)})}
/* soft light inside each pod, like glowing glass */
const glowTex=(()=>{const c=document.createElement('canvas');c.width=c.height=128;const x=c.getContext('2d'),g=x.createRadialGradient(64,64,0,64,64,64);g.addColorStop(0,'rgba(255,255,255,1)');g.addColorStop(.25,'rgba(255,255,255,.55)');g.addColorStop(1,'rgba(255,255,255,0)');x.fillStyle=g;x.fillRect(0,0,128,128);return new THREE.CanvasTexture(c)})();
const coreGeo=new THREE.BoxGeometry(.2,.2,.2),proxyGeo=new THREE.BoxGeometry(.68,.68,.68),edgeGeo=new THREE.EdgesGeometry(new THREE.BoxGeometry(.45,.45,.45));
let lights=[];
function buildLights(){
  for(const l of lights){view.root.remove(l.g);l.sprite.material.dispose();l.core.material.dispose();l.edge.material.dispose();l.proxy.material.dispose()}
  lights=pods.map((p,i)=>{const g=new THREE.Group(),mk=o=>new THREE.MeshBasicMaterial(Object.assign({transparent:true,depthWrite:false,blending:THREE.AdditiveBlending},o));
    const sprite=new THREE.Sprite(new THREE.SpriteMaterial({map:glowTex,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending}));sprite.scale.setScalar(1.25);
    const core=new THREE.Mesh(coreGeo,mk()),edge=new THREE.LineSegments(edgeGeo,new THREE.LineBasicMaterial({transparent:true,depthWrite:false,blending:THREE.AdditiveBlending}));
    const proxy=new THREE.Mesh(proxyGeo,new THREE.MeshBasicMaterial({visible:false}));proxy.userData.pod=i;g.add(sprite,core,edge,proxy);view.root.add(g);return{g,sprite,core,edge,proxy}})}
/* large grids draw only the facades (and the chosen pod in full), so the page stays usable */
const isLite=()=>pods.length>45&&st.parts!=='cores';
function ensureBuilt(){const lite=isLite(),key=size().join()+'|'+lite+'|'+(lite?st.sel:'')+'|'+st.facVer;if(key===built)return;const gridChanged=built.split('|')[0]!==size().join();built=key;if(gridChanged)buildLights();buildMeshes(lite,st.sel)}
/* the real box was drawn for 3x3x3; smaller grids sit on its floor, larger ones don't fit */
const boxFits=()=>st.nx<=3&&st.ny<=3&&st.nz<=3;
const boxGroup=new THREE.Group();view.root.add(boxGroup);
{const a=P.box.min,b=P.box.max,s=[0,1,2].map(i=>(b[i]-a[i])*U),mid=[0,1,2].map(i=>(a[i]+b[i])/2*U),geo=new THREE.BoxGeometry(...s);
 const shell=new THREE.Mesh(geo,new THREE.MeshBasicMaterial({color:0x9fb4c8,transparent:true,opacity:.035,depthWrite:false,side:THREE.DoubleSide}));
 const wire=new THREE.LineSegments(new THREE.EdgesGeometry(geo),new THREE.LineBasicMaterial({color:0xcfd8e0,transparent:true,opacity:.45}));shell.position.set(...mid);wire.position.set(...mid);boxGroup.add(shell,wire)}

const visiblePod=i=>st.layer===0||pods[i].ijk['xyz'.indexOf(st.axis)]===st.layer-1;
const spread=()=>1+st.explode*1.15;
const slotPos=i=>{const s=spread(),m=pods[i].mm;return new THREE.Vector3(m[0]*U*s,m[1]*U*s,m[2]*U*s)};
/* twist: one layer turns 90 degrees about an axis, like a Rubik's cube. While it turns, its pods orbit the axis and spin with it */
const AXV=[new THREE.Vector3(1,0,0),new THREE.Vector3(0,1,0),new THREE.Vector3(0,0,1)];
let anim=null,queue=[],hist=[],pendingSolve=false;
const quat=new Map();   /* slot id -> orientation of the pod now in that slot */
const inAnim=i=>!!anim&&pods[i].ijk[anim.axis]===anim.layer;
const ease=t=>t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2;
const animAngle=()=>anim?anim.dir*Math.PI/2*ease(Math.min(1,anim.t)):0;
const podPos=i=>{const p=slotPos(i);if(inAnim(i))p.applyAxisAngle(AXV[anim.axis],animAngle());return p};
const podQuat=i=>{const q=(quat.get(pods[i].id)||new THREE.Quaternion()).clone();if(inAnim(i))q.premultiply(new THREE.Quaternion().setFromAxisAngle(AXV[anim.axis],animAngle()));return q};
let current={vals:new Map(),range:[0,1]},openAmt=0;
function podColour(i){const p=pods[i];
  if(!filled(i))return{c:new THREE.Color('#8FA3B8'),level:0,has:false};
  if(st.view==='data'){if(!current.vals.has(p.id))return{c:new THREE.Color('#4A4D55'),level:0,has:false};const[a,b]=current.range,t=(current.vals.get(p.id)-a)/(b-a);
    return{c:ramp(st.ref?DIVERGE:RAMP,t),level:st.ref?Math.abs(t-.5)*2:t,has:true}}
  return{c:new THREE.Color(TCOL(typeOf(i))),level:.55,has:true}}
const dimmed=i=>!visiblePod(i)||(st.filter&&filled(i)&&typeOf(i)!==st.filter)||(st.sel!==null&&st.openOnly&&st.sel!==i);
function paint(){
  ensureBuilt();current={vals:values(),range:scale()};
  const isSolid=st.view==='solid',colours=pods.map((_,i)=>podColour(i)),M=new THREE.Matrix4(),T=new THREE.Matrix4(),S=new THREE.Matrix4(),s=spread();
  const grey=new THREE.Color(isSolid?'#CFC9BD':'#9AA6B8'),dark=new THREE.Color('#5B574F'),rod=new THREE.Color(isSolid?'#BDB8AD':'#AFC4DD');
  const rots=pods.map((_,i)=>new THREE.Matrix4().makeRotationFromQuaternion(podQuat(i)));
  for(const m of meshes){m.material=isSolid?solid:glass;const tint=m.geometry.attributes.tint,alpha=m.geometry.attributes.alpha;
    m.userData.list.forEach((e,k)=>{const i=e.pod,pos=e.kind==='dowel'?slotPos(i):podPos(i);let c,a,show=true;
      if(e.kind==='facade'){c=colours[i].c;a=isSolid?1:.58;show=st.parts!=='cores'}
      else if(e.kind==='core'){c=isSolid?grey:colours[i].c;a=isSolid?1:(st.parts==='cores'?.2:.06);show=st.parts!=='facades'}
      else if(e.kind==='sensor'){c=isSolid?dark:grey;a=isSolid?1:.3;show=st.parts!=='facades'}
      else{c=rod;a=isSolid?1:.2;const j=pods[i].ijk.slice();j['XYZ'.indexOf(e.axis)]++;const other=byId.get('P'+j.join(''));show=st.parts!=='facades'&&other!==undefined&&!dimmed(other)&&!inAnim(i)&&!inAnim(other)}
      if(dimmed(i)){a=isSolid?0:a*.07;if(e.kind!=='facade')show=false}
      else if(st.sel!==null&&st.sel!==i&&!isSolid)a*=.17;
      else if(st.sel===i&&!isSolid&&e.kind!=='dowel')a=Math.min(1,a*(e.kind==='facade'?1.3:4));
      M.makeTranslation(pos.x,pos.y,pos.z);if(e.kind!=='dowel')M.multiply(rots[i]);
      if(e.kind==='dowel'){ /* rods stretch so they stay attached when the cube opens */
        const ax='XYZ'.indexOf(e.axis),len=e.len.getComponent(ax),f=(len+(s-1))/len,v=e.centre.clone();v.setComponent(ax,v.getComponent(ax)+(s-1)/2);
        const sc=new THREE.Vector3(1,1,1);sc.setComponent(ax,f);M.multiply(T.makeTranslation(v.x,v.y,v.z)).multiply(S.makeScale(sc.x,sc.y,sc.z)).multiply(T.makeTranslation(-e.centre.x,-e.centre.y,-e.centre.z))}
      else if(e.kind==='facade'&&st.sel===i&&openAmt>0)M.multiply(T.makeTranslation(e.out.x*.2*openAmt,e.out.y*.2*openAmt,e.out.z*.2*openAmt));
      if(!show)M.makeScale(0,0,0);
      m.setMatrixAt(k,M);tint.setXYZ(k,c.r,c.g,c.b);alpha.setX(k,a)});
    m.instanceMatrix.needsUpdate=true;tint.needsUpdate=true;alpha.needsUpdate=true}
  lights.forEach((l,i)=>{const{c,level,has}=colours[i],off=dimmed(i);l.g.position.copy(podPos(i));l.g.quaternion.copy(podQuat(i));
    const glow=isSolid||off||!has?0:(st.view==='data'?.08+.45*level:.30)*(st.sel===i?1.5:st.sel!==null?.3:1)*(st.parts==='facades'?.45:1);
    l.sprite.material.color.copy(c);l.sprite.material.opacity=glow*.38;l.core.material.color.copy(c);l.core.material.opacity=glow*.55;l.core.visible=l.sprite.visible=glow>0;l.baseS=glow*.38;l.baseC=glow*.55;l.col=c.clone();
    l.edge.material.color.copy(c);l.edge.scale.setScalar(filled(i)?1:1.9);l.edge.material.opacity=!filled(i)?(off?0:st.sel===i?1:.62):(isSolid||off?0:.38)});
  view.root.scale.setScalar(Math.min(1.12,3.25/Math.max(st.nx,st.ny,st.nz+.6))/(1+st.explode*.72));
  boxGroup.position.set(...size().map(n=>(1-(n-1)/2)*(1+st.explode*1.15)));boxGroup.visible=st.box&&boxFits()&&st.explode<.02;hud()}

/* ---------------------------------------------------------------- overlay: frame + trackers */
const NS='http://www.w3.org/2000/svg',ov=document.createElementNS(NS,'svg');ov.id='proto-ov';stage.appendChild(ov);
const dock=document.createElement('div');dock.id='proto-dock';stage.appendChild(dock);
const fmt=v=>st.ref?(v>0?'+':'')+v.toFixed(1)+' dB':v.toFixed(1)+' dB';
function drawOverlay(){
  const w=stage.clientWidth,h=stage.clientHeight,free=w-panelWidth();ov.setAttribute('viewBox','0 0 '+w+' '+h);
  const L=Math.round(free*.1),R=Math.round(free*.9),T=78,B=h-(dock.offsetHeight||90)-24;let s='';
  for(const[x,y]of[[L,T],[R,T],[L,B],[R,B]])s+=`<path d="M${x-9} ${y}H${x+9}M${x} ${y-9}V${y+9}" class="fr"/>`;
  for(let x=L+22,n=1;x<R-14;x+=12,n++)s+=`<path d="M${x} ${T}v${n%5?4:8}M${x} ${B}v-${n%5?4:8}" class="tk"/>`;
  view.root.updateMatrixWorld();
  const proj=i=>{const v=view.root.localToWorld(podPos(i)),d=v.distanceTo(view.camera.position);v.project(view.camera);return{x:(v.x+1)/2*w,y:(1-v.y)/2*h,r:clamp(2.1/d,.1,.9)*h*.075}};
  if(st.view==='data'&&current.vals.size&&(st.layer>0||st.explode>.45||st.nz===1)&&pods.length<=64)pods.forEach((p,i)=>{if(dimmed(i)||!current.vals.has(p.id)||st.sel===i)return;const q=proj(i);s+=`<text x="${q.x}" y="${q.y+4}" class="val" text-anchor="middle">${fmt(current.vals.get(p.id))}</text>`});
  if(st.sel!==null){const p=pods[st.sel],q=proj(st.sel),r=Math.max(24,q.r*1.5),c=r*.35,right=q.x<free*.56,lx=right?Math.min(R-180,q.x+r+70):Math.max(L+180,q.x-r-70),ly=Math.max(T+34,q.y-r-26);
    s+=`<path class="br" d="M${q.x-r} ${q.y-r+c}v${-c}h${c}M${q.x+r-c} ${q.y-r}h${c}v${c}M${q.x+r} ${q.y+r-c}v${c}h${-c}M${q.x-r+c} ${q.y+r}h${-c}v${-c}"/>`;
    s+=`<path class="ld" d="M${q.x+(right?r:-r)} ${q.y-r}L${lx} ${ly}h${right?150:-150}"/><text x="${lx+(right?6:-6)}" y="${ly-8}" class="tag" text-anchor="${right?'start':'end'}">${p.id} · ${TNAME(typeOf(st.sel)).toUpperCase()}</text>`;
    s+=`<text x="${lx+(right?6:-6)}" y="${ly+20}" class="sub" text-anchor="${right?'start':'end'}">${st.view==='data'&&current.vals.has(p.id)?fmt(current.vals.get(p.id))+' at '+st.hz+' Hz'+(st.demo?' (placeholder)':''):(filled(st.sel)?'sensor on face '+(p.receiver||'?'):'empty slot: choose its façade')}</text>`}
  ov.innerHTML=s}
function hud(){
  const nF=nFilled();
  hudL.innerHTML=`<div class="pk">${st.mode==='results'?'Results':'Simulation'} ${size().join(' × ')}</div><div class="ps">${nF} of ${pods.length} slots filled · ${Math.round(P.pitch)} mm grid</div>`;
  if(st.view!=='data'){if(!nF){hudR.innerHTML='<div class="pk">Empty grid</div><div class="ps">Click a slot to choose its façade</div>';return}hudR.innerHTML=`<div class="pkey">${Object.entries(FAC).map(([k,f])=>`<span><i style="background:${f.col}"></i>${f.name} ${pods.filter((p,i)=>typeOf(i)===k).length}</span>`).join('')}</div>`;return}
  if(!st.run){hudR.innerHTML='<div class="pk">No measurements yet</div><div class="ps">The test has not been run. Pods stay grey until data is loaded.</div>';return}
  const[a,b]=current.range;hudR.innerHTML=`${st.demo?'<div class="warn">PLACEHOLDER DATA · NOT MEASURED</div>':''}<div class="pk">${st.hz} Hz</div><div class="ps">${st.ref?esc(st.run)+' minus '+esc(st.ref):'run: '+esc(st.run)} · ${current.vals.size} of ${pods.length} pods</div><div class="ramp" style="background:linear-gradient(90deg,${(st.ref?DIVERGE:RAMP).join(',')})"></div><div class="rl"><span>${st.ref?'quieter ':''}${a.toFixed(0)} dB</span><span>${st.ref?'louder ':''}${b>0&&st.ref?'+':''}${b.toFixed(0)} dB</span></div>`}

/* ---------------------------------------------------------------- controls */
const opt=(group,val,label,on)=>`<button class="tx" data-${group}="${val}" aria-pressed="${on}">${label}</button>`;
function drawDock(){
  const res=st.mode==='results';
  dock.innerHTML=(res?'':`<div class="grp"><button class="tx sim" id="x-sim" aria-pressed="${st.sim}">${st.sim?'■ Stop':'▶ Simulate'}</button></div>
  <div class="grp"><b>View</b>${opt('view','glass','Glass',st.view==='glass')}${opt('view','solid','Print',st.view==='solid')}</div>
  <div class="grp"><b>Parts</b>${opt('parts','all','All',st.parts==='all')}${opt('parts','facades','Facades',st.parts==='facades')}${opt('parts','cores','Cores',st.parts==='cores')}</div>`)+`
  <div class="grp"><b>Open</b><input type="range" id="x-explode" min="0" max="1" step="0.01" value="${st.explode}" aria-label="Open the grid"></div>
  <div class="grp"><b>Slice</b>${['x','y','z'].map(a=>opt('axis',a,a.toUpperCase(),st.axis===a)).join('')}<span class="sepr"></span>${[...Array(size()['xyz'.indexOf(st.axis)]+1).keys()].map(n=>opt('layer',n,n||'All',st.layer===n)).join('')}</div>
  <div class="grp">${boxFits()?opt('flag','box','Box',st.box):'<button class="tx" disabled title="The real box fits up to 3 × 3 × 3">Box</button>'}${opt('flag','spin','Spin',st.spin)}<button class="tx" id="x-reset">Reset</button></div>`;
  dock.querySelectorAll('button').forEach(b=>b.onclick=()=>{const d=b.dataset;
    if(b.id==='x-sim'){toggleSim();return}
    if(b.id==='x-reset'){Object.assign(st,{parts:'all',explode:0,layer:0,filter:null,sel:null,openOnly:false});view.camera.position.set(5.2,3.9,6.2);view.controls.target.set(0,-.2,0);fly=0;refresh();return}
    if(d.view)st.view=d.view;if(d.parts)st.parts=d.parts;if(d.axis){st.axis=d.axis;if(!st.layer)st.layer=1;if(st.layer>size()['xyz'.indexOf(st.axis)])st.layer=1}if(d.layer!==undefined)st.layer=+d.layer;if(d.flag)st[d.flag]=!st[d.flag];refresh()});
  $('x-explode').oninput=e=>{st.explode=+e.target.value;paint()}}
/* ---- the selected pod: its facade can be swapped */
function podInspector(withSwap){
  const i=st.sel;if(i===null)return withSwap?'<p>Click a slot in the grid to choose what goes in it.</p>':'<p>Click a pod to see its readings.</p>';
  const p=pods[i],F=freqs(),A=st.run?table(st.run):new Map(),vals=F.map(h=>A.get(p.id+'|'+h)),have=vals.filter(v=>v!==undefined),lo=Math.min(...have,0),hi=Math.max(...have,1),t=typeOf(i);
  const choices=withSwap?`<h3>${t?'Change this slot':'Fill this slot'}</h3><div class="row">${Object.entries(FAC).map(([k,f])=>`<button class="tx" data-swap="${k}" aria-pressed="${t===k}"><i class="sw" style="background:${f.col}"></i>${f.name}</button>`).join('')}<button class="tx" data-swap="bare" aria-pressed="${t==='bare'}"><i class="sw" style="background:#C9C4B8"></i>Bare pod</button>${t?'<button class="tx" data-swap="">Empty</button>':''}</div>`:'';
  const pos=`<tr><td>Position X · Y · Z</td><td class="r">${p.ijk.map(v=>v+1).join(' · ')}</td></tr>`;
  if(!t)return`<div class="pid" style="color:#8FA3B8">${p.id}</div><table><tr><td>Slot</td><td class="r">Empty</td></tr>${pos}</table>${choices}<div class="row" style="margin-top:10px"><button class="tx" id="x-close">Close</button></div>`;
  return`<div class="pid" style="color:${TCOL(t)}">${p.id}</div><table>
    <tr><td>Façade</td><td class="r">${t==='bare'?'None, bare pod':TNAME(t)}</td></tr>${pos}<tr><td>Sensor on face</td><td class="r">${p.receiver||'not in model'}</td></tr></table>${choices}
    <h3>${st.demo?'Placeholder readings':'Readings'}${st.run?' · '+esc(st.run):''}</h3>${have.length?F.map((h,k)=>`<div class="mrow"><span>${h} Hz</span><i><u style="width:${vals[k]===undefined?0:clamp((vals[k]-lo)/(hi-lo||1))*100}%"></u></i><span>${vals[k]===undefined?'–':vals[k].toFixed(1)+' dB'}</span></div>`).join(''):'<p>Not measured yet.</p>'}
    <div class="row" style="margin-top:10px"><button class="tx" id="x-only" aria-pressed="${!!st.openOnly}">Show only this pod</button><button class="tx" id="x-close">Close</button></div>`}
function bindInspector(){
  panel.querySelectorAll('[data-swap]').forEach(b=>b.onclick=()=>setFacade([pods[st.sel].id],b.dataset.swap||null));
  if($('x-only')){$('x-only').onclick=()=>{st.openOnly=!st.openOnly;refresh()};$('x-close').onclick=()=>select(null)}}
function setFacade(ids,type){sfx('fill',type);for(const id of ids){if(byId.get(id)===undefined)continue;if(type)st.fac[id]=type;else delete st.fac[id]}st.facVer++;refresh()}
/* shuffle: every slot gets a facade, with the same counts as our model (7 zigzag, 7 convex, 7 spherical, 6 concave) */
function shuffle(){sfx('shuffle');const t=[];for(const[k,n]of[['zigzag',7],['convex',7],['spherical',7],['concave',6]])for(let c=0;c<n;c++)t.push(k);
  for(let a=t.length-1;a>0;a--){const b=Math.floor(Math.random()*(a+1));[t[a],t[b]]=[t[b],t[a]]}
  st.fac={};pods.forEach((q,i)=>{st.fac[q.id]=t[i]});st.facVer++;st.sel=null;st.openOnly=false;refresh()}
/* fill one vertical 3x3x1 wall (all pods with the same Y: it runs along the sound, from the near side to the far side) with one type, a shuffled mix, or empty. Starts at the centre */
const fillY=()=>st.fillY??Math.floor((st.ny-1)/2);
function layerIds(){const y=fillY();return pods.filter(q=>q.ijk[1]===y).map(q=>q.id)}
function fillLayer(type){const ids=layerIds();
  if(type==='shuffle'){sfx('shuffle');const t=['zigzag','convex','spherical','concave','zigzag','convex','spherical','concave',['zigzag','convex','spherical','concave'][Math.floor(Math.random()*4)]];
    for(let a=t.length-1;a>0;a--){const b=Math.floor(Math.random()*(a+1));[t[a],t[b]]=[t[b],t[a]]}
    ids.forEach((id,n)=>{st.fac[id]=t[n]});st.facVer++;refresh();return}
  st.sel=null;st.openOnly=false;setFacade(ids,type||null)}
function fillModel(){st.fac={};pods.forEach(q=>{st.fac[q.id]=q.facade});st.facVer++;refresh()}
function clearGrid(){st.fac={};st.facVer++;st.sel=null;st.openOnly=false;refresh()}

/* ---- twist a layer like a Rubik's cube. The pods in the layer travel to new slots with their façades and keep their turn */
const SIDE=[[1,2],[2,0],[0,1]]; /* the two other axes of each axis, in right-handed order */
const okAxis=a=>{const n=size(),[b,c]=SIDE[a];return n[b]===n[c]&&n[b]>1};
const axes=()=>[0,1,2].filter(okAxis);
const twAxis=()=>{const A=axes();return A.includes(st.twAxis)?st.twAxis:(A[0]??0)};
const twLayer=()=>Math.min(st.twLayer??Math.floor((size()[twAxis()]-1)/2),size()[twAxis()]-1);
const busy=()=>!!anim||queue.length>0||pendingSolve;
function twist(axis,layer,dir,o={}){if(!okAxis(axis)||st.mode!=='sim')return false;queue.push({axis,layer,dir,rec:o.rec!==false,fast:!!o.fast});return true}
function applyMove(m){
  const[b,c]=SIDE[m.axis],N=size()[b],ids=pods.filter(p=>p.ijk[m.axis]===m.layer),R=new THREE.Quaternion().setFromAxisAngle(AXV[m.axis],m.dir*Math.PI/2),moved=[];
  for(const p of ids){const i=p.ijk[b],j=p.ijk[c],t=p.ijk.slice();t[b]=m.dir>0?N-1-j:j;t[c]=m.dir>0?i:N-1-i;
    moved.push({to:'P'+t.join(''),fac:st.fac[p.id],tp:tplOf(byId.get(p.id)),q:(quat.get(p.id)||new THREE.Quaternion()).clone().premultiply(R).normalize()})}
  for(const p of ids)delete st.fac[p.id];
  for(const o of moved){if(o.fac)st.fac[o.to]=o.fac;st.tp[o.to]=o.tp;quat.set(o.to,o.q)}}
function twistStep(dt){
  if(!anim&&!queue.length&&pendingSolve){pendingSolve=false;const h=hist.slice().reverse();hist=[];h.forEach((m,k)=>queue.push({axis:m.axis,layer:m.layer,dir:-m.dir,rec:false,fast:true,finale:k===h.length-1?'solve':null}))}
  if(!anim&&queue.length){let m=queue.shift();
    if(m.undo){const h=hist.pop();if(!h)return;m={axis:h.axis,layer:h.layer,dir:-h.dir,rec:false,sound:'undo'}}
    anim={...m,t:0,dur:reduceMotion?60:(m.fast||queue.length>1)?190:460};st.sel=null;st.openOnly=false;sfx('twist',m.axis,m.layer,m.dir)}
  if(!anim)return;
  anim.t+=dt/anim.dur;
  if(anim.t>=1){const m=anim;anim.t=1;applyMove(m);if(m.rec)hist.push({axis:m.axis,layer:m.layer,dir:m.dir});anim=null;st.facVer++;sfx('thud');if(m.finale==='solve')setTimeout(()=>sfx('solve'),120);refresh()}
  else paint()}
function undo(){if(hist.length||busy()){queue.push({undo:true});sfx('undo')}}
function solve(){if(!hist.length&&!busy())return;queue.length=0;pendingSolve=true}
function scramble(){const A=axes();if(!A.length)return;sfx('scramble');let prev=null;
  for(let k=0;k<14;k++){let m;do{const a=A[Math.floor(Math.random()*A.length)];m={axis:a,layer:Math.floor(Math.random()*size()[a]),dir:Math.random()<.5?-1:1}}while(prev&&m.axis===prev.axis&&m.layer===prev.layer&&m.dir===-prev.dir);prev=m;twist(m.axis,m.layer,m.dir,{fast:true})}}
function resetTwist(){st.tp={};quat.clear();hist=[];queue.length=0;anim=null;pendingSolve=false}
/* a drag on a pod turns the layer that moves the pod along the drag: try each layer and direction, keep the best match on screen */
function dragTwist(i,dx,dy){const r=canvas.getBoundingClientRect();view.root.updateMatrixWorld();
  const scr=v=>{const w=view.root.localToWorld(v.clone()).project(view.camera);return[(w.x+1)/2*r.width,(1-w.y)/2*r.height]};
  const p=podPos(i),s0=scr(p),len=Math.hypot(dx,dy)||1;let best=null,bs=.4;
  for(const a of axes())for(const dir of[-1,1]){const v=new THREE.Vector3().crossVectors(AXV[a],p).multiplyScalar(dir);if(v.length()<1e-3)continue;
    const s1=scr(p.clone().add(v.setLength(.3))),ex=s1[0]-s0[0],ey=s1[1]-s0[1],l=Math.hypot(ex,ey);if(l<5)continue;
    const sc=(ex*dx+ey*dy)/(l*len);if(sc>bs){bs=sc;best={axis:a,layer:pods[i].ijk[a],dir}}}
  return best}
function drawPanel(){normaliseChoices();if(st.mode==='results')return drawResultsPanel();
  const here=filled(byId.get('P111')),nF=nFilled(),nB=pods.filter((_,i)=>typeOf(i)==='bare').length;
  const mix=Object.entries(FAC).map(([k,f])=>[f.name.toLowerCase(),pods.filter((q,i)=>typeOf(i)===k).length]).filter(x=>x[1]).map(x=>x[1]+' '+x[0]).concat(nB?[nB+' bare']:[]).join(', ');
  panel.innerHTML=`<h2>Pods in the box</h2><p>The printed 3 × 3 × 3 grid inside our soundproofing box. It starts empty: click a slot to choose what goes in it.</p>
  <h3>Fill the grid</h3><div class="row"><button class="tx" id="g-shuffle">Shuffle</button><button class="tx" id="g-model">Model’s mix</button><button class="tx" id="g-clear"${nF?'':' disabled'}>Clear</button></div>
  <div class="row">${Object.entries(FAC).map(([k,f])=>`<button class="tx" data-all="${k}">All ${f.name}</button>`).join('')}<button class="tx" data-all="bare">All bare</button></div>
  <h3>Fill a vertical wall of 9</h3><div class="row">${[...Array(st.ny).keys()].map(y=>`<button class="tx" data-fy="${y}" aria-pressed="${fillY()===y}">${y===Math.floor((st.ny-1)/2)?"Centre":y===0?"Side Y1":y===st.ny-1?"Side Y"+st.ny:"Y"+(y+1)}</button>`).join('')}</div>
  <div class="row">${Object.entries(FAC).map(([k,f])=>`<button class="tx" data-lay="${k}"><i class="sw" style="background:${f.col}"></i>${f.name}</button>`).join('')}<button class="tx" data-lay="bare"><i class="sw" style="background:#C9C4B8"></i>Bare</button><button class="tx" data-lay="shuffle">Shuffle layer</button><button class="tx" data-lay="">Empty layer</button></div>
  <p><b style="color:var(--fg)">${nF} of 27 slots filled</b>${mix?': '+mix:''}. Shuffle fills all 27 at random, with the same counts as our model.</p>
  <h3>Twist like a cube</h3><p>Drag a pod sideways to turn its layer. Or choose a layer and turn it. Each turn plays a note.</p>
  <div class="row">${[0,1,2].map(a=>`<button class="tx" data-tax="${a}" aria-pressed="${twAxis()===a}"${okAxis(a)?'':' disabled title="This axis needs a square cross-section"'}>${'XYZ'[a]} · ${['along the sound','across','up'][a]}</button>`).join('')}</div>
  <div class="row">${[...Array(size()[twAxis()]).keys()].map(l=>`<button class="tx" data-tlay="${l}" aria-pressed="${twLayer()===l}">Layer ${l+1}</button>`).join('')}</div>
  <div class="row"><button class="tx" data-turn="-1"${axes().length?'':' disabled'}>↺ Turn left</button><button class="tx" data-turn="1"${axes().length?'':' disabled'}>↻ Turn right</button></div>
  <div class="row"><button class="tx" id="t-scr"${axes().length?'':' disabled'}>Scramble</button><button class="tx" id="t-undo"${hist.length?'':' disabled'}>Undo${hist.length?' ('+hist.length+')':''}</button><button class="tx" id="t-solve"${hist.length?'':' disabled'}>Solve</button></div>
  <h3>Slot</h3>${podInspector(true)}
  <h3>Simulate</h3><div class="row"><button class="tx sim" id="p-sim" aria-pressed="${st.sim}">${st.sim?'■ Stop':'▶ Simulate'}</button></div>
  <div class="row"><button class="tx" data-src="side" aria-pressed="${st.simSrc==='side'}">From one side of the box</button><button class="tx" data-src="buzzer" aria-pressed="${st.simSrc==='buzzer'}"${here?'':' disabled title="Fill the centre slot P111 first"'}>From the buzzer pod P111</button></div>
  <p>White particles travel from the source through the grid and flow around the pods. Sensors light up as particles pass. This is an illustration of the test. It is not calculated from acoustics, and the façades do not change how the particles move.</p>
  <h3>Highlight a type</h3><div class="row">${Object.entries(FAC).map(([k,f])=>`<button class="tx" data-fac="${k}" aria-pressed="${st.filter===k}"><i class="sw" style="background:${f.col}"></i>${f.name} ${pods.filter((q,i)=>typeOf(i)===k).length}</button>`).join('')}</div>
  <div class="note">Geometry: our Rhino model, 22_Matrix_In_Box. The glass look is a screen effect, not the print material. Each arrangement is a different test run, so give each run its own name. Visual direction inspired by DAO’s Pandora (be-of-dao.com).</div>`;
  $('p-sim').onclick=toggleSim;panel.querySelectorAll('[data-src]').forEach(b=>b.onclick=()=>{st.simSrc=b.dataset.src;resetParticles();drawPanel()});
  panel.querySelectorAll('[data-fac]').forEach(b=>b.onclick=()=>{st.filter=st.filter===b.dataset.fac?null:b.dataset.fac;st.openOnly=false;refresh()});
  panel.querySelectorAll('[data-all]').forEach(b=>b.onclick=()=>setFacade(pods.map(q=>q.id),b.dataset.all));
  panel.querySelectorAll('[data-fy]').forEach(b=>b.onclick=()=>{st.fillY=+b.dataset.fy;drawPanel()});
  panel.querySelectorAll('[data-lay]').forEach(b=>b.onclick=()=>fillLayer(b.dataset.lay));
  panel.querySelectorAll('[data-tax]').forEach(b=>b.onclick=()=>{st.twAxis=+b.dataset.tax;drawPanel()});
  panel.querySelectorAll('[data-tlay]').forEach(b=>b.onclick=()=>{st.twLayer=+b.dataset.tlay;drawPanel()});
  panel.querySelectorAll('[data-turn]').forEach(b=>b.onclick=()=>twist(twAxis(),twLayer(),+b.dataset.turn));
  $('t-scr').onclick=scramble;$('t-undo').onclick=undo;$('t-solve').onclick=solve;
  $('g-shuffle').onclick=shuffle;$('g-model').onclick=fillModel;$('g-clear').onclick=clearGrid;
  bindInspector()}

/* ---- results */
function resultStats(){
  if(!st.run)return null;const A=table(st.run),B=st.ref?table(st.ref):null,F=freqs();
  const val=(pid,hz)=>{if(!st.fac[pid])return undefined;const k=pid+'|'+hz;if(!A.has(k))return undefined;if(B){if(!B.has(k))return undefined;return A.get(k)-B.get(k)}return A.get(k)};
  const mean=list=>{const v=list.filter(x=>x!==undefined);return{v:v.length?v.reduce((a,b)=>a+b,0)/v.length:null,n:v.length}};
  return{byTone:F.map(h=>({label:h+' Hz',...mean(pods.map(p=>val(p.id,h)))})),
    byX:[...Array(st.nx).keys()].map(i=>({label:(i===0?'Near side ':i===st.nx-1?'Far side ':'')+'X'+(i+1),...mean(pods.filter(p=>p.ijk[0]===i).map(p=>val(p.id,st.hz)))})),
    byType:Object.entries(FAC).map(([k,f])=>({label:f.name,col:f.col,...mean(pods.map((p,i)=>typeOf(i)===k?val(p.id,st.hz):undefined))}))}}
function barRows(items,diff){
  const vs=items.filter(x=>x.v!==null).map(x=>x.v),hi=Math.max(1,...vs.map(Math.abs));
  return items.map(x=>`<div class="mrow wide"><span>${x.label}</span><i><u style="width:${x.v===null?0:Math.abs(x.v)/hi*100}%;background:${x.col||(diff&&x.v<0?'#62C4FF':'#fff')}"></u></i><span>${x.v===null?'–':(diff&&x.v>0?'+':'')+x.v.toFixed(1)+' dB'}<small> · ${x.n}</small></span></div>`).join('')}
function drawResultsPanel(){
  const R=runs(),F=freqs(),S=resultStats(),diff=!!st.ref;
  const empty=!R.length;
  panel.innerHTML=`<h2>What the sensors heard</h2><p>${empty?'The experiment has not been run yet. This page is ready for the sound data.':'Readings from every sensor, for the run you choose.'}</p>
  ${empty?`<h3>What will appear here</h3><table>${[['Level through the box','Sound level from the near side to the far side of the grid.'],['Level by test tone','How each tone behaves, from low to high.'],['Level by façade type','Zigzag, convex, spherical and concave side by side.'],['Run against run','For example all zigzag against the mixed grid.'],['The grid in colour','Every pod coloured by its sensor reading.']].map(r=>`<tr><td><b>${r[0]}</b><br><span style="color:var(--mute)">${r[1]}</span></td></tr>`).join('')}</table>
  <h3>Suggested runs, to confirm with the team</h3><p>The mixed grid exactly as printed · the same grid with every pod set to one façade type, four times · bare pods without façade panels. Keep the speaker, volume and sensor positions the same in every run.</p>`
  :`<div class="row">${F.map(h=>opt('hz',h,h+' Hz',st.hz===h)).join('')}</div>
  <label class="sel">Run<select id="x-run">${R.map(r=>`<option${r===st.run?' selected':''}>${esc(r)}</option>`).join('')}</select></label>
  <label class="sel">Compare with<select id="x-ref"><option value="">nothing</option>${R.filter(r=>r!==st.run).map(r=>`<option${r===st.ref?' selected':''}>${esc(r)}</option>`).join('')}</select></label>
  ${st.demo?'<div class="warn" style="margin:6px 0">PLACEHOLDER DATA · NOT MEASURED</div>':''}
  <h3>Level through the box · ${st.hz} Hz</h3>${S?barRows(S.byX,diff):''}<p>Average of the sensors in each column from the near to the far side.</p>
  <h3>Level by test tone</h3>${S?barRows(S.byTone,diff):''}
  <h3>Level by façade type · ${st.hz} Hz</h3>${S?barRows(S.byType,diff):''}<p>Numbers after the dots are how many pods contribute. In a mixed grid, position also differs between types, so compare with the runs where every pod has the same type.</p>`}
  <h3>Grid for these readings</h3><p>${nFilled()} of 27 slots filled. ${nFilled()?'Change the arrangement in Simulation.':'<b style="color:#FFD45E">The grid is empty.</b> Fill it in Simulation so readings have pods to belong to.'}</p>
  <h3>Selected pod</h3>${podInspector(false)}
  <h3>Sound data</h3><p>${rows.length?rows.length+' readings loaded in this browser.':'No measurements loaded.'}</p>
  <div class="row"><label class="filebtn">Load CSV<input type="file" id="x-file" accept=".csv,.txt,text/csv"></label><button class="tx" id="x-template">Copy CSV template</button></div>
  <p>The template has one row per pod and test tone for the ${nFilled()} pods you placed in the Simulation tab, with their façade. Fill in <b style="color:var(--fg)">level_db</b>, save as CSV and load it here.</p>
  <div class="row"><button class="tx" id="x-demo" aria-pressed="${st.demo}">Preview with placeholder data</button>${rows.length?'<button class="tx" id="x-clear">Remove loaded data</button>':''}</div>
  <p id="x-msg" role="status">${esc(st.message)}</p>
  <div class="note">Readings stay in this browser unless we publish them in the artifact. Placeholder values depend only on position and tone, never on façade type.</div>`;
  panel.querySelectorAll('[data-hz]').forEach(b=>b.onclick=()=>{st.hz=+b.dataset.hz;refresh()});
  if($('x-run')){$('x-run').onchange=e=>{st.run=e.target.value;refresh()};$('x-ref').onchange=e=>{st.ref=e.target.value;refresh()}}
  $('x-demo').onclick=()=>{st.demo=!st.demo;st.run=null;st.ref='';st.message='';refresh()};
  $('x-file').onchange=e=>{const file=e.target.files[0];if(file)file.text().then(load)};
  $('x-template').onclick=()=>{if(!nFilled()){st.message='Fill the grid in Simulation first, so the template has pods in it.';drawPanel();return}const done=()=>{st.message='Template copied for '+nFilled()+' pods: '+nFilled()*TEST_HZ.length+' rows. Paste into a spreadsheet, fill level_db, export as CSV.';drawPanel()};
    const fallback=()=>{st.message='Copy was blocked in this view. Try the page in a desktop browser.';drawPanel()};
    try{navigator.clipboard.writeText(templateText()).then(done,fallback)}catch(e){fallback()}};
  if($('x-clear'))$('x-clear').onclick=e=>{if(e.target.dataset.sure){rows=[];try{localStorage.removeItem(KEY)}catch(x){}st.run=null;st.message='Loaded data removed.';refresh()}else{e.target.dataset.sure='1';e.target.textContent='Click again to remove'}}
  bindInspector()}

/* ---- simulate: white particles cross the box ---- */
const simGroup=new THREE.Group();view.root.add(simGroup);
const SIMN=620,sim={pos:new Float32Array(SIMN*3),vel:new Float32Array(SIMN*3),seed:0,sense:[],t0:0};
const simGeo=new THREE.BufferGeometry();simGeo.setAttribute('position',new THREE.BufferAttribute(sim.pos,3));
const simPts=new THREE.Points(simGeo,new THREE.PointsMaterial({size:4,sizeAttenuation:false,map:glowTex,color:0xffffff,transparent:true,opacity:.95,depthWrite:false,blending:THREE.AdditiveBlending}));simPts.frustumCulled=false;simGroup.add(simPts);
const plate=new THREE.Mesh(new THREE.PlaneGeometry(1,1),new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.07,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide}));plate.rotation.y=Math.PI/2;simGroup.add(plate);
const plateRings=[0,1,2].map(()=>{const m=new THREE.Mesh(new THREE.PlaneGeometry(1,1),new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.2,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide,wireframe:true}));m.rotation.y=Math.PI/2;simGroup.add(m);return m});
const rnd=rng(7);
function domain(){const off=size().map(n=>1-(n-1)/2),n=size();
  if(boxFits()){const a=P.box.min,b=P.box.max;return{lo:[0,1,2].map(i=>a[i]*U+off[i]),hi:[0,1,2].map(i=>b[i]*U+off[i])}}
  return{lo:n.map(v=>-(v/2+.55)),hi:n.map(v=>v/2+.55)}}
const buzzerAt=()=>{const i=byId.get('P111');return i===undefined?null:podPos(i)};
function respawn(k,D,first){
  if(st.simSrc==='buzzer'&&buzzerAt()){const b=buzzerAt(),a=rnd()*6.283,z=rnd()*2-1,q=Math.sqrt(1-z*z),sp=.55+.5*rnd();sim.pos.set([b.x,b.y,b.z],3*k);sim.vel.set([q*Math.cos(a)*sp,q*Math.sin(a)*sp,z*sp],3*k);if(first){const t=rnd()*1.6;for(let c=0;c<3;c++)sim.pos[3*k+c]+=sim.vel[3*k+c]*t}return}
  const L=D.hi[0]-D.lo[0],x=first?D.lo[0]+rnd()*L:D.lo[0]+.02,y=lerp(D.lo[1]+.1,D.hi[1]-.1,rnd()),z=lerp(D.lo[2]+.1,D.hi[2]-.1,rnd());
  sim.pos.set([x,y,z],3*k);sim.vel.set([.7+.5*rnd(),(rnd()-.5)*.05,(rnd()-.5)*.05],3*k)}
function resetParticles(){const D=domain();for(let k=0;k<SIMN;k++)respawn(k,D,true);sim.sense=pods.map(()=>0)}
function toggleSim(){st.sim=!st.sim;sfx('sim',st.sim);if(st.sim){st.spin=false;st.explode=0;st.layer=0;st.sel=null;if(st.mode==='sim'&&boxFits())st.box=true;resetParticles()}else paint();simGroup.visible=st.sim;refresh()}
function simStep(dt,T){
  const D=domain(),pp=pods.map((_,i)=>podPos(i)),hits=new Array(pods.length).fill(0),R=.47,Rs=.65;
  plate.visible=st.simSrc==='side';plateRings.forEach(r=>r.visible=plate.visible);
  if(plate.visible){const w=D.hi[1]-D.lo[1],h=D.hi[2]-D.lo[2],cy=(D.hi[1]+D.lo[1])/2,cz=(D.hi[2]+D.lo[2])/2;plate.scale.set(w,h,1);plate.position.set(D.lo[0],cy,cz);
    plateRings.forEach((r,i)=>{const k=(T*.8+i/3)%1;r.scale.set(w,h,1);r.position.set(D.lo[0]+k*.9,cy,cz);r.material.opacity=(1-k)*.28})}
  for(let k=0;k<SIMN;k++){const b=3*k;let x=sim.pos[b],y=sim.pos[b+1],z=sim.pos[b+2];
    x+=sim.vel[b]*dt;y+=sim.vel[b+1]*dt+Math.sin(T*3+k)*.002;z+=sim.vel[b+2]*dt+Math.cos(T*2.6+k*1.3)*.002;
    if(x>D.hi[0]||x<D.lo[0]-.3||y<D.lo[1]||y>D.hi[1]||z<D.lo[2]||z>D.hi[2]){sim.pos[b]=x;respawn(k,D,false);continue}
    for(let i=0;i<pp.length;i++){if(!st.fac[pods[i].id])continue;const q=pp[i],dx=x-q.x;if(dx>Rs||dx<-Rs)continue;const dy=y-q.y,dz=z-q.z,d=Math.hypot(dx,dy,dz);if(d<Rs)hits[i]++;
      if(d<R&&d>1e-4){const f=R/d;x=q.x+dx*f;y=q.y+dy*f;z=q.z+dz*f}}
    sim.pos[b]=x;sim.pos[b+1]=y;sim.pos[b+2]=z}
  simGeo.attributes.position.needsUpdate=true;
  if(sim.sense.length!==pods.length)sim.sense=pods.map(()=>0);
  const white=new THREE.Color(1,1,1);
  lights.forEach((l,i)=>{if(!st.fac[pods[i].id])return;sim.sense[i]=sim.sense[i]*.88+Math.min(1,hits[i]/5)*.12;const s=sim.sense[i];l.sprite.visible=l.core.visible=true;
    l.sprite.material.color.copy(l.col||white).lerp(white,s);l.sprite.material.opacity=clamp((l.baseS||0)+s*.85,0,1);l.core.material.color.copy(l.col||white).lerp(white,s);l.core.material.opacity=clamp((l.baseC||0)+s*.9,0,1)})}

function load(text){
  try{const r=parseCSV(text);sfx('load');rows=r.rows;st.demo=false;st.run=null;st.ref='';st.view='data';
    let kept=' It stays in this browser only.';try{localStorage.setItem(KEY,JSON.stringify(rows))}catch(e){kept=' It could not be saved, so reloading will clear it.'}
    let placed=0;for(const q of rows){if(st.fac[q.pod])continue;const t=r.facs[q.pod]||(byId.has(q.pod)?pods[byId.get(q.pod)].facade:null);if(t){st.fac[q.pod]=t;placed++}}if(placed)st.facVer++;
    st.message='Loaded '+rows.length+' readings.'+(placed?' Empty slots were filled from the file ('+(Object.keys(r.facs).length?'its façade column':'the model’s façades')+') so the readings have pods to belong to.':'')+(r.repeats?' '+r.repeats+' repeated readings were averaged.':'')+(r.empty?' '+r.empty+' empty rows skipped.':'')+kept}
  catch(e){st.message=e.message}
  if(st.mode==='sim'&&typeof route==='function'){route('results');return}
  refresh()}
function refresh(){normaliseChoices();drawDock();drawPanel();paint()}
function setGrid(o){
  for(const k of['nx','ny','nz'])if(o[k])st[k]=Math.round(clamp(o[k],1,MAX));
  const wasOpen=st.sel!==null;st.sel=null;st.openOnly=false;openAmt=0;if(st.layer>size()['xyz'.indexOf(st.axis)])st.layer=0;
  if(st.fillY>=st.ny)st.fillY=undefined;resetTwist();layout();if(wasOpen){fly=1}refresh()}
let fly=0,home=null;
function select(i){sfx(i===null?(st.sel!==null?'close':''):'select');
  if(i!==null&&st.sel===null)home=view.camera.position.clone().sub(view.controls.target).length();
  st.sel=i;openAmt=reduceMotion&&i!==null?1:0;fly=st.mode==='sim'?0:1;if(i===null)st.openOnly=false;drawPanel();paint()}
/* the camera flies to the chosen pod, and back out when it is closed */
function flyStep(dt){if(fly<=0)return;fly-=dt/900;const k=reduceMotion?1:1-Math.pow(.99,dt);view.root.updateMatrixWorld();
  const goal=st.sel===null?new THREE.Vector3(0,-.2,0):view.root.localToWorld(podPos(st.sel)),off=view.camera.position.clone().sub(view.controls.target);
  const dist=st.sel===null?(home||off.length()):2.9;view.controls.target.lerp(goal,k);off.setLength(lerp(off.length(),dist,k));view.camera.position.copy(view.controls.target).add(off)}

/* ---------------------------------------------------------------- page */
const ray=new THREE.Raycaster();let downAt=null,hidden=true;
let dragPod=null;
function hitPod(e){const r=canvas.getBoundingClientRect();view.scene.updateMatrixWorld(true);
  ray.setFromCamera(new THREE.Vector2((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1),view.camera);
  return ray.intersectObjects(lights.map(l=>l.proxy)).find(h=>!dimmed(h.object.userData.pod))}
/* press on a pod: a small movement selects it, a drag turns its layer. Press elsewhere: the camera orbits as before */
const drag={down(e){downAt=[e.clientX,e.clientY];st.spin=false;const b=dock.querySelector('[data-flag="spin"]');if(b)b.setAttribute('aria-pressed',false);
    dragPod=null;if(st.mode==='sim'&&st.sel===null&&!anim&&axes().length){const h=hitPod(e);if(h){dragPod=h.object.userData.pod;view.controls.enabled=false;return true}}return false},move(){},
  up(e){const dp=dragPod;if(dp!==null){dragPod=null;view.controls.enabled=true}
    if(!downAt||!e)return;const dx=e.clientX-downAt[0],dy=e.clientY-downAt[1],d=Math.hypot(dx,dy);
    if(dp!==null&&d>16){const m=dragTwist(dp,dx,dy);if(m)twist(m.axis,m.layer,m.dir);return}
    if(d>5)return;const hit=hitPod(e);select(hit?hit.object.userData.pod:null)}};
stage.addEventListener('dragover',e=>{if(!hidden)e.preventDefault()});
stage.addEventListener('drop',e=>{if(hidden)return;e.preventDefault();const f=e.dataTransfer.files[0];if(f)f.text().then(load)});
let spinAt=0;
function setMode(m){hidden=false;st.mode=m;st.sel=null;st.openOnly=false;
  if(m==='results'){st.view='data';if(st.sim){st.sim=false;simGroup.visible=false}}else if(st.view==='data')st.view='glass';
  hudB.innerHTML='';
  simGroup.visible=st.sim&&m==='sim';built='';refresh()}
const page={view,drag,
  hide(){hidden=true},
  tick(t){const dt=Math.min(50,t-spinAt);spinAt=t;if(st.spin&&st.sel===null)view.root.rotation.z+=dt*.00012;
    if(st.sel!==null&&openAmt<1){openAmt=Math.min(1,openAmt+Math.max(dt,16)/350);paint()}
    if(st.sim&&st.mode==='sim')simStep(Math.min(.05,dt/1000||.016),t*.001);
    twistStep(Math.max(dt,16));flyStep(Math.max(dt,16));drawOverlay()},
  api:{shuffle,st,load,select,refresh,parseCSV,setGrid,setFacade,toggleSim,resultStats,sim,typeOf,twist,scramble,undo,solve,hist:()=>hist,anim:()=>anim,queue:()=>queue,pods:()=>pods,meshes:()=>meshes,get TEMPLATE(){return templateText()}}};
PAGES.proto={...page,show(){setMode('sim')}};
PAGES.results={...page,show(){setMode('results')}};
resize();
})();
