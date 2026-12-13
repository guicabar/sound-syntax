"use strict";
/* Experiment > Findings: every saved surface test drawn as a glowing trace in a mist of grains, a sheet of small multiples
   (like a page of attractors), one opens big to orbit. Two ways to draw a test:
     phase   phase portrait: X = middle receiver dB, Y = far receiver dB, Z = time, from the live readings (~8 a second)
     sweep   frequency sweep: X = tone (or sound), Y = dB above background or reduction vs bare, Z = round; one line per
             round and receiver
   Drawn in 2D canvas with its own projection, so the picture saves as a PNG at any size, on black or transparent.
   Reads the tests the surface page keeps in this browser (IndexedDB 'sound-syntax-surface'); never writes them.
   Settings are kept in localStorage (and so in serve.py's database). */
(()=>{
const DBNAME='sound-syntax-surface',KEY='sound-syntax-findings-v1';
const FREQS=[500,1000,2000,3000,4000];
const GEOMS=[['bare','Bare','#C9C4B8'],['straight','Straight','#F2F1EC'],['zigzag','Zigzag','#FF4F8B'],['concave','Concave','#FFD45E'],['convex','Convex','#9A72FF'],['wave','Wave','#35D8D0']];
const MATS=[['plastic','Plastic'],['foam','Foam'],['fabric','Fabric']];
const SRCS=[['tone','Buzzer'],['sound','Speaker']];
const COL={mid:'#35D8D0',far:'#FF4F8B'};
const TONECOL=['#35D8D0','#7FB2FF','#9A72FF','#FF4F8B','#FFD45E'];
const SPKCOLS=['#35D8D0','#9A72FF','#FF4F8B','#6CFFAE','#FFD45E','#7FB2FF','#FF9F5A','#C9C4B8'];
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const name=(list,k)=>(list.find(x=>x[0]===k)||[k,k])[1];
const gcol=k=>(GEOMS.find(g=>g[0]===k)||GEOMS[0])[2];
const kindOf=t=>t.kind||'tone';
const gapTxt=g=>g===0?'touching':(g/10)+' cm';
const setupTxt=s=>s.geometry==='bare'?`Bare · ${gapTxt(s.gap)}`:`${name(GEOMS,s.geometry)} · ${name(MATS,s.material)} · ${gapTxt(s.gap)} · ${s.orientation}°`;
const allDb=(p,k)=>p[k+'Rms']==null?null:20*Math.log10(p[k+'Rms']+.1);
/* rough typical frequency of each city sound (where most of its energy sits; an estimate, not measured), so sounds can be
   ordered low → high like the tones. A mix takes the average of its parts (on a log scale); sounds you added go last */
const SND_HZ={machinery:100,train:125,datacenter:200,traffic:250,water:400,talking:500,lake:500,kids:1000,leaves:3000,birds:4000,birdsgen:4000};
const sndHz=k=>{const v=String(k).split('+').map(id=>SND_HZ[id]).filter(Boolean);return v.length?Math.exp(v.reduce((a,x)=>a+Math.log(x),0)/v.length):null};
const keyHz=k=>FREQS.includes(+k)?+k:(sndHz(k)??1e9);   /* a tone's own Hz, a sound's estimate; unknown sounds last */
const byHz=(a,b)=>keyHz(a)-keyHz(b);
const keysOf=t=>kindOf(t)==='sound'?[...(t.sounds||[])].sort(byHz):FREQS;
const hzTag=k=>{const h0=sndHz(k),h=h0&&(h0>=1000?Math.round(h0/100)*100:Math.round(h0));return h?' · ~'+(h>=1000?(h/1000).toFixed(h%1000?1:0)+' kHz':Math.round(h)+' Hz'):''};
const sndName=(k,t)=>((t&&t.names&&t.names[k])||String(k).split('+').map(id=>((window.CITYSOUNDS&&CITYSOUNDS.list().find(s=>s.id===id))||{name:id}).name).join(' + '))+hzTag(k);
const keyName=(t,k)=>kindOf(t)==='sound'?sndName(k,t):k+' Hz';
const keyCol=k=>{const i=FREQS.indexOf(+k);if(i>=0)return TONECOL[i];
  const hz=sndHz(k);if(hz){const f=Math.max(0,Math.min(1,Math.log(hz/100)/Math.log(40)));return TONECOL[Math.round(f*(TONECOL.length-1))]}   /* the tones' blue → orange scale */let h=0;for(const ch of String(k))h=(h*31+ch.charCodeAt(0))>>>0;return SPKCOLS[h%SPKCOLS.length]};
const rk=r=>r.sound??r.freq;
const tag=t=>t._title||'S'+t.id;

/* ---------------------------------------------------------------- data */
let dbp=null;
function db(){if(dbp)return dbp;
  dbp=new Promise((res,rej)=>{if(!('indexedDB' in window)){rej(new Error('no IndexedDB'));return}
    const r=indexedDB.open(DBNAME,1);r.onupgradeneeded=()=>r.result.createObjectStore('tests',{keyPath:'id',autoIncrement:true});
    r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)});
  dbp.catch(()=>{dbp=null});return dbp}
async function load(){try{const d=await db();tests=await new Promise((res,rej)=>{const q=d.transaction('tests').objectStore('tests').getAll();q.onsuccess=()=>res(q.result);q.onerror=()=>rej(q.error)})}
  catch(e){console.warn(e);tests=[]}
  tests.sort((a,b)=>a.id-b.id);cache.clear();loaded=true;if(on){text();layout()}}
let tests=[],loaded=false;

const DEF={map:'phase',measure:'above',off:[],geo:[],mat:[],src:[],koff:[],mics:['mid','far'],bgPhase:false,
  smooth:.85,depth:1.1,glow:.85,width:1.6,haze:0,mist:1,dust:.6,grain:1,drift:false,grid:true,axTxt:{},axHide:{},axOff:{},gV:true,gH:true,gVB:false,gDash:false,gStr:1,gW:1,gN:5,gfill:false,ratio:'screen',plan:false,colors:{},theme:'brand',xlab:'text',ringAvg:false,layout:'sheet',ocol:'facade',oz:'facade',ui:'build',chartName:'',chartDirty:false,vmap:'sweep',
  chart:{y:'red',rec:'far',x:'facade',by:'none',f:{tone:[],facade:[],material:[],gap:[],angle:[],src:[]},vals:true,view:'flat'},gname:'',gdesc:'',gdirty:false,poiAuto:true,poiMine:true,poiLinks:true,colour:'white',same:false,axes:true,spin:false,cols:3,bg:'black',scale:2,yaw:.45,pitch:-.25,zoom:1};
let st={...DEF};
try{const o=JSON.parse(localStorage.getItem(KEY)||'null');if(o){if(o.width===.8&&o.glow===.45){delete o.width;delete o.glow}if(o.depth===.6)delete o.depth;st=Object.assign(st,o)}}catch(e){}   /* the old thin defaults give way to the new ones */
/* your own points, per test: {map:'phase', ms, note} (a reading) or {map:'sweep', key:'tone|mic|round', note} */
const MKEY='sound-syntax-findings-points-v1';let marks={},selMark=null;
try{marks=JSON.parse(localStorage.getItem(MKEY)||'{}')||{}}catch(e){marks={}}
const saveMarks=()=>{try{localStorage.setItem(MKEY,JSON.stringify(marks))}catch(e){}};
/* graphs: a named set of choices (view, tests, tones, receivers, compare, look, angle). Starters are drafted here; your own are
   kept in localStorage (and so in serve.py's database) */
const GKEY='sound-syntax-findings-graphs-v1';let graphs=[];
try{graphs=JSON.parse(localStorage.getItem(GKEY)||'[]')||[]}catch(e){graphs=[]}
const saveGraphs=()=>{try{localStorage.setItem(GKEY,JSON.stringify(graphs))}catch(e){}};
const GFIELDS=['map','measure','koff','mics','bgPhase','smooth','geo','mat','src','off','layout','ocol','oz','colour','depth','glow','width','haze','mist','dust','grain','grid','same','axes','poiAuto','poiMine','poiLinks','yaw','pitch','zoom','cols','bg','spin','drift','plan','vx','theme','xlab','ringAvg','colors','gfill','ratio','gV','gH','gVB','gDash','gStr','gW','gN','axTxt','axHide','axOff'];
const ALL={geo:[],mat:[],src:[],off:[],koff:[]};
/* starters, drafted: standard ones read like plain charts (flat, front-on, grid, little mist); experimental ones are for pictures */
const STD={depth:0,yaw:0,pitch:0,zoom:1,glow:1,width:1.6,haze:0,mist:.5,dust:.2,grain:1,grid:true,axes:true,same:true,poiLinks:true,spin:false,drift:false};
const EXP={grid:true,axes:true,same:true,zoom:1,grain:1,poiAuto:false,poiLinks:false,bg:'black'};
const RING={...ALL,...STD,src:['tone'],map:'rings',ringAvg:true,depth:0,yaw:0,pitch:0,zoom:1,mist:0,dust:0,haze:0,glow:1.25,width:2.4,grid:true,axes:true,bg:'white',poiAuto:false,spin:false,drift:false,plan:false};
const STARTERS=[
 {group:'rings',name:'Rings · far end, per façade',desc:'Each façade as a ring of its tones (500 Hz at the top, then clockwise). The further out, the louder at the far end of the corridor. A smaller ring = a quieter corridor.',
  set:{...RING,measure:'above',mics:['far'],layout:'overlay',ocol:'facade',oz:'round'}},
 {group:'rings',name:'Rings · façade effect',desc:'How much quieter each façade made the far end than bare pods, per tone. The further out, the more sound blocked. The centre is 20 dB louder than bare.',
  set:{...RING,measure:'red',mics:['far'],layout:'overlay',ocol:'facade',oz:'round'}},
 {group:'rings',name:'Rings · middle vs far',desc:'One chart per test: the middle receiver (light blue) and the far one (orange) as two rings. The space between them is how much each tone dropped along the corridor.',
  set:{...RING,measure:'above',mics:['mid','far'],layout:'sheet',colour:'receiver',cols:3}},
 {group:'rings',name:'Rings · materials',desc:'How much quieter each material made the far end than bare pods, per tone. The further out, the more sound blocked.',
  set:{...RING,measure:'red',mics:['far'],layout:'overlay',ocol:'material',oz:'round'}},
 {group:'focus',name:'Layers a façade buys',desc:'Sound matrix: how far each façade could move a pod down the layers (Embrace → Mask → Filter → Silence). Its reduction vs bare at the far receiver, against dashed 20 dB steps: one step = one layer. Colours = tones, white = mean.',
  set:{...ALL,...STD,map:'byfacade',measure:'red',mics:['far'],poiAuto:true,poiLinks:false,colour:'tone',mist:.4}},
 {group:'focus',name:'Façade choice',desc:'Every façade + material ranked by how much it takes out at the far receiver, best on the left. Each coloured line is a tone: highest point = best choice against that noise (500 Hz ≈ low hum, 4000 Hz ≈ high noise in the model).',
  set:{...ALL,...STD,map:'bysetup',measure:'red',mics:['far'],poiAuto:true,poiLinks:false,colour:'tone',mist:.4}},
 {group:'focus',name:'Gap between pods',desc:'What reaches the far receiver as the gap between the pods widens (touching → 15 cm). Averaged over the façades shown; pick one façade under Tests to see it alone. Lower = quieter.',
  set:{...ALL,...STD,map:'bygap',measure:'above',mics:['far'],poiAuto:true,poiLinks:false,colour:'tone',mist:.4}},
 {group:'focus',name:'Façade × tone landscape',desc:'Reduction vs bare in 3D: X façade, Z tone, Y how much is taken out, with the 20 dB layer steps as dashed lines. Peaks = the façade and tone pairs that do the most.',
  set:{...ALL,...EXP,map:'byfacade',measure:'red',mics:['far'],depth:1.1,yaw:.62,pitch:-.36,zoom:1.1,glow:1,width:1.8,haze:.2,mist:1.3,dust:.5,poiAuto:true,poiLinks:false,spin:false,drift:false,colour:'tone'}},
 {group:'std',name:'Level by tone',desc:'One chart per test: how loud each tone was above the room, at the middle receiver (teal) and the far one (pink). The labels give each tone\'s level.',
  set:{...ALL,...STD,map:'sweep',measure:'above',mics:['mid','far'],layout:'sheet',colour:'receiver',poiAuto:true}},
 {group:'std',name:'Façades compared',desc:'Every façade on one chart: how much quieter than bare pods it made the far end, tone by tone. Higher line = more sound taken out.',
  set:{...ALL,...STD,map:'sweep',measure:'red',mics:['far'],layout:'overlay',ocol:'facade',oz:'round',poiAuto:false}},
 {group:'std',name:'What reaches the far end',desc:'The level at the far receiver (41.5 cm) above the room, one line per façade. Lower = quieter at the end of the corridor.',
  set:{...ALL,...STD,map:'sweep',measure:'above',mics:['far'],layout:'overlay',ocol:'facade',oz:'round',poiAuto:false}},
 {group:'std',name:'Drop along the corridor',desc:'One chart per test, a line per tone from the middle receiver (20.5 cm) to the far one (41.5 cm). Steeper = that tone fades more; the label gives its drop.',
  set:{...ALL,...STD,map:'decay',measure:'above',mics:['mid','far'],layout:'sheet',colour:'tone',poiAuto:true}},
 {group:'std',name:'Materials compared',desc:'Reduction vs bare at the far receiver, a colour per material. Shows which material takes out more sound, and at which tones.',
  set:{...ALL,...STD,map:'sweep',measure:'red',mics:['far'],layout:'overlay',ocol:'material',oz:'round',poiAuto:false}},
 {group:'exp',name:'Façade landscape',desc:'Every façade on its own layer in depth, joined by mist into one landscape. Valleys = façades that take out more sound.',
  set:{...ALL,...EXP,map:'sweep',measure:'red',mics:['mid','far'],layout:'overlay',ocol:'facade',oz:'facade',depth:1.2,yaw:.62,pitch:-.36,zoom:1.15,glow:1,width:1.8,haze:.25,mist:1.6,dust:.55,spin:false,drift:true}},
 {group:'exp',name:'Spectrum tunnel',desc:'Each façade as a ring of its tones, stacked into a tunnel that turns slowly. Smaller ring = quieter corridor.',
  set:{...ALL,...EXP,map:'rings',measure:'above',mics:['mid','far'],layout:'overlay',ocol:'facade',oz:'facade',depth:1.1,yaw:.35,pitch:-.3,zoom:1.2,glow:.9,width:1.4,haze:.3,mist:1.8,dust:.7,spin:true,drift:true}},
 {group:'exp',name:'Sound attractors',desc:'Each test\'s live readings as a looping trace in a fine mist, no axes: a sheet of attractors, one per test.',
  set:{...ALL,...EXP,map:'phase',bgPhase:false,smooth:.93,layout:'sheet',colour:'white',same:false,depth:.8,yaw:.45,pitch:-.2,glow:.55,width:.6,haze:0,mist:2,dust:.75,grid:false,axes:false,spin:false,drift:false,cols:3}},
 {group:'exp',name:'Corridor streaks',desc:'Each tone\'s drop down the corridor as a bold streak, a layer per façade, with the dust blowing off it.',
  set:{...ALL,...EXP,map:'decay',measure:'above',mics:['mid','far'],layout:'overlay',ocol:'facade',oz:'facade',depth:1.4,yaw:.55,pitch:-.3,zoom:1.1,glow:1.4,width:3,haze:.2,mist:1.2,dust:.9,spin:false,drift:true}},
 {group:'exp',name:'Ghost prints',desc:'Mist only, no lines, on white: every test\'s live readings layered into one cloud in the façade colours, for print.',
  set:{...ALL,...EXP,map:'phase',bgPhase:true,smooth:.9,layout:'overlay',ocol:'facade',colour:'white',depth:.6,yaw:.3,pitch:-.15,glow:0,width:1,haze:0,mist:3,dust:.6,grid:false,axes:false,spin:false,drift:false,bg:'white'}}];
function useGraph(g){const th=st.theme;Object.assign(st,JSON.parse(JSON.stringify(g.set)));if(!g.set.theme)st.theme=th;applyTheme();if(!g.set.vx)st.vx={};st.vsel=null;selLink=null;st.gname=g.name;st.gdesc=g.desc||'';st.gdirty=false;big=null;selMark=null;cache.clear();save()}
function keepGraph(nm,desc){const set={};for(const k of GFIELDS)set[k]=JSON.parse(JSON.stringify(st[k]));const i=graphs.findIndex(g=>g.name===nm);
  const g={name:nm,desc,set,time:new Date().toISOString()};if(i>=0)graphs[i]=g;else graphs.push(g);saveGraphs();st.gname=nm;st.gdesc=desc;st.gdirty=false;save();return i>=0}
let saveT=0;const save=()=>{clearTimeout(saveT);saveT=setTimeout(()=>{try{localStorage.setItem(KEY,JSON.stringify(st))}catch(e){}},250)};

const matOf=t=>t.setup.geometry==='bare'?'':t.setup.material;
const passes=t=>(!st.geo.length||st.geo.includes(t.setup.geometry))&&(!st.mat.length||st.mat.includes(matOf(t)))&&(!st.src.length||st.src.includes(kindOf(t)));
const shownTests=()=>tests.filter(t=>passes(t)&&!st.off.includes(t.id));
const keyOn=k=>!st.koff.includes(String(k));

/* the bare reference, as on the surface page: the latest bare test with the same spacers (or gap), played the same way */
const playedAlike=(a,b)=>kindOf(a)!=='sound'||(Math.abs((a.volume??-1)-(b.volume??-1))<.005&&(a.volumeControl&&a.volumeControl.mode)===(b.volumeControl&&b.volumeControl.mode)
  &&!!(a.levelled&&a.levelled.real_ref_dba)===!!(b.levelled&&b.levelled.real_ref_dba)&&(a.soundCal&&a.soundCal.time)===(b.soundCal&&b.soundCal.time)&&(a.balance||'real')===(b.balance||'real'));
/* the reference a test's reduction is measured against (the latest that fits, played the same way):
     straight façade  → the bare test at 15 cm (falling back to a bare test at its own spacers)
     other façades    → a bare test at the same spacers; if there is none, the straight plastic test at the same spacers */
const sameSp=(a,b)=>a.setup.spL!=null&&b.setup.spL!=null?a.setup.spL===b.setup.spL&&a.setup.spR===b.setup.spR:a.setup.gap===b.setup.gap;
const latestOf=f=>[...tests].reverse().find(f)||null;
function bareFor(t){if(!t||t.setup.geometry==='bare')return null;const ok=b=>b.id!==t.id&&kindOf(b)===kindOf(t)&&playedAlike(t,b),bare=b=>b.setup.geometry==='bare'&&ok(b);
  if(t.setup.geometry==='straight')return latestOf(b=>bare(b)&&b.setup.gap===150)||latestOf(b=>bare(b)&&sameSp(t,b));
  return latestOf(b=>bare(b)&&sameSp(t,b))||latestOf(b=>ok(b)&&b.setup.geometry==='straight'&&b.setup.material==='plastic'&&sameSp(t,b))}
/* what kind of reference that was, in words */
const refKind=(t,r)=>!r?null:r.setup.geometry==='straight'?'straight plastic at the same spacers':t.setup.geometry==='straight'&&r.setup.gap===150?'bare at 15 cm':'bare at the same spacers';

/* a test's trace in data units: {strands:[[x,y,z,colour]...], rng:{x,y,z}, ax:{...}} or {none:'why'} */
const cache=new Map();
const sig=()=>[st.ringAvg,st.map,st.measure,st.koff.join(),st.mics.join(),st.bgPhase,st.smooth,st.colour].join('|');
function built(t){const k=t.id+'|'+sig();if(!cache.has(k))cache.set(k,st.map==='phase'?buildPhase(t):st.map==='rings'?buildRings(t):st.map==='decay'?buildDecay(t):buildSweep(t));return cache.get(k)}
function colourOf(t,key,mic){return st.colour==='tone'?keyCol(key):st.colour==='facade'?gcol(t.setup.geometry):st.colour==='receiver'&&mic?COL[mic]:'#F2F1EC'}
function buildPhase(t){const R=t.readings||[];if(!R.length)return{none:'No live readings saved with this test'};
  const strands=[],s=st.smooth;let cur=null,em=0,ef=0,last=-1e9;
  for(const p of R){const ok=(p.phase!=='background'||st.bgPhase)&&keyOn(p.key),m=allDb(p,'mid'),f=allDb(p,'far');
    if(!ok||m==null||f==null){cur=null;continue}
    if(!cur||p.ms-last>1500){cur=[];strands.push(cur);em=m;ef=f}else{em=s*em+(1-s)*m;ef=s*ef+(1-s)*f}
    cur.push([em,ef,p.ms/1000,colourOf(t,p.key),p.ms]);last=p.ms}
  const pts=strands.flat();if(pts.length<2)return{none:'Nothing left after the tone and phase choices'};
  /* tone results: the average of each tone's readings (settling time left out), where the trace's clump for it centres */
  const autos=[],mean=a=>a.reduce((x,v)=>x+v,0)/a.length;
  for(const k of keysOf(t)){if(!keyOn(k))continue;const rs=R.filter(p=>p.phase!=='background'&&p.key===k&&!p.settle&&allDb(p,'mid')!=null&&allDb(p,'far')!=null);if(!rs.length)continue;
    const m=mean(rs.map(p=>allDb(p,'mid'))),f=mean(rs.map(p=>allDb(p,'far')));
    autos.push({at:[m,f,mean(rs.map(p=>p.ms/1000))],txt:`${keyName(t,k)} · drop ${(m-f).toFixed(1)} dB`})}
  const byMs=new Map(pts.map(p=>[p[4],p]));
  return{strands:strands.filter(a=>a.length>1),rng:ranges(pts),ax:{x:'MID dB',y:'FAR dB',z:'TIME s'},autos,find:m=>byMs.get(m.ms),
    markOf:p=>({map:'phase',ms:p[4]}),markTxt:pt=>{const r=R.find(q=>q.ms===pt[4]);return`${keyName(t,r.key)} · drop ${(allDb(r,'mid')-allDb(r,'far')).toFixed(1)} dB`}}}
/* bare levels per tone and receiver for 'reduction vs bare': {base} or {none:'why'}; base null when measuring above background */
function baseFor(t){if(st.measure!=='red')return{base:null};if(t.setup.geometry==='bare')return{none:'A bare test is the reference itself'};
  const b=bareFor(t);if(!b)return{none:'No reference: no bare test at these spacers, and no straight plastic test either'};const base={};
  for(const r of b.rows)(base[rk(r)+'/'+r.mic]=base[rk(r)+'/'+r.mic]||[]).push(r.level);
  for(const k in base)base[k]=base[k].reduce((a,v)=>a+v,0)/base[k].length;return{base}}
/* spectrum rings: angle = tone (the first at the top, clockwise), radius = the level, Z = round; one closed ring per round and
   receiver. The centre is a fixed level (0 dB above background, or 20 dB louder than bare) so rings of different tests compare */
const RING0=()=>st.measure==='red'?-20:0;
function buildRings(t){const ks=keysOf(t).filter(k=>keyOn(k)&&t.rows.some(r=>rk(r)===k));if(ks.length<3)return{none:'Pick at least three tones or sounds'};
  const rows=t.rows.filter(r=>st.mics.includes(r.mic));if(!rows.length)return{none:'Pick a receiver'};
  const B=baseFor(t);if(B.none)return B;const base=B.base,c0=RING0(),n=ks.length,ang=i=>Math.PI/2-i/n*2*Math.PI;
  /* with "average the rounds", one ring per receiver: the mean over every round */
  const rounds=st.ringAvg?['avg']:[...new Set(rows.map(r=>r.round))].sort((a,b)=>a-b),strands=[],val=(k,mic,rd)=>{
    const R=rows.filter(r=>rk(r)===k&&r.mic===mic&&(rd==='avg'||r.round===rd));if(!R.length)return null;
    const vs=R.map(r=>base?(base[k+'/'+mic]!=null?base[k+'/'+mic]-r.level:null):r.level-r.noise).filter(v=>v!=null);return vs.length?vs.reduce((a,v)=>a+v,0)/vs.length:null};
  for(const mic of st.mics)rounds.forEach((rd,ri)=>{const vs=ks.map(k=>val(k,mic,rd));if(vs.some(v=>v==null))return;
    const S=vs.map((v,i)=>{const r=Math.max(0,v-c0);return[r*Math.cos(ang(i)),r*Math.sin(ang(i)),ri,colourOf(t,ks[i],mic),{k:ks[i],mic,rd,v}]});S.closed=true;strands.push(S)});
  if(!strands.length)return{none:'No complete ring for these choices'};
  const pts=strands.flat(),Rm=Math.max(1,...pts.map(p=>Math.hypot(p[0],p[1])))*1.12,mean=a=>a.reduce((x,v)=>x+v,0)/a.length;
  /* tone results: on the middle ring (or the only one), labelled with the drop to the far ring when both are shown */
  const autos=[];ks.forEach((k,i)=>{const q=m=>pts.filter(p=>p[4].k===k&&p[4].mic===m),M=q('mid'),F=q('far'),on=M.length?M:F;if(!on.length)return;
    const v=mean(on.map(p=>p[4].v)),r=Math.max(0,v-c0),lv=m=>mean(t.rows.filter(r=>rk(r)===k&&r.mic===m).map(r=>r.level));
    autos.push({at:[r*Math.cos(ang(i)),r*Math.sin(ang(i)),mean(on.map(p=>p[2]))],txt:M.length&&F.length?`${keyName(t,k)} · drop ${(lv('mid')-lv('far')).toFixed(1)} dB`:`${keyName(t,k)} · ${v.toFixed(1)} dB`})});
  const kk=p=>p[4].k+'|'+p[4].mic+'|'+p[4].rd,byKey=new Map(pts.map(p=>[kk(p),p]));
  return{strands,rng:{x:[-Rm,Rm],y:[-Rm,Rm],z:rounds.length>1?[0,rounds.length-1]:[-1,1]},autos,find:m=>byKey.get(m.key),markOf:p=>({map:'rings',key:kk(p)}),
    markTxt:p=>`${keyName(t,p[4].k)} · ${p[4].v.toFixed(1)} dB`,zl:st.ringAvg?null:rounds,polar:{n,ang,keys:ks,labels:ks.map(k=>kindOf(t)==='sound'?sndName(k,t):k+' Hz'),c0},
    ax:{x:'',y:base?'REDUCTION dB':'dB ABOVE BG',z:'ROUND'}}}
/* down the corridor: X = distance from the speaker (middle receiver 20.5 cm, far 41.5 cm), Y = the level, one line per tone and
   round, Z = round. The slope of a line is that tone's drop along the corridor */
const DIST={mid:20.5,far:41.5};
function buildDecay(t){const ks=keysOf(t).filter(k=>keyOn(k)&&t.rows.some(r=>rk(r)===k));if(!ks.length)return{none:'Pick a tone or sound'};
  const B=baseFor(t);if(B.none)return B;const base=B.base,rows=t.rows,mean=a=>a.reduce((x,v)=>x+v,0)/a.length;
  const val=(k,mic,rd)=>{const r=rows.find(r=>rk(r)===k&&r.mic===mic&&r.round===rd);return!r?null:base?(base[k+'/'+mic]!=null?base[k+'/'+mic]-r.level:null):r.level-r.noise};
  const rounds=[...new Set(rows.map(r=>r.round))].sort((a,b)=>a-b),strands=[],col=k=>st.colour==='white'?'#F2F1EC':st.colour==='facade'?gcol(t.setup.geometry):keyCol(k);
  ks.forEach(k=>rounds.forEach((rd,ri)=>{const a=val(k,'mid',rd),c=val(k,'far',rd);if(a==null||c==null)return;
    strands.push([[DIST.mid,a,ri,col(k),{k,mic:'mid',rd,v:a}],[DIST.far,c,ri,col(k),{k,mic:'far',rd,v:c}]])}));
  if(!strands.length)return{none:'No tone heard at both receivers'};
  const pts=strands.flat(),rng=ranges(pts);rng.x=[DIST.mid,DIST.far];
  /* each tone's label at the far end: its drop between the receivers (measured levels, averaged over the rounds) */
  const autos=[];ks.forEach(k=>{const F=pts.filter(p=>p[4].k===k&&p[4].mic==='far');if(!F.length)return;const lv=m=>mean(rows.filter(r=>rk(r)===k&&r.mic===m).map(r=>r.level));
    autos.push({grp:'tones',at:[DIST.far,mean(F.map(p=>p[1])),mean(F.map(p=>p[2]))],txt:`${keyName(t,k)} · drop ${(lv('mid')-lv('far')).toFixed(1)} dB`})});
  const kk=p=>p[4].k+'|'+p[4].mic+'|'+p[4].rd,byKey=new Map(pts.map(p=>[kk(p),p]));
  return{strands,rng,autos,find:m=>byKey.get(m.key),markOf:p=>({map:'decay',key:kk(p)}),markTxt:p=>`${keyName(t,p[4].k)} · ${p[4].mic==='mid'?'middle':'far'} · ${p[4].v.toFixed(1)} dB`,
    xvar:'receiver',xk:['mid','far'],xt:[[DIST.mid,'middle 20.5 cm'],[DIST.far,'far 41.5 cm']],zl:rounds,ax:{x:'DISTANCE FROM SPEAKER cm',y:base?'REDUCTION dB':'dB ABOVE BG',z:'ROUND',x0:'20.5',x1:'41.5'}}}
function buildSweep(t){const ks=keysOf(t).filter(k=>keyOn(k)&&t.rows.some(r=>rk(r)===k));if(ks.length<2)return{none:'Pick at least two tones or sounds'};
  const rows=t.rows.filter(r=>st.mics.includes(r.mic));if(!rows.length)return{none:'Pick a receiver'};
  let base=null;
  if(st.measure==='red'){if(t.setup.geometry==='bare')return{none:'A bare test is the reference itself'};
    const b=bareFor(t);if(!b)return{none:'No reference: no bare test at these spacers, and no straight plastic test either'};base={};
    for(const r of b.rows){const q=(base[rk(r)+'/'+r.mic]=base[rk(r)+'/'+r.mic]||[]);q.push(r.level)}
    for(const k in base)base[k]=base[k].reduce((a,v)=>a+v,0)/base[k].length}
  const rounds=[...new Set(rows.map(r=>r.round))].sort((a,b)=>a-b),strands=[];
  for(const mic of st.mics)rounds.forEach((rd,ri)=>{let cur=null;
    ks.forEach((k,i)=>{const r=rows.find(r=>rk(r)===k&&r.mic===mic&&r.round===rd);
      const v=!r?null:base?(base[k+'/'+mic]!=null?base[k+'/'+mic]-r.level:null):r.level-r.noise;
      if(v==null){cur=null;return}if(!cur){cur=[];strands.push(cur)}cur.push([i,v,ri,colourOf(t,k,mic),{k,mic,rd}])})});
  const pts=strands.flat();if(pts.length<2)return{none:'No readings for these choices'};
  const rng=ranges(pts);rng.x=[0,ks.length-1];
  /* tone results: per tone and receiver, the average over the rounds */
  const autos=[],what=base?'quieter than bare':'above background',mic=m=>m==='mid'?'middle':'far';
  st.mics.forEach(m=>ks.forEach((k,i)=>{const q=pts.filter(p=>p[4].k===k&&p[4].mic===m);if(!q.length)return;const v=q.reduce((a,p)=>a+p[1],0)/q.length;
    autos.push({grp:m,at:[i,v,q.reduce((a,p)=>a+p[2],0)/q.length],txt:`${keyName(t,k)} · ${v.toFixed(1)} dB`})}));
  const kk=p=>p[4].k+'|'+p[4].mic+'|'+p[4].rd,byKey=new Map(pts.map(p=>[kk(p),p]));
  return{strands:strands.filter(a=>a.length>1),rng,autos,xvar:'tone',xk:ks,xl:ks.map(k=>kindOf(t)==='sound'?sndName(k,t):k+''),zl:rounds,find:m=>byKey.get(m.key),markOf:p=>({map:'sweep',key:kk(p)}),
    markTxt:p=>`${keyName(t,p[4].k)} · ${p[1].toFixed(1)} dB`,ax:{x:kindOf(t)==='sound'?'SOUND':'TONE Hz',y:base?'REDUCTION dB':'dB ABOVE BG',z:'ROUND',
    x0:kindOf(t)==='sound'?sndName(ks[0],t):ks[0],x1:kindOf(t)==='sound'?sndName(ks[ks.length-1],t):ks[ks.length-1]}}}
/* look, labels, comparison lines, notes and description: in the builder they belong to the chart; in the visual views to
   the plot on screen (a test's big view, or the overlay / focus chart of this view), kept with the saved graph (st.vx) */
const ctxOf=t=>t&&t._merged?st.map+'|ov':'t'+(t?t.id:big);
const ctxNow=()=>big!=null?'t'+big:st.map+'|ov';
function vxFor(t){st.vx=st.vx||{};const k=ctxOf(t);return st.vx[k]||(st.vx[k]={})}
function E(){if(st.ui==='build')return st.chart;st.vx=st.vx||{};const k=ctxNow();return st.vx[k]||(st.vx[k]={})}
const touched=()=>{if(st.ui==='build')st.chartDirty=true;else st.gdirty=true;save()};
const selKey=()=>st.ui==='build'?(st.selPt?st.selPt.x+'|'+st.selPt.sv:null):(st.vsel||null);
const setSel=k=>{if(st.ui==='build'){if(k){const[x,sv]=k.split('|');st.selPt={x,sv}}else st.selPt=null}else st.vsel=k};
function poiList(t,b){const out=[];if(b.none)return out;if(st.poiAuto)b.autos.forEach(a=>out.push({...a}));if(b.extra)b.extra.forEach(a=>out.push({...a}));
  if(st.ui!=='build'&&t){const ed=vxFor(t);   /* the visual views: every point gets a key and the look you gave it */
    (ed.pins||[]).forEach((q,i)=>{const v=b.polar?Math.hypot(q.at[0],q.at[1])+(b.polar.c0||0):q.at[1];out.push({kind:'pin',nonum:true,key:'pin|'+i,pinIdx:i,at:q.at,txt:(q.text?q.text+' · ':'')+v.toFixed(1)+' dB'})});
    for(const p of out){p.key=p.key||(p.mine?'m'+t.id+'|'+p.idx:'a'+(p.grp||'')+'|'+String(p.txt).split(' · ')[0]);
      const own=(ed.look||{})[p.key]||{},lk={...(ed.lookAll||{}),...own};if(ed.nolabels&&own.label!==true)lk.label=false;p.look=lk}
    if(ed.nopoints)out.length=0}
  if(st.poiMine)(marks[t.id]||[]).forEach((m,idx)=>{if(m.map!==st.map)return;const pt=b.find(m);if(pt)out.push({grp:'mine',at:pt,txt:b.markTxt(pt),note:m.note||'',mine:true,idx})});
  out.forEach((p,i)=>p.num=String(i+1).padStart(2,'0'));
  if(st.ui!=='build'&&t)(vxFor(t).notes||[]).forEach((n,i)=>out.push({kind:'note',nonum:true,noteIdx:i,at:[n.x,n.y,n.z||0],txt:n.text||'Note',num:''}));
  return out}
function ranges(pts){const r={};['x','y','z'].forEach((a,i)=>{let lo=Infinity,hi=-Infinity;for(const p of pts){if(p[i]<lo)lo=p[i];if(p[i]>hi)hi=p[i]}if(hi-lo<1e-6){lo-=1;hi+=1}r[a]=[lo,hi]});return r}
/* with "same scale", every shown test uses the widest range of all of them */
function rangesFor(b){if(!st.same||b.merged)return b.rng;   /* the overlay already spans all its tests */
  const all=shownTests().map(built).filter(x=>!x.none),r={};
  for(const a of['x','y','z'])r[a]=[Math.min(...all.map(x=>x.rng[a][0])),Math.max(...all.map(x=>x.rng[a][1]))];return r}

/* ---------------------------------------------------------------- overlay: the shown tests in one plot, a colour per
   façade (or material, or test), the middle receiver a lighter, whiter shade; drawn as one pseudo test */
const MATCOL={plastic:'#35D8D0',foam:'#FFD45E',fabric:'#FF4F8B','':'#C9C4B8'};
/* the middle receiver: the same colour, mixed halfway to white (the far receiver keeps the full colour) */
const tint=(h,k)=>'#'+[1,3,5].map(i=>{const v=parseInt(h.slice(i,i+2),16);return Math.round(v+(255-v)*k).toString(16).padStart(2,'0')}).join('');
const FARMIX=.5;
const shade=(h,k)=>'#'+[1,3,5].map(i=>Math.round(parseInt(h.slice(i,i+2),16)*k).toString(16).padStart(2,'0')).join('');
/* focus views, for the architecture rules: all shown tests on one chart, X = a category (façade, façade + material ranked best
   first, or gap), Y = the level or reduction (averaged over the tests and rounds in that category), one line per tone at its own
   depth (Z = tone), a white line for the mean of all tones. Reductions get the sound matrix's 20 dB steps as a ruler: one step
   is one layer (Embrace → Mask → Filter → Silence) */
const AGG={byfacade:'facade',bysetup:'setup',bygap:'gap'};
const isAgg=()=>!!AGG[st.map];
function buildAgg(){const by=AGG[st.map],T=shownTests(),red=st.measure==='red',acc=new Map(),keysAll=[],mean=a=>a.reduce((x,v)=>x+v,0)/a.length;
  const gkey=t=>by==='facade'?t.setup.geometry:by==='setup'?t.setup.geometry+'|'+matOf(t):String(t.setup.gap);
  const gname=k=>by==='facade'?name(GEOMS,k):by==='setup'?(k.startsWith('bare')?'Bare':name(GEOMS,k.split('|')[0])+' · '+name(MATS,k.split('|')[1])):gapTxt(+k);
  for(const t of T){if(red&&t.setup.geometry==='bare')continue;const B=baseFor(t);if(B.none)continue;
    for(const r of t.rows){const k=rk(r);if(!keyOn(k)||!st.mics.includes(r.mic))continue;
      const v=B.base?(B.base[k+'/'+r.mic]!=null?B.base[k+'/'+r.mic]-r.level:null):r.level-r.noise;if(v==null)continue;
      if(!keysAll.includes(k))keysAll.push(k);const id=gkey(t)+'§'+k+'§'+r.mic;(acc.get(id)||acc.set(id,[]).get(id)).push(v)}}
  const groups=[...new Set([...acc.keys()].map(id=>id.split('§')[0]))];
  if(groups.length<2)return{none:by==='gap'?'Needs tests at two or more gaps':'Needs at least two '+(by==='facade'?'façades':'setups')+(red?' with a matching bare test':'')};
  /* the mean over the tones, for one receiver (m) or, for ranking, over the receivers shown */
  const gmean=(g,m)=>mean([...acc].filter(([id])=>id.startsWith(g+'§')&&(!m||id.endsWith('§'+m))).flatMap(([,a])=>a));
  if(by==='facade')groups.sort((a,b)=>GEOMS.findIndex(x=>x[0]===a)-GEOMS.findIndex(x=>x[0]===b));else if(by==='gap')groups.sort((a,b)=>+a-+b);else groups.sort((a,b)=>red?gmean(b)-gmean(a):gmean(a)-gmean(b));
  const X=(g,xi)=>by==='gap'?+g/10:xi;   /* gaps at their real spacing, in cm */
  const ks=keysAll.sort(byHz),zc=(ks.length-1)/2,both=st.mics.length>1,strands=[];
  const kt=k=>T.find(t=>keysOf(t).includes(k))||T[0];
  ks.forEach((k,zi)=>st.mics.forEach(m=>{let cur=null;groups.forEach((g,xi)=>{const a=acc.get(g+'§'+k+'§'+m);if(!a){cur=null;return}if(!cur){cur=[];strands.push(cur)}
    const c=keyCol(k);cur.push([X(g,xi),mean(a),zi,m==='mid'&&both?tint(c,FARMIX):c,{k,mic:m,g}])})}));
  /* one mean line per receiver (far white, middle a softer grey), never the two mixed */
  const MN={mid:'middle',far:'far'},autos=[];
  for(const m of st.mics){const col=m==='far'||!both?'#F2F1EC':'#A9A8A4',G=groups.filter(g=>[...acc.keys()].some(id=>id.startsWith(g+'§')&&id.endsWith('§'+m)));
    strands.push(G.map(g=>[X(g,groups.indexOf(g)),gmean(g,m),zc,col,{g,mic:m}]));
    G.forEach(g=>{const v=gmean(g,m),who=both?' · '+MN[m]:'';autos.push({grp:'mean'+m,at:[X(g,groups.indexOf(g)),v,zc],txt:red?`${gname(g)}${who} · ${v.toFixed(1)} dB off · ${Math.round(v/20*100)}% of a layer`:`${gname(g)}${who} · ${v.toFixed(1)} dB`})})}
  const rng=ranges(strands.flat());rng.x=by==='gap'?[X(groups[0]),X(groups[groups.length-1])]:[0,groups.length-1];rng.z=ks.length>1?[0,ks.length-1]:[-1,1];if(red)rng.y=[Math.min(0,rng.y[0]),Math.max(21,rng.y[1])];rng.y[1]+=(rng.y[1]-rng.y[0])*.35;   /* room above for the title and labels */
  return{merged:true,cat:true,xvar:by,xk:groups,strands,rng,autos,find:()=>null,markTxt:()=>'',xl:groups.map(gname),xt:by==='gap'?groups.map(g=>[X(g),gname(g)]):null,zlab:ks.map(k=>keyName(kt(k),k)),bands:red?[0,20,40,60]:null,
    ax:{x:by==='gap'?'GAP BETWEEN PODS':by==='setup'?'FAÇADE · MATERIAL, '+(red?'BEST FIRST':'QUIETEST FIRST'):'FAÇADE',y:red?'REDUCTION vs BARE dB':'dB ABOVE BG',z:'TONE'},
    legend:ks.map(k=>[keyCol(k),keyName(kt(k),k)]).concat(st.mics.map(m=>[m==='far'||!both?'#F2F1EC':'#A9A8A4','mean of all tones · '+MN[m]+' receiver'])).concat(both?[['#D8D7D2','lighter = middle receiver']]:[])}}
/* ---------------------------------------------------------------- chart builder: you pick everything, nothing is hidden.
   One measurement (Y), one receiver, one variable across (X), optionally a line per value of a second variable, and filters.
   Each point is the plain average of the readings that match it (every round of every matching test); n is shown with it */
const CKEY='sound-syntax-findings-charts-v1';let charts=[];
try{charts=JSON.parse(localStorage.getItem(CKEY)||'[]')||[]}catch(e){charts=[]}
const saveCharts=()=>{try{localStorage.setItem(CKEY,JSON.stringify(charts))}catch(e){}};
const VARS={tone:'Tone',receiver:'Receiver',facade:'Façade',material:'Material',gap:'Gap',angle:'Angle',test:'Test'};
const YS={above:'Level above background',level:'Level (raw)',red:'Reduction vs reference',drop:'Drop, middle → far'};
const YHELP={above:'What the receiver heard minus the room with the speaker silent (dB).',level:'What the receiver heard, as measured (dB, relative to this rig, not calibrated).',
  red:'Reference level minus this level, same tone and receiver. Positive = quieter than the reference. The reference: for a straight façade, the bare test at 15 cm; for other façades, a bare test at the same spacers, or if there is none, the straight plastic test at the same spacers. Bare tests themselves are left out.',
  drop:'Middle receiver level minus far receiver level, same tone and round: how much the sound faded along the corridor (dB).'};
/* a chart can carry its look (saved with it, applied when it is opened) */
const CH_STYLE=['mist','dust','haze','glow','width','grain','grid','axes','bg','xlab','colors','theme','gfill','ratio','gV','gH','gVB','gDash','gStr','gW','gN','axTxt','axHide','axOff'];
const PRES={mist:0,dust:0,haze:0,glow:1.25,width:2.4,grain:1,grid:true,axes:true,bg:'white'};
const pres=(name,spec,desc)=>({group:'pres',name,spec:{vals:true,nolabels:true,lookAll:{marker:'dot',size:.8},view:'flat',desc,...spec,f:{src:['tone'],...(spec.f||{})},style:PRES}});   /* buzzer tones only; tick Source to add the sounds */
const CH_PRES=[
 pres('Spectrum · far end, per façade',{y:'above',rec:'far',x:'tone',by:'facade'},'How loud each tone was at the far end of the corridor (41.5 cm ≈ 7.2 m), one line per façade.\nLower = quieter.'),
 pres('Spectrum · façade effect',{y:'red',rec:'far',x:'tone',by:'facade'},'How much quieter each façade made the far end than bare pods, tone by tone.\nHigher = more sound blocked.'),
 pres('Spectrum · drop along the corridor',{y:'drop',rec:'far',x:'tone',by:'facade'},'How much each tone fades from the middle to the far end of the corridor, per façade.\nHigher = loses more on the way.'),
 pres('Spectrum · middle vs far',{y:'above',rec:'far',x:'tone',by:'receiver',f:{facade:['bare']}},'How loud each tone was at the middle (20.5 cm ≈ 3.5 m) and far end (41.5 cm ≈ 7.2 m), bare corridor.\nThe gap between the lines is the drop.'),
 pres('Spectrum · materials',{y:'red',rec:'far',x:'tone',by:'material'},'How much quieter each material made the far end than bare pods, tone by tone.\nHigher = more sound blocked.'),
 pres('Frequency control · how steady each sound is',{y:'above',rec:'far',x:'tone',by:'none',stat:'sd',f:{src:[]}},'How much each sound\'s level varied across all tests (spread = standard deviation of its level at the far receiver, dB).\nLow = steady and controllable from test to test; high = changes a lot.\nOrdered by frequency, low → high.'),
 pres('Spectrum · gap between pods',{y:'above',rec:'far',x:'tone',by:'gap'},'How loud each tone was at the far end for each gap between the pods.\nLower = quieter.')];
const CH_EX=[
 {name:'Reduction by façade',spec:{y:'red',rec:'far',x:'facade',by:'none'}},
 {name:'Level by tone, a line per façade',spec:{y:'above',rec:'far',x:'tone',by:'facade'}},
 {name:'Drop by gap',spec:{y:'drop',rec:'far',x:'gap',by:'none'}},
 {name:'Reduction by material, a line per tone',spec:{y:'red',rec:'far',x:'material',by:'tone'}}];
const CHF=()=>({tone:[],facade:[],material:[],gap:[],angle:[],src:[]});
const vOf=(t,v,k)=>v==='tone'?String(k):v==='facade'?t.setup.geometry:v==='material'?(matOf(t)||'none'):v==='gap'?String(t.setup.gap):v==='angle'?(t.setup.geometry==='bare'?'none':String(t.setup.orientation)):v==='src'?kindOf(t):String(t.id);
const vName=(v,x)=>v==='receiver'?(x==='mid'?'Middle (20.5 cm)':'Far (41.5 cm)'):v==='tone'?(FREQS.includes(+x)?x+' Hz':sndName(x)):v==='facade'?name(GEOMS,x):v==='material'?(x==='none'?'None (bare)':name(MATS,x)):v==='gap'?gapTxt(+x):v==='angle'?(x==='none'?'None (bare)':x+'°'):v==='src'?name(SRCS,x):'S'+x+((tests.find(t=>t.id===+x)||{}).setup?' · '+setupTxt(tests.find(t=>t.id===+x).setup):'');
const vSort=(v,a,b)=>v==='receiver'?(a==='mid'?-1:1)-(b==='mid'?-1:1):v==='facade'?GEOMS.findIndex(g=>g[0]===a)-GEOMS.findIndex(g=>g[0]===b):v==='material'?['none','plastic','foam','fabric'].indexOf(a)-['none','plastic','foam','fabric'].indexOf(b)
  :v==='tone'?byHz(a,b):v==='gap'||v==='angle'||v==='test'?(a==='none'?-1:b==='none'?1:a-b):String(a).localeCompare(b);
const vCol=(v,x,i)=>v==='receiver'?COL[x]:v==='tone'?keyCol(x):v==='facade'?gcol(x):v==='material'?(MATCOL[x==='none'?'':x]||'#C9C4B8'):SPKCOLS[i%SPKCOLS.length];
/* every value a filter can take, from the saved tests */
function chartValues(v){const out=new Set();for(const t of tests)for(const k of(v==='tone'?keysOf(t):[null]))out.add(vOf(t,v,k));return[...out].sort((a,b)=>vSort(v,a,b))}
/* one record per reading that passes: {tone, facade, material, gap, angle, test, v}; plus what was left out and why */
function chartRecords(c){const out=[],skip={bare:0,nobare:0,ex:0,refs:{}},f=c.f||CHF(),ok=(v,x)=>!(f[v]&&f[v].length)||f[v].includes(x);
  for(const t of tests){if(!['facade','material','gap','angle','src'].every(v=>ok(v,vOf(t,v))))continue;
    if((c.ex||[]).includes(t.id)){skip.ex++;continue}   /* tests you left out */
    let base=null;if(c.y==='red'){if(t.setup.geometry==='bare'){skip.bare++;continue}const b=bareFor(t);if(!b){skip.nobare++;continue}const rk2=refKind(t,b);skip.refs[rk2]=(skip.refs[rk2]||0)+1;base={};
      for(const r of b.rows)(base[rk(r)+'/'+r.mic]=base[rk(r)+'/'+r.mic]||[]).push(r.level);for(const k in base)base[k]=base[k].reduce((a,v)=>a+v,0)/base[k].length}
    const R=t.rows.filter(r=>ok('tone',String(rk(r))));
    const both=c.y!=='drop'&&(c.x==='receiver'||c.by==='receiver');   /* the receiver is a variable: keep both */
    const put=(k,v,m)=>out.push({receiver:m||c.rec,tone:String(k),facade:vOf(t,'facade'),material:vOf(t,'material'),gap:vOf(t,'gap'),angle:vOf(t,'angle'),test:String(t.id),v});
    if(c.y==='drop'){for(const r of R)if(r.mic==='mid'){const q=R.find(x=>x.mic==='far'&&rk(x)===rk(r)&&x.round===r.round);if(q)put(rk(r),r.level-q.level)}}
    else for(const r of R)if(both||r.mic===c.rec){const v=c.y==='above'?r.level-r.noise:c.y==='level'?r.level:(base[rk(r)+'/'+r.mic]!=null?base[rk(r)+'/'+r.mic]-r.level:null);if(v!=null)put(rk(r),v,r.mic)}}
  return{recs:out,skip}}
function buildChart(){const c=st.chart,{recs,skip}=chartRecords(c);if(!recs.length)return{b:{none:'Nothing matches: loosen the filters'+(c.y==='red'?' (reduction needs a reference: a bare test at the same spacers, or a straight plastic one)':'')},recs,skip};
  const xs=[...new Set(recs.map(r=>r[c.x]))].sort((a,b)=>vSort(c.x,a,b)),ser=c.by==='none'?['all']:[...new Set(recs.map(r=>r[c.by]))].sort((a,b)=>vSort(c.by,a,b));
  const X=(x,i)=>c.x==='gap'?+x/10:i,mean=a=>a.reduce((s,v)=>s+v,0)/a.length,strands=[],autos=[],legend=[];
  ser.forEach((sv,si)=>{const col=c.by==='none'?'#F2F1EC':vCol(c.by,sv,si);let cur=null,n=0;
    xs.forEach((x,xi)=>{if((c.hide||[]).includes(x+'|'+sv))return;   /* a hidden point: the line runs past it */
      const vs=recs.filter(r=>r[c.x]===x&&(c.by==='none'||r[c.by]===sv)).map(r=>r.v);if(!vs.length){cur=null;return}n+=vs.length;
      if(c.stat==='sd'&&vs.length<2){cur=null;return}   /* a spread needs two readings or more */
      const v=c.stat==='sd'?Math.sqrt(vs.reduce((s2,x)=>s2+(x-mean(vs))**2,0)/(vs.length-1)):mean(vs);if(!cur){cur=[];strands.push(cur)}cur.push([X(x,xi),v,si,col,{x,sv,n:vs.length}]);
      const key=x+'|'+sv,lk={...(c.lookAll||{}),...((c.look||{})[key]||{})};
      if(c.nolabels&&((c.look||{})[key]||{}).label!==true)lk.label=false;   /* labels off for the chart, unless you turned this one back on */
      if(c.vals||(c.look||{})[key])autos.push({grp:'s'+si,nonum:true,key,look:lk,col:c.by==='none'?null:col,at:[X(x,xi),v,si],txt:`${v.toFixed(1)} dB${c.stat==='sd'?' spread':''} · n ${vs.length}`})});
    if(c.by!=='none')legend.push([col,`${vName(c.by,sv)} · n ${n}`])});
  /* values you typed in: hollow squares, never joined to the measured lines or averaged with them */
  const hand=(c.manual||[]).map((m,i)=>({m,i})).filter(({m})=>m.xv===c.x&&xs.includes(m.x)&&(c.by==='none'||m.bv===c.by));
  const pts0=strands.flat().concat(hand.map(({m})=>[X(m.x,xs.indexOf(m.x)),m.v,0]));if(!pts0.length)return{b:{none:'Every point is hidden: bring some back in the panel'},recs,skip};
  const rng=ranges(pts0);rng.x=c.x==='gap'?[X(xs[0]),X(xs[xs.length-1])]:[0,Math.max(1,xs.length-1)];if(xs.length===1)rng.x=[-1,1];
  if(c.y==='red'||c.y==='drop'||c.stat==='sd'){rng.y[0]=Math.min(0,rng.y[0])}rng.y[1]+=(rng.y[1]-rng.y[0])*.3;rng.z=ser.length>1?[0,ser.length-1]:[-1,1];
  const zm=(rng.z[0]+rng.z[1])/2,extra=[];
  (c.notes||[]).forEach((n,i)=>extra.push({kind:'note',nonum:true,noteIdx:i,at:[n.x,n.y,zm],txt:n.text||'Note'}));
  hand.forEach(({m,i})=>{const si=c.by==='none'?0:ser.indexOf(m.sv);extra.push({kind:'hand',nonum:true,handIdx:i,at:[X(m.x,xs.indexOf(m.x)),m.v,si>=0?si:zm],txt:`${m.label?m.label+' · ':''}${(+m.v).toFixed(1)} dB · by hand`})});
  let sel=null;if(st.selPt){const S=strands.flat().find(p=>p[4]&&p[4].x===st.selPt.x&&p[4].sv===st.selPt.sv);if(S)sel=S}
  /* lines you drew between two points, labelled with the difference (second minus first) */
  const byKey=new Map(strands.flat().filter(p=>p[4]&&p[4].x!=null).map(p=>[p[4].x+'|'+p[4].sv,p]));
  const links=(c.links||[]).map((l,i)=>{const A=byKey.get(l.a),B=byKey.get(l.b);return A&&B?{A,B,i,dv:B[1]-A[1],l}:null}).filter(Boolean);
  const b={merged:true,cat:true,xvar:c.x,xk:xs,strands,rng,autos,extra,sel,links,find:()=>null,markTxt:()=>'',xl:xs.map(x=>vName(c.x,x)),xt:c.x==='gap'?xs.map(x=>[X(x),vName('gap',x)]):null,
    zlab:ser.length>1?ser.map(sv=>vName(c.by,sv)):['','',''],legend:legend.length?legend:null,
    ax:{x:VARS[c.x].toUpperCase(),y:(c.stat==='sd'?'SPREAD (SD) OF ':'')+YS[c.y].toUpperCase()+(c.y==='drop'||c.x==='receiver'||c.by==='receiver'?'':' · '+(c.rec==='mid'?'MIDDLE':'FAR'))+' dB',z:c.by==='none'?'':VARS[c.by].toUpperCase()}};
  return{b,recs,skip}}
const chartSub=c=>`${YS[c.y]}${c.y==='drop'||c.x==='receiver'||c.by==='receiver'?'':' at the '+(c.rec==='mid'?'middle':'far')+' receiver'} · across ${VARS[c.x].toLowerCase()} · ${c.by==='none'?'one line':'a line per '+VARS[c.by].toLowerCase()} · each point = ${c.stat==='sd'?'spread (standard deviation)':'average'} of its n readings`;
const AGGNAME={byfacade:'Across façades',bysetup:'Façade ranking',bygap:'Across gaps'};
function overlayT(){if(st.ui==='build'){const{b}=buildChart();return{id:0,_merged:b,_title:st.chartName||'New chart',_desc:'',_sub:st.chart.hideSub?'':(st.chart.desc||'').trim()||chartSub(st.chart),setup:{geometry:'bare',gap:0},rows:[],readings:[]}}
  if(isAgg()){const b=buildAgg(),T=shownTests();return{id:0,_merged:b,_title:st.gname||AGGNAME[st.map],_desc:st.gname?st.gdesc:'',_sub:T.length+' tests summed up · '+(st.measure==='red'?'reduction vs bare':'dB above background'),setup:{geometry:'bare',gap:0},rows:[],readings:[]}}
  const T=shownTests(),parts=T.map(t=>({t,b:built(t)})).filter(x=>!x.b.none),legend=new Map();
  const ocol=(t,i)=>st.ocol==='material'?[MATCOL[matOf(t)]||'#C9C4B8',matOf(t)?name(MATS,matOf(t)):'Bare']:st.ocol==='test'?[SPKCOLS[i%SPKCOLS.length],tag(t)+' · '+setupTxt(t.setup)]:[gcol(t.setup.geometry),name(GEOMS,t.setup.geometry)];
  const strands=[],byF=st.oz==='facade'&&st.map!=='phase',layers=byF?GEOMS.filter(([k])=>parts.some(x=>x.t.setup.geometry===k)):null;
  /* with Z = façade, every test sits at its façade's depth; the layer's mean curve per series (receiver, or tone in Down the corridor) joins the next layer's */
  const lay=new Map();
  parts.forEach(({t,b},i)=>{const[c,l]=ocol(t,i);if(!legend.has(l))legend.set(l,{c,su:st.ocol==='material'?null:t.setup});const zi=byF?layers.findIndex(g=>g[0]===t.setup.geometry):0;
    for(const S of b.strands){const N=S.map(p=>[p[0],p[1],byF?zi:p[2],p[4]&&p[4].mic==='mid'&&st.mics.length>1&&st.map!=='decay'?tint(c,FARMIX):c,p[4]]);N.closed=S.closed;strands.push(N);
      if(byF)for(const p of N){const sk=st.map==='decay'?p[4].k:p[4].mic,ok=st.map==='sweep'?p[0]:st.map==='decay'?p[4].mic:p[4].k;
        const L=lay.get(zi)||new Map();lay.set(zi,L);const S2=L.get(sk)||{col:p[3],closed:S.closed,pts:new Map()};L.set(sk,S2);
        const q=S2.pts.get(ok)||{x:0,y:0,n:0};q.x+=p[0];q.y+=p[1];q.n++;S2.pts.set(ok,q)}}});
  let b;if(!strands.length)b={none:'Nothing to draw for these tests'};
  else{const f=parts[0].b,pts=strands.flat(),rng=ranges(pts);if(f.polar){const Rm=Math.max(...parts.map(x=>x.b.rng.x[1]));rng.x=[-Rm,Rm];rng.y=[-Rm,Rm];rng.z=[Math.min(...parts.map(x=>x.b.rng.z[0])),Math.max(...parts.map(x=>x.b.rng.z[1]))]}
    if(st.map==='sweep')rng.x=[0,Math.max(...parts.map(x=>x.b.rng.x[1]))];
    const both=st.map!=='phase'&&st.mics.length>1&&st.map!=='decay';
    let surf=null,zlab=null;
    if(byF){rng.z=layers.length>1?[0,layers.length-1]:[-1,1];zlab=layers.map(g=>g[1]);surf=[];
      for(let zi=0;zi<layers.length-1;zi++){const A=lay.get(zi),B=lay.get(zi+1);if(!A||!B)continue;
        for(const[sk,a]of A){const c=B.get(sk);if(!c)continue;const keys=[...a.pts.keys()].filter(k=>c.pts.has(k));if(keys.length<2)continue;
          const line=(S,z)=>keys.map(k=>{const q=S.pts.get(k);return[q.x/q.n,q.y/q.n,z,S.col]});surf.push({A:line(a,zi),B:line(c,zi+1),closed:a.closed})}}}
    b={merged:true,strands,rng,ax:f.ax,autos:[],find:()=>null,markTxt:()=>'',polar:f.polar?{...f.polar,n:Math.max(...parts.map(x=>x.b.polar.n)),labels:parts.reduce((a,x)=>x.b.polar.n>a.length?x.b.polar.labels:a,[]),keys:parts.reduce((a,x)=>x.b.polar.n>a.length?x.b.polar.keys:a,[]),ang:i=>Math.PI/2-i/Math.max(...parts.map(x=>x.b.polar.n))*2*Math.PI}:null,
      xl:parts.reduce((a,x)=>x.b.xl&&x.b.xl.length>(a||[]).length?x.b.xl:a,null),xk:parts.reduce((a,x)=>x.b.xk&&x.b.xk.length>(a||[]).length?x.b.xk:a,null),xvar:f.xvar,xt:f.xt||null,zl:parts.reduce((a,x)=>x.b.zl&&x.b.zl.length>(a||[]).length?x.b.zl:a,null),
      legend:[...legend].map(([l,v])=>[v.c,l,v.su]).concat(both?[['#D8D7D2','lighter = middle receiver']]:[]),surf,zlab}
    if(byF)b.ax={...b.ax,z:'FAÇADE'}}
  return{id:0,_merged:b,_title:st.gname||'Overlay',_desc:st.gname?st.gdesc:'',_sub:T.length+' tests · '+{facade:'colour by façade',material:'colour by material',test:'colour by test'}[st.ocol],setup:{geometry:'bare',gap:0},rows:[],readings:[]}}
const ovMode=()=>big==null&&(st.layout==='overlay'||isAgg()||st.ui==='build');
const curT=()=>big!=null?tests.find(x=>x.id===big):ovMode()?overlayT():null;

/* ---------------------------------------------------------------- the façade plan, as drawn on the surface page: the corridor
   from above, both walls wearing the tested façade (profiles as in surface-page.js), the gap, the speaker and both receivers.
   Mm to scale. The angle between the façades is not drawn there either, so it is only in the caption */
const FAR_MM=415,MID_MM=205,WALL_MM=24;
function recessMM(g,x){if(x<0||x>FAR_MM)return 0;const t=x/FAR_MM;
  switch(g){case'zigzag':{const p=((x/30)%1+1)%1;return 9*Math.abs(2*p-1)}case'wave':return 4.5+4.5*Math.sin(2*Math.PI*x/40);
    case'convex':return 12*(1-Math.sin(Math.PI*t));case'concave':return 12*Math.sin(Math.PI*t);default:return 0}}
function drawPlan(ctx,x0,y0,w,h,su,o,col,small){const lt=o.bg==='white'||o.bg==='clearlt',INK=lt?'#111114':'#F2F1EC',half=su.gap/2,span=half+12+WALL_MM,L=FAR_MM+34;
  if(lt&&(col==='#F2F1EC'||col==='#C9C4B8'))col='#55545a';
  const sc=Math.min(w/L,h/(2*span)),X=mm=>x0+(w-L*sc)/2+(mm+30)*sc,Y=mm=>y0+h/2+mm*sc,sy=(x,sd)=>sd*(half+(su.geometry==='bare'?0:recessMM(su.geometry,x)));
  ctx.save();const r=rnd(su.gap*31+su.geometry.length*7+(su.material||'').length),ds=Math.max(1,Math.round(o.pr*.9));
  /* the wall bodies in mist, denser at the face */
  ctx.globalCompositeOperation=lt?'multiply':'lighter';ctx.fillStyle=col;const nG=small?500:1600;
  for(const sd of[-1,1])for(let i=0;i<nG;i++){const x=r()*FAR_MM,d=Math.pow(r(),1.6)*WALL_MM;ctx.globalAlpha=.08+.4*(1-d/WALL_MM);ctx.fillRect(X(x),Y(sy(x,sd)+sd*d),ds,ds)}
  /* the faces as clean lines */
  ctx.globalCompositeOperation='source-over';ctx.globalAlpha=.95;ctx.strokeStyle=col;ctx.lineWidth=Math.max(1,o.pr*(small?.8:1.1));ctx.lineJoin='round';
  for(const sd of[-1,1]){ctx.beginPath();for(let x=0;x<=FAR_MM;x+=1.5){const yy=Y(sy(x,sd));x?ctx.lineTo(X(x),yy):ctx.moveTo(X(x),yy)}ctx.stroke()}
  /* speaker at the open end, receivers on the axis */
  ctx.fillStyle=INK;ctx.globalAlpha=.9;const ss=Math.max(3*o.pr,5*sc);ctx.beginPath();ctx.moveTo(X(-4),Y(0));ctx.lineTo(X(-4)-ss*1.2,Y(0)-ss);ctx.lineTo(X(-4)-ss*1.2,Y(0)+ss);ctx.closePath();ctx.fill();
  for(const m of[MID_MM,FAR_MM]){ctx.beginPath();ctx.arc(X(m),Y(0),Math.max(1.6*o.pr,2.4*sc),0,7);ctx.fill()}
  if(!small&&w>140*o.pr){const fz=Math.max(8*o.pr,w*.045);ctx.font=`${fz}px "Space Grotesk",sans-serif`;ctx.textAlign='center';ctx.globalAlpha=.7;
    ctx.fillText('mid',X(MID_MM),Y(0)-fz*.7);ctx.fillText('far',X(FAR_MM)-fz*.4,Y(0)-fz*.7)}
  ctx.restore()}

/* ---------------------------------------------------------------- X-axis icons: a small drawing per category, centred at (x, y),
   about s wide. Façades: their wall profile (as on the surface page). Materials: a swatch (solid, dotted, woven). Gaps: two walls
   that far apart. Tones: a wave that gets busier as the tone rises. Receivers: the speaker and a dot at that distance */
/* line pictograms for the city sounds, drawn in a 24 × 24 box (stroked, round ends) */
const SND_ICON={
  machinery:['M12 8.5a3.5 3.5 0 1 0 .01 0','M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1','M12 5.5a6.5 6.5 0 1 0 .01 0'],
  train:['M7 3h10a3 3 0 0 1 3 3v9a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3z','M4 11h16M8 14.5h.01M16 14.5h.01','M8 22l2-4M16 22l-2-4'],
  datacenter:['M4 3h16v5H4zM4 10h16v5H4zM4 17h16v4H4z','M7 5.5h.01M7 12.5h.01M7 19h.01','M11 5.5h6M11 12.5h6M11 19h6'],
  traffic:['M5 16V12l2-5h10l2 5v4z','M5 12h14','M8.5 16a1.6 1.6 0 1 0 .01 0M15.5 16a1.6 1.6 0 1 0 .01 0','M3 16h2M19 16h2'],
  water:['M2 8c2 0 2-2 4-2s2 2 4 2 2-2 4-2 2 2 4 2 2-2 4-2','M2 13c2 0 2-2 4-2s2 2 4 2 2-2 4-2 2 2 4 2 2-2 4-2','M2 18c2 0 2-2 4-2s2 2 4 2 2-2 4-2 2 2 4 2 2-2 4-2'],
  talking:['M3 4h11v7H8l-3 3v-3H3z','M10 13v2h6l3 3v-3h2V8h-5'],
  lake:['M8 10a4 4 0 0 1 8 0','M12 3v2M5 6l1.4 1.4M19 6l-1.4 1.4','M3 14c3-1 6-1 9 0s6 1 9 0','M3 18c3-1 6-1 9 0s6 1 9 0'],
  kids:['M8 4.5a2 2 0 1 0 .01 0','M8 8v6M5 10h6M6 20l2-6 2 6','M17 7a1.6 1.6 0 1 0 .01 0','M17 10v4.5M15 11.5h4M15.5 20l1.5-5.5 1.5 5.5'],
  leaves:['M5 19C5 10 11 5 20 4c0 9-5 15-15 15z','M5 19l9-9'],
  birds:['M3 13c3 0 5-2 6-5 1 3 3 4 5 4l4-3 3 1-3 2c-1 4-5 6-9 6-3 0-5-2-6-5z','M17.5 10.5h.01'],
  birdsgen:null};
SND_ICON.birdsgen=SND_ICON.birds;
const SND_SHORT={machinery:'Machinery',train:'Train',datacenter:'Data center',traffic:'Traffic',water:'Shore',talking:'Talking',lake:'Lake',kids:'Kids',leaves:'Leaves',birds:'Birds',birdsgen:'Birds'};
function drawIcon(ctx,v,k,x,y,s,o,ink,one){if(v==='setup'){v='facade';k=String(k).split('|')[0]}const h=s*.42;ctx.save();ctx.lineWidth=Math.max(1.2,1.4*o.pr);ctx.lineJoin=ctx.lineCap='round';
  if(v==='facade'){const c=one||gcol(k);ctx.strokeStyle=c;ctx.beginPath();for(let i=0;i<=60;i++){const xx=i/60*FAR_MM,r=k==='bare'||k==='straight'?0:recessMM(k,xx);const px=x-s/2+i/60*s,py=y-h/2+r/12*h;i?ctx.lineTo(px,py):ctx.moveTo(px,py)}ctx.stroke();
    ctx.globalAlpha=.35;ctx.beginPath();ctx.moveTo(x-s/2,y+h/2);ctx.lineTo(x+s/2,y+h/2);ctx.stroke()}
  else if(v==='material'){const c=one||MATCOL[k==='none'?'':k]||ink,w=s*.7,x0=x-w/2,y0=y-h/2;ctx.strokeStyle=ctx.fillStyle=c;ctx.strokeRect(x0,y0,w,h);
    if(k==='plastic'){ctx.globalAlpha=.85;ctx.fillRect(x0,y0,w,h)}
    else if(k==='foam'){for(let i=0;i<5;i++)for(let j=0;j<3;j++){ctx.beginPath();ctx.arc(x0+(i+.5)*w/5,y0+(j+.5)*h/3,Math.max(1,h*.09),0,7);ctx.fill()}}
    else if(k==='fabric'){ctx.beginPath();for(let i=1;i<6;i++){ctx.moveTo(x0+i*w/6,y0);ctx.lineTo(x0+i*w/6,y0+h)}for(let j=1;j<3;j++){ctx.moveTo(x0,y0+j*h/3);ctx.lineTo(x0+w,y0+j*h/3)}ctx.stroke()}
    else{ctx.setLineDash([2*o.pr,2*o.pr]);ctx.strokeRect(x0,y0,w,h)}}
  else if(v==='gap'){const g=Math.min(1,(+k)/150),half=s*.08+g*s*.32;ctx.fillStyle=ink;ctx.fillRect(x-half-s*.1,y-h/2,s*.1,h);ctx.fillRect(x+half,y-h/2,s*.1,h)}
  else if(v==='tone'&&SND_ICON[String(k).split('+')[0]]&&window.Path2D){   /* a city sound: its pictogram, in its colour */
    const ids=String(k).split('+'),c=one||keyCol(k),box=s*.62,sc=box/24;ctx.save();ctx.translate(x-box/2,y-box/2);ctx.scale(sc,sc);ctx.strokeStyle=c;ctx.lineWidth=Math.max(1.3,1.5*o.pr)/sc;
    for(const d of SND_ICON[ids[0]])ctx.stroke(new Path2D(d));ctx.restore();
    if(ids.length>1){ctx.fillStyle=c;ctx.font=`700 ${s*.3}px "Space Grotesk",sans-serif`;ctx.textAlign='left';ctx.fillText('+',x+box/2+s*.02,y-box*.2)}}
  else if(v==='tone'){const i=FREQS.indexOf(+k),hz=sndHz(k),cyc=i>=0?i+1:hz?1+Math.round(Math.max(0,Math.min(1,Math.log(hz/100)/Math.log(40)))*4):1,c=one||keyCol(k);ctx.strokeStyle=c;ctx.beginPath();for(let j=0;j<=60;j++){const px=x-s/2+j/60*s,py=y-Math.sin(j/60*cyc*2*Math.PI)*h/2;j?ctx.lineTo(px,py):ctx.moveTo(px,py)}ctx.stroke()}
  else if(v==='receiver'){const d=k==='mid'?.5:1;ctx.fillStyle=ink;ctx.beginPath();ctx.moveTo(x-s/2,y);ctx.lineTo(x-s/2+h*.6,y-h*.4);ctx.lineTo(x-s/2+h*.6,y+h*.4);ctx.closePath();ctx.fill();
    ctx.globalAlpha=.4;ctx.strokeStyle=ink;ctx.beginPath();ctx.moveTo(x-s/2+h*.7,y);ctx.lineTo(x+s/2,y);ctx.stroke();ctx.globalAlpha=1;ctx.fillStyle=one||COL[k]||ink;ctx.beginPath();ctx.arc(x-s/2+h*.7+(s-h*.7)*d,y,Math.max(2,h*.22),0,7);ctx.fill()}
  else{ctx.restore();return false}
  ctx.restore();return true}

/* text broken into lines no wider than maxW (whole words; a single long word stays on its own line) */
function wrapText(ctx,t,maxW){if(!maxW)return[t];const out=[];let line='';for(const w of String(t).split(' ')){const tr=line?line+' '+w:w;if(line&&ctx.measureText(tr).width>maxW){out.push(line);line=w}else line=tr}if(line)out.push(line);return out}
/* backgrounds: black, white, or one of the palette's colours (text and icons go white on those) */
/* transparent pictures: 'clear' expects a dark background behind them (white text, glowing lines), 'clearlt' a light one (ink) */
const isClr=bg=>bg==='clear'||bg==='clearlt';
const BGC={black:'#000',white:'#fff',blue:'#19398E',lightblue:'#7A90C4',orange:'#D97B42'};

/* ---------------------------------------------------------------- drawing */
const FILTER=(()=>{try{return'filter' in document.createElement('canvas').getContext('2d')}catch(e){return false}})();
const sprite=(()=>{const c=document.createElement('canvas');c.width=c.height=64;const g=c.getContext('2d'),gr=g.createRadialGradient(32,32,0,32,32,32);
  gr.addColorStop(0,'rgba(255,255,255,1)');gr.addColorStop(.4,'rgba(255,255,255,.35)');gr.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=gr;g.fillRect(0,0,64,64);return c})();
const spriteDk=(()=>{const c=document.createElement('canvas');c.width=c.height=64;const g=c.getContext('2d'),gr=g.createRadialGradient(32,32,0,32,32,32);
  gr.addColorStop(0,'rgba(20,20,24,1)');gr.addColorStop(.4,'rgba(20,20,24,.35)');gr.addColorStop(1,'rgba(20,20,24,0)');g.fillStyle=gr;g.fillRect(0,0,64,64);return c})();
let offC=null;const off=(w,h)=>{if(!offC)offC=document.createElement('canvas');if(offC.width!==w||offC.height!==h){offC.width=w;offC.height=h}return offC};
const rnd=seed=>()=>{seed|=0;seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
/* a smooth curve through the points (Catmull-Rom), n steps per span */
function splineC(P,n){if(P.length<3)return P;const m=P.length,out=[];
  for(let i=0;i<m;i++){const p0=P[(i-1+m)%m],p1=P[i],p2=P[(i+1)%m],p3=P[(i+2)%m];
    for(let j=0;j<n;j++){const t=j/n,t2=t*t,t3=t2*t,f=(a,b,c,d)=>.5*(2*b+(-a+c)*t+(2*a-5*b+4*c-d)*t2+(-a+3*b-3*c+d)*t3);
      out.push([f(p0[0],p1[0],p2[0],p3[0]),f(p0[1],p1[1],p2[1],p3[1]),f(p0[2],p1[2],p2[2],p3[2]),p1[3]])}}
  out.push(out[0]);return out}
function spline(P,n){if(P.length<3||n<2)return P;const out=[];
  for(let i=0;i<P.length-1;i++){const p0=P[Math.max(0,i-1)],p1=P[i],p2=P[i+1],p3=P[Math.min(P.length-1,i+2)];
    for(let j=0;j<n;j++){const t=j/n,t2=t*t,t3=t2*t,f=(a,b,c,d)=>.5*(2*b+(-a+c)*t+(2*a-5*b+4*c-d)*t2+(-a+3*b-3*c+d)*t3);
      out.push([f(p0[0],p1[0],p2[0],p3[0]),f(p0[1],p1[1],p2[1],p3[1]),f(p0[2],p1[2],p2[2],p3[2]),p1[3]])}}
  out.push(P[P.length-1]);return out}

/* draws test t into ctx (W × H device pixels). o: {pr: pixels per css px, bg: 'black'|'white'|'clear', axes, cam}.
   On white the lines are ink and everything darkens (multiply) instead of adding light */
/* how many lines sit under the title (description, then the graph's own text), to keep the filled chart below them */
function subLines(t){if(st.ui==='build'){const c=st.chart;return c.hideSub?0:(((c.desc||'').trim())||'x').split('\n').length}
  const ed=vxFor(t);return(ed.hideSub?0:(((ed.desc||'').trim())||'x').split('\n').length)+(t._desc?Math.ceil(t._desc.length/58):0)}
function draw(ctx,W,H,t,o){const cam=o.cam||st;ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.globalCompositeOperation='source-over';ctx.globalAlpha=1;ctx.filter='none';
  ctx.clearRect(0,0,W,H);const lt=o.bg==='white'||o.bg==='clearlt',BG=o.bg==='clearlt'?'#fff':BGC[o.bg]||'#000',CB=!!BGC[o.bg]&&o.bg!=='black'&&o.bg!=='white',PLATE=BG,
    ADD=lt?'multiply':CB?'source-over':'lighter',INK=lt?'#111114':CB?'#FFFFFF':'#F2F1EC';if(!isClr(o.bg)){ctx.fillStyle=BG;ctx.fillRect(0,0,W,H)}
  /* on a coloured background, a colour too close to it is drawn white so it never disappears */
  const vis=c=>{if(!CB||!c||c[0]!=='#')return c;const q=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)),A=q(c),B=q(BG);return Math.hypot(A[0]-B[0],A[1]-B[1],A[2]-B[2])<95?'#FFFFFF':c};
  const axTitle=(key,txt,x,y,rot)=>{if((st.axHide||{})[key])return;const T=((st.axTxt||{})[key]||'').trim(),s2=T||txt,off=(st.axOff||{})[key]||[0,0];x+=off[0]*fs;y+=off[1]*fs;
    ctx.save();ctx.globalAlpha=.9;ctx.translate(x,y);if(rot)ctx.rotate(rot);ctx.fillText(s2,0,0);ctx.restore();
    const w=ctx.measureText(s2).width,h=fs*.85;if(o.out){o.out.fs=fs;(o.out.axes=o.out.axes||[]).push(rot?{key,x:x-h/2,y:y-w/2,w:h,h:w}:{key,x:x-w/2,y:y-h/2,w,h})}};
  const u=Math.min(W,H)/400,fs=Math.max(10*o.pr,11*u),b=t._merged||built(t);
  /* the frame: an even margin all round when the numbers sit inside it (grid, big view and pictures); otherwise room is kept
     on the left and below for the numbers outside it */
  const em=Math.round(fs*.9),fr=!o.axes?{x:0,y:0,w:W,h:H}:st.grid&&o.full?{x:em,y:em,w:W-2*em,h:H-2*em}:{x:fs*2.9,y:fs*.7,w:W-fs*2.9-fs*.7,h:H-fs*.7-fs*2.4};
  if(b.none){ctx.fillStyle='#77767A';ctx.font=`${fs}px "Space Grotesk",sans-serif`;ctx.textAlign='center';ctx.fillText(b.none,fr.x+fr.w/2,fr.y+fr.h/2)}
  else{const rg=rangesFor(b),nx=v=>(v-rg.x[0])/(rg.x[1]-rg.x[0])*2-1,ny=v=>(v-rg.y[0])/(rg.y[1]-rg.y[0])*2-1,nz=v=>((v-rg.z[0])/(rg.z[1]-rg.z[0])*2-1)*st.depth;
    /* the box is stretched wide on a wide frame (not for rings, which stay round), and sized so all its corners fit at any angle */
    const cyw=Math.cos(cam.yaw),syw=Math.sin(cam.yaw),cp=Math.cos(cam.pitch),sp=Math.sin(cam.pitch),XS=!b.polar&&fr.w>fr.h*1.15?1.35:1;
    /* a flat, front-on chart sits in the space left once the Y numbers and title (left), the title block (top) and the X names (below) have room */
    const FLAT=o.full&&o.axes&&!b.polar&&st.depth===0&&Math.abs(cam.yaw)<.01&&Math.abs(cam.pitch)<.01,
      TP=FLAT?fs*(2.9+subLines(t)*.95):0,IN=FLAT?{x:fr.x+fs*4.4,y:fr.y+TP,w:fr.w-fs*5.4,h:fr.h-TP-fs*((b.cat||b.xvar)&&(st.xlab==='slant'||st.xlab==='icon')?5.6:2.6)}:fr,cx=IN.x+IN.w/2,cy=IN.y+IN.h/2;
    const raw=(x,y,z)=>{x*=XS;const x1=x*cyw+z*syw,z1=-x*syw+z*cyw,y1=y*cp-z1*sp,z2=y*sp+z1*cp,k=3.4/(3.4+z2);return[x1*k,y1*k]};
    let ex=.1,ey=.1;for(const a of[-1,1])for(const c of[-1,1])for(const d of[-1,1]){const q=raw(a,c,d*st.depth);ex=Math.max(ex,Math.abs(q[0]));ey=Math.max(ey,Math.abs(q[1]))}
    const R=FLAT?Math.min(IN.w*.5/ex,IN.h*.5/ey)*(cam.zoom||1):(b.polar&&st.xlab==='icon'&&o.full?.82:1)*Math.min(fr.w*(o.full?.45:.46)/ex,fr.h*(o.full?((b.cat||b.xvar)&&(st.xlab==='slant'||st.xlab==='icon')?.36:.43):.46)/ey)*(cam.zoom||1);
    /* "fill the frame": a flat, front-on chart stretched edge to edge, leaving room for the title and the numbers on the border */
    const FILL=st.gfill&&!b.polar&&st.depth===0&&Math.abs(cam.yaw)<.01&&Math.abs(cam.pitch)<.01;
    const sl=FILL?subLines(t):0,fx0=fr.x+fs*4.2,fx1=fr.x+fr.w-fs*((b.cat||b.xvar)&&(st.xlab==='slant'||st.xlab==='icon')?2.8:1.2),fy0=fr.y+fs*(2.9+sl*.95),fy1=fr.y+fr.h-fs*(b.cat||b.xvar?(st.xlab==='text'?2.6:st.xlab==='slant'?5.4:6):2.6);
    const P=FILL?([x,y,z,c])=>[(fx0+fx1)/2+x*(fx1-fx0)/2,(fy0+fy1)/2-y*(fy1-fy0)/2,.7,c]:([x,y,z,c])=>{x*=XS;const x1=x*cyw+z*syw,z1=-x*syw+z*cyw,y1=y*cp-z1*sp,z2=y*sp+z1*cp,k=3.4/(3.4+z2);return[cx+x1*k*R,cy-y1*k*R,Math.max(0,Math.min(1,(1.7-z2)/3.4)),c]};
    const n=b.cat?1:st.map==='phase'?3:14,   /* categories: straight lines, no curve between them */
      L3=b.strands.map(s=>(s.closed?splineC:spline)(s.map(p=>[nx(p[0]),ny(p[1]),nz(p[2]),p[3]]),n)),lines=L3.map(L=>L.map(P));
    ctx.save();ctx.beginPath();ctx.rect(fr.x,fr.y,fr.w,fr.h);ctx.clip();ctx.lineCap=ctx.lineJoin='round';
    /* segments grouped by colour and depth band: nearer = brighter and a little wider */
    const groups=new Map();
    for(const L of lines)for(let i=0;i<L.length-1;i++){const a=L[i],c=L[i+1],band=Math.min(4,Math.floor((a[2]+c[2])/2*5)),key=a[3]+'|'+band;
      let g=groups.get(key);if(!g){g={col:a[3],band,segs:[]};groups.set(key,g)}g.segs.push(a,c)}
    const stroke=(g2,wMul,aMul)=>{for(const g of groups.values()){const near=(g.band+.5)/5;g2.strokeStyle=lt&&g.col==='#F2F1EC'?'#111114':vis(g.col);g2.globalAlpha=Math.min(1,aMul*(.25+.75*near));
      g2.lineWidth=Math.max(.5,st.width*u*wMul*(.6+.7*near));g2.beginPath();let lx=NaN,ly=NaN;
      for(let i=0;i<g.segs.length;i+=2){const a=g.segs[i],c=g.segs[i+1];if(a[0]!==lx||a[1]!==ly)g2.moveTo(a[0],a[1]);g2.lineTo(c[0],c[1]);lx=c[0];ly=c[1]}g2.stroke()}};
    /* metric grid: the three back walls of the plot's box (whichever face away from you), with lines at round values and
       the numbers along the front edges, as in a 3D chart. Labels only in the big view and saved pictures */
    let gridLabels=null;
    if(st.grid&&b.polar){const G=b.polar,D=st.depth,Rn=rg.x[1],fmt=v=>(Math.round(v*10)/10)+'';
      const zb=D>0?(P([0,0,D])[2]<P([0,0,-D])[2]?D:-D):0,cyc=(r,z)=>{const a=[];for(let i=0;i<=96;i++){const q=i/96*2*Math.PI;a.push(P([r*Math.cos(q),r*Math.sin(q),z]))}return a};
      const nice=r=>{const e=Math.pow(10,Math.floor(Math.log10(r))),f=r/e;return(f<1.5?1:f<3.5?2:f<7.5?5:10)*e},sp=nice(Rn/4),TV=[];for(let r=sp;r<Rn*.999;r+=sp)TV.push(r);
      ctx.save();ctx.beginPath();ctx.rect(fr.x,fr.y,fr.w,fr.h);ctx.clip();ctx.globalCompositeOperation='source-over';ctx.strokeStyle=INK;
      const poly=(a,al,lw)=>{ctx.globalAlpha=al;ctx.lineWidth=Math.max(.5,lw*o.pr);ctx.beginPath();a.forEach((q,i)=>i?ctx.lineTo(q[0],q[1]):ctx.moveTo(q[0],q[1]));ctx.stroke()};
      const GS=st.gStr??1,GW=st.gW??1;if(st.gDash)ctx.setLineDash([4*o.pr*GW,4*o.pr*GW]);
      if(st.gH!==false)TV.forEach(r=>poly(cyc(r/Rn,zb),Math.min(1,.08*GS),.6*GW));poly(cyc(1,zb),Math.min(1,.22*Math.min(1.6,GS)),.8*GW);   /* light, so the rings stand out */
      if(st.gV!==false)for(let i=0;i<G.n;i++)poly([P([0,0,zb]),P([Math.cos(G.ang(i)),Math.sin(G.ang(i)),zb])],Math.min(1,(st.gVB?.32:.08)*GS),(st.gVB?1.7:.6)*GW);ctx.setLineDash([]);
      if(D>0){poly([P([0,0,-D]),P([0,0,D])],.35,.9);(b.zlab||b.zl||[]).forEach((_,i)=>poly(cyc(.03,nz(i)),.5,.9))}
      ctx.restore();
      if(o.full)gridLabels=()=>{ctx.save();const fz=fs*.62;ctx.font=`${fz}px "Space Grotesk",sans-serif`;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle=INK;
        const lab=(a,txt,al)=>{const q=P(a);ctx.globalAlpha=al;ctx.fillText(txt,q[0],q[1])};
        const ic=CB?'#FFFFFF':st.theme==='site'?INK:lt?'#19398E':'#7A90C4';
        if(st.xlab!=='none')for(let i=0;i<G.n;i++){const a=G.ang(i),k=G.keys?G.keys[i]:null;
          if(st.xlab==='icon'&&k!=null){const q=P([1.2*Math.cos(a),1.2*Math.sin(a),zb]),drew=drawIcon(ctx,'tone',k,q[0],q[1],fz*3.4,o,ic,ic);
            const ids=String(k).split('+'),sh=drew&&SND_SHORT[ids[0]]?[SND_SHORT[ids[0]],hzTag(k).replace(' · ','')]:[G.labels[i]];
            ctx.save();ctx.globalAlpha=.7;ctx.font=`${fz*.75}px "Space Grotesk",sans-serif`;sh.forEach((l,j)=>ctx.fillText(l,q[0],q[1]+fz*(drew?1.8+j*.9:0)));ctx.restore()}
          else lab([1.13*Math.cos(a),1.13*Math.sin(a),zb],G.labels[i],.75)}
        const a0=G.ang(0)-Math.PI/G.n;TV.forEach(r=>lab([r/Rn*Math.cos(a0),r/Rn*Math.sin(a0),zb],fmt(r+G.c0),.55));
        if(D>0&&(b.zlab||b.zl))(b.zlab||b.zl).forEach((rd,i)=>{const q=P([0,0,nz(i)]);ctx.globalAlpha=.7;ctx.fillText(b.zlab?rd:'R'+rd,q[0]+fz*(b.zlab?2.6:1.6),q[1])});
        ctx.font=`600 ${fz}px "Space Grotesk",sans-serif`;{const q=P([0,-1.24,zb]);axTitle('y','RADIUS · '+b.ax.y+(G.c0?' (centre '+G.c0+')':''),q[0],q[1])}
        if(D>0){const q=P([0,0,-zb]);axTitle('z','Z · '+b.ax.z,q[0]+fz*2.2,q[1]-fz*1.2)}ctx.restore()}}
    else if(st.grid){const D=st.depth,sw=st.map==='sweep',fmt=v=>Math.abs(v)>=100?Math.round(v)+'':(Math.round(v*10)/10)+'';
      const nice=r=>{const e=Math.pow(10,Math.floor(Math.log10(r))),f=r/e;return(f<1.5?1:f<3.5?2:f<7.5?5:10)*e};
      const tk=(lo,hi,n)=>{const st2=nice((hi-lo)/n),out=[];for(let v=Math.ceil(lo/st2-1e-9)*st2;v<=hi+1e-9;v+=st2)out.push(+v.toFixed(6));return out};
      const ints=(lo,hi)=>{const out=[];for(let v=Math.ceil(lo);v<=hi+1e-9;v++)out.push(v);return out};
      const cz=sw||st.map==='decay'||!!b.zlab,TX=b.xt?b.xt.map(x=>x[0]):sw||b.cat?ints(rg.x[0],rg.x[1]):tk(rg.x[0],rg.x[1],5),TY=tk(rg.y[0],rg.y[1],st.gN||5),TZ=cz?ints(rg.z[0],rg.z[1]):tk(rg.z[0],rg.z[1],4);
      const LX=v=>b.xt?(b.xt.find(x=>x[0]===v)||[0,fmt(v)])[1]:(sw||b.cat)&&b.xl?b.xl[v]:fmt(v),LZ=v=>b.zlab?(b.zlab[v]||''):cz&&b.zl?'R'+b.zl[v]:fmt(v);
      const far=(a,bb)=>P(a)[2]<P(bb)[2];   /* smaller = further from you */
      const zb=D>0?(far([0,0,D],[0,0,-D])?D:-D):0,yb=far([0,1,0],[0,-1,0])?1:-1,xb=far([1,0,0],[-1,0,0])?1:-1;
      const seg={v:[],h:[],z:[]},edge=[],ln=(a,c,e)=>(e===1?edge:seg[e||'z']).push(P(a),P(c));
      for(const v of TX){const x=nx(v);ln([x,-1,zb],[x,1,zb],'v');if(D>0)ln([x,yb,-D],[x,yb,D],'v')}
      for(const v of TY){const y=ny(v);ln([-1,y,zb],[1,y,zb],'h');if(D>0)ln([xb,y,-D],[xb,y,D],'h')}
      if(D>0)for(const v of TZ){const z=nz(v);ln([-1,yb,z],[1,yb,z],'z');ln([xb,-1,z],[xb,1,z],'z')}
      for(const[a,c]of[[[-1,-1,zb],[1,-1,zb]],[[1,-1,zb],[1,1,zb]],[[1,1,zb],[-1,1,zb]],[[-1,1,zb],[-1,-1,zb]]])ln(a,c,1);
      if(D>0)for(const[a,c]of[[[-1,yb,-D],[1,yb,-D]],[[-1,yb,D],[1,yb,D]],[[-1,yb,-D],[-1,yb,D]],[[1,yb,-D],[1,yb,D]],[[xb,-1,-D],[xb,1,-D]],[[xb,-1,D],[xb,1,D]],[[xb,1,-D],[xb,1,D]]])ln(a,c,1);
      ctx.save();ctx.beginPath();ctx.rect(fr.x,fr.y,fr.w,fr.h);ctx.clip();ctx.globalCompositeOperation='source-over';ctx.strokeStyle=INK;
      /* your grid settings: which lines, how strong, how thick, bold verticals, dashed */
      const GS=st.gStr??1,GW=st.gW??1;if(st.gDash)ctx.setLineDash([4*o.pr*GW,4*o.pr*GW]);
      for(const[L,al,lw]of[[st.gV!==false?seg.v:[],st.gVB?.32:.08,st.gVB?1.7:.6],[st.gH!==false?seg.h:[],.08,.6],[seg.z,.08,.6],[edge,.22,.8]]){if(!L.length)continue;
        ctx.globalAlpha=Math.min(1,al*(L===edge?Math.min(1.6,GS):GS));ctx.lineWidth=Math.max(.4,lw*GW*o.pr);ctx.beginPath();for(let i=0;i<L.length;i+=2){ctx.moveTo(L[i][0],L[i][1]);ctx.lineTo(L[i+1][0],L[i+1][1])}ctx.stroke()}
      ctx.setLineDash([]);
      /* the sound matrix's ruler: a dashed line every 20 dB of reduction = one layer quieter */
      const BL=(b.bands||[]).filter(v=>v>=rg.y[0]&&v<=rg.y[1]);
      if(BL.length){ctx.setLineDash([6*o.pr,5*o.pr]);ctx.globalAlpha=.55;ctx.lineWidth=Math.max(.8,o.pr);ctx.beginPath();
        for(const v of BL){const y=ny(v);for(const[a,c]of[[[-1,y,zb],[1,y,zb]]].concat(D>0?[[[xb,y,-D],[xb,y,D]]]:[])){const p1=P(a),p2=P(c);ctx.moveTo(p1[0],p1[1]);ctx.lineTo(p2[0],p2[1])}}ctx.stroke();ctx.setLineDash([])}
      ctx.restore();
      /* numbers and axis names go on after the trace, so it never hides them; they may sit just outside the frame */
      if(o.full)gridLabels=()=>{ctx.save();const fz=fs*.62,cx0=fr.x+fr.w/2,cy0=fr.y+fr.h/2;ctx.font=`${fz}px "Space Grotesk",sans-serif`;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle=INK;
        /* a label just outside the box: pushed away from the middle of the picture */
        const lab=(a,txt,al,push)=>{const q=P(a);let dx=q[0]-cx0,dy=q[1]-cy0;const d=Math.hypot(dx,dy)||1;ctx.globalAlpha=al;ctx.fillText(txt,q[0]+dx/d*fz*push,q[1]+dy/d*fz*push)};
        const zf=-zb||0;
        /* x numbers step out past the front edge, z numbers past the side edge, so the shared corner keeps both */
        const zo=D>0?zf*(1+.22/Math.max(D,.2)*.5):0;
        const xm=b.cat||b.xvar?st.xlab||'text':'text';
        TX.forEach((v,ti)=>{const tx=LX(v);if(xm==='none')return;if(xm==='text')return lab([nx(v),yb,zo],tx,.6,D>0?.5:1.3);
          const q=P([nx(v),yb,zo]),i=b.xt?b.xt.findIndex(x=>x[0]===v):v,key=b.xk?b.xk[i]:null;
          if(xm==='slant'){ctx.save();ctx.globalAlpha=.75;ctx.translate(q[0],q[1]+fz*1.1);ctx.rotate(-Math.PI/5);ctx.textAlign='right';ctx.textBaseline='middle';ctx.fillText(tx,0,0);ctx.restore();return}
          const ic=CB?'#FFFFFF':st.theme==='site'?INK:lt?'#19398E':'#7A90C4',drew=key!=null&&drawIcon(ctx,b.xvar,key,q[0],q[1]+fz*2.3,fz*4.4,o,ic,ic);   /* icon, with the name small under it */
          const ids=b.xvar==='tone'&&key!=null?String(key).split('+'):[],sh=drew&&ids.length&&SND_SHORT[ids[0]]?[SND_SHORT[ids[0]]+(ids.length>1?' +':''),hzTag(key).replace(' · ','')]:[tx];
          ctx.save();ctx.globalAlpha=.65;ctx.font=`${fz*(drew?.78:1)}px "Space Grotesk",sans-serif`;sh.forEach((l,j)=>ctx.fillText(l,q[0],q[1]+fz*(drew?4.3+j*.95:1.3)));ctx.restore()});TY.forEach(v=>lab([xb,ny(v),D>0?zf:0],fmt(v),.6,1.6));if(D>0)TZ.forEach(v=>lab([-xb*1.12,yb,nz(v)],LZ(v),.6,.5));
        if(BL.length){ctx.textAlign='left';ctx.globalAlpha=.85;for(const v of BL){const q=P([-1,ny(v),zb]);ctx.fillText(v?`${v/20} layer${v>20?'s':''} quieter (${v} dB)`:'bare (0 dB)',q[0]+fz*.6,q[1]-fz*.7)}ctx.textAlign='center'}
        ctx.font=`600 ${fz}px "Space Grotesk",sans-serif`;
        const lpos=(a,push)=>{const q=P(a);let dx=q[0]-cx0,dy=q[1]-cy0;const d=Math.hypot(dx,dy)||1;return[q[0]+dx/d*fz*push,q[1]+dy/d*fz*push]};
        {const p=lpos([0,yb,D>0?zo+(zo-zf)*1.8:0],D>0?.6:xm==='icon'?7.2:xm==='slant'?6.2:3.2);axTitle('x','X · '+b.ax.x,p[0],p[1])}
        if(D>0){const p=lpos([xb,0,zf],4.2);axTitle('y','Y · '+b.ax.y,p[0],p[1])}else{const q=P([-1,0,0]);axTitle('y','Y · '+b.ax.y,Math.max(fr.x+fz*1.4,q[0]-fz*4.6),q[1],-Math.PI/2)}
        if(D>0&&b.ax.z){const p=lpos([-xb*1.42,yb,0],.6);axTitle('z','Z · '+b.ax.z,p[0],p[1])}ctx.restore()}}
    /* haze: the trace blurred and drifted down-right */
    if(st.haze>0){const oc=off(W,H),g2=oc.getContext('2d');g2.setTransform(1,0,0,1,0,0);g2.globalCompositeOperation='source-over';g2.globalAlpha=1;g2.clearRect(0,0,W,H);
      g2.globalCompositeOperation=lt?'source-over':'lighter';g2.lineCap=g2.lineJoin='round';stroke(g2,5,.09);ctx.globalCompositeOperation=ADD;
      if(FILTER){ctx.filter=`blur(${Math.round(16*u)}px)`;ctx.globalAlpha=Math.min(1,st.haze);ctx.drawImage(oc,9*u,12*u);
        ctx.filter=`blur(${Math.round(5*u)}px)`;ctx.globalAlpha=Math.min(1,st.haze*.6);ctx.drawImage(oc,0,0);ctx.filter='none'}
      else{ctx.globalAlpha=Math.min(1,st.haze*.5);ctx.drawImage(oc,4*u,6*u)}}
    /* mist, as on the cover: thousands of one-pixel grains in 3D, packed on the trace, and dust blowing off it to the
       right and fading. Placed in data space, so it turns with the view; o.time moves the dust along (Drift) */
    if(st.mist>0){const r=rnd(t.id*131+3),all=L3.flat(),segs=[];L3.forEach(L=>{for(let i=0;i<L.length-1;i++)segs.push(L[i],L[i+1])});const np=segs.length/2,area=fr.w*fr.h/(o.pr*o.pr),N=Math.min(o.live?150000:600000,Math.round(st.mist*area*(o.live?.18:.3))),T=o.time||0;
      /* the grains go into a pixel buffer (alpha, and colour when not one colour), then onto the picture in one go */
      const ds=Math.max(1,Math.round(o.pr*st.grain)),x0=Math.floor(fr.x),y0=Math.floor(fr.y),bw=Math.ceil(fr.w),bh=Math.ceil(fr.h),A=new Float32Array(bw*bh),A0=A;
      const ink=c=>lt&&c==='#F2F1EC'?'#111114':vis(c),rgbOf=new Map(),mono=new Set(all.map(p=>p[3])).size===1,C=mono?null:new Float32Array(bw*bh*3),g=()=>r()+r()+r()-1.5;
      const rgb=c=>{let v=rgbOf.get(c);if(!v){const h=ink(c);v=[1,3,5].map(i=>parseInt(h.slice(i,i+2),16));rgbOf.set(c,v)}return v};
      const k0=(lt?.34:.26)*(o.live?2.2:1)/(ds*ds)*Math.max(1,ds*.6);
      for(let i=0;i<N;i++){const k=Math.floor(r()*np)*2,a=segs[k],c=segs[k+1],f=r();let x=a[0]+(c[0]-a[0])*f,y=a[1]+(c[1]-a[1])*f,z=a[2]+(c[2]-a[2])*f,al;
        if(r()<st.dust*.6){const s0=r(),s1=r(),l=((s0+T*(.03+.05*s1))%1+1)%1;   /* dust: how far along its drift, 0..1 */
          x+=(1+s1*1.7)*.5*l*l+g()*.08*l;y+=(.3*(s0-.5)+.22*l)*.5*l*l+Math.sin(l*7+s0*30)*.06*l;z+=(s1-.5)*.45*l*l+Math.cos(l*5+s1*20)*.06*l;
          al=(1-l)*Math.min(1,l/.07)*1.5}
        else{const sp=.008+.06*Math.pow(r(),3);x+=g()*sp;y+=g()*sp;z+=g()*sp;al=.6}
        const q=P([x,y,z,a[3]]),px=Math.floor(q[0])-x0,py=Math.floor(q[1])-y0;if(px<0||py<0||px+ds>bw||py+ds>bh)continue;
        const w=al*(.35+.65*q[2])*k0,cl=C?rgb(a[3]):null;
        for(let yy=0;yy<ds;yy++)for(let xx=0;xx<ds;xx++){const j=(py+yy)*bw+px+xx;A[j]+=w;if(C){C[3*j]+=cl[0]*w;C[3*j+1]+=cl[1]*w;C[3*j+2]+=cl[2]*w}}}
      /* the surface between façade layers: grains spread across the band from one layer's curve to the next */
      if(b.surf&&b.surf.length){const SP=b.surf.map(S=>{const f2=(S.closed?splineC:spline);const A=f2(S.A.map(p=>[nx(p[0]),ny(p[1]),nz(p[2]),p[3]]),14),B=f2(S.B.map(p=>[nx(p[0]),ny(p[1]),nz(p[2]),p[3]]),14);return{A,B,n:Math.min(A.length,B.length)}});
        const Ns=Math.round(N*.7);for(let i=0;i<Ns;i++){const S=SP[Math.floor(r()*SP.length)],k=Math.floor(r()*(S.n-1)),f=r(),w=r(),A=S.A,B=S.B;
          const ax=A[k][0]+(A[k+1][0]-A[k][0])*f,ay=A[k][1]+(A[k+1][1]-A[k][1])*f,az=A[k][2]+(A[k+1][2]-A[k][2])*f,bx=B[k][0]+(B[k+1][0]-B[k][0])*f,by=B[k][1]+(B[k+1][1]-B[k][1])*f,bz=B[k][2]+(B[k+1][2]-B[k][2])*f;
          const q=P([ax+(bx-ax)*w,ay+(by-ay)*w,az+(bz-az)*w]),px=Math.floor(q[0])-x0,py=Math.floor(q[1])-y0;if(px<0||py<0||px+ds>bw||py+ds>bh)continue;
          const wt=.22*(.35+.65*q[2])*k0,cl=C?rgb(w<.5?A[k][3]:B[k][3]):null;
          for(let yy=0;yy<ds;yy++)for(let xx=0;xx<ds;xx++){const j=(py+yy)*bw+px+xx;A0[j]+=wt;if(C){C[3*j]+=cl[0]*wt;C[3*j+1]+=cl[1]*wt;C[3*j+2]+=cl[2]*wt}}}}
      const img=new ImageData(bw,bh),d=img.data,one=mono?rgb(all[0][3]):null;
      for(let j=0;j<A.length;j++){const v=A[j];if(!v)continue;const q=4*j;
        if(C){d[q]=C[3*j]/v;d[q+1]=C[3*j+1]/v;d[q+2]=C[3*j+2]/v}else{d[q]=one[0];d[q+1]=one[1];d[q+2]=one[2]}d[q+3]=255*(1-Math.exp(-v))}
      const oc=off(bw,bh),g2=oc.getContext('2d');g2.putImageData(img,0,0);
      ctx.globalCompositeOperation=lt||CB?'source-over':'lighter';ctx.globalAlpha=1;ctx.drawImage(oc,x0,y0)}
    /* lines: a wide faint glow, then the crisp trace */
    ctx.globalCompositeOperation=lt?'source-over':ADD;stroke(ctx,3.2,.12*st.glow);stroke(ctx,1,(lt?1.9:.85)*st.glow);   /* on light backgrounds: full-strength colour, no fading */ctx.restore();
    if(gridLabels){ctx.globalCompositeOperation='source-over';gridLabels()}
    /* points of interest, as in DAO's Gather: a dot in corner brackets, its number and what it means, joined by thin lines.
       On the sheet (o.full off) only the numbers */
    const proj=p=>P([nx(p[0]),ny(p[1]),nz(p[2])]),Q=poiList(t,b).map(p=>({...p,q:proj(p.at)}));
    if(o.out){o.out.pts=Q;o.out.proj=proj;o.out.b=b;o.out.L3=L3;o.out.P=P;
      o.out.den=([x,y,z])=>[rg.x[0]+(x+1)/2*(rg.x[1]-rg.x[0]),rg.y[0]+(y+1)/2*(rg.y[1]-rg.y[0]),st.depth?rg.z[0]+(z/st.depth+1)/2*(rg.z[1]-rg.z[0]):(rg.z[0]+rg.z[1])/2];
      /* screen → chart units, on the middle layer: undo the turn and the perspective by a few rounds of refinement */
      o.out.zmid=(rg.z[0]+rg.z[1])/2;const zn=nz(o.out.zmid);o.out.inv=FILL?(sx,sy)=>{const x=(sx-(fx0+fx1)/2)/((fx1-fx0)/2),y=((fy0+fy1)/2-sy)/((fy1-fy0)/2);return[rg.x[0]+(x+1)/2*(rg.x[1]-rg.x[0]),rg.y[0]+(y+1)/2*(rg.y[1]-rg.y[0])]}:(sx,sy)=>{let x=0,y=0;for(let i=0;i<14;i++){const X1=x*XS,z1=-X1*syw+zn*cyw,z2=y*sp+z1*cp,k=3.4/(3.4+z2),tx=(sx-cx)/(k*R),ty=(cy-sy)/(k*R);
        const X2=Math.abs(cyw)>.05?(tx-zn*syw)/cyw:X1;x=X2/XS;const z1b=-X2*syw+zn*cyw;if(Math.abs(cp)>.05)y=(ty+z1b*sp)/cp}
        return[rg.x[0]+(x+1)/2*(rg.x[1]-rg.x[0]),rg.y[0]+(y+1)/2*(rg.y[1]-rg.y[0])]}}
    if(Q.length){ctx.save();ctx.globalCompositeOperation='source-over';const h=Math.max(5*o.pr,7*u),used=[],halo=isClr(o.bg)?null:PLATE;
      if(st.poiLinks&&Q.length>1){ctx.strokeStyle=INK;ctx.globalAlpha=.6;ctx.lineWidth=Math.max(.7,.8*o.pr);ctx.beginPath();Q.forEach((p,i)=>i&&p.grp!=null&&Q[i-1].grp===p.grp?ctx.lineTo(p.q[0],p.q[1]):ctx.moveTo(p.q[0],p.q[1]));   /* only the tone results' own chains, never your points */ctx.stroke()}
      const fsz=fs*(o.full?.66:.64);if('letterSpacing' in ctx)ctx.letterSpacing=(fsz*.16).toFixed(1)+'px';ctx.textAlign='left';
      /* your comparison lines: dashed, with the difference at the middle */
      if(o.out){o.out.links=[];o.out.linkLabels=[]}
      /* in the visual views, comparison lines join two labelled points; the difference is in the Y value (the radius for rings) */
      let LK=b.links||[];if(st.ui!=='build'){const ed=vxFor(t),byK=new Map(Q.filter(p=>p.key).map(p=>[p.key,p])),val=p=>b.polar?Math.hypot(p.at[0],p.at[1]):p.at[1];
        LK=(ed.links||[]).map((l,i)=>{const A=byK.get(l.a),B=byK.get(l.b);return A&&B?{A:A.at,B:B.at,i,dv:val(B)-val(A),l}:null}).filter(Boolean)}
      for(const L2 of LK){const a=proj(L2.A),c2=proj(L2.B),col=L2.l.color||INK,on=o.full&&selLink===L2.i;const moved=L2.l.dx!=null,bx=(a[0]+c2[0])/2+(L2.l.dx||0)*fs,by=(a[1]+c2[1])/2+(L2.l.dy||0)*fs;if(o.out)o.out.links.push({i:L2.i,a,b:c2});
        ctx.save();ctx.globalAlpha=on?1:.85;ctx.strokeStyle=col;ctx.lineWidth=Math.max(1,(on?2.6:1.3)*o.pr);ctx.setLineDash(on?[]:[7*o.pr,5*o.pr]);
        ctx.beginPath();ctx.moveTo(a[0],a[1]);ctx.lineTo(c2[0],c2[1]);ctx.stroke();ctx.setLineDash([]);
        if(o.full&&L2.l.show!==false){const num=(L2.l.sym===false?'':'Δ ')+(L2.dv>0?'+':'')+L2.dv.toFixed(1)+' dB',t2=(L2.l.text?L2.l.text+' · ':'')+num,lf=fs*.7*(L2.l.lsize||1),m0x=(a[0]+c2[0])/2,m0y=(a[1]+c2[1])/2,
            mx=bx,my=by;ctx.font=`600 ${lf}px "Space Grotesk",sans-serif`;
          /* a label you moved away keeps a thin dotted leader back to the middle of its line */
          if(moved){ctx.save();ctx.globalAlpha=.6;ctx.setLineDash([2*o.pr,3*o.pr]);ctx.lineWidth=Math.max(.8,o.pr);ctx.beginPath();ctx.moveTo((a[0]+c2[0])/2,(a[1]+c2[1])/2);ctx.lineTo(mx,my);ctx.stroke();ctx.restore();ctx.setLineDash([])}
          const LL=(L2.l.lnum&&L2.l.text?[L2.l.text,num]:[t2]).flatMap(q=>wrapText(ctx,q,L2.l.wrap?L2.l.wrap*lf*.58:0)),w=Math.max(...LL.map(q=>ctx.measureText(q).width)),lh2=lf*1.25,
            bh=lf*.6+LL.length*lh2,top=my-bh/2;
          ctx.globalAlpha=.9;ctx.fillStyle=PLATE;ctx.fillRect(mx-w/2-lf*.55,top,w+lf*1.1,bh);ctx.fillStyle=col;ctx.textAlign='center';LL.forEach((q,j)=>ctx.fillText(q,mx,top+lf*.3+lh2*(j+.78)));ctx.textAlign='left';
          if(o.out)o.out.linkLabels=(o.out.linkLabels||[]).concat([{i:L2.i,x:mx-w/2-lf*.55,y:top,w:w+lf*1.1,h:bh,a,c:c2,mx,my}])}
        ctx.restore()}
      {const vs=st.ui!=='build'&&o.full&&st.vsel?Q.find(p=>p.key===st.vsel):null;if(vs){ctx.save();ctx.globalAlpha=1;ctx.strokeStyle=lt?'#000':'#fff';ctx.lineWidth=Math.max(1.5,2*o.pr);ctx.beginPath();ctx.arc(vs.q[0],vs.q[1],h*1.5,0,7);ctx.stroke();ctx.restore()}}
      if(b.sel&&o.full){const q=proj(b.sel);ctx.globalAlpha=1;ctx.strokeStyle=lt?'#000':'#fff';ctx.lineWidth=Math.max(1.5,2*o.pr);ctx.beginPath();ctx.arc(q[0],q[1],h*1.5,0,7);ctx.stroke()}
      if(o.out)o.out.labels=[];if(o.out)o.out.fs=fs;
      for(const p of Q){const[x,y]=p.q,sel=p.mine&&p.idx===selMark&&o.full,lk=p.look||{},em=lk.emph||'normal',hh=h*(lk.size||1)*(em==='strong'?1.3:1),c=hh*.45,
          pc=vis(lk.color||p.col)||(sel?(lt?'#000':'#fff'):INK),pa=em==='dim'?.35:em==='strong'||sel?1:.92;
        ctx.globalAlpha=pa;ctx.strokeStyle=ctx.fillStyle=pc;ctx.lineWidth=Math.max(1,o.pr*(sel?1.5:.9)*(em==='strong'?1.8:1));
        if(p.look){const mk=lk.marker||'brackets';   /* a chart point, drawn the way you set it */
          if(em==='strong'){ctx.save();ctx.globalAlpha=.25;ctx.beginPath();ctx.arc(x,y,hh*1.4,0,7);ctx.fill();ctx.restore()}
          if(mk==='dot'){ctx.beginPath();ctx.arc(x,y,hh*.45,0,7);ctx.fill()}
          else if(mk==='ring'){ctx.beginPath();ctx.arc(x,y,hh*.6,0,7);ctx.stroke()}
          else if(mk==='square'){ctx.strokeRect(x-hh*.55,y-hh*.55,hh*1.1,hh*1.1)}
          else if(mk==='cross'){ctx.beginPath();ctx.moveTo(x-hh*.6,y-hh*.6);ctx.lineTo(x+hh*.6,y+hh*.6);ctx.moveTo(x+hh*.6,y-hh*.6);ctx.lineTo(x-hh*.6,y+hh*.6);ctx.stroke()}
          else if(mk==='brackets'){ctx.beginPath();ctx.arc(x,y,Math.max(1.6,1.7*o.pr),0,7);ctx.fill();ctx.beginPath();for(const[sx,sy]of[[-1,-1],[1,-1],[1,1],[-1,1]]){const cx2=x+sx*hh,cy2=y+sy*hh;ctx.moveTo(cx2-sx*c,cy2);ctx.lineTo(cx2,cy2);ctx.lineTo(cx2,cy2-sy*c)}ctx.stroke()}}
        else if(p.kind==='note'){ctx.beginPath();ctx.moveTo(x,y-h*.6);ctx.lineTo(x+h*.6,y);ctx.lineTo(x,y+h*.6);ctx.lineTo(x-h*.6,y);ctx.closePath();ctx.fill()}
        else if(p.kind==='hand'){ctx.lineWidth=Math.max(1.4,1.6*o.pr);ctx.strokeRect(x-h*.55,y-h*.55,h*1.1,h*1.1)}
        else{ctx.beginPath();ctx.arc(x,y,Math.max(1.6,1.7*o.pr),0,7);ctx.fill();
        ctx.beginPath();for(const[sx,sy]of[[-1,-1],[1,-1],[1,1],[-1,1]]){const cx2=x+sx*h,cy2=y+sy*h;ctx.moveTo(cx2-sx*c,cy2);ctx.lineTo(cx2,cy2);ctx.lineTo(cx2,cy2-sy*c)}ctx.stroke()}
        const ptxt=p.look&&lk.text?(lk.addv?lk.text+' · '+p.txt:lk.text):p.txt,pw=em==='strong'||(p.look&&lk.lbold)?700:p.kind==='note'?700:400,fl=fsz*(p.look&&lk.lsize||1),lcol=p.look&&lk.lcolor||lk.color||(sel?(lt?'#000':'#fff'):INK);
        let L=p.look&&lk.label===false?[]:o.full?(p.note?[[p.num+'  '+p.note,600],[p.txt,400]]:[[(p.nonum?'':p.num+'  ')+ptxt,pw]]):[[p.nonum?'':p.num,600]];
        if(!L.length||!L[0][0])continue;
        ctx.font=`500 ${fl}px "Space Grotesk",sans-serif`;
        /* your label layout: the number on its own line, and wrapping at the width you set (in characters) */
        if(p.look&&o.full&&!p.note&&(lk.lnum||lk.lwrap)){const parts=lk.lnum?String(L[0][0]).split(' · '):[L[0][0]];ctx.font=`${pw} ${fl}px "Space Grotesk",sans-serif`;
          L=parts.flatMap(t2=>wrapText(ctx,t2,lk.lwrap?lk.lwrap*fl*.58:0)).map(t2=>[t2,pw]);ctx.font=`500 ${fl}px "Space Grotesk",sans-serif`}const wMax=Math.max(...L.map(l=>ctx.measureText(l[0]).width)),lh=fl*1.3,moved=p.look&&(lk.dx!=null||lk.dy!=null);
        let lx,ly;
        if(moved){lx=x+lk.dx*fs;ly=y+lk.dy*fs;   /* a label you dragged: where you put it, with a thin line back to its point */
          ctx.save();ctx.globalAlpha=pa*.6;ctx.strokeStyle=pc;ctx.lineWidth=Math.max(.7,.8*o.pr);ctx.beginPath();ctx.moveTo(x,y);const tx=Math.max(lx,Math.min(x,lx+wMax)),ty=ly+(L.length-1)*lh+fl*.25<y?ly+(L.length-1)*lh+fl*.3:ly-fl*1.05;ctx.lineTo(tx,ty);ctx.stroke();ctx.restore()}
        else{lx=Math.max(fr.x+4,Math.min(x-h,fr.x+fr.w-wMax-6));ly=Math.max(fr.y+fl*1.2,y-h-fl*.6-(L.length-1)*lh);
          while(used.some(r=>lx<r[0]+r[2]&&lx+wMax>r[0]&&ly-fl<r[1]+r[3]&&ly+(L.length-1)*lh>r[1]-fl))ly-=lh}
        used.push([lx,ly,wMax,(L.length-1)*lh]);if(o.out&&p.key)o.out.labels.push({key:p.key,x:lx,y:ly-fl,w:wMax,h:L.length*lh,px:x,py:y,lx,ly});
        if(p.look&&lk.lplate&&!isClr(o.bg)){ctx.save();ctx.globalAlpha=.85;ctx.fillStyle=PLATE;ctx.fillRect(lx-fl*.4,ly-fl*1.05,wMax+fl*.8,(L.length-1)*lh+fl*1.5);ctx.strokeStyle=lcol;ctx.globalAlpha=.5;ctx.lineWidth=Math.max(.7,.8*o.pr);ctx.strokeRect(lx-fl*.4,ly-fl*1.05,wMax+fl*.8,(L.length-1)*lh+fl*1.5);ctx.restore()}
        L.forEach(([s2,wt],i)=>{ctx.font=`${wt} ${fl}px "Space Grotesk",sans-serif`;const yy=ly+i*lh;
          if(halo){ctx.strokeStyle=halo;ctx.globalAlpha=.8;ctx.lineWidth=fl*.3;ctx.lineJoin='round';ctx.strokeText(s2,lx,yy)}
          ctx.globalAlpha=em==='dim'?.35:sel||em==='strong'?1:(wt===400?.8:.95);ctx.fillStyle=lcol;ctx.fillText(s2,lx,yy)})}
      if('letterSpacing' in ctx)ctx.letterSpacing='0px';ctx.restore()}
    if(o.axes&&!(st.grid&&o.full)&&!b.polar){ctx.globalCompositeOperation='source-over';ctx.globalAlpha=1;ctx.fillStyle=INK;ctx.font=`${fs*.82}px "Space Grotesk",sans-serif`;
      const f=v=>Math.abs(v)>=100?Math.round(v):Math.round(v*10)/10,ax=b.ax,yb=fr.y+fr.h+fs*1.05;
      ctx.textAlign='left';ctx.fillText(ax.x0!=null?ax.x0:f(rg.x[0]),fr.x,yb);ctx.textAlign='right';ctx.fillText(ax.x1!=null?ax.x1:f(rg.x[1]),fr.x+fr.w,yb);
      ctx.textAlign='right';ctx.fillText(f(rg.y[1]),fr.x-fs*.35,fr.y+fs*.75);ctx.fillText(f(rg.y[0]),fr.x-fs*.35,fr.y+fr.h);
      ctx.font=`700 ${fs*.82}px "Space Grotesk",sans-serif`;ctx.textAlign='center';ctx.fillText(ax.x,fr.x+fr.w/2,yb+fs*.15);
      ctx.save();ctx.translate(fr.x-fs*1.1,fr.y+fr.h/2);ctx.rotate(-Math.PI/2);ctx.fillText(ax.y,0,0);ctx.restore();
      if(st.depth>0){ctx.font=`${fs*.72}px "Space Grotesk",sans-serif`;ctx.textAlign='right';ctx.fillStyle=lt?'#6b6a70':'#8d8c92';ctx.fillText(`Z: ${ax.z.split(' ')[0]} ${f(rg.z[0]+(st.map!=='phase'?1:0))}–${f(rg.z[1]+(st.map!=='phase'?1:0))}${ax.z.split(' ')[1]?' '+ax.z.split(' ')[1]:''}`,fr.x+fr.w-fs*.5,fr.y+fs*1.2)}}}
  if(o.axes){ctx.globalCompositeOperation='source-over';ctx.globalAlpha=1;ctx.strokeStyle=INK;ctx.lineWidth=Math.max(1,o.pr);ctx.strokeRect(fr.x,fr.y,fr.w,fr.h);
    ctx.fillStyle=lt?'#000':'#fff';ctx.textAlign='left';ctx.font=`700 ${fs*1.15}px "Space Grotesk",sans-serif`;ctx.fillText((st.ui!=='build'&&o.full&&(vxFor(t).title||'').trim())||tag(t),fr.x+fs*.6,fr.y+fs*1.5);
    ctx.font=`${fs*.72}px "Space Grotesk",sans-serif`;ctx.fillStyle=lt?'#55545a':'#c9c8c2';/* the line under the title; a description you wrote may run over several lines */
    const ved=st.ui!=='build'&&o.full?vxFor(t):null;let subN=1;
    String(ved&&ved.hideSub?'':ved&&(ved.desc||'').trim()?ved.desc:t._sub!=null?t._sub:setupTxt(t.setup)+(kindOf(t)==='sound'?' · speaker':'')).split('\n').forEach((l,i)=>{subN=i+1;const yy=fr.y+fs*2.5+i*fs*.95;if(!isClr(o.bg)){ctx.save();ctx.strokeStyle=PLATE;ctx.globalAlpha=.85;ctx.lineWidth=fs*.32;ctx.lineJoin='round';ctx.strokeText(l,fr.x+fs*.6,yy);ctx.restore()}ctx.fillText(l,fr.x+fs*.6,yy)});
    if(t._desc&&o.full){ctx.font=`${fs*.72}px "Space Grotesk",sans-serif`;ctx.fillStyle=lt?'#333':'#d8d7d2';const words=t._desc.split(' '),mw=fr.w*.42;let line='',y=fr.y+fs*3.6+(subN-1)*fs*.95;   /* below however many lines the description has */
      const put=(l,yy)=>{if(!isClr(o.bg)){ctx.save();ctx.strokeStyle=PLATE;ctx.globalAlpha=.85;ctx.lineWidth=fs*.35;ctx.lineJoin='round';ctx.strokeText(l,fr.x+fs*.6,yy);ctx.restore()}ctx.fillText(l,fr.x+fs*.6,yy)};
      for(const w of words){const tr=line?line+' '+w:w;if(ctx.measureText(tr).width>mw&&line){put(line,y);y+=fs*1.05;line=w}else line=tr}if(line)put(line,y)}
    /* the façade plan in the bottom-right corner, on a plate */
    if(st.plan&&!t._merged&&t.setup){const iw=Math.max(fr.w*.3,110*o.pr),ih=iw*.42,ix=fr.x+fr.w-iw-fs*.6,iy=fr.y+fr.h-ih-(o.full?fs*1.9:fs*.6);
      if(!isClr(o.bg)){ctx.globalAlpha=.8;ctx.fillStyle=PLATE;ctx.fillRect(ix-fs*.4,iy-fs*.4,iw+fs*.8,ih+(o.full?fs*2.1:fs*.8))}
      ctx.globalAlpha=.55;ctx.strokeStyle=INK;ctx.lineWidth=Math.max(1,o.pr*.8);const c=fs*.6;ctx.beginPath();
      for(const[a,bb]of[[ix,iy],[ix+iw,iy],[ix+iw,iy+ih],[ix,iy+ih]]){const sx=a===ix?1:-1,sy2=bb===iy?1:-1;ctx.moveTo(a,bb+sy2*c);ctx.lineTo(a,bb);ctx.lineTo(a+sx*c,bb)}ctx.stroke();
      drawPlan(ctx,ix+fs*.3,iy+fs*.2,iw-fs*.6,ih-fs*.4,t.setup,o,gcol(t.setup.geometry),!o.full);
      if(o.full){ctx.globalAlpha=.8;ctx.fillStyle=INK;ctx.font=`${fs*.62}px "Space Grotesk",sans-serif`;ctx.textAlign='left';ctx.fillText('FAÇADE · '+setupTxt(t.setup),ix,iy+ih+fs*1.05)}}
    /* legend in the top-right corner, on a dark (or light) plate so lines under it don't confuse it */
    if(b.legend&&o.full){ctx.font=`${fs*.7}px "Space Grotesk",sans-serif`;const pl=st.plan,pw=pl?fs*6.4:0,lh=pl?fs*2.3:fs*1.15,lw=Math.max(...b.legend.map(([,l])=>ctx.measureText(l).width))+fs*2.4+pw,lx=fr.x+fr.w-lw-fs*.8;let y=fr.y+fs*(pl?1.9:1.4);
      if(!isClr(o.bg)){ctx.globalAlpha=.75;ctx.fillStyle=PLATE;ctx.fillRect(lx-fs*.5,y-fs*.9,lw+fs*.9,b.legend.length*lh+fs*.5)}
      for(const[c0,l,su]of b.legend){const c=vis(c0);ctx.globalAlpha=1;ctx.strokeStyle=c;ctx.lineWidth=Math.max(1.5,2*o.pr);ctx.beginPath();ctx.moveTo(lx,y);ctx.lineTo(lx+fs*1.4,y);ctx.stroke();
        if(pl&&su)drawPlan(ctx,lx+fs*1.8,y-fs*1,pw-fs*.6,fs*2,su,o,c,true);
        ctx.fillStyle=lt?'#222':'#e6e5e0';ctx.globalAlpha=1;ctx.textAlign='left';ctx.fillText(l,lx+fs*1.9+pw,y+fs*.25);y+=lh}}}
  ctx.restore()}

