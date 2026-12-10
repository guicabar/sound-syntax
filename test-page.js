"use strict";
/* Prototype > How the test works: the experiment told in six short steps, one idea per step.
   The picture is made of soft particles, like the cover (visual direction inspired by DAO's Gather, be-of-dao.com):
   they flow from one step's drawing to the next, sound is rings of light running through them, and a few drift off as dust.
   Crisp labels sit on top in SVG, in the same 1000 × 625 frame. Clicking a pod on the last step opens a small façade inventory. */
(()=>{
const FACE={zigzag:{name:'Zigzag',col:'#FF4F8B'},convex:{name:'Convex',col:'#9A72FF'},spherical:{name:'Spherical',col:'#35D8D0'},concave:{name:'Concave',col:'#FFD45E'}};
const KINDS=Object.keys(FACE);
const view=makeView([4.9,3.7,5.8],[0,0,0]); /* no 3D in the main scene on this page */
const DB=window.TESTDB;
const TONES=[500,1000,2000,3000,4000];

const style=document.createElement('style');
style.textContent=`html.pg-test{--panelw:0px}html.pg-test aside,html.pg-test #frame{display:none}
#tw{position:absolute;inset:0;pointer-events:none}
#tw[hidden]{display:none}
#tw .fr{position:absolute;inset:0}
#tw canvas,#tw svg{position:absolute;inset:0;width:100%;height:100%}
#tw svg text{font-family:'Space Grotesk',system-ui,sans-serif;fill:#d8d7d2;font-size:17px;paint-order:stroke;stroke:#000;stroke-width:4px}
#tw svg .k{font:700 13px Syncopate,'Space Grotesk',sans-serif;letter-spacing:.2em;fill:#F2F1EC;text-transform:uppercase}
#tw svg .m{fill:#a9a8ae;font-size:15px}
#tw svg .g{transition:opacity .6s}
#tw svg .hit{pointer-events:auto;cursor:pointer;fill:transparent}
#tw svg .hit:hover{fill:rgba(255,255,255,.06)}
.tsteps{display:flex;gap:6px;margin:0 0 18px}.tsteps button{width:30px;height:30px;padding:0;text-align:center}
.tnav{display:flex;justify-content:space-between;margin-top:22px}
.tip{display:inline-grid;place-items:center;width:17px;height:17px;border:1px solid var(--mute);border-radius:50%;font:600 10.5px/1 var(--sans);color:var(--mute);cursor:help;margin-left:7px;vertical-align:2px;text-transform:none;letter-spacing:0}
.tip:hover,.tip:focus{color:var(--fg);border-color:var(--fg);outline:none}
#tipbox{position:fixed;z-index:1000;max-width:260px;background:#0d0d0f;border:1px solid #3a3a40;padding:9px 11px;font:400 12.5px/1.45 'Space Grotesk',sans-serif;color:#d8d7d2;pointer-events:none;opacity:0;transition:opacity .12s}
#tipbox.on{opacity:1}
#inv{position:fixed;z-index:1000;background:#0b0b0d;border:1px solid #F2F1EC;padding:10px;display:none;width:228px;box-shadow:0 10px 40px rgba(0,0,0,.7)}
#inv.on{display:block}
#inv .ih{font:700 10.5px Syncopate,'Space Grotesk',sans-serif;letter-spacing:.18em;text-transform:uppercase;color:#F2F1EC;margin:0 0 8px;display:flex;justify-content:space-between;align-items:center}
#inv .ig{display:grid;grid-template-columns:1fr 1fr;gap:6px}
#inv button{display:flex;flex-direction:column;align-items:flex-start;gap:6px;padding:8px;border:1px solid #2c2c31;background:#111114;color:#d8d7d2;font:500 11.5px 'Space Grotesk',sans-serif;letter-spacing:.06em;text-transform:uppercase;cursor:pointer}
#inv button:hover,#inv button:focus-visible{border-color:#F2F1EC;color:#fff;outline:none}
#inv button[aria-pressed="true"]{border-color:#F2F1EC;background:#1d1d22}
#inv button i{display:block;width:100%;height:26px}
#inv .ix{border:0;background:none;padding:0;color:#8d8c92;flex-direction:row}
.pick{display:grid;grid-template-columns:repeat(3,52px);gap:6px;margin:0 0 12px}.pick button{height:52px;padding:0;position:relative}
.pick button b{position:absolute;left:4px;right:4px;bottom:4px;height:5px}
#tcap{position:absolute;z-index:3;left:50%;bottom:max(18px,env(safe-area-inset-bottom,0px));transform:translateX(-50%);width:min(700px,calc(100% - 32px));max-height:calc(100% - 140px);overflow:auto;background:rgba(5,5,7,.8);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);border:1px solid #34343a;padding:16px 22px 10px;scrollbar-width:thin}
#tcap[hidden]{display:none}
#tcap .th{display:flex;justify-content:space-between;align-items:baseline;gap:12px;margin:0 0 6px}
#tcap h2{font:700 15px/1.4 var(--wide);letter-spacing:.12em;text-transform:uppercase;margin:0}
#tcap .th small{font:500 12px var(--sans);color:var(--mute);letter-spacing:.12em;white-space:nowrap}
#tcap p{margin:0 0 8px;color:var(--mute);font-size:13.5px}#tcap p.lead{color:var(--fg);font-size:16.5px;line-height:1.45}
#tcap h3{font:700 10px/1.4 var(--wide);letter-spacing:.2em;text-transform:uppercase;color:var(--fg);margin:14px 0 8px}
#tcap .tnav{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-top:10px;border-top:1px solid #222;padding-top:6px}
#tcap .tdots{display:flex;gap:2px}#tcap .tdots button{width:30px;height:30px;padding:0;display:grid;place-items:center;border:0}
#tcap .tdots i{display:block;width:8px;height:8px;border-radius:50%;border:1px solid #8d8c92;transition:background .2s,transform .2s}
#tcap .tdots button:hover i{border-color:#fff}#tcap .tdots button[aria-pressed="true"] i{background:#fff;border-color:#fff;transform:scale(1.25)}
#tcap .tnav>button{min-width:84px}#tcap .tnav>button:last-child{text-align:right}
#tcap .run{display:grid;grid-template-columns:auto minmax(0,1fr);gap:4px 22px;align-items:center;margin-top:4px}#tcap .run .pick{margin:0;grid-template-columns:repeat(3,38px);gap:4px}#tcap .run .pick button{height:38px;font-size:11px}#tcap .run p{margin:0 0 6px}
@media (max-width:860px){
  #tcap{position:static;transform:none;width:auto;max-height:none;border:0;border-top:1px solid var(--line);background:#000;backdrop-filter:none;padding:18px max(16px,env(safe-area-inset-left,0px)) calc(26px + env(safe-area-inset-bottom,0px))}
  #tcap .tdots button{width:28px;min-height:40px}#tcap .tnav>button{min-width:0;min-height:40px}#tcap .tnav{gap:4px}
  #tw svg text{font-size:21px}#tw svg .k{font-size:16px}#tw svg .m{font-size:18px}.tsteps button{width:36px;height:36px}}
@media (max-width:600px){#tw svg text{font-size:25px}#tw svg .k{font-size:19px}#tw svg .m{font-size:21px}}`;
document.head.appendChild(style);
const host=document.createElement('div');host.id='tw';host.hidden=true;
host.innerHTML='<div class="fr"><canvas></canvas><svg viewBox="0 0 1000 625" preserveAspectRatio="none"></svg></div>';
stage.appendChild(host);
const cap=document.createElement('section');cap.id='tcap';cap.hidden=true;cap.setAttribute('aria-live','polite');stage.parentNode.appendChild(cap);
/* the drawing leaves room for the caption under it */
new ResizeObserver(()=>fit()).observe(cap);
const frEl=host.querySelector('.fr'),cv=host.querySelector('canvas'),svg=host.querySelector('svg');

/* ---------------------------------------------------------------- pods and their façades (remembered in this browser) */
const FKEY='sound-syntax-test-facades';
let fac={};try{fac=JSON.parse(localStorage.getItem(FKEY)||'{}')||{}}catch(e){fac={}}
const saveFac=()=>{try{localStorage.setItem(FKEY,JSON.stringify(fac))}catch(e){}};
let selId='P110';
const fname=t=>t==='unassigned'?'Unassigned':t==='empty'?'No façade':t==='bare'?'Bare pod':FACE[t]?FACE[t].name:t;
const fcol=t=>FACE[t]?FACE[t].col:t==='bare'?'#C9C4B8':'#8FA3B8';
const esc=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const tip=t=>`<span class="tip" tabindex="0" aria-label="${esc(t)}" data-tip="${esc(t)}">i</span>`;

/* ---------------------------------------------------------------- tooltips and the façade inventory float above everything */
const tipBox=document.createElement('div');tipBox.id='tipbox';tipBox.setAttribute('role','tooltip');document.body.appendChild(tipBox);
function showTip(el){tipBox.textContent=el.dataset.tip;tipBox.classList.add('on');const r=el.getBoundingClientRect(),b=tipBox.getBoundingClientRect();
  const x=Math.min(Math.max(8,r.right-b.width),innerWidth-b.width-8);let y=r.bottom+8;if(y+b.height>innerHeight-8)y=r.top-b.height-8;
  tipBox.style.left=x+'px';tipBox.style.top=y+'px'}
const hideTip=()=>tipBox.classList.remove('on');
document.addEventListener('pointerover',e=>{if(e.pointerType!=='mouse')return;const t=e.target.closest&&e.target.closest('.tip');if(t)showTip(t)});
document.addEventListener('pointerout',e=>{if(e.pointerType!=='mouse')return;if(e.target.closest&&e.target.closest('.tip'))hideTip()});
document.addEventListener('focusin',e=>{if(e.target.classList&&e.target.classList.contains('tip'))showTip(e.target)});
document.addEventListener('focusout',hideTip);
/* touch: tapping an (i) shows its tip, tapping anywhere else hides it */
document.addEventListener('click',e=>{const t=e.target.closest&&e.target.closest('.tip');if(t){t.focus();showTip(t)}});

const inv=document.createElement('div');inv.id='inv';inv.setAttribute('role','dialog');inv.setAttribute('aria-label','Choose a façade');document.body.appendChild(inv);
let invPod=null;
function openInv(id,anchor){
  invPod=id;selId=id;const cur=fac[id]||null,i=+id[1],j=+id[2];
  const opts=[...KINDS.map(k=>[k,FACE[k].name,FACE[k].col]),['bare','Bare pod','#C9C4B8'],[null,'Nothing',null]];
  inv.innerHTML=`<div class="ih"><span>Pod ${i+1}·${j+1} wears</span><button class="ix" data-x aria-label="Close">✕</button></div>
  <div class="ig">${opts.map(([k,n,c])=>`<button data-f="${k||''}" aria-pressed="${cur===k}"><i style="background:${c||'repeating-linear-gradient(135deg,#222 0 5px,#111 5px 10px)'}"></i>${n}</button>`).join('')}</div>`;
  inv.classList.add('on');
  const r=anchor.getBoundingClientRect(),b=inv.getBoundingClientRect();
  let x=r.right+10,y=r.top;if(x+b.width>innerWidth-8)x=r.left-b.width-10;if(x<8)x=8;if(y+b.height>innerHeight-8)y=innerHeight-b.height-8;
  inv.style.left=x+'px';inv.style.top=Math.max(8,y)+'px';
  inv.querySelector('[data-x]').onclick=closeInv;
  inv.querySelectorAll('[data-f]').forEach(b=>b.onclick=()=>{const v=b.dataset.f;if(v)fac[id]=v;else delete fac[id];saveFac();closeInv();retarget();drawLabels();text()});
  (inv.querySelector('[aria-pressed="true"]')||inv.querySelector('[data-f]')).focus();
  drawLabels();if(step===5)text()}
function closeInv(){if(!invPod&&!inv.classList.contains('on'))return;inv.classList.remove('on');invPod=null;if(!host.hidden){drawLabels()}}
document.addEventListener('pointerdown',e=>{if(inv.classList.contains('on')&&!inv.contains(e.target)&&!(e.target.closest&&e.target.closest('[data-pod]')))closeInv()});
document.addEventListener('keydown',e=>{if(e.key==='Escape')closeInv()});

/* ---------------------------------------------------------------- layout, in a 1000 × 625 frame */
const BOX={x:300,y:110,w:560,h:400},SPK={x:150,y:310};
const CELL=92,GAP=34,PX=BOX.x+40,PY=BOX.y+(BOX.h-(3*CELL+2*GAP))/2;
const podXY=id=>{const i=+id[1],j=+id[2];return[PX+i*(CELL+GAP)+CELL/2,PY+j*(CELL+GAP)+CELL/2]};
const IDS=[0,1,2].flatMap(i=>[0,1,2].map(j=>'P'+i+j+'0'));
const FAR_X=BOX.x+BOX.w-34,FAR=[0,1,2].map(j=>[FAR_X,PY+j*(CELL+GAP)+CELL/2]);   /* mics at the far end of the box */
const FX=k=>200+KINDS.indexOf(k)*180;
const PROFILE={zigzag:v=>34*(1-Math.abs(((v*4)%1)*2-1)),convex:v=>46*Math.sqrt(Math.max(0,1-Math.pow(2*v-1,2))),
  spherical:v=>{const k=(v*3)%1;return 26*Math.sqrt(Math.max(0,1-Math.pow(2*k-1,2)))},concave:v=>40*Math.pow(2*v-1,2)};
const FTOP=170,FH=300;

/* ---------------------------------------------------------------- the steps */
const STEPS=[
 {t:'A sound',lead:'A small speaker plays one pure tone at a time.',
  body:'Five tones, from low to high: 500, 1000, 2000, 3000 and 4000 Hz. Low tones make long waves, high tones short ones.',
  tip:'The whole sweep of five tones is repeated several times, so every result is an average.'},
 {t:'The box',lead:'The speaker sits at one end of a closed box.',
  body:'Inside the box are nine 3D-printed pods, each a 46 mm cube, in a 3 × 3 grid.',
  tip:'This is a schematic: the speaker on the left, the far end of the box on the right.'},
 {t:'Four façades',lead:'Each pod can wear one of four façade panels.',
  body:'Zigzag, convex, spherical and concave. The pod stays the same: only the shape of its outside surface changes.',
  tip:'Drawn here as simplified sections, with the sound arriving from the left. The panels are taped onto the pods, so they are quick to swap.'},
 {t:'Listening',lead:'Every pod has a microphone inside.',
  body:'More microphones sit at the far end of the box, opposite the speaker. For every tone we read how loud it is in each pod and at the far end.',
  tip:'Levels are relative (same mics, same settings), so we compare them with each other rather than read them as decibels.'},
 {t:'Compare',lead:'Swap the façades, play the same tones, compare.',
  body:'Each façade gets its own line. A lower line means less of that tone reached the microphones inside the pods.',
  tip:'Lines only appear once real tests are saved. Until then the picture is an example, not a result.'},
 {t:'Run a test',lead:'Dress the pods, then watch it live.',body:'Click a pod to choose what it wears.',tip:''}];
let step=0;

/* ---------------------------------------------------------------- particles (own WebGL canvas, orthographic, frame units) */
const N=innerWidth<700?16000:32000;
const WHITE=[1,.975,.93],WARM=[1,.86,.62],DIM=[.62,.68,.8];
const rgb=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255);
const sc=(c,k)=>[c[0]*k,c[1]*k,c[2]*k];
let renderer=null,camera,scene,mat,geo,A={},mixT=1,lam=40,rate=1.4;
const mouse={x:-999,y:-999,tx:-999,ty:-999};
const VERT=`attribute vec3 pa;attribute vec3 pb;attribute vec3 ca;attribute vec3 cb;attribute vec2 fa;attribute vec2 fb;attribute vec2 rs;
uniform float uMix;uniform float uT;uniform float uLam;uniform float uRate;uniform float uPh;uniform float uPc;uniform float uPx;uniform float uMove;uniform vec2 uSpk;uniform vec2 uMouse;
varying vec3 vC;varying float vA;
float ease(float x){return x*x*(3.0-2.0*x);}
/* slow pulses: crest c left the speaker at phase c; only the first crests of every group of uPc are lit, fading */
float pulse(float r){float c=uPh-r/uLam;float k=fract(c/uPc)*uPc;return exp(-k*k/1.2);}
void main(){
 float e=ease(clamp(uMix,0.0,1.0));
 vec3 p=mix(pa,pb,e);vec2 f=mix(fa,fb,e);vec3 c=mix(ca,cb,e);
 float sw=sin(e*3.14159);
 p.xy+=sw*vec2(sin(rs.x*40.0+uT*0.7),cos(rs.y*40.0+uT*0.6))*36.0*rs.y;
 p.xy+=uMove*1.8*vec2(sin(uT*1.3+rs.x*40.0),cos(uT*1.1+rs.y*35.0));
 float a=1.0;
 if(f.x>0.01){vec2 d=p.xy-uSpk;float r=length(d);float ph=r/uLam-uPh;float w=pow(max(0.0,cos(6.2832*ph)),3.0)*pulse(r);
   p.xy+=d/(r+0.001)*w*3.5*uMove;a=mix(a,(0.04+0.7*w)*exp(-r/900.0),f.x);}
 if(f.y>0.01)a+=f.y*(0.35+0.45*sin(uT*3.0+rs.x*6.2832));
 if(rs.x>0.93&&f.x<0.5){float l=fract(uT*uMove*(0.04+0.07*rs.y)+rs.y*7.0);p.x+=l*l*80.0;p.y+=sin(l*6.0+rs.y*20.0)*8.0*l;a*=(1.0-l)*smoothstep(0.0,0.08,l);}
 vec2 dm=p.xy-uMouse;float m=exp(-dot(dm,dm)/4900.0);p.xy+=dm/(length(dm)+0.001)*m*36.0*(0.5+rs.y);a*=1.0-0.3*m;
 gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.0);
 gl_PointSize=uPx*(0.65+0.7*rs.y)*(1.0+0.7*f.y);vC=c;vA=a;}`;
const FRAG=`varying vec3 vC;varying float vA;void main(){vec2 c=gl_PointCoord-0.5;float d=length(c);if(d>0.5)discard;gl_FragColor=vec4(vC,smoothstep(0.5,0.08,d)*vA*0.62);}`;

/* samplers return [x, y] in frame units (y down) */
const R=rng(2026);
const gauss=()=>(R()+R()+R()-1.5)*.9;
const rectEdge=(x,y,w,h,t=3)=>()=>{const L=2*(w+h),s=R()*L;let px,py;
  if(s<w){px=x+s;py=y}else if(s<w+h){px=x+w;py=y+s-w}else if(s<2*w+h){px=x+w-(s-w-h);py=y+h}else{px=x;py=y+h-(s-2*w-h)}return[px+gauss()*t,py+gauss()*t]};
const rectFill=(x,y,w,h)=>()=>[x+R()*w,y+R()*h];
const blob=(x,y,r)=>()=>[x+gauss()*r,y+gauss()*r];
const seg=(x0,y0,x1,y1,t=2.5)=>()=>{const u=R();return[x0+(x1-x0)*u+gauss()*t,y0+(y1-y0)*u+gauss()*t]};
const fan=(sx,sy,maxR,xMax,yMin=0,yMax=625)=>()=>{for(let k=0;k<20;k++){const a=(R()-.5)*2.3,r=18+Math.sqrt(R())*maxR,x=sx+Math.cos(a)*r,y=sy+Math.sin(a)*r;if(x<=xMax&&y>=yMin&&y<=yMax)return[x,y]}return[sx+20,sy]};
const band=(x0,x1,y0,y1)=>()=>[x0+R()*(x1-x0),y0+R()*(y1-y0)];
function speaker(){const x=SPK.x,y=SPK.y,e=[[x-34,y-22,x-8,y-22],[x-8,y-22,x-8,y+22],[x-8,y+22,x-34,y+22],[x-34,y+22,x-34,y-22],[x-8,y-22,x+18,y-44],[x+18,y-44,x+18,y+44],[x+18,y+44,x-8,y+22]];
  const L=e.map(s=>Math.hypot(s[2]-s[0],s[3]-s[1])),T=L.reduce((a,b)=>a+b);return()=>{let r=R()*T,k=0;while(r>L[k]){r-=L[k];k++}return seg(...e[k],1.6)()}}
function facadeFill(k){const bx=FX(k)+30,prof=PROFILE[k];return()=>{const v=R(),front=bx-20-prof(v),x=front+Math.pow(R(),1.6)*(bx-front);return[x,FTOP+v*FH]}}

const podCol=id=>{const t=fac[id];return t&&t!=='bare'?rgb(FACE[t].col):t==='bare'?rgb('#C9C4B8'):DIM};
function parts(s){
  const P=[],add=(w,f,c,flags=[0,0])=>P.push({w,f,c,flags});
  /* faint field of air across the whole screen: the same waves run through it, so the sound reaches the edges */
  const m=40;add(.3,band(VIEW.x0-m,VIEW.x1+m,VIEW.y0-m,VIEW.y1+m),sc(WARM,.8),[1,0]);
  const sx=SPK.x+14,sy=SPK.y;
  if(s===0){add(.1,speaker(),sc(WHITE,.9));add(.9,fan(sx,sy,860,985),WARM,[1,0])}
  else if(s===1||s===3||s===5){
    add(.04,speaker(),sc(WHITE,.8));add(.1,rectEdge(BOX.x,BOX.y,BOX.w,BOX.h),sc(WHITE,.55));
    const podW=s===1?.3:.24;
    IDS.forEach(id=>{const[cx,cy]=podXY(id),c=s===5?podCol(id):DIM;add(podW/9*.45,rectEdge(cx-CELL/2,cy-CELL/2,CELL,CELL,2),sc(c,s===5?.9:.6));add(podW/9*.55,rectFill(cx-CELL/2+6,cy-CELL/2+6,CELL-12,CELL-12),sc(c,s===5?.35:.18))});
    if(s!==1){IDS.forEach(id=>{const[cx,cy]=podXY(id);add(.012,blob(cx,cy,5),sc(WHITE,1),[0,1])});FAR.forEach(([x,y])=>add(.012,blob(x,y,5),sc(WHITE,1),[0,1]))}
    add(s===1?.56:.45,fan(sx,sy,760,BOX.x+BOX.w-4,BOX.y+4,BOX.y+BOX.h-4),WARM,[1,0])}
  else if(s===2){KINDS.forEach(k=>add(.17,facadeFill(k),sc(rgb(FACE[k].col),.75)));add(.32,band(40,960,FTOP-40,FTOP+FH+40),WARM,[1,0])}
  else{const c=compareData();
    c.lines.forEach(l=>{for(let n=0;n+1<l.pts.length;n++){const[f0,v0]=l.pts[n],[f1,v1]=l.pts[n+1];add(.56/c.lines.length/(l.pts.length-1),seg(c.X(f0),c.Y(v0),c.X(f1),c.Y(v1),3),sc(rgb(fcol(l.k)),c.real?.9:.6))}});
    for(let v=0;v<=c.hi;v+=10)add(.03,seg(CH.x,c.Y(v),CH.x+CH.w,c.Y(v),.8),sc(WHITE,.22));
    add(.14,band(0,1000,0,625),sc(WHITE,.08))}
  const T=P.reduce((a,p)=>a+p.w,0);P.forEach(p=>p.w/=T);return P}
/* where the sound rings start: the speaker, or far to the left for the straight wavefronts of the façade step */
const SPKS=[[SPK.x+14,SPK.y],[SPK.x+14,SPK.y],[-500,FTOP+FH/2],[SPK.x+14,SPK.y],[SPK.x+14,SPK.y],[SPK.x+14,SPK.y]];

function build(){
  try{renderer=new THREE.WebGLRenderer({canvas:cv,antialias:false,alpha:true})}catch(e){console.warn('test page: no WebGL',e);return}
  renderer.setClearColor(0x000000,0);
  scene=new THREE.Scene();camera=new THREE.OrthographicCamera(0,1000,0,-625,-10,10);
  geo=new THREE.BufferGeometry();
  ['pa','pb','ca','cb'].forEach(n=>{A[n]=new Float32Array(N*3);geo.setAttribute(n,new THREE.BufferAttribute(A[n],3))});
  ['fa','fb'].forEach(n=>{A[n]=new Float32Array(N*2);geo.setAttribute(n,new THREE.BufferAttribute(A[n],2))});
  A.rs=new Float32Array(N*2);for(let i=0;i<N*2;i++)A.rs[i]=R();geo.setAttribute('rs',new THREE.BufferAttribute(A.rs,2));
  geo.setAttribute('position',geo.getAttribute('pa'));
  mat=new THREE.ShaderMaterial({vertexShader:VERT,fragmentShader:FRAG,transparent:true,depthWrite:false,depthTest:false,blending:THREE.AdditiveBlending,
    uniforms:{uMix:{value:1},uT:{value:0},uLam:{value:40},uRate:{value:1.4},uPh:{value:0},uPc:{value:3},uPx:{value:2},uMove:{value:reduceMotion?0:1},uSpk:{value:new THREE.Vector2(SPKS[step][0],-SPKS[step][1])},uMouse:{value:new THREE.Vector2(-999,999)}}});
  const pts=new THREE.Points(geo,mat);pts.frustumCulled=false;scene.add(pts);
  fill('pb','cb','fb',step);A.pa.set(A.pb);A.ca.set(A.cb);A.fa.set(A.fb);markDirty();fit()}
function fill(pn,cn,fn,s){const P=parts(s),p=A[pn],c=A[cn],f=A[fn],tot=P.reduce((a,q)=>a+q.w,0);let k=0,acc=0;
  P.forEach((part,pi)=>{acc+=part.w/tot;const end=pi===P.length-1?N:Math.round(acc*N);for(;k<end;k++){const[x,y]=part.f();p[3*k]=x;p[3*k+1]=-y;p[3*k+2]=0;c.set(part.c,3*k);f[2*k]=part.flags[0];f[2*k+1]=part.flags[1]}})}
function markDirty(){['pa','pb','ca','cb','fa','fb'].forEach(n=>geo.getAttribute(n).needsUpdate=true)}
/* morph from wherever the particles are now to the drawing of the current step */
function retarget(){if(!renderer)return;const t=(x=>x*x*(3-2*x))(clamp(mixT,0,1));
  for(let i=0;i<N*3;i++){A.pa[i]+=(A.pb[i]-A.pa[i])*t;A.ca[i]+=(A.cb[i]-A.ca[i])*t}
  for(let i=0;i<N*2;i++)A.fa[i]+=(A.fb[i]-A.fa[i])*t;
  fill('pb','cb','fb',step);markDirty();mixT=0}
/* The drawing (its content spans CONTENT, in frame units) is scaled to fill the space between the title and the
   caption; the view then runs on to the edges of the screen, where the faint wave field keeps going. */
const CONTENT={x0:95,x1:965,y0:80,y1:575};
const VIEW={k:1,ox:0,oy:0,x0:0,x1:1000,y0:0,y1:625};
function fit(){const r=frEl.getBoundingClientRect();if(!r.width||!r.height)return;
  const wide=innerWidth>860,top=wide?92:52,bottom=wide?cap.offsetHeight+30:6,side=wide?40:6;
  const cw=CONTENT.x1-CONTENT.x0,ch=CONTENT.y1-CONTENT.y0,aw=Math.max(10,r.width-2*side),ah=Math.max(10,r.height-top-bottom);
  const k=Math.min(aw/cw,ah/ch),ox=side+(aw-cw*k)/2-CONTENT.x0*k,oy=top+(ah-ch*k)/2-CONTENT.y0*k;
  const grew=-ox/k<VIEW.x0-60||(r.width-ox)/k>VIEW.x1+60||-oy/k<VIEW.y0-60||(r.height-oy)/k>VIEW.y1+60;
  Object.assign(VIEW,{k,ox,oy,x0:-ox/k,x1:(r.width-ox)/k,y0:-oy/k,y1:(r.height-oy)/k});
  svg.setAttribute('viewBox',`${VIEW.x0} ${VIEW.y0} ${r.width/k} ${r.height/k}`);
  if(!renderer)return;const dpr=Math.min(devicePixelRatio||1,2);
  renderer.setPixelRatio(dpr);renderer.setSize(r.width,r.height,false);mat.uniforms.uPx.value=2.3*dpr*clamp(k,.6,1.6);
  Object.assign(camera,{left:VIEW.x0,right:VIEW.x1,top:-VIEW.y0,bottom:-VIEW.y1});camera.updateProjectionMatrix();
  if(grew){fill('pb','cb','fb',step);if(mixT>=1){A.pa.set(A.pb);A.ca.set(A.cb);A.fa.set(A.fb)}markDirty()}}
new ResizeObserver(fit).observe(frEl);
addEventListener('pointermove',e=>{if(host.hidden)return;const r=frEl.getBoundingClientRect();mouse.tx=(e.clientX-r.left-VIEW.ox)/VIEW.k;mouse.ty=(e.clientY-r.top-VIEW.oy)/VIEW.k});

/* ---------------------------------------------------------------- compare: real saved tests, or a clearly labelled example */
let dbRows=[];
async function loadDb(){if(!DB)return;try{dbRows=await DB.readings()}catch(e){dbRows=[]}}
function means(){const by={};dbRows.filter(r=>r.mic==='cube').forEach(r=>{const k=r.facade||'unassigned';(by[k]=by[k]||{});(by[k][r.freq]=by[k][r.freq]||[]).push(r.level-r.noise)});
  const out={};Object.entries(by).forEach(([k,f])=>{out[k]={};Object.entries(f).forEach(([hz,a])=>out[k][hz]=a.reduce((x,y)=>x+y,0)/a.length)});return out}
const EXAMPLE={zigzag:[22,18,14,12,10],convex:[26,24,19,16,15],spherical:[20,15,11,9,8],concave:[28,25,22,20,18]};
const CH={x:240,y:120,w:620,h:330};
function compareData(){const m=means();let lines=Object.entries(m).map(([k,v])=>({k,pts:Object.keys(v).map(Number).sort((a,b)=>a-b).map(f=>[f,v[f]])})).filter(l=>l.pts.length>1);
  const real=lines.length>0;if(!real)lines=KINDS.map(k=>({k,pts:TONES.map((f,i)=>[f,EXAMPLE[k][i]])}));
  const freqs=[...new Set(lines.flatMap(l=>l.pts.map(p=>p[0])))].sort((a,b)=>a-b);
  const all=lines.flatMap(l=>l.pts.map(p=>p[1])),hi=Math.max(30,Math.ceil(Math.max(...all,0)/10)*10);
  const lf=Math.log(freqs[0]),hf=Math.log(freqs[freqs.length-1]);
  const X=f=>freqs.length<2?CH.x+CH.w/2:CH.x+(Math.log(f)-lf)/(hf-lf)*CH.w,Y=v=>CH.y+CH.h-clamp(v/hi,0,1)*CH.h;
  return{real,freqs,lines,hi,X,Y}}

/* ---------------------------------------------------------------- crisp labels (SVG) */
function drawLabels(){
  const c=compareData();
  let h=`<g class="g" data-v="0,1,3,5"><text class="k" x="${SPK.x-34}" y="${SPK.y+82}">Speaker</text><text id="tw-hz" class="m" x="${SPK.x-34}" y="${SPK.y+104}"></text></g>`;
  h+=`<g class="g" data-v="0"><text class="m" x="${SPK.x+80}" y="${SPK.y-170}">low tone → long waves</text><text class="m" x="${SPK.x+80}" y="${SPK.y-146}">high tone → short waves</text>
    <text class="m" x="${SPK.x+80}" y="${SPK.y+200}">${TONES.join(' · ')} Hz</text></g>`;
  h+=`<g class="g" data-v="1,3,5"><text class="k" x="${BOX.x}" y="${BOX.y-18}">The box · 9 pods</text><text class="m" x="${BOX.x+BOX.w}" y="${BOX.y-18}" text-anchor="end">far end</text></g>`;
  h+=`<g class="g" data-v="3"><text class="m" x="${BOX.x}" y="${BOX.y+BOX.h+30}">● a mic in every pod</text><text class="m" x="${BOX.x+BOX.w}" y="${BOX.y+BOX.h+30}" text-anchor="end">mics at the far end ●</text></g>`;
  const[sx,sy]=podXY(selId);
  h+=`<g class="g" data-v="5">${IDS.map(id=>{const[cx,cy]=podXY(id),t=fac[id];return(t?`<text class="m" x="${cx}" y="${cy+CELL/2+18}" text-anchor="middle" style="fill:${fcol(t)};font-size:12.5px">${esc(fname(t))}</text>`:'')+
    `<rect class="hit" data-pod="${id}" x="${cx-CELL/2}" y="${cy-CELL/2}" width="${CELL}" height="${CELL}" tabindex="0" role="button" aria-label="Pod ${id}: ${esc(fname(t||'empty'))}. Choose its façade"/>`}).join('')}
    ${invPod?`<rect x="${sx-CELL/2-6}" y="${sy-CELL/2-6}" width="${CELL+12}" height="${CELL+12}" fill="none" stroke="#fff" stroke-width="1.5"/>`:''}
    <text class="m" x="${BOX.x}" y="${BOX.y+BOX.h+30}">click a pod to dress it</text></g>`;
  h+=`<g class="g" data-v="2">${KINDS.map(k=>`<text class="k" x="${FX(k)}" y="${FTOP-30}" text-anchor="middle" style="fill:${FACE[k].col}">${FACE[k].name}</text>`).join('')}
    <text class="m" x="60" y="${FTOP+FH+60}">sound →</text><text class="m" x="940" y="${FTOP+FH+60}" text-anchor="end">simplified sections</text></g>`;
  let ax='';for(let v=0;v<=c.hi;v+=10)ax+=`<text class="m" x="${CH.x-12}" y="${c.Y(v)+5}" text-anchor="end">${v}</text>`;
  c.freqs.forEach(f=>ax+=`<text class="m" x="${c.X(f)}" y="${CH.y+CH.h+28}" text-anchor="middle">${f>=1000?f/1000+'k':f}</text>`);
  const key=c.lines.map((l,n)=>`<rect x="${CH.x+n*155}" y="${CH.y+CH.h+56}" width="12" height="12" fill="${fcol(l.k)}"/><text x="${CH.x+n*155+20}" y="${CH.y+CH.h+67}">${esc(fname(l.k))}</text>`).join('');
  h+=`<g class="g" data-v="4"><text class="k" x="${CH.x}" y="${CH.y-40}">${c.real?'Your saved tests':'Example only · not measured'}</text>
    <text class="m" x="${CH.x}" y="${CH.y-16}">level in the pods · by tone (Hz)</text>${ax}${key}</g>`;
  svg.innerHTML=h;applyVis();hzLabel();
  svg.querySelectorAll('.hit').forEach(r=>{const f=()=>openInv(r.dataset.pod,r);r.onclick=f;r.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();f()}}})}
