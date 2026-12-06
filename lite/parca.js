// Akvaria Lite: parçalı (hareketli yüzgeçli) balık çizimi.
// deneme/parcali.html motorunun oyuna uyarlanmış hali: parçalar (gövde, kuyruk, yüzgeçler, göz) deneme/turler.json ve
// deneme/<klasör>/*.webp dosyalarından yüklenir, WebGL2 ile ayrı bir tuvalde esnetilerek çizilir, sonra oyunun tuvaline konur.
// Balığın yeri, yönü, hızı ve eğimi oyundan gelir (f.x, f.y, f.dir, f.fs, f.sn, f.ang); yüzgeç ve kuyruk hareketi buradan.
// Parçası olmayan tür ve mutasyonlar eskisi gibi tek resimle çizilir.
(function(){"use strict";
// türlerin hareket profilleri (deneme/parcali.html MPS ile aynı)
const BASE={
 koi:{sp:1,freq:1,amp:1,stiff:1,tail:1,fin:1.5,pect:1,pectA:1},
 ytang:{sp:1.1,freq:1.1,amp:.75,stiff:.55,tail:.8,fin:.7,pect:1.7,pectA:1.3},
 btang:{sp:1.15,freq:1.1,amp:.75,stiff:.55,tail:.8,fin:.7,pect:1.7,pectA:1.3},
 angel:{sp:.8,freq:.9,amp:.7,stiff:.5,tail:.9,fin:.9,pect:1.4,pectA:1.2},
 discus:{sp:.6,freq:.8,amp:.6,stiff:.3,tail:1,fin:.8,pect:1.6,pectA:1.3},
 clown:{sp:.8,freq:1.7,amp:.85,stiff:.85,tail:1.1,fin:.9,pect:2,pectA:1.4},
 neon:{sp:1.8,freq:1.9,amp:.9,stiff:1,tail:.9,fin:.6,pect:1.5,pectA:1},
 danio:{sp:2,freq:2,amp:.95,stiff:1,tail:.9,fin:.6,pect:1.5,pectA:1},
 guppy:{sp:1.4,freq:1.8,amp:.9,stiff:1,tail:1.7,fin:1.2,pect:1.6,pectA:1},
 betta:{sp:.55,freq:.8,amp:.7,stiff:.9,tail:1.9,fin:2.3,pect:2.2,pectA:1.2},
 napo:{sp:.7,freq:.75,amp:.6,stiff:.45,tail:.9,fin:.8,pect:1.5,pectA:1.5},
 gold:{sp:.55,freq:.9,amp:.8,stiff:.7,tail:1.7,fin:1.8,pect:1.7,pectA:1.3}};
const OVR={gold:{fk:.3,tg:.25,tail:1.1},ytang:{fk:.4},btang:{fk:.12},
 betta:{betta:1,kumas:1,kum:1,kw:2.4,lagK:1,fanC:[700,490],tq:.15,bw:.45,sp:.75,freq:.6,amp:.3,stiff:.6,pect:3.4,pectA:1.1,fk:0,tg:0,tail:.4,gillC:[1120,545]}};
const OVR_ALB={betta:{fanC:[700,627],gillC:[1120,682]}};
function mpOf(key){if(key==="koi"||key==="koi_albino")return BASE.koi;if(key==="napo"||key==="o_napo_albino")return BASE.napo;
 const b=key.replace(/^o_/,"").replace(/_albino$/,""),B=BASE[b]||BASE.koi,m=Object.assign({},B,{pectA:Math.min(.75,(B.pectA||1)*.6)});
 Object.assign(m,OVR[b]||{});if(/_albino$/.test(key)&&OVR_ALB[b])Object.assign(m,OVR_ALB[b]);return m}
// oyundaki tür → parça adı (Koi ve Napolyon denemede elle hazırlanan hâlleriyle)
function keyOf(sid,mu){if(mu&&mu!=="albino")return null;const k=sid==="koi"?(mu?"koi_albino":"koi"):sid==="napo"?(mu?"o_napo_albino":"napo"):"o_"+sid+(mu?"_albino":"");return J&&J[k]?k:null}

let J=null,gl=null,cv=null,pr=null,aL,uL,ML,DL,dead=false;let GLS=1024,TS=.75;
function init(){if(gl||dead)return!!gl;try{cv=document.createElement("canvas");cv.width=cv.height=GLS;gl=cv.getContext("webgl2",{premultipliedAlpha:true,antialias:false,alpha:true,preserveDrawingBuffer:false,powerPreference:"high-performance"});if(!gl){dead=true;return false}
 const sh=(t,s)=>{const x=gl.createShader(t);gl.shaderSource(x,s);gl.compileShader(x);if(!gl.getShaderParameter(x,gl.COMPILE_STATUS))throw gl.getShaderInfoLog(x);return x};
 pr=gl.createProgram();gl.attachShader(pr,sh(gl.VERTEX_SHADER,"#version 300 es\nin vec2 a;in vec2 u;uniform mat3 M;out vec2 v;void main(){vec3 p=M*vec3(a,1.);gl_Position=vec4(p.xy,0.,1.);v=u;}"));
 gl.attachShader(pr,sh(gl.FRAGMENT_SHADER,"#version 300 es\nprecision mediump float;in vec2 v;uniform sampler2D T;uniform float D;out vec4 o;void main(){vec4 c=texture(T,v);c.rgb*=D;o=c;}"));
 gl.linkProgram(pr);gl.useProgram(pr);aL=gl.getAttribLocation(pr,"a");uL=gl.getAttribLocation(pr,"u");ML=gl.getUniformLocation(pr,"M");DL=gl.getUniformLocation(pr,"D");
 gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
 cv.addEventListener("webglcontextlost",e=>{e.preventDefault();dead=true;gl=null});return true}catch(e){dead=true;gl=null;return false}}
fetch("deneme/turler.json").then(r=>r.json()).then(x=>{J=x}).catch(()=>{});

// parça resmi: ayarlardaki Çözünürlük seçeneğine göre (Yüksek %75, Orta %55, Düşük %40 boyutta) yüklenir; ekranda balık en fazla birkaç yüz piksel olduğundan fark görünmez (ağ koordinatları resmin asıl boyuna göre kalır)
const TEX={};
function tex(dir,name){const key=dir+"/"+name,tk=key+"|"+TS;if(TEX[tk])return TEX[tk];
 return TEX[tk]=new Promise((res,rej)=>{const im=new Image();im.onload=()=>{try{const w=Math.max(2,Math.round(im.width*TS)),h=Math.max(2,Math.round(im.height*TS)),c=document.createElement("canvas");c.width=w;c.height=h;c.getContext("2d").drawImage(im,0,0,w,h);
  const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,c);gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  res({t,w:im.width,h:im.height})}catch(e){rej(e)}};im.onerror=rej;im.src="deneme/"+key+".webp"})}
const SP={};// key → {X, MP, ok, bb}
function load(key){const sk=key+"|"+TS;if(SP[sk])return SP[sk];const X=JSON.parse(JSON.stringify(J[key])),o=SP[sk]={X,MP:mpOf(key),ok:false};
 Promise.all(X.O.map(n=>{const r=X.R[n];
  // ağ seyreltme: oyunda balık küçük göründüğü için deneme sayfasındaki sık ağın %60'ı yeterli (ışın ayarı olan yüzgeçler hariç)
  if(!r.qd&&!r.cf&&r.k!=="eye"&&r.k!=="pupil")r.g=[Math.max(3,Math.round(r.g[0]*.6)),Math.max(3,Math.round(r.g[1]*.6))];
  return tex(X.dir,r.src||n).then(T=>{r.tex=T.t;r.w=T.w;r.h=T.h;
  const [gx,gy]=r.g,n1=(gx+1)*(gy+1),B=new Float32Array(n1*2),U=new Float32Array(n1*2),c=Math.cos(r.r||0),s=Math.sin(r.r||0);let k=0;
  for(let j=0;j<=gy;j++)for(let i=0;i<=gx;i++){const px=i/gx*r.w;let py=j/gy*r.h;if(r.taper){const [x0,x1,f,cy]=r.taper,q=Math.max(0,Math.min(1,(px-x0)/(x1-x0))),e=q*q*(3-2*q);py=cy+(py-cy)*(1+(f-1)*e)}const lx=(px-r.p[0])*r.s,ly=(py-r.p[1])*r.s;B[k]=r.at[0]+lx*c-ly*s;B[k+1]=r.at[1]+lx*s+ly*c;
   if(r.cf){let oo,w;if(r.k==="tail"){oo=r.cf[j];w=1-(gx-i)/gx/.45}else if(r.k==="top"){oo=r.cf[i];w=1-(gy-j)/gy/.5}else{oo=r.cf[i];w=1-j/gy/.5}if(oo&&w>0){w=w*w*(3-2*w);B[k]+=oo[0]*w;B[k+1]+=oo[1]*w}}U[k]=i/gx;U[k+1]=j/gy;k+=2}
  const I=[];for(let j=0;j<gy;j++)for(let i=0;i<gx;i++){const a=j*(gx+1)+i,b=a+1,cc=a+gx+1,d=cc+1;I.push(a,b,cc,b,d,cc)}
  const Qd=new Float32Array(n1);for(let j=0;j<=gy;j++)for(let i=0;i<=gx;i++)Qd[j*(gx+1)+i]=r.k==="tail"?(gx-i)/gx:r.k==="top"?(gy-j)/gy:j/gy;
  if(r.qd&&r.qd.length===n1)for(let q=0;q<n1;q++)Qd[q]=r.qd[q];r.Qd=Qd;r.FH=(r.k==="tail"?r.w:r.h)*r.s;
  r.B=B;r.P=new Float32Array(n1*2);r.n=I.length;r.len=Math.max(r.w,r.h)*r.s;
  r.vao=gl.createVertexArray();gl.bindVertexArray(r.vao);
  r.pb=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,r.pb);gl.bufferData(gl.ARRAY_BUFFER,r.P,gl.DYNAMIC_DRAW);gl.enableVertexAttribArray(aL);gl.vertexAttribPointer(aL,2,gl.FLOAT,false,0,0);
  r.ub=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,r.ub);gl.bufferData(gl.ARRAY_BUFFER,U,gl.STATIC_DRAW);gl.enableVertexAttribArray(uL);gl.vertexAttribPointer(uL,2,gl.FLOAT,false,0,0);
  r.ib=gl.createBuffer();gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,r.ib);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(I),gl.STATIC_DRAW);gl.bindVertexArray(null)})}))
 .then(()=>{// balığın durgun hâlinin sınırları: oyundaki resmin kapladığı alana denk gelir (genişlik = balığın oyundaki eni)
  let x0=1e9,x1=-1e9,y0=1e9,y1=-1e9;for(const n of X.O){const r=X.R[n];if(r.k==="eye"||r.k==="pupil")continue;const B=r.B;for(let k=0;k<B.length;k+=2){x0=Math.min(x0,B[k]);x1=Math.max(x1,B[k]);y0=Math.min(y0,B[k+1]);y1=Math.max(y1,B[k+1])}}
  const hw=(x1-x0)/2,hh=(y1-y0)/2;o.bb={cx:(x0+x1)/2,cy:(y0+y1)/2,len:x1-x0,Ex:hw*1.12+hh*.25,Ey:hh*1.2+hw*.45};o.ok=!!(X.R.govde&&X.R.kuyruk&&X.R.goz)})
 .catch(()=>{o.bad=true});return o}

