"use strict";
/* Serial link to the 3 × 3 grid rig: Web Serial in Chrome / Edge, on localhost or https. One board with the
   multiplexer (grid_monitor.ino), or two Unos with the mics straight on A0..A5 (grid_direct.ino), connected one after the other.
   The board prints one JSON line per frame: {"type":"sensor_frame","frame":n,"timestamp":ms,"sensors":[9 × {id,channel,x,y,connected,amplitude,rms,average,min,max,clipping}]}
   Lines are split with a persistent buffer, so a frame that arrives in pieces is joined before parsing; anything that is not a frame is ignored.
   A simulator sends frames in the same format, marked source "sim", so the page works (and says so) without the board.
   Only one program can use a board at a time: close the Arduino IDE Serial Monitor first. */
(()=>{
const BAUD=115200,MAX_LINE=8192;
const listeners=new Set();
const S={supported:'serial' in navigator,source:null,   /* null, 'live' or 'sim' */
  status:'Not connected',frames:0,badLines:0,lastAt:0,boards:0};
/* one entry per open board: two Unos (grid_direct.ino) each send only their own mics, and every frame is passed on
   as it comes. The dashboard keeps each mic's latest value, so the two boards fill in one grid together. */
const boards=new Set();let simTimer=null;

const emit=(type,data)=>listeners.forEach(f=>{try{f(type,data,S)}catch(e){console.error(e)}});
const setStatus=s=>{S.status=s;emit('status')};
const liveStatus=()=>boards.size>1?`Connected · ${boards.size} boards`:'Connected · receiving readings';

function frame(obj,source,b){
  if(!obj||obj.type!=='sensor_frame'||!Array.isArray(obj.sensors))return false;
  S.frames++;S.lastAt=performance.now();
  if(b&&!b.got){b.got=true;setStatus(liveStatus())}
  /* frames from several boards are renumbered into one sequence, so the dropped-frame count stays meaningful */
  emit('frame',b?{...obj,boardFrame:obj.frame,frame:S.frames,source}:{...obj,source});return true}

function line(raw,b){
  const l=raw.trim();if(!l)return;
  if(l[0]!=='{'){S.badLines++;return}   /* boot noise or a half line after connecting */
  try{if(!frame(JSON.parse(l),'live',b))S.badLines++}catch(e){S.badLines++}}

async function readLoop(b){
  const dec=new TextDecoderStream();b.closed=b.port.readable.pipeTo(dec.writable).catch(()=>{});
  b.reader=dec.readable.getReader();
  try{for(;;){const{value,done}=await b.reader.read();if(done)break;
    b.buf+=value;let i;while((i=b.buf.indexOf('\n'))>=0){line(b.buf.slice(0,i),b);b.buf=b.buf.slice(i+1)}
    if(b.buf.length>MAX_LINE){b.buf='';S.badLines++}}}
  catch(e){console.warn('Grid read stopped:',e);if(boards.has(b))setStatus('Connection lost: unplug and connect again')}
  finally{b.reader.releaseLock()}}

/* opens one more board each time: call it again to add a second Uno */
async function connect(){
  if(!S.supported){setStatus('This browser cannot talk to USB: open the page in Chrome or Edge');return}
  let port;
  try{port=await navigator.serial.requestPort();
    if([...boards].some(b=>b.port===port)){setStatus('That board is already connected: choose the other one');return}
    await port.open({baudRate:BAUD})}
  catch(e){setStatus(e.name==='NotFoundError'?(boards.size?liveStatus():'No board chosen'):'Could not open the board: close the Arduino IDE Serial Monitor and try again');return}
  if(!boards.size){stopSim();S.frames=0;S.badLines=0}
  const b={port,reader:null,closed:null,buf:'',got:false};boards.add(b);S.source='live';S.boards=boards.size;
  setStatus(boards.size>1?`Connected · ${boards.size} boards · waiting for the new one…`:'Connected · waiting for the first frame…');
  port.addEventListener('disconnect',()=>{boards.delete(b);S.boards=boards.size;
    if(!boards.size){S.source=null;setStatus('Board unplugged')}else setStatus('One board unplugged · '+liveStatus())});
  readLoop(b)}

async function disconnect(){
  if(S.source==='sim'){stopSim();setStatus('Not connected');return}
  for(const b of [...boards]){boards.delete(b);
    try{if(b.reader)await b.reader.cancel();await b.closed;await b.port.close()}catch(e){console.warn(e)}}
  S.source=null;S.boards=0;setStatus('Not connected')}

/* one command line to every board, e.g. "SOLO 3" or "ALL": a board without that mic just keeps reading all of its own */
async function send(line){if(S.source!=='live'||!boards.size)return false;let ok=false;
  for(const b of boards){if(!b.port.writable)continue;const w=b.port.writable.getWriter();
    try{await w.write(new TextEncoder().encode(line+'\n'));ok=true}catch(e){console.warn(e)}finally{w.releaseLock()}}
  return ok}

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

window.GRIDSERIAL={state:S,connect,disconnect,send,startSim,stopSim,on(f){listeners.add(f);return()=>listeners.delete(f)},_line:l=>line(l,null)};
})();
