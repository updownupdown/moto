// Shared look: light, haze and colour for every surface in the game. One set of uniforms drives all shaders.
import * as T from '../../vendor/three.min.js';
// Every phone compiles shaders in its own way. If one refuses, the game starts again with the plainer versions of them.
const FLAG = 'moto.plain.2';
export const PLAIN = (() => {
  try {
    return localStorage.getItem(FLAG) === '1';
  } catch {
    return false;
  }
})();
export function refused(gl, prog, vs, fs) {
  const why = [gl.getProgramInfoLog(prog), gl.getShaderInfoLog(vs), gl.getShaderInfoLog(fs)].filter(Boolean).join(' | ');
  console.error('shader refused', why);
  try {
    localStorage.setItem('moto.why', why.slice(0, 600));
    if (PLAIN) return;
    localStorage.setItem(FLAG, '1');
    location.reload();
  } catch {}
}
export const lin = h => {
  const c = new T.Color(h);
  return new T.Vector3(c.r, c.g, c.b);
};
const v3 = (x = 0, y = 0, z = 0) => ({ value: new T.Vector3(x, y, z) }),
  f = (v = 0) => ({ value: v });
export const U = {
  uSun: v3(0, 1, 0),
  uSunCol: v3(1, 1, 1),
  uSky: v3(0.3, 0.4, 0.6),
  uGnd: v3(0.2, 0.2, 0.15),
  uFogCol: v3(0.6, 0.7, 0.8),
  uFogSun: v3(1, 0.9, 0.7),
  uFogD: f(0.0006),
  uTime: f(0),
  uWet: f(0),
  uDry: f(0), // how far the racing line has dried ahead of the rest
  uSpeed: f(0),
  uMove: f(0), // how fast the eye itself passes over the ground
  uNight: f(0),
  uNoi: f(null),
  uTurf: f(null), // close up: blades of grass, stones in the tarmac, worn paint
  uZen: v3(0.1, 0.25, 0.6),
  uHor: v3(0.6, 0.7, 0.85),
  uCloud: f(0.4),
  uMid: v3(0.3, 0.5, 0.8), // the sky between horizon and zenith
  uMoon: v3(0, 1, 0),
  uSkyA: f(null), // the clouds worked out for this place and hour
  uSkyB: f(null), // and the same place in the rain
  uSkyK: v3(0, 0, 0), // how far each of them shows, and how far the clouds have drifted
  uRain: f(0),
  uTint: v3(1, 1, 1),
  uLamp: f(null), // light from the masts on the ground, seen from above (night only)
  uLampB: { value: new T.Vector4(0, 0, 1, 1) }, // where that picture lies: corner, and one over its size
  uMist: v3(0, 0, 1), // ground mist: density, the height it lies at, how quickly it thins above that
};
export const LIGHT = /* glsl */ `${PLAIN ? '\n#define PLAIN' : ''}
uniform vec3 uSun,uSunCol,uSky,uGnd,uFogCol,uFogSun,uZen,uMid,uHor,uMist; uniform float uFogD,uTime,uWet,uDry,uSpeed,uMove,uNight,uRain;
uniform sampler2D uLamp; uniform vec4 uLampB;
// strength of the floodlights at a point: 1 is well lit, 0 is out in the dark
float lamps(vec3 w){ if(uNight<.5) return 1.; float v=texture2D(uLamp,(w.xz-uLampB.xy)*uLampB.zw).r*2.; return v*1.08/(1.+.3*v); } // the eye doesn't let the brightest spots run away
// direct light on a fixed surface: the sun by day, masts on every side at night
float lit(vec3 n,float L){ return uNight>.5?L*(.52+.48*max(n.y,0.)):max(dot(n,uSun),0.); }
float dim(float L){ return uNight>.5?.22+.78*min(L,1.2):1.; }
vec3 ambient(vec3 n){ return mix(uGnd,uSky,n.y*.5+.5); }
vec3 skyRefl(vec3 r){ float h=max(r.y,0.); vec3 c=mix(mix(uHor,uMid,smoothstep(0.,.26,h)),uZen,smoothstep(.10,.82,h)); return mix(c,uGnd*.9,(1.-smoothstep(-.06,.02,r.y))); }
// how much mist lies between the eye and a point: it is thickest at uMist.y and fades with height
float mist(vec3 toP,float dist){ float d=clamp(toP.y*dist*uMist.z,-6.,30.); float m=abs(d)<.01?1.:(1.-exp(-d))/d; return 1.-exp(-uMist.x*dist*m*exp(-max((cameraPosition.y-uMist.y)*uMist.z,-1.))); }
vec3 haze(vec3 c,vec3 toP,float dist){ float a=1.-exp(-pow(dist*uFogD,1.25)); float s=pow(max(dot(toP,uSun),0.),6.); c=mix(c,mix(uFogCol,uFogSun,s*.75),a); if(uMist.x>0.) c=mix(c,mix(uFogCol,uFogSun,s*.6),mist(toP,dist)); return c; }
`;
// The clouds as they were worked out for this place: see clouds.js for what the four numbers hold
export const PICTURE = /* glsl */ `
uniform sampler2D uSkyA,uSkyB; uniform vec3 uSkyK;
vec4 pictureAt(vec2 u){ u.x+=uSkyK.z; vec4 k=vec4(0.,0.,1.,0.);
  if(uSkyK.x>0.){ vec4 a=textureLod(uSkyA,u,0.); a.rg*=a.rg; k=mix(k,a,uSkyK.x); }
  if(uSkyK.y>0.){ vec4 b=textureLod(uSkyB,u,0.); b.rg*=b.rg; k=mix(k,b,uSkyK.y); } return k; }`;
