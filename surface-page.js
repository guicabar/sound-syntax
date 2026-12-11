"use strict";
/* Phase 1 > Surface test: a corridor between two pods, the speaker at one end, a receiver in the middle (A6, 20.5 cm)
   and one at the far end (A0, 41.5 cm), the tested façade lining both sides. Built like Experiment > Aggregation test:
   full-screen soft particles that flow from one drawing to the next, a caption card, crisp SVG labels on top.
     surface   the method told in six steps
     surflive  the live test: connect Arduino 2 (surface_test.ino), choose the setup, run, save; results in a window.
   In the corridor the rings spread from the speaker and reflect once off each façade (an animation, not to scale).
   Serial: arduino-link.js. Tests are kept in this browser (IndexedDB). */
(()=>{
const AR=window.ARDUINO;
if(!AR){console.error('surface-page: arduino-link.js did not load');return}
const view=makeView([4.9,3.7,5.8],[0,0,0]);   /* no 3D in the main scene on these pages */
const S=AR.state,MIN_SNR=AR.MIN_SNR;
const MID=205,FAR=415;                          /* receiver positions along the corridor, mm from the speaker */
const FREQS=[500,1000,2000,3000,4000];
const GEOMS=[['bare','Bare','#C9C4B8'],['straight','Straight','#F2F1EC'],['zigzag','Zigzag','#FF4F8B'],['concave','Concave','#FFD45E'],['convex','Convex','#9A72FF'],['wave','Wave','#35D8D0']];
const MATS=[['plastic','Plastic'],['foam','Foam'],['fabric','Fabric']];
/* the gap is set with 2.5 cm spacers, 0 to 3 behind each wall; with none the façades touch */
const SPACER=25,BASE_GAP=0,SPACERS=[0,1,2,3];
const gapOf=(l,r)=>BASE_GAP+SPACER*(l+r);
const ANGLES=[0,45,90];
/* scale: the box's 58 cm inside length stands for a 10 m city cell (1:17). Sizes scale by that; wavelengths only match
   if frequencies are multiplied by it too, so a model tone of f Hz behaves like f/SCALE Hz in the real cell. Loudness
   does not scale: the drop with distance (mid -> far) is the same at both sizes. */
const MODEL_MM=580,REAL_MM=10000,SCALE=REAL_MM/MODEL_MM;
const realM=mm=>(mm*SCALE/1000).toFixed(1)+' m',realHz=f=>Math.round(f/SCALE);
const SCALE_TIP=`Scale 1:${SCALE.toFixed(0)}: the box's 58 cm stands for a 10 m city cell. Sizes scale, but sound only behaves the same if its pitch is raised by the same factor, and this rig cannot do that (the board measures up to about 4.5 kHz). So a buzzer tone acts like a sound ${SCALE.toFixed(0)}× lower in the real cell (500–4000 Hz here = ${realHz(500)}–${realHz(4000)} Hz real: rumble and hum), and the city sounds act like much deeper versions of themselves. Read speaker results as a comparison between sounds in the model, not a prediction of the real cell. Loudness: a sound played on its own is set to a level the receivers can measure (so every sound gives façade data; a façade cuts a quiet sound by the same dB as a loud one). Sounds played together keep their real-world balance (train and machinery loudest, leaves 50 dB quieter), so in a mix the quiet ones may sit under the background, as in the city. Distances: middle receiver = ${realM(205)}, far = ${realM(415)} real.`;
const COL={mid:'#35D8D0',far:'#FF4F8B'};
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const name=(list,k)=>(list.find(x=>x[0]===k)||[k,k])[1];
const gcol=k=>(GEOMS.find(g=>g[0]===k)||GEOMS[0])[2];
const gapTxt=g=>g===0?'touching':(g/10)+' cm';
const spTxt=s=>s.spL!=null?`${s.spL}+${s.spR} spacers (${gapTxt(s.gap)})`:gapTxt(s.gap);
const setupTxt=s=>s.geometry==='bare'?`Bare · ${spTxt(s)}`:`${name(GEOMS,s.geometry)} · ${name(MATS,s.material)} · ${spTxt(s)} · ${s.orientation}°`;
const tip=t=>`<span class="tip" tabindex="0" aria-label="${esc(t)}" data-tip="${esc(t)}">i</span>`;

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
let selId='next';          /* what the live drawing shows: 'next' = the setup chosen below, 'live' = the test running now, or a saved id */
let freq=4000,measure='level',locked=null,wasRunning=false,msg='';
let runT0=0,runHealth=null;
let pick=new Set();            /* saved tests ticked for the report; none ticked = all */   /* when the running test started (performance.now) and its mics then */
/* speaker mode: city sounds through the computer's speaker (the JBL), recorded by both receivers */
const CS=window.CITYSOUNDS;
/* the mixer: `board` = sounds switched on, `spkOn` = the speaker is playing them (Stop pauses all, the choice is kept) */
let source='tone',board=[],spkOn=false,curSound=null,sndTest=null;
try{const o=JSON.parse(localStorage.getItem('surface-speaker')||'null');if(o){source=o.source||source;board=Array.isArray(o.board)?o.board:[]}}catch(e){}
const saveSpk=()=>{try{localStorage.setItem('surface-speaker',JSON.stringify({source,board}))}catch(e){}};
const mixKey=ids=>ids.join('+');
/* a steady colour per sound (or mix) for the live graph's highlight */
const SPKCOLS=['#35D8D0','#9A72FF','#FF4F8B','#6CFFAE','#FFD45E','#7FB2FF','#FF9F5A','#C9C4B8'];
const spkCol=k=>{let h=0;for(const ch of String(k))h=(h*31+ch.charCodeAt(0))>>>0;return SPKCOLS[h%SPKCOLS.length]};
const nAllSounds=()=>CS?CS.list().length:0;
/* the scale level of the volume: where the loudest real sound (train / machinery, 85 dBA) sits just under the receivers'
   ceiling (~51 dB: the ADC maxes out), so the real-world differences below it get as much room as the rig has.
   Set by Calibrate; until then an estimate from the 2026-12-10 test (100% pinned the loudest sounds, ~8 dB too loud). */
let scaleVol={v:.4,time:null,mode:null},volCal=false;
try{const o=JSON.parse(localStorage.getItem('surface-scale-volume')||'null');if(o&&o.v>0&&o.v<=1&&(o.mode!=='system'||o.headroom===20))scaleVol=o}catch(e){}   /* system-volume levels from before the 20 dB headroom no longer hold */
const atScale=()=>!!CS&&Math.abs(CS.volume-scaleVol.v)<.005;
function applyBoard(){if(!CS)return;const ids=CS.list().map(s=>s.id);board=board.filter(id=>ids.includes(id));
  for(const id of ids){const want=spkOn&&board.includes(id);if(want&&!CS.isPlaying(id))CS.play(id,{loop:true});else if(!want&&CS.isPlaying(id))CS.stop(id)}}
let setup={geometry:'bare',material:'plastic',spL:1,spR:1,gap:gapOf(1,1),orientation:0};
try{const s=JSON.parse(localStorage.getItem('surface-setup')||'null');if(s)setup=Object.assign(setup,s)}catch(e){}
if(setup.spL==null){setup.spL=setup.spR=1}setup.gap=gapOf(setup.spL,setup.spR);
const saveSetup=()=>{try{localStorage.setItem('surface-setup',JSON.stringify(setup))}catch(e){}};
async function load(){tests=(await dbAll()).sort((a,b)=>a.id-b.id);refreshUi()}

/* average over the rounds: {freq:{mic:{level, noise, snr}}} */
function summary(rows){const out={},rk=r=>r.sound??r.freq;
  for(const f of[...new Set(rows.map(rk))])for(const m of['mid','far']){const rs=rows.filter(r=>rk(r)===f&&r.mic===m);if(!rs.length)continue;
    const a=k=>rs.reduce((s,r)=>s+r[k],0)/rs.length;(out[f]=out[f]||{})[m]={level:a('level'),noise:a('noise'),snr:rs.reduce((s,r)=>s+r.level-r.noise,0)/rs.length,n:rs.length}}
  return out}
const shown=()=>selId==='sound'?(sndTest?{live:true,kind:'sound',setup:sndTest.setup,display:sndTest.display,sounds:sndTest.sounds,names:sndTest.names,rows:sndTest.rows}:null):selId==='live'?(S.running||S.rows.length>S.runStart?{live:true,setup:locked||setup,rows:S.rows.slice(S.runStart).filter(r=>r.test===S.test)}:null):selId==='next'?null:tests.find(t=>t.id===selId)||null;
/* the bare reference for a test: the latest saved bare test at the same gap */
const kindOf=t=>t.kind||'tone';
/* a speaker test is only compared with a bare one played the same way: same volume (and volume control) and same loudness balance */
const playedAlike=(a,b)=>kindOf(a)!=='sound'||(Math.abs((a.volume??-1)-(b.volume??-1))<.005&&(a.volumeControl&&a.volumeControl.mode)===(b.volumeControl&&b.volumeControl.mode)
  &&!!(a.levelled&&a.levelled.real_ref_dba)===!!(b.levelled&&b.levelled.real_ref_dba)&&(a.soundCal&&a.soundCal.time)===(b.soundCal&&b.soundCal.time)&&(a.balance||'real')===(b.balance||'real'));
const bareFor=t=>t&&t.setup.geometry!=='bare'?[...tests].reverse().find(b=>b.setup.geometry==='bare'&&(t.setup.spL!=null&&b.setup.spL!=null?b.setup.spL===t.setup.spL&&b.setup.spR===t.setup.spR:b.setup.gap===t.setup.gap)&&kindOf(b)===kindOf(t)&&playedAlike(t,b))||null:null;
/* a test's bars: its tones, or the sounds it played */
const keysOf=T=>T&&T.kind==='sound'?T.sounds:FREQS;
const showKey=T=>T&&T.kind==='sound'?(T.sounds.includes(curSound)?curSound:T.sounds[0]):freq;
const sndName=(k,T)=>(T&&T.names&&T.names[k])||String(k).split('+').map(id=>((CS&&CS.list().find(s=>s.id===id))||{name:id}).name).join(' + ');
const keyName=(T,k)=>T&&T.kind==='sound'?sndName(k,T):k+' Hz';
/* reduction = bare level − tested level (dB); positive = less sound reaches the receiver */
function reduction(t,f,m){const b=bareFor(t);if(!b)return null;const A=summary(b.rows)[f],B=summary(t.rows)[f];
  if(!A||!B||!A[m]||!B[m])return null;return{db:A[m].level-B[m].level,ok:A[m].snr>=MIN_SNR&&B[m].snr>=MIN_SNR}}

/* ---------------------------------------------------------------- the story */
const STEPS=[
 {t:'A sound',lead:'A small speaker plays one pure tone at a time.',
  body:'Five tones, from low to high: 500, 1000, 2000, 3000 and 4000 Hz. Each plays for 10 seconds after 2 seconds of silence, and both receivers listen the whole time.',
  tip:'Each receiver measures everything it hears, with the speaker playing and, just before, with it silent (the background).'},
 {t:'The corridor',lead:'Two pods face each other across a gap, like a corridor.',
  body:'The speaker sits at one end. The corridor is 41.5 cm long.',
  tip:'How do surface geometry, texture and separation influence sound transmission between two disconnected pods?'},
 {t:'Five façades',lead:'Both sides of the corridor wear the same façade.',
  body:'Straight, zigzag, concave, convex and wave.',tip:'Drawn here as simplified plans, with the sound running along them from the left.'},
 {t:'Three materials',lead:'Each façade can be plastic, foam or fabric.',body:'Same shape, different surface.',tip:''},
 {t:'Listening',lead:'Two receivers listen along the corridor.',
  body:'One in the middle, 20.5 cm from the speaker (A6), and one at the far end, 41.5 cm (A0).',
  tip:'The rings are an animation: they spread from the speaker and reflect off both façades. The measured levels come from the receivers.'},
 {t:'Gap and angle',lead:'Then the corridor changes.',
  body:'The gap is set with 2.5 cm spacers, 0 to 3 behind each wall: from touching to 15 cm. Angle between the façades: 0°, 45° and 90°. Result: how much quieter than bare pods with the same spacers.',
  tip:'Positive values mean less sound reaches the receiver. Readings less than 6 dB above the background are treated as unreliable.'}];
let step=0,mode='surface';
const DEMO={geometry:'zigzag',material:'plastic',gap:gapOf(2,2),orientation:0};
const GAP_CYCLE=[150,100,50,25,0];
const gapNow=()=>GAP_CYCLE[Math.floor((reduceMotion?0:performance.now()*.001)/5)%GAP_CYCLE.length];
/* the setup drawn: per step in the story, the chosen / saved / running one on the live page */
function drawnSetup(){
  if(mode==='surflive')return selId==='next'?setup:(shown()||{setup}).setup;
  if(step===1)return{geometry:'bare',material:'plastic',gap:gapOf(2,2),orientation:0};
  if(step===5)return{...DEMO,gap:gapNow()};
  return DEMO}
const viewKey=()=>{const su=drawnSetup();return mode==='surflive'?'live|'+[su.geometry,su.material,su.gap].join('|'):'s'+step+(step===1||step>=4?'|'+su.gap:'')};

/* ---------------------------------------------------------------- stage: the same layers as the Aggregation test */
const ref=[...document.querySelectorAll('style')].find(s=>s.textContent.includes('#tcap{'));
const style=document.createElement('style');
style.textContent=(ref?ref.textContent.replace(/#tcap/g,'#scap').replace(/html\.pg-test/g,'html.pg-surf').replace(/#tw\b/g,'#sw'):'')+`
#sw svg .lab{animation:sfin .7s ease both}@keyframes sfin{from{opacity:0}to{opacity:1}}
#sw svg .v{font:700 19px 'Space Grotesk',sans-serif;fill:#fff}
#scap .sgrid{display:grid;grid-template-columns:auto minmax(0,1fr);gap:2px 14px;align-items:center;margin:6px 0 2px}
#scap .sgrid>span{font:700 9.5px/1.4 var(--wide);letter-spacing:.18em;text-transform:uppercase;color:#8d8c92}
#scap .chips{display:flex;flex-wrap:wrap;gap:0 2px}#scap .chips button{padding:5px 7px;font-size:11.5px;letter-spacing:.1em}
#scap .chips button:disabled{opacity:.35}#scap .chips .spl{align-self:center;font-size:11.5px;color:#8d8c92;padding:0 6px 0 4px}#scap .chips .st{color:#6CFFAE;text-transform:none;letter-spacing:0}
#scap .sboard{gap:3px}#scap .sboard .sicon{position:relative;width:34px;height:34px;padding:0;display:grid;place-items:center;border:1px solid #2c2c31;color:#a9a8ae;background:transparent}
#scap .sboard .sicon:hover,#scap .sboard .sicon:focus-visible{color:#fff;border-color:#8d8c92;outline:none}
#scap .sboard .sicon[aria-pressed="true"]{color:#fff;border-color:#F2F1EC;background:#1a1a1f}
#scap .sboard .sdot{position:absolute;top:3px;right:3px;width:6px;height:6px;border-radius:50%}#scap .sboard .sdot.on{background:#6CFFAE;box-shadow:0 0 6px #6CFFAE;animation:sdot 1.6s ease-in-out infinite}#scap .sboard .sdot.pz{background:#FFD45E}
@keyframes sdot{50%{opacity:.35}}
#sntip{position:fixed;z-index:1000;background:#0d0d0f;border:1px solid #3a3a40;padding:5px 9px;font:400 12.5px/1.3 'Space Grotesk',sans-serif;color:#d8d7d2;pointer-events:none;opacity:0;transition:opacity .1s;white-space:nowrap}#sntip.on{opacity:1}#scap .chips button.spk{border:1px solid #3a3a40;padding:5px 10px}
#scap .msg{color:var(--fg);font-size:13px;margin:6px 0 0}
#scap .tnav .acts{display:flex;gap:6px;flex-wrap:wrap}
#slg{box-sizing:border-box;position:absolute;z-index:3;left:50%;top:96px;transform:translateX(-50%);width:min(700px,calc(100% - 32px));height:168px;background:rgba(5,5,7,.8);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);border:1px solid #34343a;padding:14px 22px 8px}
#slg[hidden]{display:none}
#slg .gtools{position:absolute;top:10px;right:14px;z-index:2;display:flex;align-items:center;gap:8px}#slg .gtools .tip{margin:0}
#slg .ggear{display:grid;place-items:center;width:28px;height:26px;padding:0;border:1px solid #3a3a40;color:#bdbcc0}#slg .ggear:hover,#slg .ggear[aria-expanded="true"]{color:#fff;border-color:#fff}
#sgpop{position:absolute;top:42px;right:14px;z-index:6;width:min(320px,calc(100% - 28px));background:#0b0b0d;border:1px solid #F2F1EC;padding:12px 14px;box-shadow:0 10px 40px rgba(0,0,0,.7);font-size:12.5px;color:#bdbcc0}
#sgpop[hidden]{display:none}#sgpop h4{font:700 10px/1.4 var(--wide);letter-spacing:.2em;text-transform:uppercase;color:#F2F1EC;margin:0 0 8px}
#sgpop h4+p,#sgpop p{margin:0 0 8px}#sgpop .rowx{display:flex;align-items:center;gap:8px;margin:0 0 12px}#sgpop input[type=range]{flex:1}
#sgpop output{font-variant-numeric:tabular-nums;color:#fff;min-width:34px;text-align:right}#sgpop button{padding:5px 8px;font-size:11.5px;letter-spacing:.1em}
@media (min-width:900px){#slg{top:auto;bottom:max(18px,env(safe-area-inset-bottom,0px));left:32px;transform:none;width:calc(100% - min(600px,54vw) - 80px)}
  #scap.sl{left:auto;right:32px;transform:none;width:min(600px,54vw)}}#slg canvas{width:100%;height:100%;display:block;cursor:pointer}
@media (max-width:860px){#slg{position:static;transform:none;width:auto;height:230px;border:0;border-top:1px solid var(--line);background:#000;backdrop-filter:none;padding:16px max(16px,env(safe-area-inset-left,0px)) 8px}}
#sres{position:fixed;inset:0;z-index:50;display:grid;place-items:center;padding:24px}#sres[hidden]{display:none}
#sres .gm-back{position:absolute;inset:0;background:rgba(0,0,0,.66);backdrop-filter:blur(3px)}
#sres .gm-box{position:relative;width:min(1080px,100%);max-height:calc(100vh - 48px);overflow:auto;background:#08080a;border:1px solid #3a3a40;padding:20px 26px 26px;box-shadow:0 20px 70px rgba(0,0,0,.8);scrollbar-width:thin;scrollbar-color:#333 transparent}
#sres .gm-head{display:flex;justify-content:space-between;align-items:center;gap:12px;position:sticky;top:-20px;background:#08080a;padding:4px 0 12px;margin-bottom:6px;border-bottom:1px solid var(--line);z-index:1}
#sres .gm-head h2{font:700 15px/1.4 var(--wide);letter-spacing:.12em;text-transform:uppercase;margin:0}
#sres .gm-x{font-size:13px;white-space:nowrap;flex:none;border:1px solid #3a3a40;padding:6px 11px}
#sres .gm-grid{display:grid;grid-template-columns:minmax(0,1.5fr) minmax(0,1fr);gap:8px 40px}
#sres h3{font:700 10px/1.4 var(--wide);letter-spacing:.2em;text-transform:uppercase;color:var(--fg);margin:8px 0 10px}
#sres p{margin:0 0 10px;color:var(--mute);font-size:13.5px}#sres canvas{width:100%;height:320px;display:block}
.sf-list{list-style:none;margin:0 0 10px;padding:0;font-size:13px}.sf-list li{display:flex;gap:8px;align-items:center;border-bottom:1px solid var(--line)}
.sf-list li button{border:0;padding:7px 2px;text-align:left;flex:1;min-width:0;color:var(--mute)}.sf-list li button[aria-pressed="true"]{color:#fff}
.vwrap{position:relative;display:inline-flex;align-items:center}.vwrap .vmark{position:absolute;top:-5px;width:2px;height:6px;margin-left:-1px;background:#FFD45E;pointer-events:none}
#sp-vo{min-width:30px;color:#bdbcc0}#sp-scale[aria-pressed="true"]{color:#FFD45E;border-color:#FFD45E}
.sf-list .pk{flex:none;display:grid;place-items:center;padding:7px 2px 7px 0;cursor:pointer}.sf-list .pk input{width:14px;height:14px;margin:0;accent-color:#F2F1EC;cursor:pointer}
.sf-pick{display:flex;gap:6px;align-items:center;font-size:12px;color:#77767A;margin:-4px 0 10px}.sf-pick button{padding:3px 7px;font-size:11px}
.sf-list li button.x{flex:none;color:#77767A;padding:7px 6px}.sf-list li button.x:hover{color:#ff3b30}.sf-list small{color:#77767A;margin-left:6px}
@media (max-width:760px){#sres{padding:0}#sres .gm-box{max-height:100%;height:100%;border:0;padding:16px max(16px,env(safe-area-inset-right,0px)) calc(24px + env(safe-area-inset-bottom,0px)) max(16px,env(safe-area-inset-left,0px))}
  #sres .gm-head{top:-16px}#sres .gm-grid{grid-template-columns:minmax(0,1fr)}#sres canvas{height:260px}}`;
document.head.appendChild(style);
const host=document.createElement('div');host.id='sw';host.hidden=true;
host.innerHTML='<div class="fr"><canvas></canvas><svg viewBox="0 0 1000 625" preserveAspectRatio="none"></svg></div>';
stage.appendChild(host);
const cap=document.createElement('section');cap.id='scap';cap.hidden=true;cap.setAttribute('aria-live','polite');stage.parentNode.appendChild(cap);
new ResizeObserver(()=>fit()).observe(cap);
/* live page: what each receiver hears, filled in tone by tone as the Arduino reports it */
const gcard=document.createElement('section');gcard.id='slg';gcard.hidden=true;gcard.innerHTML='<div class="gtools"><span class="tip" tabindex="0" data-tip="Why the lines wiggle: each point is a 50 ms snapshot of everything the mic hears. Background noise (people, fans, traffic, the room) and the mic\'s own electrical hiss change from moment to moment, so even a steady sound draws a slightly jagged line. That is normal. Use the settings to record the background and smooth the lines. Saved results are averages over each 10 s sound, so the wiggle hardly affects them." aria-label="Why the lines wiggle">i</span><button class="ggear" aria-haspopup="dialog" aria-expanded="false" title="Graph settings: smoothing and background"><svg viewBox=\"0 0 24 24\" width=\"14\" height=\"14\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\"><circle cx=\"12\" cy=\"12\" r=\"3.2\"/><path d=\"M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1\"/></svg></button></div><div id="sgpop" hidden></div><canvas></canvas>';stage.parentNode.insertBefore(gcard,cap);
const gcv=gcard.querySelector('canvas');
/* everything is "all sound": the rms of all a mic hears, in dB (20 log10 rms, ADC counts); claps and tones both show */
const allDb=(p,k)=>p[k+'Rms']==null?null:20*Math.log10(p[k+'Rms']+.1);
/* graph settings, kept in this browser and saved with every test: smoothing (0 = raw … 0.95) and a recorded background */
let smooth=0,bg=null,calib=null;
try{const o=JSON.parse(localStorage.getItem('surface-graph')||'null');if(o){smooth=o.smooth||0;bg=o.bg||null}}catch(e){}
const saveGraph=()=>{try{localStorage.setItem('surface-graph',JSON.stringify({smooth,bg}))}catch(e){}};
const displayInfo=()=>({smoothing:smooth,background:bg?{mid:+bg.mid.toFixed(2),far:+bg.far.toFixed(2),time:bg.time}:null});
/* saved with each test so the CSV can say exactly how it was measured */
const rigInfo=src=>({firmware:'surface_test.ino',sample_hz:10000,window_ms:50,background_ms:2000,play_ms:10000,settle_ms:300,
  speaker:src==='sound'?'computer sound output (speaker mode)':'passive buzzer on D7',receivers:{mid:{pin:'A6',mm:MID},far:{pin:'A0',mm:FAR}},
  browser:navigator.userAgent,timezone:(()=>{try{return Intl.DateTimeFormat().resolvedOptions().timeZone}catch(e){return''}})()});
const wallTime=t=>new Date(Date.now()-performance.now()+t).toISOString();
/* every live reading during a test, kept with it: ms from the start, phase, what played, and both mics' raw values.
   settle = the first 300 ms of a phase, left out of the averages (as in the firmware) */
const reading=(p,t0,phase,key,settle,extra)=>({ms:Math.round(p.t-t0),freq:p.freq,on:p.on,phase,key,settle,mid:p.mid,far:p.far,
  midRms:p.midRms,farRms:p.farRms,midC:p.midC,farC:p.farC,...extra});
function toneReadings(pts,t0){let seg=null,segT=0;
  return pts.map(p=>{const s=p.freq+'/'+p.on;if(s!==seg){seg=s;segT=p.t}return reading(p,t0,p.on?'tone':'background',p.freq,p.t-segT<300)})}
/* smoothed series: an exponential moving average, then the background taken away */
function series(pts,k){const out=[];let e=null;for(const p of pts){const v=allDb(p,k);if(v==null){out.push(null);continue}e=e==null?v:smooth*e+(1-smooth)*v;out.push(e-(bg?bg[k]:0))}return out}
const liveVal=k=>{const s=series(S.stream.slice(-150).filter(p=>p.midRms!=null),k);return s.length?s[s.length-1]:null};
const pop=gcard.querySelector('#sgpop'),gear=gcard.querySelector('.ggear');
function renderPop(){if(pop.hidden)return;const can=liveNow()&&!calib;
  pop.innerHTML=`<h4>Smoothing</h4><p>Averages each point with the ones before it. 0 = raw readings.</p>
  <div class="rowx"><input id="sg-sm" type="range" min="0" max="0.95" step="0.05" value="${smooth}" aria-label="Smoothing factor"><output id="sg-smo">${smooth.toFixed(2)}</output></div>
  <h4>Background</h4><p>${calib?'Recording quiet… keep the room still.':bg?`Recorded ${new Date(bg.time).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})}: middle ${bg.mid.toFixed(1)} dB, far ${bg.far.toFixed(1)} dB. The graph shows dB above it.`:'Not recorded: the graph shows raw dB. Record 3 s of quiet so it shows dB above the background.'}</p>
  <div class="rowx"><button id="sg-cal" ${can?'':'disabled'}>${bg?'Record again':'Record 3 s of quiet'}</button>${bg?'<button id="sg-clr">Clear</button>':''}</div>
  <p style="font-size:11.5px;color:#8d8c92;margin:0">${liveNow()?'':'Connect Arduino 2 to record the background. '}Both settings are saved with each test.</p>`;
  $('sg-sm').oninput=e=>{smooth=+e.target.value;$('sg-smo').textContent=smooth.toFixed(2);saveGraph();renderLive();updLive()};
  if($('sg-cal'))$('sg-cal').onclick=()=>{calib={t0:performance.now(),buf:[]};renderPop()};
  if($('sg-clr'))$('sg-clr').onclick=()=>{bg=null;saveGraph();renderPop();renderLive();updLive()}}
function calibCollect(p){if(!calib)return;const t=performance.now()-calib.t0;if(t>300&&p.midRms!=null)calib.buf.push(p);
  if(t>3300){const b=calib.buf;calib=null;if(b.length){const m=k=>b.reduce((a,q)=>a+allDb(q,k),0)/b.length;bg={mid:m('mid'),far:m('far'),time:new Date().toISOString()};saveGraph()}renderPop();renderLive();updLive()}}
gear.onclick=()=>{pop.hidden=!pop.hidden;gear.setAttribute('aria-expanded',!pop.hidden);renderPop()};
document.addEventListener('pointerdown',e=>{if(!pop.hidden&&!pop.contains(e.target)&&!gear.contains(e.target)){pop.hidden=true;gear.setAttribute('aria-expanded','false')}});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!pop.hidden){pop.hidden=true;gear.setAttribute('aria-expanded','false');gear.focus()}});new ResizeObserver(()=>{fit();renderLive()}).observe(gcard);
const frEl=host.querySelector('.fr'),cv=host.querySelector('canvas'),svg=host.querySelector('svg');

/* ---------------------------------------------------------------- layout, in a 1000 × 625 frame; the corridor in mm */
const MMU=1.55,X0=215,CY=300;                      /* frame units per mm, the speaker's face, the corridor's axis */
const fx=x=>X0+x*MMU,fy=y=>CY+y*MMU;
const SPK={x:X0-18,y:CY};
const DEPTH=24;                                    /* façade thickness, mm (schematic; drawn at under half) */
/* The gap is the narrowest distance between the two façades; recess() is how far the surface sits back from that
   line, in mm. Profiles are schematic until the real dimensions are in. */
function recess(g,x){if(x<0||x>FAR)return 0;const t=x/FAR;
  switch(g){case'zigzag':{const p=((x/30)%1+1)%1;return 9*Math.abs(2*p-1)}
    case'wave':return 4.5+4.5*Math.sin(2*Math.PI*x/40);
    case'convex':return 12*(1-Math.sin(Math.PI*t));    /* bulges into the corridor in the middle */
    case'concave':return 12*Math.sin(Math.PI*t);       /* dishes away from it */
    default:return 0}}
const surf=(su,x)=>su.gap/2+(su.geometry==='bare'?0:recess(su.geometry,x));
const ROWS=[['straight',150],['zigzag',225],['concave',300],['convex',375],['wave',450]];   /* step 3: façades side by side */
const MROWS=[['plastic',190],['foam',300],['fabric',410]];                                     /* step 4: materials */


/* ---------------------------------------------------------------- particles (own WebGL canvas, orthographic, frame units)
   Same shader as the Aggregation test, plus a third flag: corridor air, where the rings also reflect off both façades
   (mirror images of the speaker across each façade line). */
const N=innerWidth<700?16000:32000;
const WHITE=[1,.975,.93],WARM=[1,.86,.62],DIM=[.62,.68,.8];
const rgb=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255);
const sc=(c,k)=>[c[0]*k,c[1]*k,c[2]*k];
let renderer=null,camera,scene,mat,geo,A={},mixT=1,lam=40,rate=1.4,curKey='';
const mouse={x:-999,y:-999,tx:-999,ty:-999};
const VERT=`attribute vec3 pa;attribute vec3 pb;attribute vec3 ca;attribute vec3 cb;attribute vec3 fa;attribute vec3 fb;attribute vec2 rs;
uniform float uMix;uniform float uT;uniform float uLam;uniform float uRate;uniform float uPh;uniform float uPc;uniform float uPx;uniform float uMove;uniform float uHw;uniform float uRef;uniform vec2 uSpk;uniform vec2 uMouse;
varying vec3 vC;varying float vA;
float ease(float x){return x*x*(3.0-2.0*x);}
/* slow pulses: crest c left the speaker at phase c; only the first crests of every group of uPc are lit, fading */
float pulse(float r){float c=uPh-r/uLam;float k=fract(c/uPc)*uPc;return exp(-k*k/1.2);}
void main(){
 float e=ease(clamp(uMix,0.0,1.0));
 vec3 p=mix(pa,pb,e);vec3 f=mix(fa,fb,e);vec3 c=mix(ca,cb,e);
 float sw2=sin(e*3.14159);
 p.xy+=sw2*vec2(sin(rs.x*40.0+uT*0.7),cos(rs.y*40.0+uT*0.6))*36.0*rs.y;
 p.xy+=uMove*1.8*vec2(sin(uT*1.3+rs.x*40.0),cos(uT*1.1+rs.y*35.0));
 float a=1.0;
 if(f.x>0.01){vec2 d=p.xy-uSpk;float r=length(d);float ph=r/uLam-uPh;float w=pow(max(0.0,cos(6.2832*ph)),3.0)*pulse(r);
   p.xy+=d/(r+0.001)*w*3.5*uMove;a=mix(a,(0.04+0.7*w)*exp(-r/900.0),f.x);}
 if(f.z>0.01){vec2 d=p.xy-uSpk;float r=length(d);float ph=uPh;
   float r1=length(p.xy-uSpk-vec2(0.0,2.0*uHw)),r2=length(p.xy-uSpk+vec2(0.0,2.0*uHw));
   float w0=pow(max(0.0,cos(6.2832*(r/uLam-ph))),3.0)*pulse(r);
   float w1=pow(max(0.0,cos(6.2832*(r1/uLam-ph))),3.0)*pulse(r1);
   float w2=pow(max(0.0,cos(6.2832*(r2/uLam-ph))),3.0)*pulse(r2);
   p.xy+=d/(r+0.001)*w0*3.5*uMove*f.z;a=mix(a,(0.025+0.38*max(w0,uRef*max(w1,w2)))*exp(-r/1100.0),f.z);}
 if(f.y>0.01)a+=f.y*(0.35+0.45*sin(uT*3.0+rs.x*6.2832));
 if(rs.x>0.93&&f.x<0.5&&f.y<0.5&&f.z<0.5){float l=fract(uT*uMove*(0.04+0.07*rs.y)+rs.y*7.0);p.x+=l*l*80.0;p.y+=sin(l*6.0+rs.y*20.0)*8.0*l;a*=(1.0-l)*smoothstep(0.0,0.08,l);}
 vec2 dm=p.xy-uMouse;float m=exp(-dot(dm,dm)/4900.0);p.xy+=dm/(length(dm)+0.001)*m*36.0*(0.5+rs.y);a*=1.0-0.3*m;
 gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.0);
 gl_PointSize=uPx*(0.65+0.7*rs.y)*(1.0+0.7*f.y);vC=c;vA=a;}`;
const FRAG=`varying vec3 vC;varying float vA;void main(){vec2 c=gl_PointCoord-0.5;float d=length(c);if(d>0.5)discard;gl_FragColor=vec4(vC,smoothstep(0.5,0.08,d)*vA*0.62);}`;

/* samplers return [x, y] in frame units (y down) */
const R=rng(415);
const gauss=()=>(R()+R()+R()-1.5)*.9;
const rectEdge=(x,y,w,h,t=3)=>()=>{const L=2*(w+h),s=R()*L;let px,py;
  if(s<w){px=x+s;py=y}else if(s<w+h){px=x+w;py=y+s-w}else if(s<2*w+h){px=x+w-(s-w-h);py=y+h}else{px=x;py=y+h-(s-2*w-h)}return[px+gauss()*t,py+gauss()*t]};
const blob=(x,y,r)=>()=>[x+gauss()*r,y+gauss()*r];
const seg=(x0,y0,x1,y1,t=2.5)=>()=>{const u=R();return[x0+(x1-x0)*u+gauss()*t,y0+(y1-y0)*u+gauss()*t]};
const fan=(sx,sy,maxR,xMax,yMin=0,yMax=625)=>()=>{for(let k=0;k<20;k++){const a=(R()-.5)*2.3,r=18+Math.sqrt(R())*maxR,x=sx+Math.cos(a)*r,y=sy+Math.sin(a)*r;if(x<=xMax&&y>=yMin&&y<=yMax)return[x,y]}return[sx+20,sy]};
const band=(x0,x1,y0,y1)=>()=>[x0+R()*(x1-x0),y0+R()*(y1-y0)];
function speaker(){const x=SPK.x,y=SPK.y,e=[[x-34,y-22,x-8,y-22],[x-8,y-22,x-8,y+22],[x-8,y+22,x-34,y+22],[x-34,y+22,x-34,y-22],[x-8,y-22,x+18,y-44],[x+18,y-44,x+18,y+44],[x+18,y+44,x-8,y+22]];
  const L=e.map(s=>Math.hypot(s[2]-s[0],s[3]-s[1])),T=L.reduce((a,b)=>a+b);return()=>{let r=R()*T,k=0;while(r>L[k]){r-=L[k];k++}return seg(...e[k],1.6)()}}
/* a façade seen in plan: its surface line and its body, textured by material. side = -1 above the axis, +1 below.
   surfY(x frame) gives the surface's frame y; the body runs DEPTH mm away from the corridor. */
function facadeBody(mat,x0,x1,surfY,side){const d=DEPTH*MMU*.45;return()=>{const x=x0+R()*(x1-x0),s=surfY(x);
  if(mat==='foam')return[x+gauss()*1.4,s+side*R()*d+gauss()*1.4];                                  /* loose, porous */
  if(mat==='fabric'){const layer=(Math.floor(R()*6)+.5)/6;return[x,s+side*layer*d+gauss()*.5]}       /* woven layers */
  return[x,s+side*Math.pow(R(),1.7)*d]}}                                                             /* dense at the face */
const facadeLine=(x0,x1,surfY)=>()=>{const x=x0+R()*(x1-x0);return[x+gauss()*.5,surfY(x)+gauss()*.5]};

function parts(){
  const P=[],add=(w,f,c,flags=[0,0,0])=>P.push({w,f,c,flags});
  /* faint air across the whole screen: rings run through it, so the sound reaches the edges */
  const m=40;add(.18,band(VIEW.x0-m,VIEW.x1+m,VIEW.y0-m,VIEW.y1+m),sc(WARM,.8),[1,0,0]);
  const sx=SPK.x+14,sy=SPK.y;
  if(mode==='surface'&&step===0){add(.1,speaker(),sc(WHITE,.9));add(.9,fan(sx,sy,860,985),WARM,[1,0,0])}
  else if(mode==='surface'&&step===2){
    ROWS.forEach(([g,y])=>{const c=rgb(gcol(g)),sy2=x=>y-recess(g,(x-X0)/MMU)*MMU*1.6;
      add(.07,facadeLine(X0,fx(FAR),sy2),sc(c,.95));add(.07,facadeBody('plastic',X0,fx(FAR),sy2,-1),sc(c,.4))});
    add(.4,band(VIEW.x0-m,VIEW.x1+m,110,480),WARM,[1,0,0])}
  else if(mode==='surface'&&step===3){
    MROWS.forEach(([mt,y])=>{const sy2=()=>y;add(.04,facadeLine(X0,fx(FAR),sy2),sc(WHITE,.85));add(.14,facadeBody(mt,X0,fx(FAR),sy2,-1),sc(WHITE,mt==='plastic'?.38:.5))});
    add(.4,band(VIEW.x0-m,VIEW.x1+m,130,440),WARM,[1,0,0])}
  else corridor(add,drawnSetup(),mode==='surflive'||step>=4);
  const T=P.reduce((a,p)=>a+p.w,0);P.forEach(p=>p.w/=T);return P}
function corridor(add,su,mics){
  const gh=su.gap/2,c=rgb(gcol(su.geometry)),xa=fx(-40),xb=fx(FAR+40);
  add(.05,speaker(),sc(WHITE,.85));
  for(const side of[-1,1]){
    if(su.geometry==='bare')add(.04,facadeLine(X0,fx(FAR),()=>fy(side*gh)),sc(c,.85));
    else{const sy2=x=>fy(side*surf(su,(x-X0)/MMU));
      add(.045,facadeLine(X0,fx(FAR),sy2),sc(c,.95));add(.035,facadeBody(su.material,X0,fx(FAR),sy2,side),sc(c,.22))}}
  /* the air in the corridor: rings from the speaker and their reflections */
  if(su.gap>0)add(.32*clamp(su.gap/90,.5,1.2),()=>{for(let k=0;k<30;k++){const x=-38+R()*(FAR+76),y=(R()*2-1)*surf(su,x);if(Math.abs(y)<surf(su,x)-.6)return[fx(x),fy(y)]}return[fx(0),fy(0)]},WARM,[0,0,1]);
  if(mics)[[MID,'mid'],[FAR,'far']].forEach(([x,k])=>add(.016,blob(fx(x),CY,3.5),sc(rgb(COL[k]),1),[0,1,0]))}

function build(){
  try{renderer=new THREE.WebGLRenderer({canvas:cv,antialias:false,alpha:true})}catch(e){console.warn('surface page: no WebGL',e);return}
  renderer.setClearColor(0x000000,0);
  scene=new THREE.Scene();camera=new THREE.OrthographicCamera(0,1000,0,-625,-10,10);
  geo=new THREE.BufferGeometry();
  ['pa','pb','ca','cb','fa','fb'].forEach(n=>{A[n]=new Float32Array(N*3);geo.setAttribute(n,new THREE.BufferAttribute(A[n],3))});
  A.rs=new Float32Array(N*2);for(let i=0;i<N*2;i++)A.rs[i]=R();geo.setAttribute('rs',new THREE.BufferAttribute(A.rs,2));
  geo.setAttribute('position',geo.getAttribute('pa'));
  mat=new THREE.ShaderMaterial({vertexShader:VERT,fragmentShader:FRAG,transparent:true,depthWrite:false,depthTest:false,blending:THREE.AdditiveBlending,
    uniforms:{uMix:{value:1},uT:{value:0},uLam:{value:40},uRate:{value:1.4},uPh:{value:0},uPc:{value:3},uPx:{value:2},uMove:{value:reduceMotion?0:1},uHw:{value:60},uRef:{value:.35},
      uSpk:{value:new THREE.Vector2(SPK.x+14,-SPK.y)},uMouse:{value:new THREE.Vector2(-999,999)}}});
  const pts=new THREE.Points(geo,mat);pts.frustumCulled=false;scene.add(pts);
  curKey=viewKey();fill();A.pa.set(A.pb);A.ca.set(A.cb);A.fa.set(A.fb);markDirty();fit()}
function fill(){const P=parts(),p=A.pb,c=A.cb,f=A.fb;let k=0,acc=0;
  P.forEach((part,pi)=>{acc+=part.w;const end=pi===P.length-1?N:Math.round(acc*N);for(;k<end;k++){const[x,y]=part.f();p[3*k]=x;p[3*k+1]=-y;p[3*k+2]=0;c.set(part.c,3*k);f.set(part.flags,3*k)}})}
function markDirty(){['pa','pb','ca','cb','fa','fb'].forEach(n=>geo.getAttribute(n).needsUpdate=true)}
/* morph from wherever the particles are now to the drawing of the current view */
function retarget(){if(!renderer)return;const t=(x=>x*x*(3-2*x))(clamp(mixT,0,1));
  for(let i=0;i<N*3;i++){A.pa[i]+=(A.pb[i]-A.pa[i])*t;A.ca[i]+=(A.cb[i]-A.ca[i])*t;A.fa[i]+=(A.fb[i]-A.fa[i])*t}
  curKey=viewKey();fill();markDirty();mixT=0;drawLabels()}
/* The drawing (CONTENT, in frame units) is scaled to fill the space between the title and the caption. */
const CONTENT_STORY={x0:95,x1:965,y0:95,y1:520},CONTENT_LIVE={x0:150,x1:1000,y0:105,y1:500};
const VIEW={k:1,ox:0,oy:0,x0:0,x1:1000,y0:0,y1:625};
function fit(){const r=frEl.getBoundingClientRect();if(!r.width||!r.height)return;const CONTENT=mode==='surflive'?CONTENT_LIVE:CONTENT_STORY;
  const wide=innerWidth>860,side2=!gcard.hidden&&innerWidth>=900;if(side2&&Math.abs(gcard.offsetHeight-cap.offsetHeight)>1)gcard.style.height=cap.offsetHeight+'px';else if(!side2&&gcard.style.height)gcard.style.height='';
  const top=wide?(gcard.hidden||side2?92:96+gcard.offsetHeight+18):52,bottom=wide?cap.offsetHeight+30:6,side=wide?40:6;
  const cw=CONTENT.x1-CONTENT.x0,ch=CONTENT.y1-CONTENT.y0,aw=Math.max(10,r.width-2*side),ah=Math.max(10,r.height-top-bottom);
  const k=Math.min(aw/cw,ah/ch),ox=side+(aw-cw*k)/2-CONTENT.x0*k,oy=top+(ah-ch*k)/2-CONTENT.y0*k;
  const grew=-ox/k<VIEW.x0-60||(r.width-ox)/k>VIEW.x1+60||-oy/k<VIEW.y0-60||(r.height-oy)/k>VIEW.y1+60;
  Object.assign(VIEW,{k,ox,oy,x0:-ox/k,x1:(r.width-ox)/k,y0:-oy/k,y1:(r.height-oy)/k});
  svg.setAttribute('viewBox',`${VIEW.x0} ${VIEW.y0} ${r.width/k} ${r.height/k}`);
  if(!renderer)return;const dpr=Math.min(devicePixelRatio||1,2);
  renderer.setPixelRatio(dpr);renderer.setSize(r.width,r.height,false);mat.uniforms.uPx.value=2.3*dpr*clamp(k,.6,1.6);
  Object.assign(camera,{left:VIEW.x0,right:VIEW.x1,top:-VIEW.y0,bottom:-VIEW.y1});camera.updateProjectionMatrix();
  if(grew){fill();if(mixT>=1){A.pa.set(A.pb);A.ca.set(A.cb);A.fa.set(A.fb)}markDirty()}}
new ResizeObserver(fit).observe(frEl);
addEventListener('pointermove',e=>{if(host.hidden)return;const r=frEl.getBoundingClientRect();mouse.tx=(e.clientX-r.left-VIEW.ox)/VIEW.k;mouse.ty=(e.clientY-r.top-VIEW.oy)/VIEW.k});

/* the tone: cycles in the story (like the Aggregation test), chosen on the live page */
const tone=()=>mode==='surflive'?(S.playing||freq):FREQS[Math.floor((reduceMotion?0:performance.now()*.001)/6.4)%FREQS.length];
const usesSim=()=>mode==='surflive'||step===1||step>=4;

/* ---------------------------------------------------------------- crisp labels (SVG) */
function drawLabels(){
  const su=drawnSetup(),gh=su.gap/2,yTop=fy(-(gh+DEPTH*.45))-20,yBot=fy(gh+DEPTH*.45)+36;let h='';
  const hz=`<text id="sw-hz" class="m" x="${SPK.x-34}" y="${(usesSim()?yBot+24:SPK.y+104)}"></text>`;
  if(mode==='surface'&&step===0)h+=`<text class="k" x="${SPK.x-34}" y="${SPK.y+82}">Speaker</text>${hz}
    <text class="m" x="${SPK.x+80}" y="${SPK.y-170}">low tone → long waves</text><text class="m" x="${SPK.x+80}" y="${SPK.y-146}">high tone → short waves</text>
    <text class="m" x="${SPK.x+80}" y="${SPK.y+200}">${FREQS.join(' · ')} Hz · 10 s each</text>`;
  else if(mode==='surface'&&step===2)h+=ROWS.map(([g,y])=>`<text class="k" x="${X0-24}" y="${y-4}" text-anchor="end" style="fill:${gcol(g)}">${name(GEOMS,g)}</text>`).join('')+
    `<text class="m" x="${X0}" y="520">sound →</text><text class="m" x="${fx(FAR)}" y="520" text-anchor="end">simplified plans</text>`;
  else if(mode==='surface'&&step===3)h+=MROWS.map(([mt,y])=>`<text class="k" x="${X0-24}" y="${y-8}" text-anchor="end">${name(MATS,mt)}</text>`).join('')+
    `<text class="m" x="${X0}" y="480">sound →</text><text class="m" x="${fx(FAR)}" y="480" text-anchor="end">same façade · three surfaces</text>`;
  else{
    h+=`<text class="k" x="${SPK.x-34}" y="${yBot}">Speaker</text>${hz}`;
    if(su.gap<=0)h+=`<text class="m" x="${fx(FAR/2)}" y="${CY+5}" text-anchor="middle">touching: no air gap</text>`;
    else h+=`<path d="M${fx(FAR+52)} ${fy(-gh)}V${fy(gh)}" stroke="#77767A" stroke-width="1"/><text class="m" x="${fx(FAR+58)}" y="${CY+5}">${gapTxt(su.gap)}</text>`;
    if(mode==='surflive'||step>=4){
      const T=mode==='surflive'?shown():null,d=T&&summary(T.rows)[showKey(T)];
      [[MID,'mid','middle · A6 · 20.5 cm'],[FAR,'far','far end · A0 · 41.5 cm']].forEach(([x,k,l])=>{
        h+=`<text class="m" x="${fx(x)}" y="${yBot}" text-anchor="middle" style="fill:${COL[k]}">${l}</text>`;
        const[txt,ok]=valText(k,T,d),[ht,hc]=health(k);h+=`<text id="sw-v-${k}" class="v" x="${fx(x)}" y="${yTop-28}" text-anchor="middle" style="${ok?'':'fill:#8d8c92'}">${txt}</text>`;
        if(mode==='surflive')h+=`<text id="sw-h-${k}" class="m" x="${fx(x)}" y="${yBot+22}" text-anchor="middle" style="font-size:13px;fill:${hc||'#8d8c92'}">${ht}</text>`})}
    if(mode==='surface'&&step===5)h+=`<text class="m" x="${fx(FAR+58)}" y="${CY+30}">angle 0° · 45° · 90°</text>`}
  svg.innerHTML=`<g class="lab">${h}</g>`;hzLabel()}
function hzLabel(){const e=$('sw-hz');if(e)e.textContent=mode==='surflive'&&CS&&CS.playing.length?'▶ '+sndName(mixKey(CS.playing))+' · speaker':liveNow()?(S.playing?S.playing+' Hz · playing':'listening · all sound'):tone()+' Hz · animation'}
/* live readings: the newest one, if it is fresh */
const lastLive=()=>S.stream[S.stream.length-1];
const liveNow=()=>mode==='surflive'&&S.connected&&S.stream.length>0&&performance.now()-lastLive().t<2000;
/* the number over a receiver: live dB while Arduino 2 streams, otherwise the chosen saved test */
function valText(k,T,d){
  if(liveNow()){const v=liveVal(k);return[v==null?'':(bg&&v>=0?'+':'')+v.toFixed(1)+' dB',true]}
  const v=d&&d[k];if(!v)return['',true];let ok=v.snr>=MIN_SNR;
  if(measure==='red'){const rd=reduction(T,showKey(T),k);if(rd)ok=rd.ok;return[(rd?Math.abs(rd.db).toFixed(1)+' dB '+(rd.db>=0?'quieter':'louder'):'no bare test yet')+(ok?'':' *'),ok]}
  return['+'+v.snr.toFixed(1)+' dB'+(ok?'':' *'),ok]}

/* ---------------------------------------------------------------- caption: the story, or the live controls */
const chips=(list,cur,attr,dis)=>list.map(([k,l])=>`<button data-${attr}="${k}" aria-pressed="${String(k)===String(cur)}" ${dis?'disabled':''}>${l}</button>`).join('');
function text(){if(cap.hidden)return;
  if(mode==='surface'){const s=STEPS[step];
    hudL.innerHTML='<div class="layername">Surface test</div>';hudR.innerHTML='';hudB.innerHTML='';
    cap.innerHTML=`<div class="th"><h2>${s.t}</h2><small>${step+1} / ${STEPS.length}</small></div>
    <p class="lead">${s.lead}${s.tip?tip(s.tip):''}</p>${s.body?`<p>${s.body}</p>`:''}
    <div class="tnav"><button id="s-prev" ${step?'':'disabled'}>← Back</button>
    <div class="tdots">${STEPS.map((x,i)=>`<button data-step="${i}" aria-pressed="${i===step}" aria-label="Step ${i+1}: ${x.t}"><i></i></button>`).join('')}</div>
    <button id="s-next">${step<STEPS.length-1?'Next →':'Live surface test →'}</button></div>`;
    cap.querySelectorAll('[data-step]').forEach(b=>b.onclick=()=>go(+b.dataset.step));
    $('s-prev').onclick=()=>go(step-1);$('s-next').onclick=()=>step<STEPS.length-1?go(step+1):route('surflive');return}
  const live=S.connected,bare=setup.geometry==='bare',T=shown();
  hudL.innerHTML='<div class="layername">Live surface test</div>';hudR.innerHTML='';hudB.innerHTML='';
  const showing=selId==='sound'&&sndTest?'Sound test running: '+setupTxt(sndTest.setup):selId==='live'?'Running now: '+setupTxt(locked||setup):T?'Test #'+T.id+': '+setupTxt(T.setup):'Next test: '+setupTxt(setup);
  cap.innerHTML=`<div class="th"><h2>Arduino 2</h2><small id="sl-status">${esc(S.supported?S.status:'Open the page in Chrome or Edge')}</small></div>
  <p class="lead">${esc(showing)}${tip('Choose the setup, press Start test and watch the corridor. Each finished test is saved in this browser. The rings are an animation; the numbers over the receivers are measured.')}</p>
  <div class="sgrid"><span>Geometry</span><div class="chips">${chips(GEOMS,setup.geometry,'geo')}</div>
  <span>Material</span><div class="chips">${chips(MATS,setup.material,'mat',bare)}</div>
  <span>Spacers</span><div class="chips"><span class="spl">left</span>${chips(SPACERS.map(n=>[n,n]),setup.spL,'spl')}<span class="spl">right</span>${chips(SPACERS.map(n=>[n,n]),setup.spR,'spr')}<span class="spl">= ${gapTxt(setup.gap)}${setup.gap?' · '+realM(setup.gap)+' real':''}</span></div>
  <span>Angle</span><div class="chips">${chips(ANGLES.map(a=>[a,a+'°']),setup.orientation,'ang',bare)}</div>
  <span>Source</span><div class="chips">${chips([['tone','Buzzer tones'],['speaker','Speaker (JBL)']],source,'src',S.running||!!sndTest)}${tip(SCALE_TIP)}</div>
  ${source==='tone'?`<span>Tone</span><div class="chips">${chips(FREQS.map(f=>[f,f+' Hz']),freq,'freq')}</div>`:speakerRows()}</div>
  ${msg?`<p class="msg">${esc(msg)}</p>`:''}
  <div class="tnav"><div class="acts"><button id="sl-con" aria-pressed="${live}">${live?'Disconnect':'Connect Arduino'}</button>${S.running?`<button id="sl-stop">Stop · ${S.rows.slice(S.runStart).filter(r=>r.test===S.test).length/2} / ${FREQS.length} tones done</button>`:sndTest?`<button id="sl-sstop">Stop · ${sndTest.i+1} / ${sndTest.sounds.length} · ${sndTest.phase==='silence'?'silence':esc(sndName(sndTest.sounds[sndTest.i]))}</button>`:source==='tone'?`<button id="sl-run" ${live?'':'disabled'}>Start test · about 1 min</button>`:`<button id="sl-srun" ${live&&(board.length||nAllSounds())?'':'disabled'}>${board.length?'Start sound test · '+esc(sndName(mixKey(board)))+' · 12 s':'Test all '+nAllSounds()+' sounds · one by one · about '+Math.ceil(nAllSounds()*12/60)+' min'}</button>`}</div>
  <button id="sl-data" aria-haspopup="dialog">Results &amp; data (${tests.length}) →</button></div>`;
  const set=(k,v)=>{setup[k]=v;saveSetup();selId='next';text();drawLabels()};
  cap.querySelectorAll('[data-geo]').forEach(b=>b.onclick=()=>set('geometry',b.dataset.geo));
  cap.querySelectorAll('[data-mat]').forEach(b=>b.onclick=()=>set('material',b.dataset.mat));
  cap.querySelectorAll('[data-spl]').forEach(b=>b.onclick=()=>{setup.spL=+b.dataset.spl;set('gap',gapOf(setup.spL,setup.spR))});
  cap.querySelectorAll('[data-spr]').forEach(b=>b.onclick=()=>{setup.spR=+b.dataset.spr;set('gap',gapOf(setup.spL,setup.spR))});
  cap.querySelectorAll('[data-ang]').forEach(b=>b.onclick=()=>set('orientation',+b.dataset.ang));
  cap.querySelectorAll('[data-freq]').forEach(b=>b.onclick=()=>{freq=+b.dataset.freq;AR.listen(freq);refreshUi()});
  cap.querySelectorAll('[data-src]').forEach(b=>b.onclick=()=>{source=b.dataset.src;if(source==='tone'){spkOn=false;applyBoard()}saveSpk();text()});
  cap.querySelectorAll('[data-snd]').forEach(b=>b.onclick=()=>{const id=b.dataset.snd;
    if(board.includes(id))board=board.filter(x=>x!==id);else{board.push(id);spkOn=true}   /* switch a sound on (it plays) or off (it stops); several mix */
    if(!board.length)spkOn=false;applyBoard();
    saveSpk();refreshUi()});
  if($('sp-play'))$('sp-play').onclick=()=>{spkOn=!spkOn;applyBoard();text()};
  if($('sp-vol'))$('sp-vol').oninput=e=>{CS.setVolume(+e.target.value);$('sp-vo').textContent=Math.round(CS.volume*100)+'%';$('sp-scale').setAttribute('aria-pressed',atScale())};
  if($('sp-scale'))$('sp-scale').onclick=()=>{CS.setVolume(scaleVol.v);text()};
  if($('sp-cal'))$('sp-cal').onclick=calibrateVolume;if($('sp-scal'))$('sp-scal').onclick=calibrateSounds;
  if($('sp-add')){const f=$('sp-file');$('sp-add').onclick=()=>f.click();f.onchange=async()=>{for(const file of f.files)await CS.add(file);saveSpk();f.value='';text()}}
  if($('sl-srun'))$('sl-srun').onclick=sndRun;if($('sl-sstop'))$('sl-sstop').onclick=()=>sndStop('Sound test stopped; nothing was saved.');
  $('sl-con').onclick=()=>live?AR.disconnect():AR.connect();
  if($('sl-run'))$('sl-run').onclick=()=>{locked={...setup};selId='live';msg='';AR.start()};if($('sl-stop'))$('sl-stop').onclick=()=>AR.stop();
  $('sl-data').onclick=openRes}
/* soundboard icons (24 × 24 line drawings); your own files get a note */
const SICON={
  birdsgen:'<path d="M3 13c3 0 5-2 6-5 1 3 3 5 7 5l5-3-2 5c-2 4-7 6-12 4l-3 2 1-4c-1-1-2-2-2-4z"/><circle cx="16.5" cy="11" r=".6" fill="currentColor"/>',
  birds:'<path d="M3 13c3 0 5-2 6-5 1 3 3 5 7 5l5-3-2 5c-2 4-7 6-12 4l-3 2 1-4c-1-1-2-2-2-4z"/><path d="M4 4v4M2 6h4"/>',
  train:'<rect x="6" y="3" width="12" height="14" rx="3"/><path d="M6 10h12M9 14h.01M15 14h.01M8 21l2-4M16 21l-2-4"/>',
  talking:'<path d="M3 5h11v8H8l-3 3v-3H3z"/><path d="M14 9h7v7h-2v3l-3-3h-5v-3"/>',
  machinery:'<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1"/>',
  datacenter:'<rect x="4" y="3" width="16" height="6" rx="1"/><rect x="4" y="11" width="16" height="6" rx="1"/><path d="M8 6h.01M8 14h.01M12 20h0M7 21h10"/>',
  leaves:'<path d="M5 19c0-9 6-14 15-15-1 9-6 15-15 15z"/><path d="M5 19l9-9"/>',
  water:'<path d="M2 9c2-2 4-2 6 0s4 2 6 0 4-2 6 0M2 14c2-2 4-2 6 0s4 2 6 0 4-2 6 0M2 19c2-2 4-2 6 0s4 2 6 0 4-2 6 0"/>',
  lake:'<ellipse cx="12" cy="14" rx="9" ry="4"/><ellipse cx="12" cy="14" rx="5" ry="2"/><path d="M12 4v5"/>',
  kids:'<circle cx="8" cy="5" r="2"/><circle cx="17" cy="7" r="1.8"/><path d="M8 7v7M8 9l-3 3M8 9l3 2M8 14l-2 5M8 14l2 5M17 9v5M17 11l-2 2M17 11l2 2M17 14l-1.5 4M17 14l1.5 4"/>',
  traffic:'<path d="M3 15v-3l2-5h14l2 5v3z"/><circle cx="7.5" cy="16.5" r="1.8"/><circle cx="16.5" cy="16.5" r="1.8"/><path d="M5 12h14"/>',
  _note:'<path d="M9 18V5l11-2v13"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>'};
const sicon=id=>`<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${SICON[id]||SICON._note}</svg>`;
/* speaker rows of the caption: which sounds, play / stop, volume, add your own */
function speakerRows(){if(!CS)return'';const all=CS.list();
  const on=id=>board.includes(id);
  const kindTxt=s=>s.kind==='recorded'?'recorded on site':s.kind==='online'?'recording':s.kind==='generated'?'generated':'your file';
  return`<span>Sounds</span><div class="chips sboard">${all.map(s=>`<button class="sicon" data-snd="${s.id}" aria-pressed="${on(s.id)}" aria-label="${esc(s.name)}" data-name="${esc(s.name)} · ${kindTxt(s)}${s.real!=null?' · alone: measurable level · in a mix: real ~'+s.real+' dBA'+(CS.REAL_REF-s.real?' ('+(CS.REAL_REF-s.real)+' dB under the loudest)':' (the loudest)')+(s.calibrated?' · calibrated at the receivers':CS.cal?' · no clean calibration reading, file level':' · not calibrated yet'):' · no real level, levelled only'}${on(s.id)?(spkOn?' · playing':' · paused'):''}"${sndTest?' disabled':''}>${sicon(s.id)}${on(s.id)?`<i class="sdot ${spkOn?'on':'pz'}"></i>`:''}</button>`).join('')}</div>
  <span>Speaker</span><div class="chips"><button id="sp-play" class="spk" ${sndTest||!board.length?'disabled':''}>${spkOn&&board.length?'■ Stop':'▶ Play'}${board.length?' · '+board.length+' sound'+(board.length>1?'s':''):''}</button>
  <label style="display:flex;align-items:center;gap:6px;font-size:11.5px;letter-spacing:.1em;color:#8d8c92;padding:0 6px" title="${CS.system?'Sets the computer\'s output volume'+(CS.system.device?' ('+esc(CS.system.device)+')':'')+', which a Bluetooth speaker follows. The speaker\'s own buttons move this bar too.':'Sets this page\'s volume only. Run python3 serve.py (instead of python -m http.server) to control the computer\'s and the speaker\'s volume.'}">${CS.system?'SYSTEM VOL':'VOL'} <span class="vwrap"><input id="sp-vol" type="range" min="0" max="1" step="0.01" value="${CS.volume}" style="width:96px" ${sndTest||volCal?'disabled':''}><i class="vmark" style="left:calc(${scaleVol.v*100}% + ${(0.5-scaleVol.v)*14}px)" title="Scale level ${Math.round(scaleVol.v*100)}%"></i></span><output id="sp-vo">${Math.round(CS.volume*100)}%${CS.system&&CS.system.muted?' · muted':''}</output>${CS.system&&CS.system.device?`<span style="color:#77767A;letter-spacing:.04em">${esc(CS.system.device)}</span>`:''}</label>
  <button id="sp-scale" aria-pressed="${atScale()}" ${sndTest||volCal?'disabled':''} title="Set the volume to the scale level (${Math.round(scaleVol.v*100)}%, ${scaleVol.time?'calibrated '+new Date(scaleVol.time).toLocaleString([],{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'}):'estimated: press Calibrate with the board connected'}): the loudest real sound (85 dBA) sits just under the top of what the receivers can measure">◎ Scale</button>
  <button id="sp-cal" ${sndTest||volCal||sndCal||S.running||!liveNow()?'disabled':''} title="${liveNow()?'Plays the first 10 s of the train (the loudest sound) at different volumes and keeps the highest one that stays under the receivers\' ceiling (about 1–1.5 min). Sets the scale mark.':'Connect Arduino 2 to calibrate'}">${volCal?'Calibrating… '+Math.round(CS.volume*100)+'%':'1 · Calibrate volume'}</button>
  <button id="sp-scal" ${sndTest||volCal||sndCal||S.running||!liveNow()?'disabled':''} title="${liveNow()?'Plays each sound, measures what the receivers hear, and sets each sound\'s gain so that, as heard, it keeps its real-world difference from the train (about 2 min). Do it after the volume, at the scale level.'+(CS.cal?' Last calibrated '+new Date(CS.cal.time).toLocaleString([],{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'})+' at '+Math.round(CS.cal.volume*100)+'% volume.':' Not calibrated yet: sounds use their file-based levels.'):'Connect Arduino 2 to calibrate'}">${sndCal?'Calibrating… '+esc(sndCalNow):'2 · Calibrate sounds'+(CS.cal?' ✓':'')}</button>
  <button id="sp-add" ${sndTest?'disabled':''}>+ Add sound</button><input id="sp-file" type="file" accept="audio/*" multiple hidden></div>`}

/* calibrate: find the highest volume at which the train (the loudest sound, with the biggest peaks) stays under the
   receivers' ceiling over the same first 10 s a sound test plays. A halving search over whole percent steps, because the
   Mac's volume is not linear (about 6 tries, 1 minute). */
const CEIL=49;
async function calibrateVolume(){if(!CS||volCal||sndTest||S.running||!liveNow())return;volCal=true;const was=spkOn;spkOn=false;applyBoard();CS.stop();text();
  const wait=ms=>new Promise(r=>setTimeout(r,ms));
  async function tryAt(pc){CS.setVolume(pc/100);text();await wait(700);const t0=performance.now();await CS.play('train',{loop:false});await wait(10300);CS.stop('train');
    return Math.max(-99,...S.stream.filter(p=>p.t>t0+300&&p.midRms!=null).flatMap(p=>[allDb(p,'mid'),allDb(p,'far')]))}
  let lo=0,hi=101,found=null;
  try{for(let i=0;i<8&&hi-lo>1&&S.connected;i++){const pc=i===0?100:Math.round((lo+hi)/2);const pk=await tryAt(pc);
      if(pk<CEIL){lo=pc;found={pc,pk}}else hi=pc;await wait(800)}}
  finally{CS.stop('train')}
  volCal=false;
  if(found&&S.connected){scaleVol={v:found.pc/100,time:new Date().toISOString(),headroom:CS.HEADROOM,mode:CS.system?'system':'page',device:CS.system?CS.system.device:'',peak:+found.pk.toFixed(1)};
    try{localStorage.setItem('surface-scale-volume',JSON.stringify(scaleVol))}catch(e){}
    CS.setVolume(scaleVol.v);msg=`Scale level set: ${found.pc}%${CS.system?' system volume'+(CS.system.device?' ('+CS.system.device+')':''):' (page volume)'}. The train peaks at ${found.pk.toFixed(1)} dB, just under the ceiling (~51 dB).`}
  else{CS.setVolume(scaleVol.v);msg=S.connected?'Calibration did not find a level under the ceiling; the scale mark is unchanged. Check the speaker is on and pointing into the box.':'The board disconnected; calibration stopped.'}
  spkOn=was;applyBoard();text()}

/* calibrate sounds: what the receivers hear of each sound, not just how loud its file is. The JBL and the mics favour
   some pitches (a low hum gets through better than a high chirp), so for each sound with a real level: play it (boosted
   until it is clearly above the background), measure the receivers, and work out how much of it gets through
   (dB at the receivers per dB of gain). Then set its gain so that at the receivers it sits exactly its real-world
   difference below the train: train ~85 dBA, leaves ~35 dBA = 50 dB under it, as heard. Digital gain is exact, so a
   level below the background is still set right, even if a test cannot measure it. About 1.5–2 min. */
const powDb=v=>10*Math.log10(v.reduce((a,x)=>a+Math.pow(10,x/10),0)/v.length);
let sndCal=false,sndCalNow='';
async function calibrateSounds(){if(!CS||sndCal||volCal||sndTest||S.running||!liveNow())return;sndCal=true;const was=spkOn;spkOn=false;applyBoard();CS.stop();
  const wait=ms=>new Promise(r=>setTimeout(r,ms)),since=t0=>S.stream.filter(p=>p.t>t0&&p.midRms!=null);
  const level=(ps,m)=>powDb(ps.map(p=>allDb(p,m)).filter(x=>x!=null)),peak=ps=>Math.max(-99,...ps.flatMap(p=>[allDb(p,'mid'),allDb(p,'far')]));
  /* share of readings at the ceiling: a passing car's peak touching it briefly is fine, sitting there is not */
  const clipped=ps=>ps.length?ps.filter(p=>Math.max(allDb(p,'mid'),allDb(p,'far'))>=50).length/ps.length:0;
  const bgNow=async()=>{sndCalNow='background';text();const t0=performance.now()+300;await wait(3000);const ps=since(t0);return{mid:level(ps,'mid'),far:level(ps,'far')}};
  const ids=CS.list().filter(x=>x.real!=null).map(x=>x.id).sort((a,b)=>(a==='train'?-1:0)-(b==='train'?-1:0));
  const out={};let ok=true,B=null;
  try{B=await bgNow();
    for(const id of ids){if(!S.connected){ok=false;break}let boost=0,res=null;const tried=new Set();
      for(let k=0;k<6;k++){tried.add(boost);const g=CS.baseGain(id)+boost;sndCalNow=sndName(id)+(boost?` (${boost>0?'+':''}${boost} dB)`:'');text();
        await CS.play(id,{loop:true,gain:g});await wait(600);const t0=performance.now();await wait(4000);CS.stop(id);const ps=since(t0);
        const L={mid:level(ps,'mid'),far:level(ps,'far')},ex=Math.min(L.mid-B.mid,L.far-B.far),pk=peak(ps),cf=clipped(ps);
        res={g,L,ex,pk,cf};
        const step=d=>[d,d/2].map(x=>boost+x).find(b=>b>=-18&&b<=24&&!tried.has(b));
        if(cf>.05&&step(-6)!=null){boost=step(-6);await wait(400);continue}   /* sitting at the ceiling: quieter (or half a step) */
        if(ex<8&&cf<=.05&&step(6)!=null){boost=step(6);await wait(400);continue}   /* too close to the background: louder (or half a step) */
        break}
      /* the sound's own part of the level (background taken away, as power), averaged over both receivers, per dB of gain */
      const sig=m=>10*Math.log10(Math.max(1e-9,Math.pow(10,res.L[m]/10)-Math.pow(10,B[m]/10)));
      const meas=res.ex>=6&&res.cf<=.05;
      out[id]={measured:meas,through:meas?+((sig('mid')+sig('far'))/2-res.g).toFixed(2):null,tested_gain:+res.g.toFixed(1),above_bg:+res.ex.toFixed(1),peak:+res.pk.toFixed(1),at_ceiling:+res.cf.toFixed(3)};
      await wait(500)}
    const B2=await bgNow();B={mid:(B.mid+B2.mid)/2,far:(B.far+B2.far)/2}}
  catch(e){console.error(e);ok=false}
  finally{CS.stop();sndCal=false;sndCalNow=''}
  const ref=out.train;
  try{if(ok&&ref&&ref.measured){
    /* the train plays at its file-based gain; everything else is set relative to it, as heard */
    const A=ref.through+CS.fileGain('train');
    for(const id of ids){const o=out[id],r=CS.list().find(x=>x.id===id).real;o.real_dba=r;
      if(o.measured){o.gainDb=+(A-(CS.REAL_REF-r)-o.through).toFixed(1);o.predicted_above_bg=+(A-(CS.REAL_REF-r)-(B.mid+B.far)/2).toFixed(1)}}
    CS.setCal({headroom:CS.HEADROOM,time:new Date().toISOString(),volume:CS.volume,anchor:+A.toFixed(2),background:{mid:+B.mid.toFixed(1),far:+B.far.toFixed(1)},sounds:out});
    const n=ids.filter(id=>out[id].measured).length,miss=ids.filter(id=>!out[id].measured).map(id=>sndName(id)),
      under=ids.filter(id=>out[id].measured&&out[id].predicted_above_bg<6).map(id=>sndName(id));
    const soloAbove=A-CS.SOLO_MARGIN-(B.mid+B.far)/2;
    msg=`Sounds calibrated at the receivers: ${n} of ${ids.length}. On its own, each sound now plays about ${soloAbove.toFixed(0)} dB above the background, so every one can be measured.`
      +(miss.length?` ${miss.join(', ')} did not give a clean reading (too quiet, or its loud moments hit the ceiling), so ${miss.length>1?'they use':'it uses'} the file-based level.`:'')
      +(under.length?` In mixes, where the real-world balance is kept, ${under.join(', ')} will sit under the background, as they would next to a train.`:'')}
  else msg=S.connected?'Sound calibration needs the train to be heard clearly; nothing was changed. Calibrate the volume first.':'The board disconnected; sound calibration stopped, nothing was changed.'}
  catch(e){console.error(e);msg='Sound calibration failed at the end ('+e.message+'); nothing was changed.'}
  spkOn=was;applyBoard();text()}
function soundCalInfo(){const c=CS&&CS.cal;return c?{time:c.time,volume:c.volume}:null}

/* ---------------------------------------------------------------- sound test: for each chosen sound, 2 s of silence (background)
   then 10 s of the sound through the speaker; both receivers' live readings are averaged (all sound, dB) */
const avgBuf=b=>{const o={};for(const m of['mid','far']){const v=b.map(p=>allDb(p,m)).filter(x=>x!=null);o[m]=v.length?v.reduce((a,c)=>a+c,0)/v.length:null}return o};
/* with sounds switched on: one test of that mix; with none: every sound in turn, each on its own (silence, then 10 s) */
function sndRun(){if(!CS||sndTest||sndCal||volCal||S.running||!liveNow())return;const all=CS.list().map(s=>s.id),on=all.filter(id=>board.includes(id));
  const keys=on.length?[mixKey(on)]:all,mix=on.length?on:all;if(!keys.length)return;
  const names=Object.fromEntries(keys.map(k=>[k,sndName(k)]));
  sndTest={sounds:keys,mix,oneByOne:!on.length,names,setup:{...setup},display:displayInfo(),volume:CS.volume,rows:[],i:0,phase:null,t0:0,buf:[],noise:null,timer:0,
    start:performance.now(),readings:[],health:healthNow()};selId='sound';msg='';sndPhase('silence')}
function sndPhase(p){const T=sndTest;if(!T)return;T.phase=p;T.t0=performance.now();T.buf=[];
  if(p==='silence'){CS.stop();T.timer=setTimeout(()=>{T.noise=avgBuf(T.buf);sndPhase('play')},2000)}
  else{const id=T.sounds[T.i];curSound=id;id.split('+').forEach(x=>CS.play(x,{loop:true}));
    T.timer=setTimeout(()=>{CS.stop();const lv=avgBuf(T.buf);
      for(const m of['mid','far'])if(lv[m]!=null&&T.noise[m]!=null)T.rows.push({sound:id,round:1,mic:m,level:lv[m],noise:T.noise[m]});
      T.i++;T.i<T.sounds.length?sndPhase('silence'):sndDone()},10000)}
  refreshUi()}
function sndCollect(p){const T=sndTest;if(!T||!T.phase)return;const settle=performance.now()-T.t0<=300;if(!settle)T.buf.push(p);
  T.readings.push(reading(p,T.start,T.phase==='silence'?'background':'sound',T.sounds[T.i],settle,{playing:CS.playing.join('+')}))}
async function sndDone(){const T=sndTest;sndTest=null;applyBoard();
  const sounds=T.mix.map(id=>CS.list().find(s=>s.id===id)||{id,name:id,kind:''});
  try{const id=await dbAdd({time:new Date().toISOString(),started:wallTime(T.start),kind:'sound',board:'Arduino 2 · surface_test.ino + speaker',setup:T.setup,volume:T.volume,
    sounds:T.sounds,names:T.names,oneByOne:T.oneByOne,levelled:{target_db:CS.TARGET,real_ref_dba:CS.REAL_REF},scaleVolume:{level:scaleVol.v,calibrated:scaleVol.time,at_scale:Math.abs(T.volume-scaleVol.v)<.005},volumeControl:CS.system?{mode:'system',device:CS.system.device,muted:CS.system.muted}:{mode:'page'},scale:SCALE,soundCal:soundCalInfo(),balance:T.oneByOne||T.mix.length===1?'solo':'real',mix:sounds.map(s=>({id:s.id,name:s.name,kind:s.kind,credit:s.credit||'',level_db:s.db??null,real_dba:s.real??null,gain_db:(T.oneByOne||T.mix.length===1?CS.soloGain(s.id):CS.mixGain(s.id)),calibrated:!!s.calibrated})),display:T.display,rig:rigInfo('sound'),health:T.health,readings:T.readings,rows:T.rows});selId=id;msg='Saved as sound test #'+id+'.'}
  catch(e){msg='Could not save the sound test in this browser.';console.error(e)}
  await load()}
function sndStop(why){if(!sndTest)return;clearTimeout(sndTest.timer);CS.stop();sndTest=null;applyBoard();selId='next';msg=why;refreshUi()}
const sntip=document.createElement('div');sntip.id='sntip';sntip.setAttribute('role','tooltip');document.body.appendChild(sntip);
function showSn(b){sntip.textContent=b.dataset.name;sntip.classList.add('on');const r=b.getBoundingClientRect(),t=sntip.getBoundingClientRect();
  sntip.style.left=clamp(r.left+r.width/2-t.width/2,8,innerWidth-t.width-8)+'px';sntip.style.top=(r.top-t.height-8)+'px'}
const hideSn=()=>sntip.classList.remove('on');
cap.addEventListener('pointerover',e=>{const b=e.target.closest&&e.target.closest('.sicon');b?showSn(b):hideSn()});cap.addEventListener('pointerleave',hideSn);
cap.addEventListener('focusin',e=>{const b=e.target.closest&&e.target.closest('.sicon');b?showSn(b):hideSn()});cap.addEventListener('focusout',hideSn);
if(CS){let lastPlaying=null,lastSys=null;CS.on(()=>{const k=mixKey(CS.playing);if(k!==lastPlaying){lastPlaying=k;if(!host.hidden&&mode==='surflive'){text();hzLabel()}}
  /* the volume moved elsewhere (the speaker's buttons, the Mac's keys) or the system control came or went: follow it, but not mid-drag */
  const sk=JSON.stringify(CS.system);if(host.hidden||mode!=='surflive')return;
  if(sk!==lastSys){lastSys=sk;text();return}
  const vb=$('sp-vol');if(vb&&document.activeElement!==vb){vb.value=CS.volume;$('sp-vo').textContent=Math.round(CS.volume*100)+'%'+(CS.system&&CS.system.muted?' · muted':'');$('sp-scale').setAttribute('aria-pressed',atScale())}});CS.ready.then(()=>{if(!host.hidden&&mode==='surflive')text()})}

function go(i){const n=clamp(i,0,STEPS.length-1);const changed=n!==step;step=n;if(changed)retarget();text()}
addEventListener('keydown',e=>{if(host.hidden||mode!=='surface'||!box.hidden||e.target.tagName==='INPUT')return;
  if(e.key==='ArrowRight')go(step+1);if(e.key==='ArrowLeft')go(step-1)});

/* ---------------------------------------------------------------- results window: chart, saved tests, export */
const box=document.createElement('div');box.id='sres';box.hidden=true;
box.innerHTML='<div class="gm-back"></div><div class="gm-box" role="dialog" aria-modal="true" aria-labelledby="sr-title"><div class="gm-head"><h2 id="sr-title">Surface test · results &amp; data</h2><button class="gm-x" aria-label="Close">Close ✕</button></div><div id="sr-body"></div></div>';
document.body.appendChild(box);
const srBody=box.querySelector('#sr-body');let opener=null,ctx=null,hits=[];
function openRes(){opener=document.activeElement;box.hidden=false;renderRes();box.querySelector('.gm-x').focus()}
function closeRes(){if(box.hidden)return;box.hidden=true;if(opener&&opener.isConnected)opener.focus()}
box.querySelector('.gm-back').onclick=closeRes;box.querySelector('.gm-x').onclick=closeRes;
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!box.hidden){e.stopPropagation();closeRes()}},true);
box.addEventListener('keydown',e=>{if(e.key!=='Tab')return;const f=[...box.querySelectorAll('button:not([disabled])')];if(!f.length)return;
  const a=f[0],z=f[f.length-1];if(e.shiftKey&&document.activeElement===a){e.preventDefault();z.focus()}else if(!e.shiftKey&&document.activeElement===z){e.preventDefault();a.focus()}});
function renderRes(){if(box.hidden)return;const T=shown();
  srBody.innerHTML=`<div class="gm-grid"><div>
  <h3>${T?(T.live?'Running now':'Test #'+T.id)+' · '+esc(setupTxt(T.setup)):'No test chosen'}</h3>${T&&T.display?`<p style="font-size:12px">Live view during this test: smoothing ${T.display.smoothing.toFixed(2)}${T.display.background?` · background middle ${T.display.background.mid.toFixed(1)} dB, far ${T.display.background.far.toFixed(1)} dB`:' · no background recorded'}. Saved levels are averages of the raw readings.</p>`:''}
  <div class="row"><button data-meas="level" aria-pressed="${measure==='level'}">Above background</button><button data-meas="red" aria-pressed="${measure==='red'}">Reduction vs bare</button></div>
  <canvas id="sr-chart"></canvas>
  <p style="font-size:12px;margin-top:8px">Click a bar to show it in the corridor. Reduction = bare level at the same gap − this level (dB); positive = less sound reaches the receiver. Faded * = less than 6 dB above the background: unreliable.</p>
  </div><div>
  <h3>Saved tests</h3>
  ${tests.length||selId==='live'?`<ul class="sf-list">${selId==='live'?`<li><button data-sel="live" aria-pressed="true">Running now<small>${esc(setupTxt(locked||setup))}</small></button></li>`:''}${[...tests].reverse().map(t=>`<li><label class="pk" title="Include in the report"><input type="checkbox" data-pick="${t.id}" ${pick.has(t.id)?'checked':''} aria-label="Include test ${t.id} in the report"></label><button data-sel="${t.id}" aria-pressed="${selId===t.id}">#${t.id} ${t.kind==='sound'?'♪ ':''}${esc(setupTxt(t.setup))}<small>${new Date(t.time).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})}</small></button><button class="x" data-del="${t.id}" aria-label="Delete test ${t.id}" title="Delete">✕</button></li>`).join('')}</ul>${tests.length?`<div class="sf-pick"><span>${pick.size?pick.size+' ticked for the report':'Tick tests to compare them in the report (none ticked = all)'}</span><button id="sr-pall">All</button><button id="sr-pnone" ${pick.size?'':'disabled'}>None</button></div>`:''}`:'<p>None yet. Each finished test is saved in this browser.</p>'}
  <div class="row"><button id="sr-csv" ${tests.length?'':'disabled'} title="One row per test, tone or sound and receiver: setup, averages, spread, mic checks, reduction vs bare">Export CSV</button><button id="sr-raw" ${tests.some(t=>t.readings&&t.readings.length)?'':'disabled'} title="Every live reading (about 8 a second) of every saved test">Export readings CSV</button><button id="sr-pdf" ${tests.length?'':'disabled'} title="A PDF report of the ticked tests (or all): summary, comparisons, charts and all the metrics">Report PDF · ${pick.size?pick.size+' ticked':'all '+tests.length}</button><button id="sr-next" ${selId==='next'?'disabled':''}>Show next setup</button></div>
  <p style="font-size:12px;margin-top:14px">Firmware: Acoustic_Tests/surface_test/surface_test.ino on Arduino 2, buzzer D7, receivers A6 (middle) and A0 (far), 115200 baud. Chrome or Edge; close the Arduino IDE Serial Monitor first.</p>
  </div></div>`;
  srBody.querySelectorAll('[data-meas]').forEach(b=>b.onclick=()=>{measure=b.dataset.meas;renderRes();drawLabels();renderLive()});
  srBody.querySelectorAll('[data-sel]').forEach(b=>b.onclick=()=>{selId=b.dataset.sel==='live'?'live':+b.dataset.sel;refreshUi()});
  srBody.querySelectorAll('[data-pick]').forEach(c=>c.onchange=()=>{const id=+c.dataset.pick;c.checked?pick.add(id):pick.delete(id);renderRes()});
  if($('sr-pall'))$('sr-pall').onclick=()=>{pick=new Set(tests.map(t=>t.id));renderRes()};if($('sr-pnone'))$('sr-pnone').onclick=()=>{pick.clear();renderRes()};
  srBody.querySelectorAll('[data-del]').forEach(b=>b.onclick=async()=>{const id=+b.dataset.del;if(!confirmDel(id,b))return;await dbDel(id);pick.delete(id);if(selId===id)selId='next';load()});
  $('sr-csv').onclick=exportCsv;$('sr-raw').onclick=exportReadingsCsv;$('sr-pdf').onclick=exportReport;$('sr-next').onclick=()=>{selId='next';refreshUi()};
  const c=$('sr-chart'),r=c.getBoundingClientRect(),d=Math.min(2,devicePixelRatio||1);c.width=Math.round(r.width*d);c.height=Math.round(r.height*d);
  ctx=c.getContext('2d');ctx.setTransform(d,0,0,d,0,0);hits=[];const sum=T?summary(T.rows):{};
  chart(T,sum,0,16,r.width-30,r.height-16,r.width<480);
  c.onclick=e=>{const b=c.getBoundingClientRect(),x=e.clientX-b.left,y=e.clientY-b.top,h=hits.find(h=>x>=h.x0&&x<=h.x1&&y>=h.y0&&y<=h.y1);if(h){if(T&&T.kind==='sound')curSound=h.f;else freq=h.f;refreshUi()}}}
let armed=null;
function confirmDel(id,b){if(armed===id){armed=null;return true}armed=id;b.textContent='Delete?';b.style.color='#ff3b30';setTimeout(()=>{if(armed===id){armed=null;renderRes()}},3000);return false}
const refreshUi=()=>{if(host.hidden)return;text();drawLabels();renderRes();renderLive()};
/* the live graph: both receivers over the last 30 s, straight from the stream; tone-on stretches shaded */
const SPAN=30000;
function renderLive(){if(gcard.hidden)return;const r=gcv.getBoundingClientRect();if(!r.width)return;const d=Math.min(2,devicePixelRatio||1);
  gcv.width=Math.round(r.width*d);gcv.height=Math.round(r.height*d);const c=gcv.getContext('2d');c.setTransform(d,0,0,d,0,0);
  const W=r.width,H=r.height,narrow=W<480,x0=34,x1=W-(narrow?44:64),y0=narrow?62:46,y1=H-22,now=performance.now();
  const title=narrow?'RECEIVERS · LIVE':'WHAT EACH RECEIVER HEARS · LIVE';
  c.font='700 10.5px Syncopate, Space Grotesk, sans-serif';c.fillStyle='#F2F1EC';c.textAlign='left';c.fillText(title,0,12);c.font='12px Space Grotesk, sans-serif';
  [['mid','Middle (A6)'],['far','Far (A0)']].forEach(([m,l],i)=>{const lx=i*100,ly=32;c.fillStyle=COL[m];c.fillRect(lx,ly-9,10,10);c.fillStyle='#bdbcc0';c.fillText(l,lx+15,ly)});
  c.fillStyle='#8d8c92';c.fillText((bg?'dB above background':'dB')+(smooth?' · smoothed '+smooth.toFixed(2):'')+(narrow?'':'   ·   ⚙ to change'),narrow?0:212,narrow?50:32);
  const pts=S.stream.filter(p=>p.t>now-SPAN&&p.midRms!=null);
  if(!S.connected||!pts.length){c.fillStyle='#8d8c92';c.textAlign='center';c.font='13px Space Grotesk, sans-serif';
    c.fillText(!S.connected?'Connect Arduino 2 to see both receivers live':S.stream.length?'This firmware is out of date: flash the latest surface_test.ino':'Waiting for readings… is surface_test.ino on the board?',W/2,(y0+y1)/2);return}
  const SR={mid:series(pts,'mid'),far:series(pts,'far')},vals=[...SR.mid,...SR.far].filter(v=>v!=null);
  let lo=Math.min(...vals),hi=Math.max(...vals);
  const step=10;lo=Math.floor((lo-3)/10)*10;hi=Math.ceil((hi+3)/10)*10;if(hi-lo<30)hi=lo+30;
  const X=t=>x1-(now-t)/SPAN*(x1-x0),Y=v=>y1-(v-lo)/(hi-lo)*(y1-y0);
  /* stretches where something plays: a buzzer tone (amber) or the speaker (one colour per sound or mix), labelled */
  const what=p=>p.on?'t'+p.freq:p.spk?'s'+p.spk:'';
  for(let i=0;i<pts.length;i++){const w=what(pts[i]);if(!w)continue;let j=i;while(j+1<pts.length&&what(pts[j+1])===w)j++;
    const a=Math.max(x0,X(pts[i].t)),b=X(pts[j].t),cl=w[0]==='t'?'#FFD45E':spkCol(pts[i].spk);
    c.globalAlpha=.11;c.fillStyle=cl;c.fillRect(a,y0,Math.max(2,b-a),y1-y0);c.globalAlpha=.5;c.fillRect(a,y0,Math.max(2,b-a),2);c.globalAlpha=1;
    if(b-a>40){c.fillStyle=cl;c.font='700 10px Syncopate, sans-serif';c.textAlign='left';let lab=w[0]==='t'?pts[i].freq+' HZ':sndName(pts[i].spk).toUpperCase();
      while(lab.length>3&&c.measureText(lab).width>b-a-10)lab=lab.slice(0,-2)+'…';c.fillText(lab,a+5,y0+14)}i=j}
  c.strokeStyle='#26262B';c.fillStyle='#77767A';c.font='11px Space Grotesk, sans-serif';c.textAlign='right';c.lineWidth=1;
  for(let v=lo;v<=hi;v+=step){c.beginPath();c.moveTo(x0,Y(v));c.lineTo(x1,Y(v));c.stroke();c.fillText(v,x0-6,Y(v)+4)}
  c.textAlign='center';[30,20,10,0].forEach(s=>c.fillText(s?'−'+s+' s':'now',X(now-s*1000),H-4));
  for(const k of['mid','far']){c.strokeStyle=COL[k];c.lineWidth=1.8;c.lineJoin='round';c.beginPath();
    pts.forEach((p,i)=>{const x=Math.max(x0,X(p.t)),y=Y(SR[k][i]);i?c.lineTo(x,y):c.moveTo(x,y)});c.stroke();
    const p=pts[pts.length-1],v=SR[k][pts.length-1];c.fillStyle=COL[k];c.beginPath();c.arc(X(p.t),Y(v),3.5,0,7);c.fill();
    c.font='700 12px Space Grotesk, sans-serif';c.textAlign='left';c.fillText(v.toFixed(1),X(p.t)+7,Y(v)+(k==='mid'?-4:12))}}
/* stream readings arrive ~10 a second: redraw only the graph and the two numbers, at most once a frame */
let streamQueued=false;
function onStream(){if(streamQueued||host.hidden||mode!=='surflive')return;streamQueued=true;requestAnimationFrame(()=>{streamQueued=false;renderLive();
  updLive()})}
function updLive(){if(!liveNow())return;
  for(const k of['mid','far']){const e=$('sw-v-'+k);if(e){const[txt,ok]=valText(k,shown(),null);e.textContent=txt;e.style.fill=ok?'':'#8d8c92'}
    const h=$('sw-h-'+k),[ht,hc]=health(k);if(h){h.textContent=ht;h.style.fill=hc}}hzLabel()}
/* each mic's resting value should be about 512 (half of 5 V); near 0 or 5 V means a wiring or power fault */
const restState=c=>c==null?'':c<150||c>870?'check wiring':c<400||c>620?'off-centre':'ok';
function health(k){const c=liveNow()?lastLive()[k+'C']:null;if(c==null)return['',''];const s=restState(c);
  return['resting '+Math.round(c)+' · '+s,s==='ok'?'#6CFFAE':s==='off-centre'?'#FFD45E':'#ff5a5a']}
/* the mics' resting values when a test starts, saved with it */
const healthNow=()=>{const p=lastLive(),o={};for(const k of['mid','far']){const c=p?p[k+'C']:null;o[k]={resting:c??null,state:restState(c)}}return o};

/* bars per frequency: middle and far receiver, dB above background or reduction against bare */
function chart(T,sum,x0,y0,w,h,narrow,live){
  ctx.font='700 10.5px Syncopate, Space Grotesk, sans-serif';ctx.fillStyle='#F2F1EC';ctx.textAlign='left';
  ctx.fillText(live&&narrow?(measure==='red'?'REDUCTION VS BARE (dB)':'WHAT EACH RECEIVER HEARS'):(live?'WHAT EACH RECEIVER HEARS · ':'')+(measure==='red'?'REDUCTION VS BARE (dB)':'ABOVE BACKGROUND (dB)'),x0,y0);
  const top=y0+(narrow?40:22),bh=h-(narrow?62:42);if(bh<40)return;
  const ks=keysOf(T),sel=showKey(T);
  let vals=ks.map(f=>['mid','far'].map(m=>{const v=sum[f]&&sum[f][m];if(!v)return null;
    if(measure==='red'){const r=T&&reduction(T,f,m);return r&&{v:r.db,ok:r.ok}}return{v:v.snr,ok:v.snr>=MIN_SNR}}));
  const all=vals.flat().filter(Boolean).map(o=>o.v);
  let lo=measure==='red'?Math.min(-5,...all):0,hi=Math.max(measure==='red'?5:20,...all);hi=Math.ceil((hi+1)/5)*5;lo=Math.floor((lo-(lo<-5?1:0))/5)*5;
  const Yv=v=>top+bh*(hi-v)/(hi-lo);
  ctx.strokeStyle='#26262B';ctx.fillStyle='#77767A';ctx.font='11px Space Grotesk, sans-serif';ctx.textAlign='right';
  for(let v=lo;v<=hi;v+=Math.max(5,Math.round((hi-lo)/4/5)*5)){ctx.beginPath();ctx.moveTo(x0+34,Yv(v));ctx.lineTo(x0+w,Yv(v));ctx.stroke();ctx.fillText(v,x0+28,Yv(v)+4)}
  if(measure==='level'){ctx.setLineDash([4,4]);ctx.strokeStyle='#8d8c92';ctx.beginPath();ctx.moveTo(x0+34,Yv(MIN_SNR));ctx.lineTo(x0+w,Yv(MIN_SNR));ctx.stroke();ctx.setLineDash([]);
    ctx.textAlign='left';ctx.fillText('6 dB',x0+w+4,Yv(MIN_SNR)+4)}
  const gw=(w-40)/ks.length,bw=Math.min(28,gw*.28);
  ks.forEach((f,i)=>{const cx=x0+40+gw*(i+.5);
    if(f===sel){ctx.fillStyle='rgba(255,255,255,.05)';ctx.fillRect(cx-gw/2+3,top,gw-6,bh+26)}
    if(live&&S.playing===f){ctx.strokeStyle='#FFD45E';ctx.lineWidth=1.5;ctx.strokeRect(cx-gw/2+3,top,gw-6,bh+26);ctx.lineWidth=1;ctx.fillStyle='#FFD45E';ctx.textAlign='center';ctx.font='700 10px Syncopate, sans-serif';ctx.fillText('PLAYING',cx,top+12)}
    hits.push({x0:cx-gw/2,x1:cx+gw/2,y0:top,y1:top+bh+26,f});
    vals[i].forEach((o,j)=>{if(!o)return;const m=j?'far':'mid',bx=cx+(j?2:-2-bw),ya=Yv(Math.max(0,o.v)),yb=Yv(Math.min(0,o.v));
      ctx.globalAlpha=o.ok?1:.35;ctx.fillStyle=COL[m];ctx.fillRect(bx,ya,bw,Math.max(1,yb-ya));ctx.globalAlpha=1;
      if(!o.ok){ctx.fillStyle='#8d8c92';ctx.textAlign='center';ctx.fillText('*',bx+bw/2,ya-4)}});
    const nm=keyName(T,f),lab=nm.length>Math.max(6,gw/6.5)?nm.slice(0,Math.max(5,Math.floor(gw/6.5)-1))+'…':nm;
    ctx.fillStyle=f===sel?'#fff':'#8d8c92';ctx.textAlign='center';ctx.font=(f===sel?'700 ':'')+'12px Space Grotesk, sans-serif';ctx.fillText(lab,cx,top+bh+18)});
  ctx.textAlign='left';ctx.font='12px Space Grotesk, sans-serif';const ly=narrow?y0+20:y0;
  [['mid','Middle (A6)'],['far','Far (A0)']].forEach(([m,l],i)=>{const lx=narrow?x0+i*100:x0+w-200+i*100;ctx.fillStyle=COL[m];ctx.fillRect(lx,ly-9,10,10);ctx.fillStyle='#bdbcc0';ctx.fillText(l,lx+15,ly)});
  if(!all.length){ctx.fillStyle='#8d8c92';ctx.textAlign='center';ctx.fillText(measure==='red'?(T?'Run a bare test at the same gap to get reductions':'No test chosen'):live?(S.running?'Listening… the first tone is on its way':'Press Start test: the bars fill in as each tone plays'):'No readings yet',x0+w/2,top+bh/2)}}

/* CSV: quoted when needed, numbers rounded; blank = not recorded (older tests saved less) */
const cell=v=>{if(v==null||v===''||(typeof v==='number'&&!isFinite(v)))return'';if(typeof v==='number')return String(+v.toFixed(3));
  if(typeof v==='boolean')return v?'yes':'no';const s=String(v);return/[",\n]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s};
const csvText=(cols,rows)=>cols.join(',')+'\n'+rows.map(r=>r.map(cell).join(',')).join('\n')+'\n';
function download(txt,base){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([txt],{type:'text/csv'}));
  a.download=base+'-'+new Date().toISOString().slice(0,16).replace(/[:T]/g,'-')+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}
const stats=v=>{if(!v.length)return{};const n=v.length,m=v.reduce((a,c)=>a+c,0)/n,s=[...v].sort((a,b)=>a-b);
  return{n,mean:m,sd:n>1?Math.sqrt(v.reduce((a,c)=>a+(c-m)**2,0)/(n-1)):0,min:s[0],max:s[n-1],median:n%2?s[(n-1)/2]:(s[n/2-1]+s[n/2])/2}};
/* the setup and test columns shared by both files */
const TEST_COLS=['test_id','source','started_utc','saved_utc','saved_local','timezone','board','board_test_no','firmware','speaker','geometry','material',
  'model_scale','spacers_left','spacers_right','gap_mm','gap_cm','real_gap_m','orientation_deg','setup','volume_control','output_device','speaker_volume','scale_volume','at_scale_volume','scale_volume_calibrated','sounds_calibrated_at_receivers','loudness_balance','sounds_in_mix','sound_types','sound_levels_db','sound_real_dba','sound_gains_db','levelled_to_db','loudest_real_dba','sound_credits',
  'mid_resting_at_start','mid_resting_state','far_resting_at_start','far_resting_state','live_smoothing','live_background_mid_db','live_background_far_db','live_background_recorded_at'];
function testCells(t){const s=t.setup,bare=s.geometry==='bare',rig=t.rig||{},h=t.health||{},d=t.display||{},b=d.background,mix=t.mix||[];
  return[t.id,kindOf(t)==='sound'?'speaker':'buzzer',t.started,t.time,t.time?new Date(t.time).toLocaleString():'',rig.timezone,t.board,t.boardTest,rig.firmware,rig.speaker,
    s.geometry,bare?'':name(MATS,s.material),t.scale?'1:'+t.scale.toFixed(1):'',s.spL,s.spR,s.gap,s.gap/10,t.scale?+(s.gap*t.scale/1000).toFixed(2):'',bare?'':s.orientation,setupTxt(s),t.volumeControl?t.volumeControl.mode:'',t.volumeControl&&t.volumeControl.device,t.volume,t.scaleVolume&&t.scaleVolume.level,t.scaleVolume&&t.scaleVolume.at_scale,t.scaleVolume?(t.scaleVolume.calibrated||'estimated'):'',t.soundCal?t.soundCal.time:(kindOf(t)==='sound'?'no (file-based levels)':''),kindOf(t)==='sound'?(t.balance==='solo'?'each sound alone, at a measurable level':'real-world balance (mix)'):'',
    (t.oneByOne?'each on its own: '+mix.map(m=>m.name).join(', '):mix.map(m=>m.name).join(' + '))||(t.sounds?t.sounds.map(k=>sndName(k,t)).join(' + '):''),mix.map(m=>m.kind).join(t.oneByOne?', ':' + '),mix.map(m=>m.level_db??'').join(t.oneByOne?', ':' + '),mix.map(m=>m.real_dba??'').join(t.oneByOne?', ':' + '),mix.map(m=>m.gain_db==null?'':(+m.gain_db).toFixed(1)).join(t.oneByOne?', ':' + '),t.levelled&&t.levelled.target_db,t.levelled&&t.levelled.real_ref_dba,mix.map(m=>m.credit).filter(Boolean).join(' | '),
    h.mid&&h.mid.resting,h.mid&&h.mid.state,h.far&&h.far.resting,h.far&&h.far.state,d.smoothing,b&&b.mid,b&&b.far,b&&b.time]}
/* per tone (or sound) and receiver: the saved averages, plus spread and checks worked out from the readings (used by the CSV and the report) */
function metrics(t){const R=t.readings||[],bare=bareFor(t),bs=bare?summary(bare.rows):null;
  return t.rows.map(r=>{const k=r.sound??r.freq,m=r.mic,use=R.filter(p=>p.key===k&&!p.settle),
      lv=use.filter(p=>p.phase!=='background'),bgr=use.filter(p=>p.phase==='background'),
      db=ps=>ps.map(p=>allDb(p,m)).filter(x=>x!=null),num=(ps,f)=>stats(ps.map(f).filter(x=>x!=null&&isFinite(x))).mean,
      b=bs&&bs[k]&&bs[k][m],rest=num(use,p=>p[m+'C']);
    return{r,k,m,L:stats(db(lv)),B:stats(db(bgr)),rms:num(lv,p=>p[m+'Rms']),bgRms:num(bgr,p=>p[m+'Rms']),
      atF:r.freq?num(lv,p=>p[m]):null,bgAtF:r.freq?num(bgr,p=>p[m]):null,rest,restState:use.length?restState(rest):'',
      bare,bareLevel:b&&b.level,red:reduction(t,k,m)}})}
/* one row per test, tone (or sound) and receiver */
function exportCsv(){if(!tests.length)return;
  const cols=[...TEST_COLS,'freq_hz','sound','round','receiver','receiver_pin','distance_mm','real_distance_m','real_equiv_freq_hz','level_db','background_db','above_background_db','enough_signal',
    'level_readings','level_sd_db','level_min_db','level_median_db','level_max_db','background_readings','background_sd_db','background_min_db','background_max_db',
    'level_rms_counts','background_rms_counts','level_at_freq_db','background_at_freq_db','resting_value_mean','resting_value_state',
    'bare_test_id','bare_level_db','reduction_vs_bare_db','reduction_trusted','sample_rate_hz','window_ms','background_s','play_s','settle_ms','readings_saved','browser'];
  const out=[];
  for(const t of tests){const rig=t.rig||{},tc=testCells(t);
    for(const x of metrics(t)){const{r,m,L,B,red}=x;
      out.push([...tc,r.freq,r.sound?sndName(r.sound,t):'',r.round,m==='mid'?'middle':'far',m==='mid'?'A6':'A0',m==='mid'?MID:FAR,t.scale?+((m==='mid'?MID:FAR)*t.scale/1000).toFixed(2):'',t.scale&&r.freq?Math.round(r.freq/t.scale):'',
        r.level,r.noise,r.level-r.noise,r.level-r.noise>=MIN_SNR,L.n,L.sd,L.min,L.median,L.max,B.n,B.sd,B.min,B.max,
        x.rms,x.bgRms,x.atF,x.bgAtF,x.rest,x.restState,x.bare&&x.bare.id,x.bareLevel,red&&red.db,red&&red.ok,
        rig.sample_hz,rig.window_ms,rig.background_ms&&rig.background_ms/1000,rig.play_ms&&rig.play_ms/1000,rig.settle_ms,(t.readings||[]).length,rig.browser])}}
  download(csvText(cols,out),'surface-tests')}
/* every live reading of every saved test: about 8 a second per test, both receivers side by side */
function exportReadingsCsv(){const ts=tests.filter(t=>t.readings&&t.readings.length);if(!ts.length)return;
  const cols=[...TEST_COLS,'time_utc','t_s','phase','freq_hz','sound','buzzer_on','speaker_playing','in_average',
    'mid_db','far_db','mid_rms_counts','far_rms_counts','mid_at_freq_db','far_at_freq_db','mid_resting','far_resting','mid_resting_state','far_resting_state'];
  const out=[];
  for(const t of ts){const tc=testCells(t),t0=t.started?Date.parse(t.started):null,snd=kindOf(t)==='sound';
    for(const p of t.readings)out.push([...tc,t0!=null?new Date(t0+p.ms).toISOString():'',p.ms/1000,p.phase,snd?'':p.freq,snd?sndName(p.key,t):'',
      p.on,p.playing?p.playing.split('+').map(id=>sndName(id,t)).join(' + '):'',!p.settle,allDb(p,'mid'),allDb(p,'far'),p.midRms,p.farRms,
      snd?'':p.mid,snd?'':p.far,p.midC,p.farC,restState(p.midC),restState(p.farC)])}
  download(csvText(cols,out),'surface-readings')}
/* the PDF report (surface-report.js draws it): plain data for every saved test */
async function exportReport(){const chosen=pick.size?tests.filter(t=>pick.has(t.id)):tests;if(!chosen.length||!window.SURFACE_REPORT)return;const b=$('sr-pdf');if(b){b.disabled=true;b.textContent='Making report…'}
  const data={made:new Date(),scale:SCALE,scaleTip:SCALE_TIP,total:tests.length,picked:pick.size>0,mid:MID,far:FAR,minSnr:MIN_SNR,geoms:GEOMS,
    tests:chosen.map(t=>{const s=t.setup,bare=s.geometry==='bare',mix=t.mix||[];
      return{id:t.id,source:kindOf(t)==='sound'?'speaker':'buzzer',started:t.started,time:t.time,setup:setupTxt(s),geometry:s.geometry,geometryName:name(GEOMS,s.geometry),
        material:bare?'':name(MATS,s.material),spL:s.spL,spR:s.spR,gapCm:s.gap/10,angle:bare?null:s.orientation,board:t.board,boardTest:t.boardTest,volume:t.volume,
        sounds:mix.length?(t.oneByOne?'each on its own: ':'')+mix.map(m=>m.name).join(t.oneByOne?', ':' + '):(t.sounds||[]).map(k=>sndName(k,t)).join(', '),
        credits:mix.map(m=>m.credit).filter(Boolean),levelled:t.levelled?(t.balance==='solo'?`each sound alone at a measurable level (as loud at the receivers as the train, ${CS.SOLO_MARGIN} dB under)${t.soundCal?', calibrated at the receivers '+new Date(t.soundCal.time).toLocaleString():''}: `+mix.map(m=>m.name+', gain '+(m.gain_db>0?'+':'')+(+m.gain_db).toFixed(1)+' dB').join('; '):t.levelled.real_ref_dba?`real-world loudness kept (loudest = ${t.levelled.real_ref_dba} dBA${t.soundCal?', calibrated at the receivers '+new Date(t.soundCal.time).toLocaleString():', from the files only'}): `+mix.map(m=>m.name+(m.real_dba!=null?' ~'+m.real_dba+' dBA':'')+', gain '+(m.gain_db>0?'+':'')+(+m.gain_db).toFixed(1)+' dB').join('; '):`each sound levelled to ${t.levelled.target_db} dB (gains: ${mix.map(m=>m.name+' '+(m.gain_db>0?'+':'')+(+m.gain_db).toFixed(1)+' dB').join(', ')})`):'',scaled:t.scale||null,soundCal:t.soundCal||null,scaleVol:t.scaleVolume||null,volCtl:t.volumeControl||null,display:t.display||null,health:t.health||null,rig:t.rig||null,nReadings:(t.readings||[]).length,
        keys:keysOf(t).filter(k=>t.rows.some(r=>(r.sound??r.freq)===k)).map(k=>({k,label:keyName(t,k)})),
        rows:metrics(t).map(x=>({key:x.k,label:keyName(t,x.k),mic:x.m,level:x.r.level,bg:x.r.noise,above:x.r.level-x.r.noise,ok:x.r.level-x.r.noise>=MIN_SNR,
          n:x.L.n,sd:x.L.sd,min:x.L.min,median:x.L.median,max:x.L.max,bgSd:x.B.sd,rms:x.rms,bgRms:x.bgRms,rest:x.rest,restState:x.restState,
          bareId:x.bare&&x.bare.id,bareLevel:x.bareLevel,red:x.red&&x.red.db,redOk:x.red&&x.red.ok})),
        series:(t.readings||[]).map(p=>({t:p.ms/1000,mid:allDb(p,'mid'),far:allDb(p,'far'),phase:p.phase}))}})};
  try{await window.SURFACE_REPORT.make(data)}catch(e){console.error(e);msg='Could not make the report: '+e.message}
  if(b){b.disabled=false;renderRes()}}

/* save each finished test with the setup chosen when it started */
AR.on(async(st,kind)=>{
  if(kind==='stream'){const lp=lastLive();if(lp&&CS)lp.spk=CS.playing.length?mixKey(CS.playing):'';sndCollect(lp);calibCollect(lastLive());onStream();return}
  if(sndTest&&!S.connected)sndStop('The board disconnected during the sound test; nothing was saved.');
  if(S.running&&!wasRunning){runT0=performance.now();runHealth=healthNow();if(selId!=='live'){selId='live';if(!locked)locked={...setup}}}
  if(wasRunning&&!S.running){const rows=S.rows.slice(S.runStart).filter(r=>r.test===S.test);
    if(S.summary&&S.summary.test===S.test&&rows.length){
      const readings=toneReadings(S.stream.filter(p=>p.t>=runT0),runT0);
      try{const id=await dbAdd({time:new Date().toISOString(),started:wallTime(runT0),board:'Arduino 2 · surface_test.ino',boardTest:S.test,setup:locked||{...setup},
        display:displayInfo(),rig:rigInfo('tone'),scale:SCALE,health:runHealth,readings,rows});selId=id;msg='Saved as test #'+id+'.'}
      catch(e){msg='Could not save the test in this browser: export the CSV from the Arduino output.';console.error(e)}
      await load()}
    else msg=S.connected?'Test stopped before the end; nothing was saved.':'The board disconnected before the test finished; nothing was saved.';
    locked=null}
  wasRunning=S.running;
  if(!host.hidden&&mode==='surflive'){text();drawLabels();renderRes();renderLive()}});

let lastHz=0,lastT=0,lastF=0;
function page(m){return{view,drag:null,
  get step(){return step},
  show(){mode=m;host.hidden=false;cap.hidden=false;gcard.hidden=m!=='surflive';cap.classList.toggle('sl',m==='surflive');document.documentElement.classList.add('pg-surf');if(!renderer)build();fit();
    if(viewKey()!==curKey)retarget();else drawLabels();text();if(m==='surflive'){AR.listen(freq);load()}},
  hide(){host.hidden=true;cap.hidden=true;gcard.hidden=true;document.documentElement.classList.remove('pg-surf');closeRes()},
  trackers(){return[]},
  tick(t){if(!renderer||mode!==m)return;const T=reduceMotion?0:t*.001,u=mat.uniforms;
    const dt=lastT?clamp((t-lastT)/1000,0,.1):0;lastT=t;mixT=Math.min(1,mixT+dt/1.4);u.uMix.value=mixT;u.uT.value=T;
    if(viewKey()!==curKey)retarget();
    const f=tone(),corr=usesSim();
    /* rings from the speaker, or from far off to the left for the façade and material rows */
    const sp=mode==='surface'&&(step===2||step===3)?[-500,300]:[SPK.x+14,SPK.y];
    const tl=clamp(26000/f,16,80),tr=clamp(f/700,.8,5)*.3;if(!lastF){lam=tl;rate=tr}lastF=f;
    lam+=(tl-lam)*.02;rate+=(tr-rate)*.02;u.uLam.value=lam;u.uRate.value=rate;
    u.uPh.value+=reduceMotion?0:dt*rate;u.uPc.value+=(Math.max(3,rate*4)-u.uPc.value)*.02;
    u.uSpk.value.x+=(sp[0]-u.uSpk.value.x)*.06;u.uSpk.value.y+=(-sp[1]-u.uSpk.value.y)*.06;
    /* reflections off the façade line: its average position across the corridor */
    if(corr){const su=drawnSetup();let m=0;for(let x=0;x<=FAR;x+=5)m+=surf(su,x);u.uHw.value+=(m/(FAR/5+1)*MMU-u.uHw.value)*.08}
    mouse.x+=(mouse.tx-mouse.x)*.14;mouse.y+=(mouse.ty-mouse.y)*.14;u.uMouse.value.set(mouse.x,-mouse.y);
    renderer.render(scene,camera);
    if(t-lastHz>400){lastHz=t;hzLabel()}}}}
PAGES.surface=page('surface');
PAGES.surflive=page('surflive');
load();
resize();
})();
