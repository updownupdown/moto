// Three other ways to draw the game. Each is a style of its own and asks far less of a phone than the full picture: the surfaces are worked out
// with a few sums where the full picture reads a dozen textures.
//   print  a screen-printed race poster: flat inks, one hard shadow, a big paper sun
//   dust   the last warm light of the day: soft air swallows whatever is far, and trees and stands stand in it as dark shapes
//   dark   after dark: the road is black, and only what matters glows. On an OLED screen black pixels are switched off
import { store } from '../store.js';
import { LIGHT, PICTURE, OUT } from './common.js';
export const LOOKS = ['real', 'print', 'dust', 'dark'];
export const LOOK = LOOKS.includes(store.set.look) ? store.set.look : 'real';
export const real = LOOK === 'real',
  print = LOOK === 'print',
  dust = LOOK === 'dust',
  black = LOOK === 'dark';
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
const PAPER = {
  day: ['#1f7f93', '#7fc4bb', '#f8e4b4', '#efdcae', '#fff0c8', '#fff2d2', '#8fa6c8'],
  late: ['#3a2a63', '#cf4f68', '#ffc271', '#ee9a72', '#ffcf80', '#ffc98a', '#8c7bb8'],
  dawn: ['#5a8fb9', '#f1b9a6', '#ffecc9', '#f3d6bd', '#fff0cf', '#ffe2b4', '#9aa9cf'],
  night: ['#0a1030', '#152559', '#31508f', '#1b2c5e', '#2b4684', '#dfe8ff', '#5a6fae'],
};
const AIR = {
  day: ['#5f8fb4', '#dcc7a4', '#ffe4b4', '#efd3a4', '#ffe9b4', '#ffdfae', '#b4c6e4', 19],
  late: ['#4c5f94', '#dd8f68', '#ffc27a', '#e39c68', '#ffbe66', '#ffb673', '#9ea6d6', 10],
  dawn: ['#7391b3', '#d8b8b0', '#ffe3c2', '#dcc4b6', '#ffe0b0', '#ffdcb0', '#aab9d6', 13],
  night: ['#060b18', '#0f1a30', '#1d2c46', '#152238', '#22344f', '#eef3ff', '#4d5d80', 62],
};
const EMBER = {
  day: ['#000000', '#04101a', '#2a6a80', '#081820', '#184050'],
  late: ['#000000', '#12050c', '#a8431f', '#200c08', '#6a2814'],
  dawn: ['#000000', '#070b16', '#80586c', '#15121c', '#4e3844'],
  night: ['#000000', '#030812', '#1c3a6c', '#060d1c', '#12264a'],
};
// a theme in the colours of the look
export function restyle(th) {
  if (real) return th;
  const h = hourOf(th),
    P = (print ? PAPER : dust ? AIR : EMBER)[h],
    o = { ...th, zen: P[0], mid: P[1], hor: P[2], fogC: P[3], fogS: P[4] };
  if (print)
    Object.assign(o, {
      sunCol: P[5],
      sky: P[6],
      sunI: th.night ? 2.3 : 2.6,
      skyI: 1,
      fog: th.night ? 0.0009 : 0.00085,
      sun: [th.sun[0], th.night ? 62 : h === 'day' ? 40 : 15],
      hills: th.hills.map(([c, ...r], i) => [mix(mix(c, P[0], 0.45), P[3], 0.12 + 0.2 * i), ...r]),
    });
  if (dust)
    Object.assign(o, {
      sunCol: P[5],
      sky: P[6],
      sunI: th.night ? 2.3 : 4.4,
      skyI: th.night ? 0.5 : 1.25,
      fog: th.night ? 0.0014 : 0.0016,
      sun: [th.sun[0], P[7]],
      dusk: th.night ? 0 : th.dusk,
      cloud: Math.min(th.cloud, 0.4),
      hills: th.hills.map(([c, ...r], i) => [mix(c, P[3], 0.45 + 0.2 * i), ...r]),
    });
  if (black)
    Object.assign(o, {
      sunCol: '#dfe9ff',
      sky: '#223040',
      sunI: 1,
      skyI: 0.3,
      gnd: '#050607',
      fog: 0.0007,
      cloud: 0,
      hills: th.hills.map(([, ...r]) => ['#010203', ...r]),
      exp: 1,
    });
  return o;
}
// colours of the ground, as sRGB hex
export function soil(th) {
  if (print)
    return {
      ...th,
      asphalt: '#7d7788',
      grass: [mix(th.grass[0], '#84ad5c', 0.65), mix(th.grass[1], '#a9c26a', 0.65)],
      gravel: mix(th.gravel, '#f0d59a', 0.55),
      runoff: mix(th.runoff, '#8d8794', 0.6),
      ...(th.ground2 ? { ground2: mix(th.ground2, '#e8c07c', 0.4) } : {}),
    };
  return th;
}
const AIRY = /* glsl */ `vec3 airy(vec3 c,vec3 t,float D){ float a=1.-exp(-pow(D*uFogD,${print ? '1.5' : '1.15'})); float s=max(dot(t,uSun),0.); s*=s*s; return mix(c,mix(uFogCol,uFogSun,s*.8),a); }`;
const HEAD = /* glsl */ `precision highp float; ${LIGHT} ${AIRY}
varying vec3 vW; uniform sampler2D uNoi;`;
// light and shade as two inks
const INK = /* glsl */ `vec3 ink(vec3 a,float k){ return a*mix(vec3(.30,.31,.46),vec3(1.10,1.03,.92),k)*(uNight>.5?vec3(.62,.72,1.):vec3(1.)); }`;

