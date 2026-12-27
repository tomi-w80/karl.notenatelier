# Schritt 1 für die Dynamikzeichen: Buchstaben aus Handschrift-Schriften (Google Fonts) auf ihre Mittellinie bringen
#   python schrift.py <Ordner mit .ttf>  →  daten/buchstaben.json
import sys,glob,json,os,numpy as np
from PIL import Image,ImageDraw,ImageFont
from skimage.morphology import skeletonize
HIER=os.path.dirname(os.path.abspath(__file__));OUT=HIER+'/daten/';os.makedirs(OUT,exist_ok=True)
def strich(img):
    k=skeletonize(img>110);P=set(map(tuple,np.argwhere(k)));N=lambda p:[(p[0]+a,p[1]+b) for a in(-1,0,1) for b in(-1,0,1) if(a or b) and (p[0]+a,p[1]+b) in P]
    used=set();out=[]
    def geh(p,q):
        l=[p,q];used.add(frozenset((p,q)))
        while True:
            n=[r for r in N(l[-1]) if frozenset((l[-1],r)) not in used and r not in l[-3:]]
            if not n:break
            d=np.subtract(l[-1],l[max(0,len(l)-6)]);r=max(n,key=lambda r:np.dot(d,np.subtract(r,l[-1]))/np.linalg.norm(np.subtract(r,l[-1])));used.add(frozenset((l[-1],r)));l.append(r)
        return l
    for p in sorted(P,key=lambda p:(len(N(p))!=1,p)):
        for q in N(p):
            if frozenset((p,q)) not in used:
                l=geh(p,q)
                if len(l)>5 or not out:out.append([[int(x),int(y)] for y,x in l[::3]+([l[-1]] if (len(l)-1)%3 else [])])
    return out
res=[]
for i,f in enumerate(sorted(glob.glob(sys.argv[1]+'/*.ttf'))):
    try:
        F=ImageFont.truetype(f,150);e=dict(font=os.path.basename(f))
        for t in('p','m','f','pp','ff','mp','mf','a','t','s','g','o','e'):
            b=F.getbbox(t)
            if b[2]-b[0]<8:raise ValueError('leer')
            im=Image.new('L',(b[2]-b[0]+20,b[3]-b[1]+20));ImageDraw.Draw(im).text((10-b[0],10-b[1]),t,font=F,fill=255);e[t]=strich(np.array(im))
        res.append(e)
    except Exception as x:print(f,x)
json.dump(res,open(OUT+'buchstaben.json','w'));print(len(res))
