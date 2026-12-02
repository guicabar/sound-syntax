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
let waves='';for(let n=0;n<3;n++)waves+=`<path class="wave" d="M${142+n*26} ${232-n*10} Q${158+n*26} 260 ${142+n*26} ${288+n*10}" fill="none" stroke="#fff" stroke-width="1.6"/>`;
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
 <text x="20" y="430" class="s">Proposed tones</text><text x="20" y="452" style="fill:#fff;font-size:14px">125 · 250 · 500 Hz</text><text x="20" y="472" style="fill:#fff;font-size:14px">1000 · 2000 Hz</text></g>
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
const waveEls=[...host.querySelectorAll('.wave')];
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
  <h3>Choose the pods</h3>
  <p>${selId?`Pod <b>${selId}</b> is selected. Pick what goes in it:`:'Click a pod in the diagram, then pick what goes in it. The choice is shared with the simulation.'}</p>
  <div class="row">${selId?['zigzag','convex','spherical','concave','bare',''].map(t=>`<button data-put="${t}" style="${t?`border-color:${tcol(t)}`:''}">${tname(t||null)}</button>`).join(''):''}</div>
  <div class="row"><button id="t-shuf">Shuffle all 27</button><button id="t-clr">Clear</button></div>
  <p>Our Rhino model also gives the centre pod, P111, a buzzer. Which sound source the real test uses is still to be confirmed, so the source here is only a symbol.</p>
  <div class="row"><button id="t-sim">Fill the grid in the simulation →</button><button id="t-res">Open the results →</button></div>
  <div class="note">Pods and façade colours: our Rhino model, bottom layer of 22_Matrix_In_Box. The white dots are an illustration, not an acoustic simulation. Visual direction inspired by DAO’s Pandora (be-of-dao.com).</div>`;
  panel.querySelectorAll('[data-hl]').forEach(r=>{const f=()=>{hl=hl===+r.dataset.hl?-1:+r.dataset.hl;mark();text()};r.onclick=f;r.onkeydown=e=>{if(e.key==='Enter')f()}});
  panel.querySelectorAll('[data-put]').forEach(b=>b.onclick=()=>{const a=api();if(a)a.setFacade([selId],b.dataset.put||null);drawPods();text()});
  $('t-shuf').onclick=()=>{const a=api();if(a&&a.shuffle)a.shuffle();drawPods();text()};
  $('t-clr').onclick=()=>{const a=api();if(a)a.setFacade(a.pods().map(p=>p.id),null);selId=null;drawPods();text()};
  $('t-all').onclick=()=>{hl=-1;mark();text()};
  if(ARD){$('t-ard-con').onclick=()=>ARD.state.connected?ARD.disconnect():ARD.connect();$('t-ard-run').onclick=()=>ARD.start();$('t-ard-csv').onclick=()=>ARD.saveCsv()}$('t-sim').onclick=()=>route('proto');$('t-res').onclick=()=>route('results')}
function go(i){hl=clamp(i,-1,3);mark();text()}

/* ------------------------------------------------------------ live Arduino */
function arduinoPanel(){
  if(!ARD)return'';
  const S=ARD.state,sum=S.summary;
  const table=sum?`<p>Test ${sum.test}: dB above background, average of all rounds. <b>*</b> = under ${ARD.MIN_SNR} dB, too quiet to trust.</p>
    <table><tr><td><b>Tone</b></td>${MICS.map(([,l])=>`<td><b>${l}</b></td>`).join('')}</tr>${sum.freqs.map(f=>`<tr><td>${f} Hz</td>${MICS.map(([k])=>{const v=sum.snr[f][k];return`<td>${v==null?'—':v.toFixed(1)+(v<ARD.MIN_SNR?' *':'')}</td>`}).join('')}</tr>`).join('')}</table>`:'';
  return`<h3>Live from the Arduino</h3>
  <p id="t-ard-status" style="color:var(--mute)">${S.status}</p>
  <div class="row"><button id="t-ard-con" aria-pressed="${S.connected}">${S.connected?'Disconnect':'Connect Arduino'}</button><button id="t-ard-run" ${S.connected&&!S.running?'':'disabled'}>Start test</button><button id="t-ard-csv" ${S.rows.length?'':'disabled'}>Save results (CSV)</button></div>
  ${table}
  <div class="note">Real readings from the test rig (pod_pair_test.ino): Chrome or Edge only, page opened from localhost. Close the Arduino IDE Serial Monitor first: only one program can use the board at a time.</div>`}
function liveSensors(S){
  const last=S.last;
  MICS.forEach(([k])=>{const v=$('mic-v-'+k),b=$('mic-b-'+k);if(!v||!b)return;const r=last&&last.mics[k];
    if(!r){v.textContent='— dB';b.setAttribute('width','0');return}
    const snr=r.level-r.noise;v.textContent=(snr>=0?'+':'')+snr.toFixed(1)+' dB';
    b.setAttribute('width',(BARW*clamp(snr/BAR_DB,0,1)).toFixed(1));b.setAttribute('fill',snr<ARD.MIN_SNR?'#6a6970':'#F2F1EC')});
  const now=$('mic-now');if(now)now.textContent=last?`${last.freq} Hz · round ${last.round}${S.rounds?' of '+S.rounds:''} · above background`:'dB above background'}
let ardKey='';
if(ARD)ARD.on(S=>{if(host.hidden)return;liveSensors(S);
  const key=[S.connected,S.running,S.summary&&S.summary.test,S.rows.length>0].join();
  if(key!==ardKey){ardKey=key;text()}else{const st=$('t-ard-status');if(st)st.textContent=S.status}});

PAGES.test={view,drag:null,
  get step(){return hl},go,
  show(){host.hidden=false;hudL.innerHTML='<div class="layername">The logic of the test</div><div style="color:var(--mute)">Prototype · how the test works</div>';hudR.innerHTML='';hudB.innerHTML='';mark();drawPods();text();if(ARD)liveSensors(ARD.state)},
  hide(){host.hidden=true},
  trackers(){return[]},
  tick(t){const T=reduceMotion?0:t*.001;
    parts.forEach(p=>{const x=214+((T*p.s+p.o*520)%516);p.c.setAttribute('cx',x.toFixed(1));p.c.setAttribute('cy',(p.y+Math.sin(T*2.2+p.o*30)*5).toFixed(1));p.c.setAttribute('opacity',(x<BX?.45:x>BX+BW-8?.6:.95).toFixed(2))});
    waveEls.forEach((w,n)=>w.setAttribute('stroke-opacity',(.25+.65*Math.max(0,Math.sin(T*3.2-n*.9))).toFixed(2)));
    halos.forEach((h,i)=>{const k=(T*.8+i*.13)%1;h.setAttribute('r',(7+k*9).toFixed(1));h.setAttribute('stroke-opacity',((1-k)*.55).toFixed(2))})}};
resize();
})();
