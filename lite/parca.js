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
 // v2: yeni yüzgeç hareketi ve görünüşü (şimdilik sadece Napolyon'da deneniyor; bkz. "v2" geçen yerler)
 napo:{sp:.7,freq:.75,amp:.6,stiff:.45,tail:.9,fin:.8,pect:1.5,pectA:1.5,fk:.15,pq:.4},
 gold:{sp:.55,freq:.9,amp:.8,stiff:.7,tail:1.7,fin:1.8,pect:1.7,pectA:1.3},
 // Işıltı (yılbaşı etkinlik balığı): uzun ipek yüzgeçler yavaş ve geniş dalgalanır; fx: parıltılar
 isilti:{sp:.6,freq:.8,amp:.75,stiff:.6,tail:1.6,fin:1.7,pect:1.6,pectA:1.2}};
const OVR={gold:{fk:.3,tg:.25,tail:1.1},isilti:{fk:.3,fx:1},ytang:{fk:.4,fin:2.2,tail:2.2},btang:{fk:.4,fin:2.2,tail:2.2},
 betta:{betta:1,kumas:1,kum:1,kw:2.4,lagK:1,fanC:[700,490],tq:.15,bw:.45,sp:.75,freq:.6,amp:.3,stiff:.6,pect:3.4,pectA:1.1,fk:0,tg:0,tail:.4,gillC:[385,365]}};
const OVR_ALB={};
const PUPK=1.2;// sürüm 274: gözbebekleri %20 büyük
function mpOf(key){if(key==="koi"||key==="koi_albino")return BASE.koi;if(key==="napo"||key==="o_napo_albino")return BASE.napo;
 let b=key.replace(/^o_/,"").replace(/_albino$/,"");if(/^isilti_/.test(b))b="isilti";const B=BASE[b]||BASE.koi,m=Object.assign({},B,{pectA:Math.min(.75,(B.pectA||1)*.6)});
 Object.assign(m,OVR[b]||{});if(/_albino$/.test(key)&&OVR_ALB[b])Object.assign(m,OVR_ALB[b]);return m}
// oyundaki tür → parça adı (Koi ve Napolyon denemede elle hazırlanan hâlleriyle)
function keyOf(sid,mu,h){if(h){const k="o_"+sid+"_"+mu+"_"+h;return J&&J[k]?k:null}if(mu&&mu!=="albino"){const k="o_"+sid+"_"+mu;return J&&J[k]?k:null}const k=sid==="koi"?(mu?"koi_albino":"koi"):sid==="napo"?(mu?"o_napo_albino":"napo"):"o_"+sid+(mu?"_albino":"");return J&&J[k]?k:null}