// ---------- Hareket alanı (deneme/parcali.html field() ile aynı): bütün parçalar aynı alandan geçer, birlikte esner
const sm=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t)};let X_=null,MP=null;
function field(r,X,Y,S,vi){const SPc=X_,qd=vi!=null&&r.Qd?r.Qd[vi]:-1;const HEAD=SPc.head,TIP=SPc.tip,LEN=HEAD-TIP,u=Math.max(0,Math.min(1,(HEAD-X)/LEN)),k=r.k,A=S.amp,ph=S.w-5.2*u;
 const env=Math.pow(u,2.3);let dy=A*LEN*.028*MP.stiff*Math.sin(ph)*env+S.bend*LEN*.06*u*u,dx=0;
 const t0=SPc.R.kuyruk.at[0]+10,tq=sm(t0,TIP,X);dx+=(t0-X)*.28*(MP.tq??1)*Math.min(1,A*1.4)*Math.pow(Math.sin(ph),2)*tq;dy+=A*LEN*.022*Math.sin(ph-1.0)*tq*tq;
 if(k==="tail"){const q=sm(t0,TIP+30,X);dy+=(A*10+3)*MP.tail*Math.sin(S.w*.9-1.7-(SPc.cy-Y)/80)*q*q;if(qd>=0){const c=r.at[1];dy+=(c-Y)*.2*(MP.tg??1)*(1-S.tsp)*qd*qd}}
 if((k==="top"||k==="anal"||k==="pelv")&&qd>=0){const o=qd*r.FH,FN=MP.fin,er=1-S.fold,wv=S.w*.85-qd*2.3-X/110,ra=(.35+.65*er)*FN;
  dx+=((-5-8*A)*Math.sin(wv)*ra-S.spd*18)*qd*qd;dy+=(k==="top"?-1:1)*(3+3*A)*ra*Math.sin(wv+.8)*qd*qd;
  const f=S.fold*(MP.fk??1);dx-=o*.62*f;dy+=(k==="top"?1:-1)*o*.5*f;if(S.flare>0)dy+=(k==="top"?-1:1)*o*.12*S.flare}
 if(k==="pect"){const d=Math.max(0,Math.min(1,Math.hypot(X-r.at[0],Y-r.at[1])/r.len)),f=S.f+(r.far?Math.PI*.85:0)-d*1.4;
  const open=1-S.fold,o=.5+.5*Math.sin(f),fx=r.at[0]-X,fy=Y-r.at[1];
  dx+=fx*(.18+.45*S.fold)+fx*.35*open*o;dy+=(-fy*(.45*S.fold+.2*open*o)+7*MP.pectA*open*Math.sin(f+.6))*d;dx*=MP.pectA>1?1+(MP.pectA-1)*.5:1}
 if(k==="fan"&&qd>=0&&MP.fanC){const ax=MP.fanC[0],ay=MP.fanC[1],rx=X-ax,ry=Y-ay,rr=Math.hypot(rx,ry)||1,th=Math.atan2(ry,rx),nx=-ry/rr,ny=rx/rr,q15=Math.pow(qd,1.5);
  const tg=Math.sin(S.cw-qd*3.2+th*1.7)*(9+12*A)*q15*MP.kum+Math.sin(S.cw*2.7+th*23+qd*4)*3.2*qd*qd*qd*(1-.7*S.gfl);
  const rd=Math.sin(S.cw*.6-qd*2.4+th*.9)*6*q15+rr*qd*(S.gfl*.17-S.tsp*.09-S.spd*.07);dx+=nx*tg+rx/rr*rd;dy+=ny*tg+ry/rr*rd}
 if(MP.gillC&&S.gfl>0&&k==="body"){const g=Math.exp(-((X-MP.gillC[0])**2+(Y-MP.gillC[1])**2)/5000)*S.gfl;dy+=g*13;dx+=g*5}
 if(k==="body"){const gx=SPc.R.goz.at[0]-60,g=Math.exp(-((X-gx)**2)/2500)*Math.exp(-((Y-SPc.cy)**2)/12000);dy+=(Y-SPc.cy)*.03*Math.sin(S.b)*g}
 return [dx,dy]}

