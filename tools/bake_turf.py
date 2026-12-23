"""Paints assets/turf.webp: blades of grass (red), stones in tarmac (green) and worn paint (blue)."""
import os
import numpy as np
from PIL import Image, ImageDraw
from scipy.spatial import cKDTree
from scipy.ndimage import gaussian_filter as gf, zoom
rng=np.random.default_rng(11);N=512;SS=3
# R: turf seen from above. Blades are laid from the ground up, the higher the lighter, so the gaps between them stay dark
M=N*SS;im=Image.new('F',(M,M),0.10);dr=ImageDraw.Draw(im);K=15000
clump=gf(rng.normal(size=(N,N)),26,mode='wrap');clump/=clump.std()
for i in range(K):
    u=i/K;x,y=rng.random(2)*M;c=clump[int(y/SS)%N,int(x/SS)%N];L=(16+30*rng.random()*(1+.3*c))*SS;a=rng.random()*6.283;b=a+rng.normal()*.5
    v=float(np.clip(.16+.55*u**1.1+rng.normal()*.09+c*.05,0.05,1.1));w=int(round((1.1+rng.random()*1.1)*SS))
    pts=[(x,y),(x+np.cos(a)*L*.55,y+np.sin(a)*L*.55),(x+np.cos(a)*L*.55+np.cos(b)*L*.45,y+np.sin(a)*L*.55+np.sin(b)*L*.45)]
    for ox in(-M,0,M):
        for oy in(-M,0,M):
            q=[(p[0]+ox,p[1]+oy) for p in pts]
            if max(p[0] for p in q)<0 or min(p[0] for p in q)>M or max(p[1] for p in q)<0 or min(p[1] for p in q)>M: continue
            dr.line(q[:2],fill=v*.86,width=w);dr.line(q[1:],fill=v,width=max(1,w-2))
R=np.asarray(im).reshape(N,SS,N,SS).mean((1,3))
# G: tarmac. Chips of stone of many sizes set in a dark binder
def stones(n,lo,hi,soft):
    p=rng.random((n,2))*N;P=np.concatenate([p+[a,b] for a in(-N,0,N) for b in(-N,0,N)]);val=np.tile(lo+(hi-lo)*rng.random(n)**1.6,9);yy,xx=np.mgrid[0:N,0:N]
    d,i=cKDTree(P).query(np.stack([yy.ravel(),xx.ravel()],1),k=2);e=(d[:,1]-d[:,0]).reshape(N,N);return val[i[:,0]].reshape(N,N),np.clip(e/soft,0,1)
v1,e1=stones(5200,.30,1.0,2.2);v2,e2=stones(15000,.25,.75,1.4)
keep=(gf(rng.normal(size=(N,N)),2.2,mode='wrap')>-.02*0);big=np.where(e1>.35,v1*e1,0)*(v1>.42)
G=np.maximum(big,.62*v2*e2+.05);G+=.05*gf(rng.normal(size=(N,N)),18,mode='wrap')/gf(rng.normal(size=(N,N)),18,mode='wrap').std()
# B: grime and worn paint: 1 is clean, 0 is bare and dirty
def f(s):
    q=gf(rng.normal(size=(N,N)),s,mode='wrap');return q/q.std()
g=f(30)*.5+f(11)*.45+f(4)*.4+f(1.5)*.35
B=1/(1+np.exp(-(g+1.0)*2.4));sc=np.ones((N,N))
B*=np.clip(1-.5*(f(1.1)>2.1),0,1)
def norm(x,m,s): x=(x-x.mean())/x.std()*s+m;return np.clip(x,0,1)
out=np.stack([norm(R,.5,.19),norm(G,.5,.17),np.clip(B,0,1)],-1)
print(out.mean((0,1)),out.std((0,1)))
img=Image.fromarray((out*255).astype('uint8'));img.save(os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','assets','turf.webp'),quality=82,method=6)