/* ---------------------------------------------------------------- stage */
const style=document.createElement('style');
style.textContent=`html.pg-find #frame{display:none}
#fd{position:absolute;top:64px;left:20px;right:calc(var(--panelw) + 14px);bottom:16px;overflow:auto;scrollbar-width:thin;scrollbar-color:#333 transparent}
#fd[hidden]{display:none}
#fd .fd-grid{display:grid;gap:6px}
#fd .fd-cell{position:relative;aspect-ratio:1;cursor:zoom-in;outline:1px solid transparent}#fd .fd-cell:hover{outline-color:#55545a}
#fd canvas{display:block;width:100%;height:100%}
#fd .fd-empty{position:absolute;inset:0;display:grid;place-content:center;text-align:center;color:#8d8c92;font-size:14px;gap:12px;max-width:420px;margin:auto}
#fd .fd-big{position:absolute;inset:0;display:flex;flex-direction:column}
#fd .fd-bar{display:flex;align-items:center;gap:8px;margin-bottom:6px}#fd .fd-bar b{font:700 13px 'Space Grotesk',sans-serif;letter-spacing:.12em;color:#fff;margin-left:6px}
#fd .fd-bar span{color:#8d8c92;font-size:12px}
#fd .fd-bc{flex:1;min-height:0;position:relative;cursor:grab}#fd .fd-bc:active{cursor:grabbing}#fd .fd-bc canvas{position:absolute;inset:0}
.fd-chips{display:flex;flex-wrap:wrap;gap:2px 4px;margin:0 0 8px}.fd-chips small{width:100%;color:#77767A;font-size:11px;letter-spacing:.1em;text-transform:uppercase}
.fd-list{list-style:none;margin:4px 0 6px;padding:0;max-height:220px;overflow:auto;scrollbar-width:thin}
.fd-list li{display:flex;gap:8px;align-items:center;font-size:12.5px;padding:3px 0;color:#c9c8c2}.fd-list input{accent-color:#F2F1EC}
.fd-list li.out{opacity:.35}.fd-list i{display:inline-block;width:8px;height:8px;border-radius:50%;flex:none}
.fd-graphs{display:grid;gap:6px;margin:0 0 10px}.fd-g{display:flex;border:1px solid #2c2c31}.fd-g.on{border-color:#F2F1EC}
.fd-g>button[data-g],.fd-g>button[data-ch]{flex:1;text-align:left;text-transform:none;letter-spacing:0;padding:8px 10px;color:#c9c8c2}.fd-g>button[data-g]:hover,.fd-g>button[data-ch]:hover{background:#111114}
.fd-g b{display:block;font:700 12.5px 'Space Grotesk',sans-serif;letter-spacing:.06em;color:#fff;text-transform:uppercase}.fd-g span{white-space:pre-line;display:block;font-size:12px;line-height:1.4;margin:3px 0;color:#a9a8ad}
.fd-g small{font-size:10.5px;letter-spacing:.08em;color:#77767A;text-transform:uppercase}.fd-g .x{color:#77767A;padding:6px 8px;text-transform:none}.fd-g .x:hover{color:#ff3b30}
.fd-gsave{display:grid;gap:6px;margin:0 0 6px}.fd-gsave input,.fd-gsave textarea{background:#000;color:#fff;border:1px solid #3a3a3f;padding:5px 7px;font:inherit;font-size:12.5px;resize:vertical}
.fd-gsave button{border:1px solid #55545a;color:#fff;justify-self:start}.fd-gsave span{font-size:12px;color:#8d8c92}
.fd-modes{margin:-4px 0 12px}.fd-modes button{border:1px solid #3a3a3f;padding:6px 10px}.fd-modes button[aria-pressed="true"]{background:#F2F1EC;color:#000;border-color:#F2F1EC}
.fd-form{display:grid;gap:8px;margin-bottom:6px}.fd-form label{display:grid;grid-template-columns:110px minmax(0,1fr);align-items:center;gap:8px;font-size:11.5px;letter-spacing:.08em;text-transform:uppercase;color:#a9a8ad}
.fd-form textarea{background:#000;color:#fff;border:1px solid #3a3a3f;padding:5px 7px;font:inherit;font-size:13px;text-transform:none;letter-spacing:0;resize:vertical}
.fd-form select,.fd-form input{background:#000;color:#fff;border:1px solid #3a3a3f;padding:5px 7px;font:inherit;font-size:13px;text-transform:none;letter-spacing:0}
.fd-form select:disabled{opacity:.5}.fd-form p{margin:-4px 0 2px 118px;font-size:11.5px;color:#8d8c92;line-height:1.4}
.fd-hand label{grid-template-columns:90px minmax(0,1fr)}
.fd-cls{display:flex;flex-wrap:wrap;gap:4px 10px;margin:4px 0 8px}.fd-cls small{width:100%;color:#77767A;font-size:11px;letter-spacing:.1em;text-transform:uppercase}
.fd-cl{display:inline-flex;align-items:center;gap:5px;font-size:12px;color:#c9c8c2;cursor:pointer}.fd-cl input{width:22px;height:22px;padding:0;border:1px solid #3a3a3f;background:none;cursor:pointer}
.fd-bgc{border-left:10px solid var(--c)!important;padding-left:6px!important}
.fd-pal{display:inline-flex;gap:2px;margin-left:6px;align-self:center}.fd-pal i{width:12px;height:12px;display:block}
.fd-axr{display:flex;gap:6px;align-items:center;margin:4px 0}.fd-axr input{flex:1;min-width:0;background:#000;color:#fff;border:1px solid #3a3a3f;padding:4px 6px;font:inherit;font-size:12.5px}
.fd-vw{display:inline-flex}.fd-vw button[data-vwx]{color:#77767A;padding:5px 4px}
.sw-b{width:20px;height:20px;padding:0;border:1px solid #3a3a3f!important;background:var(--c)!important}.sw-b[aria-pressed="true"]{outline:2px solid #fff;outline-offset:1px}
.fd-lookbox .fd-chips{margin:6px 0}.fd-lookbox .fd-form{margin:4px 0}
.fd-sum{border:1px solid #2c2c31;padding:8px 10px;font-size:12.5px;line-height:1.5;color:#c9c8c2;margin:8px 0}.fd-sum b{display:block;color:#fff;font-size:11px;letter-spacing:.14em;text-transform:uppercase;margin-bottom:3px}
.fd-look summary{cursor:pointer;font:700 10px/1.4 var(--wide);letter-spacing:.2em;text-transform:uppercase;border-top:1px solid var(--line);padding-top:14px;margin:14px 0 8px}
.fd-marks{list-style:none;margin:4px 0 8px;padding:0}.fd-marks li{display:flex;gap:8px;align-items:flex-start;padding:6px 0;border-top:1px solid #1f1f23}
.fd-marks li.on b{color:#fff}.fd-marks b{font:700 12px 'Space Grotesk',sans-serif;color:#8d8c92;padding-top:2px}.fd-marks div{flex:1;min-width:0}
.fd-marks span{display:block;font-size:11.5px;color:#8d8c92;margin-bottom:4px}.fd-marks input{width:100%;background:#000;color:#fff;border:1px solid #3a3a3f;padding:4px 6px;font:inherit;font-size:12.5px}
.fd-marks li.on input{border-color:#F2F1EC}.fd-marks button{padding:3px 6px}
.fd-help::after{content:' ⓘ';color:#77767A;font-size:10px}
.fd-save{display:flex;gap:6px;flex-wrap:wrap;margin:6px 0}.fd-save button{border:1px solid #55545a;color:#fff}.fd-save button:hover{border-color:#fff}
.fd-save button.pri{background:#F2F1EC;color:#000;font-weight:700}
#fd-tip{position:fixed;z-index:1000;max-width:280px;background:rgba(6,6,8,.95);border:1px solid #3a3a40;padding:8px 10px;font:400 12px/1.45 'Space Grotesk',sans-serif;color:#cfcec8;pointer-events:none}
#fd-tip[hidden]{display:none}#fd-tip b{display:block;color:#fff;margin-bottom:2px}`;
document.head.appendChild(style);
const host=document.createElement('div');host.id='fd';host.hidden=true;stage.appendChild(host);
const ftip=document.createElement('div');ftip.id='fd-tip';ftip.hidden=true;document.body.appendChild(ftip);
document.addEventListener('mouseover',e=>{const el=on&&e.target.closest&&e.target.closest('[data-ft]');if(!el){ftip.hidden=true;return}
  const[a,b]=el.dataset.ft.split('|');ftip.innerHTML=`<b>${a}</b>${b||''}`;ftip.hidden=false;const r=el.getBoundingClientRect();
  ftip.style.left=Math.max(8,Math.min(innerWidth-290,r.left-60))+'px';ftip.style.top=(r.bottom+8+ftip.offsetHeight>innerHeight?r.top-ftip.offsetHeight-8:r.bottom+8)+'px'});

