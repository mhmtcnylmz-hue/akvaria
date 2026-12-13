// Akvaria Lite: canlı arka plan.
// Tank resmi oyunun arkasındaki ayrı bir WebGL tuvalinde çizilir:
//  · su kırılması: resim suyun içinden bakılıyormuş gibi çok hafif ve yavaş dalgalanır
//  · ışık: yüzeyden gelen ışık yavaşça yer değiştirir; ara sıra bulut geçmiş gibi tank birkaç saniye hafifçe kararıp açılır
// Oyunun kendi arka plan resimleri (bgA, bgB) bu katmanın altında kalır (geçişte B de burada karıştırılır); bu katman hazır değilse ya da kapalıysa onlar görünür.
// Efektler ayarı Düşük'teyken ya da Grafik Düşük'teyken katman gizlenir (eski sabit resim).
(function(){"use strict";
let cv=null,gl=null,pr=null,U={},dead=false,TX={},on=false,lastR=0;
const VS="#version 300 es\nin vec2 p;out vec2 q;void main(){q=p*.5+.5;q.y=1.-q.y;gl_Position=vec4(p,0.,1.);}";
const FS=`#version 300 es
precision mediump float;in vec2 q;out vec4 o;
uniform sampler2D A,B;uniform float mB,t,amp,dim,day,hasB;uniform vec2 res,szA,szB;uniform vec3 tc,gc;
vec2 cover(vec2 px,vec2 sz){float s=max(res.x/sz.x,res.y/sz.y);vec2 d=sz*s,off=(res-d)*vec2(.5,.72);return (px-off)/d;}
void main(){vec2 px=q*res;
 // su kırılması: birkaç yavaş dalga üst üste; ekranın üstünde (yüzeye yakın) biraz daha belirgin
 float k=amp*(1.15-.35*q.y);
 vec2 w=vec2(sin(q.y*23.+t*1.1)+.6*sin(q.y*9.-t*.7+q.x*6.),sin(q.x*19.+t*.9)+.6*cos(q.x*8.+q.y*10.-t*.6))*k;
 vec2 ua=clamp(cover(px,szA)+w,.001,.999);vec4 c=texture(A,ua);
 if(hasB>.5&&mB>.001){vec2 ub=clamp(cover(px,szB)+w,.001,.999);c=mix(c,texture(B,ub),mB);}
 // yüzeyden gelen ışık: yavaşça kayan geniş parlak bantlar (üstte güçlü, aşağıda zayıf)
 float band=sin(q.x*5.+t*.13+sin(q.y*3.+t*.09)*1.4)*.5+.5;band=band*band;
 float L=1.+.10*day*band*(1.-q.y*.8);
 // bulut gölgesi: yumuşak, geniş, yavaş giden bir karartma deseni + ara sıra bütün tankın hafifçe kararması
 float cl=.5+.5*sin(q.x*2.3-t*.05+cos(q.y*1.7+t*.03)*1.3)*sin(q.y*1.9+t*.04);
 L*=1.-dim*(.55+.45*cl)-.05*day*cl*cl;
 // gün batımı / doğumu (sürüm 283): sahne sıcak tona kayar, yüzeyden turuncu (sabah pembe) bir ışık süzülür
 vec3 col=c.rgb*L*tc;float sky=(1.-q.y);col+=gc*sky*sky*(.75+.25*band);
 o=vec4(col,1.);}`;
function init(ref){if(gl||dead)return!!gl;try{cv=document.createElement("canvas");cv.className="cvl";cv.style.cssText="position:absolute;pointer-events:none;opacity:0;transition:opacity .6s";ref.after(cv);
 gl=cv.getContext("webgl2",{alpha:false,antialias:false,premultipliedAlpha:false,powerPreference:"low-power"});if(!gl){dead=true;cv.remove();return false}
 const sh=(ty,s)=>{const x=gl.createShader(ty);gl.shaderSource(x,s);gl.compileShader(x);if(!gl.getShaderParameter(x,gl.COMPILE_STATUS))throw gl.getShaderInfoLog(x);return x};
 pr=gl.createProgram();gl.attachShader(pr,sh(gl.VERTEX_SHADER,VS));gl.attachShader(pr,sh(gl.FRAGMENT_SHADER,FS));gl.linkProgram(pr);gl.useProgram(pr);
 for(const n of ["A","B","mB","t","amp","dim","day","hasB","res","szA","szB","tc","gc"])U[n]=gl.getUniformLocation(pr,n);
 const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);const l=gl.getAttribLocation(pr,"p");gl.enableVertexAttribArray(l);gl.vertexAttribPointer(l,2,gl.FLOAT,false,0,0);
 gl.uniform1i(U.A,0);gl.uniform1i(U.B,1);
 cv.addEventListener("webglcontextlost",e=>{e.preventDefault();dead=true;gl=null;try{cv.remove()}catch(_){}});return true}catch(e){dead=true;gl=null;try{cv&&cv.remove()}catch(_){}return false}}
// arka plan öğesinin resmi (CSS değişkeninden çözülür) → doku; aynı adres bir kez yüklenir
function urlOf(el){try{const m=/url\(["']?([^"')]+)["']?\)/.exec(getComputedStyle(el).backgroundImage||"");return m?m[1]:""}catch(e){return""}}
function tex(u){if(!u)return null;let o=TX[u];if(o)return o.ok?o:null;o=TX[u]={ok:false};const im=new Image();im.onload=()=>{try{const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,im);gl.generateMipmap(gl.TEXTURE_2D);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
 o.t=t;o.w=im.naturalWidth;o.h=im.naturalHeight;o.ok=true}catch(e){}};im.src=u;return null}
