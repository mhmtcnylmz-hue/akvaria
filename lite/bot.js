// sürüm 302: kendi kendine öğrenen oyun botu (sadece ?bot=1 ile bir kez açılan cihazlarda görünür)
// Bota oyunun kuralları öğretilmez. Ekranda tıklanabilen her şeyi ve tankın her bölgesini "hareket" olarak görür,
// denedikçe hangisinin altın/zümrüt/XP/seviye/yeni tür getirdiğini ölçer ve iyi olanları daha sık seçer
// (UCB + merak payı: az denenen hareketler öne çıkar). Öğrendikleri cihazda saklanır, kapatıp açınca kaldığı yerden devam eder.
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
var Q={};try{Q=JSON.parse(lg("akvBotQ")||"{}")||{}}catch(e){Q={}}
var STAT={steps:0,c0:0,g0:0,l0:0,start:0,bugs:[],trail:[]};
var BLOCK_SEC={dm:1,chat:1,trade:1,gift:1,map:1,adm:1};
var BLOCK_ID=/^(uiBtn|fbLink|fbOut|fbDel|bkCopy|bkLoad|bkIn|bkPaste|nickIn|nickSave|langBtn|lang|privLink|anlBtn|botBtn|admBtn|chatBtn|chatSend|chatIn|wspinAd)$/;
var BLOCK_TX=/google|bulut|cloud|\bsil\b|sıfırla|reset|yedek|backup|restore|geri yükle|çıkış|çık\b|sign out|log ?out|gizlilik|privacy|\bdil\b|language|english|türkçe|(?:^|[\s(])(?:izle|İzle)|watch|📺|paylaş|share|davet|invite|komşu|neighbo|mesaj|message|takas|trade|hediye gönder|send gift|bot/i;
var BLOCK_SEL='a[href],input[type=file],textarea,input[type=text],input[type=search],input[type=email],[data-adord],[data-adgrow],[data-adegg],[data-adgift],#adFake,#admBox,#botPanel';

function st(){try{return G.st()}catch(e){return null}}
function score(s){return s?(s.c+150*s.g+3*s.x+400*s.l+60*s.disc):0}// zümrüt pahalı sayılır (altına çevirip harcamayı öğrenmesin)
function ctxKey(){var s=G&&G.sheet&&G.sheet();var f=st();return (s||"tank")+(f&&f.feed?"+yem":"")}
// dokunulan noktadaki en üstteki öğe (botun kendi paneli yok sayılır)
function hit(x,y){var L=document.elementsFromPoint(x,y);for(var i=0;i<L.length;i++)if(!L[i].closest("#botPanel"))return L[i];return null}
function visible(el){var r=el.getBoundingClientRect();if(r.width<4||r.height<4)return false;if(r.bottom<0||r.right<0||r.top>innerHeight||r.left>innerWidth)return false;
 var cs=getComputedStyle(el);if(cs.visibility==="hidden"||cs.display==="none"||+cs.opacity<.05||cs.pointerEvents==="none")return false;
 var x=Math.min(innerWidth-1,Math.max(0,r.left+r.width/2)),y=Math.min(innerHeight-1,Math.max(0,r.top+r.height/2)),top=hit(x,y);
 return !!top&&(top===el||el.contains(top)||top.contains(el))}
function keyOf(el){if(el.id)return "#"+el.id;var d=el.dataset||{},ks=Object.keys(d).filter(function(k){return k!=="tip"});
 if(ks.length)return el.tagName.toLowerCase()+"["+ks[0]+"="+String(d[ks[0]]).slice(0,24)+"]";
 var t=(el.getAttribute("aria-label")||el.textContent||"").replace(/[\d.,]+/g,"#").replace(/\s+/g," ").trim().slice(0,28);return el.tagName.toLowerCase()+":"+t}
function blocked(el){if(el.closest(BLOCK_SEL))return true;if(el.id&&BLOCK_ID.test(el.id))return true;
 var sec=el.closest(".sec");if(sec&&BLOCK_SEC[sec.dataset.k])return true;
 var t=(el.getAttribute("aria-label")||el.textContent||"")+" "+(el.title||"");return BLOCK_TX.test(t)}
function actions(){var L=[],seen={};var els=document.querySelectorAll("button,select,[data-tab],[role=button],.fish-card[data-id],[data-buy],[data-sell],[data-q],[data-claim],[onclick]");
 for(var i=0;i<els.length;i++){var el=els[i];if(el.disabled||blocked(el)||!visible(el))continue;var k=keyOf(el);if(seen[k])continue;seen[k]=1;L.push({k:k,el:el})}
 // tank bölgeleri: menü kapalıyken tankın 4x5 ızgarasına dokunma (balık, sandık, para, yem modu)
 if(!(G.sheet&&G.sheet())&&G.canvas){var r=G.canvas.getBoundingClientRect();var onTank=function(x,y){return hit(Math.min(innerWidth-1,Math.max(0,x)),Math.min(innerHeight-1,Math.max(0,y)))===G.canvas};
  for(var a=0;a<3;a++)for(var b=0;b<3;b++){var tx=r.left+r.width*(a+.5)/3,ty=r.top+r.height*(.18+.72*(b+.5)/3);if(onTank(tx,ty))L.push({k:"tank@"+a+","+b,tap:[tx,ty]})}
  // gördüğü bir balığa dokunma (oyuncu da balıkları görür; kuralı bilmez, sadece nereye dokunacağını)
  var fp=G.fish&&G.fish();if(fp&&fp.length){var f=fp[Math.random()*fp.length|0],fx=r.left+r.width*f[0],fy=r.top+r.height*f[1];if(onTank(fx,fy))L.push({k:"balığa dokun",tap:[fx,fy]})}}
 // kaydırma: ekranın ortasındaki kaydırılabilir alanı aşağı/yukarı kaydırır (taşan pencerelerin alttaki düğmelerine ulaşmak için)
 var sc=scroller();if(sc){if(sc.scrollTop+sc.clientHeight<sc.scrollHeight-4)L.push({k:"aşağı kaydır",fn:function(){sc.scrollBy(0,sc.clientHeight*.6)}});if(sc.scrollTop>4)L.push({k:"yukarı kaydır",fn:function(){sc.scrollBy(0,-sc.clientHeight*.6)}})}
 L.push({k:"Esc tuşu",fn:function(){document.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",bubbles:true}))}});
 if(G.sheet&&G.sheet())L.push({k:"menüyü kapat",fn:function(){G.close()}});
 return L}
function scroller(){var e=hit(innerWidth/2,innerHeight/2);while(e&&e!==document.body){var cs=getComputedStyle(e);if(/(auto|scroll)/.test(cs.overflowY)&&e.scrollHeight>e.clientHeight+10)return e;e=e.parentElement}
 var d=document.scrollingElement;return d&&d.scrollHeight>d.clientHeight+10?d:null}
function pick(L,cx){var N=0,i,best=null,bs=-1e9;for(i=0;i<L.length;i++){var q=Q[cx+"|"+L[i].k];N+=q?q.n:0}
 var eps=Math.max(.08,.5/Math.sqrt(1+STAT.steps/50));if(Math.random()<eps)return L[Math.random()*L.length|0];
 for(i=0;i<L.length;i++){var q2=Q[cx+"|"+L[i].k]||{n:0,v:0},u=q2.v+1.2*Math.sqrt(Math.log(N+2)/(q2.n+1))+(q2.n?0:1.5)+Math.random()*.05;if(u>bs){bs=u;best=L[i]}}return best}
function tapAt(x,y){var c=G.canvas;["pointerdown","pointerup"].forEach(function(t){try{c.dispatchEvent(new PointerEvent(t,{clientX:x,clientY:y,bubbles:true,pointerId:1,pointerType:"touch",isPrimary:true}))}catch(e){}});try{c.dispatchEvent(new MouseEvent("click",{clientX:x,clientY:y,bubbles:true}))}catch(e){}}
function doAct(a){if(a.fn)return a.fn();if(a.tap)return tapAt(a.tap[0],a.tap[1]);var el=a.el;
 if(el.tagName==="SELECT"){var o=el.options;if(o.length>1){el.selectedIndex=1+(Math.random()*(o.length-1)|0);el.dispatchEvent(new Event("change",{bubbles:true}));el.dispatchEvent(new Event("input",{bubbles:true}))}return}
 el.click()}

function bug(kind,msg){msg=String(msg||"").slice(0,220);for(var i=0;i<STAT.bugs.length;i++)if(STAT.bugs[i].m===msg){STAT.bugs[i].n++;panel();return}
 STAT.bugs.push({kind:kind,m:msg,n:1,t:new Date().toLocaleTimeString(),trail:STAT.trail.slice(-8)});
 try{var all=JSON.parse(lg("akvBotBugs")||"[]");all.push(STAT.bugs[STAT.bugs.length-1]);ls("akvBotBugs",JSON.stringify(all.slice(-60)))}catch(e){}panel()}
window.__akvBotErr=function(m){if(ON)bug("hata",m)};

var prev=null,prevKey=null,idle=0,BASE=0,HIST=[],SAME=0,LASTCX="";
function check(s){if(!s)return;if(!isFinite(s.c)||!isFinite(s.g)||!isFinite(s.l)||!isFinite(s.x))bug("bozuk değer",T("Altın/zümrüt/seviye sayı değil: ","Coins/gems/level is not a number: ")+JSON.stringify(s));
 if(s.c<0||s.g<0)bug("bozuk değer",T("Eksi bakiye: ","Negative balance: ")+s.c+" 🪙 "+s.g+" 💎");if(s.nan)bug("bozuk değer",s.nan+T(" balığın konumu/yaşı/sağlığı bozuk (NaN)"," fish have broken position/age/health (NaN)"));
 if(s.f>s.cap)bug("sınır",T("Tankta sınırdan fazla balık: ","More fish than the tank allows: ")+s.f+"/"+s.cap)}
function step(){if(!ON)return;if(document.hidden){TIMER=setTimeout(step,STEP_MS);return}
 try{if(G.visit&&G.visit())G.home();var s=st();check(s);
  if(prev&&prevKey){var d=score(s)-score(prev),ad=d-BASE;BASE+=(d-BASE)*.05;var r=(ad>0?1:ad<0?-1:0)*Math.log1p(Math.abs(ad))/4;
   // ödül son hareketlere de azalarak yazılır (bir balık alıp sonra satmak gibi gecikmeli kazançlar öğrenilsin)
   HIST.unshift(prevKey);if(HIST.length>6)HIST.pop();for(var hi=0;hi<HIST.length;hi++){var w=Math.pow(.5,hi),q=Q[HIST[hi]]||(Q[HIST[hi]]={n:0,v:0});if(!hi)q.n++;q.v+=(r-q.v)*w/Math.min(Math.max(q.n,1),40)}}
  var cx=ctxKey(),L=actions();if(L.length<=3&&cx===LASTCX)SAME++;else SAME=0;LASTCX=cx;if(SAME===40){bug("takılma",T("40 adımdır aynı ekranda sadece şunlar var: ","Stuck on the same screen for 40 steps with only: ")+L.map(function(a){return a.k}).join(", "));G.close()}if(!L.length){idle++;if(idle>6){bug("takılma",T("Ekranda tıklanabilecek bir şey kalmadı (","Nothing left to tap on screen (")+cx+")");G.close();idle=0}}else idle=0;
  var a=L.length?pick(L,cx):null;prev=st();prevKey=a?cx+"|"+a.k:null;
  if(a){ls("akvBotLast",JSON.stringify(STAT.trail.slice(-7).concat([cx+" → "+a.k])));STAT.trail.push(cx+" → "+a.k);if(STAT.trail.length>30)STAT.trail.shift();STAT.steps++;try{doAct(a)}catch(e){bug("hata",T("Tıklarken hata: ","Error on tap: ")+a.k+" · "+(e&&e.message))}}
  if(STAT.steps%25===0)ls("akvBotQ",JSON.stringify(Q));
 }catch(e){bug("bot",e&&e.message)}panel();TIMER=setTimeout(step,window.__botFast||STEP_MS)}

var CF=null,PR=null;
function start(){if(ON||!(G=window.__akvGame))return;ls("akvBotOn","1");var key="akvariaSave",cur=lg(key);if(cur){ls("akvBotBak",cur);ls("akvBotBakT",String(Date.now()))}
 ON=true;window.__akvBotOn=true;CF=window.confirm;PR=window.prompt;window.confirm=function(){return false};window.prompt=function(){return null};
 var s=st();STAT.c0=s?s.c:0;STAT.g0=s?s.g:0;STAT.l0=s?s.l:0;STAT.start=Date.now();prev=null;prevKey=null;btnLbl();panel();step()}
function stop(){if(!ON)return;ls("akvBotOn","0");ON=false;window.__akvBotOn=false;clearTimeout(TIMER);if(CF)window.confirm=CF;if(PR)window.prompt=PR;ls("akvBotQ",JSON.stringify(Q));btnLbl();panel()}
function restore(){var b=lg("akvBotBak");if(!b){alert(T("Yedek yok","No backup"));return}
 if(!(CF||window.confirm)(T("Bot başlamadan önceki kayda dönülsün mü? Sonradan kazanılan her şey silinir.","Go back to the save from before the bot started? Everything gained since will be lost.")))return;
 stop();window.__nosave=true;ls("akvariaSave",b);location.reload()}

var P=null,BUGV=false;
function fmt(n){try{return Math.round(n).toLocaleString(EN?"en-US":"tr-TR")}catch(e){return String(Math.round(n))}}
function esc(t){return String(t).replace(/[&<>"]/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]})}
function panel(){if(!P){P=document.createElement("div");P.id="botPanel";P.style.cssText="position:fixed;left:50%;transform:translateX(-50%);top:calc(6px + env(safe-area-inset-top));z-index:9000;width:max-content;max-width:min(94vw,360px);background:rgba(6,30,46,.92);color:#eaf7fc;border:1px solid rgba(127,224,255,.3);border-radius:14px;padding:8px 10px;font:600 12px/1.35 system-ui,sans-serif;box-shadow:0 6px 18px rgba(0,0,0,.4)";document.body.appendChild(P);
  P.addEventListener("click",function(e){var b=e.target.closest("[data-b]");if(!b)return;var k=b.dataset.b;if(k==="go")ON?stop():start();else if(k==="bug"){BUGV=!BUGV;panel()}else if(k==="bak")restore();else if(k==="x"){stop();P.hidden=true}else if(k==="cp"){try{navigator.clipboard.writeText(JSON.stringify(STAT.bugs,null,1))}catch(e){}}else if(k==="fz"){if((CF||window.confirm)(T("Bot öğrendiklerini unutsun mu?","Make the bot forget what it learned?"))){Q={};ls("akvBotQ","{}");panel()}}})}
 if(!ON&&!STAT.steps){P.hidden=true;return}P.hidden=false;var s=st()||{c:0,g:0,l:0},mins=Math.max(1,(Date.now()-STAT.start)/6e4);
 var top=Object.keys(Q).map(function(k){return[k,Q[k]]}).filter(function(x){return x[1].n>=3}).sort(function(a,b){return b[1].v-a[1].v}).slice(0,3);
 var h='<div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap"><b>🤖 '+(ON?T("Bot oynuyor","Bot playing"):T("Bot durdu","Bot stopped"))+'</b><span style="opacity:.8">'+STAT.steps+T(" adım"," steps")+' · 🪙 '+(s.c-STAT.c0>=0?"+":"")+fmt(s.c-STAT.c0)+' · Sv '+s.l+' · '+fmt((s.c-STAT.c0)/mins)+'/dk</span></div>'+
  '<div style="display:flex;gap:6px;margin-top:6px;flex-wrap:wrap">'+B("go",ON?"⏸ "+T("Durdur","Pause"):"▶ "+T("Devam","Resume"))+B("bug","🐞 "+STAT.bugs.length)+B("bak","↩ "+T("Yedeğe dön","Restore"))+B("fz","🧠 "+T("Unut","Forget"))+B("x","✕")+'</div>';
 if(top.length)h+='<div style="opacity:.75;margin-top:6px;font-weight:500">'+T("En iyi bulduğu: ","Best so far: ")+top.map(function(x){return esc(x[0].split("|")[1])}).join(" · ")+'</div>';
 if(BUGV)h+='<div style="max-height:40vh;overflow:auto;margin-top:6px;font-weight:500">'+(STAT.bugs.length?STAT.bugs.map(function(b){return'<div style="border-top:1px solid rgba(255,255,255,.12);padding:4px 0"><b>'+esc(b.kind)+(b.n>1?" ×"+b.n:"")+'</b> · '+esc(b.t)+'<br>'+esc(b.m)+'<br><span style="opacity:.6">'+esc(b.trail.slice(-4).join(" ⟶ "))+'</span></div>'}).join("")+B("cp","📋 "+T("Kopyala","Copy")):T("Henüz hata bulmadı.","No bugs found yet."))+'</div>';
 P.innerHTML=h}
function B(k,t){return'<button data-b="'+k+'" style="all:unset;cursor:pointer;background:rgba(127,224,255,.14);border-radius:8px;padding:4px 8px">'+t+'</button>'}
function btnLbl(){var b=document.getElementById("botBtn");if(b)b.textContent="🤖 "+T("Oyun botu: ","Game bot: ")+(ON?T("Açık","On"):T("Kapalı","Off"))}
function addBtn(){if(document.getElementById("botBtn"))return true;var g=document.getElementById("gfxBtn");if(!g)return false;var b=document.createElement("button");b.id="botBtn";b.style.gridColumn="1/-1";g.parentNode.insertBefore(b,g.nextSibling);
 b.addEventListener("click",function(){G=window.__akvGame;if(!G)return;if(ON){stop();return}
  if(!(CF||window.confirm)(T("Bot senin yerine oynayacak: her şeyi deneyerek kendi kendine öğrenir, altın ve zümrüt harcayabilir, balık satabilir. Başlamadan önce kaydın yedeklenir (panelden \"Yedeğe dön\"). Başlasın mı?","The bot will play for you: it learns by trying everything and may spend coins and gems or sell fish. Your save is backed up first (\"Restore\" on the panel). Start?")))return;
  try{document.getElementById("sheet").classList.remove("show")}catch(e){}G.close();start()});btnLbl();return true}
var tries=0;(function wait(){if(addBtn()||++tries>60)return;setTimeout(wait,500)})();
// bot açıkken sayfa yenilendiyse: son hareketleri kaydet ve 6 sn sonra kaldığı yerden devam et
if(lg("akvBotOn")==="1"&&!/[?&]bot=0\b/.test(location.search)){var last=[];try{last=JSON.parse(lg("akvBotLast")||"[]")}catch(e){}
 setTimeout(function(){if(!window.__akvGame||ON)return;G=window.__akvGame;STAT.trail=last.slice();bug("yenilenme",T("Bot oynarken sayfa yeniden yüklendi. Son hareket: ","The page reloaded while the bot was playing. Last move: ")+(last[last.length-1]||"?"));start()},6000)}
window.AKVBOT={acts:function(){G=G||window.__akvGame;return actions().map(function(a){return a.k})},start:start,stop:stop,q:function(){return Q},stat:function(){return STAT}};
})();