let bigOut={},axisDrag=null,markDrag=null,noteDrag=null,labelDrag=null,linkDrag=null,armLink=null,selLink=null,armPin=false,hoverPin=null,pinDrag=null,armNote=false,driftT=0,on=false,big=null,drag=null,dirty=true,lastSpin=0;
const view=makeView([0,0,10],[0,0,0]);
const scr=()=>st.bg==='clear'?'black':st.bg==='clearlt'?'white':st.bg;   /* on screen: the picture's background (black or white stands in for transparent) */
const dpr=()=>Math.min(2,window.devicePixelRatio||1);
function layout(){if(!on)return;
  if(!loaded){host.innerHTML='<div class="fd-empty">Loading the saved tests…</div>';return}
  if(!tests.length){host.innerHTML=`<div class="fd-empty"><p>No saved surface tests in this browser yet.</p><p>Run and save one on Live surface test and it appears here as a trace.</p><div><button id="fd-go" style="border:1px solid #55545a;color:#fff">Live surface test →</button></div></div>`;$('fd-go').onclick=()=>route('surflive');return}
  const T=shownTests();
  if(big!=null&&!T.some(t=>t.id===big))big=null;
  if(st.ui==='build')big=null;
  if(!T.length&&st.ui!=='build'){host.innerHTML='<div class="fd-empty">No tests match the choices on the right.</div>';return}
  if(big!=null||st.layout==='overlay'||isAgg()||st.ui==='build'){const t=big!=null?tests.find(x=>x.id===big):null,i=t?T.indexOf(t):-1;
    host.innerHTML=!t?`<div class="fd-big"><div class="fd-bar"><b>${esc(st.ui==='build'?(st.chartName||'New chart'):st.gname||'Overlay')}</b><span>${T.length} tests in one plot · drag to turn, scroll to zoom, double-click to reset</span></div><div class="fd-bc"><canvas></canvas></div></div>`:`<div class="fd-big"><div class="fd-bar"><button id="fd-back" data-ft="Back to the sheet (Esc)|All shown tests side by side.">← Sheet</button><button id="fd-prev" ${i>0?'':'disabled'} data-ft="Previous test (←)|">‹</button><button id="fd-next" ${i<T.length-1?'':'disabled'} data-ft="Next test (→)|">›</button><b>${tag(t)}</b><span>${esc(setupTxt(t.setup))} · ${new Date(t.time).toLocaleString([],{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'})} · drag to turn, scroll to zoom, double-click to reset, click the trace to add a point</span></div><div class="fd-bc"><canvas></canvas></div></div>`;
    if(t){$('fd-back').onclick=()=>{big=null;selMark=null;layout();text()};$('fd-prev').onclick=()=>step(-1);$('fd-next').onclick=()=>step(1)}
    const bc=host.querySelector('.fd-bc');
    const at=e=>{const r=bc.querySelector('canvas').getBoundingClientRect(),p=dpr();return[(e.clientX-r.left)*p,(e.clientY-r.top)*p]};
    /* the reading on the trace nearest the pointer (within lim device px) */
    const snap=(xy,lim)=>{if(!bigOut.b||bigOut.b.none)return null;let best=null,bd=lim*lim;
      for(const S of bigOut.b.strands)for(const pt of S){const q=bigOut.proj(pt),d=(q[0]-xy[0])**2+(q[1]-xy[1])**2;if(d<bd){bd=d;best=pt}}return best};
    const snapLine=(xy,lim)=>{if(!bigOut.b||bigOut.b.none)return null;let best=null,bd=lim;
      if(bigOut.L3){for(const L of bigOut.L3)for(let i=0;i<L.length-1;i++){const A=L[i],B=L[i+1],a=bigOut.P(A),c=bigOut.P(B),vx=c[0]-a[0],vy=c[1]-a[1];
          const f=Math.max(0,Math.min(1,((xy[0]-a[0])*vx+(xy[1]-a[1])*vy)/(vx*vx+vy*vy||1))),d=Math.hypot(xy[0]-a[0]-f*vx,xy[1]-a[1]-f*vy);
          if(d<bd){bd=d;best=bigOut.den([A[0]+(B[0]-A[0])*f,A[1]+(B[1]-A[1])*f,A[2]+(B[2]-A[2])*f])}}return best}
      for(const S of bigOut.b.strands)for(let i=0;i<S.length-1;i++){const A=S[i],B=S[i+1],a=bigOut.proj(A),c=bigOut.proj(B),vx=c[0]-a[0],vy=c[1]-a[1];
        const f=Math.max(0,Math.min(1,((xy[0]-a[0])*vx+(xy[1]-a[1])*vy)/(vx*vx+vy*vy||1))),d=Math.hypot(xy[0]-a[0]-f*vx,xy[1]-a[1]-f*vy);
        if(d<bd){bd=d;best=[A[0]+(B[0]-A[0])*f,A[1]+(B[1]-A[1])*f,A[2]+(B[2]-A[2])*f]}}return best};
    bc.onpointerdown=e=>{bc.setPointerCapture(e.pointerId);const xy=at(e);
      if(!armPin&&!armLink&&!armNote){const ax=(bigOut.axes||[]).find(r=>xy[0]>=r.x-4&&xy[0]<=r.x+r.w+4&&xy[1]>=r.y-4&&xy[1]<=r.y+r.h+4);
        if(ax){axisDrag={key:ax.key,x0:xy[0],y0:xy[1],o0:((st.axOff||{})[ax.key]||[0,0]).slice(),moved:false};return}}
      if(!armPin&&!armLink&&!armNote){const ll=(bigOut.linkLabels||[]).find(r=>xy[0]>=r.x&&xy[0]<=r.x+r.w&&xy[1]>=r.y&&xy[1]<=r.y+r.h);
        if(ll){linkDrag={i:ll.i,x0:xy[0],y0:xy[1],r:ll,moved:false};return}}
      if(st.ui!=='build'&&!armPin&&!armLink){const ph=(bigOut.pts||[]).find(p=>p.kind==='pin'&&Math.hypot(p.q[0]-xy[0],p.q[1]-xy[1])<14*dpr());if(ph){pinDrag={i:ph.pinIdx,x0:xy[0],y0:xy[1],moved:false};return}}
      {const lb=(bigOut.labels||[]).find(r=>xy[0]>=r.x-4&&xy[0]<=r.x+r.w+4&&xy[1]>=r.y-4&&xy[1]<=r.y+r.h+4);
        if(lb&&!armNote&&!armLink&&!armPin){labelDrag={key:lb.key,x0:xy[0],y0:xy[1],lb,moved:false};return}
        const nh=(bigOut.pts||[]).find(p=>p.kind==='note'&&Math.hypot(p.q[0]-xy[0],p.q[1]-xy[1])<14*dpr());if(nh&&!armNote&&!armLink&&!armPin){noteDrag={i:nh.noteIdx,moved:false};return}}
      const hit=(bigOut.pts||[]).find(p=>p.mine&&Math.hypot(p.q[0]-xy[0],p.q[1]-xy[1])<14*dpr());
      if(hit&&!armLink&&!armPin){markDrag={idx:hit.idx,moved:false};selMark=hit.idx;paintBig();return}
      drag={x:e.clientX,y:e.clientY,yaw:st.yaw,pitch:st.pitch,moved:false}};
    bc.onpointermove=e=>{if(axisDrag){const xy=at(e),A=axisDrag;if(!A.moved&&Math.hypot(xy[0]-A.x0,xy[1]-A.y0)<4*dpr())return;A.moved=true;
        st.axOff={...(st.axOff||{}),[A.key]:[A.o0[0]+(xy[0]-A.x0)/bigOut.fs,A.o0[1]+(xy[1]-A.y0)/bigOut.fs]};paintBig();return}
      if(linkDrag){const xy=at(e),L=linkDrag,fsz=bigOut.fs;if(!L.moved&&Math.hypot(xy[0]-L.x0,xy[1]-L.y0)<4*dpr())return;L.moved=true;
        const l=E().links[L.i],A=L.r.a,C=L.r.c;l.dx=(L.r.mx+xy[0]-L.x0-(A[0]+C[0])/2)/fsz;l.dy=(L.r.my+xy[1]-L.y0-(A[1]+C[1])/2)/fsz;delete l.t;paintBig();return}
      if(pinDrag){const xy0=at(e);if(!pinDrag.moved&&Math.hypot(xy0[0]-pinDrag.x0,xy0[1]-pinDrag.y0)<4*dpr())return;const pt=snapLine(xy0,1e9);if(pt){E().pins[pinDrag.i].at=pt;pinDrag.moved=true;paintBig()}return}
      if(armPin&&!drag){hoverPin=snapLine(at(e),60*dpr());paintBig();return}
      if(labelDrag){const xy=at(e),L=labelDrag,fsz=bigOut.fs;if(Math.hypot(xy[0]-L.x0,xy[1]-L.y0)<3&&!L.moved)return;L.moved=true;
        /* the label's offset from its point, in text sizes, so it stays put in pictures of any size */
        const c=E(),lk=((c.look=c.look||{})[L.key]=c.look[L.key]||{});lk.dx=(L.lb.lx+xy[0]-L.x0-L.lb.px)/fsz;lk.dy=(L.lb.ly+xy[1]-L.y0-L.lb.py)/fsz;paintBig();return}
      if(noteDrag){const d=bigOut.inv(...at(e));Object.assign(E().notes[noteDrag.i],{x:d[0],y:d[1]});noteDrag.moved=true;paintBig();return}
      if(markDrag){const pt=snap(at(e),1e9);if(pt){Object.assign(marks[big][markDrag.idx],bigOut.b.markOf(pt));markDrag.moved=true;paintBig()}return}
      if(!drag)return;if(Math.hypot(e.clientX-drag.x,e.clientY-drag.y)>4)drag.moved=true;if(!drag.moved)return;
      st.yaw=drag.yaw+(e.clientX-drag.x)*.008;st.pitch=Math.max(-1.5,Math.min(1.5,drag.pitch+(e.clientY-drag.y)*.008));paintBig(true)};
    bc.onpointerup=bc.onpointercancel=e=>{
      if(axisDrag){const A=axisDrag;axisDrag=null;if(A.moved){touched();text()}return}
      if(linkDrag){const L=linkDrag;linkDrag=null;if(L.moved){touched();text()}else{selLink=L.i;setSel(null);paintBig();text()}return}
      if(pinDrag){const P2=pinDrag;pinDrag=null;if(P2.moved){touched();text()}else{st.vsel='pin|'+P2.i;selLink=null;paintBig();text()}return}
      if(labelDrag){const L=labelDrag;labelDrag=null;if(L.moved){touched();text();return}
        setSel(L.key);selLink=null;paintBig();text();return}
      if(noteDrag){const m=noteDrag.moved;noteDrag=null;if(m){touched();text()}return}
      if(markDrag){const M=markDrag;markDrag=null;saveMarks();if(!M.moved){st.vsel='m'+big+'|'+M.idx;selLink=null}paintBig();text();if(M.moved)focusMark();return}
      if(!drag)return;const moved=drag.moved;drag=null;
      if(moved){save();dirty=true;paintBig();return}
      if(e.type==='pointerup'){const xy=at(e),ED=E();
        if(armNote){const d=bigOut.inv(...xy);(ED.notes=ED.notes||[]).push({x:d[0],y:d[1],z:bigOut.zmid,text:''});armNote=false;touched();paintBig();text();
          const el=panel.querySelector(`[data-nt="${ED.notes.length-1}"]`);if(el){el.scrollIntoView({block:'nearest'});el.focus()}return}
        /* a click on one of your comparison lines selects it */
        if(!armLink){const dseg=(p,a,c2)=>{const vx=c2[0]-a[0],vy=c2[1]-a[1],t=Math.max(0,Math.min(1,((p[0]-a[0])*vx+(p[1]-a[1])*vy)/(vx*vx+vy*vy||1)));return Math.hypot(p[0]-a[0]-t*vx,p[1]-a[1]-t*vy)};
          const ln=(bigOut.links||[]).find(l=>(l.m?Math.min(dseg(xy,l.a,l.m),dseg(xy,l.m,l.b)):dseg(xy,l.a,l.b))<8*dpr()),near=snap(xy,14*dpr());
          if(ln&&!near){selLink=ln.i;setSel(null);paintBig();text();setTimeout(()=>{const el=$('ln-del');if(el)el.scrollIntoView({block:'center',behavior:'smooth'})},60);return}}   /* after the panel has put its scroll back */
        selLink=null;
        if(st.ui!=='build'&&armPin){const pt=snapLine(xy,60*dpr());armPin=false;hoverPin=null;
          if(pt){(ED.pins=ED.pins||[]).push({at:pt,text:''});st.vsel='pin|'+(ED.pins.length-1);touched();setTimeout(()=>{const el=$('pin-t'+(ED.pins.length-1));if(el){el.scrollIntoView({block:'center'});el.focus()}},60)}
          paintBig();text();return}
        if(st.ui!=='build'){   /* visual views: a labelled point is selected; in a test's big view, anywhere else on the trace adds your own point (below) */
          const lbv=(bigOut.labels||[]).find(r=>xy[0]>=r.x-4&&xy[0]<=r.x+r.w+4&&xy[1]>=r.y-4&&xy[1]<=r.y+r.h+4),hp=(bigOut.pts||[]).find(p=>p.key&&p.kind!=='note'&&Math.hypot(p.q[0]-xy[0],p.q[1]-xy[1])<16*dpr())||(lbv&&(bigOut.pts||[]).find(p=>p.key===lbv.key));
          if(armLink){if(hp&&hp.key!==armLink){(ED.links=ED.links||[]).push({a:armLink,b:hp.key});touched()}armLink=null;paintBig();text();return}
          if(hp){st.vsel=hp.key;paintBig();text();return}
          if(st.vsel){st.vsel=null;paintBig();text();return}
        }
        else{
        const lbk=(bigOut.labels||[]).find(r=>xy[0]>=r.x-4&&xy[0]<=r.x+r.w+4&&xy[1]>=r.y-4&&xy[1]<=r.y+r.h+4),pt=snap(xy,22*dpr()),hitKey=lbk?lbk.key:pt&&pt[4]&&pt[4].x!=null?pt[4].x+'|'+pt[4].sv:null;
        if(armLink){if(hitKey&&hitKey!==armLink){(st.chart.links=st.chart.links||[]).push({a:armLink,b:hitKey});st.chartDirty=true;save()}armLink=null;paintBig();text();return}
        setSel(hitKey);paintBig();text();return}}
      const pt=e.type==='pointerup'&&st.poiMine&&big!=null?snap(at(e),28*dpr()):null;
      if(pt){(marks[big]=marks[big]||[]).push({...bigOut.b.markOf(pt),note:''});selMark=marks[big].length-1;saveMarks();paintBig();text();focusMark()}
      else if(selMark!=null){selMark=null;paintBig();text()}};
    bc.onwheel=e=>{e.preventDefault();st.zoom=Math.max(.4,Math.min(4,st.zoom*Math.exp(-e.deltaY*.0015)));paintBig();save();dirty=true};
    bc.ondblclick=()=>{st.yaw=DEF.yaw;st.pitch=DEF.pitch;st.zoom=1;paintBig();save();dirty=true};
    paintBig();return}
  host.innerHTML=`<div class="fd-grid" style="grid-template-columns:repeat(${st.cols},minmax(0,1fr))">${T.map(t=>`<div class="fd-cell" data-id="${t.id}" data-ft="${tag(t)} · ${esc(setupTxt(t.setup))}|Click to open it big and turn it in 3D."><canvas></canvas></div>`).join('')}</div>`;
  host.querySelectorAll('.fd-cell').forEach(c=>c.onclick=()=>{big=+c.dataset.id;ftip.hidden=true;layout();text()});
  requestAnimationFrame(paintGrid)}
