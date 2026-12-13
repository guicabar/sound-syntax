"use strict";
/* City sounds for the speaker (a Bluetooth speaker such as the JBL Clip 5: whatever the computer's sound output is).
   Birds (site recording) and Train are real recordings from the site. The 'online' ones are free-licence recordings from
   Wikimedia Commons, credited in AUDIO-CREDITS.md and in each sound's tooltip. The rest are generated stand-ins,
   synthesised here with Web Audio and labelled that way, until real recordings replace them. Your own files can be added; they are kept
   in this browser (IndexedDB 'sound-syntax-sounds').
   window.CITYSOUNDS: list(), play(id,{loop}), stop(id) (no id = all), isPlaying(id), playing (ids), volume, setVolume(v),
   add(file), remove(id), on(fn), measure(id), gainDb(id). Several sounds can play at once, each levelled to about the same loudness. */
(()=>{
/* db: each sound's measured level (rms, dB re full scale), measured 2026-12-10 with CITYSOUNDS.measure().
   real: its typical level in the real city (dBA, textbook values, at a typical distance): train ~25 m, machinery nearby,
   traffic at the kerb, a busy café, a data center's outdoor plant. Used to keep the real differences between sounds. */
const BUILTIN=[
  {id:'birdsgen',real:50,db:-33.3,name:'Birds',kind:'generated'},
  {id:'birds',real:50,db:-25.1,name:'Birds (site recording)',kind:'recorded',src:'audio-birds.mp3'},
  {id:'train',real:85,db:-17.4,name:'Train passing',kind:'recorded',src:'audio-train.mp3'},
  {id:'talking',real:65,db:-21.5,name:'People talking',kind:'online',src:'audio-talking.ogg',credit:'Restaurant ambience, by stephan (pdsounds.org), public domain, via Wikimedia Commons'},
  {id:'machinery',real:85,db:-15.6,name:'Industrial machinery',kind:'generated'},
  {id:'datacenter',real:60,db:-19,name:'Data center',kind:'generated'},
  {id:'leaves',real:35,db:-27.9,name:'Leaves rustling',kind:'online',src:'audio-leaves.ogg',credit:'Rustling leaves, by Gravity Sound, CC BY 4.0, via Wikimedia Commons (converted to Ogg)'},
  {id:'water',real:60,db:-27.6,name:'Water · calm shore',kind:'online',src:'audio-shore.ogg',credit:'Oceanwavescrushing, by Luftrum, CC BY 3.0, via Wikimedia Commons'},
  {id:'lake',real:45,db:-26.6,name:'Water · calm lake',kind:'online',src:'audio-lake.ogg',credit:'Waves (Lake Ontario), by Dsw4, public domain, via Wikimedia Commons (re-encoded)'},
  {id:'kids',real:70,db:-20.3,name:'Kids playing in a park',kind:'online',src:'audio-kids.ogg',credit:'Ambient sound children playing in a park, by Panjamo, CC BY-SA 4.0, via Wikimedia Commons'},
  {id:'traffic',real:75,db:-19.8,name:'City traffic',kind:'online',src:'audio-traffic.ogg',credit:'Ambient sound street traffic Berlin, by Panjamo, CC BY-SA 4.0, via Wikimedia Commons'}];
let custom=[];             /* {id, name, kind:'custom', blob} */
const listeners=new Set();
const emit=()=>listeners.forEach(f=>{try{f()}catch(e){console.error(e)}});
let ctx=null,master=null,noise=null,volume=.8;
try{const v=parseFloat(localStorage.getItem('city-sounds-volume'));if(v>=0&&v<=1)volume=v}catch(e){}

function audio(){
  if(!ctx){ctx=new(window.AudioContext||window.webkitAudioContext)();master=ctx.createGain();master.gain.value=masterLevel();
    /* safety limiter: anything still reaching full scale is held just under it instead of clipping */
    const lim=ctx.createDynamicsCompressor();lim.threshold.value=-3;lim.knee.value=0;lim.ratio.value=20;lim.attack.value=.002;lim.release.value=.1;
    master.connect(lim);lim.connect(ctx.destination);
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
    chain(osc('sine',120),gain(.06),out);chain(osc('sine',7400),gain(.012),out);return[]}

};

function list(){return[...BUILTIN,...custom].map(({id,name,kind,credit})=>({id,name,kind,credit,db:levelOf(id),real:realOf(id),gainDb:gainDb(id),calibrated:!!(cal&&cal.sounds[id]&&cal.sounds[id].gainDb!=null)}))}

/* real-scale loudness: each sound is first levelled (below), then set REAL_REF - real dB below the loudest, so the
   real-world differences are kept (leaves 50 dB under a train). Your own files have no real level and are only levelled.
   levelling: every sound is brought to about the same loudness first. Each one's level is its rms over the whole recording
   (or 8 s of a generated one) in dB relative to full scale; its gain brings that to TARGET (at most +GAIN_MAX dB, so quiet
   ones are not pushed into hiss). The built-in levels were measured with measure() and are fixed below; your own files
   are measured when added. */
const TARGET=-24,GAIN_MAX=15,REAL_REF=85;
const levelOf=id=>{const s=find(id);return s?s.db??null:null};
const realOf=id=>{const s=find(id);return s?s.real??null:null};
/* the file-based gain: levelled, then the real-world difference */
const baseGain=id=>{const d=levelOf(id);return d==null?0:Math.min(GAIN_MAX,TARGET-d)};
const fileGain=id=>{const r=realOf(id);return baseGain(id)+(r==null?0:r-REAL_REF)};
/* calibrated at the receivers (Calibrate sounds, on the Live surface test page): each sound's gain set so that what the
   receivers hear keeps the real-world differences; replaces the file-based gain. Kept in this browser. */
let cal=null;
try{const o=JSON.parse(localStorage.getItem('city-sounds-cal')||'null');if(o&&o.sounds&&o.headroom===20)cal=o}catch(e){}   /* older calibrations (no headroom) no longer hold */
const gainDb=id=>cal&&cal.sounds[id]&&cal.sounds[id].gainDb!=null?cal.sounds[id].gainDb:fileGain(id);
/* one sound on its own plays at a measurable level: as loud at the receivers as the train, less SOLO_MARGIN for its peaks
   (needs Calibrate sounds; before that, its levelled file level). Two or more together keep the real-world balance. */
const SOLO_MARGIN=3;
/* the train's level at the receivers (dB per 0 dB gain + its gain); calibrations saved before it was stored work it out */
const anchor=()=>!cal?null:cal.anchor!=null?cal.anchor:cal.sounds.train&&cal.sounds.train.through!=null?cal.sounds.train.through+fileGain('train'):null;
const soloGain=id=>{const c=cal&&cal.sounds[id],A=anchor();return c&&c.through!=null&&A!=null?+(A-SOLO_MARGIN-c.through).toFixed(1):+baseGain(id).toFixed(1)};
const mixGain=id=>gainDb(id);
const usedGain=(id,n)=>n>1?mixGain(id):soloGain(id);
/* after a sound starts or stops: solo level when one plays, real balance when several do */
function balance(){if(!ctx)return;const n=playing.size;for(const[id,c]of playing)if(c.fixed==null)c.out.gain.setTargetAtTime(Math.pow(10,usedGain(id,n)/20),ctx.currentTime,.08)}
function setCal(o){cal=o&&o.sounds?o:null;try{cal?localStorage.setItem('city-sounds-cal',JSON.stringify(cal)):localStorage.removeItem('city-sounds-cal')}catch(e){}
  for(const[id,c]of playing)if(c.fixed!=null)c.out.gain.setTargetAtTime(Math.pow(10,c.fixed/20),ctx.currentTime,.05);balance();emit()}
const toDb=v=>20*Math.log10(Math.max(v,1e-9));
function rmsOf(buf){let sum=0,n=0;for(let c=0;c<buf.numberOfChannels;c++){const d=buf.getChannelData(c);for(let i=0;i<d.length;i++)sum+=d[i]*d[i];n+=d.length}return Math.sqrt(sum/n)}
async function measureFile(s){const ab=await(s.blob?s.blob.arrayBuffer():fetch(s.src).then(r=>r.arrayBuffer()));
  return toDb(rmsOf(await new OfflineAudioContext(1,1,44100).decodeAudioData(ab)))}
/* a generated sound: play it silently into an analyser for a few seconds */
async function measureGen(id,secs=8){audio();const out=gain(1),an=ctx.createAnalyser(),mute=gain(0);an.fftSize=2048;chain(out,an,mute,ctx.destination);
  const timers=GEN[id](out),d=new Float32Array(an.fftSize);let sum=0,n=0;
  await new Promise(res=>{const iv=setInterval(()=>{an.getFloatTimeDomainData(d);for(const x of d){sum+=x*x;n++}},40);setTimeout(()=>{clearInterval(iv);res()},secs*1000)});
  timers.forEach(x=>{clearInterval(x);clearTimeout(x)});out.disconnect();return toDb(Math.sqrt(sum/n))}
const measure=id=>{const s=find(id);if(!s)return Promise.resolve(null);return s.kind==='generated'?measureGen(id):measureFile(s)};
const find=id=>BUILTIN.find(s=>s.id===id)||custom.find(s=>s.id===id);

/* several sounds can play at once (a mix); each has its own output, faded in and out */
const playing=new Map();   /* id -> {out, timers, el} */
function stopOne(id){const c=playing.get(id);if(!c)return;playing.delete(id);
  c.timers.forEach(x=>{clearInterval(x);clearTimeout(x)});
  if(c.el){c.el.pause();c.el.removeAttribute('src')}
  const g=c.out;try{g.gain.setTargetAtTime(0,ctx.currentTime,.05)}catch(e){}setTimeout(()=>{try{g.disconnect()}catch(e){}},400)}
function stop(id){if(id!=null)stopOne(id);else[...playing.keys()].forEach(stopOne);balance();emit()}
async function play(id,{loop=true,gain:fixed=null}={}){
  const s=find(id);if(!s)return false;if(playing.has(id))return true;audio();
  const out=gain(0);out.connect(master);const c={out,timers:[],el:null,fixed};playing.set(id,c);if(fixed!=null)out.gain.setTargetAtTime(Math.pow(10,fixed/20),ctx.currentTime,.05);balance();emit();
  if(s.kind==='generated'){c.timers=GEN[id](out);return true}
  const el=new Audio();el.loop=loop;el.src=s.src||URL.createObjectURL(s.blob);c.el=el;
  ctx.createMediaElementSource(el).connect(out);
  el.onended=()=>{if(playing.get(id)===c)stop(id)};
  try{await el.play();return true}catch(e){console.warn('could not play',e);stop(id);return false}}
/* volume: with serve.py running, the computer's output volume (on a Mac with the JBL as output, macOS keeps the speaker's
   own volume in step), and this page plays at full level; otherwise this page's own level (the speaker's stays as it is).
   The system volume is checked every 2 s, so the speaker's buttons show up here too. */
let system=null,sysSent=0,sysTimer=0;
const sysUrl='/api/volume';
async function sysGet(){try{const r=await fetch(sysUrl,{cache:'no-store'});if(!r.ok)throw 0;const o=await r.json();if(o.volume==null)throw 0;return o}catch(e){return null}}
function sysPush(){clearTimeout(sysTimer);sysTimer=setTimeout(async()=>{sysSent=performance.now();
  try{const r=await fetch(sysUrl,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({volume:Math.round(volume*100)})});
    if(r.ok){const o=await r.json();system={device:o.device,muted:o.muted};emit()}}catch(e){}},60)}
async function sysWatch(){const o=await sysGet();if(!o){if(system){system=null;applyMaster();emit()}return}
  const first=!system;system={device:o.device,muted:o.muted};if(first)applyMaster();
  if(performance.now()-sysSent>1500&&Math.abs(o.volume/100-volume)>.004){volume=o.volume/100;API.volume=volume;emit()}else if(first)emit()}
/* headroom: with the system volume in control, the page plays 20 dB under full scale and the Mac's volume (set by
   Calibrate volume) makes up for it, so quiet sounds boosted to a measurable level (leaves +19 dB) never clip in the
   computer. Measured 2026-12-10: at 0 dB headroom six recordings peaked 5-17 dB over full scale. */
const HEADROOM=20;
const masterLevel=()=>system?Math.pow(10,-HEADROOM/20):volume;
function applyMaster(){if(master)master.gain.setTargetAtTime(masterLevel(),ctx.currentTime,.05)}
function setVolume(v){volume=Math.max(0,Math.min(1,v));API.volume=volume;
  if(system)sysPush();else{applyMaster();try{localStorage.setItem('city-sounds-volume',volume)}catch(e){}}emit()}

/* your own files, kept in this browser */
let dbp=null;
function db(){if(dbp)return dbp;dbp=new Promise((res,rej)=>{const r=indexedDB.open('sound-syntax-sounds',1);
  r.onupgradeneeded=()=>r.result.createObjectStore('files',{keyPath:'id'});r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)});dbp.catch(()=>{dbp=null});return dbp}
