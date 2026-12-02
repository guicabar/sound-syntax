"use strict";
/* Proposal · Inside the pods. You sit at the centre of one pod, above the roofs of our plot, and look out through its skin.
   The surroundings are drawn as dots (from the site model). Every sound source lights its own dots with rings that follow its loudness.
   The sound is positional: it comes from where the source is, and the pod's skin shapes it (how much it cuts, which pitches it lets through).
   Levels come from our field survey of 3 Nov 2026 plus the design boost used on the plot page. Skin losses and interior sounds are design assumptions.
   Train and birds are recordings; the other sounds are synthesised stand-ins. This is a design illustration, not an acoustic simulation.          */
(()=>{
if(!window.SITE||!window.SOUNDSCAPE){console.error('inside-page: site data did not load');return}
const SS=window.SOUNDSCAPE,SITE=window.SITE,BASE=SS.BASE,BOOST=16,FADE=12,PODR=8; /* design boost (dB), fading per 10 m beyond 35 m, grid spacing (m) */
const byId=Object.fromEntries(SS.SOURCES.map(s=>[s.id,s]));
const V3=(a,b,c)=>new THREE.Vector3(a,b,c);

/* ---------------------------------------------------------------- the five pods */
const PODS=[
 {id:'silence',name:'Silence',col:'#43B8FF',layer:0,anchor:35,pos:[2,4,BASE+3],tl:10,hp:20,lp:6500,dens:1500,sig:{kind:'air',db:27,label:'faint air and soft bubbles'},
  shape:'Icosahedron, bubble faces',skin:'Open net / weave',range:'under 40 dB',
  does:'The quietest room. The skin is a loose net, so the city arrives very softly and only the gentlest sounds are left.',hear:'Almost nothing. Distant city, softened. Now and then a soft bubble.'},
 {id:'filter',name:'Filter',col:'#B9E36B',layer:1,anchor:50,pos:[8,-6,BASE+11],tl:14,hp:260,lp:3600,dens:3200,sig:{kind:'pad',db:34,label:'a soft held chord'},
  shape:'Dodecahedron, soft faces',skin:'Soft bonded felt',range:'40–60 dB',
  does:'Keeps what is pleasant and removes what hurts. The low rumble and the hiss are cut, while voices and birds pass through.',hear:'The city without its rumble and without its hiss. A soft chord sits under it.'},
 {id:'mask',name:'Mask',col:'#FF9A4D',layer:2,anchor:70,pos:[36,-38,BASE+9],tl:20,hp:20,lp:2400,dens:6000,sig:{kind:'water',db:46,label:'a warm masking sound, like water'},
  shape:'Cube, flat faces',skin:'Felt and textile layers',range:'60–80 dB',
  does:'Too loud to remove. A warm masking sound, like running water, sits on top of what still gets through.',hear:'The city, dulled, and a gentle water-like sound laid over it.'},
 {id:'embrace',name:'Embrace',col:'#FF4A32',layer:3,anchor:87,pos:[-30,28,BASE+9],tl:32,hp:20,lp:420,dens:9500,sig:{kind:'drone',db:50,label:'a low, warm hum that holds you'},
  shape:'Tetrahedron, pointed',skin:'Dense, hard-pressed textile',range:'80 dB and up',
  does:'Takes the loudest sound. The dense skin turns the street into a low thud, and a warm hum fills the room.',hear:'Only the lowest sounds, as a muffled thud. A warm low hum.'},
 {id:'eco',name:'Ecosystem pod',col:'#6CFFAE',layer:null,anchor:68,pos:null,tl:18,hp:20,lp:2200,dens:5200,sig:{kind:'bees',db:40,label:'bees, drips and leaves'},nature:true,
  shape:'Open living nest',skin:'Textile shell with holes towards nature',range:'a place for nature',
  does:'A living nest. The holes open towards nature, so birds, leaves, bees and water come in. The city side stays closed.',hear:'Birds close by, leaves and drips. The city is far and dull.'}];
const sceneFor=p=>p.pos||[...byId.eco.free[0].slice(0,2),Math.max(BASE+4,byId.eco.free[0][2]-4)];
const SRC=[
 {id:'train',label:'Train',band:250,files:['train'],note:'recording, field survey'},
 {id:'metal',label:'Metal warehouses',band:1800,files:['metal'],note:'stand-in sound'},
 {id:'logistics',label:'Loading + logistics',band:120,files:['logistics'],note:'stand-in sound'},
 {id:'street',label:'Street edges',band:450,files:['street'],note:'stand-in sound'},
 {id:'people',label:'People',band:900,files:['people'],note:'stand-in sound, assumed'},
 {id:'eco',label:'Birds + plants',band:3500,nature:true,files:['birds','leaves'],note:'bird recording + stand-in leaves'}];
for(const s of SRC)s.col=byId[s.id].col;
const emitters=s=>{const o=byId[s.id];
  if(s.id==='train')return[];
  if(o.free)return o.free.map(p=>[p[0],p[1],Math.max(p[2],2)]);
  const z={metal:9,logistics:6}[s.id]||2;return o.points.map(k=>[SS.SURVEY[k].at[0],SS.SURVEY[k].at[1],z])};
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);
function nearestOnRail(p){let best=null,bd=1e18;const R=SS.RAIL;for(let i=0;i<R.length-1;i++){const a=[R[i][0],R[i][1],0],b=[R[i+1][0],R[i+1][1],0],v=[b[0]-a[0],b[1]-a[1],0],t=clamp(((p[0]-a[0])*v[0]+(p[1]-a[1])*v[1])/(v[0]*v[0]+v[1]*v[1])),q=[a[0]+v[0]*t,a[1]+v[1]*t,0],d=dist(p,q);if(d<bd){bd=d;best=q}}return{q:best,d:bd}}
const rawAt=(d,db)=>db+BOOST-FADE*Math.max(0,d-35)/10;
const TRAINDB=SS.TRAIN_LEVEL.train;
/* levels outside the pod: each source from its nearest emitter, then everything shifted so the loudest one matches the pod's class (35, 50, 70, 87 dB) */
function levelsFor(p){
  const at=sceneFor(p),L={};
  for(const s of SRC){let d;
    if(s.id==='train')d=nearestOnRail(at).d;else d=Math.min(...emitters(s).map(e=>dist(at,e)));
    const db=s.id==='train'?TRAINDB:s.id==='eco'?byId.eco.assume:s.id==='people'?byId.people.assume:SS.SURVEY[byId[s.id].points[0]].avg;
    L[s.id]=rawAt(d,db)}
  const cityMax=Math.max(...SRC.filter(s=>!s.nature).map(s=>L[s.id])),shift=p.anchor-cityMax,out={};
  for(const s of SRC)out[s.id]=Math.min(p.anchor-Math.min(28,(cityMax-L[s.id])*.5),p.nature||!s.nature?999:p.anchor-4);
  if(p.nature)out.eco=64;
  return{L:out,shift}}
const tlOf=(p,s)=>p.nature&&s.nature?0:p.tl;
/* how much a source's pitch is cut by the skin: second order filters, about 12 dB per octave */
const extraCut=(p,s)=>{if(p.nature&&s.nature)return 0;let c=0;if(s.band>p.lp)c+=12*Math.log2(s.band/p.lp);if(s.band<p.hp)c+=12*Math.log2(p.hp/s.band);return Math.min(c,36)};
const insideOf=(p,L,s)=>L[s.id]-tlOf(p,s)-extraCut(p,s);
const sumDb=a=>10*Math.log10(a.reduce((t,x)=>t+Math.pow(10,x/10),0));
const gainOf=db=>Math.pow(10,(db-100)/32); /* compressed range: a 32 dB step is a tenfold step in loudness, so quiet pods stay audible */

/* ---------------------------------------------------------------- dots */
const PV=`attribute vec3 col;attribute float seed;attribute vec3 jit;uniform float uT,uAmp,uSize,uScale,uVis,uWave,uFog,uMax;uniform vec3 uEmit;varying vec3 vC;varying float vA;
void main(){float rr=length(position-uEmit);float ring=pow(0.5+0.5*sin(rr*uWave-uT*2.4+seed),7.0)*uAmp;
 vec3 p=position+jit*(ring*1.5+uAmp*0.35);vec4 mv=modelViewMatrix*vec4(p,1.0);float d=max(-mv.z,1.0);
 vC=col*(0.5+ring*2.6+uAmp*0.7);vA=uVis*exp(-d*uFog)*(0.8+ring*1.4+uAmp*0.5);
 gl_PointSize=clamp(uSize*uScale/d*(1.0+ring*2.6),1.0,uMax);gl_Position=projectionMatrix*mv;}`;
const PF=`varying vec3 vC;varying float vA;void main(){vec2 q=gl_PointCoord-0.5;float r=dot(q,q)*4.0;if(r>1.0)discard;gl_FragColor=vec4(vC,vA*(1.0-r)*(1.0-r*0.4));}`;
function dots(pos,col,o={}){
  const n=pos.length/3,g=new THREE.BufferGeometry(),seed=new Float32Array(n),jit=new Float32Array(n*3);
  for(let i=0;i<n;i++){seed[i]=Math.random()*6.283;const a=Math.random()*6.283,z=Math.random()*2-1,q=Math.sqrt(1-z*z);jit.set([q*Math.cos(a),q*Math.sin(a),z],3*i)}
  let c=col;if(!(col instanceof Float32Array)){const k=new THREE.Color(col);c=new Float32Array(n*3);for(let i=0;i<n;i++)c.set([k.r,k.g,k.b],3*i)}
  g.setAttribute('position',new THREE.BufferAttribute(pos,3));g.setAttribute('col',new THREE.BufferAttribute(c,3));g.setAttribute('seed',new THREE.BufferAttribute(seed,1));g.setAttribute('jit',new THREE.BufferAttribute(jit,3));
  const m=new THREE.ShaderMaterial({vertexShader:PV,fragmentShader:PF,uniforms:{uT:{value:0},uAmp:{value:0},uSize:{value:o.size??230},uScale:{value:1},uVis:{value:o.vis??1},uWave:{value:o.wave??.3},uFog:{value:o.fog??.0045},uMax:{value:o.max??13},uEmit:{value:new THREE.Vector3()}},transparent:true,depthWrite:false,blending:THREE.AdditiveBlending});
  const p=new THREE.Points(g,m);p.frustumCulled=false;return p}

/* ---------------------------------------------------------------- scene */
const view=makeView([0,0,0],[0,0,-1]);
const world=new THREE.Group(),podGroup=new THREE.Group();view.root.add(world,podGroup);
const bytes=b=>Uint8Array.from(atob(b),c=>c.charCodeAt(0)).buffer;
function siteGeo(k){const g=SITE.groups[k],q=new Int16Array(bytes(g.p)),pos=new Float32Array(q.length);for(let i=0;i<q.length;i++)pos[i]=q[i]*SITE.unit;const G=new THREE.BufferGeometry();G.setAttribute('position',new THREE.BufferAttribute(pos,3));G.setIndex(new THREE.BufferAttribute(new Uint16Array(bytes(g.i)),1));return G}
const SITEC={industrial:'#ff8a3d',office:'#8fd866',housing:'#4fbfff',mixed:'#c56fff'};
function surface(G,density,out){const P=G.attributes.position.array,I=G.index.array;
  for(let t=0;t<I.length;t+=3){const a=3*I[t],b=3*I[t+1],c=3*I[t+2],ux=P[b]-P[a],uy=P[b+1]-P[a+1],uz=P[b+2]-P[a+2],vx=P[c]-P[a],vy=P[c+1]-P[a+1],vz=P[c+2]-P[a+2],
    area=.5*Math.hypot(uy*vz-uz*vy,uz*vx-ux*vz,ux*vy-uy*vx);let n=area*density;n=Math.floor(n)+(Math.random()<n%1?1:0);
    for(let k=0;k<n;k++){const r1=Math.sqrt(Math.random()),r2=Math.random(),w0=1-r1,w1=r1*(1-r2),w2=r1*r2;out.push(P[a]*w0+P[b]*w1+P[c]*w2,P[a+1]*w0+P[b+1]*w1+P[c+1]*w2,P[a+2]*w0+P[b+2]*w1+P[c+2]*w2)}}}
function edges(G,step,out){const E=new THREE.EdgesGeometry(G,28).attributes.position.array;
  for(let i=0;i<E.length;i+=6){const dx=E[i+3]-E[i],dy=E[i+4]-E[i+1],dz=E[i+5]-E[i+2],L=Math.hypot(dx,dy,dz),n=Math.max(1,Math.ceil(L/step));for(let k=0;k<n;k++){const t=k/n;out.push(E[i]+dx*t,E[i+1]+dy*t,E[i+2]+dz*t)}}}
let siteLayers=[],trainDots=null,railDots=null;
function buildSite(){
  const light=new THREE.Color('#d7def0');
  const add=(arr,col,o)=>{if(!arr.length)return;const f=new Float32Array(arr),n=f.length/3,c=new Float32Array(n*3),k=new THREE.Color(col);for(let i=0;i<n;i++)c.set([k.r,k.g,k.b],3*i);const p=dots(f,c,o);world.add(p);siteLayers.push(p)};
  for(const k of Object.keys(SITEC)){const G=siteGeo(k),e=[],s=[];edges(G,1.3,e);surface(G,.045,s);
    const c=new THREE.Color(SITEC[k]).lerp(light,.5);add(e,c,{size:300,fog:.0028});add(s,new THREE.Color(SITEC[k]).multiplyScalar(.6),{size:210,fog:.0028})}
  {const G=siteGeo('sidewalk'),s=[];surface(G,.18,s);add(s,'#7d849c',{size:190,fog:.0028})}
  {const G=siteGeo('road'),s=[];surface(G,.1,s);add(s,'#5b6176',{size:170,fog:.0028})}
  {const G=siteGeo('rail'),s=[];surface(G,.35,s);const e=[];edges(G,1.2,e);const f=new Float32Array(s.concat(e)),c=new Float32Array(f.length);for(let i=0;i<c.length;i+=3)c.set([1,.84,.54],i);railDots=dots(f,c,{size:210,wave:.22,fog:.0028});world.add(railDots)}
  {const G=siteGeo('train'),s=[];G.computeBoundingBox();const home=G.boundingBox.getCenter(new THREE.Vector3());surface(G,.9,s);edges(G,.9,s);const f=new Float32Array(s);for(let i=0;i<f.length;i+=3){f[i]-=home.x;f[i+1]-=home.y;f[i+2]-=home.z}
    trainDots=dots(f,SRC[0].col,{size:240,wave:.5});trainDots.userData.homeZ=home.z;world.add(trainDots)}}
/* clusters of dots for the other sources, each centred on its own emitter so the rings start there */
let clusters={};
function buildClusters(){
  for(const s of SRC){if(s.id==='train')continue;const list=emitters(s),pts=[],n=s.id==='people'?70:s.id==='eco'?220:150;
    clusters[s.id]=list.map(e=>{
      const pos=[];for(let i=0;i<n;i++){let x,y,z;
        if(s.id==='people'){x=(Math.random()-.5)*2;y=(Math.random()-.5)*2;z=Math.random()*1.8-1.6}
        else{const a=Math.random()*6.283,u=Math.random()*2-1,q=Math.sqrt(1-u*u),r=(s.nature?3.5:2.6)*Math.cbrt(Math.random());x=q*Math.cos(a)*r;y=q*Math.sin(a)*r;z=u*r}
        pos.push(x,y,z)}
      const p=dots(new Float32Array(pos),s.col,{size:s.nature?260:300,wave:.55,fog:.003,max:16});p.position.set(...e);p.userData.base=e;world.add(p);return p})}}
/* the pod's own skin, seen from inside */
let shell=null,shellBase=null,inner=[],birds=null;
function buildPod(p){
  for(const o of[shell,...inner,birds])if(o){podGroup.remove(o);o.geometry.dispose();o.material.dispose()}
  inner=[];birds=null;shell=null;
  const k=new THREE.Color(p.col),pos=[],col=[];
  if(p.nature){const G=shellGeometry(),P=G.attributes.position.array,O=G.attributes.open.array,R=4.4;
    for(let i=0;i<O.length;i++){const x=P[3*i],y=P[3*i+1],z=P[3*i+2],gx=((x*7.5+.13)%1+1)%1-.5,gy=((y*7.5+.41)%1+1)%1-.5,gz=((z*7.5+.77)%1+1)%1-.5;if(Math.hypot(gx,gy,gz)<.7*O[i])continue;if(Math.random()>p.dens/10242*1.6)continue;pos.push(x*R,y*R,z*R);col.push(k.r,k.g,k.b)}
    /* trees, leaves and soil of the nest */
    const crowns=[[0,0,.12,.4],[-.38,.2,-.12,.27],[.34,-.26,-.18,.25],[.22,.36,-.28,.2]],leaf=[],lc=[],greens=['#2f8f4e','#4fbf5c','#9ade63','#d8f27a'].map(h=>new THREE.Color(h));
    for(let i=0;i<900;i++){const c=crowns[i%4],a=Math.random()*6.283,u=Math.random()*2-1,q=Math.sqrt(1-u*u),d=c[3]*(.5+.5*Math.random()),g=greens[i%4];leaf.push((c[0]+q*Math.cos(a)*d)*R,(c[1]+q*Math.sin(a)*d)*R,(c[2]+u*d*.75)*R);lc.push(g.r,g.g,g.b)}
    for(const[x,y,z]of crowns)for(let t=0;t<30;t++){const f=t/30;leaf.push(x*R*f*.4+x*R*(1-f)*0,y*R*f*.4,(-.56+(z+.56)*f)*R*.9);lc.push(.7,.54,.35)}
    for(let i=0;i<260;i++){const a=Math.random()*6.283,r=Math.sqrt(Math.random())*.7*R;leaf.push(Math.cos(a)*r,Math.sin(a)*r,-.56*R);lc.push(.3,.22,.14)}
    const lp=dots(new Float32Array(leaf),new Float32Array(lc),{size:170,fog:.002});podGroup.add(lp);inner.push(lp);
    const bp=[];for(let i=0;i<60;i++)bp.push(0,0,0);birds=dots(new Float32Array(bp),'#F4FFD9',{size:300,fog:.001,max:15});birds.userData.o=Array.from({length:20},(_,i)=>({r:3+Math.random()*3.5,z:(Math.random()-.3)*3,sp:.35+Math.random()*.5,off:Math.random()*6.283}));podGroup.add(birds)}
  else{const S=podShape(LAYERS[p.layer].db,3),V=icoData().V,keepP=Math.min(1,p.dens/V.length*(p.layer===0?4:1.4));
    for(let i=0;i<V.length;i++){const u=V[i];if(Math.random()>keepP)continue;const r=PODR*S.r*sample(S.lut,u[0],u[1],u[2]);
      if(p.layer===0){const gx=((u[0]*5+.2)%1+1)%1-.5,gy=((u[1]*5+.4)%1+1)%1-.5,gz=((u[2]*5+.7)%1+1)%1-.5;if(Math.hypot(gx,gy,gz)<.34)continue} /* bubble faces: open net between bubbles */
      pos.push(u[0]*r,u[1]*r,u[2]*r);col.push(k.r,k.g,k.b)}}
  /* floor: rings of dots, so you know where you stand */
  for(let r=.6;r<2.8;r+=.55){const n=Math.round(r*14);for(let i=0;i<n;i++){const a=i/n*6.283;pos.push(Math.cos(a)*r,Math.sin(a)*r,-2.0);col.push(k.r*.6,k.g*.6,k.b*.6)}}
  shell=dots(new Float32Array(pos),new Float32Array(col),{size:70,fog:.003,max:4.5,wave:.8});shellBase=shell.geometry.attributes.position.array.slice();podGroup.add(shell)}
function placeWorld(p){const at=sceneFor(p);world.position.set(-at[0],-at[1],-at[2]);
  for(const k in clusters)for(const c of clusters[k])c.position.set(c.userData.base[0],c.userData.base[1],c.userData.base[2])}

/* ---------------------------------------------------------------- audio */
const AU={ac:null,on:false,buf:null,vol:.8,mode:'inside',solo:null,mute:{},sigNodes:[],timers:[],src:{}};
const noise=()=>Math.random()*2-1;
function gen(ac){
  const sr=ac.sampleRate,mk=(sec,fn)=>{const n=sr*sec|0,b=ac.createBuffer(1,n,sr),d=b.getChannelData(0);fn(d,n);let m=0;for(let i=0;i<n;i++)m=Math.max(m,Math.abs(d[i]));const f=sr*.04|0;for(let i=0;i<n;i++){let g=.85/(m||1);if(i<f)g*=i/f;if(n-i<f)g*=(n-i)/f;d[i]*=g}return b};
  const brown=n=>{const o=new Float32Array(n);let x=0;for(let i=0;i<n;i++){x+=noise()*.04;x*=.9985;o[i]=x}return o};
  const bp=(f,q)=>{const w=2*Math.PI*f/sr,al=Math.sin(w)/(2*q),b0=al,a0=1+al,a1=-2*Math.cos(w),a2=1-al;let x1=0,x2=0,y1=0,y2=0;return x=>{const y=(b0*x-b0*x2-a1*y1-a2*y2)/a0;x2=x1;x1=x;y2=y1;y1=y;return y}};
  const B={};
  B.metal=mk(8,(d,n)=>{let t=.2;const hits=[];while(t<7.6){hits.push(t);t+=.26+Math.random()*.5;if(Math.random()<.3)t+=.5}
    for(const h of hits){const a=.55+Math.random()*.45,i0=h*sr|0,len=sr*.55|0;for(let j=0;j<len&&i0+j<n;j++){const tt=j/sr,e=Math.exp(-tt*20);d[i0+j]+=a*(Math.sin(6.283*1180*tt)*.5+Math.sin(6.283*1760*tt+1)*.32+Math.sin(6.283*2410*tt)*.25+noise()*Math.exp(-tt*130)*.9)*e}}
    for(let i=0;i<n;i++)d[i]+=Math.sin(6.283*100*i/sr)*.035+Math.sin(6.283*200*i/sr)*.02});
  B.logistics=mk(10,(d,n)=>{const b=brown(n),lp=(()=>{let y=0;return x=>y+=.06*(x-y)})();for(let i=0;i<n;i++){const t=i/sr;d[i]=lp(b[i])*(1+.45*Math.sin(6.283*12.5*t))*3;
      for(const s of[3,3.8,4.6,5.4])if(t>s&&t<s+.35)d[i]+=Math.sin(6.283*1000*t)*.3*(Math.sin(Math.PI*(t-s)/.35));
      if(t>7&&t<7.6)d[i]+=noise()*.35*Math.sin(Math.PI*(t-7)/.6)}});
  B.street=mk(12,(d,n)=>{const b=brown(n);let y=0;const passes=[1.8,4.6,7.4,10];for(let i=0;i<n;i++){const t=i/sr;let bump=.25;for(const p of passes)bump+=Math.exp(-Math.pow((t-p)/.9,2));y+=.25*(noise()-y);d[i]=b[i]*2.2*(.5+.5*bump)+y*.18*bump}});
  B.people=mk(10,(d,n)=>{const f=[bp(500,3),bp(1400,4),bp(2600,5)],rate=[3.4,4.4,5.5],ph=[0,2,4],amp=[1,.7,.35];for(let i=0;i<n;i++){const t=i/sr,x=noise();let y=0;for(let v=0;v<3;v++){const env=Math.max(0,Math.sin(6.283*(rate[v]+.8*Math.sin(t*.7+v))*t+ph[v]));y+=f[v](x)*env*env*amp[v]}d[i]=y}});
  B.leaves=mk(10,(d,n)=>{let prev=0;const bursts=[];for(let t=.2;t<9.6;t+=.2+Math.random()*.6)bursts.push([t,.15+Math.random()*.4]);
    for(let i=0;i<n;i++){const t=i/sr,x=noise(),hp=x-prev;prev=x;let e=0;for(const[s,l]of bursts)if(t>s&&t<s+l)e=Math.max(e,Math.sin(Math.PI*(t-s)/l));d[i]=hp*e*.6}
    for(let k=0;k<14;k++){const i0=(Math.random()*9.4*sr)|0,f=1200+Math.random()*1400;for(let j=0;j<sr*.12&&i0+j<n;j++)d[i0+j]+=Math.sin(6.283*f*(1+.5*j/sr)*j/sr)*Math.exp(-j/sr*40)*.6}});
  B.birdsFallback=mk(10,(d,n)=>{for(let k=0;k<26;k++){const i0=(Math.random()*9.5*sr)|0,f0=3000+Math.random()*2500,dir=Math.random()<.5?1:-1,len=sr*(.08+Math.random()*.15)|0;for(let j=0;j<len&&i0+j<n;j++){const t=j/len;d[i0+j]+=Math.sin(6.283*(f0+dir*900*t)*j/sr)*Math.sin(Math.PI*t)*.5}}});
  B.trainFallback=mk(10,(d,n)=>{const b=brown(n);for(let i=0;i<n;i++){const t=i/sr;d[i]=b[i]*3*(.4+.6*Math.exp(-Math.pow((t-5)/1.6,2)))}});
  return B}
async function loadFile(ac,url,fb){try{const r=await fetch(url);if(!r.ok)throw 0;return await ac.decodeAudioData(await r.arrayBuffer())}catch(e){return fb}}
let initing=null;
function initAudio(){
  if(AU.ac)return Promise.resolve(true);if(initing)return initing;
  initing=(async()=>{
    const ac=new(window.AudioContext||window.webkitAudioContext)(),B=gen(ac);
    B.train=await loadFile(ac,'audio-train.mp3',B.trainFallback);B.birds=await loadFile(ac,'audio-birds.mp3',B.birdsFallback);AU.buf=B;AU.ac=ac;
    const master=ac.createGain(),comp=ac.createDynamicsCompressor();comp.threshold.value=-16;comp.ratio.value=5;master.gain.value=AU.vol;master.connect(comp);comp.connect(ac.destination);AU.master=master;
    const mix=ac.createGain(),inA=ac.createAnalyser();inA.fftSize=512;mix.connect(inA);inA.connect(master);AU.mix=mix;AU.inA=inA;
    AU.procBus=ac.createGain();AU.dryBus=ac.createGain();AU.sigBus=ac.createGain();AU.procBus.connect(mix);AU.dryBus.connect(mix);AU.sigBus.connect(mix);
    for(const s of SRC){const o=AU.src[s.id]={},pre=ac.createGain(),an=ac.createAnalyser(),pan=ac.createPanner(),gDry=ac.createGain(),gIn=ac.createGain(),hp=ac.createBiquadFilter(),lp=ac.createBiquadFilter();
      an.fftSize=512;pan.panningModel='HRTF';pan.distanceModel='linear';pan.rolloffFactor=0;pan.refDistance=1;pan.maxDistance=1000;hp.type='highpass';lp.type='lowpass';hp.Q.value=.5;lp.Q.value=.5;
      pre.connect(an);an.connect(pan);pan.connect(gDry);gDry.connect(AU.dryBus);pan.connect(gIn);gIn.connect(hp);hp.connect(lp);lp.connect(AU.procBus);
      Object.assign(o,{pre,an,pan,gDry,gIn,hp,lp,data:new Float32Array(an.fftSize),amp:0,srcs:[]});
      for(const f of s.files){const b=ac.createBufferSource();b.buffer=B[f];b.loop=true;b.loopStart=0;b.connect(pre);b.start(0,Math.random()*b.buffer.duration*.9);o.srcs.push(b)}}
    applyPod(true);return true})();
  return initing}
const setP=(param,v,t=.12)=>{try{param.setTargetAtTime(v,AU.ac.currentTime,t)}catch(e){param.value=v}};
function stopSig(){for(const n of AU.sigNodes){try{n.stop&&n.stop()}catch(e){}try{n.disconnect()}catch(e){}}AU.sigNodes=[];for(const t of AU.timers)clearInterval(t),clearTimeout(t);AU.timers=[]}
/* what the pod itself plays: its own sound, made by us */
function startSig(p){
  const ac=AU.ac;stopSig();const g=ac.createGain();g.gain.value=gainOf(p.sig.db);g.connect(AU.sigBus);AU.sigNodes.push(g);
  const osc=(f,type,v,dest=g)=>{const o=ac.createOscillator(),gg=ac.createGain();o.type=type;o.frequency.value=f;gg.gain.value=v;o.connect(gg);gg.connect(dest);o.start();AU.sigNodes.push(o,gg);return o};
  const lfo=(freq,depth,target)=>{const o=ac.createOscillator(),gg=ac.createGain();o.frequency.value=freq;gg.gain.value=depth;o.connect(gg);gg.connect(target);o.start();AU.sigNodes.push(o,gg)};
  const nz=()=>{const b=ac.createBufferSource();const n=ac.createBuffer(1,ac.sampleRate*2,ac.sampleRate),d=n.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=noise();b.buffer=n;b.loop=true;b.start();AU.sigNodes.push(b);return b};
  const blip=(f0,f1,dur,v)=>{const o=ac.createOscillator(),gg=ac.createGain(),t=ac.currentTime;o.frequency.setValueAtTime(f0,t);o.frequency.exponentialRampToValueAtTime(f1,t+dur);gg.gain.setValueAtTime(.0001,t);gg.gain.exponentialRampToValueAtTime(v,t+.01);gg.gain.exponentialRampToValueAtTime(.0001,t+dur);o.connect(gg);gg.connect(g);o.start();o.stop(t+dur+.05)};
  const every=(fn,min,max)=>{const loop=()=>{fn();AU.timers.push(setTimeout(loop,(min+Math.random()*(max-min))*1000))};AU.timers.push(setTimeout(loop,500))};
  if(p.sig.kind==='drone'){const a=osc(55,'sine',.9),b=osc(82.5,'sine',.5),c=osc(110.5,'sine',.25);lfo(.11,.25,g.gain);void a;void b;void c}
  else if(p.sig.kind==='water'){const n=nz(),f=ac.createBiquadFilter(),f2=ac.createBiquadFilter();f.type='bandpass';f.frequency.value=700;f.Q.value=.7;f2.type='lowpass';f2.frequency.value=1800;n.connect(f);f.connect(f2);f2.connect(g);lfo(.23,.35,g.gain);lfo(.6,220,f.frequency)}
  else if(p.sig.kind==='pad'){for(const f of[220,277.2,329.6])osc(f*(1+(Math.random()-.5)*.003),'sine',.35);lfo(.14,.15,g.gain)}
  else if(p.sig.kind==='air'){const n=nz(),f=ac.createBiquadFilter();f.type='highpass';f.frequency.value=5200;n.connect(f);const q=ac.createGain();q.gain.value=.12;f.connect(q);q.connect(g);every(()=>blip(500+Math.random()*300,1000+Math.random()*700,.12,.35),1.2,3.4)}
  else if(p.sig.kind==='bees'){const o=osc(190,'sawtooth',.08),bf=ac.createBiquadFilter();bf.type='bandpass';bf.frequency.value=260;lfo(6,8,o.frequency);try{o.disconnect()}catch(e){}const gg=ac.createGain();gg.gain.value=.5;o.connect(bf);bf.connect(gg);gg.connect(g);AU.sigNodes.push(bf,gg);every(()=>blip(1500+Math.random()*900,900,.09,.5),.8,2.6)}}
/* set the whole audio graph for the chosen pod and mode */
function applyPod(force){
  if(!AU.ac)return;const p=cur,{L}=levelsFor(p),inside=AU.mode==='inside';
  for(const s of SRC){const o=AU.src[s.id],base=L[s.id],audible=!AU.mute[s.id]&&(!AU.solo||AU.solo===s.id);
    o.level=base;o.audible=audible;setP(o.pre.gain,audible?gainOf(base):0,.05);
    setP(o.gIn.gain,Math.pow(10,-tlOf(p,s)/32),.1);setP(o.gDry.gain,inside?0:1,.15);
    const nat=p.nature&&s.nature;setP(o.hp.frequency,nat?10:p.hp,.1);setP(o.lp.frequency,nat?20000:p.lp,.1)}
  setP(AU.procBus.gain,inside?1:0,.15);setP(AU.sigBus.gain,inside?1:0,.2);
  if(force||AU.sigFor!==p.id){AU.sigFor=p.id;startSig(p)}}

/* ---------------------------------------------------------------- state, look, tick */
let cur=PODS[3],yaw=0,pitch=-.14,zoom=.62,dragging=false,lx=0,ly=0,hidden=true,trainPos=[0,0,0],trainK=0,trainWait=0;
const rows={};
function aimAtLoudest(){const{L}=levelsFor(cur),at=sceneFor(cur);let best=SRC[0],b=-1e9;for(const s of SRC)if(!s.nature&&L[s.id]>b){b=L[s.id];best=s}
  const e=best.id==='train'?nearestOnRail(at).q:emitters(best)[0];if(e){yaw=Math.atan2(e[1]-at[1],e[0]-at[0]);pitch=-.42}}
function select(id){cur=PODS.find(p=>p.id===id);buildPod(cur);placeWorld(cur);aimAtLoudest();if(AU.ac)applyPod(true);sfxSafe('select');drawPanel()}
const sfxSafe=(n,...a)=>{try{window.SFX&&window.SFX[n]&&window.SFX[n](...a)}catch(e){}};
function dirTo(at,s,tp){
  let w=[0,0,0],tot=0;const list=s.id==='train'?[tp]:emitters(s);
  for(const e of list){const v=[e[0]-at[0],e[1]-at[1],e[2]-at[2]],d=Math.hypot(...v)||1,k=Math.pow(10,(-Math.max(0,d-35)/10*FADE)/10);w[0]+=v[0]/d*k;w[1]+=v[1]/d*k;w[2]+=v[2]/d*k;tot+=k}
  const l=Math.hypot(...w)||1;return[w[0]/l,w[1]/l,w[2]/l]}
function tick(t){
  const T=t*.001,at=sceneFor(cur),rm=reduceMotion;
  /* the train runs along the track, as on the plot page */
  const Lr=SS.railLen[SS.railLen.length-1];trainK=rm?.4:(trainWait>t?trainK:(T*.075+(window.__passAt||0))%1);const q=SS.alongRail(trainK*Lr);trainPos=[q.x,q.y,0];
  trainDots.position.set(q.x,q.y,trainDots.userData.homeZ);trainDots.rotation.z=q.h-SS.homeHeading;
  const trainDist=dist(at,trainPos),trainL=Math.min(cur.anchor,rawAt(trainDist,TRAINDB)+levelsFor(cur).shift);
  /* camera: look around from the centre of the pod */
  const f=V3(Math.cos(pitch)*Math.cos(yaw),Math.cos(pitch)*Math.sin(yaw),Math.sin(pitch));
  view.root.updateMatrixWorld(true);const cam=view.camera;const wf=view.root.localToWorld(f.clone());cam.position.set(0,0,0);cam.up.set(0,1,0);view.controls.target.copy(wf);cam.lookAt(wf);cam.zoom=zoom;cam.updateProjectionMatrix();
  /* amplitudes from the sound itself */
  let amps={},inAmp=0;
  if(AU.ac&&AU.on){
    const l=AU.ac.listener,fw=f;if(l.forwardX){l.forwardX.value=fw.x;l.forwardY.value=fw.y;l.forwardZ.value=fw.z;l.upX.value=0;l.upY.value=0;l.upZ.value=1}else l.setOrientation(fw.x,fw.y,fw.z,0,0,1);
    for(const s of SRC){const o=AU.src[s.id],d=dirTo(at,s,trainPos);
      if(o.pan.positionX){o.pan.positionX.value=d[0]*10;o.pan.positionY.value=d[1]*10;o.pan.positionZ.value=d[2]*10}else o.pan.setPosition(d[0]*10,d[1]*10,d[2]*10);
      if(s.id==='train')setP(o.pre.gain,o.audible?gainOf(trainL):0,.08),o.level=trainL;
      o.an.getFloatTimeDomainData(o.data);let sum=0;for(let i=0;i<o.data.length;i++)sum+=o.data[i]*o.data[i];const rms=Math.sqrt(sum/o.data.length);o.amp+=(Math.min(1,rms*5)-o.amp)*.25;amps[s.id]=o.amp}
    AU.inA.getFloatTimeDomainData(AU.src.train.data);let s2=0;const dd=AU.src.train.data;for(let i=0;i<dd.length;i++)s2+=dd[i]*dd[i];inAmp=Math.min(1,Math.sqrt(s2/dd.length)*14)}
  else for(const s of SRC)amps[s.id]=.28+.22*Math.sin(T*1.7+SRC.indexOf(s)); /* silent preview: slow pulse so the rings are still visible */
  /* dots */
  const sc=stage.clientHeight*(Math.min(window.devicePixelRatio||1,2))/900;
  const vis=cur.id==='embrace'?.45:cur.id==='mask'?.7:1;
  for(const p of siteLayers){const u=p.material.uniforms;u.uT.value=T;u.uScale.value=sc;u.uVis.value=AU.mode==='outside'?1:vis}
  const aT=amps.train||0;for(const o of[trainDots,railDots]){const u=o.material.uniforms;u.uT.value=T;u.uScale.value=sc;u.uAmp.value=aT;u.uVis.value=AU.mode==='outside'?1:vis;u.uEmit.value.set(trainPos[0],trainPos[1],0)}
  railDots.material.uniforms.uEmit.value.set(trainPos[0],trainPos[1],0);
  for(const s of SRC){const a=amps[s.id]||0;for(const c of clusters[s.id]||[]){const u=c.material.uniforms;u.uT.value=T;u.uScale.value=sc;u.uAmp.value=a;u.uVis.value=AU.mode==='outside'?1:Math.max(vis,.5)}}
  if(shell){const u=shell.material.uniforms;u.uT.value=T;u.uScale.value=sc;u.uAmp.value=AU.mode==='outside'?0:(AU.on?inAmp:.25);u.uVis.value=AU.mode==='outside'?.18:1;u.uEmit.value.set(0,0,0)}
  for(const o of inner){const u=o.material.uniforms;u.uT.value=T;u.uScale.value=sc;u.uVis.value=AU.mode==='outside'?.1:1}
  if(birds){const u=birds.material.uniforms;u.uT.value=T;u.uScale.value=sc;const P=birds.geometry.attributes.position.array;birds.userData.o.forEach((b,i)=>{const a=b.off+T*b.sp;P[3*i]=Math.cos(a)*b.r;P[3*i+1]=Math.sin(a)*b.r;P[3*i+2]=b.z+Math.sin(a*2.3)*.6});birds.geometry.attributes.position.needsUpdate=true;u.uAmp.value=amps.eco||0}
  /* readouts */
  if(((t/16)|0)%4===0){for(const s of SRC){const r=rows[s.id];if(!r)continue;r.style.width=Math.round((amps[s.id]||0)*100)+'%'}}}

/* ---------------------------------------------------------------- panel + hud */
function figures(){const{L}=levelsFor(cur),ins=SRC.map(s=>insideOf(cur,L,s)),out=Math.max(...SRC.map(s=>L[s.id])),inside=sumDb([...ins,cur.sig.db-8]);return{L,ins,out,inside}}
function drawHud(){const f=figures(),loud=SRC.reduce((a,s)=>f.L[s.id]>f.L[a.id]?s:a,SRC[0]);
  hudL.innerHTML=`<div class="pk">${cur.name}</div><div class="ps">${cur.shape} · ${cur.range}</div>`;
  hudR.innerHTML=`<div class="pkey" style="gap:6px"><span>Outside · ${Math.round(f.out)} dB</span><span>Inside · about ${Math.round(AU.mode==='outside'?f.out:f.inside)} dB</span><span>Loudest · ${loud.label}</span><span>Skin · ${cur.skin}</span></div>`}
function drawPanel(){
  const f=figures();
  panel.innerHTML=`<h2>Inside the pods</h2><p class="lead">What it could feel like to be inside.</p>
  <p>You sit at the centre of one pod above the roofs of our plot. The surroundings are drawn as dots. Each sound lights its own dots, and you hear it from where it is. Use headphones.</p>
  <div class="row"><button class="tx sim" id="in-listen" aria-pressed="${AU.on}">${AU.on?'■ Stop':'▶ Listen'}</button><button class="tx" data-mode="inside" aria-pressed="${AU.mode==='inside'}">Inside the pod</button><button class="tx" data-mode="outside" aria-pressed="${AU.mode==='outside'}">Outside, no pod</button></div>
  <h3>Choose a pod</h3><div class="row">${PODS.map(p=>`<button class="tx" data-pod="${p.id}" aria-pressed="${p.id===cur.id}"><i class="sw" style="background:${p.col}"></i>${p.name}</button>`).join('')}</div>
  <div class="card" style="margin-top:8px"><h4 style="color:${cur.col}">${cur.name}</h4><p>${cur.does}</p><p><b style="color:var(--fg)">You hear:</b> ${cur.hear}</p><p style="margin:0"><b style="color:var(--fg)">Skin:</b> ${cur.skin}. <b style="color:var(--fg)">Inside also:</b> ${cur.sig.label}.</p></div>
  <h3>The sounds</h3>
  ${SRC.map((s,i)=>{const on=!AU.mute[s.id]&&(!AU.solo||AU.solo===s.id);return`<div class="snd${on?'':' off'}" style="--c:${s.col}"><button class="dotb" data-mute="${s.id}" aria-pressed="${on}" aria-label="Hear ${s.label}"></button><div><b>${s.label}</b><span>${Math.round(f.L[s.id])} dB outside · ${Math.round(Math.max(0,f.ins[i]))} dB inside</span><i><u id="u-${s.id}" style="width:0%;background:${s.col}"></u></i><span>${s.note}</span></div><div class="acts"><button data-solo="${s.id}">${AU.solo===s.id?'Solo ✓':'Solo'}</button></div></div>`}).join('')}
  <div class="row" style="margin-top:8px"><button class="tx" id="in-train">Train passes now</button></div>
  ${slider('in-vol','Volume',0,100,1,Math.round(AU.vol*100),'')}
  <h3>Drag to look · scroll to zoom</h3><p>Dot colours are the sources: pink train, violet metal, teal loading, blue street, peach people, green nature. Rings follow how loud each one is right now.</p>
  <div class="note">A design illustration, not an acoustic simulation. Levels: our field survey of 3 Nov 2026 plus the design boost of ${BOOST} dB used on the plot page, with the loudest source set to ${cur.nature?'the nest’s':'this pod’s'} class level (${cur.anchor} dB). Skin losses (${cur.tl} dB, what pitches pass) and the sounds each pod makes are assumptions. Train and birds are recordings. Metal, loading, street, people and leaves are stand-ins made by us. Loudness is compressed so quiet pods stay audible.</div>`;
  for(const s of SRC)rows[s.id]=$('u-'+s.id);
  $('in-listen').onclick=toggleListen;
  panel.querySelectorAll('[data-pod]').forEach(b=>b.onclick=()=>select(b.dataset.pod));
  panel.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>{AU.mode=b.dataset.mode;applyPod();drawHud();drawPanel()});
  panel.querySelectorAll('[data-mute]').forEach(b=>b.onclick=()=>{AU.mute[b.dataset.mute]=!AU.mute[b.dataset.mute];AU.solo=null;applyPod();drawPanel()});
  panel.querySelectorAll('[data-solo]').forEach(b=>b.onclick=()=>{AU.solo=AU.solo===b.dataset.solo?null:b.dataset.solo;AU.mute={};applyPod();drawPanel()});
  $('in-train').onclick=()=>{window.__passAt=((window.__passAt||0)+(1-((performance.now()*.001*.075+(window.__passAt||0))%1))+0)%1;sfxSafe('select')};
  bind('in-vol','',v=>{AU.vol=v/100;if(AU.master)setP(AU.master.gain,AU.vol,.05)});
  drawHud()}