// ---------- balık başına hareket durumu (oyunun hız ve yön bilgisinden)
const ST=new WeakMap();
function stOf(f){let s=ST.get(f);if(!s){s={w:Math.random()*6,f:Math.random()*6,b:0,cw:0,amp:.1,fold:.4,tsp:0,bend:0,gfl:0,gflHold:0,nextFl:0,look:[0,0],lookT:0,sac:[0,0],last:0,L:null};ST.set(f,s)}return s}
function update(s,f,MPp,now){let dt=s.last?Math.min(.05,(now-s.last)/1000):.016;s.last=now;
 const sn=Math.max(0,Math.min(1,f.sn||0)),to=(f.dir||1)>=0?1:-1,fs=f.fs==null?to:f.fs,e=Math.acos(Math.max(-1,Math.min(1,-fs*to)))/Math.PI,turning=e<.995,fq=MPp.freq;
 s.e=e;s.turning=turning;s.to=to;
 s.w+=dt*(1.5+5*sn*(MPp.bw??1)+(turning?2.5:0))*fq;
 const bT=turning?Math.sin(e*Math.PI)*.9:0;s.bend+=(bT-s.bend)*Math.min(1,dt*8);
 const ampT=(.09+.42*sn+(turning?.22:0))*MPp.amp*(MPp.betta?.6:1);s.amp+=(ampT-s.amp)*Math.min(1,dt*3.5);
 const foldT=turning||sn<.12?0:sn>.45?.75:.3;s.fold+=(foldT-s.fold)*Math.min(1,dt*(foldT<s.fold?5:1.8));
 const tspT=sn>.35||turning?1:0;s.tsp+=(tspT-s.tsp)*Math.min(1,dt*3);s.spd=sn;
 s.f+=dt*(sn<.2?4.2:2.6)*MPp.pect;s.b+=dt*(sn<.2?3:2.2);s.cw+=dt*(MPp.kw||2)*(1+s.gfl*.25);
 if(MPp.betta){if(!s.nextFl)s.nextFl=now+9000+Math.random()*8000;if(now>s.nextFl&&sn<.25){s.gflHold=2.2;s.nextFl=now+16000+Math.random()*14000}
  if(s.gflHold>0){s.gflHold-=dt;s.gfl+=(1-s.gfl)*Math.min(1,dt*2.2);s.fold*=1-Math.min(1,dt*3)}else s.gfl=Math.max(0,s.gfl-dt*.9)}
 if(now>s.lookT){s.lookT=now+500+Math.random()*1600;s.look=[Math.random()*2-1,Math.random()*1.4-.7]}
 s.sac[0]+=(s.look[0]-s.sac[0])*Math.min(1,dt*18);s.sac[1]+=(s.look[1]-s.sac[1])*Math.min(1,dt*18);return dt}

