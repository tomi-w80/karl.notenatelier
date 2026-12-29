# Notenzeilen als Streifen (16 px je Linienabstand, ±14 Abstände) mit Lage der Zeichen
import sys,random,io,re,pickle,time
import numpy as np,cv2,cairosvg,verovio,gen
verovio.enableLog(verovio.LOG_OFF)
seed,sek=int(sys.argv[1]),float(sys.argv[2]);random.seed(seed);t0=time.time();out=[];part=0;Q=16;V=14
T=['Times','Liberation Serif','DejaVu Serif','DejaVu Sans','Liberation Sans','FreeSerif']
F=list(gen.fonts());pages=0
def save():
    global out,part
    pickle.dump(out,open(f'daten/{seed}-{part}.pkl','wb'));out=[];part+=1
while time.time()-t0<sek:
    try:
        P=gen.render(gen.make(),random.choice(F+['leland','bravura','finalemaestro','leipzig','gootville',None]))
    except Exception as e: print('x',repr(e)[:80]);continue
    for s,w,h,Z in P:
        if not Z: continue
        k=Q/Z[0]['s'];s=s.replace('Times, Tinos, serif',random.choice(T))
        im=cv2.imdecode(np.frombuffer(cairosvg.svg2png(s.encode(),output_width=int(w*k),background_color='white'),np.uint8),0);k=im.shape[1]/w
        im=cv2.copyMakeBorder(im,V*Q+8,V*Q+8,0,0,cv2.BORDER_CONSTANT,value=255);pages+=1
        for st in Z:
            y=int(round(st['y']*k))+V*Q+8;x0=max(0,int(st['x0']*k)-3*Q);x1=min(im.shape[1],int(st['x1']*k)+3*Q)
            c=im[y-V*Q:y+V*Q+1,x0:x1]
            z=np.array([[a,x*k-x0,q*k+V*Q+8-(y-V*Q)]+[b.get(n,0) for n in gen.AT] for a,x,q,b in st['z']],np.float32).reshape(-1,3+len(gen.AT))
            out.append((cv2.imencode('.png',c)[1].tobytes(),z,(st['x0']*k-x0,st['x1']*k-x0)))
        if len(out)>=1500: save()
if out: save()
print(seed,pages,'Seiten')
