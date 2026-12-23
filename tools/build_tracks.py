"""Usage: python3 build_tracks.py <f1-circuits/circuits dir> <out dir> [plot.png]
Centrelines: github.com/bacinger/f1-circuits (MIT). Elevation, width, banking and run-off are authored here."""
import sys, os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from tracklib import *
from scipy.interpolate import PchipInterpolator
from scipy.ndimage import gaussian_filter1d, maximum_filter1d, minimum_filter1d
import scipy.sparse as sp
from track_defs import TRACKS

G=9.81; M=245.; CDA=0.33; RHO=1.18; P=200e3; H=0.62; LF=0.74; LR=0.71   # bike+rider, for the reference speed profile

def tight_limit(p,rmin,n):
    for it in range(400):
        t,r,k=geom(p); L=np.hypot(*np.diff(np.vstack([p,p[:1]]),axis=0).T).sum(); k=k/(1) 
        bad=np.abs(k)>1/rmin
        if not bad.any(): break
        w=gaussian_filter1d(maximum_filter1d(bad.astype(float),15,mode='wrap'),4,mode='wrap')[:,None]
        p=p+w*0.25*(np.roll(p,1,0)+np.roll(p,-1,0)-2*p); p,_=resample(p,n)
    return p

def racing_line(p,hw,margin=0.9,short=2e-4):
    """minimum-curvature line (bounded least squares on the lateral offset), with a light pull to the shortest path"""
    n0=len(p); m=n0//2; idx=np.arange(m)*n0/m
    P=np.c_[[np.interp(idx,np.arange(n0+1),np.r_[p[:,j],p[0,j]]) for j in (0,1)]].T
    _,R,_=geom(P); lim=np.interp(idx,np.arange(n0),hw)-margin; off=np.zeros(m); I=np.eye(m); nx=np.roll(I,-1,0); pv=np.roll(I,1,0)   # nx@v = v[i+1]
    nx=np.roll(I,1,1); pv=np.roll(I,-1,1)
    for it in range(4):
        q=P+R*off[:,None]; h1=np.hypot(*(np.roll(q,-1,0)-q).T); h0=np.roll(h1,1); hm=(h0+h1)/2
        D2=(nx/h1[:,None]-I*(1/h1+1/h0)[:,None]+pv/h0[:,None])/hm[:,None]; D1=(nx-I)/h1[:,None]
        A=np.vstack([D2*R[:,0],D2*R[:,1],short**.5*D1*R[:,0],short**.5*D1*R[:,1]]); b=-np.r_[D2@P[:,0],D2@P[:,1],short**.5*(D1@P[:,0]),short**.5*(D1@P[:,1])]
        off=lsq_linear(A,b,bounds=(-lim,lim),method='trf',lsq_solver='exact',max_iter=60).x
    o=np.interp(np.arange(n0),np.r_[idx,n0],np.r_[off,off[0]]); return np.clip(gaussian_filter1d(o,2,mode='wrap'),-hw+margin,hw-margin)

def speed_profile(k,ds,y,mu=1.5,ab=1.12,pw=1.0,laps=2,bk=0.):
    n=len(k); sl=(np.roll(y,-1)-np.roll(y,1))/(2*ds); kv=(np.roll(y,-1)-2*y+np.roll(y,1))/ds**2
    kv=gaussian_filter1d(kv,4,mode='wrap')
    v=np.full(n,100.)
    mb=mu+bk   # steep banking adds to the grip
    den=np.abs(k)-mb*kv; vm=np.where(den>1e-5,np.sqrt(mb*G/np.maximum(den,1e-5)),200.); v=np.minimum(vm,98.)
    bk=np.broadcast_to(bk,n)
    def ay(i,u): return max(0,u*u*abs(k[i])-bk[i]*G)
    def gn(i,u): return max(2.,G+u*u*kv[i])
    for _ in range(laps):
        for i in range(n):
            j=(i+1)%n;u=v[i];g=gn(i,u); fr=np.sqrt(max(0,1-min(1,ay(i,u)/(mu*g))**2))
            a=min(P*pw/M/max(u,12),0.98*g*LR/H*0.9,1.35*g*fr)-0.5*RHO*CDA*u*u/M-G*sl[i]
            v[j]=min(v[j],np.sqrt(max(25.,u*u+2*a*ds)))
        for i in range(n-1,-1,-1):
            j=(i+1)%n;u=v[j];g=gn(j,u); fr=np.sqrt(max(0,1-min(1,ay(j,u)/(mu*g))**2))
            a=ab*g*(0.12+0.88*fr)+0.5*RHO*CDA*u*u/M+G*sl[i]
            v[i]=min(v[i],np.sqrt(u*u+2*max(a,0.5)*ds))
    return v,(ds/v).sum()