// Shadows of clouds drifting over the land: 1 in the sun, less under a cloud. Goes after uNoi and uCloud in a shader.
export const DRIFT = /* glsl */ `
float drift(vec2 p){ float k=4.*uCloud*(1.-uCloud)*(1.-uNight)*(1.-uRain); return 1.-.46*k*smoothstep(.50,.60,textureLod(uNoi,p*.0003+uTime*vec2(.0013,.0007),1.).r); }`;
// The last step for every pixel: brightness, the screen's colour curve and a gentle grade for deeper shadows. The exact curve takes three powers;
// this one follows it to within a few steps in 255 with a square root
export const OUT = /* glsl */ `{ vec3 g=gl_FragColor.rgb*toneMappingExposure; float m=min(g.r,min(g.g,g.b)); g-=m<.08?m-6.25*m*m:.04; g=mix(g,1.-.0576/(max(g,vec3(.76))-.52),step(.76,g)); g=sqrt(max(g,vec3(0.))); g*=1.1214-g*(.0754+.0504*g);
  g=mix(g,g*g*(3.-2.*g),.28*(1.-uRain)*(1.-.7*uNight)); gl_FragColor.rgb=mix(vec3(dot(g,vec3(.25,.65,.10))),g,1.07); }`;
export function loadTextures() {
  const L = new T.TextureLoader(),
    g = (n, srgb, rep, an = 4) =>
      L.loadAsync(new URL('../../assets/' + n, import.meta.url).href).then(t => {
        t.colorSpace = srgb ? T.SRGBColorSpace : T.NoColorSpace;
        if (rep) t.wrapS = t.wrapT = T.RepeatWrapping;
        t.anisotropy = an;
        t.generateMipmaps = true;
        t.minFilter = T.LinearMipmapLinearFilter;
        return t;
      });
  return Promise.all([
    g('noise.webp', 0, 1, 2),
    g('turf.webp', 0, 1, 3),
    g('trees.webp', 1, 0, 2),
    g('crowd.webp', 1, 1, 4),
  ]).then(([noise, turf, trees, crowd]) => {
    U.uNoi.value = noise;
    U.uTurf.value = turf;
    return { noise, trees, crowd };
  });
}
export const rng = seed => {
  let s = seed >>> 0 || 1;
  return () => {
    s |= 0;
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};
export const smooth = (a, b, x) => {
  x = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return x * x * (3 - 2 * x);
};
// value noise for terrain
const P = new Uint8Array(512);
{
  const r = rng(99);
  for (let i = 0; i < 256; i++) P[i] = P[i + 256] = r() * 256;
}
export const vnoise = (x, y) => {
  const xi = Math.floor(x),
    yi = Math.floor(y),
    u = x - xi,
    v = y - yi,
    a = u * u * (3 - 2 * u),
    b = v * v * (3 - 2 * v),
    h = (i, j) => P[P[(xi + i) & 255] + ((yi + j) & 255)] / 255;
  return (h(0, 0) * (1 - a) + h(1, 0) * a) * (1 - b) + (h(0, 1) * (1 - a) + h(1, 1) * a) * b;
};
export const fbm2 = (x, y, o = 4) => {
  let s = 0,
    a = 0.5,
    n = 0;
  for (let i = 0; i < o; i++) {
    s += a * vnoise(x, y);
    n += a;
    x = x * 2.03 + 17;
    y = y * 2.03 + 9;
    a *= 0.5;
  }
  return s / n;
};
