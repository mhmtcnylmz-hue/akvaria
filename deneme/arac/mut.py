"""Mutasyon görselleri için kesim ayarı üretir.
Normal türün elle yapılmış kesim ayarını (kesim2.json) alır, mutasyon görselini normal görselin
silüetine oturtur (x/y ölçek + kaydırma, silüet örtüşmesi en yüksek olacak şekilde) ve bütün
koordinatları o dönüşümle taşır. Sonuç kesim2.json'a "<tür>_<mutasyon>" adıyla yazılır.
Elle düzeltilmiş kayıtlara dokunmaz: yalnız 'otomatik':1 olan ya da hiç olmayan kayıtları yazar.
Kullanım: python3 mut.py albino [tür ...]
"""
import os,sys,json,copy
import numpy as np
from PIL import Image
ROOT=os.path.abspath(os.path.join(os.path.dirname(__file__),'..','..'))
CF=os.path.join(ROOT,'deneme/arac/kesim2.json')
MJ=os.path.join(ROOT,'deneme/arac/mutimg.json')  # {mutasyon:{tür:"a/....webp"}} (game.js'teki MUT_IMG)

def canvas_mask(rel):
    im=Image.open(os.path.join(ROOT,rel)).convert('RGBA');w=1200;h=round(im.height*w/im.width)
    im=im.resize((w,h),Image.LANCZOS);a=np.zeros((h+200,1400),bool);a[100:100+h,100:1300]=np.array(im)[...,3]>60
    return a

def fit(A,B):
    """B (mutasyon) üzerinde A (normal) noktalarının yerini veren T: x'=ax*x+bx, y'=ay*y+by"""
    def bb(m):ys,xs=np.nonzero(m);return xs.min(),xs.max(),ys.min(),ys.max()
    a0,a1,a2,a3=bb(A);b0,b1,b2,b3=bb(B)
    ax=(b1-b0)/(a1-a0);ay=(b3-b2)/(a3-a2);bx=b0-ax*a0;by=b2-ay*a2
    s=4;As=A[::s,::s];Bs=B[::s,::s];H,W=Bs.shape;yy,xx=np.nonzero(As)
    def iou(p):
        ax,ay,bx,by=p;X=np.round((xx*s*ax+bx)/s).astype(int);Y=np.round((yy*s*ay+by)/s).astype(int)
        ok=(X>=0)&(X<W)&(Y>=0)&(Y<H);M=np.zeros_like(Bs);M[Y[ok],X[ok]]=True
        return (M&Bs).sum()/max(1,(M|Bs).sum())
    p=[ax,ay,bx,by];best=iou(p)
    for st in (.04,.02,.01,.005):
        imp=True
        while imp:
            imp=False
            for i,d in ((0,st),(1,st),(2,st*600),(3,st*600)):
                for sg in (1,-1):
                    q=list(p);q[i]+=sg*d
                    if i==0:q[2]-=sg*d*(a0+a1)/2  # ölçek merkezden
                    if i==1:q[3]-=sg*d*(a2+a3)/2
                    v=iou(q)
                    if v>best+1e-4:best,p,imp=v,q,True
    return p,best

def tr(C,p):
    ax,ay,bx,by=p;sc=(ax*ay)**.5
    P=lambda q:[round(q[0]*ax+bx,1),round(q[1]*ay+by,1)]
    L=lambda v:[P(q) for q in v]
    O=lambda q:[round(q[0]*ax),round(q[1]*ay)]
    C=copy.deepcopy(C)
    for k in ('pec','pecdis','body','clip','kaynak','golge'):
        if k in C and isinstance(C[k],list) and C[k] and isinstance(C[k][0],list):C[k]=L(C[k])
    if 'root' in C:C['root']=P(C['root'])
    if 'eye' in C:e=C['eye'];C['eye']=P(e[:2])+[round(e[2]*sc,1),round(e[3]*sc,1)]
    for k in ('kopya','doku','kafes','far'):
        if k in C:C[k]=O(C[k])
    if 'kopyalar' in C:C['kopyalar']=[O(q) for q in C['kopyalar']]
    if 'benek' in C:C['benek']=[P(q[:2])+[round(q[2]*sc,1)] for q in C['benek']]
    if 'bant' in C:C['bant']=[L(v) for v in C['bant']]
    if 'serit' in C:
        for st in C['serit']:st['p']=L(st['p']);st['w']=[round(w*sc,1) for w in st['w']]
    if 'saydam' in C:
        for sp in C['saydam']:sp['p']=L(sp['p'])
    if 'morph' in C:a,b,c,d=C['morph'];C['morph']=[round(a*ay+by),round(b*ay+by),round(c*ax+bx),round(d*ax+bx)]
    if 'morphT' in C:a,b,c,d=C['morphT'];C['morphT']=[round(a*ax+bx),round(b*ax+bx),round(c*ay+by),round(d*ay+by)]
    if 'akis' in C:C['akis']=[[round(y*ay+by,1),s*ay/ax] for y,s in C['akis']]
    if 'akisx' in C:C['akisx']=round(C['akisx']*ax+bx)
    if 'akisg' in C:g=C['akisg'];g['x']=[round(x*ax+bx) for x in g['x']];g['y']=[round(y*ay+by) for y in g['y']];g['s']=[[s*ay/ax for s in r] for r in g['s']]
    for k in ('aray','arax','grow','kenar'):
        if k in C:C[k]=max(1,round(C[k]*(ay if k=='aray' else ax if k=='arax' else sc)))
    for f in C.get('fins',[]):
        for k in ('taban','p','poly','cut'):
            if k in f:f[k]=L(f[k])
        if 'base' in f:f['base']=P(f['base'])
        for k in ('geri','ileri','ext'):
            if k in f:f[k]=round(f[k]*ax)
    return C

if __name__=='__main__':
    mut=sys.argv[1];CFG=json.load(open(CF));MI=json.load(open(MJ))[mut];only=sys.argv[2:]
    rep=[]
    for sid,img in MI.items():
        if only and sid not in only:continue
        if sid not in CFG:rep.append((sid,'normal kesim ayarı yok'));continue
        key=sid+'_'+mut
        if key in CFG and not CFG[key].get('otomatik'):rep.append((key,'elle düzeltilmiş, dokunulmadı'));continue
        A=canvas_mask(CFG[sid]['img']);B=canvas_mask(img)
        p,s=fit(A,B);C=tr(CFG[sid],p);C['img']=img;C['otomatik']=1;C['taban_tur']=sid;C['uyum']=round(float(s),3)
        CFG[key]=C;rep.append((key,'uyum %.3f  ölçek %.3f/%.3f'%(s,p[0],p[1])))
    json.dump(CFG,open(CF,'w'),ensure_ascii=False,indent=1)
    for r in rep:print(*r)