def clearance(p,ds,maxd=90):
    """per point and side: free lateral distance until half-way to another part of the circuit"""
    n=len(p); t,r,k=geom(p); L=np.full(n,float(maxd)); R=L.copy()
    skip=int(60/ds)
    for i in range(n):
        d=p-p[i]; along=d@t[i]; lat=d@r[i]; idx=np.arange(n); dd=np.minimum((idx-i)%n,(i-idx)%n)
        m=(dd>skip)&(np.abs(along)<14)
        rr=lat[m&(lat>0)]; ll=-lat[m&(lat<0)]
        if len(rr): R[i]=min(R[i],rr.min()/2)
        if len(ll): L[i]=min(L[i],ll.min()/2)
    # no folding on the inside of bends
    kk=np.abs(k); lim=np.where(kk>1e-4,0.86/np.maximum(kk,1e-4),1e9); lim=minimum_filter1d(lim,7,mode='wrap')
    R=np.where(k>0,np.minimum(R,lim),R); L=np.where(k<0,np.minimum(L,lim),L)
    return L,R

def build(key,T,src,plot=None):
    raw,Lo=load(os.path.join(src,T['file']+'.geojson')); raw=np.roll(raw[::-1],1,0) if T.get('rev') else raw; Lt=T.get('length',Lo)
    n=round(Lt/3.0); p=catmull(raw); p,l=resample(p,n); p=p*Lt/l
    q=smooth_closed(p,T.get('smooth',2500.)); q,_=resample(q,n); q=tight_limit(q,T['w']/2+9.5,n)
    q=smooth_closed(q,60.); q,l=resample(q,n); ds=l/n
    t,r,k=geom(q); k=gaussian_filter1d(k,1.5,mode='wrap')
    cs=corners(k,ds)
    hw=np.full(n,T['w']/2.)
    s=np.arange(n)*ds
    e=np.array(T['elev'],float); es=np.r_[e[:,0]-l,e[:,0],e[:,0]+l]; ey=np.r_[e[:,1]]*1.; ey=np.r_[ey,ey,ey]
    y=PchipInterpolator(es,ey)(s); y=gaussian_filter1d(y,26/ds,mode='wrap')
    # gentle natural undulation
    rng=np.random.default_rng(abs(hash(key))%1000 if False else sum(map(ord,key)))
    for m in range(6,30): y+=T.get('bump',0.10)*rng.normal()*np.sin(2*np.pi*m*s/l+rng.uniform(0,7))*6/m
    bank=np.tanh(gaussian_filter1d(k,14/ds,mode='wrap')*55)*T.get('bank',0.05)
    for s0,s1,b in T.get('banked',[]):   # corners built with real banking: from, to, radians (positive leans into a right-hander)
        w=gaussian_filter1d(((s>=s0)&(s<=s1)).astype(float),16/ds,mode='wrap'); bank=bank*(1-w)+b*w
    off=racing_line(q,hw)
    ln=q+r*off[:,None]; _,_,kl=geom(ln); kl=gaussian_filter1d(kl,2,mode='wrap')
    v,lap=speed_profile(kl,ds,y,bk=np.maximum(0,np.sign(kl)*bank-.055))
    # run-off / barrier distance (from road edge)
    cl,cr=clearance(q,ds)
    ro=np.full((2,n),float(T.get('ro',11.)))   # 0 left, 1 right
    vmax=maximum_filter1d(v,int(260/ds),mode='wrap')
    trap=np.zeros((2,n))
    for a0,a,a1,ang,R in cs:
        side=0 if ang>0 else 1; m=(a1-a0)%n; drop=vmax[a]-v[a]
        wide=np.clip(14+drop*0.75+v[a]*0.35,20,58)*T.get('rok',1.0)
        i0=a0-int((15+drop*0.6)/ds); i1=a1+int(np.clip(v[a]*1.1,35,80)/ds)
        prof=np.zeros(n); ii=np.arange(i0,i1+1)%n; prof[ii]=wide
        prof=gaussian_filter1d(prof,9,mode='wrap'); ro[side]=np.maximum(ro[side],prof)
        tr=np.zeros(n); tr[ii]=1; trap[side]=np.maximum(trap[side],gaussian_filter1d(tr,3,mode='wrap'))
        ii=np.arange(a0,a0+m+1)%n; prof=np.zeros(n); prof[ii]=6; ro[1-side]+=gaussian_filter1d(prof,8,mode='wrap')
    ro[0]=np.minimum(ro[0],np.maximum(cl-hw-1.0,1.5)); ro[1]=np.minimum(ro[1],np.maximum(cr-hw-1.0,1.5))
    for i in (0,1): ro[i]=np.minimum(gaussian_filter1d(minimum_filter1d(ro[i],7,mode='wrap'),4,mode='wrap'),ro[i]+0.5)
    # kerbs where the line uses the edge in or near a corner
    kerb=np.zeros((2,n)); near=maximum_filter1d((np.abs(kl)>1/330).astype(float),int(50/ds),mode='wrap')
    for sd,sg in ((0,-1),(1,1)):
        on=((hw-sg*off)<2.0)&(near>0); on=maximum_filter1d(on.astype(float),int(30/ds),mode='wrap')
        on=minimum_filter1d(maximum_filter1d(on,9,mode='wrap'),9,mode='wrap')
        kerb[sd]=on
    q2=lambda a,m:[int(z) for z in np.rint(np.asarray(a)*m)]
    names=T.get('corners',{})
    out=dict(id=key,name=T['name'],place=T['place'],len=round(l,2),n=n,ds=round(ds,6),w=T['w'],theme=T['theme'],ref=T['ref'],laps=T['laps'],
      x=q2(q[:,0],100),z=q2(q[:,1],100),y=q2(y,100),bank=q2(bank,1000),k=q2(k,1e5),off=q2(off,100),kl=q2(kl,1e5),v=q2(v,10),
      rl=q2(ro[0],10),rr=q2(ro[1],10),tl=q2(trap[0],10),tr=q2(trap[1],10),kb=[int(a+2*b) for a,b in zip(kerb[0],kerb[1])],
      corners=[dict(s=round(c[1]*ds),a=round(c[0]*ds),b=round(c[2]*ds),d=1 if c[3]>0 else -1,r=round(c[4]),ang=round(abs(np.degrees(c[3])))) for c in cs])
    if 'over' in T: out['over']=T['over']   # where the lap crosses itself: distance of the lower road, then of the bridge
    print(f"{key:12s} {l:.0f} m n={n} lap {int(lap//60)}:{lap%60:05.2f} ref {T['ref']} vmax {v.max()*3.6:.0f} vmin {v.min()*3.6:.0f} elev {np.ptp(y):.0f} grade {np.abs(np.gradient(y)/ds).max()*100:.1f}% corners {len(cs)}")
    if plot is not None:
        a=plot; tt=np.vstack; hwv=hw[:,None]
        a.fill(*np.vstack([q-r*(hwv+ro[0][:,None])]).T,fc='none',ec='#c96',lw=.6); a.fill(*np.vstack([q+r*(hwv+ro[1][:,None])]).T,fc='none',ec='#c96',lw=.6)
        a.plot(*(q-r*hwv).T,'k',lw=.5);a.plot(*(q+r*hwv).T,'k',lw=.5); sc=a.scatter(*ln.T,c=v*3.6,s=2,cmap='RdYlGn')
        for sd,sg in ((0,-1),(1,1)):
            z=q+sg*r*hwv; a.plot(*z[kerb[sd]>0].T,'r.',ms=1.5)
        for i,c in enumerate(cs): a.text(*q[c[1]],str(i+1),fontsize=9)
        a.set_aspect('equal'); a.invert_yaxis(); a.set_title(f'{key} {lap:.1f}')
    return out

if __name__=='__main__':
    src,dst=sys.argv[1:3]; os.makedirs(dst,exist_ok=True); only=sys.argv[4].split(',') if len(sys.argv)>4 else None
    import matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
    ks=[k for k in TRACKS if not only or k in only]; fig,ax=plt.subplots(2,(len(ks)+1)//2,figsize=(11*((len(ks)+1)//2),20),squeeze=False)
    for a,k in zip(ax.flat,ks): json.dump(build(k,TRACKS[k],src,a),open(f'{dst}/{k}.json','w'),separators=(',',':'))
    plt.tight_layout(); plt.savefig(sys.argv[3],dpi=70)
