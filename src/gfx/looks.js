// Golden haze, the look of the game: the last warm light of the day, where soft air swallows whatever is far, and trees and stands stand in it as
// dark shapes. The style is also what keeps a phone cool: surfaces are worked out with a few sums and one or two texture reads for each pixel.
import { LIGHT, OUT } from './common.js';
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
// zenith, middle, horizon, air, air towards the sun, sunlight, skylight, how high the sun stands, sunI, skyI
const AIR = {
  day: ['#2560a8', '#7caad4', '#d8e5ee', '#c5d6e4', '#fff0d2', '#fff3df', '#9fc0e6', 28, 3.6, 1.25],
  late: ['#28477d', '#b87f74', '#f7b97c', '#cf9e7c', '#ffae5c', '#ffbe7d', '#91a4d4', 11, 3.8, 1.1],
  dawn: ['#356ba8', '#9cb6d4', '#f5dec2', '#cfd8df', '#ffe0b4', '#ffe2ba', '#a2bce0', 15, 3.4, 1.15],
  night: ['#040816', '#0c1532', '#342c3c', '#151b2c', '#2b2636', '#fff0d8', '#4b5b84', 62, 2.65, 0.46],
};
const FOG_D = { day: 0.00095, dawn: 0.00115, late: 0.0012, night: 0.00105 };
// a theme in the colours of the look
export function restyle(th) {
  const hr = hourOf(th),
    own = th.own?.[hr], // a circuit can bring its own light for an hour, in the same order, and how strong sun and sky are
    [zen, mid0, hor0, fog0, fogS, sunCol, sky, up, sunI = th.night ? 2.65 : 3.6, skyI = th.night ? 0.46 : 1.2] =
      own || AIR[hr],
    // each place has its own air: a subtle touch of it goes into the haze without muddying daylight skies
    [tint, k] = th.air || ['#ffffff', 0],
    [mid, hor, fogC] = own || th.night ? [mid0, hor0, fog0] : [mix(mid0, tint, k * 0.45), mix(hor0, tint, k * 0.3), mix(fog0, tint, k * 0.5)];
  return {
    ...th,
    zen,
    mid,
    hor,
    fogC,
    fogS,
    sunCol,
    sky,
    sunI,
    skyI,
    fog: FOG_D[hr],
    sun: [th.sun[0], up],
    dusk: th.night ? 0 : th.dusk,
    cloud: Math.min(th.cloud, 0.45),
    hills: th.hills.map(([c, ...r], i) => [mix(c, fogC, 0.36 + 0.18 * i), ...r]),
  };
}
const HEAD = /* glsl */ `precision highp float; ${LIGHT} varying vec3 vW; uniform sampler2D uNoi; varying vec4 vF;`;
// Golden haze works out the soft air at the corners of each triangle, not at every pixel: it changes slowly, and three powers and an exponential
// for each pixel of the screen are a good part of what warms a phone. The first piece goes before main() in a vertex shader, the second inside it
export const AIR_IN = /* glsl */ `varying vec4 vF; uniform vec3 uFogCol,uFogSun; uniform float uFogD;`;
export const AIR_AT = /* glsl */ `{ vec3 t=vW-cameraPosition; float D=length(t); t/=D; float s=max(dot(t,uSun),0.); s*=s*s; vF=vec4(mix(uFogCol,uFogSun,s*.8),1.-exp(-pow(D*uFogD,1.15))); }`;

