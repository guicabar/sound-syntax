"use strict";
/* Phase 1 > Surface test: a corridor with the speaker at one end, a receiver in the middle (A2, 20.5 cm) and one at the
   far end (A0, 41.5 cm), lined on both sides by the façade being tested. Two pages share one drawing:
     surface   the method (static drawing)
     surflive  the live test: connect Arduino 2 (surface_test.ino), choose the setup, run, save, and see the sound
               travel down the corridor from the saved readings.
   Serial: arduino-link.js. Tests are kept in this browser (IndexedDB 'sound-syntax-surface'); export them as CSV. */
(()=>{
const AR=window.ARDUINO;
if(!AR){console.error('surface-page: arduino-link.js did not load');return}
const view=makeView([4.9,3.7,5.8],[0,0,0]);   /* no 3D on these pages */
const S=AR.state,MIN_SNR=AR.MIN_SNR;
const MID=205,FAR=415;                          /* receiver positions along the corridor, mm from the speaker */
const FREQS=[500,1000,2000,3000,4000];
const GEOMS=[['bare','Bare'],['straight','Straight'],['zigzag','Zigzag'],['concave','Concave'],['convex','Convex'],['wave','Wave']];
const MATS=[['plastic','Plastic'],['foam','Foam'],['fabric','Fabric']];
const GAPS=[[120,'120'],[90,'90'],[60,'60'],[30,'30'],[0,'Touching']];
const ANGLES=[0,45,90];
const COL={mid:'#35D8D0',far:'#FF4F8B'};
const MIC_TXT={mid:'Middle · A2 · 20.5 cm',far:'Far · A0 · 41.5 cm'},MIC_SHORT={mid:'A2 · 20.5',far:'A0 · 41.5'};
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const name=(list,k)=>(list.find(x=>x[0]===k)||[k,k])[1];
const gapTxt=g=>g===0?'touching':g+' mm';
const setupTxt=s=>s.geometry==='bare'?`Bare · ${gapTxt(s.gap)}`:`${name(GEOMS,s.geometry)} · ${name(MATS,s.material)} · ${gapTxt(s.gap)} · ${s.orientation}°`;

/* ---------------------------------------------------------------- storage */
const DBNAME='sound-syntax-surface';let dbp=null;
function db(){if(dbp)return dbp;
  dbp=new Promise((res,rej)=>{if(!('indexedDB' in window)){rej(new Error('no IndexedDB'));return}
    const r=indexedDB.open(DBNAME,1);r.onupgradeneeded=()=>r.result.createObjectStore('tests',{keyPath:'id',autoIncrement:true});
    r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)});
  dbp.catch(()=>{dbp=null});return dbp}
const rq=r=>new Promise((res,rej)=>{r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)});
async function dbAll(){try{return await rq((await db()).transaction('tests').objectStore('tests').getAll())}catch(e){console.warn(e);return[]}}
async function dbAdd(t){return rq((await db()).transaction('tests','readwrite').objectStore('tests').add(t))}
async function dbDel(id){return rq((await db()).transaction('tests','readwrite').objectStore('tests').delete(id))}

let tests=[];              /* saved tests, newest last: {id, time, board, setup, rows:[{freq, round, mic, level, noise}]} */
let selId=null;            /* test shown in the drawing; 'live' = the one running now */
let freq=1000,measure='level',locked=null,wasRunning=false,msg='';
let setup={geometry:'bare',material:'plastic',gap:120,orientation:0};
try{const s=JSON.parse(localStorage.getItem('surface-setup')||'null');if(s)setup=Object.assign(setup,s)}catch(e){}
const saveSetup=()=>{try{localStorage.setItem('surface-setup',JSON.stringify(setup))}catch(e){}};
async function load(){tests=(await dbAll()).sort((a,b)=>a.id-b.id);if(selId==null&&tests.length)selId=tests[tests.length-1].id;text()}

/* average over the rounds: {freq:{mic:{level, noise, snr}}} */
function summary(rows){const out={};
  for(const f of FREQS)for(const m of['mid','far']){const rs=rows.filter(r=>r.freq===f&&r.mic===m);if(!rs.length)continue;
    const a=k=>rs.reduce((s,r)=>s+r[k],0)/rs.length;(out[f]=out[f]||{})[m]={level:a('level'),noise:a('noise'),snr:rs.reduce((s,r)=>s+r.level-r.noise,0)/rs.length,n:rs.length}}
  return out}
const shown=()=>selId==='live'?(S.running||S.rows.length>S.runStart?{live:true,setup:locked||setup,rows:S.rows.slice(S.runStart).filter(r=>r.test===S.test)}:null):tests.find(t=>t.id===selId)||null;
/* the bare reference for a test: the latest saved bare test at the same gap */
const bareFor=t=>t&&t.setup.geometry!=='bare'?[...tests].reverse().find(b=>b.setup.geometry==='bare'&&b.setup.gap===t.setup.gap)||null:null;
/* reduction = bare level − tested level (dB); positive = less sound reaches the receiver */
function reduction(t,f,m){const b=bareFor(t);if(!b)return null;const A=summary(b.rows)[f],B=summary(t.rows)[f];
  if(!A||!B||!A[m]||!B[m])return null;return{db:A[m].level-B[m].level,ok:A[m].snr>=MIN_SNR&&B[m].snr>=MIN_SNR}}

