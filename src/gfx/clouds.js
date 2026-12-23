// Clouds with depth. They are worked out once for each circuit and hour: light is followed through a real volume of cloud,
// from far away on the horizon to overhead, and the result is kept as a picture wrapped round the sky. Drawing it costs one
// look at that picture for each pixel, less than the flat clouds it replaced.
//
// The picture holds: R sunlight scattered towards the eye, G light from the open sky, B how much sun reaches the air below
// the clouds (for shafts of light), A how much of the sky behind is covered. Colours are added when it is drawn, so it can
// follow the hour and the weather.
import * as T from '../../vendor/three.min.js';
import { U } from './common.js';

const SLICE = 8, // slices of noise in a row, 8 x 8 of them
  TILE = 128,
  quad = 'void main(){ gl_Position=vec4(position.xy,0.,1.); }';

// a block of noise that repeats in every direction, laid out as slices side by side
const NOISE = /* glsl */ `precision highp float; precision highp int;
uvec3 h3(uvec3 v){ v=v*1664525u+1013904223u; v.x+=v.y*v.z; v.y+=v.z*v.x; v.z+=v.x*v.y; v^=v>>16u; v.x+=v.y*v.z; v.y+=v.z*v.x; v.z+=v.x*v.y; return v; }
vec3 hv(vec3 p,float n){ p=mod(p,n); return vec3(h3(uvec3(p)+uvec3(uint(n)*7u))&65535u)/65535.; }
float cells(vec3 p,float n){ p*=n; vec3 i=floor(p),f=p-i; float m=1.; for(int z=-1;z<2;z++)for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){ vec3 g=vec3(x,y,z); vec3 o=g+hv(i+g,n)-f; m=min(m,dot(o,o)); } return 1.-sqrt(m); }
float puffs(vec3 p,float n){ return cells(p,n)*.625+cells(p,n*2.)*.25+cells(p,n*4.)*.125; }
float grad(vec3 p,float n){ p*=n; vec3 i=floor(p),f=p-i,u=f*f*f*(f*(f*6.-15.)+10.); float r[8]; int k=0;
  for(int z=0;z<2;z++)for(int y=0;y<2;y++)for(int x=0;x<2;x++){ vec3 g=vec3(x,y,z); r[k++]=dot(hv(i+g,n)*2.-1.,f-g); }
  return mix(mix(mix(r[0],r[1],u.x),mix(r[2],r[3],u.x),u.y),mix(mix(r[4],r[5],u.x),mix(r[6],r[7],u.x),u.y),u.z); }
void main(){
  vec2 q=mod(gl_FragCoord.xy,128.), t=floor(gl_FragCoord.xy/128.);
  vec3 p=vec3((q-1.)/126.,(t.x+t.y*8.)/64.); p=fract(p);
  float a=0.,w=.5,n=4.; for(int i=0;i<4;i++){ a+=w*grad(p,n); n*=2.; w*=.55; }
  float b=clamp(a*.9+.5,0.,1.), c=puffs(p,4.);
  gl_FragColor=vec4(clamp((b-(1.-c)*.62)/(1.-(1.-c)*.62),0.,1.),c,puffs(p,8.),cells(p,14.));
}`;