const rq=r=>new Promise((res,rej)=>{r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)});
async function load(){try{custom=(await rq((await db()).transaction('files').objectStore('files').getAll())).map(f=>({...f,kind:'custom'}));emit()}catch(e){console.warn(e)}
  for(const c of custom)if(c.db==null)try{c.db=await measureFile(c);const{kind,...rec}=c;await rq((await db()).transaction('files','readwrite').objectStore('files').put(rec));emit()}catch(e){console.warn(e)}}
async function add(file){const rec={id:'u'+Date.now().toString(36),name:file.name.replace(/\.[^.]+$/,''),blob:file};
  try{rec.db=await measureFile(rec)}catch(e){console.warn('could not measure',e)}
  await rq((await db()).transaction('files','readwrite').objectStore('files').put(rec));custom.push({...rec,kind:'custom'});emit();return rec.id}
async function remove(id){stop(id);await rq((await db()).transaction('files','readwrite').objectStore('files').delete(id));custom=custom.filter(s=>s.id!==id);emit()}

/* for other modules that route a sound somewhere else (the Voronoi builder's cluster sound): the shared audio context, a
   generated sound started into any node (returns a stop function), and a recorded sound's file */
function generate(id,out){audio();if(!GEN[id])return null;const timers=GEN[id](out)||[];return()=>{timers.forEach(x=>{clearInterval(x);clearTimeout(x)});try{out.disconnect()}catch(e){}}}
function fileOf(id){const s=find(id);return s?(s.src||(s.blob?URL.createObjectURL(s.blob):null)):null}
const API={HEADROOM,context:()=>{audio();return ctx},generate,fileOf,get system(){return system},get cal(){return cal},setCal,baseGain,fileGain,soloGain,mixGain,SOLO_MARGIN,list,measure,levelOf,realOf,gainDb,TARGET,REAL_REF,play,stop,isPlaying:id=>playing.has(id),get playing(){return[...playing.keys()]},volume,setVolume,add,remove,on(f){listeners.add(f);return()=>listeners.delete(f)},ready:load()};
window.CITYSOUNDS=API;
sysWatch();setInterval(sysWatch,2000);
})();
