"use strict";
/* City sounds for the speaker (a Bluetooth speaker such as the JBL Clip 5: whatever the computer's sound output is).
   Birds (site recording) and Train are real recordings from the site. People talking is a public-domain recording
   (Restaurant ambience, by stephan, pdsounds.org, via Wikimedia Commons). The others are generated stand-ins, synthesised
   here with Web Audio and labelled that way, until real recordings replace them. Your own files can be added; they are kept
   in this browser (IndexedDB 'sound-syntax-sounds').
   window.CITYSOUNDS: list(), play(id,{loop}), stop(id) (no id = all), isPlaying(id), playing (ids), volume, setVolume(v),
   add(file), remove(id), on(fn). Several sounds can play at once. */
(()=>{
const BUILTIN=[
  {id:'birdsgen',name:'Birds',kind:'generated'},
  {id:'birds',name:'Birds (site recording)',kind:'recorded',src:'audio-birds.mp3'},
  {id:'train',name:'Train passing',kind:'recorded',src:'audio-train.mp3'},
  {id:'talking',name:'People talking',kind:'online',src:'audio-talking.ogg',credit:'Restaurant ambience, by stephan (pdsounds.org), public domain, via Wikimedia Commons'},
  {id:'machinery',name:'Industrial machinery',kind:'generated'},
  {id:'datacenter',name:'Data center',kind:'generated'},
  {id:'leaves',name:'Leaves rustling',kind:'generated'},
  {id:'water',name:'Water · calm shore',kind:'generated'},
  {id:'lake',name:'Water · calm lake',kind:'generated'}];
let custom=[];             /* {id, name, kind:'custom', blob} */
const listeners=new Set();
const emit=()=>listeners.forEach(f=>{try{f()}catch(e){console.error(e)}});
let ctx=null,master=null,noise=null,volume=.8;
try{const v=parseFloat(localStorage.getItem('city-sounds-volume'));if(v>=0&&v<=1)volume=v}catch(e){}

function audio(){
  if(!ctx){ctx=new(window.AudioContext||window.webkitAudioContext)();master=ctx.createGain();master.gain.value=volume;master.connect(ctx.destination);
    noise=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate);const d=noise.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1}
  if(ctx.state==='suspended')ctx.resume();return ctx}
const rand=(a,b)=>a+Math.random()*(b-a);
function noiseSrc(){const s=ctx.createBufferSource();s.buffer=noise;s.loop=true;s.loopStart=rand(0,1);s.start();return s}
function filt(type,f,Q=1){const b=ctx.createBiquadFilter();b.type=type;b.frequency.value=f;b.Q.value=Q;return b}
function gain(v){const g=ctx.createGain();g.gain.value=v;return g}
function osc(type,f){const o=ctx.createOscillator();o.type=type;o.frequency.value=f;o.start();return o}
const chain=(...n)=>{for(let i=0;i+1<n.length;i++)n[i].connect(n[i+1]);return n[n.length-1]};

/* generated stand-ins: each builds its graph into `out` and returns timers to clear on stop */
const GEN={
  birdsgen(out){const t=[];   /* chirps and trills from a few birds, over a faint rustle of leaves */
    chain(noiseSrc(),filt('highpass',3000),gain(.02),out);
    const bird=()=>{const base=rand(2400,4800),n=Math.floor(rand(2,7)),gap=rand(.07,.16),trill=Math.random()<.35;let at=ctx.currentTime+.02;
      for(let i=0;i<n;i++){const o=ctx.createOscillator(),g=gain(0),d=trill?.035:rand(.06,.14),f=base*rand(.85,1.15);o.type='sine';
        o.frequency.setValueAtTime(f,at);o.frequency.exponentialRampToValueAtTime(f*(Math.random()<.5?rand(1.2,1.6):rand(.6,.85)),at+d);
        g.gain.setValueAtTime(0,at);g.gain.linearRampToValueAtTime(rand(.08,.18),at+.008);g.gain.exponentialRampToValueAtTime(.001,at+d);
        chain(o,g,out);o.start(at);o.stop(at+d+.02);at+=d+(trill?.012:gap)}};
    for(let b=0;b<3;b++)t.push(setInterval(()=>{if(Math.random()<.55)bird()},rand(650,1400)));
    bird();return t},
  machinery(out){const t=[];   /* a motor hum, grinding, and a rhythmic clank */
    chain(osc('sawtooth',55),filt('lowpass',380),gain(.35),out);chain(osc('square',110),filt('lowpass',600),gain(.06),out);
    const grind=gain(.12),lfo=osc('sine',1.7),depth=gain(.1);chain(noiseSrc(),filt('bandpass',900,2),grind,out);lfo.connect(depth);depth.connect(grind.gain);
    t.push(setInterval(()=>{const now=ctx.currentTime,g=gain(0);chain(noiseSrc(),filt('highpass',1800),g,out);
      g.gain.setValueAtTime(.7,now);g.gain.exponentialRampToValueAtTime(.001,now+.12);setTimeout(()=>g.disconnect(),300)},600));
    return t},
  datacenter(out){   /* fans (broad noise), an electrical hum and a faint high whine */
    chain(noiseSrc(),filt('lowpass',1400),gain(.5),out);chain(noiseSrc(),filt('bandpass',260,1),gain(.35),out);
    chain(osc('sine',120),gain(.06),out);chain(osc('sine',7400),gain(.012),out);return[]},
  leaves(out){const t=[];   /* high hiss in gusts, with small crackles */
    const g=gain(.1);chain(noiseSrc(),filt('highpass',2600),g,out);
    t.push(setInterval(()=>g.gain.setTargetAtTime(rand(.04,.45),ctx.currentTime,.35),700));
    t.push(setInterval(()=>{if(Math.random()<.5)return;const now=ctx.currentTime,c=gain(0);chain(noiseSrc(),filt('bandpass',rand(3000,6000),3),c,out);
      c.gain.setValueAtTime(rand(.2,.6),now);c.gain.exponentialRampToValueAtTime(.001,now+.04);setTimeout(()=>c.disconnect(),150)},60));
    return t},
  lake(out){const t=[];   /* a still lake: a very low murmur and small, soft laps against the edge */
    const bed=gain(.05);chain(noiseSrc(),filt('lowpass',300),bed,out);
    t.push(setInterval(()=>bed.gain.setTargetAtTime(rand(.03,.07),ctx.currentTime,1.2),2500));
    const lap=at=>{const g=gain(0);chain(noiseSrc(),filt('bandpass',rand(450,850),1.2),g,out);
      g.gain.setValueAtTime(0,at);g.gain.linearRampToValueAtTime(rand(.04,.1),at+.04);g.gain.exponentialRampToValueAtTime(.001,at+rand(.3,.6));setTimeout(()=>g.disconnect(),1200)};
    const next=()=>{const now=ctx.currentTime;lap(now);if(Math.random()<.25)lap(now+rand(.15,.3));t.push(setTimeout(next,rand(400,1300)))};
    next();return t},
  water(out){const t=[];   /* a calm lake or sea shore: slow swells that wash up with a soft hiss, and quiet lapping between them */
    const swell=gain(.06),wash=gain(0);
    chain(noiseSrc(),filt('lowpass',420),swell,out);chain(noiseSrc(),filt('bandpass',1700,.6),wash,out);
    const wave=()=>{const now=ctx.currentTime,up=rand(2.2,3.2),down=rand(3,4.5),peak=rand(.32,.5);
      swell.gain.cancelScheduledValues(now);swell.gain.setValueAtTime(swell.gain.value,now);swell.gain.linearRampToValueAtTime(peak,now+up);swell.gain.linearRampToValueAtTime(.06,now+up+down);
      wash.gain.cancelScheduledValues(now);wash.gain.setValueAtTime(0,now);wash.gain.setValueAtTime(0,now+up*.7);wash.gain.linearRampToValueAtTime(peak*.35,now+up+.4);wash.gain.linearRampToValueAtTime(0,now+up+down*.8);
      t.push(setTimeout(wave,(up+down+rand(-.5,1.5))*1000))};
    wave();
    t.push(setInterval(()=>{if(Math.random()<.5)return;const now=ctx.currentTime,g=gain(0);chain(noiseSrc(),filt('lowpass',rand(500,900)),g,out);
      g.gain.setValueAtTime(0,now);g.gain.linearRampToValueAtTime(rand(.05,.12),now+.05);g.gain.exponentialRampToValueAtTime(.001,now+rand(.25,.45));setTimeout(()=>g.disconnect(),700)},900));
    return t}};

function list(){return[...BUILTIN,...custom].map(({id,name,kind,credit})=>({id,name,kind,credit}))}
const find=id=>BUILTIN.find(s=>s.id===id)||custom.find(s=>s.id===id);

/* several sounds can play at once (a mix); each has its own output, faded in and out */
const playing=new Map();   /* id -> {out, timers, el} */
function stopOne(id){const c=playing.get(id);if(!c)return;playing.delete(id);
  c.timers.forEach(x=>{clearInterval(x);clearTimeout(x)});
  if(c.el){c.el.pause();c.el.removeAttribute('src')}
  const g=c.out;try{g.gain.setTargetAtTime(0,ctx.currentTime,.05)}catch(e){}setTimeout(()=>{try{g.disconnect()}catch(e){}},400)}
function stop(id){if(id!=null)stopOne(id);else[...playing.keys()].forEach(stopOne);emit()}
async function play(id,{loop=true}={}){
  const s=find(id);if(!s)return false;if(playing.has(id))return true;audio();
  const out=gain(0);out.connect(master);out.gain.setTargetAtTime(1,ctx.currentTime,.05);const c={out,timers:[],el:null};playing.set(id,c);emit();
  if(s.kind==='generated'){c.timers=GEN[id](out);return true}
  const el=new Audio();el.loop=loop;el.src=s.src||URL.createObjectURL(s.blob);c.el=el;
  ctx.createMediaElementSource(el).connect(out);
  el.onended=()=>{if(playing.get(id)===c)stop(id)};
  try{await el.play();return true}catch(e){console.warn('could not play',e);stop(id);return false}}
function setVolume(v){volume=Math.max(0,Math.min(1,v));if(master)master.gain.setTargetAtTime(volume,ctx.currentTime,.05);API.volume=volume;
  try{localStorage.setItem('city-sounds-volume',volume)}catch(e){}emit()}

/* your own files, kept in this browser */
let dbp=null;
function db(){if(dbp)return dbp;dbp=new Promise((res,rej)=>{const r=indexedDB.open('sound-syntax-sounds',1);
  r.onupgradeneeded=()=>r.result.createObjectStore('files',{keyPath:'id'});r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)});dbp.catch(()=>{dbp=null});return dbp}
const rq=r=>new Promise((res,rej)=>{r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)});
async function load(){try{custom=(await rq((await db()).transaction('files').objectStore('files').getAll())).map(f=>({...f,kind:'custom'}));emit()}catch(e){console.warn(e)}}
async function add(file){const rec={id:'u'+Date.now().toString(36),name:file.name.replace(/\.[^.]+$/,''),blob:file};
  await rq((await db()).transaction('files','readwrite').objectStore('files').put(rec));custom.push({...rec,kind:'custom'});emit();return rec.id}
async function remove(id){stop(id);await rq((await db()).transaction('files','readwrite').objectStore('files').delete(id));custom=custom.filter(s=>s.id!==id);emit()}

const API={list,play,stop,isPlaying:id=>playing.has(id),get playing(){return[...playing.keys()]},volume,setVolume,add,remove,on(f){listeners.add(f);return()=>listeners.delete(f)},ready:load()};
window.CITYSOUNDS=API;
})();
