"""Mutasyon kesimlerinde kuyruk kesimini düzeltir (taban'lı otomatik kayıtlar):
1) Kuyruk kesim çizgisi kuyruk sapının ortasından yüzgecin başladığı yere (sapın kuyruk tarafı ucuna) taşınır:
   böylece kuyrukla birlikte gövdenin pullu sapı sallanmaz.
2) Sırt/karın yüzgeci taban çizgisinin kuyruk ucu yeni noktaya taşınır; aradaki çıplak sap kenarı boyunca
   silüete oturan ara noktalar eklenir (gövdede çentik/kırıntı kalmaz).
3) Kuyruğun dönme noktası sapın ortasına konur.
Kullanım: python3 kuyrukduz.py albino [tür ...]   (--kuru: yazmadan göster)
"""
import sys,json,numpy as np
import mut
from PIL import Image
CF=mut.CF
ATLA={'eel','bichir','gar','sturgeon','arapaima'}  # sürekli yüzgeçli / sapı belirsiz türler

def mask(rel):
    im=Image.open(mut.os.path.join(mut.ROOT,rel)).convert('RGBA');w=1200;h=round(im.height*w/im.width)
    im=im.resize((w,h),Image.LANCZOS);a=np.zeros((h+200,1400),bool);a[100:100+h,100:1300]=np.array(im)[...,3]>60;return a

def run(M,x,y):
    x=int(round(x));y=int(round(y));col=M[:,x]
    if not (0<=y<len(col)) or not col[y]:return None
    t=y
    while t>0 and col[t-1]:t-=1
    b=y
    while b<len(col)-1 and col[b+1]:b+=1
    return t,b

def edge(M,x,y,up):
    """(x,y) yakınında silüetin üst (up) ya da alt kenarı; 30px içinde yoksa None"""
    x=int(round(x));y=int(round(y));col=M[:,x];H=len(col)
    if 0<=y<H and col[y]:
        s=-1 if up else 1;d=0
        while 0<=y+s*(d+1)<H and col[y+s*(d+1)]:
            d+=1
            if d>30:return None
        return y+s*d
    s=1 if up else -1
    for d in range(1,31):
        yy=y+s*d
        if 0<=yy<H and col[yy]:return yy
    return None

def duzelt(c,kuru=False):
    fins=c.get('fins',[]);tf=[f for f in fins if f['ad']=='kuyruk' and 'taban' in f and 'p' not in f]
    if not tf:return 'kuyruk tabanı yok'
    tf=tf[0];tb=tf['taban'];x0=tb[0][0];o0,o1=tb[0][1],tb[-1][1];M=mask(c['img'])
    # sap profili: her sütunda orta noktayı izleyerek kalınlık
    prof={};mid=(o0+o1)/2
    for x in range(int(x0)+60,int(x0)-130,-1):
        r=run(M,x,mid)
        if r is None:break
        prof[x]=r
        if r[1]-r[0]<2*(o1-o0):mid=(r[0]+r[1])/2
    if not prof:return 'sap izlenemedi'
    xs=sorted(prof);hh={x:prof[x][1]-prof[x][0] for x in xs}
    win=[x for x in xs if x0-60<=x<=x0+60]
    xn=min(win,key=lambda x:hh[x]);hmin=hh[xn]
    if xn in (win[0],win[-1]):return 'boyun bulunamadı'
    xr=None
    for x in range(xn,xs[0],-1):
        if x in hh and hh[x]>hmin*1.18:xr=x;break
    if xr is None or xn-xr>110:return 'yüzgeç kökü bulunamadı'
    nx=float(xr+4);t,b=prof[int(nx)];t,b=float(t+1),float(b-1)
    if nx>x0+40:return 'şüpheli (%.0f→%.0f)'%(x0,nx)
    # kuyruk
    tf['taban']=[[nx,t]]+([[nx,(t+b)/2]] if len(tb)>2 else [])+[[nx,b]];tf['base']=[nx+10,round((t+b)/2,1)]
    # sırt/karın uçları + sap kenarı ara noktaları
    for f in fins:
        if f is tf or 'taban' not in f or 'p' in f:continue
        up=f.get('yon','up')=='up';T=f['taban'];oe=o0 if up else o1;ne=t if up else b
        for i in (0,-1):
            if abs(T[i][0]-x0)<4 and abs(T[i][1]-oe)<30:
                nxt=T[1] if i==0 else T[-2];pts=[[nx,ne]]
                for xx in np.arange(nx+12,nxt[0]-6,12):
                    e=edge(M,xx,np.interp(xx,[nx,nxt[0]],[ne,nxt[1]]),up)
                    if e is not None:pts.append([round(float(xx),1),float(e)])
                if i==0:f['taban']=pts+T[1:]
                else:f['taban']=T[:-1]+pts[::-1]
                break
    return 'kesim %.0f→%.0f, sap %.0f-%.0f (eski %.0f-%.0f)'%(x0,nx,t,b,o0,o1)

if __name__=='__main__':
    a=[x for x in sys.argv[1:] if not x.startswith('--')];kuru='--kuru' in sys.argv
    mt=a[0];only=a[1:];C=json.load(open(CF))
    for k in sorted(C):
        if not k.endswith('_'+mt):continue
        sid=k[:-len(mt)-1]
        if (only and sid not in only) or (not only and sid in ATLA):continue
        c=C[k]
        if not c.get('auto'):print(k,'atlandı');continue
        print(k,duzelt(c))
    if not kuru:json.dump(C,open(CF,'w'),ensure_ascii=False,indent=1)
