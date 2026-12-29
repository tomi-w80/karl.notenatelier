# Künstliche Notenblätter: MEI würfeln → Verovio → SVG → Lage aller Zeichen
import random as R,re,glob,json,math
import xml.etree.ElementTree as ET
import verovio
CL={'G':('G',2,None,30),'F':('F',4,None,18),'C3':('C',3,None,24),'C4':('C',4,None,22),'G8':('G',2,'8',23)}
DUR={1:128,2:64,4:32,8:16,16:8,32:4}
SYL='la le ich du und die Son ne geht auf der Mond ist gan gen lie be Lord my heart a ma ri a san ta glo ri a in ex cel sis De o when you are near wir sin gen al le Vö gel sind schon da'.split()
LAB='Piano Violine Flöte Sopran Alt Tenor Bass Voice Klavier Orgel Vl. Fl. Kl. S. A. T. B.'.split()
def cells(cap,ts,style,trip):
    """Ein Takt als Liste von Gruppen; Gruppe = Liste (dur,dots,tuplet)"""
    comp=ts[1]==8 and ts[0]%3==0; beat=48 if comp else 32
    P={'ruhig':dict(w=6,h=9,q=9,e=2,s=0,t=0),'mittel':dict(w=2,h=5,q=9,e=8,s=2,t=0),'schnell':dict(w=0,h=1,q=5,e=8,s=8,t=.5)}[style]
    if ts[1]==8 and not comp: out=[];n=ts[0]; return [[(8,0,0)]*k if R.random()<.7 else [(4,0,0),(8,0,0)] if k==3 else [(4,0,0)] if k==2 else [(8,0,0)] for k in ([2,2,3] if n==7 else [n])]
    out=[];t=0
    while t<cap:
        L=cap-t; o=[]
        if comp:
            if L>=96 and t%96==0:o.append((P['h'],[(2,1,0)],96))
            o+= [(P['q'],[(4,1,0)],48),(P['q'],[(4,0,0),(8,0,0)],48),(P['e']*.4,[(8,0,0),(4,0,0)],48),(P['e'],[(8,0,0)]*3,48),(P['s'],[(16,0,0)]*6,48),(P['s']*.6,[(8,0,0),(16,0,0),(16,0,0),(8,0,0)],48),(P['s']*.6,[(8,1,0),(16,0,0),(8,0,0)],48)]
        else:
            if L>=128:o.append((P['w'],[(1,0,0)],128))
            if L>=96:o+=[(P['h']*.6,[(2,1,0)],96)]
            if L>=64:o+=[(P['h'],[(2,0,0)],64),(P['q']*.5,[(4,1,0),(8,0,0)],64),(P['e']*.15,[(8,0,0),(4,1,0)],64),(P['e']*.3,[(8,0,0),(4,0,0),(8,0,0)],64),(P['e']*.5,[(8,0,0)]*4,64),(trip*4,[(4,0,3)]*3,64)]
            o+=[(P['q'],[(4,0,0)],32),(P['e'],[(8,0,0)]*2,32),(P['s'],[(16,0,0)]*4,32),(P['s']*.6,[(8,0,0),(16,0,0),(16,0,0)],32),(P['s']*.5,[(16,0,0),(16,0,0),(8,0,0)],32),(P['s']*.7+P['e']*.2,[(8,1,0),(16,0,0)],32),(P['s']*.15,[(16,0,0),(8,1,0)],32),(P['s']*.2,[(16,0,0),(8,0,0),(16,0,0)],32),(P['t'],[(32,0,0)]*8,32),(P['t']*2,[(16,0,0),(32,0,0),(32,0,0),(8,0,0)],32),(trip*8,[(8,0,3)]*3,32),(trip*2,[(16,0,3)]*3+[(8,0,0)],32),(trip*2,[(4,0,3),(8,0,3)],32)]
        w,g,l=R.choices(o,[max(q[0],1e-6) for q in o])[0]; out.append(g); t+=l
    return out