// --- the ground. vG: metres from the middle and round the lap, where the racing line lies, how hard bikes work here
export const ground = /* glsl */ `${HEAD} ${INK} uniform sampler2D uTurf;
uniform float uHW,uStr,uTrap,uLandM; uniform vec3 uAsph,uG1,uG2,uGrav,uRun,uK1,uK2,uS1,uS2,uLand; varying vec4 vG,vH; varying vec2 vK; varying vec3 vN,vS;
float edge(float x,float w){ return smoothstep(-w,w,x); }
// short strokes lying along the road, one to a cell and each in its own place: what tells the eye how fast the ground goes by. They grow with the
// distance covered in a frame, so they do not flicker at speed
vec2 strokes(vec2 p,vec2 cell,float w,float len,float fd,float fs){ vec2 g=p/cell, id=floor(g), f=g-id; float h=fract(sin(dot(id,vec2(127.1,311.7)))*43758.5453), l=len*(.35+.65*fract(h*17.))+uMove*.009;
  return vec2(step(.3,h)*(1.-smoothstep(w,w+fd*1.5,abs(f.x-.2-.6*fract(h*7.))*cell.x))*(1.-smoothstep(l,l+fs*1.5,abs(f.y-.5)*cell.y))*clamp(w*3./fd,0.,1.),h); }
void main(){ vec3 t=vW-cameraPosition; float D=length(t); t/=D; float d=vG.x,s=vG.y,kind=vK.x,ad=abs(d),e=ad-uHW, fd=fwidth(d)+1e-4, fs=fwidth(s)+1e-4+uMove*.004; float L=lamps(vW); vec3 n=normalize(vN), a, c;
  float side=step(0.,d), ro=mix(vH.x,vH.y,side), tr=step(.5,mix(vH.z,vH.w,side)), dl=abs(d-vG.z), hard=smoothstep(.30,.85,vG.w), gloss=0.;
  float kb=edge(sin(s*2.51327),fs*2.6), kf=clamp(fs*.55,0.,1.); kb=mix(kb,.5,kf);
#if LOOKN==1
  float mow=mix(edge(sin(s*.34907),fs*.36),.5,smoothstep(2.5,8.,fs)); vec3 g=mix(uG1,uG2,mow); if(e>0.&&kind<.5&&D<60.){ vec2 k=strokes(vec2(d,s),vec2(.7,2.8),.030,.25,fd,fs); g=mix(g,k.y>.62?uG2*1.35:uG1*.62,k.x*.8); }
  if(kind>2.5) a=uLandM>.5?uLand:mix(uG1,uG2,smoothstep(.47,.53,vS.x));
  else if(kind>1.5) a=vec3(.86);
  else if(kind>.5) a=mix(uK1,uK2*1.05,kb);
  else { a=uAsph*mix(.94,1.06,mix(edge(sin(s*.1309),fs*.14),.5,smoothstep(6.,20.,fs)));
    a=mix(a,uAsph*.70,(1.-edge(dl-mix(1.9,2.7,hard),fd))*.8); a=mix(a,uAsph*.40,(1.-edge(dl-.95,fd))*mix(.4,1.,hard)); gloss=1.-edge(dl-1.,fd);
    if(D<90.){ vec2 k=strokes(vec2(d,s),vec2(1.2,6.),.022,.9,fd,fs); a=mix(a,k.y>.66?uAsph*1.45:uAsph*.32,k.x*.75); }
    a=mix(a,vec3(.88),edge(ad-uHW+.38,fd)*(1.-edge(ad-uHW+.14,fd)));
    if(e>-.4){ vec3 o=g; float gv=0.; if(uTrap>.5){ gv=edge(e-6.,fd)*(1.-edge(e-ro+2.,fd)); vec3 q=uGrav*mix(1.,.86,mix(edge(sin(e*4.2),fd*4.2),.5,smoothstep(.2,.6,fd))); o=mix(o,uRun,1.-edge(e-3.2,fd)); o=mix(o,q,gv); } else { vec3 q=uRun; if(uStr>.5){ float ph=fract(e/9.); q=mix(q,uS1,step(4.,e)*step(.12,ph)*step(ph,.42)); q=mix(q,uS2,step(4.,e)*step(.55,ph)*step(ph,.85)); } o=mix(q,o,edge(e-ro+5.,fd)); }
      o=mix(g,o,tr); a=mix(a,o,edge(e-.1,fd)); gloss=0.; } }
  float nl=uNight>.5?smoothstep(.25,.6,L):vS.z; c=ink(a,nl);
  if(uWet>.01&&kind<2.5&&e<.4){ float nv=max(-t.y,0.); c=mix(c*.72,mix(uHor,uMid,.4)*.8,uWet*(.12+.7*pow(1.-nv,4.))); }
  else if(gloss>0.&&uNight<.5) c+=uSunCol*.10*gloss*smoothstep(.86,.93,dot(reflect(t,n),uSun));
  c=airy(c,t,D);
#elif LOOKN==2
  vec2 uv=kind>2.5?vW.xz:vec2(d,s), gx=dFdx(uv), gy=dFdy(uv); float sm=uMove*.011/(1.+D*.02); gy.y+=(gy.y<0.?-1.:1.)*sm; float q=kind>.5&&kind<2.5?.5:e>.05||kind>2.5?.42:1.1; float smear=smoothstep(4.,18.,sm/(abs(gx.x)+abs(gy.x)+1e-4)); vec2 k=vec2(1.,smear>.5?.06:1.); // close by, speed draws the grain out into streaks
  float tf=.5; if(D<70.) tf=mix(.5,textureGrad(uTurf,uv*q*k,gx*q*k,gy*q*k).r,(1.-smoothstep(35.,70.,D))*smoothstep(0.,.22,abs(smear-.5)));
  vec3 g=mix(uG1,uG2,smoothstep(.3,.7,vS.x))*(.5+1.3*tf)*vec3(1.10,1.04,.72);
  if(kind>2.5) a=uLandM>.5?uLand*(.7+.5*tf):g;
  else if(kind>1.5) a=vec3(.6)*(.7+.5*tf);
  else if(kind>.5){ a=mix(uK1,uK2,kb)*(.55+.6*tf); gloss=.5; }
  else { float str=.5; if(e<.4) str=textureGrad(uNoi,vec2(d*.9,s*.0045),gx*vec2(.9,.0045),gy*vec2(.9,.0045)).b;
    float rub=(exp(-dl*dl/2.4)*mix(.6,.9,hard)+exp(-dl*dl/11.)*.25)*(.45+1.1*str); a=uAsph*(.5+.85*tf)*(.9+.2*str); a=mix(a,vec3(.026,.022,.020),clamp(rub,0.,.74)); gloss=1.;
    a=mix(a,vec3(.6)*(.7+.5*str),edge(ad-uHW+.34,fd)*(1.-edge(ad-uHW+.18,fd)));
    if(e>-.4){ vec3 o=g; if(uTrap>.5){ o=mix(o,uRun*(.6+.7*tf),1.-edge(e-3.2,fd)); o=mix(o,uGrav*(.45+.95*tf),edge(e-6.,.3+fd)*(1.-edge(e-ro+2.2,.4+fd))); } else { vec3 r2=uRun*(.6+.7*tf); if(uStr>.5){ float ph=fract(e/9.); r2=mix(r2,uS1,step(4.,e)*step(.12,ph)*step(ph,.42)); r2=mix(r2,uS2,step(4.,e)*step(.55,ph)*step(ph,.85)); } o=mix(r2,o,edge(e-ro+5.,fd)); }
      o=mix(g,o,tr); float w=edge(e-.2,.1+fd); a=mix(a,o,w); gloss*=1.-w; } }
  a*=mix(1.,.6,uWet*min(1.,gloss*1.5)); float nl=lit(n,L)*vS.z; c=a*(uSunCol*nl+(ambient(n)*1.25+uFogCol*(uNight>.5?0.:.30))*dim(L)); float nv=max(-dot(t,n),0.), fr=pow(1.-nv,5.);
  if(gloss>.02){ vec3 r=reflect(t,n); float h=max(dot(normalize(vec3(r.x,abs(r.y),r.z)),uSun),0.); c+=gloss*uSunCol*L*vS.z*(1.-uRain)*(pow(h,9.)*.035+pow(h,70.)*.16)*(.6+.9*tf); c=mix(c,skyRefl(vec3(r.x,abs(r.y)+.02,r.z)),gloss*(fr*.22+uWet*(.10+.65*fr))); }
  c=airy(c,t,D);
#else
  // nothing but light: edges, kerbs and the marks that tell you how fast you go
  float fade=exp(-D*.0052)*(1.-smoothstep(380.,520.,D)), mk=1.-smoothstep(1.5,5.,fs); c=vec3(0.);
  if(kind>2.5) c=vec3(0.);
  else if(kind>1.5) c=vec3(.75,.85,1.)*.8;
  else if(kind>.5){ vec3 k1=uK1/max(max(uK1.r,max(uK1.g,uK1.b)),.05), k2=mix(vec3(.75,.86,1.)*.75,uK2,.3); c=mix(k1*1.15,k2*.62,kb)*(.55+.45*smoothstep(1.3,.0,vK.y)); }
  else { c=vec3(.0065,.0075,.010); c=mix(c,vec3(.0015),(1.-edge(dl-1.1,.3+fd))*.8);
    c+=vec3(.70,.84,1.)*edge(ad-uHW+.40,fd)*(1.-edge(ad-uHW+.16,fd));
    c+=vec3(.05,.065,.085)*mk*(1.-smoothstep(.06,.06+fd*1.5,abs(d)))*step(fract(s/16.),.35);
    if(e<0.){ vec2 k=strokes(vec2(d,s),vec2(1.5,7.),.020,.9,fd,fs); float near=exp(-D*.022); c+=vec3(.060,.078,.105)*k.x*(.35+.65*k.y)*near*1.6; // chips in the tarmac that catch the light
      c+=vec3(.030,.044,.064)*(1.-smoothstep(.05+uMove*.006,.05+uMove*.006+fs*1.5,abs(fract(s/15.)-.5)*15.))*clamp(.25/fs,0.,1.)*(.25+.75*smoothstep(0.,1.,ad/uHW))/(1.+uMove*.03); // and the seams across it
      c+=vec3(.012,.017,.024)*(1.-smoothstep(.04,.04+fd*1.5,abs(dl-1.1)))*mix(.5,1.6,hard)*clamp(.12/fd,0.,1.); } // where the dark racing line begins
    if(e>.05){ c=vec3(.0012,.0016,.0018); float gv=tr*(uTrap>.5?edge(e-6.,fd)*(1.-edge(e-ro+2.,fd)):0.), post=step(fract(s/12.),.06+fs*.02)*(1.-smoothstep(.07,.07+fd*1.4,abs(e-ro+.7)));
      c+=vec3(1.,.42,.12)*post*mk*2.; c+=vec3(.12,.075,.03)*gv*.35*(.4+.6*edge(sin(e*4.2),fd*4.2)*(1.-smoothstep(.2,.6,fd))); c+=vec3(.012,.030,.018)*(1.-gv)*mix(edge(sin(s*.34907),fs*.36),.4,smoothstep(2.,7.,fs)); } }
  c*=mix(.35,1.,fade); if(kind<2.5&&e<.3&&uWet>.01){ float nv=max(-t.y,0.); c+=(uHor*1.4+vec3(.02,.03,.04))*uWet*pow(1.-nv,6.)*.5; }
  c=mix(c,uFogCol,1.-exp(-pow(D*.0009,1.4)));
#endif
  gl_FragColor=vec4(c,1.); ${OUT} }`.replace(/LOOKN/g, LOOKS.indexOf(LOOK));

