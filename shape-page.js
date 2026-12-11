"use strict";
/* Builder > Voronoi builder: one 3D Voronoi cell drawn as a stick frame, like a balsa model. Start from a random cell
   (about 7 x 7 x 5 m) with a chosen number of faces, then change it by clicking: poke a face (adds a joint out or in
   and turns the face into triangles), draw a line between two joints of a face (splits it), drag a joint (changes
   the angles) or skin a face with fabric. Hover for stick lengths, angles between faces and the sides of each face.
   Lengths are in metres and at 1:17, the scale of the test box. The shape is kept in this browser. */
(()=>{
const view=makeView([4.4,3.2,5.2],[0,.8,0]);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const HALF=[3.5,3.5,2.5],MODEL=17;   /* a 7 x 7 x 5 m cell; the test box is 1:17 */

/* ---------------------------------------------------------------- vector helpers */
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],add=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]],mul=(a,s)=>[a[0]*s,a[1]*s,a[2]*s];
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const len=a=>Math.hypot(a[0],a[1],a[2]),unit=a=>{const l=len(a)||1;return[a[0]/l,a[1]/l,a[2]/l]};
const rngOf=s=>()=>{s|=0;s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};

/* ---------------------------------------------------------------- state: joints V, faces F = [{v:[joint ids], skin}] */
const KEY='sound-syntax-voronoi-v1';
const st={nf:10,seed:1,tool:'poke',h:.5,V:[],F:[]};
try{const s=JSON.parse(localStorage.getItem(KEY)||'null');if(s&&Array.isArray(s.V)&&Array.isArray(s.F))Object.assign(st,s)}catch(e){}
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(st))}catch(e){}};
let undo=[];const keep=()=>{undo.push(JSON.stringify({V:st.V,F:st.F}));if(undo.length>60)undo.shift()};

/* ---------------------------------------------------------------- a random Voronoi cell: a box cut by the bisector planes
   between the centre and nf neighbours spread over a sphere */
function cutFaces(F,n,d){const out=[],cap=[],s=p=>dot(n,p)-d,E=1e-9;
  for(const P of F){const q=[];
    for(let k=0;k<P.length;k++){const A=P[k],B=P[(k+1)%P.length],sa=s(A),sb=s(B);
      if(sa<=E)q.push(A);if(Math.abs(sa)<=E)cap.push(A);
      if((sa<-E&&sb>E)||(sa>E&&sb<-E)){const t=sa/(sa-sb),X=add(A,mul(sub(B,A),t));q.push(X);cap.push(X)}}
    if(q.length>=3)out.push(q)}
  const u=[];for(const p of cap)if(!u.some(q=>len(sub(p,q))<1e-7))u.push(p);
  if(u.length>=3){const c=u.reduce((a,p)=>add(a,mul(p,1/u.length)),[0,0,0]),ax=sub(u[0],c),ay=cross(n,ax),ang=p=>{const v=sub(p,c);return Math.atan2(dot(v,ay),dot(v,ax))};
    u.sort((a,b)=>ang(a)-ang(b));out.push(u)}
  return out}
