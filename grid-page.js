"use strict";
/* Experiment > Live grid: the nine receivers of the 3 × 3 vertical grid, in their real positions, read live from
   grid_monitor.ino (or from the simulator, clearly marked). Colour and number = RMS level above the baseline.
   Serial: grid-serial.js · processing: grid-data.js · this file only draws. */
(()=>{
const SER=window.GRIDSERIAL,DATA=window.GRIDDATA,CAL=window.GRIDCALIB;
if(!SER||!DATA){console.error('grid-page: grid-serial.js or grid-data.js did not load');return}
const view=makeView([4.9,3.7,5.8],[0,0,0]);   /* no 3D on this page */
const NS='http://www.w3.org/2000/svg',D=DATA.state,S=SER.state;
const CH_COL=['#FF4F8B','#9A72FF','#35D8D0','#FFD45E','#6CFFAE','#FF9A4D','#43B8FF','#B9E36B','#F2F1EC'];
const RAMP=['#141a2e','#1f5f80','#35d8d0','#ffd45e','#ff5a3c'];
const WINDOW_S=30;
let scaleMode='auto',fixedScale=60,lastChart=0;

const style=document.createElement('style');
style.textContent=`#lgrid{position:absolute;left:0;top:0;bottom:0;right:var(--panelw);display:flex;align-items:center;justify-content:center;padding:74px 18px 54px;pointer-events:none}
#lgrid[hidden]{display:none}#lgrid svg{width:100%;height:100%;max-width:1100px;overflow:visible}
#lgrid text{font-family:'Space Grotesk',system-ui,sans-serif;fill:#bdbcc0;font-size:14px}
#lgrid .h{font:700 12.5px Syncopate,'Space Grotesk',sans-serif;letter-spacing:.22em;fill:#F2F1EC;text-transform:uppercase}
#lgrid .s{font-size:12.5px;fill:#8d8c92}#lgrid .v{font:700 30px 'Space Grotesk',sans-serif;fill:#fff;text-anchor:middle}
#lgrid .c{font:700 12px Syncopate,sans-serif;fill:#F2F1EC}
.srcbadge{display:inline-flex;align-items:center;gap:8px;padding:6px 10px;border:1px solid var(--line);font-size:12px;letter-spacing:.12em;text-transform:uppercase}
.srcbadge i{width:9px;height:9px;border-radius:50%;background:#6a6970}
.srcbadge.live{border-color:#6CFFAE;color:#6CFFAE}.srcbadge.live i{background:#6CFFAE;box-shadow:0 0 8px #6CFFAE}
.srcbadge.sim{border-color:#FF9A4D;color:#FF9A4D;background:repeating-linear-gradient(135deg,transparent 0 6px,rgba(255,154,77,.12) 6px 12px)}.srcbadge.sim i{background:#FF9A4D}
#g-read td{font-variant-numeric:tabular-nums;padding:3px 4px;font-size:12px}
.gear{display:inline-flex;align-items:center;gap:8px;border:1px solid #55545a;color:#fff;padding:7px 12px}.gear:hover{border-color:#fff}.gear svg{width:15px;height:15px}
.gchk{list-style:none;margin:0 0 12px;padding:0;font-size:13px}.gchk li{display:flex;gap:9px;align-items:baseline;padding:5px 0;border-bottom:1px solid var(--line)}
.gchk b{width:14px;flex:none;text-align:center}.gchk .ok{color:#6CFFAE}.gchk .no{color:#77767A}.gchk small{color:var(--mute);margin-left:auto;text-align:right}
#gset{position:fixed;inset:0;z-index:50;display:grid;place-items:center;padding:24px}#gset[hidden]{display:none}
#gset .gm-back{position:absolute;inset:0;background:rgba(0,0,0,.66);backdrop-filter:blur(3px)}
#gset .gm-box{position:relative;width:min(1080px,100%);max-height:calc(100vh - 48px);overflow:auto;background:#08080a;border:1px solid #3a3a40;padding:20px 26px 26px;box-shadow:0 20px 70px rgba(0,0,0,.8);scrollbar-width:thin;scrollbar-color:#333 transparent}
#gset .gm-head{display:flex;justify-content:space-between;align-items:center;gap:12px;position:sticky;top:-20px;background:#08080a;padding:4px 0 12px;margin-bottom:6px;border-bottom:1px solid var(--line);z-index:1}
#gset .gm-head h2{font:700 15px/1.4 var(--wide);letter-spacing:.12em;text-transform:uppercase;margin:0}
#gset .gm-x{font-size:13px;white-space:nowrap;flex:none;border:1px solid #3a3a40;padding:6px 11px}
#gset .gm-grid{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.45fr);gap:8px 40px}
#gset h3{font:700 10px/1.4 var(--wide);letter-spacing:.2em;text-transform:uppercase;color:var(--fg);border-top:1px solid var(--line);padding-top:14px;margin:18px 0 10px}
#gset .gm-col>h3:first-child{border-top:0;margin-top:8px;padding-top:0}
#gset p{margin:0 0 10px;color:var(--mute);font-size:13.5px}
#gset table{width:100%;border-collapse:collapse;font-size:13px;font-variant-numeric:tabular-nums}
#gset th{font:600 10.5px var(--sans);letter-spacing:.1em;text-transform:uppercase;color:#8d8c92;text-align:right;padding:0 6px 8px;border-bottom:1px solid var(--line)}
#gset td{text-align:right;padding:6px;border-bottom:1px solid #1a1a1e}#gset th:first-child,#gset td:first-child,#gset th:nth-child(2),#gset td:nth-child(2){text-align:left}
#gset td.lv{color:#fff;font-weight:700}#gset .hl{font-size:11.5px;letter-spacing:.06em;text-transform:uppercase}
#gset .hl.h-ok{color:#6CFFAE}#gset .hl.h-bad{color:#ff3b30}#gset .hl.h-warn{color:#FFD45E}
@media (max-width:760px){#gset{padding:0}#gset .gm-box{max-height:100%;height:100%;border:0;padding:16px max(16px,env(safe-area-inset-right,0px)) calc(24px + env(safe-area-inset-bottom,0px)) max(16px,env(safe-area-inset-left,0px))}
  #gset .gm-head{top:-16px}#gset .gm-grid{grid-template-columns:minmax(0,1fr)}#gset .gm-wide{overflow-x:auto}#gset table{min-width:560px}}
@media (max-width:860px){#lgrid{right:0;padding:54px 6px 6px}}
@media (max-width:600px){body.pg-live .stage{height:calc((100vw - 12px) * 2.15 + 60px);max-height:none}}`;
document.head.appendChild(style);
const host=document.createElement('div');host.id='lgrid';host.hidden=true;stage.appendChild(host);

/* ---------------------------------------------------------------- stage drawing */
const W=1000,H=620,CELL=118,GAP=14,GX=60,GY=120,CX=560,CY=150,CW=410,CHH=300;
const cellXY=p=>[GX+p.x*(CELL+GAP),GY+p.y*(CELL+GAP)];
const POS=[0,1,2].flatMap(y=>[0,1,2].map(x=>({x,y})));
const at=p=>D.sensors.find(s=>s.x===p.x&&s.y===p.y);
function mix(a,b,t){const p=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)),A=p(a),B=p(b);return'#'+A.map((v,i)=>Math.round(v+(B[i]-v)*t).toString(16).padStart(2,'0')).join('')}
function ramp(t){t=clamp(t,0,1)*(RAMP.length-1);const i=Math.min(RAMP.length-2,Math.floor(t));return mix(RAMP[i],RAMP[i+1],t-i)}
const light=h=>{const[r,g,b]=[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255);return .2126*r+.7152*g+.0722*b>.45};
function scaleMax(){if(scaleMode==='fixed')return fixedScale;
  const since=Date.now()-10000;let m=0;for(let k=D.history.length-1;k>=0&&D.history[k].t>=since;k--)D.history[k].values.forEach(v=>{if(v&&v.level>m)m=v.level});
  return Math.max(20,Math.ceil(m/10)*10)}