// --- everything beside the track that is built of boxes
export const props =
  /* glsl */ `${HEAD} ${INK} varying float vCl; uniform sampler2D uMap; varying vec4 vC; varying vec2 vU; varying vec3 vN;
void main(){ vec3 t=vW-cameraPosition; float D=length(t); t/=D; vec3 n=normalize(vN); bool bk=dot(n,t)>0.; if(bk) n=-n; vec3 a=texture2D(uMap,vU,CROWD).rgb*vC.rgb; bool board=vU.y>.586&&vU.y<.961; if(bk&&board) a=vec3(.30,.31,.33); float L=lamps(vW); vec3 c;
#if LOOKN==1
  float k=uNight>.5?smoothstep(.2,.5,L)*step(-.2,n.y):step(.12,dot(n,uSun)); c=ink(a,k)+a*vC.a; c=airy(c,t,D);
#elif LOOKN==2
  c=a*(uSunCol*lit(n,L)*.9+ambient(n)*dim(L))+a*vC.a; c=airy(c,t,D);
#else
  bool crowd=vU.x<.5&&vU.y<.414&&vU.y>.023; c=a*vec3(.010,.013,.018)+a*vC.a*.8; if(board&&!bk) c+=a*a*.42; // boards are lit from inside
  if(crowd&&!bk&&abs(n.y)<.35){ vec2 id=vec2(vU.x*104.,vW.y*1.9), f=fract(id)-.5; id=floor(id); float h=fract(sin(dot(vec3(id.x+floor(vW.x*.09)*7.,floor(vW.z*.09),id.y),vec3(12.99,78.23,37.72)))*43758.5); c+=vec3(.8,.9,1.)*step(.90,h)*(1.-smoothstep(.10,.4,length(f)))*(.35+.35*sin(uTime*(1.+h*3.)+h*90.)); } // phones held up in the stands
  c=mix(c,uFogCol,1.-exp(-pow(D*.0009,1.4)));
#endif
  gl_FragColor=vec4(c,1.); ${OUT} }`
    .replace(/LOOKN/g, LOOKS.indexOf(LOOK))
    .replace('CROWD', print ? 'vU.x<.5&&vU.y<.414?1.6:0.' : '0.');

