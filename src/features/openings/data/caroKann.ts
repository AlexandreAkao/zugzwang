import { line, t, v } from '../model/build.ts';
import type { Opening } from '../model/types.ts';

export const caroKann: Opening = {
  id: 'caro-kann',
  name: t('Defesa Caro-Kann', 'Caro-Kann Defense'),
  eco: 'B10–B19',
  side: 'black',
  description: t(
    'Uma defesa sólida e confiável contra 1.e4. As pretas preparam ...d5 com o peão c, mantendo livre o bispo de c8 — a grande diferença em relação à Francesa. Estrutura saudável e finais favoráveis.',
    'A solid, reliable defense against 1.e4. Black prepares ...d5 with the c-pawn, keeping the c8-bishop free — the key difference from the French. A healthy pawn structure and favorable endgames.',
  ),
  ideas: [
    t('...c6 e ...d5 desafiam e4 sem trancar o bispo de c8.', '...c6 and ...d5 challenge e4 without locking in the c8-bishop.'),
    t('Desenvolva o bispo (…Bf5 ou …Bg4) ANTES de jogar ...e6.', 'Develop the bishop (…Bf5 or …Bg4) BEFORE playing ...e6.'),
    t('No Avanço, ataque a base da cadeia com ...c5.', 'In the Advance, strike at the base of the pawn chain with ...c5.'),
    t('Na Clássica, ...h6 e ...Bh7 deixam o bispo seguro contra h4–h5.', 'In the Classical, ...h6 and ...Bh7 keep the bishop safe from h4–h5.'),
    t('Na Troca, o ataque de minoria (...b5–b4) é um plano típico.', 'In the Exchange, the minority attack (...b5–b4) is a typical plan.'),
  ],
  traps: [
    {
      name: t('Mate de Nd6 (cuidado!)', 'The Nd6 mate (watch out!)'),
      description: t(
        'Com a dama branca em e2, nunca jogue ...Ngf6?? enquanto o cavalo branco está em e4: Nd6# é mate abafado, pois o peão de e7 está cravado.',
        'With the white queen on e2, never play ...Ngf6?? while the white knight sits on e4: Nd6# is a smothered mate, because the e7-pawn is pinned.',
      ),
      moves: ['e4', 'c6', 'd4', 'd5', 'Nc3', 'dxe4', 'Nxe4', 'Nd7', 'Qe2', 'Ngf6', 'Nd6#'],
    },
    {
      name: t('Bispo preso no Avanço', 'Trapped bishop in the Advance'),
      description: t(
        'No Avanço com g4 e h4, o bispo de f5/g6 pode ficar sem casas. Responda com ...h5 ou ...h6 e prepare a casa h7 a tempo.',
        'In the Advance with g4 and h4, the bishop on f5/g6 can run out of squares. Answer with ...h5 or ...h6 and prepare the h7 retreat in time.',
      ),
    },
  ],
  tree: line(
    [
      ['e4', '1.e4.', '1.e4.'],
      ['c6', 'Caro-Kann: prepara ...d5 com apoio do peão c.', 'The Caro-Kann: prepares ...d5 with support from the c-pawn.'],
    ],
    [
      v(
        t('Com 2.d4', 'With 2.d4'),
        80,
        [
          'd4',
          ['d5', 'Desafia e4 imediatamente.', 'Challenges e4 at once.'],
        ],
        [
          v(t('Clássica (3.Nc3)', 'Classical (3.Nc3)'), 35, [
            ['Nc3', 'Defende e4 (3.Nd2 costuma transpor).', 'Defends e4 (3.Nd2 usually transposes).'],
            ['dxe4', 'Troca no centro.', 'Exchanges in the center.'],
            'Nxe4',
            ['Bf5', 'A Clássica: o bispo sai antes de ...e6.', 'The Classical: the bishop comes out before ...e6.'],
            ['Ng3', 'Ataca o bispo.', 'Hits the bishop.'],
            ['Bg6', 'Recua mantendo a diagonal.', 'Retreats while keeping the diagonal.'],
            ['h4', 'Ameaça h5, prendendo o bispo.', 'Threatens h5, trapping the bishop.'],
            ['h6', 'Prepara um refúgio em h7.', 'Prepares a retreat on h7.'],
            'Nf3',
            ['Nd7', 'Controla e5, impedindo Ne5.', 'Controls e5, stopping Ne5.'],
            'h5',
            [
              'Bh7',
              'O bispo está seguro. Depois de Bd3 Bxd3 Qxd3: ...e6, ...Ngf6, ...Qc7 e roque grande.',
              'The bishop is safe. After Bd3 Bxd3 Qxd3: ...e6, ...Ngf6, ...Qc7 and long castling.',
            ],
          ]),
          v(
            t('Avanço (3.e5)', 'Advance (3.e5)'),
            30,
            [
              ['e5', 'Ganha espaço e tira a casa f6 do cavalo.', 'Gains space and takes the f6-square away from the knight.'],
              [
                'Bf5',
                'O bispo sai antes de ...e6 — por isso o Avanço é menos incômodo que na Francesa.',
                'The bishop gets out before ...e6 — which is why the Advance is less annoying here than in the French.',
              ],
            ],
            [
              v(t('Sistema Short (4.Nf3)', 'Short System (4.Nf3)'), 60, [
                ['Nf3', 'Desenvolvimento tranquilo.', 'Quiet development.'],
                'e6',
                'Be2',
                ['c5', 'Ataca a base da cadeia de peões: a ruptura típica.', 'Hits the base of the pawn chain: the typical break.'],
                'Be3',
                ['Nd7', 'Reforça c5 e pressiona e5.', 'Supports c5 and pressures e5.'],
                'O-O',
                [
                  'Ne7',
                  'O cavalo vai a c6 ou f5. Plano: ...Nc6, ...cxd4 e pressão em d4.',
                  'The knight heads for c6 or f5. Plan: ...Nc6, ...cxd4 and pressure on d4.',
                ],
              ]),
              v(t('Ataque com 4.Nc3 e 5.g4', 'Attack with 4.Nc3 and 5.g4'), 40, [
                ['Nc3', 'Prepara g4, caçando o bispo.', 'Prepares g4, hunting the bishop.'],
                'e6',
                ['g4', 'Ganha espaço com tempo sobre o bispo.', 'Gains space with tempo on the bishop.'],
                'Bg6',
                'Nge2',
                ['c5', 'Contragolpe central: a melhor resposta a um ataque na ala.', 'A central counterstrike: the best answer to a flank attack.'],
                'h4',
                ['h5', 'Freia o avanço do peão h.', 'Halts the h-pawn.'],
                'Nf4',
                [
                  'Bh7',
                  'O bispo fica seguro. Jogo afiado: após 9.Nxh5 cxd4 as pretas contra-atacam no centro.',
                  'The bishop is safe. Sharp play: after 9.Nxh5 cxd4 Black counterattacks in the center.',
                ],
              ]),
            ],
          ),
          v(
            t('Troca e Panov (3.exd5)', 'Exchange and Panov (3.exd5)'),
            25,
            [
              ['exd5', 'Abre o jogo.', 'Opens the game.'],
              ['cxd5', 'Estrutura simétrica.', 'A symmetrical structure.'],
            ],
            [
              v(t('Troca (4.Bd3)', 'Exchange (4.Bd3)'), 55, [
                ['Bd3', 'Variante da Troca: as brancas miram o roque.', 'The Exchange Variation: White eyes the kingside.'],
                'Nc6',
                'c3',
                'Nf6',
                'Bf4',
                ['Bg4', 'Desenvolve o bispo ativamente antes de ...e6.', 'Develops the bishop actively before ...e6.'],
                ['Qb3', 'Ataca b7.', 'Attacks b7.'],
                ['Qd7', 'Defende b7 com simplicidade.', 'Defends b7 simply.'],
                'Nd2',
                [
                  'e6',
                  'Agora sim. Plano: ...Bd6, ...O-O e o ataque de minoria ...b5–b4.',
                  'Now it is time. Plan: ...Bd6, ...O-O and the minority attack ...b5–b4.',
                ],
              ]),
              v(t('Ataque Panov (4.c4)', 'Panov Attack (4.c4)'), 45, [
                ['c4', 'Ataque Panov: jogo aberto, geralmente com peão isolado.', 'The Panov Attack: open play, usually with an isolated pawn.'],
                'Nf6',
                'Nc3',
                ['e6', 'Sólido.', 'Solid.'],
                'Nf3',
                ['Bb4', 'Pressiona c3 e o centro.', 'Pressures c3 and the center.'],
                'cxd5',
                'Nxd5',
                'Bd2',
                ['Nc6', 'Plano: bloquear o peão isolado em d5 e trocar peças.', 'Plan: blockade the isolated pawn on d5 and trade pieces.'],
              ]),
            ],
          ),
        ],
      ),
      v(t('Dois Cavalos (2.Nc3)', 'Two Knights (2.Nc3)'), 12, [
        ['Nc3', 'Sistema dos Dois Cavalos.', 'The Two Knights System.'],
        'd5',
        'Nf3',
        ['Bg4', 'Crava o cavalo.', 'Pins the knight.'],
        'h3',
        ['Bxf3', 'Troca o bispo para não perder tempo.', 'Gives up the bishop so as not to lose time.'],
        'Qxf3',
        ['e6', 'Estrutura sólida nas casas claras.', 'A solid light-squared structure.'],
        'd3',
        ['Nf6', 'Plano: ...Nbd7, ...Bb4 ou ...Be7 e roque.', 'Plan: ...Nbd7, ...Bb4 or ...Be7, then castle.'],
      ]),
      v(t('Ataque Índio do Rei (2.d3)', "King's Indian Attack (2.d3)"), 8, [
        ['d3', 'Setup do Índio do Rei com as brancas.', "A King's Indian setup with White."],
        ['d5', 'Ocupa o centro.', 'Occupies the center.'],
        'Nd2',
        ['e5', 'Grande centro.', 'A big center.'],
        'Ngf3',
        'Bd6',
        'g3',
        'Nf6',
        'Bg2',
        'O-O',
        'O-O',
        ['Re8', 'Protege e5; ...Nbd7–f8–g6 é uma manobra típica.', 'Protects e5; ...Nbd7–f8–g6 is a typical maneuver.'],
      ]),
    ],
  ),
};
