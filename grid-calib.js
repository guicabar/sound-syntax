"use strict";
/* Calibration for the 3 × 3 grid: finds which mic sits in which cube, so the wiring order does not matter.
   1. Quiet: 3 s of the box at rest gives each mic its background (peak-to-peak and RMS).
   2. Tap: cube by cube, top left to bottom right, you tap the cube a few times. Over 2.5 s, the mic whose
      peak-to-peak rises most above its own background is placed there. If two mics hear it about equally, it asks again.
   The result (position of every mic + backgrounds) is saved in this browser by GRIDDATA.setLayout and used from then on.
   Uses only live frames: the simulator cannot be tapped. */
(()=>{
const SER=window.GRIDSERIAL,DATA=window.GRIDDATA;
if(!SER||!DATA){console.error('grid-calib: grid-serial.js or grid-data.js did not load');return}
const N=9,QUIET_MS=3000,LISTEN_MS=2500,SETTLE_MS=1200,TRIGGER=3,MIN_RISE=20,MARGIN=1.3;
const ORDER=[0,1,2].flatMap(y=>[0,1,2].map(x=>({x,y})));   /* reading order: top row left to right, then down */
const listeners=new Set();
const C={phase:'idle',          /* idle · quiet · tap · done */
  pos:0,order:ORDER,place:Array(N).fill(null),heard:Array(N).fill(0),progress:0,msg:'',
  baseAmp:Array(N).fill(0),baseRms:Array(N).fill(0),connected:Array(N).fill(false)};
let quiet=null,listen=null,settleUntil=0;
const emit=()=>listeners.forEach(f=>{try{f(C)}catch(e){console.error(e)}});

function start(){
  if(SER.state.source!=='live'){C.msg='Connect the Arduino first: calibration needs the real mics.';emit();return}
  C.phase='quiet';C.pos=0;C.place=Array(N).fill(null);C.heard=Array(N).fill(0);C.progress=0;C.msg='';
  quiet={until:performance.now()+QUIET_MS,sa:Array(N).fill(0),sr:Array(N).fill(0),n:Array(N).fill(0)};listen=null;emit()}
function cancel(){C.phase='idle';C.msg='';quiet=listen=null;emit()}
const placedAt=p=>C.place.findIndex(q=>q&&q.x===p.x&&q.y===p.y);
const candidates=()=>[...Array(N).keys()].filter(ch=>C.connected[ch]&&!C.place[ch]);
function next(){C.pos++;listen=null;C.progress=0;
  if(C.pos>=ORDER.length||!candidates().length)finish();else emit()}
function skip(){if(C.phase==='tap'){C.msg='';next()}}
function back(){if(C.phase!=='tap'||C.pos===0)return;C.pos--;const ch=placedAt(ORDER[C.pos]);if(ch>=0)C.place[ch]=null;listen=null;C.progress=0;C.msg='';settleUntil=performance.now()+SETTLE_MS;emit()}
function finish(){C.phase='done';const left=[...Array(N).keys()].filter(ch=>C.connected[ch]&&!C.place[ch]);
  C.msg=left.length?`Not placed: ${left.map(c=>'C'+c).join(', ')}. Calibrate again to place them.`:'Every mic is placed.';
  DATA.setLayout({time:new Date().toISOString(),place:C.place.slice(),baseRms:C.baseRms.slice()});emit()}

function frame(fr){
  if(fr.source!=='live'||C.phase==='idle'||C.phase==='done')return;
  const now=performance.now(),amp=Array(N).fill(null),rms=Array(N).fill(null);
  fr.sensors.forEach(s=>{if(s.id>=0&&s.id<N){C.connected[s.id]=!!s.connected&&typeof s.amplitude==='number';if(C.connected[s.id]){amp[s.id]=s.amplitude;rms[s.id]=s.rms}}});
  if(C.phase==='quiet'){
    for(let ch=0;ch<N;ch++)if(amp[ch]!=null){quiet.sa[ch]+=amp[ch];quiet.sr[ch]+=rms[ch];quiet.n[ch]++}
    C.progress=clamp(1-(quiet.until-now)/QUIET_MS,0,1);
    if(now>=quiet.until){for(let ch=0;ch<N;ch++){const n=quiet.n[ch]||1;C.baseAmp[ch]=Math.max(2,quiet.sa[ch]/n);C.baseRms[ch]=quiet.sr[ch]/n}
      if(!candidates().length){C.phase='idle';C.msg='No mic sent readings. Check the firmware and the wiring.';emit();return}
      C.phase='tap';C.pos=0;settleUntil=now+600;C.progress=0}
    emit();return}
  /* tap */
  const cand=candidates();
  C.heard=Array(N).fill(0);cand.forEach(ch=>{if(amp[ch]!=null)C.heard[ch]=amp[ch]/C.baseAmp[ch]});
  if(now<settleUntil){emit();return}
  if(!listen){const best=Math.max(0,...cand.map(ch=>C.heard[ch]));
    if(best>=TRIGGER&&cand.some(ch=>amp[ch]-C.baseAmp[ch]>=MIN_RISE)){listen={until:now+LISTEN_MS,peaks:Array(N).fill(0)};C.msg=''}}
  if(listen){cand.forEach(ch=>{listen.peaks[ch]=Math.max(listen.peaks[ch],C.heard[ch])});C.progress=clamp(1-(listen.until-now)/LISTEN_MS,0,1);
    if(now>=listen.until){const ranked=cand.map(ch=>({ch,p:listen.peaks[ch]})).sort((a,b)=>b.p-a.p),a=ranked[0],b=ranked[1]||{p:1};
      listen=null;C.progress=0;
      if(a&&a.p>=TRIGGER&&a.p>=MARGIN*b.p){C.place[a.ch]={...ORDER[C.pos]};C.msg=`C${a.ch} placed here.`;settleUntil=now+SETTLE_MS;next();return}
      C.msg=!a||a.p<TRIGGER?'That was too quiet. Tap again, a bit harder.':`C${a.ch} and C${b.ch} heard that about equally. Tap again, right on the cube.`;settleUntil=now+800}}
  emit()}

/* ---------------------------------------------------------------- gain matching, one mic at a time
   The board reads only the chosen mic ("SOLO n"), so its number reacts quickly while you turn its screw.
   With the same phone tone at the same distance from every mic, Measure averages 2 s of RMS for that mic.
   Finish turns the measurements into multipliers (the median mic = 1) that GRIDDATA applies to every level. */
const MEASURE_MS=2000;
const G={phase:'idle',ch:0,refs:Array(N).fill(null),now:null,progress:0,measuring:false,msg:''};
let meas=null;
function gainStart(){
  if(SER.state.source!=='live'){G.msg='Connect the Arduino first.';emit();return}
  if(C.phase==='quiet'||C.phase==='tap')cancel();
  G.phase='run';G.refs=Array(N).fill(null);G.msg='';select(0)}
function select(ch){G.ch=ch;G.now=null;meas=null;G.measuring=false;G.progress=0;SER.send('SOLO '+ch);emit()}
function measure(){if(G.phase!=='run')return;meas={until:performance.now()+MEASURE_MS,sum:0,n:0,clip:false};G.measuring=true;G.msg='';emit()}
function gainNext(){for(let k=1;k<=N;k++){const ch=(G.ch+k)%N;if(G.refs[ch]==null){select(ch);return}}select((G.ch+1)%N)}
const median=a=>{const b=a.slice().sort((x,y)=>x-y),m=b.length>>1;return b.length%2?b[m]:(b[m-1]+b[m])/2};
function gainFinish(){const got=G.refs.map((v,ch)=>v==null?null:{ch,v}).filter(Boolean);
  if(got.length<2){G.msg='Measure at least two mics first.';emit();return}
  const med=median(got.map(g=>g.v)),gain=Array(N).fill(1);got.forEach(g=>gain[g.ch]=+(med/g.v).toFixed(3));
  DATA.setGains({time:new Date().toISOString(),gain,refs:G.refs.slice()});
  SER.send('ALL');G.phase='idle';G.msg=`Saved gains for ${got.length} mic${got.length===1?'':'s'}.`;emit()}
function gainCancel(){SER.send('ALL');G.phase='idle';G.msg='';meas=null;emit()}
function gainFrame(fr){
  if(G.phase!=='run'||fr.source!=='live')return;
  const s=fr.sensors.find(x=>x.id===G.ch);if(!s||typeof s.rms!=='number')return;
  G.now={rms:s.rms,amp:s.amplitude,clip:!!s.clipping,solo:fr.solo};
  if(meas){meas.sum+=s.rms;meas.n++;if(s.clipping)meas.clip=true;G.progress=clamp(1-(meas.until-performance.now())/MEASURE_MS,0,1);
    if(performance.now()>=meas.until){const v=meas.sum/Math.max(1,meas.n);G.measuring=false;G.progress=0;
      if(meas.clip)G.msg=`C${G.ch} clipped while measuring: turn its screw down (or the phone quieter) and measure again.`;
      else if(v<5)G.msg=`C${G.ch} hardly heard the tone. Hold the phone closer or louder, or turn its screw up.`;
      else{G.refs[G.ch]=v;G.msg=`C${G.ch} measured: ${v.toFixed(1)} RMS.`;meas=null;emit();setTimeout(gainNext,700);return}
      meas=null}}
  emit()}

SER.on((type,fr)=>{if(type==='frame'){frame(fr);gainFrame(fr)}});
window.GRIDCALIB={state:C,gain:G,gainStart,select,measure,gainNext,gainFinish,gainCancel,ORDER,start,cancel,skip,back,on(f){listeners.add(f);return()=>listeners.delete(f)}};
})();