/* ---------------------------------------------------------------- stage */
const style=document.createElement('style');
style.textContent=`#sfc{position:absolute;left:0;top:0;bottom:0;right:var(--panelw)}#sfc[hidden]{display:none}#sfc canvas{position:absolute;inset:0;width:100%;height:100%;display:block}
.sf-list{list-style:none;margin:0 0 10px;padding:0;font-size:13px}.sf-list li{display:flex;gap:8px;align-items:center;border-bottom:1px solid var(--line)}
.sf-list li button{border:0;padding:7px 2px;text-align:left;flex:1;min-width:0;color:var(--mute)}.sf-list li button[aria-pressed="true"]{color:#fff}
.sf-list li button.x{flex:none;color:#77767A;padding:7px 6px}.sf-list li button.x:hover{color:#ff3b30}
.sf-list small{color:#77767A;margin-left:6px}.sf-note{font-size:12px;color:var(--mute)}
.sf-txt p{font-size:13.5px}.sf-txt ul{margin:0 0 10px;padding-left:18px;color:var(--mute);font-size:13.5px}.sf-txt li{margin:3px 0}
.sf-txt b{color:var(--fg);font-weight:600}
body.pg-surf #frame{display:none}
@media (max-width:600px){body.pg-surf .stage{height:min(165vw,780px);max-height:none}}
@media (max-width:860px){#sfc{right:0}}`;
document.head.appendChild(style);
const host=document.createElement('div');host.id='sfc';host.hidden=true;
const gcv=document.createElement('canvas'),cv=document.createElement('canvas');host.append(gcv,cv);stage.appendChild(host);
const ctx=cv.getContext('2d');
let W=0,H=0,mode='surface',hits=[];
function size(){const r=host.getBoundingClientRect(),d=Math.min(2,devicePixelRatio||1);W=r.width;H=r.height;cv.width=Math.round(W*d);cv.height=Math.round(H*d);ctx.setTransform(d,0,0,d,0,0);
  if(gl){gl.renderer.setPixelRatio(d);gl.renderer.setSize(W,H,false);Object.assign(gl.camera,{left:0,right:W,top:0,bottom:-H});gl.camera.updateProjectionMatrix()}}
new ResizeObserver(()=>{if(!host.hidden)size()}).observe(host);

/* ---------------------------------------------------------------- the corridor
   Plan in mm: the speaker faces +x at x = 0, the façades run from 0 to 41.5 cm on both sides. The gap is the narrowest
   distance between the two façades; recess() is how far the surface sits back from that line. Profiles are schematic. */
function recess(g,x){if(x<0||x>FAR)return 0;const t=x/FAR;
  switch(g){case'zigzag':{const p=((x/30)%1+1)%1;return 9*Math.abs(2*p-1)}
    case'wave':return 4.5+4.5*Math.sin(2*Math.PI*x/40);
    case'convex':return 12*(1-Math.sin(Math.PI*t));    /* bulges into the corridor in the middle */
    case'concave':return 12*Math.sin(Math.PI*t);       /* dishes away from it */
    default:return 0}}
const DEPTH=24;   /* façade thickness drawn, mm (schematic) */
const ILLUS={geometry:'zigzag',material:'plastic',gap:90,orientation:0};   /* method page picture */
const curSetup=()=>mode==='surface'?ILLUS:selId==='next'?setup:(shown()||{setup}).setup;
const surf=(su,x)=>su.gap/2+(su.geometry==='bare'?0:recess(su.geometry,x));
const MATCOL={plastic:[.86,.88,.95],foam:[1,.83,.37],fabric:[.6,.45,1]};
function layout(){const showChart=mode==='surflive',narrow=W<560,top=narrow?20:56,plotH=showChart?(H-top)*(narrow?.5:.56):H-top-40;
  const s=Math.min((W-(narrow?24:80))/540,(plotH-60)/(120+2*DEPTH+60)),ox=(W-540*s)/2+70*s,oy=top+plotH/2;return{showChart,narrow,top,plotH,s,ox,oy}}

/* ---------------------------------------------------------------- sound: a 2D wave simulation of the corridor
   Finite differences on a 2 mm grid at the real speed of sound and the real tone frequency. Every surface reflects
   fully (no material absorption yet), the two open ends of the corridor absorb. It shows how the waves bounce off
   the façade shapes; the numbers at the receivers are the measured ones. */