function applyVis(){svg.querySelectorAll('.g').forEach(g=>{const on=g.dataset.v.split(',').includes(String(step));g.style.opacity=on?1:0;g.style.visibility=on?'visible':'hidden'})}
const tone=()=>TONES[Math.floor((reduceMotion?0:performance.now()*.001)/6.4)%TONES.length];
function hzLabel(){const e=$('tw-hz');if(e)e.textContent=tone()+' Hz · animation'}

/* ---------------------------------------------------------------- panel */
function runPanel(){
  let grid='';for(let j=0;j<3;j++)for(let i=0;i<3;i++){const id='P'+i+j+'0',f=fac[id];
    grid+=`<button data-pod="${id}" aria-pressed="${id===invPod}" aria-label="Pod ${i+1}·${j+1}: ${esc(fname(f||'empty'))}. Choose its façade">${i+1}·${j+1}${f?`<b style="background:${fcol(f)}"></b>`:''}</button>`}
  const n=IDS.filter(id=>fac[id]).length;
  return`<div class="run"><div class="pick" aria-label="Pods">${grid}</div>
  <div><p>${n} of 9 pods dressed. ${tip('Click a pod here or in the drawing. '+'A small inventory opens with the four façades. Your choices are remembered in this browser.')}</p>
  <div class="row"><button id="t-live">Watch it live: open Live grid →</button>${tip('Live grid shows the microphones from the Arduino as the tones play. Close the Arduino IDE Serial Monitor first, and use Chrome or Edge.')}</div></div></div>`}

