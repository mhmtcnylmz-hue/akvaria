// Akvaria Lite: Tank Canlılığı katmanları (sürüm 276, resimli hâli sürüm 279).
// Her çalışma tankının bir "canlılık aşaması" vardır (0–8). Aşama yükseldikçe arka plana kalıcı, canlı katmanlar eklenir; balıkların arkasında kalır.
// Oyun her karede AKVCAN.draw(ctx,W,H,t,o) çağırır.  o: {st: aşama, w: "fresh"|"salt", n: gece oranı 0–1, low: düşük grafik}
// Resimler lite/img/ altında: wf* tatlı su yosunu, ws* tuzlu su yosunu, pf* tatlı su bitki demeti, fs* mercan/anemon, bl* yosun ucu çiçekleri (0–3 tatlı, 4–7 tuzlu),
// jf* denizanası (0 mavi şemsiye, 1–6 dokungaç, 7 ağız kolları; 8–15 pembe aynı sıra), can.webp simge. Resim yüklenene kadar eski kodla çizilmiş hâli görünür.
(function(){"use strict";
const TAU=Math.PI*2;
function rng(s){return()=>{s=Math.imul(s^s>>>15,2246822507)^Math.imul(s^s>>>13,3266489909);s^=s>>>16;return(s>>>0)/4294967296}}
const IM={};function img(n){let o=IM[n];if(!o){o=IM[n]=new Image();o.decoding="async";o.src="lite/img/"+n+".webp?v=1"}return o.complete&&o.naturalWidth?o:null}
// gece için koyulaştırılmış kopya (bir kez hazırlanır): gündüz resmi ile bunun arası gece oranına göre karışır
const DK=new WeakMap();function dark(im){let c=DK.get(im);if(c!==undefined)return c;c=null;try{c=document.createElement("canvas");c.width=im.naturalWidth;c.height=im.naturalHeight;const x=c.getContext("2d");x.drawImage(im,0,0);x.globalCompositeOperation="source-atop";x.fillStyle="rgba(6,18,46,.62)";x.fillRect(0,0,c.width,c.height)}catch(e){c=null}DK.set(im,c);return c}
const PAL={fresh:{weed:["#3f8f3a","#5aa83f","#2f7a45","#79b846"],weedD:"#1f5a2c",bloom:["#ffd9ec","#fff4c2","#e9f7ff"],glow:"#9dffcf",fan:"#6fae4c"},
 salt:{weed:["#c2456b","#e0703f","#8d4fb8","#d9a13a"],weedD:"#6d2547",bloom:["#ffe0f3","#c9f6ff","#fff0c4"],glow:"#7fe8ff",fan:"#e2586f"}};
const C={};
function scene(w){if(C[w])return C[w];const r=rng(w==="salt"?913:417),P=PAL[w],S={L:[],R:[],fans:[],col:[],snow:[],pl:[],shoal:[]};
 const strand=(x,hm)=>({x,h:hm*(.7+.5*r()),wd:7+r()*6,c:P.weed[r()*P.weed.length|0],ph:r()*TAU,sp:.5+r()*.5,seg:7,im:r()*5|0,fl:r()<.5,bl:r()<.65?(r()*4|0):-1,bl0:P.bloom[r()*P.bloom.length|0]});
 for(let i=0;i<8;i++)S.L.push(strand(.01+i*.024+r()*.014,.42));
 for(let i=0;i<8;i++)S.R.push(strand(.8+i*.026+r()*.012,.46));
 const FX=[.13,.33,.62,.84];for(let i=0;i<4;i++)S.fans.push({x:FX[i]+(r()-.5)*.04,h:.19+r()*.06,c:P.fan,ph:r()*TAU,seed:1+(r()*1e6|0),im:i,fl:r()<.5});
 S.col=[{x:.28+r()*.08,ph:0},{x:.66+r()*.1,ph:1.7}];
 for(let i=0;i<46;i++)S.snow.push({x:r(),y:r(),s:.6+r()*1.6,v:.006+r()*.012,dr:r()*TAU});
 for(let i=0;i<22;i++)S.pl.push({x:r(),y:.15+r()*.75,ph:r()*TAU,s:.8+r()*1.4,v:.15+r()*.3});
 for(let i=0;i<26;i++)S.shoal.push({dx:(r()-.5)*.16,dy:(r()-.5)*.07,ph:r()*TAU});
 return C[w]=S}
// yosunun omurgası: tabandan yukarı, her boğumda biraz daha eğilen bir çizgi
function spine(x,W,H,s,t,seg){const hh=s.h*H*(W<H?.66:1);let px=x*W,py=H*.985,a=0;const pts=[[px,py,0]];
 for(let i=1;i<=seg;i++){const u=i/seg;a=Math.sin(t*s.sp+s.ph+u*2.2)*.32*u;px+=Math.sin(a)*hh/seg;py-=Math.cos(a)*hh/seg;pts.push([px,py,a])}return pts}
// resmi omurga boyunca dilim dilim çizer (kıvrılan yosun)
function bendImg(ctx,im,pts,ww,fl){const N=pts.length-1,iw=im.naturalWidth||im.width,ih=im.naturalHeight||im.height,sh=ih/N;
 for(let k=0;k<N;k++){const p=pts[k],q=pts[k+1],len=Math.hypot(q[0]-p[0],q[1]-p[1]),an=Math.atan2(q[0]-p[0],p[1]-q[1]);ctx.save();ctx.translate(p[0],p[1]);ctx.rotate(an);if(fl)ctx.scale(-1,1);ctx.drawImage(im,0,ih-(k+1)*sh,iw,sh+.5,-ww/2,-len-.8,ww,len+1.6);ctx.restore()}}
function drawWeeds(ctx,arr,W,H,t,P,w,n,low,bloom){const seg=low?5:9;
 for(const s of arr){const pts=spine(s.x,W,H,s,t,seg),im=img((w==="salt"?"ws":"wf")+s.im);
  if(im){const ww=s.h*H*(W<H?.66:1)*im.naturalWidth/im.naturalHeight*(w==="salt"?.85:1.1);bendImg(ctx,im,pts,ww,s.fl);if(n>.05){const d=dark(im);if(d){const a=ctx.globalAlpha;ctx.globalAlpha=a*n;bendImg(ctx,d,pts,ww,s.fl);ctx.globalAlpha=a}}
   if(bloom&&s.bl>=0){const b=img("bl"+(s.bl+(w==="salt"?4:0)));if(b){const tp=pts[pts.length-1],pu=.9+.1*Math.sin(t*1.3+s.ph),bw=Math.max(12,ww*1.25)*pu,bh=bw*b.naturalHeight/b.naturalWidth;ctx.save();ctx.translate(tp[0],tp[1]);ctx.rotate(tp[2]);ctx.drawImage(b,-bw/2,-bh*.8,bw,bh);if(n>.05){const d=dark(b);if(d){ctx.globalAlpha*=n*.85;ctx.drawImage(d,-bw/2,-bh*.8,bw,bh)}}ctx.restore()}}
   continue}
  // resim yoksa: kodla çizilen kurdele
  const x=s.wd*Math.max(.6,W/900),L=[],R=[];for(let i=0;i<pts.length;i++){const p=pts[i],q=pts[Math.min(pts.length-1,i+1)],o=pts[Math.max(0,i-1)],dx=q[0]-o[0],dy=q[1]-o[1],d=Math.hypot(dx,dy)||1,wq=x*(1-i/pts.length*.75);L.push([p[0]-dy/d*wq,p[1]+dx/d*wq]);R.push([p[0]+dy/d*wq,p[1]-dx/d*wq])}
  ctx.beginPath();ctx.moveTo(L[0][0],L[0][1]);for(let i=1;i<L.length;i++)ctx.lineTo(L[i][0],L[i][1]);for(let i=R.length-1;i>=0;i--)ctx.lineTo(R[i][0],R[i][1]);ctx.closePath();
  const g=ctx.createLinearGradient(0,H,0,H*(1-s.h));g.addColorStop(0,P.weedD);g.addColorStop(1,s.c);ctx.fillStyle=g;ctx.fill();
  if(bloom&&s.bl>=0){const tp=pts[pts.length-1],r=Math.max(2.2,W/330);ctx.save();ctx.fillStyle=s.bl0;for(let k=0;k<5;k++){const a=k/5*TAU+t*.2;ctx.beginPath();ctx.arc(tp[0]+Math.cos(a)*r,tp[1]+Math.sin(a)*r,r*.75,0,TAU);ctx.fill()}ctx.restore()}}}
// resim yüklenmeden önce kullanılan kodla çizilmiş yelpaze
const FC={};function fanImg(f,P,w,sz){const k=f.seed+"_"+w+"_"+sz;if(FC[k])return FC[k];const c=document.createElement("canvas");c.width=sz;c.height=sz;const x=c.getContext("2d");const r=rng(f.seed);x.strokeStyle=P.fan;x.lineCap="round";
 const br=(px,py,a,l,d)=>{if(d>5||l<2)return;const ex=px+Math.cos(a)*l,ey=py+Math.sin(a)*l;x.lineWidth=Math.max(1,(6-d)*sz/180);x.beginPath();x.moveTo(px,py);x.lineTo(ex,ey);x.stroke();br(ex,ey,a-.35-r()*.3,l*(.68+r()*.12),d+1);br(ex,ey,a+.35+r()*.3,l*(.68+r()*.12),d+1)};
 x.globalAlpha=.9;br(sz/2,sz,-Math.PI/2,sz*.3,0);return FC[k]=c}
function draw(ctx,W,H,t,o){const st=o.st|0;if(st<1||!W||!H)return;const w=o.w==="salt"?"salt":"fresh",P=PAL[w],S=scene(w),n=Math.max(0,Math.min(1,o.n||0)),low=!!o.low,day=1-n;
 ctx.save();
 // 8: uzakta geçen balık sürüsü
 if(st>=8&&!low){const per=46,ph=(t%per)/per;if(ph<.45){const u=ph/.45,cx=-.15*W+u*1.3*W,cy=H*(.3+.06*Math.sin(t*.2));ctx.fillStyle=n>.5?"rgba(150,220,255,.25)":"rgba(10,40,60,.26)";const s=Math.max(3,W/260);for(const f of S.shoal){const x=cx+f.dx*W+Math.sin(t*2+f.ph)*3,y=cy+f.dy*H+Math.cos(t*1.6+f.ph)*2;ctx.beginPath();ctx.ellipse(x,y,s*1.6,s*.6,0,0,TAU);ctx.moveTo(x-s*1.4,y);ctx.lineTo(x-s*2.5,y-s*.7);ctx.lineTo(x-s*2.5,y+s*.7);ctx.fill()}}}
 // 5: ışık huzmeleri (gündüz)
 if(st>=5&&day>.05){ctx.globalCompositeOperation="lighter";for(let i=0;i<4;i++){const x0=W*(.18+i*.21)+Math.sin(t*.07+i*1.9)*W*.05,wd=W*(.05+.03*Math.sin(t*.11+i)),a=.13*day*(.6+.4*Math.sin(t*.23+i*2.3));const g=ctx.createLinearGradient(0,0,0,H*.9);g.addColorStop(0,"rgba(255,250,220,"+a+")");g.addColorStop(1,"rgba(255,250,220,0)");ctx.fillStyle=g;ctx.beginPath();ctx.moveTo(x0,0);ctx.lineTo(x0+wd,0);ctx.lineTo(x0+wd*2.4+W*.12,H*.9);ctx.lineTo(x0+W*.12,H*.9);ctx.closePath();ctx.fill()}ctx.globalCompositeOperation="source-over"}
 // 4: zeminde bitki demetleri: sürüm 289'dan beri dekorların önünde ayrı çizilir (fans)
 if(st>=4&&!o.nf){for(const f of S.fans){const im=img((w==="salt"?"fs":"pf")+f.im),sk=Math.sin(t*.5+f.ph)*.035;ctx.save();ctx.translate(f.x*W,H*.925);ctx.transform(1,0,sk,1,0,0);
  if(im){const hh=f.h*H*(W<H?.78:1),ww=hh*im.naturalWidth/im.naturalHeight;if(f.fl)ctx.scale(-1,1);ctx.globalAlpha=.95;ctx.drawImage(im,-ww/2,-hh,ww,hh);if(n>.05){const d=dark(im);if(d){ctx.globalAlpha=.95*n;ctx.drawImage(d,-ww/2,-hh,ww,hh)}}}
  else{const sz=Math.round(Math.min(256,H*.22)),hh=f.h*H*1.2;ctx.globalAlpha=.8*(1-.45*n);ctx.drawImage(fanImg(f,P,w,sz),-hh/2,-hh,hh,hh)}ctx.restore()}ctx.globalAlpha=1}
 // 2 ve 4: yosun kümeleri (sol, sonra sağ); 7: uçlarında çiçek/polip
 ctx.globalAlpha=.97;if(st>=2)drawWeeds(ctx,S.L,W,H,t,P,w,n,low,st>=7);if(st>=4)drawWeeds(ctx,S.R,W,H,t,P,w,n,low,st>=7);ctx.globalAlpha=1;
 // 1: kumdan yükselen kabarcık sütunları
 {const r0=Math.max(2.4,W/330);for(const c of S.col){const N=low?6:12;for(let i=0;i<N;i++){const u=((t*.11+c.ph+i/N)%1),y=H*(.97-u*.9),x=c.x*W+Math.sin(t*2.1+i*1.7)*r0*3*u,r=r0*(1+u*1.4);ctx.globalAlpha=.8*(1-u*.5);ctx.strokeStyle="rgba(230,250,255,.9)";ctx.lineWidth=Math.max(.8,r*.35);ctx.beginPath();ctx.arc(x,y,r,0,TAU);ctx.stroke();ctx.fillStyle="rgba(255,255,255,.7)";ctx.beginPath();ctx.arc(x-r*.35,y-r*.35,r*.3,0,TAU);ctx.fill()}}ctx.globalAlpha=1}
 // 3: süzülen su parçacıkları
 if(st>=3){ctx.fillStyle=n>.5?"rgba(200,240,255,.55)":"rgba(255,255,255,.5)";const N=low?18:S.snow.length;for(let i=0;i<N;i++){const p=S.snow[i],y=((p.y+t*p.v)%1)*H,x=(p.x+Math.sin(t*.3+p.dr)*.01)*W;ctx.globalAlpha=.35+.25*Math.sin(t+p.dr);ctx.fillRect(x,y,p.s*1.6,p.s*1.6)}ctx.globalAlpha=1}
 // 6: parlayan plankton (gece belirgin)
 if(st>=6){ctx.globalCompositeOperation="lighter";const a0=.35+.65*n;for(const p of S.pl){const x=(p.x+.03*Math.sin(t*p.v+p.ph))*W,y=(p.y+.02*Math.cos(t*p.v*1.3+p.ph))*H,pu=.5+.5*Math.sin(t*1.7+p.ph*3),r=p.s*Math.max(2,W/360)*(1+pu);ctx.globalAlpha=a0*(.35+.65*pu);const g=ctx.createRadialGradient(x,y,0,x,y,r*3);g.addColorStop(0,P.glow);g.addColorStop(1,"rgba(0,0,0,0)");ctx.fillStyle=g;ctx.fillRect(x-r*3,y-r*3,r*6,r*6)}ctx.globalAlpha=1;ctx.globalCompositeOperation="source-over"}
 ctx.restore()}
// sürüm 289: zemin bitkileri dekorların önünde (dekorlar bitkilerin üstüne binmesin); oyun bunu dekorlardan hemen sonra çağırır
// o.occ: dekorların kapladığı yatay aralıklar (px). Bitki önce kendi yerinde, olmazsa en yakın boşlukta durur; boşluk yoksa o bitki çizilmez.
function fans(ctx,W,H,t,o){const st=o.st|0;if(st<4||!W||!H)return;const w=o.w==="salt"?"salt":"fresh",P=PAL[w],S=scene(w),n=Math.max(0,Math.min(1,o.n||0)),occ=(o.occ||[]).slice(),hit=(a,b)=>occ.some(r=>a<r[1]&&b>r[0]);ctx.save();
 for(const f of S.fans){const im=img((w==="salt"?"fs":"pf")+f.im),sk=Math.sin(t*.5+f.ph)*.035;
  let fx=f.x*W;if(occ.length){const hh0=f.h*H*(W<H?.78:1),ww0=im?hh0*im.naturalWidth/im.naturalHeight:hh0,hw=ww0*.38;let ok=null;for(let k=0;k<=24&&ok==null;k++)for(const sg of k?[1,-1]:[1]){const x=fx+sg*k*W*.01;if(x-hw<W*.01||x+hw>W*.99)continue;if(!hit(x-hw,x+hw)){ok=x;break}}if(ok==null)continue;fx=ok;occ.push([fx-hw*.7,fx+hw*.7])}
  ctx.save();ctx.translate(fx,H*.925);ctx.transform(1,0,sk,1,0,0);
  if(im){const hh=f.h*H*(W<H?.78:1),ww=hh*im.naturalWidth/im.naturalHeight;if(f.fl)ctx.scale(-1,1);ctx.globalAlpha=.95;ctx.drawImage(im,-ww/2,-hh,ww,hh);if(n>.05){const d=dark(im);if(d){ctx.globalAlpha=.95*n;ctx.drawImage(d,-ww/2,-hh,ww,hh)}}}
  else{const sz=Math.round(Math.min(256,H*.22)),hh=f.h*H*1.2;ctx.globalAlpha=.8*(1-.45*n);ctx.drawImage(fanImg(f,P,w,sz),-hh/2,-hh,hh,hh)}ctx.restore()}ctx.restore()}
let burst=null;function celebrate(){burst={t0:performance.now()}}
// nadir ziyaretçi: parlayan denizanası; ekranı 26 sn'de yavaşça geçer, dokununca kaybolur (ödülü oyun verir)
let V=null,pop=null;
function spawnV(){if(V)return;const d=Math.random()<.5?1:-1,pk=Math.random()<.5;V={t0:performance.now(),dur:26000,d,y0:.22+Math.random()*.36,pk,hue:pk?"#ffb8f0":"#9fe9ff",x:0,y:0,R:0};for(const i of [0,1,2,3,4,5,6,7])img("jf"+(i+(pk?8:0)))}
// hareket: 2,4 sn'lik nabız. Şemsiye kasılınca (ilk %30) yukarı itilir, sonra gevşeyip yavaşça aşağı süzülür.
function vPos(W,H){if(!V)return null;const now=performance.now(),a=(now-V.t0)/V.dur;if(a>1){V=null;return null}const t=now/1000,u=V.d>0?a:1-a;V.R=Math.max(15,Math.min(W,H)*.06);
 const P=2.4,ph=((t+V.t0*.0007)%P)/P,ri=ph<.3?.5-.5*Math.cos(ph/.3*Math.PI):1-(ph-.3)/.7;V.sq=ph<.3?Math.sin(ph/.3*Math.PI):0;V.ph=ph;
 V.x=(-.08+u*1.16)*W;V.y=(V.y0+.03*Math.sin(t*.35))*H-V.R*.55*ri;V.pu=.5+.5*Math.sin(t*2.6);return V}
function hitV(x,y){if(!V||!V.R)return false;const dx=x-V.x,dy=y-(V.y+V.R*.45);if(dx*dx+dy*dy>(V.R*1.9)**2)return false;pop={x:V.x,y:V.y,c:V.hue,t0:performance.now()};V=null;return true}
// resimli denizanası: yarı saydam; dokungaçlar şemsiyenin kenarından iner, uca doğru incelir ve dalgalanır
function jellyImg(ctx,v,t){const o=v.pk?8:0,bell=img("jf"+o),arms=img("jf"+(o+7));if(!bell||!arms)return false;for(let i=1;i<=6;i++)if(!img("jf"+(o+i)))return false;
 const R=v.R,q=v.sq||0,bw=R*2*(1-.1*q),bh=bw*bell.naturalHeight/bell.naturalWidth*(1+.12*q),rim=bh*.36;
 const L=R*2.2;for(let i=0;i<6;i++){const im=img("jf"+(o+1+i)),x0=(i/5-.5)*bw*.74,tw=Math.max(2,L*im.naturalWidth/im.naturalHeight)*.62,N=10,sh=im.naturalHeight/N;let px=x0,py=rim;
  for(let k=0;k<N;k++){const u=(k+1)/N,a=(Math.sin(t*1.7+i*1.3-u*3.4)*.5+.25*q*(i<3?-1:1))*u,nx=px+Math.sin(a)*L/N,ny=py+Math.cos(a)*L/N,an=Math.atan2(nx-px,ny-py),ww=tw*(1-.55*u);ctx.save();ctx.translate(px,py);ctx.rotate(-an);ctx.globalAlpha=.55*(1-.35*u);ctx.drawImage(im,0,k*sh,im.naturalWidth,sh+.5,-ww/2,-.6,ww,L/N+1.2);ctx.restore();px=nx;py=ny}}
 {const ah=R*1.05,aw=ah*arms.naturalWidth/arms.naturalHeight*.85,sk=Math.sin(t*1.3)*.1;ctx.save();ctx.translate(0,rim*.75);ctx.transform(1,0,sk,1,0,0);ctx.globalAlpha=.5;ctx.drawImage(arms,-aw/2,0,aw,ah);ctx.restore()}
 ctx.globalAlpha=.8;ctx.drawImage(bell,-bw/2,-bh*.64,bw,bh);ctx.globalAlpha=1;return true}
function drawV(ctx,W,H){const v=vPos(W,H);if(v){const t=performance.now()/1000,R=v.R,sq=1-.12*(v.sq||0);ctx.save();ctx.translate(v.x,v.y);
 // hale: gündüz de görünsün diye renkli yumuşak ışık + üstüne beyaz parlama
 {const g=ctx.createRadialGradient(0,0,0,0,0,R*2.3);g.addColorStop(0,v.hue+"66");g.addColorStop(.5,v.hue+"22");g.addColorStop(1,v.hue+"00");ctx.globalAlpha=.8+.2*v.pu;ctx.fillStyle=g;ctx.fillRect(-R*2.3,-R*2.3,R*4.6,R*4.6);
  ctx.globalCompositeOperation="lighter";const g2=ctx.createRadialGradient(0,-R*.15,0,0,-R*.15,R*1.3);g2.addColorStop(0,"rgba(255,255,255,.28)");g2.addColorStop(1,"rgba(255,255,255,0)");ctx.fillStyle=g2;ctx.fillRect(-R*1.3,-R*1.45,R*2.6,R*2.6);ctx.globalCompositeOperation="source-over";ctx.globalAlpha=1}
 if(!jellyImg(ctx,v,t)){
  ctx.strokeStyle=v.hue;ctx.lineCap="round";for(let i=0;i<7;i++){const x0=(i/6-.5)*R*1.4;ctx.globalAlpha=.45;ctx.lineWidth=Math.max(1,R*.05);ctx.beginPath();ctx.moveTo(x0,R*.2);for(let k=1;k<=6;k++){const yy=R*.2+k*R*.34,xx=x0+Math.sin(t*2.2+i*1.3+k*.8)*R*.18*k/3;ctx.lineTo(xx,yy)}ctx.stroke()}
  ctx.globalAlpha=.7;const bg=ctx.createRadialGradient(0,-R*.3,R*.1,0,0,R*1.1);bg.addColorStop(0,"#ffffff");bg.addColorStop(.5,v.hue);bg.addColorStop(1,v.hue+"88");ctx.fillStyle=bg;ctx.beginPath();ctx.ellipse(0,0,R,R*.78*sq,0,Math.PI,0);ctx.quadraticCurveTo(R*.5,R*.32,0,R*.22);ctx.quadraticCurveTo(-R*.5,R*.32,-R,0);ctx.fill()}
 // "dokun" ipucu: şemsiyenin etrafında genişleyip sönen ışık halkası
 {const p=(t%1.8)/1.8,rr=R*(1.05+.55*p);ctx.globalAlpha=.55*(1-p);ctx.strokeStyle="#fffbe8";ctx.lineWidth=Math.max(1.2,R*.07)*(1-p*.5);ctx.beginPath();ctx.ellipse(0,-R*.1,rr,rr*.8,0,0,TAU);ctx.stroke()}
 ctx.restore()}
 if(pop){const a=(performance.now()-pop.t0)/1000;if(a>1.2)pop=null;else{ctx.save();ctx.globalCompositeOperation="lighter";for(let i=0;i<18;i++){const an=i/18*TAU,d=a*90;ctx.globalAlpha=1-a/1.2;ctx.fillStyle=i%2?pop.c:"#fff6c0";ctx.beginPath();ctx.arc(pop.x+Math.cos(an)*d,pop.y+Math.sin(an)*d,3,0,TAU);ctx.fill()}ctx.restore()}}}
function fx(ctx,W,H){try{drawV(ctx,W,H)}catch(e){}if(!burst)return;const a=(performance.now()-burst.t0)/1000;if(a>2.4){burst=null;return}ctx.save();ctx.globalCompositeOperation="lighter";const r=rng(77);for(let i=0;i<60;i++){const x=r()*W,sp=.25+r()*.5,y=H-(a*sp*H),s=1.5+r()*3;ctx.globalAlpha=Math.max(0,1-a/2.4)*(.5+.5*Math.sin(a*8+i));ctx.fillStyle=i%3?"#bfffe0":"#fff3b0";ctx.beginPath();ctx.arc(x+Math.sin(a*3+i)*8,y,s,0,TAU);ctx.fill()}ctx.restore()}
window.AKVCAN={draw,fans,celebrate,fx,spawnV,hitV,vp:()=>V};
})();