const DX=2,CFL=.6,C2=CFL*CFL,DT=CFL*DX/343000;   /* s per step */
let sim=null;
function buildSim(su,f){
  if(su.gap<=0)return null;
  const x0=-40,x1=FAR+40,yh=su.gap/2+14,nx=Math.round((x1-x0)/DX)+1,ny=Math.round(2*yh/DX)+1,n=nx*ny;
  const solid=new Uint8Array(n),sig=new Float32Array(nx),src=[];
  for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){const x=x0+i*DX,y=-yh+j*DX,k=j*nx+i;
    solid[k]=j===0||j===ny-1||Math.abs(y)>=surf(su,x)?1:0;
    if(!solid[k]&&Math.abs(x+2)<DX*.6&&Math.abs(y)<Math.max(1,Math.min(6,su.gap/2-1)))src.push(k)}
  for(let i=0;i<nx;i++){const x=x0+i*DX,e=Math.max(0,(x0+26-x)/26,(x-(FAR+12))/28);sig[i]=.35*e*e}
  return{su,f,x0,yh,nx,ny,solid,sig,src,u0:new Float32Array(n),u1:new Float32Array(n),u2:new Float32Array(n),t:0,max:1e-6}}
function simStep(){const{nx,ny,solid,sig}=sim,a=sim.u0,b=sim.u1,c=sim.u2;
  for(let j=1;j<ny-1;j++)for(let i=1;i<nx-1;i++){const k=j*nx+i;if(solid[k])continue;const v=b[k];
    const l=(solid[k-1]?v:b[k-1])+(solid[k+1]?v:b[k+1])+(solid[k-nx]?v:b[k-nx])+(solid[k+nx]?v:b[k+nx])-4*v,g=sig[i];
    c[k]=(2*v-(1-g)*a[k]+C2*l)/(1+g)}
  const ramp=Math.min(1,sim.t*sim.f/3),drive=.3*ramp*Math.sin(2*Math.PI*sim.f*sim.t);
  for(const k of sim.src)c[k]+=drive;
  sim.u0=b;sim.u1=c;sim.u2=a;sim.t+=DT}
const fieldAt=(x,y)=>{if(!sim)return-1;const i=Math.round((x-sim.x0)/DX),j=Math.round((y+sim.yh)/DX);
  if(i<0||j<0||i>=sim.nx||j>=sim.ny)return-1;const k=j*sim.nx+i;return sim.solid[k]?-1:k};

/* ---------------------------------------------------------------- particles: the same soft mist as the cover and the test page */
let gl=null,glKey='',simKey='';
const R=rng(415);
const gauss=()=>(R()+R()+R()-1.5)*.9;
const PVERT=`attribute vec3 col;attribute vec2 rs;attribute float kind;attribute float w;
uniform vec2 uO;uniform float uS;uniform float uT;uniform float uPx;uniform float uMove;uniform float uPlay;
varying vec3 vC;varying float vA;
void main(){vec3 p=position;float a=1.0;vec3 c=col;
 p.xy+=uMove*0.9*vec2(sin(uT*1.3+rs.x*40.0),cos(uT*1.1+rs.y*35.0))/max(uS,0.4);
 if(kind>0.5&&kind<1.5){float v=clamp(w,-1.0,1.0);a=0.05+1.25*pow(max(0.0,v),0.85)+0.10*max(0.0,-v);p.x+=v*1.4;}
 else if(kind>1.5&&kind<2.5){a=0.10+0.06*sin(uT*0.8+rs.x*30.0);}
 else if(kind>2.5){c=mix(c,vec3(1.0,0.83,0.45),uPlay);a=0.7+0.3*uPlay;}
 gl_Position=projectionMatrix*modelViewMatrix*vec4(uO.x+p.x*uS,-(uO.y+p.y*uS),0.0,1.0);
 gl_PointSize=uPx*(0.65+0.7*rs.y);vC=c;vA=a;}`;
const PFRAG=`varying vec3 vC;varying float vA;void main(){vec2 c=gl_PointCoord-0.5;float d=length(c);if(d>0.5)discard;gl_FragColor=vec4(vC,smoothstep(0.5,0.08,d)*vA*0.62);}`;
function glInit(){
  try{const renderer=new THREE.WebGLRenderer({canvas:gcv,antialias:false,alpha:true});renderer.setClearColor(0,0);
    const scene=new THREE.Scene(),camera=new THREE.OrthographicCamera(0,1,0,-1,-10,10);
    const mat=new THREE.ShaderMaterial({vertexShader:PVERT,fragmentShader:PFRAG,transparent:true,depthWrite:false,depthTest:false,blending:THREE.AdditiveBlending,
      uniforms:{uO:{value:new THREE.Vector2()},uS:{value:1},uT:{value:0},uPx:{value:2},uMove:{value:reduceMotion?0:1},uPlay:{value:0}}});
    gl={renderer,scene,camera,mat,pts:null,air:null,wAttr:null};size()}
  catch(e){console.warn('surface page: no WebGL',e);gl=false}}
