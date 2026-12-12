import { line, t, v } from '../model/build.ts';
import type { Opening } from '../model/types.ts';

export const gambitoDama: Opening = {
  id: 'gambito-da-dama',
  name: t('Gambito da Dama', "Queen's Gambit"),
  eco: 'D06–D69',
  side: 'white',
  description: t(
    'A abertura clássica de 1.d4. Com 2.c4 as brancas oferecem um peão lateral para desviar o peão central das pretas. Não é um gambito de verdade: o peão quase sempre é recuperado, e as brancas ganham um centro forte.',
    "The classical 1.d4 opening. With 2.c4, White offers a wing pawn to deflect Black's central pawn. It is not a true gambit: the pawn is almost always regained, and White gets a strong center.",
  ),
  ideas: [
    t(
      'O peão de c4 ataca d5: se as pretas cederem o centro, e4 vem com força.',
      'The c4-pawn attacks d5: if Black gives up the center, e4 comes with force.',
    ),
    t(
      'Contra o GDR, a cravada Bg5 aumenta a pressão sobre d5.',
      'Against the QGD, the Bg5 pin increases the pressure on d5.',
    ),
    t(
      'Torre em c1 e minoria (b4–b5) são planos típicos quando a coluna c se abre.',
      'A rook on c1 and the minority attack (b4–b5) are typical plans once the c-file opens.',
    ),
    t(
      'Contra o Gambito Aceito, recupere o peão com e3 e Bxc4 sem pressa.',
      "Against the Queen's Gambit Accepted, win the pawn back with e3 and Bxc4 — there is no rush.",
    ),
    t(
      'Contra Albin e Chigorin, desenvolva com calma: a atividade das pretas é passageira.',
      "Against the Albin and the Chigorin, develop calmly: Black's activity is only temporary.",
    ),
  ],
  traps: [
    {
      name: t('Armadilha do Elefante (cuidado!)', 'Elephant Trap (watch out!)'),
      description: t(
        'No GDR com ...Nbd7, a captura 6.Nxd5?? perde peça: 6...Nxd5! 7.Bxd8 Bb4+ 8.Qd2 Kxd8.',
        'In the QGD with ...Nbd7, the capture 6.Nxd5?? loses a piece: 6...Nxd5! 7.Bxd8 Bb4+ 8.Qd2 Kxd8.',
      ),
      moves: ['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6', 'Bg5', 'Nbd7', 'cxd5', 'exd5', 'Nxd5', 'Nxd5', 'Bxd8', 'Bb4+', 'Qd2', 'Kxd8'],
    },
    {
      name: t('Armadilha de Lasker (Albin)', 'Lasker Trap (Albin)'),
      description: t(
        'Contra o Albin, 4.e3? permite 4...Bb4+ 5.Bd2 dxe3! e se 6.Bxb4?? exf2+ 7.Ke2 fxg1=N+! — promoção a cavalo com xeque.',
        'Against the Albin, 4.e3? allows 4...Bb4+ 5.Bd2 dxe3! and if 6.Bxb4?? exf2+ 7.Ke2 fxg1=N+! — an underpromotion to a knight, with check.',
      ),
      moves: ['d4', 'd5', 'c4', 'e5', 'dxe5', 'd4', 'e3', 'Bb4+', 'Bd2', 'dxe3', 'Bxb4', 'exf2+', 'Ke2', 'fxg1=N+'],
    },
    {
      name: t('Segurar o peão no GDA', 'Holding on to the pawn in the QGA'),
      description: t(
        'Se as pretas tentam manter o peão de c4 com ...b5, a4 e Qf3 exploram a diagonal longa: a torre de a8 cai.',
        'If Black tries to hang on to the c4-pawn with ...b5, a4 and Qf3 exploit the long diagonal: the a8-rook falls.',
      ),
      moves: ['d4', 'd5', 'c4', 'dxc4', 'e3', 'b5', 'a4', 'c6', 'axb5', 'cxb5', 'Qf3'],
    },
  ],
  tree: line(
    [
      [
        'd4',
        'Ocupa o centro; o peão já nasce defendido pela dama.',
        'Occupies the center; the pawn is defended by the queen from the start.',
      ],
      'd5',
      [
        'c4',
        'O Gambito da Dama: oferece um peão lateral para desviar o peão central preto.',
        "The Queen's Gambit: offers a wing pawn to deflect Black's central pawn.",
      ],
    ],
    [
      v(
        t('Gambito da Dama Recusado', "Queen's Gambit Declined"),
        40,
        [
          [
            'e6',
            'GDR: sólido, mantém d5, mas tranca o bispo de c8.',
            'The QGD: solid and holds d5, but locks in the c8-bishop.',
          ],
          ['Nc3', 'Aumenta a pressão sobre d5.', 'Increases the pressure on d5.'],
          'Nf6',
          ['Bg5', 'Crava o cavalo que defende d5.', 'Pins the knight that defends d5.'],
          'Be7',
          ['e3', 'Abre a diagonal do bispo de f1.', 'Opens the diagonal for the f1-bishop.'],
          'O-O',
          ['Nf3', 'Desenvolvimento harmonioso.', 'Harmonious development.'],
        ],
        [
          v(t('Ortodoxa (6...Nbd7)', 'Orthodox (6...Nbd7)'), 40, [
            ['Nbd7', 'Defesa Ortodoxa.', 'The Orthodox Defense.'],
            ['Rc1', 'Torre na coluna c, que tende a se abrir.', 'A rook on the c-file, which tends to open up.'],
            'c6',
            [
              'Bd3',
              'A luta pelo tempo: as pretas esperavam Bd3 para jogar ...dxc4. Agora vem a manobra libertadora de Capablanca (...dxc4 e ...Nd5).',
              "The fight for a tempo: Black was waiting for Bd3 before playing ...dxc4. Now comes Capablanca's freeing maneuver (...dxc4 and ...Nd5).",
            ],
          ]),
          v(
            t('Com 6...h6', 'With 6...h6'),
            60,
            [
              ['h6', 'Pergunta ao bispo.', 'Puts the question to the bishop.'],
              ['Bh4', 'Mantém a cravada.', 'Maintains the pin.'],
            ],
            [
              v(t('Tartakower (7...b6)', 'Tartakower (7...b6)'), 60, [
                [
                  'b6',
                  'Prepara o fianqueto do bispo "ruim" de c8 em b7.',
                  'Prepares to fianchetto the "bad" c8-bishop on b7.',
                ],
                [
                  'Be2',
                  'Desenvolvimento simples; Bxf6 e cxd5 podem vir a seguir, criando peões pendurados nas pretas.',
                  'Simple development; Bxf6 and cxd5 may follow, saddling Black with hanging pawns.',
                ],
              ]),
              v(t('Lasker (7...Ne4)', 'Lasker (7...Ne4)'), 40, [
                [
                  'Ne4',
                  'Defesa Lasker: troca peças para aliviar a posição.',
                  'The Lasker Defense: trades pieces to relieve the pressure.',
                ],
                [
                  'Bxe7',
                  'Troca os bispos. Depois de 8...Qxe7 9.cxd5 Nxc3 10.bxc3 exd5, Qb3 e c4 dão pressão às brancas.',
                  'Trades bishops. After 8...Qxe7 9.cxd5 Nxc3 10.bxc3 exd5, Qb3 and c4 give White pressure.',
                ],
              ]),
            ],
          ),
        ],
      ),
      v(
        t('Defesa Eslava', 'Slav Defense'),
        30,
        [
          [
            'c6',
            'Defesa Eslava: defende d5 sem trancar o bispo de c8.',
            'The Slav Defense: defends d5 without locking in the c8-bishop.',
          ],
          ['Nf3', 'Desenvolvimento flexível.', 'Flexible development.'],
          'Nf6',
          ['Nc3', 'Mais pressão em d5.', 'More pressure on d5.'],
        ],
        [
          v(t('Eslava principal (4...dxc4)', 'Main Line Slav (4...dxc4)'), 55, [
            [
              'dxc4',
              'Agora as pretas tomam o peão, com a ideia de ...b5.',
              'Now Black takes the pawn, with the idea of ...b5.',
            ],
            ['a4', 'Impede ...b5 e prepara recuperar c4.', 'Stops ...b5 and prepares to win back c4.'],
            ['Bf5', 'O bispo sai antes de ...e6.', 'The bishop comes out before ...e6.'],
            ['e3', 'Abre a diagonal do bispo.', "Opens the bishop's diagonal."],
            'e6',
            ['Bxc4', 'Peão recuperado.', 'The pawn is regained.'],
            'Bb4',
            [
              'O-O',
              'Plano: Qe2, e4 e, às vezes, Nh4 para trocar o bispo de f5.',
              'Plan: Qe2, e4 and sometimes Nh4 to trade off the f5-bishop.',
            ],
          ]),
          v(t('Semi-Eslava (4...e6)', 'Semi-Slav (4...e6)'), 45, [
            ['e6', 'Semi-Eslava: estrutura muito sólida.', 'The Semi-Slav: a very solid structure.'],
            [
              'e3',
              'Evita os sistemas afiados Botvinnik e Moscou (5.Bg5).',
              'Avoids the sharp Botvinnik and Moscow systems (5.Bg5).',
            ],
            'Nbd7',
            [
              'Qc2',
              'Anti-Meran: controla e4 e evita ...dxc4 seguido de ...b5 com ganho de tempo.',
              'The Anti-Meran: controls e4 and avoids ...dxc4 followed by ...b5 with gain of tempo.',
            ],
            'Bd6',
            ['Bd3', 'Desenvolve mirando h7.', 'Develops with an eye on h7.'],
            'O-O',
            ['O-O', 'Plano: e4 central, ou b3 e Bb2.', 'Plan: the central e4 push, or b3 and Bb2.'],
          ]),
        ],
      ),
      v(t('Gambito da Dama Aceito', "Queen's Gambit Accepted"), 15, [
        [
          'dxc4',
          'GDA: as pretas aceitam o peão, mas não tentarão mantê-lo; buscam jogo livre com ...c5.',
          'The QGA: Black takes the pawn but will not try to keep it; the goal is free play with ...c5.',
        ],
        ['Nf3', 'Impede ...e5 e desenvolve.', 'Prevents ...e5 and develops.'],
        'Nf6',
        ['e3', 'Abre a diagonal do bispo para recuperar c4.', "Opens the bishop's diagonal to regain c4."],
        'e6',
        [
          'Bxc4',
          'Peão recuperado, com um centro um pouco maior.',
          'The pawn is regained, with a slightly bigger center.',
        ],
        ['c5', 'O golpe típico contra o centro branco.', "The typical strike against White's center."],
        ['O-O', 'Rei em segurança.', 'The king is safe.'],
        'a6',
        [
          'a4',
          'Impede ...b5, que ganharia tempo sobre o bispo.',
          'Prevents ...b5, which would gain time on the bishop.',
        ],
        'Nc6',
        ['Qe2', 'Prepara Rd1 e o avanço d5 ou e4.', 'Prepares Rd1 and the d5 or e4 push.'],
      ]),
      v(t('Contragambito Albin', 'Albin Countergambit'), 7, [
        ['e5', 'Contragambito Albin: agressivo e arriscado.', 'The Albin Countergambit: aggressive and risky.'],
        ['dxe5', 'Aceite o peão.', 'Take the pawn.'],
        [
          'd4',
          'O peão de d4 atrapalha o desenvolvimento branco. Cuidado: 4.e3? Bb4+ 5.Bd2 dxe3! é a Armadilha de Lasker.',
          "The d4-pawn cramps White's development. Careful: 4.e3? Bb4+ 5.Bd2 dxe3! is the Lasker Trap.",
        ],
        ['Nf3', 'Desenvolve e pressiona d4.', 'Develops and pressures d4.'],
        'Nc6',
        [
          'g3',
          'Fianqueto: o bispo de g2 vai pressionar a diagonal longa e b7.',
          'A fianchetto: the g2-bishop will bear down the long diagonal toward b7.',
        ],
        'Be6',
        ['Nbd2', 'O cavalo vai a b3 para atacar d4.', 'The knight heads for b3 to attack d4.'],
        'Qd7',
        ['Bg2', 'Bispo na diagonal longa.', 'The bishop takes up the long diagonal.'],
        [
          'O-O-O',
          'Roques opostos: as pretas jogarão ...Bh3 e ...h5.',
          'Opposite-side castling: Black will go for ...Bh3 and ...h5.',
        ],
        [
          'O-O',
          'As brancas atacam na ala da dama (a3, b4, Qa4) contra o rei preto.',
          "White attacks on the queenside (a3, b4, Qa4), where Black's king lives.",
        ],
      ]),
      v(t('Defesa Chigorin', 'Chigorin Defense'), 8, [
        [
          'Nc6',
          'Chigorin: desenvolvimento rápido e peças ativas, abrindo mão da estrutura.',
          'The Chigorin: rapid development and active pieces, at the cost of a sound structure.',
        ],
        ['Nf3', 'Evita ...e5.', 'Prevents ...e5.'],
        ['Bg4', 'Pressiona d4 através do cavalo de f3.', 'Pressures d4 through the f3-knight.'],
        ['cxd5', 'Troca no centro.', 'Exchanges in the center.'],
        'Bxf3',
        [
          'gxf3',
          'O par de bispos compensa a estrutura danificada.',
          'The bishop pair makes up for the damaged structure.',
        ],
        'Qxd5',
        ['e3', 'Sólido: protege d4.', 'Solid: protects d4.'],
        'e5',
        ['Nc3', 'Ganha tempo sobre a dama.', 'Gains time on the queen.'],
        'Bb4',
        [
          'Bd2',
          'Desfaz a cravada; o par de bispos e o centro dão vantagem às brancas.',
          'Breaks the pin; the bishop pair and the center give White the advantage.',
        ],
      ]),
    ],
  ),
};
