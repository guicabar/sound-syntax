"use strict";
/* Live link to the Arduino test rig over Web Serial (Chrome / Edge, on localhost or https).
   Reads what surface_test.ino (Phase 1, buzzer on D7, receivers A6 middle + A0 far) prints in the Serial Monitor:
     "S,2000,1,41.2,37.5,12.3,9.8,511,509"   live, about 10 a second: listening frequency, tone on, middle and far dB at that
                                             frequency, then (newer firmware) middle and far rms of all sound and resting values
     "TEST 3  - ..."                         a test starts
     "Round 1 of 1"                          a round starts
     "   500 Hz  |  mid (A6)    23.4 /  3.1  |  far (A0) ..."   one tone done: average level / background per mic
     "DONE"                                  the test is finished
   and sends "RUN" to start a test, "STOP" to end it, "F2000" to listen at 2000 Hz between tests.
   Listeners get (state, kind): kind 'stream' for a live reading, otherwise undefined.
   Only one program can use the board at a time: close the Arduino IDE's Serial Monitor first. */
(()=>{
const MICS=[['mid','Middle (A6) · 20.5 cm'],['far','Far (A0) · 41.5 cm']];
const MIN_SNR=6;   /* same rule as the sketch: less than this above the background is too quiet to trust */
const listeners=new Set();
const S={supported:'serial' in navigator,connected:false,status:'Not connected',test:0,round:0,rounds:0,running:false,
  playing:null,  /* frequency the buzzer is playing right now, or null */
  last:null,     /* latest tone: {freq, round, mics:{cube:{level,noise}, ...}} */
  rows:[],       /* every tone of every test this session: {test, freq, round, mic, level, noise} */
  runStart:0,    /* index in rows where the current test began */
  summary:null,  /* last finished test: {test, freqs:[...], snr:{freq:{mic:dB}}} */
  stream:[],     /* live readings, last few minutes: {t (ms, performance.now), freq, on, mid, far} */
  listenFreq:null};
let port=null,reader=null,closed=null,buf='';

const emit=kind=>listeners.forEach(f=>{try{f(S,kind)}catch(e){console.error(e)}});
const setStatus=s=>{S.status=s;emit()};

function summarise(test){
  const rows=S.rows.filter(r=>r.test===test),freqs=[...new Set(rows.map(r=>r.freq))],snr={};
  freqs.forEach(f=>{snr[f]={};MICS.forEach(([m])=>{const rs=rows.filter(r=>r.freq===f&&r.mic===m);
    if(rs.length)snr[f][m]=rs.reduce((a,r)=>a+r.level-r.noise,0)/rs.length})});
  return{test,freqs,snr}}

function line(raw){
  const l=raw.replace(/\r/g,'');let m;
  if((m=l.match(/^S,(\d+),([01]),(-?[\d.]+),(-?[\d.]+)(?:,([\d.]+),([\d.]+),([\d.]+),([\d.]+))?/))){
    const r={t:performance.now(),freq:+m[1],on:m[2]==='1',mid:+m[3],far:+m[4]};
    if(m[5]!=null)Object.assign(r,{midRms:+m[5],farRms:+m[6],midC:+m[7],farC:+m[8]});S.stream.push(r);if(S.stream.length>3000)S.stream.splice(0,500);
    S.playing=r.on?r.freq:null;emit('stream');return}
  if(/^READY/.test(l.trim())){S.running=false;S.playing=null;if(S.listenFreq)send('F'+S.listenFreq);setStatus('Connected · listening');return}
  if(l.trim()==='STOPPED'){S.running=false;S.playing=null;setStatus('Test stopped · nothing saved');return}
  if((m=l.match(/^\s*TEST\s+(\d+)/))){S.test=+m[1];S.round=0;S.running=true;S.runStart=S.rows.length;S.last=null;setStatus('Test '+S.test+' running…');return}
  if((m=l.match(/^Round\s+(\d+)\s+of\s+(\d+)/))){S.round=+m[1];S.rounds=+m[2];setStatus('Test '+S.test+' · round '+S.round+' of '+S.rounds);return}
  if((m=l.match(/^\s*(\d+)\s*Hz\s*\|(.*)$/))){
    const freq=+m[1],mics={};
    m[2].split('|').forEach(seg=>{const k=seg.match(/(mid|far|cube|right|left)\s*\(A\d\)\s*(-?[\d.]+)\s*\/\s*(-?[\d.]+)/);
      if(k){mics[k[1]]={level:+k[2],noise:+k[3]};S.rows.push({test:S.test,freq,round:S.round,mic:k[1],level:+k[2],noise:+k[3]})}});
    S.last={freq,round:S.round,mics};emit();return}
  if(l.trim()==='DONE'){S.running=false;S.playing=null;S.summary=summarise(S.test);setStatus('Test '+S.test+' finished · press Start test for another');return}
}

async function readLoop(){
  const dec=new TextDecoderStream();closed=port.readable.pipeTo(dec.writable).catch(()=>{});
  reader=dec.readable.getReader();
  try{for(;;){const{value,done}=await reader.read();if(done)break;
    buf+=value;let i;while((i=buf.indexOf('\n'))>=0){line(buf.slice(0,i));buf=buf.slice(i+1)}
  }}
  catch(e){console.warn('Arduino read stopped:',e)}
  finally{reader.releaseLock()}}

async function connect(){
  if(!S.supported){setStatus('This browser cannot talk to USB: open the page in Chrome or Edge');return}
  try{port=await navigator.serial.requestPort();await port.open({baudRate:115200})}
  catch(e){port=null;setStatus(e.name==='NotFoundError'?'No board chosen':'Could not open the board: close the Arduino IDE Serial Monitor and try again');return}
  S.connected=true;buf='';setStatus('Connected · the board restarts, wait for ready…');
  port.addEventListener('disconnect',()=>{S.connected=false;S.running=false;S.playing=null;port=null;setStatus('Board unplugged')});
  readLoop();
}

async function disconnect(){
  try{if(reader)await reader.cancel();await closed;if(port)await port.close()}catch(e){console.warn(e)}
  port=null;reader=null;S.connected=false;S.running=false;S.playing=null;setStatus('Not connected')}

async function send(text){if(!port||!port.writable)return false;
  const w=port.writable.getWriter();try{await w.write(new TextEncoder().encode(text+'\n'))}finally{w.releaseLock()}return true}
function listen(f){S.listenFreq=f;if(!S.running)send('F'+f)}
function stop(){send('STOP')}
async function start(){
  if(!port||!port.writable){setStatus('Connect the Arduino first');return}
  const w=port.writable.getWriter();try{await w.write(new TextEncoder().encode('RUN\n'))}finally{w.releaseLock()}}

function saveCsv(){
  if(!S.rows.length)return;
  const csv='test,freq_hz,round,mic,level_db,noise_db,above_background_db\n'+
    S.rows.map(r=>[r.test,r.freq,r.round,r.mic,r.level,r.noise,(r.level-r.noise).toFixed(2)].join(',')).join('\n')+'\n';
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv'}));
  a.download='arduino-test-'+new Date().toISOString().slice(0,16).replace(/[:T]/g,'-')+'.csv';a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),1000)}

window.ARDUINO={state:S,MICS,MIN_SNR,connect,disconnect,start,stop,listen,saveCsv,on(f){listeners.add(f);return()=>listeners.delete(f)}};
})();
