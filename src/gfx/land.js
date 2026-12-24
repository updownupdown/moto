// The ground: road, kerbs, run-off, verges and the land beyond, built from track data as chunked meshes with one shader.
import * as T from '../../vendor/three.min.js';
import { U, LIGHT, HEAT, DRIFT, PICTURE, OUT, lin, smooth, fbm2 } from './common.js';
import { Pack } from './pack.js';
import * as look from './looks.js';
import { Track } from '../track.js';

export function groundMaterial(theme, track) {
  const u = {
    ...U,
    uHW: { value: track.hw },
    uAsph: { value: lin(theme.asphalt) },
    uG1: { value: lin(theme.grass[0]) },
    uG2: { value: lin(theme.grass[1]) },
    uGrav: { value: lin(theme.gravel) },
    uRun: { value: lin(theme.runoff) },
    uK1: { value: lin(theme.kerb[0]) },
    uK2: { value: lin(theme.kerb[1]) },
    uS1: { value: lin(theme.stripe ? theme.stripe[0] : theme.runoff) },
    uS2: { value: lin(theme.stripe ? theme.stripe[1] : theme.runoff) },
    uStr: { value: theme.stripe ? 1 : 0 },
    uTrap: { value: track.gravel ? 1 : 0 },
    uRough: { value: track.rough || 0 }, // see bike.js: bumps
    uLand: { value: lin(theme.ground2 || theme.grass[1]) },
    uLandM: { value: theme.ground2 ? 1 : 0 },
  };
  return new T.ShaderMaterial({
    uniforms: u,
    vertexShader: /* glsl */ `precision highp float;
attribute vec4 aG; attribute vec4 aH; attribute vec2 aK; varying vec4 vG,vH; varying vec2 vK; varying vec3 vW,vN,vS; uniform sampler2D uNoi; uniform float uTime,uCloud,uNight,uRain; ${look.AIR_IN} ${look.dust ? 'uniform vec3 uSun,uSunCol,uSky,uGnd; varying vec3 vI;' : ''} ${DRIFT} ${HEAT}
void main(){ vS=vec3(textureLod(uNoi,position.xz*.0023+.4,1.).rg,drift(position.xz)); vG=aG; vH=aH; vK=aK; vW=position; vN=normal; ${look.AIR_AT} ${look.dust ? 'vI=mix(uGnd,uSky,normal.y*.5+.5)*1.25; if(uNight<.5) vI+=uFogCol*.3+uSunCol*max(dot(normal,uSun),0.)*vS.z;' : ''} gl_Position=hot(projectionMatrix*viewMatrix*vec4(position,1.),position); }`,
    fragmentShader: !look.real
      ? look.ground
      : /* glsl */ `precision highp float; ${LIGHT} ${PICTURE}
uniform sampler2D uDet,uNoi,uTurf; uniform vec4 uMast[6]; uniform float uHW,uStr,uTrap,uLandM,uCloud,uRough; uniform vec3 uAsph,uG1,uG2,uGrav,uRun,uK1,uK2,uS1,uS2,uLand; varying vec4 vG,vH; varying vec2 vK; varying vec3 vW,vN,vS;
float band(float x,float a,float b,float w){ return smoothstep(a-w,a+w,x)*(1.-smoothstep(b-w,b+w,x)); }
// vS: slow variation of the ground, and the shadows of clouds
// close-up grain. At speed it smears into streaks along the way you ride, which a plain blur would wipe out altogether
vec3 grain(vec2 q,vec2 gx,vec2 gy,vec2 hx,vec2 hy,float mb){ vec3 a=vec3(.5,.5,.8); if(mb<.98) a=textureGrad(uTurf,q,gx,gy).rgb; if(mb>.02){ vec2 k=vec2(1.,.045); a=mix(a,vec3(.5,.5,.8)+(textureGrad(uTurf,q*k,hx*k,hy*k).rgb-vec3(.5,.5,.8))*.62,mb); } return a; }
float glint(float x){ return x/(1.+.34*x); }
void main(){
  vec3 toP=vW-cameraPosition; float dist=length(toP); toP/=dist; vec3 n=normalize(vN);
  float d=vG.x,s=vG.y,kind=vK.x; bool land=kind>2.5;
  // speed smears the surface along the direction of travel
  vec2 uv=land?vW.xz:vec2(d,s); vec2 gx=dFdx(uv),gy=dFdy(uv),hx=gx,hy=gy; float mb=0.; if(!land){ float sm=uMove*.011/(1.+dist*.02); mb=smoothstep(4.,18.,sm/(abs(gx.x)+abs(gy.x)+1e-4)); gy.y+=(gy.y<0.?-1.:1.)*sm; }
  // far off, the grain has averaged out anyway
  vec3 det=vec3(.5),det2=vec3(.5); if(dist<170.){ float q=smoothstep(170.,110.,dist); det2=mix(det2,textureGrad(uDet,uv*.071+.3,gx*.071,gy*.071).rgb,q);  }
  vec4 mac=texture2D(uNoi,vW.xz*.011); vec2 mac2=vS.xy;
  float fd=abs(dFdx(d))+abs(dFdy(d))+1e-4, ad=abs(d), e=ad-uHW, gloss=0., polish=0.; vec3 a;
  float gm=clamp(mac.r*.75+mac2.g*.85-.3,0.,1.);
  float hb=1.-smoothstep(60.,95.,dist); vec3 tf=vec3(.5,.5,.8);
  if(hb>0.){ float q=kind>.5&&kind<2.5?.5:ad>uHW+.05||land?.62:1.35; tf=mix(tf,grain(uv*q,gx*q,gy*q,hx*q,hy*q,mb),hb); if(ad<uHW+.6||kind>.5&&kind<2.5) det=vec3(tf.g,.5,tf.r); }
  // turf: lighter tips, dark gaps, and patches that the sun has dried
  float dry=smoothstep(.42,.74,mac.g*.7+mac2.r*.35+(det2.r-.5)*.5);
  vec3 grass=mix(uG1,uG2,gm)*(.28+.98*tf.r+.42*det2.g)*mix(vec3(.90,.97,.92),vec3(1.24,1.06,.70),dry*.75+(tf.r-.5)*.5);
  if(land){ if(uLandM>.5) grass=uLand*(.6+.45*det2.b+.35*mac.r); a=grass; }
  else if(kind>1.5){ a=vec3(.72)*(.72+.45*det.r)*mix(.55,1.,smoothstep(.25,.6,mac.g+det2.r*.4)); gloss=.5; }
  else if(kind>.5){ // kerb
    float fs=abs(dFdx(s))+abs(dFdy(s))+uMove*.006; float q=sin(s*3.14159/1.25); float w=smoothstep(-fs*2.6,fs*2.6,q); a=mix(uK1,uK2,mix(w,.5,clamp(fs*.55,0.,1.)));
    a=mix(a,vec3(dot(a,vec3(.3,.55,.15))),.12)*(.62+.36*det.r)*(.8+.3*mac.g);
    // paint worn through to the concrete, and black streaks where tyres run over it
    a=mix(vec3(.17,.16,.145)*(.6+.8*tf.g),a,smoothstep(.12,.62,tf.b+.10));
    { float sk=textureGrad(uNoi,vec2(d*.9,s*.006),gx*vec2(.9,.006),gy*vec2(.9,.006)).b, sk2=textureGrad(uTurf,vec2(d*1.7,s*.013),hx*vec2(1.7,.013),hy*vec2(1.7,.013)).r;
      a=mix(a,vec3(.028),clamp((1.15*smoothstep(.40,.72,sk)+.75*smoothstep(.55,.85,sk2))*(1.-.75*smoothstep(.15,1.05,vK.y))*(.25+.75*vG.w),0.,.82)); } gloss=.6;
    // cast concrete: sawtooth ridges across the kerb, worn bright on top and dirty in the grooves
    { vec3 p1=dFdx(vW),p2=dFdy(vW); float s1=dFdx(s),s2=dFdy(s); vec3 tg=s1*cross(p2,n)+s2*cross(n,p1); float tl=length(tg); float rd=fract(s*1.6), k=1.-smoothstep(.10,.34,(abs(s1)+abs(s2)+uMove*.006)*1.6);
      if(tl>1e-9&&k>.01){ tg/=tl; float up=smoothstep(.0,.72,rd)*(1.-smoothstep(.80,1.,rd)); float sl=rd<.76?-.22:.9; n=normalize(n+tg*sl*k*sign(dot(cross(p1,p2),n))); a*=mix(1.,.66+.42*up,k); }
      a=mix(a,a*vec3(.72,.68,.62),(1.-smoothstep(.25,.6,mac2.r+det2.g*.3))*.5); } }
  else {
    float str=.5,str2=.5; if(e<.6){ str=textureGrad(uNoi,vec2(d*.33,s*.006),gx*vec2(.33,.006),gy*vec2(.33,.006)).b; if(e<.1) str2=textureGrad(uNoi,vec2(d*.09+.37,s*.0021),gx*vec2(.09,.0021),gy*vec2(.09,.0021)).b; }
    float dl=d-vG.z, line=exp(-dl*dl/2.4025), wide=exp(-dl*dl/11.56);
    vec3 road=uAsph*(.52+.58*tf.g+.20*det.r+.20*det2.r)*(.80+.34*mac.g+.12*str2);
    // resurfaced in sections: each has its own shade of grey, and only some show the paver's joint
    float sg=s*.0043+.37, si=floor(sg), sh=fract(sin(si*12.9898+4.1)*437.5453), sj=fract(sh*17.31), fs=(abs(dFdx(s))+abs(dFdy(s)))*.0043;
    float sp1=fract(sin((si+1.)*12.9898+4.1)*437.5453); road*=mix(.90+.17*sh,.90+.17*sp1,smoothstep(1.-fs-.0002,1.,fract(sg)));
    road*=1.-band(abs(d+(sj-.5)*uHW*1.1),.0,.035,fd)*.20*step(.42,sh);
    // worn patches, the same ones the riding model feels: polished crests, dirty hollows
    if(uRough>0.){ float pt=clamp(.35+.65*sin(s*.0137+1.7*sin(s*.0041)),0.,1.)*uRough; float rp=.62*sin(s*.71+1.9*sin(s*.093))+.38*sin(s*1.83+.7); road*=1.+pt*(.15*rp*(.55+.45*wide)-.07)+pt*.10*(det2.g-.5); }
    // The racing line: rubber laid lap after lap. A broad grey band everywhere, black and glossy where bikes brake, lean and drive out,
    // drawn out into the narrow streaks that single tyres leave.
    float fs1=1.-smoothstep(.05,.22,fd), tyre=.5; if(fs1>.01&&ad<uHW){ vec2 tv=vec2(d*1.9+.11,s*.0034), tx=gx*vec2(1.9,.0034), ty=gy*vec2(1.9,.0034); tyre=mix(.5,textureGrad(uNoi,tv,tx,ty).b,fs1); }
    float hard=smoothstep(.30,.85,vG.w), rub=(line*mix(.62,.90,hard)+wide*mix(.24,.27,hard))*(.62+.55*str+(tyre-.5)*1.15*(.5+hard));
    road=mix(road,vec3(.012,.012,.014),clamp(rub,0.,.80)); gloss=1.; polish=clamp(rub*1.15,0.,1.);
    // nobody sweeps the rest: crumbs of rubber lie off the line in corners, and the wind leaves a film of earth along the edges
    float crumb=smoothstep(2.0,4.2,abs(dl))*hard*smoothstep(.50,.72,det2.b*.55+tf.r*.45)*step(-6.,dl*sign(vG.z+.001)); road*=1.-.42*crumb;
    float dust=smoothstep(-1.9,-.15,e)*smoothstep(.34,.66,mac.g*.55+det2.r*.45)*(1.-min(rub*1.4,1.))*(1.-uWet); road=mix(road,mix(uGrav*.40,vec3(.13,.115,.09),.5)*(.55+.8*tf.g),dust*.38);
    float wl=band(ad,uHW-.34,uHW-.18,fd*.7); road=mix(road,vec3(.66)*(.75+.35*det.r)*(.78+.3*str),wl*(1.-.35*line));
    a=road;
    if(e>-.6){
      float side=step(0.,d), ro=mix(vH.x,vH.y,side), tr=smoothstep(.35,.65,mix(vH.z,vH.w,side)+(mac.g-.5)*.3); float wob=(mac.r-.5)*1.6+(det2.g-.5)*.5;
      // mown verge
      float mow=smoothstep(-.25,.25,sin(d*1.35+.6)); vec3 g=grass*mix(.90,1.10,mow);
      // where bikes run wide, wheels have cut brown lines through the turf
      float hs=smoothstep(.45,.9,vG.w)*(1.-smoothstep(3.5,10.,e)); if(hs>.02&&dist<150.){ vec2 cv=vec2(d*.85+s*.021,s*.0052); vec2 cx=gx*vec2(.85,.0052)+gx.yx*vec2(.021,0.), cy=gy*vec2(.85,.0052)+gy.yx*vec2(.021,0.); float cut=textureGrad(uNoi,cv,cx,cy).b;
        g=mix(g,vec3(.115,.082,.05)*(.45+tf.g),smoothstep(.60,.76,cut)*hs*.8); }
      float w1=smoothstep(-fd,fd,e-.32); vec3 o=mix(a,g,smoothstep(-.12-fd,.12+fd,e-.75+wob*.25));
      vec3 run=uRun*(.62+.4*tf.g+.2*det.r+.18*det2.r)*(.82+.3*mac.g);
      if(uTrap>.5){ float ru=1.-smoothstep(-fd,fd,e-3.2); o=mix(o,mix(run,o,1.-ru),tr); float gv=smoothstep(-.35-fd,.35+fd,e-6.+wob)*(1.-smoothstep(-.4-fd,.4+fd,e-(ro-2.2)+wob)); vec3 gr=uGrav*(.30+.78*tf.g+.42*det2.b)*(.85+.3*mac.g); gr*=.9+.16*sin(e*5.+mac.g*3.); o=mix(o,gr,gv*tr); }
      else { float ru=1.-smoothstep(-fd,fd,e-(ro-5.)); vec3 r2=run; if(uStr>.5){ float ph=fract((e+s*.0)/9.); r2=mix(r2,uS1*(.7+.4*det.r),band(ph,.12,.42,fd/9.)*step(4.,e)); r2=mix(r2,uS2*(.7+.4*det.r),band(ph,.55,.85,fd/9.)*step(4.,e)); } o=mix(o,r2,ru*tr); }
      { float x=e-ro+(mac.r-.5)*.5; float sv=band(x,1.5,4.3,.16+fd); if(sv>.001){ vec3 q=mix(uRun*.95,uGrav*.55,smoothstep(.35,.75,mac.g+det2.r*.3))*(.62+.5*tf.g); q*=1.-.22*band(abs(x-2.9),.55,.95,.2); o=mix(o,q,sv*.92); } }
      a=mix(a,o,w1); gloss=mix(1.,.15,w1);
    }
    // earth laid bare just behind the kerbs, where wheels drop off
    if(e>1.2&&e<3.4){ float ea=band(e+(mac.r-.5)*.9+(tf.r-.5)*.5,1.35,2.15,.35)*smoothstep(.45,.8,vG.w)*smoothstep(.35,.6,det2.r*.5+mac.g*.5); a=mix(a,vec3(.115,.082,.05)*(.5+tf.g),ea*.75); }
  }
  // after rain the racing line dries first, with ragged edges
  float wet=uWet; if(uDry>.01&&kind<.5){ float q=(d-vG.z)/1.9, l=exp(-q*q)*smoothstep(-.35,.45,mac.r+.6*det2.r)*(1.-smoothstep(-.3,.1,e)), k=min(1.,uDry*1.5)*smoothstep(0.,.35,uWet); wet*=1.-uDry*l; a=mix(a*(1.-.6*k*gloss),uAsph*(1.12+.45*det.r),k*l*.9); }
  float puddle=0.; if(wet>.01&&gloss>.05){ puddle=smoothstep(.62-.25*wet,.80,mac.g*.6+mac2.r*.5)*wet; a*=mix(1.,.55,wet*min(1.,gloss*1.5)); }
  float L=lamps(vW), cs=vS.z, nl=lit(n,L)*cs; vec3 c=a*(uSunCol*nl+ambient(n)*dim(L));
  if(gloss<.4) c+=a*uSunCol*nl*pow(max(dot(toP,uSun),0.),3.)*(.7+.6*det.g); // blades of grass glow with the sun behind them
  // Sun on tarmac: stone chips polished by tyres throw it back at a low angle, so the road ahead lights up when you ride towards it.
  // The racing line, coated in rubber, is smoother than the rest. Single chips twinkle close by.
  float nv=max(dot(n,-toP),0.), fr=pow(max(1.-nv,0.),5.); vec3 r=reflect(toP,n);
  if(gloss>.02){ float near=1.-smoothstep(6.,38.,dist); vec3 m=normalize(n+vec3(det.r-.5,0.,det.b-.5)*(.16+.30*near)), h=normalize(uSun-toP);
    float al=mix(.34,.23,polish), a2=al*al, nh=max(dot(m,h),0.), q=nh*nh*(a2-1.)+1., s1=max(nl,.02), v1=max(nv,.012);
    float lobe=a2/(q*q)*.5/(s1*(v1*(1.-al)+al)+v1*(s1*(1.-al)+al)), F=.04+.96*pow(1.-max(dot(uSun,h),0.),5.);
    float tw=.80; if(near>.01) tw+=near*(.75*smoothstep(.56,.94,tf.g)+.25*smoothstep(.5,.85,det.b)-.22);
    c+=gloss*(1.-wet*.7)*(1.-.68*polish*smoothstep(.12,.5,uSun.y))*(fr*.20*uHor+uSunCol*L*cs*cs*glint(lobe*F*nl*tw)*mix(.8,.36,smoothstep(.45,.8,uCloud))); }
  // hot air over the far road bends the sky into it: a mirage that shivers and stays ahead of you
  if(gloss>.9&&uWet<.05&&uNight<.5&&dist>70.){ float q=nv+.0016*sin(uTime*7.+vW.x*.13+vW.z*.17)+.0011*sin(uTime*11.3-vW.x*.21+vW.z*.09), mg=(1.-smoothstep(.0045,.0150,q))*smoothstep(60.,150.,dist)*(1.-smoothstep(.45,.9,uCloud));
    c=mix(c,skyRefl(normalize(vec3(r.x,abs(r.y)+.015,r.z)))*.92,mg*.72); }
  if(wet>.01){ vec3 rn=normalize(vec3(r.x+(det.r-.5)*.12*(1.-puddle),abs(r.y)+.02,r.z)); float f2=(.09+.85*fr)*wet*min(1.,gloss*1.5); c=mix(c,mirror(rn)*(.75+.25*puddle),clamp(f2*(.55+.45*puddle),0.,.9)); c+=uSunCol*pow(max(dot(rn,uSun),0.),180.)*.5*wet*gloss*(1.-.95*uRain*(1.-uNight)); }
  // the nearest floodlights stand in the road as long streaks
  if(uNight>.5&&gloss>.05){ float al=mix(mix(.36,.24,polish),mix(.17,.08,puddle),wet), a2=al*al, m=0.; vec3 k=normalize(n+vec3(det.r-.5,0.,det.b-.5)*mix(.14,.05,wet));
    for(int i=0;i<6;i++){ vec3 l=uMast[i].xyz-vW; float ll=dot(l,l); l*=inversesqrt(ll); vec3 h=normalize(l-toP); float nh=max(dot(k,h),0.), q=nh*nh*(a2-1.)+1., s1=max(dot(n,l),.02), v1=max(nv,.012);
      m+=uMast[i].w/(1.+ll*.0012)*a2/(q*q)*.5/(s1*(v1*(1.-al)+al)+v1*(s1*(1.-al)+al))*(.04+.96*pow(1.-max(dot(l,h),0.),5.))*s1; }
    c+=uSunCol*gloss*min(m*.55,2.)*(.7+.6*det.g); }
  c=haze(c,toP,dist); gl_FragColor=vec4(c,1.); ${OUT} }`,
  });
}

