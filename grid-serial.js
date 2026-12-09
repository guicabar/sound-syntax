"use strict";
/* Serial link to the 3 × 3 grid rig (grid_monitor.ino): Web Serial in Chrome / Edge, on localhost or https.
   The board prints one JSON line per frame: {"type":"sensor_frame","frame":n,"timestamp":ms,"sensors":[9 × {id,channel,x,y,connected,amplitude,rms,average,min,max,clipping}]}
   Lines are split with a persistent buffer, so a frame that arrives in pieces is joined before parsing; anything that is not a frame is ignored.
   A simulator sends frames in the same format, marked source "sim", so the page works (and says so) without the board.
   Only one program can use the board at a time: close the Arduino IDE Serial Monitor first. */
(()=>{
const BAUD=115200,MAX_LINE=8192;
const listeners=new Set();
const S={supported:'serial' in navigator,source:null,   /* null, 'live' or 'sim' */
  status:'Not connected',frames:0,badLines:0,lastAt:0};
let port=null,reader=null,closed=null,buf='',simTimer=null;

const emit=(type,data)=>listeners.forEach(f=>{try{f(type,data,S)}catch(e){console.error(e)}});
const setStatus=s=>{S.status=s;emit('status')};

function frame(obj,source){
  if(!obj||obj.type!=='sensor_frame'||!Array.isArray(obj.sensors))return false;
  S.frames++;S.lastAt=performance.now();if(source==='live'&&S.frames===1)setStatus('Connected · receiving readings');emit('frame',{...obj,source});return true}

function line(raw){
  const l=raw.trim();if(!l)return;
  if(l[0]!=='{'){S.badLines++;return}   /* boot noise or a half line after connecting */
  try{if(!frame(JSON.parse(l),'live'))S.badLines++}catch(e){S.badLines++}}

async function readLoop(){
  const dec=new TextDecoderStream();closed=port.readable.pipeTo(dec.writable).catch(()=>{});
  reader=dec.readable.getReader();
  try{for(;;){const{value,done}=await reader.read();if(done)break;
    buf+=value;let i;while((i=buf.indexOf('\n'))>=0){line(buf.slice(0,i));buf=buf.slice(i+1)}
    if(buf.length>MAX_LINE){buf='';S.badLines++}}}
  catch(e){console.warn('Grid read stopped:',e);if(S.source==='live')setStatus('Connection lost: unplug and connect again')}
  finally{reader.releaseLock()}}

async function connect(){
  if(!S.supported){setStatus('This browser cannot talk to USB: open the page in Chrome or Edge');return}
  stopSim();
  try{port=await navigator.serial.requestPort();await port.open({baudRate:BAUD})}
  catch(e){port=null;setStatus(e.name==='NotFoundError'?'No board chosen':'Could not open the board: close the Arduino IDE Serial Monitor and try again');return}
  S.source='live';S.frames=0;S.badLines=0;buf='';setStatus('Connected · waiting for the first frame…');
  port.addEventListener('disconnect',()=>{port=null;S.source=null;setStatus('Board unplugged')});
  readLoop()}

async function disconnect(){
  if(S.source==='sim'){stopSim();setStatus('Not connected');return}
  try{if(reader)await reader.cancel();await closed;if(port)await port.close()}catch(e){console.warn(e)}
  port=null;reader=null;S.source=null;setStatus('Not connected')}

/* one command line to the board, e.g. "SOLO 3" or "ALL" (grid_monitor.ino) */
async function send(line){if(S.source!=='live'||!port||!port.writable)return false;
  const w=port.writable.getWriter();try{await w.write(new TextEncoder().encode(line+'\n'));return true}catch(e){console.warn(e);return false}finally{w.releaseLock()}}

/* ---------------------------------------------------------------- simulator: same JSON as the board */
const SIM_CONNECTED=[true,true,true,true,false,false,false,false,false];
let simFrame=0;
function simTick(){
  const t=performance.now()/1000,sx=1+Math.sin(t*.4),sy=1+Math.cos(t*.29);   /* a source drifting across the grid */
  const sensors=SIM_CONNECTED.map((on,id)=>{const x=Math.floor(id/3),y=id%3,base={id,channel:'C'+id,x,y,connected:on};
    if(!on)return{...base,amplitude:null,rms:null,average:null,min:null,max:null,clipping:null};
    const d=Math.hypot(x-sx,y-sy),rms=4+70/(1+d*d)+Math.random()*3,amp=Math.round(rms*2.9),avg=511+Math.random()*2;
    const mn=Math.max(0,Math.round(avg-amp/2)),mx=Math.min(1023,Math.round(avg+amp/2));
    return{...base,amplitude:mx-mn,rms:+rms.toFixed(2),average:+avg.toFixed(2),min:mn,max:mx,clipping:mn<=2||mx>=1021}});
  frame({type:'sensor_frame',frame:simFrame++,timestamp:Math.round(t*1000),sensors},'sim')}
function startSim(){if(S.source==='live')return;stopSim();S.source='sim';S.frames=0;simFrame=0;setStatus('Simulation · not real readings');simTimer=setInterval(simTick,120)}
function stopSim(){if(simTimer)clearInterval(simTimer);simTimer=null;if(S.source==='sim')S.source=null}

window.GRIDSERIAL={state:S,connect,disconnect,send,startSim,stopSim,on(f){listeners.add(f);return()=>listeners.delete(f)},_line:line};
})();