host.innerHTML=`<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="The nine receivers of the 3 by 3 grid with their live levels, and a graph of the last ${WINDOW_S} seconds.">
<text x="${GX}" y="62" class="h">Receiver grid</text><text id="lg-sub" x="${GX}" y="86" class="s"></text>
<g id="lg-cells"></g>
<g id="lg-ramp"></g>
<g id="lg-right"><text x="${CX}" y="62" class="h">Last ${WINDOW_S} seconds</text><text x="${CX}" y="86" class="s">Level above baseline per receiver</text>
<g id="lg-chart"></g></g>
<text id="lg-src" x="${GX}" y="${H-14}" class="s"></text>
</svg>`;
/* on a phone the graph goes under the grid instead of beside it, so both stay big enough to read */
const NARROW=matchMedia('(max-width:600px)'),svgEl=host.querySelector('svg');
function layout(){const n=NARROW.matches,r=host.querySelector('#lg-right'),src=host.querySelector('#lg-src');
  svgEl.setAttribute('viewBox',n?'30 34 470 1010':`0 0 ${W} ${H}`);r.setAttribute('transform',n?`translate(${GX+30-CX} 560)`:'');src.setAttribute('y',n?596:H-14)}
NARROW.addEventListener('change',layout);layout();
const cellsG=host.querySelector('#lg-cells'),chartG=host.querySelector('#lg-chart'),rampG=host.querySelector('#lg-ramp'),srcT=host.querySelector('#lg-src');