function text(){
  const s=STEPS[step];
  hudL.innerHTML='<div class="layername">How the test works</div>';hudR.innerHTML='';hudB.innerHTML='';
  cap.innerHTML=`<div class="th"><h2>${s.t}</h2><small>${step+1} / ${STEPS.length}</small></div>
  <p class="lead">${s.lead}${s.tip?tip(s.tip):''}</p>${s.body?`<p>${s.body}</p>`:''}
  ${step===5?runPanel():''}
  <div class="tnav"><button id="t-prev" ${step?'':'disabled'}>← Back</button>
  <div class="tdots">${STEPS.map((x,i)=>`<button data-step="${i}" aria-pressed="${i===step}" aria-label="Step ${i+1}: ${x.t}"><i></i></button>`).join('')}</div>
  <button id="t-next">${step<STEPS.length-1?'Next →':'Live grid →'}</button></div>`;
  cap.querySelectorAll('[data-step]').forEach(b=>b.onclick=()=>go(+b.dataset.step));
  $('t-prev').onclick=()=>go(step-1);$('t-next').onclick=()=>step<STEPS.length-1?go(step+1):route('live');
  if(step===5){cap.querySelectorAll('[data-pod]').forEach(b=>b.onclick=()=>openInv(b.dataset.pod,b));$('t-live').onclick=()=>route('live')}}
