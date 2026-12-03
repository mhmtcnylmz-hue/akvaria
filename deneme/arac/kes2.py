"""Elle ölçülmüş çokgenlerle balık parçalama (Napolyon/Palyaço yöntemi).
Kullanım: python3 kes2.py <tür> ...   (ayarlar arac/kesim2.json'da)
Görsel oyundaki dosyadan 1200 px genişliğe büyütülüp 100 px boşlukla yerleştirilir."""
import sys, json, os
import numpy as np, scipy.ndimage as nd
import scipy.sparse as sp, scipy.sparse.linalg as sl
from PIL import Image, ImageDraw
ROOT=os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
CFG=json.load(open(os.path.join(ROOT,'deneme/arac/kesim2.json')))

def poly(P,shape):
    M=Image.new('L',(shape[1],shape[0]));ImageDraw.Draw(M).polygon([tuple(p) for p in P],fill=255);return np.array(M)>0

def harm(col,region,known):
    ys,xs=np.nonzero(region);n=len(ys);idx=-np.ones(region.shape,int);idx[ys,xs]=np.arange(n)
    rows=[];cols=[];vals=[];b=np.zeros((n,3));deg=np.zeros(n)
    for dy,dx in ((1,0),(-1,0),(0,1),(0,-1)):
        ny,nx=np.clip(ys+dy,0,region.shape[0]-1),np.clip(xs+dx,0,region.shape[1]-1);j=idx[ny,nx];inr=j>=0;kn=known[ny,nx]&~inr
        deg+=inr|kn;rows+=list(np.arange(n)[inr]);cols+=list(j[inr]);vals+=[-1.0]*int(inr.sum());b[kn]+=col[ny[kn],nx[kn]]
    deg=np.maximum(deg,1e-3)
    A=sp.csr_matrix((vals+list(deg),(rows+list(range(n)),cols+list(range(n)))),shape=(n,n))
    return ys,xs,np.stack([sl.spsolve(A,b[:,c]) for c in range(3)],-1)

def harm_yon(col,region,known,stren=40.0,sig=25):
    """Çizgi yönünde doldurma: desenin yönünü (yapı tensörü) çıkarır, renkleri o yön boyunca taşır."""
    L=col.mean(-1);gy,gx=np.gradient(nd.gaussian_filter(L,1.5))
    w=known.astype(float)
    def sm(a):return nd.gaussian_filter(a*w,sig)/(nd.gaussian_filter(w,sig)+1e-9)
    Jxx,Jyy,Jxy=sm(gx*gx),sm(gy*gy),sm(gx*gy)
    th=0.5*np.arctan2(2*Jxy,Jxx-Jyy)+np.pi/2   # çizgi boyunca yön
    coh=np.sqrt((Jxx-Jyy)**2+4*Jxy**2)/(Jxx+Jyy+1e-9)
    ys,xs=np.nonzero(region);n=len(ys);idx=-np.ones(region.shape,int);idx[ys,xs]=np.arange(n)
    rows=[];cols=[];vals=[];b=np.zeros((n,3));deg=np.zeros(n)
    t=th[ys,xs];c=np.clip(coh[ys,xs],0,1)
    for dy,dx in ((1,0),(-1,0),(0,1),(0,-1),(1,1),(-1,-1),(1,-1),(-1,1)):
        ang=np.arctan2(dy,dx);al=np.abs(np.cos(ang-t));wt=(1-c)+c*(al**stren)*1.0+1e-3
        wt=wt/np.hypot(dy,dx)
        ny,nx=ys+dy,xs+dx;j=idx[ny,nx];inr=j>=0;kn=known[ny,nx]&~inr
        deg+=wt*(inr|kn);rows+=list(np.arange(n)[inr]);cols+=list(j[inr]);vals+=list(-wt[inr]);b[kn]+=wt[kn,None]*col[ny[kn],nx[kn]]
    A=sp.csr_matrix((vals+list(deg),(rows+list(range(n)),cols+list(range(n)))),shape=(n,n))
    return ys,xs,np.stack([sl.spsolve(A,b[:,k]) for k in range(3)],-1)

