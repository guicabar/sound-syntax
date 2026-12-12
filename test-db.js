"use strict";
/* Local database of every Arduino test, kept in this browser (IndexedDB), for comparing façades now and
   for building predictive models later. Nothing leaves the computer; export it as CSV or JSON.
   tests:    {id, time, pod, facade, boardTest, freqs, mics, rounds}
   readings: {id, testId, time, pod, facade, freq, round, mic, level, noise}   (one row per tone, round and mic)
   With serve.py running, a copy is kept in its SQLite database too (store.js): sent after every change, and put back
   here if this browser's copy is empty. */
(()=>{
const NAME='sound-syntax-tests',VERSION=1;
let dbp=null;
function open(){
  if(dbp)return dbp;
  dbp=new Promise((res,rej)=>{
    if(!('indexedDB' in window)){rej(new Error('IndexedDB not available'));return}
    const r=indexedDB.open(NAME,VERSION);
    r.onupgradeneeded=()=>{const db=r.result;
      if(!db.objectStoreNames.contains('tests'))db.createObjectStore('tests',{keyPath:'id',autoIncrement:true});
      if(!db.objectStoreNames.contains('readings')){const s=db.createObjectStore('readings',{keyPath:'id',autoIncrement:true});s.createIndex('testId','testId')}};
    r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)});
  dbp.catch(()=>{dbp=null});
  return dbp}
const done=tx=>new Promise((res,rej)=>{tx.oncomplete=()=>res();tx.onerror=tx.onabort=()=>rej(tx.error)});
const req=r=>new Promise((res,rej)=>{r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)});

/* test: {pod, facade, boardTest}; rows: [{freq, round, mic, level, noise}] */
async function add(test,rows){
  const db=await open(),time=new Date().toISOString(),tx=db.transaction(['tests','readings'],'readwrite');
  const rec={time,pod:test.pod,facade:test.facade,boardTest:test.boardTest,
    freqs:[...new Set(rows.map(r=>r.freq))],mics:[...new Set(rows.map(r=>r.mic))],rounds:Math.max(0,...rows.map(r=>r.round))};
  const id=await req(tx.objectStore('tests').add(rec));
  const rs=tx.objectStore('readings');
  rows.forEach(r=>rs.add({testId:id,time,pod:test.pod,facade:test.facade,freq:r.freq,round:r.round,mic:r.mic,level:r.level,noise:r.noise}));
  await done(tx);push();return id}

async function tests(){const db=await open();return req(db.transaction('tests').objectStore('tests').getAll())}
async function readings(){const db=await open();return req(db.transaction('readings').objectStore('readings').getAll())}

async function remove(id){
  const db=await open(),tx=db.transaction(['tests','readings'],'readwrite');
  tx.objectStore('tests').delete(id);
  const keys=await req(tx.objectStore('readings').index('testId').getAllKeys(id));
  keys.forEach(k=>tx.objectStore('readings').delete(k));
  await done(tx);push()}

function download(name,text,type){
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([text],{type}));a.download=name;a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),1000)}
const stamp=()=>new Date().toISOString().slice(0,16).replace(/[:T]/g,'-');

async function exportCsv(){
  const rs=await readings();if(!rs.length)return 0;
  const head='test_id,time,pod,facade,freq_hz,round,mic,level_db,noise_db,above_background_db';
  download('sound-syntax-tests-'+stamp()+'.csv',head+'\n'+rs.map(r=>[r.testId,r.time,r.pod||'',r.facade||'',r.freq,r.round,r.mic,r.level,r.noise,(r.level-r.noise).toFixed(2)].join(',')).join('\n')+'\n','text/csv');
  return rs.length}
async function exportJson(){
  const[t,rs]=await Promise.all([tests(),readings()]);if(!t.length)return 0;
  download('sound-syntax-tests-'+stamp()+'.json',JSON.stringify({exported:new Date().toISOString(),tests:t,readings:rs},null,1),'application/json');
  return t.length}

/* the database copy (serve.py): the whole set is sent after each change; at start, an empty browser copy is filled from it */
const server=()=>window.STORE&&STORE.server;
let pushT=null;
function push(){if(!server())return;clearTimeout(pushT);pushT=setTimeout(async()=>{try{const[t,rs]=await Promise.all([tests(),readings()]);
  await fetch('/api/tests',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({tests:t,readings:rs})})}catch(e){}},300)}
async function restore(){if(!server())return;try{const[t,rs]=await Promise.all([tests(),readings()]);
  if(t.length){push();return}
  const d=await(await fetch('/api/tests')).json();if(!d.tests||!d.tests.length)return;
  const db=await open(),tx=db.transaction(['tests','readings'],'readwrite');d.tests.forEach(x=>tx.objectStore('tests').put(x));d.readings.forEach(x=>tx.objectStore('readings').put(x));await done(tx)}catch(e){}}
restore();

window.TESTDB={add,tests,readings,remove,exportCsv,exportJson};
})();