function paintGrid(){if(!on||big!=null)return;const T=shownTests();
  host.querySelectorAll('.fd-cell').forEach(c=>{const t=T.find(x=>x.id===+c.dataset.id);if(!t)return;const cv=c.querySelector('canvas'),p=dpr(),w=Math.round(c.clientWidth*p),h=Math.round(c.clientHeight*p);
    if(!w||!h)return;if(cv.width!==w||cv.height!==h){cv.width=w;cv.height=h}draw(cv.getContext('2d'),w,h,t,{pr:p,bg:scr(),axes:st.axes})});
  dirty=false}
const RATIOS={screen:null,'16:9':16/9,'4:3':4/3,'3:2':3/2,'1:1':1,'4:5':4/5};
/* the plot's size on screen in css px: the whole space, or the largest box of the chosen shape that fits, centred */
function plotBox(bc){const W=bc.clientWidth,H=bc.clientHeight,r=RATIOS[st.ratio];if(!r)return{x:0,y:0,w:W,h:H};const w=Math.min(W,H*r),h=w/r;return{x:(W-w)/2,y:(H-h)/2,w,h}}
function paintBig(live){const bc=host.querySelector('.fd-bc');if(!bc)return;const cv=bc.querySelector('canvas'),p=dpr(),B=plotBox(bc),w=Math.round(B.w*p),h=Math.round(B.h*p);
  Object.assign(cv.style,{left:B.x+'px',top:B.y+'px',width:B.w+'px',height:B.h+'px'});
  if(!w||!h)return;if(cv.width!==w||cv.height!==h){cv.width=w;cv.height=h}bigOut={axes:[]};draw(cv.getContext('2d'),w,h,curT(),{pr:p,bg:scr(),axes:st.axes,time:driftT,live:!!live,full:true,out:bigOut});
  /* "Add a point": a ring on the nearest line and the value it will get */
  if(armPin&&hoverPin&&bigOut.proj){const g=cv.getContext('2d'),q=bigOut.proj(hoverPin),bp=bigOut.b&&bigOut.b.polar,v=bp?Math.hypot(hoverPin[0],hoverPin[1])+(bp.c0||0):hoverPin[1],dk=scr()==='white';
    g.save();g.strokeStyle=dk?'#000':'#fff';g.lineWidth=2*p;g.beginPath();g.arc(q[0],q[1],9*p,0,7);g.stroke();g.beginPath();g.arc(q[0],q[1],2.5*p,0,7);g.fillStyle=g.strokeStyle;g.fill();
    g.font=`600 ${12*p}px "Space Grotesk",sans-serif`;const tx=v.toFixed(1)+' dB',tw=g.measureText(tx).width;g.fillStyle=dk?'#fff':'#000';g.globalAlpha=.85;g.fillRect(q[0]+12*p,q[1]-26*p,tw+10*p,18*p);
    g.globalAlpha=1;g.fillStyle=dk?'#000':'#fff';g.fillText(tx,q[0]+17*p,q[1]-12*p);g.restore()}}