let J=null,gl=null,cv=null,pr=null,aL,uL,qL,hL,ML,DL,FML,BFL,LTL,dead=false;let GLS=1024,TS=.75;
function init(){if(gl||dead)return!!gl;try{cv=document.createElement("canvas");cv.width=cv.height=GLS;gl=cv.getContext("webgl2",{premultipliedAlpha:true,antialias:false,alpha:true,preserveDrawingBuffer:false,powerPreference:"high-performance"});if(!gl){dead=true;return false}
 const sh=(t,s)=>{const x=gl.createShader(t);gl.shaderSource(x,s);gl.compileShader(x);if(!gl.getShaderParameter(x,gl.COMPILE_STATUS))throw gl.getShaderInfoLog(x);return x};
 pr=gl.createProgram();gl.attachShader(pr,sh(gl.VERTEX_SHADER,"#version 300 es\nin vec2 a;in vec2 u;in float q;in float h;uniform mat3 M;out vec2 v;out float vq;out float vh;void main(){vec3 p=M*vec3(a,1.);gl_Position=vec4(p.xy,0.,1.);v=u;vq=q;vh=h;}"));
 // FM=1 (v2 yüzgeçleri): q = yüzgeç dibinden (0) ucuna (1) uzaklık.
 //  · kenar temizliği: yarı saydam kenar piksellerinin rengi iç renkten alınır (koyu/açık hale kalmaz)
 //  · ışık geçirgenliği: ince uçlar arkadan ışık alıyormuş gibi hafif parlar (LT: ortam ışığı, bulut geçerken azalır)
 //  · dipte yumuşak geçiş (BF.x) ve uçlarda hafif saydamlık (BF.y)
 gl.attachShader(pr,sh(gl.FRAGMENT_SHADER,`#version 300 es
precision mediump float;in vec2 v;in float vq;in float vh;uniform sampler2D T;uniform float D,FM,LT;uniform vec2 BF;out vec4 o;
void main(){vec4 c=texture(T,v);
 if(FM>.5&&c.a>.004){if(c.a<.97){vec4 m=textureLod(T,v,2.5);if(m.a>.05)c.rgb=mix(c.rgb,min(m.rgb/m.a,vec3(1.))*c.a,(1.-c.a)*.85);}
  float tip=smoothstep(.4,1.,vq);c.rgb=c.rgb*(1.+.28*LT*tip)+vec3(.04,.08,.09)*LT*tip*c.a;
  c*=smoothstep(0.,BF.x,vq)*(1.-BF.y*tip);}
 c.rgb*=D*vh;o=c;}`));
 gl.linkProgram(pr);gl.useProgram(pr);aL=gl.getAttribLocation(pr,"a");uL=gl.getAttribLocation(pr,"u");qL=gl.getAttribLocation(pr,"q");ML=gl.getUniformLocation(pr,"M");DL=gl.getUniformLocation(pr,"D");
 FML=gl.getUniformLocation(pr,"FM");BFL=gl.getUniformLocation(pr,"BF");LTL=gl.getUniformLocation(pr,"LT");gl.vertexAttrib1f(qL,0);hL=gl.getAttribLocation(pr,"h");gl.vertexAttrib1f(hL,1);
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
  // v2: yüzgecin dibinden ucuna uzaklık (Q2; göğüs yüzgecinde bağlantı noktasından uzaklık), dipte gövdenin altına hafif bindirme, esneme sınırı için durgun kenar boyları
  const v2=o.MP.v2&&r.k!=="body"&&r.k!=="eye"&&r.k!=="pupil"&&r.k!=="jaw",Q2=new Float32Array(n1);r.v2=!!v2;
  if(v2){if(r.k==="pect"){let mx=1,sx=0,sy=0;for(let q=0;q<n1;q++){const d=Math.hypot(B[2*q]-r.at[0],B[2*q+1]-r.at[1]);mx=Math.max(mx,d);sx+=B[2*q]-r.at[0];sy+=B[2*q+1]-r.at[1]}
    for(let q=0;q<n1;q++)Q2[q]=Math.hypot(B[2*q]-r.at[0],B[2*q+1]-r.at[1])/mx;r.pl=mx;r.ax=Math.atan2(sy,sx)}
   else{for(let q=0;q<n1;q++)Q2[q]=Qd[q];const sh=6;for(let q=0;q<n1;q++){if(r.k==="top")B[2*q+1]+=sh;else if(r.k==="tail")B[2*q]+=sh;else B[2*q+1]-=sh}}
   const E=[];for(let j=0;j<=gy;j++)for(let i=0;i<=gx;i++){const a=j*(gx+1)+i;if(i<gx)E.push(a,a+1,Math.hypot(B[2*a+2]-B[2*a],B[2*a+3]-B[2*a+1]));if(j<gy){const b=a+gx+1;E.push(a,b,Math.hypot(B[2*b]-B[2*a],B[2*b+1]-B[2*a+1]))}}r.E=E}
  r.Q2=Q2;r.qb=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,r.qb);gl.bufferData(gl.ARRAY_BUFFER,Q2,gl.STATIC_DRAW);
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
 if(k==="tail"){const q=sm(t0,TIP+30,X);dy+=(A*10+3)*MP.tail*Math.sin(S.w*.9-1.7-(SPc.cy-Y)/80)*q*q;if(qd>=0){const c=r.at[1];dy+=(c-Y)*.2*(MP.tg??1)*(1-S.tsp)*qd*qd}
  // v2 kaşıklama: kuyruğun üst ve alt kenarı ortadan önce ve daha geniş salınır, arka kenar çanak gibi kıvrılır
  if(MP.v2&&qd>=0){const yn=(Y-r.at[1])/(r.h*r.s*.5);dx+=-(5+12*A)*MP.tail*Math.sin(S.w*.9-.9)*yn*yn*qd*qd;dy+=(2+5*A)*MP.tail*Math.sin(S.w*.9-.4)*yn*Math.abs(yn)*qd*qd}}
 if(MP.v2&&(k==="top"||k==="anal"||k==="pelv")&&qd>=0){
  // v2 yüzgeç ışınları: her ışın dibinden döner (boyu uzamaz); dalga baştan kuyruğa doğru ışından ışına gecikerek ilerler;
  // hızlandıkça ışınlar geriye yatar ve yüzgeç biraz katlanır
  const o=qd*r.FH,er=1-S.fold,fk=MP.fk??1,sg=k==="top"?-1:1;
  const th=(.15+.10*A)*MP.fin*(.35+.65*er)*Math.sin(S.w*.85-(SPc.head-X)/80-qd*.9)+S.fold*fk*.6+S.spd*.15;
  const oo=o*(1-.2*S.fold*fk);dx+=-oo*Math.sin(th);dy+=sg*(oo*Math.cos(th)-o);return [dx,dy]}
 if(MP.v2&&k==="pect"){
  // v2 göğüs yüzgeci kürek çeker: itişte açık geriye süpürür, dönüşte kenarı öne gelecek şekilde daralarak (bıçaklama) geri gelir;
  // ışınlar üst kenardan alta gecikmeyle hareket eder; hızlı yüzerken gövdeye yatar
  const rx=X-r.at[0],ry=Y-r.at[1],d=Math.min(1,Math.hypot(rx,ry)/r.pl),ray=Math.sin(Math.atan2(ry,rx)-r.ax),open=1-S.fold;
  const ph=S.f+(r.far?Math.PI*.85:0)-d*1.1-ray*.9,am=(S.spd<.2?.26:.16)*Math.min(1.3,MP.pectA)*open;
  const th=am*Math.sin(ph)-S.fold*.55,c=Math.cos(th),s=Math.sin(th);let nx=rx*c-ry*s,ny=rx*s+ry*c;
  const ac=Math.cos(r.ax+th),as=Math.sin(r.ax+th),pa=nx*ac+ny*as,pp=-nx*as+ny*ac,fe=1-.45*open*Math.max(0,-Math.cos(ph))-.4*S.fold;
  nx=pa*ac-pp*fe*as;ny=pa*as+pp*fe*ac;return [dx+nx-rx,dy+ny-ry]}
 if((k==="top"||k==="anal"||k==="pelv")&&qd>=0){const o=qd*r.FH,FN=MP.fin,er=1-S.fold,wv=S.w*.85-qd*2.3-X/110,ra=(.35+.65*er)*FN;
  dx+=((-5-8*A)*Math.sin(wv)*ra-S.spd*18)*qd*qd;dy+=(k==="top"?-1:1)*(3+3*A)*ra*Math.sin(wv+.8)*qd*qd;
  const f=S.fold*(MP.fk??1);dx-=o*.62*f;dy+=(k==="top"?1:-1)*o*.5*f;if(S.flare>0)dy+=(k==="top"?-1:1)*o*.12*S.flare}
 if(k==="pect"){const d=Math.max(0,Math.min(1,Math.hypot(X-r.at[0],Y-r.at[1])/r.len)),f=S.f+(r.far?Math.PI*.85:0)-d*1.4;
  const open=1-S.fold,o=.5+.5*Math.sin(f),fx=r.at[0]-X,fy=Y-r.at[1];
  dx+=fx*(.18+.45*S.fold)+fx*.35*open*o;dy+=(-fy*(.45*S.fold+.2*open*o)+7*MP.pectA*open*Math.sin(f+.6))*d;dx*=MP.pectA>1?1+(MP.pectA-1)*.5:1;if(MP.pq!=null)dx*=MP.pq}
 if(k==="fan"&&qd>=0&&MP.fanC){const ax=MP.fanC[0],ay=MP.fanC[1],rx=X-ax,ry=Y-ay,rr=Math.hypot(rx,ry)||1,th=Math.atan2(ry,rx),nx=-ry/rr,ny=rx/rr,q15=Math.pow(qd,1.5);
  const tg=Math.sin(S.cw-qd*3.2+th*1.7)*(9+12*A)*q15*MP.kum+Math.sin(S.cw*2.7+th*23+qd*4)*3.2*qd*qd*qd*(1-.7*S.gfl);
  const rd=Math.sin(S.cw*.6-qd*2.4+th*.9)*6*q15+rr*qd*(S.gfl*.17-S.tsp*.09-S.spd*.07);dx+=nx*tg+rx/rr*rd;dy+=ny*tg+ry/rr*rd}
 if(MP.gillC&&S.gfl>0&&k==="body"){const g=Math.exp(-((X-MP.gillC[0])**2+(Y-MP.gillC[1])**2)/5000)*S.gfl;dy+=g*13;dx+=g*5}
 // alt çene: ağız köşesinden (r.at) döner; S.mo açıklık (radyan). Kapalıyken gövdedeki ağız içini örter
 if(k==="jaw"&&S.mo){const hx=r.hinge?r.hinge[0]:r.at[0],hy=r.hinge?r.hinge[1]:r.at[1],rx=X-hx,ry=Y-hy,c=Math.cos(S.mo),sn=Math.sin(S.mo);dx+=rx*c-ry*sn-rx;dy+=rx*sn+ry*c-ry;return [dx,dy]}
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
 // ağız: dururken kapalı, arada bir çok hafif aralanır; yem yerken (oyundaki f.gulp) büyük açılır
 s.br=(s.br||Math.random()*6)+dt*(1.3+.8*sn);const moT=f.gulp>0?.42*Math.sin(Math.PI*Math.max(0,Math.min(1,1-f.gulp/.24))):.05*Math.pow(Math.max(0,Math.sin(s.br*.5)),10);s.mo=(s.mo||0)+(moT-(s.mo||0))*Math.min(1,dt*(f.gulp>0?22:6));
 s.sac[0]+=(s.look[0]-s.sac[0])*Math.min(1,dt*18);s.sac[1]+=(s.look[1]-s.sac[1])*Math.min(1,dt*18);return dt}

