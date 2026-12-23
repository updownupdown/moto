"""Writes src/data/tracks/index.json: name, length and a small outline for the menu."""
import json,os; D=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','src/data/tracks'); out=[]
for k in ['mugello','catalunya','spa','portimao','cota','kyalami','spielberg','istanbul','nurburgring','silverstone','zandvoort','monza','montreal','watkinsglen','estoril','sepang','suzuka','ricard','shanghai','rio','magnycours','interlagos','imola','lusail']:
    d=json.load(open(f'{D}/{k}.json')); x,z=d['x'],d['z']; x0,x1,z0,z1=min(x),max(x),min(z),max(z); s=100/max(x1-x0,z1-z0); ox=(100-(x1-x0)*s)/2; oz=(100-(z1-z0)*s)/2; st=max(1,d['n']//110)
    out.append(dict(id=k,name=d['name'],place=d['place'],len=d['len'],ref=d['ref'],path='M'+'L'.join(f"{(x[i]-x0)*s+ox:.0f} {(z[i]-z0)*s+oz:.0f}" for i in range(0,d['n'],st))+'Z'))
json.dump(out,open(f'{D}/index.json','w'),separators=(',',':'),ensure_ascii=False); print(len(out))
