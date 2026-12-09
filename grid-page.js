"use strict";
/* Prototype > Live grid: the nine receivers of the 3 × 3 vertical grid, in their real positions, read live from
   grid_monitor.ino (or from the simulator, clearly marked). Colour and number = RMS level above the baseline.
   Serial: grid-serial.js · processing: grid-data.js · this file only draws. */
(()=>{
const SER=window.GRIDSERIAL,DATA=window.GRIDDATA;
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
@media (max-width:860px){#lgrid{right:0;position:relative;height:60vh}}`;
document.head.appendChild(style);
const host=document.createElement('div');host.id='lgrid';host.hidden=true;stage.appendChild(host);

/* ---------------------------------------------------------------- stage drawing */
const W=1000,H=620,CELL=118,GAP=14,GX=60,GY=120,CX=560,CY=150,CW=410,CHH=300;
const cellXY=s=>[GX+s.x*(CELL+GAP),GY+s.y*(CELL+GAP)];
function mix(a,b,t){const p=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)),A=p(a),B=p(b);return'#'+A.map((v,i)=>Math.round(v+(B[i]-v)*t).toString(16).padStart(2,'0')).join('')}
function ramp(t){t=clamp(t,0,1)*(RAMP.length-1);const i=Math.min(RAMP.length-2,Math.floor(t));return mix(RAMP[i],RAMP[i+1],t-i)}
const light=h=>{const[r,g,b]=[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255);return .2126*r+.7152*g+.0722*b>.45};
function scaleMax(){if(scaleMode==='fixed')return fixedScale;
  const since=Date.now()-10000;let m=0;for(let k=D.history.length-1;k>=0&&D.history[k].t>=since;k--)D.history[k].values.forEach(v=>{if(v&&v.level>m)m=v.level});
  return Math.max(20,Math.ceil(m/10)*10)}

host.innerHTML=`<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="The nine receivers of the 3 by 3 grid with their live levels, and a graph of the last ${WINDOW_S} seconds.">
<text x="${GX}" y="62" class="h">Receiver grid</text><text x="${GX}" y="86" class="s">Front elevation · column-major: C0 top left, down then across</text>
<g id="lg-cells"></g>
<g id="lg-ramp"></g>
<text x="${CX}" y="62" class="h">Last ${WINDOW_S} seconds</text><text x="${CX}" y="86" class="s">Level above baseline per receiver</text>
<g id="lg-chart"></g>
<text id="lg-src" x="${GX}" y="${H-14}" class="s"></text>
</svg>`;
const cellsG=host.querySelector('#lg-cells'),chartG=host.querySelector('#lg-chart'),rampG=host.querySelector('#lg-ramp'),srcT=host.querySelector('#lg-src');

/* one group per receiver, built once, updated in place */
const cells=D.sensors.map(s=>{const[x,y]=cellXY(s),g=document.createElementNS(NS,'g');
  g.innerHTML=`<rect class="bg" x="${x}" y="${y}" width="${CELL}" height="${CELL}"/><rect class="clip" x="${x-4}" y="${y-4}" width="${CELL+8}" height="${CELL+8}" fill="none" stroke="#ff3b30" stroke-width="3" visibility="hidden"/>
   <rect x="${x+10}" y="${y+12}" width="9" height="9" fill="${CH_COL[s.id]}"/><text class="c lbl" x="${x+26}" y="${y+21}">C${s.id}</text><text class="s xy" x="${x+CELL-10}" y="${y+21}" text-anchor="end">${s.x},${s.y}</text>
   <text class="v" x="${x+CELL/2}" y="${y+CELL/2+12}">—</text><text class="s sub" x="${x+CELL/2}" y="${y+CELL-12}" text-anchor="middle"></text>`;
  cellsG.appendChild(g);return{g,bg:g.querySelector('.bg'),clip:g.querySelector('.clip'),v:g.querySelector('.v'),sub:g.querySelector('.sub'),lbl:g.querySelector('.lbl'),xy:g.querySelector('.xy')}});

function drawRamp(max){const y=GY+3*CELL+2*GAP+34,w=3*CELL+2*GAP;let s='';
  for(let i=0;i<40;i++)s+=`<rect x="${(GX+i*w/40).toFixed(1)}" y="${y}" width="${(w/40+.5).toFixed(1)}" height="8" fill="${ramp(i/39)}"/>`;
  s+=`<text class="s" x="${GX}" y="${y+26}">0</text><text class="s" x="${GX+w}" y="${y+26}" text-anchor="end">${max} RMS${scaleMode==='auto'?' (auto)':''}</text>`;
  rampG.innerHTML=s}

function drawCells(){const max=scaleMax();
  D.sensors.forEach((s,i)=>{const c=cells[i];
    if(!s.connected||s.level==null){
      c.bg.setAttribute('fill','none');c.bg.setAttribute('stroke','#4a4a50');c.bg.setAttribute('stroke-dasharray','6 6');
      c.v.textContent='—';c.v.style.fill='#6a6970';c.sub.style.fill=c.lbl.style.fill=c.xy.style.fill='';c.sub.textContent=D.source?'not connected':'no data';c.clip.setAttribute('visibility','hidden');return}
    const t=s.level/max,col=ramp(t),dark=light(col);
    c.bg.setAttribute('fill',col);c.bg.setAttribute('stroke',CH_COL[i]);c.bg.removeAttribute('stroke-dasharray');
    c.v.textContent=s.level.toFixed(1);c.v.style.fill=c.lbl.style.fill=dark?'#111':'#fff';c.xy.style.fill=dark?'#333':'#bdbcc0';
    const clip=DATA.clipping(s);c.clip.setAttribute('visibility',clip?'visible':'hidden');
    c.sub.textContent=clip?'CLIPPING':'RMS · p-p '+s.raw.amplitude;c.sub.style.fill=clip?(dark?'#b00':'#ff3b30'):dark?'#222':'#cfcec8'});
  drawRamp(max);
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
function readRows(){return D.sensors.map(s=>{const r=s.raw,on=s.connected&&r;
  return`<tr style="${on?'':'color:var(--mute)'}"><td><i style="display:inline-block;width:8px;height:8px;background:${CH_COL[s.id]};margin-right:5px"></i>C${s.id}</td><td>${s.x},${s.y}</td><td>${on?r.rms.toFixed(1):'—'}</td><td>${on?s.smooth.toFixed(1):'—'}</td><td>${s.baseline?s.baseline.toFixed(1):'—'}</td><td><b>${on?s.level.toFixed(1):'—'}</b></td><td>${on?r.amplitude:'—'}</td><td>${on?(DATA.clipping(s)?'<b style="color:#ff3b30">clip</b>':'ok'):'—'}</td></tr>`}).join('')}

function text(){
  hudL.innerHTML='<div class="layername">Live receiver grid</div><div style="color:var(--mute)">Prototype · 3 × 3 vertical grid</div>';hudR.innerHTML='';hudB.innerHTML='';
  const live=S.source==='live',sim=S.source==='sim',cal=D.calib;
  panel.innerHTML=`<h2>Live grid</h2><p class="lead">Nine receivers on the 3 × 3 vertical grid, read one after another through the multiplexer.</p>
  <h3>Source</h3>
  <p>${badge()}</p>
  <p id="g-status" style="color:var(--mute)">${esc(S.status)}</p>
  <div class="row"><button id="g-con" aria-pressed="${live}">${live?'Disconnect':'Connect Arduino'}</button><button id="g-sim" aria-pressed="${sim}" ${live?'disabled':''}>${sim?'Stop simulation':'Simulate'}</button></div>
  <p id="g-stats" style="font-size:12px;color:var(--mute)">${stats()}</p>
  <h3>Processing</h3>
  <div class="ctl"><label for="g-smooth">Smoothing</label><output id="g-smooth-o">${D.smoothing.toFixed(2)}</output><input id="g-smooth" type="range" min="0" max="0.95" step="0.05" value="${D.smoothing}"></div>
  <p>Baseline: record 3 s of quiet, then that background RMS is subtracted from each receiver.</p>
  <div class="row"><button id="g-cal" ${D.source&&!cal?'':'disabled'}>${cal?'Recording quiet…':'Calibrate baseline'}</button><button id="g-calx" ${D.sensors.some(s=>s.baseline)?'':'disabled'}>Clear baseline</button></div>
  <div class="row"><button data-scale="auto" aria-pressed="${scaleMode==='auto'}">Auto scale</button>${[30,60,120,250].map(v=>`<button data-scale="${v}" aria-pressed="${scaleMode==='fixed'&&fixedScale===v}">${v}</button>`).join('')}</div>
  <h3>Readings</h3>
  <table id="g-read"><tr><td><b>Ch</b></td><td><b>x,y</b></td><td><b>RMS</b></td><td><b>Smooth</b></td><td><b>Base</b></td><td><b>Level</b></td><td><b>p-p</b></td><td><b>ADC</b></td></tr><tbody id="g-rows">${readRows()}</tbody></table>
  <h3>History</h3>
  <p>Every frame is kept in this tab (last 6000) for the graph and export. Switching between live and simulation clears it.</p>
  <div class="row"><button id="g-csv" ${D.history.length?'':'disabled'}>Export CSV</button><button id="g-clr" ${D.history.length?'':'disabled'}>Clear history</button></div>
  <div class="note">Firmware: Acoustic_Tests/grid_monitor/grid_monitor.ino (Arduino Uno, CD74HC4067, GY-MAX4466 mics, 115200 baud). Values are relative ADC counts, read in turn, not calibrated dB. Disconnected channels are the ones switched off in the firmware's connected[] list, not detected automatically. Chrome or Edge only; close the Arduino IDE Serial Monitor first. Simulated data is drawn with dashed lines and an orange badge.</div>`;
  $('g-con').onclick=()=>live?SER.disconnect():SER.connect();
  $('g-sim').onclick=()=>sim?SER.disconnect():SER.startSim();
  $('g-smooth').oninput=e=>{DATA.setSmoothing(e.target.value);$('g-smooth-o').textContent=(+e.target.value).toFixed(2)};
  $('g-cal').onclick=()=>DATA.calibrate(3);$('g-calx').onclick=()=>DATA.clearBaseline();
  panel.querySelectorAll('[data-scale]').forEach(b=>b.onclick=()=>{const v=b.dataset.scale;if(v==='auto')scaleMode='auto';else{scaleMode='fixed';fixedScale=+v}text();drawCells()});
  $('g-csv').onclick=()=>DATA.exportCsv();$('g-clr').onclick=()=>DATA.clearHistory()}

/* rebuild the panel only when its buttons change; numbers are updated in place */
let key='';
const panelKey=()=>[S.source,S.status,!!D.calib,D.sensors.some(s=>s.baseline),D.history.length>0,D.source].join('|');
function refresh(){if(host.hidden)return;
  const k=panelKey();if(k!==key){key=k;text()}
  else{const r=$('g-rows');if(r)r.innerHTML=readRows();const st=$('g-stats');if(st)st.textContent=stats()}
  drawCells();const t=performance.now();if(t-lastChart>200){lastChart=t;drawChart()}}
SER.on(type=>{if(type==='status')refresh()});
DATA.on(refresh);

PAGES.live={view,drag:null,
  show(){host.hidden=false;key='';refresh();drawChart()},
  hide(){host.hidden=true},
  trackers(){return[]},
  tick(t){if(t-lastChart>200){lastChart=t;drawChart()}}};
resize();
})();
