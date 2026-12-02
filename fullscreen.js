"use strict";
/* Sound Syntax: Fullscreen button (icon only) in the header. Press it again, or Esc, to leave.
   If the page is embedded somewhere that blocks fullscreen, the icon shows a slash and its tooltip suggests F11. */
(()=>{
const doc=document,el=doc.documentElement;
const can=!!(el.requestFullscreen||el.webkitRequestFullscreen);
const isFs=()=>!!(doc.fullscreenElement||doc.webkitFullscreenElement);
let btn=null,note=0;
const ICON={
  enter:'<svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M1 5V1h4M9 1h4v4M13 9v4H9M5 13H1V9"/></svg>',
  exit:'<svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M5 1v4H1M13 5H9V1M9 13V9h4M1 9h4v4"/></svg>',
  blocked:'<svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M1 5V1h4M9 1h4v4M13 9v4H9M5 13H1V9M3 11l8-8"/></svg>'};
function draw(){if(!btn)return;const f=isFs();btn.innerHTML=f?ICON.exit:ICON.enter;btn.title=f?'Exit fullscreen (Esc)':'Fullscreen';btn.setAttribute('aria-label',f?'Exit fullscreen':'Fullscreen');btn.setAttribute('aria-pressed',f)}
function say(){btn.innerHTML=ICON.blocked;btn.title='Fullscreen is blocked here. Try F11 in your browser.';clearTimeout(note);note=setTimeout(draw,4000)}
async function toggle(){
  try{
    if(isFs())await(doc.exitFullscreen||doc.webkitExitFullscreen).call(doc);
    else await(el.requestFullscreen||el.webkitRequestFullscreen).call(el);
  }catch(e){say()}}
function mount(){
  const h=doc.querySelector('header');if(!h||btn||!can)return;
  btn=doc.createElement('button');btn.id='fs-btn';btn.type='button';
  btn.style.cssText='border:1px solid #3a3a40;border-bottom:1px solid #3a3a40;padding:6px 10px;display:inline-flex;align-items:center';
  btn.onclick=e=>{e.stopPropagation();toggle()};
  const rec=doc.getElementById('rec-open'),sfx=doc.getElementById('sfx-btn');
  if(sfx)sfx.after(btn);else if(rec)h.insertBefore(btn,rec);else h.insertBefore(btn,h.querySelector('.counter')||null);
  draw()}
doc.addEventListener('fullscreenchange',draw);doc.addEventListener('webkitfullscreenchange',draw);
if(doc.readyState==='loading')doc.addEventListener('DOMContentLoaded',mount);else mount();
addEventListener('load',mount);
})();
