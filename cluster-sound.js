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
  const{T,M,mats,srcs,mics,N,tmax,map,nviz,air,micR,ground,faceOf,nFaces,homes,echoK}=job,G=core.buildAccel(T),NB=5,C=343,BIN=.005,NBIN=Math.round(tmax/BIN);
  /* sound arriving on each face (before it is absorbed), heard in each home, and the strongest routes to each mic */
  const faceE=new Float32Array(Math.max(1,nFaces||0)*NB),homeE=new Float32Array(Math.max(1,(homes||[]).length)*NB),best=(mics||[]).map(()=>[]),path=[];
  const hist=new Float32Array(Math.max(1,mics.length)*NB*NBIN),mapE=map?new Float32Array(map.nx*map.ny*NB):null,e=new Float64Array(NB),MR2=micR*micR;
  let rs=(job.seed>>>0)||7;const rnd=()=>{rs^=rs<<13;rs>>>=0;rs^=rs>>>17;rs^=rs<<5;rs>>>=0;return rs/4294967296};
  const vizOff=[0],viz=[];const avg=()=>(e[0]+e[1]+e[2]+e[3]+e[4])/5;
  for(const s of srcs)for(let i=0;i<N;i++){const z0=2*rnd()-1,ph=6.283185307*rnd(),q=Math.sqrt(1-z0*z0);let dx=q*Math.cos(ph),dy=q*Math.sin(ph),dz=z0,px=s[0],py=s[1],pz=s[2],t=0;
    for(let b=0;b<NB;b++)e[b]=1;const rec=i<nviz;if(rec)viz.push(px,py,pz,0,1);path.length=0;path.push(px,py,pz);
    for(let k=0;k<90;k++){const rem=(tmax-t)*C;if(rem<=0)break;const h=core.trace(G,px,py,pz,dx,dy,dz,rem);let L=h?h.t:Infinity,tri=h?h.tri:-1,mat=h?M[h.tri]:-1,nx=0,ny=0,nz=1;
      if(dz<0){const tg=-pz/dz;if(tg<L){L=tg;tri=-2;mat=ground}}const hit=L<=rem;if(!hit)L=rem;
      for(let m=0;m<mics.length;m++){const mc=mics[m],ox=mc[0]-px,oy=mc[1]-py,oz=mc[2]-pz,tc=ox*dx+oy*dy+oz*dz;if(tc<-micR||tc>L+micR)continue;const d2=ox*ox+oy*oy+oz*oz-tc*tc;if(d2>MR2)continue;
        const hc=Math.sqrt(MR2-d2),a0=Math.max(0,tc-hc),a1=Math.min(L,tc+hc);if(a1<=a0)continue;const mid=(a0+a1)/2,bin=Math.floor((t+mid/C)/BIN);if(bin>=NBIN)continue;
        let cc=0;for(let b=0;b<NB;b++){const v=e[b]*Math.exp(-air[b]*mid)*(a1-a0);hist[(m*NB+b)*NBIN+bin]+=v;cc+=v}
        const bl=best[m];if(echoK&&(bl.length<echoK||cc>bl[bl.length-1].c)){bl.push({c:cc,n:path.length/3-1,p:path.concat([px+dx*mid,py+dy*mid,pz+dz*mid])});bl.sort((x,y)=>y.c-x.c);if(bl.length>echoK*4)bl.length=echoK*4}}
      if(homes)for(let hI=0;hI<homes.length;hI++){const H=homes[hI],ox=H.p[0]-px,oy=H.p[1]-py,oz=H.p[2]-pz,tc=ox*dx+oy*dy+oz*dz;if(tc<-H.r||tc>L+H.r)continue;const d2=ox*ox+oy*oy+oz*oz-tc*tc;if(d2>H.r*H.r)continue;
        const hc=Math.sqrt(H.r*H.r-d2),a0=Math.max(0,tc-hc),a1=Math.min(L,tc+hc);if(a1<=a0)continue;const mid=(a0+a1)/2;for(let b=0;b<NB;b++)homeE[hI*NB+b]+=e[b]*Math.exp(-air[b]*mid)*(a1-a0)}
      if(mapE){for(let u=.25;u<L;u+=.5){const zz=pz+dz*u;if(Math.abs(zz-map.h)>map.hh)continue;const ci=Math.floor((px+dx*u-map.x0)/map.cs),cj=Math.floor((py+dy*u-map.y0)/map.cs);
        if(ci<0||cj<0||ci>=map.nx||cj>=map.ny)continue;const o=(cj*map.nx+ci)*NB;for(let b=0;b<NB;b++)mapE[o+b]+=e[b]*Math.exp(-air[b]*u)*.5}}
      for(let b=0;b<NB;b++)e[b]*=Math.exp(-air[b]*L);px+=dx*L;py+=dy*L;pz+=dz*L;t+=L/C;
      if(!hit){if(rec)viz.push(px,py,pz,t,avg());break}
      if(tri>=0){nx=G.N[tri*3];ny=G.N[tri*3+1];nz=G.N[tri*3+2];if(faceOf){const fI=faceOf[tri];for(let b=0;b<NB;b++)faceE[fI*NB+b]+=e[b]}}path.push(px,py,pz);let dn=dx*nx+dy*ny+dz*nz;if(dn>0){nx=-nx;ny=-ny;nz=-nz;dn=-dn}
      const mt=mats[mat];let pT=0;for(let b=0;b<NB;b++){e[b]*=1-mt.a[b];pT+=mt.t[b]/(1-mt.a[b])}pT/=NB;
      if(pT>0&&rnd()<pT){for(let b=0;b<NB;b++)e[b]*=(mt.t[b]/(1-mt.a[b]))/pT;px+=dx*2e-3;py+=dy*2e-3;pz+=dz*2e-3}   /* through the skin */
      else{for(let b=0;b<NB;b++)e[b]*=((1-mt.a[b]-mt.t[b])/(1-mt.a[b]))/(1-pT);
        if(rnd()<mt.s){const u1=rnd(),u2=rnd(),r=Math.sqrt(u1),th=6.283185307*u2,ax=Math.abs(nx)<.9?[1,0,0]:[0,1,0];   /* scattered, cosine-weighted */
          let t1x=ny*ax[2]-nz*ax[1],t1y=nz*ax[0]-nx*ax[2],t1z=nx*ax[1]-ny*ax[0];const l=Math.hypot(t1x,t1y,t1z);t1x/=l;t1y/=l;t1z/=l;const t2x=ny*t1z-nz*t1y,t2y=nz*t1x-nx*t1z,t2z=nx*t1y-ny*t1x,w=Math.sqrt(1-u1);
          dx=nx*w+(t1x*Math.cos(th)+t2x*Math.sin(th))*r;dy=ny*w+(t1y*Math.cos(th)+t2y*Math.sin(th))*r;dz=nz*w+(t1z*Math.cos(th)+t2z*Math.sin(th))*r}
        else{dx-=2*dn*nx;dy-=2*dn*ny;dz-=2*dn*nz}px+=nx*2e-3;py+=ny*2e-3;pz+=nz*2e-3}
      if(rec)viz.push(px,py,pz,t,avg());let em=0;for(let b=0;b<NB;b++)if(e[b]>em)em=e[b];if(em<1e-5)break}
    if(rec)vizOff.push(viz.length/5)}
  /* the strongest routes per mic, one per kind (how many reflections and where the first one was), so near-copies don't crowd */
  const echoes=best.map(bl=>{const seen=new Set(),out=[];for(const x of bl){const k=x.n+'|'+(x.n?x.p.slice(3,6).map(v=>Math.round(v/2)).join(','):'');if(seen.has(k))continue;seen.add(k);out.push(x);if(out.length>=echoK)break}return out});
  return{hist,mapE,vizOff:Int32Array.from(vizOff),viz:Float32Array.from(viz),faceE,homeE,echoes}}

