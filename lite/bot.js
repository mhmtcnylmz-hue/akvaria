// sürüm 302–303: kendi kendine öğrenen oyun botu (sadece ?bot=1 ile bir kez açılan cihazlarda görünür)
// Bota oyunun kuralları öğretilmez. Ekranda tıklanabilen her şeyi ve tankın her bölgesini "hareket" olarak görür.
// Sürüm 303: derin pekiştirmeli öğrenme (Deep Q-Network). Küçük bir sinir ağı (2 gizli katman, 64+64 nöron, ReLU, Adam)
// oyunun durumu + hareketin özelliklerinden "bu hareket ileride ne kadar kazandırır" değerini (Q) tahmin eder.
// Deneyimler bir hafızada (experience replay) birikir, ağ her adımda rastgele örneklerle eğitilir; hedef ağ ile kararlı tutulur.
// Keşif: ε-açgözlü + hiç denenmemiş hareketlere merak payı. Ağın ağırlıkları cihazda saklanır.
// Bu sırada çıkan hataları, bozuk değerleri (NaN, eksi altın) ve takılmaları son hareketleriyle birlikte kaydeder.
// Güvenlik: başka oyunculara dokunan ekranlar (mesaj, takas, hediye, komşular), yönetici paneli, kayıt silme/geri yükleme,
// Google hesabı, dil, bağlantılar ve reklamlar engellidir. Başlarken kaydın yedeği alınır ("Yedeğe dön").
(function(){
"use strict";
var LS=window.localStorage;function lg(k){try{return LS.getItem(k)}catch(e){return null}}function ls(k,v){try{LS.setItem(k,v)}catch(e){}}
try{if(/[?&]bot=1\b/.test(location.search))ls("akvBot","1");if(/[?&]bot=0\b/.test(location.search))ls("akvBot","0")}catch(e){}
if(lg("akvBot")!=="1")return;
var EN=window.AKV_LANG==="en";function T(tr,en){return EN?en:tr}
var G=null,ON=false,TIMER=null,STEP_MS=1400;
var NC={};try{NC=JSON.parse(lg("akvBotN")||"{}")||{}}catch(e){NC={}}// hareket başına deneme sayısı (merak payı için)
// ---------- küçük sinir ağı (MLP) ----------
var SD=24,AD=52,IN=SD+AD,H1=64,H2=64,GAM=.9,LR=.001;
var SHEETS=["tank","shop","fish","quest","ach","wheel","set","rank","book","cards","inv","other"];
function rnd(n,sc){var a=new Float32Array(n);for(var i=0;i<n;i++){var u=Math.random()||1e-9,v=Math.random();a[i]=Math.sqrt(-2*Math.log(u))*Math.cos(6.2831853*v)*sc}return a}
function netNew(){return{W1:rnd(IN*H1,Math.sqrt(2/IN)),b1:new Float32Array(H1),W2:rnd(H1*H2,Math.sqrt(2/H1)),b2:new Float32Array(H2),W3:rnd(H2,Math.sqrt(1/H2)),b3:new Float32Array(1)}}
var PK=["W1","b1","W2","b2","W3","b3"];
function netCopy(n){var o={};PK.forEach(function(k){o[k]=new Float32Array(n[k])});return o}
function netSave(n){try{var all=PK.map(function(k){return n[k]}),len=all.reduce(function(a,x){return a+x.length},0),f=new Float32Array(len),o=0;all.forEach(function(x){f.set(x,o);o+=x.length});
 var b=new Uint8Array(f.buffer),s="";for(var i=0;i<b.length;i+=8192)s+=String.fromCharCode.apply(null,b.subarray(i,i+8192));ls("akvBotNN",JSON.stringify({v:1,in:IN,h:[H1,H2],w:btoa(s),u:UPD}))}catch(e){}}
function netLoad(){try{var j=JSON.parse(lg("akvBotNN")||"null");if(!j||j.in!==IN||j.h[0]!==H1||j.h[1]!==H2)return null;var s=atob(j.w),b=new Uint8Array(s.length);for(var i=0;i<s.length;i++)b[i]=s.charCodeAt(i);
 var f=new Float32Array(b.buffer),n={},o=0,sz={W1:IN*H1,b1:H1,W2:H1*H2,b2:H2,W3:H2,b3:1};PK.forEach(function(k){n[k]=f.slice(o,o+sz[k]);o+=sz[k]});UPD=j.u||0;return n}catch(e){return null}}
var UPD=0,NET=netLoad()||netNew(),TGT=netCopy(NET),LOSS=0;
var AM={},AV={},ATT=0;PK.forEach(function(k){AM[k]=new Float32Array(NET[k].length);AV[k]=new Float32Array(NET[k].length)});
function fwd(n,x,keep){var h1=new Float32Array(H1),h2=new Float32Array(H2),i,j,s;
 for(j=0;j<H1;j++){s=n.b1[j];for(i=0;i<IN;i++)if(x[i])s+=x[i]*n.W1[i*H1+j];h1[j]=s>0?s:0}
 for(j=0;j<H2;j++){s=n.b2[j];for(i=0;i<H1;i++)if(h1[i])s+=h1[i]*n.W2[i*H2+j];h2[j]=s>0?s:0}
 s=n.b3[0];for(i=0;i<H2;i++)s+=h2[i]*n.W3[i];if(keep){keep.h1=h1;keep.h2=h2}return s}
// bir mini parti için gradyan biriktir + Adam adımı
function trainBatch(B){var G2={};PK.forEach(function(k){G2[k]=new Float32Array(NET[k].length)});var L=0;
 for(var b=0;b<B.length;b++){var e=B[b],x=e.x,c={},q=fwd(NET,x,c),t=e.r;if(e.x2)t+=GAM*fwd(TGT,e.x2);var d=q-t;if(d>1)d=1;else if(d<-1)d=-1;L+=Math.abs(q-t);// Huber kaybı
  var i,j;G2.b3[0]+=d;var g2=new Float32Array(H2);for(i=0;i<H2;i++){G2.W3[i]+=d*c.h2[i];g2[i]=c.h2[i]>0?d*NET.W3[i]:0}
  var g1=new Float32Array(H1);for(j=0;j<H2;j++){if(!g2[j])continue;G2.b2[j]+=g2[j];for(i=0;i<H1;i++){if(c.h1[i])G2.W2[i*H2+j]+=g2[j]*c.h1[i];g1[i]+=g2[j]*NET.W2[i*H2+j]}}
  for(j=0;j<H1;j++){if(c.h1[j]<=0)continue;G2.b1[j]+=g1[j];for(i=0;i<IN;i++)if(x[i])G2.W1[i*H1+j]+=g1[j]*x[i]}}
 ATT++;var b1=.9,b2=.999,c1=1-Math.pow(b1,ATT),c2=1-Math.pow(b2,ATT);
 PK.forEach(function(k){var W=NET[k],g=G2[k],m=AM[k],v=AV[k];for(var i=0;i<W.length;i++){var gi=g[i]/B.length;if(!gi&&!m[i])continue;m[i]=b1*m[i]+(1-b1)*gi;v[i]=b2*v[i]+(1-b2)*gi*gi;W[i]-=LR*(m[i]/c1)/(Math.sqrt(v[i]/c2)+1e-8)}});
 UPD++;LOSS=LOSS*.98+.02*(L/B.length);if(UPD%300===0)TGT=netCopy(NET)}
// ---------- özellikler ----------
function hsh(t){var h=2166136261;for(var i=0;i<t.length;i++){h^=t.charCodeAt(i);h=Math.imul(h,16777619)}return (h>>>0)}
function sVec(s,cx){var v=new Float32Array(SD);if(!s)return v;var f=Math.max(1,s.f);
 v[0]=Math.log1p(Math.max(0,s.c))/12;v[1]=Math.log1p(Math.max(0,s.g))/8;v[2]=s.l/40;v[3]=Math.min(1,s.f/Math.max(1,s.cap));v[4]=(s.d||0)/100;v[5]=(s.sick||0)/f;v[6]=(s.hu==null?1:s.hu/100);v[7]=(s.ad||0)/f;
 v[8]=s.feed?1:0;v[9]=s.tank==="salt"?1:0;v[10]=Math.min(1,s.f/20);v[11]=Math.log1p(Math.max(0,s.val||0))/12;var sh=(cx||"tank").split("+")[0],k=SHEETS.indexOf(sh);v[12+(k<0?SHEETS.length-1:k)]=1;return v}
function aVec(a){var v=new Float32Array(AD);var toks=String(a.k).toLowerCase().split(/[#\[\]=:@,|\s]+/).filter(Boolean);
 toks.forEach(function(t){v[hsh(t)%46]+=1});v[46]=a.tap?1:0;v[47]=a.fn?1:0;v[48]=a.el?1:0;
 if(a.tap){v[49]=a.tap[0]/innerWidth;v[50]=a.tap[1]/innerHeight}v[51]=1/Math.sqrt(1+(NC[a.k]||0));return v}
function xOf(sv,a){var x=new Float32Array(IN);x.set(sv,0);x.set(aVec(a),SD);return x}
// ---------- deneyim hafızası ----------
var MEM=[],MEMN=4000,MI=0;function remember(e){if(MEM.length<MEMN)MEM.push(e);else{MEM[MI]=e;MI=(MI+1)%MEMN}}
function learn(n){if(MEM.length<64)return;for(var k=0;k<n;k++){var B=[];for(var i=0;i<16;i++)B.push(MEM[Math.random()*MEM.length|0]);trainBatch(B)}}
var STAT={steps:0,c0:0,g0:0,l0:0,start:0,bugs:[],trail:[]};
var BLOCK_SEC={dm:1,chat:1,trade:1,gift:1,map:1,adm:1,set:1,snd:1};// ayarlar: oyuncunun tercihlerini değiştirmesin, bazıları sayfayı yeniler
var BLOCK_ID=/^(set|oriBtn|uiBtn|fbLink|fbOut|fbDel|bkCopy|bkLoad|bkIn|bkPaste|nickIn|nickSave|langBtn|lang|privLink|anlBtn|botBtn|admBtn|chatBtn|chatSend|chatIn|wspinAd|camBtn|shotBtn|shotShare|shotDl|shotX|autoLockBtn|zenBtn)$/;
var BLOCK_TX=/google|bulut|cloud|\bsil\b|sıfırla|reset|yedek|backup|restore|geri yükle|çıkış|çık\b|sign out|log ?out|gizlilik|privacy|\bdil\b|language|english|türkçe|(?:^|[\s(])(?:izle|İzle)|watch|📺|paylaş|share|davet|invite|komşu|neighbo|mesaj|message|takas|trade|hediye gönder|send gift|bot|fotoğraf|photo|📸|\bindir\b|download|kilit|\block\b/i;
var BLOCK_SEL='a[href],input[type=file],textarea,input[type=text],input[type=search],input[type=email],[data-adord],[data-adgrow],[data-adegg],[data-adgift],#adFake,#admBox,#botPanel,#shotm,[data-lock]';

function st(){try{return G.st()}catch(e){return null}}
function score(s){return s?(s.c+(s.val||0)+150*s.g+3*s.x+400*s.l+60*s.disc):0}// servet = altın + tanklardaki balıkların satış değeri (oyuncunun ekranda gördüğü "değer")// zümrüt pahalı sayılır (altına çevirip harcamayı öğrenmesin)
function ctxKey(){var s=G&&G.sheet&&G.sheet();var f=st();return (s||"tank")+(f&&f.feed?"+yem":"")}
// dokunulan noktadaki en üstteki öğe (botun kendi paneli yok sayılır)
function hit(x,y){var L=document.elementsFromPoint(x,y);for(var i=0;i<L.length;i++)if(!L[i].closest("#botPanel"))return L[i];return null}
function visible(el){var r=el.getBoundingClientRect();if(r.width<4||r.height<4)return false;if(r.bottom<0||r.right<0||r.top>innerHeight||r.left>innerWidth)return false;
 var cs=getComputedStyle(el);if(cs.visibility==="hidden"||cs.display==="none"||+cs.opacity<.05||cs.pointerEvents==="none")return false;
 var x=Math.min(innerWidth-1,Math.max(0,r.left+r.width/2)),y=Math.min(innerHeight-1,Math.max(0,r.top+r.height/2)),top=hit(x,y);
 return !!top&&(top===el||el.contains(top)||top.contains(el))}
// kilitli balığa ait satış/seçme düğmeleri (oyuncunun koruduğu balıklar satılmaz)
function lockedEl(el,LK){var d=el.dataset||{};for(var k in d)if(/sel/i.test(k)&&LK[String(d[k])])return true;return false}
function keyOf(el){if(el.id)return "#"+el.id;var d=el.dataset||{},ks=Object.keys(d).filter(function(k){return k!=="tip"});
 if(ks.length)return el.tagName.toLowerCase()+"["+ks[0]+"="+String(d[ks[0]]).slice(0,24)+"]";
 var t=(el.getAttribute("aria-label")||el.textContent||"").replace(/[\d.,]+/g,"#").replace(/\s+/g," ").trim().slice(0,28);return el.tagName.toLowerCase()+":"+t}
function blocked(el){if(el.closest(BLOCK_SEL))return true;if(el.id&&BLOCK_ID.test(el.id))return true;
 var sec=el.closest(".sec");if(sec&&BLOCK_SEC[sec.dataset.k])return true;
 var t=(el.getAttribute("aria-label")||el.textContent||"")+" "+(el.title||"");return BLOCK_TX.test(t)}
function actions(){var L=[],seen={};var els=document.querySelectorAll("button,select,[data-tab],[role=button],.fish-card[data-id],[data-buy],[data-sell],[data-q],[data-claim],[onclick]");
 var LK={};try{(G.lockIds&&G.lockIds()||[]).forEach(function(i){LK[i]=1})}catch(e){}var ED=false;try{ED=(st()||{}).ed==="place"}catch(e){}
 for(var i=0;i<els.length;i++){var el=els[i];if(el.disabled||blocked(el)||!visible(el)||lockedEl(el,LK))continue;var k=keyOf(el);if(seen[k])continue;seen[k]=1;L.push({k:k,el:el})}
 // tank bölgeleri: menü kapalıyken tankın 4x5 ızgarasına dokunma (balık, sandık, para, yem modu)
 if(!(G.sheet&&G.sheet())&&G.canvas){var r=G.canvas.getBoundingClientRect();var onTank=function(x,y){return hit(Math.min(innerWidth-1,Math.max(0,x)),Math.min(innerHeight-1,Math.max(0,y)))===G.canvas};
  for(var a=0;a<3;a++)for(var b=0;b<3;b++){var tx=r.left+r.width*(a+.5)/3,ty=r.top+r.height*(.18+.72*(b+.5)/3);if(onTank(tx,ty))L.push({k:"tank@"+a+","+b,tap:[tx,ty]})}
  // gördüğü bir balığa dokunma (oyuncu da balıkları görür; kuralı bilmez, sadece nereye dokunacağını)
  var fp=(G.fish&&G.fish()||[]).filter(function(q){return !q[2]});if(fp.length){var f=fp[Math.random()*fp.length|0],fx=r.left+r.width*f[0],fy=r.top+r.height*f[1];if(onTank(fx,fy))L.push({k:"balığa dokun",tap:[fx,fy]})}}
 // kaydırma: ekranın ortasındaki kaydırılabilir alanı aşağı/yukarı kaydırır (taşan pencerelerin alttaki düğmelerine ulaşmak için)
 // balık yerleştirme modu: alınan balığı tanka bırakmadan iptal etmesin
 if(ED){var T2=L.filter(function(a){return a.tap});if(T2.length)return T2}
 var sc=scroller();if(sc){if(sc.scrollTop+sc.clientHeight<sc.scrollHeight-4)L.push({k:"aşağı kaydır",fn:function(){sc.scrollBy(0,sc.clientHeight*.6)}});if(sc.scrollTop>4)L.push({k:"yukarı kaydır",fn:function(){sc.scrollBy(0,-sc.clientHeight*.6)}})}
 L.push({k:"Esc tuşu",fn:function(){document.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",bubbles:true}))}});
 if(G.sheet&&G.sheet())L.push({k:"menüyü kapat",fn:function(){G.close()}});
 return L}
function scroller(){var e=hit(innerWidth/2,innerHeight/2);while(e&&e!==document.body){var cs=getComputedStyle(e);if(/(auto|scroll)/.test(cs.overflowY)&&e.scrollHeight>e.clientHeight+10)return e;e=e.parentElement}
 var d=document.scrollingElement;return d&&d.scrollHeight>d.clientHeight+10?d:null}
var LASTQ=[];
function pick(L,cx,sv){var eps=Math.max(.05,.6*Math.pow(.997,UPD/4),Math.min(.7,STALE/80));/* uzun süre kazanç yoksa daha çok rastgele dener */var X=L.map(function(a){return xOf(sv,a)}),Q=X.map(function(x){return fwd(NET,x)});
 LASTQ=L.map(function(a,i){return[a.k,Q[i]]}).sort(function(p,q){return q[1]-p[1]});
 var i;if(Math.random()<eps){i=Math.random()*L.length|0}else{var bs=-1e9;for(var j=0;j<L.length;j++){var u=Q[j]+.3/Math.sqrt(1+(NC[L[j].k]||0));if(u>bs){bs=u;i=j}}}
 return{a:L[i],x:X[i]}}
function tapAt(x,y){var c=G.canvas;["pointerdown","pointerup"].forEach(function(t){try{c.dispatchEvent(new PointerEvent(t,{clientX:x,clientY:y,bubbles:true,pointerId:1,pointerType:"touch",isPrimary:true}))}catch(e){}});try{c.dispatchEvent(new MouseEvent("click",{clientX:x,clientY:y,bubbles:true}))}catch(e){}}
function doAct(a){if(a.fn)return a.fn();if(a.tap)return tapAt(a.tap[0],a.tap[1]);var el=a.el;
 if(el.tagName==="SELECT"){var o=el.options;if(o.length>1){el.selectedIndex=1+(Math.random()*(o.length-1)|0);el.dispatchEvent(new Event("change",{bubbles:true}));el.dispatchEvent(new Event("input",{bubbles:true}))}return}
 el.click()}

function where(){try{var e=hit(innerWidth/2,innerHeight/2),p=[];while(e&&p.length<3&&e!==document.body){p.push(e.id?"#"+e.id:(e.tagName.toLowerCase()+(e.className&&typeof e.className==="string"?"."+e.className.split(" ")[0]:"")));e=e.parentElement}return p.join(" < ")}catch(_){return"?"}}
function bug(kind,msg){if(kind==="takılma")msg+=" · "+T("ekran: ","screen: ")+where()+(document.body.className?" ("+document.body.className+")":"");msg=String(msg||"").slice(0,260);for(var i=0;i<STAT.bugs.length;i++)if(STAT.bugs[i].m===msg){STAT.bugs[i].n++;panel();return}
 STAT.bugs.push({kind:kind,m:msg,n:1,t:new Date().toLocaleTimeString(),trail:STAT.trail.slice(-8)});
 try{var all=JSON.parse(lg("akvBotBugs")||"[]");all.push(STAT.bugs[STAT.bugs.length-1]);ls("akvBotBugs",JSON.stringify(all.slice(-60)))}catch(e){}panel()}
window.__akvBotErr=function(m){if(ON)bug("hata",m)};

var prev=null,prevKey=null,idle=0,BASE=0,STALE=0,PX=null,LASTK=null,LASTK2=null,SAME=0,LASTCX="";
function check(s){if(!s)return;if(!isFinite(s.c)||!isFinite(s.g)||!isFinite(s.l)||!isFinite(s.x))bug("bozuk değer",T("Altın/zümrüt/seviye sayı değil: ","Coins/gems/level is not a number: ")+JSON.stringify(s));
 if(s.c<0||s.g<0)bug("bozuk değer",T("Eksi bakiye: ","Negative balance: ")+s.c+" 🪙 "+s.g+" 💎");if(s.nan)bug("bozuk değer",s.nan+T(" balığın konumu/yaşı/sağlığı bozuk (NaN)"," fish have broken position/age/health (NaN)"));
 if(s.f>s.cap)bug("sınır",T("Tankta sınırdan fazla balık: ","More fish than the tank allows: ")+s.f+"/"+s.cap)}
function step(){if(!ON)return;if(document.hidden){TIMER=setTimeout(step,STEP_MS);return}
 try{if(G.visit&&G.visit())G.home();if(document.body.classList.contains("zen")){var zx=document.getElementById("zenExit");if(zx)zx.click()}/* zen modu sadece görünüm: bot girmez, girdiyse çıkar */var s=st();check(s);
  var r=0;if(prev){var d=score(s)-score(prev);STALE=Math.abs(d)>.5?0:STALE+1;var ad=d-BASE;BASE+=(d-BASE)*.05;r=(ad>0?1:ad<0?-1:0)*Math.log1p(Math.abs(ad))/4;
   // iç ödüller: merak (az denenmiş hareket) ve sıkılma (aynı hareketi tekrar tekrar yapmak)
   if(LASTK){r+=.15/Math.sqrt(NC[LASTK]||1);if(LASTK===LASTK2)r-=.08}}
  var cx=ctxKey(),L=actions();if(L.length<=3&&cx===LASTCX)SAME++;else SAME=0;LASTCX=cx;if(SAME===40){bug("takılma",T("40 adımdır aynı ekranda sadece şunlar var: ","Stuck on the same screen for 40 steps with only: ")+L.map(function(a){return a.k}).join(", "));G.close()}if(!L.length){idle++;if(idle>6){bug("takılma",T("Ekranda tıklanabilecek bir şey kalmadı (","Nothing left to tap on screen (")+cx+")");G.close();idle=0}}else idle=0;
  var sv=sVec(s,cx),P2=L.length?pick(L,cx,sv):null,a=P2&&P2.a;
  if(PX){remember({x:PX,r:r,x2:P2?P2.x:null})}PX=P2?P2.x:null;if(a){NC[a.k]=(NC[a.k]||0)+1;LASTK2=LASTK;LASTK=a.k}learn(4);
  prev=st();prevKey=a?cx+"|"+a.k:null;
  if(a){ls("akvBotLast",JSON.stringify(STAT.trail.slice(-7).concat([cx+" → "+a.k])));STAT.trail.push(cx+" → "+a.k);if(STAT.trail.length>30)STAT.trail.shift();STAT.steps++;try{doAct(a)}catch(e){bug("hata",T("Tıklarken hata: ","Error on tap: ")+a.k+" · "+(e&&e.message))}}
  if(STAT.steps%50===0){netSave(NET);ls("akvBotN",JSON.stringify(NC))}
 }catch(e){bug("bot",e&&e.message)}panel();TIMER=setTimeout(step,window.__botFast||STEP_MS)}

var CF=null,PR=null;
function start(){if(ON||!(G=window.__akvGame))return;ls("akvBotOn","1");var key="akvariaSave",cur=lg(key);if(cur){ls("akvBotBak",cur);ls("akvBotBakT",String(Date.now()))}
 ON=true;window.__akvBotOn=true;PX=null;CF=window.confirm;PR=window.prompt;window.confirm=function(){return false};window.prompt=function(){return null};
 var s=st();STAT.c0=s?s.c:0;STAT.g0=s?s.g:0;STAT.l0=s?s.l:0;STAT.start=Date.now();prev=null;prevKey=null;btnLbl();panel();step()}
function stop(){if(!ON)return;ls("akvBotOn","0");ON=false;window.__akvBotOn=false;clearTimeout(TIMER);if(CF)window.confirm=CF;if(PR)window.prompt=PR;netSave(NET);ls("akvBotN",JSON.stringify(NC));btnLbl();panel()}
function restore(){var b=lg("akvBotBak");if(!b){alert(T("Yedek yok","No backup"));return}
 if(!(CF||window.confirm)(T("Bot başlamadan önceki kayda dönülsün mü? Sonradan kazanılan her şey silinir.","Go back to the save from before the bot started? Everything gained since will be lost.")))return;
 stop();window.__nosave=true;ls("akvariaSave",b);location.reload()}

var P=null,BUGV=false;
function fmt(n){try{return Math.round(n).toLocaleString(EN?"en-US":"tr-TR")}catch(e){return String(Math.round(n))}}
function esc(t){return String(t).replace(/[&<>"]/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]})}
function panel(){if(!P){P=document.createElement("div");P.id="botPanel";P.style.cssText="position:fixed;z-index:9000;width:max-content;max-width:min(78vw,290px);background:rgba(6,30,46,.82);color:#eaf7fc;border:1px solid rgba(127,224,255,.3);border-radius:12px;padding:5px 7px;font:600 11px/1.3 system-ui,sans-serif;box-shadow:0 4px 12px rgba(0,0,0,.35);touch-action:none";document.body.appendChild(P);place();addEventListener("resize",place);
  // sürükleyerek taşıma: 🤖 simgesinden tutup istediğin yere çek, yer hatırlanır
  P.addEventListener("pointerdown",function(e){if(!e.target.closest("[data-drag]"))return;e.preventDefault();var r=P.getBoundingClientRect(),dx=e.clientX-r.left,dy=e.clientY-r.top;
   function mv(ev){POS=[(ev.clientX-dx)/innerWidth,(ev.clientY-dy)/innerHeight];place()}function up(){removeEventListener("pointermove",mv);removeEventListener("pointerup",up);ls("akvBotPos",JSON.stringify(POS))}
   addEventListener("pointermove",mv);addEventListener("pointerup",up)});
  P.addEventListener("click",function(e){var b=e.target.closest("[data-b]");if(!b)return;var k=b.dataset.b;if(k==="op"){OPEN=!OPEN;ls("akvBotPOpen",OPEN?"1":"0");panel();place()}else if(k==="go")ON?stop():start();else if(k==="bug"){BUGV=!BUGV;panel()}else if(k==="bak")restore();else if(k==="x"){stop();P.hidden=true}else if(k==="rp"){var tx=report();RPT=tx;RPV=true;var ok=function(){RPOK=true;panel();setTimeout(function(){RPOK=false;panel()},2500)};try{navigator.clipboard.writeText(tx).then(ok,function(){panel()})}catch(e){panel()}}else if(k==="rpx"){RPV=false;panel()}else if(k==="cp"){try{navigator.clipboard.writeText(JSON.stringify(STAT.bugs,null,1))}catch(e){}}else if(k==="fz"){if((CF||window.confirm)(T("Bot öğrendiklerini unutsun mu?","Make the bot forget what it learned?"))){NET=netNew();TGT=netCopy(NET);UPD=0;ATT=0;MEM=[];NC={};PK.forEach(function(k){AM[k]=new Float32Array(NET[k].length);AV[k]=new Float32Array(NET[k].length)});ls("akvBotNN","");ls("akvBotN","{}");panel()}}})}
 if(!ON&&!STAT.steps){P.hidden=true;return}P.hidden=false;var s=st()||{c:0,g:0,l:0},mins=Math.max(1,(Date.now()-STAT.start)/6e4);
 var top=LASTQ.slice(0,3);
 var dc=s.c-STAT.c0,sm=STAT.steps+' · 🪙 '+(dc>=0?"+":"")+fmt(dc);
 if(!OPEN){P.innerHTML='<div style="display:flex;gap:5px;align-items:center"><span data-drag style="cursor:move;font-size:15px;padding:0 2px">🤖</span><span style="opacity:.85">'+sm+(STAT.bugs.length?' · 🐞'+STAT.bugs.length:'')+'</span>'+B("go",ON?"⏸":"▶")+B("op","▾")+'</div>';place();return}
 var h='<div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap"><span data-drag style="cursor:move;font-size:15px">🤖</span><b>'+(ON?T("Bot oynuyor","Bot playing"):T("Bot durdu","Bot stopped"))+'</b>'+B("op","▴")+'<span style="opacity:.8">'+STAT.steps+T(" adım"," steps")+' · 🪙 '+(s.c-STAT.c0>=0?"+":"")+fmt(s.c-STAT.c0)+' · Sv '+s.l+' · '+fmt((s.c-STAT.c0)/mins)+'/dk</span></div>'+
  '<div style="display:flex;gap:6px;margin-top:6px;flex-wrap:wrap">'+B("go",ON?"⏸ "+T("Durdur","Pause"):"▶ "+T("Devam","Resume"))+B("bug","🐞 "+STAT.bugs.length)+B("bak","↩ "+T("Yedeğe dön","Restore"))+B("rp",RPOK?"✓ "+T("Kopyalandı","Copied"):"📤 "+T("Rapor","Report"))+B("fz","🧠 "+T("Unut","Forget"))+B("x","✕")+'</div>';
 h+='<div style="opacity:.75;margin-top:6px;font-weight:500">🧠 '+T("Sinir ağı: ","Neural net: ")+fmt(UPD)+T(" eğitim · hafıza "," updates · memory ")+MEM.length+T(" · hata payı "," · loss ")+LOSS.toFixed(3)+(top.length?'<br>'+T("Burada en iyi gördüğü: ","Best here: ")+top.map(function(x){return esc(x[0])+" ("+x[1].toFixed(2)+")"}).join(" · "):'')+'</div>';
 if(BUGV)h+='<div style="max-height:40vh;overflow:auto;margin-top:6px;font-weight:500">'+(STAT.bugs.length?STAT.bugs.map(function(b){return'<div style="border-top:1px solid rgba(255,255,255,.12);padding:4px 0"><b>'+esc(b.kind)+(b.n>1?" ×"+b.n:"")+'</b> · '+esc(b.t)+'<br>'+esc(b.m)+'<br><span style="opacity:.6">'+esc(b.trail.slice(-4).join(" ⟶ "))+'</span></div>'}).join("")+B("cp","📋 "+T("Kopyala","Copy")):T("Henüz hata bulmadı.","No bugs found yet."))+'</div>';
 if(RPV)h+='<div style="margin-top:6px;font-weight:500">'+T("Kopyalanmadıysa: kutuya uzun basıp tümünü seç ve kopyala, sonra Claude'a yapıştır.","If it didn't copy: long-press the box, select all, copy and paste it to Claude.")+'<textarea readonly style="display:block;width:100%;box-sizing:border-box;height:90px;margin-top:4px;font:500 10px/1.3 ui-monospace,monospace;background:rgba(0,0,0,.35);color:#eaf7fc;border:1px solid rgba(127,224,255,.3);border-radius:8px">'+esc(RPT)+'</textarea>'+B("rpx","✕ "+T("Kapat","Close"))+'</div>';
 P.innerHTML=h;place()}
var RPT="",RPV=false,RPOK=false,VER=(function(){try{return(document.currentScript.src.match(/v=(\d+)/)||[])[1]||"?"}catch(e){return"?"}})();
// 📤 Rapor: botun özetini düz metin olarak hazırlar (oyuncu kopyalayıp Claude'a yapıştırır; hiçbir yere gönderilmez)
function report(){var s=st()||{},L=[],mins=STAT.start?((Date.now()-STAT.start)/6e4):0,ua=navigator.userAgent;
 var dev=/iPhone|iPad/.test(ua)?"iOS":/Android/.test(ua)?"Android":/Mac/.test(ua)?"Mac":/Windows/.test(ua)?"Windows":"diğer";
 L.push("AKVARIA BOT RAPORU · sürüm "+VER+" · "+new Date().toLocaleString("tr-TR")+" · "+dev+" "+innerWidth+"x"+innerHeight);
 L.push("Durum: "+(ON?"oynuyor":"durdu")+" · bu oturum "+STAT.steps+" adım, "+mins.toFixed(1)+" dk");
 L.push("Altın: "+STAT.c0+" → "+s.c+" · Zümrüt: "+STAT.g0+" → "+s.g+" · Seviye: "+STAT.l0+" → "+s.l+" · XP "+s.x);
 L.push("Tank: "+s.tank+" · balık "+s.f+"/"+s.cap+" · yetişkin "+s.ad+" · hasta "+s.sick+" · kir "+Math.round(s.d||0)+" · açlık ort. "+Math.round(s.hu||0)+" · balık değeri "+Math.round(s.val||0)+" · keşfedilen tür "+s.disc);
 L.push("Sinir ağı: "+UPD+" eğitim · hafıza "+MEM.length+" · hata payı "+LOSS.toFixed(3)+" · keşif oranı "+Math.max(.05,.6*Math.pow(.997,UPD/4),Math.min(.7,STALE/80)).toFixed(2)+" · kazançsız adım "+STALE);
 var nc=Object.keys(NC).map(function(k){return[k,NC[k]]}).sort(function(a,b){return b[1]-a[1]});
 L.push("Toplam denenen farklı hareket: "+nc.length);
 L.push("En çok yaptığı: "+nc.slice(0,15).map(function(x){return x[0]+" ×"+x[1]}).join(" · "));
 L.push("Şu ekranda ("+ctxKey()+") en değerli bulduğu: "+LASTQ.slice(0,8).map(function(x){return x[0]+" "+x[1].toFixed(2)}).join(" · "));
 L.push("Son hareketler: "+STAT.trail.slice(-15).join(" | "));
 var all=[];try{all=JSON.parse(lg("akvBotBugs")||"[]")}catch(e){}
 L.push("Hatalar (bu oturum "+STAT.bugs.length+", kayıtlı "+all.length+"):");
 (all.length?all:STAT.bugs).slice(-15).forEach(function(b){L.push("- ["+b.kind+(b.n>1?" ×"+b.n:"")+"] "+b.t+" · "+b.m+" · önce: "+(b.trail||[]).slice(-4).join(" ⟶ "))});
 if(!all.length&&!STAT.bugs.length)L.push("- yok");
 return L.join("\n")}
var OPEN=lg("akvBotPOpen")==="1",POS=(function(){try{var q=JSON.parse(lg("akvBotPos")||"null");if(q&&q.length===2&&isFinite(q[0])&&isFinite(q[1]))return q}catch(e){}return[.02,.5]})();
function place(){if(!P)return;var w=P.offsetWidth||120,h=P.offsetHeight||30;P.style.left=Math.max(4,Math.min(innerWidth-w-4,POS[0]*innerWidth))+"px";P.style.top=Math.max(4,Math.min(innerHeight-h-4,POS[1]*innerHeight))+"px"}
function B(k,t){return'<button data-b="'+k+'" style="all:unset;cursor:pointer;background:rgba(127,224,255,.14);border-radius:8px;padding:3px 7px">'+t+'</button>'}
function btnLbl(){var b=document.getElementById("botBtn");if(b)b.textContent="🤖 "+T("Oyun botu: ","Game bot: ")+(ON?T("Açık","On"):T("Kapalı","Off"))}
function addBtn(){if(document.getElementById("botBtn"))return true;var g=document.getElementById("gfxBtn");if(!g)return false;var b=document.createElement("button");b.id="botBtn";b.style.gridColumn="1/-1";g.parentNode.insertBefore(b,g.nextSibling);
 b.addEventListener("click",function(){G=window.__akvGame;if(!G)return;if(ON){stop();return}
  if(!(CF||window.confirm)(T("Bot senin yerine oynayacak: her şeyi deneyerek kendi kendine öğrenir, altın ve zümrüt harcayabilir, balık satabilir. Başlamadan önce kaydın yedeklenir (panelden \"Yedeğe dön\"). Başlasın mı?","The bot will play for you: it learns by trying everything and may spend coins and gems or sell fish. Your save is backed up first (\"Restore\" on the panel). Start?")))return;
  try{document.getElementById("sheet").classList.remove("show")}catch(e){}G.close();start()});btnLbl();return true}
var tries=0;(function wait(){if(addBtn()||++tries>60)return;setTimeout(wait,500)})();
// bot açıkken sayfa yenilendiyse: son hareketleri kaydet ve 6 sn sonra kaldığı yerden devam et
if(lg("akvBotOn")==="1"&&!/[?&]bot=0\b/.test(location.search)){var last=[];try{last=JSON.parse(lg("akvBotLast")||"[]")}catch(e){}
 setTimeout(function(){if(!window.__akvGame||ON)return;G=window.__akvGame;STAT.trail=last.slice();bug("yenilenme",T("Bot oynarken sayfa yeniden yüklendi. Son hareket: ","The page reloaded while the bot was playing. Last move: ")+(last[last.length-1]||"?"));start()},6000)}
window.AKVBOT={acts:function(){G=G||window.__akvGame;return actions().map(function(a){return a.k})},start:start,stop:stop,q:function(){return{upd:UPD,mem:MEM.length,loss:LOSS,top:LASTQ.slice(0,8)}},stat:function(){return STAT}};
})();