/* rebuild the particle picture for a setup: air in the corridor (lit by the simulated waves), façades, walls, speaker, receivers */
function glBuild(su,L){
  const P=[],add=(n,fn,c,kind=0)=>{for(let i=0;i<n;i++){const[x,y]=fn();P.push(x,y,c,kind)}};
  const big=innerWidth>=700,k=big?1:.55,gh=su.gap/2,mat=MATCOL[su.material]||MATCOL.plastic;
  /* faint air across the drawing, outside the corridor */
  const vx0=-L.ox/L.s,vx1=(W-L.ox)/L.s,vy0=(L.top-L.oy)/L.s,vy1=(L.top+L.plotH-L.oy)/L.s;
  add(Math.round(5000*k),()=>{for(let t=0;t<20;t++){const x=vx0+R()*(vx1-vx0),y=vy0+R()*(vy1-vy0);if(Math.abs(y)>gh+DEPTH+3||x<-44||x>FAR+44)return[x,y]}return[vx0,vy0]},[1,.86,.62],2);
  /* air in the corridor */
  if(su.gap>0)add(Math.round(22000*k*clamp(su.gap/90,.45,1.15)),()=>{for(let t=0;t<30;t++){const x=-38+R()*(FAR+76),y=(R()*2-1)*(surf(su,x));if(Math.abs(y)<surf(su,x)-.5)return[x,y]}return[0,0]},[1,.86,.62],1);
  for(const side of[-1,1]){
    /* the box wall behind each façade */
    add(Math.round(500*k),()=>[-40+R()*(FAR+80),side*(gh+DEPTH)+gauss()*.5],[.42,.42,.46]);
    if(su.geometry==='bare')add(Math.round(1300*k),()=>[-40+R()*(FAR+80),side*gh+gauss()*.5],[.8,.78,.73]);
    else{
      add(Math.round(260*k),()=>{const x=-40+R()*40;return[R()<.5?x:FAR+40-x+0,side*gh+gauss()*.5]},[.8,.78,.73]);
      add(Math.round(1800*k),()=>{const x=R()*FAR,s0=surf(su,x),y=s0+Math.pow(R(),1.7)*(gh+DEPTH-s0);return[x,side*y]},mat.map(v=>v*.32));
      add(Math.round(1300*k),()=>{const x=R()*FAR;return[x,side*surf(su,x)+gauss()*.45]},mat)}}
  /* speaker: a box and a cone, facing the corridor */
  const segs=[[-34,-12,-10,-12],[-10,-12,-10,12],[-10,12,-34,12],[-34,12,-34,-12],[-10,-12,0,-20],[0,-20,0,20],[0,20,-10,12]],lens=segs.map(q=>Math.hypot(q[2]-q[0],q[3]-q[1])),tot=lens.reduce((a,b)=>a+b);
  add(Math.round(900*k),()=>{let r=R()*tot,i=0;while(r>lens[i]){r-=lens[i];i++}const q=segs[i],u=r/lens[i];return[q[0]+(q[2]-q[0])*u+gauss()*.5,q[1]+(q[3]-q[1])*u+gauss()*.5]},[.98,.96,.92],3);
  /* receivers */
  [[MID,'mid'],[FAR,'far']].forEach(([x,m])=>add(Math.round(420*k),()=>[x+gauss()*2.4,gauss()*2.4],rgb(COL[m])));
  const n=P.length/4,pos=new Float32Array(n*3),col=new Float32Array(n*3),rs=new Float32Array(n*2),kind=new Float32Array(n),w=new Float32Array(n),air=[];
  for(let i=0;i<n;i++){const[x,y,c,kd]=P.slice(i*4,i*4+4);pos[3*i]=x;pos[3*i+1]=y;col.set(c,3*i);rs[2*i]=R();rs[2*i+1]=R();kind[i]=kd;if(kd===1)air.push(i,x,y)}
  if(gl.pts){gl.scene.remove(gl.pts);gl.pts.geometry.dispose()}
  const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.BufferAttribute(pos,3));geo.setAttribute('col',new THREE.BufferAttribute(col,3));
  geo.setAttribute('rs',new THREE.BufferAttribute(rs,2));geo.setAttribute('kind',new THREE.BufferAttribute(kind,1));geo.setAttribute('w',gl.wAttr=new THREE.BufferAttribute(w,1));
  gl.pts=new THREE.Points(geo,gl.mat);gl.pts.frustumCulled=false;gl.scene.add(gl.pts);gl.air=air;gl.cell=null}
const rgb=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255);
function glFrame(t,L,su,f){
  if(gl===null)glInit();if(!gl)return;
  const key=[su.geometry,su.material,su.gap,W,H,mode].join('|');if(key!==glKey){glKey=key;glBuild(su,L)}
  const sk=[su.geometry,su.gap,f].join('|');if(sk!==simKey){simKey=sk;sim=buildSim({...su},f);gl.cell=null}
  if(sim){for(let i=0;i<(reduceMotion?1:3);i++)simStep();
    let m=0;const u=sim.u1,i0=Math.round(30/DX);for(let j=0;j<sim.ny;j++)for(let i=i0;i<sim.nx;i++){const a=Math.abs(u[j*sim.nx+i]);if(a>m)m=a}sim.max=Math.max(m,sim.max*.985,1e-6);
    if(!gl.cell){gl.cell=new Int32Array(gl.air.length/3);for(let q=0;q<gl.cell.length;q++)gl.cell[q]=fieldAt(gl.air[3*q+1],gl.air[3*q+2])}
    const w=gl.wAttr.array,inv=1/sim.max;for(let q=0;q<gl.cell.length;q++){const c=gl.cell[q];w[gl.air[3*q]]=c<0?0:u[c]*inv}gl.wAttr.needsUpdate=true}
  const U=gl.mat.uniforms,d=Math.min(2,devicePixelRatio||1);U.uO.value.set(L.ox,L.oy);U.uS.value=L.s;U.uT.value=reduceMotion?0:t*.001;U.uPx.value=2.2*d*clamp(L.s/1.3,.7,1.5);
  U.uPlay.value+=((mode==='surflive'&&S.playing?1:0)-U.uPlay.value)*.15;
  gl.renderer.render(gl.scene,gl.camera)}