// Toplu çizim (telefonda akıcılık için): karenin başında bu tanktaki bütün parçalı balıklar tek bir büyük tuvale
// yan yana çizilir (pre), sonra her balık sırası gelince oradan oyunun tuvaline kopyalanır (draw).
// Böylece ekran kartı karede bir kez beklenir; her balık için ayrı ayrı beklemez.
let FR=0;
// L: [{f,key,w,ox,oy}] · K: çözünürlük çarpanı
function pre(L,K){if(!init())return;FR++;let x=0,y=0,rowH=0,first=true;const MG=3;
 for(const it of L){const o=load(it.key);if(!o.ok)continue;const bb=o.bb,sc=it.w/bb.len;
  let k1=K;const need=Math.max(2*bb.Ex,2*bb.Ey)*sc*K;if(need>GLS/2)k1=K*GLS/2/need;
  const pw=Math.max(2,Math.ceil(2*bb.Ex*sc*k1)),ph=Math.max(2,Math.ceil(2*bb.Ey*sc*k1));
  // ara tuval 1024 pikselle başlar; balıklar sığmazsa bir sonraki karede 2048 olur
  if(x+pw+2*MG>GLS){x=0;y+=rowH;rowH=0}if(y+ph+2*MG>GLS){if(GLS<2048){GLS=2048;cv.width=cv.height=GLS;FR++}break}
  if(first){first=false;gl.viewport(0,0,GLS,GLS);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);gl.useProgram(pr)}
  gl.viewport(x+MG,y+MG,pw,ph);render(it.f,o,sc,it.ox,it.oy);
  const s=stOf(it.f);s.reg={fr:FR,sx:x+MG,sy:GLS-(y+MG)-ph,pw,ph,Ex:bb.Ex*sc,Ey:bb.Ey*sc,key:it.key};
  x+=pw+2*MG;rowH=Math.max(rowH,ph+2*MG)}
 gl.bindVertexArray(null)}
