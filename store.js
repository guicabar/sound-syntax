"use strict";
/* Saved data. Every page keeps its data in this browser (localStorage). When the page is served by serve.py, this also
   keeps it in serve.py's SQLite database (sound-syntax.db), so it survives clearing the browser: at start the browser
   copy is filled from the database, and every save is sent back. For each key the newer save wins, so data saved
   while the server was off is sent up next time. The first time, everything already in the browser is copied in.
   Without serve.py (python -m http.server, or the published copy) nothing changes: the browser copy is all there is.
   Loaded before the other scripts, because they read their saved data as they start. */
(()=>{
const STAMPS='sound-syntax-store-stamps',P=Storage.prototype,set0=P.setItem,rem0=P.removeItem,get0=P.getItem,ls=localStorage;
let stamps={};try{stamps=JSON.parse(get0.call(ls,STAMPS)||'{}')||{}}catch(e){}
const saveStamps=()=>{try{set0.call(ls,STAMPS,JSON.stringify(stamps))}catch(e){}};

/* one quick request before anything else runs (the other scripts read localStorage straight away) */
let srv=null;
if(/^https?:$/.test(location.protocol))try{const x=new XMLHttpRequest();x.open('GET','/api/store',false);x.send();if(x.status===200)srv=JSON.parse(x.responseText).keys}catch(e){}
const S=window.STORE={server:!!srv,error:null};

/* sending: one request at a time per key; if more saves come meanwhile, only the latest is sent */
const queue={},busy={};
function send(k){if(busy[k]||!(k in queue))return;const{v,t}=queue[k];delete queue[k];busy[k]=true;
  fetch('/api/store/'+encodeURIComponent(k),{method:v===null?'DELETE':'PUT',headers:{'Content-Type':'application/json'},body:v===null?undefined:JSON.stringify({v,t})})
    .then(r=>{if(!r.ok)throw new Error('server said '+r.status);S.error=null}).catch(e=>{S.error=String(e.message||e)}).finally(()=>{busy[k]=false;send(k)})}
const mirror=(k,v,t)=>{if(S.server&&k!==STAMPS){queue[k]={v,t};send(k)}};

P.setItem=function(k,v){set0.call(this,k,v);if(this===ls&&k!==STAMPS){const t=Date.now();stamps[k]=t;saveStamps();mirror(k,String(v),t)}};
P.removeItem=function(k){rem0.call(this,k);if(this===ls&&k!==STAMPS){const t=Date.now();stamps[k]=t;saveStamps();mirror(k,null,t)}};

if(srv){
  for(const k of new Set([...Object.keys(srv),...Object.keys(ls)])){if(k===STAMPS)continue;const s=srv[k],lv=get0.call(ls,k),lt=stamps[k]||0;
    if(s&&s.t>=lt){if(lv!==s.v)try{set0.call(ls,k,s.v)}catch(e){}stamps[k]=s.t}   /* the database is as new or newer */
    else if(lv!==null)mirror(k,lv,lt||Date.now())                                   /* the browser is newer, or this is the first run */
    else if(s)mirror(k,null,lt)}                                                     /* removed here after the database saved it */
  saveStamps()}

/* a save still waiting when the page closes goes as a beacon */
addEventListener('pagehide',()=>{for(const k of Object.keys(queue)){const{v,t}=queue[k];if(v!==null)navigator.sendBeacon('/api/store/'+encodeURIComponent(k),new Blob([JSON.stringify({v,t})],{type:'application/json'}))}});
})();
