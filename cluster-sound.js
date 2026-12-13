"use strict";
/* Builder > Voronoi builder > Cluster > Sound: sound particles traced through the cluster.
   A speaker sends out N sound particles (rays) in every direction. Each carries energy in five bands, the tested tones
   500 · 1000 · 2000 · 3000 · 4000 Hz, travels at 343 m/s, loses energy to the air (ISO 9613-1, 20 °C, 50 % RH) and at
   every surface it meets: part is absorbed, part passes through, the rest reflects (mirror-like, or scattered for folded
   and curved skins). Faces without a skin are open frames: sound passes. Mics are 0.6 m spheres that add up the energy of
   every particle crossing them, by arrival time, so each one gives a level per tone, how the level dies away (how long the
   sound lingers) and an impulse response to listen through. Levels are dB relative to the same speaker heard 1 m away in
   open air.
   Skin absorption comes from the surface tests: their far-receiver reduction vs the bare corridor (low = 500–1000 Hz,
   mid = 2000, high = 3000–4000) spread over about two reflections, on top of a base value per material; untested skins use
   assumed values. Sound-particle tracing is good for reflections, absorption, echoes and decay; it does not bend sound
   around corners (diffraction), which matters most at low frequencies.
   The tracing runs in a Web Worker. shape-page.js attaches this with its own helpers (see attach) */