// bulut geçişi: 35–70 sn'de bir, 6–10 sn süren yumuşak kararma
let cN=0,cS=0,cE=0,cD=0;
function cloud(now){if(!cN)cN=now+20000+Math.random()*20000;if(now>cN&&!cE){cS=now;cE=now+6000+Math.random()*4000;cD=.13+Math.random()*.09;cN=cE+35000+Math.random()*35000}
 if(!cE)return 0;if(now>cE){cE=0;return 0}const p=(now-cS)/(cE-cS),e=Math.sin(Math.PI*p);return cD*e*e}
const st={dim:0};
// her karede oyundan çağrılır. A, B: oyunun arka plan öğeleri; off: kapalı mı; day: gündüz oranı (0 gece, 1 gündüz)
// gold: gün batımı/doğumu ışığı (0–1), morn: sabah mı (sabah pembe, akşam turuncu)
function tick(A,B,off,day,gold,morn){gold=gold||0;if(dead)return;if(off){if(on){on=false;if(cv)cv.style.opacity="0"}st.dim=0;return}
 if(!init(B||A))return;const now=performance.now();
 let bo=0;if(B&&B.style.opacity!=="0")try{bo=parseFloat(getComputedStyle(B).opacity)||0}catch(e){}
 const ta=tex(urlOf(A)),tb=bo>.001?tex(urlOf(B)):null;if(!ta)return;
 // saniyede 30 kez yenilenir (dalga yavaş, fark edilmez; telefonda iş yarıya iner)
 if(now-lastR<31&&on)return;lastR=now;
 const dpr=Math.min(1.5,window.devicePixelRatio||1),r=cv.getBoundingClientRect(),w=Math.max(2,Math.round(r.width*dpr)),h=Math.max(2,Math.round(r.height*dpr));
 if(cv.width!==w||cv.height!==h){cv.width=w;cv.height=h}if(cv.style.filter!==A.style.filter)cv.style.filter=A.style.filter;
 const dm=cloud(now)*(.4+.6*day);st.dim=dm;
 gl.viewport(0,0,w,h);gl.useProgram(pr);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,ta.t);gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,tb?tb.t:ta.t);
 gl.uniform1f(U.mB,tb?bo:0);gl.uniform1f(U.hasB,tb?1:0);gl.uniform1f(U.t,now/1000);gl.uniform1f(U.amp,.0016);gl.uniform1f(U.dim,dm);gl.uniform1f(U.day,day);
 const g=gold;if(morn){gl.uniform3f(U.tc,1+.10*g,1-.03*g,1-.06*g);gl.uniform3f(U.gc,.20*g,.11*g,.13*g)}else{gl.uniform3f(U.tc,1+.16*g,1-.03*g,1-.24*g);gl.uniform3f(U.gc,.26*g,.12*g,.03*g)}
 gl.uniform2f(U.res,w,h);gl.uniform2f(U.szA,ta.w,ta.h);gl.uniform2f(U.szB,tb?tb.w:ta.w,tb?tb.h:ta.h);gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
 if(!on){on=true;cv.style.opacity="1"}}
window.AKVSU={tick,st};
})();