// Toplu çizim (telefonda akıcılık için): karenin başında bu tanktaki bütün parçalı balıklar tek bir büyük tuvale
// yan yana çizilir (pre), sonra her balık sırası gelince oradan oyunun tuvaline kopyalanır (draw).
// Böylece ekran kartı karede bir kez beklenir; her balık için ayrı ayrı beklemez.
let FR=0;
// L: [{f,key,w,ox,oy}] · K: çözünürlük çarpanı
function pre(L,K){if(!init())return;FR++;try{LTV=window.AKVSU?Math.max(.3,1-AKVSU.st.dim*3):1}catch(e){LTV=1}let x=0,y=0,rowH=0,first=true;const MG=3;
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
  for(const n of X.O){const r=X.R[n],v=m[n];if(!r.B||!v||v.r!==r)continue;gl.bindVertexArray(v.vao);gl.bindTexture(gl.TEXTURE_2D,r.tex);uni(r);gl.drawElements(gl.TRIANGLES,r.n,gl.UNSIGNED_SHORT,0)}return}
 s.lo=o;s.lt=now;const dt=update(s,f,M,now);X_=X;MP=M;
 const C0=bb.cx,C1=bb.cy,pitch=f.ang||0,pc=Math.cos(pitch),ps=Math.sin(pitch),to=s.to,from=-to,e=s.e,turning=s.turning;
 const S={mo:s.mo||0,w:s.w,f:s.f,b:s.b,amp:s.amp,fold:s.fold,spd:s.spd,bend:s.bend,tsp:s.tsp,flare:s.gfl,cw:s.cw,gfl:s.gfl};
 // v2 dönüş: baş önce döner, gövde ve kuyruk sırayla izler (C dönüşü); yön sıçramadan sürekli değişir, böylece kuyruk ve sırt yüzgeci dönüşte keskin bir çizgiye ezilmez
 const yH=(X.R.govde.h||1000)*(X.R.govde.s||1)*.5,dirAt=M.v2?(Xx,Yy)=>{if(!turning)return to;const u=Math.max(0,Math.min(1,(X.head-Xx)/(X.head-X.tip))),yn=Yy==null?0:(Yy-X.cy)/yH,p=Math.max(0,Math.min(1,e*1.5-u*.4-.1*Math.min(1,yn*yn))),q=p*p*(3-2*p);return from*Math.cos(q*Math.PI)}:Xx=>{if(!turning)return to;const u=Math.max(0,Math.min(1,(X.head-Xx)/(X.head-X.tip))),p=Math.max(0,Math.min(1,e*1.2-u*.2)),q=p*p*(3-2*p),d=from*Math.cos(q*Math.PI);return M.kumas?d:Math.abs(d)<.14?.14*Math.sign(d||to):d};
 gl.uniformMatrix3fv(ML,false,new Float32Array([1/bb.Ex,0,0,0,-1/bb.Ey,0,-C0/bb.Ex,C1/bb.Ey,1]));
 const eR=X.R.goz.w*X.R.goz.s,wx0=ox-C0*sc,wy0=oy-C1*sc;
 for(const n of X.O){const r=X.R[n],B=r.B,P=r.P;if(!B)continue;
  if(r.k==="eye"||r.k==="pupil"){const ev=field(X.R.govde,r.at[0],r.at[1],S),ex=r.k==="pupil"?s.sac[0]*eR*.09:0,ey=r.k==="pupil"?s.sac[1]*eR*.07:0,sx=dirAt(r.at[0],r.at[1]);
   const pk=r.k==="pupil"?PUPK:1;for(let k=0;k<B.length;k+=2){const Xx=r.at[0]+(B[k]-r.at[0])*pk+ev[0]+ex-C0,Yy=r.at[1]+(B[k+1]-r.at[1])*pk+ev[1]+ey-C1;P[k]=C0+(Xx*pc-Yy*ps)*sx;P[k+1]=C1+Xx*ps+Yy*pc}}
  else if(r.v2){// v2 yüzgeç: önce şekil (balığın kendi düzleminde), sonra esneme sınırı, sonra dönüş/eğim, en son yaylı gecikme
   const L=r.L||(r.L=new Float32Array(B.length));for(let k=0;k<B.length;k+=2){const v=field(r,B[k],B[k+1],S,k>>1);L[k]=B[k]+v[0];L[k+1]=B[k+1]+v[1]}
   limit(r,L);for(let k=0;k<B.length;k+=2){const sx=dirAt(B[k],B[k+1]),Xx=L[k]-C0,Yy=L[k+1]-C1;P[k]=C0+(Xx*pc-Yy*ps)*sx;P[k+1]=C1+Xx*ps+Yy*pc}
   spring(s,n,r,P,sc,wx0,wy0,dt)}
  else for(let k=0;k<B.length;k+=2){let Xx=B[k],Yy=B[k+1];const sx=dirAt(Xx,Yy),v=field(r,Xx,Yy,S,k>>1);Xx+=v[0]-C0;Yy+=v[1]-C1;P[k]=C0+(Xx*pc-Yy*ps)*sx;P[k+1]=C1+Xx*ps+Yy*pc}
  if(M.kumas&&(r.k==="fan"||r.k==="pelv")&&r.Qd){// kumaş ataleti: uçlar balığın hareketini gecikmeyle izler
   const L=s.L||(s.L={});let A=L[n];if(!A||A.length!==P.length){A=L[n]=new Float32Array(P.length);for(let k=0;k<P.length;k+=2){A[k]=P[k]*sc+wx0;A[k+1]=P[k+1]*sc+wy0}}
   for(let k=0;k<P.length;k+=2){const q=r.Qd[k>>1],wx=P[k]*sc+wx0,wy=P[k+1]*sc+wy0;if(q<.02){A[k]=wx;A[k+1]=wy;continue}
    const a=1-Math.exp(-dt*3.4/(Math.pow(q,1.3)*M.lagK));let lx=A[k]+(wx-A[k])*a,ly=A[k+1]+(wy-A[k+1])*a;
    const ddx=lx-wx,ddy=ly-wy,dd=Math.hypot(ddx,ddy),mx=q*sc*260;if(dd>1e-6){const kk=mx*Math.tanh(dd/mx)/dd;lx=wx+ddx*kk;ly=wy+ddy*kk}
    A[k]=lx;A[k+1]=ly;P[k]=(lx-wx0)/sc;P[k+1]=(ly-wy0)/sc}}
  // her balık kendi köşe tamponunu kullanır (aynı türden iki balık aynı tamponu beklemesin)
  const vb=vbOf(f,n,P.length);gl.bindVertexArray(vb.vao);gl.bindBuffer(gl.ARRAY_BUFFER,vb.pb);gl.bufferSubData(gl.ARRAY_BUFFER,0,P);
  if(M.v2)shade(vb,r,B,dirAt,turning);gl.bindTexture(gl.TEXTURE_2D,r.tex);
  if(vb.r!==r){vb.r=r;gl.bindBuffer(gl.ARRAY_BUFFER,r.ub);gl.enableVertexAttribArray(uL);gl.vertexAttribPointer(uL,2,gl.FLOAT,false,0,0);
   gl.bindBuffer(gl.ARRAY_BUFFER,r.qb);gl.enableVertexAttribArray(qL);gl.vertexAttribPointer(qL,1,gl.FLOAT,false,0,0);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,r.ib)}
  uni(r);gl.drawElements(gl.TRIANGLES,r.n,gl.UNSIGNED_SHORT,0)}if(M.fx)fxCap(s,X,C0,C1)}
