# Gewichte fürs JavaScript: BatchNorm einrechnen, je Ausgabe auf 8 Bit
import sys,json,base64,numpy as np,torch
from netz import *
def raus(ck,ziel,**kw):
    S=torch.load(ck);N=Netz(**kw);N.load_state_dict(S);N.eval();B=[];F_=[];L=[]
    def put(w,q=None):
        w=w.reshape(w.shape[0],-1);s=np.abs(w).max(1)/127+1e-12
        for r,z in zip(w,s):B.append(np.clip(np.round(r/z),-127,127).astype(np.int8));F_.append(np.float32([z]))
        if q is not None:F_.append(q.astype(np.float32))
    n=lambda t:t.detach().numpy()
    def bn(b):g=n(b.weight)/np.sqrt(n(b.running_var)+b.eps);return g,n(b.bias)-n(b.running_mean)*g
    g,o=bn(N.n1);w=n(N.c1.weight);put(w*g[:,None,None,None],o);L.append(dict(k='c',a=1,b=w.shape[0],n=5,st=3,p=1))
    for m in N.b:
        g,o=bn(m.b1);G,O=bn(m.b2);d=n(m.dw.weight)[:,0]*g[:,None,None];p=n(m.pw.weight)[:,:,0,0]
        q=O+(p@o)*G;put(d);put(p*G[:,None],q);st=m.dw.stride[0];L.append(dict(k='s',a=p.shape[1],b=p.shape[0],n=m.dw.kernel_size[0],st=st,d=m.dw.dilation[0],p=m.dw.padding[0],r=int(m.res)))
    p=n(N.o.weight)[:,:,0,0];put(p,n(N.o.bias));L.append(dict(k='o',a=p.shape[1],b=p.shape[0]))
    j=dict(layers=L,classes=KL,attrs=AT,data=base64.b64encode(np.concatenate(B).tobytes()).decode(),f=base64.b64encode(np.concatenate(F_).tobytes()).decode())
    open(ziel,'w').write('// Erzeugt von tools/noten/raus.py. Nicht von Hand ändern.\nexport default '+json.dumps(j,separators=(',',':'))+';\n');return N
if __name__=='__main__':
    N=raus(sys.argv[1],sys.argv[2],**(json.loads(sys.argv[3]) if len(sys.argv)>3 else {}))
    x=np.random.default_rng(0).random((240,1200),np.float32);x.tofile('x.raw')
    with torch.no_grad():N(torch.tensor(x)[None,None]).numpy().tofile('y.raw')