const SKY = /* glsl */ `precision highp float; uniform sampler2D uVol,uNoi; uniform vec2 uSize; uniform vec3 uS; uniform vec4 uLook; uniform vec4 uTow[3]; uniform float uSeed,uSteps;
// uLook: how much cloud, how tall it grows (km), how much thin high cloud, how dark and thick
const float R=6371.;
vec4 vol(vec3 p){ p=fract(p); float z=p.z*64., a=floor(z), b=mod(a+1.,64.); vec2 u=p.xy*126.+1.;
  return mix(textureLod(uVol,(vec2(mod(a,8.),floor(a/8.))*128.+u)/1024.,0.),textureLod(uVol,(vec2(mod(b,8.),floor(b/8.))*128.+u)/1024.,0.),z-a); }
float far(float dy,float h){ return R*(sqrt(dy*dy+2.*h/R)-dy); } // distance along a ray to a height, over a round earth
float alt(vec3 d,float t){ return d.y*t+t*t*(1.-d.y*d.y)/(2.*R); }
const float LOW=1.25; float blur=0.; // blur: detail finer than a stride is left out
// p: km east, height, km south
float dens(vec3 p,bool fine){
  float h=p.y; if(h<LOW-.06) return 0.;
  vec4 w=textureLod(uNoi,p.xz*.0105+uSeed,0.), w2=textureLod(uNoi,p.zx*.031+uSeed*1.7,0.);
  float c=clamp((w.r*.6+w2.g*.4-.5)*3.1+uLook.x-(uLook.w<1.1?1.15*smoothstep(.80,.995,dot(normalize(p),uS)):0.),0.,1.); // thinner round the sun, as the land below is lit by it
  float top=LOW+.25+uLook.y*c, big=0.;
  for(int i=0;i<3;i++){ vec2 q=(p.xz-uTow[i].xy)/uTow[i].z; float r=dot(q,q), g=exp(-r*1.15), H=uTow[i].w, u=h/H; // towers, with a flat head that spreads in the wind
    if(r>9.) continue; float e=smoothstep(.12,.42,g), a=smoothstep(.70,.86,u)*smoothstep(.30,.75,exp(-r*.33));
    c=max(c,max(e,a*.8)); big=max(big,max(e,a)); top=max(top,max(LOW+(H-LOW)*smoothstep(.10,.80,g),H*a)); }
  if(h>top||c<.03) return 0.;
  float f=max(h-LOW,0.)/(top-LOW), shape=smoothstep(-.01,.10,f+.02)*(1.-pow(f,3.)*.62);
  vec4 n=vol(vec3(p.x,p.z,h*1.5)/mix(12.5,15.,big)+uSeed*.31);
  float b=n.r*.62+n.g*.48+big*.10, k=min(c*1.25,1.)*shape;
  float d=clamp((b-(1.-k*.84))/max(.05,k*.84),0.,1.); if(d<=0.) return 0.;
  if(fine){ vec4 m=vol(vec3(p.x+h*.3,p.z,h)/2.7+.37), m2=mix(vol(vec3(p.x,p.z+h*.2,h)/.71),vec4(.55),blur); float e=m.g*.36+mix(m.b,.55,blur*.6)*.22+m2.g*.26+m2.b*.16; // billows on top, torn wisps underneath
    e=mix(e,1.-e,clamp(f*5.,0.,1.)); e=mix(e,.52,blur*.8); d=clamp((d-e*.60*(1.-d*.5))/.60,0.,1.); }
  return min(d*5.,1.)*mix(.6,1.3,clamp(f*1.8,0.,1.));
}
float hg(float c,float g){ return (1.-g*g)/pow(max(1.+g*g-2.*g*c,1e-3),1.5)*.0796; }
float shadow(vec3 p,float far){ float o=0.,s=.10,t=.05; for(int i=0;i<6;i++){ o+=dens(p+uS*(t+s*.5),i<2)*s; t+=s; s*=far; } return o; }
void main(){
  vec2 q=gl_FragCoord.xy/uSize; float a=(q.x-.5)*6.2831853, y=pow(q.y,1.4), r=sqrt(max(0.,1.-y*y));
  vec3 d=vec3(cos(a)*r,y,sin(a)*r); float cs=dot(d,uS);
  float t0=far(y,LOW), t1=min(far(y,max(LOW+.4+uLook.y,max(uTow[0].w,max(uTow[1].w,uTow[2].w)))),130.), n=uSteps, dt=(t1-t0)/n;
  float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))), t=t0+dt*j*.35, tr=1., sun=0., sky=0., mean=0., wt=0.;
  float ph=mix(hg(cs,.72),hg(cs,-.18),.45)*4.4, sig=13.*uLook.w, near=min(dt*.36,.13+.0035*t0), most=ceil(dt*1.7/near)+1., idle=99.; blur=clamp(near*2.6-.35,0.,1.);
  // long strides through clear air, short ones inside a cloud
  for(int i=0;i<420;i++){ if(t>t1||tr<.012) break;
    float h=alt(d,t); vec3 p=vec3(d.x*t,h,d.z*t); blur=clamp(near*2.6-.35+(t-13.)*.034,0.,1.);
    if(idle>most){ if(dens(p,false)<=0.){ t+=dt; continue; } t=max(t0,t-dt+near*(.3+.7*j)); idle=0.; continue; }
    float e=dens(p,true);
    if(e>.002){
      idle=0.;
      float o=shadow(p,1.75)*sig, x=e*sig*near*.55, b=1.-exp(-x);
      // light that has bounced around inside: each round is dimmer, softer, and has forgotten more of where the sun was
      float l=exp(-o)*(.55+ph)+.55*exp(-o*.32)*(.62+ph*.45)+.32*exp(-o*.09);
      l*=1.-.30*exp(-e*sig*.16-o*.8)*(1.-smoothstep(.2,.9,cs)); // edges look darker with the sun behind you
      float up=clamp((h-LOW)/2.6,0.,1.);
      sun+=tr*b*l; sky+=tr*b*(.40+.60*up)*(1.-.35*e); mean+=tr*b*t; wt+=tr*b; tr*=1.-b;
    } else idle+=1.;
    t+=near; }
  float cov=1.-tr;
  if(wt>0.){ sun/=wt; sky/=wt; mean/=wt; }
  cov*=exp(-max(mean-16.,0.)*.020)*(1.-smoothstep(85.,125.,mean)); // far off, haze takes over
  // thin ice cloud, very high: long combed streaks
  { float tc=far(y,9.5); vec2 p=d.xz*tc; float s=sin(uSeed*9.), c=cos(uSeed*9.); vec2 u=vec2(p.x*c-p.y*s,p.x*s+p.y*c); vec2 bend=(vol(vec3(u/150.,.2)).rg-.5)*14.; u+=bend;
    float f=vol(vec3(u.x/150.,u.y/42.,.1)).r*.42+vol(vec3(u.x/58.,u.y/13.,.6)).g*.33+vol(vec3(u.x/23.,u.y/4.4,.4)).g*.25;
    float m=vol(vec3(u/210.,.8)).g; float z=smoothstep(.36,.78,f+(m-.5)*.9)*uLook.z*.66*exp(-max(tc-60.,0.)*.012);
    float k=z*(1.-cov); float l=.72+ph*.8; sun=(sun*cov+l*k)/max(cov+k,1e-4); sky=(sky*cov+.85*k)/max(cov+k,1e-4); cov+=k; }
  // shafts: walk the clear air under the clouds and ask how much sun gets down to it
  float sh=0.; for(float i=0.;i<14.;i++){ float s=(i+j)/14.; float tt=min(t0,46.)*s; vec3 p=vec3(d.x*tt,alt(d,tt),d.z*tt); float k=far(uS.y,LOW+.5)-far(uS.y,max(p.y,.01)); vec3 c=p+uS*max(k,0.); float o=dens(vec3(c.x,LOW+.5,c.z),false)*.6+dens(vec3(c.x,LOW+.9,c.z)+uS*.5,false)*.6; sh+=exp(-o*3.2); } sh/=14.;
  gl_FragColor=vec4(sqrt(clamp(sun/2.6,0.,1.)),sqrt(clamp(sky,0.,1.)),sh,cov)+(fract(j*7.13)-.5)/255.;
}`;