// --- the ground. vG: metres from the middle and round the lap, where the racing line lies, how hard bikes work here
export const ground = /* glsl */ `${HEAD} varying vec3 vI; uniform sampler2D uTurf;
uniform vec3 uCalm; uniform vec4 uVerd,uWay; uniform float uHW,uStr,uTrap,uLandM,uDetail; uniform vec3 uTint,uAsph,uG1,uG2,uGrav,uRun,uK1,uK2,uS1,uS2,uLand; varying vec4 vG,vH; varying vec2 vK; varying vec3 vN,vS; varying float vPool;
float edge(float x,float w){ return smoothstep(-w,w,x); }
void main(){ vec3 t=vW-cameraPosition; float D=length(t); t/=D; float d=vG.x,s=vG.y,kind=vK.x,ad=abs(d),e=ad-uHW, fd=fwidth(d)+1e-4, fs=fwidth(s)+1e-4+uMove*.004; float L=lamps(vW); vec3 a, c;
  float gloss=0.,wetp=0.,str=.5,mark=.5;
  bool land=kind>2.5, paint=!land&&kind>1.5, kerb=!land&&!paint&&kind>.5; vec2 uv=land?vW.xz:vec2(d,s); float q=kerb||paint?.5:e>.05||land?.42:1.1;
  // grain: close by, speed draws it out into streaks that run the way you ride. How much goes by the distance alone, so that the change has no
  // edge anywhere, and halfway through the two are mixed at full strength
  float smear=D<70.?smoothstep(4.,18.,uMove*4.2/(D+D*D*.02)):0., tf=.5;
  if(D<70.){ float td=0.;
    if(smear<.99) td+=(1.-smear)*(texture2D(uTurf,uv*q).r-.5);
    if(smear>.01){ vec2 r=vW.xz-cameraPosition.xz; td+=smear*(texture2D(uTurf,vec2(r.y*uWay.x-r.x*uWay.y+uWay.z,(r.x*uWay.x+r.y*uWay.y+uWay.w)*.06)*q).r-.5); }
    tf=.5+td*inversesqrt(smear*smear+(1.-smear)*(1.-smear))*(1.-smoothstep(35.,70.,D))*(1.-.55*uWet); }
  if(!land&&D<160.){ vec4 z=texture2D(uNoi,vec2(d*.9,s*.0045)); str=z.b; mark=z.r; }
  // grass: green, with sweeps of gold where the light catches it, more of them towards the sun; mown in bands across, which rush by. Most of the
  // screen is road, so this is worked out only where there is any
  vec3 g=vec3(0.); if(e>-.25||(land&&uLandM<.5)){ float to=max(t.x*uSun.x+t.z*uSun.z,0.)*(1.-uRain)*(1.-uNight); to*=to; float mow=land?.5:mix(edge(sin(s*.2618),fs*.27),.5,clamp(fs*.09,0.,1.)), w0=smoothstep(.38,.72,vPool*.75+vS.x*.25+.14*to)*(1.-.75*uRain)*uVerd.w;
  g=mix(mix(uG1,uG2,.35)*vec3(.93,.87,.90),mix(uG2*vec3(1.0,.94,.66),uFogCol*vec3(.37,.335,.13),.30),w0)*(.66+.9*tf)*(.88+.24*mow)*(1.+.6*to*w0); g*=1.+(1.-uTint.y)*vec3(-1.05,.55,-.1); g=mix(g,vec3(dot(g,vec3(.3,.6,.1)))*vec3(.95,1.,.80),.45*uNight+.12*uRain)*mix(uVerd.rgb,vec3(.68,.86,.74),uRain); g*=mix(1.,min(1.,.12/dot(g,vec3(.3,.6,.1))),uRain); }
  float grit=clamp((tf-.5)*1.45+.5,0.,1.), spark=grit*grit;
  if(land) a=uLandM>.5?uLand*(.7+.5*tf):g;
  else if(paint) a=vec3(.62)*(.68+.52*grit);
  else if(kerb){ float kp=sin(s*2.51327), kb=mix(edge(kp,fs*2.6),.5,clamp(fs*.55,0.,1.)); a=mix(uK1,uK2,kb);
    // weathered matte concrete blocks with analytical 3D bevel relief and joint grooves (sheen only when wet)
    float w=str, g1=dot(a,vec3(.3,.6,.1)); a=mix(a,vec3(g1*.8+.10),.18+.34*smoothstep(.35,.75,tf)); a=mix(a,vec3(.62,.61,.58),smoothstep(.55,1.,vH.x));
    float kn=1.-smoothstep(22.,62.,D), bevel=mix(1.,.86+.14*smoothstep(.04,.20,abs(kp)),kn)*(1.+.15*cos(s*2.51327)*(1.-uRain*.6)*kn);
    a*=bevel*(.64+.48*grit)*(1.-(.58*exp(-vK.y*3.2)+.16*smoothstep(.46,.72,w))*smoothstep(.2,.6,vG.w+.25*w)); gloss=(.06+.46*uWet)*(.55+.7*grit); wetp=.25; }
  else { float dl=d-vG.z, hard=smoothstep(.30,.85,vG.w), x=dl*dl, rub=(exp(-x*.417)*mix(.6,.9,hard)+.25/(1.+x*.12+x*x*.008))*(.45+1.1*str); a=uAsph*uCalm*.84*(.46+.96*grit)*(.88+.24*str);
    // laid in lengths, and mended here and there: far enough apart to be seen going by at full speed, skipped past 140m where sub-pixel
    if(D<140.){ float sl=s*.0588, c0=floor(sl), f=sl-c0, h1=fract(sin(c0*91.7)*437.5), h2=fract(h1*37.3), so=.014+fs*.05+uMove*.0007, fd2=fd+.05; vec2 pc=abs(vec2(f-.5,d-(h2-.5)*1.5*uHW))-vec2(.16+.2*h2,.9+2.3*h1);
      float pt=(1.-edge(pc.x,so))*(1.-edge(pc.y,fd2))*step(.42,h1), seam=1.-smoothstep(so*.6,so*1.7,abs(f-.5-.3*(h1-.5))); float far=1.-smoothstep(.25,.9,fs*.0588*2.); a*=1.+((h1-.5)*.28-pt*.34-seam*.50)*far;
      wetp=clamp(pt+seam*.5+smoothstep(.50,.80,str)*.30,0.,1.)*mix(.4,1.,far); } a=mix(a,vec3(.020,.019,.019),clamp(rub,0.,.74));
    // black marks where bikes brake, slide and get back on the gas: thin lines that keep to the racing line, wander across it and end where they like
    if(uDetail>.5&&hard>.02&&D<115.){ float w=1.-smoothstep(1.2,4.6,abs(dl)), m=0.; for(int i=0;i<3;i++){ float k=float(i), c=floor(s/(37.+k*16.)+k*.37), f=fract(s/(37.+k*16.)+k*.37), h=fract(sin(c*17.3+k*5.1)*437.5), h3=fract(h*61.7);
      float x2=dl-(h-.5)*4.4-(h3-.5)*5.*(f-.5)-(h-.4)*3.*(f*f-.3); float on=smoothstep(.0,.12,f)*(1.-smoothstep(.55+.35*h3,.75+.25*h3,f))*step(.30-.3*hard,h3), wd=.045+.05*h;
      m=max(m,on*(1.-smoothstep(wd,wd+.035+fd,abs(x2)))*min(1.,wd*2./fd)*(.45+.55*h)); } a*=1.-.62*m*w*hard; } gloss=1.;
    a=mix(a,vec3(.66)*(.68+.52*grit)*(.85+.25*str),edge(ad-uHW+.34,fd)*(1.-edge(ad-uHW+.18,fd)));
    if(e>-.4){ vec3 o=g; float side=step(0.,d), ro=mix(vH.x,vH.y,side), tr=step(.5,mix(vH.z,vH.w,side)); if(uTrap>.5){ o=mix(o,uRun*uCalm*(.6+.7*tf),1.-edge(e-3.2,fd)); o=mix(o,uGrav*(.45+.95*tf)*(1.-.38*uWet),edge(e-6.,.3+fd)*(1.-edge(e-ro+2.2,.4+fd))); } else { vec3 r2=uRun*uCalm*(.6+.7*tf); if(uStr>.5){ float ph=fract(e/9.); r2=mix(r2,uS1,step(4.,e)*step(.12,ph)*step(ph,.42)); r2=mix(r2,uS2,step(4.,e)*step(.55,ph)*step(ph,.85)); } o=mix(r2,o,edge(e-ro+5.,fd)); }
      o=mix(g,o,tr); if(vK.y>.02) o=mix(o,vec3(.046,.105,.052)*(.65+.6*tf)*(1.-.2*smoothstep(.45,.7,str)),edge(vK.y-.5,.2)*edge(e-1.1,fd)*(1.-edge(e-2.35,fd+.02))); float w=edge(e-.2,.1+fd), pave=.75*uWet*(uTrap>.5?1.-edge(e-3.2,fd):1.-edge(e-ro+5.,fd))*tr; a=mix(a,o,w); gloss=mix(gloss,pave,w); } }
  a*=mix(1.,kerb?.8:.5,uWet*min(1.,gloss*1.5)); c=a*(uNight>.5?uSunCol*L+vI*dim(L):vI);
  if(gloss>.02){ // what the road gives back: mineral-sparkle sheen towards sun/lamps, and grain-broken sky reflections that turn glassy in puddles
    float ag=mix(.42+1.15*spark,.72+.52*grit,uWet);
    float h=max(uNight>.5?(t.x*uSun.x+t.z*uSun.z)*1.7:t.x*uSun.x-t.y*uSun.y+t.z*uSun.z,0.), h2=h*h, h8=h2*h2; h8*=h8; float h64=h8*h8; h64*=h64; h64*=h64; c+=gloss*uSunCol*L*vS.z*(1.-uRain)*(1.+.65*uNight)*(h8*.038+h64*.19)*ag;
    float fr=1.+t.y; fr=max(fr,0.); fr*=fr*fr; float pud=uWet*wetp, dryBrk=mix(.55+.85*grit,1.,uWet);
    float k=gloss*((fr*.32+.022)*dryBrk*mix(1.,.42,uNight*(1.-uWet))+uWet*(.09+.48*fr)+pud*(.20+.24*fr));
    c+=gloss*uSunCol*L*uWet*uNight*(.035+h8*.18+h64*.24)*(.35+str+pud)*(.65+.55*grit);
    vec3 m=mix(mix(uHor,uFogSun,uNight>.5?0.:h),uMid,min(1.,-t.y*4.)); m*=1.-.55*uWet*(1.-uNight)*(1.-smoothstep(.015,.075,-t.y)); c=mix(c,m,min(k,.92)); }
  c=mix(c,vF.rgb,vF.a);
  gl_FragColor=vec4(c,1.); ${OUT} }`;