/* one group per grid position (not per channel: calibration decides which mic sits where), built once, updated in place */
const cells=POS.map(p=>{const[x,y]=cellXY(p),g=document.createElementNS(NS,'g');
  g.innerHTML=`<rect class="bg" x="${x}" y="${y}" width="${CELL}" height="${CELL}"/><rect class="clip" x="${x-4}" y="${y-4}" width="${CELL+8}" height="${CELL+8}" fill="none" stroke="#ff3b30" stroke-width="3" visibility="hidden"/>
   <rect class="tgt" x="${x-7}" y="${y-7}" width="${CELL+14}" height="${CELL+14}" fill="none" stroke="#fff" stroke-width="3" visibility="hidden"/>
   <rect class="sw" x="${x+10}" y="${y+12}" width="9" height="9"/><text class="c lbl" x="${x+26}" y="${y+21}"></text><text class="s xy" x="${x+CELL-10}" y="${y+21}" text-anchor="end">${p.x+1},${p.y+1}</text>
   <text class="v" x="${x+CELL/2}" y="${y+CELL/2+12}">—</text><text class="s sub" x="${x+CELL/2}" y="${y+CELL-12}" text-anchor="middle"></text>`;
  cellsG.appendChild(g);return{p,g,bg:g.querySelector('.bg'),clip:g.querySelector('.clip'),tgt:g.querySelector('.tgt'),sw:g.querySelector('.sw'),v:g.querySelector('.v'),sub:g.querySelector('.sub'),lbl:g.querySelector('.lbl'),xy:g.querySelector('.xy')}});

function drawRamp(max){const y=GY+3*CELL+2*GAP+34,w=3*CELL+2*GAP;let s='';
  for(let i=0;i<40;i++)s+=`<rect x="${(GX+i*w/40).toFixed(1)}" y="${y}" width="${(w/40+.5).toFixed(1)}" height="8" fill="${ramp(i/39)}"/>`;
  s+=`<text class="s" x="${GX}" y="${y+26}">0</text><text class="s" x="${GX+w}" y="${y+26}" text-anchor="end">${max} RMS${scaleMode==='auto'?' (auto)':''}</text>`;
  rampG.innerHTML=s}

function drawCells(){const max=scaleMax(),C=CAL&&CAL.state,calOn=C&&(C.phase==='quiet'||C.phase==='tap'),target=C&&C.phase==='tap'?CAL.ORDER[C.pos]:null;
  cells.forEach(c=>{const s=at(c.p),i=s?s.id:-1;
    const isT=target&&target.x===c.p.x&&target.y===c.p.y;c.tgt.setAttribute('visibility',isT?'visible':'hidden');
    c.lbl.textContent=s?'C'+s.id:'';c.sw.setAttribute('fill',s?CH_COL[s.id]:'none');
    if(gainRunning()){const g=CAL.gain,on=s&&s.id===g.ch;c.tgt.setAttribute('visibility',on?'visible':'hidden');
      c.bg.setAttribute('fill',on?'#1c1c22':'none');c.bg.setAttribute('stroke','#4a4a50');c.bg.setAttribute('stroke-dasharray',on?'':'6 6');
      c.v.textContent=on&&g.now?g.now.rms.toFixed(1):s&&g.refs[s.id]!=null?'✓':'';c.v.style.fill='#fff';c.lbl.style.fill=c.xy.style.fill='';c.clip.setAttribute('visibility',on&&g.now&&g.now.clip?'visible':'hidden');
      c.sub.textContent=on?'this mic only':'paused';c.sub.style.fill='#8d8c92';return}
    if(calOn){const placed=C.place.findIndex(q=>q&&q.x===c.p.x&&q.y===c.p.y);
      c.bg.setAttribute('fill',isT?'#1c1c22':'none');c.bg.setAttribute('stroke',placed>=0?CH_COL[placed]:'#4a4a50');c.bg.setAttribute('stroke-dasharray',placed>=0?'':'6 6');
      c.lbl.textContent=placed>=0?'C'+placed:'';c.sw.setAttribute('fill',placed>=0?CH_COL[placed]:'none');
      c.v.textContent=isT?'TAP':placed>=0?'✓':'';c.v.style.fill='#fff';c.lbl.style.fill=c.xy.style.fill='';c.clip.setAttribute('visibility','hidden');
      c.sub.textContent=C.phase==='quiet'?'keep quiet':isT?'tap this cube':'';c.sub.style.fill='#cfcec8';return}
    if(!s||!s.connected||s.level==null){
      c.bg.setAttribute('fill','none');c.bg.setAttribute('stroke','#4a4a50');c.bg.setAttribute('stroke-dasharray','6 6');
      c.v.textContent='—';c.v.style.fill='#6a6970';c.sub.style.fill=c.lbl.style.fill=c.xy.style.fill='';c.sub.textContent=!D.source?'no data':s?'not connected':'no mic placed';c.clip.setAttribute('visibility','hidden');return}
    const t=s.level/max,col=ramp(t),dark=light(col);
    c.bg.setAttribute('fill',col);c.bg.setAttribute('stroke',CH_COL[i]);c.bg.removeAttribute('stroke-dasharray');
    c.v.textContent=s.level.toFixed(1);c.v.style.fill=c.lbl.style.fill=dark?'#111':'#fff';c.xy.style.fill=dark?'#333':'#bdbcc0';
    const clip=DATA.clipping(s);c.clip.setAttribute('visibility',clip?'visible':'hidden');
    c.sub.textContent=clip?'CLIPPING':'RMS · p-p '+s.raw.amplitude;c.sub.style.fill=clip?(dark?'#b00':'#ff3b30'):dark?'#222':'#cfcec8'});
  drawRamp(max);
  const sub=$('lg-sub');if(sub)sub.textContent=D.source==='live'&&D.layout?'Front elevation · positions from calibration':D.source==='sim'?'Front elevation · simulation in wiring order':'Front elevation · not calibrated yet: wiring order';
  srcT.textContent=D.source==='sim'?'SIMULATED DATA · not real readings':D.source==='live'&&S.source==='live'?'Live from the Arduino':D.source==='live'?'Last live readings (disconnected)':''}