let worker=null;
function getWorker(){if(worker)return worker;
  const src=`${SIMCORE.toString()}\n${simulate.toString()}\nconst core=SIMCORE();onmessage=e=>{const r=simulate(core,e.data);postMessage({id:e.data.id,...r},[r.hist.buffer,r.vizOff.buffer,r.viz.buffer,r.faceE.buffer,r.homeE.buffer].concat(r.mapE?[r.mapE.buffer]:[]))};`;
  worker=new Worker(URL.createObjectURL(new Blob([src],{type:'text/javascript'})));return worker}

/* ---------------------------------------------------------------- attach to the builder */
function attach(A){const{st,THREE}=A,core=SIMCORE();
  if(!document.getElementById('snd-css')){const css=document.createElement('style');css.id='snd-css';css.textContent=`
#vb-snd .snd-mic{border-top:1px solid #2c2c31;padding:8px 0 6px;font-size:12.5px;color:#c9c8c2}#vb-snd .snd-mh{display:flex;justify-content:space-between;align-items:center;color:#fff;font-size:12px;margin-bottom:3px}
#vb-snd .snd-bars{display:flex;gap:8px;align-items:flex-end;height:36px;margin:6px 0 2px}#vb-snd .snd-bars i{display:block;width:30px;background:#7A90C4}
#vb-snd .snd-tl{display:flex;gap:8px;font-size:10px;color:#8d8c92}#vb-snd .snd-tl span{width:30px;text-align:center}
#vb-snd .snd-cv{display:block;margin:6px 0;width:220px;height:44px;border-bottom:1px solid #2c2c31}
#vb-snd .snd-list,#vb-snd .snd-mics>small{display:block;font-size:11px;color:#8d8c92;letter-spacing:.06em;text-transform:uppercase;margin:8px 0 4px}#vb-snd .snd-list span{display:flex;justify-content:space-between;text-transform:none;letter-spacing:0;color:#c9c8c2;font-size:12px}
#vb-snd .snd-show small{display:block;font-size:11px;color:#8d8c92;letter-spacing:.06em;text-transform:uppercase;margin:8px 0 2px}
#vb-snd .snd-lay{display:flex;flex-wrap:wrap;gap:4px 12px;font-size:12px;color:#c9c8c2;margin:6px 0}#vb-snd .snd-lay i{display:inline-block;width:9px;height:9px;background:var(--c);margin-right:5px}
#vb-snd button[data-sx],#vb-snd button[data-mx]{padding:2px 6px;color:#77767A}#vb-snd .snd-mats{font-size:11.5px;color:#8d8c92;margin-top:8px}#vb-snd .snd-mats div{margin:3px 0}#vb-snd .snd-mats b{color:#c9c8c2}`;document.head.appendChild(css)}
  const S=()=>{const s=st.snd||(st.snd={on:false,src:[],mics:[],sound:'all',n:20000,mist:true,map:false,mapH:EAR,speed:.04,vol:.8});
    for(const[k,v]of Object.entries({pSheet:true,spl:85,vSkin:false,vPods:false,vEcho:false,vCont:true,pTitle:'',pDesc:'',pBg:'black',pShape:'16:9',pScale:2,pMist:true}))if(s[k]==null)s[k]=v;return s};
  let geo=null,G=null,R=null,runId=0,busy=false,sig='',armed=null,mistPts=null,mapPts=null,t0=0,cursor=null,lastT=0,status='';
  const dbRe=lin=>lin>0?10*Math.log10(lin):-Infinity,fmt=v=>isFinite(v)?(v>0?'+':'')+v.toFixed(1)+' dB':'–';
  /* the band weights of what the speaker plays */
  function weights(){const s=S().sound;if(BANDS.includes(+s))return BANDS.map(b=>b===+s?1:0);if(s==='all')return BANDS.map(()=>.2);
    const hz=SND_HZ[s]||1000,w=BANDS.map(b=>Math.exp(-Math.pow(Math.log2(b/hz),2)/1.5)),t=w.reduce((a,b)=>a+b,0);return w.map(x=>x/t)}
  /* the cluster's surfaces in metres, one material per triangle */
  function buildGeometry(){const parts=A.acousticParts(),keys=[...new Set(parts.map(p=>p.skin))],mats=keys.map(k=>material(k,A.SKINS,A.FX)),gi=mats.length;mats.push(material('ground',A.SKINS,A.FX));
    let n=0;for(const p of parts)n+=p.geo.attributes.position.count/3;const T=new Float32Array(n*9),M=new Uint16Array(n),F=new Uint32Array(n),info=parts.map(p=>({unit:p.unit,floor:!!p.floor,area:0}));let o=0,ti=0;
    parts.forEach((p,pi)=>{const pos=p.geo.attributes.position,mi=keys.indexOf(p.skin);for(let i=0;i<pos.count;i++){T[o++]=pos.getX(i)/A.K;T[o++]=pos.getY(i)/A.K;T[o++]=pos.getZ(i)/A.K;
      if(i%3===2){const q=o-9,ux=T[q+3]-T[q],uy=T[q+4]-T[q+1],uz=T[q+5]-T[q+2],vx=T[q+6]-T[q],vy=T[q+7]-T[q+1],vz=T[q+8]-T[q+2];info[pi].area+=Math.hypot(uy*vz-uz*vy,uz*vx-ux*vz,ux*vy-uy*vx)/2;M[ti]=mi;F[ti++]=pi}}p.geo.dispose()});
    return{T,M,F,info,mats,keys,ground:gi}}
  const posSig=()=>JSON.stringify([S().src,S().mics,S().n,S().map,S().mapH]);
  function run(){const s=S();if(!geo||!s.src.length){R=null;status=s.src.length?'':'Place a speaker to start.';refresh();return}
    const id=++runId;busy=true;status='Simulating…';refresh();
    let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;for(let i=0;i<geo.T.length;i+=3){x0=Math.min(x0,geo.T[i]);x1=Math.max(x1,geo.T[i]);y0=Math.min(y0,geo.T[i+1]);y1=Math.max(y1,geo.T[i+1])}
    for(const p of s.src.concat(s.mics)){x0=Math.min(x0,p[0]);x1=Math.max(x1,p[0]);y0=Math.min(y0,p[1]);y1=Math.max(y1,p[1])}
    const cs=1,map=s.map?{x0:x0-4,y0:y0-4,cs,nx:Math.ceil((x1-x0+8)/cs),ny:Math.ceil((y1-y0+8)/cs),h:s.mapH,hh:.75}:null,w=getWorker();
    w.onmessage=e=>{if(e.data.id!==runId)return;busy=false;R={...e.data,map,homes,N:s.n,nsrc:s.src.length,mics:s.mics.map(m=>m.slice())};status='';t0=performance.now();cursor=null;buildVisuals();refresh()};
    const homes=A.cluHomes?A.cluHomes():[];
    w.postMessage({id,faceOf:geo.F,nFaces:geo.info.length,homes,echoK:8,T:geo.T,M:geo.M,mats:geo.mats.map(m=>({a:m.a,t:m.t,s:m.s})),ground:geo.ground,srcs:s.src,mics:s.mics,N:s.n,tmax:TMAX,map,nviz:Math.min(7000,s.n),air:AIR,micR:MIC_R,seed:12345})}
  /* per mic: energy per band and bin, as level relative to the speaker 1 m away in open air (same particle count) */
  function micBands(m){const V=4/3*Math.PI*MIC_R**3,ref=R.N/(4*Math.PI),out=[];for(let b=0;b<NB;b++){let sum=0;const o=(m*NB+b)*NBIN;for(let k=0;k<NBIN;k++)sum+=R.hist[o+k];out.push(sum/V/ref)}return out}   /* several speakers add up */
  function micCurve(m,w){const V=4/3*Math.PI*MIC_R**3,ref=R.N/(4*Math.PI),c=new Float64Array(NBIN);for(let b=0;b<NB;b++){const o=(m*NB+b)*NBIN;for(let k=0;k<NBIN;k++)c[k]+=w[b]*R.hist[o+k]/V/ref}return c}
  /* how long the sound lingers: the backward-integrated decay, time to fall 20 dB after the first arrival, × 3 (≈ T30) */
  function linger(c){const sch=new Float64Array(NBIN);let acc=0;for(let k=NBIN-1;k>=0;k--){acc+=c[k];sch[k]=acc}if(!acc)return null;
    const k0=c.findIndex(v=>v>0);if(k0<0)return null;const top=sch[k0];for(let k=k0;k<NBIN;k++)if(sch[k]<top*.01)return(k-k0)*BIN*3/2;return null}
  /* ---------------------------------------------------------------- shared: the palette scale, levels in dB */
  const PAL=['#19398E','#7A90C4','#D97B42'],LO=-40,HI=0;
  const scaleCol=db=>{const f=Math.max(0,Math.min(1,(db-LO)/(HI-LO))),a=new THREE.Color(PAL[0]),b=new THREE.Color(PAL[1]),c=new THREE.Color(PAL[2]);return f<.5?a.lerp(b,f*2):b.lerp(c,(f-.5)*2)};
  const REF=()=>R.N/(4*Math.PI);
  /* each pod: the mean energy of its homes, as level; with the speaker level, its sound-matrix layer */
  function podLevels(){if(!R||!R.homes)return[];const w=weights(),by={};R.homes.forEach((h,i)=>{const V=4/3*Math.PI*h.r**3;let lin=0;for(let b=0;b<NB;b++)lin+=w[b]*R.homeE[i*NB+b];(by[h.unit]=by[h.unit]||[]).push(lin/V/REF())});
    return Object.entries(by).map(([u,l])=>{const rel=dbRe(l.reduce((a,v)=>a+v,0)/l.length),abs=S().spl+rel;return{unit:+u,rel,abs,layer:typeof layerOf==='function'?layerOf(abs):abs>=80?3:abs>=60?2:abs>=40?1:0}})}
  const LAY=()=>typeof LAYERS!=='undefined'?LAYERS:[{name:'Silence',col:'#43B8FF'},{name:'Filter',col:'#B9E36B'},{name:'Mask',col:'#FF9A4D'},{name:'Embrace',col:'#FF4A32'}];
  /* the level map as one grid of dB (bands weighted by what plays), lightly smoothed; NaN where no sound passed */
  function mapGrid(){if(!R||!R.map||!R.mapE)return null;const M=R.map,w=weights(),V=M.cs*M.cs*2*M.hh,raw=new Float64Array(M.nx*M.ny);
    for(let k=0;k<raw.length;k++){let l=0;for(let b=0;b<NB;b++)l+=w[b]*R.mapE[k*NB+b];raw[k]=l/V/REF()}
    const out=new Float64Array(raw.length);for(let j=0;j<M.ny;j++)for(let i=0;i<M.nx;i++){let s2=0,n=0;for(let dj=-1;dj<=1;dj++)for(let di=-1;di<=1;di++){const ii=i+di,jj=j+dj;if(ii<0||jj<0||ii>=M.nx||jj>=M.ny)continue;s2+=raw[jj*M.nx+ii];n++}
      out[j*M.nx+i]=s2>0?S().spl+dbRe(s2/n):NaN}return{...M,v:out}}
  /* contour lines (marching squares) every 5 dB: segments in metres */
  function contours(Gd,step=5){if(!Gd)return[];const{nx,ny,x0,y0,cs,v}=Gd,segs=[];let mn=Infinity,mx=-Infinity;for(const x of v)if(isFinite(x)){mn=Math.min(mn,x);mx=Math.max(mx,x)}if(!isFinite(mn))return[];
    const val=(i,j)=>v[j*nx+i],P=(i,j)=>[x0+(i+.5)*cs,y0+(j+.5)*cs];   /* squares touching an empty cell are skipped: no false edges */
    for(let L=Math.ceil(mn/step)*step;L<=mx;L+=step)for(let j=0;j<ny-1;j++)for(let i=0;i<nx-1;i++){const c=[val(i,j),val(i+1,j),val(i+1,j+1),val(i,j+1)];if(!c.every(isFinite))continue;const p=[P(i,j),P(i+1,j),P(i+1,j+1),P(i,j+1)],pts=[];
      for(let k=0;k<4;k++){const a=c[k],b=c[(k+1)%4];if((a>=L)!==(b>=L)){const t=(L-a)/(b-a),A0=p[k],B0=p[(k+1)%4];pts.push([A0[0]+(B0[0]-A0[0])*t,A0[1]+(B0[1]-A0[1])*t])}}
      if(pts.length===2)segs.push({L,a:pts[0],b:pts[1]});else if(pts.length===4){segs.push({L,a:pts[0],b:pts[1]},{L,a:pts[2],b:pts[3]})}}
    return segs}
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
    buildOverlays();A.redraw()}
  let skinOv=null,podOv=null,echoOv=null,contOv=null;
  function buildOverlays(){const s=S();skinOv=podOv=echoOv=contOv=null;if(!R)return;const K=A.K;
    /* sound on the skins: each face coloured by the energy arriving on it per m² (dB re the speaker at 1 m) */
    if(geo&&R.faceE){const w=weights(),fc=geo.info.map((f,i)=>{if(f.floor||!f.area)return null;let l=0;for(let b=0;b<NB;b++)l+=w[b]*R.faceE[i*NB+b];return l>0?scaleCol(dbRe(l/f.area/REF())):new THREE.Color(PAL[0])});
      const pos=[],col=[];for(let t=0;t<geo.F.length;t++){const c=fc[geo.F[t]];if(!c)continue;for(let k=0;k<3;k++){pos.push(geo.T[t*9+k*3]*K,geo.T[t*9+k*3+1]*K,geo.T[t*9+k*3+2]*K);col.push(c.r,c.g,c.b)}}
      const gg=new THREE.BufferGeometry();gg.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));gg.setAttribute('color',new THREE.Float32BufferAttribute(col,3));gg.userData.cached=true;
      skinOv=new THREE.Mesh(gg,ovSkinMat)}
    /* pods by sound layer: each pod's shell tinted with its layer's colour */
    if(A.cluShells){const L=LAY(),lv=podLevels(),by=new Map(lv.map(p=>[p.unit,p]));podOv=new THREE.Group();
      for(const sh of A.cluShells()){const p=by.get(sh.unit);if(!p){sh.geo.dispose();continue}const m=new THREE.Mesh(sh.geo,podMat(L[p.layer].col));sh.geo.userData.cached=true;podOv.add(m)}}
    /* echo paths: the strongest routes to each mic, coloured by how many reflections (0 white, 1 orange, 2 light blue, more blue) */
    if(R.echoes){const ord=['#F2F1EC','#D97B42','#7A90C4','#19398E'],pos=[],col=[];
      R.echoes.forEach(list=>list.forEach(x=>{const c=new THREE.Color(ord[Math.min(3,x.n)]);for(let k=0;k+5<x.p.length;k+=3){pos.push(x.p[k]*K,x.p[k+1]*K,x.p[k+2]*K,x.p[k+3]*K,x.p[k+4]*K,x.p[k+5]*K);col.push(c.r,c.g,c.b,c.r,c.g,c.b)}}));
      const gg=new THREE.BufferGeometry();gg.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));gg.setAttribute('color',new THREE.Float32BufferAttribute(col,3));gg.userData.cached=true;echoOv=new THREE.LineSegments(gg,echoMat)}
    /* contours on the level map */
    const Gd=mapGrid();if(Gd){const pos=[];for(const sg of contours(Gd))pos.push(sg.a[0]*K,sg.a[1]*K,Gd.h*K+.002,sg.b[0]*K,sg.b[1]*K,Gd.h*K+.002);
      const gg=new THREE.BufferGeometry();gg.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));gg.userData.cached=true;contOv=new THREE.LineSegments(gg,contMat)}}
  const ovSkinMat=new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide,transparent:true,opacity:.92,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2});ovSkinMat.shared=true;
  const podMats={},podMat=c=>{if(!podMats[c]){podMats[c]=new THREE.MeshBasicMaterial({color:c,transparent:true,opacity:.42,side:THREE.DoubleSide,depthWrite:false});podMats[c].shared=true}return podMats[c]};
  const echoMat=new THREE.LineBasicMaterial({vertexColors:true,transparent:true,opacity:.85,depthTest:false});echoMat.shared=true;
  const contMat=new THREE.LineBasicMaterial({color:0xF2F1EC,transparent:true,opacity:.75});contMat.shared=true;
  /* called at the end of drawCluster: (re)build the surfaces if the cluster changed, run when needed, add the visuals */
  function onDraw(g){const s=S();if(!s.on||st.mode!=='cluster')return;
    const usig=JSON.stringify(st.clu.units.map(u=>[u.pos,u.V.length,u.C.length]))+JSON.stringify(st.clu.units.map(u=>u.C.map(c=>c.F.map(f=>f.skin||'').join(','))));
    if(usig!==sig){sig=usig;geo=buildGeometry();G=core.buildAccel(geo.T);R=null;setTimeout(run,0);
      const T=geo.T;let lo=[1e9,1e9,1e9],hi=[-1e9,-1e9,-1e9];for(let i=0;i<T.length;i+=3)for(let a=0;a<3;a++){lo[a]=Math.min(lo[a],T[i+a]);hi[a]=Math.max(hi[a],T[i+a])}
      if(T.length){cen=lo.map((x,a)=>(x+hi[a])/2);crad=Math.max(4,Math.hypot(hi[0]-lo[0],hi[1]-lo[1],hi[2]-lo[2])/2)}}
    else if(!R&&!busy&&s.src.length)setTimeout(run,0);
    for(const p of s.src){const m=new THREE.Mesh(new THREE.SphereGeometry(.4*A.K,16,12),spkMat);m.position.set(p[0]*A.K,p[1]*A.K,p[2]*A.K);g.add(m)}
    s.mics.forEach((p,i)=>{const m=new THREE.Mesh(new THREE.SphereGeometry(MIC_R*.6*A.K,16,12),micMat);m.position.set(p[0]*A.K,p[1]*A.K,p[2]*A.K);g.add(m)});
    if(R&&s.mist&&mistPts)g.add(mistPts);if(R&&s.map&&mapPts)g.add(mapPts);
    if(R&&s.vSkin&&skinOv)g.add(skinOv);if(R&&s.vPods&&podOv)g.add(podOv);if(R&&s.vEcho&&echoOv)g.add(echoOv);if(R&&s.map&&s.vCont&&contOv)g.add(contOv)}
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
  /* ---------------------------------------------------------------- the sound plan: a picture in the Findings style.
     The level map from above, in the palette's mist grains (or soft fills), contours every 5 dB with their values, each
     pod's footprint (tinted by its sound layer when that is on), the speaker and the mics with their levels, a title and
     description you can edit, a legend and a 10 m scale bar. Backgrounds, shapes and sizes as on the Findings page */
  const BGS={black:'#000',white:'#fff',blue:'#19398E',lightblue:'#7A90C4',orange:'#D97B42'},RAT={screen:null,'16:9':16/9,'4:3':4/3,'1:1':1,'4:5':.8};
  function hull(P){P=P.slice().sort((a,b)=>a[0]-b[0]||a[1]-b[1]);if(P.length<3)return P;const cr=(o,a,b)=>(a[0]-o[0])*(b[1]-o[1])-(a[1]-o[1])*(b[0]-o[0]),lo=[],hi=[];
    for(const p of P){while(lo.length>1&&cr(lo[lo.length-2],lo[lo.length-1],p)<=0)lo.pop();lo.push(p)}for(const p of P.slice().reverse()){while(hi.length>1&&cr(hi[hi.length-2],hi[hi.length-1],p)<=0)hi.pop();hi.push(p)}return lo.slice(0,-1).concat(hi.slice(0,-1))}
  function drawPlan(g,W,H,pr){const s=S(),bg=s.pBg,lt=bg==='white'||bg==='clearlt',clr=bg==='clear'||bg==='clearlt',CB=!!BGS[bg]&&bg!=='black'&&bg!=='white',INK=lt?'#111114':CB?'#FFFFFF':'#F2F1EC',PL=lt?'#fff':BGS[bg]||'#000';
    g.save();g.clearRect(0,0,W,H);if(!clr){g.fillStyle=BGS[bg]||'#000';g.fillRect(0,0,W,H)}const u=Math.min(W,H)/400,fs=Math.max(10*pr,11*u),em=Math.round(fs*.9),font=(w,z)=>`${w} ${z}px "Space Grotesk",sans-serif`;
    /* title block */
    const title=(s.pTitle||'').trim()||'Sound in the cluster',sname=(soundOptionsList().find(x=>x[0]===String(s.sound))||[0,''])[1];
    const desc=((s.pDesc||'').trim()||`${sname} · speaker ${s.spl} dB at 1 m${R&&R.map?` · level ${R.map.h} m above the ground`:''}`).split('\n');
    g.fillStyle=lt?'#000':'#fff';g.font=font(700,fs*1.15);g.textBaseline='alphabetic';g.fillText(title,em+fs*.6,em+fs*1.5);g.font=font(400,fs*.72);g.fillStyle=lt?'#55545a':'#c9c8c2';desc.forEach((l,i)=>g.fillText(l,em+fs*.6,em+fs*2.5+i*fs*.95));
    g.strokeStyle=INK;g.lineWidth=Math.max(1,pr);g.strokeRect(em,em,W-2*em,H-2*em);
    const top=em+fs*(3.2+desc.length*.95),fr={x:em+fs*1.2,y:top,w:W-2*em-fs*2.4,h:H-em-top-fs*2.8};
    /* what to fit: the map, or the pods and markers */
    const Gd=mapGrid(),fps=(A.cluFootprints?A.cluFootprints():[]).map(hull);let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;const add=p=>{x0=Math.min(x0,p[0]);y0=Math.min(y0,p[1]);x1=Math.max(x1,p[0]);y1=Math.max(y1,p[1])};
    fps.forEach(h=>h.forEach(add));s.src.forEach(add);s.mics.forEach(add);if(Gd){add([Gd.x0,Gd.y0]);add([Gd.x0+Gd.nx*Gd.cs,Gd.y0+Gd.ny*Gd.cs])}if(x0>x1){g.restore();return}
    const sc=Math.min(fr.w/(x1-x0),fr.h/(y1-y0)),ox=fr.x+(fr.w-(x1-x0)*sc)/2,oy=fr.y+(fr.h-(y1-y0)*sc)/2,X=x=>ox+(x-x0)*sc,Y=y=>oy+(y1-y)*sc;
    /* the level: mist grains (more and brighter where louder) or soft cells */
    if(Gd){const L0=s.spl+LO,L1=s.spl+HI;let rs=7;const rnd=()=>{rs=(rs*16807)%2147483647;return rs/2147483647},ds=Math.max(1,Math.round(pr*.9));
      g.globalCompositeOperation=lt||CB?'source-over':'lighter';
      for(let j=0;j<Gd.ny;j++)for(let i=0;i<Gd.nx;i++){const v=Gd.v[j*Gd.nx+i];if(!isFinite(v))continue;const f=Math.max(0,Math.min(1,(v-L0)/(L1-L0))),c=scaleCol(v-s.spl),cs2=Gd.cs*sc,cx=X(Gd.x0+i*Gd.cs),cy=Y(Gd.y0+(j+1)*Gd.cs);
        g.fillStyle=`rgb(${c.r*255|0},${c.g*255|0},${c.b*255|0})`;
        if(s.pMist){const n=Math.round((6+f*40)*cs2*cs2/(60*u*u));g.globalAlpha=.25+.55*f;for(let k=0;k<n;k++)g.fillRect(cx+rnd()*cs2,cy+rnd()*cs2,ds,ds)}
        else{g.globalAlpha=.25+.5*f;g.fillRect(cx,cy,cs2+.5,cs2+.5)}}
      g.globalCompositeOperation='source-over';g.globalAlpha=1;
      /* contours with a value on each level, once */
      if(s.vCont){const segs=contours(Gd),done=new Set();g.strokeStyle=INK;g.globalAlpha=.65;g.lineWidth=Math.max(.8,pr*.9);g.beginPath();for(const sg of segs){g.moveTo(X(sg.a[0]),Y(sg.a[1]));g.lineTo(X(sg.b[0]),Y(sg.b[1]))}g.stroke();
        g.font=font(600,fs*.6);g.textAlign='center';const cxm=fr.x+fr.w/2,cym=fr.y+fr.h/2,pick=new Map();for(const sg of segs){const mx=(X(sg.a[0])+X(sg.b[0]))/2,my=(Y(sg.a[1])+Y(sg.b[1]))/2,d=Math.hypot(mx-cxm,my-cym),q=pick.get(sg.L);if(!q||d<q.d)pick.set(sg.L,{d,sg})}
        const placed=[];for(const{sg}of pick.values()){const mx=(X(sg.a[0])+X(sg.b[0]))/2,my=(Y(sg.a[1])+Y(sg.b[1]))/2;if(placed.some(q=>Math.abs(q[0]-mx)<fs*2.6&&Math.abs(q[1]-my)<fs*.9))continue;placed.push([mx,my]);   /* no labels on top of each other */
          const t=sg.L+' dB',tw=g.measureText(t).width;g.globalAlpha=.85;g.fillStyle=PL;g.fillRect(mx-tw/2-3*pr,my-fs*.45,tw+6*pr,fs*.75);g.fillStyle=INK;g.globalAlpha=.9;g.fillText(t,mx,my+fs*.18)}g.textAlign='left'}}
    /* pod footprints, tinted by layer */
    const Lc=LAY(),lv=s.vPods?new Map(podLevels().map(p=>[p.unit,p])):null;
    fps.forEach((h,ui)=>{if(h.length<3)return;g.beginPath();h.forEach((p,k)=>k?g.lineTo(X(p[0]),Y(p[1])):g.moveTo(X(p[0]),Y(p[1])));g.closePath();const p=lv&&lv.get(ui);
      if(p){g.fillStyle=Lc[p.layer].col;g.globalAlpha=.28;g.fill()}g.globalAlpha=.55;g.strokeStyle=INK;g.lineWidth=Math.max(.8,pr*.8);g.stroke();g.globalAlpha=1});
    /* the speaker and the mics */
    const w=weights();s.src.forEach(p=>{g.fillStyle='#D97B42';g.beginPath();g.arc(X(p[0]),Y(p[1]),fs*.45,0,7);g.fill();g.strokeStyle='#D97B42';g.globalAlpha=.6;for(const r of[1,1.7]){g.beginPath();g.arc(X(p[0]),Y(p[1]),fs*.45*r*1.6,0,7);g.stroke()}g.globalAlpha=1});
    s.mics.forEach((p,i)=>{g.fillStyle='#7A90C4';g.beginPath();g.arc(X(p[0]),Y(p[1]),fs*.38,0,7);g.fill();if(R&&i<R.mics.length){const lb=micBands(i),v=s.spl+dbRe(lb.reduce((a,x,b)=>a+x*w[b],0));
      const t=`Mic ${i+1} · ${isFinite(v)?v.toFixed(0):'–'} dB`;g.font=font(600,fs*.68);const tw=g.measureText(t).width;g.globalAlpha=.85;g.fillStyle=PL;g.fillRect(X(p[0])+fs*.6,Y(p[1])-fs*.6,tw+fs*.6,fs*.95);g.globalAlpha=1;g.fillStyle=INK;g.fillText(t,X(p[0])+fs*.9,Y(p[1])+fs*.12)}});
    /* legend: the level scale (and the layers), top right; 10 m scale bar, bottom left */
    const lw=fs*9,lx=W-em-fs*.8-lw,ly=em+fs*1.2;for(let k=0;k<60;k++){const c=scaleCol(LO+(HI-LO)*k/59);g.fillStyle=`rgb(${c.r*255|0},${c.g*255|0},${c.b*255|0})`;g.fillRect(lx+lw*k/60,ly,lw/60+1,fs*.45)}
    g.fillStyle=INK;g.font=font(400,fs*.6);g.fillText(`${s.spl+LO} dB`,lx,ly+fs*1.15);g.textAlign='right';g.fillText(`${s.spl+HI} dB`,lx+lw,ly+fs*1.15);g.textAlign='left';
    if(lv){let yy=ly+fs*2;Lc.forEach(l=>{g.fillStyle=l.col;g.fillRect(lx,yy-fs*.4,fs*.5,fs*.5);g.fillStyle=INK;g.fillText(l.name+(l.range?' · '+l.range:''),lx+fs*.8,yy);yy+=fs*.9})}
    const bar=10*sc,bx=em+fs*.6,by=H-em-fs*.9;g.strokeStyle=INK;g.lineWidth=Math.max(1,pr);g.beginPath();g.moveTo(bx,by);g.lineTo(bx+bar,by);g.moveTo(bx,by-fs*.25);g.lineTo(bx,by+fs*.25);g.moveTo(bx+bar,by-fs*.25);g.lineTo(bx+bar,by+fs*.25);g.stroke();
    g.fillStyle=INK;g.font=font(400,fs*.6);g.fillText('10 m',bx+bar+fs*.4,by+fs*.2);
    /* the reference: where the method and the numbers come from (details on the method sheet) */
    g.textAlign='right';g.globalAlpha=.7;g.font=font(400,fs*.55);g.fillText(`Sound-particle simulation (${R?R.N.toLocaleString():''} particles, ${BANDS.join('/')} Hz) · skin absorption from the Phase 1 surface tests #20–#82 · see the method sheet · ${new Date().toISOString().slice(0,10)}`,W-em-fs*.6,H-em-fs*.6);g.restore()}
  /* ---------------------------------------------------------------- the method sheet: why the numbers hold, one page */
  function drawSheet(g,W,H,pr){const s=S(),lt=true,INK='#111114',MU='#55545a',u=W/800,fs=11*u,font=(w,z)=>`${w} ${z}px "Space Grotesk",sans-serif`;let y=0;const x0=48*u,x1=W-48*u,cw=x1-x0;
    g.fillStyle='#fff';g.fillRect(0,0,W,H);g.strokeStyle=INK;g.lineWidth=Math.max(1,pr);g.strokeRect(24*u,24*u,W-48*u,H-48*u);
    const wrap=(t,w,f)=>{g.font=f;const out=[];let line='';for(const wd of String(t).split(' ')){const tr=line?line+' '+wd:wd;if(line&&g.measureText(tr).width>w){out.push(line);line=wd}else line=tr}if(line)out.push(line);return out};
    const para=(t,sz=fs,w=400,col=INK,ind=0)=>{const ls=wrap(t,cw-ind,font(w,sz));g.fillStyle=col;g.font=font(w,sz);ls.forEach(l=>{y+=sz*1.35;g.fillText(l,x0+ind,y)})};
    const head=t=>{y+=fs*1.6;g.fillStyle=INK;g.font=font(700,fs*1.05);g.fillText(t.toUpperCase(),x0,y);y+=fs*.5;g.globalAlpha=.3;g.fillRect(x0,y,cw,Math.max(1,pr*.7));g.globalAlpha=1};
    const eq=(e,why)=>{y+=fs*1.5;g.fillStyle=INK;g.font=font(600,fs*1.05);g.fillText(e,x0+12*u,y);para(why,fs*.88,400,MU,12*u)};
    y=56*u;g.fillStyle=INK;g.font=font(700,fs*1.9);g.fillText('Method sheet · Sound in the cluster',x0,y);
    const sname=(soundOptionsList().find(x=>x[0]===String(s.sound))||[0,''])[1];
    para(`${new Date().toLocaleString()} · ${st.clu.units.length} pods · plays: ${sname} · speaker ${s.spl} dB at 1 m · ${s.src.length} speaker${s.src.length===1?'':'s'}, ${s.mics.length} mic${s.mics.length===1?'':'s'} · ${R?R.N.toLocaleString():s.n.toLocaleString()} particles per speaker · 1 s of sound`,fs*.9,400,MU);
    head('1 · How the sound is modelled');
    para('Sound-particle (ray) tracing: each speaker sends N particles evenly in every direction at c = 343 m/s, each carrying sound energy in the five tones tested in the experiment (500, 1000, 2000, 3000, 4000 Hz). Particles reflect, pass through or are absorbed at every surface they meet; mics add up the energy that crosses them, by arrival time.',fs*.92);
    eq('L(r) = L₁ − 20·log₁₀(r)','Spreading in open air (inverse-square law). Checked: the simulation gives −5.9, −13.8, −19.7, −26.2 dB at 2, 5, 10, 20 m against −6.0, −14.0, −20.0, −26.0 dB (within 0.35 dB).');
    eq('E ← E · e^(−k_f · d),   k_f = A_f · ln10 / 10 000','Air absorption over distance d (m), A_f = 2.8, 5.0, 9.0, 15.6, 29 dB/km for 500–4000 Hz (ISO 9613-1, 20 °C, 50 % relative humidity).');
    eq('E ← E·(1 − α_f);  passes through with τ_f, reflects with 1 − α_f − τ_f','At each surface: α = absorbed, τ = transmitted. A share s of the reflections is scattered (cosine-weighted) instead of mirror-like: more for folded and curved skins.');
    eq('α_f = α₀ + (1 − α₀) · (1 − 10^(−ΔL_f / 20))','A skin\'s absorption from the experiment: ΔL_f is its measured reduction against the bare corridor at the far receiver (low = 500–1000 Hz, mid = 2000 Hz, high = 3000–4000 Hz). In the 41.5 cm test corridor the sound meets the façades about twice, so the dB are shared over two reflections (÷20 instead of ÷10). α₀ is the material\'s base value (plastic 0.05, fiberglass cloth 0.15, glass 0.03, planted 0.40).');
    eq('L_mic = 10·log₁₀( Σ E·ℓ / V  ÷  N / 4π )   [dB re 1 m]','Each mic is a 0.6 m sphere of volume V; ℓ is the length of every particle path inside it. Divided by the same estimate for open air at 1 m, the level is relative to the speaker heard 1 m away; the same particle count makes the two comparable.');
    eq('T ≈ 3 · t(−20 dB)  (Schroeder backward integration)','How long the sound lingers: the energy still to come, integrated backwards in time; the time it takes to fall 20 dB after the first arrival, ×3 (a T30-style reverberation estimate).');
    eq('L = L_speaker + L_rel;  Silence < 40 ≤ Filter < 60 ≤ Mask < 80 ≤ Embrace','The sound layers: the same thresholds as the project\'s sound matrix. L_speaker is set in the panel (dB at 1 m).');
    head('2 · The surfaces in this cluster');
    y+=fs*.6;const cols=[0,.27,.5,.68,.8,.9],th=['Skin','Test data (low/mid/high dB · runs)','Absorption α (500–4000 Hz)','Passes τ','Scatter s','Source'];
    g.font=font(700,fs*.8);g.fillStyle=MU;y+=fs*1.2;th.forEach((t,i)=>g.fillText(t,x0+cw*cols[i],y));
    const rows=(geo?geo.keys.map((k,i)=>[k,geo.mats[i]]):[]).concat([['ground',material('ground',A.SKINS,A.FX)]]);
    for(const[k,m]of rows){const sk=A.SKINS[k],fx=sk&&sk.fx&&A.FX[sk.fx];y+=fs*1.45;g.font=font(400,fs*.85);g.fillStyle=INK;
      const cells=[m.label,fx?`${fx.low.toFixed(2)} / ${fx.mid.toFixed(2)} / ${fx.high.toFixed(2)} · ${fx.runs} run${fx.runs>1?'s':''}`:'—',m.a.map(x=>x.toFixed(2)).join(' '),m.t[0].toFixed(2),m.s.toFixed(2),fx?'surface tests':'assumed'];
      cells.forEach((t,i)=>{g.fillStyle=i===5&&!fx?'#A85524':INK;g.fillText(t,x0+cw*cols[i],y)})}
    para('Faces without a skin are open steel frames: sound passes through them. Floor slabs reflect (α 0.02–0.04, assumed).',fs*.85,400,MU);
    para('Test data: Phase 1 surface tests, far receiver vs the bare corridor, clean runs only (tests #20–#82), as stored with the skins in the Voronoi builder. Concave plastic, glass and planted skins had no clean runs or were not tested: their values are assumed and marked.',fs*.85,400,MU);
    head('3 · Checks and limits');
    para('• Checked against the inverse-square law in open air (above): within 0.35 dB from 1 to 20 m.',fs*.88);
    para('• Particle tracing handles reflections, absorption, transmission, echoes and decay. It does not bend sound around corners (diffraction): behind solid pods, low tones (500 Hz) will read quieter than in reality.',fs*.88);
    para('• The surface tests were run in a 1:17 model; their reductions are applied to the same tone names at full scale. This is an approximation: in the model those tones stand for much lower sounds (500–4000 Hz model ≈ 29–232 Hz real).',fs*.88);
    para('• Levels have a random spread from the finite number of particles, shrinking with √N: "Fine" (60 000 per speaker) is about 3.5× steadier than "Quick" (5 000). Absolute levels depend on the speaker level you set.',fs*.88);
    g.font=font(400,fs*.75);g.fillStyle=MU;g.fillText('Sound Syntax · Voronoi builder · Cluster > Sound · cluster-sound.js',x0,H-36*u)}
  function saveSheet(){const W=1600,H=Math.round(W*1.414),cv=document.createElement('canvas');cv.width=W;cv.height=H;drawSheet(cv.getContext('2d'),W,H,2);
    cv.toBlob(bl=>{const a=document.createElement('a');a.href=URL.createObjectURL(bl);a.download=`sound-method-sheet-${new Date().toISOString().slice(0,10)}.png`;document.body.appendChild(a);a.click();a.remove()},'image/png')}
  const soundOptionsList=()=>{const city=(window.CITYSOUNDS?CITYSOUNDS.list():[]).filter(x=>SND_HZ[x.id]);return[['all','All tested tones'],...BANDS.map(b=>[String(b),b+' Hz tone']),...city.map(x=>[x.id,x.name])]};
  const plan=(()=>{let box=null;const chipsRow=(lab,key,opts)=>`<span class="sp-g"><small>${lab}</small>${opts.map(([k,l])=>`<button data-sp="${key}|${k}" aria-pressed="${String(S()[key])===String(k)}">${l}</button>`).join('')}</span>`;
    function bar(){const s=S();return`<div class="sp-bar"><button id="sp-close">← Back to the cluster</button>
      ${chipsRow('Background','pBg',[['black','Black'],['white','White'],['clear','Transparent · dark'],['clearlt','Transparent · light'],['blue','Blue'],['lightblue','Light blue'],['orange','Orange']])}
      ${chipsRow('Shape','pShape',[['screen','Screen'],['16:9','16:9'],['4:3','4:3'],['1:1','1:1'],['4:5','4:5']])}
      ${chipsRow('Size','pScale',[[1,'1×'],[2,'2×'],[4,'4×']])}
      ${chipsRow('Level as','pMist',[[true,'Mist'],[false,'Fill']])}
      <span class="sp-g"><input id="sp-title" placeholder="Title: Sound in the cluster" value="${esc(s.pTitle||'')}"><textarea id="sp-desc" rows="1" placeholder="Description (Enter for a new line)">${esc(s.pDesc||'')}</textarea></span>
      <label class="sp-g"><input type="checkbox" id="sp-sheet" ${s.pSheet?'checked':''} style="width:auto"> with the method sheet</label><button id="sp-png" class="pri">Save picture (PNG)</button><button id="sp-ms">Method sheet only</button></div><div class="sp-cv"><canvas></canvas></div>${s.map?'':'<p class="sp-note">Tip: turn on Level map in the Sound panel for the coloured levels and contours.</p>'}`}
    function box_(){if(box)return box;box=document.createElement('div');box.id='snd-plan-view';box.hidden=true;(document.getElementById('stage')||document.body).appendChild(box);
      const css=document.createElement('style');css.textContent=`#snd-plan-view{position:absolute;inset:64px calc(var(--panelw) + 14px) 16px 20px;z-index:4;background:#000;display:flex;flex-direction:column}#snd-plan-view[hidden]{display:none}
#snd-plan-view .sp-bar{display:flex;flex-wrap:wrap;gap:6px 14px;align-items:center;padding:6px 0 8px;font-size:12px}#snd-plan-view .sp-g{display:inline-flex;gap:2px;align-items:center}#snd-plan-view .sp-g small{color:#77767A;font-size:10.5px;letter-spacing:.1em;text-transform:uppercase;margin-right:4px}
#snd-plan-view input,#snd-plan-view textarea{background:#000;color:#fff;border:1px solid #3a3a3f;padding:4px 6px;font:inherit;font-size:12px;width:200px;resize:vertical}#snd-plan-view .pri{background:#F2F1EC;color:#000;font-weight:700}
#snd-plan-view .sp-cv{flex:1;min-height:0;position:relative}#snd-plan-view canvas{position:absolute}#snd-plan-view .sp-note{color:#8d8c92;font-size:12px;margin:6px 0 0}`;document.head.appendChild(css);return box}
    function fit(){const cvw=box.querySelector('.sp-cv'),cv=box.querySelector('canvas');if(!cvw)return null;const W0=cvw.clientWidth,H0=cvw.clientHeight,r=RAT[S().pShape];let w=W0,h=H0;if(r){w=Math.min(W0,H0*r);h=w/r}
      Object.assign(cv.style,{left:(W0-w)/2+'px',top:(H0-h)/2+'px',width:w+'px',height:h+'px'});return{cv,w,h}}
    function redraw(){if(!box||box.hidden)return;const f=fit();if(!f)return;const p=Math.min(2,window.devicePixelRatio||1);f.cv.width=Math.round(f.w*p);f.cv.height=Math.round(f.h*p);drawPlan(f.cv.getContext('2d'),f.cv.width,f.cv.height,p)}
    function render(){const b=box_();b.innerHTML=bar();const s=S();
      b.querySelector('#sp-close').onclick=()=>{b.hidden=true};
      b.querySelectorAll('[data-sp]').forEach(x=>x.onclick=()=>{const[k,v]=x.dataset.sp.split('|');s[k]=k==='pScale'?+v:k==='pMist'?v==='true':v;A.save();render()});
      b.querySelector('#sp-sheet').onchange=e=>{s.pSheet=e.target.checked;A.save()};b.querySelector('#sp-ms').onclick=saveSheet;
      b.querySelector('#sp-title').oninput=e=>{s.pTitle=e.target.value;A.save();redraw()};b.querySelector('#sp-desc').oninput=e=>{s.pDesc=e.target.value;A.save();redraw()};
      b.querySelector('#sp-png').onclick=()=>{const f=fit(),k=s.pScale,cv=document.createElement('canvas');cv.width=Math.round(f.w*k);cv.height=Math.round(f.h*k);drawPlan(cv.getContext('2d'),cv.width,cv.height,k);
        if(s.pSheet)setTimeout(saveSheet,400);
        cv.toBlob(bl=>{const a=document.createElement('a');a.href=URL.createObjectURL(bl);a.download=`sound-plan-${((s.pTitle||'cluster').trim()||'cluster').replace(/[^\p{L}\p{N}-]+/gu,'-')}-${s.pBg}-${k}x.png`;document.body.appendChild(a);a.click();a.remove()},'image/png')};
      requestAnimationFrame(redraw)}
    addEventListener('resize',()=>redraw());
    return{open(){box_().hidden=false;render()},redraw,close(){if(box)box.hidden=true},draw:drawPlan}})();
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
    <div class="vb-row"><span>Speaker level</span><input type="range" id="snd-spl" min="40" max="110" step="1" value="${s.spl}"><b id="snd-spl-v">${s.spl} dB</b></div>
    <p class="vb-hint">dB at 1 m from the speaker; sets the real levels for the sound layers (a train ~85, talking ~65, birds ~50).</p>
    <div class="snd-show"><small>Show</small>
     <label class="vb-chk"><input type="checkbox" id="snd-vskin" ${s.vSkin?'checked':''}> Sound on the skins</label>
     <label class="vb-chk"><input type="checkbox" id="snd-vpods" ${s.vPods?'checked':''}> Pods by sound layer</label>
     <label class="vb-chk"><input type="checkbox" id="snd-vecho" ${s.vEcho?'checked':''}> Echo paths to the mics</label>
     ${s.map?`<label class="vb-chk"><input type="checkbox" id="snd-vcont" ${s.vCont?'checked':''}> Contours every 5 dB</label>`:''}</div>
    ${R&&s.vPods?(()=>{const L=LAY(),c=[0,0,0,0];podLevels().forEach(p=>c[p.layer]++);return`<div class="snd-lay">${L.map((l,i)=>`<span style="--c:${l.col}"><i></i>${l.name} ${c[i]}</span>`).join('')}</div>`})():''}
    ${s.vEcho?'<p class="vb-hint">Echo paths: white direct, orange one reflection, light blue two, blue more.</p>':''}
    ${s.vSkin?'<p class="vb-hint">Skins: blue gets little sound, orange gets the most (dB per m², relative to the speaker at 1 m).</p>':''}
    <div class="vb-seg"><button id="snd-plan" ${R?'':'disabled'}>Open the sound plan</button><button id="snd-sheet" ${R?'':'disabled'}>Method sheet</button></div>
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
    $('snd-sound').onchange=()=>{s.sound=$('snd-sound').value;A.save();if(R)buildVisuals();refresh();plan.redraw()};
    document.querySelectorAll('[data-sn]').forEach(b=>b.onclick=()=>{s.n=+b.dataset.sn;re()});
    $('snd-mist').onchange=()=>{s.mist=$('snd-mist').checked;A.save();A.redraw()};
    $('snd-speed').oninput=()=>{s.speed=+$('snd-speed').value;A.save()};
    $('snd-map').onchange=()=>{s.map=$('snd-map').checked;re()};
    $('snd-spl').oninput=()=>{s.spl=+$('snd-spl').value;$('snd-spl-v').textContent=s.spl+' dB'};$('snd-spl').onchange=()=>{A.save();buildVisuals();refresh();plan.redraw()};
    for(const[id,k]of[['snd-vskin','vSkin'],['snd-vpods','vPods'],['snd-vecho','vEcho'],['snd-vcont','vCont']]){const el=$(id);if(el)el.onchange=()=>{s[k]=el.checked;A.save();A.redraw();refresh();plan.redraw()}}
    $('snd-plan').onclick=()=>plan.open();$('snd-sheet').onclick=saveSheet;
    if($('snd-mh')){$('snd-mh').oninput=()=>{$('snd-mh-v').textContent=$('snd-mh').value+' m'};$('snd-mh').onchange=()=>{s.mapH=+$('snd-mh').value;re()}}
    document.querySelectorAll('[data-sx]').forEach(b=>b.onclick=()=>{s.src.splice(+b.dataset.sx,1);re()});
    document.querySelectorAll('[data-mx]').forEach(b=>b.onclick=()=>{s.mics.splice(+b.dataset.mx,1);stopHear();re()});
    document.querySelectorAll('[data-hear]').forEach(b=>b.onclick=()=>{const i=+b.dataset.hear;if(playing&&playing.m===i){stopHear();refresh()}else hear(i)})}
  /* the sound settings and method, kept with a saved cluster */
  const record=()=>{const s=S();return s.on?{sound:s.sound,spl:s.spl,particles:s.n,speakers:s.src,mics:s.mics,mapHeight:s.map?s.mapH:null,method:'sound-particle tracing, 5 tones 500–4000 Hz, air absorption ISO 9613-1',skinData:'Phase 1 surface tests #20–#82, far receiver vs bare, clean runs',saved:new Date().toISOString()}:null};
  return{record,sheet:saveSheet,onDraw,tick,down,panel,wire:()=>{wire();drawCurves()},stop:()=>{stopHear();plan.close()},isArmed:()=>!!armed,
    pods:()=>R?podLevels():null,echoes:()=>R&&R.echoes?R.echoes.map(l=>l.map(x=>({n:x.n,c:x.c}))):null,
    /* read-only results, for scripted checks */
    results:()=>R?{mics:R.mics.map((p,i)=>({p,bands:micBands(i).map(dbRe),linger:linger(micCurve(i,weights()))})),viz:R.vizOff.length-1}:null}}
return{attach,material,SIMCORE,simulate}})();
