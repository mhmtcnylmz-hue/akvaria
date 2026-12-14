# Parçalı balıkların durgun resimlerini üretir: oyna/ic/<anahtar>.webp ve lite/ikon.js (anahtar listesi)
# Kullanım: python3 tools/ikon_uret.py            (hepsini yeniden üretir)
#           python3 tools/ikon_uret.py o_lion o_lion_albino   (sadece verilenleri)
import json,math,sys
from PIL import Image
import numpy as np
import os
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
R=ROOT+'/deneme/'
J=json.load(open(R+'turler.json'))
def render(key,out=None,W=256):
  X=J[key];parts=[]
  x0=y0=1e9;x1=y1=-1e9
  for n in X['O']:
    r=X['R'][n];im=Image.open(R+X['dir']+'/'+r.get('src',n)+'.webp').convert('RGBA')
    s=r['s'];a=r.get('r',0);c,sn=math.cos(a),math.sin(a);p=r['p'];at=r['at']
    # forward affine: world = at + Rot*s*(px-p)
    A=np.array([[c*s,-sn*s],[sn*s,c*s]]);t=np.array(at)-A@np.array(p)
    w,h=im.size
    for px,py in[(0,0),(w,0),(0,h),(w,h)]:
      q=A@np.array([px,py])+t
      if r['k'] not in('eye','pupil'):x0=min(x0,q[0]);x1=max(x1,q[0]);y0=min(y0,q[1]);y1=max(y1,q[1])
    parts.append((im,A,t,r.get('dim',1)))
  pad=0.04*(x1-x0);x0-=pad;x1+=pad;y0-=pad;y1+=pad
  sc=W/max(x1-x0,y1-y0)*1.0;CW=int((x1-x0)*sc)+1;CH=int((y1-y0)*sc)+1
  can=Image.new('RGBA',(CW,CH),(0,0,0,0))
  for im,A,t,dim in parts:
    if dim!=1:
      a=np.asarray(im).astype(float);a[...,:3]*=dim;im=Image.fromarray(a.clip(0,255).astype('uint8'))
    M=np.array([[A[0,0]*sc,A[0,1]*sc,(t[0]-x0)*sc],[A[1,0]*sc,A[1,1]*sc,(t[1]-y0)*sc],[0,0,1]])
    Mi=np.linalg.inv(M)
    lay=im.transform((CW,CH),Image.AFFINE,tuple(Mi[:2].flatten()),resample=Image.BICUBIC)
    can=Image.alpha_composite(can,lay)
  bb=can.getbbox();can=can.crop(bb)
  if out:can.save(out)
  return can
def build(keys=None):
  allk=sorted(k for k in J if k.startswith('o_') or k in('koi','koi_albino','napo'))
  for k in (keys or allk):
    im=render(k,W=340);w,h=im.size;s=320/max(w,h)
    if s<1:im=im.resize((round(w*s),round(h*s)),3)
    im.save(ROOT+'/oyna/ic/'+k+'.webp',quality=84,method=6)
  ok=[k for k in allk if os.path.exists(ROOT+'/oyna/ic/'+k+'.webp')]
  open(ROOT+'/lite/ikon.js','w').write('// sürüm 300: parçalardan üretilmiş durgun balık resimleri (oyna/ic/<anahtar>.webp). Market, listeler ve yedek çizimde eski resmin yerine geçer. Üreten: tools/ikon_uret.py\nwindow.AKVIC='+json.dumps(ok,separators=(',',':'))+';\n')
  print(len(ok),'resim')
if __name__=='__main__':
  build(sys.argv[1:] or None)