function draw(t){
  if(!W)size();ctx.clearRect(0,0,W,H);hits=[];
  const T=shown(),sum=T?summary(T.rows):{},su=curSetup(),L=layout(),{showChart,narrow,top,plotH,s,ox,oy}=L;
  const f=mode==='surface'?2000:freq;
  glFrame(t,L,su,f);
  const X=x=>ox+x*s,Y=y=>oy+y*s,g=su.gap/2;
  /* title */
  ctx.font='700 11px Syncopate, Space Grotesk, sans-serif';ctx.fillStyle='#F2F1EC';ctx.textAlign='left';
  ctx.fillText((mode==='surface'?'PLAN · CORRIDOR TEST':selId==='next'||!T?'NEXT TEST · '+setupTxt(su).toUpperCase():(T.live?'RUNNING NOW · ':'TEST '+T.id+' · ')+setupTxt(T.setup).toUpperCase()),narrow?12:40,top-(narrow?2:18));
  const d=sum[f];
  if(su.gap<=0){ctx.font='12.5px Space Grotesk, sans-serif';ctx.fillStyle='#8d8c92';ctx.textAlign='center';ctx.fillText('touching: no air gap, so no waves to simulate',X(FAR/2),Y(0)+4)}
  /* speaker */
  const play=mode==='surflive'&&S.playing;
  ctx.font='12.5px Space Grotesk, sans-serif';ctx.textAlign='center';ctx.fillStyle='#bdbcc0';
  const below=Y(g+DEPTH)+22;
  ctx.fillText(play?`${play} Hz`:(narrow?'D7':'speaker · D7'),X(-20),below);
  /* receivers */
  for(const[m,x]of[['mid',MID],['far',FAR]]){const v=d&&d[m];
    ctx.beginPath();ctx.arc(X(x),Y(0),8,0,7);ctx.strokeStyle=COL[m];ctx.lineWidth=1.2;ctx.stroke();
    ctx.fillStyle='#bdbcc0';ctx.font='12.5px Space Grotesk, sans-serif';ctx.fillText((narrow?MIC_SHORT:MIC_TXT)[m],X(x),below);
    if(mode==='surflive'&&v){let txt,ok=v.snr>=MIN_SNR;
      if(measure==='red'){const rd=reduction(T,f,m);txt=rd?Math.abs(rd.db).toFixed(1)+' dB '+(rd.db>=0?'quieter':'louder')+(narrow?'':' than bare'):(narrow?'no bare':'no bare reference');if(rd)ok=rd.ok}
      else txt='+'+v.snr.toFixed(1)+(narrow?' dB':' dB above bkgd');
      ctx.font=(narrow?'700 13px':'700 16px')+' Space Grotesk, sans-serif';ctx.fillStyle=ok?'#fff':'#8d8c92';ctx.fillText(txt+(ok?'':' *'),X(x),Y(-(g+DEPTH))-14)}}
  /* dimensions */
  ctx.strokeStyle='#3a3a40';ctx.fillStyle='#8d8c92';ctx.font='11.5px Space Grotesk, sans-serif';ctx.lineWidth=1;
  const dimY=below+20;[[0,MID,'20.5 cm'],[MID,FAR,'21 cm']].forEach(([a,b,l])=>{ctx.beginPath();ctx.moveTo(X(a),dimY-4);ctx.lineTo(X(a),dimY+4);ctx.moveTo(X(a),dimY);ctx.lineTo(X(b),dimY);ctx.moveTo(X(b),dimY-4);ctx.lineTo(X(b),dimY+4);ctx.stroke();ctx.fillText(l,X((a+b)/2),dimY-5)});
  ctx.textAlign='left';
  const gx=X(FAR+30);if(!narrow||mode==='surface'){ctx.beginPath();ctx.moveTo(gx,Y(-g));ctx.lineTo(gx,Y(g));ctx.stroke();ctx.fillText(mode==='surface'?'gap':gapTxt(su.gap),gx+6,Y(0)+4)}
  if(mode==='surface'){ctx.fillStyle='#8d8c92';ctx.fillText('façade (both sides)',X(150),Y(-(g+DEPTH))-10)}
  if(!narrow){ctx.fillStyle='#77767A';ctx.fillText(`simulated ${f} Hz waves, 2D plan, surfaces fully reflective${mode==='surflive'?' · numbers above the receivers are measured':''} · façade profiles schematic, gap to scale`,40,Y(g+DEPTH)+66)}
  if(showChart)chart(T,sum,narrow?12:40,top+plotH+18,W-(narrow?24:80),H-(top+plotH+18)-(narrow?14:34),narrow);}