function focusMark(){const el=panel.querySelector(`[data-mk="${selMark}"]`);if(el){el.scrollIntoView({block:'nearest'});el.focus()}}
function delMark(i){marks[big].splice(i,1);if(!marks[big].length)delete marks[big];selMark=null;saveMarks();paintBig();text()}
function step(d){const T=shownTests(),i=T.findIndex(t=>t.id===big);if(T[i+d]){big=T[i+d].id;selMark=null;layout();text()}}
const repaint=()=>{if(big!=null||ovMode())paintBig();else paintGrid()};
new ResizeObserver(()=>{if(on)repaint()}).observe(host);
addEventListener('keydown',e=>{if(on&&selLink!=null&&(e.key==='Delete'||e.key==='Backspace')&&!/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)){delLink(selLink);e.preventDefault();return}
  if(on&&armPin&&e.key==='Escape'){armPin=false;hoverPin=null;paintBig();text();return}
  if(on&&selLink!=null&&e.key==='Escape'){selLink=null;paintBig();text();return}
  if(!on||big==null||e.target.tagName==='INPUT')return;if((e.key==='Delete'||e.key==='Backspace')&&selMark!=null){delMark(selMark);return}
  if(e.key==='Escape'){if(selMark!=null){selMark=null;paintBig();text();return}big=null;layout();text()}if(e.key==='ArrowLeft')step(-1);if(e.key==='ArrowRight')step(1)});