// --- trees and people: vH up the crown, vL which side of it the sun is on, vC which picture
export const trees =
  /* glsl */ `${HEAD} ${INK} uniform sampler2D uMap; uniform vec3 uLeaf; varying vec2 vU,vL; varying float vT,vH,vC,vCl;
void main(){ vec4 x=texture2D(uMap,vU); float a=clamp((x.a-.42)/max(fwidth(x.a),.0001)+.5,0.,1.); if(a<.02) discard; vec3 t=vW-cameraPosition; float D=length(t); t/=D; vec3 c; bool folk=vC>11.5;
#if LOOKN==1
  float l=dot(x.rgb,vec3(.3,.6,.1)), k=smoothstep(-.10,.10,vL.x+.5*vL.y+(vH-.5)*.9+(l-.09)*3.); if(uNight>.5) k*=.4;
  c=folk?ink(x.rgb*1.3,1.):ink(mix(vec3(.052,.115,.060),vec3(.115,.185,.055),.5+.5*sin(vT*40.))*mix(vec3(1.),uLeaf,.5),k); c=airy(c,t,D);
#elif LOOKN==2
  float back=pow(max(dot(t,uSun),0.),4.); c=folk?x.rgb*vT*(uSunCol*.3+uSky*.7):x.rgb*vT*(uSunCol*(.10+.42*clamp(vL.x+.2,0.,1.)+.35*back*a)+uSky*.42)*vec3(1.05,.95,.8); c*=mix(.6,1.,vH); c=airy(c,t,D);
#else
  c=folk?x.rgb*.05:vec3(.0008,.0012,.0012); c=mix(c,uFogCol,1.-exp(-pow(D*.0009,1.4)));
#endif
  gl_FragColor=vec4(c,a); ${OUT} }`.replace(/LOOKN/g, LOOKS.indexOf(LOOK));