function newCell(){const rnd=rngOf(st.seed*7919+st.nf*131),B=1.8,c=[[-B,-B,-B],[B,-B,-B],[B,B,-B],[-B,B,-B],[-B,-B,B],[B,-B,B],[B,B,B],[-B,B,B]];
  let F=[[0,3,2,1],[4,5,6,7],[0,1,5,4],[1,2,6,5],[2,3,7,6],[3,0,4,7]].map(f=>f.map(i=>c[i]));
  const ga=Math.PI*(3-Math.sqrt(5)),off=rnd()*6.28;
  for(let k=0;k<st.nf;k++){const y=1-2*(k+.5)/st.nf,r=Math.sqrt(1-y*y),a=k*ga+off;
    let d=unit([r*Math.cos(a)+(rnd()-.5)*.55,y+(rnd()-.5)*.55,r*Math.sin(a)+(rnd()-.5)*.55]);d=mul(d,2*(.85+rnd()*.45));
    F=cutFaces(F,d,dot(d,d)/2)}
  /* weld into joints and faces, stretch to 7 x 7 x 5 m, stand it on the ground */
  const V=[],id=p=>{let i=V.findIndex(q=>len(sub(p,q))<1e-6);if(i<0){V.push(p);i=V.length-1}return i};
  let faces=F.map(P=>{const v=[];for(const p of P){const i=id(p);if(v[v.length-1]!==i)v.push(i)}if(v.length>1&&v[0]===v[v.length-1])v.pop();return v}).filter(v=>v.length>=3);
  const ext=[0,1,2].map(a=>Math.max(...V.map(p=>Math.abs(p[a])))),W=V.map(p=>[p[0]/ext[0]*HALF[0],p[1]/ext[1]*HALF[1],p[2]/ext[2]*HALF[2]]);
  const z0=Math.min(...W.map(p=>p[2]));st.V=W.map(p=>[+p[0].toFixed(4),+p[1].toFixed(4),+(p[2]-z0).toFixed(4)]);
  const C=centre();st.F=faces.map(v=>{const f={v,skin:false};if(dot(normal(f),sub(centroid(f),C))<0)f.v.reverse();return f});undo=[]}
const centre=()=>st.V.reduce((a,p)=>add(a,mul(p,1/st.V.length)),[0,0,0]);
const centroid=f=>f.v.reduce((a,i)=>add(a,mul(st.V[i],1/f.v.length)),[0,0,0]);
/* Newell normal (length = 2 x area), so it works for faces that are no longer flat */
const newell=f=>{const n=[0,0,0];f.v.forEach((i,k)=>{const a=st.V[i],b=st.V[f.v[(k+1)%f.v.length]];n[0]+=(a[1]-b[1])*(a[2]+b[2]);n[1]+=(a[2]-b[2])*(a[0]+b[0]);n[2]+=(a[0]-b[0])*(a[1]+b[1])});return n};
const normal=f=>unit(newell(f)),areaOf=f=>len(newell(f))/2;
function edges(){const E=new Map();st.F.forEach((f,fi)=>f.v.forEach((a,k)=>{const b=f.v[(k+1)%f.v.length],key=a<b?a+'|'+b:b+'|'+a;if(!E.has(key))E.set(key,{a:Math.min(a,b),b:Math.max(a,b),f:[]});E.get(key).f.push(fi)}));return[...E.values()]}
/* angle between the two faces at a stick, measured through the inside of the shape */
function dihedral(e){if(e.f.length<2)return null;const f1=st.F[e.f[0]],f2=st.F[e.f[1]],n1=normal(f1),n2=normal(f2),a=Math.acos(clamp(dot(n1,n2),-1,1))*180/Math.PI;
  const convex=dot(n1,sub(centroid(f2),st.V[e.a]))<=1e-9;return convex?180-a:180+a}

/* ---------------------------------------------------------------- edits */
function poke(fi){const f=st.F[fi],c=centroid(f),p=add(c,mul(normal(f),st.h*Math.sqrt(areaOf(f))*.6));keep();st.V.push(p.map(x=>+x.toFixed(4)));
  const n=st.V.length-1,tri=f.v.map((a,k)=>({v:[a,f.v[(k+1)%f.v.length],n],skin:f.skin}));st.F.splice(fi,1,...tri)}
/* tidy faces after a removal: drop repeated joints and spikes (x, y, x), faces under 3 joints, pairs of faces that
   cover each other, then joints no face uses */