/* ---------------------------------------------------------------- saving pictures */
function download(cv,file){cv.toBlob(b=>{if(!b)return;const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download=file;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),4000)},'image/png')}
const stamp=()=>new Date().toISOString().slice(0,16).replace(/[:T]/g,'-');
function saveOne(angle){const t=curT();if(!t)return;const bc=host.querySelector('.fd-bc'),k=st.scale,B=plotBox(bc),w=Math.round(B.w*k),h=Math.round(B.h*k);
  const cv=document.createElement('canvas');cv.width=w;cv.height=h;const s0=selMark;selMark=null;draw(cv.getContext('2d'),w,h,t,{pr:k,bg:st.bg,axes:st.axes,time:driftT,full:true});selMark=s0;
  download(cv,`findings-${((big!=null?tag(t):(st.ui==='build'?st.chartName||'chart':st.gname||'overlay'))+(typeof angle==='string'?'-'+angle:'')).replace(/[^\p{L}\p{N}-]+/gu,'-')}-${st.ui==='build'?'chart':st.map}-${st.bg}-${k}x-${stamp()}.png`)}
function saveSheet(){const T=shownTests();if(!T.length)return;const cols=Math.min(st.cols,T.length),rows=Math.ceil(T.length/cols);
  /* each cell 400 px × size, kept under the browser's largest canvas (16,000 px a side) */
  const cell=Math.floor(Math.min(400*st.scale,15000/cols,15000/rows)),gap=Math.round(cell*.02),k=cell/400*Math.max(1,st.scale/2);
  const cv=document.createElement('canvas');cv.width=cols*cell+(cols-1)*gap;cv.height=rows*cell+(rows-1)*gap;const g=cv.getContext('2d');
  if(!isClr(st.bg)){g.fillStyle=BGC[st.bg]||'#000';g.fillRect(0,0,cv.width,cv.height)}
  const one=document.createElement('canvas');one.width=one.height=cell;
  T.forEach((t,i)=>{draw(one.getContext('2d'),cell,cell,t,{pr:k,bg:st.bg,axes:st.axes});g.drawImage(one,(i%cols)*(cell+gap),Math.floor(i/cols)*(cell+gap))});
  download(cv,`findings-sheet-${st.map}-${st.bg}-${st.scale}x-${stamp()}.png`)}

/* ---------------------------------------------------------------- panel */
const tt=(a,b)=>`data-ft="${esc(a)}|${esc(b)}"`;
const chip=(attr,v,label,pressed,help)=>`<button data-${attr}="${esc(v)}" aria-pressed="${pressed}" ${help?tt(label,help):''}>${esc(label)}</button>`;
const sl=(id,label,min,max,stp,val,help,fmt=v=>v)=>`<div class="ctl" ${tt(label,help)}><label for="${id}" class="fd-help"><span>${label}</span></label><output id="${id}-o">${fmt(val)}</output><input type="range" id="${id}" min="${min}" max="${max}" step="${stp}" value="${val}"></div>`;
function gcard(g,id,mine){const act=st.gname===g.name&&!st.gdirty;
  return`<div class="fd-g${act?' on':''}"><button data-g="${id}"><b>${esc(g.name)}${act?'':st.gname===g.name?' · edited':''}</b><span>${esc(g.desc||'')}</span><small>${mine?'yours':g.group==='exp'?'experimental':g.group==='focus'?'focus':g.group==='rings'?'rings':'standard'} · ${{phase:'phase portrait',sweep:'frequency sweep',rings:'spectrum rings',decay:'down the corridor',byfacade:'across façades',bysetup:'façade ranking',bygap:'across gaps'}[g.set.map]} · ${AGG[g.set.map]?'one chart':g.set.layout==='overlay'?'overlay':'sheet'}</small></button>${mine?`<button class="x" data-gx="${id.slice(1)}" aria-label="Delete ${esc(g.name)}" ${tt('Delete','Removes this saved graph (click twice).')}>✕</button>`:''}</div>`}
let gArmed=null;
function pointsPanel(){
  if(big==null)return'<p style="font-size:12px;color:#8d8c92">Open a test to add your own points: click the trace and type a note. The sheet shows the point numbers, the big view and saved pictures the full labels.</p>';
  const t=tests.find(x=>x.id===big),Q=poiList(t,built(t)).filter(p=>p.mine);
  return`<p style="font-size:12px;color:#8d8c92">${st.poiMine?'Click the trace to add a point; it snaps to the nearest reading. Drag a point to slide it along the trace; Delete removes the selected one.':'Turn on My points to add and see your own.'}</p>
  ${Q.length?`<ul class="fd-marks">${Q.map(p=>`<li class="${p.idx===selMark?'on':''}"><b>${p.num}</b><div><span>${esc(p.txt)}</span><input data-mk="${p.idx}" value="${esc(p.note)}" placeholder="Add a note" maxlength="60" aria-label="Note for point ${p.num}"></div><button data-mkx="${p.idx}" aria-label="Delete point ${p.num}" ${tt('Delete','Removes this point.')}>✕</button></li>`).join('')}</ul>`:''}`}
const tog=(id,label,v,help)=>`<button id="${id}" aria-pressed="${v}" ${tt(label,help)}>${label}</button>`;
/* the panel is redrawn on every change: keep where it (and the test list) was scrolled, so a click doesn't jump to the top */
function text(){if(!on)return;const top=panel.scrollTop,lst=panel.querySelector('.fd-list'),ltop=lst?lst.scrollTop:0;text0();
  const keep=()=>{panel.scrollTop=top;const l=panel.querySelector('.fd-list');if(l)l.scrollTop=ltop};keep();requestAnimationFrame(keep)}
const MODES=()=>`<div class="fd-chips fd-modes">${chip('ui','build','Chart builder',st.ui==='build','Build your own chart from a form: one measurement, one variable across, optional lines, filters. Nothing hidden.')}${chip('ui','views','Visual views',st.ui==='views','The traces, rings, overlays and the starter graphs.')}</div>`;
/* the builder's Points section: the selected point and the tests behind it, hidden points, left-out tests, notes, values by hand */
function pointsBox(recs){const c=st.chart,sel=st.selPt,xs=[...new Set(recs.map(r=>r[c.x]))].sort((a,b)=>vSort(c.x,a,b)),ser=c.by==='none'?[]:[...new Set(recs.map(r=>r[c.by]))].sort((a,b)=>vSort(c.by,a,b));
  const pname=(x,sv)=>vName(c.x,x)+(c.by==='none'||sv==null||sv==='all'?'':' · '+vName(c.by,sv));
  let h=`<h3>Points</h3><p style="font-size:12px;color:#8d8c92">Click a point on the chart to see what is behind it, hide it, or leave out a test. Notes and values by hand are saved with the chart.</p>`;
  if(selLink!=null&&(c.links||[])[selLink]){const l=c.links[selLink],[ax,as]=l.a.split('|'),[bx,bs]=l.b.split('|');
    h+=`<div class="fd-sum"><b>Selected line</b>${esc(pname(ax,as))} → ${esc(pname(bx,bs))}
      <div class="fd-form" style="margin-top:6px"><label>Label<input id="ln-text" value="${esc(l.text||'')}" placeholder="Optional; Δ is added" maxlength="40"></label></div>
      <div class="fd-chips"><small>Colour</small><button data-lnc="" aria-pressed="${!l.color}">Auto</button>${PCOLS.map(cl=>`<button data-lnc="${cl}" aria-pressed="${l.color===cl}" aria-label="Line colour ${cl}" class="sw-b" style="--c:${cl}"></button>`).join('')}</div>
      <div class="fd-chips">${tog('ln-dv','Show the difference',l.show!==false,'Show the difference (in dB) on the line.')}${tog('ln-sym','Δ symbol',l.sym!==false,'The triangle (Δ) in front of the difference. Off = just the number, e.g. −18.1 dB.')}<button id="ln-symall" ${tt('All lines','Give every connection on this plot the same Δ setting as this one.')}>Same for all lines</button>${tog('ln-lnum','Number on its own line',!!l.lnum,'Your label text on one line, the difference under it.')}</div>
      ${sl('ln-size','Label size',.6,2.5,.05,l.lsize||1,'Size of this connection\'s label.',v=>(+v).toFixed(2))}${sl('ln-wrap','Wrap width',0,40,1,l.wrap||0,'Long labels wrap at about this many characters. 0 = one line.',v=>+v?v:'off')}<div class="fd-chips">${l.dx!=null?'<button id="ln-pos">Label back on the line</button>':''}</div>
      <div class="row"><button id="ln-del" style="border:1px solid #ff3b30;color:#ff6b62">Delete this line</button><button id="ln-unsel">Deselect</button></div><span style="font-size:11.5px;color:#8d8c92">Drag its label anywhere; a dotted leader links it to the line. Or press Delete. Click a line on the chart to select it.</span></div>`}
  if(sel){const R=recs.filter(r=>r[c.x]===sel.x&&(c.by==='none'||r[c.by]===sel.sv)),by=new Map();for(const r of R)(by.get(r.test)||by.set(r.test,[]).get(r.test)).push(r.v);
    const m=R.length?R.reduce((a,r)=>a+r.v,0)/R.length:null;
    h+=`<div class="fd-sum"><b>Selected · ${esc(pname(sel.x,sel.sv))}</b>${m!=null?`${m.toFixed(1)} dB, the average of ${R.length} readings from ${by.size} test${by.size>1?'s':''}:`:'No readings.'}
      <ul class="fd-list" style="max-height:160px">${[...by].map(([id,vs])=>`<li><input type="checkbox" checked data-exs="${id}" aria-label="Use S${id}"><span>S${id} · ${esc(setupTxt(tests.find(t=>t.id===+id).setup))} · ${(vs.reduce((a,v)=>a+v,0)/vs.length).toFixed(1)} dB · n ${vs.length}</span></li>`).join('')}</ul>
      <div class="row"><button id="cb-hide" style="border:1px solid #55545a;color:#fff">Hide this point</button><button id="cb-unsel">Deselect</button></div><span style="font-size:11.5px;color:#8d8c92">Unticking a test leaves it out of the whole chart.</span></div>
    ${lookBox(sel.x+'|'+sel.sv)}`}
  const hid=c.hide||[],ex=c.ex||[];
  if(hid.length)h+=`<div class="fd-chips"><small>Hidden points</small>${hid.map((k,i)=>{const[x,sv]=k.split('|');return`<button data-unh="${i}" ${tt('Bring back','Show this point again.')}>${esc(pname(x,sv))} ↺</button>`}).join('')}</div>`;
  if(ex.length)h+=`<div class="fd-chips"><small>Tests left out</small>${ex.map((id,i)=>`<button data-unx="${i}" ${tt('Bring back','Use this test again.')}>S${id} ↺</button>`).join('')}</div>`;
  if((c.links||[]).length)h+=`<div class="fd-chips"><small>Comparison lines · click one on the chart to select it</small></div><ul class="fd-marks">${c.links.map((l,i)=>{const[ax,as]=l.a.split('|'),[bx,bs]=l.b.split('|');
    return`<li><b>⇢</b><div><span>${esc(pname(ax,as))} → ${esc(pname(bx,bs))}</span><input data-lt="${i}" value="${esc(l.text||'')}" placeholder="Label (optional; Δ is added)" maxlength="40"></div><button data-lx="${i}" aria-label="Delete line">✕</button></li>`}).join('')}</ul>`;
  h+=`<div class="fd-chips"><small>Notes</small><button id="cb-note" ${armNote?'aria-pressed="true"':''} style="border:1px solid #55545a;color:#fff">${armNote?'Now click the chart…':'Add a note'}</button></div>
  ${(c.notes||[]).length?`<ul class="fd-marks">${c.notes.map((n,i)=>`<li><b>◆</b><div><input data-nt="${i}" value="${esc(n.text||'')}" placeholder="Write the note" maxlength="80"></div><button data-ntx="${i}" aria-label="Delete note">✕</button></li>`).join('')}</ul>`:''}
  <div class="fd-chips"><small>Values by hand</small></div>
  ${(c.manual||[]).length?`<ul class="fd-marks">${c.manual.map((m,i)=>`<li><b>□</b><div><span>${esc((m.label?m.label+' · ':'')+vName(m.xv,m.x)+(m.bv&&m.sv?' · '+vName(m.bv,m.sv):'')+' · '+(+m.v).toFixed(1)+' dB')}${m.xv!==c.x?' (shown when Across = '+VARS[m.xv]+')':''}</span></div><button data-mnx="${i}" aria-label="Delete value">✕</button></li>`).join('')}</ul>`:''}
  <div class="fd-form fd-hand"><label>At${`<select id="cb-hx">${xs.map(x=>`<option value="${esc(x)}">${esc(vName(c.x,x))}</option>`).join('')}</select>`}</label>
   ${ser.length?`<label>Line<select id="cb-hs">${ser.map(x=>`<option value="${esc(x)}">${esc(vName(c.by,x))}</option>`).join('')}</select></label>`:''}
   <label>Value (dB)<input id="cb-hv" type="number" step="0.1" placeholder="e.g. 12.5"></label><label>Label<input id="cb-hl" maxlength="40" placeholder="e.g. sound meter, real site"></label>
   <button id="cb-hadd" style="justify-self:start;border:1px solid #55545a;color:#fff">Add value</button></div>`;
  return h}
/* the look of the selected point: only how it is drawn, never its value */
const PCOLS=['#F2F1EC','#35D8D0','#7FB2FF','#9A72FF','#FF4F8B','#FFD45E','#6CFFAE','#FF9F5A','#111114'];
/* ---------------------------------------------------------------- camera angles: presets and your own, and a picture from each */
const CAMS=[['front','Front',0,0],['three','Three-quarter',.55,-.32],['iso','Isometric',.785,-.615],['top','Top',0,-1.45],['side','Side',1.5,-.12],['low','Low angle',.45,.3],['back','Back three-quarter',2.5,-.32]];
const VKEY='sound-syntax-findings-views-v1';let views=[];try{views=JSON.parse(localStorage.getItem(VKEY)||'[]')||[]}catch(e){views=[]}
const saveViews=()=>{try{localStorage.setItem(VKEY,JSON.stringify(views))}catch(e){}};
/* a flat chart has no depth, so any angle but Front gives it some */
function goCam(yaw,pitch,zoom,depth){st.yaw=yaw;st.pitch=pitch;st.zoom=zoom||1;if(depth!=null)st.depth=depth;else if(!(yaw===0&&pitch===0)&&st.depth<.3)st.depth=1;
  if(st.ui==='build'&&st.depth>0&&!(yaw===0&&pitch===0))st.chart.view='3d';save()}
const camNow=()=>{const c=CAMS.find(([,,y,p])=>Math.abs(st.yaw-y)<.01&&Math.abs(st.pitch-p)<.01);return c?c[0]:null};
function camBox(){const cur=camNow();
  return`<h3>Camera</h3>
  <div class="fd-chips"><small>Angles</small>${CAMS.map(([k,l])=>chip('cam',k,l,cur===k,'')).join('')}</div>
  ${views.length?`<div class="fd-chips"><small>Your angles</small>${views.map((v,i)=>`<span class="fd-vw"><button data-vw="${i}">${esc(v.name)}</button><button data-vwx="${i}" aria-label="Delete ${esc(v.name)}">✕</button></span>`).join('')}</div>`:''}
  <div class="fd-gsave" style="grid-template-columns:minmax(0,1fr) auto"><input id="vw-name" maxlength="30" placeholder="Name this angle"><button id="vw-save" ${tt('Save angle','Keeps the current turn, tilt, zoom and depth under this name.')}>Save angle</button></div>
  <div class="fd-save"><button id="vw-all" ${tt('A picture from every angle','Saves one PNG per angle (the presets and yours), named after the angle, with the background and size set under Picture. The browser may ask to allow several downloads.')}>A picture from every angle</button><span id="vw-msg" style="font-size:12px;color:#8d8c92"></span></div>`}
function gridCtl(){return`<h3>Grid</h3>
  <div class="fd-chips">${tog('g-v','Vertical lines',st.gV!==false,'Lines up from each X value (spokes on the rings).')}${tog('g-h','Horizontal lines',st.gH!==false,'Lines across at the Y values (circles on the rings).')}${tog('g-vb','Bold verticals',!!st.gVB,'Stronger, thicker vertical lines, e.g. one per tone or façade.')}${tog('g-dash','Dashed',!!st.gDash,'Dashed grid lines.')}</div>
  ${sl('g-str','Grid strength',0,3,.05,st.gStr??1,'How visible the grid is: 0 hides it, 1 is the usual light grid.',v=>(+v).toFixed(2))}
  ${sl('g-w','Grid line width',.3,5,.05,st.gW??1,'Thickness of the grid lines.',v=>(+v).toFixed(2))}
  ${sl('g-n','Horizontal lines (about)',2,12,1,st.gN||5,'Roughly how many dB lines across (rounded to tidy values).',v=>v)}`}
function axisCtl(){const row=(k,l)=>`<div class="fd-axr">${tog('axh-'+k,l,!(st.axHide||{})[k],'Show the '+l+' axis title.')}<input data-axt="${k}" maxlength="60" placeholder="Automatic" value="${esc((st.axTxt||{})[k]||'')}" aria-label="${l} axis title">${(st.axOff||{})[k]?`<button data-axr="${k}">Reset position</button>`:''}</div>`;
  return`<h3>Axis titles</h3><p style="font-size:12px;color:#8d8c92">Drag a title on the plot to move it; type to rename it (empty = automatic). On the rings, Y is the radius.</p>${row('x','X')}${row('y','Y')}${row('z','Z')}`}
function gridWire(){
  for(const k of['x','y','z']){const t=$('axh-'+k);if(!t)continue;const up=re=>{if(st.ui==='build')st.chartDirty=true;else st.gdirty=true;save();if(re)text();repaint()};
    t.onclick=()=>{st.axHide={...(st.axHide||{}),[k]:!(st.axHide||{})[k]};up(1)};
    const inp=panel.querySelector(`[data-axt="${k}"]`);inp.oninput=()=>{st.axTxt={...(st.axTxt||{}),[k]:inp.value};up(0)};
    const r=panel.querySelector(`[data-axr="${k}"]`);if(r)r.onclick=()=>{const o2={...(st.axOff||{})};delete o2[k];st.axOff=o2;up(1)}}if(!$('g-v'))return;const up=re=>{if(st.ui==='build')st.chartDirty=true;else st.gdirty=true;save();if(re)text();repaint()};
  for(const[id,k]of[['g-v','gV'],['g-h','gH'],['g-vb','gVB'],['g-dash','gDash']])$(id).onclick=()=>{st[k]=k==='gV'||k==='gH'?st[k]===false:!st[k];up(1)};
  for(const[id,k,f]of[['g-str','gStr',2],['g-w','gW',2],['g-n','gN',0]]){const el=$(id);el.oninput=()=>{st[k]=+el.value;$(id+'-o').textContent=f?(+el.value).toFixed(f):el.value;up(0)}}}
function themeWire(){gridWire();panel.querySelectorAll('[data-ratio]').forEach(b=>b.onclick=()=>{st.ratio=b.dataset.ratio;if(st.ui==='build')st.chartDirty=true;else st.gdirty=true;save();text();layout()});
  colourWire();panel.querySelectorAll('[data-xl]').forEach(b=>b.onclick=()=>{st.xlab=b.dataset.xl;if(st.ui==='build')st.chartDirty=true;else st.gdirty=true;save();text();repaint()});
  panel.querySelectorAll('[data-th]').forEach(b=>b.onclick=()=>{st.theme=b.dataset.th;applyTheme();save();text();layout()})}
function camWire(){const go=()=>{cache.clear();text();layout()};
  panel.querySelectorAll('[data-cam]').forEach(b=>b.onclick=()=>{const c=CAMS.find(x=>x[0]===b.dataset.cam);goCam(c[2],c[3],1);go()});
  panel.querySelectorAll('[data-vw]').forEach(b=>b.onclick=()=>{const v=views[+b.dataset.vw];goCam(v.yaw,v.pitch,v.zoom,v.depth);go()});
  panel.querySelectorAll('[data-vwx]').forEach(b=>b.onclick=()=>{views.splice(+b.dataset.vwx,1);saveViews();text()});
  $('vw-save').onclick=()=>{const nm=$('vw-name').value.trim();if(!nm){$('vw-name').focus();return}const v={name:nm,yaw:st.yaw,pitch:st.pitch,zoom:st.zoom,depth:st.depth};
    const i=views.findIndex(x=>x.name===nm);if(i>=0)views[i]=v;else views.push(v);saveViews();text()};
  $('vw-all').onclick=async()=>{const t=curT();if(!t){$('vw-msg').textContent=' Open a test, the overlay or a chart first.';return}
    const keep={yaw:st.yaw,pitch:st.pitch,zoom:st.zoom,depth:st.depth,cv:st.chart.view},list=CAMS.map(([k,l,y,p])=>({name:l,yaw:y,pitch:p,zoom:1})).concat(views);
    for(let i=0;i<list.length;i++){const v=list[i];$('vw-msg').textContent=` ${i+1} / ${list.length}…`;goCam(v.yaw,v.pitch,v.zoom,v.depth);saveOne(v.name);await new Promise(r=>setTimeout(r,400))}
    st.chart.view=keep.cv;delete keep.cv;Object.assign(st,keep);save();text();layout()}}
