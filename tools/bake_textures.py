"""Bakes the surface-detail, noise and crowd textures. Everything is procedural."""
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

def seed(s):
    global R; R=np.random.default_rng(s)
def crowd(w=512,h=256):
    seed(3); S=2; im=Image.new('RGB',(w*S,h*S),(104,103,102)); d=ImageDraw.Draw(im); rows=8; rh=h*S/rows; pal=[(186,40,36),(230,226,216),(36,64,128),(70,74,84),(224,176,44),(210,210,214),(70,120,70),(214,104,38),(120,126,136),(90,40,90),(240,240,240),(40,92,150)]
    for r in range(rows):
        y=(r+1)*rh; d.rectangle([0,y-rh*.16,w*S,y],fill=(92,94,100)); x=0
        while x<w*S:
            if R.random()<.9:
                c=pal[R.integers(len(pal))]; sk=[(224,184,150),(190,140,104),(120,84,60),(236,200,170)][R.integers(4)]; hh=R.uniform(-.08,.08)*rh; bw=rh*.30; f=R.uniform(.7,1.05); c=tuple(int(min(255,v*f)) for v in c)
                d.rounded_rectangle([x-bw*.8,y-rh*.66+hh,x+bw*.8,y-rh*.08],radius=bw*.4,fill=c); d.ellipse([x-bw*.42,y-rh*.94+hh,x+bw*.42,y-rh*.56+hh],fill=sk)
                hr=R.random(); d.pieslice([x-bw*.48,y-rh*.98+hh,x+bw*.48,y-rh*.56+hh],180,360,fill=pal[R.integers(len(pal))] if hr<.55 else (64,48,38))
            x+=rh*R.uniform(.52,.72)
    im.resize((w,h),Image.LANCZOS).save(f'{OUT}/crowd.webp',quality=84,method=6)
if __name__=='__main__':
    detail(); noisetex(); crowd()   # trees: see bake_trees.py