/* bars per frequency: middle and far receiver, dB above background or reduction against bare */
function chart(T,sum,x0,y0,w,h,narrow){
  ctx.font='700 10.5px Syncopate, Space Grotesk, sans-serif';ctx.fillStyle='#F2F1EC';ctx.textAlign='left';
  ctx.fillText(measure==='red'?(narrow?'REDUCTION VS BARE (dB)':'REDUCTION VS BARE (dB, + = QUIETER)'):(narrow?'ABOVE BACKGROUND (dB)':'LEVEL ABOVE BACKGROUND (dB)'),x0,y0);
  const top=y0+(narrow?40:16),bh=h-(narrow?60:36);if(bh<40)return;
  let vals=FREQS.map(f=>['mid','far'].map(m=>{const v=sum[f]&&sum[f][m];if(!v)return null;
    if(measure==='red'){const r=T&&reduction(T,f,m);return r&&{v:r.db,ok:r.ok}}return{v:v.snr,ok:v.snr>=MIN_SNR}}));
  const all=vals.flat().filter(Boolean).map(o=>o.v);
  let lo=measure==='red'?Math.min(-5,...all):0,hi=Math.max(measure==='red'?5:20,...all);hi=Math.ceil((hi+1)/5)*5;lo=Math.floor((lo-(lo<-5?1:0))/5)*5;
  const Yv=v=>top+bh*(hi-v)/(hi-lo);
  ctx.strokeStyle='#26262B';ctx.fillStyle='#77767A';ctx.font='11px Space Grotesk, sans-serif';ctx.textAlign='right';
  for(let v=lo;v<=hi;v+=Math.max(5,Math.round((hi-lo)/4/5)*5)){ctx.beginPath();ctx.moveTo(x0+34,Yv(v));ctx.lineTo(x0+w,Yv(v));ctx.stroke();ctx.fillText(v,x0+28,Yv(v)+4)}
  if(measure==='level'){ctx.setLineDash([4,4]);ctx.strokeStyle='#8d8c92';ctx.beginPath();ctx.moveTo(x0+34,Yv(MIN_SNR));ctx.lineTo(x0+w,Yv(MIN_SNR));ctx.stroke();ctx.setLineDash([]);
    if(!narrow){ctx.textAlign='left';ctx.fillText('6 dB',x0+w+4,Yv(MIN_SNR)+4)}}
  const gw=(w-40)/FREQS.length,bw=Math.min(28,gw*.28);
  FREQS.forEach((f,i)=>{const cx=x0+40+gw*(i+.5);
    if(f===freq){ctx.fillStyle='rgba(255,255,255,.05)';ctx.fillRect(cx-gw/2+3,top,gw-6,bh+26)}
    hits.push({x0:cx-gw/2,x1:cx+gw/2,y0:top,y1:top+bh+26,f});
    vals[i].forEach((o,j)=>{if(!o)return;const m=j?'far':'mid',bx=cx+(j?2:-2-bw),ya=Yv(Math.max(0,o.v)),yb=Yv(Math.min(0,o.v));
      ctx.globalAlpha=o.ok?1:.35;ctx.fillStyle=COL[m];ctx.fillRect(bx,ya,bw,Math.max(1,yb-ya));ctx.globalAlpha=1;
      if(!o.ok){ctx.fillStyle='#8d8c92';ctx.textAlign='center';ctx.fillText('*',bx+bw/2,ya-4)}});
    ctx.fillStyle=f===freq?'#fff':'#8d8c92';ctx.textAlign='center';ctx.font=(f===freq?'700 ':'')+'12px Space Grotesk, sans-serif';ctx.fillText(f+' Hz',cx,top+bh+18)});
  ctx.textAlign='left';ctx.font='12px Space Grotesk, sans-serif';
  const ly=narrow?y0+20:y0;
  [['mid','Middle (A2)'],['far','Far (A0)']].forEach(([m,l],i)=>{const lx=narrow?x0+i*100:x0+w-200+i*100;ctx.fillStyle=COL[m];ctx.fillRect(lx,ly-9,10,10);ctx.fillStyle='#bdbcc0';ctx.fillText(l,lx+15,ly)});
  if(!narrow){ctx.fillStyle='#8d8c92';ctx.textAlign='right';ctx.fillText(measure==='red'?'faded * = a reading under 6 dB above background':'faded * = under 6 dB above background, unreliable',x0+w-220,y0)}
  if(!all.length){ctx.fillStyle='#8d8c92';ctx.textAlign='center';ctx.fillText(measure==='red'?(T?'Run a bare test at the same gap to get reductions':'No test yet'):'No readings yet',x0+w/2,top+bh/2)}}
