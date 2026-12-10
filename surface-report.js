"use strict";
/* Phase 1 > Surface test: the PDF report. surface-page.js gathers every saved test (setup, averages, spread, mic checks,
   reduction vs bare, live readings) and calls window.SURFACE_REPORT.make(data); this draws it with jsPDF (loaded from
   cdnjs the first time) and downloads it. A4 portrait, light pages, charts drawn as vectors.
     page 1      what was tested, the rig, how to read the numbers, one line per test
     page 2      comparisons: reduction vs bare per test, and averaged by geometry, material, gap and angle
     then        one section per test: details, charts (above background, reduction, readings over time) and every metric */
(()=>{
const JSPDF='https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js';
let loading=null;
function lib(){if(window.jspdf)return Promise.resolve(window.jspdf);
  if(!loading)loading=new Promise((res,rej)=>{const s=document.createElement('script');s.src=JSPDF;s.onload=()=>res(window.jspdf);
    s.onerror=()=>{loading=null;rej(new Error('could not load the PDF library (are you online?)'))};document.head.appendChild(s)});
  return loading}

/* the standard PDF fonts only know Latin-1: swap the few other characters the site uses */
const tx=v=>String(v??'').replace(/[−–—]/g,'-').replace(/≥/g,'>=').replace(/…/g,'...').replace(/[‘’]/g,"'").replace(/[“”]/g,'"').replace(/[^\x00-\xff]/g,'');
const f1=v=>v==null||!isFinite(v)?'-':(+v).toFixed(1);
const sg=v=>v==null||!isFinite(v)?'-':(v>0?'+':'')+(+v).toFixed(1);
const when=s=>s?new Date(s).toLocaleString([],{year:'numeric',month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'}):'-';
const short=s=>s?new Date(s).toLocaleString([],{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'}):'-';
const mean=a=>{const v=a.filter(x=>x!=null&&isFinite(x));return v.length?v.reduce((s,x)=>s+x,0)/v.length:null};
const hex=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16));
/* the site's receiver colours, a little darker so they read on white */
const COL={mid:'#16A39C',far:'#E0386F'},INK='#1b1b1f',MUTE='#6b6a70',LINE='#d9d8dc',SOFT='#f2f1ee';
const MIC={mid:'Middle (A6)',far:'Far (A0)'};

async function make(D){
  const{jsPDF}=await lib();
  const doc=new jsPDF({unit:'mm',format:'a4'}),W=210,H=297,M=16,CW=W-2*M,BOT=H-16;
  let y=M;
  const col=c=>doc.setTextColor(...hex(c)),fill=c=>doc.setFillColor(...hex(c)),draw=c=>doc.setDrawColor(...hex(c));
  const font=(sz,b)=>{doc.setFont('helvetica',b?'bold':'normal');doc.setFontSize(sz)};
  const page=()=>{doc.addPage();y=M};
  const room=h=>{if(y+h>BOT)page()};
  /* wrapped text; returns its height */
  function para(s,{sz=9.5,b=false,c=INK,w=CW,x=M,gap=1.5}={}){font(sz,b);col(c);const ls=doc.splitTextToSize(tx(s),w),lh=sz*.42;
    room(ls.length*lh);doc.text(ls,x,y+lh*.8);y+=ls.length*lh+gap}
  function h1(s){room(16);font(18,true);col(INK);doc.text(tx(s),M,y+7);y+=12}
  function h2(s){room(14);y+=2;font(12,true);col(INK);doc.text(tx(s),M,y+5);draw(LINE);doc.setLineWidth(.3);doc.line(M,y+7.5,M+CW,y+7.5);y+=11}
  function h3(s){room(9);font(9.5,true);col(INK);doc.text(tx(s),M,y+4);y+=6.5}
  /* two-column label / value list */
  function facts(list){const lw=40;for(const[k,v]of list){if(v==null||v==='')continue;font(8.5);const ls=doc.splitTextToSize(tx(v),CW-lw),h=ls.length*3.8+1;
    room(h);col(MUTE);doc.text(tx(k),M,y+3);col(INK);doc.text(ls,M+lw,y+3);y+=h}y+=2}
  /* table with a header that repeats after a page break; cols: [title, width mm, align] */
  function table(cols,rows,{sz=7.5,tint}={}){const lh=sz*.42,pad=1.4;
    const head=()=>{font(sz,true);col(MUTE);fill(SOFT);doc.rect(M,y,CW,lh+2*pad,'F');let x=M;
      cols.forEach(([t,w,a])=>{doc.text(tx(t),a==='r'?x+w-1.5:x+1.5,y+pad+lh*.8,{align:a==='r'?'right':'left'});x+=w});y+=lh+2*pad};
    room(3*(lh+2*pad));head();
    rows.forEach((r,ri)=>{font(sz);const cells=r.map((v,i)=>doc.splitTextToSize(tx(v),cols[i][1]-3)),h=Math.max(...cells.map(c=>c.length))*lh+2*pad;
      if(y+h>BOT){page();head();font(sz)}
      const tc=tint&&tint(ri);if(tc){fill(tc);doc.rect(M,y,CW,h,'F')}
      let x=M;cells.forEach((c,i)=>{const[,w,a]=cols[i];col(INK);doc.text(c,a==='r'?x+w-1.5:x+1.5,y+pad+lh*.8,{align:a==='r'?'right':'left'});x+=w});
      draw(LINE);doc.setLineWidth(.15);doc.line(M,y+h,M+CW,y+h);y+=h});
    y+=3}
  /* grouped bars: groups [{label, vals:{mid, far}, faded:{mid,far}}]; a dashed line at `ref` (dB) if given */
  function bars(title,groups,{ref=null,unit='dB',h=52}={}){room(h+16);h3(title);
    const x0=M+12,w=CW-12,top=y+2,vs=groups.flatMap(g=>['mid','far'].map(m=>g.vals[m])).filter(v=>v!=null&&isFinite(v));
    if(!vs.length){para('No values.',{c:MUTE,sz:8.5});return}
    let lo=Math.min(0,...vs,ref??0),hi=Math.max(0,...vs,ref??0);const step=(hi-lo)>40?10:(hi-lo)>16?5:2;lo=Math.floor(lo/step)*step;hi=Math.ceil(hi/step)*step||step;
    const Y=v=>top+h-(v-lo)/(hi-lo)*h;
    font(7);for(let v=lo;v<=hi+1e-9;v+=step){draw(v===0?'#9a999e':LINE);doc.setLineWidth(v===0?.3:.15);doc.line(x0,Y(v),x0+w,Y(v));col(MUTE);doc.text(String(v),x0-2,Y(v)+1,{align:'right'})}
    col(MUTE);doc.text(unit,M,top-1.5);
    if(ref!=null){draw('#9a999e');doc.setLineWidth(.3);doc.setLineDashPattern([1.2,1],0);doc.line(x0,Y(ref),x0+w,Y(ref));doc.setLineDashPattern([],0)}
    const gw=w/groups.length,bw=Math.min(9,gw*.32);
    groups.forEach((g,i)=>{const cx=x0+gw*(i+.5);['mid','far'].forEach((m,j)=>{const v=g.vals[m];if(v==null||!isFinite(v))return;
        const bx=cx+(j?.6:-.6-bw),ya=Y(Math.max(0,v)),yb=Y(Math.min(0,v));fill(COL[m]);
        doc.setGState(new doc.GState({opacity:g.faded&&g.faded[m]?.35:1}));doc.rect(bx,ya,bw,Math.max(.3,yb-ya),'F');doc.setGState(new doc.GState({opacity:1}))});
      font(6.8);col(INK);const ls=doc.splitTextToSize(tx(g.label),gw-1).slice(0,2);doc.text(ls,cx,top+h+3.5,{align:'center'})});
    y=top+h+11;legend()}
  function legend(extra){font(7.5);let x=M;for(const m of['mid','far']){fill(COL[m]);doc.rect(x,y-2.4,3,3,'F');col(INK);doc.text(MIC[m],x+4.5,y);x+=32}
    if(extra){col(MUTE);doc.text(tx(extra),x,y)}y+=5}
  /* both receivers over the whole test; background phases shaded */
  function timeline(series){const h=36;room(h+16);h3('Readings over time · all sound (dB), every 50 ms snapshot');
    const x0=M+12,w=CW-12,top=y+2,T=Math.max(...series.map(p=>p.t),1),vs=series.flatMap(p=>[p.mid,p.far]).filter(v=>v!=null);
    if(!vs.length){y+=4;return}
    let lo=Math.floor(Math.min(...vs)/5)*5,hi=Math.ceil(Math.max(...vs)/5)*5;if(hi===lo)hi+=5;
    const X=t=>x0+t/T*w,Y=v=>top+h-(v-lo)/(hi-lo)*h;
    fill(SOFT);let s=null;series.forEach((p,i)=>{const bgp=p.phase==='background';if(bgp&&s==null)s=p.t;
      if(s!=null&&(!bgp||i===series.length-1)){doc.rect(X(s),top,Math.max(.3,X(p.t)-X(s)),h,'F');s=null}});
    const step=(hi-lo)>30?10:5;font(7);for(let v=lo;v<=hi;v+=step){draw(LINE);doc.setLineWidth(.15);doc.line(x0,Y(v),x0+w,Y(v));col(MUTE);doc.text(String(v),x0-2,Y(v)+1,{align:'right'})}
    const ts=T>90?30:T>40?10:5;for(let t=0;t<=T;t+=ts)doc.text(t+' s',X(t),top+h+3.5,{align:'center'});
    for(const m of['mid','far']){draw(COL[m]);doc.setLineWidth(.25);let prev=null;
      for(const p of series){const v=p[m];if(v==null){prev=null;continue}const pt=[X(p.t),Y(v)];if(prev)doc.line(prev[0],prev[1],pt[0],pt[1]);prev=pt}}
    y=top+h+9;legend('grey = background (silence)')}

  /* ------------------------------------------------ page 1: summary */
  const ts=D.tests,nB=ts.filter(t=>t.source==='buzzer').length,nS=ts.length-nB,rig=(ts.find(t=>t.rig)||{}).rig;
  const times=ts.map(t=>t.started||t.time).filter(Boolean).sort();
  font(8);col(MUTE);doc.text('SOUND SYNTAX · PHASE 1',M,y+3);y+=6;
  h1('Surface test report');
  para(`${ts.length} test${ts.length===1?'':'s'}${D.picked?` chosen from ${D.total} saved: #${ts.map(t=>t.id).join(', #')}`:''} (${nB} buzzer, ${nS} speaker) · ${times.length?when(times[0])+' to '+when(times[times.length-1]):''} · report made ${when(D.made)}`,{c:MUTE,sz:9});
  y+=2;h2('The test');
  para(`A corridor lined on both sides by the tested façade. The sound starts at one end; two receivers listen along it: the middle one (A6) at ${D.mid/10} cm and the far one (A0) at ${D.far/10} cm from the speaker. The source is a passive buzzer on D7 playing five tones, or the computer's speaker playing recorded and generated city sounds. Setups vary by geometry, material, the gap behind each wall (2.5 cm spacers, 0 to 3 per side) and the angle.`);
  facts([['Board','Arduino 2 (Uno clone) running '+(rig?rig.firmware:'surface_test.ino')+', 115200 baud'],
    ['Sampling',rig?`${rig.sample_hz/1000} kHz, ${rig.window_ms} ms snapshots, both receivers about 8 times a second`:'-'],
    ['Each tone or sound',rig?`${rig.background_ms/1000} s of silence (the background), then ${rig.play_ms/1000} s playing; the first ${rig.settle_ms} ms of each is left out of the averages`:'-'],
    ['Browser',rig&&rig.browser]]);
  h2('Scale');
  para(D.scaleTip,{sz:8.8});
  h2('How to read the numbers');
  para(`Level: "all sound", the rms of everything a receiver hears, in dB (20 log10 of the rms in ADC counts). Relative dB from the same mics, not dB SPL. Background: the same, in the silence just before. Above background = level - background; below ${D.minSnr} dB a result is too quiet to trust and is shown faded. Reduction vs bare = the bare corridor's level (same spacers and source; for the speaker also the same volume and loudness balance) - this test's level: positive means less sound reaches that receiver. Resting value: each mic's idle reading, about 512 when wired right; outside 400-620 it is off-centre, below 150 or above 870 check the wiring.`,{sz:8.8});
  h2(D.picked?'Tests in this report':'All tests');
  table([['#',8],['Started',24],['Source',15],['Setup',59],['Above bg',22,'r'],['Reduction',26,'r'],['Mics at start',24]],
    ts.map(t=>{const a=m=>mean(t.rows.filter(r=>r.mic===m).map(r=>r.above)),rd=m=>mean(t.rows.filter(r=>r.mic===m).map(r=>r.red)),h=t.health;
      return[t.id,short(t.started||t.time),t.source,t.setup,f1(a('mid'))+' / '+f1(a('far')),t.geometry==='bare'?'bare reference':t.rows.some(r=>r.red!=null)?sg(rd('mid'))+' / '+sg(rd('far')):'no bare test',
        h?`${h.mid.state||'-'} / ${h.far.state||'-'}`:'-']}));
  para('Averages over the tones (or sounds) of each test, in dB, as middle / far. Mics: middle / far resting state when the test started.',{c:MUTE,sz:7.5});

  /* ------------------------------------------------ comparisons */
  page();h1('Comparisons');
  const withRed=ts.filter(t=>t.rows.some(r=>r.red!=null));
  if(!withRed.length)para('No reductions yet: run a bare test with the same spacers and source, then the tested setups, to compare.',{c:MUTE});
  else{
    bars('Reduction vs bare per test (average over its tones or sounds)',withRed.map(t=>({label:'#'+t.id+' '+t.geometryName,
      vals:{mid:mean(t.rows.filter(r=>r.mic==='mid').map(r=>r.red)),far:mean(t.rows.filter(r=>r.mic==='far').map(r=>r.red))},
      faded:{mid:!t.rows.some(r=>r.mic==='mid'&&r.redOk),far:!t.rows.some(r=>r.mic==='far'&&r.redOk)}})),{h:58});
    para('Positive = quieter than bare. Faded = none of that receiver\'s results were clearly above the background.',{c:MUTE,sz:7.5});
    const by=(title,f)=>{const g=new Map();for(const t of withRed){const k=f(t);if(k==null||k==='')continue;if(!g.has(k))g.set(k,[]);g.get(k).push(t)}
      if(!g.size)return;h3(title);
      table([[title.replace('By ',''),40],['Tests',16,'r'],['Middle reduction',30,'r'],['Far reduction',30,'r'],['Trusted results',30,'r'],['Tests (#)',32]],
        [...g].map(([k,arr])=>{const rs=arr.flatMap(t=>t.rows).filter(r=>r.red!=null);
          return[k,arr.length,sg(mean(rs.filter(r=>r.mic==='mid').map(r=>r.red))),sg(mean(rs.filter(r=>r.mic==='far').map(r=>r.red))),
            rs.filter(r=>r.redOk).length+' of '+rs.length,arr.map(t=>t.id).join(', ')]}))};
    by('By geometry',t=>t.geometryName);by('By material',t=>t.material);by('By gap',t=>t.gapCm+' cm ('+t.spL+'+'+t.spR+' spacers)');
    by('By angle',t=>t.angle==null?null:t.angle+'°');by('By source',t=>t.source);
    para('Each average pools every tone or sound and receiver of the tests in that group; different tones and sounds are mixed, so compare like with like where it matters.',{c:MUTE,sz:7.5})}

  /* ------------------------------------------------ one section per test */
  for(const t of ts){page();
    const gc=(D.geoms.find(g=>g[0]===t.geometry)||[,,'#999'])[2];fill(gc==='#F2F1EC'||gc==='#C9C4B8'?'#9a958a':gc);doc.rect(M,y+1.5,3,7,'F');
    font(15,true);col(INK);doc.text(tx(`Test #${t.id}`),M+6,y+7);const tw=doc.getTextWidth(`Test #${t.id}`);font(10);col(MUTE);doc.text(tx(t.setup),M+6+tw+4,y+7);y+=13;
    const h=t.health,d=t.display,bareIds=[...new Set(t.rows.map(r=>r.bareId).filter(Boolean))];
    facts([['Source',t.source==='buzzer'?'Buzzer tones (passive buzzer on D7)':'Speaker (computer sound output'+(t.volCtl&&t.volCtl.device?': '+t.volCtl.device:'')+')'+(t.volume!=null?`, ${t.volCtl&&t.volCtl.mode==='system'?'system':'page'} volume ${Math.round(t.volume*100)}%`:'')+(t.scaleVol?(t.scaleVol.at_scale?' (the scale level, ':` (scale level ${Math.round(t.scaleVol.level*100)}%, NOT used: `)+(t.scaleVol.calibrated?'calibrated '+when(t.scaleVol.calibrated):'estimated')+')':'')],
      ['Sounds',t.source==='speaker'?t.sounds:null],
      ['Loudness',t.source==='speaker'?(t.levelled||'not levelled (test saved before levelling)'):null],
      ['Started / saved',`${when(t.started)} / ${when(t.time)}`],['Board',(t.board||'-')+(t.boardTest?` · board test no. ${t.boardTest}`:'')],
      ['Geometry',t.geometryName+(t.material?' · '+t.material:'')],['Gap',`${t.gapCm} cm · ${t.spL??'-'} spacers left, ${t.spR??'-'} right`+(t.scaled&&t.gapCm?` · ${(t.gapCm*10*t.scaled/1000).toFixed(1)} m in the real cell`:'')],
      ['Scale',t.scaled?`1:${t.scaled.toFixed(0)}`+(t.source==='buzzer'?` · tones act like ${t.keys.map(k=>Math.round(k.k/t.scaled)+' Hz').join(', ')} in the real cell`:''):null],['Angle',t.angle==null?'-':t.angle+'°'],
      ['Mics at start',h?`middle resting ${h.mid.resting??'-'} (${h.mid.state||'-'}) · far resting ${h.far.resting??'-'} (${h.far.state||'-'})`:'not recorded'],
      ['Live view',d?`smoothing ${(+d.smoothing).toFixed(2)}`+(d.background?` · background middle ${f1(d.background.mid)} dB, far ${f1(d.background.far)} dB`:' · no background recorded'):'not recorded'],
      ['Readings saved',t.nReadings?String(t.nReadings):'none (test saved before readings were kept)'],
      ['Bare reference',t.geometry==='bare'?'this is a bare reference':bareIds.length?bareIds.map(id=>'test #'+id+(ts.some(x=>x.id===id)?'':' (not in this report)')).join(', '):t.source==='speaker'?'none with the same spacers, volume and loudness balance':'none with the same spacers and source']]);
    const grp=fn=>t.keys.map(({k,label})=>{const v={},fd={};for(const m of['mid','far']){const r=t.rows.find(r=>r.key===k&&r.mic===m);v[m]=r?fn(r):null;fd[m]=r?!r.ok:false}return{label,vals:v,faded:fd}});
    bars('Above background (dB) · dashed = '+D.minSnr+' dB, the least to trust',grp(r=>r.above),{ref:D.minSnr,h:40});
    if(t.rows.some(r=>r.red!=null)){bars('Reduction vs bare (dB) · positive = quieter',t.keys.map(({k,label})=>{const v={},fd={};
      for(const m of['mid','far']){const r=t.rows.find(r=>r.key===k&&r.mic===m);v[m]=r?r.red:null;fd[m]=r?!r.redOk:false}return{label,vals:v,faded:fd}}),{h:40})}
    if(t.series.length)timeline(t.series);
    room(30);h3('Every metric');
    table([[t.source==='buzzer'?'Tone':'Sound',24],['Receiver',16],['Level',12,'r'],['Backgr.',13,'r'],['Above',12,'r'],['Reliable',13],['n',8,'r'],['SD',10,'r'],
      ['Min / max',18,'r'],['rms',11,'r'],['Resting',16,'r'],['Bare',12,'r'],['Reduct.',13,'r']],
      t.rows.map(r=>[r.label,MIC[r.mic],f1(r.level),f1(r.bg),f1(r.above),r.ok?'yes':'no',r.n??'-',f1(r.sd),r.min==null?'-':f1(r.min)+' / '+f1(r.max),f1(r.rms),
        r.rest==null?'-':Math.round(r.rest)+' '+(r.restState==='ok'?'ok':r.restState==='off-centre'?'off':'wiring'),f1(r.bareLevel),sg(r.red)]),
      {tint:i=>t.rows[i]&&!t.rows[i].ok?'#fbf3f5':null,sz:7});
    para('Level, background, above, min/max, bare and reduction in dB; n = readings averaged while playing; SD = how much the level wandered; rms in ADC counts; resting = mean idle reading. Shaded rows were less than '+D.minSnr+' dB above the background.',{c:MUTE,sz:7.2});
    if(t.credits.length)para('Recordings: '+t.credits.join(' · '),{c:MUTE,sz:7.2})}

  const n=doc.getNumberOfPages();for(let i=1;i<=n;i++){doc.setPage(i);font(7);col(MUTE);
    doc.text('Sound Syntax · Phase 1 surface test report',M,H-8);doc.text(`${i} / ${n}`,W-M,H-8,{align:'right'})}
  doc.save('surface-report-'+new Date().toISOString().slice(0,16).replace(/[:T]/g,'-')+'.pdf')}

window.SURFACE_REPORT={make};
})();
