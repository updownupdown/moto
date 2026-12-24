// Golden haze, the look of the game: the last warm light of the day, where soft air swallows whatever is far, and trees and stands stand in it as
// dark shapes. It asks a fraction of what the full picture asks of a phone, as the surfaces are worked out with a few sums where the full picture
// reads a dozen textures. The full picture ('real') can still be chosen in Settings.
import { store } from '../store.js';
import { LIGHT, PICTURE, OUT as FULL } from './common.js';
export const LOOKS = ['dust', 'real'];
export const LOOK = LOOKS.includes(store.set.look) ? store.set.look : 'dust';
export const real = LOOK === 'real',
  dust = !real;
const mix = (a, b, k) =>
  '#' +
  [1, 3, 5]
    .map(i =>
      Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - k) + parseInt(b.slice(i, i + 2), 16) * k)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('');
const hourOf = th => (th.night ? 'night' : th.dusk ? 'late' : th.dawn ? 'dawn' : 'day');
// zenith, middle, horizon, air, air towards the sun, sunlight, skylight
const AIR = {
  day: ['#5f8fb4', '#dcc7a4', '#ffe4b4', '#efd3a4', '#ffe9b4', '#ffdfae', '#b4c6e4', 19],
  late: ['#4c5f94', '#dd8f68', '#ffc27a', '#e39c68', '#ffbe66', '#ffb673', '#9ea6d6', 10],
  dawn: ['#7391b3', '#d8b8b0', '#ffe3c2', '#dcc4b6', '#ffe0b0', '#ffdcb0', '#aab9d6', 13],
  night: ['#060b18', '#0f1a30', '#1d2c46', '#152238', '#22344f', '#eef3ff', '#4d5d80', 62],
};
// a theme in the colours of the look
export function restyle(th) {
  if (real) return th;
  const [zen, mid, hor, fogC, fogS, sunCol, sky, up] = AIR[hourOf(th)];
  return {
    ...th,
    zen,
    mid,
    hor,
    fogC,
    fogS,
    sunCol,
    sky,
    sunI: th.night ? 2.3 : 4.4,
    skyI: th.night ? 0.5 : 1.25,
    fog: th.night ? 0.0014 : 0.0016,
    sun: [th.sun[0], up],
    dusk: th.night ? 0 : th.dusk,
    cloud: Math.min(th.cloud, 0.4),
    hills: th.hills.map(([c, ...r], i) => [mix(c, fogC, 0.45 + 0.2 * i), ...r]),
  };
}
// The last step for every pixel. The full picture's version takes three powers for the screen's colour curve; this one follows it to within a few
// steps in 255 with a square root
const OUT = dust
  ? /* glsl */ `{ vec3 g=gl_FragColor.rgb*toneMappingExposure; float m=min(g.r,min(g.g,g.b)); g-=m<.08?m-6.25*m*m:.04; g=mix(g,1.-.0576/(max(g,vec3(.76))-.52),step(.76,g)); g=sqrt(max(g,vec3(0.))); g*=1.1214-g*(.0754+.0504*g);
  g=mix(g,g*g*(3.-2.*g),.28*(1.-uRain)*(1.-.7*uNight)); gl_FragColor.rgb=mix(vec3(dot(g,vec3(.25,.65,.10))),g,1.07); }`
  : FULL;
const HEAD = /* glsl */ `precision highp float; ${LIGHT} varying vec3 vW; uniform sampler2D uNoi; varying vec4 vF;`;
// Golden haze works out the soft air at the corners of each triangle, not at every pixel: it changes slowly, and three powers and an exponential
// for each pixel of the screen are a good part of what warms a phone. The first piece goes before main() in a vertex shader, the second inside it
export const AIR_IN = dust ? /* glsl */ `varying vec4 vF; uniform vec3 uFogCol,uFogSun; uniform float uFogD;` : '';
export const AIR_AT = dust
  ? /* glsl */ `{ vec3 t=vW-cameraPosition; float D=length(t); t/=D; float s=max(dot(t,uSun),0.); s*=s*s; vF=vec4(mix(uFogCol,uFogSun,s*.8),1.-exp(-pow(D*uFogD,1.15))); }`
  : '';

