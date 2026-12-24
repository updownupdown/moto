// Draws a bike and rider: team colours, painted panels, sky reflections and a projected shadow.
import { MAKES } from '../makes.js';
import * as T from '../../vendor/three.min.js';
import { U, LIGHT, HEAT, DRIFT, PICTURE, OUT, lin } from './common.js';
import { buildBike, buildGlass, NB } from './bikemesh.js';
import { VISOR } from './ridermesh.js';
import { makePose, poseBike, poseLoose } from './pose.js';
import { store } from '../store.js';
import * as look from './looks.js';
import { TOP } from '../classes.js';
const NO = 10;
const OCC = /* glsl */ `uniform vec4 uOc[${NO}]; uniform vec3 uSB; varying vec2 vA; varying vec3 vP;
void occl(vec3 q,vec3 n){ float a=1.,s=1.; for(int i=0;i<${NO};i++){ vec4 o=uOc[i]; vec3 d=o.xyz-q; float l=length(d), f=smoothstep(o.w*.92,o.w*1.35,l); a*=1.-f*min(.75,max(0.,dot(n,d)/l+.25)*o.w*o.w/(l*l)*.95); float t=dot(d,uSB); if(t>0.){ float h=length(d-uSB*t); s*=mix(1.,smoothstep(o.w*.55,o.w*1.12,h),f); } } vA=vec2(a,s); }
`;
const VERT = /* glsl */ `uniform mat4 uB[${NB}]; attribute vec4 aC; attribute vec2 aM; attribute vec3 aB; varying vec4 vC; varying vec2 vM,vU; varying vec3 vN,vW; varying float vY;
void main(){ mat4 b0=uB[int(aB.x+.5)], b1=uB[int(aB.y+.5)]; HEAD vec4 p=vec4(position,1.); vec3 q=mix((b0*p).xyz,(b1*p).xyz,aB.z); vec3 n=mix(mat3(b0)*normal,mat3(b1)*normal,aB.z); vY=q.y;
`;
const mainMat = () =>
  new T.ShaderMaterial({
    side: T.DoubleSide,
    vertexShader:
      OCC +
      // seen from the helmet, head and torso are left out of the picture but keep their shadow
      ('uniform float uNoHead,uTime; ' + HEAT + VERT).replace(
        'HEAD',
        'if(uNoHead>.5){ if(abs(aB.x-5.)<1.5) b0*=0.; if(abs(aB.y-5.)<1.5) b1*=0.; }',
      ) +
      `occl(q,normalize(n)); vP=position; vC=aC; vM=aM; vU=uv; vN=mat3(modelMatrix)*n; vW=(modelMatrix*vec4(q,1.)).xyz; gl_Position=hot(projectionMatrix*viewMatrix*vec4(vW,1.),vW); }`,
    fragmentShader: !look.real
      ? look.bikes
      : /* glsl */ `precision highp float; ${LIGHT} uniform sampler2D uLiv; uniform vec3 uPal[7]; uniform float uTread,uHeat,uBrakeL,uCock,uShade,uMet,uFoot; uniform vec3 uBand; varying vec4 vC; varying vec2 vM,vU; varying vec3 vN,vW,vP; varying vec2 vA; varying float vY; uniform sampler2D uNoi,uTurf; uniform float uCloud,uLean; uniform vec4 uMast[6]; ${DRIFT} ${PICTURE}
// what polished paint reflects: clouds above, a ragged line of trees and stands around, and the road running by underneath
vec3 world(vec3 r,float ro,float D){ vec3 c=skyRefl(r);
#ifdef PLAIN
  return c;
#else
  if(ro>.6||D>24.||uLean>.5) return c; vec3 w=c;
  if(r.y>0.) w=mirror(r);
  float az=atan(r.z,r.x), sl=dot(vW.xz,vec2(-r.z,r.x))*.006, th=.05+.24*textureLod(uNoi,vec2(az*.62+sl,.31),2.).g*(.5+textureLod(uNoi,vec2(az*2.7+sl*3.,.77),1.).r);
  float e=.02+ro*.12; w=mix((uGnd*.55+vec3(.012,.02,.01)),w,smoothstep(th-e,th+e,r.y));
  if(r.y<.05){ float h=max(vW.y-uFoot,.05), k=min(h/max(-r.y,.02),14.); vec2 g=vW.xz+r.xz*k; float q=textureLod(uNoi,g*.09,1.5).g; w=mix(w,(uSunCol*max(uSun.y,.1)*.8+uSky)*(.055+.09*q),smoothstep(.05,-.05,r.y)); }
  return mix(w,c,smoothstep(12.,24.,D));
#endif
}
// creases of leather, by formula: any stored picture shows its pixels once light runs across the slopes
float creases(vec3 p){ float a=sin(p.x*41.+p.z*19.+1.5*sin(p.y*27.+p.z*21.)), b=sin(p.y*67.-p.x*23.+1.3*sin(p.z*47.+p.x*33.)), c=sin(p.z*88.+p.y*52.+1.1*sin(p.x*71.+p.y*39.)); a=.5+.5*a; b=.5+.5*b; c=.5+.5*c; return .46*a*a+.34*b*b+.20*c; }
void main(){
#ifdef GHOST
 vec2 gq=floor(gl_FragCoord.xy); if(mod(gq.x+gq.y,2.)<.5||mod(gq.x+floor(gq.y*.5),2.)<.5) discard;
#endif
 vec3 t=vW-cameraPosition; float D=length(t); t/=D; vec3 n=normalize(vN); if(!gl_FrontFacing) n=-n; vec3 a=vC.rgb; float cloth=0.; float rub=0.; bool inside=!gl_FrontFacing&&vC.a>8.5&&vM.x<.4; float ro=vM.x,me=vM.y;
  if(inside){ a=vec3(.016); ro=.8; me=0.; } else if(vC.a>8.5){ vec4 L=texture2D(uLiv,vU); a=L.rgb; if(ro<.4&&vP.x>.66){ vec2 q=vec2(-vP.z/.1,(vP.y-.85)/.062); float e=dot(q,q); if(e<1.1) a=mix(a,textureLod(uLiv,vec2((192.+q.x*40.)/1024.,1.-(294.-q.y*36.)/512.),0.).rgb,1.-smoothstep(.94,1.02,e)); } if(ro<.4&&vP.x>.56){ float k=(1.-smoothstep(-.005,.005,vP.y-.70-max(0.,vP.x-.7)*.42))*smoothstep(.56,.60,vP.x-max(0.,.74-vP.y)); a=mix(a,vec3(.022),k); me*=1.-k; ro=mix(ro,.32,k); } if(uCock>.5&&ro<.4&&vP.x>.28&&vP.y>.93){ float b=1.-smoothstep(.62,.63,vP.x); a=mix(a,vec3(.014),b); ro=mix(ro,.85,b); } if(ro<.4){ me=max(me,uMet*.85); ro=mix(ro,.24,uMet); } } else if(vC.a>.5) a=uPal[int(vC.a+.5)];
  if(vC.a<3.5&&vP.y<.67&&(abs(vC.r-.0151)<.0036&&abs(ro-.76)<.05||vC.a>2.5)){ // tyres: a coloured band and lettering for the compound, a polished crown, shoulders torn grey by the road
    bool fr=vP.x>0.; vec2 q=vP.xy-(fr?vec2(.735,.3):vec2(-.715,.325)); float R=fr?.3:.325, w=fr?.058:.097, r=length(q), z=abs(vP.z)/w, inn=R-w;
    float fast=clamp(uSpeed*.05,0.,1.), th=atan(q.y,q.x)/6.28318;
    if(vC.a>2.5){ if(abs(r-inn)<.05) a=uBand; }
    else if(r<inn+w*.17){ float u=fract((vP.z>0.?-th:th)*4.)*3.-1., v=(r-.219)/(fr?.027:.022), tx=0.;
      if(u>0.&&u<1.&&v>0.&&v<1.) tx=textureLod(uLiv,vec2((54.-v*46.)/1024.,(8.+u*240.)/512.),clamp(log2(D*.55),0.,4.)).r;
      a=mix(a,uBand*.9,mix(tx,.10,fast)); }
    else { rub=1.; float sh=smoothstep(.30,.62,z)*(1.-smoothstep(.93,1.,z)), g1=texture2D(uNoi,vec2(z*1.7,abs(th)*mix(3.,.02,fast))).b, g2=texture2D(uNoi,vec2(z*5.,abs(th)*mix(21.,.05,fast))).r;
      float g3=texture2D(uTurf,vec2(z*1.3,abs(th)*mix(9.,.03,fast))).g, tear=smoothstep(.52,.62,z+(g2-.5)*.16)*(1.-smoothstep(.70,.82,z+(g1-.5)*.12)); a=mix(vec3(.035,.0348,.036)*(.6+.8*g3),vec3(.076,.074,.074),sh*(.35+.8*g1)*(.45+.4*g2+.45*g3)); a+=vec3(.026,.025,.024)*tear*(.4+g3); ro=mix(.50,.88,sh); rub=1.+1.6*(1.-smoothstep(.1,.42,z));
      if(uTread>.5){ float zz=z*1.05, q=abs(fract(th*24.-zz*1.6)-.5)*2., fq=fwidth(th*24.-zz*1.6)*2., bar=smoothstep(.76-min(fq,.4),.8+min(fq,.4),q)*step(.08,z), ring=max(1.-smoothstep(.035,.06+fwidth(z),abs(z-.26)),1.-smoothstep(.035,.06+fwidth(z),abs(z-.62)));
        float cut=max(mix(bar,.22,fast),ring*.8)*(1.-smoothstep(.93,1.,z)); a*=1.-.8*cut; ro=mix(ro,.95,cut); rub*=1.-.7*cut; } } }
  if(uCock>.5&&vC.a<.5&&vP.x>.16&&vP.x<.72&&vP.y<.915&&abs(vP.z)<.17){ a*=.22; me*=.3; ro=max(ro,.7); }
  if(vC.a<.5&&abs(vC.r-.10)<.002){ // carbon brake discs: dark, polished in rings by the pads, with a row of holes that blurs as they spin
    bool fr=vP.x>0.; vec2 q=vP.xy-(fr?vec2(.735,.3):vec2(-.715,.325)); float r=length(q), R=fr?.165:.112, f=(r-(fr?.105:.07))/(R-(fr?.105:.07)), fast=clamp(uSpeed*.05,0.,1.);
    float ring=textureLod(uNoi,vec2(r*9.,.37),0.).r, h=abs(fract(atan(q.y,q.x)/6.28318*(fr?22.:16.))-.5)*2.; a=vec3(.047,.047,.05)*(.65+.8*ring);
    float hole=(1.-smoothstep(.2,.3,length(vec2((1.-h)*(fr?.6:.55),(f-.17)*1.6)))); a*=1.-mix(hole,.3*step(f,.36),fast)*.85; ro=mix(.34,.5,ring); me=.25; }
  float rib=0.; if(vU.x>1.5&&vC.a>3.5&&vC.a<8.5){ // sleeves and legs: side stripe, ribbed stretch panels, stitched seams. vU = along the limb, around it (outer side .25)
    bool leg=vU.x>3.5; float f=vU.x-(leg?4.:2.), v=vU.y, wf=fwidth(f)*1.2+.002, wv=fwidth(v)*1.2+.004, o=abs(v-.25), in1=abs(v-.75), bk=leg?abs(v-.5):min(v,1.-v);
    #define BND(x,a) (1.-smoothstep((a)-wv,(a)+wv,x))
    #define RNG(a,b) (smoothstep((a)-wf,(a)+wf,f)*(1.-smoothstep((b)-wf,(b)+wf,f)))
    float st=leg?BND(o,.035+.05*smoothstep(.10,.44,f))*RNG(.05,.45):BND(o,.05-.03*smoothstep(.3,.9,f))*RNG(.33,.90);
    float s2=max(leg?BND(bk,.12)*RNG(.40,.60):BND(bk,.13)*RNG(.40,.62),BND(in1,.10)*RNG(leg?.02:.0,.40)); float fade=1.-smoothstep(.25,.8,fwidth(f)*(leg?46.:58.)); rib=s2*fade*sin(f*(leg?289.:364.));
    float sm=max(max(BND(abs(v-.42),.004),BND(abs(v-.08),.004)),max(BND(abs(o-(leg?.035+.05*smoothstep(.10,.44,f):.05-.03*smoothstep(.3,.9,f))),.003)*st,0.));
    a=mix(a,uPal[3],st); a=mix(a,mix(uPal[5]*.45,vec3(.02),.6),s2); a*=1.-.45*sm*(1.-s2)*smoothstep(7.,3.,D); a*=1.+.35*rib; ro=mix(ro,.7,s2); }
  if((vC.a>3.5&&vC.a<8.5)||(vC.a>8.5&&ro>.4&&uCock<.5)){ cloth=1.; // leather: soft creases and seams
    float h=creases(vP); vec3 dx=dFdx(vW),dy=dFdy(vW); vec3 r1=cross(dy,n),r2=cross(n,dx); float dt=dot(dx,r1); vec3 gr=(dFdx(h)*r1+dFdy(h)*r2)*sign(dt); n=normalize((abs(dt)+1e-9)*n-gr*.011*smoothstep(.013,.004,length(fwidth(vP)))); float gn=texture2D(uTurf,vec2(vP.x+vP.z,vP.y+vP.z*.6)*7.).g; a*=(.78+.30*smoothstep(.05,.7,h))*(.90+.20*gn); ro=clamp(ro+(gn-.5)*.10-.08*smoothstep(.55,.9,h),.12,1.); }
  if(uCock>.5&&vC.a>3.5&&vC.a<8.5) ro=max(ro,.82);
  // rain soaks the leather darker and leaves a wet shine on whatever faces the sky
  if(uWet>.01){ float up=uWet*(.35+.65*smoothstep(-.2,.7,n.y)); if(cloth>.5){ a*=1.-.22*uWet; ro=mix(ro,ro*.42+.03,up); } else if(ro>.3&&rub<.5&&!inside) ro=mix(ro,ro*.6,up); }
  if(vC.a<.5&&me<.6&&!inside&&uCock<.5) a+=vec3(.022,.022,.0235)*(1.-smoothstep(.0,.06,a.g)); // black plastic, carbon and rubber are really a dark grey
  float ao=mix(.50,1.,smoothstep(.0,.75,vY))*mix(.72,1.,smoothstep(-1.,.35,n.y))*vA.x; float L=lamps(vW), nl=(uNight>.5?.3+.7*max(dot(n,uSun),0.):max(dot(n,uSun),0.))*L*vA.y*(1.-.82*uShade)*drift(vW.xz), nv=max(dot(n,-t),0.001); vec3 r=reflect(t,n);
  // sunlight thrown up by the road reaches the belly of the bike, the forks and the inside of a knee
  vec3 bounce=uSunCol*max(uSun.y,.08)*(.5-.5*n.y)*(1.15-.75*smoothstep(.1,1.3,vY))*mix(.30,.16,min(1.,uWet))*(uNight>.5?.5*L:1.-.7*uShade)*(.5+.5*vA.x);
  vec3 F0=mix(vec3(vC.a>8.5&&ro<.4?.17:.04+.03*rub),a,me); float gl=1.-ro; vec3 F=F0+(max(vec3(gl),F0)-F0)*pow(max(1.-nv,0.),5.); vec3 h=normalize(uSun-t); float al=ro*ro+.003, nh=max(dot(n,h),0.), dd=nh*nh*(al*al-1.)+1.; float sp=al*al/(3.14159*dd*dd)*.25/max(.12,nv*.7+.3);
  vec3 env=mix(world(r,ro,D),ambient(r)*.8,smoothstep(.15,.75,ro)); env=mix(env,vec3(dot(env,vec3(.25,.6,.15)))*vec3(.96,1.,1.05),min(rub,1.)*.85); vec3 c=a*(1.-me)*(uSunCol*nl*.95+ambient(n)*ao*dim(L)+bounce)+env*F*ao+uSunCol*nl*min(sp,14.)*F;
  // at night every lamp overhead runs along the tank and the visor as a hard bright spot
  if(uNight>.5&&ro<.6&&D<40.) for(int i=0;i<4;i++){ vec3 l=uMast[i].xyz-vW; float ll=dot(l,l); l*=inversesqrt(ll); float q=max(dot(normalize(l-t),n),0.); float g=mix(900.,60.,smoothstep(.1,.6,ro)); c+=uSunCol*F*uMast[i].w*vA.y*(pow(q,g)*mix(26.,3.,smoothstep(.1,.6,ro))+pow(q,g*.08)*.5)/(1.+ll*.0006); }
  if(uHeat>.01&&vC.a<.5&&abs(vC.r-.10)<.002) c+=vec3(3.2,.55,.06)*uHeat*uHeat*(.035+.9*uNight); if(vC.a<.5&&vC.r>.88&&vC.g<.06) c+=vec3(1.6,.05,.02)*uBrakeL;
  c=haze(c,t,D);
#ifdef GLASS
 float f5=pow(max(1.-nv,0.),3.); c=vec3(.012)+env*(.05+.5*f5)+uSunCol*nl*min(sp,14.)*.06; gl_FragColor=vec4(c,mix(.30,.80,f5)*(1.-.78*uCock)); ${OUT} return;
#endif
 gl_FragColor=vec4(c,1.); ${OUT} }`,
  });