cv.addEventListener('click',e=>{const r=cv.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top,h=hits.find(h=>x>=h.x0&&x<=h.x1&&y>=h.y0&&y<=h.y1);if(h){freq=h.f;text()}});

/* ---------------------------------------------------------------- panels */
const opts=(list,cur,attr,dis)=>list.map(([k,l])=>`<button data-${attr}="${k}" aria-pressed="${String(k)===String(cur)}" ${dis?'disabled':''}>${l}</button>`).join('');
function methodText(){
  panel.innerHTML=`<div class="sf-txt"><h2>Phase 1 · Surface test</h2>
  <p class="lead">How do surface geometry, texture and separation influence sound transmission between two disconnected pods?</p>
  <h3>Objective</h3><p>Investigate acoustic interactions at a smaller scale, focusing on the relationship between two opposing surfaces rather than an entire spatial configuration.</p>
  <h3>The rig</h3><p>A corridor between two pods. The speaker (passive buzzer, D7) sits at one end; one receiver in the middle at <b>20.5 cm</b> (A2) and one at the far end at <b>41.5 cm</b> (A0), on Arduino 2. The tested façade lines <b>both sides</b> of the corridor.</p>
  <h3>Experimental variables</h3><ul>
  <li><b>Distance:</b> separation between two surfaces.</li>
  <li><b>Geometry:</b> straight, zigzag, concave, convex, wave.</li>
  <li><b>Materiality:</b> plastic, foam, fabric.</li>
  <li><b>Texture:</b> smooth, rough or patterned surfaces.</li>
  <li><b>Pattern density:</b> frequency, depth and distribution of surface patterns.</li>
  <li><b>Orientation:</b> relative angles between opposing surfaces.</li></ul>
  <h3>Method</h3><p>For each setup the emitter plays test tones of 500, 1,000, 2,000, 3,000 and 4,000 Hz, five times each. Each receiver measures the level at exactly the emitted frequency, and the background level at the same frequency with the buzzer off.</p>
  <h3>Measurement</h3><p>Results are expressed as sound reduction: the received level between bare pods at the same distance and frequency, minus the received level for the setup tested (dB). Positive values mean less sound reaches the receiver. Readings less than 6 dB above the background level are treated as unreliable.</p>
  <h3>Test sequence</h3><ul>
  <li><b>Distance:</b> bare pods at 120, 90, 60 and 30 mm, and touching.</li>
  <li><b>Geometry:</b> at each distance, each façade.</li>
  <li><b>Orientation:</b> the most and least effective geometries at 0°, 45° and 90°.</li>
  <li><b>Materiality:</b> the most informative setups repeated with textiles fitted.</li></ul>
  <div class="row"><button id="sf-go">Run the live test →</button></div></div>`;
  $('sf-go').onclick=()=>route('surflive')}