def morph(col,ya,yb,x0,x1,H,W):
    """Üst ve alt satırdaki çizgi desenini eşleştirip (DTW) aradaki satırları kayarak üretir."""
    A=nd.gaussian_filter1d(col[ya-2:ya+3,x0:x1].mean(0),1.5,axis=0);B=nd.gaussian_filter1d(col[yb-2:yb+3,x0:x1].mean(0),1.5,axis=0)
    n=x1-x0;D=np.full((n+1,n+1),np.inf);D[0,0]=0
    cost=np.abs(A[:,None,:]-B[None,:,:]).sum(-1)
    band=60
    for i in range(1,n+1):
        lo,hi=max(1,i-band),min(n,i+band)
        for j in range(lo,hi+1):
            D[i,j]=cost[i-1,j-1]+min(D[i-1,j-1],D[i-1,j]+2,D[i,j-1]+2)
    i,j=n,n;path=[]
    while i>0 and j>0:
        path.append((i-1,j-1));k=np.argmin([D[i-1,j-1],D[i-1,j],D[i,j-1]])
        if k==0:i,j=i-1,j-1
        elif k==1:i-=1
        else:j-=1
    path=np.array(path[::-1],float)
    out=np.zeros((H,W,3));cnt=np.zeros((H,W))
    for y in range(ya,yb+1):
        t=(y-ya)/(yb-ya);xs=(1-t)*path[:,0]+t*path[:,1];cs=(1-t)*A[path[:,0].astype(int)]+t*B[path[:,1].astype(int)]
        xi=np.round(xs).astype(int)+x0;np.add.at(out[y],xi,cs);np.add.at(cnt[y],xi,1)
    m=cnt>0;out[m]/=cnt[m,None]
    for c in range(3):  # boşlukları yatay doldur
        for y in range(ya,yb+1):
            r=m[y,x0:x1]
            if r.any():out[y,x0:x1,c]=np.interp(np.arange(n),np.nonzero(r)[0],out[y,x0:x1,c][r])
    return out

def save(arr,path):Image.fromarray(np.clip(arr,0,255).astype(np.uint8)).save(path,quality=95,method=6)