const shadowMat = () =>
  new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -6,
    polygonOffsetUnits: -20,
    stencilWrite: true,
    stencilFunc: T.EqualStencilFunc,
    stencilRef: 0,
    stencilZPass: T.IncrementStencilOp,
    vertexShader:
      VERT.replace('HEAD', '') +
      `vec3 w=(modelMatrix*vec4(q,1.)).xyz; float k=(dot(w,uPl.xyz)-uPl.w)/max(.2,dot(uSun,uPl.xyz)); k=max(k,0.); vW=w-uSun*k; vK=k; gl_Position=projectionMatrix*viewMatrix*vec4(vW+uPl.xyz*.015,1.); gl_Position.z-=.075/max(gl_Position.w,.5); }`, // nudged towards the eye, so that it also falls across raised kerbs
    fragmentShader: `precision highp float; uniform float uSh; varying float vK; varying vec3 vW; void main(){ gl_FragColor=vec4(.01,.012,.02,uSh); }`,
  });
// The bike seen in a wet road: every point is mirrored in the ground, then drawn where the line of sight meets the tarmac. A trace of the
// true distance stays in the depth so that near parts cover far ones; a first pass writes only that depth.
const mirrorMat = first =>
  new T.ShaderMaterial({
    transparent: true,
    colorWrite: !first,
    depthWrite: first,
    side: T.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -16,
    vertexShader:
      'uniform vec4 uPl; varying float vK;\n' +
      VERT.replace('HEAD', '') +
      `vec3 w=(modelMatrix*vec4(q,1.)).xyz; float h=max(dot(w,uPl.xyz)-uPl.w,.0); vec3 m=w-uPl.xyz*(2.*h), r=m-cameraPosition; float t=(uPl.w+.012-dot(cameraPosition,uPl.xyz))/min(-.02,dot(r,uPl.xyz)); t=clamp(t,0.,1.);
 vC=aC; vM=aM; vU=uv; vN=mat3(modelMatrix)*n; vK=h; vW=cameraPosition+r*t; gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.); gl_Position.z+=(clamp(length(r)-length(modelMatrix[3].xyz-cameraPosition),-3.,3.)-3.)*.008/max(gl_Position.w,.5); }`,
    fragmentShader: /* glsl */ `precision highp float; ${LIGHT} uniform sampler2D uLiv,uNoi; uniform vec3 uPal[7]; uniform float uBrakeL; varying vec4 vC; varying vec2 vM,vU; varying vec3 vN,vW; varying float vY,vK;
void main(){ vec3 t=vW-cameraPosition; float D=length(t); t/=D; vec3 n=normalize(vN); if(dot(n,t)>0.) n=-n; vec3 a=vC.a>8.5?texture2D(uLiv,vU,2.).rgb:vC.a>.5?uPal[int(vC.a+.5)]:vC.rgb;
 vec3 c=a*(uSunCol*max(dot(n,uSun),0.)*.6+ambient(n)); if(vC.a<.5&&vC.r>.88&&vC.g<.06) c+=vec3(2.4,.08,.03)*uBrakeL;
 float mac=texture2D(uNoi,vW.xz*.011).g*.6+textureLod(uNoi,vW.xz*.0023+.4,1.).r*.5, pud=smoothstep(.62-.25*uWet,.80,mac), rip=texture2D(uNoi,vW.xz*vec2(.31,.23)+uTime*.02).r;
 float g=1.-max(-t.y,0.), al=uWet*(1.-.85*uDry)*(.12+.30*g*g+.22*pud)*exp(-vK*.75)*(.65+.7*rip)*smoothstep(70.,30.,D);
 gl_FragColor=vec4(haze(c,t,D),clamp(al,0.,.75)); ${OUT} }`,
  });
