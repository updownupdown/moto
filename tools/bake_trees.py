"""Grows the tree sprites: a branching skeleton, leaves around the twigs, light filtered down through the crown."""
import numpy as np, os, sys
from PIL import Image, ImageDraw
from scipy.ndimage import gaussian_filter
OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','assets'); W=512; SS=3; LIGHT=np.array([-.30,.86,.42]); LIGHT/=np.linalg.norm(LIGHT)
class Tree:
    def __init__(s,seed): s.r=np.random.default_rng(seed); s.seg=[]; s.leaf=[]; s.nor=[]; s.size=[]; s.tone=[]; s.dir=[]
    def limb(s,a,b,w0,w1): s.seg.append((np.array(a,float),np.array(b,float),w0,w1))
    def tuft(s,c,rad,n,size,tone=0,flat=1.,down=0.):   # leaves in a loose clump
        r=s.r; q=r.normal(size=(n,3)); q/=np.linalg.norm(q,axis=1)[:,None]; m=q*(r.uniform(0,1,(n,1))**.45)*rad*np.array([1,flat,1]); p=m+c; s.leaf.append(p); nn=q+r.normal(0,.55,(n,3)); nn[:,1]+=.25; s.nor.append(nn/np.linalg.norm(nn,axis=1)[:,None]); s.size.append(size*r.uniform(.55,1.35,n)); s.tone.append(np.full(n,tone)+r.normal(0,.09,n)); d=r.normal(size=(n,2)); d[:,1]-=down; s.dir.append(d/np.linalg.norm(d,axis=1)[:,None])
    def grow(s,p,d,L,w,depth,spread,tuftf,shrink=.74,up=.12,kids=(2,4)):
        r=s.r; q=p
        for k in range(3): d=d+r.normal(0,.10,3); d[1]+=up*.4; d/=np.linalg.norm(d); e=q+d*L/3; s.limb(q,e,w*(1-k*.1),w*(1-(k+1)*.1)); q=e
        if depth==0: tuftf(q,d); return
        for _ in range(r.integers(*kids)): t=r.normal(size=3); t-=d*t.dot(d); t/=np.linalg.norm(t)+1e-6; n=d+t*spread*r.uniform(.6,1.3); n[1]+=up; n/=np.linalg.norm(n); s.grow(q,n,L*shrink*r.uniform(.8,1.15),w*.62,depth-1,spread,tuftf,shrink,up,kids)
        if depth<=2: tuftf(q,d)
    def draw(s,dark,light,bark=(92,78,64),dens=4.2,wide=.55,ambient=.20,contrast=1.):
        P=np.vstack(s.leaf); N=np.vstack(s.nor); S=np.hstack(s.size); T=np.hstack(s.tone); D=np.vstack(s.dir); r=s.r
        # fit everything into the cell: x centred, ground at the bottom
        X=np.vstack([P]+[np.array([a,b]) for a,b,_,_ in s.seg]); lo,hi=X.min(0),X.max(0); g0=0.; H=hi[1]-g0; half=max(-lo[0],hi[0]); k=min((W-10)/H,(W/2-5)/half); pix=lambda p:np.c_[(W/2+p[:,0]*k)*SS,(W-3-(p[:,1]-g0)*k)*SS]
        # light: density grid, summed along the light direction
        c=X.mean(0); e1=np.cross(LIGHT,[0,0,1.]); e1/=np.linalg.norm(e1); e2=np.cross(LIGHT,e1); G=44; u=(P-c)@e1; v=(P-c)@e2; w=(P-c)@LIGHT; R=max(np.abs(u).max(),np.abs(v).max(),np.abs(w).max())*1.02; ix=lambda a:np.clip(((a/R+1)/2*G).astype(int),0,G-1); vol=np.zeros((G,G,G)); np.add.at(vol,(ix(u),ix(v),ix(w)),1.); vol=gaussian_filter(vol,.8); cum=np.cumsum(vol[:,:,::-1],2)[:,:,::-1]-vol*.5; sh=np.exp(-cum[ix(u),ix(v),ix(w)]/ (len(P)/G**2)*dens*.16)
        zz=(P[:,2]-P[:,2].min())/np.ptp(P[:,2]); lit=ambient+sh*(.30+.70*np.clip(N@LIGHT*.6+.4,0,1))*.95; lit=np.clip((lit-.42)*contrast*1.25+.42,0,1.15)*(.72+.28*zz)+T
        im=Image.new('RGBA',(W*SS,W*SS),(0,0,0,0)); dr=ImageDraw.Draw(im)
        def limbs(front):
            for a,b,w0,w1 in s.seg:
                z=(a[2]+b[2])/2
                if (z>0)!=front: continue
                A,B=pix(np.array([a,b])); n=np.array([B[1]-A[1],A[0]-B[0]]); n=n/(np.linalg.norm(n)+1e-6); m=5
                for q in range(m): f0,f1=q/m*2-1,(q+1)/m*2-1; sd=(1-q/(m-1)) if n[0]<0 else q/(m-1); l=.42+.62*(1-sd); hw0,hw1=w0*k*SS/2,w1*k*SS/2; dr.polygon([tuple(A+n*f0*hw0),tuple(A+n*f1*hw0),tuple(B+n*f1*hw1),tuple(B+n*f0*hw1)],fill=(int(bark[0]*l),int(bark[1]*l),int(bark[2]*l),255))
        limbs(False); order=np.argsort(P[:,2]); XY=pix(P); done=False; dk=np.array(dark,float); lt=np.array(light,float); hot=lt*np.array([1.12,1.08,.85])
        for i in order:
            if not done and P[i,2]>0: limbs(True); done=True
            l=lit[i]; cc=dk+(lt-dk)*min(l,1.) if l<1 else lt+(hot-lt)*(l-1)*6; cc=np.clip(cc,0,255); a=S[i]*k*SS; d=D[i]*a; n=np.array([-d[1],d[0]])*wide; p=XY[i]; dr.polygon([tuple(p-d),tuple(p-n*.8-d*.1),tuple(p+d),tuple(p+n*.8+d*.1)],fill=(int(cc[0]),int(cc[1]),int(cc[2]),255))
        s.k=k; return im.resize((W,W),Image.LANCZOS)
