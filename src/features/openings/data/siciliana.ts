import { line, t, v } from '../model/build.ts';
import type { Opening } from '../model/types.ts';

export const siciliana: Opening = {
  id: 'siciliana',
  name: t('Defesa Siciliana (Najdorf)', 'Sicilian Defense (Najdorf)'),
  eco: 'B20–B99',
  side: 'black',
  description: t(
    'A defesa mais combativa contra 1.e4. As pretas trocam o peão c pelo peão d das brancas, ganham a coluna c semiaberta e uma maioria central. Este repertório usa a Najdorf (5...a6) e mostra o que fazer contra cada sistema das brancas, inclusive as anti-sicilianas.',
    "The most combative defense against 1.e4. Black trades the c-pawn for White's d-pawn, gaining the half-open c-file and a central pawn majority. This repertoire uses the Najdorf (5...a6) and shows what to do against each of White's systems, including the Anti-Sicilians.",
  ),
  ideas: [
    t(
      'A troca ...cxd4 dá às pretas dois peões centrais contra um e a coluna c semiaberta.',
      'The ...cxd4 exchange gives Black two central pawns against one, plus the half-open c-file.',
    ),
    t(
      'Na Najdorf, ...a6 controla b5 e prepara ...e5 ou ...e6 e ...b5.',
      'In the Najdorf, ...a6 controls b5 and prepares ...e5, or ...e6 followed by ...b5.',
    ),
    t(
      'Contra o roque grande das brancas, contra-ataque rápido na ala da dama (...b5–b4, ...Rc8).',
      'When White castles long, counterattack quickly on the queenside (...b5–b4, ...Rc8).',
    ),
    t(
      'A ruptura ...d5 libera o jogo preto: prepare-a e jogue-a no momento certo.',
      "The ...d5 break frees Black's game: prepare it and play it at the right moment.",
    ),
    t(
      'Contra anti-sicilianas, desenvolva com naturalidade e ataque o centro (…d5, …Nf6).',
      'Against the Anti-Sicilians, develop naturally and strike at the center (…d5, …Nf6).',
    ),
  ],
  traps: [
    {
      name: t('Armadilha Siberiana (Smith-Morra)', 'Siberian Trap (Smith-Morra)'),
      description: t(
        'No Smith-Morra com ...Qc7 e ...Ng4, se as brancas jogam h3?? vem ...Nd4!: a dama de e2 é atacada e, se Nxd4, ...Qh2# é mate.',
        'In the Smith-Morra with ...Qc7 and ...Ng4, if White plays h3?? then ...Nd4! follows: the queen on e2 is attacked, and if Nxd4, ...Qh2# is mate.',
      ),
      moves: ['e4', 'c5', 'd4', 'cxd4', 'c3', 'dxc3', 'Nxc3', 'Nc6', 'Nf3', 'e6', 'Bc4', 'Qc7', 'O-O', 'Nf6', 'Qe2', 'Ng4', 'h3', 'Nd4', 'Nxd4', 'Qh2#'],
    },
    {
      name: t('...b4 cedo demais no Sozin (cuidado!)', '...b4 too early in the Sozin (watch out!)'),
      description: t(
        'No Ataque Sozin, avançar ...b4 antes de desenvolver (8...b4 9.Na4 Nxe4?) permite 10.Re1 com ataque perigoso na coluna e. Desenvolva com ...Be7 primeiro.',
        'In the Sozin Attack, pushing ...b4 before finishing development (8...b4 9.Na4 Nxe4?) allows 10.Re1 with a dangerous attack down the e-file. Develop with ...Be7 first.',
      ),
    },
  ],
  tree: line(
    [
      ['e4', '1.e4: as brancas ocupam o centro.', '1.e4: White occupies the center.'],
      ['c5', 'A Siciliana: luta por d4 de forma assimétrica.', 'The Sicilian: fights for d4 asymmetrically.'],
    ],
    [
      v(
        t('Com 2.Nf3', 'With 2.Nf3'),
        60,
        [
          ['Nf3', 'O lance mais popular, preparando d4.', 'The most popular move, preparing d4.'],
          [
            'd6',
            'Controla e5 e prepara ...Nf6 sem permitir e5.',
            'Controls e5 and prepares ...Nf6 without allowing e5.',
          ],
        ],
        [
          v(
            t('Siciliana Aberta (3.d4)', 'Open Sicilian (3.d4)'),
            80,
            [
              ['d4', 'Abre o centro: a Siciliana Aberta.', 'Opens the center: the Open Sicilian.'],
              ['cxd4', 'Troca o peão lateral pelo central.', 'Trades a wing pawn for a central one.'],
              'Nxd4',
              ['Nf6', 'Ataca e4 com ganho de tempo.', 'Attacks e4, gaining a tempo.'],
              'Nc3',
              [
                'a6',
                'A Najdorf: controla b5 e prepara ...e5 ou ...e6 e ...b5.',
                'The Najdorf: controls b5 and prepares ...e5, or ...e6 followed by ...b5.',
              ],
            ],
            [
              v(t('Ataque Inglês (6.Be3)', 'English Attack (6.Be3)'), 35, [
                [
                  'Be3',
                  'Plano das brancas: f3, Qd2, O-O-O e avanço g4–g5.',
                  "White's plan: f3, Qd2, O-O-O and a g4–g5 pawn storm.",
                ],
                ['e5', 'Ganha tempo sobre o cavalo e disputa d4.', 'Gains time on the knight and contests d4.'],
                'Nb3',
                ['Be6', 'Controla d5, a casa-chave da estrutura.', 'Controls d5, the key square of the structure.'],
                'f3',
                [
                  'Be7',
                  'Desenvolve e prepara o roque; o contrajogo virá com ...b5–b4 e ...d5.',
                  'Develops and prepares to castle; counterplay will come with ...b5–b4 and ...d5.',
                ],
              ]),
              v(t('Linha Principal (6.Bg5)', 'Main Line (6.Bg5)'), 25, [
                ['Bg5', 'Crava o cavalo e prepara f4.', 'Pins the knight and prepares f4.'],
                ['e6', 'Sólido: prepara ...Be7.', 'Solid: prepares ...Be7.'],
                'f4',
                ['Be7', 'Desfaz a cravada.', 'Breaks the pin.'],
                'Qf3',
                [
                  'Qc7',
                  'Plano: ...Nbd7, ...b5 e contrajogo na coluna c. Cuidado com e5 e f5 das brancas.',
                  "Plan: ...Nbd7, ...b5 and counterplay on the c-file. Watch out for White's e5 and f5 pushes.",
                ],
              ]),
              v(t('Clássica (6.Be2)', 'Classical (6.Be2)'), 20, [
                ['Be2', 'Desenvolvimento calmo, com roque pequeno.', 'Quiet development, followed by castling short.'],
                [
                  'e5',
                  'Contra um plano calmo, ...e5 ganha espaço com tempo.',
                  'Against a quiet setup, ...e5 gains space with tempo.',
                ],
                'Nb3',
                'Be7',
                'O-O',
                [
                  'O-O',
                  'Plano: ...Be6, ...Nbd7, ...b5 e a ruptura ...d5 quando possível.',
                  'Plan: ...Be6, ...Nbd7, ...b5 and the ...d5 break whenever possible.',
                ],
              ]),
              v(t('Ataque Sozin (6.Bc4)', 'Sozin Attack (6.Bc4)'), 20, [
                ['Bc4', 'O bispo mira e6 e f7.', 'The bishop eyes e6 and f7.'],
                ['e6', 'Fecha a diagonal do bispo.', "Blunts the bishop's diagonal."],
                'Bb3',
                [
                  'b5',
                  'Ganha espaço e ameaça ...b4 contra o cavalo de c3.',
                  'Gains space and threatens ...b4 against the c3-knight.',
                ],
                'O-O',
                [
                  'Be7',
                  'Desenvolva antes de ...b4. Depois: ...Qc7, ...O-O e ...Bb7.',
                  'Develop before ...b4. Then: ...Qc7, ...O-O and ...Bb7.',
                ],
              ]),
            ],
          ),
          v(t('Variante Moscou (3.Bb5+)', 'Moscow Variation (3.Bb5+)'), 20, [
            ['Bb5+', 'Evita a teoria principal com um xeque.', 'Sidesteps main-line theory with a check.'],
            ['Bd7', 'Interpõe e oferece a troca dos bispos.', 'Blocks the check and offers a bishop trade.'],
            'Bxd7+',
            [
              'Qxd7',
              'Recaptura com a dama, mantendo o cavalo de b8 livre para c6.',
              'Recaptures with the queen, keeping c6 available for the b8-knight.',
            ],
            'O-O',
            ['Nf6', 'Ataca e4.', 'Attacks e4.'],
            'Re1',
            'Nc6',
            'c3',
            [
              'e6',
              'Estrutura sólida; ...d5 virá quando as brancas jogarem d4.',
              'A solid structure; ...d5 will come once White plays d4.',
            ],
            'd4',
            ['cxd4', 'Após 9.cxd4 d5 10.e5 Ne4 as pretas estão bem.', 'After 9.cxd4 d5 10.e5 Ne4 Black is doing well.'],
          ]),
        ],
      ),
      v(t('Alapin (2.c3)', 'Alapin (2.c3)'), 15, [
        ['c3', 'Prepara d4 para recapturar com peão.', 'Prepares d4 so White can recapture with a pawn.'],
        ['Nf6', 'Ataca e4 de imediato.', 'Attacks e4 right away.'],
        'e5',
        ['Nd5', 'O cavalo fica bem colocado no centro.', 'The knight is well placed in the center.'],
        'd4',
        ['cxd4', 'Desfaz o centro antes que se consolide.', 'Breaks up the center before it can be consolidated.'],
        'Nf3',
        ['Nc6', 'Desenvolve com pressão em d4 e e5.', 'Develops with pressure on d4 and e5.'],
        'cxd4',
        ['d6', 'Ataca o peão de e5, a ponta da cadeia.', 'Hits the e5-pawn, the head of the pawn chain.'],
        'Bc4',
        ['Nb6', 'Ganha tempo sobre o bispo.', 'Gains time on the bishop.'],
        'Bb5',
        [
          'dxe5',
          'Simplifica o centro; as pretas jogam contra o peão isolado de d4.',
          'Simplifies the center; Black plays against the isolated d4-pawn.',
        ],
      ]),
      v(t('Gambito Smith-Morra (2.d4)', 'Smith-Morra Gambit (2.d4)'), 8, [
        ['d4', 'As brancas oferecem um peão por desenvolvimento rápido.', 'White offers a pawn for rapid development.'],
        'cxd4',
        ['c3', 'O Smith-Morra.', 'The Smith-Morra.'],
        [
          'dxc3',
          'Aceitar é o mais testado: o peão extra compensa se você se desenvolver com cuidado.',
          'Accepting is the most tested option: the extra pawn is worth it if you develop carefully.',
        ],
        'Nxc3',
        'Nc6',
        'Nf3',
        ['d6', 'Controla e5.', 'Controls e5.'],
        'Bc4',
        ['e6', 'Fecha a diagonal a2–g8 e protege f7.', 'Closes the a2–g8 diagonal and protects f7.'],
        'O-O',
        'Nf6',
        'Qe2',
        [
          'Be7',
          'Desenvolvimento seguro; depois ...O-O, ...a6 e ...Qc7. Atenção à ruptura e5 e a Nb5.',
          'Safe development; then ...O-O, ...a6 and ...Qc7. Watch out for the e5 break and Nb5.',
        ],
      ]),
      v(
        t('Fechada e Grand Prix (2.Nc3)', 'Closed and Grand Prix (2.Nc3)'),
        17,
        [
          ['Nc3', 'Prepara g3 (Fechada) ou f4 (Grand Prix).', 'Prepares g3 (Closed) or f4 (Grand Prix).'],
          ['Nc6', 'Desenvolvimento flexível.', 'Flexible development.'],
        ],
        [
          v(t('Siciliana Fechada (3.g3)', 'Closed Sicilian (3.g3)'), 50, [
            ['g3', 'Fianqueto: jogo lento e posicional.', 'A fianchetto: slow, positional play.'],
            ['g6', 'Responda com o seu próprio fianqueto.', 'Answer with a fianchetto of your own.'],
            'Bg2',
            'Bg7',
            'd3',
            'd6',
            'f4',
            [
              'e6',
              'Prepara ...Nge7 sem bloquear o bispo de g7.',
              'Prepares ...Nge7 without blocking the g7-bishop.',
            ],
            'Nf3',
            'Nge7',
            'O-O',
            [
              'O-O',
              'Plano: ...Rb8 e ...b5–b4 na ala da dama, enquanto as brancas atacam no roque.',
              'Plan: ...Rb8 and ...b5–b4 on the queenside, while White attacks on the kingside.',
            ],
          ]),
          v(t('Grand Prix (3.f4)', 'Grand Prix (3.f4)'), 50, [
            [
              'f4',
              'Ataque Grand Prix: f4–f5 e ataque ao roque.',
              "The Grand Prix Attack: f4–f5 and an assault on Black's king.",
            ],
            'g6',
            'Nf3',
            'Bg7',
            'Bc4',
            [
              'e6',
              'Neutraliza o bispo de c4 e prepara ...d5.',
              'Neutralizes the c4-bishop and prepares ...d5.',
            ],
            'O-O',
            'Nge7',
            'd3',
            [
              'd5',
              'Ruptura central! Ataca o bispo e contesta e4.',
              'The central break! Hits the bishop and challenges e4.',
            ],
            'Bb3',
            [
              'O-O',
              'As pretas estão confortáveis; ...b5 e ...c4 podem ganhar espaço.',
              'Black is comfortable; ...b5 and ...c4 can gain space.',
            ],
          ]),
        ],
      ),
    ],
  ),
};
