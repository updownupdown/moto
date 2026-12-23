// Corner names, in the order of each circuit's list of corners. A gap means the corner has no name that everyone uses.
const NAMES = {
  mugello:
    'San Donato,Luco,Poggio Secco,Materassi,Borgo San Lorenzo,Casanova,Savelli,Arrabbiata 1,Arrabbiata 2,Scarperia,Palagio,Correntaio,Biondetti 1,Biondetti 2,Bucine',
  spa: 'La Source,Eau Rouge,Raidillon,Raidillon,Les Combes,Les Combes,Malmedy,Rivage,,Pouhon,Pouhon,Les Fagnes,Les Fagnes,Campus,Stavelot,Blanchimont,the last chicane,the last chicane',
  silverstone:
    'Copse,Maggotts,Maggotts,Becketts,Becketts,Chapel,Stowe,Vale,Club,Abbey,Farm,Village,The Loop,Aintree,Brooklands,Luffield,Woodcote',
  monza: 'the first chicane,the first chicane,Roggia,Roggia,Lesmo 1,Lesmo 2,Ascari,Ascari,Ascari,Parabolica',
  montreal: 'Senna,Senna,,,,,,,,the hairpin,the last chicane,the last chicane',
  spielberg: 'Lauda,,,,,,,,Rindt,the last corner',
  portimao: 'Primeira,,Lagos,,Torre VIP,,,,Craig Jones,Portimão,,,Sagres,,',
  istanbul: ',,,,,,,Turn 8,Turn 8,Turn 8,Turn 8,,,,,,',
  estoril: ',,,,,,,,,,,Parabólica',
  sepang: ',,,,Langkawi,Genting,Genting,KLIA,KLIA,,,,,,,the last corner',
  magnycours:
    'Grande Courbe,Grande Courbe,Estoril,Adelaide,Nürburgring,Nürburgring,the 180,the 180,Imola,Imola,Château d’Eau,Lycée,Lycée,Lycée',
  interlagos:
    'the Senna S,the Senna S,Curva do Sol,Descida do Lago,Descida do Lago,Ferradura,Laranjinha,Pinheirinho,,Bico de Pato,Mergulho,Junção,,',
  imola:
    'Tamburello,Tamburello,Tamburello,Villeneuve,Villeneuve,Tosa,Piratella,,Acque Minerali,Acque Minerali,,Variante Alta,Variante Alta,,Rivazza,Rivazza',
  zandvoort: 'Tarzan,Gerlach,Gerlach,Hugenholtz,Hunserug,Hunserug,Slotemaker,Scheivlak,Masters,,Hans Ernst,Hans Ernst,,Luyendyk',
  nurburgring:
    'the Arena,the Arena,the Arena,the Arena,,,Dunlop,the Schumacher S,the Schumacher S,,,,the last chicane,the last chicane,the last corner',
  kyalami: 'Crowthorne,,,Barbeque,Sunset,Clubhouse,the Esses,the Esses,,Leeukop,Mineshaft,the Crocodiles,,Cheetah,Ingwe',
  suzuka:
    'the first corner,the second corner,the S curves,the S curves,the S curves,the S curves,Dunlop,Dunlop,Dunlop,,Degner,Degner,,the hairpin,,Spoon,Spoon,130R,the last chicane,the last chicane,the last corner,',
  ricard:
    'la Verrerie,la Verrerie,,,,,,,the north chicane,the north chicane,the north chicane,Signes,Beausset,Bendor,Village,Village,la Tour,le Pont',
  shanghai: 'the snail,the snail,,,,,,,,,the hairpin,the last corner',
  watkinsglen: 'the 90,the Esses,the Esses,the Outer Loop,the Chute,the Toe,the Heel,,,the last corner',
};
const lists = {};
// the name of the corner around this point of the lap, or an empty string
export function cornerAt(track, s, before = 60, after = 30) {
  const id = track.id,
    L = (lists[id] ||= (NAMES[id] || '').split(','));
  if (!NAMES[id]) return '';
  s = track.wrap(s);
  let name = '',
    best = 1e9;
  track.data.corners.forEach((c, i) => {
    const d = track.wrap(s - c.a + before),
      len = track.wrap(c.b - c.a) + before + after,
      far = Math.abs(d - before - track.wrap(c.s - c.a));
    if (d < len && far < best) {
      best = far;
      name = L[i] || '';
    }
  });
  return name;
}