// Height of the land around the circuit: follows the road nearby, rolls away further out.
export class Land {
  constructor(track, theme) {
    this.t = track;
    this.th = theme;
    const st = 5;
    this.px = [];
    for (let i = 0; i < track.n; i += st) this.px.push(i);
    [this.ax, this.ay, this.az] = [track.x, track.y, track.z].map(a => Float64Array.from(this.px, i => a[i])); // packed, as near() runs tens of thousands of times
    this.steep = this.px.filter(i => Math.abs(track.bank[i]) > 0.07); // banked corners, where the land has to follow the tilt of the road
    const x0 = Math.min(...track.x),
      x1 = Math.max(...track.x),
      z0 = Math.min(...track.z),
      z1 = Math.max(...track.z);
    this.box = [x0, x1, z0, z1];
    this._r = {};
  }
  // nearest-road info for a point: weighted road height and distance to the barrier
  near(x, z) {
    const t = this.t,
      { ax, ay, az } = this,
      N = ax.length;
    let wS = 0,
      hS = 0,
      bd = 1e9,
      bi = 0;
    for (let i = 0; i < N; i++) {
      const a = x - ax[i],
        b = z - az[i],
        q = a * a + b * b;
      if (q < bd) {
        bd = q;
        bi = i;
      }
      const w = 1 / ((q + 60) * (q + 60));
      wS += w;
      hS += w * ay[i];
    }
    if (bd < 14400)
      for (const i of this.steep) {
        const a = x - t.x[i],
          b = z - t.z[i],
          q = a * a + b * b + 60,
          m = t.hw + 7.7;
        hS -= (t.bank[i] * Math.max(-m, Math.min(m, b * t.tx[i] - a * t.tz[i]))) / (q * q);
      }
    bi = this.px[bi];
    const sd = -(x - t.x[bi]) * t.tz[bi] + (z - t.z[bi]) * t.tx[bi],
      lim = t.hw + (sd < 0 ? t.rl[bi] : t.rr[bi]);
    const r = this._r;
    r.h = hS / wS;
    r.d = Math.sqrt(bd);
    r.i = bi;
    r.sd = sd;
    r.edge = Math.abs(sd) - lim;
    r.out = r.d - lim;
    return r;
  }
  h(x, z, r = this.near(x, z)) {
    const f = smooth(8, 260, r.out),
      th = this.th;
    const hill = (fbm2(x * th.freq + 40, z * th.freq + 11, 4) - 0.46) * 2.0 * th.amp,
      big = (fbm2(x / 1500 + 7, z / 1500 + 3, 3) - 0.45) * th.amp * 1.5 * smooth(150, 900, r.out);
    return (
      r.h -
      0.3 -
      0.02 * Math.max(0, Math.min(r.out, 30)) +
      f * hill +
      big +
      smooth(2, 26, r.out) * (fbm2(x / 45, z / 45, 2) - 0.5) * 1.6 -
      (th.water ? smooth(55, 135, r.out + fbm2(x / 170, z / 170, 3) * 90 - 45) * 9 : 0)
    );
  }
}

