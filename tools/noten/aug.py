# Verfälschen wie Handyfotos und Scans; Ziel: 240 hoch, 12 px je Abstand, Mittellinie bei 123
import numpy as np,cv2
H=240;S=12;MY=123
def warp(rng,im,z,span,W,hart=1.):
    h,w=im.shape;sx=S/16*rng.uniform(.93,1.07);sy=S/16*rng.uniform(.95,1.05);sh=rng.normal(0,.02)*hart;sk=rng.normal(0,.05)*hart
    full=(span[1]-span[0])*sx;x0=span[0]-rng.uniform(5,40)+(rng.uniform(0,max(0,full-W+60))/sx if full>W-60 else 0)
    if rng.random()<.15:x0=span[0]-rng.uniform(5,30)
    dy=rng.normal(0,.8)*hart
    # Ziel(u,v) = Quelle: x = x0+u/sx+sk*(v-MY)/sy ; y = 224+(v-MY-dy)/sy + sh*u-Anteil
    A=np.array([[1/sx,sk/sy,x0-sk*MY/sy],[sh*0,1/sy,224-(MY+dy)/sy]],np.float32)
    amp=rng.uniform(0,1.6)*hart;per=rng.uniform(150,600);ph=rng.uniform(0,6.3)
    u,v=np.meshgrid(np.arange(W,dtype=np.float32),np.arange(H,dtype=np.float32))
    v2=v+amp*np.sin(u/per*6.283+ph)
    # Alte Stiche: Hilfslinien stehen weiter auseinander als die Notenlinien. Die Lage in z bleibt die Tonhöhe.
    if rng.random()<.35*min(1,hart):
        e=rng.uniform(1.05,1.45);t=v2-MY-dy;b=2*S;v2=np.where(np.abs(t)>b,np.sign(t)*(b+(np.abs(t)-b)/e),t)+MY+dy
    mx=A[0,0]*u+A[0,1]*v2+A[0,2];my=A[1,1]*v2+A[1,2]
    if rng.random()<.5: im=cv2.GaussianBlur(im,(3,3),.7)
    o=cv2.remap(im,mx.astype(np.float32),my.astype(np.float32),cv2.INTER_AREA if False else cv2.INTER_LINEAR,borderValue=255)
    zz=z.copy();v_=(z[:,2]-A[1,2])/A[1,1];u_=(z[:,1]-A[0,2]-A[0,1]*v_)/A[0,0];v_=v_-amp*np.sin(u_/per*6.283+ph);zz[:,1]=u_+.0;zz[:,2]=v_
    return o,zz
def dirt(rng,o,hart=1.):
    o=o.astype(np.float32)/255;W=o.shape[1]
    r=rng.random()
    if r<.18*hart:o=cv2.erode(o,np.ones((2,2)))
    elif r<.36*hart:
        k=rng.uniform(.3,.8);o=o*(1-k)+cv2.dilate(o,np.ones((2,2)))*k
    if rng.random()<.35*hart:   # Druck: raue Ränder, Löcher
        n=cv2.GaussianBlur(rng.normal(0,1,o.shape).astype(np.float32),(0,0),rng.uniform(.6,1.6));n/=n.std();o=np.clip(cv2.GaussianBlur(o,(0,0),.6)+n*rng.uniform(.05,.22),0,1)
        if rng.random()<.5:o=np.clip((o-.5)*rng.uniform(1.5,5)+.5,0,1)
    if rng.random()<.6:
        sg=rng.uniform(.3,1.5)*hart;o=cv2.GaussianBlur(o,(0,0),max(.2,sg))
    if rng.random()<.15*hart:
        k=int(rng.integers(3,6));q=np.zeros((k,k),np.float32);q[k//2]=1/k
        if rng.random()<.5:q=q.T
        o=cv2.filter2D(o,-1,q)
    if rng.random()<.2*hart:
        f=rng.uniform(.45,.8);o=cv2.resize(cv2.resize(o,None,fx=f,fy=f,interpolation=cv2.INTER_AREA),(W,H))
    ink=rng.uniform(0,.35);pap=rng.uniform(.6,1);L=ink+(pap-ink)*o
    if rng.random()<.6:
        g=cv2.resize(rng.uniform(.6,1,(2,int(rng.integers(2,6)))).astype(np.float32),(W,H),interpolation=cv2.INTER_CUBIC);L=L*g
    if rng.random()<.25*hart:
        for _ in range(rng.integers(1,12)):cv2.circle(L,(int(rng.integers(W)),int(rng.integers(H))),int(rng.integers(1,3)),float(rng.uniform(0,.8)),-1)
    L=L+rng.normal(0,rng.uniform(0,.05)*hart,L.shape).astype(np.float32)
    if rng.random()<.4:
        b=cv2.imencode('.jpg',(np.clip(L,0,1)*255).astype(np.uint8),[1,int(rng.integers(25,80))])[1];L=cv2.imdecode(b,0).astype(np.float32)/255
    return L
def norm(L):
    """gleicht Licht aus: Papier→0, Tinte→1 (so rechnet es auch die App)"""
    k=4;s=cv2.resize(L,(L.shape[1]//k,L.shape[0]//k),interpolation=cv2.INTER_AREA)
    bg=cv2.blur(cv2.dilate(s,np.ones((9,9))),(9,9));bg=cv2.resize(bg,(L.shape[1],L.shape[0]),interpolation=cv2.INTER_LINEAR)
    d=np.clip(1-L/np.maximum(bg,.05),0,1);q=np.partition(d.ravel()[::7],-max(1,d.size//7//50))[-max(1,d.size//7//50):].mean()
    return np.clip(d/max(q,.25),0,1.2)