// v2 dönüş gölgesi: dönüşte yandan değil kenardan görünen kısım (yön ≈ 0) koyulaşır; kıvrım çizgisi keskin bir kesik değil, ışıktan uzaklaşan yuvarlak bir gövde gibi görünür
function shade(vb,r,B,dirAt,turning){const n=B.length>>1;if(!vb.sb){vb.sb=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,vb.sb);gl.bufferData(gl.ARRAY_BUFFER,n*4,gl.DYNAMIC_DRAW);gl.enableVertexAttribArray(hL);gl.vertexAttribPointer(hL,1,gl.FLOAT,false,0,0);vb.sh=-1}
 if(!turning&&vb.sh===0)return;const H=vb.H||(vb.H=new Float32Array(n));
 if(turning){const one=r.k==="eye"||r.k==="pupil";for(let i=0;i<n;i++){const d=Math.abs(one?dirAt(r.at[0],r.at[1]):dirAt(B[2*i],B[2*i+1])),t=Math.min(1,d/.5);H[i]=.5+.5*t*t*(3-2*t)}}else H.fill(1);
 vb.sh=turning?1:0;gl.bindBuffer(gl.ARRAY_BUFFER,vb.sb);gl.bufferSubData(gl.ARRAY_BUFFER,0,H)}
