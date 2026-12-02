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

def save(arr,path):Image.fromarray(np.clip(arr,0,255).astype(np.uint8)).save(path,quality=95,method=6)

def kes(sid):
    C=CFG[sid];out=os.path.join(ROOT,'deneme',C.get('dir','o/'+sid));os.makedirs(out,exist_ok=True)
    im=Image.open(os.path.join(ROOT,C['img'])).convert('RGBA');w=1200;h=round(im.height*w/im.width);im=im.resize((w,h),Image.LANCZOS)
    R=Image.new('RGBA',(1400,h+200),(0,0,0,0));R.paste(im,(100,100),im);o=np.array(R).astype(float)
    H,W=o.shape[:2];col=o[...,:3].copy();A=o[...,3];AM=A>8
    yy,xx=np.mgrid[0:H,0:W]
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
        ys,xs,U=harm(col,hole,known);fill[ys,xs]=U
        if C.get('doku'):  # gerçek dokuyu başka yerden taşı (yüksek frekans), ışığı çevreye uydur
            dx,dy=C['doku'];hf=col-np.stack([nd.gaussian_filter(col[...,c],4) for c in range(3)],-1)
            sy,sx=np.clip(ys+dy,0,H-1),np.clip(xs+dx,0,W-1);ok=known[sy,sx]
            fill[ys[ok],xs[ok]]+=np.clip(hf[sy[ok],sx[ok]],-25,25)*C.get('dk',1.0)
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
    save(G,os.path.join(out,'govde.webp'));spec['R']['govde']={'k':'body','p':[0,0],'at':[0,0],'s':1,'g':[34,20]}
    # --- diğer yüzgeçler: gövde dışındaki kısım + gövde altına 30 px uzatma
    order_back=[];tailname=None
    for f in C['fins']:
        fm=poly(f['poly'],(H,W))&AM&~body
        if 'cut' in f: fm&=~poly(f['cut'],(H,W))
        lab,n=nd.label(fm);
        if n>1:
            sz=nd.sum(fm,lab,range(1,n+1));fm=np.isin(lab,1+np.nonzero(sz>=max(sz)*.08)[0])
        dist,(iy,ix)=nd.distance_transform_edt(~fm,return_indices=True)
        ext=poly(f['poly'],(H,W))&body&(dist<=f.get('ext',30))
        pc=col.copy();pc[ext]=col[iy[ext],ix[ext]]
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
    T=json.load(open(os.path.join(ROOT,'deneme/turler.json')));T[C.get('key','o_'+sid)]=spec
    txt=json.dumps(T,ensure_ascii=False);open(os.path.join(ROOT,'deneme/turler.json'),'w').write(txt)
    # kontrol görseli: orijinal | doldurulmuş gövde
    bg=np.zeros((H,W,3));bg[:]=(30,80,140)
    a=bg*(1-A[...,None]/255)+col*A[...,None]/255;b=bg*(1-G[...,3:]/255)+G[...,:3]*G[...,3:]/255
    Image.fromarray(np.clip(np.concatenate([a,np.full((H,10,3),255),b],1),0,255).astype(np.uint8)).save(os.path.join(os.environ.get('KDIR','.'),sid+'_k.png'))
    print(sid,'tamam',spec['O'])

for s in sys.argv[1:]:kes(s)
