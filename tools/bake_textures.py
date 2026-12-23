"""Bakes the surface-detail, noise, tree and crowd textures. Everything is procedural."""
import numpy as np, os
from PIL import Image, ImageDraw
from scipy.ndimage import gaussian_filter
OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','assets'); R=np.random.default_rng(7)
def std(a,m=.5,s=.16): return np.clip((a-a.mean())/a.std()*s+m,0,1)
def noise(n,sig): return gaussian_filter(R.normal(size=(n,n)),sig,mode='wrap')
def fbm(n,base,oct=5,g=.5):
    o=np.zeros((n,n))
    for i in range(oct): a=noise(n,base/2**i); o+=a/a.std()*g**i
    return o
def u8(a): return (np.clip(a,0,1)*255+.5).astype(np.uint8)

def detail(n=512):
    # asphalt: aggregate with bitumen between
    a=noise(n,.8); a/=a.std(); b=noise(n,1.8); b/=b.std(); st=(R.random((n,n))>.985).astype(float); st=gaussian_filter(st,.8,mode='wrap'); st/=st.std()
    asph=std(a+.7*b+.8*st,.5,.15)
    # grass: many short blades
    S=2; im=Image.new('L',(n*S,n*S),70); d=ImageDraw.Draw(im)
    for i in range(26000):
        x,y=R.random(2)*n*S; an=R.normal(-1.57,.6); l=R.uniform(6,22)*S/1.3; c=int(np.clip(R.normal(70+110*i/26000,34),10,255))
        for ox in (-n*S,0,n*S):
            for oy in (-n*S,0,n*S):
                if -40<x+ox<n*S+40 and -40<y+oy<n*S+40: d.line([(x+ox,y+oy),(x+ox+np.cos(an)*l,y+oy+np.sin(an)*l)],fill=c,width=S)
    gr=np.asarray(im.resize((n,n),Image.LANCZOS)).astype(float); gr=std(gr,.5,.2)
    # gravel: overlapping pebbles
    m=2600; p=R.random((m,2))*n; rad=R.uniform(3,7,m); g=np.zeros((n,n)); z=np.full((n,n),-9.)
    yy,xx=np.mgrid[-9:10,-9:10]
    for i in range(m):
        cx,cy=int(p[i,0]),int(p[i,1]); an=R.uniform(0,3.14); e=R.uniform(.65,1); u=(xx*np.cos(an)+yy*np.sin(an))/rad[i]; v=(-xx*np.sin(an)+yy*np.cos(an))/rad[i]/e; q=1-u*u-v*v
        h=np.sqrt(np.maximum(q,0))*rad[i]; ix=(cx+xx)%n; iy=(cy+yy)%n; mm=(q>0)&(h>z[iy,ix]); shade=.5+.32*(-u*.6-v*.6)+R.normal(0,.13)
        z[iy[mm],ix[mm]]=h[mm]; g[iy[mm],ix[mm]]=np.clip(shade,.08,1)[mm]
    g[z<0]=.15
    Image.fromarray(np.dstack([u8(asph),u8(gr),u8(std(gaussian_filter(g,.5,mode='wrap'),.5,.2))])).save(f'{OUT}/detail.webp',quality=88,method=6)

def noisetex(n=512):
    a=std(fbm(n,40,6,.55),.5,.17); b=std(fbm(n,14,5,.6),.5,.17)
    st=gaussian_filter(R.normal(size=(n,n)),(60,1.1),mode='wrap'); st2=gaussian_filter(R.normal(size=(n,n)),(90,5),mode='wrap'); s=std(st/st.std()+st2/st2.std(),.5,.18)   # streaks run along the image rows
    Image.fromarray(np.dstack([u8(a),u8(b),u8(s)])).save(f'{OUT}/noise.webp',quality=92,method=6)

# ---- tree sprites: painted leaf by leaf, lit from the upper left, transparent background
W=256; SS=4
def canvas(w=W,h=W): return Image.new('RGBA',(w*SS,h*SS),(0,0,0,0))
def leafcloud(d,lobes,n,size,dark,light,up=.6):
    pts=[]
    for _ in range(n):
        cx,cy,rx,ry=lobes[R.integers(len(lobes))]; a=R.uniform(0,6.283); r=R.uniform(0,1)**.42; z=np.sqrt(max(0,1-r*r))*R.choice([-1,1],p=[.35,.65])
        x=cx+np.cos(a)*r*rx; y=cy+np.sin(a)*r*ry; nx,ny=np.cos(a)*r,np.sin(a)*r
        lit=np.clip(.42-ny*up*.55-nx*.28+z*.22,0,1); pts.append((z+R.normal(0,.12),x,y,lit))
    pts.sort()
    for z,x,y,l in pts:
        l=np.clip(l+R.normal(0,.10),0,1); c=[int(dark[i]+(light[i]-dark[i])*l) for i in range(3)]; s=size*SS*R.uniform(.6,1.35); an=R.uniform(0,3.14); u=np.array([np.cos(an),np.sin(an)])*s; v=np.array([-u[1],u[0]])*.55
        p=np.array([x*SS,y*SS]); d.polygon([tuple(p-u),tuple(p-v),tuple(p+u),tuple(p+v)],fill=(*c,255))