// --- everything beside the track that is built of boxes
export const props = /* glsl */ `${HEAD} varying float vCl; varying float vSm; uniform sampler2D uMap; varying vec4 vC; varying vec2 vU; varying vec3 vN;
void main(){ vec3 t=vW-cameraPosition; float D=length(t); t/=D; vec3 n=normalize(vN); bool bk=dot(n,t)>0.; if(bk) n=-n; bool board=vU.y>.586&&vU.y<.961; vec3 a;
  // at speed what is painted on the walls at your sides runs together along the road, while far ahead it stays sharp
  // the phone's own filter for slanting pictures does the smearing: it is told that this pixel covers a long, thin piece of the wall
  if(vSm>0.&&vSm>abs(dFdx(vU.x))+abs(dFdy(vU.x))) a=textureGrad(uMap,vU,vec2(vSm,0.),vec2(0.,abs(dFdx(vU.y))+abs(dFdy(vU.y)))).rgb; else a=texture2D(uMap,vU).rgb;
  a*=vC.rgb; if(bk&&board) a=vec3(.30,.31,.33); float L=lamps(vW); vec3 c;
  c=a*(uSunCol*lit(n,L)*.9+ambient(n)*dim(L))+a*vC.a; c=mix(c,vF.rgb,vF.a);
  gl_FragColor=vec4(c,1.); ${OUT} }`;