function clean(){const out=[];
  for(const f of st.F){let v=f.v.slice(),ch=true;
    while(ch&&v.length>=3){ch=false;
      for(let k=0;k<v.length;k++){if(v[k]===v[(k+1)%v.length]){v.splice(k,1);ch=true;break}}
      if(!ch)for(let k=0;k<v.length&&v.length>=3;k++){const m=v.length;if(v[(k-1+m)%m]===v[(k+1)%m]){v.splice(Math.max(k,(k+1)%m),1);v.splice(Math.min(k,(k+1)%m),1);ch=true;break}}}
    if(v.length>=3&&new Set(v).size===v.length)out.push({v,skin:f.skin})}
  const sig=f=>f.v.slice().sort((a,b)=>a-b).join(','),n=new Map();for(const f of out)n.set(sig(f),(n.get(sig(f))||0)+1);
  st.F=out.filter(f=>n.get(sig(f))===1);
  const used=new Set();st.F.forEach(f=>f.v.forEach(i=>used.add(i)));const map=new Map(),V=[];
  st.V.forEach((p,i)=>{if(used.has(i)){map.set(i,V.length);V.push(p)}});st.V=V;st.F.forEach(f=>f.v=f.v.map(i=>map.get(i)))}
/* remove a stick: its two faces become one */
function removeEdge(e){if(e.f.length!==2||e.f[0]===e.f[1])return false;keep();
  const[A,B]=e.f.map(i=>st.F[i]),from=(f,s,t)=>{const m=f.v.length,o=[];for(let k=f.v.indexOf(s);;k=(k+1)%m){o.push(f.v[k]);if(f.v[k]===t)break}return o};
  const ab=A.v[(A.v.indexOf(e.a)+1)%A.v.length]===e.b,[x,y]=ab?[e.a,e.b]:[e.b,e.a];   /* A runs x -> y */
  const p1=from(A,y,x),p2=from(B,x,y),merged=p1.concat(p2.slice(1,-1));
  st.F=st.F.filter((f,i)=>i!==e.f[0]&&i!==e.f[1]);st.F.push({v:merged,skin:A.skin||B.skin});clean();return true}
/* remove a joint: its sticks reconnect to the nearest joint it was joined to */
function removeJoint(v){const nb=[...new Set(E.filter(e=>e.a===v||e.b===v).map(e=>e.a===v?e.b:e.a))];if(!nb.length)return false;
  const w=nb.reduce((b,u)=>len(sub(st.V[u],st.V[v]))<len(sub(st.V[b],st.V[v]))?u:b);keep();
  st.F.forEach(f=>f.v=f.v.map(i=>i===v?w:i));clean();return true}
function split(a,b){const fi=st.F.findIndex(f=>{const i=f.v.indexOf(a),j=f.v.indexOf(b),m=f.v.length;return i>=0&&j>=0&&(i-j+m)%m!==1&&(j-i+m)%m!==1});
  if(fi<0)return false;const f=st.F[fi],m=f.v.length,i=f.v.indexOf(a),j=f.v.indexOf(b),A=[],B=[];
  for(let k=i;;k=(k+1)%m){A.push(f.v[k]);if(k===j)break}for(let k=j;;k=(k+1)%m){B.push(f.v[k]);if(k===i)break}
  keep();st.F.splice(fi,1,{v:A,skin:f.skin},{v:B,skin:f.skin});return true}

/* ---------------------------------------------------------------- 3D */
const K=1/3,T=p=>new THREE.Vector3(p[0]*K,p[1]*K,p[2]*K);
const g=new THREE.Group();view.root.add(g);
const ground=new THREE.GridHelper(24*K,12,0x2c2c31,0x18181c);ground.rotation.x=Math.PI/2;view.root.add(ground);
const stickGeo=new THREE.CylinderGeometry(.022,.022,1,8);stickGeo.userData.cached=true;
const jointGeo=new THREE.SphereGeometry(.042,14,10);jointGeo.userData.cached=true;
const mat=(o)=>{const m=new THREE.MeshStandardMaterial(Object.assign({roughness:.75,metalness:0},o));m.shared=true;return m};
const wood=mat({color:0xDCC9A3}),woodHi=mat({color:0xFFFFFF,emissive:0x555555}),woodSel=mat({color:0xFF9A4D,emissive:0x552200}),woodDel=mat({color:0xFF5A5A,emissive:0x661111});
const fabric=mat({color:0xC9B48F,transparent:true,opacity:.58,side:THREE.DoubleSide,depthWrite:false});
const pickMat=new THREE.MeshBasicMaterial({transparent:true,opacity:0,depthWrite:false,side:THREE.DoubleSide});pickMat.shared=true;
const hiMat=new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.16,depthWrite:false,side:THREE.DoubleSide});hiMat.shared=true;
let E=[],sticks=[],joints=[],pick=null,hiFace=null,hover=null,selA=null;
const faceGeo=fis=>{const pos=[],idx=[];for(const fi of fis){const f=st.F[fi],c=T(centroid(f));
  f.v.forEach((a,k)=>{pos.push(c,T(st.V[a]),T(st.V[f.v[(k+1)%f.v.length]]));idx.push(fi)})}
  const geo=new THREE.BufferGeometry().setFromPoints(pos);geo.computeVertexNormals();geo.userData.face=idx;return geo};
