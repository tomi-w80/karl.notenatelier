# Ganze Seiten wie mit dem Handy fotografiert, mit Wahrheit für die ganze Seite → fotos/N.jpg + N.json (App-Test)
import sys,random,json,io,numpy as np,cv2,cairosvg,verovio,gen
verovio.enableLog(verovio.LOG_OFF)
a,b=int(sys.argv[1]),int(sys.argv[2])
for n in range(a,b):
    random.seed(90000+n);rng=np.random.default_rng(90000+n)
    mei=gen.make();P=gen.render(mei,random.choice(list(gen.fonts())))
    if not P:continue
    s,w,h,Z=P[0];Wp=int(rng.uniform(1700,2600));im=cv2.imdecode(np.frombuffer(cairosvg.svg2png(s.encode(),output_width=Wp,background_color='white'),np.uint8),0);k=im.shape[1]/w
    H0=max(im.shape[0],int(Wp*1.2));pg=np.full((H0,Wp),255,np.uint8);pg[:im.shape[0]]=im
    art=['bild','scan','foto','foto'][n%4];pts=[(st['x0']*k,st['y']*k,st['x1']*k,st['s']*k) for st in Z];M=np.eye(3)
    if art=='foto':
        m=int(Wp*.08);d=Wp*.05;src=np.float32([[0,0],[Wp,0],[Wp,H0],[0,H0]]);dst=src+m+rng.uniform(-d,d,(4,2)).astype(np.float32);c=np.deg2rad(rng.normal(0,2.5));ctr=dst.mean(0);dst=((dst-ctr)@np.array([[np.cos(c),np.sin(c)],[-np.sin(c),np.cos(c)]])+ctr).astype(np.float32)
        M=cv2.getPerspectiveTransform(src,dst);bg=float(rng.uniform(30,140));o=cv2.warpPerspective(pg,M,(Wp+2*m,H0+2*m),borderValue=bg,flags=cv2.INTER_AREA)
        # leichte Wölbung
        A=rng.uniform(0,Wp*.012);u,v=np.meshgrid(np.arange(o.shape[1],dtype=np.float32),np.arange(o.shape[0],dtype=np.float32));o=cv2.remap(o,u,v+A*np.sin(u/o.shape[1]*np.pi).astype(np.float32),cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE)
    elif art=='scan':
        c=rng.normal(0,.6);M=np.vstack([cv2.getRotationMatrix2D((Wp/2,H0/2),c,1),[0,0,1]]);o=cv2.warpPerspective(pg,M,(Wp,H0),borderValue=255)
    else:
        f=rng.uniform(.45,1);o=cv2.resize(pg[:im.shape[0]],None,fx=f,fy=f,interpolation=cv2.INTER_AREA);M=np.diag([f,f,1])
    if art!='bild':
        o=o.astype(np.float32)/255;o=cv2.GaussianBlur(o,(0,0),rng.uniform(.4,1.6));H,W=o.shape
        o=.15+o*.75;g=cv2.resize(rng.uniform(.5,1,(3,3)).astype(np.float32),(W,H),interpolation=cv2.INTER_CUBIC);o=o*g+rng.normal(0,rng.uniform(.005,.03),o.shape);o=(np.clip(o,0,1)*255).astype(np.uint8)
    cv2.imwrite(f'fotos/{n}.jpg',o,[1,82])
    q=lambda x,y:[float(v) for v in cv2.perspectiveTransform(np.float32([[[x,y]]]),M.astype(np.float64))[0,0]]
    json.dump(dict(art=art,zeilen=[dict(a=q(p[0],p[1]),b=q(p[2],p[1]),s=p[3],z=[[gen.KL[c],x*k,y*k,at] for c,x,y,at in sorted(st['z'],key=lambda e:e[1])],y=p[1],x0=p[0],x1=p[2]) for p,st in zip(pts,Z)]),open(f'fotos/{n}.json','w'))
    open(f'fotos/{n}.mei','w').write(mei)