export function buildLand(track, theme, land) {
  const group = new T.Group(),
    mat = groundMaterial(theme, track),
    t = track,
    n = t.n,
    hw = t.hw;
  group.userData.mat = mat;
  const wear = new Float32Array(n),
    prof = t.speedProfile();
  for (let i = 0; i < n; i++) {
    const a = (prof[(i + 6) % n] ** 2 - prof[(i - 6 + n) % n] ** 2) / (24 * t.ds) / 9.81;
    wear[i] = Math.min(1, 0.28 + Math.abs(t.kl[i]) * 24 + Math.max(0, -a) * 0.55 + Math.max(0, a) * 0.35);
  }
  const ws = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (let j = -12; j <= 12; j++) s += wear[(i + j + n) % n];
    ws[i] = s / 25;
  }
  const parts = [],
    mk = () => ({ p: [], g: [], h: [], k: [], ix: [] });
  const fin = b => {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(b.p, 3));
    g.setAttribute('aG', new T.Float32BufferAttribute(b.g, 4));
    g.setAttribute('aH', new T.Float32BufferAttribute(b.h, 4));
    g.setAttribute('aK', new T.Float32BufferAttribute(b.k, 2));
    g.setIndex(b.ix);
    g.computeVertexNormals();
    g.computeBoundingSphere();
    if (b.far) g.far = b.far;
    parts.push(g);
  };
  const CH = 64,
    o = {},
    chunks = Math.ceil(n / CH);
  // does this edge of the road hang over the other road, where the lap crosses itself?
  const low = t.over && t.at(t.over[0], 0, {}),
    deck = (i, d) => {
      if (!low || Math.abs(i * t.ds - t.over[1]) > 40) return false;
      const q = t.at(i * t.ds, d, {});
      return Math.abs(-(q.x - low.x) * low.tz + (q.z - low.z) * low.tx) < hw + 3.4;
    };
  const skirt = (i, sd) => {
    // outer edge positions and heights beyond the barrier
    const lim = hw + (sd < 0 ? t.rl[i] : t.rr[i]),
      r = [];
    const b0 = t.at(i * t.ds, sd * lim, {});
    let base = b0.y;
    const tight = t.k[i] * sd > 0 ? Math.max(0, 0.92 / Math.abs(t.k[i]) - lim) : 99;
    // on a bridge the ground stops at the edge of the deck
    if (deck(i, sd * lim)) {
      for (const [e, y] of [
        [0.02, 0],
        [0.03, 0.4],
        [0.04, 0.8],
        [0.05, 1.1],
      ]) {
        const q = t.at(i * t.ds, sd * (lim + e), {});
        q.y = base - y;
        q.lat = sd * (lim + 2.5);
        r.push(q);
      }
      return r;
    }
    // where another part of the circuit runs close by, stop half-way to it, so that both banks meet there
    const alien = e => {
      const q = t.at(i * t.ds, sd * (lim + e), {}),
        j = Math.abs(land.near(q.x, q.z).i - i);
      return Math.min(j, n - j) * t.ds > 90;
    };
    let reach = 40;
    if (tight > 40 && alien(40)) {
      let a = 0;
      for (let k = 0; k < 5; k++) {
        const m = (a + reach) / 2;
        alien(m) ? (reach = m) : (a = m);
      }
      reach = a + 1.6;
    }
    for (const e0 of [2.5, 9, 22, 40]) {
      const e = Math.min(e0, reach),
        q = t.at(i * t.ds, sd * (lim + Math.min(e, tight)), {});
      const nr = land.near(q.x, q.z),
        H = land.h(q.x, q.z, nr),
        f = smooth(0, Math.min(26, reach), e);
      q.y =
        (base - 0.05) * (1 - f) +
        H * f +
        (e > 30 ? -0.9 : 0.08) -
        (reach === 40 && nr.edge < e - 3 && nr.i !== i && nr.out < e - 4 ? 1.4 : 0);
      q.lat = sd * (lim + e);
      r.push(q);
    }
    return r;
  };
  for (let c = 0; c < chunks; c++) {
    const b = mk(),
      a0 = c * CH,
      a1 = Math.min(n, a0 + CH);
    let W = 0;
    for (let ii = a0; ii <= a1; ii++) {
      const i = ii % n,
        s = ii * t.ds,
        row = [];
      const sk0 = skirt(i, -1).reverse(),
        sk1 = skirt(i, 1);
      for (const q of sk0) row.push([q.x, q.y, q.z, q.lat]);
      const Ld = [hw + t.rl[i], hw + t.rl[i] * 0.62, hw + Math.min(t.rl[i] * 0.3, 4.5), hw + Math.min(1.35, t.rl[i] * 0.12)],
        Rd = [hw + t.rr[i], hw + t.rr[i] * 0.62, hw + Math.min(t.rr[i] * 0.3, 4.5), hw + Math.min(1.35, t.rr[i] * 0.12)];
      for (const d of [-Ld[0], -Ld[1], -Ld[2], -Ld[3], -hw, -hw / 2, 0, hw / 2, hw, Rd[3], Rd[2], Rd[1], Rd[0]]) {
        t.at(s, d, o);
        let y = o.y;
        if (Math.abs(d) > hw && t.hasKerb(s, d)) y -= Track.kerbH(Math.abs(d) - hw) + 0.012;
        row.push([o.x, y, o.z, d]);
      }
      for (const q of sk1) row.push([q.x, q.y, q.z, q.lat]);
      W = row.length;
      for (const q of row) {
        b.p.push(q[0], q[1], q[2]);
        b.g.push(q[3], s, t.off[i], ws[i]);
        b.h.push(t.rl[i], t.rr[i], t.tl[i], t.tr[i]);
        b.k.push(0, 0);
      }
    }
    // Far away a row every few metres is enough. Where the lap crosses itself the bridge needs them all
    const strip = step => {
        const ix = [];
        for (let r = 0; r < a1 - a0; r += step)
          for (let j = 0; j < W - 1; j++) {
            const p = r * W + j,
              q = Math.min(r + step, a1 - a0) * W + j;
            ix.push(p, p + 1, q, p + 1, q + 1, q);
          }
        return ix;
      },
      whole = low && a1 * t.ds > t.over[1] - 60 && a0 * t.ds < t.over[1] + 60;
    b.ix = strip(1);
    const strips = b.ix.length;
    // kerbs
    const prf = [
      [0, 0.0],
      [0.3, 0.026],
      [0.65, 0.046],
      [1.0, 0.055],
      [1.3, -0.02],
    ];
    for (const sd of [-1, 1]) {
      let prev = -1;
      for (let ii = a0; ii <= a1; ii++) {
        const i = ii % n;
        if (!(t.kb[i] & (sd < 0 ? 1 : 2))) {
          prev = -1;
          continue;
        }
        const st = b.p.length / 3;
        const s = ii * t.ds,
          end = !(t.kb[(i + 1) % n] & (sd < 0 ? 1 : 2)) || !(t.kb[(i + n - 1) % n] & (sd < 0 ? 1 : 2));
        for (const [e1, h] of prf) {
          const e = end ? e1 * 0.22 : e1;
          t.at(s, sd * hw, o);
          const y = o.y;
          t.at(s, sd * (hw + e), o);
          b.p.push(o.x, y - t.bank[i] * sd * e * 0.55 + (end ? h * 0.1 : h), o.z);
          b.g.push(sd * (hw + e), s, t.off[i], ws[i]);
          b.h.push(0, 0, 0, 0);
          b.k.push(1, e);
        }
        if (prev >= 0)
          for (let j = 0; j < 4; j++) {
            const p = prev + j,
              q = st + j;
            sd > 0 ? b.ix.push(p, p + 1, q, p + 1, q + 1, q) : b.ix.push(p, q, p + 1, p + 1, q, q + 1);
          }
        prev = st;
      }
    }
    // start line and grid boxes
    const paint = (s0, s1, d0, d1) => {
      const st = b.p.length / 3;
      for (const [s, d] of [
        [s0, d0],
        [s0, d1],
        [s1, d0],
        [s1, d1],
      ]) {
        t.at(s, d, o);
        b.p.push(o.x, o.y + 0.012, o.z);
        b.g.push(d, s, 0, 0);
        b.h.push(0, 0, 0, 0);
        b.k.push(2, 0);
      }
      b.ix.push(st, st + 1, st + 2, st + 1, st + 3, st + 2);
    };
    if (c === 0) paint(-0.3, 0.3, -hw, hw);
    if (c === chunks - 1)
      for (let i = 0; i < 24; i++) {
        const g = gridSlot(i, t),
          s = g.s + t.len + 1.3,
          d = g.d;
        paint(s, s + 0.12, d - 0.75, d + 0.75);
        paint(s - 1.4, s, d - 0.75, d - 0.63);
        paint(s - 1.4, s, d + 0.63, d + 0.75);
      }
    // each simpler strip is used from where it is less than a pixel off
    if (!whole) {
      const P = b.p,
        off = step => {
          let e = 0;
          for (let r = 0; r <= a1 - a0; r++) {
            const lo = r - (r % step),
              hi = Math.min(lo + step, a1 - a0),
              f = hi > lo ? (r - lo) / (hi - lo) : 0;
            for (let j = 4; j < W - 4; j++) {
              let q = 0;
              for (let k = 0; k < 3; k++)
                q += (P[(r * W + j) * 3 + k] - P[(lo * W + j) * 3 + k] * (1 - f) - P[(hi * W + j) * 3 + k] * f) ** 2;
              e = Math.max(e, q);
            }
          }
          return Math.sqrt(e);
        };
      let m = 40;
      b.far = [2, 4, 8].map(k => [(m = Math.max(m, off(k) * 1100)), strip(k).concat(b.ix.slice(strips))]);
    }
    fin(b);
  }
  // the land beyond, as a grid that dips under the strips above
  const [x0, x1, z0, z1] = land.box,
    pad = 900,
    cell = 24,
    X0 = x0 - pad,
    Z0 = z0 - pad,
    nx = Math.ceil((x1 - x0 + 2 * pad) / cell),
    nz = Math.ceil((z1 - z0 + 2 * pad) / cell),
    H = new Float32Array((nx + 1) * (nz + 1));
  for (let j = 0; j <= nz; j++)
    for (let i = 0; i <= nx; i++) {
      const x = X0 + i * cell,
        z = Z0 + j * cell,
        r = land.near(x, z);
      H[j * (nx + 1) + i] = land.h(x, z, r) - (r.out < 14 ? 5 : 0) - (low && Math.hypot(x - low.x, z - low.z) < 55 ? 7 : 0);
    }
  land.grid = { X0, Z0, nx, nz, cell, H };
  const TC = 16;
  for (let cj = 0; cj < nz; cj += TC)
    for (let ci = 0; ci < nx; ci += TC) {
      const b = mk(),
        w = Math.min(TC, nx - ci),
        h = Math.min(TC, nz - cj);
      for (let j = 0; j <= h; j++)
        for (let i = 0; i <= w; i++) {
          const x = X0 + (ci + i) * cell,
            z = Z0 + (cj + j) * cell;
          b.p.push(x, H[(cj + j) * (nx + 1) + ci + i], z);
          b.g.push(999, 0, 0, 0);
          b.h.push(0, 0, 0, 0);
          b.k.push(3, 0);
        }
      for (let j = 0; j < h; j++)
        for (let i = 0; i < w; i++) {
          const p = j * (w + 1) + i,
            q = p + w + 1;
          b.ix.push(p, q, p + 1, p + 1, q, q + 1);
        }
      fin(b);
    }
  group.add(new Pack(parts, mat));
  if (theme.water) {
    const w = new T.Mesh(new T.PlaneGeometry(16000, 16000).rotateX(-Math.PI / 2), waterMaterial());
    w.position.set((x0 + x1) / 2, theme.water, (z0 + z1) / 2);
    w.renderOrder = 40;
    group.add(w);
  }
  return group;
}
const waterMaterial = () =>
  new T.ShaderMaterial({
    uniforms: U,
    vertexShader: `varying vec3 vW; void main(){ vW=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.); }`,
    fragmentShader: `precision highp float; ${LIGHT} uniform sampler2D uNoi; varying vec3 vW; void main(){ vec3 t=vW-cameraPosition; float D=length(t); t/=D; vec2 q=vW.xz; vec2 r=(texture2D(uNoi,q*.021+uTime*.012).rg+texture2D(uNoi,q.yx*.053-uTime*.017).gr-1.)*.16/(1.+D*.004); vec3 n=normalize(vec3(r.x,1.,r.y)); float f=.03+.97*pow(clamp(1.-dot(n,-t),0.,1.),5.); vec3 R=reflect(t,n); R.y=abs(R.y); vec3 c=mix(vec3(.018,.045,.05)*uSky*2.,skyRefl(R),f)+uSunCol*pow(max(dot(R,uSun),0.),220.)*1.6; c=haze(c,t,D*.6); gl_FragColor=vec4(c,1.); ${OUT} }`,
  });
export function gridSlot(i, t) {
  const row = (i / 3) | 0,
    col = i % 3,
    pole = t.lerp(t.off, 0) >= 0 ? 1 : -1;
  return { s: -9 - row * 9 - col * 3, d: pole * (1 - col) * Math.min(3.6, t.hw * 0.55) };
}