function lookBox(key){const c=E(),own=(c.look||{})[key]||{},lk={...(c.lookAll||{}),...own};
  return`<div class="fd-sum fd-lookbox"><b>Look of this point</b><span style="font-size:11.5px;color:#8d8c92">Only how it is drawn: the value stays the same. Drag its label on the chart to move it.</span>
   <div class="fd-chips"><small>Label</small>${tog('pl-on','Show label',lk.label!==false&&!(c.nolabels&&own.label!==true),'Show or hide this point\'s label.')}${tog('pl-addv','Add the value',!!lk.addv,'Put the value (and n) after your text.')}${own.dx!=null?'<button id="pl-pos">Reset position</button>':''}</div>
   <div class="fd-form"><label>Text<input id="pl-text" maxlength="60" placeholder="Default: ${st.ui==='build'?'value · n':'its label'}" value="${esc(lk.text||'')}"></label></div>
   ${sl('pl-lsize','Label size',.6,2.5,.05,lk.lsize||1,'Size of this label\'s text.',v=>(+v).toFixed(2))}
   ${sl('pl-wrap','Wrap width',0,40,1,lk.lwrap||0,'Long labels wrap onto several lines at about this many characters. 0 = one line.',v=>+v?v:'off')}
   <div class="fd-chips">${tog('pl-lnum','Number on its own line',!!lk.lnum,'The value (and n) goes on a line under the label text.')}</div>
   <div class="fd-chips"><small>Label colour</small><button data-lc="" aria-pressed="${!lk.lcolor}">Same as point</button>${PCOLS.map(cl=>`<button data-lc="${cl}" aria-pressed="${lk.lcolor===cl}" aria-label="Label colour ${cl}" class="sw-b" style="--c:${cl}"></button>`).join('')}</div>
   <div class="fd-chips"><small>Label style</small>${tog('pl-bold','Bold',!!lk.lbold,'Bold label text.')}${tog('pl-plate','Plate behind',!!lk.lplate,'A box behind the label so it reads over lines.')}</div>
   <div class="fd-chips"><small>Marker</small>${[['brackets','Brackets'],['dot','Dot'],['ring','Ring'],['square','Square'],['cross','Cross'],['none','None']].map(([k,l])=>chip('pm',k,l,(lk.marker||'brackets')===k,'')).join('')}</div>
   ${sl('pl-size','Size',.4,3,.05,lk.size||1,'Size of the marker.',v=>(+v).toFixed(2))}
   <div class="fd-chips"><small>Colour</small><button data-pc="" aria-pressed="${!lk.color}">Auto</button>${PCOLS.map(cl=>`<button data-pc="${cl}" aria-pressed="${lk.color===cl}" aria-label="Colour ${cl}" class="sw-b" style="--c:${cl}"></button>`).join('')}</div>
   <div class="fd-chips"><small>Emphasis</small>${[['normal','Normal'],['strong','Stand out'],['dim','Fade back']].map(([k,l])=>chip('pe',k,l,(lk.emph||'normal')===k,'')).join('')}</div>
   <div class="row"><button id="pl-link" style="border:1px solid #55545a;color:#fff" ${tt('Connect to another point','Then click a second point on the chart: a dashed line joins them, labelled with the difference (second minus first).')}>${armLink?'Now click another point…':'Connect to another point'}</button></div>
   <div class="row"><button id="pl-all" style="border:1px solid #55545a;color:#fff" ${tt('Apply to all points','Gives every point on this plot this marker, size, colour, emphasis and label style (not the text or position).')}>Apply to all points</button><button id="pl-reset">Reset this point</button>${c.lookAll?'<button id="pl-resetall">Reset all</button>':''}</div></div>`}
function lookWire(){const c=E(),key=selKey();if(!key||!$('pl-on'))return;const own=()=>((c.look=c.look||{})[key]=c.look[key]||{});
  const up=()=>{touched();paintBig();text()},eff=()=>({...(c.lookAll||{}),...own()});
  $('pl-on').onclick=()=>{const on=eff().label!==false&&!(c.nolabels&&own().label!==true);own().label=!on;up()};$('pl-addv').onclick=()=>{own().addv=!eff().addv;up()};
  if($('pl-pos'))$('pl-pos').onclick=()=>{delete own().dx;delete own().dy;up()};
  $('pl-text').oninput=e=>{own().text=e.target.value;touched();paintBig()};
  panel.querySelectorAll('[data-pm]').forEach(b=>b.onclick=()=>{own().marker=b.dataset.pm;up()});
  panel.querySelectorAll('[data-pe]').forEach(b=>b.onclick=()=>{own().emph=b.dataset.pe;up()});
  panel.querySelectorAll('[data-pc]').forEach(b=>b.onclick=()=>{own().color=b.dataset.pc;if(!b.dataset.pc)delete own().color;up()});
  const sz=$('pl-size');sz.oninput=()=>{own().size=+sz.value;$('pl-size-o').textContent=(+sz.value).toFixed(2);touched();paintBig()};
  $('pl-all').onclick=()=>{const e=eff(),all={};const KS=['marker','size','color','emph','label','lsize','lcolor','lbold','lplate','lwrap','lnum'];for(const k of KS)if(e[k]!=null)all[k]=e[k];c.lookAll=all;
    for(const k in c.look){for(const q of KS)delete c.look[k][q]}up()};
  $('pl-reset').onclick=()=>{delete c.look[key];up()};
  const ls=$('pl-lsize');ls.oninput=()=>{own().lsize=+ls.value;$('pl-lsize-o').textContent=(+ls.value).toFixed(2);touched();paintBig()};
  panel.querySelectorAll('[data-lc]').forEach(b=>b.onclick=()=>{if(b.dataset.lc)own().lcolor=b.dataset.lc;else delete own().lcolor;up()});
  $('pl-bold').onclick=()=>{own().lbold=!eff().lbold;up()};$('pl-lnum').onclick=()=>{own().lnum=!eff().lnum;up()};
  const wr=$('pl-wrap');wr.oninput=()=>{own().lwrap=+wr.value;$('pl-wrap-o').textContent=+wr.value?wr.value:'off';touched();paintBig()};$('pl-plate').onclick=()=>{own().lplate=!eff().lplate;up()};
  $('pl-link').onclick=()=>{armLink=armLink?null:key;text()};if($('pl-resetall'))$('pl-resetall').onclick=()=>{delete c.lookAll;c.look={};up()}}
function delLink(i){const c=E();if(!c.links||!c.links[i])return;c.links.splice(i,1);selLink=null;touched();paintBig();text()}
function vxPanel(){if(big==null&&!ovMode())return`<h3>Look, lines and notes</h3><p style="font-size:12px;color:#8d8c92">Open a test (or use the overlay or a focus view) to style points, connect them and add notes.</p>`;
  const ed=E(),pts=bigOut.pts||[],pname=k=>{const p=pts.find(q=>q.key===k);return p?String(p.txt):k};
  let h=`<h3>Look, lines and notes</h3><p style="font-size:12px;color:#8d8c92">Click a labelled point to style it or connect it to another; drag a label to move it. Turn off <b>Tone results</b> (under Points) to hide the automatic points. Kept with the saved graph, for this plot.</p>
  <div class="fd-chips">${tog('vx-pts','Points',!ed.nopoints,'Show the points (markers and labels). Off = only the traces.')}${tog('vx-lbl','Labels',!ed.nolabels,'Show the labels. Off = markers only; one label can be turned back on in its look.')}</div>
  <div class="fd-form"><label>Title<input id="vx-title" maxlength="60" placeholder="${esc(big!=null?'S'+big:st.gname||'Usual title')}" value="${esc(ed.title||'')}"></label>
   <label>Description<textarea id="vx-desc" rows="2" maxlength="200" placeholder="Under the title; Enter for a new line">${esc(ed.desc||'')}</textarea></label>
   <p>Both update as you type. Leave empty for the usual title and line. ${tog('vx-sub','Show description',!ed.hideSub,'Show or hide the line under the title.')}</p></div>`;
  if(selLink!=null&&(ed.links||[])[selLink]){const l=ed.links[selLink];
    h+=`<div class="fd-sum"><b>Selected line</b>${esc(pname(l.a))} → ${esc(pname(l.b))}
      <div class="fd-form" style="margin-top:6px"><label>Label<input id="ln-text" value="${esc(l.text||'')}" placeholder="Optional; Δ is added" maxlength="40"></label></div>
      <div class="fd-chips"><small>Colour</small><button data-lnc="" aria-pressed="${!l.color}">Auto</button>${PCOLS.map(cl=>`<button data-lnc="${cl}" aria-pressed="${l.color===cl}" aria-label="Line colour ${cl}" class="sw-b" style="--c:${cl}"></button>`).join('')}</div>
      <div class="fd-chips">${tog('ln-dv','Show the difference',l.show!==false,'Show the difference (in dB) on the line.')}${tog('ln-sym','Δ symbol',l.sym!==false,'The triangle (Δ) in front of the difference. Off = just the number, e.g. −18.1 dB.')}<button id="ln-symall" ${tt('All lines','Give every connection on this plot the same Δ setting as this one.')}>Same for all lines</button>${tog('ln-lnum','Number on its own line',!!l.lnum,'Your label text on one line, the difference under it.')}</div>
      ${sl('ln-size','Label size',.6,2.5,.05,l.lsize||1,'Size of this connection\'s label.',v=>(+v).toFixed(2))}${sl('ln-wrap','Wrap width',0,40,1,l.wrap||0,'Long labels wrap at about this many characters. 0 = one line.',v=>+v?v:'off')}<div class="fd-chips">${l.dx!=null?'<button id="ln-pos">Label back on the line</button>':''}</div>
      <div class="row"><button id="ln-del" style="border:1px solid #ff3b30;color:#ff6b62">Delete this line</button><button id="ln-unsel">Deselect</button></div><span style="font-size:11.5px;color:#8d8c92">Drag its label anywhere; a dotted leader links it to the line. Or press Delete. Click a line on the plot to select it.</span></div>`}
  if(st.vsel)h+=`<div class="fd-sum"><b>Selected · ${esc(pname(st.vsel))}</b></div>${lookBox(st.vsel)}`;
  if((ed.links||[]).length)h+=`<div class="fd-chips"><small>Comparison lines · click one on the plot to select it</small></div><ul class="fd-marks">${ed.links.map((l,i)=>`<li><b>⇢</b><div><span>${esc(pname(l.a))} → ${esc(pname(l.b))}</span><input data-lt="${i}" value="${esc(l.text||'')}" placeholder="Label (optional; Δ is added)" maxlength="40"></div><button data-lx="${i}" aria-label="Delete line">✕</button></li>`).join('')}</ul>`;
  h+=`<div class="fd-chips"><small>Your points</small><button id="vx-addpt" ${armPin?'aria-pressed="true"':''} style="border:1px solid #55545a;color:#fff">${armPin?'Now click a line… (Esc to stop)':'Add a point'}</button></div>`;
  h+=`${(ed.pins||[]).length?`<ul class="fd-marks">${ed.pins.map((q,i)=>`<li class="${st.vsel==='pin|'+i?'on':''}"><b>●</b><div><input id="pin-t${i}" data-pt="${i}" value="${esc(q.text||'')}" placeholder="Label (the value is added)" maxlength="50"></div><button data-ptx="${i}" aria-label="Delete point">✕</button></li>`).join('')}</ul>`:'<p style="font-size:12px;color:#8d8c92;margin:0 0 8px">None yet. Press Add a point, then click on a line: it snaps to the nearest line and shows the value first. Drag a point to slide it along the lines.</p>'}`;
  h+=`<div class="fd-chips"><small>Notes</small><button id="cb-note" ${armNote?'aria-pressed="true"':''} style="border:1px solid #55545a;color:#fff">${armNote?'Now click the plot…':'Add a note'}</button></div>
  ${(ed.notes||[]).length?`<ul class="fd-marks">${ed.notes.map((n,i)=>`<li><b>◆</b><div><input data-nt="${i}" value="${esc(n.text||'')}" placeholder="Write the note" maxlength="80"></div><button data-ntx="${i}" aria-label="Delete note">✕</button></li>`).join('')}</ul>`:''}`;
  return h}
function vxWire(){if(!$('vx-pts'))return;const ed=E(),redo=()=>{touched();paintBig();text()};
  $('vx-pts').onclick=()=>{ed.nopoints=!ed.nopoints;redo()};$('vx-lbl').onclick=()=>{ed.nolabels=!ed.nolabels;redo()};
  $('vx-addpt').onclick=()=>{armPin=!armPin;armNote=false;armLink=null;hoverPin=null;text();paintBig()};
  $('vx-title').oninput=e=>{ed.title=e.target.value;touched();paintBig()};
  $('vx-desc').oninput=e=>{ed.desc=e.target.value;touched();paintBig()};$('vx-sub').onclick=()=>{ed.hideSub=!ed.hideSub;redo()};
  $('cb-note').onclick=()=>{armNote=!armNote;text()};
  panel.querySelectorAll('[data-nt]').forEach(el=>el.oninput=()=>{ed.notes[+el.dataset.nt].text=el.value;touched();paintBig()});
  panel.querySelectorAll('[data-ntx]').forEach(b=>b.onclick=()=>{ed.notes.splice(+b.dataset.ntx,1);redo()});
  panel.querySelectorAll('[data-lt]').forEach(el=>el.oninput=()=>{ed.links[+el.dataset.lt].text=el.value;touched();paintBig()});
  panel.querySelectorAll('[data-lx]').forEach(b=>b.onclick=()=>delLink(+b.dataset.lx));
  panel.querySelectorAll('[data-pt]').forEach(el=>{const i=+el.dataset.pt;el.oninput=()=>{ed.pins[i].text=el.value;touched();paintBig()};el.onfocus=()=>{if(st.vsel!=='pin|'+i){st.vsel='pin|'+i;paintBig()}}});
  panel.querySelectorAll('[data-ptx]').forEach(b=>b.onclick=()=>{const i=+b.dataset.ptx;ed.pins.splice(i,1);
    /* keys follow the list order: drop this one's look and lines, shift the later ones down */
    const re=k=>{const m=/^pin\|(\d+)$/.exec(k);if(!m)return k;const j=+m[1];return j===i?null:j>i?'pin|'+(j-1):k};
    if(ed.look){const L={};for(const k in ed.look){const n=re(k);if(n)L[n]=ed.look[k]}ed.look=L}
    if(ed.links)ed.links=ed.links.filter(l=>re(l.a)&&re(l.b)).map(l=>({...l,a:re(l.a),b:re(l.b)}));st.vsel=null;selLink=null;redo()});
  pointsWire()}
function pointsWire(){lookWire();
  if($('ln-del')){const c=E(),l=c.links[selLink],up=()=>{touched();paintBig()};
    $('ln-del').onclick=()=>delLink(selLink);$('ln-unsel').onclick=()=>{selLink=null;paintBig();text()};
    $('ln-text').oninput=e=>{l.text=e.target.value;up()};if($('ln-pos'))$('ln-pos').onclick=()=>{delete l.t;delete l.dx;delete l.dy;up();text()};$('ln-dv').onclick=()=>{l.show=l.show===false;up();text()};$('ln-sym').onclick=()=>{l.sym=l.sym===false;up();text()};
    $('ln-symall').onclick=()=>{for(const q of c.links)q.sym=l.sym;up();text()};
    $('ln-lnum').onclick=()=>{l.lnum=!l.lnum;up();text()};
    const lsz=$('ln-size');lsz.oninput=()=>{l.lsize=+lsz.value;$('ln-size-o').textContent=(+lsz.value).toFixed(2);up()};
    const lwr=$('ln-wrap');lwr.oninput=()=>{l.wrap=+lwr.value;$('ln-wrap-o').textContent=+lwr.value?lwr.value:'off';up()};
    panel.querySelectorAll('[data-lnc]').forEach(b=>b.onclick=()=>{if(b.dataset.lnc)l.color=b.dataset.lnc;else delete l.color;up();text()})}
  if(st.ui!=='build')return;   /* the rest is the builder's own (hidden points, left-out tests, values by hand) */
  const c=st.chart,redo=()=>{st.chartDirty=true;save();text();layout()};
  panel.querySelectorAll('[data-exs]').forEach(b=>b.onchange=()=>{if(!b.checked){c.ex=[...(c.ex||[]),+b.dataset.exs];redo()}});
  if($('cb-hide'))$('cb-hide').onclick=()=>{c.hide=[...(c.hide||[]),st.selPt.x+'|'+st.selPt.sv];st.selPt=null;redo()};
  if($('cb-unsel'))$('cb-unsel').onclick=()=>{st.selPt=null;text();paintBig()};
  panel.querySelectorAll('[data-unh]').forEach(b=>b.onclick=()=>{c.hide.splice(+b.dataset.unh,1);redo()});
  panel.querySelectorAll('[data-unx]').forEach(b=>b.onclick=()=>{c.ex.splice(+b.dataset.unx,1);redo()});
  $('cb-note').onclick=()=>{armNote=!armNote;text()};
  panel.querySelectorAll('[data-lt]').forEach(el=>el.oninput=()=>{c.links[+el.dataset.lt].text=el.value;st.chartDirty=true;save();paintBig()});
  panel.querySelectorAll('[data-lx]').forEach(b=>b.onclick=()=>delLink(+b.dataset.lx));
  panel.querySelectorAll('[data-nt]').forEach(el=>el.oninput=()=>{c.notes[+el.dataset.nt].text=el.value;st.chartDirty=true;save();paintBig()});
  panel.querySelectorAll('[data-ntx]').forEach(b=>b.onclick=()=>{c.notes.splice(+b.dataset.ntx,1);redo()});
  panel.querySelectorAll('[data-mnx]').forEach(b=>b.onclick=()=>{c.manual.splice(+b.dataset.mnx,1);redo()});
  $('cb-hadd').onclick=()=>{const v=parseFloat($('cb-hv').value);if(!isFinite(v)){$('cb-hv').focus();return}
    (c.manual=c.manual||[]).push({xv:c.x,x:$('cb-hx').value,bv:c.by==='none'?null:c.by,sv:$('cb-hs')?$('cb-hs').value:null,v,label:$('cb-hl').value.trim()});redo()}}
function builderPanel(){const c=st.chart,{recs,skip}=buildChart(),sel=(id,val,opts,dis)=>`<select id="${id}" ${dis?'disabled':''}>${opts.map(([k,l])=>`<option value="${k}"${k===val?' selected':''}>${esc(l)}</option>`).join('')}</select>`;
  const used=new Set(recs.map(r=>r.test)).size,f=c.f||CHF();
  const frow=v=>{const vals=chartValues(v);if(vals.length<2&&!(f[v]||[]).length)return'';return`<div class="fd-chips"><small>${v==='src'?'Source':VARS[v]}</small>${vals.map(x=>`<button data-cf="${v}|${esc(x)}" aria-pressed="${(f[v]||[]).includes(x)}">${esc(vName(v,x))}</button>`).join('')}</div>`};
  const card=(g,id,mine)=>{const act=st.chartName===g.name&&!st.chartDirty;return`<div class="fd-g${act?' on':''}"><button data-ch="${id}"><b>${esc(g.name)}${!act&&st.chartName===g.name?' · edited':''}</b><span>${esc((g.spec.desc||'').trim()||chartSub({...CH_DEF0,...g.spec}))}</span><small>${mine?'yours':g.group==='pres'?'presentation':'example'}</small></button>${mine?`<button class="x" data-chx="${id.slice(1)}" aria-label="Delete ${esc(g.name)}">✕</button>`:''}</div>`};
  panel.innerHTML=`<h2>Findings</h2>${MODES()}
  <p class="lead">Build a chart: pick what to measure, what goes across, and which tests. Every point is a plain average of the readings that match it.</p>
  <h3>Your charts</h3><div class="fd-graphs">${charts.map((g,i)=>card(g,'u'+i,true)).join('')||'<p style="font-size:12px;color:#8d8c92;margin:0">None saved yet. Start from an example below or set up the form, then Save.</p>'}</div>
  <div class="fd-chips"><small>Presentation · spectrums (tones across, clean look)</small></div><div class="fd-graphs">${CH_PRES.map((g,i)=>card(g,'p'+i,false)).join('')}</div>
  <div class="fd-chips"><small>Examples (click to load into the form)</small></div><div class="fd-graphs">${CH_EX.map((g,i)=>card(g,'e'+i,false)).join('')}</div>
  <h3>Chart</h3>
  <div class="fd-form">
   <label>Name<input id="cb-name" maxlength="50" placeholder="Name this chart" value="${esc(st.chartName)}"></label>
   <label>Description<textarea id="cb-desc" rows="2" maxlength="200" placeholder="${esc(chartSub(c))}">${esc(c.desc||'')}</textarea></label>
   <p>Shown under the name on the chart; press Enter for a new line. Leave empty for the automatic one (shown greyed in the box). ${tog('cb-sub','Show description',!c.hideSub,'Show or hide the line under the chart name.')}</p>
   <label>Measure (Y)${sel('cb-y',c.y,Object.entries(YS))}</label><p>${esc(YHELP[c.y])}</p>
   <label>Show${sel('cb-stat',c.stat||'mean',[['mean','Average'],['sd','Spread (standard deviation)']])}</label><p>${c.stat==='sd'?'How much the readings behind each point vary, in dB: low = steady from test to test, high = changes a lot. Points with fewer than 2 readings are left out.':'The plain average of the readings behind each point.'}</p>
   <label>Receiver${sel('cb-rec',c.y==='drop'?'both':(c.x==='receiver'||c.by==='receiver')?'both':c.rec,c.y==='drop'?[['both','Both (middle minus far)']]:(c.x==='receiver'||c.by==='receiver')?[['both','Both (one per line / point)']]:[['far','Far (41.5 cm)'],['mid','Middle (20.5 cm)']],c.y==='drop'||c.x==='receiver'||c.by==='receiver')}</label>
   <label>Across (X)${sel('cb-x',c.x,Object.entries(VARS).filter(([k])=>!(c.y==='drop'&&k==='receiver')))}</label>
   <label>A line per${sel('cb-by',c.by,[['none','Nothing (one line)'],...Object.entries(VARS).filter(([k])=>k!==c.x&&!(c.y==='drop'&&k==='receiver'))])}</label>
   <div class="fd-chips"><small>X labels</small>${chip('xl','text','Text',st.xlab==='text','Names along the axis.')}${chip('xl','slant','Slanted',st.xlab==='slant','Names tilted so long ones do not run into each other.')}${chip('xl','icon','Icons',st.xlab==='icon','A small drawing per category with the name under it: façade profiles, material swatches, gaps, tone waves, receivers.')}${chip('xl','none','Off',st.xlab==='none','No names (and no icons) along the axis or around the ring.')}</div>
   <div class="fd-chips"><small>View</small>${chip('cv','flat','Flat chart',c.view!=='3d','A plain 2D chart, front on.')}${chip('cv','3d','3D',c.view==='3d','Lines set apart in depth, one layer per line; drag to turn.')}${tog('cb-vals','Points',!!c.vals,'Show the points (markers and labels). Off = only the lines.')}${tog('cb-fill','Fill the frame',!!st.gfill,'The grid stretches edge to edge (flat chart only), with the numbers on the border.')}${tog('cb-lbl','Labels',!c.nolabels,'Show the labels above the points. Off = markers only. A single label can still be turned back on in Look of this point.')}</div>
  </div>
  ${pointsBox(recs)}
  <h3>Filters · none picked = all</h3>
  ${['tone','facade','material','gap','angle','src'].map(frow).join('')}
  <div class="fd-sum"><b>This chart</b>${esc(chartSub(c))}.<br>Uses ${recs.length} readings from ${used} test${used===1?'':'s'}.${skip.bare?` ${skip.bare} bare test${skip.bare>1?'s':''} left out (they are the reference).`:''}${Object.keys(skip.refs).length?' Compared with: '+Object.entries(skip.refs).map(([k,n])=>`${k} (${n} test${n>1?'s':''})`).join(', ')+'.':''}${skip.nobare?` ${skip.nobare} test${skip.nobare>1?'s':''} left out: no reference (no bare test at the same spacers, no straight plastic test either).`:''}${skip.ex?` ${skip.ex} test${skip.ex>1?'s':''} left out by you.`:''}${(c.hide||[]).length?` ${c.hide.length} point${c.hide.length>1?'s':''} hidden.`:''}${(c.manual||[]).length?` ${c.manual.length} value${c.manual.length>1?'s':''} added by hand (not averaged in).`:''}</div>
  <div class="fd-save"><button class="pri" id="cb-save">Save</button><button id="cb-saveas">Save as new</button><button id="cb-new">New chart</button><span id="cb-msg" style="font-size:12px;color:#8d8c92"></span></div>
  ${gridCtl()}
  ${axisCtl()}
  ${camBox()}
  <h3>Picture</h3>
  <div class="fd-chips"><small>Colours</small>${chip('th','brand','Export palette',st.theme!=='site','Blue #19398E, light blue #7A90C4 and orange #D97B42, with accents made from them: tones run blue → orange, middle receiver light blue, far receiver orange.')}${chip('th','site','Site colours',st.theme==='site','The colours used on the rest of the site.')}<span class="fd-pal">${['#0E2463','#19398E','#4A64A9','#7A90C4','#B9C6E3','#F0B48C','#D97B42','#A85524'].map(c=>`<i style="background:${c}"></i>`).join('')}</span></div>
  ${colourEditor()}
  <div class="fd-chips"><small>Background</small>${chip('bg','black','Black',st.bg==='black','')}${chip('bg','white','White',st.bg==='white','')}${chip('bg','clear','Transparent · for dark',st.bg==='clear','No background, made to lay over black or dark images: white text, glowing lines (screen or add blend mode works best).')}${chip('bg','clearlt','Transparent · for light',st.bg==='clearlt','No background, made to lay over white or light images: dark ink text and grid, lines darkened as on white.')}${[['blue','Blue','#19398E'],['lightblue','Light blue','#7A90C4'],['orange','Orange','#D97B42']].map(([k,l,c])=>`<button data-bg="${k}" aria-pressed="${st.bg===k}" class="fd-bgc" style="--c:${c}" ${tt(l+' background','The palette colour behind the picture; text, grid and icons turn white, and a line too close to it is drawn white.')}>${l}</button>`).join('')}</div>
  <div class="fd-chips"><small>Shape</small>${[['screen','As on screen'],['16:9','16:9'],['4:3','4:3'],['3:2','3:2'],['1:1','Square 1:1'],['4:5','Portrait 4:5']].map(([k,l])=>chip('ratio',k,l,st.ratio===k,k==='screen'?'The shape of the space on screen.':'Saved pictures (and the plot on screen) in this shape.')).join('')}</div>
  <div class="fd-chips"><small>Size</small>${[1,2,4].map(k=>chip('sc',k,k+'×',st.scale===k,'')).join('')}</div>
  <div class="fd-save"><button class="pri" id="fd-one">Save picture (PNG)</button></div>
  <details class="fd-look"><summary>Look (optional)</summary>
  ${sl('fd-lw','Line width',0.1,6,.05,st.width,'Thickness of the lines.',v=>(+v).toFixed(2))}
  ${sl('fd-gl','Lines',0,2,.05,st.glow,'How bright the lines are.',v=>(+v).toFixed(2))}
  ${sl('fd-mi','Mist',0,3,.05,st.mist,'Grains along the lines. 0 = clean lines.',v=>(+v).toFixed(2))}
  ${sl('fd-du','Dust',0,1,.05,st.dust,'Grains blowing off to the right.',v=>(+v).toFixed(2))}
  <div class="row">${tog('fd-grid','Grid',st.grid,'Grid lines and numbers.')}${tog('fd-axes','Axes and labels',st.axes,'Frame, axis names, title.')}</div></details>
  <p style="font-size:11.5px;color:#77767A">Tests come from Live surface test. ${tests.length} saved.</p>`;
  const redo=()=>{st.chartDirty=true;save();text();layout()},C=st.chart;
  panel.querySelectorAll('[data-ui]').forEach(b=>b.onclick=()=>setUi(b.dataset.ui));pointsWire();camWire();themeWire();
  $('cb-name').oninput=e=>{st.chartName=e.target.value;st.chartDirty=true;save();paintBig()};
  $('cb-desc').oninput=e=>{C.desc=e.target.value;st.chartDirty=true;save();paintBig()};$('cb-sub').onclick=()=>{C.hideSub=!C.hideSub;redo()};
  $('cb-stat').onchange=e=>{C.stat=e.target.value;redo()};$('cb-y').onchange=e=>{C.y=e.target.value;if(C.y==='drop'){if(C.x==='receiver')C.x='tone';if(C.by==='receiver')C.by='none'}redo()};if(!$('cb-rec').disabled)$('cb-rec').onchange=e=>{C.rec=e.target.value;redo()};
  $('cb-x').onchange=e=>{C.x=e.target.value;if(C.by===C.x)C.by='none';redo()};$('cb-by').onchange=e=>{C.by=e.target.value;redo()};
  panel.querySelectorAll('[data-cv]').forEach(b=>b.onclick=()=>{C.view=b.dataset.cv;chartView();redo()});
  $('cb-vals').onclick=()=>{C.vals=!C.vals;redo()};$('cb-lbl').onclick=()=>{C.nolabels=!C.nolabels;redo()};$('cb-fill').onclick=()=>{st.gfill=!st.gfill;redo()};
  panel.querySelectorAll('[data-cf]').forEach(b=>b.onclick=()=>{const[v,x]=b.dataset.cf.split('|');C.f=C.f||CHF();const a=C.f[v]||[];C.f[v]=a.includes(x)?a.filter(y=>y!==x):[...a,x];redo()});
  panel.querySelectorAll('[data-ch]').forEach(b=>b.onclick=()=>{const id=b.dataset.ch,g=id[0]==='e'?CH_EX[+id.slice(1)]:id[0]==='p'?CH_PRES[+id.slice(1)]:charts[+id.slice(1)];
    st.chart={...CH_DEF0,...JSON.parse(JSON.stringify(g.spec)),f:{...CHF(),...((g.spec.f)||{})}};st.selPt=null;selLink=null;st.chartName=g.name;st.chartDirty=id[0]!=='u';if(g.spec.style){Object.assign(st,{colors:{}},g.spec.style)}applyTheme();chartView();save();text();layout()});
  let armed=null;panel.querySelectorAll('[data-chx]').forEach(b=>b.onclick=()=>{const i=+b.dataset.chx;if(armed!==i){armed=i;b.textContent='Delete?';return}charts.splice(i,1);saveCharts();text()});
  const keep=asNew=>{const nm=($('cb-name').value||'').trim();if(!nm){$('cb-msg').textContent='Give it a name first.';$('cb-name').focus();return}
    const i=charts.findIndex(g=>g.name===nm);if(asNew&&i>=0){$('cb-msg').textContent='That name is taken: change it.';return}
    const g={name:nm,spec:{...JSON.parse(JSON.stringify(st.chart)),style:Object.fromEntries(CH_STYLE.map(k=>[k,st[k]]))}};   /* keeps its look */if(i>=0)charts[i]=g;else charts.push(g);saveCharts();st.chartName=nm;st.chartDirty=false;save();text();$('cb-msg').textContent=i>=0?'Updated.':'Saved.'};
  $('cb-save').onclick=()=>keep(false);$('cb-saveas').onclick=()=>keep(true);
  $('cb-new').onclick=()=>{st.chart={...CH_DEF0,f:CHF()};st.selPt=null;selLink=null;st.chartName='';st.chartDirty=false;chartView();save();text();layout()};
  panel.querySelectorAll('[data-bg]').forEach(b=>b.onclick=()=>{st.bg=b.dataset.bg;save();text();layout()});
  panel.querySelectorAll('[data-sc]').forEach(b=>b.onclick=()=>{st.scale=+b.dataset.sc;save();text()});
  $('fd-one').onclick=()=>saveOne();
  $('fd-grid').onclick=()=>{st.grid=!st.grid;save();text();layout()};$('fd-axes').onclick=()=>{st.axes=!st.axes;save();text();layout()};
  for(const[id,k]of[['fd-lw','width'],['fd-gl','glow'],['fd-mi','mist'],['fd-du','dust']]){const el=$(id);el.oninput=()=>{st[k]=+el.value;$(id+'-o').textContent=(+el.value).toFixed(2);save();repaint()}}
  const det=panel.querySelector('.fd-look');det.open=!!st.lookOpen;det.ontoggle=()=>{st.lookOpen=det.open;save()}}