function drawChart(){const max=scaleMax(),now=Date.now(),t0=now-WINDOW_S*1000,hs=D.history.filter(h=>h.t>=t0);
  const x=t=>CX+(t-t0)/(WINDOW_S*1000)*CW,y=v=>CY+CHH-clamp(v/max,0,1.05)*CHH;
  let g=`<rect x="${CX}" y="${CY}" width="${CW}" height="${CHH}" fill="none" stroke="#33333a"/>`;
  for(let k=1;k<4;k++){const v=max*k/4;g+=`<line x1="${CX}" x2="${CX+CW}" y1="${y(v)}" y2="${y(v)}" stroke="#26262b"/><text class="s" x="${CX-6}" y="${y(v)+4}" text-anchor="end">${Math.round(v)}</text>`}
  g+=`<text class="s" x="${CX}" y="${CY+CHH+20}">−${WINDOW_S} s</text><text class="s" x="${CX+CW}" y="${CY+CHH+20}" text-anchor="end">now</text>`;
  D.sensors.forEach((s,i)=>{const pts=[];hs.forEach(h=>{const v=h.values[i];if(v)pts.push(x(h.t).toFixed(1)+','+y(v.level).toFixed(1))});
    if(pts.length>1)g+=`<polyline points="${pts.join(' ')}" fill="none" stroke="${CH_COL[i]}" stroke-width="1.8" stroke-linejoin="round"${D.source==='sim'?' stroke-dasharray="5 3"':''}/>`});
  if(!hs.length)g+=`<text class="s" x="${CX+CW/2}" y="${CY+CHH/2}" text-anchor="middle">No readings yet: connect the Arduino or run the simulation</text>`;
  chartG.innerHTML=g}

/* ---------------------------------------------------------------- panel */
const esc=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const badge=()=>S.source==='live'?'<span class="srcbadge live"><i></i>Live · Arduino</span>':S.source==='sim'?'<span class="srcbadge sim"><i></i>Simulation · not real</span>':'<span class="srcbadge"><i></i>No source</span>';
function stats(){return`${D.fps.toFixed(1)} frames/s · ${S.frames} frames · ${D.dropped} dropped · ${S.badLines} unreadable lines · history ${D.history.length}`}

/* ---------------------------------------------------------------- calibration: which mic sits in which cube */
const calRunning=()=>CAL&&(CAL.state.phase==='quiet'||CAL.state.phase==='tap');
const gainRunning=()=>CAL&&CAL.gain.phase==='run';
const busy=()=>calRunning()||gainRunning();
const posName=p=>['top','middle','bottom'][p.y]+' '+['left','centre','right'][p.x];
function heardBars(){const C=CAL.state;return C.heard.map((h,ch)=>C.connected[ch]&&!C.place[ch]?`<div style="display:flex;align-items:center;gap:6px;font-size:11.5px;margin:2px 0"><span style="width:24px">C${ch}</span><i style="display:block;height:6px;width:${Math.min(160,h*16).toFixed(0)}px;background:${CH_COL[ch]}"></i></div>`:'').join('')}
function calPanel(){
  if(!CAL)return'';const C=CAL.state,L=D.layout;
  if(C.phase==='quiet')return`<h3>Calibrating · 1 of 2</h3><p class="lead" style="font-size:15px">Keep the box quiet for 3 seconds.</p>
    <div style="height:4px;background:#222"><i style="display:block;height:4px;width:${(C.progress*100).toFixed(0)}%;background:#fff"></i></div><div class="row" style="margin-top:10px"><button id="g-cal-x">Cancel</button></div>`;
  if(C.phase==='tap'){const p=CAL.ORDER[C.pos];return`<h3>Calibrating · 2 of 2 · cube ${C.pos+1} of 9</h3>
    <p class="lead" style="font-size:15px">Tap the <b>${posName(p)}</b> cube a few times.</p>
    <p>It is outlined in white on the left. Keep tapping until the bar fills.</p>
    <div style="height:4px;background:#222;margin-bottom:8px"><i style="display:block;height:4px;width:${(C.progress*100).toFixed(0)}%;background:#fff"></i></div>
    ${C.msg?`<p style="color:var(--fg)">${esc(C.msg)}</p>`:''}
    <p style="font-size:12px">What each unplaced mic hears now:</p><div id="g-heard">${heardBars()}</div>
    <div class="row" style="margin-top:10px"><button id="g-cal-b" ${C.pos?'':'disabled'}>← Back</button><button id="g-cal-s">No mic here, skip</button><button id="g-cal-x">Cancel</button></div>`}
  const live=S.source==='live',n=L?L.place.filter(Boolean).length:0;
  return`<h3>Calibration</h3>
    <p>${L?`Calibrated ${esc(new Date(L.time).toLocaleString())} · ${n} of 9 cubes have a mic.`:'Not calibrated: the grid uses the wiring order, which may not match the cubes.'}</p>
    ${C.phase==='done'&&C.msg?`<p style="color:var(--fg)">${esc(C.msg)}</p>`:''}${C.phase==='idle'&&C.msg?`<p style="color:var(--fg)">${esc(C.msg)}</p>`:''}
    <div class="row"><button id="g-cal-go" ${live?'':'disabled'}>${L?'Calibrate again':'Calibrate'}</button>${L?'<button id="g-cal-clr">Forget calibration</button>':''}</div>
    ${live?'':'<p style="font-size:12px">Connect the Arduino to calibrate.</p>'}`}