function render(f,o,sc,ox,oy){const X=o.X,M=o.MP,bb=o.bb,now=performance.now(),s=stOf(f);
 // şekil saniyede en fazla ~30 kez hesaplanır; aradaki karelerde aynı şekil yeni yerinde tekrar çizilir
 if(s.lo===o&&now-(s.lt||0)<30&&VB.get(f)){const m=VB.get(f);gl.uniformMatrix3fv(ML,false,new Float32Array([1/bb.Ex,0,0,0,-1/bb.Ey,0,-bb.cx/bb.Ex,bb.cy/bb.Ey,1]));
  for(const n of X.O){const r=X.R[n],v=m[n];if(!r.B||!v||v.r!==r)continue;gl.bindVertexArray(v.vao);gl.bindTexture(gl.TEXTURE_2D,r.tex);gl.uniform1f(DL,r.dim||1);gl.drawElements(gl.TRIANGLES,r.n,gl.UNSIGNED_SHORT,0)}return}
 s.lo=o;s.lt=now;const dt=update(s,f,M,now);X_=X;MP=M;
 const C0=bb.cx,C1=bb.cy,pitch=f.ang||0,pc=Math.cos(pitch),ps=Math.sin(pitch),to=s.to,from=-to,e=s.e,turning=s.turning;
 const S={w:s.w,f:s.f,b:s.b,amp:s.amp,fold:s.fold,spd:s.spd,bend:s.bend,tsp:s.tsp,flare:s.gfl,cw:s.cw,gfl:s.gfl};
 const dirAt=Xx=>{if(!turning)return to;const u=Math.max(0,Math.min(1,(X.head-Xx)/(X.head-X.tip))),p=Math.max(0,Math.min(1,e*1.2-u*.2)),q=p*p*(3-2*p),d=from*Math.cos(q*Math.PI);return M.kumas?d:Math.abs(d)<.14?.14*Math.sign(d||to):d};
 gl.uniformMatrix3fv(ML,false,new Float32Array([1/bb.Ex,0,0,0,-1/bb.Ey,0,-C0/bb.Ex,C1/bb.Ey,1]));
 const eR=X.R.goz.w*X.R.goz.s,wx0=ox-C0*sc,wy0=oy-C1*sc;
 for(const n of X.O){const r=X.R[n],B=r.B,P=r.P;if(!B)continue;
  if(r.k==="eye"||r.k==="pupil"){const ev=field(X.R.govde,r.at[0],r.at[1],S),ex=r.k==="pupil"?s.sac[0]*eR*.09:0,ey=r.k==="pupil"?s.sac[1]*eR*.07:0,sx=dirAt(r.at[0]);
   for(let k=0;k<B.length;k+=2){const Xx=B[k]+ev[0]+ex-C0,Yy=B[k+1]+ev[1]+ey-C1;P[k]=C0+(Xx*pc-Yy*ps)*sx;P[k+1]=C1+Xx*ps+Yy*pc}}
  else for(let k=0;k<B.length;k+=2){let Xx=B[k],Yy=B[k+1];const sx=dirAt(Xx),v=field(r,Xx,Yy,S,k>>1);Xx+=v[0]-C0;Yy+=v[1]-C1;P[k]=C0+(Xx*pc-Yy*ps)*sx;P[k+1]=C1+Xx*ps+Yy*pc}
  if(M.kumas&&(r.k==="fan"||r.k==="pelv")&&r.Qd){// kumaş ataleti: uçlar balığın hareketini gecikmeyle izler
   const L=s.L||(s.L={});let A=L[n];if(!A||A.length!==P.length){A=L[n]=new Float32Array(P.length);for(let k=0;k<P.length;k+=2){A[k]=P[k]*sc+wx0;A[k+1]=P[k+1]*sc+wy0}}
   for(let k=0;k<P.length;k+=2){const q=r.Qd[k>>1],wx=P[k]*sc+wx0,wy=P[k+1]*sc+wy0;if(q<.02){A[k]=wx;A[k+1]=wy;continue}
    const a=1-Math.exp(-dt*3.4/(Math.pow(q,1.3)*M.lagK));let lx=A[k]+(wx-A[k])*a,ly=A[k+1]+(wy-A[k+1])*a;
    const ddx=lx-wx,ddy=ly-wy,dd=Math.hypot(ddx,ddy),mx=q*sc*260;if(dd>1e-6){const kk=mx*Math.tanh(dd/mx)/dd;lx=wx+ddx*kk;ly=wy+ddy*kk}
    A[k]=lx;A[k+1]=ly;P[k]=(lx-wx0)/sc;P[k+1]=(ly-wy0)/sc}}
  // her balık kendi köşe tamponunu kullanır (aynı türden iki balık aynı tamponu beklemesin)
  const vb=vbOf(f,n,P.length);gl.bindVertexArray(vb.vao);gl.bindBuffer(gl.ARRAY_BUFFER,vb.pb);gl.bufferSubData(gl.ARRAY_BUFFER,0,P);gl.bindTexture(gl.TEXTURE_2D,r.tex);
  if(vb.r!==r){vb.r=r;gl.bindBuffer(gl.ARRAY_BUFFER,r.ub);gl.enableVertexAttribArray(uL);gl.vertexAttribPointer(uL,2,gl.FLOAT,false,0,0);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,r.ib)}
  gl.uniform1f(DL,r.dim||1);gl.drawElements(gl.TRIANGLES,r.n,gl.UNSIGNED_SHORT,0)}}
