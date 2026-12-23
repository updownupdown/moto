// Corner names, in the order of each circuit's list of corners. A gap means the corner has no name of its own.
// No companies and no people: those are described by what the corner does.
const NAMES = {
  mugello:
    'San Donato,Luco,Poggio Secco,Materassi,Borgo San Lorenzo,Casanova,Savelli,Arrabbiata 1,Arrabbiata 2,Scarperia,Palagio,Correntaio,the fast S,the fast S,Bucine',
  spa: 'La Source,Eau Rouge,Raidillon,Raidillon,Les Combes,Les Combes,Malmedy,Rivage,,Pouhon,Pouhon,Les Fagnes,Les Fagnes,Campus,Stavelot,Blanchimont,the last chicane,the last chicane',
  silverstone:
    'Copse,Maggotts,Maggotts,Becketts,Becketts,Chapel,Stowe,Vale,Club,Abbey,Farm,Village,The Loop,Aintree,Brooklands,Luffield,Woodcote',
  monza:
    'the first chicane,the first chicane,Roggia,Roggia,Lesmo 1,Lesmo 2,the fast chicane,the fast chicane,the fast chicane,Parabolica',
  montreal: 'the first corner,the hook,,,,,,,,the hairpin,the last chicane,the last chicane',
  spielberg: 'the first corner,,,,,,,,the ninth,the last corner',
  portimao: 'Primeira,,Lagos,,Torre VIP,,,,the crest,Portimão,,,Sagres,,',
  istanbul: ',,,,,,,Turn 8,Turn 8,Turn 8,Turn 8,,,,,,',
  estoril: ',,,,,,,,,,,Parabólica',
  sepang: ',,,,Langkawi,Genting,Genting,KLIA,KLIA,,,,,,,the last corner',
  magnycours:
    'Grande Courbe,Grande Courbe,the long right,the slow hairpin,the fast chicane,the fast chicane,the 180,the 180,the far S,the far S,Château d’Eau,Lycée,Lycée,Lycée',
  interlagos:
    'the downhill S,the downhill S,Curva do Sol,Descida do Lago,Descida do Lago,Ferradura,Laranjinha,Pinheirinho,,Bico de Pato,Mergulho,Junção,,',
  imola:
    'Tamburello,Tamburello,Tamburello,the river chicane,the river chicane,Tosa,Piratella,,Acque Minerali,Acque Minerali,,Variante Alta,Variante Alta,,Rivazza,Rivazza',
  zandvoort:
    'the first hairpin,the dip,the dip,the bowl,the dune crest,the dune crest,the fast right,the blind drop,the far corner,,the last chicane,the last chicane,,the banking',
  nurburgring:
    'the Arena,the Arena,the Arena,the Arena,,,the hairpin,the fast S,the fast S,,,,the last chicane,the last chicane,the last corner',
  kyalami: 'Crowthorne,,,Barbeque,Sunset,Clubhouse,the Esses,the Esses,,Leeukop,Mineshaft,the Crocodiles,,Cheetah,Ingwe',
  suzuka:
    'the first corner,the second corner,the S curves,the S curves,the S curves,the S curves,the long left,the long left,the long left,,the crossover,the crossover,,the hairpin,,Spoon,Spoon,the fast left,the last chicane,the last chicane,the last corner,',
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