def trunk(d,x0,y0,x1,y1,w0,w1,c=(74,58,44)):
    n=60; h=(abs(y1-y0)/n+1)*SS
    for i in range(n):
        t=i/(n-1); x=x0+(x1-x0)*t; y=y0+(y1-y0)*t; w=(w0+(w1-w0)*t)*SS/2
        for k in range(int(-w),int(w)+1):
            f=.65+.5*(1-(k/max(w,.1)+1)/2); d.rectangle([x*SS+k,y*SS-h,x*SS+k,y*SS+h],fill=(int(c[0]*f),int(c[1]*f),int(c[2]*f),255))
def seed(s):
    global R; R=np.random.default_rng(s)
def oak(s,dark=(26,44,16),light=(118,142,62)):
    seed(s); im=canvas(); d=ImageDraw.Draw(im); trunk(d,128,250,126,150,15,8)
    for a in (-1,1,.4): trunk(d,127,190,127+a*48,110,7,3)
    lobes=[(128+R.normal(0,6),92,62,56)]+[(128+np.cos(a)*R.uniform(48,66),108+np.sin(a)*R.uniform(34,46),R.uniform(28,42),R.uniform(24,36)) for a in np.linspace(0,6.28,9)[:-1]+R.normal(0,.2,8)]
    leafcloud(d,lobes,6400,3.1,dark,light); return im
def poplar(s):
    seed(s); im=canvas(); d=ImageDraw.Draw(im); trunk(d,128,250,128,170,9,5); leafcloud(d,[(128+R.normal(0,5),y,14+26*np.sin(np.clip(y/235,0,1)*2.6),30) for y in np.linspace(38,205,11)],5200,2.7,(30,50,20),(124,150,70)); return im
def cypress(s):
    seed(s); im=canvas(); d=ImageDraw.Draw(im); trunk(d,128,250,128,228,7,5); leafcloud(d,[(128+R.normal(0,2),y,5+21*np.sin(np.clip((y+6)/262,0,1)*2.75),16) for y in np.linspace(20,226,15)],6000,1.9,(14,28,16),(70,92,48),up=.25); return im
def umbrella(s):
    seed(s); im=canvas(); d=ImageDraw.Draw(im); trunk(d,130,250,122,120,10,7,(96,70,52))
    for a in (-60,-30,28,62): trunk(d,123,135,125+a,84,5,2,(90,66,50))
    leafcloud(d,[(126+x,74+abs(x)*.12+R.normal(0,4),32,17) for x in np.linspace(-82,82,9)]+[(126+x,56+R.normal(0,3),30,15) for x in np.linspace(-46,46,5)],6400,2.0,(18,36,18),(98,120,56),up=.9); return im
def spruce(s):
    seed(s); im=canvas(); d=ImageDraw.Draw(im); trunk(d,128,250,128,40,8,2)
    for y in np.linspace(232,14,46):
        w=6+68*((y-8)/232)**.95*R.uniform(.84,1.08)
        for k in range(26):
            u=R.uniform(-1,1); x=128+u*w; dr=abs(u)*w*.33; l=np.clip(.36-u*.25+R.normal(0,.15),0,1); dk=(12,28,20); lt=(66,98,58); c=tuple(int(dk[j]+(lt[j]-dk[j])*l) for j in range(3))
            for m in range(5): xx=x+R.normal(0,3); yy=y+dr+R.normal(0,2.5); sg=np.sign(u); d.line([(xx*SS,yy*SS),((xx+sg*R.uniform(3,8))*SS,(yy+R.uniform(2,6))*SS)],fill=(*c,255),width=int(1.6*SS))
    return im