// --- the ground. vG: metres from the middle and round the lap, where the racing line lies, how hard bikes work here
export const ground = /* glsl */ `${HEAD} varying vec3 vI; uniform sampler2D uTurf;
uniform float uHW,uStr,uTrap,uLandM; uniform vec3 uAsph,uG1,uG2,uGrav,uRun,uK1,uK2,uS1,uS2,uLand; varying vec4 vG,vH; varying vec2 vK; varying vec3 vN,vS;
float edge(float x,float w){ return smoothstep(-w,w,x); }
void main(){ vec3 t=vW-cameraPosition; float D=length(t); t/=D; float d=vG.x,s=vG.y,kind=vK.x,ad=abs(d),e=ad-uHW, fd=fwidth(d)+1e-4, fs=fwidth(s)+1e-4+uMove*.004; float L=lamps(vW); vec3 n=normalize(vN), a, c;
  float side=step(0.,d), ro=mix(vH.x,vH.y,side), tr=step(.5,mix(vH.z,vH.w,side)), dl=abs(d-vG.z), hard=smoothstep(.30,.85,vG.w), gloss=0.;
  float kb=edge(sin(s*2.51327),fs*2.6), kf=clamp(fs*.55,0.,1.); kb=mix(kb,.5,kf);
  bool land=kind>2.5, paint=!land&&kind>1.5, kerb=!land&&!paint&&kind>.5; vec2 uv=land?vW.xz:vec2(d,s); float px=fwidth(uv.x)+1e-4, sm=uMove*.011/(1.+D*.02), smear=smoothstep(4.,18.,sm/px); float q=kerb||paint?.5:e>.05||land?.42:1.1;
  // grain: close by, speed draws it out into streaks
  float tf=mix(.5,texture2D(uTurf,uv*vec2(q,smear>.5?q*.06:q)).r,(1.-smoothstep(35.,70.,D))*smoothstep(0.,.22,abs(smear-.5)));
  float str=texture2D(uNoi,vec2(d*.9,s*.0045)).b; vec3 g=mix(uG1,uG2,smoothstep(.3,.7,vS.x))*(.5+1.3*tf)*vec3(1.10,1.04,.72);
  if(land) a=uLandM>.5?uLand*(.7+.5*tf):g;
  else if(paint) a=vec3(.6)*(.7+.5*tf);
  else if(kerb){ a=mix(uK1,uK2,kb)*(.55+.6*tf); gloss=.5; }
  else { float x=dl*dl, rub=(exp(-x*.417)*mix(.6,.9,hard)+.25/(1.+x*.12+x*x*.008))*(.45+1.1*str); a=uAsph*(.5+.85*tf)*(.9+.2*str); a=mix(a,vec3(.026,.022,.020),clamp(rub,0.,.74)); gloss=1.;
    a=mix(a,vec3(.6)*(.7+.5*str),edge(ad-uHW+.34,fd)*(1.-edge(ad-uHW+.18,fd)));
    if(e>-.4){ vec3 o=g; if(uTrap>.5){ o=mix(o,uRun*(.6+.7*tf),1.-edge(e-3.2,fd)); o=mix(o,uGrav*(.45+.95*tf),edge(e-6.,.3+fd)*(1.-edge(e-ro+2.2,.4+fd))); } else { vec3 r2=uRun*(.6+.7*tf); if(uStr>.5){ float ph=fract(e/9.); r2=mix(r2,uS1,step(4.,e)*step(.12,ph)*step(ph,.42)); r2=mix(r2,uS2,step(4.,e)*step(.55,ph)*step(ph,.85)); } o=mix(r2,o,edge(e-ro+5.,fd)); }
      o=mix(g,o,tr); float w=edge(e-.2,.1+fd); a=mix(a,o,w); gloss*=1.-w; } }
  a*=mix(1.,.6,uWet*min(1.,gloss*1.5)); c=a*(uNight>.5?uSunCol*L+vI*dim(L):vI);
  if(gloss>.02){ // what the road gives back: a wide sheen towards the sun with a hard core, and in the rain the sky
    float h=max(t.x*uSun.x-t.y*uSun.y+t.z*uSun.z,0.), h2=h*h, h8=h2*h2; h8*=h8; float h64=h8*h8; h64*=h64; h64*=h64; c+=gloss*uSunCol*L*vS.z*(1.-uRain)*(h8*.035+h64*.16)*(.6+.9*tf);
    float fr=1.+t.y; fr=max(fr,0.); fr*=fr*fr; float k=gloss*(fr*.18+uWet*(.10+.62*fr)); c=mix(c,mix(uHor,uMid,min(1.,-t.y*4.)),k); }
  c=mix(c,vF.rgb,vF.a);
  gl_FragColor=vec4(c,1.); ${OUT} }`;

// --- everything beside the track that is built of boxes
export const props = /* glsl */ `${HEAD} varying float vCl; uniform sampler2D uMap; varying vec4 vC; varying vec2 vU; varying vec3 vN;
void main(){ vec3 t=vW-cameraPosition; float D=length(t); t/=D; vec3 n=normalize(vN); bool bk=dot(n,t)>0.; if(bk) n=-n; vec3 a=texture2D(uMap,vU).rgb*vC.rgb; bool board=vU.y>.586&&vU.y<.961; if(bk&&board) a=vec3(.30,.31,.33); float L=lamps(vW); vec3 c;
  c=a*(uSunCol*lit(n,L)*.9+ambient(n)*dim(L))+a*vC.a; c=mix(c,vF.rgb,vF.a);
  gl_FragColor=vec4(c,1.); ${OUT} }`;