// parçanın boyama ayarları (v2 yüzgeçlerinde kenar temizliği, ışık geçirgenliği, dipte yumuşak geçiş, uçta saydamlık)
let LTV=1;
function uni(r){gl.uniform1f(DL,r.dim||1);if(r.v2){gl.uniform1f(FML,1);gl.uniform2f(BFL,r.k==="pect"?.14:.07,r.k==="pect"?.1:.18);gl.uniform1f(LTL,LTV)}else gl.uniform1f(FML,0)}
// v2 esneme sınırı: yüzgeç ağındaki hiçbir kenar durgun boyunun %80'inden kısa, %120'sinden uzun olamaz (dipteki noktalar sabit kalır, düzeltmeyi uçtakiler yapar)
function limit(r,L){const E=r.E,Q=r.Q2;for(let it=0;it<2;it++)for(let e=0;e<E.length;e+=3){const a=E[e],b=E[e+1],R=E[e+2],ax=L[2*a],ay=L[2*a+1],dx=L[2*b]-ax,dy=L[2*b+1]-ay,l=Math.hypot(dx,dy)||1e-6,t=Math.max(R*.8,Math.min(R*1.2,l));
 if(t===l)continue;const wa=Q[a]+.02,wb=Q[b]+.02,w=wa+wb,c=(l-t)/l;L[2*a]+=dx*c*wa/w;L[2*a+1]+=dy*c*wa/w;L[2*b]-=dx*c*wb/w;L[2*b+1]-=dy*c*wb/w}}