// --- landmarks: big and far off, so their light is worked out at the corners and a pixel costs next to nothing
export const marksAt = /* glsl */ `precision highp float; ${LIGHT} attribute vec4 aC; varying vec4 vF; varying vec3 vC;
void main(){ vec3 vW=position, e=normalize(vW-cameraPosition), n=normal; if(dot(n,e)>0.) n=-n; float L=uNight>.5?.1:1.; vC=aC.rgb*(uSunCol*lit(n,L)*.9+ambient(n)*dim(L)+aC.a); ${AIR_AT} gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.); }`;
export const marks = /* glsl */ `precision highp float; ${LIGHT} varying vec4 vF; varying vec3 vC; void main(){ gl_FragColor=vec4(mix(vC,vF.rgb,vF.a),1.); ${OUT} }`;

// --- trees and people: vH up the crown, vL which side of it the sun is on, vC which picture
export const trees = /* glsl */ `${HEAD} uniform sampler2D uMap; uniform vec3 uLeaf; varying vec2 vU,vL; varying float vT,vH,vC,vCl,vB;
void main(){ vec4 x=texture2D(uMap,vU,vB); float a=clamp((x.a-.42-vB*.05)/max(fwidth(x.a),.0001)+.5,0.,1.); if(a<.08) discard; vec3 t=vW-cameraPosition; float D=length(t); t/=D; vec3 c; bool folk=vC>11.5;
  float back=max(dot(t,uSun),0.); back*=back; back*=back;
  c=folk?x.rgb*vT*(uSunCol*.3+uSky*.7):x.rgb*vT*(uSunCol*(.10+.44*clamp(vL.x+.2,0.,1.)+.42*back*(1.15-a*.35)*(1.-uNight))+uSky*.44)*vec3(1.04,.96,.82);
  c*=mix(.52,1.06,vH);
  // farther off a tree is a cohesive atmospheric silhouette
  if(!folk){ vec3 far=mix(uLeaf*uFogCol*vec3(.13,.15,.05),uFogCol*vec3(.34,.30,.22),.35)*(.55+.8*vH)*(1.+1.6*back*(1.-uNight)); c=mix(c,far,smoothstep(22.,115.,D)*(1.-uNight*.45)); } c=mix(c,vF.rgb,vF.a);
  gl_FragColor=vec4(c,a); ${OUT} }`;

