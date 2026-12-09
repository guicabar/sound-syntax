"use strict";
/* Data processing for the 3 × 3 grid: keeps the latest state of all nine receivers, smooths RMS, subtracts a
   background baseline, holds clipping flags long enough to see, and keeps a history for graphs and CSV export.
   Fed by GRIDSERIAL frames; knows nothing about the page. Values are relative ADC counts, not dB SPL.
   Live and simulated data never mix: switching source clears the history. */
(()=>{
const N=9,HISTORY_MAX=6000,CLIP_HOLD_MS=1000,LKEY='sound-syntax-grid-calibration';
/* where each mic really is, from GRIDCALIB: {time, place:[{x,y}|null] by channel, baseRms:[] by channel} */
let layout=null;try{layout=JSON.parse(localStorage.getItem(LKEY)||'null')}catch(e){layout=null}
/* per-mic gain correction from matching (multiplies the level), by channel */
const GKEY='sound-syntax-grid-gains';
let gains=null;try{gains=JSON.parse(localStorage.getItem(GKEY)||'null')}catch(e){gains=null}
const gainOf=(id,src)=>src==='live'&&gains&&gains.gain?gains.gain[id]||1:1;
const placeOf=(id,x,y)=>layout?(layout.place[id]||{x:null,y:null}):{x,y};
const listeners=new Set();
const blank=id=>({id,channel:'C'+id,...placeOf(id,Math.floor(id/3),id%3),connected:false,raw:null,smooth:null,baseline:layout&&layout.baseRms?layout.baseRms[id]||0:0,level:null,clipUntil:0});
const D={sensors:[...Array(N)].map((_,i)=>blank(i)),
  source:null,         /* source of the latest frame: 'live' or 'sim' */
  smoothing:.6,        /* 0 = raw, closer to 1 = smoother and slower */
  history:[],          /* {t, source, frame, timestamp, values:[{rms, amplitude, average, min, max, clipping, smooth, level} | null] × 9} */
  fps:0,dropped:0,lastFrame:null,
  calib:null};         /* while calibrating: {until, sums:[], counts:[]} */
let arrivals=[];

const emit=()=>listeners.forEach(f=>{try{f(D)}catch(e){console.error(e)}});

function reset(){D.sensors=[...Array(N)].map((_,i)=>blank(i));D.history=[];D.dropped=0;D.lastFrame=null;D.calib=null;arrivals=[];emit()}

function ingest(fr){
  if(fr.source!==D.source){const keep=D.sensors.map(s=>s.baseline),wasLive=D.source==='live';reset();D.source=fr.source;
    /* live keeps its baseline (or the saved calibration's); the simulation never uses the real calibration */
    D.sensors.forEach((s,i)=>s.baseline=fr.source!=='live'?0:wasLive?keep[i]:layout&&layout.baseRms?layout.baseRms[i]||0:0)}
  const now=performance.now();
  if(D.lastFrame!=null&&fr.frame>D.lastFrame+1)D.dropped+=fr.frame-D.lastFrame-1;
  if(D.lastFrame!=null&&fr.frame<D.lastFrame){D.dropped=0}   /* the board restarted */
  D.lastFrame=fr.frame;
  arrivals.push(now);while(arrivals.length&&now-arrivals[0]>3000)arrivals.shift();
  D.fps=arrivals.length>1?(arrivals.length-1)/((now-arrivals[0])/1000):0;
  const a=D.smoothing,values=Array(N).fill(null);
  fr.sensors.forEach(r=>{
    if(!(r.id>=0&&r.id<N))return;const s=D.sensors[r.id];
    Object.assign(s,fr.source==='live'?placeOf(r.id,r.x,r.y):{x:r.x,y:r.y});s.channel=r.channel||s.channel;s.connected=!!r.connected;
    if(!r.connected||typeof r.rms!=='number'){s.raw=null;s.smooth=null;s.level=null;return}
    s.raw={rms:r.rms,amplitude:r.amplitude,average:r.average,min:r.min,max:r.max,clipping:!!r.clipping};
    s.smooth=s.smooth==null?r.rms:a*s.smooth+(1-a)*r.rms;
    s.level=Math.max(0,s.smooth-s.baseline)*gainOf(r.id,fr.source);
    if(r.clipping)s.clipUntil=now+CLIP_HOLD_MS;
    if(D.calib){D.calib.sums[r.id]+=r.rms;D.calib.counts[r.id]++}
    values[r.id]={...s.raw,smooth:+s.smooth.toFixed(2),level:+s.level.toFixed(2)}});
  if(D.calib&&now>=D.calib.until)finishCalibration();
  D.history.push({t:Date.now(),source:fr.source,frame:fr.frame,timestamp:fr.timestamp,values});
  if(D.history.length>HISTORY_MAX)D.history.splice(0,D.history.length-HISTORY_MAX);
  emit()}

/* baseline: the average raw RMS of each mic over a quiet stretch, subtracted from then on */
function calibrate(seconds=3){D.calib={until:performance.now()+seconds*1000,sums:Array(N).fill(0),counts:Array(N).fill(0)};emit()}
function finishCalibration(){const c=D.calib;D.calib=null;
  D.sensors.forEach((s,i)=>{if(c.counts[i])s.baseline=c.sums[i]/c.counts[i]})}
function setLayout(l){layout=l;try{localStorage.setItem(LKEY,JSON.stringify(l))}catch(e){}
  D.layout=layout;D.sensors.forEach((s,i)=>{Object.assign(s,placeOf(i,s.x,s.y));s.baseline=l.baseRms?l.baseRms[i]||0:s.baseline});emit()}
function clearLayout(){layout=null;try{localStorage.removeItem(LKEY)}catch(e){}D.layout=null;D.sensors.forEach((s,i)=>Object.assign(s,{x:Math.floor(i/3),y:i%3}));emit()}
function setGains(g){gains=g;try{localStorage.setItem(GKEY,JSON.stringify(g))}catch(e){}D.gains=gains;emit()}
function clearGains(){gains=null;try{localStorage.removeItem(GKEY)}catch(e){}D.gains=null;emit()}
function clearBaseline(){D.sensors.forEach(s=>s.baseline=0);emit()}
function setSmoothing(v){D.smoothing=Math.max(0,Math.min(.95,+v||0));emit()}
const clipping=s=>performance.now()<s.clipUntil;

function exportCsv(){
  if(!D.history.length)return 0;
  const head='time,source,frame,arduino_ms,channel,x,y,rms,amplitude,average,min,max,clipping,rms_smoothed,baseline,level';
  const rows=[];
  D.history.forEach(h=>h.values.forEach((v,i)=>{if(!v)return;const s=D.sensors[i];
    rows.push([new Date(h.t).toISOString(),h.source,h.frame,h.timestamp,s.channel,s.x,s.y,v.rms,v.amplitude,v.average,v.min,v.max,v.clipping,v.smooth,s.baseline.toFixed(2),v.level].join(','))}));
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([head+'\n'+rows.join('\n')+'\n'],{type:'text/csv'}));
  a.download='grid-'+D.source+'-'+new Date().toISOString().slice(0,16).replace(/[:T]/g,'-')+'.csv';a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),1000);return rows.length}

if(window.GRIDSERIAL)GRIDSERIAL.on((type,fr)=>{if(type==='frame')ingest(fr)});
D.layout=layout;D.gains=gains;
window.GRIDDATA={state:D,ingest,calibrate,clearBaseline,setLayout,clearLayout,setGains,clearGains,setSmoothing,clipping,clearHistory(){D.history=[];emit()},exportCsv,on(f){listeners.add(f);return()=>listeners.delete(f)}};
})();
