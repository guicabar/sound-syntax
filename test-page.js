"use strict";
/* Prototype > How the test works: the experiment told in six short steps, one idea per step.
   The picture is a low-resolution field drawn as dithered pixel gradients (visual direction inspired by DAO's Gather,
   be-of-dao.com), with crisp labels on top. The last step runs a real test with the Arduino (pod_pair_test.ino). */
(()=>{
const FACE={zigzag:{name:'Zigzag',col:'#FF4F8B'},convex:{name:'Convex',col:'#9A72FF'},spherical:{name:'Spherical',col:'#35D8D0'},concave:{name:'Concave',col:'#FFD45E'}};
const KINDS=Object.keys(FACE);
const view=makeView([4.9,3.7,5.8],[0,0,0]); /* no 3D on this page */
const ARD=window.ARDUINO,DB=window.TESTDB;
const TONES=[500,1000,2000,3000,4000];

const style=document.createElement('style');
style.textContent=`#tw{position:absolute;left:0;top:0;bottom:0;right:var(--panelw);display:flex;align-items:center;justify-content:center;padding:120px 28px 64px;pointer-events:none}
#tw[hidden]{display:none}
#tw .fr{position:relative;width:min(100%,calc((100vh - 190px)*1.6));aspect-ratio:16/10}
#tw canvas,#tw svg{position:absolute;inset:0;width:100%;height:100%}
#tw canvas{image-rendering:pixelated;image-rendering:crisp-edges}
#tw svg text{font-family:'Space Grotesk',system-ui,sans-serif;fill:#d8d7d2;font-size:17px}
#tw svg .k{font:700 13px Syncopate,'Space Grotesk',sans-serif;letter-spacing:.2em;fill:#F2F1EC;text-transform:uppercase}
#tw svg .m{fill:#9d9ca2;font-size:15px}
#tw svg .g{transition:opacity .45s}
.tsteps{display:flex;gap:6px;margin:0 0 18px}.tsteps button{width:30px;height:30px;padding:0;text-align:center}
.tnav{display:flex;justify-content:space-between;margin-top:22px}
.tip{display:inline-grid;place-items:center;width:17px;height:17px;border:1px solid var(--mute);border-radius:50%;font:600 10.5px/1 var(--sans);color:var(--mute);cursor:help;position:relative;margin-left:7px;vertical-align:2px;text-transform:none;letter-spacing:0}
.tip:hover,.tip:focus{color:var(--fg);border-color:var(--fg);outline:none}
.tip:hover::after,.tip:focus::after{content:attr(data-tip);position:absolute;right:-6px;top:24px;width:250px;background:#0d0d0f;border:1px solid #3a3a40;padding:9px 11px;font:400 12.5px/1.45 'Space Grotesk',sans-serif;color:#d8d7d2;z-index:30;white-space:normal;text-align:left}
.pick{display:grid;grid-template-columns:repeat(3,44px);gap:6px;margin:0 0 12px}.pick button{height:44px;padding:0}
.swatch{display:inline-block;width:10px;height:10px;margin-right:6px;vertical-align:0}
@media (max-width:860px){#tw{right:0;position:relative;height:62vh;padding:16px}}`;
document.head.appendChild(style);
const host=document.createElement('div');host.id='tw';host.hidden=true;
host.innerHTML='<div class="fr"><canvas></canvas><svg viewBox="0 0 1000 625" preserveAspectRatio="xMidYMid meet" aria-hidden="true"></svg></div>';
stage.appendChild(host);
const cv=host.querySelector('canvas'),svg=host.querySelector('svg');

/* ---------------------------------------------------------------- pods and their façades (remembered in this browser) */
const FKEY='sound-syntax-test-facades';
let fac={};try{fac=JSON.parse(localStorage.getItem(FKEY)||'{}')||{}}catch(e){fac={}}
const saveFac=()=>{try{localStorage.setItem(FKEY,JSON.stringify(fac))}catch(e){}};
let selId='P110';
const podFacade=id=>(id&&fac[id])||'empty';
const fname=t=>t==='unassigned'?'Unassigned':t==='empty'?'No façade':t==='bare'?'Bare pod':FACE[t]?FACE[t].name:t;
const fcol=t=>FACE[t]?FACE[t].col:t==='bare'?'#C9C4B8':'#8FA3B8';
const esc=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const tip=t=>`<span class="tip" tabindex="0" role="note" aria-label="${esc(t)}" data-tip="${esc(t)}">i</span>`;

/* ---------------------------------------------------------------- layout, in a 1000 × 625 frame */
const BOX={x:330,y:110,w:540,h:400},SPK={x:150,y:310};
const CELL=96,GAP=36,PX=BOX.x+(BOX.w-(3*CELL+2*GAP))/2,PY=BOX.y+(BOX.h-(3*CELL+2*GAP))/2;
const podXY=id=>{const i=+id[1],j=+id[2];return[PX+i*(CELL+GAP)+CELL/2,PY+j*(CELL+GAP)+CELL/2]};
const MICS={right:{x:150,y:190,label:'right of speaker'},left:{x:150,y:430,label:'left of speaker'}};
const FX=k=>190+KINDS.indexOf(k)*180;   /* façade sections on step 3 */

/* ---------------------------------------------------------------- the steps */
const STEPS=[
 {t:'A sound',lead:'A small speaker plays one pure tone at a time.',
  body:'Five tones, from low to high: 500, 1000, 2000, 3000 and 4000 Hz. Low tones make long waves, high tones short ones.',
  tip:'The whole sweep of five tones is repeated five times (five rounds), so every result is an average.'},
 {t:'The box',lead:'The speaker sits at one end of a closed box.',
  body:'Inside the box is one layer of our model: nine 3D-printed pods, each a 46 mm cube, in a 3 × 3 grid.',
  tip:'The full model has three layers of nine pods. We test one layer at a time.'},
 {t:'Four façades',lead:'Each pod can wear one of four façade panels.',
  body:'Zigzag, convex, spherical and concave. The pod stays the same: only the shape of its outside surface changes.',
  tip:'Drawn here as simplified sections, with the sound arriving from the left. The panels are taped onto the pod, so they are quick to swap.'},
 {t:'Listening',lead:'Three microphones listen.',
  body:'One inside the pod we are testing, and one on each side of the speaker. For every tone we measure how loud it is, and how loud the box is with the speaker off.',
  tip:'The difference is “dB above background”. Less than 6 dB above background is too quiet to trust. The mics beside the speaker check that every tone played at the same strength.'},
 {t:'Compare',lead:'Swap the façade, play the same tones, compare.',
  body:'Each façade gets its own line. A lower line means less of that tone reached the microphone inside the pod.',
  tip:'Lines only appear once real tests are saved. Until then the picture is an example, not a result.'},
 {t:'Run a test',lead:'Your turn.',body:'',tip:''}];
let step=0;

/* ---------------------------------------------------------------- pixel field */
const PW=200,PH=125,SC=1000/PW;
cv.width=PW;cv.height=PH;
const ctx=cv.getContext('2d'),img=ctx.createImageData(PW,PH),buf=new Float32Array(PW*PH*3);
const BAYER=[0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5].map(v=>(v+.5)/16),LV=4;
const rgb=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255);
const WHITE=[1,.98,.94],WARM=[1,.86,.62];
const vis=[1,0,0,0,0,0];   /* eased visibility of each step's picture */
function add(i,c,a){if(a<=.004)return;buf[i]+=c[0]*a;buf[i+1]+=c[1]*a;buf[i+2]+=c[2]*a}

/* waves leaving the speaker to the right; spacing and speed follow the tone */
function waves(T,freq,amp,reach){
  const lam=clamp(26000/freq,14,70),rate=clamp(freq/700,.8,5);
  for(let py=0;py<PH;py++)for(let px=0;px<PW;px++){const x=px*SC+SC/2,y=py*SC+SC/2,dx=x-SPK.x-14,dy=y-SPK.y;if(dx<0)continue;
    const d=Math.hypot(dx,dy),ang=Math.abs(Math.atan2(dy,dx));if(ang>1.25)continue;
    const ph=d/lam-T*rate,w=Math.pow(Math.max(0,Math.cos(2*Math.PI*ph)),2),fall=Math.exp(-d/reach)*(1-ang/1.25);
    add((py*PW+px)*3,WARM,amp*w*fall)}}
function glow(cx,cy,r,c,a){if(a<=0)return;const x0=Math.max(0,Math.floor((cx-3*r)/SC)),x1=Math.min(PW-1,Math.ceil((cx+3*r)/SC)),y0=Math.max(0,Math.floor((cy-3*r)/SC)),y1=Math.min(PH-1,Math.ceil((cy+3*r)/SC));
  for(let py=y0;py<=y1;py++)for(let px=x0;px<=x1;px++){const dx=px*SC+SC/2-cx,dy=py*SC+SC/2-cy;add((py*PW+px)*3,c,a*Math.exp(-(dx*dx+dy*dy)/(r*r)))}}
function block(x0,y0,w,h,c,a,soft=10){if(a<=0)return;const X0=Math.max(0,Math.floor((x0-2*soft)/SC)),X1=Math.min(PW-1,Math.ceil((x0+w+2*soft)/SC)),Y0=Math.max(0,Math.floor((y0-2*soft)/SC)),Y1=Math.min(PH-1,Math.ceil((y0+h+2*soft)/SC));
  for(let py=Y0;py<=Y1;py++)for(let px=X0;px<=X1;px++){const x=px*SC+SC/2,y=py*SC+SC/2,dx=Math.max(x0-x,0,x-x0-w),dy=Math.max(y0-y,0,y-y0-h),d=Math.hypot(dx,dy);
    add((py*PW+px)*3,c,a*(d===0?.55+.45*(1-(y-y0)/h):Math.exp(-d/soft)*.5))}}
/* simplified section of a façade, outside surface on the left; s(v) = how far the surface sticks out at height v (0..1) */
const PROFILE={zigzag:v=>34*(1-Math.abs(((v*4)%1)*2-1)),convex:v=>46*Math.sqrt(Math.max(0,1-Math.pow(2*v-1,2))),
  spherical:v=>{const k=(v*3)%1;return 26*Math.sqrt(Math.max(0,1-Math.pow(2*k-1,2)))},concave:v=>40*Math.pow(2*v-1,2)};
const FTOP=170,FH=300,FBACK=60;
function facade(k,T,a){if(a<=.01)return;const c=rgb(FACE[k].col),bx=FX(k)+FBACK/2,prof=PROFILE[k];
  for(let py=Math.floor(FTOP/SC);py<=Math.ceil((FTOP+FH)/SC);py++){const y=py*SC+SC/2,v=(y-FTOP)/FH;if(v<0||v>1)continue;const front=bx-20-prof(v);
    for(let px=Math.floor((front-40)/SC);px<=Math.ceil(bx/SC);px++){if(px<0||px>=PW)continue;const x=px*SC+SC/2,i=(py*PW+px)*3;
      if(x>=front)add(i,c,a*(.35+.65*Math.exp(-(x-front)/26)));
      else add(i,WARM,a*.35*Math.pow(Math.max(0,Math.cos(2*Math.PI*(x-T*60)/22)),2)*Math.exp(-(front-x)/30))}}}

function render(T){
  buf.fill(0);
  const S=ARD&&ARD.state,live=S&&S.connected;
  const freq=live?(S.playing||0):TONES[Math.floor(T/2.4)%TONES.length];
  const near=vis[1]+vis[3]+vis[5],wA=(vis[0]+near)*(live?(S.playing?1:.12):.8);
  if(freq&&wA>.01)waves(T,freq,Math.min(1,wA),near>.3?420:300);
  if(vis[2]+vis[4]<.5)glow(SPK.x,SPK.y,30,WHITE,.5*(1-2*(vis[2]+vis[4])));
  const boxA=Math.min(1,near);
  if(boxA>.01)for(let i=0;i<3;i++)for(let j=0;j<3;j++){const id='P'+i+j+'0',[cx,cy]=podXY(id),t=fac[id],sel=vis[3]+vis[5]>.3&&id===selId;
    block(cx-CELL/2,cy-CELL/2,CELL,CELL,t&&t!=='bare'?rgb(FACE[t].col):[.55,.6,.68],boxA*(sel?.9:.28),8)}
  /* mic glows follow live readings when there are any, otherwise a gentle pulse */
  const micA=vis[3]+vis[5];
  if(micA>.01){const last=S&&S.last,lvl=(k,n)=>last&&last.mics[k]?clamp((last.mics[k].level-last.mics[k].noise)/30,.1,1):.45+.3*Math.sin(T*3+n);
    const[cx,cy]=podXY(selId);glow(cx,cy,22,WHITE,micA*lvl('cube',0));glow(MICS.right.x,MICS.right.y,18,WHITE,micA*lvl('right',2));glow(MICS.left.x,MICS.left.y,18,WHITE,micA*lvl('left',4))}
  KINDS.forEach(k=>facade(k,T,vis[2]));
  if(vis[4]>.01)compareField(vis[4]);
  /* quantise the brightness to a few levels with a 4 × 4 ordered dither: the pixel-gradient look */
  const d=img.data;
  for(let py=0;py<PH;py++)for(let px=0;px<PW;px++){const i=py*PW+px,b=BAYER[(py&3)*4+(px&3)];
    const r=buf[i*3],g=buf[i*3+1],bl=buf[i*3+2],m=Math.max(r,g,bl);
    const q=m<.05?0:Math.min(LV,Math.floor(Math.min(1,m)*LV+b))/LV,f=q?q*255/m:0;   /* dither the brightness, keep the hue */
    d[i*4]=r*f;d[i*4+1]=g*f;d[i*4+2]=bl*f;d[i*4+3]=255}
  ctx.putImageData(img,0,0)}

/* ---------------------------------------------------------------- step 5: compare (real saved tests, or a clearly labelled example) */
let dbRows=[],dbTests=[],dbErr=null;
async function loadDb(){if(!DB)return;try{[dbTests,dbRows]=await Promise.all([DB.tests(),DB.readings()]);dbErr=null}catch(e){dbErr=e.message}}
function means(){const by={};dbRows.filter(r=>r.mic==='cube').forEach(r=>{const k=r.facade||'unassigned';(by[k]=by[k]||{});(by[k][r.freq]=by[k][r.freq]||[]).push(r.level-r.noise)});
  const out={};Object.entries(by).forEach(([k,f])=>{out[k]={};Object.entries(f).forEach(([hz,a])=>out[k][hz]=a.reduce((x,y)=>x+y,0)/a.length)});return out}
const EXAMPLE={zigzag:[22,18,14,12,10],convex:[26,24,19,16,15],spherical:[20,15,11,9,8],concave:[28,25,22,20,18]};
const CH={x:240,y:120,w:620,h:330};
function compareData(){const m=means(),real=Object.keys(m).length>0,freqs=real?[...new Set(dbRows.map(r=>r.freq))].sort((a,b)=>a-b):TONES;
  const lines=real?Object.entries(m).map(([k,v])=>({k,pts:freqs.filter(f=>v[f]!=null).map(f=>[f,v[f]])})):KINDS.map(k=>({k,pts:TONES.map((f,i)=>[f,EXAMPLE[k][i]])}));
  const all=lines.flatMap(l=>l.pts.map(p=>p[1])),hi=Math.max(30,Math.ceil(Math.max(...all,0)/10)*10);
  const lf=Math.log(freqs[0]),hf=Math.log(freqs[freqs.length-1]);
  const X=f=>freqs.length<2?CH.x+CH.w/2:CH.x+(Math.log(f)-lf)/(hf-lf)*CH.w,Y=v=>CH.y+CH.h-clamp(v/hi,0,1)*CH.h;
  return{real,freqs,lines,hi,X,Y}}
let cmp=null;
function compareField(a){const c=cmp||(cmp=compareData());
  c.lines.forEach(l=>{const col=rgb(fcol(l.k));for(let n=0;n+1<l.pts.length;n++){const[f0,v0]=l.pts[n],[f1,v1]=l.pts[n+1];
    for(let s=0;s<=16;s++){const t=s/16;glow(c.X(f0)+(c.X(f1)-c.X(f0))*t,c.Y(v0)+(c.Y(v1)-c.Y(v0))*t,9,col,a*(c.real?.5:.28))}}})}

/* ---------------------------------------------------------------- crisp labels (SVG) */
function drawLabels(){
  const c=cmp=compareData();
  const speaker=`<rect x="${SPK.x-34}" y="${SPK.y-22}" width="26" height="44" fill="none" stroke="#F2F1EC" stroke-width="2"/><polygon points="${SPK.x-8},${SPK.y-22} ${SPK.x+18},${SPK.y-44} ${SPK.x+18},${SPK.y+44} ${SPK.x-8},${SPK.y+22}" fill="none" stroke="#F2F1EC" stroke-width="2"/>`;
  let h=`<g class="g" data-v="0,1,3,5">${speaker}<text class="k" x="${SPK.x-34}" y="${SPK.y+82}">Speaker</text><text id="tw-hz" class="m" x="${SPK.x-34}" y="${SPK.y+104}"></text></g>`;
  h+=`<g class="g" data-v="0"><text class="m" x="${SPK.x+70}" y="${SPK.y-160}">low tone → long waves</text><text class="m" x="${SPK.x+70}" y="${SPK.y-136}">high tone → short waves</text>
    <text class="m" x="${SPK.x+70}" y="${SPK.y+190}">${TONES.join(' · ')} Hz</text></g>`;
  let pods='';for(let i=0;i<3;i++)for(let j=0;j<3;j++){const[cx,cy]=podXY('P'+i+j+'0');pods+=`<rect x="${cx-CELL/2}" y="${cy-CELL/2}" width="${CELL}" height="${CELL}" fill="none" stroke="#cfd8e0" stroke-opacity=".55"/>`}
  h+=`<g class="g" data-v="1,3,5"><rect x="${BOX.x}" y="${BOX.y}" width="${BOX.w}" height="${BOX.h}" fill="none" stroke="#F2F1EC" stroke-width="2"/>${pods}
    <text class="k" x="${BOX.x}" y="${BOX.y-18}">The box · one layer of 9 pods</text><text class="m" x="${BOX.x}" y="${BOX.y+BOX.h+30}">seen from above</text></g>`;
  const[sx,sy]=podXY(selId),sf=podFacade(selId);
  h+=`<g class="g" data-v="3,5"><rect x="${sx-CELL/2-6}" y="${sy-CELL/2-6}" width="${CELL+12}" height="${CELL+12}" fill="none" stroke="#fff" stroke-width="2.5"/>
    <text class="m" x="${sx}" y="${sy+CELL/2+26}" text-anchor="middle" style="fill:#fff">mic in pod</text>
    ${['right','left'].map(k=>`<circle cx="${MICS[k].x}" cy="${MICS[k].y}" r="6" fill="#fff"/><text class="m" x="${MICS[k].x+16}" y="${MICS[k].y+5}">mic ${MICS[k].label}</text>`).join('')}
    <text class="m" x="${sx}" y="${sy-CELL/2-16}" text-anchor="middle" style="fill:${fcol(sf)}">${esc(fname(sf))}</text></g>`;
  h+=`<g class="g" data-v="2">${KINDS.map(k=>`<text class="k" x="${FX(k)}" y="${FTOP-30}" text-anchor="middle" style="fill:${FACE[k].col}">${FACE[k].name}</text>`).join('')}
    <text class="m" x="100" y="${FTOP+FH+50}">sound →</text><text class="m" x="900" y="${FTOP+FH+50}" text-anchor="end">simplified sections</text></g>`;
  let ax='';for(let v=0;v<=c.hi;v+=10)ax+=`<line x1="${CH.x}" x2="${CH.x+CH.w}" y1="${c.Y(v)}" y2="${c.Y(v)}" stroke="#2a2a30"/><text class="m" x="${CH.x-12}" y="${c.Y(v)+5}" text-anchor="end">${v}</text>`;
  c.freqs.forEach(f=>ax+=`<text class="m" x="${c.X(f)}" y="${CH.y+CH.h+28}" text-anchor="middle">${f>=1000?f/1000+'k':f}</text>`);
  const lines=c.lines.map(l=>`<polyline points="${l.pts.map(p=>c.X(p[0]).toFixed(1)+','+c.Y(p[1]).toFixed(1)).join(' ')}" fill="none" stroke="${fcol(l.k)}" stroke-width="2.5"${c.real?'':' stroke-dasharray="6 6"'}/>`).join('');
  const key=c.lines.map((l,n)=>`<rect x="${CH.x+n*155}" y="${CH.y+CH.h+56}" width="12" height="12" fill="${fcol(l.k)}"/><text x="${CH.x+n*155+20}" y="${CH.y+CH.h+67}">${esc(fname(l.k))}</text>`).join('');
  h+=`<g class="g" data-v="4"><text class="k" x="${CH.x}" y="${CH.y-40}">${c.real?'Your saved tests':'Example only · not measured'}</text>
    <text class="m" x="${CH.x}" y="${CH.y-16}">dB above background · mic in the pod · by tone (Hz)</text>${ax}${lines}${key}</g>`;
  svg.innerHTML=h;applyVis();hzLabel()}
function applyVis(){svg.querySelectorAll('.g').forEach(g=>g.style.opacity=g.dataset.v.split(',').includes(String(step))?1:0)}
function hzLabel(){const e=$('tw-hz');if(!e)return;const S=ARD&&ARD.state;
  e.textContent=S&&S.connected?(S.playing?S.playing+' Hz':'silent'):TONES[Math.floor((reduceMotion?0:performance.now()*.001)/2.4)%TONES.length]+' Hz · demo'}

/* ---------------------------------------------------------------- panel */
function runPanel(){
  const S=ARD?ARD.state:null,t=podFacade(selId);
  let grid='';for(let j=0;j<3;j++)for(let i=0;i<3;i++){const id='P'+i+j+'0',f=fac[id];grid+=`<button data-pod="${id}" aria-pressed="${id===selId}" aria-label="Pod ${id}" style="${f?`border-bottom:3px solid ${fcol(f)}`:''}">${i+1}·${j+1}</button>`}
  const ready=S&&S.connected&&!S.running;
  return`<h3>1 · Pick the pod ${tip('The grid seen from above, speaker on the left. Put the microphone in this pod.')}</h3>
  <div class="pick">${grid}</div>
  <h3>2 · What it is wearing ${tip('The façade panel taped on this pod. Each test is saved under this pod and façade. The choice is remembered in this browser.')}</h3>
  <div class="row">${[...KINDS,'bare'].map(k=>`<button data-put="${k}" aria-pressed="${t===k}"><span class="swatch" style="background:${fcol(k)}"></span>${fname(k)}</button>`).join('')}</div>
  <h3>3 · Connect and start ${tip('Chrome or Edge only. Close the Arduino IDE Serial Monitor first: only one program can use the board at a time. You can also start with the button on the board.')}</h3>
  ${ARD?`<p id="t-ard-status">${esc(S.status)}</p>
  <div class="row"><button id="t-ard-con" aria-pressed="${S.connected}">${S.connected?'Disconnect':'Connect Arduino'}</button><button id="t-ard-run" ${ready&&t!=='empty'?'':'disabled'}>Start test</button></div>
  ${t==='empty'?'<p>Pick what the pod is wearing first.</p>':''}`:'<p>The Arduino link did not load.</p>'}
  <h3>Saved ${tip('Every finished test is saved in this browser. Step 5 compares the façades.')}</h3>
  <p>${dbErr?'The local database is not available here.':`${dbTests.length} test${dbTests.length===1?'':'s'} saved`}</p>
  <div class="row"><button id="t-db-csv" ${dbTests.length?'':'disabled'}>Download CSV</button></div>`}

function text(){
  const s=STEPS[step];
  hudL.innerHTML=`<div class="layername">How the test works</div><div style="color:var(--mute)">Step ${step+1} of ${STEPS.length} · ${s.t}</div>`;hudR.innerHTML='';
  hudB.innerHTML='<span>← → to move through the steps</span>';
  panel.innerHTML=`<div class="tsteps">${STEPS.map((x,i)=>`<button data-step="${i}" aria-pressed="${i===step}" aria-label="Step ${i+1}: ${x.t}">${i+1}</button>`).join('')}</div>
  <h2>${s.t}</h2><p class="lead">${s.lead}${s.tip?tip(s.tip):''}</p>${s.body?`<p>${s.body}</p>`:''}
  ${step===5?runPanel():''}
  <div class="tnav"><button id="t-prev" ${step?'':'disabled'}>← Back</button><button id="t-next" ${step<STEPS.length-1?'':'disabled'}>Next →</button></div>`;
  panel.querySelectorAll('[data-step]').forEach(b=>b.onclick=()=>go(+b.dataset.step));
  $('t-prev').onclick=()=>go(step-1);$('t-next').onclick=()=>go(step+1);
  if(step===5){
    panel.querySelectorAll('[data-pod]').forEach(b=>b.onclick=()=>{selId=b.dataset.pod;drawLabels();text()});
    panel.querySelectorAll('[data-put]').forEach(b=>b.onclick=()=>{fac[selId]=b.dataset.put;saveFac();drawLabels();text()});
    if(ARD){$('t-ard-con').onclick=()=>ARD.state.connected?ARD.disconnect():ARD.connect();$('t-ard-run').onclick=()=>ARD.start()}
    if(DB)$('t-db-csv').onclick=()=>DB.exportCsv()}}
function go(i){step=clamp(i,0,STEPS.length-1);applyVis();text()}

/* ---------------------------------------------------------------- live Arduino: each test is saved under the pod + façade chosen when it started */
let testCtx=null,wasRunning=false,savedSummary=null,ardKey='';
if(ARD)ARD.on(async S=>{
  if(S.running&&!wasRunning)testCtx={pod:selId,facade:podFacade(selId)};
  wasRunning=S.running;
  if(DB&&S.summary&&S.summary!==savedSummary){savedSummary=S.summary;const ctx=testCtx||{pod:null,facade:'unassigned'};
    const rows=S.rows.filter(r=>r.test===S.summary.test);
    if(rows.length){try{await DB.add({pod:ctx.pod,facade:ctx.facade,boardTest:S.summary.test},rows)}catch(e){dbErr=e.message}await loadDb();if(!host.hidden){drawLabels();text()}}}
  if(host.hidden)return;
  hzLabel();
  const key=[S.connected,S.running].join();
  if(key!==ardKey){ardKey=key;if(step===5)text()}else{const st=$('t-ard-status');if(st)st.textContent=S.status}});
loadDb().then(()=>{cmp=null;if(!host.hidden)drawLabels()});

let lastHz=0;
PAGES.test={view,drag:null,
  get step(){return step},go,
  show(){host.hidden=false;drawLabels();text()},
  hide(){host.hidden=true},
  trackers(){return[]},
  tick(t){const T=reduceMotion?0:t*.001;
    for(let i=0;i<vis.length;i++)vis[i]+=((i===step?1:0)-vis[i])*.08;
    render(T);
    if(t-lastHz>400){lastHz=t;hzLabel()}}};
resize();
})();