def make():
    c=[0]
    def nid(p):c[0]+=1;return f'{p}{c[0]}'
    art=R.choices(['eins','klavier','lied','chor','duo'],[45,33,9,8,5])[0]
    cl={'eins':lambda:[R.choices(['G','F','C3','C4','G8'],[68,20,4,3,5])[0]],'klavier':lambda:['G','F'] if R.random()<.85 else R.choice([['G','G'],['F','F']]),'lied':lambda:['G','G','F'],'chor':lambda:['G','G',R.choice(['G8','G']),'F'],'duo':lambda:[R.choice('GF'),R.choice('GF')]}[art]()
    ks=R.choices(range(-7,8),[1,2,3,4,5,7,9,10,9,7,5,4,3,2,1])[0]
    ts=R.choices([(4,4),(3,4),(2,4),(6,8),(3,8),(2,2),(12,8),(9,8),(5,4),(6,4),(7,8),(3,2)],[34,22,14,12,4,4,2,2,1,1,1,1])[0]
    start=(ks,ts,R.random()<.45 and ts in((4,4),(2,2)))
    style=R.choices(['ruhig','mittel','schnell'],[25,45,30])[0];trip=R.choice([0,0,.0,.3,1]);deco=R.choice([0,.3,1]);acc=R.choice([.02,.06,.15,.3]);wide=R.choice([5,7,10,13])
    lyr=R.randint(1,2) if art in('eins','lied','chor') and R.random()<.4 else 0;harm=art!='chor' and R.random()<.2;beamed=not(lyr and R.random()<.4)
    two=[R.random()<.3 if art in('klavier','chor') else False for _ in cl];ch=[R.choice([.12,.45]) if art=='klavier' else R.choice([0,0,0,.4]) for _ in cl]
    pos=[CL[k][3]+R.randint(1,7) for k in cl];last={};nm=R.randint(6,24) if len(cl)<3 else R.randint(4,12);out=[]
    now=cl[:]
    for mi in range(nm):
        head=''
        if mi and R.random()<.025: ts=R.choice([(4,4),(3,4),(2,4),(6,8)]);head+=f'<scoreDef meter.count="{ts[0]}" meter.unit="{ts[1]}"/>'
        if mi and R.random()<.02: k2=R.randint(-5,5);head+=f'<scoreDef keysig="{abs(k2)}{"s" if k2>0 else "f"}"/>' if k2 else ''
        cap=128*ts[0]//ts[1];ctl=[];S=''
        for si in range(len(cl)):
            nl=2 if two[si] and R.random()<.65 else 1;low=CL[now[si]][3];L='';change=''
            for li in range(nl):
                if R.random()<(.05 if li==0 else .08): L+=f'<layer n="{li+1}"><mRest xml:id="{nid("r")}"/></layer>';last.pop((si,li),None);continue
                sd=f' stem.dir="{"down" if li else "up"}"' if nl==2 else '';X='';t=0
                G=cells(cap,ts,style if li==0 else R.choice(['ruhig','ruhig','mittel']),trip if li==0 else 0);cc=R.randrange(1,len(G)) if li==0 and nl==1 and len(G)>1 and R.random()<.02 and len(cl)==2 else -1
                for gi,g in enumerate(G):
                    if gi==cc and now[si] in 'GF': now[si]='F' if now[si]=='G' else 'G';k=CL[now[si]];low=k[3];pos[si]=low+R.randint(0,8);X+=f'<clef shape="{k[0]}" line="{k[1]}"/>'
                    parts=[]
                    for d,dot,tup in g:
                        a=f' dur="{d}"'+(f' dots="{dot}"' if dot else '')
                        if R.random()<(.1 if li==0 else .18): parts.append((d,f'<rest xml:id="{nid("r")}"{a}/>',0,tup));last.pop((si,li),None);continue
                        pre=''
                        if R.random()<.02*deco: s_=low+R.randint(0,10);pre=f'<note xml:id="{nid("g")}" pname="{"cdefgab"[s_%7]}" oct="{s_//7}" dur="{R.choice([8,16])}" grace="{R.choice(["acc","unacc"])}"/>'
                        l=last.get((si,li));tie=''
                        if l and R.random()<.1: ps=l[1];tie=1
                        else:
                            ctr=low+4+((3 if li==0 else -3) if nl==2 else 0)
                            pos[si]+=R.choice([-3,-2,-1,-1,-1,0,1,1,1,2,3]) if R.random()<.85 else R.randint(-7,7)
                            if abs(pos[si]-ctr)>(wide if nl==1 else 4): pos[si]=ctr+R.randint(-4,4)
                            ps=[pos[si]]
                            if R.random()<ch[si]:
                                for _ in range(R.choice([1,1,2,2,3])): ps.append(ps[-1]+R.choice([1,2,2,2,3,4,5,7]))
                            ps=sorted({p for p in ps if low-9<=p<=low+18}) or [low+4]
                        art_=f'<artic artic="{R.choice(["stacc","stacc","acc","ten","marc"])}"/>' if R.random()<.25*deco else ''
                        ly=''.join(f'<verse n="{v+1}"><syl>{R.choice(SYL)}{R.choice(["","","-"])}</syl></verse>' for v in range(lyr)) if lyr and li==0 and (art!='lied' or si==0) else ''
                        N=[]
                        for p in ps: N.append(f'<note xml:id="{nid("n")}" pname="{"cdefgab"[p%7]}" oct="{p//7}"'+(f' accid="{R.choices("sfn",[4,4,4])[0]}"' if not tie and R.random()<acc/len(ps)**.5 else ''))
                        if len(N)==1: i=re.search('id="(.*?)"',N[0])[1];h=N[0]+a+sd+'>'+art_+ly+'</note>'
                        else: i=nid('c');h=f'<chord xml:id="{i}"{a}{sd}>'+art_+''.join(n+'/>' for n in N)+ly+'</chord>'
                        if tie:
                            for a_,b_ in zip(l[2],[re.search('id="(.*?)"',n)[1] for n in N]): ctl.append(f'<tie startid="#{a_}" endid="#{b_}"/>')
                        elif l and R.random()<.1: ctl.append(f'<slur startid="#{l[0]}" endid="#{i}"/>')
                        last[(si,li)]=(i,ps,[re.search('id="(.*?)"',n)[1] for n in N])
                        r=R.random
                        if r()<.1*deco: ctl.append(f'<dynam place="{R.choice(["above","below"])}" staff="{si+1}" startid="#{i}">{R.choice(["p","f","mf","mp","pp","ff","sf","cresc.","dim."])}</dynam>')
                        if r()<.05*deco: ctl.append(f'<{R.choice(["trill","fermata","mordent","turn","fermata"])} staff="{si+1}" startid="#{i}"/>')
                        if r()<.1*deco: ctl.append(f'<fing staff="{si+1}" startid="#{i}">{R.randint(1,5)}</fing>')
                        if harm and si==0 and li==0 and r()<.25: ctl.append(f'<harm place="above" staff="1" startid="#{i}">{R.choice("CDEFGAB")}{R.choice(["","m","7","maj7","/G","sus4"])}</harm>')
                        if r()<.03*deco: ctl.append(f'<hairpin form="{R.choice(["cres","dim"])}" staff="{si+1}" tstamp="1" tstamp2="0m+{ts[0]}"/>')
                        parts.append((d,pre+h,1,tup))
                    s='';run=[]
                    def fl():
                        nonlocal s
                        if len(run)>1 and beamed and run[0][2] and run[-1][2]: s+='<beam>'+''.join(q[1] for q in run)+'</beam>'
                        else: s+=''.join(q[1] for q in run)
                        run.clear()
                    tup=0;buf=''
                    for q in parts:
                        if bool(q[3])!=bool(tup) and tup: fl();s='<tuplet num="3" numbase="2">'+s+'</tuplet>';buf+=s;s=''
                        elif bool(q[3])!=bool(tup): fl();buf+=s;s=''
                        tup=q[3]
                        if q[0]<8: fl();s+=q[1]
                        else: run.append(q)
                    fl()
                    if tup: s=f'<tuplet num="3" numbase="2"{R.choice(["",""" bracket.visible="false" """,""" bracket.visible="true" """])}>'+s+'</tuplet>'
                    X+=buf+s
                L+=f'<layer n="{li+1}">{X}</layer>'
            S+=f'<staff n="{si+1}">{L}</staff>'
        z=R.random();b=' right="end"' if mi==nm-1 and z<.8 else ' right="rptend"' if z<.05 else ' right="dbl"' if z<.08 else ''
        if R.random()<.05:b+=' left="rptstart"'
        if mi==0 and R.random()<.4: ctl.append(f'<tempo place="above" staff="1" tstamp="1">{R.choice(["Allegro","Andante","Moderato","Rock","Langsam"])}</tempo>')
        out.append(head+f'<measure n="{mi+1}"{b}>{S}{"".join(ctl)}</measure>')
    lab=R.random()<.35
    sdf=''.join(f'<staffDef n="{i+1}" lines="5" clef.shape="{CL[k][0]}" clef.line="{CL[k][1]}"'+(' clef.dis="8" clef.dis.place="below"' if CL[k][2] else '')+(f'><label>{R.choice(LAB)}</label></staffDef>' if lab else '/>') for i,k in enumerate(cl))
    g=(' symbol="brace" bar.thru="true"' if art=='klavier' else R.choice([' symbol="bracket"','',' symbol="bracket" bar.thru="true"'])) if len(cl)>1 else ''
    ks,ts,sym=start;m=f' meter.sym="{"common" if ts==(4,4) else "cut"}"' if sym else ''
    return f'<mei xmlns="http://www.music-encoding.org/ns/mei" meiversion="5.0"><music><body><mdiv><score><scoreDef keysig="{abs(ks)}{"s" if ks>0 else "f" if ks<0 else ""}" meter.count="{ts[0]}" meter.unit="{ts[1]}"{m}><staffGrp{g}>{sdf}</staffGrp></scoreDef><section>{"".join(out)}</section></score></mdiv></body></music></mei>'