// --- the sky: perspective 2-layer clouds (cumulus + high cirrus) with 1-tap sunward self-shadowing, and a crisp night starfield
export const skyAt = /* glsl */ `precision highp float; uniform vec3 uSun,uMoon,uHor,uMid,uZen,uFogCol,uFogSun; uniform float uNight,uRain; varying vec3 vD,vC; varying vec4 vF; varying vec2 vU;
void main(){ vD=position; vU=uv; float h=max(vD.y,0.), s=max(dot(normalize(vD),uNight>.5?uMoon:uSun),0.), s2=s*s; vC=mix(mix(uHor,uMid,smoothstep(0.,.26,h)),uZen,smoothstep(.10,.75,h)); if(uNight<.5) vC+=uFogSun*(1.-uRain*.9)*s2*s2*s*.20;
  vF=vec4(mix(uFogCol,uFogSun,s2*s*.8),exp(-h*9.)); vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position*100.,1.); gl_Position=p.xyww; }`;
export const sky = /* glsl */ `precision highp float; ${LIGHT} uniform sampler2D uNoi; uniform float uCloud,uSeed; uniform vec3 uMoon; varying vec3 vD,vC; varying vec4 vF; varying vec2 vU;
void main(){ vec3 nd=normalize(vD); float h=max(nd.y,0.), sd=dot(nd,uNight>.5?uMoon:uSun), s=max(sd,0.), s2=s*s, s8=s2*s2, dry=1.-uRain; s8*=s8; float s40=s8*s8; s40*=s40*s8; vec3 c=vC;
  if(uNight<.5) c+=uFogSun*((1.-uRain*.9)*s40*.45+smoothstep(.9966,.9971,sd)*1.4*dry);
  else { float mH=s40*s40*s40; c+=vec3(.82,.89,1.)*(smoothstep(.9996,.99968,sd)*.85+mH*.16+s8*.02)*dry; }
  float cMask=0.;
  if(h>.012&&h<.78&&uCloud>.02){
    vec2 cuv=nd.xz/(h+.20); float fade=smoothstep(.012,.14,h)*(1.-smoothstep(.58,.78,h));
    vec2 drift1=vec2(uTime*.0012+uSeed*3.1,uTime*.0006+uSeed*1.7);
    vec2 n1=texture2D(uNoi,cuv*.24+drift1).rg;
    float d1=dot(n1,vec2(.68,.32)), at=.61-.15*uCloud;
    if(d1>at-.05){
      float b=smoothstep(at-.05,at+.08,d1)*fade;
      // 1-tap sunward offset for real cloud self-shadowing & bright silver-lining edge
      float sh=dot(texture2D(uNoi,cuv*.24+drift1+uSun.xz*.038).rg,vec2(.68,.32));
      float litC=clamp(.55+(d1-sh)*4.2,0.,1.), rim=(1.-clamp((d1-at)*6.5,0.,1.))*(.35+.65*s2);
      vec3 l=uNight>.5?mix(uMid*1.45,vec3(.07,.09,.15),1.-litC*.5):mix(uMid*.56+uSky*.09,uFogSun*1.06,clamp(litC*(.28+.55*s2)+rim*.42,0.,1.));
      float cov=b*mix(.72,.46,uRain); c=mix(c,l,cov); cMask=cov;
    }
    // high thin cirrus wisps on clear/partly cloudy days
    if(uRain<.75){ float ci=texture2D(uNoi,cuv*.11+vec2(uTime*.0005+uSeed*5.3,uSeed*2.1)).g;
      float cb=smoothstep(.64,.82,ci)*fade*(1.-uRain)*(1.-cMask)*.28;
      vec3 cl=uNight>.5?uMid*1.3:mix(uHor,uFogSun,.35+.45*s2); c=mix(c,cl,cb); cMask=max(cMask,cb); }
  }
  // crisp night starfield above horizon haze, hidden behind clouds and rain
  if(uNight>.5&&h>.10&&dry>.35){
    vec2 sg=floor(nd.xz/(h+.35)*190.); float r=fract(sin(dot(sg,vec2(127.1,311.7)))*43758.545);
    if(r>.993){ float tw=.65+.35*sin(uTime*2.3+r*628.); c+=mix(vec3(.78,.86,1.),vec3(1.,.92,.82),fract(r*91.))*smoothstep(.993,.9995,r)*smoothstep(.10,.28,h)*(1.-cMask)*dry*tw*.85; }
  }
  gl_FragColor=vec4(mix(c,vF.rgb,vF.a),1.); ${OUT} }`;