/* ---------------------------------------------------------------- gain matching, one mic at a time */
function gainIntro(){if(!CAL)return'';const G=CAL.gain,live=S.source==='live',g=D.gains;
  return`<h3>Match mic gains</h3>
  <p>${g?`Matched ${esc(new Date(g.time).toLocaleString())}: ${g.gain.map((v,ch)=>g.refs&&g.refs[ch]!=null?`C${ch} ×${v.toFixed(2)}`:null).filter(Boolean).join(' · ')}`:'Not matched: each mic\'s screw sets its own gain, so the same sound reads differently.'}</p>
  ${G.msg?`<p style="color:var(--fg)">${esc(G.msg)}</p>`:''}
  <div class="row"><button id="g-gain-go" ${live?'':'disabled'}>Check mics one by one</button>${g?'<button id="g-gain-clr">Forget gains</button>':''}</div>`}
function soloReadout(){const G=CAL.gain,n=G.now,done=G.refs.filter(v=>v!=null),target=done.length?done.slice().sort((a,b)=>a-b)[done.length>>1]:null,max=Math.max(80,(target||0)*2,n?n.rms*1.2:0);
  const bar=v=>(clamp(v/max,0,1)*100).toFixed(1)+'%';
  return`<div style="display:flex;align-items:baseline;gap:10px"><span style="font:700 46px/1 var(--wide,var(--sans))">${n?n.rms.toFixed(1):'—'}</span><span style="color:var(--mute)">RMS${n?` · p-p ${n.amp}`:''}</span>${n&&n.clip?'<b style="color:#ff3b30">CLIPPING</b>':''}</div>
  <div style="position:relative;height:10px;background:#222;margin:10px 0 4px"><i style="position:absolute;left:0;top:0;bottom:0;width:${n?bar(n.rms):0};background:${n&&n.clip?'#ff3b30':'#fff'}"></i>${target?`<i style="position:absolute;top:-4px;bottom:-4px;left:${bar(target)};width:2px;background:#6CFFAE"></i>`:''}</div>
  <p style="font-size:12px">${target?`Green line: the middle of the mics measured so far (${target.toFixed(1)}).`:'The first mic you measure sets the green target line.'}${n&&n.solo!==G.ch?' Waiting for the board to switch…':''}</p>`}
function gainPanel(){const G=CAL.gain;
  return`<h3>Match gains · C${G.ch} only</h3>
  <p class="lead" style="font-size:15px">Hold the phone tone 10 cm from <b>C${G.ch}</b>.</p>
  <p>Same tone, same volume, same distance for every mic. Turn this mic's screw until the number sits near the green line, with no CLIPPING. Then press Measure.</p>
  <div class="row">${[...Array(9).keys()].map(ch=>`<button data-solo="${ch}" aria-pressed="${ch===G.ch}">C${ch}${G.refs[ch]!=null?' ✓':''}</button>`).join('')}</div>
  <div id="g-solo">${soloReadout()}</div>
  ${G.measuring?`<div style="height:4px;background:#222;margin:6px 0"><i style="display:block;height:4px;width:${(G.progress*100).toFixed(0)}%;background:#fff"></i></div><p>Measuring… keep the phone still.</p>`:''}
  ${G.msg?`<p style="color:var(--fg)">${esc(G.msg)}</p>`:''}
  <div class="row"><button id="g-gain-m" ${G.measuring?'disabled':''}>Measure C${G.ch} (2 s)</button><button id="g-gain-n">Next mic →</button></div>
  <div class="row"><button id="g-gain-f" ${G.refs.filter(v=>v!=null).length>1?'':'disabled'}>Finish and save</button><button id="g-gain-x">Cancel</button></div>
  <p style="font-size:12px">Tip: any free tone-generator app, about 1000 Hz. The other mics are paused while you do this.</p>`}
