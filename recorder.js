"use strict";
/* Records the whole artifact interface to an animated GIF (or a PNG still).
   Browsers inside an artifact cannot capture the screen, so each frame is composed here: the 3D canvas plus
   every visible part of the interface (backgrounds, lines, text, sliders and overlays) is drawn onto a canvas.
   The recorder's own button and window are left out.                                                         */
(()=>{
const app=document.querySelector('.app');

/* ================================================================ interface -> canvas */
const alphaOf=c=>{const m=c.match(/rgba?\(([^)]+)\)/);if(!m)return 1;const p=m[1].split(/[ ,\/]+/).filter(Boolean);return p.length>3?parseFloat(p[3]):1};
const fontOf=(s,size)=>`${s.fontStyle} ${s.fontWeight} ${size}px ${s.fontFamily}`;
const transform=(t,mode)=>mode==='uppercase'?t.toUpperCase():mode==='lowercase'?t.toLowerCase():t;
function drawText(x,node,s){
  const size=parseFloat(s.fontSize);if(!size)return;x.font=fontOf(s,size);x.fillStyle=s.color;x.textBaseline='alphabetic';x.textAlign='left';
  x.letterSpacing=s.letterSpacing==='normal'?'0px':s.letterSpacing;
  const m=x.measureText('Hg'),asc=m.fontBoundingBoxAscent||size*.8,desc=m.fontBoundingBoxDescent||size*.2,range=document.createRange(),text=node.textContent,re=/\S+/g;let w;
  while((w=re.exec(text))){range.setStart(node,w.index);range.setEnd(node,w.index+w[0].length);const rects=range.getClientRects();if(!rects.length)continue;
    const r=rects[0];x.fillText(transform(w[0],s.textTransform),r.left,r.top+(r.height-(asc+desc))/2+asc)}
  x.letterSpacing='0px'}
function drawSvg(x,svg,base){
  const els=svg.querySelectorAll('path,line,polyline,circle,rect,text');
  for(const el of els){
    const s=getComputedStyle(el),m=el.getScreenCTM();if(!m||s.display==='none'||s.visibility==='hidden')continue;
    x.save();x.setTransform(base.multiply(m));x.globalAlpha*=parseFloat(s.opacity||1);
    const stroke=s.stroke&&s.stroke!=='none'?s.stroke:null,fill=s.fill&&s.fill!=='none'?s.fill:null,sw=parseFloat(s.strokeWidth)||1;
    if(el.tagName==='text'){const size=parseFloat(s.fontSize);x.font=fontOf(s,size);x.letterSpacing=s.letterSpacing==='normal'?'0px':s.letterSpacing;const a=el.getAttribute('text-anchor')||s.textAnchor;x.textAlign=a==='middle'?'center':a==='end'?'right':'left';
      const tx=+el.getAttribute('x')||0,ty=+el.getAttribute('y')||0,t=el.textContent;if(stroke&&s.paintOrder.startsWith('stroke')){x.strokeStyle=stroke;x.lineWidth=sw;x.lineJoin='round';x.strokeText(t,tx,ty)}if(fill){x.fillStyle=fill;x.fillText(t,tx,ty)}x.letterSpacing='0px'}
    else{let p;const n=k=>+el.getAttribute(k)||0;
      if(el.tagName==='path')p=new Path2D(el.getAttribute('d'));
      else{p=new Path2D();if(el.tagName==='circle')p.arc(n('cx'),n('cy'),n('r'),0,Math.PI*2);else if(el.tagName==='rect')p.rect(n('x'),n('y'),n('width'),n('height'));else if(el.tagName==='line'){p.moveTo(n('x1'),n('y1'));p.lineTo(n('x2'),n('y2'))}else{el.getAttribute('points').trim().split(/\s+/).forEach((q,i)=>{const[a,b]=q.split(',').map(Number);i?p.lineTo(a,b):p.moveTo(a,b)})}}
      if(fill&&el.tagName!=='line'&&el.tagName!=='polyline'){x.fillStyle=fill;x.fill(p)}
      if(stroke){x.strokeStyle=stroke;x.lineWidth=sw;if(s.strokeDasharray!=='none')x.setLineDash(s.strokeDasharray.split(/[ ,]+/).map(parseFloat));x.stroke(p)}}
    x.restore()}}
function drawElement(x,el,base){
  if(el.nodeType!==1||el.hasAttribute('data-norec'))return;
  const s=getComputedStyle(el);if(s.display==='none'||s.visibility==='hidden'||parseFloat(s.opacity)===0)return;
  const r=el.getBoundingClientRect(),tag=el.tagName.toLowerCase();
  x.save();x.globalAlpha*=parseFloat(s.opacity);
  if(el.id==='gl'){x.drawImage(el,r.left,r.top,r.width,r.height);x.restore();return}
  if(tag==='svg'){x.restore();drawSvg(x,el,base);return}
  if(tag==='script'||tag==='style'){x.restore();return}
  if(el.classList.contains('stage')){const g=x.createRadialGradient(r.left+r.width*.4,r.top+r.height*.46,0,r.left+r.width*.4,r.top+r.height*.46,Math.max(r.width,r.height)*.6);g.addColorStop(0,'#100F15');g.addColorStop(1,'#000');x.fillStyle=g;x.fillRect(r.left,r.top,r.width,r.height)}
  else if(tag==='aside'&&s.position==='absolute'){const g=x.createLinearGradient(r.left,0,r.right,0);g.addColorStop(0,'rgba(0,0,0,0)');g.addColorStop(.12,'rgba(0,0,0,.82)');g.addColorStop(.4,'#000');g.addColorStop(1,'#000');x.fillStyle=g;x.fillRect(r.left,r.top,r.width,r.height)}
  else if(el.id==='proto-dock'){const g=x.createLinearGradient(0,r.top,0,r.bottom);g.addColorStop(0,'rgba(0,0,0,0)');g.addColorStop(.4,'rgba(0,0,0,.9)');g.addColorStop(1,'rgba(0,0,0,.9)');x.fillStyle=g;x.fillRect(r.left,r.top,r.width,r.height)}
  else if(s.backgroundColor&&alphaOf(s.backgroundColor)>0&&r.width&&r.height&&tag!=='input'){x.fillStyle=s.backgroundColor;if(s.borderTopLeftRadius==='50%'){x.beginPath();x.ellipse(r.left+r.width/2,r.top+r.height/2,r.width/2,r.height/2,0,0,Math.PI*2);x.fill()}else x.fillRect(r.left,r.top,r.width,r.height)}
  if(tag!=='input'||el.type==='checkbox')for(const side of['Top','Right','Bottom','Left']){const bw=parseFloat(s['border'+side+'Width']),bc=s['border'+side+'Color'];if(!bw||s['border'+side+'Style']==='none'||alphaOf(bc)===0)continue;
    if(s.borderTopLeftRadius==='50%'){if(side==='Top'){x.strokeStyle=bc;x.lineWidth=bw;x.beginPath();x.ellipse(r.left+r.width/2,r.top+r.height/2,r.width/2-bw/2,r.height/2-bw/2,0,0,Math.PI*2);x.stroke()}continue}
    x.fillStyle=bc;if(side==='Top')x.fillRect(r.left,r.top,r.width,bw);else if(side==='Bottom')x.fillRect(r.left,r.bottom-bw,r.width,bw);else if(side==='Left')x.fillRect(r.left,r.top,bw,r.height);else x.fillRect(r.right-bw,r.top,bw,r.height)}
  if(tag==='canvas'){x.drawImage(el,r.left,r.top,r.width,r.height)}
  else if(tag==='input'){
    if(el.type==='range'){const mid=r.top+r.height/2,f=(el.value-el.min)/((el.max-el.min)||1),tx=r.left+5.5+f*(r.width-11);x.fillStyle='#5d5c62';x.fillRect(r.left,mid-.5,r.width,1);x.shadowColor='rgba(255,255,255,.7)';x.shadowBlur=7;x.fillStyle='#fff';x.beginPath();x.arc(tx,mid,5.5,0,Math.PI*2);x.fill()}
    else if(el.type==='checkbox'){x.strokeStyle='#ABAAA4';x.lineWidth=1;x.strokeRect(r.left+.5,r.top+.5,r.width-1,r.height-1);if(el.checked){x.fillStyle='#fff';x.fillRect(r.left+3,r.top+3,r.width-6,r.height-6)}}
    x.restore();return}
  else if(tag==='select'){x.font=fontOf(s,parseFloat(s.fontSize));x.fillStyle=s.color;x.textBaseline='middle';x.fillText(el.options[el.selectedIndex]?el.options[el.selectedIndex].text:'',r.left+7,r.top+r.height/2);x.restore();return}
  const clips=s.overflowY==='auto'||s.overflowY==='scroll'||s.overflowY==='hidden';
  if(clips){x.beginPath();x.rect(r.left,r.top,r.width,r.height);x.clip()}
  /* positioned layers are painted after normal content, in z-index order */
  const kids=[...el.childNodes],layer=k=>{if(k.nodeType!==1)return 0;const c=getComputedStyle(k);return c.position==='static'?0:(parseInt(c.zIndex)||0)+.5};
  kids.map((k,i)=>({k,i,z:layer(k)})).sort((a,b)=>a.z-b.z||a.i-b.i).forEach(({k})=>{if(k.nodeType===3){if(k.textContent.trim())drawText(x,k,s)}else drawElement(x,k,base)});
  x.restore()}
/* draws the whole interface at width W (pixels) into a canvas */
function snapshot(canvasOut,W){
  const box=app.getBoundingClientRect(),k=W/box.width,H=Math.round(box.height*k/2)*2;
  if(canvasOut.width!==W||canvasOut.height!==H){canvasOut.width=W;canvasOut.height=H}
  const x=canvasOut.getContext('2d',{willReadFrequently:true});x.setTransform(1,0,0,1,0,0);x.globalAlpha=1;x.fillStyle='#000';x.fillRect(0,0,W,H);
  const base=new DOMMatrix().scale(k).translate(-box.left,-box.top);x.setTransform(base);drawElement(x,app,base);return x}

/* ================================================================ GIF encoder */
const BAYER=[0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5];
function to555(img,hist){ /* gentle ordered dither, stable between frames so still areas stay identical */
  const d=img.data,w=img.width,out=new Uint16Array(w*img.height);
  for(let i=0,p=0;i<out.length;i++,p+=4){const px=i%w,py=(i/w)|0,o=(BAYER[(py&3)*4+(px&3)]-7.5)*.55;
    const r=Math.max(0,Math.min(255,d[p]+o))>>3,g=Math.max(0,Math.min(255,d[p+1]+o))>>3,b=Math.max(0,Math.min(255,d[p+2]+o))>>3,v=(r<<10)|(g<<5)|b;out[i]=v;hist[v]++}
  return out}
function palette(hist,size){ /* median cut on the 15-bit histogram */
  const cols=[];for(let v=0;v<32768;v++)if(hist[v])cols.push([(v>>10)&31,(v>>5)&31,v&31,hist[v]]);
  const make=list=>{let n=0;const lo=[31,31,31],hi=[0,0,0];for(const c of list){n+=c[3];for(let a=0;a<3;a++){if(c[a]<lo[a])lo[a]=c[a];if(c[a]>hi[a])hi[a]=c[a]}}let axis=0;for(let a=1;a<3;a++)if(hi[a]-lo[a]>hi[axis]-lo[axis])axis=a;return{list,n,axis,range:hi[axis]-lo[axis]}};
  const boxes=[make(cols)];
  while(boxes.length<size){let best=-1,score=0;boxes.forEach((b,i)=>{if(b.list.length>1){const s=b.range*Math.sqrt(b.n);if(s>score){score=s;best=i}}});if(best<0)break;
    const b=boxes[best];b.list.sort((p,q)=>p[b.axis]-q[b.axis]);let acc=0,cut=1;for(let i=0;i<b.list.length;i++){acc+=b.list[i][3];if(acc>=b.n/2){cut=Math.max(1,Math.min(b.list.length-1,i+1));break}}
    boxes.splice(best,1,make(b.list.slice(0,cut)),make(b.list.slice(cut)))}
  return boxes.map(b=>{const s=[0,0,0];for(const c of b.list)for(let a=0;a<3;a++)s[a]+=c[a]*c[3];return s.map(v=>Math.round(v/b.n*255/31))})}
function lzw(pixels,out){
  const min=8,clear=256,end=257;let size=9,next=258,dict=new Map(),buf=0,bits=0;const bytes=[];
  const emit=code=>{buf|=code<<bits;bits+=size;while(bits>=8){bytes.push(buf&255);buf>>>=8;bits-=8}};
  out.push(min);emit(clear);let prefix=pixels[0];
  for(let i=1;i<pixels.length;i++){const k=pixels[i],key=(prefix<<8)|k,found=dict.get(key);
    if(found!==undefined){prefix=found;continue}
    emit(prefix);dict.set(key,next);if(next>=(1<<size)&&size<12)size++;next++;
    if(next>4095){emit(clear);dict=new Map();size=9;next=258}prefix=k}
  emit(prefix);emit(end);if(bits>0)bytes.push(buf&255);
  for(let i=0;i<bytes.length;i+=255){const n=Math.min(255,bytes.length-i);out.push(n);for(let j=0;j<n;j++)out.push(bytes[i+j])}out.push(0)}
async function encodeGIF(frames,w,h,hist,progress){
  const pal=palette(hist,255),map=new Int16Array(32768).fill(-1); /* index 255 = unchanged (transparent) */
  const nearest=v=>{let m=map[v];if(m>=0)return m;const r=((v>>10)&31)*255/31,g=((v>>5)&31)*255/31,b=(v&31)*255/31;let best=0,bd=1e9;for(let i=0;i<pal.length;i++){const p=pal[i],d=2*(p[0]-r)**2+4*(p[1]-g)**2+3*(p[2]-b)**2;if(d<bd){bd=d;best=i}}map[v]=best;return best};
  const chunks=[];let head=[71,73,70,56,57,97,w&255,w>>8,h&255,h>>8,0xF7,0,0];
  for(let i=0;i<256;i++){const p=pal[i]||[0,0,0];head.push(p[0],p[1],p[2])}
  head.push(0x21,0xFF,11,...[...'NETSCAPE2.0'].map(c=>c.charCodeAt(0)),3,1,0,0,0);chunks.push(new Uint8Array(head));
  let prev=null;
  for(let f=0;f<frames.length;f++){
    const src=frames[f].data,idx=new Uint8Array(w*h);for(let i=0;i<idx.length;i++)idx[i]=nearest(src[i]);
    /* only the rectangle that changed is stored */
    let x0=0,y0=0,x1=w-1,y1=h-1;
    if(prev){x0=w;y0=h;x1=-1;y1=-1;for(let y=0,i=0;y<h;y++)for(let x=0;x<w;x++,i++)if(idx[i]!==prev[i]){if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y}if(x1<0){x0=y0=x1=y1=0}}
    const rw=x1-x0+1,rh=y1-y0+1,rect=new Uint8Array(rw*rh);
    for(let y=0;y<rh;y++)for(let x=0;x<rw;x++){const i=(y+y0)*w+x+x0;rect[y*rw+x]=prev&&idx[i]===prev[i]?255:idx[i]}
    const delay=Math.max(2,Math.round(frames[f].ms/10)),out=[0x21,0xF9,4,(1<<2)|(prev?1:0),delay&255,delay>>8,255,0,0x2C,x0&255,x0>>8,y0&255,y0>>8,rw&255,rw>>8,rh&255,rh>>8,0];
    lzw(rect,out);chunks.push(new Uint8Array(out));prev=idx;
    progress((f+1)/frames.length);await new Promise(r=>setTimeout(r,0))}
  chunks.push(new Uint8Array([0x3B]));return new Blob(chunks,{type:'image/gif'})}

/* ================================================================ recording */
const work=document.createElement('canvas'),R={on:false,busy:false,frames:[],hist:null,width:960,fps:10,seconds:6,mode:'live',url:null,blob:null,name:'',w:0,h:0};
function addFrame(ms){const x=snapshot(work,R.width);R.w=work.width;R.h=work.height;R.frames.push({data:to555(x.getImageData(0,0,R.w,R.h),R.hist),ms})}
let lastT=0,startT=0;
window.recorderHook=t=>{ /* called by the page right after each 3D frame is drawn */
  if(!R.on||R.mode!=='live')return;if(!startT){startT=lastT=t;addFrame(1000/R.fps);return}
  if(t-lastT>=1000/R.fps-4){R.frames[R.frames.length-1].ms=Math.min(1000,t-lastT);addFrame(1000/R.fps);lastT=t}
  badge.textContent='■ Stop · '+((t-startT)/1000).toFixed(1)+' s';if((R.seconds&&t-startT>=R.seconds*1000)||R.frames.length>=240)finish()};
function begin(){
  R.frames=[];R.hist=new Float64Array(32768);startT=0;R.on=true;close();badge.hidden=false;badge.textContent='■ Stop';
  if(R.mode==='loop')loop()}
async function loop(){ /* one full turn of the camera, drawn frame by frame, so it loops smoothly */
  window.recorderBusy=true;const view=currentPage().view,cam=view.camera,target=view.controls.target,start=cam.position.clone(),n=Math.round((R.seconds||6)*R.fps),up=new THREE.Vector3(0,1,0),t0=performance.now();
  const spin=window.PAGES&&PAGES.proto&&PAGES.proto.api&&PAGES.proto.api.st.spin;if(spin)PAGES.proto.api.st.spin=false;
  for(let i=0;i<n&&R.on;i++){cam.position.copy(start).sub(target).applyAxisAngle(up,i/n*Math.PI*2).add(target);renderOnce(t0+i*1000/R.fps);addFrame(1000/R.fps);badge.textContent='■ Stop · '+Math.round((i+1)/n*100)+'%';await new Promise(r=>setTimeout(r,0))}
  cam.position.copy(start);if(spin)PAGES.proto.api.st.spin=true;window.recorderBusy=false;if(R.on)finish()}
async function finish(){
  if(!R.on)return;R.on=false;badge.hidden=true;if(!R.frames.length)return;R.busy=true;open();
  const msg=$r('rec-status'),blob=await encodeGIF(R.frames,R.w,R.h,R.hist,p=>{msg.textContent='Making the GIF… '+Math.round(p*100)+'%'});
  const count=R.frames.length;R.frames=[];R.busy=false;offer(blob,'gif',count+' frames · '+R.w+' × '+R.h)}
function offer(blob,ext,info){
  if(R.url)URL.revokeObjectURL(R.url);R.blob=blob;R.url=URL.createObjectURL(blob);R.name='sound-sponge-'+location.hash.replace('#','')+'-'+new Date().toTimeString().slice(0,8).replace(/:/g,'')+'.'+ext;
  open();$r('rec-status').textContent=info+' · '+(blob.size/1e6).toFixed(1)+' MB';const out=$r('rec-out');out.innerHTML='';const img=new Image();img.src=R.url;img.alt='Preview of the recording';out.appendChild(img);$r('rec-save').hidden=false;$r('rec-save').textContent='Save '+ext.toUpperCase()}
async function save(){
  const note=t=>$r('rec-status').textContent=t;
  const inArtifact=!!(window.claude&&window.claude.use);
  if(inArtifact){const d=await window.claude.use('downloads');if(!d){note('Saving is not available in this view. Open the artifact in a desktop browser.');return}
    try{await d.save({filename:R.name,data:R.blob});note('Saved '+R.name)}catch(e){note(e&&e.code==='declined'?'Save cancelled.':'Could not save: '+((e&&(e.message||e.code))||'unknown error'))}return}
  const a=document.createElement('a');a.href=R.url;a.download=R.name;document.body.appendChild(a);a.click();a.remove();note('Saved to your downloads folder: '+R.name)}
async function still(){close();renderOnce(performance.now());snapshot(work,Math.min(1920,Math.round(app.getBoundingClientRect().width*2)));const blob=await new Promise(r=>work.toBlob(r,'image/png'));offer(blob,'png','Still image · '+work.width+' × '+work.height)}

/* ================================================================ controls (left out of recordings) */
const btn=document.createElement('button');btn.id='rec-open';btn.setAttribute('data-norec','');btn.innerHTML='<i></i>Record';
const badge=document.createElement('button');badge.id='rec-badge';badge.setAttribute('data-norec','');badge.hidden=true;badge.onclick=()=>finish();
const dlg=document.createElement('div');dlg.id='rec-panel';dlg.setAttribute('data-norec','');dlg.hidden=true;
const choice=(k,v,l)=>`<button data-k="${k}" data-v="${v}">${l}</button>`;
dlg.innerHTML=`<div class="rh"><b>Record the screen</b><button id="rec-close" aria-label="Close">Close</button></div>
<div class="rl">Type</div><div>${choice('mode','live','Live: what I do')}${choice('mode','loop','360° loop')}</div>
<div class="rl">Length</div><div>${choice('seconds',3,'3 s')}${choice('seconds',6,'6 s')}${choice('seconds',10,'10 s')}${choice('seconds',0,'Until stop')}</div>
<div class="rl">Width</div><div>${choice('width',720,'720 px')}${choice('width',960,'960 px')}${choice('width',1280,'1280 px')}</div>
<div class="rl">Smoothness</div><div>${choice('fps',8,'8 fps')}${choice('fps',10,'10 fps')}${choice('fps',15,'15 fps')}</div>
<p id="rec-help"></p><div><button id="rec-go">● Start recording</button><button id="rec-png">Take a still (PNG)</button></div>
<p id="rec-status" role="status"></p><div id="rec-out"></div><button id="rec-save" hidden>Save GIF</button>`;
document.querySelector('header').insertBefore(btn,document.querySelector('.counter'));document.body.append(badge,dlg);
const $r=id=>dlg.querySelector('#'+id);
function marks(){dlg.querySelectorAll('[data-k]').forEach(b=>{b.setAttribute('aria-pressed',String(R[b.dataset.k])===b.dataset.v);b.disabled=R.mode==='loop'&&b.dataset.k==='seconds'&&b.dataset.v==='0'});
  $r('rec-help').textContent=R.mode==='live'?'Records the whole interface while you use it. Press Stop at any time. GIFs have no sound.':'The camera turns once around the model on the current tab. Controls stay on screen. GIFs have no sound.'}
function open(){dlg.hidden=false;marks();$r('rec-go').disabled=R.busy}
function close(){dlg.hidden=true}
dlg.querySelectorAll('[data-k]').forEach(b=>b.onclick=()=>{const k=b.dataset.k;R[k]=k==='mode'?b.dataset.v:+b.dataset.v;if(R.mode==='loop'&&!R.seconds)R.seconds=6;marks()});
btn.onclick=()=>dlg.hidden?open():close();$r('rec-close').onclick=close;$r('rec-go').onclick=begin;$r('rec-png').onclick=still;$r('rec-save').onclick=save;
window.recorder={R,snapshot,begin,finish,still,encodeGIF,work};
})();