def broad(seed,dark,light,h=1.,wide=1.,n=120,leaf=.0072,low=.24,**k):
    t=Tree(seed); r=t.r; H=.62*h; t.limb([0,-.02,0],[.01*r.normal(),H*.34,0],.046,.036); base=np.array([0,H*.32,0]); f=lambda q,d:t.tuft(q*np.array([wide,1,wide]),.058,n,leaf,r.normal(0,.06),.8)
    for i in range(6): a=i*1.047+r.uniform(-.3,.3); d=np.array([np.cos(a)*.8,.75+r.uniform(-.25,.35),np.sin(a)*.8]); t.grow(base+np.array([0,r.uniform(-.06,.10),0]),d/np.linalg.norm(d),.165*h,.026,3,.72,f,.76,.07)
    t.grow(base,np.array([0,1.,0]),.19*h,.032,3,.60,f,.76,.10); return t.draw(dark,light,**k)
def crown(seed,dark,light,w=.40,h0=.13,lobes=46,leaf=.0050,n=1500,squat=1.,gap=.0,bark=(88,76,62),**k):   # a grown tree in the open: billows of leaves nearly down to the grass, a little wood showing between them
    t=Tree(seed); r=t.r; mid=np.array([0,h0+(1-h0)*.50,0]); half=(1-h0)*.5; lob=r.normal(0,.13,5); C=[]
    t.limb([0,-.02,0],[.01,h0+.10,0],.050,.040); t.limb([.01,h0+.10,0],[r.normal(0,.03),mid[1]+.12,0],.040,.018)
    for i in range(lobes):
        y=1-2*(i+.5)/lobes; a=i*2.39996+r.uniform(-.4,.4); q=np.sqrt(1-y*y); bulge=1+sum(lob[j]*np.sin((j+1)*a+j*1.7+y*2) for j in range(5))*.55; rad=r.uniform(.70,.98)*bulge
        if y<-.62: rad*=.80
        c=mid+np.array([np.cos(a)*q*w*rad,(y*.86-.10*q*(y<0))*half*squat*min(1.08,rad),np.sin(a)*q*w*rad]); s=.105*r.uniform(.72,1.28)*(w/.40); C.append((c,s))
        if i%3==0: t.limb([0,h0+.10+max(0,c[1]-h0)*.35,0],c*.86+mid*.14,.016,.005)
    for c,s in C:
        tone=r.normal(0,.05)
        if r.random()<gap: continue
        for _ in range(5): t.tuft(c+r.normal(0,1,3)*s*np.array([.62,.44,.62]),s*r.uniform(.42,.66),n//10,leaf,tone,.74,.25)
        t.tuft(c,s,n//2,leaf,tone,.78,.25)
    for _ in range(26): t.tuft(mid+r.normal(0,1,3)*np.array([w*.36,half*.36,w*.30])-[0,half*.08,.04],.12,n//2,leaf,-.05,.8,.25)   # the heart of the crown, mostly in shade
    return t.draw(dark,light,bark,**k)
def column(seed,dark,light,w=.12,n=105,leaf=.010,rows=60,**k):
    t=Tree(seed); r=t.r; t.limb([0,-.02,0],[0,.8,0],.030,.006)
    for i in range(rows*5): y=.06+.92*r.uniform()**.92; a=r.uniform(0,6.283); rad=w*np.sin(min(1,(1.02-y)*1.9+.10)*1.571)*r.uniform(.35,1.05)*(.55+.45*min(1,y*6)); t.tuft(np.array([np.cos(a)*rad,y,np.sin(a)*rad]),.034,n//5,leaf,r.normal(0,.05),1.7,-1.2)
    return t.draw(dark,light,**k)
def pine(seed,dark,light,n=150,**k):   # umbrella pine: bare trunk, flat plates of needles
    t=Tree(seed); r=t.r; lean=r.normal(0,.05); top=np.array([lean,.60,0]); t.limb([0,-.02,0],[lean*.5,.32,0],.040,.032); t.limb([lean*.5,.32,0],top,.032,.026)
    for i in range(15): a=i*2.4+r.uniform(-.3,.3); R=r.uniform(.10,.42)*(1 if i>3 else .5); e=top+np.array([np.cos(a)*R,.20-.22*(R/.42)**2+r.uniform(-.02,.03),np.sin(a)*R]); m=top+(e-top)*.5+np.array([0,-.03,0]); t.limb(top-[0,r.uniform(0,.1),0],m,.015,.010); t.limb(m,e,.010,.005); [t.tuft(e+r.normal(0,1,3)*np.array([.055,.012,.055]),.062,n,.0062,r.normal(0,.05),.42) for _ in range(7)]
    return t.draw(dark,light,(120,86,64),**k)
def conifer(seed,dark,light,w=.24,**k):
    t=Tree(seed); r=t.r; t.limb([0,-.02,0],[0,.98,0],.030,.003); y=.07
    while y<.985:
        R=w*((1-y)**.82)*r.uniform(.78,1.12)+.008; m=int(5+R*34)
        for i in range(m):
            a=r.uniform(0,6.283); L=R*r.uniform(.7,1.08); d=np.array([np.cos(a),0,np.sin(a)]); q=max(3,int(L*95))
            u=np.linspace(.12,1,q)[:,None]; c=np.array([0,y,0])+d*u*L+np.array([0,1,0])*(-.30*L*u**1.5+.10*L*u**4); nn=7; p=np.repeat(c,nn,0)+r.normal(0,1,(q*nn,3))*np.array([.006,.0045,.006])*(1.1+.7*(1-np.repeat(u,nn,0))); t.leaf.append(p); nv=np.repeat(d[None]*.35+np.array([[0,.9,0]]),len(p),0)+r.normal(0,.45,(len(p),3)); t.nor.append(nv/np.linalg.norm(nv,axis=1)[:,None]); t.size.append(.0095*r.uniform(.6,1.3,len(p))); t.tone.append(np.full(len(p),r.normal(0,.07))+r.normal(0,.07,len(p))+.10*np.repeat(u[:,0],nn)); dd=np.c_[np.full(len(p),d[0]*.8),np.full(len(p),.55)]+r.normal(0,.35,(len(p),2)); t.dir.append(dd/np.linalg.norm(dd,axis=1)[:,None])
        y+=.021+.012*(1-y)
    return t.draw(dark,light,(78,62,50),wide=.30,**k)
def palm(seed,dark,light,**k):
    t=Tree(seed); r=t.r; lean=r.uniform(-.09,.09); pts=[np.array([lean*u*u,u*.70,0]) for u in np.linspace(-.02,1,16)]
    for i in range(15): t.limb(pts[i],pts[i+1],.034-.010*i/15+(.003 if i%2 else 0),.033-.010*(i+1)/15)
    top=pts[-1]
    for i in range(22):
        a=i*2.39996; el=1.30-1.95*(i/22)**1.0+r.uniform(-.1,.1); d=np.array([np.cos(a)*np.cos(el),np.sin(el),np.sin(a)*np.cos(el)]); L=r.uniform(.30,.37); q=top.copy(); side=np.cross(d,[0,1.,0]); side/=np.linalg.norm(side)+1e-6; m=30; prev=q.copy()
        for j in range(m):
            u=(j+1)/m; d=d+np.array([0,-.040-.03*u,0]); d/=np.linalg.norm(d); q=q+d*L/m; ln=.085*np.sin(min(1,u*1.05+.10)*3.0)+.006
            if j%4==3: t.limb(prev,q,.0045*(1-u*.6),.0045*(1-u*.6)); prev=q.copy()
            for sg in (-1,1):
                n=4; w=np.linspace(.15,1,n)[:,None]; b=side*sg*.80+d*.62+np.array([0,-.30,0]); p=q+b*ln*w+np.array([0,-.5,0])*ln*w**2*.5; t.leaf.append(p); nv=np.tile(np.array([[side[0]*sg*.8-.2,.75,.35+side[2]*sg*.4]]),(n,1))+r.normal(0,.2,(n,3)); t.nor.append(nv/np.linalg.norm(nv,axis=1)[:,None]); t.size.append(np.full(n,ln*.20+.002)); t.tone.append(np.full(n,r.normal(0,.05)-(.22 if i>17 else 0))); dd=np.array([b[0],-(b[1]-.35*w[-1,0])]); t.dir.append(np.tile(dd/(np.linalg.norm(dd)+1e-6),(n,1)))
    return t.draw(dark,light,(150,128,102),dens=3.0,wide=.13,ambient=.12,**k)
def bush(seed,dark,light,n=170,**k):
    t=Tree(seed); r=t.r
    for i in range(190): x=r.uniform(-.47,.47); z=r.uniform(-.2,.2); h=(.30-.5*abs(x)**1.6)*r.uniform(.25,1.)*(1-abs(z)*1.2); t.tuft(np.array([x,max(.02,h),z]),.050,n,.0072,r.normal(0,.06),.8)
    return t.draw(dark,light,**k)
PAL=[(150,48,44),(206,203,196),(46,60,96),(36,37,41),(188,156,78),(178,180,184),(78,98,74),(176,104,62),(112,117,125),(82,62,84),(214,214,212),(66,92,126),(124,66,64),(98,88,76),(52,56,64),(70,74,80),(140,132,118)]
SKIN=[(222,182,150),(188,140,106),(122,86,62),(234,198,170)]
def people(seed,flags=(),n=34,shade=0):
    r=np.random.default_rng(seed); S=4; im=Image.new('RGBA',(W*S,W*S),(0,0,0,0)); d=ImageDraw.Draw(im); m=W/10*S; g=W*S-4*S; P=sorted([(r.integers(0,3),r.uniform(.5,9.5)) for _ in range(n)],key=lambda q:-q[0])
    def f(c,k): return tuple(int(min(255,v*k)) for v in c)
    def part(box,col,draw,rnd):   # one rounded piece of a person, lit from the upper left, with a soft dark rim where it turns away
        x0,y0,x1,y1=[int(v) for v in (box[0]-6,box[1]-6,box[2]+6,box[3]+6)]; M=Image.new('L',(x1-x0,y1-y0),0); draw(ImageDraw.Draw(M),x0,y0); a=np.asarray(M).astype(np.float32)/255; b=gaussian_filter(a,rnd); gy,gx=np.gradient(b); l=1+np.clip((gx*.8+gy*.75)*rnd*1.5,-.46,.34)-.12*(1-b); L=np.zeros((*a.shape,4),np.uint8); L[...,:3]=np.clip(np.array(col)[None,None]*l[...,None]+r.normal(0,2.5,a.shape)[...,None],0,255); L[...,3]=a*255; im.alpha_composite(Image.fromarray(L,'RGBA'),(max(0,x0),max(0,y0)),(max(0,-x0),max(0,-y0)))
    def rr(x0,y0,x1,y1,rad,c,rnd): part((x0,y0,x1,y1),c,lambda D,ox,oy:D.rounded_rectangle([x0-ox,y0-oy,x1-ox,y1-oy],radius=int(rad),fill=255),rnd)
    def el(x0,y0,x1,y1,c,rnd): part((x0,y0,x1,y1),c,lambda D,ox,oy:D.ellipse([x0-ox,y0-oy,x1-ox,y1-oy],fill=255),rnd)
    def ln(p,q,w,c): part((min(p[0],q[0])-w,min(p[1],q[1])-w,max(p[0],q[0])+w,max(p[1],q[1])+w),c,lambda D,ox,oy:(D.line([(p[0]-ox,p[1]-oy),(q[0]-ox,q[1]-oy)],fill=255,width=int(w)),D.ellipse([p[0]-ox-w/2,p[1]-oy-w/2,p[0]-ox+w/2,p[1]-oy+w/2],fill=255)),w*.4)
    for row in (2,1,0):
        if row==1:
            for k,(c1,c2,c3) in enumerate(flags): x=(1.6+k*3.1+r.uniform(-.5,.5))*m; y=g-r.uniform(3.4,4.6)*m; d.line([(x,g),(x+.08*m,y)],fill=(190,190,192,255),width=int(.05*m)); w=1.5*m; h=.95*m; pts=lambda a,b:[(x+.08*m+w*u,y+h*(a+(b-a)*v)+np.sin(u*5+k)*.10*m) for v,us in ((0,np.linspace(0,1,9)),(1,np.linspace(1,0,9))) for u in us]; d.polygon(pts(0,.34),fill=(*c1,255)); d.polygon(pts(.33,.67),fill=(*c2,255)); d.polygon(pts(.66,1),fill=(*c3,255))
        for q,x in P:
            if q!=row: continue
            k=(.70+.15*(2-row))*r.uniform(.9,1.08); h=r.uniform(1.58,1.86)*(.97 if row else 1); X=x*m; y=g-row*.16*m; H=h*m; c=f(PAL[r.integers(len(PAL))],k); c2=f([(44,52,74),(38,38,42),(150,138,112),(88,92,100)][r.integers(4)],k); sk=f(SKIN[r.integers(4)],k); w=.172*m*r.uniform(.88,1.22)
            tilt=r.uniform(-.12,.12)*w; w*=r.uniform(.88,1.02)
            for sg in (-1,1): rr(X+sg*w*(.42+r.uniform(0,.1))-w*.36,y-H*.50,X+sg*w*.46+w*.36,y-H*.03,w*.3,c2,w*.22); rr(X+sg*w*.5-w*.40,y-H*.045,X+sg*w*.5+w*.42,y,w*.14,f((60,58,60),k),w*.1)
            up=r.random(); jacket=r.random()<.35
            def arm(sg):
                if up<.24: e=(X+sg*w*1.6,y-H*1.06); q=(X+sg*w*1.45,y-H*.86)
                elif up<.4: e=(X+sg*w*.35,y-H*.88); q=(X+sg*w*1.35,y-H*.66)   # a phone or binoculars
                elif up<.55: e=(X-sg*w*.2,y-H*.60); q=(X+sg*w*1.2,y-H*.60)   # arms folded
                else: e=(X+sg*w*1.12,y-H*.46); q=(X+sg*w*1.2,y-H*.62)
                ln((X+sg*w*.80,y-H*.775),q,w*.46,f(c,.92)); ln(q,e,w*.40,f(c,.88)); el(e[0]-w*.22,e[1]-w*.24,e[0]+w*.22,e[1]+w*.22,sk,w*.12)
            rr(X-w*.94,y-H*.825,X+w*.94,y-H*.42,w*.5,c,w*.42); rr(X-w*.80,y-H*.62,X+w*.80,y-H*.42,w*.2,f(c,.93),w*.3)
            if jacket: rr(X-w*.22,y-H*.81,X+w*.20,y-H*.44,w*.12,f(PAL[r.integers(len(PAL))],k),w*.2)
            rr(X-w*.24,y-H*.88,X+w*.24,y-H*.79,w*.2,f(sk,.78),w*.15); hx=X+tilt; el(hx-w*.38,y-H*.995,hx+w*.38,y-H*.862,sk,w*.26)
            hr=r.random(); hc=f(PAL[r.integers(len(PAL))],k) if hr<.5 else f([(40,30,24),(92,66,40),(150,120,80),(28,24,24)][r.integers(4)],k)
            part((hx-w*.46,y-H*1.015,hx+w*.46,y-H*.86),hc,lambda D,ox,oy:D.pieslice([hx-w*.43-ox,y-H*1.012-oy,hx+w*.43-ox,y-H*.880-oy],176,364,fill=255),w*.2)
            if hr<.5: rr(hx-w*.30,y-H*.950,hx+w*.54,y-H*.936,w*.05,f(hc,.7),w*.05)
            if r.random()<.4: rr(hx-w*.30,y-H*.932,hx+w*.32,y-H*.914,w*.05,(26,26,30),w*.05)
            arm(-1); arm(1)
        if row==1 and shade:
            for _ in range(shade): x=r.uniform(1.5,8.5)*m; c=PAL[r.integers(len(PAL))]; y=g-2.25*m; d.line([(x,g),(x,y)],fill=(200,200,200,255),width=int(.05*m)); a=1.05*m; [d.polygon([(x-a+q*a/3,y+.34*m),(x-a+(q+1)*a/3,y+.34*m),(x,y-.25*m)],fill=(*(f(c,.95-.06*q) if q%2 else (236,234,226)),255)) for q in range(6)]
    return im.resize((W,W),Image.LANCZOS)
def bleed(c):
    a=np.asarray(c).astype(float); al=a[...,3]/255; rgb=a[...,:3].copy(); out=np.zeros_like(rgb); done=np.zeros(al.shape,bool)
    for s in (2,8,30,110):
        w=gaussian_filter(al,s); col=np.dstack([gaussian_filter(rgb[...,k]*al,s) for k in range(3)])/np.maximum(w,1e-6)[...,None]; m=(~done)&(w>2e-3); out[m]=col[m]; done|=m
    f=al[...,None]; a[...,:3]=np.where(f>.95,rgb,out); return Image.fromarray(a.clip(0,255).astype(np.uint8),'RGBA')
CELLS=[lambda:crown(1,(13,21,9),(116,130,70),.38,.07,64,.0043,1700,contrast=1.3),lambda:crown(27,(17,24,10),(128,132,80),.42,.12,70,.0044,1600,.94,contrast=1.3),lambda:column(3,(24,38,16),(128,146,76),.15,n=280,leaf=.0074),lambda:column(4,(12,22,13),(78,96,54),.085,n=260,leaf=.0056),
  lambda:pine(5,(15,26,14),(106,122,62)),lambda:conifer(6,(9,20,14),(74,98,60)),lambda:conifer(16,(10,22,14),(82,104,62),.20),lambda:palm(8,(22,34,14),(124,142,70)),
  lambda:palm(9,(22,34,14),(116,138,66)),lambda:bush(10,(38,40,22),(146,142,88)),lambda:bush(11,(24,34,15),(112,130,66)),lambda:crown(44,(24,26,12),(138,128,82),.42,.15,58,.0044,1500,.92,.06,contrast=1.3),
  lambda:people(1,n=54),lambda:people(2,flags=(((206,40,40),(240,240,236),(40,120,70)),((40,60,150),(240,240,236),(206,40,40))),n=46),lambda:people(3,n=40,shade=2),lambda:people(4,flags=(((236,200,40),(236,200,40),(206,40,40)),),n=58)]
if __name__=='__main__':
    only=[int(x) for x in sys.argv[1].split(',')] if len(sys.argv)>1 else range(16); os.makedirs('/tmp/trees',exist_ok=True)
    for i in only: bleed(CELLS[i]()).save(f'/tmp/trees/{i}.png')
    if all(os.path.exists(f'/tmp/trees/{i}.png') for i in range(16)):
        A=Image.new('RGBA',(W*4,W*4)); [A.paste(Image.open(f'/tmp/trees/{i}.png'),((i%4)*W,(i//4)*W)) for i in range(16)]; A.save(f'{OUT}/trees.webp',quality=80,method=6,exact=True); print(os.path.getsize(f'{OUT}/trees.webp'))