// --- trees and people: vH up the crown, vL which side of it the sun is on, vC which picture
export const trees = /* glsl */ `${HEAD} uniform sampler2D uMap; uniform vec3 uLeaf; varying vec2 vU,vL; varying float vT,vH,vC,vCl;
void main(){ vec4 x=texture2D(uMap,vU); float a=clamp((x.a-.42)/max(fwidth(x.a),.0001)+.5,0.,1.); if(a<.02) discard; vec3 t=vW-cameraPosition; float D=length(t); t/=D; vec3 c; bool folk=vC>11.5;
  float back=max(dot(t,uSun),0.); back*=back; back*=back; c=folk?x.rgb*vT*(uSunCol*.3+uSky*.7):x.rgb*vT*(uSunCol*(.10+.42*clamp(vL.x+.2,0.,1.)+.35*back*a)+uSky*.42)*vec3(1.05,.95,.8); c*=mix(.6,1.,vH); c=mix(c,vF.rgb,vF.a);
  gl_FragColor=vec4(c,a); ${OUT} }`;

// --- the sky
export const sky = /* glsl */ `precision highp float; ${LIGHT} ${PICTURE} uniform sampler2D uNoi; uniform float uCloud; uniform vec3 uTint,uMoon; varying vec3 vD; varying vec2 vU;
void main(){ vec3 d=normalize(vD); float h=max(d.y,0.), sd=dot(d,uNight>.5?uMoon:uSun); vec3 c=mix(mix(uHor,uMid,smoothstep(0.,.26,h)),uZen,smoothstep(.10,.75,h));
  vec4 k=pictureAt(vU); float s=max(sd,0.); if(uNight<.5) c+=uFogSun*(1.-uRain*.9)*(pow(s,5.)*.20+pow(s,40.)*.45+smoothstep(.9990,.9994,sd)*2.2*(1.-uRain)); else c+=vec3(.8,.88,1.)*(smoothstep(.99985,.9999,sd)*.9+pow(s,300.)*.12)*(1.-uRain);
  k.a*=1.-exp(-h*9.)*.8; vec3 l=uNight>.5?vec3(.115,.13,.175)*k.r+uMid*k.g:uSunCol*vec3(1.,.82,.62)*k.r*.42+(uSky*.4+uMid*.35)*k.g; if(uNight<.5) l=mix(l,vec3(dot(l,vec3(.33))),uRain*.7); c=mix(c,l,k.a*.92); c=mix(c,mix(uFogCol,uFogSun,s*s*s*.8),exp(-h*9.));
  gl_FragColor=vec4(c,1.); ${OUT} }`;

// --- bikes and riders
export const bikes = /* glsl */ `${HEAD} uniform sampler2D uLiv; uniform vec3 uPal[7]; uniform float uHeat,uBrakeL,uCock,uShade,uMet; uniform vec3 uBand; varying vec4 vC; varying vec2 vM,vU,vA; varying vec3 vN,vP; varying float vY;
void main(){
#ifdef GHOST
 vec2 gq=floor(gl_FragCoord.xy); if(mod(gq.x+gq.y,2.)<.5||mod(gq.x+floor(gq.y*.5),2.)<.5) discard;
#endif
 vec3 t=vW-cameraPosition; float D=length(t); t/=D; vec3 n=normalize(vN); if(!gl_FrontFacing) n=-n; float ro=vM.x,me=vM.y; bool inside=!gl_FrontFacing&&vC.a>8.5&&ro<.4;
 vec3 a=inside?vec3(.016):vC.a>8.5?texture2D(uLiv,vU).rgb:vC.a>.5?uPal[int(vC.a+.5)]:vC.rgb; if(uCock>.5&&vC.a>8.5&&ro<.4&&vP.x>.28&&vP.x<.63&&vP.y>.93) a=vec3(.014);
 float L=lamps(vW), nv=max(dot(n,-t),0.), ao=mix(.55,1.,smoothstep(.0,.75,vY))*vA.x; vec3 h=normalize(uSun-t), c; float nh=max(dot(n,h),0.), sun=(uNight>.5?.3+.7*max(dot(n,uSun),0.):max(dot(n,uSun),0.))*vA.y*(1.-.82*uShade);
 if(vC.a<.5&&me<.6) a+=vec3(.012); vec3 F0=mix(vec3(vC.a>8.5&&ro<.4?.14:.04),a,me), F=F0+(1.-F0)*(1.-ro)*(1.-ro)*pow(1.-nv,5.); float p=mix(260.,10.,sqrt(ro)); c=a*(1.-me)*(uSunCol*sun*L+ambient(n)*ao*dim(L)+uSunCol*.10*(.5-.5*n.y))+skyRefl(reflect(t,n))*F*ao*(1.-ro)*(1.-ro)*1.3+uSunCol*sun*L*F*pow(nh,p)*(p*.06); c=mix(c,vF.rgb,vF.a);
 if(vC.a<.5&&vC.r>.88&&vC.g<.06) c+=vec3(1.6,.05,.02)*uBrakeL;
 if(uHeat>.01&&vC.a<.5&&abs(vC.r-.10)<.002) c+=vec3(3.2,.55,.06)*uHeat*uHeat*.05;
#ifdef GLASS
 gl_FragColor=vec4(mix(vec3(.02),uHor,pow(1.-nv,3.)*.6),mix(.28,.7,pow(1.-nv,3.))*(1.-.78*uCock)); ${OUT} return;
#endif
 gl_FragColor=vec4(c,1.); ${OUT} }`;
