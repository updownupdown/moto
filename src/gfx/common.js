// Shared look: light, haze and colour for every surface in the game. One set of uniforms drives all shaders.
import * as T from '../../vendor/three.min.js';
// Every phone compiles shaders in its own way. If one refuses, keep what it said, so that it can be read afterwards.
export function refused(gl, prog, vs, fs) {
  const why = [gl.getProgramInfoLog(prog), gl.getShaderInfoLog(vs), gl.getShaderInfoLog(fs)].filter(Boolean).join(' | ');
  console.error('shader refused', why);
  try {
    localStorage.setItem('moto.why', why.slice(0, 600));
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
  uWay: { value: new T.Vector4(1, 0, 0, 0) }, // which way the eye travels, and how far it has come: sideways, and along
  uTurf: f(null), // close up: blades of grass, stones in the tarmac, worn paint
  uZen: v3(0.1, 0.25, 0.6),
  uHor: v3(0.6, 0.7, 0.85),
  uCloud: f(0.4),
  uMid: v3(0.3, 0.5, 0.8), // the sky between horizon and zenith
  uMoon: v3(0, 1, 0),
  uRain: f(0),
  uTint: v3(1, 1, 1),
  uSeed: f(0), // which part of the noise a circuit takes its clouds from
  uLamp: f(null), // light from the masts on the ground, seen from above (night only)
  uLampB: { value: new T.Vector4(0, 0, 1, 1) }, // where that picture lies: corner, and one over its size
  uCalm: v3(1, 1, 1), // takes some of the sun's colour back out of the road, see calm()
  uVerd: { value: new T.Vector4(1, 1, 1, 1) }, // and out of the grass; the last number is how much gold there is in it
  uTintA: v3(1, 1, 1), // the colour balance, see grade()
  uTintB: v3(),
  uTintC: v3(),
  uPunch: { value: new T.Vector2(1.07, 0.17) }, // strength of colours, and contrast
  uMist: v3(0, 0, 1), // ground mist: density, the height it lies at, how quickly it thins above that
};
// The colour balance: one tint for the shadows, one for the middle and one for the lights, with a smooth curve through the three.
// Dry, the shadows are cool under a golden sun; in the rain everything turns to a calm grey; at night the lamps keep their own colour
const LOOK = {
  dry: [[0.78, 0.99, 1.38], [0.95, 1, 1.17], [1.04, 1, 0.92], 1.17, 0.47],
  wet: [[0.94, 1, 1.05], [0.97, 1, 1.02], [0.97, 1, 1.01], 1, 0.36],
  night: [[0.9, 0.99, 1.14], [0.97, 1, 1.05], [1, 1, 0.98], 1.04, 0.22],
};
// A low sun would paint the road brown and the grass mustard. The gold belongs in the sky, the haze and along sunlit edges, so tarmac and grass are
// given a little of the opposite colour to begin with: grey stays grey, green stays green
export function calm() {
  const S = U.uSunCol.value,
    A = U.uSky.value,
    n = U.uNight.value ? 1 : U.uSun.value.y,
    E = ['x', 'y', 'z'].map(q => S[q] * n + A[q]), // what falls on level ground
    l = 0.3 * E[0] + 0.6 * E[1] + 0.1 * E[2],
    [r, g, b] = E.map(x => l / x),
    late = Math.max(0, Math.min(1, (0.4 - S.z / S.x) * 5));
  U.uCalm.value.set((0.97 - 0.23 * late) * r ** 0.7, (1 + 0.09 * late) * g ** 0.7, (1.04 + 0.06 * late) * b ** 0.7);
  U.uVerd.value.set(0.82 * r ** 0.4, 1.02 * g ** 0.4, 1.05 * b ** 0.4, 0.6 - 0.15 * late);
}
let ember = 0; // an evening sky has colour enough of its own, and would turn the grass to mustard
export function grade(wet, night, late = ember) {
  ember = late;
  const of = (i, k) => {
    const v = L => (k < 0 ? L[i] : L[i][k]),
      d = v(LOOK.dry) + (v(LOOK.wet) - v(LOOK.dry)) * wet;
    return d + (v(LOOK.night) - d) * night;
  };
  ['x', 'y', 'z'].forEach((q, k) => {
    const [a, b, c] = [of(0, k), of(1, k), of(2, k)];
    U.uTintA.value[q] = a;
    U.uTintB.value[q] = 2 * (b - a);
    U.uTintC.value[q] = a - 2 * b + c;
  });
  U.uPunch.value.set(of(3, -1) * (1 - 0.2 * late * (1 - wet)), of(4, -1) * (1 - 0.45 * wet * night));
}
export const LIGHT = /* glsl */ `
uniform vec3 uSun,uSunCol,uSky,uGnd,uFogCol,uFogSun,uZen,uMid,uHor,uMist,uTintA,uTintB,uTintC; uniform vec2 uPunch; uniform float uFogD,uTime,uWet,uDry,uSpeed,uMove,uNight,uRain;
uniform sampler2D uLamp; uniform vec4 uLampB;
// strength of the floodlights at a point: 1 is well lit, 0 is out in the dark
float lamps(vec3 w){ if(uNight<.5) return 1.; float v=texture2D(uLamp,(w.xz-uLampB.xy)*uLampB.zw).r*2.; return v*v*1.42/(1.+.62*v*v)+.06; } // the eye doesn't let the brightest spots run away
// direct light on a fixed surface: the sun by day, masts on every side at night
float lit(vec3 n,float L){ return uNight>.5?L*(.52+.48*max(n.y,0.)):max(dot(n,uSun),0.); }
float dim(float L){ return uNight>.5?.22+.78*min(L,1.2):1.; }
vec3 ambient(vec3 n){ return mix(uGnd,uSky,n.y*.5+.5); }
vec3 skyRefl(vec3 r){ float h=max(r.y,0.); vec3 c=mix(mix(uHor,uMid,smoothstep(0.,.26,h)),uZen,smoothstep(.10,.82,h)); return mix(c,uGnd*.9,(1.-smoothstep(-.06,.02,r.y))); }
// how much mist lies between the eye and a point: it is thickest at uMist.y and fades with height
float mist(vec3 toP,float dist){ float d=clamp(toP.y*dist*uMist.z,-6.,30.); float m=abs(d)<.01?1.:(1.-exp(-d))/d; return 1.-exp(-uMist.x*dist*m*exp(-max((cameraPosition.y-uMist.y)*uMist.z,-1.))); }
vec3 haze(vec3 c,vec3 toP,float dist){ float a=1.-exp(-pow(dist*uFogD,1.25)); float s=pow(max(dot(toP,uSun),0.),6.); c=mix(c,mix(uFogCol,uFogSun,s*.75),a); if(uMist.x>0.) c=mix(c,mix(uFogCol,uFogSun,s*.6),mist(toP,dist)); return c; }
`;
// Shadows of clouds drifting over the land: 1 in the sun, less under a cloud. Goes after uNoi and uCloud in a shader.
export const DRIFT = /* glsl */ `
float drift(vec2 p){ float k=4.*uCloud*(1.-uCloud)*(1.-uNight)*(1.-uRain); return 1.-.46*k*smoothstep(.50,.60,textureLod(uNoi,p*.0003+uTime*vec2(.0013,.0007),1.).r); }`;
// The last step for every pixel: brightness, the screen's colour curve and the colour balance. The exact curve takes three powers;
// this one follows it to within a few steps in 255 with a square root
export const OUT = /* glsl */ `{ vec3 g=gl_FragColor.rgb*toneMappingExposure; float m=min(g.r,min(g.g,g.b)); g-=m<.08?m-6.25*m*m:.04; g=mix(g,1.-.0576/(max(g,vec3(.76))-.52),step(.76,g)); g=sqrt(max(g,vec3(0.))); g*=1.1214-g*(.0754+.0504*g);
  float l=min(dot(g,vec3(.25,.65,.10)),1.); g=clamp(mix(vec3(l),g,uPunch.x)*(uTintA+l*(uTintB+l*uTintC)),0.,1.); gl_FragColor.rgb=mix(g,g*g*(3.-2.*g),uPunch.y); }`;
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
    g('noise.webp', 0, 1, 1),
    g('turf.webp', 0, 1, 1),
    g('trees.webp', 1, 0, 2),
    g('crowd.webp', 1, 1, 2),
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
