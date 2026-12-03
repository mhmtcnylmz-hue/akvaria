"""Mutasyon görselinde yan yüzgeci (pec) ayrıca bulur.
Mutasyon görselleri ayrı çizildiği için yan yüzgeç, gövdeye göre yapılan genel oturtmadan farklı yerde/boyutta
olabiliyor. Normal görseldeki yüzgeç bölgesinin kenar dokusu (renkten bağımsız) mutasyon görselinde
kaydırma + ölçek + dönme ile aranır; bulunan dönüşümle pec, pecdis ve root taşınır.
Kullanım: python3 pecbul.py albino [tür ...]   (yalnız 'otomatik' kayıtlara yazar; --zorla hepsine)
"""
import os,sys,json
import numpy as np,cv2
from PIL import Image
import mut
CF=mut.CF

def canvas(rel):
    im=Image.open(os.path.join(mut.ROOT,rel)).convert('RGBA');w=1200;h=round(im.height*w/im.width)
    im=np.asarray(im.resize((w,h),Image.LANCZOS)).astype(np.float32)
    c=np.zeros((h+200,1400,4),np.float32);c[100:100+h,100:1300]=im;return c

def feat(c):
    g=(c[...,0]*.3+c[...,1]*.59+c[...,2]*.11)*(c[...,3]/255)
    g=cv2.GaussianBlur(g,(0,0),1.2)
    gx=cv2.Sobel(g,cv2.CV_32F,1,0);gy=cv2.Sobel(g,cv2.CV_32F,0,1)
    m=np.sqrt(gx*gx+gy*gy);m=m/(cv2.GaussianBlur(m,(0,0),12)+8)  # yerel kontrast normalize
    return m

def polymask(P,shape,grow=0):
    m=np.zeros(shape,np.uint8);cv2.fillPoly(m,[np.round(np.array(P)).astype(np.int32)],1)
    if grow:m=cv2.dilate(m,np.ones((2*grow+1,2*grow+1),np.uint8))
    return m

def bul(Nc,Ac,P,guess):
    """P: normal görseldeki pec poligonu; guess: (ax,ay,bx,by) genel dönüşüm. Döner: 2x3 matris (normal->mutasyon), skor"""
    FN=feat(Nc);FA=feat(Ac);H,W=FN.shape
    P=np.array(P,np.float32);x0,y0=P.min(0)-14;x1,y1=P.max(0)+14
    x0,y0=int(max(0,x0)),int(max(0,y0));x1,y1=int(min(W,x1)),int(min(H,y1))
    T=FN[y0:y1,x0:x1];M=polymask(P-[x0,y0],T.shape,6).astype(np.float32)
    ax,ay,bx,by=guess;cx,cy=(x0+x1)/2,(y0+y1)/2;gx,gy=cx*ax+bx,cy*ay+by;s0=(ax*ay)**.5
    best=(-1,None)
    R=130
    for s in s0*np.array([.8,.87,.94,1,1.07,1.15,1.24,1.33]):
        for th in (-18,-12,-6,0,6,12,18):
            # şablonu merkezinden ölçekle+döndür
            th_=np.deg2rad(th);h,w=T.shape;nw,nh=int(w*s*1.25)+4,int(h*s*1.25)+4
            A=cv2.getRotationMatrix2D((w/2,h/2),th,s);A[0,2]+=nw/2-w/2;A[1,2]+=nh/2-h/2
            Tw=cv2.warpAffine(T,A,(nw,nh));Mw=cv2.warpAffine(M,A,(nw,nh))
            if Mw.sum()<50:continue
            sx0,sy0=int(gx-nw/2-R),int(gy-nh/2-R);sx1,sy1=sx0+nw+2*R,sy0+nh+2*R
            px0,py0=max(0,-sx0),max(0,-sy0);S=np.zeros((sy1-sy0,sx1-sx0),np.float32)
            HA,WA=FA.shape;a0,b0=max(0,sx0),max(0,sy0);a1,b1=min(WA,sx1),min(HA,sy1)
            S[b0-sy0:b1-sy0,a0-sx0:a1-sx0]=FA[b0:b1,a0:a1]
            r=cv2.matchTemplate(S,Tw,cv2.TM_CCORR_NORMED,mask=Mw)
            r=np.nan_to_num(r,nan=-1,posinf=-1,neginf=-1)
            # merkezden uzaklık cezası (yanlış eşleşmeye karşı)
            yy,xx=np.mgrid[0:r.shape[0],0:r.shape[1]];r=r-.0008*np.hypot(xx-R,yy-R)
            i=np.unravel_index(np.argmax(r),r.shape);v=r[i]
            if v>best[0]:
                # tam dönüşüm: normal(x,y) -> şablon(x-x0,y-y0) -> Tw (A) -> S (+ i) -> mutasyon (+sx0,sy0)
                A3=np.vstack([A,[0,0,1]]);Sh=np.array([[1,0,-x0],[0,1,-y0],[0,0,1]],np.float32)
                Tr=np.array([[1,0,i[1]+sx0],[0,1,i[0]+sy0],[0,0,1]],np.float32)
                best=(float(v),(Tr@A3@Sh)[:2],s/s0,th)
    return best

def tp(Mx,q):return [round(float(Mx[0,0]*q[0]+Mx[0,1]*q[1]+Mx[0,2]),1),round(float(Mx[1,0]*q[0]+Mx[1,1]*q[1]+Mx[1,2]),1)]

if __name__=='__main__':
    a=[x for x in sys.argv[1:] if not x.startswith('--')];zorla='--zorla' in sys.argv
    mt=a[0];only=a[1:];CFG=json.load(open(CF))
    for key in sorted(k for k in CFG if k.endswith('_'+mt)):
        sid=key[:-len(mt)-1]
        if only and sid not in only:continue
        C=CFG[key];N=CFG[sid]
        if 'pec' not in N:continue
        if not C.get('otomatik') and not zorla:print(key,'elle, atlandı');continue
        Nc=canvas(N['img']);Ac=canvas(C['img'])
        g,_=mut.fit(Nc[...,3]>60,Ac[...,3]>60)
        v,Mx,sr,th=bul(Nc,Ac,N['pec'],g)
        C['pec']=[tp(Mx,q) for q in N['pec']]
        if 'pecdis' in N:C['pecdis']=[tp(Mx,q) for q in N['pecdis']]
        if 'root' in N:C['root']=tp(Mx,N['root'])
        C['pecbul']=[round(v,3),round(sr,3),th]
        print(key,'skor %.3f ölçek x%.2f açı %d'%(v,sr,th))
    json.dump(CFG,open(CF,'w'),ensure_ascii=False,indent=1)