# ---------- Klassen ----------
KL=['k1','k2','k4','k8','k16','k32','vor','r1','r2','r4','r8','r16','r32','kreuz','be','nat','G','F','C','G8','strich','doppel','auf','zu']+['z%d'%i for i in range(1,10)]+['zc','zC','tri']
AT=['punkt','hoch','runter','bogenan','bogenaus']
I={k:i for i,k in enumerate(KL)}
NS='{http://www.w3.org/2000/svg}';HR='{http://www.w3.org/1999/xlink}href'
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
_F={}
def fonts(d='fonts'):
    if not _F:
        for f in sorted(glob.glob(d+'/*/')):
            c=glob.glob(f+'**/*.woff2',recursive=True)+glob.glob(f+'**/*.otf',recursive=True)
            if c: _F[f.split('/')[-2]]=TTFont(c[0])
    return _F
_G={}
def glyph(font,code):
    k=(font,code)
    if k not in _G:
        T=_F[font];n=T.getBestCmap().get(int(code,16));
        if not n:_G[k]=None
        else:
            gs=T.getGlyphSet();p=SVGPathPen(gs);z=1000/T['head'].unitsPerEm;gs[n].draw(TransformPen(p,(z,0,0,z,0,0)));_G[k]=p.getCommands() or None
    return _G[k]