const CH_DEF0={y:'red',rec:'far',x:'facade',by:'none',f:{},vals:true,view:'flat'};
/* flat = a front-on 2D chart; 3D = the lines set apart in depth */
function chartView(){if(st.chart.view==='3d'){st.depth=1;st.yaw=.55;st.pitch=-.32}else{st.depth=0;st.yaw=0;st.pitch=0}st.zoom=1;st.poiAuto=true;st.poiLinks=false}
function setUi(u){if(st.ui===u)return;if(u==='build'){st.vmap=st.map;chartView()}st.ui=u;big=null;cache.clear();save();text();layout()}
function text0(){if(st.ui==='build'){builderPanel();return}const T=shownTests(),ph=st.map==='phase';
  hudL.innerHTML='<div class="layername">Findings</div>';hudR.innerHTML='';hudB.innerHTML='';
  const present=(list,f)=>list.filter(([k])=>tests.some(t=>f(t)===k));
  const allKeys=[...new Set(tests.filter(passes).flatMap(t=>keysOf(t).map(String)))].sort(byHz),kt=tests.find(t=>keysOf(t).map(String).includes(allKeys[0]));
  panel.innerHTML=`<h2>Findings</h2>${MODES()}
  <p class="lead">Every saved surface test as a trace you can turn, compare and save as a picture.</p>
  <h3>Graphs</h3>
  <p style="font-size:12px;color:#8d8c92">Click one to show it. Starters are drafted to get you going; set up your own and save it with a name below.</p>
  <div class="fd-chips"><small>Focus · for the architecture rules</small></div><div class="fd-graphs">${STARTERS.map((g,i)=>g.group==='focus'?gcard(g,'s'+i,false):'').join('')}</div>
  <div class="fd-chips"><small>Standard · spectrum rings</small></div><div class="fd-graphs">${STARTERS.map((g,i)=>g.group==='rings'?gcard(g,'s'+i,false):'').join('')}</div>
  <div class="fd-chips"><small>Standard · easy to read</small></div><div class="fd-graphs">${STARTERS.map((g,i)=>g.group==='std'?gcard(g,'s'+i,false):'').join('')}</div>
  <div class="fd-chips"><small>Experimental · for pictures</small></div><div class="fd-graphs">${STARTERS.map((g,i)=>g.group==='exp'?gcard(g,'s'+i,false):'').join('')}</div>
  ${graphs.length?`<div class="fd-chips"><small>Yours</small></div><div class="fd-graphs">${graphs.map((g,i)=>gcard(g,'u'+i,true)).join('')}</div>`:''}
  <div class="fd-gsave"><input id="fd-gname" maxlength="40" placeholder="Name this graph" value="${esc(st.gname)}" aria-label="Graph name"><textarea id="fd-gdesc" rows="2" maxlength="240" placeholder="What it shows (optional, printed on the overlay)" aria-label="What the graph shows">${esc(st.gdesc)}</textarea>
  <button id="fd-gsave" ${tt('Save graph','Keeps the current view, tests, tones, receivers, compare mode, look and angle under this name. Same name = replaced.')}>Save graph</button><span id="fd-gmsg"></span></div>
  <div class="row" id="fd-map">${chip('map','phase','Phase portrait',ph,'X = middle receiver dB, Y = far receiver dB, Z = time, from the live readings (about 8 a second). A façade that takes more sound out pulls the loops down and in.')}${chip('map','sweep','Frequency sweep',st.map==='sweep','X = tone (or sound), Y = the measured level, Z = round. One line per round and receiver.')}${chip('map','decay','Down the corridor',st.map==='decay','X = distance from the speaker (middle receiver 20.5 cm, far 41.5 cm), Y = the level, one line per tone. The slope is the drop: a steep line is a tone that fades fast along the corridor.')}${chip('map','rings','Spectrum rings',st.map==='rings','Angle = tone (the first at the top, clockwise), radius = the level, Z = round. One closed ring per round and receiver: a façade that takes out more makes a smaller ring, and the gap between the middle and far rings is the drop.')}</div>
  <div class="fd-chips"><small>Focus · all tests on one chart</small>${chip('map','byfacade','Across façades',st.map==='byfacade','X = façade, Y = reduction vs bare (or level), Z = tone. Averaged over the tests of each façade. With reduction, dashed lines mark the sound matrix\'s 20 dB steps: one step = one layer quieter.')}${chip('map','bysetup','Façade ranking',st.map==='bysetup','Every façade + material, ranked best first (by the mean over the tones and the receivers shown). One line per tone: where a tone\'s line is highest is the best choice against that kind of noise.')}${chip('map','bygap','Across gaps',st.map==='bygap','X = the gap between the pods (spacers), Y = the level, Z = tone. Averaged over the façades shown: pick one under Tests to see it alone.')}</div>
  ${isAgg()?'':`<div class="fd-chips"><small>Compare</small>${chip('lay','sheet','Sheet',st.layout==='sheet','One small plot per test, side by side.')}${chip('lay','overlay','Overlay',st.layout==='overlay','All shown tests in one plot, a colour each (by façade, material or test), with a legend. The middle receiver is a lighter, whiter shade.')}</div>
  ${st.layout==='overlay'?`<div class="fd-chips"><small>Overlay colour</small>${chip('oc','facade','By façade',st.ocol==='facade','One colour per façade.')}${chip('oc','material','By material',st.ocol==='material','One colour per material.')}${chip('oc','test','By test',st.ocol==='test','One colour per test.')}</div>${ph?'':`<div class="fd-chips"><small>Z (depth)</small>${chip('oz','facade','Façade',st.oz==='facade','Each façade at its own depth (bare, straight, zigzag, concave, convex, wave), with the mist joining neighbouring layers into one landscape. Valleys = façades that take more sound out.')}${chip('oz','round','Round',st.oz==='round','The rounds of each test in depth (repeats of the same measurement, so they nearly overlap).')}</div>`}`:''}`}
  <p style="font-size:12.5px;color:#8d8c92">${isAgg()?{byfacade:'X façade · Y ',bysetup:'X façade + material, best first · Y ',bygap:'X gap between the pods · Y '}[st.map]+(st.measure==='red'?'reduction vs bare, with the 20 dB steps between matrix layers':'dB above the background')+' · Z tone. White line = mean of all tones'+(st.mics.length>1?', one per receiver (far = white, middle = grey)':'')+'.':ph?'X middle receiver · Y far receiver · Z time. The trace runs through every tone as the test played it.':st.map==='decay'?'X distance from the speaker · Y '+(st.measure==='red'?'reduction vs bare':'dB above the background')+' · Z round. One line per tone: steeper = bigger drop along the corridor.'+(st.colour==='white'?' Tip: Colour by tone tells the lines apart.':''):st.map==='rings'?'Angle tone · radius '+(st.measure==='red'?'reduction vs bare (centre = 20 dB louder than bare)':'dB above the background (centre = 0)')+' · Z round. Bigger ring = louder.':'X tone · Y '+(st.measure==='red'?'reduction vs bare (positive = quieter)':'dB above the background')+' · Z round.'}</p>
  ${ph?'':`<div class="row" id="fd-meas">${chip('meas','above','Above background',st.measure==='above','dB the receiver heard above the room with the speaker silent.')}${chip('meas','red','Reduction vs reference',st.measure==='red','Reference level − this level. The reference: the bare test at 15 cm for straight façades; a bare test at the same spacers for the others, or the straight plastic test at the same spacers if there is no bare one. Positive = less sound got through.')}</div>`}
  <h3>Tests · ${T.length} of ${tests.length} shown</h3>
  <div class="fd-chips"><small>Façade</small>${present(GEOMS,t=>t.setup.geometry).map(([k,l])=>chip('geo',k,l,st.geo.includes(k),'Show only these façades. None picked = all.')).join('')}</div>
  <div class="fd-chips"><small>Material</small>${present(MATS,matOf).map(([k,l])=>chip('mat',k,l,st.mat.includes(k),'Show only these materials (bare tests have none). None picked = all.')).join('')||'<span style="font-size:12px;color:#77767A">Only bare tests so far</span>'}</div>
  <div class="fd-chips"><small>Source</small>${present(SRCS,kindOf).map(([k,l])=>chip('src',k,l,st.src.includes(k),k==='tone'?'Tests played with the buzzer (tones).':'Tests played with city sounds through the speaker.')).join('')}</div>
  <div class="row"><button id="fd-all" ${tt('All','Tick every test that matches the filters.')}>All</button><button id="fd-none" ${tt('None','Untick every test.')}>None</button></div>
  <ul class="fd-list">${tests.map(t=>`<li class="${passes(t)?'':'out'}"><input type="checkbox" data-t="${t.id}" ${st.off.includes(t.id)?'':'checked'} ${passes(t)?'':'disabled'} aria-label="Show ${tag(t)}"><i style="background:${gcol(t.setup.geometry)}"></i><span>${tag(t)} · ${esc(setupTxt(t.setup))}${kindOf(t)==='sound'?' · speaker':''}</span></li>`).join('')}</ul>
  <h3>${allKeys.some(k=>!FREQS.includes(+k))?'Tones and sounds':'Tones'}</h3>
  <div class="fd-chips">${allKeys.map(k=>chip('key',k,keyName(tests.find(t=>keysOf(t).map(String).includes(k))||kt,isNaN(+k)?k:+k),keyOn(k),'Include this tone or sound in the traces.')).join('')}</div>
  ${ph?`<div class="row">${tog('fd-bgp','Background readings',st.bgPhase,'Also draw the quiet seconds before each tone. Off = only while the tone or sound played.')}</div>`
      :st.map==='decay'?'':`<div class="row" id="fd-mics">${chip('mic','mid','Middle receiver',st.mics.includes('mid'),'A6, 20.5 cm from the speaker.')}${chip('mic','far','Far receiver',st.mics.includes('far'),'A0, 41.5 cm from the speaker.')}</div>`}
  <h3>Points</h3>
  <div class="row">${tog('fd-pa','Tone results',st.poiAuto,'A point at each tone\'s average result, labelled with what it means. Phase portrait: the tone and its drop, how much quieter the far receiver was than the middle one. Sweep: the tone and its level per receiver, averaged over the rounds.')}${tog('fd-pm','My points',st.poiMine,'Points you add yourself, with your notes. Kept per test and per view (portrait or sweep).')}${tog('fd-pl','Connecting lines',st.poiLinks,'Thin lines joining the points in order.')}</div>
  ${pointsPanel()}
  ${vxPanel()}
  <h3>Look</h3>
  ${ph?sl('fd-sm','Smoothing',0,.97,.01,st.smooth,'Averages each reading with the ones before it, so the trace flows in loops instead of jitter. 0 = raw readings.',v=>(+v).toFixed(2)):''}
  ${sl('fd-dp','Depth',0,2.5,.05,st.depth,'How far the third axis (time or round) is pulled out. 0 = flat, like a 2D plot.',v=>(+v).toFixed(2))}
  ${sl('fd-gl','Lines',0,2,.05,st.glow,'How bright the lines are. 0 = mist only.',v=>(+v).toFixed(2))}
  ${sl('fd-lw','Line width',0.1,6,.05,st.width,'Thickness of the lines: 0.1 is a hairline, 6 is very bold.',v=>(+v).toFixed(2))}
  ${sl('fd-mi','Mist',0,3,.05,st.mist,'Tiny grains of light packed along the trace, like the cover. 0 = no mist.',v=>(+v).toFixed(2))}
  ${sl('fd-du','Dust',0,1,.05,st.dust,'How much of the mist blows off the trace to the right and fades.',v=>(+v).toFixed(2))}
  ${sl('fd-gr','Grain',.5,4,.25,st.grain,'Size of each grain, in screen pixels (saved pictures keep the same look at any size).',v=>(+v).toFixed(2))}
  ${sl('fd-hz','Haze',0,1.5,.05,st.haze,'A soft blurred glow behind the trace (the earlier smoke). 0 = off.',v=>(+v).toFixed(2))}
  ${sl('fd-cl','Columns',1,6,1,st.cols,'Tests per row on the sheet (and in the saved sheet).')}
  ${st.map==='rings'?`<div class="row">${tog('fd-ravg','Average the rounds',!!st.ringAvg,'One ring per receiver, the mean over every round, instead of one ring per round.')}</div>`:''}
  ${isAgg()||st.map==='sweep'||st.map==='decay'||st.map==='rings'?`<div class="fd-chips"><small>${st.map==='rings'?'Ring labels':'X labels'}</small>${chip('xl','text','Text',st.xlab==='text','Names along the axis.')}${chip('xl','slant','Slanted',st.xlab==='slant','Names tilted so long ones do not run into each other.')}${chip('xl','icon','Icons',st.xlab==='icon','A small drawing per category with the name under it: tone waves, receivers, façade profiles, material swatches, gaps.')}${chip('xl','none','Off',st.xlab==='none','No names (and no icons) along the axis or around the ring.')}</div>`:''}
  <div class="fd-chips" id="fd-col"><small>Colour</small>${chip('col','white','White',st.colour==='white','White lines, like a print.')}${chip('col','tone','By tone',st.colour==='tone','Each tone or sound its own colour.')}${ph||st.map==='decay'?'':chip('col','receiver','By receiver',st.colour==='receiver','Middle teal, far pink.')}${chip('col','facade','By façade',st.colour==='facade','The façade colours used on the surface page.')}</div>
  <div class="row">${tog('fd-plan','Façade plan',st.plan,'A small plan of the corridor in the corner of each plot: the test\'s façade on both walls (as on the surface page), the gap, the speaker and both receivers. In the overlay, a plan beside each legend entry.')}${tog('fd-gfill','Fill the frame',!!st.gfill,'A flat, front-on plot stretches edge to edge, with the numbers on the border (Front under Camera, Depth 0).')}${tog('fd-grid','Grid',st.grid,'Metric grid on the back walls of the plot box, with X, Y and Z numbers along the edges (in the big view and saved pictures; the sheet shows the lines only).')}${tog('fd-same','Same scale',st.same,'Every test drawn on the same axes, so sizes can be compared. Off = each test fills its own frame.')}${tog('fd-axes','Axes and labels',st.axes,'The frame, axis names, numbers and test name. Off = the trace alone, also in saved pictures.')}${tog('fd-spin','Turn slowly',st.spin,'Turns the open test slowly (in the big view only).')}${tog('fd-drift','Drift',st.drift,'The dust keeps blowing off the open test (big view only), like the cover.')}<button id="fd-ang" ${tt('Reset angle','Back to the starting view. Turning the big view also turns the sheet, so saved sheets match it.')}>Reset angle</button></div>
  ${gridCtl()}
  ${axisCtl()}
  ${camBox()}
  <h3>Picture</h3>
  <div class="fd-chips"><small>Colours</small>${chip('th','brand','Export palette',st.theme!=='site','Blue #19398E, light blue #7A90C4 and orange #D97B42, with accents made from them: tones run blue → orange, middle receiver light blue, far receiver orange.')}${chip('th','site','Site colours',st.theme==='site','The colours used on the rest of the site.')}<span class="fd-pal">${['#0E2463','#19398E','#4A64A9','#7A90C4','#B9C6E3','#F0B48C','#D97B42','#A85524'].map(c=>`<i style="background:${c}"></i>`).join('')}</span></div>
  ${colourEditor()}
  <div class="fd-chips"><small>Background</small>${chip('bg','black','Black',st.bg==='black','Saved on black, like the screen.')}${chip('bg','white','White',st.bg==='white','Dark ink lines and mist on white, for print and light layouts. The screen shows it too.')}${chip('bg','clear','Transparent · for dark',st.bg==='clear','No background, made to lay over black or dark images: white text, glowing lines (screen or add blend mode works best).')}${chip('bg','clearlt','Transparent · for light',st.bg==='clearlt','No background, made to lay over white or light images: dark ink text and grid, lines darkened as on white.')}${[['blue','Blue','#19398E'],['lightblue','Light blue','#7A90C4'],['orange','Orange','#D97B42']].map(([k,l,c])=>`<button data-bg="${k}" aria-pressed="${st.bg===k}" class="fd-bgc" style="--c:${c}" ${tt(l+' background','The palette colour behind the picture; text, grid and icons turn white, and a line too close to it is drawn white.')}>${l}</button>`).join('')}</div>
  <div class="fd-chips"><small>Shape</small>${[['screen','As on screen'],['16:9','16:9'],['4:3','4:3'],['3:2','3:2'],['1:1','Square 1:1'],['4:5','Portrait 4:5']].map(([k,l])=>chip('ratio',k,l,st.ratio===k,k==='screen'?'The shape of the space on screen.':'Saved pictures (and the plot on screen) in this shape.')).join('')}</div>
  <div class="fd-chips"><small>Size</small>${[1,2,4].map(k=>chip('sc',k,k+'×',st.scale===k,k===1?'Same size as on screen.':k+'× the size on screen, for print. A big sheet is kept under 15,000 px a side.')).join('')}</div>
  <div class="fd-save">${big!=null||st.layout==='overlay'||isAgg()?`<button class="pri" id="fd-one" ${tt('Save this view','A PNG of the open test (or the overlay), at the angle you turned it to.')}>Save this view</button>`:''}<button id="fd-sheet" ${T.length?'':'disabled'} ${tt('Save sheet','A PNG of every shown test side by side, in the columns above.')}>Save sheet · ${T.length}</button></div>
  <p style="font-size:11.5px;color:#77767A">Tests come from Live surface test and are kept in this browser. ${tests.length} saved. <button id="fd-reload" style="padding:2px 4px" ${tt('Reload','Read the saved tests again.')}>Reload</button></p>`;
  const set=(k,v)=>{st[k]=v;st.gdirty=true;save();cache.clear();text();layout()};
  const togArr=(k,v)=>{const a=st[k];set(k,a.includes(v)?a.filter(x=>x!==v):[...a,v])};
  panel.querySelectorAll('[data-map]').forEach(b=>b.onclick=()=>{if(st.map!==b.dataset.map){if((b.dataset.map==='phase'||b.dataset.map==='decay')&&st.colour==='receiver')st.colour='white';if(b.dataset.map==='decay'&&st.colour==='white')st.colour='tone';set('map',b.dataset.map)}});
  panel.querySelectorAll('[data-ui]').forEach(b=>b.onclick=()=>setUi(b.dataset.ui));camWire();vxWire();themeWire();
  panel.querySelectorAll('[data-g]').forEach(b=>b.onclick=()=>{const id=b.dataset.g,g=id[0]==='s'?STARTERS[+id.slice(1)]:graphs[+id.slice(1)];useGraph(g);text();layout()});
  panel.querySelectorAll('[data-gx]').forEach(b=>b.onclick=()=>{const i=+b.dataset.gx;if(gArmed!==i){gArmed=i;b.textContent='Delete?';return}gArmed=null;
    if(graphs[i]&&st.gname===graphs[i].name)st.gdirty=true;graphs.splice(i,1);saveGraphs();text()});
  $('fd-gsave').onclick=()=>{const nm=$('fd-gname').value.trim();if(!nm){$('fd-gmsg').textContent=' Give it a name first.';$('fd-gname').focus();return}
    if(STARTERS.some(g=>g.name===nm)){$('fd-gmsg').textContent=' That is a starter name: pick another.';return}
    const upd=keepGraph(nm,$('fd-gdesc').value.trim());text();layout();$('fd-gmsg').textContent=upd?' Updated.':' Saved.'};
  panel.querySelectorAll('[data-lay]').forEach(b=>b.onclick=()=>set('layout',b.dataset.lay));panel.querySelectorAll('[data-oz]').forEach(b=>b.onclick=()=>set('oz',b.dataset.oz));panel.querySelectorAll('[data-oc]').forEach(b=>b.onclick=()=>set('ocol',b.dataset.oc));
  panel.querySelectorAll('[data-meas]').forEach(b=>b.onclick=()=>set('measure',b.dataset.meas));
  panel.querySelectorAll('[data-geo]').forEach(b=>b.onclick=()=>togArr('geo',b.dataset.geo));
  panel.querySelectorAll('[data-mat]').forEach(b=>b.onclick=()=>togArr('mat',b.dataset.mat));
  panel.querySelectorAll('[data-src]').forEach(b=>b.onclick=()=>togArr('src',b.dataset.src));
  panel.querySelectorAll('[data-key]').forEach(b=>b.onclick=()=>togArr('koff',b.dataset.key));
  panel.querySelectorAll('[data-mic]').forEach(b=>b.onclick=()=>togArr('mics',b.dataset.mic));
  panel.querySelectorAll('[data-col]').forEach(b=>b.onclick=()=>set('colour',b.dataset.col));
  panel.querySelectorAll('[data-bg]').forEach(b=>b.onclick=()=>set('bg',b.dataset.bg));
  panel.querySelectorAll('[data-sc]').forEach(b=>b.onclick=()=>set('scale',+b.dataset.sc));
  panel.querySelectorAll('[data-t]').forEach(c=>c.onchange=()=>{const id=+c.dataset.t;set('off',c.checked?st.off.filter(x=>x!==id):[...st.off,id])});
  $('fd-all').onclick=()=>set('off',st.off.filter(id=>!tests.some(t=>t.id===id&&passes(t))));
  $('fd-none').onclick=()=>set('off',[...new Set([...st.off,...tests.filter(passes).map(t=>t.id)])]);
  if($('fd-bgp'))$('fd-bgp').onclick=()=>set('bgPhase',!st.bgPhase);
  if($('fd-pa'))$('fd-pa').onclick=()=>set('poiAuto',!st.poiAuto);if($('fd-pm'))$('fd-pm').onclick=()=>set('poiMine',!st.poiMine);if($('fd-pl'))$('fd-pl').onclick=()=>set('poiLinks',!st.poiLinks);
  panel.querySelectorAll('[data-mk]').forEach(el=>{const i=+el.dataset.mk;el.oninput=()=>{marks[big][i].note=el.value;saveMarks();paintBig()};el.onfocus=()=>{if(selMark!==i){selMark=i;paintBig();panel.querySelectorAll('.fd-marks li').forEach(li=>li.classList.toggle('on',li.contains(el)))}}});
  panel.querySelectorAll('[data-mkx]').forEach(b=>b.onclick=()=>delMark(+b.dataset.mkx));
  if($('fd-drift'))$('fd-drift').onclick=()=>set('drift',!st.drift);$('fd-ang').onclick=()=>{st.yaw=DEF.yaw;st.pitch=DEF.pitch;st.zoom=1;save();repaint()};$('fd-plan').onclick=()=>set('plan',!st.plan);$('fd-gfill').onclick=()=>set('gfill',!st.gfill);$('fd-grid').onclick=()=>set('grid',!st.grid);if($('fd-ravg'))$('fd-ravg').onclick=()=>set('ringAvg',!st.ringAvg);$('fd-same').onclick=()=>set('same',!st.same);$('fd-axes').onclick=()=>set('axes',!st.axes);$('fd-spin').onclick=()=>set('spin',!st.spin);
  /* sliders redraw as they move; smoothing also rebuilds the traces; columns re-lay the sheet */
  for(const[id,k,re]of[['fd-sm','smooth',1],['fd-dp','depth'],['fd-gl','glow'],['fd-lw','width'],['fd-mi','mist'],['fd-du','dust'],['fd-gr','grain'],['fd-hz','haze'],['fd-cl','cols',2]]){const el=$(id);if(!el)continue;
    el.oninput=()=>{st[k]=+el.value;st.gdirty=true;$(id+'-o').textContent=k==='cols'?el.value:(+el.value).toFixed(2);save();if(re===1)cache.clear();if(re===2)layout();else repaint()}}
  if($('fd-one'))$('fd-one').onclick=()=>saveOne();$('fd-sheet').onclick=saveSheet;$('fd-reload').onclick=()=>{loaded=false;layout();load()}}

/* colours: 'brand' = the export palette (blue #19398E, light blue #7A90C4, orange #D97B42, and accents made from them),
   'site' = the site's own colours. Written into the shared colour tables, so every view, legend and swatch follows */
const BRAND={tone:['#19398E','#4A64A9','#7A90C4','#E3A178','#D97B42'],
  geoms:{bare:'#9AA3B5',straight:'#B9C6E3',zigzag:'#D97B42',concave:'#19398E',convex:'#F0B48C',wave:'#4A64A9'},
  col:{mid:'#7A90C4',far:'#D97B42'},mat:{plastic:'#7A90C4',foam:'#D97B42',fabric:'#19398E','':'#9AA3B5'},
  spk:['#19398E','#D97B42','#7A90C4','#A85524','#4A64A9','#F0B48C','#0E2463','#B9C6E3'],
  pc:['#F2F1EC','#0E2463','#19398E','#4A64A9','#7A90C4','#B9C6E3','#D97B42','#F0B48C','#A85524','#111114']};
const SITE={tone:[...TONECOL],geoms:Object.fromEntries(GEOMS.map(g=>[g[0],g[2]])),col:{...COL},mat:{...MATCOL},spk:[...SPKCOLS],pc:[...PCOLS]};
function applyTheme(){const T=st.theme==='site'?SITE:BRAND;TONECOL.splice(0,TONECOL.length,...T.tone);GEOMS.forEach(g=>g[2]=T.geoms[g[0]]);Object.assign(COL,T.col);
  Object.assign(MATCOL,T.mat);SPKCOLS.splice(0,SPKCOLS.length,...T.spk);PCOLS.splice(0,PCOLS.length,...T.pc);
  const O=st.colors||{};FREQS.forEach((f,i)=>{if(O.tone&&O.tone[f])TONECOL[i]=O.tone[f]});GEOMS.forEach(g=>{if(O.facade&&O.facade[g[0]])g[2]=O.facade[g[0]]});
  for(const k in O.receiver||{})COL[k]=O.receiver[k];for(const k in O.material||{})MATCOL[k]=O.material[k];cache.clear()}
/* every colour the graphs use, each with a picker */
function colourEditor(){const row=(g,k,label,c)=>`<label class="fd-cl"><input type="color" data-cc="${g}|${k}" value="${c}"><span>${esc(label)}</span></label>`;
  const set=(t,items)=>`<div class="fd-cls"><small>${t}</small>${items.join('')}</div>`;
  return`<details class="fd-look fd-ced"${st.colOpen?' open':''}><summary>See and pick colours</summary>
  ${set('Tones',FREQS.map((f,i)=>row('tone',f,f+' Hz',TONECOL[i])))}
  ${set('Façades',GEOMS.map(g=>row('facade',g[0],g[1],g[2])))}
  ${set('Receivers',[row('receiver','mid','Middle',COL.mid),row('receiver','far','Far',COL.far)])}
  ${set('Materials',MATS.map(([k,l])=>row('material',k,l,MATCOL[k])))}
  <p style="font-size:11.5px;color:#8d8c92">Click a colour to change it; the graph follows. Sounds take the tones' scale (low = 500 Hz colour, high = 4000 Hz colour). <button id="cc-reset" style="padding:2px 4px">Reset colours</button></p></details>`}
function colourWire(){const d=panel.querySelector('.fd-ced');if(!d)return;d.ontoggle=()=>{st.colOpen=d.open;save()};
  panel.querySelectorAll('[data-cc]').forEach(el=>el.oninput=()=>{const[g,k]=el.dataset.cc.split('|');st.colors=st.colors||{};(st.colors[g]=st.colors[g]||{})[k]=el.value;
    applyTheme();if(st.ui==='build')st.chartDirty=true;else st.gdirty=true;save();repaint()});
  panel.querySelectorAll('[data-cc]').forEach(el=>el.onchange=()=>{text();layout()});
  $('cc-reset').onclick=()=>{st.colors={};applyTheme();save();text();layout()}}
applyTheme();
PAGES.findings={view,drag:null,
  /* where the labelled points sit on screen (css px, relative to the plot), for scripted checks */
  api:{points:()=>(bigOut.pts||[]).map(p=>({x:p.q[0]/dpr(),y:p.q[1]/dpr(),kind:p.kind||'value',txt:p.txt})),
    linkLabels:()=>(bigOut.linkLabels||[]).map(r=>({i:r.i,x:(r.x+r.w/2)/dpr(),y:(r.y+r.h/2)/dpr()})),
    axes:()=>(bigOut.axes||[]).map(r=>({key:r.key,x:(r.x+r.w/2)/dpr(),y:(r.y+r.h/2)/dpr()}))},
  show(){on=true;if(st.ui==='build')chartView();host.hidden=false;document.documentElement.classList.add('pg-find');text();layout();load()},
  hide(){on=false;host.hidden=true;ftip.hidden=true;document.documentElement.classList.remove('pg-find')},
  trackers(){return[]},
  tick(t){if(!on)return;const dt=lastSpin?Math.min(.1,(t-lastSpin)/1000):0;lastSpin=t;
    if((big!=null||ovMode())&&!drag&&!reduceMotion&&(st.spin||st.drift)){if(st.spin)st.yaw+=dt*.06;if(st.drift)driftT+=dt;paintBig(true)}}};
})();