function bindGain(){if(!CAL)return;const b=id=>$(id);
  if(b('g-gain-go'))b('g-gain-go').onclick=()=>CAL.gainStart();
  if(b('g-gain-clr'))b('g-gain-clr').onclick=()=>DATA.clearGains();
  panel.querySelectorAll('[data-solo]').forEach(x=>x.onclick=()=>CAL.select(+x.dataset.solo));
  if(b('g-gain-m'))b('g-gain-m').onclick=()=>CAL.measure();
  if(b('g-gain-n'))b('g-gain-n').onclick=()=>CAL.gainNext();
  if(b('g-gain-f'))b('g-gain-f').onclick=()=>CAL.gainFinish();
  if(b('g-gain-x'))b('g-gain-x').onclick=()=>CAL.gainCancel()}
function bindCal(){if(!CAL)return;const b=id=>$(id);
  if(b('g-cal-go'))b('g-cal-go').onclick=()=>CAL.start();
  if(b('g-cal-clr'))b('g-cal-clr').onclick=()=>DATA.clearLayout();
  if(b('g-cal-x'))b('g-cal-x').onclick=()=>CAL.cancel();
  if(b('g-cal-s'))b('g-cal-s').onclick=()=>CAL.skip();
  if(b('g-cal-b'))b('g-cal-b').onclick=()=>CAL.back()}

const GEAR='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="12" cy="12" r="3.2"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>';
const when=t=>esc(new Date(t).toLocaleString([], {dateStyle:'short',timeStyle:'short'}));

/* side panel: only what is needed while working with the box; everything else is in the settings window */
function text(){
  hudL.innerHTML='<div class="layername">Live receiver grid</div><div style="color:var(--mute)">Experiment · 3 × 3 vertical grid</div>';hudR.innerHTML='';hudB.innerHTML='';
  const live=S.source==='live',sim=S.source==='sim',L=D.layout,g=D.gains,C=CAL&&CAL.state;
  if(busy()){panel.innerHTML=`<h2>Live grid</h2>${gainRunning()?gainPanel():calPanel()}`;bindCal();bindGain();return}
  const n=L?L.place.filter(Boolean).length:0,ng=g&&g.refs?g.refs.filter(v=>v!=null).length:0,base=D.sensors.some(s=>s.baseline);
  const item=(on,label,note)=>`<li><b class="${on?'ok':'no'}">${on?'✓':'○'}</b><span>${label}</span><small>${note}</small></li>`;
  panel.innerHTML=`<h2>Live grid</h2><p class="lead">Nine receivers on the 3 × 3 vertical grid, read live from the Arduino.</p>
  <h3>Source</h3>
  <p>${badge()}</p>
  <p id="g-status" style="color:var(--mute)">${esc(S.status)}</p>
  <div class="row"><button id="g-con" aria-pressed="${live}">${live?'Disconnect':'Connect Arduino'}</button>${live?`<button id="g-add" title="Two Unos (grid_direct.ino): connect the second one here">Add ${S.boards>1?'another':'second'} board</button>`:''}<button id="g-sim" aria-pressed="${sim}" ${live?'disabled':''}>${sim?'Stop simulation':'Simulate'}</button></div>
  <h3>Setup</h3>
  <ul class="gchk">${item(!!L,'Mic positions',L?`${n} of 9 · ${when(L.time)}`:'not calibrated')}${item(ng>1,'Gains matched',ng>1?`${ng} mics · ${when(g.time)}`:'not matched')}${item(base,'Background removed',base?'baseline set':'none')}</ul>
  ${C&&(C.phase==='done'||C.phase==='idle')&&C.msg?`<p style="color:var(--fg)">${esc(C.msg)}</p>`:''}${CAL&&CAL.gain.msg?`<p style="color:var(--fg)">${esc(CAL.gain.msg)}</p>`:''}
  <div class="row"><button class="gear" id="g-set" aria-haspopup="dialog">${GEAR}Settings &amp; data</button></div>
  <p id="g-stats" style="font-size:12px;color:var(--mute)">${stats()}</p>`;
  $('g-con').onclick=()=>live?SER.disconnect():SER.connect();
  if($('g-add'))$('g-add').onclick=()=>SER.connect();
  $('g-sim').onclick=()=>sim?SER.disconnect():SER.startSim();
  $('g-set').onclick=openSettings}