const VB=new WeakMap();
function vbOf(f,n,len){let m=VB.get(f);if(!m){m={};VB.set(f,m)}let v=m[n];if(!v||v.len!==len){if(v){gl.deleteBuffer(v.pb);gl.deleteVertexArray(v.vao)}v=m[n]={len,r:null,vao:gl.createVertexArray()};gl.bindVertexArray(v.vao);v.pb=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,v.pb);gl.bufferData(gl.ARRAY_BUFFER,len*4,gl.DYNAMIC_DRAW);gl.enableVertexAttribArray(aL);gl.vertexAttribPointer(aL,2,gl.FLOAT,false,0,0)}else gl.bindVertexArray(v.vao);return v}
// ctx: oyunun tuvali, başlangıç noktası balığın ortasında. Bu karede toplu çizimde hazırlanmışsa kopyalar.
function draw(ctx,f,key){const s=ST.get(f),g=s&&s.reg;if(!gl||!g||g.fr!==FR||g.key!==key)return false;
 ctx.drawImage(cv,g.sx,g.sy,g.pw,g.ph,-g.Ex,-g.Ey,2*g.Ex,2*g.Ey);return true}

// key: parçası olan tür/mutasyon için parça adı, yoksa null. ready: parçalar yüklendi mi (yüklenmemişse yüklemeye başlar)
// q: ayarlardaki Çözünürlük seçeneği (0 Yüksek, 1 Orta, 2 Düşük)
window.AKVP={pre,q:i=>{TS=[.75,.55,.4][i]||.75},key:(sid,mu)=>J?keyOf(sid,mu):null,ready:key=>{if(!init())return false;const o=load(key);return o.ok},draw};
})();
