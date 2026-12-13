import { line, t, v } from '../model/build.ts';
import type { Opening } from '../model/types.ts';

export const londres: Opening = {
  id: 'londres',
  name: t('Sistema Londres', 'London System'),
  // 2.Bf4 before Nf3: D00 (1...d5) and A45 (1...Nf6); the lines transpose into the Nf3 London codes.
  eco: 'D00 / A45 / D02 / A46 / A48',
  side: 'white',
  description: t(
    'Um sistema de desenvolvimento fácil de aprender: d4, Bf4, e3, c3, Nf3, Nbd2 e Bd3, quase independentemente do que as pretas fizerem. Sólido, com planos de ataque claros no roque preto.',
    "An easy-to-learn development system: d4, Bf4, e3, c3, Nf3, Nbd2 and Bd3, almost regardless of what Black does. Solid, with clear attacking plans against Black's castled king.",
  ),
  ideas: [
    t(
      'Tire o bispo para f4 ANTES de jogar e3, para ele não ficar preso.',
      "Get the bishop out to f4 BEFORE playing e3, so it doesn't get locked in.",
    ),
    t('A pirâmide c3–d4–e3 mantém o centro firme.', 'The c3–d4–e3 pyramid keeps the center rock-solid.'),
    t(
      'Contra ...Bd6, recue para g3: se ...Bxg3, hxg3 abre a coluna h.',
      'Against ...Bd6, drop back to g3: if ...Bxg3, hxg3 opens the h-file.',
    ),
    t('h3 dá ao bispo a casa h2 contra ...Nh5.', 'h3 gives the bishop the h2-square against ...Nh5.'),
    t(
      'Plano de ataque: Ne5, f4 ou Qf3/Qh5, com o bispo de d3 mirando h7.',
      'Attacking plan: Ne5, f4 or Qf3/Qh5, with the d3-bishop aiming at h7.',
    ),
  ],
  traps: [
    {
      name: t('A ameaça ...Qb6 (cuidado!)', 'The ...Qb6 threat (watch out!)'),
      description: t(
        'Depois de Bf4, a casa b2 fica sem defesa. Contra ...c5 e ...Qb6, responda com Qb3 ou Qc1 em vez de ignorar: senão ...Qxb2 ganha um peão e ameaça a torre.',
        "After Bf4, the b2-square is left undefended. Against ...c5 and ...Qb6, answer with Qb3 or Qc1 rather than ignoring it: otherwise ...Qxb2 wins a pawn and hits the rook.",
      ),
    },
    {
      name: t('Ataque ao roque com Bxh7+', 'Kingside attack with Bxh7+'),
      description: t(
        'Com o bispo em d3, cavalo pronto para g5 e a dama chegando a h5, o sacrifício clássico Bxh7+ costuma ser decisivo se as pretas rocaram sem um cavalo em f6.',
        'With the bishop on d3, a knight ready for g5 and the queen heading to h5, the classic Bxh7+ sacrifice (the Greek Gift) is often decisive if Black has castled without a knight on f6.',
      ),
    },
  ],
  tree: line(
    [['d4', 'Ocupa o centro. No Londres, o plano é o mesmo contra quase tudo.', 'Takes the center. In the London, the plan is the same against almost everything.']],
    [
      v(
        t('Contra 1...d5', 'Against 1...d5'),
        55,
        [
          'd5',
          [
            'Bf4',
            'O Sistema Londres: o bispo sai antes de e3 para não ficar trancado.',
            "The London System: the bishop comes out before e3 so it doesn't get shut in.",
          ],
        ],
        [
          v(t('Setup clássico (...Nf6, ...e6, ...c5)', 'Classical setup (...Nf6, ...e6, ...c5)'), 60, [
            'Nf6',
            ['e3', 'A pirâmide c3–d4–e3 é a base do sistema.', 'The c3–d4–e3 pyramid is the backbone of the system.'],
            'e6',
            ['Nf3', 'Desenvolvimento.', 'Development.'],
            ['c5', 'O plano mais comum das pretas: atacar d4.', "Black's most common plan: attack d4."],
            ['c3', 'Mantém d4 firme.', 'Keeps d4 firm.'],
            'Nc6',
            ['Nbd2', 'O cavalo apoia e4 e deixa c3 para o peão.', 'The knight supports e4 and leaves c3 for the pawn.'],
            ['Bd6', 'Oferece a troca do bispo forte das brancas.', "Offers to trade off White's strong bishop."],
            [
              'Bg3',
              'Mantém o bispo; se ...Bxg3, hxg3 abre a coluna h para a torre.',
              'Keeps the bishop; if ...Bxg3, hxg3 opens the h-file for the rook.',
            ],
            'O-O',
            [
              'Bd3',
              'Bispo na diagonal b1–h7, mirando o roque preto. Plano: O-O, Ne5, Qf3 ou Qe2 e e4.',
              "The bishop on the b1–h7 diagonal, aiming at Black's castled king. Plan: O-O, Ne5, Qf3 or Qe2 and e4.",
            ],
          ]),
          v(
            t('Ataque rápido com ...c5 e ...Qb6', 'Quick strike with ...c5 and ...Qb6'),
            40,
            [
              ['c5', 'As pretas atacam d4 antes de desenvolver o cavalo de g8.', 'Black hits d4 before developing the g8-knight.'],
              ['e3', 'Mantém a estrutura.', 'Keeps the structure.'],
              'Nc6',
              ['c3', 'Apoia d4.', 'Supports d4.'],
              ['Qb6', 'Ataca b2, que o bispo de f4 deixou sem defesa.', 'Attacks b2, which the f4-bishop left undefended.'],
              ['Qb3', 'Defende b2 e oferece a troca de damas.', 'Defends b2 and offers a queen trade.'],
              ['c4', 'Ganha tempo sobre a dama.', 'Gains time on the queen.'],
              [
                'Qc2',
                'A dama volta: defende b2 e vigia a diagonal c2–h7.',
                'The queen drops back: it defends b2 and watches the c2–h7 diagonal.',
              ],
            ],
            [
              v(t('6...Nf6 (sólido)', '6...Nf6 (solid)'), 75, [
                ['Nf6', 'Desenvolvimento natural; o cavalo controla e4.', 'Natural development; the knight controls e4.'],
                [
                  'Nd2',
                  'Prepara e4 (ou b3) para quebrar a cadeia c4–d5. Depois: Ngf3, Be2 e roque.',
                  'Prepares e4 (or b3) to break up the c4–d5 chain. Then: Ngf3, Be2 and castling.',
                ],
              ]),
              v(t('6...Bf5? (erro)', '6...Bf5? (mistake)'), 25, [
                [
                  'Bf5',
                  'Parece ganhar tempo atacando a dama, mas a diagonal c2–f5 está aberta!',
                  'It seems to gain time by hitting the queen, but the c2–f5 diagonal is open!',
                ],
                [
                  'Qxf5',
                  'Ganha o bispo. Se 7...Qxb2, 8.Qxd5! Qxa1 9.Qb5: as pretas ficam com a qualidade a mais, mas a dama em a1 está fora de jogo e as brancas ficam claramente melhores.',
                  'Wins the bishop. If 7...Qxb2, 8.Qxd5! Qxa1 9.Qb5: Black is the exchange up, but the queen on a1 is out of play and White is clearly better.',
                ],
              ]),
            ],
          ),
        ],
      ),
      v(
        t('Contra 1...Nf6', 'Against 1...Nf6'),
        45,
        [
          'Nf6',
          ['Bf4', 'O mesmo plano: bispo fora antes de e3.', 'The same plan: bishop out before e3.'],
        ],
        [
          v(t('Setup Índio do Rei (...g6)', "King's Indian setup (...g6)"), 55, [
            ['g6', 'Preparando o fianqueto.', 'Preparing the fianchetto.'],
            ['e3', 'Estrutura sólida.', 'A solid structure.'],
            'Bg7',
            ['Nf3', 'Desenvolvimento.', 'Development.'],
            'O-O',
            [
              'Be2',
              'Contra o fianqueto, o bispo em e2 é mais útil que em d3 (o g7 bloqueia a diagonal até h7).',
              'Against the fianchetto, the bishop is more useful on e2 than on d3 (g7 blocks the diagonal toward h7).',
            ],
            'd6',
            [
              'h3',
              'Dá ao bispo de f4 a casa h2 contra ...Nh5 e impede ...Bg4.',
              'Gives the f4-bishop the h2-square against ...Nh5 and stops ...Bg4.',
            ],
            'c5',
            [
              'c3',
              'Mantém a estrutura. Plano: O-O, Nbd2, a4 e expansão na ala da dama.',
              'Keeps the structure. Plan: O-O, Nbd2, a4 and queenside expansion.',
            ],
          ]),
          v(t('Setup Índia da Dama (...e6, ...b6)', "Queen's Indian setup (...e6, ...b6)"), 45, [
            ['e6', 'Estrutura sólida.', 'A solid structure.'],
            ['e3', 'Mesmo plano.', 'Same plan.'],
            [
              'b6',
              'Prepara o fianqueto do bispo de c8, mirando e4.',
              'Prepares to fianchetto the c8-bishop, aiming at e4.',
            ],
            'Nf3',
            'Bb7',
            ['Bd3', 'Controla e4, a casa-chave do bispo preto.', "Controls e4, the key square for Black's bishop."],
            'c5',
            ['c3', 'Mantém d4.', 'Holds d4.'],
            'Be7',
            ['Nbd2', 'Mais uma peça para e4. Plano: O-O, Qe2 e o avanço e4.', 'One more piece for e4. Plan: O-O, Qe2 and the e4 push.'],
          ]),
        ],
      ),
    ],
  ),
};