// --- the sky
export const sky =
  /* glsl */ `precision highp float; ${LIGHT} ${PICTURE} uniform sampler2D uNoi; uniform float uCloud; uniform vec3 uTint,uMoon; varying vec3 vD; varying vec2 vU;
void main(){ vec3 d=normalize(vD); float h=max(d.y,0.), sd=dot(d,uNight>.5?uMoon:uSun); vec3 c=mix(mix(uHor,uMid,smoothstep(0.,.26,h)),uZen,smoothstep(.10,.75,h));
#if LOOKN==1
  // paper sun with a ring round it, and long flat clouds with straight undersides
  float w=fwidth(sd)*1.2+1e-5, clear=1.-uRain; vec3 disc=uNight>.5?vec3(.86,.90,1.):mix(uFogSun,vec3(1.,.97,.86),.6);
  c=mix(c,mix(c,disc,.38),smoothstep(.9835-w,.9835+w,sd)*clear); c=mix(c,disc*1.15,smoothstep(.9925-w,.9925+w,sd)*clear);
  float az=vU.x, row=floor(h*17.+.5), f=h*17.+.5-row, u=az*6.28319+uTime*.0015, q=.5+.17*sin(u*3.+row*2.7)+.13*sin(u*7.+row*5.1)+.09*sin(u*16.+row*1.9)+.05*sin(u*37.+row*3.3), cut=mix(.70,.46,clamp(uCloud+uRain*.6,0.,1.)); float q2=fwidth(q)*1.2+.004, m=smoothstep(cut-q2,cut+q2,q-.55*abs(f-.35)*step(.35,f)-.10*(f<.35?(.35-f):0.))*step(1.5,row)*step(row,9.5)*step(.12,f);
  c=mix(c,mix(mix(uHor,vec3(1.,.98,.92),.5),uMid*.8,uNight>.5?.8:uRain*.8),m*.9);
#elif LOOKN==2
  vec4 k=pictureAt(vU); float s=max(sd,0.); if(uNight<.5) c+=uFogSun*(1.-uRain*.9)*(pow(s,5.)*.20+pow(s,40.)*.45+smoothstep(.9990,.9994,sd)*2.2); else c+=vec3(.8,.88,1.)*(smoothstep(.99985,.9999,sd)*.9+pow(s,300.)*.12)*(1.-uRain);
  k.a*=1.-exp(-h*9.)*.8; vec3 l=uNight>.5?vec3(.115,.13,.175)*k.r+uMid*k.g:uSunCol*vec3(1.,.82,.62)*k.r*.42+(uSky*.4+uMid*.35)*k.g; if(uNight<.5) l=mix(l,vec3(dot(l,vec3(.33))),uRain*.7); c=mix(c,l,k.a*.92); c=mix(c,mix(uFogCol,uFogSun,s*s*s*.8),exp(-h*9.));
#else
  c=mix(uZen,uMid,exp(-h*6.)); c=mix(c,uHor,exp(-h*17.)*(.35+.65*smoothstep(-.4,1.,dot(normalize(d.xz+1e-4),normalize(uSun.xz+1e-4)))));
  vec3 e=vec3(d.x,abs(d.y),d.z)*150., id=floor(e); float q=fract(sin(dot(id,vec3(12.9,78.2,37.7)))*43758.5); c+=vec3(.8,.9,1.)*step(.9935,q)*(1.-smoothstep(.0,.30,length(fract(e)-.5)))*(.25+fract(q*331.))*smoothstep(.10,.45,d.y)*(1.-uRain);
#endif
  gl_FragColor=vec4(c,1.); ${OUT} }`.replace(/LOOKN/g, LOOKS.indexOf(LOOK));