// v2 yaylı gecikme: yüzgeç uçları balığın hareketini yay gibi geriden izler, dönüşte savrulup yerine oturur (dip sabit, etki uca doğru artar)
function spring(s,n,r,P,sc,wx0,wy0,dt){const G=s.G||(s.G={});let g=G[n];const N=P.length,Q=r.Q2;
 if(!g||g.A.length!==N){g=G[n]={A:new Float32Array(N),V:new Float32Array(N)};for(let k=0;k<N;k+=2){g.A[k]=P[k]*sc+wx0;g.A[k+1]=P[k+1]*sc+wy0}return}
 const K=60,Cd=2*.32*Math.sqrt(K),mx=Math.max(2,(r.k==="pect"?r.pl:r.FH)*sc*.2),A=g.A,V=g.V;
 for(let k=0;k<N;k+=2){const tx=P[k]*sc+wx0,ty=P[k+1]*sc+wy0;let ax=A[k],ay=A[k+1];
  if(Math.abs(tx-ax)+Math.abs(ty-ay)>mx*8){A[k]=tx;A[k+1]=ty;V[k]=V[k+1]=0;continue}// ışınlanma (yeni tank, kenardan geçiş): sıfırla
  V[k]+=(K*(tx-ax)-Cd*V[k])*dt;V[k+1]+=(K*(ty-ay)-Cd*V[k+1])*dt;ax+=V[k]*dt;ay+=V[k+1]*dt;
  const ddx=ax-tx,ddy=ay-ty,dd=Math.hypot(ddx,ddy);if(dd>mx){const kk=mx*Math.tanh(dd/mx)/dd;ax=tx+ddx*kk;ay=ty+ddy*kk}
  A[k]=ax;A[k+1]=ay;const w=Math.pow(Q[k>>1],1.3);P[k]=(tx+(ax-tx)*w-wx0)/sc;P[k+1]=(ty+(ay-ty)*w-wy0)/sc}}