/* ---------------------------------------------------------------- settings window: calibration, gains, processing, readings, history */
const box=document.createElement('div');box.id='gset';box.hidden=true;
box.innerHTML='<div class="gm-back"></div><div class="gm-box" role="dialog" aria-modal="true" aria-labelledby="gm-title"><div class="gm-head"><h2 id="gm-title">Live grid · settings &amp; data</h2><button class="gm-x" aria-label="Close settings">Close ✕</button></div><div id="gm-body"></div></div>';
document.body.appendChild(box);
const gmBody=box.querySelector('#gm-body');let opener=null;
function openSettings(){opener=document.activeElement;box.hidden=false;renderSettings();box.querySelector('.gm-x').focus()}
function closeSettings(){if(box.hidden)return;box.hidden=true;if(opener&&opener.isConnected)opener.focus();else{const b=$('g-set');if(b)b.focus()}}
box.querySelector('.gm-back').onclick=closeSettings;box.querySelector('.gm-x').onclick=closeSettings;
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!box.hidden){e.stopPropagation();closeSettings()}},true);
/* keep Tab inside the window while it is open */
box.addEventListener('keydown',e=>{if(e.key!=='Tab')return;const f=[...box.querySelectorAll('button:not([disabled]),input,[tabindex="0"]')];if(!f.length)return;
  const a=f[0],z=f[f.length-1];if(e.shiftKey&&document.activeElement===a){e.preventDefault();z.focus()}else if(!e.shiftKey&&document.activeElement===z){e.preventDefault();a.focus()}});

/* a quick health check per mic, from what went wrong on the bench: stuck near 0 or 5 V means a wiring fault;
   a recorded background far below the others' means a low gain screw (or a broken one). While a sound plays a far mic
   is quieter anyway, so "weak" is only judged from the background. */
function health(s,medBase){const r=s.raw;if(!s.connected||!r)return['—',''];
  if(r.average<150||r.average>870)return['wiring?','h-bad'];
  if(DATA.clipping(s))return['clipping','h-bad'];
  if(medBase&&s.baseline&&s.baseline<medBase*.4)return['weak?','h-warn'];
  return['ok','h-ok']}
function medBase(){const v=D.sensors.filter(s=>s.connected&&s.baseline).map(s=>s.baseline).sort((a,b)=>a-b);return v.length>2?v[v.length>>1]:0}
function wideRows(){const med=medBase(),g=D.gains&&D.gains.gain;
  return D.sensors.map(s=>{const r=s.raw,on=s.connected&&r,[h,c]=health(s,med);
  return`<tr style="${on?'':'color:var(--mute)'}"><td><i style="display:inline-block;width:8px;height:8px;background:${CH_COL[s.id]};margin-right:6px"></i>C${s.id}</td><td>${s.x==null?'—':(s.x+1)+','+(s.y+1)}</td><td>${on?r.average.toFixed(0):'—'}</td><td>${on?r.rms.toFixed(1):'—'}</td><td>${on?s.smooth.toFixed(1):'—'}</td><td>${s.baseline?s.baseline.toFixed(1):'—'}</td><td>${g?'×'+(g[s.id]||1).toFixed(2):'—'}</td><td class="lv">${on?s.level.toFixed(1):'—'}</td><td>${on?r.amplitude:'—'}</td><td><span class="hl ${c}">${h}</span></td></tr>`}).join('')}
