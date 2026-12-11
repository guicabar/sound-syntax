"use strict";
/* Cover: a pod made of particles that morphs through our four layer shapes, with dust drifting off it like smoke.
   Visual direction inspired by DAO's Gather (be-of-dao.com). Uses podShape/sample/LAYERS from the main page. */
(()=>{
const css=`
#cover{position:fixed;inset:0;z-index:40;background:#000;color:#F2F1EC;font-family:'Space Grotesk',system-ui,sans-serif;overflow:hidden}
#cover[hidden]{display:none}
#cover canvas{position:absolute;inset:0;width:100%;height:100%;display:block}
#cover .cv-ruler{position:absolute;left:11%;right:11%;height:6px;background:repeating-linear-gradient(90deg,#55555a 0 1px,transparent 1px 12px);opacity:.7}
#cover .cv-ruler.t{top:max(68px,env(safe-area-inset-top,0px) + 54px)}#cover .cv-ruler.b{bottom:max(64px,env(safe-area-inset-bottom,0px) + 50px)}
#cover .cv-x{position:absolute;width:18px;height:18px}
#cover .cv-x::before,#cover .cv-x::after{content:"";position:absolute;background:#9a999d}#cover .cv-x::before{left:8px;top:0;width:1px;height:18px}#cover .cv-x::after{top:8px;left:0;height:1px;width:18px}
#cover .cv-x.tl{left:calc(11% - 9px);top:calc(max(68px,env(safe-area-inset-top,0px) + 54px) - 6px)}#cover .cv-x.tr{right:calc(11% - 9px);top:calc(max(68px,env(safe-area-inset-top,0px) + 54px) - 6px)}
#cover .cv-x.bl{left:calc(11% - 9px);bottom:calc(max(64px,env(safe-area-inset-bottom,0px) + 50px) - 6px)}#cover .cv-x.br{right:calc(11% - 9px);bottom:calc(max(64px,env(safe-area-inset-bottom,0px) + 50px) - 6px)}
#cover .cv-s{position:absolute;font-size:11px;letter-spacing:.3em;text-transform:uppercase;color:#8d8c92;line-height:1.7}
#cover .cv-tl{left:max(24px,env(safe-area-inset-left,0px));top:max(22px,env(safe-area-inset-top,0px) + 14px)}
#cover .cv-tr{right:max(24px,env(safe-area-inset-right,0px));top:max(22px,env(safe-area-inset-top,0px) + 14px);text-align:right}
#cover .cv-bl{left:max(24px,env(safe-area-inset-left,0px));bottom:max(20px,env(safe-area-inset-bottom,0px) + 12px)}
#cover .cv-br{right:max(24px,env(safe-area-inset-right,0px));bottom:max(20px,env(safe-area-inset-bottom,0px) + 12px);text-align:right}
#cover .cv-read b{color:var(--c,#fff);font-weight:700}
#cover .cv-main{position:absolute;left:0;right:0;bottom:max(92px,env(safe-area-inset-bottom,0px) + 78px);display:flex;flex-direction:column;align-items:center;gap:16px;padding:0 max(24px,env(safe-area-inset-left,0px));text-align:center;pointer-events:none}
#cover h1{margin:0;font:700 clamp(20px,3.1vw,42px)/1.1 Syncopate,'Space Grotesk',sans-serif;letter-spacing:.42em;padding-left:.42em;text-transform:uppercase;text-shadow:0 0 24px rgba(0,0,0,.85)}
#cover p{margin:0;max-width:600px;font-size:clamp(13px,1.15vw,15.5px);line-height:1.65;color:#bdbcc0;text-shadow:0 0 14px #000,0 0 6px #000}
#cover .cv-btns{display:flex;gap:16px;flex-wrap:wrap;justify-content:center;margin-top:8px;pointer-events:auto}
#cover .cv-btn{font:inherit;color:#F2F1EC;background:rgba(0,0,0,.35);border:1px solid #F2F1EC;padding:14px 26px 13px;min-width:min(250px,86vw);text-align:left;cursor:pointer;backdrop-filter:blur(2px);transition:background .18s,color .18s}
#cover .cv-btn b{display:block;font:700 13px Syncopate,'Space Grotesk',sans-serif;letter-spacing:.28em;text-transform:uppercase}
#cover .cv-btn span{display:block;margin-top:6px;font-size:12.5px;letter-spacing:.06em;color:#a9a8ad;transition:color .18s}
#cover .cv-btn:hover,#cover .cv-btn:focus-visible{background:#F2F1EC;color:#000;outline:none}#cover .cv-btn:hover span,#cover .cv-btn:focus-visible span{color:#333}
@media (max-width:700px){#cover .cv-bl{display:none}#cover .cv-btn{min-width:80vw}#cover .cv-main{bottom:calc(40px + env(safe-area-inset-bottom,0px));gap:12px}#cover h1{letter-spacing:.3em;padding-left:.3em}}
@media (max-width:600px){#cover .cv-tr{display:none}}
@media (max-width:700px),(hover:none){#cover .cv-br{display:none}}
@media (max-height:500px){#cover p{display:none}#cover .cv-main{bottom:calc(24px + env(safe-area-inset-bottom,0px));gap:10px}#cover .cv-btn{padding:10px 22px 9px}#cover .cv-ruler,#cover .cv-x,#cover .cv-bl,#cover .cv-br{display:none}}
`;
const style=document.createElement('style');style.textContent=css;document.head.appendChild(style);
const root=document.createElement('div');root.id='cover';root.hidden=true;
root.innerHTML=`<canvas id="cover-gl" aria-hidden="true"></canvas>
<div class="cv-ruler t"></div><div class="cv-ruler b"></div><i class="cv-x tl"></i><i class="cv-x tr"></i><i class="cv-x bl"></i><i class="cv-x br"></i>
<div class="cv-s cv-tl">MAA01 · IAAC Barcelona<br>Introductory Studio G1</div><div class="cv-s cv-tr">Term 1 · 2026<br>Metabolic Intelligences</div>
<div class="cv-main"><h1>Sound Syntax</h1>
<p>A proposal for the Master in Advanced Architecture (MAA) at IAAC, Introductory Studio G1, Metabolic Intelligences. Housing pods that take their shape from sound and are wrapped in recycled textile.</p>
<div class="cv-btns"><button class="cv-btn" id="cv-proto"><b>Experiment</b><span>How we test sound through the box</span></button></div></div>
<div class="cv-s cv-bl cv-read" id="cv-read"></div>
<div class="cv-s cv-br">Move the cursor to disturb the smoke<br>Visual direction inspired by DAO’s Gather</div>`;
document.body.appendChild(root);

const ANCHORS=[87,70,50,35]; /* Embrace, Mask, Filter, Silence: the db at which each layer's pod shape is exact */
let renderer=null,scene,camera,mat,pts,raf=0,open=false,t0=0,lastRead=0;
const mouse={x:9,y:9,tx:9,ty:9};
const VERT=`attribute vec3 pa;attribute vec3 pb;attribute vec3 pc;attribute vec3 pd;attribute vec2 rs;attribute float dust;
uniform float uM;uniform float uT;uniform vec2 uMouse;uniform float uPx;uniform float uOff;uniform float uMove;varying float vA;
float ease(float x){return x*x*(3.0-2.0*x);}
vec3 rotY(vec3 p,float a){float c=cos(a),s=sin(a);return vec3(c*p.x+s*p.z,p.y,-s*p.x+c*p.z);}
void main(){
 vec3 p;
 if(uM<1.0)p=mix(pa,pb,ease(uM));else if(uM<2.0)p=mix(pb,pc,ease(uM-1.0));else p=mix(pc,pd,ease(uM-2.0));
 p=rotY(p,uT*0.16*uMove+0.5);
 float a=0.55;
 if(dust>0.5){
   float l=fract(uT*uMove*(0.03+0.05*rs.y)+rs.x);
   vec3 w=vec3(1.0+rs.y*1.7,0.30*(rs.x-0.5)+0.22*l,(rs.y-0.5)*0.9);
   p+=w*l*l*2.7+vec3(0.0,sin(l*7.0+rs.x*30.0)*0.12*l,cos(l*5.0+rs.y*20.0)*0.12*l);
   a=(1.0-l)*smoothstep(0.0,0.07,l)*0.55;
 }else{p+=0.011*uMove*vec3(sin(uT*1.3+rs.x*40.0),cos(uT*1.1+rs.y*35.0),sin(uT*0.9+rs.x*20.0));}
 p.y+=uOff;
 vec2 d=p.xy-uMouse;float m=exp(-dot(d,d)*6.5);vec2 dir=d/(length(d)+0.001);
 p.xy+=dir*m*(0.5+0.7*rs.y);p.z+=(rs.x-0.5)*m*0.9;a*=1.0-0.3*m;
 vec4 mv=modelViewMatrix*vec4(p,1.0);gl_Position=projectionMatrix*mv;
 gl_PointSize=uPx*(dust>0.5?1.0:1.25)*(0.65+0.7*rs.y)*7.0/(-mv.z);vA=a;}`;
const FRAG=`varying float vA;void main(){vec2 c=gl_PointCoord-0.5;float d=length(c);if(d>0.5)discard;gl_FragColor=vec4(vec3(1.0,0.975,0.93),smoothstep(0.5,0.08,d)*vA);}`;

function build(){
  const gl=document.getElementById('cover-gl');
  renderer=new THREE.WebGLRenderer({canvas:gl,antialias:false,alpha:false});renderer.setClearColor(0x000000,1);
  scene=new THREE.Scene();camera=new THREE.PerspectiveCamera(30,1,.1,60);camera.position.set(0,0,7);
  const N=window.innerWidth<700?30000:90000,shapes=ANCHORS.map(db=>podShape(db,1)),rnd=rng(2026);
  const A=[0,1,2,3].map(()=>new Float32Array(N*3)),rs=new Float32Array(N*2),dust=new Float32Array(N);
  for(let i=0;i<N;i++){
    const z=rnd()*2-1,ang=rnd()*6.2832,q=Math.sqrt(1-z*z),u=[q*Math.cos(ang),q*Math.sin(ang),z],f=.8+.2*Math.sqrt(rnd());
    shapes.forEach((S,k)=>{const r=S.r*sample(S.lut,u[0],u[1],u[2])*1.02*f;A[k][3*i]=u[0]*r;A[k][3*i+1]=u[1]*r;A[k][3*i+2]=u[2]*r});
    rs[2*i]=rnd();rs[2*i+1]=rnd();
    const x=A[0][3*i];dust[i]=rnd()<(.04+.62*smooth(-.25,.75,x))?1:0}
  const g=new THREE.BufferGeometry();['pa','pb','pc','pd'].forEach((n,k)=>g.setAttribute(n,new THREE.BufferAttribute(A[k],3)));
  g.setAttribute('position',new THREE.BufferAttribute(A[0],3));g.setAttribute('rs',new THREE.BufferAttribute(rs,2));g.setAttribute('dust',new THREE.BufferAttribute(dust,1));
  mat=new THREE.ShaderMaterial({vertexShader:VERT,fragmentShader:FRAG,uniforms:{uM:{value:1.2},uT:{value:0},uMouse:{value:new THREE.Vector2(9,9)},uPx:{value:2},uOff:{value:.5},uMove:{value:1}},transparent:true,depthWrite:false,blending:THREE.AdditiveBlending});
  pts=new THREE.Points(g,mat);pts.frustumCulled=false;scene.add(pts);
}
function fit(){const w=window.innerWidth,h=window.innerHeight,dpr=Math.min(window.devicePixelRatio||1,2);renderer.setPixelRatio(dpr);renderer.setSize(w,h,false);camera.aspect=w/h;
  /* on a narrow screen widen the view so the whole pod fits across; on a short one, so it fits above the title */
  const tanH=Math.max(Math.tan(15*Math.PI/180),.24/camera.aspect,h<500?.36:0);camera.fov=2*Math.atan(tanH)*180/Math.PI;camera.updateProjectionMatrix();
  mat.uniforms.uPx.value=2.1*dpr*Math.max(.7,Math.min(1.5,h/900));
  /* the pod sits in the upper part, above the text */
  mat.uniforms.uOff.value=w/h<1?1.05*tanH/Math.tan(15*Math.PI/180)*.8:h<500?1.1:.52}
const tri=x=>1-Math.abs(1-(((x%2)+2)%2)); /* 0..1..0 */
function frame(ms){
  raf=requestAnimationFrame(frame);const T=(ms-t0)*.001,calm=reduceMotion;
  const m=calm?1.4:3*tri(T/15+.05);mouse.x+=(mouse.tx-mouse.x)*.14;mouse.y+=(mouse.ty-mouse.y)*.14;
  const u=mat.uniforms;u.uT.value=calm?9:T+8;u.uM.value=m;u.uMove.value=calm?0:1;
  const halfH=Math.tan(camera.fov*Math.PI/360)*7;u.uMouse.value.set(mouse.x*halfH*camera.aspect,mouse.y*halfH);
  renderer.render(scene,camera);
  if(ms-lastRead>120){lastRead=ms;const k=Math.min(2,Math.floor(m)),db=lerp(ANCHORS[k],ANCHORS[k+1],smooth(0,1,m-k)),L=LAYERS[layerOf(db)],a=lerp(LAYERS[0].alpha,LAYERS[3].alpha,clamp((db-35)/52));
    $('cv-read').style.setProperty('--c',L.col);$('cv-read').innerHTML=`Sound at the pod · <b>${Math.round(db)} dB</b><br><b>${L.name}</b> · angularity ${a>0?'+':''}${a.toFixed(2)}`}}
function move(e){const w=window.innerWidth,h=window.innerHeight;mouse.tx=e.clientX/w*2-1;mouse.ty=-(e.clientY/h*2-1)}
addEventListener('pointermove',e=>{if(open)move(e)});
addEventListener('pointerleave',()=>{mouse.tx=mouse.ty=9});
addEventListener('resize',()=>{if(open&&renderer)fit()});
$('cv-proto').onclick=()=>{cover.close();route('surface')};
const cover=window.cover={isOpen:false,
  open(){if(open)return;if(!renderer)build();open=true;cover.isOpen=true;window.coverOn=true;root.hidden=false;fit();t0=performance.now();mouse.tx=mouse.ty=mouse.x=mouse.y=9;cancelAnimationFrame(raf);raf=requestAnimationFrame(frame);try{history.replaceState(null,'','#cover')}catch(e){}},
  close(){if(!open)return;open=false;cover.isOpen=false;window.coverOn=false;root.hidden=true;cancelAnimationFrame(raf)}};
})();
