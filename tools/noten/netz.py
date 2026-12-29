import torch,torch.nn as nn
from gen import KL,AT
NK,NA=len(KL),len(AT)
class Sep(nn.Module):
    def __init__(s,a,b,d=1,st=1,res=True):
        super().__init__();s.res=res and a==b and st==1
        s.dw=nn.Conv2d(a,a,3,1,d,d,a,bias=False) if st==1 else nn.Conv2d(a,a,4,2,1,1,a,bias=False)
        s.b1=nn.BatchNorm2d(a);s.pw=nn.Conv2d(a,b,1,bias=False);s.b2=nn.BatchNorm2d(b)
    def forward(s,x):
        y=torch.relu(s.b2(s.pw(s.b1(s.dw(x)))));return x+y if s.res else y
class Netz(nn.Module):
    def __init__(s,a=32,b=80,dil=(1,2,4,8,1,2,4,8,1)):
        super().__init__();s.c1=nn.Conv2d(1,a,5,3,1,bias=False);s.n1=nn.BatchNorm2d(a)
        s.b=nn.Sequential(Sep(a,a),Sep(a,a,2),Sep(a,b,1,2),*[Sep(b,b,d) for d in dil]);s.o=nn.Conv2d(b,NK+NA+2,1)
        nn.init.constant_(s.o.bias[:NK],-5.)
    def forward(s,x): return s.o(s.b(torch.relu(s.n1(s.c1(x)))))