const VB=new WeakMap();
function vbOf(f,n,len){let m=VB.get(f);if(!m){m={};VB.set(f,m)}let v=m[n];if(!v||v.len!==len){if(v){gl.deleteBuffer(v.pb);gl.deleteVertexArray(v.vao)}v=m[n]={len,r:null,vao:gl.createVertexArray()};gl.bindVertexArray(v.vao);v.pb=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,v.pb);gl.bufferData(gl.ARRAY_BUFFER,len*4,gl.DYNAMIC_DRAW);gl.enableVertexAttribArray(aL);gl.vertexAttribPointer(aL,2,gl.FLOAT,false,0,0)}else gl.bindVertexArray(v.vao);return v}
// ctx: oyunun tuvali, başlangıç noktası balığın ortasında. Bu karede toplu çizimde hazırlanmışsa kopyalar.
function draw(ctx,f,key){const s=ST.get(f),g=s&&s.reg;if(!gl||!g||g.fr!==FR||g.key!==key)return false;
 ctx.drawImage(cv,g.sx,g.sy,g.pw,g.ph,-g.Ex,-g.Ey,2*g.Ex,2*g.Ey);if(s.fxA){const o=SP[key+"|"+TS];if(o&&o.MP.fx&&o.bb)fxDraw(ctx,s,g.Ex/o.bb.Ex)}return true}
// Parıltılar (profilinde fx olan türler: Işıltı ve albino hâli Kar). Ayar türün parça kaydındaki "fx" adından (yoksa isilti):
// G parlak taşlar, K desenler (gövde resminde), D toz noktası, S sırttaki yıldız (sırt yüzgecinde); fg/fk/fd kareler, ks boy, ka görünürlük, ss sırt yıldızının boyu.
// Noktalar parçalı çizimde balığın esneyen ağından alınır (fxCap), oyunun tuvaline balıkla birlikte çizilir (fxDraw).
const FXC={isilti:{src:"deneme/yeni/isilti6/fx.webp",G:[[450,115],[390,165],[300,225],[465,235]],K:[[355,100],[245,155],[120,220],[195,285],[385,265],[310,345],[500,350]],D:[30,250],S:[656,42],fg:[2,3,7],fk:[0,1,3],fd:[3,3,2]},
 kar:{src:"deneme/yeni/kar6/fx.webp",G:[[262,300],[567,120],[372,210],[572,335]],K:[[137,320],[217,410],[352,390],[422,370],[497,425],[300,190],[200,260]],D:[20,305],S:[740,50],fg:[0,2,7],fk:[4,5,3],fd:[6,6,3],ks:.8,ka:.7,ss:.55},
 buz:{src:"deneme/yeni/buz6/fx.webp",G:[[267,300],[547,110],[377,175],[562,315]],K:[[122,310],[422,365],[177,200],[317,385],[97,300],[467,250],[237,150]],D:[20,300],S:[760,50],fg:[0,2,7],fk:[4,5,3],fd:[6,3,7],ks:.8,ka:.7,ss:.55},
 cam:{src:"deneme/yeni/cam6/fx.webp",G:[[517,255],[357,250],[117,300],[477,330]],K:[[137,210],[217,265],[347,345],[257,400],[407,405],[187,320],[307,150],[437,230]],D:[20,300],S:[655,100],fg:[4,5,2],fk:[6,6,3],fd:[3,7,3],ks:.9,ka:.8,ss:.6,rt:.6}};
const pk=a=>a[Math.random()*a.length|0];
function fxIdx(r,px,py){const gx=r.g[0],gy=r.g[1],i=Math.max(0,Math.min(gx,Math.round(px/r.w*gx))),j=Math.max(0,Math.min(gy,Math.round(py/r.h*gy)));return (j*(gx+1)+i)*2}
function fxCap(s,X,C0,C1){const G=X.R.govde,Si=X.R.sirt;if(!G||!G.P||!Si||!Si.P)return;const C=FXC[X.fx]||FXC.isilti;if(s.fxC!==C){s.fxC=C;s.fxA=null;s.fxL=null}
 if(!C.im){C.im=new Image();C.im.src=C.src}const A=C.G.concat(C.K,[C.D]),o=s.fxA||(s.fxA=new Float32Array(2*A.length+2));
 for(let i=0;i<A.length;i++){const k=fxIdx(G,A[i][0],A[i][1]);o[2*i]=G.P[k]-C0;o[2*i+1]=G.P[k+1]-C1}
 const k=fxIdx(Si,C.S[0],C.S[1]);o[2*A.length]=Si.P[k]-C0;o[2*A.length+1]=Si.P[k+1]-C1}
