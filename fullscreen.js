"use strict";
/* Sound Syntax: Fullscreen button in the header. Press it again, or Esc, to leave.
   If the page is embedded somewhere that blocks fullscreen, the button says so instead of failing silently. */
(()=>{
const doc=document,el=doc.documentElement;
const can=!!(el.requestFullscreen||el.webkitRequestFullscreen);
const isFs=()=>!!(doc.fullscreenElement||doc.webkitFullscreenElement);
let btn=null,note=0;
function draw(){if(!btn)return;btn.textContent=isFs()?'Exit fullscreen':'Fullscreen';btn.setAttribute('aria-pressed',isFs())}
function say(t){btn.textContent=t;clearTimeout(note);note=setTimeout(draw,2600)}
async function toggle(){
  try{
    if(isFs())await(doc.exitFullscreen||doc.webkitExitFullscreen).call(doc);
    else await(el.requestFullscreen||el.webkitRequestFullscreen).call(el);
  }catch(e){say('Blocked here, try F11')}}
function mount(){
  const h=doc.querySelector('header');if(!h||btn||!can)return;
  btn=doc.createElement('button');btn.id='fs-btn';btn.type='button';btn.title='Fullscreen (Esc to leave)';
  btn.style.cssText='border:1px solid #3a3a40;border-bottom:1px solid #3a3a40;padding:6px 12px';
  btn.onclick=e=>{e.stopPropagation();toggle()};
  const rec=doc.getElementById('rec-open'),sfx=doc.getElementById('sfx-btn');
  if(sfx)sfx.after(btn);else if(rec)h.insertBefore(btn,rec);else h.insertBefore(btn,h.querySelector('.counter')||null);
  draw()}
doc.addEventListener('fullscreenchange',draw);doc.addEventListener('webkitfullscreenchange',draw);
if(doc.readyState==='loading')doc.addEventListener('DOMContentLoaded',mount);else mount();
addEventListener('load',mount);
})();
