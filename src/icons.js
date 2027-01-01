// The signs beside each setting and in the pause menu: one set, drawn with a single line weight in a square of 24.
const o = (x, y, r) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`; // a circle
const LINES = {
  road: 'M4 20 9.500 4M20 20 14.500 4M12 5v2.500M12 11v2.500M12 17v3',
  brake: `${o(11, 13, 7.5)}${o(11, 13, 2.2)}M15 3.500a10 10 0 0 1 5.500 6`,
  bars: 'M3 9.500h4c2 0 2.500 2.500 5 2.500s3-2.500 5-2.500h4M12 12v8',
  slide: 'M6 21c0-5 4.500-5.500 4.500-10S8 6 8 3M13 21c0-5 4.500-5.500 4.500-10S15 6 15 3',
  grip: `${o(12, 11, 7)}${o(12, 11, 2.5)}M3 21h18`,
  thumb: `${o(12, 12, 3)}M7 12H2.500M4.500 9.500 2 12l2.500 2.500M17 12h4.500M19.500 9.500 22 12l-2.500 2.500`,
  sliders: `M4 7h8M17 7h3M4 17h3M12 17h8${o(14.5, 7, 2.2)}${o(9.5, 17, 2.2)}`,
  pedals: `${o(12, 12, 3)}M12 7V2.500M9.500 4.500 12 2l2.500 2.500M12 17v4.500M9.500 19.500 12 22l2.500-2.500`,
  reach: 'M4 21h16M12 17V4M8 8l4-4 4 4',
  swap: 'M4 8h15M15 4l4 4-4 4M20 16H5M9 12l-4 4 4 4',
  gears: 'M5 4v16M12 4v16M19 4v8H5',
  map: 'M3 6.5 9 4l6 2.5L21 4v13.5L15 20l-6-2.5L3 20zM9 4v13.5M15 6.5V20',
  cam: 'M3 7.500h12.500v9H3zM15.500 10.500l5.500-2.700v8.400l-5.500-2.700',
  tilt: `${o(12, 12, 8.5)}M4 14.500 20 9.500`,
  horizon: `${o(12, 12, 8.5)}M2 12h20M7 16l-1.500 1.500M17 16l1.500 1.500`,
  line: 'M6 9l6-5 6 5M6 15l6-5 6 5M6 21l6-5 6 5',
  half: `${o(12, 12, 8.5)}M12 3.500v17M15 5.500v13M18 8v8`,
  arcs: 'M6 3v18M3.500 12h5M12 18h9.500M16.700 15.500v5',
  speed: 'M5.500 19a9 9 0 1 1 13 0M12 14l4-5',
  watch: `${o(12, 13.5, 7.5)}M12 13.500v-4M9.500 2.500h5`,
  ghost: 'M5.500 21V10.500a6.500 6.500 0 0 1 13 0V21l-3.200-2.300L12 21l-3.300-2.300zM9.700 10.500v.5M14.300 10.500v.5',
  number: 'M9.500 4l-2 16M16.500 4l-2 16M4.500 9h16M3.500 15h16',
  tag: 'M4 4h8l8.500 8.500-8 8L4 12zM8 8v.1',
  sound: 'M4 9.500v5h3.500l5 4V5.500l-5 4zM16 9a4.200 4.200 0 0 1 0 6M18.500 6a8.500 8.500 0 0 1 0 12',
  buzz: 'M8 4h8v16H8zM4.500 8v8M19.500 8v8M1.500 10.500v3M22.500 10.500v3',
  battery: 'M2.500 8h16v8h-16zM21.500 11v2M6 11v2M9.500 11v2',
  chart: 'M5 20v-7M12 20V4M19 20v-11',
  flag: 'M5 21V4M5 4.500c4-2.500 7 2.500 14 0v9c-7 2.500-10-2.500-14 0',
  cup: 'M8 4h8v5.500a4 4 0 0 1-8 0zM8 5.500H4.500c0 3 1 4.700 3.500 5M16 5.500h3.500c0 3-1 4.700-3.500 5M12 13.500V17M8 20h8',
  year: 'M4 6h16v14H4zM4 10.500h16M8.500 3.500V8M15.500 3.500V8M8 14.500h3M8 17.200h6',
  aim: `${o(12, 12, 8.5)}${o(12, 12, 4)}M12 12v.1`,
  cap: 'M2 9.500 12 5l10 4.500L12 14zM6 11.500V16c2 2 10 2 12 0v-4.500M22 9.500v5.500',
  bike: `${o(5.5, 16, 3.6)}${o(18.5, 16, 3.6)}M5.500 16l4-6h6l3 6M9.500 10 8 7.500H5.500M15.500 10l-1-3.500h3`,
  spanner:
    'M20.500 6.500a4.700 4.700 0 0 1-6.300 5.600L7.700 18.600a1.900 1.900 0 0 1-2.700-2.700l6.500-6.500a4.700 4.700 0 0 1 5.600-6.300l-2.800 2.800.5 2.900 2.900.5z',
  person: `${o(12, 8, 4)}M4.500 21c.5-5 3.500-7 7.500-7s7 2 7.500 7`,
  phone: 'M2.500 6.500h19v11h-19zM18.500 11v2',
  help: `${o(12, 12, 8.5)}${o(12, 12, 3.5)}M6 6l3.500 3.500M18 6l-3.500 3.500M6 18l3.500-3.500M18 18l-3.500-3.500`,
  sun: `${o(12, 12, 4)}M12 2.500V5M12 19v2.500M2.500 12H5M19 12h2.500M5.300 5.300 7 7M17 17l1.700 1.700M18.700 5.300 17 7M7 17l-1.700 1.700`,
  mist: 'M7.500 11a4.500 4.500 0 0 1 9 0M12 3v2M5 6.500 6.500 8M19 6.500 17.500 8M3 14h18M5.500 17.500h13M8.500 21h7',
  dusk: 'M7 16a5 5 0 0 1 10 0M12 5v3M4.500 9l2 2M19.500 9l-2 2M2.500 16h19M7 20h10',
  moon: 'M19.500 14.500A8 8 0 1 1 10 4.500a6.300 6.300 0 0 0 9.500 10z',
  rain: 'M7 14a4 4 0 0 1 .4-8 5 5 0 0 1 9.500 1.200A3.500 3.500 0 0 1 17 14zM8.500 17l-1 3.500M12.500 17l-1 3.500M16.500 17l-1 3.500',
  mixed:
    'M9 5.200a3.600 3.600 0 1 0-3.300 5M7 1.500v1M2 3.500l.9.900M1 8h1.200M9.500 18a3.500 3.500 0 0 1 .4-7 4.300 4.300 0 0 1 8.200 1A3 3 0 0 1 18 18zM11.500 20.500 11 22M16 20.500l-.5 1.500',
  lock: 'M7.500 11V8a4.500 4.500 0 0 1 9 0v3M5.500 11h13v9h-13z',
  prev: 'M14.500 5 7.500 12l7 7',
  play: 'M7 4.500v15l12-7.500z',
  again: 'M5 12a7.300 7.300 0 1 0 2.300-5.300L4.500 9.300M4.500 4.500v4.800h4.800',
  back: 'M11 6.500 3.500 12l7.500 5.500zM20 6.500 12.500 12l7.500 5.500z',
  film: 'M3.500 5h17v14h-17zM8 5v14M16 5v14M3.500 9.700H8M3.500 14.300H8M16 9.700h4.500M16 14.300h4.500',
  study: 'M3.500 20.500h17M4 16l4.500-5 4 3.500L20 5.500M15.500 5.500H20V10',
  eye: `M2 12c2.500-4.300 6-6.500 10-6.500s7.500 2.200 10 6.500c-2.500 4.300-6 6.500-10 6.500S4.500 16.300 2 12z${o(12, 12, 3)}`,
  door: 'M13.500 4H5v16h8.500M10 12h11M17 8l4 4-4 4',
  skip: 'M5 5v14l10-7zM19 5v14',
  nod: 'M4 17 8 6h8l4 11zM12 2v2M9.500 20.500 12 23l2.500-2.500',
  flat: 'M3 15h18M7 15V9h10v6M12 3v3M10 4.500l2 2 2-2',
};
export const sign = k => `<svg class="sign" viewBox="0 0 24 24" aria-hidden="true"><path d="${LINES[k]}"/></svg>`;

// Crisp inline SVG country flags (24x16) for makes and circuits, so they render identically on Android, Linux, macOS and Windows.
const FLAGS = {
  IT: '<rect width="8" height="16" fill="#009246"/><rect x="8" width="8" height="16" fill="#f7f7f7"/><rect x="16" width="8" height="16" fill="#ce2b37"/>',
  JP: '<rect width="24" height="16" fill="#f7f7f7"/><circle cx="12" cy="8" r="4.6" fill="#bc002d"/>',
  AT: '<rect width="24" height="5.34" fill="#ed2939"/><rect y="5.34" width="24" height="5.32" fill="#f7f7f7"/><rect y="10.66" width="24" height="5.34" fill="#ed2939"/>',
  ES: '<rect width="24" height="4" fill="#c60b1e"/><rect y="4" width="24" height="8" fill="#ffc400"/><rect y="12" width="24" height="4" fill="#c60b1e"/><rect x="5.6" y="6.2" width="2.8" height="3.6" rx=".7" fill="#ad1519"/>',
  US: '<rect width="24" height="16" fill="#f7f7f7"/><path d="M0 1h24M0 3.5h24M0 6h24M0 8.5h24M0 11h24M0 13.5h24M0 15.5h24" stroke="#b22234" stroke-width="1.3"/><rect width="10.6" height="8.6" fill="#3c3b6e"/><path d="M2 2.2h1m2.3 0h1m2.3 0h1M3.2 4.3h1m2.3 0h1M2 6.4h1m2.3 0h1m2.3 0h1" stroke="#fff" stroke-width="1.1" stroke-linecap="round"/>',
  PT: '<rect width="9.6" height="16" fill="#006600"/><rect x="9.6" width="14.4" height="16" fill="#da291c"/><circle cx="9.6" cy="8" r="3" fill="#ffce00"/><rect x="8.3" y="6.6" width="2.6" height="2.8" rx=".6" fill="#da291c"/><rect x="8.9" y="7.2" width="1.4" height="1.6" fill="#f7f7f7"/>',
  BR: '<rect width="24" height="16" fill="#009c3b"/><polygon points="12,2.1 21.4,8 12,13.9 2.6,8" fill="#ffdf00"/><circle cx="12" cy="8" r="3.4" fill="#002776"/><path d="M8.8 7.5a7 7 0 0 1 6.4 1.2" fill="none" stroke="#fff" stroke-width=".9"/>',
  TR: '<rect width="24" height="16" fill="#e30a17"/><circle cx="10.2" cy="8" r="4" fill="#fff"/><circle cx="11.4" cy="8" r="3.2" fill="#e30a17"/><polygon points="15.2,6.2 15.8,7.6 17.3,7.6 16.1,8.5 16.5,9.9 15.2,9 13.9,9.9 14.3,8.5 13.1,7.6 14.6,7.6" fill="#fff"/>',
  ZA: '<rect width="24" height="8" fill="#e03c31"/><rect y="8" width="24" height="8" fill="#001489"/><path d="M0 1.4L9.4 8 0 14.6M9.4 8H24" fill="none" stroke="#fff" stroke-width="4.4"/><path d="M0 1.4L9.4 8 0 14.6M9.4 8H24" fill="none" stroke="#007749" stroke-width="2.7"/><polygon points="0,3.2 6.8,8 0,12.8" fill="#ffb81c"/><polygon points="0,4.5 5,8 0,11.5" fill="#111"/>',
  QA: '<rect width="24" height="16" fill="#8a1538"/><polygon points="0,0 7.2,0 9.4,1.3 7.2,2.7 9.4,4 7.2,5.3 9.4,6.7 7.2,8 9.4,9.3 7.2,10.7 9.4,12 7.2,13.3 9.4,14.7 7.2,16 0,16" fill="#f7f7f7"/>',
  FR: '<rect width="8" height="16" fill="#002395"/><rect x="8" width="8" height="16" fill="#f7f7f7"/><rect x="16" width="8" height="16" fill="#ed2939"/>',
  CA: '<rect width="6" height="16" fill="#d80621"/><rect x="6" width="12" height="16" fill="#f7f7f7"/><rect x="18" width="6" height="16" fill="#d80621"/><path d="M12 3.4l1 2.4 1.6-.6-.6 2.2 1.6.4-.8 1.2.4 1-2.5-.3v2.5h-1.4V9.7l-2.5.3.4-1-.8-1.2 1.6-.4-.6-2.2 1.6.6z" fill="#d80621"/>',
  DE: '<rect width="24" height="5.34" fill="#18181b"/><rect y="5.34" width="24" height="5.32" fill="#dd0000"/><rect y="10.66" width="24" height="5.34" fill="#ffce00"/>',
  GB: '<rect width="24" height="16" fill="#012169"/><path d="M0 0l24 16M24 0L0 16" stroke="#fff" stroke-width="3.2"/><path d="M0 0l24 16M24 0L0 16" stroke="#c8102e" stroke-width="1.4"/><path d="M12 0v16M0 8h24" stroke="#fff" stroke-width="4.4"/><path d="M12 0v16M0 8h24" stroke="#c8102e" stroke-width="2.4"/>',
  BE: '<rect width="8" height="16" fill="#18181b"/><rect x="8" width="8" height="16" fill="#fdda24"/><rect x="16" width="8" height="16" fill="#ef3340"/>',
  NL: '<rect width="24" height="5.34" fill="#ae1c28"/><rect y="5.34" width="24" height="5.32" fill="#f7f7f7"/><rect y="10.66" width="24" height="5.34" fill="#21468b"/>',
  MY: '<rect width="24" height="16" fill="#f7f7f7"/><path d="M0 1h24M0 3.3h24M0 5.6h24M0 7.9h24M0 10.2h24M0 12.5h24M0 14.8h24" stroke="#cc0001" stroke-width="1.2"/><rect width="12" height="9" fill="#010066"/><circle cx="5.4" cy="4.5" r="2.7" fill="#ffcc00"/><circle cx="6.4" cy="4.5" r="2.2" fill="#010066"/><circle cx="8.3" cy="4.5" r="1.1" fill="#ffcc00"/>',
  CN: '<rect width="24" height="16" fill="#de2910"/><polygon points="4.8,2.2 5.4,4.2 7.5,4.2 5.8,5.4 6.4,7.4 4.8,6.2 3.2,7.4 3.8,5.4 2.1,4.2 4.2,4.2" fill="#ffde00"/><circle cx="9.6" cy="2.6" r=".8" fill="#ffde00"/><circle cx="11.2" cy="4.3" r=".8" fill="#ffde00"/><circle cx="11.2" cy="6.6" r=".8" fill="#ffde00"/><circle cx="9.6" cy="8.3" r=".8" fill="#ffde00"/>',
};
const COUNTRY_MAP = {
  italy: 'IT',
  japan: 'JP',
  austria: 'AT',
  spain: 'ES',
  usa: 'US',
  portugal: 'PT',
  brazil: 'BR',
  'türkiye': 'TR',
  turkey: 'TR',
  'south africa': 'ZA',
  qatar: 'QA',
  france: 'FR',
  canada: 'CA',
  germany: 'DE',
  england: 'GB',
  uk: 'GB',
  belgium: 'BE',
  netherlands: 'NL',
  malaysia: 'MY',
  china: 'CN',
};
export const flagCode = place => {
  if (!place) return '';
  const up = place.trim().toUpperCase();
  if (FLAGS[up]) return up;
  const tail = place.split(',').pop().trim().toLowerCase();
  if (COUNTRY_MAP[tail]) return COUNTRY_MAP[tail];
  for (const k in COUNTRY_MAP) if (tail.includes(k)) return COUNTRY_MAP[k];
  return '';
};
export const flag = (place, cls = '') => {
  const c = flagCode(place);
  if (!c) return '';
  return `<svg class="flg${cls ? ` ${cls}` : ''}" viewBox="0 0 24 16" aria-hidden="true">${FLAGS[c]}</svg>`;
};

// Sleek sportbike side-profile silhouettes for the three Garage classes
export const bikeSilhouette = cls => {
  const wing =
    cls === '1000'
      ? '<path d="M40.5 14.2l5.8-1.4-1.5 2.4-4.3.7z" fill="var(--hot2)"/>'
      : cls === '765'
        ? '<path d="M40.8 14.8l3.2-.6-.8 1.5-2.4.4z" fill="currentColor" opacity=".55"/>'
        : '';
  const belly =
    cls === '250'
      ? 'M18 19l9-7.5 11.5-.8 6.5 4.5-3.2 4.8-13.5 1.8z'
      : 'M15.5 18.5L26 10.5l13.5-1.2 8.2 5.2-2.8 5.6-15.5 2.1z';
  return `<svg class="bsil bsil-${cls}" viewBox="0 0 60 30" aria-hidden="true">
    <circle cx="13.5" cy="21.5" r="6.2" fill="none" stroke="currentColor" stroke-width="2.4"/>
    <circle cx="13.5" cy="21.5" r="2.1" fill="currentColor" opacity=".45"/>
    <circle cx="46.5" cy="21.5" r="6.2" fill="none" stroke="currentColor" stroke-width="2.4"/>
    <circle cx="46.5" cy="21.5" r="2.1" fill="currentColor" opacity=".45"/>
    <path d="M13.5 21.5l11-2.5 12-7.5 4.2-4.2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
    <path d="M46.5 21.5L39.5 8.5" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>
    <path d="${belly}" fill="currentColor" opacity=".88"/>
    <path d="M7.5 12.2l11.5 1.6 3.5 2.4-7.5-.4z" fill="currentColor" opacity=".75"/>
    <path d="M39 8.2c2.8.4 5.2 1.8 6.4 4l-4.2-.8z" fill="currentColor" opacity=".38"/>
    ${wing}
  </svg>`;
};