function liveText(){
  const live=S.connected,bare=setup.geometry==='bare',T=shown();
  panel.innerHTML=`<h2>Surface test · live</h2>
  <p class="lead">Choose the setup in the corridor, run the test, and watch how far the sound carries.</p>
  <h3>Arduino 2</h3>
  <p id="sf-status" style="color:var(--mute)">${esc(S.supported?S.status:'This browser cannot talk to USB: open the page in Chrome or Edge')}</p>
  <div class="row"><button id="sf-con" aria-pressed="${live}">${live?'Disconnect':'Connect Arduino'}</button><button id="sf-run" ${live&&!S.running?'':'disabled'}>${S.running?'Testing… '+(S.round?S.round+' / '+S.rounds:''):'Start test'}</button></div>
  ${msg?`<p style="color:var(--fg)">${esc(msg)}</p>`:''}
  <h3>Setup for the next test</h3>
  <p class="sf-note">Geometry</p><div class="row">${opts(GEOMS,setup.geometry,'geo')}</div>
  <p class="sf-note">Material</p><div class="row">${opts(MATS,setup.material,'mat',bare)}</div>
  <p class="sf-note">Gap between the façades (mm)</p><div class="row">${opts(GAPS,setup.gap,'gap')}</div>
  <p class="sf-note">Orientation</p><div class="row">${opts(ANGLES.map(a=>[a,a+'°']),setup.orientation,'ang',bare)}</div>
  <p class="sf-note">Next test: <b style="color:var(--fg)">${esc(setupTxt(setup))}</b>${!bare&&!tests.some(b=>b.setup.geometry==='bare'&&b.setup.gap===setup.gap)?' · no bare test at this gap yet, so no reduction can be worked out':''}</p>
  <h3>Show</h3>
  <div class="row">${opts(FREQS.map(f=>[f,f+' Hz']),freq,'freq')}</div>
  <div class="row"><button data-meas="level" aria-pressed="${measure==='level'}">Above background</button><button data-meas="red" aria-pressed="${measure==='red'}">Reduction vs bare</button></div>
  <h3>Saved tests</h3>
  ${tests.length||S.running?`<ul class="sf-list">${S.running||(T&&T.live)?`<li><button data-sel="live" aria-pressed="${selId==='live'}">Running now<small>${esc(setupTxt(locked||setup))}</small></button></li>`:''}${[...tests].reverse().map(t=>`<li><button data-sel="${t.id}" aria-pressed="${selId===t.id}">#${t.id} ${esc(setupTxt(t.setup))}<small>${new Date(t.time).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})}</small></button><button class="x" data-del="${t.id}" aria-label="Delete test ${t.id}" title="Delete">✕</button></li>`).join('')}</ul>`:'<p>None yet. Each finished test is saved in this browser.</p>'}
  <div class="row"><button id="sf-csv" ${tests.length?'':'disabled'}>Export CSV</button></div>
  <p class="sf-note" style="margin-top:12px">Firmware: Acoustic_Tests/surface_test/surface_test.ino, 115200 baud. Close the Arduino IDE Serial Monitor first. * = less than 6 dB above the background: too quiet to trust. Between the two receivers the drawing interpolates in a straight line; from the speaker to the middle there is no receiver.</p>`;
  $('sf-con').onclick=()=>live?AR.disconnect():AR.connect();
  $('sf-run').onclick=()=>{locked={...setup};selId='live';msg='';AR.start()};
  panel.querySelectorAll('[data-geo]').forEach(b=>b.onclick=()=>{selId='next';setup.geometry=b.dataset.geo;saveSetup();text()});
  panel.querySelectorAll('[data-mat]').forEach(b=>b.onclick=()=>{selId='next';setup.material=b.dataset.mat;saveSetup();text()});
  panel.querySelectorAll('[data-gap]').forEach(b=>b.onclick=()=>{selId='next';setup.gap=+b.dataset.gap;saveSetup();text()});
  panel.querySelectorAll('[data-ang]').forEach(b=>b.onclick=()=>{selId='next';setup.orientation=+b.dataset.ang;saveSetup();text()});
  panel.querySelectorAll('[data-freq]').forEach(b=>b.onclick=()=>{freq=+b.dataset.freq;text()});
  panel.querySelectorAll('[data-meas]').forEach(b=>b.onclick=()=>{measure=b.dataset.meas;text()});
  panel.querySelectorAll('[data-sel]').forEach(b=>b.onclick=()=>{selId=b.dataset.sel==='live'?'live':+b.dataset.sel;text()});
  panel.querySelectorAll('[data-del]').forEach(b=>b.onclick=async()=>{const id=+b.dataset.del;if(!confirmDel(id))return;await dbDel(id);if(selId===id)selId=null;load()});
  $('sf-csv').onclick=exportCsv}
/* two clicks to delete: the first arms the button */
let armed=null;
function confirmDel(id){if(armed===id){armed=null;return true}armed=id;const b=panel.querySelector(`[data-del="${id}"]`);if(b){b.textContent='Delete?';b.style.color='#ff3b30'}setTimeout(()=>{if(armed===id){armed=null;text()}},3000);return false}
const text=()=>{if(host.hidden)return;mode==='surface'?methodText():liveText()};

function exportCsv(){if(!tests.length)return;
  const head='test_id,time,geometry,material,gap_mm,orientation_deg,freq_hz,round,receiver,distance_mm,level_db,noise_db,above_background_db';
  const lines=tests.flatMap(t=>t.rows.map(r=>{const s=t.setup,bare=s.geometry==='bare';
    return[t.id,t.time,s.geometry,bare?'':s.material,s.gap,bare?'':s.orientation,r.freq,r.round,r.mic,r.mic==='mid'?MID:FAR,r.level,r.noise,(r.level-r.noise).toFixed(2)].join(',')}));
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([head+'\n'+lines.join('\n')+'\n'],{type:'text/csv'}));
  a.download='surface-tests-'+new Date().toISOString().slice(0,16).replace(/[:T]/g,'-')+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}

/* save each finished test with the setup chosen when it started */
AR.on(async()=>{
  if(S.running&&!wasRunning&&selId!=='live'){selId='live';if(!locked)locked={...setup}}
  if(wasRunning&&!S.running){const rows=S.rows.slice(S.runStart).filter(r=>r.test===S.test);
    if(S.summary&&S.summary.test===S.test&&rows.length){
      try{const id=await dbAdd({time:new Date().toISOString(),board:'Arduino 2 · surface_test.ino',boardTest:S.test,setup:locked||{...setup},rows});selId=id;msg='Saved as test #'+id+'.'}
      catch(e){msg='Could not save the test in this browser: export the CSV from the Arduino output.';console.error(e)}
      await load()}
    else if(!S.connected)msg='The board disconnected before the test finished; nothing was saved.';
    locked=null}
  wasRunning=S.running;
  const st=$('sf-status');if(st&&!host.hidden&&mode==='surflive')text()});

function page(m){return{view,drag:null,
  show(){mode=m;host.hidden=false;document.body.classList.add('pg-surf');size();text();if(m==='surflive')load()},
  hide(){host.hidden=true;document.body.classList.remove('pg-surf')},
  trackers(){return[]},
  tick(t){if(mode===m)draw(t)}}}
PAGES.surface=page('surface');
PAGES.surflive=page('surflive');
load();
})();