const GLASS = {};
let GEO = {};
export const geometry = (q, wings = true, make = 'felsina') => {
  const k = make + q + (wings ? '' : 'n');
  if (!GEO[k]) {
    GEO[k] = buildBike(q, wings, make);
    GEO[k].userData.keep = true;
  }
  return GEO[k];
};
const dark = c => {
  const v = lin(c);
  return v.x * 0.3 + v.y * 0.6 + v.z * 0.1 < 0.2;
};
// mirror coatings that visors come in: blue, bronze, smoke, red and green
const COATS = ['#8a5a1e', '#5a5d64', '#3a62a0', '#7a2026', '#28694e'];
// The helmet's paint, unrolled: u runs around the head (the middle is the front), v from the rim to the crown.
function paintHelmet(g, team, s, a, ink) {
  const H = [640, 256, 384, 256],
    X = u => H[0] + u * H[2],
    Y = v => H[1] + (1 - v) * H[3],
    shape = (col, ...p) => {
      g.fillStyle = col;
      g.beginPath();
      p.forEach((q, i) =>
        q.length === 2
          ? g[i ? 'lineTo' : 'moveTo'](X(q[0]), Y(q[1]))
          : g.bezierCurveTo(X(q[0]), Y(q[1]), X(q[2]), Y(q[3]), X(q[4]), Y(q[5])),
      );
      g.fill();
    },
    both = (col, ...p) => {
      shape(col, ...p);
      shape(col, ...p.map(q => q.map((x, i) => (i % 2 ? x : 1 - x))));
    };
  g.save();
  g.beginPath();
  g.rect(...H);
  g.clip();
  g.fillStyle = team.helm || team.main;
  g.fillRect(...H);
  // crown and a sweep down behind the visor
  shape(
    s,
    [0, 0.74],
    [0.12, 0.8, 0.2, 0.62, 0.3, 0.64],
    [0.4, 0.68, 0.45, 0.72, 0.5, 0.72],
    [0.55, 0.72, 0.6, 0.68, 0.7, 0.64],
    [0.8, 0.62, 0.88, 0.8, 1, 0.74],
    [1, 1],
    [0, 1],
  );
  both(s, [0, 0.0], [0, 0.3], [0.08, 0.26, 0.16, 0.12, 0.3, 0.1], [0.38, 0.09, 0.42, 0.06, 0.44, 0]);
  both(
    a,
    [0, 0.3],
    [0.08, 0.26, 0.16, 0.12, 0.3, 0.1],
    [0.36, 0.093, 0.4, 0.07, 0.43, 0.03],
    [0.4, 0.1, 0.36, 0.13, 0.3, 0.14],
    [0.18, 0.16, 0.09, 0.31, 0, 0.345],
  );
  both(
    a,
    [0, 0.74],
    [0.12, 0.8, 0.2, 0.62, 0.3, 0.64],
    [0.4, 0.68, 0.45, 0.72, 0.5, 0.72],
    [0.5, 0.7],
    [0.45, 0.7, 0.4, 0.655, 0.3, 0.612],
    [0.2, 0.59, 0.11, 0.76, 0, 0.705],
  );
  g.fillStyle = team.ink2 || ink;
  g.font = 'italic 900 38px Arial';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  for (const u of [0.135, 0.865]) g.fillText(String(team.num), X(u), Y(0.42));
  // the seal around the visor, then the visor itself: a mirrored coating, darker towards the lower edge
  const edge = o => {
    g.beginPath();
    for (let k = 0; k <= 40; k++) {
      const t = k / 20 - 1;
      g.lineTo(X(0.5 + (t * (VISOR.half + o * 1.5)) / 6.283), Y(VISOR.high(t) + o));
    }
    for (let k = 40; k >= 0; k--) {
      const t = k / 20 - 1;
      g.lineTo(X(0.5 + (t * (VISOR.half + o * 1.5)) / 6.283), Y(VISOR.low(t) - o));
    }
    g.closePath();
  };
  g.fillStyle = '#08090b';
  edge(0.022);
  g.fill();
  edge(0);
  const q = g.createLinearGradient(0, Y(0.57), 0, Y(0.26)),
    tint = team.visor || COATS[(team.num || 0) % COATS.length];
  g.fillStyle = '#07090d';
  g.fill();
  q.addColorStop(0, tint);
  q.addColorStop(0.45, tint);
  q.addColorStop(1, 'rgba(8,10,14,.35)');
  g.fillStyle = q;
  g.fill();
  // intakes: a slot in the chin, one at each side of it, and two above the brow
  const slot = (u, v, w, h) => {
    g.fillStyle = '#060708';
    g.beginPath();
    g.roundRect(X(u) - w / 2, Y(v) - h / 2, w, h, h / 2);
    g.fill();
  };
  slot(0.48, 0.155, 11, 6);
  slot(0.52, 0.155, 11, 6);
  for (const d of [-1, 1]) {
    slot(0.5 + d * 0.1, 0.14, 15, 4);
    slot(0.5 + d * 0.055, 0.665, 14, 4);
    slot(0.5 + d * 0.38, 0.62, 16, 4);
  }
  g.restore();
}
export function liveryTexture(team, size = 1024) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size / 2;
  const g = c.getContext('2d');
  g.scale(size / 1024, size / 1024);
  const [m, s, a, ink] = [team.main, team.second, team.accent, team.ink || '#fff'];
  const side = flip => {
    g.save();
    if (flip) {
      g.translate(1024, 0);
      g.scale(-1, 1);
    } // draw with x to the right = front
    g.beginPath();
    g.rect(0, 0, 512, 256);
    g.clip();
    g.fillStyle = m;
    g.fillRect(0, 0, 512, 256);
    g.fillStyle = s;
    const pat = team.pattern || 0;
    if (pat === 0) {
      g.beginPath();
      g.moveTo(190, 256);
      g.lineTo(350, 120);
      g.lineTo(512, 78);
      g.lineTo(512, 0);
      g.lineTo(470, 40);
      g.lineTo(330, 88);
      g.lineTo(150, 256);
      g.fill();
      g.fillRect(0, 60, 130, 12);
      g.beginPath();
      g.moveTo(220, 256);
      g.lineTo(420, 150);
      g.lineTo(420, 256);
      g.fill();
      g.fillStyle = a;
      g.beginPath();
      g.moveTo(200, 256);
      g.lineTo(356, 128);
      g.lineTo(512, 88);
      g.lineTo(512, 78);
      g.lineTo(350, 120);
      g.lineTo(190, 256);
      g.fill();
    } else if (pat === 1) {
      g.beginPath();
      g.moveTo(0, 150);
      g.bezierCurveTo(200, 150, 260, 60, 512, 60);
      g.lineTo(512, 0);
      g.lineTo(0, 0);
      g.fill();
      g.fillStyle = a;
      g.lineWidth = 9;
      g.strokeStyle = a;
      g.beginPath();
      g.moveTo(0, 154);
      g.bezierCurveTo(200, 154, 260, 64, 512, 64);
      g.stroke();
    } else if (pat === 2) {
      for (let i = 0; i < 6; i++) {
        g.beginPath();
        const x = 200 + i * 44;
        g.moveTo(x, 256);
        g.lineTo(x + 26, 256);
        g.lineTo(x + 130, 60);
        g.lineTo(x + 104, 60);
        g.fill();
      }
      g.fillStyle = a;
      g.fillRect(0, 214, 512, 10);
    } else if (pat === 4) {
      // carbon weave with one bright edge
      for (let y = 0; y < 256; y += 8)
        for (let x = 0; x < 512; x += 8) {
          g.fillStyle = ((x + y) / 8) % 4 < 2 ? 'rgba(255,255,255,.055)' : 'rgba(0,0,0,.30)';
          g.fillRect(x, y, 8, 8);
        }
      g.fillStyle = a;
      g.beginPath();
      g.moveTo(170, 256);
      g.lineTo(340, 104);
      g.lineTo(512, 70);
      g.lineTo(512, 62);
      g.lineTo(334, 94);
      g.lineTo(150, 256);
      g.fill();
    } else if (pat === 5) {
      // driven rain
      for (let i = 0; i < 46; i++) {
        const x = (i * 83) % 560,
          y = (i * 47) % 250,
          l = 40 + ((i * 29) % 70);
        g.strokeStyle = i % 4 ? s : a;
        g.lineWidth = 2 + (i % 3) * 1.6;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x - l, y + l * 0.42);
        g.stroke();
      }
    } else if (pat === 6) {
      // outlines that glow in the dark
      g.beginPath();
      g.moveTo(190, 256);
      g.lineTo(350, 110);
      g.lineTo(512, 70);
      g.lineTo(512, 256);
      g.fill();
      g.strokeStyle = a;
      g.shadowColor = a;
      g.shadowBlur = 14;
      for (const [d, w] of [
        [0, 5],
        [22, 2.5],
      ]) {
        g.lineWidth = w;
        g.beginPath();
        g.moveTo(190 - d, 256);
        g.lineTo(350 - d, 110 - d * 0.6);
        g.lineTo(512, 70 - d);
        g.stroke();
      }
      g.shadowBlur = 0;
    } else if (pat === 7) {
      // a broad band with two pinstripes, as they used to paint them
      g.beginPath();
      g.moveTo(0, 96);
      g.bezierCurveTo(220, 96, 300, 60, 512, 40);
      g.lineTo(512, 96);
      g.bezierCurveTo(320, 118, 240, 150, 0, 150);
      g.fill();
      g.strokeStyle = a;
      g.lineWidth = 4;
      for (const d of [-9, 63]) {
        g.beginPath();
        g.moveTo(0, 96 + d);
        g.bezierCurveTo(220, 96 + d, 300, 60 + d, 512, 40 + d);
        g.stroke();
      }
    } else {
      g.fillRect(0, 128, 512, 128);
      g.fillStyle = a;
      g.fillRect(0, 120, 512, 12);
    }
    g.strokeStyle = 'rgba(8,9,11,.55)';
    g.lineWidth = 1.6;
    g.beginPath();
    g.moveTo(236, 256);
    g.lineTo(262, 150);
    g.lineTo(300, 96);
    g.lineTo(440, 66);
    g.moveTo(262, 150);
    g.lineTo(420, 160);
    g.moveTo(330, 256);
    g.lineTo(352, 160);
    g.stroke();
    g.fillStyle = 'rgba(6,7,9,.92)';
    for (const [x, y, w, h] of [
      [246, 116, 34, 8],
      [240, 130, 34, 8],
      [234, 144, 34, 8],
    ]) {
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + w, y - 6);
      g.lineTo(x + w - 5, y + h - 6);
      g.lineTo(x - 5, y + h);
      g.fill();
    }
    for (const [x, y] of [
      [270, 236],
      [318, 226],
      [404, 150],
      [300, 104],
      [430, 74],
      [262, 182],
    ]) {
      g.fillStyle = 'rgba(210,212,216,.9)';
      g.beginPath();
      g.arc(x, y, 2.2, 0, 7);
      g.fill();
    }
    {
      const q = g.createLinearGradient(0, 160, 0, 256);
      q.addColorStop(0, 'rgba(0,0,0,0)');
      q.addColorStop(1, 'rgba(0,0,0,.34)');
      g.fillStyle = q;
      g.fillRect(180, 160, 332, 96);
    }
    g.restore();
    const T0 = flip ? 512 : 0,
      X = x => T0 + (flip ? 512 - x : x); // text is upright on both sides
    const txt = (t, x, y, px, col, ang = 0, w = 900, edge = 0) => {
      g.save();
      g.translate(X(x), y);
      g.rotate(flip ? ang : -ang);
      g.fillStyle = col;
      g.font = `italic ${w} ${px}px Arial, sans-serif`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      if (edge) {
        g.strokeStyle = col;
        g.lineJoin = 'round';
        g.lineWidth = edge;
        g.strokeText(t, 0, 0);
      } else g.fillText(t, 0, 0);
      g.restore();
    };
    {
      g.font = 'italic 900 40px Arial, sans-serif';
      const w = g.measureText(team.sponsor).width;
      const px = Math.min(46, (40 * 168) / w);
      txt(team.sponsor, 312, 156, px, dark(ink) ? '#ffffff' : '#101116', -0.16, 900, 5); // an edge keeps it readable across stripes
      txt(team.sponsor, 312, 156, px, ink, -0.16);
    }
    txt((MAKES[team.make] || MAKES.felsina).name.toUpperCase(), 300, 187, 19, ink, -0.1);
    txt(team.sponsor2, 300, 238, 12, ink);
    txt(String(team.num), 80, 46, 34, ink, -0.1);
  };
  side(false);
  side(true);
  // top strip: x is across the bike, y runs nose (top of cell) to tail
  g.fillStyle = m;
  g.fillRect(0, 256, 384, 256);
  g.fillStyle = s;
  g.fillRect(150, 256, 84, 256);
  g.fillStyle = a;
  g.fillRect(144, 256, 7, 256);
  g.fillRect(233, 256, 7, 256);
  g.save();
  g.translate(192, 478);
  g.rotate(Math.PI);
  g.scale(1, 1);
  g.restore();
  g.fillStyle = ink;
  g.font = '900 30px Arial';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.save();
  g.translate(192, 470);
  g.scale(1.5, 0.8);
  g.fillText(String(team.num), 0, 0);
  g.restore();
  // lettering for the tyres, in the outer edge of the strip that no panel uses
  g.save();
  g.fillStyle = '#000';
  g.fillRect(0, 256, 62, 256);
  g.translate(31, 384);
  g.rotate(-Math.PI / 2);
  g.fillStyle = '#fff';
  g.font = 'italic 900 48px Arial, sans-serif';
  g.fillText('PARALLAX', 0, 2, 236);
  g.restore();
  // front number plate: the unused nose end of the strip, projected from the front in the shader
  g.save();
  g.fillStyle = team.plate || '#f4f2ea';
  g.fillRect(148, 256, 88, 76);
  g.fillStyle = team.plateInk || '#15161a';
  g.font = 'italic 900 50px Arial, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(String(team.num), 190, 287, 70);
  g.restore();
  // rider back
  const B = [384, 256, 256, 256];
  g.fillStyle = team.suit;
  g.fillRect(...B);
  g.fillStyle = team.suit2;
  g.beginPath();
  g.moveTo(B[0], B[1]);
  g.lineTo(B[0] + 256, B[1]);
  g.lineTo(B[0] + 256, B[1] + 74);
  g.lineTo(B[0] + 128, B[1] + 104);
  g.lineTo(B[0], B[1] + 74);
  g.fill();
  g.fillStyle = a;
  g.beginPath();
  g.moveTo(B[0], B[1] + 74);
  g.lineTo(B[0] + 128, B[1] + 104);
  g.lineTo(B[0] + 256, B[1] + 74);
  g.lineTo(B[0] + 256, B[1] + 84);
  g.lineTo(B[0] + 128, B[1] + 114);
  g.lineTo(B[0], B[1] + 84);
  g.fill();
  g.fillRect(B[0] + 40, B[1] + 170, 8, 86);
  g.fillRect(B[0] + 208, B[1] + 170, 8, 86);
  // a stretch panel across the small of the back, which opens as the rider crouches: ribbed, and stitched round
  {
    const [x, y, w, h] = [B[0] + 56, B[1] + 224, 144, 32];
    g.fillStyle = '#121317';
    g.fillRect(x, y, w, h);
    for (let i = 1; i < h; i += 5) {
      g.fillStyle = 'rgba(255,255,255,.17)';
      g.fillRect(x, y + i, w, 1.6);
      g.fillStyle = 'rgba(0,0,0,.5)';
      g.fillRect(x, y + i + 2.2, w, 1.4);
    }
    g.strokeStyle = 'rgba(0,0,0,.45)';
    g.lineWidth = 1.6;
    g.strokeRect(x - 3, y - 3, w + 6, h + 6);
  }
  // the seams between the panels of hide, pulled in along the spine
  g.strokeStyle = 'rgba(0,0,0,.3)';
  g.lineWidth = 1.5;
  g.beginPath();
  g.moveTo(B[0] + 52, B[1] + 90);
  g.quadraticCurveTo(B[0] + 62, B[1] + 160, B[0] + 48, B[1] + 256);
  g.moveTo(B[0] + 204, B[1] + 90);
  g.quadraticCurveTo(B[0] + 194, B[1] + 160, B[0] + 208, B[1] + 256);
  g.stroke();
  g.fillStyle = team.suitInk || '#fff';
  g.font = '900 74px Arial';
  g.fillText(String(team.num), B[0] + 128, B[1] + 160);
  {
    const nm = ((team.name === 'You' && store.tag) || team.name || '').toUpperCase();
    let px = 21;
    do g.font = `900 ${px--}px Arial`;
    while (g.measureText(nm).width > 128 && px > 9);
    g.fillText(nm, B[0] + 128, B[1] + 212);
  }
  // the sponsor's patch on the chest
  g.fillStyle = team.suit2;
  g.fillRect(0, 196, 122, 60);
  g.fillStyle = dark(team.suit2) ? '#fff' : '#101116';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = 'italic 900 24px Arial, sans-serif';
  g.fillText(team.sponsor, 60, 220, 104);
  g.font = 'italic 900 11px Arial, sans-serif';
  g.fillText(team.sponsor2, 60, 240, 90);
  paintHelmet(g, team, s, a, ink);
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = size > 600 ? 4 : 1;
  t.generateMipmaps = true;
  t.minFilter = T.LinearMipmapLinearFilter;
  return t;
}
// the marking on the sidewall tells the compound
const BAND = { soft: '#d8202a', medium: '#f0c21c', hard: '#e9e9e4', wet: '#2f7fe0' };
export class BikeView {
  constructor(team, { hero = false, ghost = false, spec = TOP, fine = false } = {}) {
    this.spec = spec;
    this.wings = spec === TOP;
    this.make = MAKES[team.make] ? team.make : 'felsina';
    this.pose = makePose();
    this.g = new T.Group();
    this.g.matrixAutoUpdate = false;
    const cv = v => {
      const c = lin(v);
      return c;
    };
    const u = {
      ...U,
      uB: { value: this.pose.m },
      uLiv: { value: liveryTexture(team, (hero ? 1024 : 512) * (fine ? 2 : 1)) },
      uPal: {
        value: [
          new T.Vector3(1, 1, 1),
          cv(team.main),
          cv(team.second),
          cv(team.accent),
          cv(team.suit),
          cv(team.suit2),
          cv(team.boot || '#1a1b1f'),
        ],
      },
      uHeat: { value: 0 },
      uBand: { value: lin(BAND.medium) },
      uTread: { value: 0 }, // rain tyres are cut with grooves
      uBrakeL: { value: 0 },
      uCock: { value: 0 },
      uMet: { value: team.metal || 0 },
      uFoot: { value: 0 }, // height of the road under the bike
      uNoHead: { value: 0 },
      uShade: { value: 0 },
      uPl: { value: new T.Vector4(0, 1, 0, 0) },
      uSh: { value: 0.5 },
      uOc: { value: Array.from({ length: NO }, () => new T.Vector4(0, -9, 0, 0.01)) },
      uSB: { value: new T.Vector3(0, 1, 0) },
    };
    this.u = u;
    const mm = mainMat();
    if (ghost) mm.defines = { GHOST: 1 };
    mm.uniforms = u;
    const sm = shadowMat();
    sm.vertexShader = 'uniform vec4 uPl; uniform vec3 uSun; varying float vK;\n' + sm.vertexShader;
    sm.uniforms = u;
    this.mesh = new T.Mesh(geometry(hero ? 1 : 0.5, this.wings, this.make), mm);
    this.mesh.renderOrder = -2; // first of all, so that the road behind the bikes is never worked out
    this.sh = new T.Mesh(geometry(hero ? 0.5 : 0.25, this.wings, this.make), sm);
    this.sh.renderOrder = 8;
    this.mir = [true, false].map(first => {
      const rm = mirrorMat(first);
      rm.uniforms = u;
      const m = new T.Mesh(geometry(hero ? 0.5 : 0.25, this.wings, this.make), rm);
      m.renderOrder = first ? 6 : 7;
      m.visible = false;
      return m;
    });
    this.hero = hero;
    const L = [this.mesh, this.sh, ...this.mir];
    if (hero) {
      const gm = mainMat();
      gm.defines = { GLASS: 1 };
      gm.uniforms = u;
      gm.transparent = true;
      gm.depthWrite = false;
      const pane = (GLASS[this.make] ||= buildGlass(this.make));
      pane.userData.keep = true;
      const gl = new T.Mesh(pane, gm);
      gl.renderOrder = 90;
      L.push(gl);
      const c = (this.dc = document.createElement('canvas'));
      c.width = 384;
      c.height = 200;
      this.dt = new T.CanvasTexture(c);
      this.dt.colorSpace = T.SRGBColorSpace;
      const pg = new T.PlaneGeometry(0.2, 0.104),
        pm = (this.dash = new T.Mesh(
          pg,
          new T.ShaderMaterial({
            uniforms: { m: { value: this.dt } },
            vertexShader: 'varying vec2 v; void main(){ v=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
            fragmentShader: `varying vec2 v; uniform sampler2D m; void main(){ vec2 q=abs(v-.5)*vec2(384.,200.)-vec2(172.,80.); if(length(max(q,0.))>20.) discard; gl_FragColor=vec4(texture2D(m,v).rgb*1.25,1.); 
#include <colorspace_fragment>
 }`,
          }),
        ));
      pm.position.set(0.43, 1.125, 0);
      pm.rotation.set(0, -Math.PI / 2, 0);
      pm.rotateX(-0.42);
      pm.updateMatrix();
      pm.visible = false;
      this.dash0 = pm.matrix.clone();
      this.dT = 0;
      L.push(pm);
    }
    for (const m of L) {
      m.matrixAutoUpdate = false;
      this.g.add(m);
    }
    this.spinF = 0;
    this.spinR = 0;
    this.sm = { hang: 0, tuck: 0, brake: 0, leg: 0, look: 0 };
    this.m4 = new T.Matrix4();
    this.e = new T.Euler(0, 0, 0, 'YZX');
  }
  // the rider's display: revs, gear, speed, lean, tyre state, lap time
  dashboard(b, dt, mph, time) {
    this.dash.visible = true;
    this.u.uCock.value = 1;
    if ((this.dT -= dt) > 0) return;
    this.dT = 0.07;
    const rpm = (b.rpm * 18000) / this.spec.redline,
      g = this.dc.getContext('2d'),
      k = Math.max(0, Math.min(1, (rpm - 3000) / 15000)),
      F = (w, px) => {
        g.font = `${w} ${px}px 'Barlow Condensed', BC, Arial`;
      },
      tx = (t, x, y, al, c) => {
        g.textAlign = al;
        g.fillStyle = c;
        g.fillText(t, x, y);
      },
      ink = '#eef3f4',
      dim = '#8b98a3',
      hot = rpm > 16900;
    g.fillStyle = '#15181c';
    g.fillRect(0, 0, 384, 200);
    g.fillStyle = '#06080a';
    g.beginPath();
    g.roundRect(12, 12, 360, 176, 12);
    g.fill();
    g.textBaseline = 'alphabetic';
    for (let i = 0; i < 24; i++) {
      const on = i / 24 < k;
      g.fillStyle = on ? (hot ? '#ff4b2e' : i > 20 ? '#ff4b2e' : i > 16 ? '#f4b740' : '#5fd08a') : '#1b2127';
      g.fillRect(24 + i * 14.1, 24, 11.5, 22);
    }
    F('italic 700', 118);
    tx(b.gear, 192, 158, 'center', ink);
    F('italic 700', 66);
    tx(Math.round(b.vx * (mph ? 2.23694 : 3.6)), 146, 116, 'right', ink);
    F('500', 24);
    tx(mph ? 'mph' : 'km/h', 146, 142, 'right', dim);
    F('600', 44);
    tx(`${(Math.abs(b.phi) * 57.3).toFixed(0)}°`, 360, 98, 'right', ink);
    F('500', 24);
    tx(time, 360, 176, 'right', dim);
    tx('TC', 360, 134, 'right', b.tcCut > 0.1 ? '#f4b740' : '#2b333b');
    if (b.ty)
      for (let i = 0; i < 2; i++) {
        const T = i ? b.ty.tr : b.ty.tf;
        tx(`${i ? 'R' : 'F'} ${Math.round(T)}°`, 24 + i * 66, 176, 'left', T < 70 ? '#5fa8f5' : T > 134 ? '#ff4b2e' : dim);
      }
    this.dt.needsUpdate = true;
  }
  plain() {
    if (this.dash) {
      this.dash.visible = false;
      this.u.uCock.value = 0;
    }
  }
  lod(d) {
    for (const m of this.mir) m.visible = U.uWet.value > 0.12 && d < 70;
    if (this.hero) return;
    const q = d < (store.set.gfx === 'high' ? 6 : 3.6) ? 1 : d < 26 ? 0.5 : 0.25,
      g = this.shape(q);
    if (this.mesh.geometry !== g) {
      this.mesh.geometry = g;
      this.sh.geometry = geometry(d < 16 ? 0.5 : 0.25, this.wings, this.make);
    }
    this.sh.visible = d < 140;
  }
  shoe(kind) {
    this.u.uBand.value = lin(BAND[kind] || BAND.medium);
    this.u.uTread.value = kind === 'wet' ? 1 : 0;
  }
  // full detail for a rival close by is built ahead of time; until then the simpler one does
  shape(q) {
    return q === 1 && !GEO[this.make + 1 + (this.wings ? '' : 'n')]
      ? geometry(0.5, this.wings, this.make)
      : geometry(q, this.wings, this.make);
  }
  // b: physics state (Bike or anything with the same fields); gy: ground height, n: ground tilt
  update(b, dt, gy = b.y) {
    const s = this.sm,
      k = (c, t, r) => c + (t - c) * Math.min(1, dt * r),
      ph = b.phi,
      one = v => Math.max(-1, Math.min(1, v)),
      // smooth in both position and speed, as a body with weight is
      spring = (q, to, w) => {
        const d = (s['v' + q] = ((s['v' + q] || 0) + (to - (s[q] || 0)) * w * w * dt) / (1 + 2 * w * dt + w * w * dt * dt));
        s[q] = (s[q] || 0) + d * dt;
      };
    {
      const h = b.crashed ? 0 : ph / 0.95 + (b.phiT - ph) * 0.35,
        // out of a corner the rider stands the bike up and stays hung off beside it
        lift =
          !b.crashed && b.thr > 0.4 && Math.abs(ph) > 0.12 && Math.abs(b.phiT) < Math.abs(ph) ? Math.sign(ph) * 0.22 * b.thr : 0,
        // hard on the brakes and still upright: off the seat already, on the side of the corner to come
        set = b.brk > 0.3 && b.vx > 18 && b.legHint && Math.abs(ph) < 0.5 ? b.legHint * 0.48 : 0;
      spring('hang', one(h + lift), 11);
      spring('hip', one(set && Math.abs(h) < 0.62 ? set : h * 1.06 + lift), 7.5);
      s.rise = k(s.rise || 0, Math.min(0.05, Math.abs(s.vhip) * 0.016), 12); // changing sides, the weight goes through the pegs
    }
    const str =
      b.vx > 42 && Math.abs(ph) < 0.35 && b.brk < 0.05 ? 1 : b.vx > 25 && b.thr > 0.6 && Math.abs(ph) < 0.3 ? 0.6 : 0.12;
    s.tuck = k(s.tuck, str, 3.2);
    s.brake = k(s.brake, b.brk > 0.15 ? Math.min(1, 0.4 + b.brk) : 0, 6);
    const side = Math.sign(b.phiT || ph) || 1;
    // how far the tail hangs out, outwards positive; a big slide brings the inside foot off its peg
    const out = b.crashed || b.vx < 7 ? 0 : -Math.atan2(b.vy || 0, b.vx) * side;
    s.out = k(s.out || 0, Math.max(0, out - 0.03), 14);
    const drift = s.out > 0.13 && Math.abs(ph) > 0.35 ? 1 : 0,
      legT = drift || (b.brk > 0.45 && b.vx > 18 && Math.abs(ph) < 0.62 && (b.legHint || 0) !== 0) ? 1 : 0;
    s.leg = k(s.leg, legT, drift ? 9 : 4.5);
    if (legT) this.legSide = drift ? side : Math.sign(b.legHint);
    s.stand = k(s.stand || 0, b.vx < 2.6 && !b.crashed ? 1 : 0, b.vx < 2.6 ? 6 : 3.2);
    s.look = k(s.look, b.lookYaw || 0, 5);
    s.cheer = k(s.cheer || 0, b.cheer && Math.abs(ph) < 0.5 && b.brk < 0.1 ? 1 : 0, 3.5);
    // hard on the gas with the front wheel skimming the road, the bars shake
    {
      const light = b.crashed || b.vx < 28 || b.thr < 0.5 || b.nf === undefined ? 0 : Math.max(0, 1 - b.nf / (b.S.m * 1.1));
      s.shake = k(s.shake || 0, light, light ? 3 : 7);
    }
    this.spinF -= (b.vx / 0.3) * dt;
    this.spinR -= b.w * dt;
    if (b.vx > 30) {
      this.spinF %= 6.2832;
      this.spinR %= 6.2832;
    }
    poseBike(this.pose, {
      lean: ph,
      hang: s.hang,
      hip: s.hip,
      rise: s.rise,
      tuck: s.tuck,
      brake: s.brake,
      cheer: s.cheer,
      stand: s.stand,
      time: U.uTime.value + (this.t0 ??= Math.random() * 9),
      leg: s.leg,
      legSide: this.legSide || 1,
      look: s.look,
      steer: Math.max(
        -0.5,
        Math.min(
          0.5,
          b.delta * 1.6 -
            s.out * side * 0.5 +
            (b.crashed ? 0 : (b.bumpV || 0) * 0.03) +
            // the bars go light and tremble when the front tyre is nearly out of grip
            (b.crashed || b.vx < 12
              ? 0
              : Math.min(0.022, Math.max(0, (b.usedF || 0) - 0.9, (b.snatch || 0) * 0.18) * 0.12) *
                Math.sin(U.uTime.value * 71)) +
            s.shake * 0.045 * Math.sin(U.uTime.value * 58) * (0.7 + 0.3 * Math.sin(U.uTime.value * 7.3)),
        ),
      ),
      spinF: this.spinF,
      spinR: this.spinR,
      speed: b.vx,
      dive: b.crashed ? 0 : b.squat,
      low: b.crashed || !b.S?.drop ? 0 : b.low || 0,
      sink: b.crashed ? 0 : 0.026 * Math.min(1, 1 / Math.max(0.4, Math.cos(ph)) - 1), // a corner presses the bike into its springs
      bump: b.crashed ? 0 : (b.bumpV || 0) * 0.014 * Math.min(1, b.vx / 30),
    });
    if (this.dash?.visible) {
      const { pt, down } = this.pose;
      this.dash.matrix
        .makeRotationZ(pt)
        .setPosition(0.45 * Math.sin(pt), 0.45 - 0.45 * Math.cos(pt) + down, 0)
        .multiply(this.dash0);
    }
    // placement: roll on the round tyre, pitch about the loaded wheel
    const rt = 0.085,
      cph = Math.cos(ph),
      sph = Math.sin(ph),
      pit = b.pitch,
      dv = b.squat * 0.022 + b.slopeP;
    const m = this.m4;
    // slides are drawn a little wider than they are, or a phone screen would hide the start of one
    const psi = b.psi + s.out * side * 0.45;
    m.makeRotationFromEuler(this.e.set(ph, -psi, pit + (b.slope || 0) * 1, 'YZX'));
    const el = m.elements,
      sz = this.spec.size;
    if (sz !== 1) for (let i = 0; i < 11; i++) el[i] *= i < 8 ? sz : sz * this.spec.slim; // the smaller classes are shorter and slimmer
    const px = pit > 0 ? -0.715 : pit < 0 ? 0.735 : 0;
    const ox = el[0] * px + el[4] * rt,
      oy = el[1] * px + el[5] * rt,
      oz = el[2] * px + el[6] * rt;
    const c = Math.cos(psi),
      sn = Math.sin(psi);
    el[12] = b.x + px * sz * c - ox;
    el[13] = gy + rt * sz + px * sz * (b.slope || 0) - oy + (b.crashed ? 0.16 * Math.abs(sph) : 0) - Math.abs(b.heave) * 0.0;
    el[14] = b.z + px * sz * sn - oz;
    if (b.crashed && b.rider) {
      const r = b.rider,
        a = this.m5 || (this.m5 = new T.Matrix4()),
        e = this.e2 || (this.e2 = new T.Euler(0, 0, 0, 'YXZ')),
        q = this.m6 || (this.m6 = new T.Matrix4());
      e.set(r.roll, -r.yaw, 0);
      a.makeRotationFromEuler(e);
      a.setPosition(r.x, r.y, r.z);
      q.copy(m).invert().multiply(a);
      poseLoose(this.pose, q.elements, r.t, Math.min(1, Math.max(0, 1 - Math.hypot(r.vx, r.vz) / 12)));
      this.u.uB.value = this.pose.m;
    }
    {
      // blockers for soft self-shadowing: wheels, tank, screen, hips, chest, head, thighs
      const o = this.u.uOc.value,
        B = this.pose.m,
        at = (i, b, x, y, z, r) => {
          const k = b * 16;
          o[i].set(
            B[k] * x + B[k + 4] * y + B[k + 8] * z + B[k + 12],
            B[k + 1] * x + B[k + 5] * y + B[k + 9] * z + B[k + 13],
            B[k + 2] * x + B[k + 6] * y + B[k + 10] * z + B[k + 14],
            r,
          );
        };
      o[0].set(-0.715, 0.325, 0, 0.27);
      at(1, 1, 0.735, 0.3, 0, 0.25);
      o[2].set(0.12, 0.86, 0, 0.16);
      o[3].set(0.55, 0.92, 0, 0.17);
      at(4, 4, -0.02, 0, 0, 0.165);
      at(5, 5, 0, 0.3, 0, 0.175);
      at(6, 6, 0.02, 0.11, 0, 0.125);
      at(7, 13, 0, -0.24, 0, 0.085);
      at(8, 15, 0, -0.24, 0, 0.085);
      o[9].set(-0.6, 0.93, 0, 0.1);
      const e = m.elements,
        s0 = U.uSun.value;
      this.u.uSB.value.set(
        e[0] * s0.x + e[1] * s0.y + e[2] * s0.z,
        e[4] * s0.x + e[5] * s0.y + e[6] * s0.z,
        e[8] * s0.x + e[9] * s0.y + e[10] * s0.z,
      );
    }
    if ((b.surf || 0) > 2) for (const m of this.mir) m.visible = false; // grass and gravel don't shine
    this.g.matrix.copy(m);
    this.g.matrixWorldNeedsUpdate = true;
    const bank = b.bank || 0,
      sl = b.slope || 0;
    const nx = -sl * c - bank * sn,
      nz = -sl * sn + bank * c,
      l = Math.hypot(nx, 1, nz);
    this.u.uFoot.value = gy;
    this.u.uPl.value.set(nx / l, 1 / l, nz / l, (nx * b.x + gy + nz * b.z) / l);
    this.u.uSh.value = U.uNight.value
      ? 0.42
      : 0.6 * (1 - U.uCloud.value * 0.45) * (1 - U.uRain.value * 0.7) * (1 - 0.8 * this.u.uShade.value); // in the shade of a stand or a tree there is little sun left to block
    this.u.uHeat.value = k(this.u.uHeat.value, b.brk > 0.3 && b.vx > 20 ? 1 : 0, b.brk > 0.3 ? 0.9 : 0.45);
    this.u.uBrakeL.value = b.brk > 0.05 ? 1.4 : U.uWet.value > 0.3 ? 0.8 : 0; // rain light
  }
}
