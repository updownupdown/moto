"""Offline track builder: circuit centrelines -> smooth, elevated, racing-line-solved track data."""
import json, numpy as np
from scipy.sparse import diags, identity, bmat, csr_matrix, eye
from scipy.sparse.linalg import spsolve
from scipy.optimize import lsq_linear

def load(path):
    d=json.load(open(path))['features'][0]
    c=np.array(d['geometry']['coordinates'])[:,:2]; lat=c[:,1].mean()
    x=(c[:,0]-c[0,0])*111320*np.cos(np.radians(lat)); z=-(c[:,1]-c[0,1])*110574
    p=np.c_[x,z][:-1]; p=p[np.hypot(*(p-np.roll(p,1,0)).T)>.05]   # some outlines repeat a point
    return p, d['properties']['length']

def catmull(p,step=1.0,alpha=0.5):
    n=len(p); out=[]
    for i in range(n):
        p0,p1,p2,p3=p[i-1],p[i],p[(i+1)%n],p[(i+2)%n]
        t0=0;t1=t0+np.linalg.norm(p1-p0)**alpha;t2=t1+np.linalg.norm(p2-p1)**alpha;t3=t2+np.linalg.norm(p3-p2)**alpha
        m=max(2,int(np.linalg.norm(p2-p1)/step)); t=np.linspace(t1,t2,m,endpoint=False)[:,None]
        A1=(t1-t)/(t1-t0)*p0+(t-t0)/(t1-t0)*p1; A2=(t2-t)/(t2-t1)*p1+(t-t1)/(t2-t1)*p2; A3=(t3-t)/(t3-t2)*p2+(t-t2)/(t3-t2)*p3
        B1=(t2-t)/(t2-t0)*A1+(t-t0)/(t2-t0)*A2; B2=(t3-t)/(t3-t1)*A2+(t-t1)/(t3-t1)*A3
        out.append((t2-t)/(t2-t1)*B1+(t-t1)/(t2-t1)*B2)
    return np.vstack(out)

def resample(p,n):
    q=np.vstack([p,p[:1]]); s=np.r_[0,np.hypot(*np.diff(q,axis=0).T).cumsum()]
    t=np.linspace(0,s[-1],n,endpoint=False)
    return np.c_[[np.interp(t,s,q[:,k]) for k in range(q.shape[1])]].T, s[-1]

def pdiff(n,k):
    D=identity(n,format='csr'); I=identity(n,format='csr'); S=csr_matrix((np.ones(n),(np.arange(n),(np.arange(n)+1)%n)),shape=(n,n))
    for _ in range(k): D=(S-I)@D
    return D

def smooth_closed(p,lam):
    n=len(p); D=pdiff(n,3); A=identity(n)+lam*(D.T@D)
    return np.c_[[spsolve(A.tocsc(),p[:,k]) for k in range(p.shape[1])]].T

def geom(p):
    d1=(np.roll(p,-1,0)-np.roll(p,1,0))/2; d2=np.roll(p,-1,0)-2*p+np.roll(p,1,0)
    sp=np.hypot(*d1.T); k=(d1[:,0]*d2[:,1]-d1[:,1]*d2[:,0])/sp**3
    t=d1/sp[:,None]; r=np.c_[-t[:,1],t[:,0]]      # right-hand normal in (x,z)
    return t,r,k

def corners(k,ds,thr=1/260.,minang=0.22):
    """contiguous curvature runs of one sign -> (start,apex,end,angle,minR)"""
    n=len(k); on=np.abs(k)>thr; sg=np.sign(k)*on; out=[]
    st=next(i for i in range(n) if sg[i]==0)
    i=0
    while i<n:
        j=(st+i)%n
        if sg[j]!=0:
            m=0
            while m<n and sg[(j+m)%n]==sg[j]: m+=1
            idx=(j+np.arange(m))%n; ang=np.abs(k[idx]).sum()*ds
            if ang>minang: 
                a=idx[np.argmax(np.abs(k[idx]))]; out.append((idx[0],a,idx[-1],float(sg[j]*ang),1/np.abs(k[idx]).max()))
            i+=m
        else: i+=1
    return sorted(out,key=lambda c:c[1])