// --- bikes and riders
export const bikes =
  /* glsl */ `${HEAD} ${INK} uniform sampler2D uLiv; uniform vec3 uPal[7]; uniform float uHeat,uBrakeL,uCock,uShade,uMet; uniform vec3 uBand; varying vec4 vC; varying vec2 vM,vU,vA; varying vec3 vN,vP; varying float vY;
void main(){
#ifdef GHOST
 vec2 gq=floor(gl_FragCoord.xy); if(mod(gq.x+gq.y,2.)<.5||mod(gq.x+floor(gq.y*.5),2.)<.5) discard;
#endif
 vec3 t=vW-cameraPosition; float D=length(t); t/=D; vec3 n=normalize(vN); if(!gl_FrontFacing) n=-n; float ro=vM.x,me=vM.y; bool inside=!gl_FrontFacing&&vC.a>8.5&&ro<.4;
 vec3 a=inside?vec3(.016):vC.a>8.5?texture2D(uLiv,vU).rgb:vC.a>.5?uPal[int(vC.a+.5)]:vC.rgb; if(uCock>.5&&vC.a>8.5&&ro<.4&&vP.x>.28&&vP.x<.63&&vP.y>.93) a=vec3(.014);
 float L=lamps(vW), nv=max(dot(n,-t),0.), ao=mix(.55,1.,smoothstep(.0,.75,vY))*vA.x; vec3 h=normalize(uSun-t), c; float nh=max(dot(n,h),0.), sun=(uNight>.5?.3+.7*max(dot(n,uSun),0.):max(dot(n,uSun),0.))*vA.y*(1.-.82*uShade);
#if LOOKN==1
 if(vC.a<.5) a=max(a,vec3(.030,.029,.040)); float k=smoothstep(.16,.22,sun*mix(1.,min(L,1.2),step(.5,uNight))); c=ink(a*1.12,k); if(ro<.4&&!inside) c=mix(c,vec3(1.,.97,.9),smoothstep(.955,.965,nh)*k*.85);
 if(!inside) c=mix(c,uHor*.9,smoothstep(.22,.12,nv)*step(.0,n.y)*.35); c=airy(c,t,D);
#elif LOOKN==2
 if(vC.a<.5&&me<.6) a+=vec3(.012); vec3 F0=mix(vec3(vC.a>8.5&&ro<.4?.14:.04),a,me), F=F0+(1.-F0)*(1.-ro)*(1.-ro)*pow(1.-nv,5.); float p=mix(260.,10.,sqrt(ro)); c=a*(1.-me)*(uSunCol*sun*L+ambient(n)*ao*dim(L)+uSunCol*.10*(.5-.5*n.y))+skyRefl(reflect(t,n))*F*ao*(1.-ro)*(1.-ro)*1.3+uSunCol*sun*L*F*pow(nh,p)*(p*.06); c=airy(c,t,D);
#else
 float rim=pow(1.-nv,2.5); vec3 q=a/max(max(a.r,max(a.g,a.b)),.12); bool paint=vC.a>.5; c=a*(paint?.34:.08)*(.35+.65*max(n.y,0.))+(paint?q*1.15:vec3(.16,.21,.27))*rim*(.35+.65*max(n.y+.3,0.)); c+=vec3(.7,.85,1.)*pow(nh,60.)*(1.-ro)*.35; if(inside) c=vec3(.002);
 c=mix(c,uFogCol,1.-exp(-pow(D*.0009,1.4)));
#endif
 if(vC.a<.5&&vC.r>.88&&vC.g<.06) c+=vec3(1.6,.05,.02)*(uBrakeL+LOOKB);
 if(uHeat>.01&&vC.a<.5&&abs(vC.r-.10)<.002) c+=vec3(3.2,.55,.06)*uHeat*uHeat*(.05+LOOKB);
#ifdef GLASS
 gl_FragColor=vec4(mix(vec3(.02),uHor,pow(1.-nv,3.)*.6)*LOOKG,mix(.28,.7,pow(1.-nv,3.))*(1.-.78*uCock)); ${OUT} return;
#endif
 gl_FragColor=vec4(c,1.); ${OUT} }`
    .replace(/LOOKN/g, LOOKS.indexOf(LOOK))
    .replace(/LOOKB/g, black ? '.6' : '0.')
    .replace(/LOOKG/g, black ? '.3' : '1.');
