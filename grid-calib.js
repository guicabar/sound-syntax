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

SER.on((type,fr)=>{if(type==='frame')frame(fr)});
window.GRIDCALIB={state:C,ORDER,start,cancel,skip,back,on(f){listeners.add(f);return()=>listeners.delete(f)}};
})();