// --- bikes and riders
export const bikes = /* glsl */ `${HEAD} uniform sampler2D uLiv; uniform vec3 uPal[9]; uniform vec4 uFlash; uniform float uHeat,uBrakeL,uCock,uShade,uMet,uSolid; varying vec4 vC; varying vec2 vM,vU,vA; varying vec3 vN,vP; varying float vY;
void main(){
 vec3 t=vW-cameraPosition; float D=length(t); t/=D;
#ifdef CLOSE
 // what comes right up against the eye is left out
 if(D<.22) discard;
#endif
 vec3 n=normalize(vN); if(!gl_FrontFacing) n=-n; float ro=vM.x,me=vM.y,rub=step(.95,ro); bool inside=!gl_FrontFacing&&vC.a>8.5&&ro<.4;
 vec3 a=inside?vec3(.016):vC.a>8.5?texture2D(uLiv,vU).rgb:vC.a>.5?uPal[int(vC.a+.5)]:vC.rgb; if(uCock>.5&&vC.a>8.5&&ro<.4&&vP.x>.28&&vP.x<.63&&vP.y>.93) a=vec3(.014);
 // carbon fibre: a twill of light and dark squares, gone before it could shimmer
 if(vC.a<.5&&abs(vC.r-.025)<.0006&&D<4.){ vec2 w=vec2(vP.x+vP.y*.6,vP.z+vP.y*.8)*170.; float f=smoothstep(.25,.7,max(fwidth(w.x),fwidth(w.y))); w=floor(w); a*=mix(mod(w.x+w.y,4.)<2.?1.7:.8,1.25,f); }
 // wet-tyre diagonal rain sipes up close on rubber bands
 if(uWet>.25&&rub>.5&&D<6.){ float si=sin((vP.x+vP.y)*75.+abs(vP.z)*135.); a*=.84+.16*smoothstep(-.2,.2,si); }
 // subtle radial cooling grooves on brake discs up close
 if(D<8.&&vC.a<.5&&abs(vC.r-.10)<.002){ float gr=sin(length(vP.xy-vec2(vP.x>0.?.735:-.715,vP.x>0.?.30:.325))*420.); a*=.86+.14*gr; }
 ro*=1.-.42*uRain; float L=lamps(vW), nv=max(dot(n,-t),0.), ao=mix(.55,1.,smoothstep(.0,.75,vY))*vA.x; vec3 h=normalize(uSun-t), c; float nh=max(dot(n,h),0.), sun=(uNight>.5?.3+.7*max(dot(n,uSun),0.):max(dot(n,uSun),0.))*vA.y*(1.-.82*uShade);
 // colours stay crisp close up and soften with distance; glossy fairings get a tight clear-coat lobe while tyres/leathers stay matte
 float g2=dot(a,vec3(.3,.55,.15)), rim=gl_FrontFacing?1.-nv:0., b2=max(dot(t,uSun),0.), sh=(1.-ro)*(1.-ro); a=mix(a,vec3(g2)*mix(vec3(1.),uFogCol*1.15,.55),.02+.32*clamp(D*.013,0.,1.)); if(vC.a<.5&&me<.6) a+=vec3(.012)*(1.-rub*.75); rim*=1.-.85*rub*(1.-uRain); rim*=rim; rim*=rim; b2*=b2; nh*=nh; nh*=nh; nh*=nh; nh*=nh; float nh48=nh*nh*nh;
 c=a*(uSunCol*sun*L+ambient(n)*ao*dim(L)*1.1+uSunCol*.10*(.5-.5*n.y))+uSunCol*sun*L*(nh*sh*(.10+.5*me)+nh48*step(ro,.35)*(.28+.22*me)*(1.-uRain*.55))+uFogSun*rim*(.15+1.05*b2)*(1.-uRain*.8)*(1.-.85*uNight)*ao;
 // from the saddle you see the rain stand in beads on the tank
 if(uCock>.5&&uRain>.2&&n.y>.2&&D<2.){ vec2 q=vP.xz*62.+vP.y*9., k=floor(q); float r1=fract(sin(dot(k,vec2(12.9,78.2)))*437.5); if(r1>.42){ vec2 f=(fract(q)-.5-(r1-.7)*.5)/(.14+.26*fract(r1*17.)); float r2=dot(f,f); if(r2<1.) c=c*(.62+.3*r2)+uHor*(.10+.75*smoothstep(.35,.05,dot(f-vec2(.35,-.3),f-vec2(.35,-.3)))); } }
 // lacquer mirrors the road below and the sky/floodlights above (skipped on distant rivals for GPU savings)
 if(ro<.35&&D<55.){ float up=t.y-2.*dot(t,n)*n.y; vec3 topR=mix(uHor,uHor*.35+uSunCol*.28*L,uNight); c+=mix(vec3(.05,.045,.04)*uSky,topR,smoothstep(-.06,.16,up))*(.024+.48*rim+me*.14)*ao;
   // smoked-iridium Fresnel tint on helmet visors (ro < .06, me > .5)
   if(ro<.06&&me>.5) c+=mix(vec3(.12,.38,.52),vec3(.55,.28,.10),nv)*(.08+.32*rim)*ao*(1.-.5*uNight); }
 // a burst at the exhaust lights up what is near it for a moment
 if(uFlash.w>.01){ vec3 d=uFlash.xyz-vW; float q=dot(d,d); c+=vec3(1.,.40,.10)*(a*3.+.05)*uFlash.w*max(dot(n,d)/sqrt(q+.001)*.7+.3,0.)/(1.+q*14.); }
 // soft local ruby bounce on the tail cowl and wings when the brake/rain LED is lit (close/mid bikes only)
 if(uBrakeL>.05&&vP.x<-.42&&D<35.){ vec3 bd=vec3(-.88,1.165,0.)-vP; float bq=dot(bd,bd); float glow=uBrakeL*(.22+.78*max(uNight,uRain*.75))/(1.+bq*34.); c+=vec3(1.15,.045,.015)*(a*2.+.06)*glow*(1.-smoothstep(0.,.22,bq)); }
 c=mix(c,vF.rgb,vF.a);
 if(vC.a<.5&&vC.r>.88&&vC.g<.06) c+=vec3(2.4,.10,.03)*uBrakeL;
 if(uHeat>.01&&vC.a<.5&&abs(vC.r-.10)<.002) c+=vec3(3.2,.55,.06)*uHeat*uHeat*.05;
#ifdef GLASS
 float gv=1.-nv; gv*=gv*gv;
 gl_FragColor=vec4(mix(vec3(.02),uHor,gv*.6),mix(.28,.7,gv)*(1.-.78*uCock)); ${OUT} return;
#endif
 float al=1.;
#ifdef GHOST
 al=.46;
#endif
#ifdef CLOSE
 al=uSolid*smoothstep(.22,.7,D);
#endif
 gl_FragColor=vec4(c,al); ${OUT} }`;