function fxSpr(ctx,I,fr,x,y,sz,a,rot,ga){if(a<=0||sz<1)return;ctx.globalAlpha=Math.min(1,a)*ga;ctx.translate(x,y);if(rot)ctx.rotate(rot);ctx.drawImage(I,fr*128,0,128,128,-sz/2,-sz/2,sz,sz);if(rot)ctx.rotate(-rot);ctx.translate(-x,-y)}
function fxDraw(ctx,s,sc){const C=s.fxC,I=C&&C.im;if(!I||!I.complete||!I.naturalWidth)return;const KS=C.ks||1,KA=C.ka||1,SS=C.ss||1;
 const now=performance.now(),A=s.fxA,nG=C.G.length,nK=C.K.length,di=nG+nK,si=di+1,L=s.fxL||(s.fxL={p:[],nt:0,nd:0,nb:now+1500,lt:now}),dt=Math.min(.1,(now-L.lt)/1000);L.lt=now;
 if(now>L.nt){L.nt=now+(260+Math.random()*420)*(C.rt||1);const gem=Math.random()<.45,i=gem?Math.floor(Math.random()*nG):nG+Math.floor(Math.random()*nK);
  L.p.push({i,dx:(Math.random()-.5)*14,dy:(Math.random()-.5)*14,t:now,life:650+Math.random()*450,fr:pk(gem?C.fg:C.fk),s:(gem?170:200)+Math.random()*80,rot:(Math.random()-.5)*.6})}
 if(now>L.nd&&L.p.length<40){L.nd=now+120+Math.random()*160;const back=Math.sign(A[2*di]-A[0])||-1;
  L.p.push({x:A[2*di],y:A[2*di+1]+(Math.random()-.5)*90,vx:back*(30+Math.random()*50),vy:-10+Math.random()*20,t:now,life:900+Math.random()*700,fr:pk(C.fd),s:45+Math.random()*50,rot:Math.random()*3})}
 const ga=ctx.globalAlpha,op=ctx.globalCompositeOperation;ctx.globalCompositeOperation="lighter";
 for(let n=L.p.length-1;n>=0;n--){const p=L.p[n],u=(now-p.t)/p.life;if(u>=1){L.p.splice(n,1);continue}let x,y;
  if(p.i!=null){x=A[2*p.i]+p.dx;y=A[2*p.i+1]+p.dy}else{p.x+=p.vx*dt;p.y+=p.vy*dt;x=p.x;y=p.y}
  const env=Math.sin(Math.PI*u);fxSpr(ctx,I,p.fr,x*sc,y*sc,p.s*sc*KS*(.55+.6*env)*(p.i!=null?1:1.4),env*KA*(p.i!=null?1:.8),p.rot+u*.5,ga)}
 const pul=.5+.5*Math.sin(now/420);fxSpr(ctx,I,0,A[2*si]*sc,A[2*si+1]*sc,(170+60*pul)*sc*KS*SS,(.55+.35*pul)*KA,now/2400,ga);
 if(now>L.nb){const u=(now-L.nb)/700;if(u>=1)L.nb=now+1800+Math.random()*2200;else fxSpr(ctx,I,1,A[2*si]*sc,A[2*si+1]*sc,(380+220*Math.sin(Math.PI*u))*sc*KS*SS,Math.sin(Math.PI*u)*KA,u*.8,ga)}
 ctx.globalAlpha=ga;ctx.globalCompositeOperation=op}


// key: parçası olan tür/mutasyon için parça adı, yoksa null. ready: parçalar yüklendi mi (yüklenmemişse yüklemeye başlar)
// q: ayarlardaki Çözünürlük seçeneği (0 Yüksek, 1 Orta, 2 Düşük)
window.AKVP={pre,q:i=>{TS=[.75,.55,.4][i]||.75},key:(sid,mu,h)=>J?keyOf(sid,mu,h):null,ready:key=>{if(!init())return false;const o=load(key);return o.ok},draw};
})();
