"use strict";
/* Sound Sponge Lab: interface sounds. Everything is synthesised with Web Audio, so there are no audio files to load.
   window.SFX.<name>() plays a sound. A sound button in the header turns them all on or off.
   Buttons and sliders anywhere in the lab get a soft tick automatically; the pages add their own sounds on top. */
(()=>{
const KEY='sound-sponge-sfx';
let on=true;try{on=localStorage.getItem(KEY)!=='off'}catch(e){}
let ctx=null,master=null,noiseBuf=null,pend=0,lastSlide=0,btn=null;
const rand=(a,b)=>a+Math.random()*(b-a);
function init(){
  if(ctx)return ctx;
  try{ctx=new(window.AudioContext||window.webkitAudioContext)();const comp=ctx.createDynamicsCompressor();master=ctx.createGain();master.gain.value=.6;master.connect(comp);comp.connect(ctx.destination);
    noiseBuf=ctx.createBuffer(1,ctx.sampleRate,ctx.sampleRate);const d=noiseBuf.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1}
  catch(e){ctx=null}
  return ctx}
function ready(){if(!on||!init())return false;if(ctx.state==='suspended')ctx.resume();return true}
const cancelTick=()=>clearTimeout(pend);
/* one pitched note: f to `to` over dur, with a short attack and an exponential fade */
function tone({f=440,to,dur=.15,type='sine',vol=.1,at=0,att=.006}){
  const t=ctx.currentTime+at,o=ctx.createOscillator(),g=ctx.createGain();o.type=type;o.frequency.setValueAtTime(f,t);if(to)o.frequency.exponentialRampToValueAtTime(to,t+dur);
  g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(vol,t+att);g.gain.exponentialRampToValueAtTime(.0001,t+dur);
  o.connect(g);g.connect(master);o.start(t);o.stop(t+dur+.03)}
/* filtered noise: swishes, clicks, knocks */
function noise({dur=.1,f=2000,to,q=1,type='bandpass',vol=.1,at=0,att=.004}){
  const t=ctx.currentTime+at,s=ctx.createBufferSource(),fl=ctx.createBiquadFilter(),g=ctx.createGain();s.buffer=noiseBuf;s.loop=true;fl.type=type;fl.Q.value=q;fl.frequency.setValueAtTime(f,t);if(to)fl.frequency.exponentialRampToValueAtTime(to,t+dur);
  g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(vol,t+att);g.gain.exponentialRampToValueAtTime(.0001,t+dur);
  s.connect(fl);fl.connect(g);g.connect(master);s.start(t,Math.random()*.5);s.stop(t+dur+.03)}
const semis=(f,n)=>f*Math.pow(2,n/12);
const play=fn=>(...a)=>{if(!ready())return;cancelTick();fn(...a)};
const TYPE={zigzag:{f:392,type:'sawtooth',vol:.05},convex:{f:330,type:'triangle',vol:.1},spherical:{f:523,type:'sine',vol:.12},concave:{f:262,type:'square',vol:.04}};

const api={
  get on(){return on},
  tick:play(()=>tone({f:rand(1500,1800),dur:.04,type:'sine',vol:.04})),
  /* slider: a note that follows the handle */
  slide:play(v=>{const n=performance.now();if(n-lastSlide<55)return;lastSlide=n;tone({f:220+v*760,dur:.07,type:'triangle',vol:.05})}),
  page:play(()=>{noise({dur:.4,f:400,to:2600,q:.8,vol:.06});tone({f:110,to:240,dur:.38,type:'sine',vol:.08})}),
  select:play(()=>{tone({f:660,to:990,dur:.09,type:'sine',vol:.09});noise({dur:.03,f:3000,vol:.03})}),
  close:play(()=>tone({f:880,to:520,dur:.1,type:'sine',vol:.07})),
  /* a pod gets a facade: every type has its own timbre */
  fill:play(t=>{const k=TYPE[t];if(!k){noise({dur:.06,f:1200,q:2,vol:.08});tone({f:180,to:120,dur:.1,vol:.08});return}
    tone({f:k.f,to:k.f*1.5,dur:.14,type:k.type,vol:k.vol});tone({f:k.f*2,dur:.09,type:'sine',vol:.03,at:.02})}),
  shuffle:play(()=>{for(let i=0;i<7;i++)tone({f:rand(300,1200),dur:.05,type:'triangle',vol:.05,at:i*.045});noise({dur:.3,f:1500,q:.6,vol:.03})}),
  /* the twist: a swish that ends in a note. Each axis has its own pitch and each layer its own step of a pentatonic scale, like the Pandora cube */
  twist:play((axis=0,layer=0,dir=1)=>{
    const base=[196,261.63,329.63][axis]||220,note=semis(base,[0,4,7,9,12,16][layer%6]||0);
    noise({dur:.28,f:dir>0?500:1700,to:dir>0?1700:500,q:.9,vol:.05});
    tone({f:note*(dir>0?.94:1.06),to:note,dur:.34,type:'triangle',vol:.1});tone({f:note*2,dur:.2,type:'sine',vol:.025,at:.03})}),
  /* the layer lands */
  thud:play(()=>{tone({f:150,to:55,dur:.2,type:'sine',vol:.2});noise({dur:.07,f:900,type:'lowpass',vol:.07})}),
  scramble:play(()=>{for(let i=0;i<10;i++)noise({dur:.04,f:rand(900,3200),q:3,vol:.05,at:i*.06})}),
  undo:play(()=>tone({f:600,to:400,dur:.12,type:'triangle',vol:.07})),
  solve:play(()=>{[0,4,7,12,16].forEach((n,i)=>{tone({f:semis(523.25,n),dur:.5,type:'sine',vol:.08,at:i*.09});tone({f:semis(523.25,n)*2,dur:.3,type:'triangle',vol:.025,at:i*.09})})}),
  sim:play(s=>{if(s){tone({f:180,to:900,dur:.5,type:'sine',vol:.08});noise({dur:.5,f:300,to:3000,q:.7,vol:.04})}else{tone({f:900,to:180,dur:.4,type:'sine',vol:.07});noise({dur:.35,f:3000,to:300,q:.7,vol:.03})}}),
  load:play(()=>{tone({f:523.25,dur:.25,type:'sine',vol:.08});tone({f:783.99,dur:.35,type:'sine',vol:.08,at:.1})}),
  set(v){on=!!v;try{localStorage.setItem(KEY,on?'on':'off')}catch(e){}draw();if(on&&ready()){tone({f:660,to:990,dur:.1,vol:.08})}},
  toggle(){api.set(!on)}};
window.SFX=api;

function draw(){if(!btn)return;btn.textContent=on?'Sound on':'Sound off';btn.setAttribute('aria-pressed',on)}
function mount(){
  const h=document.querySelector('header');if(!h||btn)return;
  btn=document.createElement('button');btn.id='sfx-btn';btn.type='button';btn.title='Turn the interface sounds on or off';
  btn.style.cssText='border:1px solid #3a3a40;border-bottom:1px solid #3a3a40;padding:6px 12px';
  btn.onclick=e=>{e.stopPropagation();api.toggle()};
  const rec=document.getElementById('rec-open');if(rec)h.insertBefore(btn,rec);else{const c=h.querySelector('.counter');h.insertBefore(btn,c||null)}
  draw()}
/* first touch unlocks the audio; every button gets a quiet tick; sliders follow the handle */
addEventListener('pointerdown',()=>ready(),true);addEventListener('keydown',()=>ready(),true);
document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('button,[role="link"],.filebtn');if(!b||b.id==='sfx-btn'||b.disabled||!on)return;if(!ready())return;cancelTick();pend=setTimeout(api.tick,0)},true);
document.addEventListener('input',e=>{const t=e.target;if(t&&t.type==='range'){const mn=+t.min||0,mx=+t.max||1;api.slide((+t.value-mn)/((mx-mn)||1))}},true);
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount);else mount();
addEventListener('load',mount);
})();