function draw(){disposeGroup(g);E=edges();sticks=[];joints=[];
  const up=new THREE.Vector3(0,1,0);
  E.forEach((e,i)=>{const a=T(st.V[e.a]),b=T(st.V[e.b]),d=b.clone().sub(a),hot=hover&&hover.type==='edge'&&hover.i===i;
    const m=new THREE.Mesh(stickGeo,hot?(st.tool==='remove'?woodDel:woodHi):wood);m.position.copy(a).add(b).multiplyScalar(.5);m.quaternion.setFromUnitVectors(up,d.clone().normalize());m.scale.set(1,d.length(),1);g.add(m);sticks.push(m)});
  st.V.forEach((p,i)=>{const hot=hover&&hover.type==='joint'&&hover.i===i,m=new THREE.Mesh(jointGeo,selA===i?woodSel:hot?(st.tool==='remove'?woodDel:woodHi):wood);m.position.copy(T(p));if(hot||selA===i)m.scale.setScalar(1.5);g.add(m);joints.push(m)});
  const sk=st.F.map((f,i)=>f.skin?i:-1).filter(i=>i>=0);if(sk.length)g.add(new THREE.Mesh(faceGeo(sk),fabric));
  pick=new THREE.Mesh(faceGeo(st.F.map((f,i)=>i)),pickMat);g.add(pick);
  if(hover&&hover.type==='face'&&st.F[hover.i]){hiFace=new THREE.Mesh(faceGeo([hover.i]),hiMat);g.add(hiFace)}}