def render(mei,font=None):
    """→ [(svg-Text, Breite, Höhe, Notenzeilen)] je Seite. Zeile: x0,x1,y(Mitte),s(Abstand),Zeichen[(Klasse,x,y,Merkmale)]"""
    tk=verovio.toolkit();sc=R.choice([35,40,45,50,60])
    o=dict(pageWidth=int(R.uniform(1300,2400)*50/sc),pageHeight=2970,scale=50,adjustPageHeight=True,header='none',footer='none',font=R.choice(['Leipzig','Bravura']),spacingLinear=R.uniform(.18,.34),spacingNonLinear=R.uniform(.52,.68),spacingStaff=R.randint(5,14),spacingSystem=R.randint(3,14),staffLineWidth=R.uniform(.1,.22),stemWidth=R.uniform(.13,.3),barLineWidth=R.uniform(.18,.45),ledgerLineThickness=R.uniform(.15,.35),thickBarlineThickness=R.uniform(.6,1.4),beamMaxSlope=R.choice([4,10,15]),tieMidpointThickness=R.uniform(.35,.8),slurMidpointThickness=R.uniform(.35,.9),xmlIdSeed=R.randrange(1<<30))
    tk.setOptions(o)
    if not tk.loadData(mei): return []
    M=ET.fromstring(tk.getMEI());info={};X='{http://www.w3.org/XML/1998/namespace}id';mn='{http://www.music-encoding.org/ns/mei}'
    def walk(e,ctx):
        t=e.tag.replace(mn,'')
        if t in('note','chord','rest'):
            c=dict(ctx)
            if e.get('dur'): c.update(dur=e.get('dur'),dots=e.get('dots'))
            if e.get('grace'):c['grace']=1
            ctx=c;info[e.get(X)]=c
        for q in e: walk(q,ctx)
    walk(M,{});ties={'an':set(),'aus':set()}
    for e in M.iter():
        if e.tag in(mn+'tie',mn+'slur'):
            if e.get('startid'):ties['an'].add(e.get('startid')[1:])
            if e.get('endid'):ties['aus'].add(e.get('endid')[1:])
    P=[]
    for pg in range(1,tk.getPageCount()+1):
        s=tk.renderToSVG(pg);root=ET.fromstring(s);S=[]
        inner=root.find(NS+'svg');vb=list(map(float,inner.get('viewBox').split()));mg=inner.find(NS+'g');ox,oy=map(float,re.findall(r'-?[\d.]+',mg.get('transform')))
        def uses(e):
            for u in e.iter(NS+'use'):
                x,y,z=list(map(float,re.findall(r'-?[\d.]+',u.get('transform'))))[:3];yield u.get(HR)[1:5],x+ox,y+oy,z
        def staff(e):
            L=[list(map(float,re.findall(r'-?[\d.]+',p.get('d')))) for p in e.findall(NS+'path')]
            if len(L)<5:return
            st=dict(x0=L[0][0]+ox,x1=L[0][2]+ox,y=L[2][1]+oy,s=L[1][1]-L[0][1],z=[]);q=st['s'];S.append(st)
            def add(k,x,y,**a): st['z'].append((I[k],x,y,a))
            def rec(e,chord,cid):
                c=e.get('class','').split(' ')[0];i=e.get('id')
                if c=='chord':
                    chord=e;cid=i
                if c=='note':
                    n=info.get(i,{});stem=None
                    for g in ([e]+([chord] if chord is not None else [])):
                        for w in g.findall(NS+'g'):
                            if w.get('class')=='stem' and w.find(NS+'path') is not None: stem=list(map(float,re.findall(r'-?[\d.]+',w.find(NS+'path').get('d'))))
                    for g in e.findall(NS+'g'):
                        if g.get('class','').startswith('notehead'):
                            for co,x,y,z in uses(g):
                                w=z*(1.18*250 if co!='E0A2' else 1.69*250)/2
                                if n.get('grace'): add('vor',x+w,y);continue
                                d=int(n.get('dur') or 4);up=dn=0
                                if stem: up=1 if min(stem[1],stem[3])+oy<y-q*1.2 and stem[0]+ox>x+w else 0;dn=1-up
                                add('k%d'%d,x+w,y,punkt=1 if n.get('dots') and n['dots']!='0' else 0,hoch=up,runter=dn,bogenan=int(i in ties['an'] or (cid in ties['an'])),bogenaus=int(i in ties['aus'] or cid in ties['aus']))
                elif c in('rest','mRest'):
                    n=info.get(i,{})
                    for co,x,y,z in uses(e):
                        k={'E4E3':'r1','E4E4':'r2','E4E5':'r4','E4E6':'r8','E4E7':'r16','E4E8':'r32','E4F4':'r1','E4F5':'r2'}.get(co)
                        if k: add(k,x+z*250*{'r1':.56,'r2':.56,'r4':.54,'r8':.5,'r16':.64,'r32':.72}[k],y,punkt=1 if n.get('dots') and n['dots']!='0' else 0)
                elif c in('accid','keyAccid'):
                    for co,x,y,z in uses(e):
                        k={'E260':'be','E261':'nat','E262':'kreuz'}.get(co)
                        if k: add(k,x+z*250*{'be':.45,'nat':.33,'kreuz':.5}[k],y)
                elif c=='clef':
                    for co,x,y,z in uses(e):
                        k={'E050':'G','E062':'F','E05C':'C','E052':'G8','E07A':'G','E07B':'C','E07C':'F'}.get(co)
                        if k: add(k,x+z*250*1.35,y)
                elif c=='meterSig':
                    for co,x,y,z in uses(e):
                        v=int(co,16)
                        if 0xE081<=v<=0xE089: add('z%d'%(v-0xE080),x+z*250*.85,y)
                        elif co=='E08A':add('zc',x+z*250*.85,y)
                        elif co=='E08B':add('zC',x+z*250*.85,y)
                elif c=='tupletNum':
                    for co,x,y,z in uses(e): add('tri',x+z*250*.4,y-q*.5)
                for w in e.findall(NS+'g'): rec(w,chord,cid)
            for w in e.findall(NS+'g'): rec(w,None,None)
        def bar(e,inS):
            xs=[]
            for p in e.iter(NS+'path'):
                v=list(map(float,re.findall(r'-?[\d.]+',p.get('d'))));xs.append((v[0]+ox,float(p.get('stroke-width',27))))
            dots=[float(u.get('cx'))+ox for u in e.iter(NS+'ellipse')]
            return xs,dots
        meas=[]
        for sy in root.iter(NS+'g'):
            if sy.get('class')=='system':
                for m in sy.findall(NS+'g'):
                    if m.get('class')!='measure':continue
                    a=len(S)
                    for e in m.findall(NS+'g'):
                        if e.get('class')=='staff':staff(e)
                    for e in m.findall(NS+'g'):
                        if e.get('class','').startswith('barLine'):
                            xs,dots=bar(e,None)
                            if not xs:continue
                            xm=sum({x for x,_ in xs})/len({x for x,_ in xs});nx=len({round(x) for x,_ in xs})
                            k='strich' if nx==1 else 'doppel'
                            if dots:
                                l=any(d<xm for d in dots);r=any(d>xm for d in dots);ks=['zu'] if l and not r else ['auf'] if r and not l else ['zu','auf']
                            else: ks=[k]
                            for st in S[a:]:
                                for k in ks: st['z'].append((I[k],xm,st['y'],{}))
                    meas.append((a,len(S)))
        # Takte derselben Zeile verbinden
        J={}
        for st in S: J.setdefault(round(st['y']),[]).append(st)
        Z=[]
        for y,l in J.items(): Z.append(dict(x0=min(t['x0'] for t in l),x1=max(t['x1'] for t in l),y=l[0]['y'],s=l[0]['s'],z=[q for t in l for q in t['z']]))
        if font:
            def rp(m):
                g=glyph(font,m[1]);return f'<path id="{m[1]}-{m[2]}" transform="scale(1,-1)" d="{g}" />' if g else m[0]
            s=re.sub(r'<path id="([0-9A-F]{4})-(\w+)" transform="scale\(1,-1\)" d="[^"]*" />',rp,s)
        P.append((s,vb[2],vb[3],sorted(Z,key=lambda t:t['y'])))
    return P
