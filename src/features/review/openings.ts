/**
 * Opening names for reviewed games: PGN tags (Lichess `Opening`, Chess.com
 * `ECOUrl`) when present, otherwise a small first-moves book. Families are
 * translated to pt-BR for grouping in the insights.
 */

/** [English names (any spelling seen on Lichess/Chess.com), pt-BR family name] */
const FAMILIES: [string[], string][] = [
  [['Sicilian Defense', 'Sicilian Defence', 'Sicilian'], 'Defesa Siciliana'],
  [['French Defense', 'French Defence'], 'Defesa Francesa'],
  [['Caro-Kann Defense', 'Caro Kann Defense', 'Caro-Kann'], 'Defesa Caro-Kann'],
  [['Scandinavian Defense', 'Center Counter Defense', 'Scandinavian'], 'Defesa Escandinava'],
  [['Pirc Defense'], 'Defesa Pirc'],
  [['Modern Defense', 'Robatsch Defense'], 'Defesa Moderna'],
  [["Alekhine's Defense", 'Alekhine Defense', 'Alekhines Defense'], 'Defesa Alekhine'],
  [['Italian Game', 'Giuoco Piano', 'Evans Gambit'], 'Abertura Italiana'],
  [['Two Knights Defense'], 'Defesa dos Dois Cavalos'],
  [['Ruy Lopez', 'Spanish Game', 'Spanish Opening'], 'Abertura Espanhola'],
  [['Scotch Game', 'Scotch Gambit'], 'Abertura Escocesa'],
  [['Vienna Game', 'Vienna Gambit'], 'Abertura Vienense'],
  [["King's Gambit", 'Kings Gambit'], 'Gambito do Rei'],
  [["Petrov's Defense", 'Petrov Defense', 'Petrovs Defense', 'Russian Game'], 'Defesa Petrov'],
  [['Philidor Defense', 'Philidor Defence'], 'Defesa Philidor'],
  [['Four Knights Game'], 'Abertura dos Quatro Cavalos'],
  [['Three Knights Opening'], 'Abertura dos Três Cavalos'],
  [["Bishop's Opening", 'Bishops Opening'], 'Abertura do Bispo'],
  [['Ponziani Opening'], 'Abertura Ponziani'],
  [['Center Game', 'Centre Game'], 'Abertura do Centro'],
  [['Danish Gambit'], 'Gambito Dinamarquês'],
  [['Elephant Gambit'], 'Gambito Elefante'],
  [['Latvian Gambit'], 'Gambito Letão'],
  [["Queen's Gambit Declined", 'Queens Gambit Declined'], 'Gambito da Dama Recusado'],
  [["Queen's Gambit Accepted", 'Queens Gambit Accepted'], 'Gambito da Dama Aceito'],
  [['Semi-Slav Defense', 'Semi Slav Defense'], 'Defesa Semi-Eslava'],
  [['Slav Defense', 'Slav Defence'], 'Defesa Eslava'],
  [["Queen's Gambit", 'Queens Gambit'], 'Gambito da Dama'],
  [['Albin Countergambit', 'Albin Counter Gambit', 'Albin Countergambit'], 'Contragambito Albin'],
  [['Chigorin Defense', 'Chigorin'], 'Defesa Chigorin'],
  [['Catalan Opening', 'Catalan'], 'Abertura Catalã'],
  [["King's Indian Defense", 'Kings Indian Defense'], 'Defesa Índia do Rei'],
  [["King's Indian Attack", 'Kings Indian Attack'], 'Ataque Índio do Rei'],
  [['Nimzo-Indian Defense', 'Nimzo Indian Defense'], 'Defesa Nimzo-Índia'],
  [["Queen's Indian Defense", 'Queens Indian Defense'], 'Defesa Índia da Dama'],
  [['Bogo-Indian Defense', 'Bogo Indian Defense'], 'Defesa Bogo-Índia'],
  [['Old Indian Defense'], 'Defesa Índia Antiga'],
  [['Grünfeld Defense', 'Gruenfeld Defense', 'Grunfeld Defense'], 'Defesa Grünfeld'],
  [['Benko Gambit'], 'Gambito Benko'],
  [['Benoni Defense', 'Modern Benoni'], 'Defesa Benoni'],
  [['Dutch Defense', 'Dutch Defence'], 'Defesa Holandesa'],
  [['London System'], 'Sistema Londres'],
  [['Colle System'], 'Sistema Colle'],
  [['Trompowsky Attack'], 'Ataque Trompowsky'],
  [['Torre Attack'], 'Ataque Torre'],
  [['Blackmar-Diemer Gambit', 'Blackmar Diemer Gambit'], 'Gambito Blackmar-Diemer'],
  [['English Opening', 'English Defense'], 'Abertura Inglesa'],
  [['Réti Opening', 'Reti Opening', 'Zukertort Opening'], 'Abertura Réti'],
  [['Bird Opening', "Bird's Opening", 'Birds Opening'], 'Abertura Bird'],
  [['Nimzo-Larsen Attack', 'Nimzowitsch-Larsen Attack', 'Nimzo Larsen Attack'], 'Ataque Nimzo-Larsen'],
  [['Owen Defense'], 'Defesa Owen'],
  [['Nimzowitsch Defense'], 'Defesa Nimzowitsch'],
  [['Englund Gambit'], 'Gambito Englund'],
  [['Polish Opening'], 'Abertura Polonesa'],
  [['Indian Defense', 'Indian Game'], 'Defesa Índia'],
  [["King's Pawn Game", "King's Pawn Opening", 'Kings Pawn Opening', 'Kings Pawn Game', "King's Pawn"], 'Jogo do Peão do Rei'],
  [["Queen's Pawn Game", "Queen's Pawn Opening", 'Queens Pawn Opening', 'Queens Pawn Game', "Queen's Pawn"], 'Jogo do Peão da Dama'],
];

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/['’]/g, '')
    .replace(/[-\s]+/g, ' ')
    .trim();

const FAMILY_MATCHERS: { key: string; family: string }[] = FAMILIES.flatMap(([names, family]) =>
  [...names, family].map((n) => ({ key: norm(n), family })),
).sort((a, b) => b.key.length - a.key.length);

/** pt-BR family of an opening name ("Sicilian Defense: Najdorf" → "Defesa Siciliana"). */
export function openingFamily(name: string | null | undefined): string | null {
  if (!name) return null;
  const n = norm(name);
  for (const m of FAMILY_MATCHERS) {
    if (n === m.key || n.startsWith(`${m.key} `) || n.startsWith(`${m.key}:`) || n.startsWith(`${m.key},`)) {
      return m.family;
    }
  }
  const head = name.split(/[:,]/)[0].trim();
  return head || null;
}

/** Display name: pt-BR family plus the original variation details, if any. */
export function displayOpening(name: string | null | undefined): string {
  if (!name) return 'Abertura desconhecida';
  const family = openingFamily(name);
  const colon = name.indexOf(':');
  if (family && colon > 0) return `${family}:${name.slice(colon + 1)}`;
  return family ?? name;
}

/** Opening name from PGN tags: Lichess `Opening`, Chess.com `ECOUrl`. */
export function openingFromTags(headers: Record<string, string>): string | null {
  const tag = headers.Opening?.trim();
  if (tag && tag !== '?') return tag;
  const url = headers.ECOUrl?.trim();
  if (url) {
    const fromUrl = openingFromChessComUrl(url);
    if (fromUrl) return fromUrl;
  }
  return null;
}

/**
 * "https://www.chess.com/openings/Sicilian-Defense-Najdorf-Variation-6.Be3"
 * → "Sicilian Defense: Najdorf Variation" (move suffixes dropped).
 */
export function openingFromChessComUrl(url: string): string | null {
  const slug = url.split('/openings/')[1]?.split(/[?#]/)[0];
  if (!slug) return null;
  let decoded: string;
  try {
    decoded = decodeURIComponent(slug);
  } catch {
    decoded = slug;
  }
  const tokens = decoded.split('-');
  // Everything from the first move number ("6.Be3", "4...Bc5", "...O-O") on is the move suffix.
  // Cutting there also drops castling, whose "O-O" splits into bare "O" tokens.
  const movesAt = tokens.findIndex((w) => /^\d+\.|^\.\.\./.test(w));
  const words = (movesAt >= 0 ? tokens.slice(0, movesAt) : tokens).filter(
    (w) => w && !/\d/.test(w) && !/^\.+$/.test(w) && w !== 'O',
  );
  if (words.length === 0) return null;
  const text = words.join(' ');
  const n = norm(text);
  for (const m of FAMILY_MATCHERS) {
    if (n === m.key) return text;
    if (n.startsWith(`${m.key} `)) {
      const familyWords = m.key.split(' ').length;
      const rest = words.slice(familyWords).join(' ');
      return rest ? `${words.slice(0, familyWords).join(' ')}: ${rest}` : text;
    }
  }
  return text;
}

/** First-moves book (SAN without check marks), longest prefix wins. */
const BOOK: [string, string][] = [
  ['e4 c5', 'Defesa Siciliana'],
  ['e4 e6', 'Defesa Francesa'],
  ['e4 c6', 'Defesa Caro-Kann'],
  ['e4 d5', 'Defesa Escandinava'],
  ['e4 Nf6', 'Defesa Alekhine'],
  ['e4 d6', 'Defesa Pirc'],
  ['e4 g6', 'Defesa Moderna'],
  ['e4 Nc6', 'Defesa Nimzowitsch'],
  ['e4 b6', 'Defesa Owen'],
  ['e4 e5', 'Jogo do Peão do Rei'],
  ['e4 e5 Nf3 Nc6 Bc4', 'Abertura Italiana'],
  ['e4 e5 Nf3 Nc6 Bc4 Nf6', 'Defesa dos Dois Cavalos'],
  ['e4 e5 Nf3 Nc6 Bb5', 'Abertura Espanhola'],
  ['e4 e5 Nf3 Nc6 d4', 'Abertura Escocesa'],
  ['e4 e5 Nf3 Nc6 c3', 'Abertura Ponziani'],
  ['e4 e5 Nf3 Nc6 Nc3', 'Abertura dos Três Cavalos'],
  ['e4 e5 Nf3 Nc6 Nc3 Nf6', 'Abertura dos Quatro Cavalos'],
  ['e4 e5 Nf3 Nf6', 'Defesa Petrov'],
  ['e4 e5 Nf3 d6', 'Defesa Philidor'],
  ['e4 e5 Nf3 d5', 'Gambito Elefante'],
  ['e4 e5 Nf3 f5', 'Gambito Letão'],
  ['e4 e5 Nc3', 'Abertura Vienense'],
  ['e4 e5 f4', 'Gambito do Rei'],
  ['e4 e5 Bc4', 'Abertura do Bispo'],
  ['e4 e5 d4', 'Abertura do Centro'],
  ['e4 e5 d4 exd4 c3', 'Gambito Dinamarquês'],
  ['d4 d5', 'Jogo do Peão da Dama'],
  ['d4 d5 c4', 'Gambito da Dama'],
  ['d4 d5 c4 e6', 'Gambito da Dama Recusado'],
  ['d4 d5 c4 c6', 'Defesa Eslava'],
  ['d4 d5 c4 dxc4', 'Gambito da Dama Aceito'],
  ['d4 d5 c4 e5', 'Contragambito Albin'],
  ['d4 d5 c4 Nc6', 'Defesa Chigorin'],
  ['d4 d5 e4', 'Gambito Blackmar-Diemer'],
  ['d4 Nf6', 'Defesa Índia'],
  ['d4 Nf6 c4 g6', 'Defesa Índia do Rei'],
  ['d4 Nf6 c4 g6 Nc3 d5', 'Defesa Grünfeld'],
  ['d4 Nf6 c4 e6 Nc3 Bb4', 'Defesa Nimzo-Índia'],
  ['d4 Nf6 c4 e6 Nf3 b6', 'Defesa Índia da Dama'],
  ['d4 Nf6 c4 e6 Nf3 Bb4+', 'Defesa Bogo-Índia'],
  ['d4 Nf6 c4 e6 g3', 'Abertura Catalã'],
  ['d4 Nf6 c4 c5', 'Defesa Benoni'],
  ['d4 Nf6 c4 c5 d5 b5', 'Gambito Benko'],
  ['d4 Nf6 Bg5', 'Ataque Trompowsky'],
  ['d4 f5', 'Defesa Holandesa'],
  ['d4 e5', 'Gambito Englund'],
  ['d4', 'Jogo do Peão da Dama'],
  ['e4', 'Jogo do Peão do Rei'],
  ['c4', 'Abertura Inglesa'],
  ['Nf3', 'Abertura Réti'],
  ['f4', 'Abertura Bird'],
  ['b3', 'Ataque Nimzo-Larsen'],
  ['b4', 'Abertura Polonesa'],
].map(([seq, name]) => [seq.replace(/[+#]/g, ''), name] as [string, string]);

/** Opening name from the first moves of a game (SAN list). */
export function openingFromMoves(sans: string[]): string | null {
  const clean = sans.slice(0, 12).map((s) => s.replace(/[+#!?]/g, ''));
  if (clean.length === 0) return null;
  // London System: White plays d4 + early Bf4 without c4.
  const whiteMoves = clean.filter((_, i) => i % 2 === 0).slice(0, 4);
  if (whiteMoves[0] === 'd4' && whiteMoves.includes('Bf4') && !whiteMoves.includes('c4')) return 'Sistema Londres';
  const joined = clean.join(' ');
  let best: string | null = null;
  let bestLen = -1;
  for (const [seq, name] of BOOK) {
    if ((joined === seq || joined.startsWith(`${seq} `)) && seq.length > bestLen) {
      best = name;
      bestLen = seq.length;
    }
  }
  return best;
}