/* ---------------------------------------------------------------- pointer */
const tip=document.createElement('div');tip.className='vb-tip';tip.hidden=true;stage.appendChild(tip);
const ray=new THREE.Raycaster(),mv=new THREE.Vector2();let downAt=null,dragging=null,shown=false;
const aim=e=>{const r=canvas.getBoundingClientRect();mv.set((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1);ray.setFromCamera(mv,view.camera);return r};
const screen=(p,r)=>{const w=view.root.localToWorld(T(p)).project(view.camera);return[(w.x+1)/2*r.width,(1-w.y)/2*r.height]};
function find(e,want){const r=aim(e),m=[e.clientX-r.left,e.clientY-r.top];
  if(want.includes('joint')){let best=-1,bd=14;st.V.forEach((p,i)=>{const s=screen(p,r),d=Math.hypot(s[0]-m[0],s[1]-m[1]);if(d<bd){bd=d;best=i}});if(best>=0)return{type:'joint',i:best}}
  if(want.includes('edge')){let best=-1,bd=6;E.forEach((ed,i)=>{const a=screen(st.V[ed.a],r),b=screen(st.V[ed.b],r),dx=b[0]-a[0],dy=b[1]-a[1],L=dx*dx+dy*dy,u=L?clamp(((m[0]-a[0])*dx+(m[1]-a[1])*dy)/L,0,1):0,d=Math.hypot(m[0]-a[0]-u*dx,m[1]-a[1]-u*dy);if(d<bd){bd=d;best=i}});if(best>=0)return{type:'edge',i:best}}
  if(want.includes('face')&&pick){const h=ray.intersectObject(pick);if(h.length)return{type:'face',i:pick.geometry.userData.face[h[0].faceIndex]}}
  return null}
const m2=x=>`${x.toFixed(2)} m · ${(x*100/MODEL).toFixed(1)} cm at 1:${MODEL}`;
function tipHtml(h){if(!h)return'';
  if(h.type==='joint'){const n=E.filter(e=>e.a===h.i||e.b===h.i).length;return`<b>Joint ${h.i+1}</b>${n} sticks meet here · ${st.V[h.i][2].toFixed(2)} m above ground`}
  if(h.type==='edge'){const e=E[h.i],L=len(sub(st.V[e.a],st.V[e.b])),d=dihedral(e);return`<b>Stick ${e.a+1}–${e.b+1}</b>${m2(L)}${d==null?'':`<br>${d.toFixed(0)}° between its two faces${d>180?' (folds in)':''}`}`}
  const f=st.F[h.i];return`<b>Face · ${f.v.length} sides</b>${areaOf(f).toFixed(1)} m²${f.skin?' · skinned':''}`}
function showTip(e,h){if(!h){tip.hidden=true;return}tip.innerHTML=tipHtml(h);const r=stage.getBoundingClientRect();tip.hidden=false;
  let x=e.clientX-r.left+14,y=e.clientY-r.top+14;if(x+tip.offsetWidth>r.width-panelWidth())x=e.clientX-r.left-tip.offsetWidth-14;tip.style.left=x+'px';tip.style.top=y+'px'}
const WANT={poke:['face'],line:['joint'],move:['joint'],skin:['face'],remove:['joint','edge']};
const drag={
  down(e){downAt=[e.clientX,e.clientY];if(st.tool!=='move')return false;const h=find(e,['joint']);if(!h)return false;
    keep();const w=view.root.localToWorld(T(st.V[h.i])),n=new THREE.Vector3();view.camera.getWorldDirection(n);
    dragging={i:h.i,plane:new THREE.Plane().setFromNormalAndCoplanarPoint(n,w)};view.controls.enabled=false;tip.hidden=true;return true},
  move(e){if(!shown)return;
    if(dragging){aim(e);const hit=new THREE.Vector3();if(ray.ray.intersectPlane(dragging.plane,hit)){const p=view.root.worldToLocal(hit);st.V[dragging.i]=[+(p.x/K).toFixed(4),+(p.y/K).toFixed(4),+Math.max(0,p.z/K).toFixed(4)];hover={type:'joint',i:dragging.i};draw()}return}
    const h=find(e,['joint','edge','face'].filter(t=>WANT[st.tool].includes(t)||t==='edge'));
    if(JSON.stringify(h)!==JSON.stringify(hover)){hover=h;draw()}showTip(e,h)},
  up(e){if(dragging){dragging=null;view.controls.enabled=true;changed();return}
    if(!e||!downAt||Math.hypot(e.clientX-downAt[0],e.clientY-downAt[1])>5){downAt=null;return}downAt=null;
    const h=find(e,WANT[st.tool]);if(!h)return;
    if(st.tool==='poke')poke(h.i);
    else if(st.tool==='skin'){keep();st.F[h.i].skin=!st.F[h.i].skin}
    else if(st.tool==='remove'){const ok=h.type==='edge'?removeEdge(E[h.i]):removeJoint(h.i);if(!ok){hint('That one can\'t be removed.');return}}
    else if(st.tool==='line'){if(selA==null||selA===h.i){selA=selA===h.i?null:h.i;draw();hint();return}
      const ok=split(selA,h.i);selA=null;if(!ok){draw();hint('Those two joints are not on the same face, or a stick already joins them.');return}}
    hover=null;changed()}};

/* ---------------------------------------------------------------- panel */
const style=document.createElement('style');
style.textContent=`.vb-tip{position:absolute;z-index:5;max-width:280px;background:rgba(6,6,8,.94);border:1px solid #3a3a40;padding:8px 10px;font-size:12px;line-height:1.45;color:#cfcec8;pointer-events:none}
.vb-tip[hidden]{display:none}.vb-tip b{display:block;color:#fff;font-size:12.5px;margin-bottom:2px}
.vb-seg{display:flex;flex-wrap:wrap;gap:4px;margin:4px 0 8px}.vb-seg button{border:1px solid #2a2a30;padding:7px 11px;font-size:11px;letter-spacing:.08em;color:#cfcec8}
.vb-seg button[aria-pressed="true"]{background:#F2F1EC;color:#000;border-color:#F2F1EC;font-weight:700}.vb-seg button:hover{border-color:#fff}
.vb-n{display:flex;align-items:center;gap:8px;font-size:12px;color:var(--mute);margin-bottom:8px}.vb-n b{font:700 15px var(--wide);color:#fff;min-width:24px;text-align:center}.vb-n button{border:1px solid #2a2a30;padding:2px 9px;font-size:14px}
.vb-row{display:grid;grid-template-columns:70px 1fr 40px;gap:8px;align-items:center;font-size:12px;color:var(--mute)}.vb-row b{color:#fff;text-align:right;font-variant-numeric:tabular-nums}.vb-row input{width:100%}
.vb-hint{font-size:12.5px;color:var(--mute);margin:0 0 6px;min-height:1.4em}.vb-hint.warn{color:#FFD45E}
.vb-stats{display:grid;grid-template-columns:repeat(3,1fr);gap:4px}.vb-stats div{border:1px solid #1f1f24;padding:8px 6px;display:grid;gap:2px}.vb-stats b{font:700 15px var(--wide);color:#fff;font-variant-numeric:tabular-nums}.vb-stats span{font-size:10.5px;color:#77767A;letter-spacing:.06em;text-transform:uppercase}
.vb-kv{font-size:12.5px;color:#cfcec8;line-height:1.6;margin:8px 0 0}.vb-kv span{color:var(--mute)}`;
document.head.appendChild(style);
const HINT={remove:'Click a stick to remove it: its two faces become one. Click a joint to remove it: its sticks reconnect to the nearest joint.',poke:'Click a face to pull a joint out of it. It turns into triangles.',line:'Click two joints on the same face to add a stick between them.',move:'Drag a joint to change the angles.',skin:'Click a face to cover it with fabric, or click again to remove it.'};
function hint(warn){const el=$('vb-hint');if(!el)return;el.className='vb-hint'+(warn?' warn':'');el.textContent=warn||(st.tool==='line'&&selA!=null?`Joint ${selA+1} picked. Now click another joint on the same face.`:HINT[st.tool])}
function text(){
  hudL.innerHTML='<div class="layername">Voronoi builder</div><div style="color:var(--mute)">One cell, about 7 × 7 × 5 m</div>';hudR.innerHTML='';
  hudB.textContent='Drag to orbit · scroll to zoom · hover for lengths and angles';
  panel.innerHTML=`<h2>Voronoi builder</h2>
  <p class="lead">One Voronoi cell as a stick frame. Click to change it.</p>
  <h3>Start</h3>
  <div class="vb-n"><span>Faces</span><button data-n="-1" aria-label="Fewer faces">−</button><b>${st.nf}</b><button data-n="1" aria-label="More faces">+</button>
    <span style="flex:1"></span><button id="vb-new" style="font-size:11px;letter-spacing:.08em;padding:6px 10px">New cell</button></div>
  <h3>Tool</h3>
  <div class="vb-seg" id="vb-tools">${[['poke','Poke'],['line','Line'],['move','Move'],['skin','Skin'],['remove','Remove']].map(([v,l])=>`<button data-v="${v}" aria-pressed="${v===st.tool}">${l}</button>`).join('')}</div>
  <p class="vb-hint" id="vb-hint"></p>
  <div id="vb-poke"></div>
  <div class="vb-seg"><button id="vb-undo">Undo</button><button id="vb-skinall">Skin all</button><button id="vb-skinnone">No skin</button><button id="vb-obj" title="Joints, sticks and faces as an .obj file for Rhino">Export OBJ</button></div>
  <h3>Shape</h3><div id="vb-stats"></div>`;
  panel.querySelectorAll('[data-n]').forEach(b=>b.onclick=()=>{st.nf=clamp(st.nf+ +b.dataset.n,4,24);st.seed++;fresh()});
  $('vb-new').onclick=()=>{st.seed++;fresh()};
  $('vb-tools').querySelectorAll('button').forEach(b=>b.onclick=()=>{st.tool=b.dataset.v;selA=null;$('vb-tools').querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));renderPoke();hint();draw();save()});
  $('vb-undo').onclick=()=>{const s=undo.pop();if(!s)return;Object.assign(st,JSON.parse(s));selA=null;hover=null;changed()};
  $('vb-skinall').onclick=()=>{keep();st.F.forEach(f=>f.skin=true);changed()};
  $('vb-skinnone').onclick=()=>{keep();st.F.forEach(f=>f.skin=false);changed()};
  $('vb-obj').onclick=exportObj;
  renderPoke();hint();renderStats()}