def kes(sid):
    C=CFG[sid];out=os.path.join(ROOT,'deneme',C.get('dir','o/'+sid));os.makedirs(out,exist_ok=True)
    im=Image.open(os.path.join(ROOT,C['img'])).convert('RGBA');w=1200;h=round(im.height*w/im.width);im=im.resize((w,h),Image.LANCZOS)
    R=Image.new('RGBA',(1400,h+200),(0,0,0,0));R.paste(im,(100,100),im);o=np.array(R).astype(float)
    H,W=o.shape[:2];col=o[...,:3].copy();A=o[...,3]
    for sp in C.get('saydam',[]):  # ağız içi gibi açık yerler: çokgen içinde renk aralığına uyanı saydam yap
        pm2=poly(sp['p'],(H,W));g0,g1=sp.get('g',[135,188]);G=col[...,1];R=col[...,0]
        m=pm2&(G>g0)&(G<g1)&(R-G>20)&(R-G<75)
        m=nd.binary_opening(m,iterations=1);a=nd.gaussian_filter(m.astype(float),1.0)
        A=A*(1-np.clip(a*1.4,0,1))
    AM=A>8
    yy,xx=np.mgrid[0:H,0:W]
    FM={}
    if C.get('auto'):  # yüzgeç tabanlarından otomatik bölge: yüzgeç = tabanın dışı, gövde = geri kalan
        asg=np.zeros((H,W),bool)
        for f in sorted(C['fins'],key=lambda f:'p' not in f):  # elle çokgen ('p') verilen yüzgeç önce alır
            b=f['taban'];g=f.get('geri',150);fw=f.get('ileri',20);y=f.get('yon','up')
            if 'p' in f:P=f['p']
            elif y=='up':P=b+[[b[-1][0]+fw,0],[b[0][0]-g,0]]
            elif y=='down':P=b+[[b[-1][0]+fw,H],[b[0][0]-g,H]]
            else:x=b[0][0];P=[[x,0]]+b+[[x,H],[0,H],[0,0]]
            f['poly']=P;m=poly(P,(H,W))&AM&~asg;FM[f['ad']]=m;asg|=m
        body=AM&~asg
        lb,nb=nd.label(body)
        if nb>1:body=lb==1+np.argmax(nd.sum(body,lb,range(1,nb+1)))  # gövdeden kopuk kırıntıları at
        if 'pecdis' in C: body&=~poly(C['pecdis'],(H,W))
    else:
        body=poly(C['body'],(H,W))&AM
    spec={'dir':C.get('dir','o/'+sid),'R':{},'O':[]}
    fill=col.copy()
    # --- yan yüzgeç: kes, altını doldur
    hole=np.zeros((H,W),bool)
    if 'pec' in C:
        pm=poly(C['pec'],(H,W))&AM
        hole=nd.binary_dilation(pm,iterations=C.get('grow',3))&body
        if 'clip' in C: hole&=poly(C['clip'],(H,W))|pm
        known=body&~hole
        if os.environ.get('HOLEDBG'):Image.fromarray(((hole*2+body)*80).astype(np.uint8)).save(os.path.join(os.environ.get('KDIR','.'),sid+'_hole.png'))
        if C.get('serit'):  # elle çizilmiş şeritler: sarı bantlar + koyu kontur, renkler çevreden
            yy1,xx1=np.mgrid[0:H,0:W].astype(float);Y=np.zeros((H,W),bool);dist=np.full((H,W),1e9)
            for st in C['serit']:
                P=np.array(st['p'],float);w0,w1=st['w'];n=len(P)
                for i in range(n-1):
                    a,b=P[i],P[i+1];ab=b-a;t=np.clip(((xx1-a[0])*ab[0]+(yy1-a[1])*ab[1])/(ab@ab),0,1)
                    d=np.hypot(xx1-a[0]-t*ab[0],yy1-a[1]-t*ab[1]);ww=(w0+(w1-w0)*(i+t)/(n-1))/2
                    Y|=d<ww
            for pg in C.get('bant',[]):Y|=poly(pg,(H,W))
            ky=(col[...,0]>col[...,2]+40)&known;kp=(col[...,2]>col[...,0]+10)&known
            def nc(m):
                r=None
                for sg in (120,50,18):
                    wv=nd.gaussian_filter(m.astype(float),sg)[...,None];v=np.stack([nd.gaussian_filter(col[...,c]*m,sg) for c in range(3)],-1)/(wv+1e-9)
                    r=v if r is None else np.where(wv>.02,v,r)
                return r
            CY,CP=nc(ky),nc(kp);P=np.where(Y[...,None],CY,CP)
            edge=nd.binary_dilation(Y,iterations=2)&~Y
            e=nd.gaussian_filter(edge.astype(float),1.0)[...,None]
            e=np.clip(e*1.6,0,1);P=P*(1-.85*e)+np.array([30,12,40])*.85*e
            P=np.stack([nd.gaussian_filter(P[...,c],.8) for c in range(3)],-1)
            diff=col-P;ys,xs,U=harm(diff,hole,known);fill[ys,xs]=P[ys,xs]+U
        elif C.get('kafes'):  # tekrarlayan pul deseni: en yakın kafes kaydırmasından kopyala
            px,py=C['kafes'];ys,xs=np.nonzero(hole);src=np.zeros((len(ys),3));bd=np.full(len(ys),1e9);SY=ys.copy();SX=xs.copy()
            safe=nd.binary_erosion(known,iterations=3)
            if 'kaynak' in C: safe&=poly(C['kaynak'],(H,W))
            if C.get('golge'): safe&=~nd.binary_dilation(pm,iterations=C['golge'])
            for i in (range(-8,9) if px else [0]):
                for j in (range(-10,11) if py else [0]):
                    if i==0 and j==0:continue
                    sx,sy=xs+i*px+j*C.get('kay',0),ys+j*py
                    ok=(sx>=0)&(sx<W)&(sy>=0)&(sy<H);ok[ok]&=safe[sy[ok],sx[ok]]
                    d=np.hypot(i*px,j*py);u=ok&(d<bd);src[u]=col[sy[u],sx[u]];bd[u]=d;SY[u]=sy[u];SX[u]=sx[u]
            sh=col.copy();sh[ys,xs]=src
            sg=C.get('kafeslp',0)
            if sg:  # yalnız ince deseni taşı; ışık/renk geçişini çevreden harmonik al
                lp=np.stack([nd.gaussian_filter(col[...,c],sg) for c in range(3)],-1)
                _,_,B=harm(lp,hole,known);sh[ys,xs]=B+(col-lp)[SY,SX]
            diff=col-sh;ys,xs,U=harm(diff,hole,known);fill[ys,xs]=sh[ys,xs]+U
        elif C.get('benek'):  # koyu zemin + elle verilen açık benekler (daire)
            L0=col.mean(-1);kl=(L0>C.get('acik',170))&known;kd=(L0<C.get('koyu',90))&known
            def nc2(m):
                r=None
                for sg in (120,50,14):
                    wv=nd.gaussian_filter(m.astype(float),sg)[...,None];v=np.stack([nd.gaussian_filter(col[...,c]*m,sg) for c in range(3)],-1)/(wv+1e-9)
                    a=np.clip(wv/.15,0,1);r=v if r is None else v*a+r*(1-a)  # ölçekler arası yumuşak geçiş (köşeli leke olmasın)
                return r
            Lm=np.zeros((H,W))
            for cx,cy,r in C['benek']:Lm=np.maximum(Lm,np.clip(r-np.hypot(xx-cx,yy-cy)+.5,0,1))
            Lm=nd.gaussian_filter(Lm,2.0)[...,None]
            if C.get('ters'):kd,kl=kl,kd
            P=nc2(kd)*(1-Lm)+nc2(kl)*Lm
            diff=col-P
            if C.get('bkirp'):  # kenardaki benekler kararma sızdırmasın: koyu kenar piksellerinde farkı açık komşulardan al
                lm=(L0>110)&known;dm=known&~lm
                sm=np.stack([nd.gaussian_filter(diff[...,c]*lm,8) for c in range(3)],-1)/(nd.gaussian_filter(lm.astype(float),8)[...,None]+1e-6)
                diff[dm]=sm[dm]
            ys,xs,U=harm(diff,hole,known);fill[ys,xs]=P[ys,xs]+U
        elif C.get('akis'):  # çizgiyi soldan sağa kendi eğimiyle uzat: her piksel, eğim boyunca geriye yürüyüp ilk bilinen pikseli alır (tek örnekleme, bulanıklık birikmez)
            ky,ks=np.array(C['akis'],float).T;yv=np.arange(H);hy,hx=np.nonzero(hole)
            cy=hy.astype(float);cx=hx.copy();done=np.zeros(len(hy),bool);src=np.zeros((len(hy),3))
            for _ in range(400):
                if C.get('akisg'):  # eğim ızgarası (x,y): çizgiler yana doğru kıvrılıyorsa
                    g=C['akisg'];gx,gy,gs=np.array(g['x'],float),np.array(g['y'],float),np.array(g['s'],float)
                    rows=np.stack([np.interp(cy,gy,gs[:,k]) for k in range(len(gx))],1);sl=np.array([np.interp(cx[t],gx,rows[t]) for t in range(len(cx))]) if len(cx)<2000 else np.einsum('ij,ij->i',rows,np.stack([np.clip(1-np.abs(cx[:,None]-gx[None,:])/np.diff(gx).mean(),0,1)],0)[0])
                else:sl=np.interp(cy,ky,ks)
                cy-=sl;cx-=1;yi=np.clip(np.round(cy).astype(int),0,H-1);xi=np.clip(cx,0,W-1)
                hit=~done&known[yi,xi]
                if hit.any():
                    y0f=np.clip(cy[hit],0,H-2);a=(y0f-np.floor(y0f))[:,None];y0i=np.floor(y0f).astype(int)
                    src[hit]=col[y0i,xi[hit]]*(1-a)+col[y0i+1,xi[hit]]*a;done|=hit
                if done.all():break
            F=col.copy();F[hy,hx]=src
            diff=col-F;diff[~known]=0;ys,xs,U=harm(np.clip(diff,-C.get('akisk',20),C.get('akisk',20)),hole,known);fill[ys,xs]=F[ys,xs]+U
            if C.get('akisx'):  # sağ uçta çizgiler biter: çevreden düz (harmonik) renge yumuşak geç
                _,_,Hm=harm(col,hole,known);x1=C['akisx'];a=np.clip((xs-x1)/25.0,0,1)[:,None];fill[ys,xs]=fill[ys,xs]*(1-a)+Hm*a
        elif C.get('morphT'):  # yatay çizgiler: sol ve sağ sütun arasında eşleştir
            xa,xb,my0,my1=C['morphT'];M=morph(np.ascontiguousarray(col.transpose(1,0,2)),xa,xb,my0,my1,W,H).transpose(1,0,2)
            diff=col-M;ys,xs,U=harm(diff,hole,known);fill[ys,xs]=M[ys,xs]+U
        elif C.get('morph'):
            ya,yb,mx0,mx1=C['morph'];M=morph(col,ya,yb,mx0,mx1,H,W)
            diff=col-M;ys,xs,U=harm(diff,hole,known);fill[ys,xs]=M[ys,xs]+U
        elif C.get('yonlu'):
            ys,xs,U=harm_yon(col,hole,known,C.get('yg',40.0),C.get('ys',25));fill[ys,xs]=U
        elif C.get('dikey'):  # dikey bantlar: her sütunda deliğin üstündeki ve altındaki bilinen renk arasında doğrusal geçiş
            F=col.copy();kn=known.copy();Hh=H
            up=np.full((H,W),-1);dn=np.full((H,W),-1);last=np.full(W,-1)
            for y in range(H):
                last=np.where(kn[y],y,last);up[y]=last
            last=np.full(W,-1)
            for y in range(H-1,-1,-1):
                last=np.where(kn[y],y,last);dn[y]=last
            hy,hx=np.nonzero(hole);u=up[hy,hx];d=dn[hy,hx]
            cu=col[np.clip(u,0,H-1),hx];cd=col[np.clip(d,0,H-1),hx]
            t=np.where((u>=0)&(d>=0),(hy-u)/np.maximum(1,d-u),np.where(u>=0,0.,1.))[:,None]
            F[hy,hx]=cu*(1-t)+cd*t
            k=C.get('dikeyyum',3)
            if k:F=np.stack([nd.gaussian_filter1d(F[...,c],k,axis=1) for c in range(3)],-1);F[known]=col[known]
            diff=col-F;ys,xs,U=harm(diff,hole,known);fill[ys,xs]=F[ys,xs]+U
        elif C.get('kopyalar'):  # birden çok kaydırma, öncelik sırasıyla; kaynağı temiz gövde olan yerden alınır, geçişler yumuşak
            iyi=nd.gaussian_filter((nd.binary_erosion(body,iterations=C.get('kenar',6))&~nd.binary_dilation(hole,iterations=4)).astype(float),C.get('yumus',5))
            iyi=np.clip((iyi-.5)*2.5+.5,0,1)
            hy,hx=np.nonzero(nd.binary_dilation(hole,iterations=12)&(body|hole));r=np.ones(len(hy));acc=np.zeros((len(hy),3))  # halka da: kenar uyumu farkı ölçülsün
            for dx,dy in C['kopyalar']:
                sy,sx=np.clip(hy+dy,0,H-1),np.clip(hx+dx,0,W-1);w=r*iyi[sy,sx];acc+=w[:,None]*col[sy,sx];r-=w
            print(' kopyalar kalan %.3f'%r.mean())
            sh=col.copy();sh[hy,hx]=acc
            if (r>1e-3).any():
                _,_,B=harm(col,hole,known);Bf=col.copy();Bf[hole]=0;Bf[np.nonzero(hole)]=B;sh[hy,hx]+=r[:,None]*Bf[hy,hx]
            diff=col-sh;ys,xs,U=harm(diff,hole,known);fill[ys,xs]=sh[ys,xs]+U
        elif C.get('kopya'):  # Napolyon yöntemi: başka yerden gerçek doku taşı, kenarı çevreye uydur
            dx,dy=C['kopya'];yy0,xx0=np.mgrid[0:H,0:W]
            if C.get('kopyaara'):  # halka üzerinde en iyi uyan kaydırmayı bul (yüzgecin kendisinden kopyalama)
                ring=nd.binary_dilation(hole,iterations=14)&known;ry,rx=np.nonzero(ring|hole);best=None
                for ddy in range(dy-C.get('aray',60),dy+C.get('aray',60)+1,6 if C.get('aray',60)>20 else 2):
                    for ddx in range(dx-C.get('arax',80),dx+C.get('arax',80)+1,4):
                        sy,sx=np.clip(ry+ddy,0,H-1),np.clip(rx+ddx,0,W-1)
                        bad=(pm[sy,sx]|~body[sy,sx]).mean()
                        r2=ring[ry,rx];e=np.abs(col[ry[r2],rx[r2]]-col[sy[r2],sx[r2]]).mean()+(400*bad if bad>.01 else 0)
                        if best is None or e<best[0]:best=(e,ddx,ddy)
                print(' kopya en iyi',best);dx,dy=best[1],best[2]
            sh=col[np.clip(yy0+dy,0,H-1),np.clip(xx0+dx,0,W-1)]
            diff=col-sh;ys,xs,U=harm(diff,hole,known);fill[ys,xs]=sh[ys,xs]+U
        else:
            ys,xs,U=harm(col,hole,known);fill[ys,xs]=U
        for bo in C.get('boya',[]):  # elle bant: çokgen içini yukarıdaki görünen bant parçasından dikey tekrar ile doldur
            bm=poly(bo['p'],(H,W))&hole;a=nd.gaussian_filter(bm.astype(float),bo.get('yum',2.0))[...,None]
            y0,hh=bo['y0'],bo['h'];yy2=y0+np.mod(yy-y0,hh);xx2=xx+bo.get('dx',0)
            src=col[np.clip(yy2,0,H-1),np.clip(xx2,0,W-1)];fill=fill*(1-a)+src*a
        for bgp in C.get('bolgeler',[]):  # renk bölgesi: çokgen içindeki delik yalnız aynı bölgenin görünen pikselleriyle doldurulur (bant/gövde karışmaz)
            pmR=poly(bgp,(H,W));R=pmR&hole
            if R.any():ys2,xs2,U2=harm(col,R,known&pmR);fill[ys2,xs2]=U2
        for cz in C.get('cizgiler',[]):  # bant kenar çizgisini delik içinde sürdür (renk: çevredeki koyu çizgiden)
            Pz=np.array(cz['p'],float);wz=cz.get('w',4.0)
            if 'c' in cz:cc=np.array(cz['c'],float)
            else:
                near=nd.binary_dilation(hole,iterations=40)&known&(col.mean(-1)<cz.get('esik',130));cc=np.median(col[near],0)
            hy,hx=np.nonzero(hole);d=np.full(len(hy),1e9)
            for i in range(len(Pz)-1):
                a0,ab=Pz[i],Pz[i+1]-Pz[i];t=np.clip(((hx-a0[0])*ab[0]+(hy-a0[1])*ab[1])/max(1e-9,ab@ab),0,1)
                d=np.minimum(d,np.hypot(hx-a0[0]-t*ab[0],hy-a0[1]-t*ab[1]))
            al=np.clip(wz/2+.7-d,0,1)[:,None];fill[hy,hx]=fill[hy,hx]*(1-al)+cc*al
        if C.get('doku'):  # gerçek dokuyu başka yerden taşı (yüksek frekans), ışığı çevreye uydur
            dx,dy=C['doku'];hf=col-np.stack([nd.gaussian_filter(col[...,c],4) for c in range(3)],-1)
            sy,sx=np.clip(ys+dy,0,H-1),np.clip(xs+dx,0,W-1)
            okm=nd.gaussian_filter((known&~nd.binary_dilation(col.mean(-1)<110,iterations=3)).astype(float),3)  # koyu benek kenarı taşınmasın, sınır yumuşak
            fill[ys,xs]+=np.clip(hf[sy,sx],-C.get('dkc',25),C.get('dkc',25))*C.get('dk',1.0)*okm[sy,sx][:,None]
        if C.get('mavikes'):  # dolguda yandaki yüzgeçten taşınan mavi/mor tonu kırp (mavi kırmızıyı geçmesin)
            hy,hx=np.nonzero(hole);fill[hy,hx,2]=np.minimum(fill[hy,hx,2],fill[hy,hx,0]*C['mavikes'])
        ys,xs=np.nonzero(pm);x0,x1,y0,y1=xs.min(),xs.max()+1,ys.min(),ys.max()+1
        part=np.zeros((y1-y0,x1-x0,4));part[...,:3]=col[y0:y1,x0:x1];part[...,3]=A[y0:y1,x0:x1]*pm[y0:y1,x0:x1]
        save(part,os.path.join(out,'yan.webp'));rt=C['root']
        spec['R']['yan']={'k':C.get('pecturu','pect'),'p':[rt[0]-x0,rt[1]-y0],'at':rt,'s':1,'g':[12,12]}
        spec['R']['yan2']={'k':C.get('pecturu','pect'),'src':'yan','p':[rt[0]-x0,rt[1]-y0],'at':[rt[0]+C.get('far',[24,-18])[0],rt[1]+C.get('far',[24,-18])[1]],'s':.88,'g':[12,12],'dim':.55,'far':1}
    # --- göz bebeği: kes, yerini irisle doldur
    ex,ey,er,pr=C['eye']
    rr=np.hypot(xx-ex,yy-ey);L=col.mean(-1)
    pup=(rr<pr)&(L<C.get('dark',70));pup=nd.binary_closing(pup,iterations=2);pup=nd.binary_fill_holes(pup)|(rr<pr*.55);pup=nd.binary_dilation(pup,iterations=3)&(rr<pr+4)
    ring=(rr>=pr+4)&(rr<min(er,pr+16))&~pup
    eyefill=fill.copy();ys,xs,U=harm(fill,pup,(rr<er)&~pup);eyefill[ys,xs]=U
    def disk(img,alpha,cx,cy,rad,name,kind):
        x0,y0=int(cx-rad-2),int(cy-rad-2);x1,y1=int(cx+rad+3),int(cy+rad+3)
        part=np.zeros((y1-y0,x1-x0,4));part[...,:3]=img[y0:y1,x0:x1];part[...,3]=alpha[y0:y1,x0:x1]
        save(part,os.path.join(out,name+'.webp'));spec['R'][name]={'k':kind,'p':[cx-x0,cy-y0],'at':[cx,cy],'s':1,'g':[2,2]}
    ea=np.clip(er-rr+.5,0,1)*255*body
    disk(eyefill,ea,ex,ey,er,'goz','eye')
    pa=nd.gaussian_filter(pup.astype(float),1.0)*255*AM
    disk(col,pa,ex,ey,pr+5,'gozbebek','pupil')
    # --- gövde
    G=np.zeros((H,W,4));G[...,:3]=eyefill;G[...,3]=A*nd.gaussian_filter(body.astype(float),.7)
    # son temizlik: gövde görselinde ana parçadan kopuk küçük kırıntılar (yüzgeç ucu artığı vb.)
    _a=G[...,3]>60;_l,_n=nd.label(_a)
    if _n>1:
        _sz=nd.sum(_a,_l,range(1,_n+1));_k=[i+1 for i,v in enumerate(_sz) if v<_sz.max()*.03]
        if _k:G[nd.binary_dilation(np.isin(_l,_k),iterations=4)&~(_l==1+np.argmax(_sz)),3]=0
    save(G,os.path.join(out,'govde.webp'));spec['R']['govde']={'k':'body','p':[0,0],'at':[0,0],'s':1,'g':[34,20]}
    # --- diğer yüzgeçler: gövde dışındaki kısım + gövde altına 30 px uzatma
    order_back=[];tailname=None
    for f in C['fins']:
        fm=FM[f['ad']].copy() if FM else poly(f['poly'],(H,W))&AM&~body
        if 'cut' in f: fm&=~poly(f['cut'],(H,W))
        lab,n=nd.label(fm);
        if n>1:
            sz=nd.sum(fm,lab,range(1,n+1));fm=np.isin(lab,1+np.nonzero(sz>=max(sz)*.08)[0])
        dist,(iy,ix)=nd.distance_transform_edt(~fm,return_indices=True)
        _,(iy2,ix2)=nd.distance_transform_edt(~(fm&(A>200)) if (fm&(A>200)).any() else ~fm,return_indices=True)  # uzatma rengi kenardaki yarı saydam (kararmış) piksellerden alınmasın
        ext=(body if FM else poly(f['poly'],(H,W))&body)&(dist<=f.get('ext',30))
        pc=col.copy();pc[ext]=col[iy2[ext],ix2[ext]]
        al=np.where(fm,A,0)+np.where(ext,255,0)
        m=fm|ext;ys,xs=np.nonzero(m);x0,x1,y0,y1=xs.min(),xs.max()+1,ys.min(),ys.max()+1
        part=np.zeros((y1-y0,x1-x0,4));part[...,:3]=pc[y0:y1,x0:x1];part[...,3]=al[y0:y1,x0:x1]
        save(part,os.path.join(out,f['ad']+'.webp'))
        k=f['k'];wpx,hpx=x1-x0,y1-y0
        if k=='tail':
            bx=f.get('base',[x1-20,(y0+y1)/2]);g=[18,22]
            spec['R'][f['ad']]={'k':'tail','p':[bx[0]-x0,bx[1]-y0],'at':bx,'s':1,'g':g};tailname=f['ad']
        else:
            g=f.get('g') or [max(6,round(wpx/25)),max(6,round(hpx/24))]
            spec['R'][f['ad']]={'k':k,'p':[wpx/2,hpx/2],'at':[x0+wpx/2,y0+hpx/2],'s':1,'g':g}
            if C.get('gercekdip'):
                dB=nd.distance_transform_edt(~body);mx=max(1.0,float(dB[m].max()))
                qd=[]
                for j in range(g[1]+1):
                    for i in range(g[0]+1):
                        px=min(W-1,int(x0+i/g[0]*(wpx-1)));py=min(H-1,int(y0+j/g[1]*(hpx-1)))
                        qd.append(round(min(1.0,float(dB[py,px])/mx),3))
                spec['R'][f['ad']]['qd']=qd
        order_back.append(f['ad'])
    ys,xs=np.nonzero(AM);spec['head']=float(xs.max());spec['tip']=float(xs.min())
    by=np.nonzero(body)[0];spec['cy']=float(by.mean());spec['c']=[(spec['head']+spec['tip'])/2,spec['cy']]
    if tailname!='kuyruk' and tailname: spec['R']['kuyruk']=spec['R'].pop(tailname);order_back[order_back.index(tailname)]='kuyruk'
    tops=[n for n in order_back if spec['R'][n]['k']=='top'];rest=[n for n in order_back if n not in tops and n!='kuyruk']
    if 'kuyruk' in rest: rest.remove('kuyruk')
    spec['O']=tops+(['yan2'] if 'yan' in spec['R'] else [])+(['kuyruk'] if 'kuyruk' in spec['R'] else [])+rest+['govde']+(['yan'] if 'yan' in spec['R'] else [])+['goz','gozbebek']
    if C.get('sira'): spec['O']=C['sira']
    spec=json.loads(json.dumps(spec,default=lambda v:float(v)))
    import fcntl
    with open(os.path.join(ROOT,'deneme/.turler.lock'),'w') as lk:  # paralel çalışmada çakışmasın
        fcntl.flock(lk,fcntl.LOCK_EX)
        T=json.load(open(os.path.join(ROOT,'deneme/turler.json')));T[C.get('key','o_'+sid)]=spec
        txt=json.dumps(T,ensure_ascii=False);open(os.path.join(ROOT,'deneme/turler.json'),'w').write(txt)
    # kontrol görseli: orijinal | doldurulmuş gövde
    bg=np.zeros((H,W,3));bg[:]=(30,80,140)
    a=bg*(1-A[...,None]/255)+col*A[...,None]/255;b=bg*(1-G[...,3:]/255)+G[...,:3]*G[...,3:]/255
    Image.fromarray(np.clip(np.concatenate([a,np.full((H,10,3),255),b],1),0,255).astype(np.uint8)).save(os.path.join(os.environ.get('KDIR','.'),sid+'_k.png'))
    print(sid,'tamam',spec['O'])

for s in sys.argv[1:]:kes(s)
