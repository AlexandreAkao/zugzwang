import { getLocale, msg, type Locale } from '../../i18n/index.ts';
import { INSIGHT_TEXT } from './messages';

/**
 * Opening names for reviewed games: PGN tags (Lichess `Opening`, Chess.com
 * `ECOUrl`) when present, otherwise a small first-moves book. Names are
 * grouped into families keyed by their canonical English name (locale-independent,
 * used to group the insights) and displayed in English or pt-BR.
 */

/**
 * [English names (any spelling seen on Lichess/Chess.com; the first one is the
 * canonical name and family key), pt-BR family name]
 */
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

/** Family key (canonical English name) → display names. */
const FAMILY_BY_KEY = new Map<string, Record<Locale, string>>(
  FAMILIES.map(([names, pt]) => [names[0], { en: names[0], 'pt-BR': pt }]),
);

/** Every known spelling (English and pt-BR, normalised) → family key; longest first. */
const FAMILY_MATCHERS: { norm: string; family: string }[] = FAMILIES.flatMap(([names, pt]) =>
  [...names, pt].map((n) => ({ norm: norm(n), family: names[0] })),
).sort((a, b) => b.norm.length - a.norm.length);

function matchFamily(name: string): string | null {
  const n = norm(name);
  for (const m of FAMILY_MATCHERS) {
    if (n === m.norm || n.startsWith(`${m.norm} `) || n.startsWith(`${m.norm}:`) || n.startsWith(`${m.norm},`)) {
      return m.family;
    }
  }
  return null;
}

/**
 * Locale-independent family key of an opening name: the canonical English
 * family ("Defesa Siciliana" and "Sicilian Defence: Najdorf" → "Sicilian Defense"),
 * or the part before ':'/',' for openings outside the family list.
 */
export function openingFamilyKey(name: string | null | undefined): string | null {
  if (!name) return null;
  const family = matchFamily(name);
  if (family) return family;
  const head = name.split(/[:,]/)[0].trim();
  return head || null;
}

/** Display name of a family key in `locale`; unknown keys pass through. */
export function familyName(key: string, locale: Locale = getLocale()): string {
  return FAMILY_BY_KEY.get(key)?.[locale] ?? key;
}

/** Family of an opening name in `locale` ("Sicilian Defense: Najdorf" → "Defesa Siciliana" in pt-BR). */
export function openingFamily(name: string | null | undefined, locale: Locale = getLocale()): string | null {
  const key = openingFamilyKey(name);
  return key === null ? null : familyName(key, locale);
}

/** Display name: family in `locale` plus the original variation details, if any. */
export function displayOpening(name: string | null | undefined, locale: Locale = getLocale()): string {
  if (!name) return msg(INSIGHT_TEXT, locale).unknownOpening;
  const family = openingFamily(name, locale);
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
    if (n === m.norm) return text;
    if (n.startsWith(`${m.norm} `)) {
      const familyWords = m.norm.split(' ').length;
      const rest = words.slice(familyWords).join(' ');
      return rest ? `${words.slice(0, familyWords).join(' ')}: ${rest}` : text;
    }
  }
  return text;
}