// The walk through the clouds starts at a slightly different depth in every pixel, which leaves a fine grain. The offsets are spread evenly
// over each three by three pixels, so averaging those takes it out, and pixels that differ by more than grain are left alone.
// Clear pixels next to a cloud take on its colour, or black would creep in around every edge when the picture is magnified.
const SMOOTH = `precision highp float; uniform sampler2D uRaw; uniform vec2 uSize;
void main(){ vec4 c=texture2D(uRaw,gl_FragCoord.xy/uSize), s=vec4(0.), g=vec4(0.); float n=0.;
  for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec4 t=texture2D(uRaw,(gl_FragCoord.xy+vec2(x,y))/uSize), e=abs(t-c); float d=max(max(e.r,e.g),e.a)/.11, w=1./(1.+d*d*d*d); s+=t*w; n+=w; w=max(w,c.a<.04?1.:0.)*(t.a+1e-5); g+=vec4(t.rg*w,w,0.); }
  gl_FragColor=vec4(g.rg/g.b,s.ba/n); }`;

let vol = null,
  scene,
  mesh;
const draw = (r, cam, mat, rt, x, y, w, h) => {
  if (!scene) {
    scene = new T.Scene();
    mesh = new T.Mesh(new T.PlaneGeometry(2, 2));
    mesh.frustumCulled = false;
    scene.add(mesh);
  }
  mesh.material = mat;
  const was = r.getRenderTarget(),
    auto = r.autoClear;
  rt.viewport.set(x, y, w, h);
  rt.scissor.set(x, y, w, h);
  rt.scissorTest = true;
  r.autoClear = false;
  r.setRenderTarget(rt);
  r.render(scene, cam);
  r.setRenderTarget(was);
  r.autoClear = auto;
};
const target = (w, h, wrap) =>
  new T.WebGLRenderTarget(w, h, {
    depthBuffer: false,
    generateMipmaps: false,
    minFilter: T.LinearFilter,
    magFilter: T.LinearFilter,
    wrapS: wrap ? T.RepeatWrapping : T.ClampToEdgeWrapping,
    wrapT: T.ClampToEdgeWrapping,
  });