async function toggleListen(){
  if(AU.on){AU.on=false;if(AU.ac)AU.ac.suspend();drawPanel();return}
  try{await initAudio();await AU.ac.resume();AU.on=true;applyPod(true)}catch(e){console.error(e)}
  drawPanel()}

/* ---------------------------------------------------------------- page */
buildSite();buildClusters();buildPod(cur);placeWorld(cur);
const drag={down(e){dragging=true;lx=e.clientX;ly=e.clientY;return true},
  move(e){if(!dragging)return;const k=.0042/zoom;yaw+=(e.clientX-lx)*k;pitch=clamp(pitch+(e.clientY-ly)*k,-1.45,1.45);lx=e.clientX;ly=e.clientY},up(){dragging=false}};
canvas.addEventListener('wheel',e=>{if(typeof current==='undefined'||current!==PAGES.inside)return;e.preventDefault();zoom=clamp(zoom*Math.exp(-e.deltaY*.001),.35,3.2)},{passive:false});
PAGES.inside={view,drag,
  show(){hidden=false;view.controls.enabled=false;hudB.innerHTML='<span>Drag to look around · scroll to zoom · press Listen, with headphones</span>';placeWorld(cur);drawPanel();
    if(AU.on&&AU.ac)AU.ac.resume();else if(!AU.ac&&!window.__insideTried){window.__insideTried=true;toggleListen().catch(()=>{})}},
  hide(){hidden=true;if(AU.ac&&AU.on)AU.ac.suspend()},
  trackers(){const out=[],at=sceneFor(cur),f=figures();
    for(const s of SRC){let e=s.id==='train'?trainPos:emitters(s)[0];if(!e)continue;
      out.push({pos:[e[0]-at[0],e[1]-at[1],(e[2]||0)+(s.id==='train'?4:0)-at[2]],r:2.2,title:s.label.toUpperCase(),sub:Math.round(f.L[s.id])+' dB outside',small:true})}
    return out},
  tick,api:{PODS,SRC,select,AU,levelsFor,figures,insideOf,toggleListen,applyPod,get cur(){return cur},dots:()=>[siteLayers.length,siteLayers.reduce((n,p)=>n+p.geometry.attributes.position.count,0)]}};
resize();
})();