function go(i){const n=clamp(i,0,STEPS.length-1);const changed=n!==step;step=n;if(changed)retarget();closeInv();hideTip();applyVis();text()}

loadDb().then(()=>{if(!host.hidden){drawLabels();if(step===4)retarget()}});

let lastHz=0,lastT=0,lastF=0;
PAGES.test={view,drag:null,
  get step(){return step},go,
  show(){host.hidden=false;cap.hidden=false;document.documentElement.classList.add('pg-test');if(!renderer)build();fit();drawLabels();text()},
  hide(){host.hidden=true;cap.hidden=true;document.documentElement.classList.remove('pg-test');closeInv();hideTip()},
  trackers(){return[]},
  tick(t){if(!renderer)return;const T=reduceMotion?0:t*.001,u=mat.uniforms;
    const dt=lastT?clamp((t-lastT)/1000,0,.1):0;lastT=t;mixT=Math.min(1,mixT+dt/1.4);u.uMix.value=mixT;u.uT.value=T;
    const f=tone(),tl=clamp(26000/f,16,80),tr=clamp(f/700,.8,5)*.3;if(!lastF){lam=tl;rate=tr}lastF=f;
    lam+=(tl-lam)*.02;rate+=(tr-rate)*.02;u.uLam.value=lam;u.uRate.value=rate;
    u.uPh.value+=reduceMotion?0:dt*rate;u.uPc.value+=(Math.max(3,rate*4)-u.uPc.value)*.02;
    const sp=SPKS[step];u.uSpk.value.x+=(sp[0]-u.uSpk.value.x)*.06;u.uSpk.value.y+=(-sp[1]-u.uSpk.value.y)*.06;
    mouse.x+=(mouse.tx-mouse.x)*.14;mouse.y+=(mouse.ty-mouse.y)*.14;u.uMouse.value.set(mouse.x,-mouse.y);
    renderer.render(scene,camera);
    if(t-lastHz>400){lastHz=t;hzLabel()}}};
resize();
})();
