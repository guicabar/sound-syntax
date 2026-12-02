"use strict";
/* Prototype > How the test works: a flat diagram of the logic of the experiment.
   sound source -> the box with the pods -> a sensor in every pod -> what we compare. */
(()=>{
const K=window.PROTOKIT;
const FACE=K?K.FAC:{zigzag:{name:'Zigzag',col:'#FF4F8B'},convex:{name:'Convex',col:'#9A72FF'},spherical:{name:'Spherical',col:'#35D8D0'},concave:{name:'Concave',col:'#FFD45E'}};
const view=makeView([4.9,3.7,5.8],[0,0,0]); /* no 3D on this page: the diagram sits over an empty stage */
const NS='http://www.w3.org/2000/svg';

const style=document.createElement('style');
style.textContent=`#logic{position:absolute;left:0;top:0;bottom:0;right:var(--panelw);display:flex;align-items:center;justify-content:center;padding:74px 18px 54px;pointer-events:none}
#logic[hidden]{display:none}#logic svg{width:100%;height:100%;max-width:1060px;overflow:visible}
#logic text{font-family:'Space Grotesk',system-ui,sans-serif;fill:#bdbcc0;font-size:15px}
#logic .h{font:700 12.5px Syncopate,'Space Grotesk',sans-serif;letter-spacing:.22em;fill:#F2F1EC;text-transform:uppercase}
#logic .s{font-size:13.5px;fill:#8d8c92}#logic .n{font:700 12px Syncopate,sans-serif;fill:#000;text-anchor:middle}
#logic .g{transition:opacity .25s}
@media (max-width:860px){#logic{right:0;position:relative;height:60vh}}`;
document.head.appendChild(style);
const host=document.createElement('div');host.id='logic';host.hidden=true;stage.appendChild(host);

/* the layer of pods shown from above: the real facades of the bottom layer of our model */
const layer=[0,1,2].map(i=>[0,1,2].map(j=>{const p=K&&K.P.pods.find(q=>q.ijk[0]===i&&q.ijk[1]===j&&q.ijk[2]===0);return p?p.facade:'zigzag'}));
const W=1000,H=650,BX=250,BY=104,BW=480,BH=320,CELL=70,GAP=34,X0=BX+(BW-(3*CELL+2*GAP))/2,Y0=BY+(BH-(3*CELL+2*GAP))/2;
const num=(n,x,y)=>`<circle cx="${x}" cy="${y}" r="11" fill="#F2F1EC"/><text class="n" x="${x}" y="${y+4}">${n}</text>`;
const pods='<g id="podsg" style="pointer-events:auto"></g>';
const api=()=>PAGES.proto&&PAGES.proto.api;
const tcol=t=>t==='bare'?'#C9C4B8':FACE[t].col;
const tname=t=>t==='bare'?'Bare pod':t?FACE[t].name:'Empty';
let selId=null,halos=[];
function drawPods(){const a=api(),g=host.querySelector('#podsg');let h='';
  for(let i=0;i<3;i++)for(let j=0;j<3;j++){const id='P'+i+j+'0',type=a?a.typeOf(i*9+j*3):null,x=X0+i*(CELL+GAP),y=Y0+j*(CELL+GAP),cx=x+CELL/2,cy=y+CELL/2,on=selId===id;
    const c=type?tcol(type):'#8FA3B8';
    h+=`<g class="pp" data-id="${id}" tabindex="0" role="button" aria-label="Pod ${id}: ${tname(type)}" style="cursor:pointer"><rect x="${x-6}" y="${y-6}" width="${CELL+12}" height="${CELL+12}" fill="transparent"/>`+
    (type?`<rect x="${x}" y="${y}" width="${CELL}" height="${CELL}" fill="${c}" fill-opacity=".13" stroke="${c}" stroke-width="1.6"/><rect x="${x+16}" y="${y+16}" width="${CELL-32}" height="${CELL-32}" fill="none" stroke="${c}" stroke-opacity=".5"/><circle class="halo" cx="${cx}" cy="${cy}" r="10" fill="none" stroke="#fff" stroke-opacity=".4"/><circle cx="${cx}" cy="${cy}" r="4.5" fill="#FFF4B8"/>`
      :`<rect x="${x}" y="${y}" width="${CELL}" height="${CELL}" fill="none" stroke="${c}" stroke-opacity=".6" stroke-dasharray="5 5"/><path d="M${cx-8} ${cy}H${cx+8}M${cx} ${cy-8}V${cy+8}" stroke="${c}" stroke-opacity=".7" stroke-width="1.5"/>`)+
    (on?`<rect x="${x-5}" y="${y-5}" width="${CELL+10}" height="${CELL+10}" fill="none" stroke="#fff" stroke-width="2"/>`:'')+`</g>`}
  g.innerHTML=h;halos=[...g.querySelectorAll('.halo')];
  g.querySelectorAll('.pp').forEach(e=>{const f=()=>{selId=selId===e.dataset.id?null:e.dataset.id;drawPods();text()};e.onclick=f;e.onkeydown=ev=>{if(ev.key==='Enter'||ev.key===' '){ev.preventDefault();f()}}})}
const legend=Object.entries(FACE).map(([k,f],n)=>`<rect x="${BX+n*122}" y="470" width="11" height="11" fill="${f.col}"/><text x="${BX+n*122+18}" y="480" class="s">${f.name}</text>`).join('');
/* sound source: a fan of soft dots in front of the speaker, lit by rings like "Inside the pods".
   Ring spacing and speed follow the tone the Arduino is playing (low = wide and slow, high = tight and fast). */
const MX=124,MY=260,MR=118,mist=[],mrnd=rng(7);
for(let n=0;n<260;n++){const a=(mrnd()-.5)*1.95,r=8+Math.sqrt(mrnd())*(MR-8);mist.push({a,r,s:1.2+mrnd()*1.6,j:mrnd()})}
const waves=`<defs><radialGradient id="mistdot"><stop offset="0" stop-color="#fff"/><stop offset=".45" stop-color="#fff" stop-opacity=".55"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs><g id="mist"></g>
 <text id="src-f" x="20" y="340" style="fill:#fff;font-size:14px"></text>`;
const ARD=window.ARDUINO,MICS=ARD?ARD.MICS:[['cube','Cube (A2)'],['right','Right (A0)'],['left','Left (A6)']],BARW=154,BAR_DB=40;
let rowsHtml='';MICS.forEach(([k,l],n)=>{const y=170+n*66;rowsHtml+=`<text x="796" y="${y}" class="s">${l.toUpperCase()}</text><text id="mic-v-${k}" x="950" y="${y}" class="s" text-anchor="end" style="fill:#fff">— dB</text><rect x="796" y="${y+10}" width="${BARW}" height="8" fill="none" stroke="#6a6970"/><rect id="mic-b-${k}" x="796" y="${y+10}" width="0" height="8" fill="#F2F1EC"/>`});
rowsHtml+=`<text id="mic-now" x="796" y="400" class="s">dB above background</text>`;
const cards=[['POSITION','Near side against far side',`<rect x="268" y="588" width="20" height="14" fill="none" stroke="#bdbcc0"/><rect x="296" y="592" width="20" height="10" fill="none" stroke="#bdbcc0"/><rect x="324" y="596" width="20" height="6" fill="none" stroke="#bdbcc0"/>`],
  ['FAÇADE','One type against another',Object.values(FACE).map((f,n)=>`<rect x="${518+n*28}" y="588" width="20" height="14" fill="${f.col}" fill-opacity=".8"/>`).join('')],
  ['TONE','Low against high',[125,250,500,1000,2000].map((h,n)=>`<text x="${768+n*40}" y="600" class="s">${h>=1000?h/1000+'k':h}</text>`).join('')]];
const cardsSvg=cards.map(([t,s,art],n)=>{const x=250+n*250;return`<rect x="${x}" y="530" width="230" height="84" fill="none" stroke="#55585e"/><text x="${x+14}" y="554" class="h" style="font-size:11px">${t}</text><text x="${x+14}" y="574" class="s" style="font-size:12.5px">${s}</text>${art}`}).join('');

host.innerHTML=`<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Diagram of the test: a sound source, the box with the pods, a sensor in every pod, and what we compare.">
<g class="g" data-g="0">${num(1,32,40)}<text x="52" y="45" class="h">Sound source</text>
 <rect x="40" y="232" width="36" height="56" fill="none" stroke="#F2F1EC" stroke-width="1.6"/><polygon points="76,232 124,200 124,320 76,288" fill="none" stroke="#F2F1EC" stroke-width="1.6"/>${waves}
 <text x="20" y="372" class="s">One test tone at a time,</text><text x="20" y="392" class="s">sent from one side of the box.</text>
 <text id="src-t0" x="20" y="430" class="s">Proposed tones</text><text id="src-t1" x="20" y="452" style="fill:#fff;font-size:14px">125 · 250 · 500 Hz</text><text id="src-t2" x="20" y="472" style="fill:#fff;font-size:14px">1000 · 2000 Hz</text></g>
<g class="g" data-g="1">${num(2,BX+8,40)}<text x="${BX+28}" y="45" class="h">The box and the pods</text>
 <rect x="${BX}" y="${BY}" width="${BW}" height="${BH}" fill="none" stroke="#cfd8e0" stroke-width="1.6"/><rect x="${BX+9}" y="${BY+9}" width="${BW-18}" height="${BH-18}" fill="none" stroke="#55585e"/>${pods}
 <g id="flow"></g>
 <text x="${BX}" y="448" class="s">One layer of the 3 × 3 × 3 grid, seen from above. There are three layers.</text>${legend}</g>
<g class="g" data-g="2">${num(3,792,40)}<text x="812" y="45" class="h">Sensors</text>
 <rect x="780" y="${BY}" width="196" height="${BH}" fill="none" stroke="#55585e"/><text x="796" y="136" class="s" style="fill:#F2F1EC">Level at each sensor</text>${rowsHtml}
 <path d="M${BX+BW+4} 264 H776" stroke="#bdbcc0" stroke-width="1.4" fill="none"/><path d="M768 258 L778 264 L768 270" stroke="#bdbcc0" stroke-width="1.4" fill="none"/>
 <text x="780" y="448" class="s">Three mics: one in the cube, one</text><text x="780" y="468" class="s">on each side of the speaker.</text></g>
<g class="g" data-g="3">${num(4,32,516)}<text x="52" y="521" class="h">What we compare</text>
 <path d="M878 ${BY+BH+4} V500" stroke="#bdbcc0" stroke-width="1.2" stroke-dasharray="4 4" fill="none"/>${cardsSvg}</g>
</svg>`;
const flow=host.querySelector('#flow'),NP=36,parts=[],rnd=rng(11);
for(let n=0;n<NP;n++){const c=document.createElementNS(NS,'circle');c.setAttribute('r','2.3');c.setAttribute('fill','#fff');flow.appendChild(c);parts.push({c,y:BY+16+rnd()*(BH-32),s:60+70*rnd(),o:rnd()})}
const mistG=host.querySelector('#mist');
mist.forEach(d=>{d.c=document.createElementNS(NS,'circle');d.c.setAttribute('r',d.s.toFixed(2));d.c.setAttribute('fill','url(#mistdot)');mistG.appendChild(d.c)});
const groups=[...host.querySelectorAll('.g')];

/* ------------------------------------------------------------ panel */
const STEPS=[['Sound source','One test tone at a time, sent from one side of the box.'],
 ['The box and the pods','A 3 × 3 × 3 grid of printed pods, each wearing one of four façade panels.'],
 ['Sensors','Three mics read the level in dB: one in the cube, one on each side of the speaker. Connect the Arduino below to see them live.'],
 ['What we compare','Near side against far side, one façade against another, low tones against high ones.']];
let hl=-1;
function mark(){groups.forEach((g,i)=>g.style.opacity=hl<0||hl===i?1:.2)}
function text(){
  hudL.innerHTML='<div class="layername">The logic of the test</div><div style="color:var(--mute)">Prototype · how the test works</div>';hudR.innerHTML='';hudB.innerHTML='';
  panel.innerHTML=`<h2>The logic of the test</h2><p class="lead">One sound goes in, a sensor in every pod reads what arrives, and we compare.</p>
  <table>${STEPS.map(([t,d],i)=>`<tr class="use${hl===i?' on':''}" tabindex="0" data-hl="${i}"><td><b>${i+1} · ${t}</b><br><span style="color:var(--mute)">${d}</span></td></tr>`).join('')}</table>
  <div class="row"><button id="t-all" aria-pressed="${hl<0}">Show all</button></div>
  ${arduinoPanel()}
  ${dbPanel()}
  <h3>Choose the pods</h3>
  <p>${selId?`Pod <b>${selId}</b> is selected. Pick what goes in it:`:'Click a pod in the diagram, then pick what goes in it. The choice is shared with the simulation.'}</p>
  <div class="row">${selId?['zigzag','convex','spherical','concave','bare',''].map(t=>`<button data-put="${t}" style="${t?`border-color:${tcol(t)}`:''}">${tname(t||null)}</button>`).join(''):''}</div>
  <div class="row"><button id="t-shuf">Shuffle all 27</button><button id="t-clr">Clear</button></div>
  <p>Our Rhino model also gives the centre pod, P111, a buzzer. Which sound source the real test uses is still to be confirmed, so the source here is only a symbol.</p>
  <div class="row"><button id="t-sim">Fill the grid in the simulation →</button><button id="t-res">Open the results →</button></div>
  <div class="note">Pods and façade colours: our Rhino model, bottom layer of 22_Matrix_In_Box. The dots at the speaker follow the tone the Arduino is playing when it is connected; the rest of the dots are an illustration, not an acoustic simulation. Visual direction inspired by DAO’s Pandora (be-of-dao.com).</div>`;
  panel.querySelectorAll('[data-hl]').forEach(r=>{const f=()=>{hl=hl===+r.dataset.hl?-1:+r.dataset.hl;mark();text()};r.onclick=f;r.onkeydown=e=>{if(e.key==='Enter')f()}});
  panel.querySelectorAll('[data-put]').forEach(b=>b.onclick=()=>{const a=api();if(a)a.setFacade([selId],b.dataset.put||null);drawPods();text()});
  $('t-shuf').onclick=()=>{const a=api();if(a&&a.shuffle)a.shuffle();drawPods();text()};
  $('t-clr').onclick=()=>{const a=api();if(a)a.setFacade(a.pods().map(p=>p.id),null);selId=null;drawPods();text()};
  $('t-all').onclick=()=>{hl=-1;mark();text()};
  if(ARD){$('t-ard-con').onclick=()=>ARD.state.connected?ARD.disconnect():ARD.connect();$('t-ard-run').onclick=()=>ARD.start()}
  if(DB){panel.querySelectorAll('[data-cmic]').forEach(b=>b.onclick=()=>{chartMic=b.dataset.cmic;text()});
    panel.querySelectorAll('[data-cpod]').forEach(b=>b.onclick=()=>{chartPod=b.dataset.cpod;text()});
    panel.querySelectorAll('[data-del]').forEach(b=>b.onclick=async()=>{await DB.remove(+b.dataset.del);await loadDb();text()});
    $('t-db-csv').onclick=()=>DB.exportCsv();$('t-db-json').onclick=()=>DB.exportJson()}$('t-sim').onclick=()=>route('proto');$('t-res').onclick=()=>route('results')}
function go(i){hl=clamp(i,-1,3);mark();text()}

/* ------------------------------------------------------------ live Arduino */
const DB=window.TESTDB;
const esc=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const podIndex=id=>{const i=+id[1],j=+id[2];return i*9+j*3};   /* bottom-layer pod id P ij 0 -> simulation index */
const podFacade=id=>{const a=api(),t=a&&id?a.typeOf(podIndex(id)):null;return t||'empty'};
const fname=t=>t==='unassigned'?'Unassigned':t==='empty'?'Empty':tname(t);
const fcol=t=>FACE[t]?FACE[t].col:t==='bare'?'#C9C4B8':'#8FA3B8';

function arduinoPanel(){
  if(!ARD)return'';
  const S=ARD.state,sum=S.summary;
  const table=sum?`<p>Test ${sum.test}: dB above background, average of all rounds. <b>*</b> = under ${ARD.MIN_SNR} dB, too quiet to trust.</p>
    <table><tr><td><b>Tone</b></td>${MICS.map(([,l])=>`<td><b>${l}</b></td>`).join('')}</tr>${sum.freqs.map(f=>`<tr><td>${f} Hz</td>${MICS.map(([k])=>{const v=sum.snr[f][k];return`<td>${v==null?'—':v.toFixed(1)+(v<ARD.MIN_SNR?' *':'')}</td>`}).join('')}</tr>`).join('')}</table>`:'';
  const who=S.running&&testCtx?`Testing pod <b>${esc(testCtx.pod||'—')}</b> · ${esc(fname(testCtx.facade))}`:
    selId?`Next test is saved to pod <b>${selId}</b> · ${esc(fname(podFacade(selId)))}. Change its façade below to test another one.`:'<b>Click a pod in the diagram first</b>: each test is saved to the selected pod and its façade.';
  return`<h3>Live from the Arduino</h3>
  <p id="t-ard-status" style="color:var(--mute)">${S.status}</p>
  <p>${who}</p>
  <div class="row"><button id="t-ard-con" aria-pressed="${S.connected}">${S.connected?'Disconnect':'Connect Arduino'}</button><button id="t-ard-run" ${S.connected&&!S.running&&selId?'':'disabled'}>Start test</button></div>
  ${table}
  <div class="note">Real readings from the test rig (pod_pair_test.ino): Chrome or Edge only, page opened from localhost. Close the Arduino IDE Serial Monitor first: only one program can use the board at a time.</div>`}

/* ------------------------------------------------------------ local database + façade graph */
let dbTests=[],dbRows=[],dbErr=null,chartMic='cube',chartPod='all';
async function loadDb(){if(!DB)return;try{[dbTests,dbRows]=await Promise.all([DB.tests(),DB.readings()]);dbErr=null}catch(e){dbErr=e.message}}

function chartSvg(rows){
  /* mean dB above background per façade and tone */
  const by={};rows.forEach(r=>{const k=r.facade||'unassigned';(by[k]=by[k]||{});(by[k][r.freq]=by[k][r.freq]||[]).push(r.level-r.noise)});
  const kinds=Object.keys(by),freqs=[...new Set(rows.map(r=>r.freq))].sort((a,b)=>a-b);
  if(!kinds.length)return'<p style="color:var(--mute)">No tests saved for this choice yet.</p>';
  const mean=a=>a.reduce((x,y)=>x+y,0)/a.length,vals=kinds.flatMap(k=>freqs.filter(f=>by[k][f]).map(f=>mean(by[k][f])));
  const W2=350,H2=220,L=38,R=12,T=12,B=34,lo=Math.min(0,Math.floor(Math.min(...vals)/10)*10),hi=Math.max(10,Math.ceil(Math.max(...vals,ARD?ARD.MIN_SNR:6)/10)*10);
  const lf=Math.log(freqs[0]),hf=Math.log(freqs[freqs.length-1]);
  const x=f=>freqs.length<2?L+(W2-L-R)/2:L+(Math.log(f)-lf)/(hf-lf)*(W2-L-R),y=v=>T+(hi-v)/(hi-lo)*(H2-T-B);
  let g='';
  for(let v=lo;v<=hi;v+=10)g+=`<line x1="${L}" x2="${W2-R}" y1="${y(v)}" y2="${y(v)}" stroke="#333"/><text x="${L-6}" y="${y(v)+4}" text-anchor="end" font-size="10" fill="#8d8c92">${v}</text>`;
  freqs.forEach(f=>g+=`<text x="${x(f)}" y="${H2-B+16}" text-anchor="middle" font-size="10" fill="#8d8c92">${f>=1000?f/1000+'k':f}</text>`);
  const snr=ARD?ARD.MIN_SNR:6;g+=`<line x1="${L}" x2="${W2-R}" y1="${y(snr)}" y2="${y(snr)}" stroke="#8d8c92" stroke-dasharray="3 4"/><text x="${W2-R}" y="${y(snr)-4}" text-anchor="end" font-size="9.5" fill="#8d8c92">too quiet below</text>`;
  kinds.forEach(k=>{const pts=freqs.filter(f=>by[k][f]).map(f=>[x(f),y(mean(by[k][f]))]),c=fcol(k);
    g+=`<polyline points="${pts.map(p=>p.map(v=>v.toFixed(1)).join(',')).join(' ')}" fill="none" stroke="${c}" stroke-width="2"/>`+pts.map(p=>`<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="3.2" fill="${c}"/>`).join('')});
  g+=`<text x="${(L+W2-R)/2}" y="${H2-4}" text-anchor="middle" font-size="10" fill="#8d8c92">tone (Hz)</text><text x="10" y="${(T+H2-B)/2}" font-size="10" fill="#8d8c92" transform="rotate(-90 10 ${(T+H2-B)/2})" text-anchor="middle">dB above background</text>`;
  const nT=k=>new Set(rows.filter(r=>(r.facade||'unassigned')===k).map(r=>r.testId)).size;
  return`<svg viewBox="0 0 ${W2} ${H2}" style="width:100%;height:auto;display:block" role="img" aria-label="Received level per tone, one line per façade">${g}</svg>
  <div class="row" style="margin-top:6px">${kinds.map(k=>`<span style="font-size:12px"><i style="display:inline-block;width:10px;height:10px;background:${fcol(k)};margin-right:5px"></i>${esc(fname(k))} · ${nT(k)} test${nT(k)===1?'':'s'}</span>`).join('')}</div>`}

function dbPanel(){
  if(!DB)return'';
  if(dbErr)return`<h3>Saved tests</h3><p>The local database is not available in this browser (${esc(dbErr)}).</p>`;
  const rows=dbRows.filter(r=>r.mic===chartMic&&(chartPod==='all'||r.pod===chartPod));
  const recent=dbTests.slice(-8).reverse();
  return`<h3>Compare façades</h3>
  <p>Every finished test is saved in this browser. The graph averages all saved rounds: higher = more of the tone reached the mic.</p>
  <div class="row">${MICS.map(([k,l])=>`<button data-cmic="${k}" aria-pressed="${chartMic===k}">${l}</button>`).join('')}</div>
  <div class="row"><button data-cpod="all" aria-pressed="${chartPod==='all'}">All pods</button>${selId?`<button data-cpod="${selId}" aria-pressed="${chartPod===selId}">Pod ${selId} only</button>`:''}</div>
  ${chartSvg(rows)}
  <h3>Saved tests (${dbTests.length})</h3>
  ${recent.length?`<table>${recent.map(t=>`<tr><td>#${t.id} · ${esc(t.pod||'—')} · <span style="color:${fcol(t.facade)}">${esc(fname(t.facade))}</span><br><span style="color:var(--mute)">${esc(new Date(t.time).toLocaleString())} · ${t.freqs.length} tones × ${t.rounds} rounds</span></td><td style="text-align:right"><button data-del="${t.id}" aria-label="Delete test ${t.id}">Delete</button></td></tr>`).join('')}</table>`:'<p style="color:var(--mute)">None yet.</p>'}
  <div class="row"><button id="t-db-csv" ${dbTests.length?'':'disabled'}>Export all (CSV)</button><button id="t-db-json" ${dbTests.length?'':'disabled'}>Export all (JSON)</button></div>`}

function liveSensors(S){
  const last=S.last;
  MICS.forEach(([k])=>{const v=$('mic-v-'+k),b=$('mic-b-'+k);if(!v||!b)return;const r=last&&last.mics[k];
    if(!r){v.textContent='— dB';b.setAttribute('width','0');return}
    const snr=r.level-r.noise;v.textContent=(snr>=0?'+':'')+snr.toFixed(1)+' dB';
    b.setAttribute('width',(BARW*clamp(snr/BAR_DB,0,1)).toFixed(1));b.setAttribute('fill',snr<ARD.MIN_SNR?'#6a6970':'#F2F1EC')});
  const now=$('mic-now');if(now)now.textContent=last?`${last.freq} Hz · round ${last.round}${S.rounds?' of '+S.rounds:''} · above background`:'dB above background';
  const sf=$('src-f');if(sf)sf.textContent=S.playing?S.playing+' Hz playing':S.connected?(S.running?'listening…':'silent'):'';
  const tones=[...new Set(S.rows.map(r=>r.freq))].sort((a,b)=>a-b);
  if(tones.length){$('src-t0').textContent='Tones from the Arduino';const h=Math.ceil(tones.length/2);
    $('src-t1').textContent=tones.slice(0,h).join(' · ')+' Hz';$('src-t2').textContent=tones.slice(h).join(' · ')+(tones.length>h?' Hz':'')}}

function drawMist(T){
  const S=ARD&&ARD.state,f=S&&S.playing,demo=!S||!S.connected;
  const freq=f||(demo?700:400),amp=f?1:demo?.45:.1;
  const lam=clamp(24000/freq,7,60),rate=clamp(freq/400,1.2,6);
  mist.forEach(d=>{const ph=d.r/lam-T*rate,w=Math.pow(Math.max(0,Math.cos(2*Math.PI*ph)),3),fade=1-d.r/MR*.65;
    const r=d.r+amp*1.6*Math.sin(2*Math.PI*ph);
    d.c.setAttribute('cx',(MX+Math.cos(d.a)*r).toFixed(1));d.c.setAttribute('cy',(MY+Math.sin(d.a)*r*.95).toFixed(1));
    d.c.setAttribute('opacity',((.07+amp*.9*w)*fade).toFixed(2))})}

/* each test is saved under the pod (and façade) selected when it started */
let testCtx=null,wasRunning=false,savedSummary=null,ardKey='';
if(ARD)ARD.on(async S=>{
  if(S.running&&!wasRunning)testCtx=selId?{pod:selId,facade:podFacade(selId)}:{pod:null,facade:'unassigned'};
  wasRunning=S.running;
  if(DB&&S.summary&&S.summary!==savedSummary){savedSummary=S.summary;const ctx=testCtx||{pod:null,facade:'unassigned'};
    const rows=S.rows.filter(r=>r.test===S.summary.test);
    if(rows.length){try{await DB.add({pod:ctx.pod,facade:ctx.facade,boardTest:S.summary.test},rows)}catch(e){dbErr=e.message}await loadDb();if(!host.hidden)text()}}
  if(host.hidden)return;liveSensors(S);
  const key=[S.connected,S.running,S.summary&&S.summary.test].join();
  if(key!==ardKey){ardKey=key;text()}else{const st=$('t-ard-status');if(st)st.textContent=S.status}});
loadDb().then(()=>{if(!host.hidden)text()});

PAGES.test={view,drag:null,
  get step(){return hl},go,
  show(){host.hidden=false;hudL.innerHTML='<div class="layername">The logic of the test</div><div style="color:var(--mute)">Prototype · how the test works</div>';hudR.innerHTML='';hudB.innerHTML='';mark();drawPods();text();if(ARD)liveSensors(ARD.state)},
  hide(){host.hidden=true},
  trackers(){return[]},
  tick(t){const T=reduceMotion?0:t*.001;
    parts.forEach(p=>{const x=214+((T*p.s+p.o*520)%516);p.c.setAttribute('cx',x.toFixed(1));p.c.setAttribute('cy',(p.y+Math.sin(T*2.2+p.o*30)*5).toFixed(1));p.c.setAttribute('opacity',(x<BX?.45:x>BX+BW-8?.6:.95).toFixed(2))});
    drawMist(T);
    halos.forEach((h,i)=>{const k=(T*.8+i*.13)%1;h.setAttribute('r',(7+k*9).toFixed(1));h.setAttribute('stroke-opacity',((1-k)*.55).toFixed(2))})}};
resize();
})();