const pass = (fragmentShader, uniforms) =>
  new T.ShaderMaterial({ uniforms, vertexShader: quad, fragmentShader, depthTest: false, depthWrite: false });

export class Clouds {
  constructor(r, cam) {
    this.r = r;
    this.cam = cam;
    this.kept = new Map(); // finished pictures, newest last
    this.lot = 2; // strips sent at a time
    this.fence = null; // set while the graphics chip is still busy with them
  }
  // ask for a picture of this sky; it is worked out a strip at a time
  want(key, look, sun, width) {
    const old = this.kept.get(key);
    if (old && old.width === width) {
      this.kept.delete(key);
      this.kept.set(key, old);
      return old;
    }
    if (!vol) {
      vol = target(SLICE * TILE, SLICE * TILE);
      const m = pass(NOISE, {});
      for (let i = 0; i < 8; i++) draw(this.r, this.cam, m, vol, 0, i * TILE, SLICE * TILE, TILE);
      m.dispose();
    }
    // a place that was left before its sky was done
    for (const [k, v] of this.kept)
      if (v.mat && !k.startsWith(key.replace(' storm', ''))) {
        v.mat.dispose();
        v.dispose();
        this.kept.delete(k);
      }
    const rt = target(width, Math.round(width * 0.1875), 1),
      m = pass(SKY, {
        uVol: { value: vol.texture },
        uNoi: U.uNoi,
        uSize: { value: new T.Vector2(rt.width, rt.height) },
        uS: { value: sun.clone() },
        uLook: { value: new T.Vector4(look.cover, look.tall, look.high, look.thick) },
        uTow: { value: look.towers.map(t => new T.Vector4(...t)) },
        uSeed: { value: look.seed },
        uSteps: { value: width > 3000 ? 110 : width > 1500 ? 84 : 60 },
      });
    rt.at = 0;
    rt.mat = m;
    const raw = (rt.raw = target(rt.width, rt.height, 1));
    rt.addEventListener('dispose', () => raw.dispose());
    this.kept.set(key, rt);
    // two skies are enough: this one, and the same with rain in it
    while (this.kept.size > 3) {
      const [k, v] = this.kept.entries().next().value;
      v.mat?.dispose();
      v.dispose();
      this.kept.delete(k);
    }
    return rt;
  }
  // the graphics chip has lost everything it held
  reset() {
    vol = this.fence = null;
    this.kept.clear();
  }
  // Draw the next strips of whatever isn't finished, at most n of them; true while there is more to do.
  // Nothing new is sent before the last lot is done, so a slow graphics chip is never buried in work.
  step(n = 1) {
    const gl = this.r.getContext(),
      now = performance.now();
    if (this.fence) {
      if (gl.clientWaitSync(this.fence, 0, 0) === gl.TIMEOUT_EXPIRED) return true;
      gl.deleteSync(this.fence);
      this.fence = null;
      const ms = now - this.sent;
      this.lot = ms < 9 ? Math.min(16, this.lot * 2) : ms > 24 ? Math.max(1, this.lot >> 1) : this.lot;
    }
    const todo = [...this.kept.values()].reverse().filter(v => v.mat);
    if (!todo.length) return false;
    n = Math.min(n, this.lot);
    const rt = todo[0],
      w = Math.ceil(rt.width / 128);
    while (rt.mat && n-- > 0) {
      draw(this.r, this.cam, rt.mat, rt.raw, rt.at * w, 0, Math.min(w, rt.width - rt.at * w), rt.height);
      if (++rt.at * w >= rt.width) {
        const m = pass(SMOOTH, { uRaw: { value: rt.raw.texture }, uSize: { value: new T.Vector2(rt.width, rt.height) } });
        draw(this.r, this.cam, m, rt, 0, 0, rt.width, rt.height);
        m.dispose();
        rt.raw.dispose();
        rt.mat.dispose();
        rt.mat = null;
      }
    }
    this.fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    this.sent = now;
    return true;
  }
}