def palm(s):
    seed(s); im=canvas(); d=ImageDraw.Draw(im); lean=R.uniform(-14,14); trunk(d,128,250,128+lean,86,9,6,(120,98,74)); cx,cy=128+lean,84
    fr=[(R.uniform(-3.5,.45),R.uniform(58,86)) for i in range(24)]; fr.sort(key=lambda f:-abs(f[0]+1.57))
    for a,L in fr:
        px,py=cx,cy; vx,vy=np.cos(a),np.sin(a); lit=np.clip(.35-vy*.3-vx*.15+R.normal(0,.08),0,1)
        for t in range(34):
            f=t/33; px+=vx*L/34; py+=vy*L/34; vy+=.052+.02*f; n=np.hypot(vx,vy); vx/=n;vy/=n; w=15*np.sin(min(1,f*1.12+.12)*3.05)
            for sg in (-1,1):
                ex=px+(-vy*sg*w*.55+vx*w*.75); ey=py+(vx*sg*w*.55+vy*w*.75)+w*.35; l=np.clip(lit+(.15 if sg<0 else -.1)+R.normal(0,.07),0,1); c=(int(24+80*l),int(46+94*l),int(18+40*l),255); d.line([(px*SS,py*SS),(ex*SS,ey*SS)],fill=c,width=int(1.3*SS))
    return im
def scrub(s,dark=(44,50,26),light=(136,136,78)):
    seed(s); im=canvas(); d=ImageDraw.Draw(im); leafcloud(d,[(128+x,206+abs(x)*.2+R.normal(0,6),34,R.uniform(26,42)) for x in np.linspace(-84,84,7)],5200,2.6,dark,light); return im
def bleed(c):
    a=np.asarray(c).astype(float); al=a[...,3]/255; rgb=a[...,:3].copy(); out=np.zeros_like(rgb); done=np.zeros(al.shape,bool)
    for s in (1.5,5,16,60):   # spread colour outwards so mip levels keep no dark fringe
        w=gaussian_filter(al,s); col=np.dstack([gaussian_filter(rgb[...,k]*al,s) for k in range(3)])/np.maximum(w,1e-6)[...,None]; m=(~done)&(w>2e-3); out[m]=col[m]; done|=m
    f=al[...,None]; a[...,:3]=np.where(f>.95,rgb,out); return Image.fromarray(a.clip(0,255).astype(np.uint8),'RGBA')
def trees():
    cells=[oak(1),oak(2,(30,46,18),(132,146,70)),poplar(3),cypress(4),umbrella(5),spruce(6),spruce(16),palm(8),palm(9),scrub(10),scrub(11,(34,48,22),(104,126,60)),oak(12,(40,44,20),(140,132,66))]
    A=Image.new('RGBA',(W*4,W*3))
    for i,c in enumerate(cells): A.paste(bleed(c.resize((W,W),Image.LANCZOS)),((i%4)*W,(i//4)*W))
    A.save(f'{OUT}/trees.webp',quality=86,method=6,exact=True)
def crowd(w=512,h=256):
    seed(3); S=2; im=Image.new('RGB',(w*S,h*S),(58,60,66)); d=ImageDraw.Draw(im); rows=8; rh=h*S/rows; pal=[(186,40,36),(230,226,216),(36,64,128),(30,30,34),(224,176,44),(210,210,214),(70,120,70),(214,104,38),(120,126,136),(90,40,90),(240,240,240),(40,92,150)]
    for r in range(rows):
        y=(r+1)*rh; d.rectangle([0,y-rh*.16,w*S,y],fill=(92,94,100)); x=0
        while x<w*S:
            if R.random()<.9:
                c=pal[R.integers(len(pal))]; sk=[(224,184,150),(190,140,104),(120,84,60),(236,200,170)][R.integers(4)]; hh=R.uniform(-.08,.08)*rh; bw=rh*.30; f=R.uniform(.7,1.05); c=tuple(int(min(255,v*f)) for v in c)
                d.rounded_rectangle([x-bw*.8,y-rh*.62+hh,x+bw*.8,y-rh*.08],radius=bw*.4,fill=c); d.ellipse([x-bw*.42,y-rh*.94+hh,x+bw*.42,y-rh*.56+hh],fill=sk)
                hr=R.random(); d.pieslice([x-bw*.48,y-rh*.98+hh,x+bw*.48,y-rh*.56+hh],180,360,fill=pal[R.integers(len(pal))] if hr<.45 else (40,30,24))
            x+=rh*R.uniform(.52,.72)
    im.resize((w,h),Image.LANCZOS).save(f'{OUT}/crowd.webp',quality=84,method=6)
if __name__=='__main__':
    detail(); noisetex(); trees(); crowd()
