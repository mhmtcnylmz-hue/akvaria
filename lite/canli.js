// Akvaria Lite: Tank Canlılığı katmanları (sürüm 276).
// Her çalışma tankının bir "canlılık aşaması" vardır (0–8). Aşama yükseldikçe arka plana kalıcı, canlı katmanlar eklenir.
// Hepsi kodla çizilir (resim yok), balıkların arkasında kalır. Oyun her karede AKVCAN.draw(ctx,W,H,t,o) çağırır.
//  o: {st: aşama, w: "fresh"|"salt", n: gece oranı 0–1, low: düşük grafik}
(function(){"use strict";
const TAU=Math.PI*2;
// tohumlu rastgele: her tankta yosunlar hep aynı yerde dursun
function rng(s){return()=>{s=Math.imul(s^s>>>15,2246822507)^Math.imul(s^s>>>13,3266489909);s^=s>>>16;return(s>>>0)/4294967296}}
const PAL={fresh:{weed:["#3f8f3a","#5aa83f","#2f7a45","#79b846"],weedD:"#1f5a2c",bloom:["#ffd9ec","#fff4c2","#e9f7ff"],glow:"#9dffcf",fan:"#6fae4c"},
 salt:{weed:["#c2456b","#e0703f","#8d4fb8","#d9a13a"],weedD:"#6d2547",bloom:["#ffe0f3","#c9f6ff","#fff0c4"],glow:"#7fe8ff",fan:"#e2586f"}};
const C={};// tank türüne göre hazırlanan sabit sahne
function scene(w){if(C[w])return C[w];const r=rng(w==="salt"?913:417),P=PAL[w],S={L:[],R:[],fans:[],col:[],snow:[],pl:[],shoal:[]};
 const strand=(x,hm,k)=>({x,h:hm*(.7+.5*r()),wd:7+r()*6,c:P.weed[r()*P.weed.length|0],ph:r()*TAU,sp:.5+r()*.5,k,seg:7,bl:r()<.7?P.bloom[r()*P.bloom.length|0]:null});
 for(let i=0;i<8;i++)S.L.push(strand(.01+i*.024+r()*.014,.42,1));
 for(let i=0;i<8;i++)S.R.push(strand(.8+i*.026+r()*.012,.46,1));
 for(let i=0;i<4;i++)S.fans.push({x:.16+i*.2+r()*.08,h:.2+r()*.08,c:P.fan,ph:r()*TAU,seed:1+(r()*1e6|0)});
 S.col=[{x:.28+r()*.08,ph:0},{x:.66+r()*.1,ph:1.7}];
 for(let i=0;i<46;i++)S.snow.push({x:r(),y:r(),s:.6+r()*1.6,v:.006+r()*.012,dr:r()*TAU});
 for(let i=0;i<22;i++)S.pl.push({x:r(),y:.15+r()*.75,ph:r()*TAU,s:.8+r()*1.4,v:.15+r()*.3});
 for(let i=0;i<26;i++)S.shoal.push({dx:(r()-.5)*.16,dy:(r()-.5)*.07,ph:r()*TAU});
 return C[w]=S}
// tek yosun şeridi: tabandan yukarı, her boğumda dalgalanan bir kurdele
function weed(x,W,H,s,t,n,low){const base=H*.985,hh=s.h*H,seg=low?4:s.seg;let px=x*W,py=base,a=0;const pts=[[px,py]];
 for(let i=1;i<=seg;i++){const u=i/seg;a=Math.sin(t*s.sp+s.ph+u*2.2)*.32*u;px+=Math.sin(a)*hh/seg;py-=Math.cos(a)*hh/seg;pts.push([px,py])}
 x=s.wd*Math.max(.6,W/900);
 // kurdele: iki kenar
 const L=[],R=[];for(let i=0;i<pts.length;i++){const p=pts[i],q=pts[Math.min(pts.length-1,i+1)],o=pts[Math.max(0,i-1)],dx=q[0]-o[0],dy=q[1]-o[1],d=Math.hypot(dx,dy)||1,ww=x*(1-i/pts.length*.75);L.push([p[0]-dy/d*ww,p[1]+dx/d*ww]);R.push([p[0]+dy/d*ww,p[1]-dx/d*ww])}
 return{pts,L,R}}
function drawWeeds(ctx,arr,W,H,t,P,n,low,bloom){for(const s of arr){const o=weed(s.x,W,H,s,t,n,low);ctx.beginPath();ctx.moveTo(o.L[0][0],o.L[0][1]);for(let i=1;i<o.L.length;i++)ctx.lineTo(o.L[i][0],o.L[i][1]);for(let i=o.R.length-1;i>=0;i--)ctx.lineTo(o.R[i][0],o.R[i][1]);ctx.closePath();
 const g=ctx.createLinearGradient(0,H,0,H*(1-s.h));g.addColorStop(0,P.weedD);g.addColorStop(1,s.c);ctx.fillStyle=g;ctx.fill();
 if(bloom&&s.bl){const tp=o.pts[o.pts.length-1],pu=.75+.25*Math.sin(t*1.3+s.ph),r=Math.max(2.2,W/330)*pu;ctx.save();ctx.globalAlpha*=.95;ctx.fillStyle=s.bl;for(let k=0;k<5;k++){const a=k/5*TAU+t*.2;ctx.beginPath();ctx.arc(tp[0]+Math.cos(a)*r,tp[1]+Math.sin(a)*r,r*.75,0,TAU);ctx.fill()}ctx.fillStyle="#ffe27a";ctx.beginPath();ctx.arc(tp[0],tp[1],r*.6,0,TAU);ctx.fill();ctx.restore()}}}
// mercan yelpazesi / su bitkisi demeti: dallanan çizgiler (bir kez çizilip önbelleğe alınır)
const FC={};function fanImg(f,P,w,sz){const k=f.seed+"_"+w+"_"+sz;if(FC[k])return FC[k];const c=document.createElement("canvas");c.width=sz;c.height=sz;const x=c.getContext("2d");const r=rng(f.seed);x.strokeStyle=P.fan;x.lineCap="round";
 const br=(px,py,a,l,d)=>{if(d>5||l<2)return;const ex=px+Math.cos(a)*l,ey=py+Math.sin(a)*l;x.lineWidth=Math.max(1,(6-d)*sz/180);x.beginPath();x.moveTo(px,py);x.lineTo(ex,ey);x.stroke();br(ex,ey,a-.35-r()*.3,l*(.68+r()*.12),d+1);br(ex,ey,a+.35+r()*.3,l*(.68+r()*.12),d+1)};
 x.globalAlpha=.9;br(sz/2,sz,-Math.PI/2,sz*.3,0);if(w==="salt"){x.globalAlpha=.35;x.fillStyle=P.fan;x.beginPath();x.ellipse(sz/2,sz*.45,sz*.42,sz*.4,0,0,TAU);x.fill()}return FC[k]=c}
let shoalT0=-1;
function draw(ctx,W,H,t,o){const st=o.st|0;if(st<1||!W||!H)return;const w=o.w==="salt"?"salt":"fresh",P=PAL[w],S=scene(w),n=Math.max(0,Math.min(1,o.n||0)),low=!!o.low,day=1-n;
 ctx.save();
 // 8: uzakta geçen balık sürüsü (en arkada, çok soluk)
 if(st>=8&&!low){const per=46,ph=(t%per)/per;if(ph<.45){const u=ph/.45,cx=-.15*W+u*1.3*W,cy=H*(.3+.06*Math.sin(t*.2));ctx.fillStyle=n>.5?"rgba(150,220,255,.25)":"rgba(10,40,60,.26)";const s=Math.max(3,W/260);for(const f of S.shoal){const x=cx+f.dx*W+Math.sin(t*2+f.ph)*3,y=cy+f.dy*H+Math.cos(t*1.6+f.ph)*2;ctx.beginPath();ctx.ellipse(x,y,s*1.6,s*.6,0,0,TAU);ctx.moveTo(x-s*1.4,y);ctx.lineTo(x-s*2.5,y-s*.7);ctx.lineTo(x-s*2.5,y+s*.7);ctx.fill()}}}
 // 5: ışık huzmeleri (gündüz)
 if(st>=5&&day>.05){ctx.globalCompositeOperation="lighter";for(let i=0;i<4;i++){const x0=W*(.18+i*.21)+Math.sin(t*.07+i*1.9)*W*.05,wd=W*(.05+.03*Math.sin(t*.11+i)),a=.13*day*(.6+.4*Math.sin(t*.23+i*2.3));const g=ctx.createLinearGradient(0,0,0,H*.9);g.addColorStop(0,"rgba(255,250,220,"+a+")");g.addColorStop(1,"rgba(255,250,220,0)");ctx.fillStyle=g;ctx.beginPath();ctx.moveTo(x0,0);ctx.lineTo(x0+wd,0);ctx.lineTo(x0+wd*2.4+W*.12,H*.9);ctx.lineTo(x0+W*.12,H*.9);ctx.closePath();ctx.fill()}ctx.globalCompositeOperation="source-over"}
 // 4: yelpaze mercanlar / su bitkisi demetleri (orta zemin)
 if(st>=4){const sz=Math.round(Math.min(256,H*.22));ctx.globalAlpha=(.8+.15*day)*(1-.45*n);for(const f of S.fans){const im=fanImg(f,P,w,sz),hh=f.h*H/.17*.17*1.2,ww=hh,sk=Math.sin(t*.5+f.ph)*.04;ctx.save();ctx.translate(f.x*W,H*.99);ctx.transform(1,0,sk,1,0,0);ctx.drawImage(im,-ww/2,-hh,ww,hh);ctx.restore()}ctx.globalAlpha=1}
 // 2 ve 4: yosun kümeleri (sol, sonra sağ); 7: uçlarında çiçek/polip açar
 ctx.globalAlpha=.93*(1-.5*n);if(st>=2)drawWeeds(ctx,S.L,W,H,t,P,n,low,st>=7);if(st>=4)drawWeeds(ctx,S.R,W,H,t,P,n,low,st>=7);ctx.globalAlpha=1;
 // 1: kumdan yükselen kabarcık sütunları
 {const r0=Math.max(2.4,W/330);for(const c of S.col){const N=low?6:12;for(let i=0;i<N;i++){const u=((t*.11+c.ph+i/N)%1),y=H*(.97-u*.9),x=c.x*W+Math.sin(t*2.1+i*1.7)*r0*3*u,r=r0*(1+u*1.4);ctx.globalAlpha=.8*(1-u*.5);ctx.strokeStyle="rgba(230,250,255,.9)";ctx.lineWidth=Math.max(.8,r*.35);ctx.beginPath();ctx.arc(x,y,r,0,TAU);ctx.stroke();ctx.fillStyle="rgba(255,255,255,.7)";ctx.beginPath();ctx.arc(x-r*.35,y-r*.35,r*.3,0,TAU);ctx.fill()}}ctx.globalAlpha=1}
 // 3: süzülen su parçacıkları (deniz karı)
 if(st>=3){ctx.fillStyle=n>.5?"rgba(200,240,255,.55)":"rgba(255,255,255,.5)";const N=low?18:S.snow.length;for(let i=0;i<N;i++){const p=S.snow[i],y=((p.y+t*p.v)%1)*H,x=(p.x+Math.sin(t*.3+p.dr)*.01)*W;ctx.globalAlpha=.35+.25*Math.sin(t+p.dr);ctx.fillRect(x,y,p.s*1.6,p.s*1.6)}ctx.globalAlpha=1}
 // 6: parlayan plankton (gece belirgin, gündüz hafif)
 if(st>=6){ctx.globalCompositeOperation="lighter";const a0=.35+.65*n;for(const p of S.pl){const x=(p.x+.03*Math.sin(t*p.v+p.ph))*W,y=(p.y+.02*Math.cos(t*p.v*1.3+p.ph))*H,pu=.5+.5*Math.sin(t*1.7+p.ph*3),r=p.s*Math.max(2,W/360)*(1+pu);ctx.globalAlpha=a0*(.35+.65*pu);const g=ctx.createRadialGradient(x,y,0,x,y,r*3);g.addColorStop(0,P.glow);g.addColorStop(1,"rgba(0,0,0,0)");ctx.fillStyle=g;ctx.fillRect(x-r*3,y-r*3,r*6,r*6)}ctx.globalAlpha=1;ctx.globalCompositeOperation="source-over"}
 ctx.restore()}
// aşama atlayınca kısa kutlama: tabandan yükselen parıltılar
let burst=null;function celebrate(){burst={t0:performance.now()}}
// nadir ziyaretçi: parlayan denizanası; ekranı 26 sn'de yavaşça geçer, dokununca kaybolur (ödülü oyun verir)
let V=null,pop=null;
function spawnV(){if(V)return;const d=Math.random()<.5?1:-1;V={t0:performance.now(),dur:26000,d,y0:.22+Math.random()*.4,hue:Math.random()<.5?"#9fe9ff":"#ffb8f0",x:0,y:0,R:0}}
function vPos(W,H){if(!V)return null;const a=(performance.now()-V.t0)/V.dur;if(a>1){V=null;return null}const t=performance.now()/1000,u=V.d>0?a:1-a;V.x=(-.08+u*1.16)*W;V.y=(V.y0+.04*Math.sin(t*.9))*H;V.R=Math.max(16,Math.min(W,H)*.055);V.pu=.5+.5*Math.sin(t*2.6);return V}
function hitV(x,y){if(!V||!V.R)return false;const dx=x-V.x,dy=y-V.y;if(dx*dx+dy*dy>(V.R*1.9)**2)return false;pop={x:V.x,y:V.y,c:V.hue,t0:performance.now()};V=null;return true}
function drawV(ctx,W,H){const v=vPos(W,H);if(v){const t=performance.now()/1000,R=v.R*(1+.08*v.pu),sq=1-.12*v.pu;ctx.save();ctx.translate(v.x,v.y);
 ctx.globalCompositeOperation="lighter";const g=ctx.createRadialGradient(0,0,0,0,0,R*2.6);g.addColorStop(0,"rgba(255,255,255,.35)");g.addColorStop(.4,v.hue+"55");g.addColorStop(1,"rgba(0,0,0,0)");ctx.fillStyle=g;ctx.fillRect(-R*2.6,-R*2.6,R*5.2,R*5.2);ctx.globalCompositeOperation="source-over";
 // dokungaçlar
 ctx.strokeStyle=v.hue;ctx.lineCap="round";for(let i=0;i<7;i++){const x0=(i/6-.5)*R*1.4;ctx.globalAlpha=.55;ctx.lineWidth=Math.max(1.2,R*.07);ctx.beginPath();ctx.moveTo(x0,R*.2);for(let k=1;k<=6;k++){const yy=R*.2+k*R*.38,xx=x0+Math.sin(t*2.2+i*1.3+k*.8)*R*.16*k/3;ctx.lineTo(xx,yy)}ctx.stroke()}
 // şemsiye
 ctx.globalAlpha=.85;const bg=ctx.createRadialGradient(0,-R*.3,R*.1,0,0,R*1.1);bg.addColorStop(0,"#ffffff");bg.addColorStop(.5,v.hue);bg.addColorStop(1,v.hue+"88");ctx.fillStyle=bg;ctx.beginPath();ctx.ellipse(0,0,R,R*.78*sq,0,Math.PI,0);ctx.quadraticCurveTo(R*.5,R*.32,0,R*.22);ctx.quadraticCurveTo(-R*.5,R*.32,-R,0);ctx.fill();
 ctx.globalAlpha=.9;ctx.fillStyle="#fff";ctx.beginPath();ctx.ellipse(-R*.35,-R*.4*sq,R*.16,R*.09,-.5,0,TAU);ctx.fill();
 // ipucu parıltısı
 ctx.globalAlpha=.6+.4*v.pu;ctx.fillStyle="#fffbe0";const s=R*.18;ctx.beginPath();ctx.moveTo(R*.9,-R*.9-s);ctx.lineTo(R*.9+s*.3,-R*.9);ctx.lineTo(R*.9,-R*.9+s);ctx.lineTo(R*.9-s*.3,-R*.9);ctx.closePath();ctx.fill();ctx.restore()}
 if(pop){const a=(performance.now()-pop.t0)/1000;if(a>1.2)pop=null;else{ctx.save();ctx.globalCompositeOperation="lighter";for(let i=0;i<18;i++){const an=i/18*TAU,d=a*90;ctx.globalAlpha=1-a/1.2;ctx.fillStyle=i%2?pop.c:"#fff6c0";ctx.beginPath();ctx.arc(pop.x+Math.cos(an)*d,pop.y+Math.sin(an)*d,3,0,TAU);ctx.fill()}ctx.restore()}}}
function fx(ctx,W,H){try{drawV(ctx,W,H)}catch(e){}if(!burst)return;const a=(performance.now()-burst.t0)/1000;if(a>2.4){burst=null;return}ctx.save();ctx.globalCompositeOperation="lighter";const r=rng(77);for(let i=0;i<60;i++){const x=r()*W,sp=.25+r()*.5,y=H-(a*sp*H),s=1.5+r()*3;ctx.globalAlpha=Math.max(0,1-a/2.4)*(.5+.5*Math.sin(a*8+i));ctx.fillStyle=i%3?"#bfffe0":"#fff3b0";ctx.beginPath();ctx.arc(x+Math.sin(a*3+i)*8,y,s,0,TAU);ctx.fill()}ctx.restore()}
window.AKVCAN={draw,celebrate,fx,spawnV,hitV,vp:()=>V};
})();
