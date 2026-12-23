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
def crowd(w=1024,h=400,rows=8):
    """Eight rows of seated and standing fans. Each is built from shaded shapes, so that no two look stamped."""
    seed(3); S=3; W,H=w*S,h*S; rh=H/rows; img=np.zeros((H,W,3)); img[:]=(74,74,78)
    pal=[(150,34,32),(206,202,192),(34,52,98),(58,60,68),(196,150,44),(178,180,186),(52,92,58),(186,88,36),(98,104,114),(76,38,76),(224,222,216),(38,80,126),(44,44,48),(120,96,70),(88,120,150)]
    skins=[(216,172,140),(182,130,98),(112,78,56),(228,190,162),(150,104,76)]; hairs=[(52,38,30),(32,26,24),(120,84,48),(170,140,92),(130,128,126)]
    yy,xx=np.mgrid[0:H,0:W].astype(np.float32)
    def blob(cx,cy,rx,ry,c,p=2.,lit=.32):   # a rounded shape lit from the upper left
        x0,x1,y0,y1=int(cx-rx-2),int(cx+rx+3),int(cy-ry-2),int(cy+ry+3); ys=slice(max(0,y0),min(H,y1)); xs=np.arange(x0,x1)%W
        Y=yy[ys,:1]; X=np.arange(x0,x1)[None]; u=(X-cx)/rx; v=(Y-cy)/ry; q=np.abs(u)**p+np.abs(v)**p; a=np.clip((1-q)*min(rx,ry)*.7,0,1)[...,None]
        k=1-lit*(.55*u+.65*v)-.22*np.clip(q,0,1)**3; col=np.array(c)[None,None]*np.clip(k,.35,1.45)[...,None]; b=img[ys][:,xs]; img[ys.start:ys.stop,xs]=b*(1-a)+col*a
    for r in range(rows):
        y=(r+1)*rh; img[int(y-rh*.17):int(y)]=(66,68,74); img[int(y-rh*.19):int(y-rh*.16)]=(96,98,104); x=0.
        while x<W-rh*.3:
            if R.random()<.93:
                f=R.uniform(.72,1.08); c=np.array(pal[R.integers(len(pal))])*f; sk=np.array(skins[R.integers(len(skins))])*R.uniform(.9,1.06); up=R.uniform(-.05,.08)+(.07 if R.random()<.3 else 0); b=rh*R.uniform(.155,.185); t=y-rh*(.60+up); lean=R.uniform(-.05,.05)*rh
                img[int(y-rh*.55):int(y-rh*.05),int(x+b*.9):int(min(W,x+b*1.5))]*=.72   # shadow on the seat beside
                blob(x,y-rh*.13,b*1.05,rh*.13,np.array(pal[[3,12,2,8][R.integers(4)]])*.7,3)   # knees
                act=R.random()
                for sd in (-1,1):
                    if act<.16 or (act<.26 and sd>0): blob(x+sd*b*1.05+lean,t-rh*.07,b*.26,rh*.17,c*.95,2.4); blob(x+sd*b*1.05+lean,t-rh*.23,b*.24,rh*.045,sk)
                    else: blob(x+sd*b*.95,t+rh*.17,b*.30,rh*.17,c*.86,2.4)
                blob(x+lean*.5,t+rh*.16,b*.86,rh*.24,c,2.8)
                if R.random()<.3: blob(x+lean*.5,t+rh*.14,b*.22,rh*.2,np.array(pal[R.integers(len(pal))]),3)   # open jacket
                hx,hy=x+lean,t-rh*.17; blob(hx,t-rh*.05,b*.22,rh*.06,sk*.8); blob(hx,hy,b*.47,rh*.115,sk)
                k=R.random(); hc=np.array(pal[R.integers(len(pal))])
                blob(hx,hy-rh*.055,b*.50,rh*.075,hc if k<.45 else np.array(hairs[R.integers(len(hairs))]),2.2)
                if k<.45: blob(hx+b*.12,hy-rh*.022,b*.5,rh*.016,hc*.7)   # peak of a cap
                if R.random()<.35: blob(hx,hy+rh*.008,b*.36,rh*.018,(24,24,28),3)   # sunglasses
            x+=rh*R.uniform(.36,.47)
    im=Image.fromarray(np.clip(img,0,255).astype(np.uint8)); im.resize((w,h),Image.LANCZOS).save(f'{OUT}/crowd.webp',quality=86,method=6)
if __name__=='__main__':
    detail(); noisetex(); crowd()   # trees: see bake_trees.py