function renderSettings(){
  if(box.hidden)return;
  const live=S.source==='live',L=D.layout,g=D.gains,C=CAL&&CAL.state,cal=D.calib,n=L?L.place.filter(Boolean).length:0;
  gmBody.innerHTML=`<div class="gm-grid"><div class="gm-col">
  <h3>Mic positions</h3>
  <p>${L?`Calibrated ${when(L.time)} · ${n} of 9 cubes have a mic.`:'Not calibrated: the grid uses the wiring order, which may not match the cubes.'} Tap each cube in turn so the page learns which mic sits where.</p>
  <div class="row"><button id="gm-cal" ${live&&CAL?'':'disabled'}>${L?'Calibrate again':'Calibrate'}</button>${L?'<button id="gm-cal-clr">Forget positions</button>':''}</div>
  ${live?'':'<p style="font-size:12px">Connect the Arduino to calibrate or match gains.</p>'}
  <h3>Match mic gains</h3>
  <p>${g?`Matched ${when(g.time)}. The multipliers are in the table.`:'Not matched: each mic\'s screw sets its own gain, so the same sound reads differently.'} One mic at a time, with the same phone tone at the same distance.</p>
  <div class="row"><button id="gm-gain" ${live&&CAL?'':'disabled'}>Check mics one by one</button>${g?'<button id="gm-gain-clr">Forget gains</button>':''}</div>
  <h3>Processing</h3>
  <div class="ctl"><label for="gm-smooth">Smoothing</label><output id="gm-smooth-o">${D.smoothing.toFixed(2)}</output><input id="gm-smooth" type="range" min="0" max="0.95" step="0.05" value="${D.smoothing}"></div>
  <p>Background: record 3 s of quiet, then each mic's background level is taken away from its readings.</p>
  <div class="row"><button id="gm-base" ${D.source&&!cal?'':'disabled'}>${cal?'Recording quiet…':'Record background'}</button><button id="gm-base-x" ${D.sensors.some(s=>s.baseline)?'':'disabled'}>Clear background</button></div>
  <h3>Colour scale</h3>
  <p>The level that shows as the hottest colour on the grid and the top of the graph.</p>
  <div class="row"><button data-scale="auto" aria-pressed="${scaleMode==='auto'}">Auto</button>${[30,60,120,250].map(v=>`<button data-scale="${v}" aria-pressed="${scaleMode==='fixed'&&fixedScale===v}">${v}</button>`).join('')}</div>
  </div><div class="gm-col">
  <h3>Readings</h3>
  <div class="gm-wide"><table><thead><tr><th>Mic</th><th>Cube</th><th title="Resting value: about 512 when the mic is wired right">Centre</th><th>RMS</th><th>Smooth</th><th title="Background taken away">Bkgd</th><th>Gain</th><th>Level</th><th title="Peak to peak swing">p-p</th><th>Health</th></tr></thead><tbody id="gm-rows">${wideRows()}</tbody></table></div>
  <p style="font-size:12px;margin-top:10px">Level = (smoothed RMS − background) × gain, in ADC counts, not dB. Health: <span class="hl h-ok">ok</span> · <span class="hl h-warn">weak?</span> its background hiss is far below the others (after Record background), so check its screw · <span class="hl h-bad">wiring?</span> stuck near 0 or 5 V · <span class="hl h-bad">clipping</span> too loud, turn its screw right.</p>
  <h3>History</h3>
  <p id="gm-stats">${stats()}</p>
  <p>Every frame is kept in this tab (last 6000) for the graph and the CSV. Switching between live and simulation clears it.</p>
  <div class="row"><button id="gm-csv" ${D.history.length?'':'disabled'}>Export CSV</button><button id="gm-clr" ${D.history.length?'':'disabled'}>Clear history</button></div>
  <p style="font-size:12px;margin-top:14px">Firmware: Acoustic_Tests/grid_direct/grid_direct.ino on two Arduino Unos (or grid_monitor.ino with the multiplexer), GY-MAX4466 mics, 115200 baud. Chrome or Edge only; close the Arduino IDE Serial Monitor first. Simulated data is drawn with dashed lines and an orange badge.</p>
  </div></div>`;
  const b=id=>$(id);
  if(b('gm-cal'))b('gm-cal').onclick=()=>{closeSettings();CAL.start()};
  if(b('gm-cal-clr'))b('gm-cal-clr').onclick=()=>DATA.clearLayout();
  if(b('gm-gain'))b('gm-gain').onclick=()=>{closeSettings();CAL.gainStart()};
  if(b('gm-gain-clr'))b('gm-gain-clr').onclick=()=>DATA.clearGains();
  b('gm-smooth').oninput=e=>{DATA.setSmoothing(e.target.value);b('gm-smooth-o').textContent=(+e.target.value).toFixed(2)};
  b('gm-base').onclick=()=>DATA.calibrate(3);b('gm-base-x').onclick=()=>DATA.clearBaseline();
  gmBody.querySelectorAll('[data-scale]').forEach(x=>x.onclick=()=>{const v=x.dataset.scale;if(v==='auto')scaleMode='auto';else{scaleMode='fixed';fixedScale=+v}renderSettings();drawCells();drawChart()});
  b('gm-csv').onclick=()=>DATA.exportCsv();b('gm-clr').onclick=()=>DATA.clearHistory()}

/* rebuild the panel only when its buttons change; numbers are updated in place */
let key='';
const panelKey=()=>[CAL?[CAL.state.phase,CAL.state.pos,CAL.state.msg,Math.round(CAL.state.progress*20),CAL.gain.phase,CAL.gain.ch,CAL.gain.refs.join('/'),CAL.gain.measuring,CAL.gain.msg,Math.round(CAL.gain.progress*20)].join():'',D.gains&&D.gains.time,D.layout&&D.layout.time,S.source,S.status,S.boards,!!D.calib,D.sensors.some(s=>s.baseline),D.history.length>0,D.source].join('|');
function refresh(){if(host.hidden)return;
  const k=panelKey();if(k!==key){key=k;text();renderSettings()}
  else{const st=$('g-stats');if(st)st.textContent=stats();const r=$('gm-rows');if(r)r.innerHTML=wideRows();const gs=$('gm-stats');if(gs)gs.textContent=stats()}
  drawCells();const t=performance.now();if(t-lastChart>200){lastChart=t;drawChart()}}
SER.on(type=>{if(type==='status')refresh()});
DATA.on(refresh);
if(CAL)CAL.on(()=>{refresh();const h=$('g-heard');if(h)h.innerHTML=heardBars();const so=$('g-solo');if(so)so.innerHTML=soloReadout()});

PAGES.live={view,drag:null,
  show(){host.hidden=false;document.body.classList.add('pg-live');key='';refresh();drawChart()},
  hide(){host.hidden=true;document.body.classList.remove('pg-live');closeSettings()},
  trackers(){return[]},
  tick(t){if(t-lastChart>200){lastChart=t;drawChart()}}};
resize();
})();
