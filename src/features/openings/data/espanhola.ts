import { line, t, v } from '../model/build.ts';
import type { Opening } from '../model/types.ts';

export const espanhola: Opening = {
  id: 'ruy-lopez',
  name: t('Abertura Espanhola (Ruy López)', 'Ruy Lopez (Spanish Game)'),
  eco: 'C60–C99',
  side: 'white',
  description: t(
    'A abertura mais respeitada do 1.e4 e5. O bispo em b5 pressiona o cavalo que defende e5, criando uma pressão duradoura no centro. Jogo estratégico rico, com planos claros para as brancas.',
    'The most respected opening after 1.e4 e5. The bishop on b5 pressures the knight that defends e5, building lasting pressure in the center. Rich strategic play with clear plans for White.',
  ),
  ideas: [
    t(
      'Bb5 ataca o defensor de e5: a pressão é de longo prazo, não uma ameaça imediata.',
      'Bb5 attacks the defender of e5: the pressure is long-term, not an immediate threat.',
    ),
    t(
      'Contra 3...a6 recue para a4 mantendo a cravada; o bispo depois vive em b3 ou c2.',
      'Against 3...a6, retreat to a4 to keep the pin; later the bishop lives on b3 or c2.',
    ),
    t(
      'Plano clássico: c3, d4 e h3, com o cavalo de b1 viajando por d2–f1–g3.',
      'The classical plan: c3, d4 and h3, with the b1-knight traveling via d2–f1–g3.',
    ),
    t('Re1 defende e4 e transforma Bxc6 + Nxe5 numa ameaça real.', 'Re1 defends e4 and turns Bxc6 + Nxe5 into a real threat.'),
    t(
      'Contra o Marshall (7...O-O) use 8.a4 ou 8.h3 para evitar o gambito.',
      'Against the Marshall (7...O-O), use 8.a4 or 8.h3 to sidestep the gambit.',
    ),
  ],
  traps: [
    {
      name: t('Armadilha de Tarrasch (Steinitz)', 'Tarrasch Trap (Steinitz)'),
      description: t(
        'Na Defesa Steinitz, se as pretas rocam cedo com 7...O-O?, a sequência 8.Bxc6 Bxc6 9.dxe5 dxe5 10.Qxd8 Raxd8 11.Nxe5 ganha material.',
        'In the Steinitz Defense, if Black castles early with 7...O-O?, the sequence 8.Bxc6 Bxc6 9.dxe5 dxe5 10.Qxd8 Raxd8 11.Nxe5 wins material.',
      ),
      moves: [
        'e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'd6', 'd4', 'Bd7', 'Nc3', 'Nf6', 'O-O', 'Be7', 'Re1', 'O-O',
        'Bxc6', 'Bxc6', 'dxe5', 'dxe5', 'Qxd8', 'Raxd8', 'Nxe5', 'Bxe4', 'Nxe4', 'Nxe4', 'Nd3', 'f5', 'f3', 'Bc5+',
        'Nxc5', 'Nxc5', 'Bg5',
      ],
    },
    {
      name: t('Arca de Noé (cuidado!)', "Noah's Ark Trap (watch out!)"),
      description: t(
        'Se as brancas capturam em d4 com a dama sem cuidado, ...c5 e ...c4 prendem o bispo de b3 na "arca" de peões a6–b5–c4.',
        'If White carelessly recaptures on d4 with the queen, ...c5 and ...c4 trap the b3-bishop in the a6–b5–c4 pawn "ark".',
      ),
      moves: [
        'e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'd6', 'd4', 'b5', 'Bb3', 'Nxd4', 'Nxd4', 'exd4',
        'Qxd4', 'c5', 'Qd5', 'Be6', 'Qc6+', 'Bd7', 'Qd5', 'c4',
      ],
    },
  ],
  tree: line(
    [
      ['e4', 'Ocupa o centro e libera o bispo de f1.', 'Takes the center and frees the f1-bishop.'],
      'e5',
      ['Nf3', 'Ataca e5.', 'Attacks e5.'],
      'Nc6',
      [
        'Bb5',
        'A Espanhola: ataca o defensor de e5. A ameaça ainda não é real (Bxc6 e Nxe5? permitem ...Qd4), mas a pressão dura toda a partida.',
        'The Ruy Lopez: attacks the defender of e5. The threat is not real yet (Bxc6 and Nxe5? allow ...Qd4), but the pressure lasts all game.',
      ],
    ],
    [
      v(
        t('Defesa Morphy', 'Morphy Defense'),
        70,
        [
          ['a6', 'Defesa Morphy: pergunta ao bispo imediatamente.', 'The Morphy Defense: puts the question to the bishop at once.'],
          ['Ba4', 'Mantém a cravada indireta sobre c6.', 'Keeps the indirect pin on c6.'],
          'Nf6',
          [
            'O-O',
            'O peão de e4 não precisa de defesa: se ...Nxe4, d4 ou Re1 recuperam com vantagem de desenvolvimento.',
            'The e4-pawn needs no defense: if ...Nxe4, d4 or Re1 wins it back with a lead in development.',
          ],
        ],
        [
          v(
            t('Espanhola Fechada (5...Be7)', 'Closed Ruy Lopez (5...Be7)'),
            70,
            [
              ['Be7', 'O sistema mais clássico: as pretas preparam o roque.', 'The most classical system: Black prepares to castle.'],
              [
                'Re1',
                'Defende e4 e agora Bxc6 seguido de Nxe5 é uma ameaça real.',
                'Defends e4, and now Bxc6 followed by Nxe5 is a real threat.',
              ],
              ['b5', 'Afasta o bispo e elimina a ameaça.', 'Drives the bishop back and removes the threat.'],
              ['Bb3', 'O bispo continua mirando f7 pela diagonal a2–g8.', 'The bishop keeps aiming at f7 along the a2–g8 diagonal.'],
            ],
            [
              v(t('Fechada clássica (7...d6)', 'Classical Closed (7...d6)'), 60, [
                ['d6', 'Defende e5 solidamente.', 'Defends e5 solidly.'],
                [
                  'c3',
                  'Prepara d4 e cria a casa c2 para o bispo. Plano: h3, d4 e Nbd2–f1–g3.',
                  'Prepares d4 and makes room on c2 for the bishop. Plan: h3, d4 and Nbd2–f1–g3.',
                ],
              ]),
              v(t('Rumo ao Marshall (7...O-O)', 'Heading for the Marshall (7...O-O)'), 40, [
                [
                  'O-O',
                  'Prepara o Ataque Marshall (8.c3 d5!?), um gambito perigoso.',
                  'Prepares the Marshall Attack (8.c3 d5!?), a dangerous gambit.',
                ],
                [
                  'a4',
                  'Anti-Marshall: pressiona b5 e evita a teoria afiada do gambito.',
                  'The Anti-Marshall: pressures b5 and avoids the sharp theory of the gambit.',
                ],
              ]),
            ],
          ),
          v(t('Espanhola Aberta (5...Nxe4)', 'Open Ruy Lopez (5...Nxe4)'), 30, [
            ['Nxe4', 'Espanhola Aberta: as pretas aceitam o peão por ora.', 'The Open Ruy Lopez: Black takes the pawn for now.'],
            ['d4', 'Abre o centro contra o rei preto ainda não rocado.', "Opens the center against Black's uncastled king."],
            'b5',
            ['Bb3', 'Recuo obrigatório.', 'A forced retreat.'],
            ['d5', 'Mantém o cavalo de e4 apoiado.', 'Keeps the e4-knight supported.'],
            [
              'dxe5',
              'Ganha espaço. Plano: c3, Nbd2 para trocar o forte cavalo de e4, e Bc2.',
              'Gains space. Plan: c3, Nbd2 to trade off the strong e4-knight, and Bc2.',
            ],
          ]),
        ],
      ),
      v(t('Defesa Berlim', 'Berlin Defense'), 15, [
        [
          'Nf6',
          'Defesa Berlinense: muito sólida, famosa pelo "Muro de Berlim".',
          'The Berlin Defense: very solid, famous for the "Berlin Wall".',
        ],
        [
          'd3',
          'Anti-Berlim: evita o final da Berlim (4.O-O Nxe4) e leva a um jogo de manobras parecido com a Italiana.',
          'The Anti-Berlin: avoids the Berlin endgame (4.O-O Nxe4) and leads to maneuvering play similar to the Italian.',
        ],
        ['Bc5', 'O desenvolvimento mais ativo.', 'The most active development.'],
        ['c3', 'Prepara d4 e um refúgio para o bispo.', 'Prepares d4 and a retreat square for the bishop.'],
        'O-O',
        'O-O',
        'd6',
        ['Nbd2', 'Rota clássica do cavalo: d2–f1–g3.', 'The classic knight route: d2–f1–g3.'],
        'a6',
        [
          'Ba4',
          'Mantém o bispo; ele voltará a c2 ou b3. Plano: Re1, Nf1, h3 e d4.',
          'Keeps the bishop; it will drop back to c2 or b3. Plan: Re1, Nf1, h3 and d4.',
        ],
      ]),
      v(t('Gambito Schliemann', 'Schliemann Gambit'), 5, [
        [
          'f5',
          'Gambito Schliemann (Jaenisch): contragolpe agressivo no flanco do rei.',
          'The Schliemann (Jaenisch) Gambit: an aggressive counterstrike on the kingside.',
        ],
        ['Nc3', 'A resposta mais forte: desenvolve e prepara Nxe4.', 'The strongest reply: develops and prepares Nxe4.'],
        'fxe4',
        ['Nxe4', 'O cavalo central é forte.', 'The centralized knight is strong.'],
        'd5',
        ['Nxe5', 'Contragolpe tático!', 'A tactical counterblow!'],
        'dxe4',
        [
          'Nxc6',
          'Ataca a dama; ...bxc6 perderia a torre para Bxc6+.',
          'Attacks the queen; ...bxc6 would lose the rook to Bxc6+.',
        ],
        ['Qg5', 'Contra-ataca g2 e o bispo de b5.', 'Counterattacks g2 and the b5-bishop.'],
        [
          'Qe2',
          'Defende g2, crava o peão e4 e prepara f4. As brancas mantêm vantagem.',
          'Defends g2, pins the e4-pawn and prepares f4. White keeps the advantage.',
        ],
      ]),
      v(t('Defesa Steinitz', 'Steinitz Defense'), 10, [
        ['d6', 'Defesa Steinitz: sólida, mas passiva.', 'The Steinitz Defense: solid but passive.'],
        ['d4', 'Pressiona e5 e ganha espaço.', 'Pressures e5 and gains space.'],
        'Bd7',
        ['Nc3', 'Desenvolvimento.', 'Development.'],
        'Nf6',
        ['O-O', 'Rei em segurança.', 'King to safety.'],
        'Be7',
        [
          'Re1',
          'Arma a Armadilha de Tarrasch: se 7...O-O? 8.Bxc6 Bxc6 9.dxe5 dxe5 10.Qxd8 Raxd8 11.Nxe5 ganha material.',
          'Sets the Tarrasch Trap: if 7...O-O? 8.Bxc6 Bxc6 9.dxe5 dxe5 10.Qxd8 Raxd8 11.Nxe5 wins material.',
        ],
        ['exd4', 'Obrigatório: as pretas cedem o centro.', 'Forced: Black gives up the center.'],
        [
          'Nxd4',
          'As brancas têm mais espaço e jogo livre. Plano: Bf1, f4 ou Nf5.',
          'White has more space and free play. Plan: Bf1, f4 or Nf5.',
        ],
      ]),
    ],
  ),
};
