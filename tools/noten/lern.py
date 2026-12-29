import sys,glob,pickle,time,random,numpy as np,cv2,torch,torch.nn.functional as F,os
import aug;from netz import *
cv2.setNumThreads(1);W=576;WC=W//6;HC=40
class Q(torch.utils.data.IterableDataset):
    def __init__(s,files,seed):s.f=files;s.seed=seed
    def __iter__(s):
        wi=torch.utils.data.get_worker_info();k=(wi.id if wi else 0);rng=np.random.default_rng(s.seed*100+k+int(time.time())%9999);f=s.f[k::wi.num_workers] if wi else s.f
        while True:
            for p in rng.permutation(f):
                D=pickle.load(open(p,'rb'))
                for i in rng.permutation(len(D)):
                    b,z,sp=D[i];im=cv2.imdecode(np.frombuffer(b,np.uint8),0)
                    for _ in range(2): yield probe(rng,im,z,sp)
def probe(rng,im,z,sp,hart=None):
    h=rng.choice([.3,1,1.3]) if hart is None else hart
    o,zz=aug.warp(rng,im,z,sp,W,h);n=aug.norm(aug.dirt(rng,o,h))
    hm=np.zeros((NK,HC,WC),np.float32);at=np.full((NA+2,HC,WC),-1,np.float32)
    for q in zz:
        c=int(q[0]);cx=int(q[1]//6);cy=int(q[2]//6)
        if not(0<=cx<WC and 0<=cy<HC):continue
        fx=q[1]/6-cx;fy=q[2]/6-cy
        for dx,v in((-1,.8 if fx<.3 else .4),(1,.8 if fx>.7 else .4)):
            if 0<=cx+dx<WC:hm[c,cy,cx+dx]=max(hm[c,cy,cx+dx],v)
        for dy,v in((-1,.75 if fy<.25 else .2),(1,.75 if fy>.75 else .2)):
            if 0<=cy+dy<HC:hm[c,cy+dy,cx]=max(hm[c,cy+dy,cx],v)
        hm[c,cy,cx]=1
        if c<13:at[:NA,cy,cx]=q[3:3+NA]
        if c>=7:at[1:NA,cy,cx]=-1
        at[NA,cy,cx]=fx;at[NA+1,cy,cx]=fy
    return n[None].astype(np.float32),hm,at
def loss(y,hm,at):
    p=y[:,:NK].sigmoid().clamp(1e-5,1-1e-5);pos=(hm==1).float();n=pos.sum()+1
    l=-(pos*(1-p)**2*p.log()+(1-pos)*(1-hm)**4*p**2*(1-p).log()).sum()/n
    a=at[:,:NA];m=(a>=0).float();la=(F.binary_cross_entropy_with_logits(y[:,NK:NK+NA],a.clamp(0),reduction='none')*m).sum()/(m.sum()+1)
    o=at[:,NA:];m=(o>=0).float();lo=((y[:,NK+NA:]-o).abs()*m).sum()/(m.sum()+1)
    return l+la*1.5+lo,l,la,lo
def treffer(y,hm):
    p=y[:,:NK].sigmoid();g=(hm==1);k=F.max_pool2d(p,(1,3),1,(0,1))==p;d=(p>.35)&k;g2=F.max_pool2d(g.float(),(1,3),1,(0,1))>0
    return (d&g2).sum((0,2,3)),d.sum((0,2,3)),g.sum((0,2,3))
if __name__=='__main__':
    name=sys.argv[1];mins=float(sys.argv[2]);nw=int(sys.argv[3]);th=int(sys.argv[4]);lr=float(sys.argv[5]);B=16;torch.set_num_threads(th);torch.manual_seed(1)
    f=sorted(glob.glob('daten/*.pkl'));va=[x for x in f if x.endswith('-0.pkl') and x.startswith('daten/4')];tr=[x for x in f if x not in va];print(len(f),'Dateien',flush=True)
    N=Netz();print(sum(p.numel() for p in N.parameters()));ck=name+'.pt'
    N=N.to(memory_format=torch.channels_last)
    if len(sys.argv)>6:N.load_state_dict(torch.load(sys.argv[6]))
    E=Netz();E.load_state_dict(N.state_dict())
    dl=iter(torch.utils.data.DataLoader(Q(tr,int(time.time())%1000),batch_size=B,num_workers=nw,prefetch_factor=4))
    op=torch.optim.AdamW(N.parameters(),lr,weight_decay=1e-3);rng=np.random.default_rng(0);D=pickle.load(open(va[0],'rb'));V=[]
    for i in range(96):
        b,z,sp=D[i*15];V.append(probe(rng,cv2.imdecode(np.frombuffer(b,np.uint8),0),z,sp,1.))
    V=[torch.tensor(np.stack(q)) for q in zip(*V)];t0=time.time();it=0;ac=np.zeros(4);nx=60
    while (el:=time.time()-t0)<mins*60:
        q=el/(mins*60);op.param_groups[0]['lr']=lr*min(1,(it+1)/300)*(.02+.98*.5*(1+np.cos(np.pi*q)))
        x,h,a=next(dl);N.train();x=x.to(memory_format=torch.channels_last);L=loss(N(x),h,a);op.zero_grad();L[0].backward();torch.nn.utils.clip_grad_norm_(N.parameters(),5);op.step();it+=1;ac=ac*.98+.02*np.array([float(v) for v in L])
        d=min(.999,it/(it+100))
        with torch.no_grad():
            for e,n in zip(E.state_dict().values(),N.state_dict().values()):
                if e.dtype.is_floating_point:e.lerp_(n,1-d)
                else:e.copy_(n)
        if el>nx:
            nx+=120 if el<900 else 300;E.eval()
            with torch.no_grad():y=torch.cat([E(V[0][i:i+16]) for i in range(0,96,16)]);l=loss(y,V[1],V[2]);t,dn,g=treffer(y,V[1]);F1=2*t/(dn+g).clamp(1)
            m=(V[2][:,:NA]>=0);ok=((y[:,NK:NK+NA]>0)==(V[2][:,:NA]>.5))
            print(f'{el/60:.1f}min it{it} {ac[0]/(1-.98**it):.3f} | V {float(l[0]):.3f} F1 {2*float(t.sum())/float(dn.sum()+g.sum()):.4f} Köpfe '+' '.join(f'{KL[i]}:{F1[i]:.3f}' for i in range(NK) if g[i]>20)+' | '+' '.join(f'{AT[i]}:{float((ok[:,i]&m[:,i]).sum()/m[:,i].sum()):.3f}' for i in range(NA)),flush=True);torch.save(E.state_dict(),ck)
    torch.save(E.state_dict(),ck);print('fertig',it)