function renderPoke(){const box=$('vb-poke');if(!box)return;if(st.tool!=='poke'){box.innerHTML='';return}
  box.innerHTML=`<label class="vb-row"><span>In / out</span><input type="range" id="vb-h" min="-1" max="1.5" step=".05" value="${st.h}"><b id="vb-hv">${st.h}</b></label>`;
  $('vb-h').oninput=()=>{st.h=+$('vb-h').value;$('vb-hv').textContent=st.h;save()}}
function renderStats(){const box=$('vb-stats');if(!box)return;const L=E.map(e=>len(sub(st.V[e.a],st.V[e.b]))),sides={};
  st.F.forEach(f=>sides[f.v.length]=(sides[f.v.length]||0)+1);
  const ext=a=>Math.max(...st.V.map(p=>p[a]))-Math.min(...st.V.map(p=>p[a]));
  box.innerHTML=`<div class="vb-stats"><div><b>${st.V.length}</b><span>Joints</span></div><div><b>${E.length}</b><span>Sticks</span></div><div><b>${st.F.length}</b><span>Faces</span></div></div>
  <p class="vb-kv"><span>Size</span> ${ext(0).toFixed(1)} × ${ext(1).toFixed(1)} × ${ext(2).toFixed(1)} m<br>
  <span>Sticks</span> ${Math.min(...L).toFixed(2)} to ${Math.max(...L).toFixed(2)} m · total ${L.reduce((a,b)=>a+b,0).toFixed(1)} m<br>
  <span>At 1:${MODEL}</span> ${(Math.min(...L)*100/MODEL).toFixed(1)} to ${(Math.max(...L)*100/MODEL).toFixed(1)} cm · total ${(L.reduce((a,b)=>a+b,0)*100/MODEL).toFixed(0)} cm<br>
  <span>Faces</span> ${Object.keys(sides).sort((a,b)=>a-b).map(n=>`${sides[n]} × ${n} sides`).join(' · ')}<br>
  <span>Skinned</span> ${st.F.filter(f=>f.skin).length} of ${st.F.length}</p>`}
function exportObj(){let s='# Sound Syntax Voronoi builder, metres, z up\n';st.V.forEach(p=>s+=`v ${p[0]} ${p[1]} ${p[2]}\n`);
  E.forEach(e=>s+=`l ${e.a+1} ${e.b+1}\n`);st.F.forEach(f=>s+=`f ${f.v.map(i=>i+1).join(' ')}\n`);
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([s],{type:'text/plain'}));a.download='voronoi-cell.obj';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}
function changed(){draw();renderStats();hint();save()}
function fresh(){newCell();selA=null;hover=null;const n=$('vb-stats');if(n)text();changed()}

/* ---------------------------------------------------------------- page */
if(!st.V.length||!st.F.length)newCell();
PAGES.shape={view,drag,
  show(){shown=true;draw();text()},
  hide(){shown=false;tip.hidden=true;hudB.textContent='';if(dragging){dragging=null;view.controls.enabled=true}},
  trackers(){return[]},
  tick(){}};
resize();
})();
