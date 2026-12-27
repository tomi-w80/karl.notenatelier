# Schritt 2: Netz trainieren und als app/js/net.js speichern (braucht PyTorch und NumPy)
import os,torch,torch.nn as nn,torch.nn.functional as F,numpy as np,base64,json,time
torch.manual_seed(1);torch.set_num_threads(3)
C=32
HIER=os.path.dirname(os.path.abspath(__file__));DATEN=HIER+'/daten/';APP=HIER+'/../../app/js/'
def ld(n):
    y=torch.from_numpy(np.fromfile(DATEN+n+'.y',np.uint8).astype(np.int64));x=torch.from_numpy(np.fromfile(DATEN+n+'.x',np.uint8)).view(-1,1,40,40);return x,y
X,Y=ld('train');Xt,Yt=ld('test')
class Net(nn.Module):
    def __init__(s):
        super().__init__();s.c1=nn.Conv2d(1,16,3,padding=1);s.c2=nn.Conv2d(16,32,3,padding=1);s.c3=nn.Conv2d(32,48,3,padding=1);s.f1=nn.Linear(5*5*48,80);s.f2=nn.Linear(80,C);s.d=nn.Dropout(.35)
    def forward(s,x):
        for c in(s.c1,s.c2,s.c3):x=F.max_pool2d(F.relu(c(x)),2)
        x=x.permute(0,2,3,1).reshape(x.shape[0],-1)
        return s.f2(s.d(F.relu(s.f1(s.d(x)))))
net=Net();E=int(os.environ.get('EPOCHEN',14));B=256;steps=E*(len(Y)//B+1)
opt=torch.optim.AdamW(net.parameters(),2e-3,weight_decay=2e-2);sch=torch.optim.lr_scheduler.OneCycleLR(opt,5e-3,total_steps=steps)
def ev(n):
    n.eval()
    with torch.no_grad():p=torch.cat([n(Xt[i:i+512].float()/255) for i in range(0,len(Yt),512)]).argmax(1)
    return p
t0=time.time()
for e in range(E):
    net.train();perm=torch.randperm(len(Y))
    for i in range(0,len(Y),B):
        j=perm[i:i+B];x=X[j].float()/255
        dx,dy=np.random.randint(-2,3,2);x=torch.roll(x,(int(dy),int(dx)),(2,3))
        l=F.cross_entropy(net(x),Y[j],label_smoothing=.03);opt.zero_grad();l.backward();opt.step();sch.step()
    p=ev(net);print(e,round(l.item(),3),'acc',(p==Yt).float().mean().item(),round(time.time()-t0),flush=True)
torch.save(net.state_dict(),DATEN+'net.pt')
# int8
layers=[];blob=b''
def q(w):
    s=float(w.abs().max()/127);a=torch.round(w/s).to(torch.int8);return a.numpy().tobytes(),s
for n,t in(('c1','c'),('c2','c'),('c3','c'),('f1','d'),('f2','d')):
    m=getattr(net,n);w=m.weight.detach();by,s=q(w);blob+=by
    d=dict(t=t,nw=w.numel(),sw=s,b=[round(v,5) for v in m.bias.tolist()])
    if t=='c':d['cout']=w.shape[0]
    else:d.update(nout=w.shape[0],nin=w.shape[1],relu=n=='f1')
    m.weight.data=torch.round(w/s)*s;layers.append(d)
p=ev(net);print('int8 acc',(p==Yt).float().mean().item())
names=open(APP+'ink.js').read().split('CLASSES = [')[1].split(']')[0].replace("'",'').replace('\n','').split(',');names=[n.strip() for n in names if n.strip()]
for k in range(C):
    m=Yt==k;c=torch.bincount(p[m],minlength=C);top=[(names[i],int(c[i])) for i in c.argsort(descending=True)[:4] if c[i]>0];print(names[k],round((p[m]==k).float().mean().item(),3),top)
open(os.environ.get('ZIEL',APP+'net.js'),'w').write('// Gewichte des neuronalen Netzes für die Handschrifterkennung (int8, Base64).\n// Trainiert mit dem HOMUS-Datensatz (Calvo-Zaragoza & Oncina, 2014).\nexport default '+json.dumps(dict(layers=layers,data=base64.b64encode(blob).decode()))+';\n')
