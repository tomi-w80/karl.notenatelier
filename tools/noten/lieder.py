# Bekannte gemeinfreie Lieder als "Handyfoto", fuer die App-Tests und zum Zeigen
import sys,numpy as np,cv2,cairosvg,verovio
verovio.enableLog(verovio.LOG_OFF)
ABC=dict(freude="""X:1
T:Freude, schöner Götterfunken
M:4/4
L:1/4
K:D
F F G A|A G F E|D D E F|F3/2 E/ E2|
F F G A|A G F E|D D E F|E3/2 D/ D2|
E E F D|E F/G/ F D|E F/G/ F E|D E A,2|
F F G A|A G F E|D D E F|E3/2 D/ D2|]
""",kuckuck="""X:1
T:Kuckuck, Kuckuck, ruft's aus dem Wald
M:3/4
L:1/4
K:G
d B z|d B z|A G A|G2 z|A A B|c A z|B B c|d B z|
d B z|d B z|c B A|G2 z|]
""",)

def note(t,sig):
    p,d=t.split('/');dot=d.endswith('.');d=d.strip('.');dt=' dots="1"' if dot else ''
    if p=='r':return f'<rest dur="{d}"{dt}/>'
    N=[]
    for q in p.split('+'):
        a=q[1:-1];ac={'#':'s','b':'f','n':'n'}.get(a);g=sig.get(q[0])
        N.append(f'pname="{q[0]}" oct="{q[-1]}"'+(f' accid="{ac}"' if ac else f' accid.ges="{g}"' if g else ''))
    return f'<note dur="{d}"{dt} {N[0]}/>' if len(N)==1 else f'<chord dur="{d}"{dt}>'+''.join(f'<note {n}/>' for n in N)+'</chord>'
def lay(t,sig):
    o='';
    for w in t.split():
        if w=='(':o+='<beam>'
        elif w==')':o+='</beam>'
        else:o+=note(w,sig)
    return o
def mei(ks,ts,R,L,sig):
    m=''
    for i,(a,b) in enumerate(zip(R,L)):m+=f'<measure n="{i+1}"'+(' right="end"' if i==len(R)-1 else '')+f'><staff n="1"><layer n="1">{lay(a,sig)}</layer></staff><staff n="2"><layer n="1">{lay(b,sig)}</layer></staff></measure>'
    return f'''<?xml version="1.0"?><mei xmlns="http://www.music-encoding.org/ns/mei" meiversion="5.0"><music><body><mdiv><score><scoreDef keysig="{ks}" meter.count="{ts[0]}" meter.unit="{ts[1]}"><staffGrp symbol="brace" bar.thru="true"><staffDef n="1" lines="5" clef.shape="G" clef.line="2"/><staffDef n="2" lines="5" clef.shape="F" clef.line="4"/></staffGrp></scoreDef><section>{m}</section></score></mdiv></body></music></mei>'''
MEI=dict(klavier=mei('1f',(3,4),['c5/4 a4/4 f4/4','( g4/8 a4/8 ) b4/4 d5/4','c5/4 bn4/4 c5/4','a4/2 r/4','f5/4 e5/4 d5/4','( c5/8 d5/8 ) a4/4 f4/4','g4/4 e4/4 c4/4','f4/2 r/4'],
 ['f3/4 a3+c4/4 a3+c4/4','b2/4 f3+b3/4 f3+b3/4','c3/4 e3+b3/4 e3+b3/4','f3/4 a3+c4/4 r/4','b2/4 d3+f3+b3/4 d3+f3+b3/4','f3/4 a3+c4/4 a3+c4/4','c3/4 e3+b3/4 e3+b3/4','f2+f3/2 r/4'],{'b':'f'}))
for i,(n,a) in enumerate({**ABC,**MEI}.items()):
    v=verovio.toolkit();v.setOptions(dict(inputFrom='abc' if n in ABC else 'mei',font=['Leland','Bravura','Leipzig'][i],pageWidth=1500,pageHeight=2100,scale=60,adjustPageHeight=False,footer='none',header='none',breaks='auto',spacingStaff=8,spacingSystem=10));v.loadData(a)
    s=v.renderToSVG(1);im=cv2.imdecode(np.frombuffer(cairosvg.svg2png(s.encode(),output_width=1500,background_color='white'),np.uint8),0)
    print(n,im.shape,(im<128).any(1).nonzero()[0][[0,-1]])
    e=(im<128).any(1).nonzero()[0][-1];im=im[:e+90];cv2.imwrite(f'lieder/{n}.png',im)
    H,W=im.shape;rng=np.random.default_rng(i);m=110;src=np.float32([[0,0],[W,0],[W,H],[0,H]]);dst=src+m+rng.uniform(-55,55,(4,2)).astype(np.float32)
    o=cv2.warpPerspective(im,cv2.getPerspectiveTransform(src,dst),(W+2*m,H+2*m),borderValue=70,flags=cv2.INTER_AREA).astype(np.float32)/255
    o=cv2.GaussianBlur(o,(0,0),1.1);h,w=o.shape;o=(.13+.78*o)*cv2.resize(rng.uniform(.55,1,(3,3)).astype(np.float32),(w,h),interpolation=cv2.INTER_CUBIC)+rng.normal(0,.015,o.shape)
    cv2.imwrite(f'lieder/{n}.jpg',np.clip(o*255,0,255).astype(np.uint8),[1,62])