window.ClusterSound=(()=>{
const BANDS=[500,1000,2000,3000,4000],NB=5,C=343,TMAX=1,BIN=.005,NBIN=Math.round(TMAX/BIN),MIC_R=.6,EAR=1.6;
const AIR=[2.8,5,9,15.6,29].map(d=>d/1000*Math.LN10/10);   /* energy loss per metre in air, per band */
const GRP=['low','low','mid','high','high'];
const BASE={plastic:{a:.05,t:.02,s:.1},cloth:{a:.15,t:.25,s:.15},glass:{a:.03,t:.03,s:.05},green:{a:.4,t:.05,s:.5}};
const SHAPE_S={flat:.1,zigzag:.6,convex:.3,concave:.3};
/* rough typical frequency of the city sounds (where most of their energy sits; estimates), for weighting the bands */
const SND_HZ={machinery:100,train:125,datacenter:200,traffic:250,water:400,talking:500,lake:500,kids:1000,leaves:3000,birds:4000,birdsgen:4000};

function material(key,SKINS,FX){
  if(key==='ground')return{a:[.02,.03,.04,.05,.05],t:[0,0,0,0,0],s:.1,label:'Ground (paving)',note:'assumed'};
  if(key==='floor')return{a:[.02,.02,.03,.03,.04],t:[0,0,0,0,0],s:.1,label:'Floor slabs',note:'assumed'};
  const sk=SKINS[key]||{kind:'plastic',label:key},b=BASE[sk.kind]||BASE.plastic,shape=sk.zig?'zigzag':sk.bulge>0?'convex':sk.bulge<0?'concave':'flat',fx=sk.fx&&FX[sk.fx];
  const a=GRP.map(g=>Math.min(.9,fx?b.a+(1-b.a)*Math.max(0,1-Math.pow(10,-fx[g]/20)):b.a));
  return{a,t:a.map(x=>Math.min(b.t,.97-x)),s:Math.max(SHAPE_S[shape],b.s),label:sk.label,note:fx?'from your surface tests':'not tested: assumed'}}

/* ---------------------------------------------------------------- the tracing core (also sent to the worker as text) */
function SIMCORE(){
  /* a uniform grid over the triangles, each cell listing the triangles whose box touches it */
  function buildAccel(T){const n=T.length/9,mn=[1e9,1e9,1e9],mx=[-1e9,-1e9,-1e9];
    for(let i=0;i<T.length;i+=3)for(let a=0;a<3;a++){if(T[i+a]<mn[a])mn[a]=T[i+a];if(T[i+a]>mx[a])mx[a]=T[i+a]}
    if(!n){return{n:0}}for(let a=0;a<3;a++){mn[a]-=.5;mx[a]+=.5}
    const ext=[mx[0]-mn[0],mx[1]-mn[1],mx[2]-mn[2]],cs=Math.max(...ext)/56,dim=ext.map(e=>Math.max(1,Math.min(90,Math.ceil(e/cs))));
    const[nx,ny,nz]=dim,cnt=new Int32Array(nx*ny*nz+1),N=new Float32Array(n*3);
    const rng=i=>{const o=i*9,lo=[0,0,0],hi=[0,0,0];for(let a=0;a<3;a++){const v=[T[o+a],T[o+3+a],T[o+6+a]];lo[a]=Math.max(0,Math.min(dim[a]-1,Math.floor((Math.min(...v)-mn[a])/cs)));hi[a]=Math.max(0,Math.min(dim[a]-1,Math.floor((Math.max(...v)-mn[a])/cs)))}return[lo,hi]};
    for(let i=0;i<n;i++){const[lo,hi]=rng(i);for(let z=lo[2];z<=hi[2];z++)for(let y=lo[1];y<=hi[1];y++)for(let x=lo[0];x<=hi[0];x++)cnt[(z*ny+y)*nx+x+1]++;
      const o=i*9,e1=[T[o+3]-T[o],T[o+4]-T[o+1],T[o+5]-T[o+2]],e2=[T[o+6]-T[o],T[o+7]-T[o+1],T[o+8]-T[o+2]],c=[e1[1]*e2[2]-e1[2]*e2[1],e1[2]*e2[0]-e1[0]*e2[2],e1[0]*e2[1]-e1[1]*e2[0]],l=Math.hypot(...c)||1;
      N[i*3]=c[0]/l;N[i*3+1]=c[1]/l;N[i*3+2]=c[2]/l}
    for(let c=1;c<cnt.length;c++)cnt[c]+=cnt[c-1];const list=new Int32Array(cnt[cnt.length-1]),fill=cnt.slice();
    for(let i=0;i<n;i++){const[lo,hi]=rng(i);for(let z=lo[2];z<=hi[2];z++)for(let y=lo[1];y<=hi[1];y++)for(let x=lo[0];x<=hi[0];x++)list[fill[(z*ny+y)*nx+x]++]=i}
    return{n,mn,cs,nx,ny,nz,start:cnt,list,T,N}}
  function hitTri(T,i,ox,oy,oz,dx,dy,dz){const o=i*9,ax=T[o],ay=T[o+1],az=T[o+2],e1x=T[o+3]-ax,e1y=T[o+4]-ay,e1z=T[o+5]-az,e2x=T[o+6]-ax,e2y=T[o+7]-ay,e2z=T[o+8]-az;
    const px=dy*e2z-dz*e2y,py=dz*e2x-dx*e2z,pz=dx*e2y-dy*e2x,det=e1x*px+e1y*py+e1z*pz;if(det>-1e-12&&det<1e-12)return-1;const inv=1/det,sx=ox-ax,sy=oy-ay,sz=oz-az,u=(sx*px+sy*py+sz*pz)*inv;
    if(u<0||u>1)return-1;const qx=sy*e1z-sz*e1y,qy=sz*e1x-sx*e1z,qz=sx*e1y-sy*e1x,v=(dx*qx+dy*qy+dz*qz)*inv;if(v<0||u+v>1)return-1;return(e2x*qx+e2y*qy+e2z*qz)*inv}
  /* the nearest triangle along a ray, walking the grid cell by cell */
  function trace(G,ox,oy,oz,dx,dy,dz,tmax){if(!G.n)return null;const mn=G.mn,cs=G.cs,dim=[G.nx,G.ny,G.nz],o=[ox,oy,oz],d=[dx,dy,dz];let t0=0,t1=tmax;
    for(let a=0;a<3;a++){const lo=mn[a],hi=mn[a]+cs*dim[a];if(Math.abs(d[a])<1e-12){if(o[a]<lo||o[a]>hi)return null;continue}let ta=(lo-o[a])/d[a],tb=(hi-o[a])/d[a];if(ta>tb){const s=ta;ta=tb;tb=s}if(ta>t0)t0=ta;if(tb<t1)t1=tb;if(t0>t1)return null}
    const ix=[0,0,0],st=[0,0,0],tn=[0,0,0],td=[0,0,0];
    for(let a=0;a<3;a++){const p=o[a]+d[a]*t0;ix[a]=Math.max(0,Math.min(dim[a]-1,Math.floor((p-mn[a])/cs)));st[a]=d[a]>0?1:-1;
      if(Math.abs(d[a])<1e-12){tn[a]=Infinity;td[a]=Infinity}else{const b=mn[a]+(ix[a]+(d[a]>0?1:0))*cs;tn[a]=(b-o[a])/d[a];td[a]=cs/Math.abs(d[a])}}
    let best=Infinity,bt=-1;const T=G.T,S=G.start,L=G.list;
    for(;;){const c=(ix[2]*G.ny+ix[1])*G.nx+ix[0];for(let k=S[c];k<S[c+1];k++){const tri=L[k],t=hitTri(T,tri,ox,oy,oz,dx,dy,dz);if(t>1e-4&&t<best&&t<=tmax){best=t;bt=tri}}
      const a=tn[0]<tn[1]?(tn[0]<tn[2]?0:2):(tn[1]<tn[2]?1:2);if(best<=tn[a]||tn[a]>t1)break;ix[a]+=st[a];if(ix[a]<0||ix[a]>=dim[a])break;tn[a]+=td[a]}
    return bt>=0?{t:best,tri:bt}:null}
  return{buildAccel,trace}}

/* one run: every speaker's particles to the end of the time window; mic energy by arrival time, the level map, and the
   paths of a few thousand particles for the mist */
function simulate(core,job){
  const{T,M,mats,srcs,mics,N,tmax,map,nviz,air,micR,ground}=job,G=core.buildAccel(T),NB=5,C=343,BIN=.005,NBIN=Math.round(tmax/BIN);
  const hist=new Float32Array(Math.max(1,mics.length)*NB*NBIN),mapE=map?new Float32Array(map.nx*map.ny*NB):null,e=new Float64Array(NB),MR2=micR*micR;
  let rs=(job.seed>>>0)||7;const rnd=()=>{rs^=rs<<13;rs>>>=0;rs^=rs>>>17;rs^=rs<<5;rs>>>=0;return rs/4294967296};
  const vizOff=[0],viz=[];const avg=()=>(e[0]+e[1]+e[2]+e[3]+e[4])/5;
  for(const s of srcs)for(let i=0;i<N;i++){const z0=2*rnd()-1,ph=6.283185307*rnd(),q=Math.sqrt(1-z0*z0);let dx=q*Math.cos(ph),dy=q*Math.sin(ph),dz=z0,px=s[0],py=s[1],pz=s[2],t=0;
    for(let b=0;b<NB;b++)e[b]=1;const rec=i<nviz;if(rec)viz.push(px,py,pz,0,1);
    for(let k=0;k<90;k++){const rem=(tmax-t)*C;if(rem<=0)break;const h=core.trace(G,px,py,pz,dx,dy,dz,rem);let L=h?h.t:Infinity,tri=h?h.tri:-1,mat=h?M[h.tri]:-1,nx=0,ny=0,nz=1;
      if(dz<0){const tg=-pz/dz;if(tg<L){L=tg;tri=-2;mat=ground}}const hit=L<=rem;if(!hit)L=rem;
      for(let m=0;m<mics.length;m++){const mc=mics[m],ox=mc[0]-px,oy=mc[1]-py,oz=mc[2]-pz,tc=ox*dx+oy*dy+oz*dz;if(tc<-micR||tc>L+micR)continue;const d2=ox*ox+oy*oy+oz*oz-tc*tc;if(d2>MR2)continue;
        const hc=Math.sqrt(MR2-d2),a0=Math.max(0,tc-hc),a1=Math.min(L,tc+hc);if(a1<=a0)continue;const mid=(a0+a1)/2,bin=Math.floor((t+mid/C)/BIN);if(bin>=NBIN)continue;
        for(let b=0;b<NB;b++)hist[(m*NB+b)*NBIN+bin]+=e[b]*Math.exp(-air[b]*mid)*(a1-a0)}
      if(mapE){for(let u=.25;u<L;u+=.5){const zz=pz+dz*u;if(Math.abs(zz-map.h)>map.hh)continue;const ci=Math.floor((px+dx*u-map.x0)/map.cs),cj=Math.floor((py+dy*u-map.y0)/map.cs);
        if(ci<0||cj<0||ci>=map.nx||cj>=map.ny)continue;const o=(cj*map.nx+ci)*NB;for(let b=0;b<NB;b++)mapE[o+b]+=e[b]*Math.exp(-air[b]*u)*.5}}
      for(let b=0;b<NB;b++)e[b]*=Math.exp(-air[b]*L);px+=dx*L;py+=dy*L;pz+=dz*L;t+=L/C;
      if(!hit){if(rec)viz.push(px,py,pz,t,avg());break}
      if(tri>=0){nx=G.N[tri*3];ny=G.N[tri*3+1];nz=G.N[tri*3+2]}let dn=dx*nx+dy*ny+dz*nz;if(dn>0){nx=-nx;ny=-ny;nz=-nz;dn=-dn}
      const mt=mats[mat];let pT=0;for(let b=0;b<NB;b++){e[b]*=1-mt.a[b];pT+=mt.t[b]/(1-mt.a[b])}pT/=NB;
      if(pT>0&&rnd()<pT){for(let b=0;b<NB;b++)e[b]*=(mt.t[b]/(1-mt.a[b]))/pT;px+=dx*2e-3;py+=dy*2e-3;pz+=dz*2e-3}   /* through the skin */
      else{for(let b=0;b<NB;b++)e[b]*=((1-mt.a[b]-mt.t[b])/(1-mt.a[b]))/(1-pT);
        if(rnd()<mt.s){const u1=rnd(),u2=rnd(),r=Math.sqrt(u1),th=6.283185307*u2,ax=Math.abs(nx)<.9?[1,0,0]:[0,1,0];   /* scattered, cosine-weighted */
          let t1x=ny*ax[2]-nz*ax[1],t1y=nz*ax[0]-nx*ax[2],t1z=nx*ax[1]-ny*ax[0];const l=Math.hypot(t1x,t1y,t1z);t1x/=l;t1y/=l;t1z/=l;const t2x=ny*t1z-nz*t1y,t2y=nz*t1x-nx*t1z,t2z=nx*t1y-ny*t1x,w=Math.sqrt(1-u1);
          dx=nx*w+(t1x*Math.cos(th)+t2x*Math.sin(th))*r;dy=ny*w+(t1y*Math.cos(th)+t2y*Math.sin(th))*r;dz=nz*w+(t1z*Math.cos(th)+t2z*Math.sin(th))*r}
        else{dx-=2*dn*nx;dy-=2*dn*ny;dz-=2*dn*nz}px+=nx*2e-3;py+=ny*2e-3;pz+=nz*2e-3}
      if(rec)viz.push(px,py,pz,t,avg());let em=0;for(let b=0;b<NB;b++)if(e[b]>em)em=e[b];if(em<1e-5)break}
    if(rec)vizOff.push(viz.length/5)}
  return{hist,mapE,vizOff:Int32Array.from(vizOff),viz:Float32Array.from(viz)}}

let worker=null;
function getWorker(){if(worker)return worker;
  const src=`${SIMCORE.toString()}\n${simulate.toString()}\nconst core=SIMCORE();onmessage=e=>{const r=simulate(core,e.data);postMessage({id:e.data.id,...r},[r.hist.buffer,r.vizOff.buffer,r.viz.buffer].concat(r.mapE?[r.mapE.buffer]:[]))};`;
  worker=new Worker(URL.createObjectURL(new Blob([src],{type:'text/javascript'})));return worker}

/* ---------------------------------------------------------------- attach to the builder */
function attach(A){const{st,THREE}=A,core=SIMCORE();
  if(!document.getElementById('snd-css')){const css=document.createElement('style');css.id='snd-css';css.textContent=`
#vb-snd .snd-mic{border-top:1px solid #2c2c31;padding:8px 0 6px;font-size:12.5px;color:#c9c8c2}#vb-snd .snd-mh{display:flex;justify-content:space-between;align-items:center;color:#fff;font-size:12px;margin-bottom:3px}
#vb-snd .snd-bars{display:flex;gap:8px;align-items:flex-end;height:36px;margin:6px 0 2px}#vb-snd .snd-bars i{display:block;width:30px;background:#7A90C4}
#vb-snd .snd-tl{display:flex;gap:8px;font-size:10px;color:#8d8c92}#vb-snd .snd-tl span{width:30px;text-align:center}
#vb-snd .snd-cv{display:block;margin:6px 0;width:220px;height:44px;border-bottom:1px solid #2c2c31}
#vb-snd .snd-list,#vb-snd .snd-mics>small{display:block;font-size:11px;color:#8d8c92;letter-spacing:.06em;text-transform:uppercase;margin:8px 0 4px}#vb-snd .snd-list span{display:flex;justify-content:space-between;text-transform:none;letter-spacing:0;color:#c9c8c2;font-size:12px}
#vb-snd button[data-sx],#vb-snd button[data-mx]{padding:2px 6px;color:#77767A}#vb-snd .snd-mats{font-size:11.5px;color:#8d8c92;margin-top:8px}#vb-snd .snd-mats div{margin:3px 0}#vb-snd .snd-mats b{color:#c9c8c2}`;document.head.appendChild(css)}
  const S=()=>st.snd||(st.snd={on:false,src:[],mics:[],sound:'all',n:20000,mist:true,map:false,mapH:EAR,speed:.04,vol:.8});
  let geo=null,G=null,R=null,runId=0,busy=false,sig='',armed=null,mistPts=null,mapPts=null,t0=0,cursor=null,lastT=0,status='';
  const dbRe=lin=>lin>0?10*Math.log10(lin):-Infinity,fmt=v=>isFinite(v)?(v>0?'+':'')+v.toFixed(1)+' dB':'–';
  /* the band weights of what the speaker plays */
  function weights(){const s=S().sound;if(BANDS.includes(+s))return BANDS.map(b=>b===+s?1:0);if(s==='all')return BANDS.map(()=>.2);
    const hz=SND_HZ[s]||1000,w=BANDS.map(b=>Math.exp(-Math.pow(Math.log2(b/hz),2)/1.5)),t=w.reduce((a,b)=>a+b,0);return w.map(x=>x/t)}
  /* the cluster's surfaces in metres, one material per triangle */
  function buildGeometry(){const parts=A.acousticParts(),keys=[...new Set(parts.map(p=>p.skin))],mats=keys.map(k=>material(k,A.SKINS,A.FX)),gi=mats.length;mats.push(material('ground',A.SKINS,A.FX));
    let n=0;for(const p of parts)n+=p.geo.attributes.position.count/3;const T=new Float32Array(n*9),M=new Uint16Array(n);let o=0,ti=0;
    for(const p of parts){const pos=p.geo.attributes.position,mi=keys.indexOf(p.skin);for(let i=0;i<pos.count;i++){T[o++]=pos.getX(i)/A.K;T[o++]=pos.getY(i)/A.K;T[o++]=pos.getZ(i)/A.K;if(i%3===2)M[ti++]=mi}p.geo.dispose()}
    return{T,M,mats,keys,ground:gi}}
  const posSig=()=>JSON.stringify([S().src,S().mics,S().n,S().map,S().mapH]);
  function run(){const s=S();if(!geo||!s.src.length){R=null;status=s.src.length?'':'Place a speaker to start.';refresh();return}
    const id=++runId;busy=true;status='Simulating…';refresh();
    let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;for(let i=0;i<geo.T.length;i+=3){x0=Math.min(x0,geo.T[i]);x1=Math.max(x1,geo.T[i]);y0=Math.min(y0,geo.T[i+1]);y1=Math.max(y1,geo.T[i+1])}
    for(const p of s.src.concat(s.mics)){x0=Math.min(x0,p[0]);x1=Math.max(x1,p[0]);y0=Math.min(y0,p[1]);y1=Math.max(y1,p[1])}
    const cs=1,map=s.map?{x0:x0-4,y0:y0-4,cs,nx:Math.ceil((x1-x0+8)/cs),ny:Math.ceil((y1-y0+8)/cs),h:s.mapH,hh:.75}:null,w=getWorker();
    w.onmessage=e=>{if(e.data.id!==runId)return;busy=false;R={...e.data,map,N:s.n,nsrc:s.src.length,mics:s.mics.map(m=>m.slice())};status='';t0=performance.now();cursor=null;buildVisuals();refresh()};
    w.postMessage({id,T:geo.T,M:geo.M,mats:geo.mats.map(m=>({a:m.a,t:m.t,s:m.s})),ground:geo.ground,srcs:s.src,mics:s.mics,N:s.n,tmax:TMAX,map,nviz:Math.min(7000,s.n),air:AIR,micR:MIC_R,seed:12345})}
  /* per mic: energy per band and bin, as level relative to the speaker 1 m away in open air (same particle count) */
  function micBands(m){const V=4/3*Math.PI*MIC_R**3,ref=R.N/(4*Math.PI),out=[];for(let b=0;b<NB;b++){let sum=0;const o=(m*NB+b)*NBIN;for(let k=0;k<NBIN;k++)sum+=R.hist[o+k];out.push(sum/V/ref)}return out}   /* several speakers add up */
  function micCurve(m,w){const V=4/3*Math.PI*MIC_R**3,ref=R.N/(4*Math.PI),c=new Float64Array(NBIN);for(let b=0;b<NB;b++){const o=(m*NB+b)*NBIN;for(let k=0;k<NBIN;k++)c[k]+=w[b]*R.hist[o+k]/V/ref}return c}
  /* how long the sound lingers: the backward-integrated decay, time to fall 20 dB after the first arrival, × 3 (≈ T30) */
  function linger(c){const sch=new Float64Array(NBIN);let acc=0;for(let k=NBIN-1;k>=0;k--){acc+=c[k];sch[k]=acc}if(!acc)return null;
    const k0=c.findIndex(v=>v>0);if(k0<0)return null;const top=sch[k0];for(let k=k0;k<NBIN;k++)if(sch[k]<top*.01)return(k-k0)*BIN*3/2;return null}
  /* ---------------------------------------------------------------- visuals: speakers, mics, the mist, the level map */
  const soft=c=>new THREE.ShaderMaterial({uniforms:{col:{value:new THREE.Color(c)},px:{value:2}},transparent:true,depthWrite:false,depthTest:false,
    vertexShader:'attribute float alpha;varying float va;uniform float px;void main(){vec4 mv=modelViewMatrix*vec4(position,1.0);gl_Position=projectionMatrix*mv;gl_PointSize=px;va=alpha;}',
    fragmentShader:'varying float va;uniform vec3 col;void main(){vec2 c=gl_PointCoord-.5;float d=length(c);if(d>.5)discard;gl_FragColor=vec4(col,smoothstep(.5,.0,d)*va);}'});
  const mistMat=soft('#E8823F');mistMat.shared=true;const mapMat=new THREE.ShaderMaterial({uniforms:{px:{value:10}},transparent:true,depthWrite:false,
    vertexShader:'attribute vec3 col;attribute float alpha;varying vec3 vc;varying float va;uniform float px;void main(){vec4 mv=modelViewMatrix*vec4(position,1.0);gl_Position=projectionMatrix*mv;gl_PointSize=px;vc=col;va=alpha;}',
    fragmentShader:'varying vec3 vc;varying float va;void main(){vec2 c=gl_PointCoord-.5;float d=length(c);if(d>.5)discard;gl_FragColor=vec4(vc,smoothstep(.5,.15,d)*va);}'});mapMat.shared=true;
  const spkMat=new THREE.MeshBasicMaterial({color:0xD97B42}),micMat=new THREE.MeshBasicMaterial({color:0x7A90C4});spkMat.shared=micMat.shared=true;const ringMat=new THREE.MeshBasicMaterial({color:0xD97B42,transparent:true,opacity:.5,side:THREE.DoubleSide});
  const TR=6,TRDT=.0035;   /* each particle: itself and 5 fading points behind it, 3.5 ms (1.2 m) apart */
  function buildVisuals(){if(!R)return;const nv=R.vizOff.length-1;mistPts=new THREE.Points(new THREE.BufferGeometry(),mistMat);mistPts.geometry.setAttribute('position',new THREE.BufferAttribute(new Float32Array(nv*TR*3),3));
    mistPts.geometry.setAttribute('alpha',new THREE.BufferAttribute(new Float32Array(nv*TR),1));mistPts.frustumCulled=false;mistPts.geometry.userData.cached=true;cursor=new Int32Array(nv);
    mapPts=null;if(R.map&&R.mapE){const w=weights(),M=R.map,V=M.cs*M.cs*2*M.hh,ref=R.N/(4*Math.PI),P=[],Cc=[],Al=[],lo=-45,hi=0;
      const cA=new THREE.Color('#19398E'),cB=new THREE.Color('#7A90C4'),cC=new THREE.Color('#D97B42');
      for(let j=0;j<M.ny;j++)for(let i=0;i<M.nx;i++){const o=(j*M.nx+i)*NB;let lin=0;for(let b=0;b<NB;b++)lin+=w[b]*R.mapE[o+b];if(!lin)continue;const db=dbRe(lin/V/ref),f=Math.max(0,Math.min(1,(db-lo)/(hi-lo)));
        const c=f<.5?cA.clone().lerp(cB,f*2):cB.clone().lerp(cC,(f-.5)*2);P.push((M.x0+(i+.5)*M.cs)*A.K,(M.y0+(j+.5)*M.cs)*A.K,M.h*A.K);Cc.push(c.r,c.g,c.b);Al.push(.12+.4*f)}
      const gg=new THREE.BufferGeometry();gg.setAttribute('position',new THREE.Float32BufferAttribute(P,3));gg.setAttribute('col',new THREE.Float32BufferAttribute(Cc,3));gg.setAttribute('alpha',new THREE.Float32BufferAttribute(Al,1));gg.userData.cached=true;mapPts=new THREE.Points(gg,mapMat);mapPts.frustumCulled=false}
    A.redraw()}
  /* called at the end of drawCluster: (re)build the surfaces if the cluster changed, run when needed, add the visuals */
  function onDraw(g){const s=S();if(!s.on||st.mode!=='cluster')return;
    const usig=JSON.stringify(st.clu.units.map(u=>[u.pos,u.V.length,u.C.length]))+JSON.stringify(st.clu.units.map(u=>u.C.map(c=>c.F.map(f=>f.skin||'').join(','))));
    if(usig!==sig){sig=usig;geo=buildGeometry();G=core.buildAccel(geo.T);R=null;setTimeout(run,0);
      const T=geo.T;let lo=[1e9,1e9,1e9],hi=[-1e9,-1e9,-1e9];for(let i=0;i<T.length;i+=3)for(let a=0;a<3;a++){lo[a]=Math.min(lo[a],T[i+a]);hi[a]=Math.max(hi[a],T[i+a])}
      if(T.length){cen=lo.map((x,a)=>(x+hi[a])/2);crad=Math.max(4,Math.hypot(hi[0]-lo[0],hi[1]-lo[1],hi[2]-lo[2])/2)}}
    else if(!R&&!busy&&s.src.length)setTimeout(run,0);
    for(const p of s.src){const m=new THREE.Mesh(new THREE.SphereGeometry(.4*A.K,16,12),spkMat);m.position.set(p[0]*A.K,p[1]*A.K,p[2]*A.K);g.add(m)}
    s.mics.forEach((p,i)=>{const m=new THREE.Mesh(new THREE.SphereGeometry(MIC_R*.6*A.K,16,12),micMat);m.position.set(p[0]*A.K,p[1]*A.K,p[2]*A.K);g.add(m)});
    if(R&&s.mist&&mistPts)g.add(mistPts);if(R&&s.map&&mapPts)g.add(mapPts)}
  /* each frame: the mist particles where they are now (slowed down), looping the time window */
  /* the loop: the time sound takes to cross the cluster about three times over, then a new pulse; slowed by Speed */
  const win=()=>Math.max(.04,Math.min(.4,1.6*(st.clu.r||12)*2/C));
  let cen=[0,0,0],crad=12;   /* the cluster's middle and radius: the mist fades out beyond it (the mics still count everything) */
  function tick(now){const s=S();if(!s.on||!R||!mistPts||!s.mist||st.mode!=='cluster')return;const P=mistPts.geometry.attributes.position.array,Al=mistPts.geometry.attributes.alpha.array,o=R.vizOff,v=R.viz,W=win();
    const span=W/Math.max(.002,s.speed),tt=((now-t0)/1000%span)/span*W;if(tt<lastT)cursor.fill(0);lastT=tt;
    for(let i=0;i<o.length-1;i++){let k=o[i]+cursor[i];const end=o[i+1]-1;while(k<end&&v[(k+1)*5+3]<=tt)k++;cursor[i]=k-o[i];
      for(let j=0;j<TR;j++){const q=(i*TR+j),tq=tt-j*TRDT;let kk=k;while(kk>o[i]&&v[kk*5+3]>tq)kk--;
        if(tq<0||kk>=end||v[kk*5+3]>tq||v[(kk+1)*5+3]<tq){Al[q]=0;P[q*3]=P[q*3+1]=P[q*3+2]=0;continue}const a=kk*5,b=(kk+1)*5,f=(tq-v[a+3])/Math.max(1e-6,v[b+3]-v[a+3]);
        P[q*3]=(v[a]+(v[b]-v[a])*f)*A.K;P[q*3+1]=(v[a+1]+(v[b+1]-v[a+1])*f)*A.K;P[q*3+2]=(v[a+2]+(v[b+2]-v[a+2])*f)*A.K;const xx=v[a]+(v[b]-v[a])*f,yy=v[a+1]+(v[b+1]-v[a+1])*f,zz=v[a+2]+(v[b+2]-v[a+2])*f,dc=Math.hypot(xx-cen[0],yy-cen[1],zz-cen[2]),fo=Math.max(0,Math.min(1,1-(dc-crad)/(crad*.35)));
        Al[q]=Math.min(.95,Math.pow(v[a+4],.3))*(1-j/TR)*fo}}
    mistPts.geometry.attributes.position.needsUpdate=true;mistPts.geometry.attributes.alpha.needsUpdate=true;mistMat.uniforms.px.value=3.2*(window.devicePixelRatio||1)}
  /* placing a speaker or a mic: where the click meets a surface (a little in front of it) or the ground (at ear height) */
  function down(e){if(!armed||!S().on)return false;const r=A.canvas.getBoundingClientRect(),ray=new THREE.Raycaster();ray.setFromCamera(new THREE.Vector2((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1),A.view.camera);
    const o=A.view.root.worldToLocal(ray.ray.origin.clone()),p2=A.view.root.worldToLocal(ray.ray.origin.clone().add(ray.ray.direction)),d=p2.sub(o).normalize(),O=[o.x/A.K,o.y/A.K,o.z/A.K];
    let best=Infinity,pt=null;const h=G&&core.trace(G,O[0],O[1],O[2],d.x,d.y,d.z,1e5);if(h){best=h.t;const n=[G.N[h.tri*3],G.N[h.tri*3+1],G.N[h.tri*3+2]],s2=(n[0]*d.x+n[1]*d.y+n[2]*d.z)>0?-1:1;
      pt=[O[0]+d.x*h.t+n[0]*.6*s2,O[1]+d.y*h.t+n[1]*.6*s2,Math.max(.3,O[2]+d.z*h.t+n[2]*.6*s2)]}
    if(d.z<0){const tg=-O[2]/d.z;if(tg<best)pt=[O[0]+d.x*tg,O[1]+d.y*tg,EAR]}
    if(!pt)return true;const s=S();(armed==='src'?s.src:s.mics).push(pt.map(x=>+x.toFixed(2)));armed=null;A.save();R=null;A.redraw();setTimeout(run,0);refresh();return true}
  /* ---------------------------------------------------------------- hearing it: the tested sound through a mic's response */
  let ac=null,playing=null;
  async function hear(m){stopHear();if(!R)return;const CS=window.CITYSOUNDS;
    /* the city-sound engine's own audio context, so its generated sounds can be wired straight in */
    ac=CS&&CS.context?CS.context():(ac||new (window.AudioContext||window.webkitAudioContext)());if(ac.state==='suspended')ac.resume();const s=S(),sr=ac.sampleRate,len=Math.round(TMAX*sr),spb=Math.round(BIN*sr),V=4/3*Math.PI*MIC_R**3,ref=R.N/(4*Math.PI);
    const master=ac.createGain();master.gain.value=s.vol;master.connect(ac.destination);const nodes=[];
    let src;const snd=s.sound,w=weights();
    if(BANDS.includes(+snd)||snd==='all'){const mix=ac.createGain();mix.gain.value=.25;(snd==='all'?BANDS:[+snd]).forEach(f=>{const os=ac.createOscillator();os.frequency.value=f;os.connect(mix);os.start();nodes.push(os)});src=mix}
    else{const info=CS&&CS.list().find(x=>x.id===snd);if(!info){status='That sound is not available.';refresh();return}
      const g0=ac.createGain();let lv=0;try{lv=CS.gainDb(snd)||0}catch(e){}g0.gain.value=Math.pow(10,lv/20);src=g0;   /* at the level the engine plays it */
      if(info.kind==='generated'){const stopG=CS.generate(snd,g0);if(stopG)nodes.push({stop:stopG})}
      else{const url=CS.fileOf(snd);status='Loading the sound…';refresh();
        try{const buf=await fetch(url).then(r=>r.arrayBuffer()).then(b=>ac.decodeAudioData(b)),bs=ac.createBufferSource();bs.buffer=buf;bs.loop=true;bs.connect(g0);bs.start();nodes.push(bs)}
        catch(e){status='Could not load that sound file.';refresh();return}
        status=''}}
    for(let b=0;b<NB;b++){if(!w[b])continue;const ir=ac.createBuffer(1,len,sr),d=ir.getChannelData(0),o=(m*NB+b)*NBIN;
      for(let k=0;k<NBIN;k++){const amp=Math.sqrt(R.hist[o+k]/V/ref/spb);if(!amp)continue;for(let j=0;j<spb&&k*spb+j<len;j++){const u1=Math.random()||1e-9,u2=Math.random();d[k*spb+j]=amp*Math.sqrt(-2*Math.log(u1))*Math.cos(6.2832*u2)}}
      const bp=ac.createBiquadFilter();bp.type='bandpass';bp.frequency.value=BANDS[b];bp.Q.value=1.4;const cv=ac.createConvolver();cv.normalize=false;cv.buffer=ir;
      src.connect(bp);bp.connect(cv);cv.connect(master)}
    playing={nodes,master,m};refresh()}
  function stopHear(){if(playing){playing.nodes.forEach(n=>{try{n.stop()}catch(e){}});try{playing.master.disconnect()}catch(e){}playing=null}}
  /* ---------------------------------------------------------------- the panel section */
  const $=id=>document.getElementById(id),esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function soundOptions(){const s=S().sound,city=(window.CITYSOUNDS?CITYSOUNDS.list():[]).filter(x=>SND_HZ[x.id]).sort((a,b)=>SND_HZ[a.id]-SND_HZ[b.id]);
    return[['all','All tested tones'],...BANDS.map(b=>[String(b),b+' Hz tone']),...city.map(x=>[x.id,x.name+' (~'+(SND_HZ[x.id]>=1000?SND_HZ[x.id]/1000+' kHz':SND_HZ[x.id]+' Hz')+')'])].map(([k,l])=>`<option value="${k}"${k===String(s)?' selected':''}>${esc(l)}</option>`).join('')}
  function panel(){return`<div id="vb-snd">${inner()}</div>`}
  function inner(){const s=S();let h=`<h3>Sound</h3><label class="vb-chk"><input type="checkbox" id="snd-on" ${s.on?'checked':''}> Simulate sound in the cluster</label>`;
    if(!s.on)return h+'<p class="vb-hint">Place a speaker and mics; sound particles flow through the gaps, reflect off the skins (absorption from your surface tests) and pass through open frames.</p>';
    h+=`<div class="vb-seg"><button id="snd-src" aria-pressed="${armed==='src'}">${armed==='src'?'Click the cluster…':'Place speaker'}</button><button id="snd-mic" aria-pressed="${armed==='mic'}">${armed==='mic'?'Click the cluster…':'Place mic'}</button></div>
    <p class="vb-hint">Click the ground (ear height, ${EAR} m) or a wall (0.6 m in front of it).</p>
    <label class="vb-row">Plays <select id="snd-sound">${soundOptions()}</select></label>
    <div class="vb-seg">${[[5000,'Quick'],[20000,'Normal'],[60000,'Fine']].map(([n,l])=>`<button data-sn="${n}" aria-pressed="${s.n===n}">${l}</button>`).join('')}</div>
    <label class="vb-chk"><input type="checkbox" id="snd-mist" ${s.mist?'checked':''}> Sound mist (particles, slowed down)</label>
    <div class="vb-row"><span>Speed</span><input type="range" id="snd-speed" min=".005" max=".2" step=".005" value="${s.speed}"></div>
    <label class="vb-chk"><input type="checkbox" id="snd-map" ${s.map?'checked':''}> Level map</label>
    ${s.map?`<div class="vb-row"><span>Map height</span><input type="range" id="snd-mh" min=".5" max="${Math.max(10,Math.ceil(st.clu.r||10)*2)}" step=".5" value="${s.mapH}"><b id="snd-mh-v">${s.mapH} m</b></div>`:''}
    ${status?`<p class="vb-hint" style="color:#FFD45E">${esc(status)}</p>`:''}`;
    if(s.src.length)h+=`<div class="snd-list"><small>Speakers</small>${s.src.map((p,i)=>`<span>● ${p.map(x=>x.toFixed(1)).join(', ')} m <button data-sx="${i}" aria-label="Remove speaker">✕</button></span>`).join('')}</div>`;
    if(s.mics.length){const w=weights();h+='<div class="snd-mics"><small>Mics · dB relative to the speaker 1 m away in open air</small>';
      s.mics.forEach((p,i)=>{let body='Waiting for the simulation…';if(R&&i<R.mics.length){const lb=micBands(i),tot=dbRe(lb.reduce((a,v,b)=>a+v*w[b],0)),lg=linger(micCurve(i,w));
          body=`<b>${fmt(tot)}</b>${lg?` · lingers about ${lg.toFixed(2)} s`:''}<div class="snd-bars">${lb.map((v,b)=>{const db=dbRe(v),f=Math.max(0,Math.min(1,(db+50)/50));return`<i title="${BANDS[b]} Hz: ${fmt(db)}" style="height:${4+f*30}px;opacity:${w[b]?1:.35}"></i>`}).join('')}</div><div class="snd-tl">${BANDS.map(b=>`<span>${b>=1000?b/1000+'k':b}</span>`).join('')}</div><canvas class="snd-cv" data-cv="${i}" width="220" height="44"></canvas>
            <div class="vb-seg"><button data-hear="${i}">${playing&&playing.m===i?'■ Stop':'▶ Hear it'}</button></div>`}
        h+=`<div class="snd-mic"><div class="snd-mh">Mic ${i+1} · ${p.map(x=>x.toFixed(1)).join(', ')} m <button data-mx="${i}" aria-label="Remove mic">✕</button></div>${body}</div>`});h+='</div>'}
    if(geo)h+=`<details class="snd-mats"><summary>Surfaces used</summary>${geo.keys.map((k,i)=>{const m=geo.mats[i];return`<div><b>${esc(m.label)}</b> · absorbs ${m.a.map(x=>Math.round(x*100)).join('/')}% · passes ${Math.round(m.t[0]*100)}% · scatter ${Math.round(m.s*100)}% <small>(${m.note})</small></div>`}).join('')}
      <div><b>Ground</b> · absorbs 2–5% <small>(assumed)</small></div><div>Faces without a skin are open frames: sound passes.</div><p>Absorption per tone 500/1000/2000/3000/4000 Hz. Tested skins: the far-receiver reduction vs bare (low, mid, high) spread over about two reflections, plus a base value per material. Sound-particle tracing: reflections, absorption, echoes and decay; no bending around corners.</p></details>`;
    return h}
  function refresh(){const el=$('vb-snd');if(!el)return;el.innerHTML=inner();wire();drawCurves()}
  function drawCurves(){if(!R)return;const w=weights();document.querySelectorAll('.snd-cv').forEach(cv=>{const i=+cv.dataset.cv;if(i>=R.mics.length)return;const g=cv.getContext('2d'),c=micCurve(i,w),W=cv.width,H=cv.height;g.clearRect(0,0,W,H);
    let mx=0;for(const v of c)if(v>mx)mx=v;if(!mx)return;g.strokeStyle='#3a3a40';g.beginPath();for(const db of[-20,-40])g.moveTo(0,H*(-db)/60),g.lineTo(W,H*(-db)/60);g.stroke();
    g.fillStyle='#7A90C4';const bw=W/NBIN;for(let k=0;k<NBIN;k++){if(!c[k])continue;const db=dbRe(c[k]/mx),hh=Math.max(0,(60+db)/60)*H;g.fillRect(k*bw,H-hh,Math.max(1,bw),hh)}
    g.fillStyle='#8d8c92';g.font='9px sans-serif';g.fillText('0 s',2,H-2);g.fillText('1 s',W-14,H-2)})}
  function wire(){const s=S(),re=()=>{A.save();R=null;A.redraw();setTimeout(run,0);refresh()};
    if($('snd-on'))$('snd-on').onchange=()=>{s.on=$('snd-on').checked;if(!s.on){stopHear();armed=null}sig='';A.save();A.redraw();refresh()};
    if(!s.on)return;
    $('snd-src').onclick=()=>{armed=armed==='src'?null:'src';refresh()};$('snd-mic').onclick=()=>{armed=armed==='mic'?null:'mic';refresh()};
    $('snd-sound').onchange=()=>{s.sound=$('snd-sound').value;A.save();if(R)buildVisuals();refresh()};
    document.querySelectorAll('[data-sn]').forEach(b=>b.onclick=()=>{s.n=+b.dataset.sn;re()});
    $('snd-mist').onchange=()=>{s.mist=$('snd-mist').checked;A.save();A.redraw()};
    $('snd-speed').oninput=()=>{s.speed=+$('snd-speed').value;A.save()};
    $('snd-map').onchange=()=>{s.map=$('snd-map').checked;re()};
    if($('snd-mh')){$('snd-mh').oninput=()=>{$('snd-mh-v').textContent=$('snd-mh').value+' m'};$('snd-mh').onchange=()=>{s.mapH=+$('snd-mh').value;re()}}
    document.querySelectorAll('[data-sx]').forEach(b=>b.onclick=()=>{s.src.splice(+b.dataset.sx,1);re()});
    document.querySelectorAll('[data-mx]').forEach(b=>b.onclick=()=>{s.mics.splice(+b.dataset.mx,1);stopHear();re()});
    document.querySelectorAll('[data-hear]').forEach(b=>b.onclick=()=>{const i=+b.dataset.hear;if(playing&&playing.m===i){stopHear();refresh()}else hear(i)})}
  return{onDraw,tick,down,panel,wire:()=>{wire();drawCurves()},stop:stopHear,isArmed:()=>!!armed,
    /* read-only results, for scripted checks */
    results:()=>R?{mics:R.mics.map((p,i)=>({p,bands:micBands(i).map(dbRe),linger:linger(micCurve(i,weights()))})),viz:R.vizOff.length-1}:null}}
return{attach,material,SIMCORE,simulate}})();