/** First-moves book (SAN without check marks) → family key; longest prefix wins. */
const BOOK: [string, string][] = [
  ['e4 c5', 'Sicilian Defense'],
  ['e4 e6', 'French Defense'],
  ['e4 c6', 'Caro-Kann Defense'],
  ['e4 d5', 'Scandinavian Defense'],
  ['e4 Nf6', "Alekhine's Defense"],
  ['e4 d6', 'Pirc Defense'],
  ['e4 g6', 'Modern Defense'],
  ['e4 Nc6', 'Nimzowitsch Defense'],
  ['e4 b6', 'Owen Defense'],
  ['e4 e5', "King's Pawn Game"],
  ['e4 e5 Nf3 Nc6 Bc4', 'Italian Game'],
  ['e4 e5 Nf3 Nc6 Bc4 Nf6', 'Two Knights Defense'],
  ['e4 e5 Nf3 Nc6 Bb5', 'Ruy Lopez'],
  ['e4 e5 Nf3 Nc6 d4', 'Scotch Game'],
  ['e4 e5 Nf3 Nc6 c3', 'Ponziani Opening'],
  ['e4 e5 Nf3 Nc6 Nc3', 'Three Knights Opening'],
  ['e4 e5 Nf3 Nc6 Nc3 Nf6', 'Four Knights Game'],
  ['e4 e5 Nf3 Nf6', "Petrov's Defense"],
  ['e4 e5 Nf3 d6', 'Philidor Defense'],
  ['e4 e5 Nf3 d5', 'Elephant Gambit'],
  ['e4 e5 Nf3 f5', 'Latvian Gambit'],
  ['e4 e5 Nc3', 'Vienna Game'],
  ['e4 e5 f4', "King's Gambit"],
  ['e4 e5 Bc4', "Bishop's Opening"],
  ['e4 e5 d4', 'Center Game'],
  ['e4 e5 d4 exd4 c3', 'Danish Gambit'],
  ['d4 d5', "Queen's Pawn Game"],
  ['d4 d5 c4', "Queen's Gambit"],
  ['d4 d5 c4 e6', "Queen's Gambit Declined"],
  ['d4 d5 c4 c6', 'Slav Defense'],
  ['d4 d5 c4 dxc4', "Queen's Gambit Accepted"],
  ['d4 d5 c4 e5', 'Albin Countergambit'],
  ['d4 d5 c4 Nc6', 'Chigorin Defense'],
  ['d4 d5 e4', 'Blackmar-Diemer Gambit'],
  ['d4 Nf6', 'Indian Defense'],
  ['d4 Nf6 c4 g6', "King's Indian Defense"],
  ['d4 Nf6 c4 g6 Nc3 d5', 'Grünfeld Defense'],
  ['d4 Nf6 c4 e6 Nc3 Bb4', 'Nimzo-Indian Defense'],
  ['d4 Nf6 c4 e6 Nf3 b6', "Queen's Indian Defense"],
  ['d4 Nf6 c4 e6 Nf3 Bb4+', 'Bogo-Indian Defense'],
  ['d4 Nf6 c4 e6 g3', 'Catalan Opening'],
  ['d4 Nf6 c4 c5', 'Benoni Defense'],
  ['d4 Nf6 c4 c5 d5 b5', 'Benko Gambit'],
  ['d4 Nf6 Bg5', 'Trompowsky Attack'],
  ['d4 f5', 'Dutch Defense'],
  ['d4 e5', 'Englund Gambit'],
  ['d4', "Queen's Pawn Game"],
  ['e4', "King's Pawn Game"],
  ['c4', 'English Opening'],
  ['Nf3', 'Réti Opening'],
  ['f4', 'Bird Opening'],
  ['b3', 'Nimzo-Larsen Attack'],
  ['b4', 'Polish Opening'],
].map(([seq, name]) => [seq.replace(/[+#]/g, ''), name] as [string, string]);

/** Opening family name, in `locale`, from the first moves of a game (SAN list). */
export function openingFromMoves(sans: string[], locale: Locale = getLocale()): string | null {
  const clean = sans.slice(0, 12).map((s) => s.replace(/[+#!?]/g, ''));
  if (clean.length === 0) return null;
  // London System: White plays d4 + early Bf4 without c4.
  const whiteMoves = clean.filter((_, i) => i % 2 === 0).slice(0, 4);
  if (whiteMoves[0] === 'd4' && whiteMoves.includes('Bf4') && !whiteMoves.includes('c4')) return familyName('London System', locale);
  const joined = clean.join(' ');
  let best: string | null = null;
  let bestLen = -1;
  for (const [seq, name] of BOOK) {
    if ((joined === seq || joined.startsWith(`${seq} `)) && seq.length > bestLen) {
      best = name;
      bestLen = seq.length;
    }
  }
  return best === null ? null : familyName(best, locale);
}
