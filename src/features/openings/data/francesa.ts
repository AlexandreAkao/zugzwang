import { line, t, v } from '../model/build.ts';
import type { Opening } from '../model/types.ts';

export const francesa: Opening = {
  id: 'francesa',
  name: t('Defesa Francesa', 'French Defense'),
  eco: 'C00–C19',
  side: 'black',
  description: t(
    'Uma defesa sólida e estratégica: as pretas cedem espaço em troca de uma estrutura firme e de ataques precisos à cadeia de peões das brancas. O grande tema é o bispo de c8, que fica preso atrás de e6.',
    "A solid, strategic defense: Black concedes space in exchange for a sturdy structure and precise strikes at White's pawn chain. The big theme is the c8-bishop, which is shut in behind e6.",
  ),
  ideas: [
    t(
      'Ataque sempre a base da cadeia (d4) com ...c5, e depois a ponta (e5) com ...f6.',
      'Always hit the base of the chain (d4) with ...c5, and then its head (e5) with ...f6.',
    ),
    t('Pressione d4 com ...Nc6, ...Qb6 e ...Nf5/...Nh6.', 'Pile up on d4 with ...Nc6, ...Qb6 and ...Nf5/...Nh6.'),
    t(
      'O bispo de c8 é o problema da Francesa: troque-o ou ative-o com ...b6/...Ba6 ou ...Bd7.',
      "The c8-bishop is the French's problem piece: trade it off or activate it with ...b6/...Ba6 or ...Bd7.",
    ),
    t(
      'Na Troca, a estrutura simétrica dá às pretas um jogo fácil e ativo.',
      'In the Exchange, the symmetrical structure gives Black easy, active play.',
    ),
  ],
  traps: [
    {
      name: t('Armadilha Milner-Barry (cuidado!)', 'Milner-Barry Trap (watch out!)'),
      description: t(
        'No Avanço com 6.Bd3, capturar 7...Nxd4?? 8.Nxd4 Qxd4?? perde a dama para 9.Bb5+ (ataque descoberto). Jogue 7...Bd7 primeiro.',
        'In the Advance with 6.Bd3, grabbing with 7...Nxd4?? 8.Nxd4 Qxd4?? loses the queen to 9.Bb5+ (a discovered attack). Play 7...Bd7 first.',
      ),
      moves: ['e4', 'e6', 'd4', 'd5', 'e5', 'c5', 'c3', 'Nc6', 'Nf3', 'Qb6', 'Bd3', 'cxd4', 'cxd4', 'Nxd4', 'Nxd4', 'Qxd4', 'Bb5+'],
    },
    {
      name: t('Golpe Bxh7+ (Grego)', 'The Bxh7+ Sacrifice (Greek Gift)'),
      description: t(
        'Com cavalo de f6 expulso por e5 e o rei preto rocado, Bxh7+ seguido de Ng5+ e Qh5 é um ataque clássico. Mantenha um defensor em f6/h7 ou prepare ...f5.',
        "With the f6-knight driven off by e5 and Black's king castled short, Bxh7+ followed by Ng5+ and Qh5 is a classic attack. Keep a defender covering f6/h7 or prepare ...f5.",
      ),
    },
  ],
  tree: line(
    [
      ['e4', '1.e4.', '1.e4.'],
      ['e6', 'A Francesa: prepara ...d5 com apoio do peão e.', 'The French: prepares ...d5 with support from the e-pawn.'],
    ],
    [
      v(
        t('Com 2.d4', 'With 2.d4'),
        90,
        [
          'd4',
          ['d5', 'Desafia e4.', 'Challenges e4.'],
        ],
        [
          v(
            t('Com 3.Nc3', 'With 3.Nc3'),
            40,
            [
              ['Nc3', 'Defende e4.', 'Defends e4.'],
              ['Nf6', 'A Clássica: ataca e4 de novo.', 'The Classical: attacks e4 again.'],
            ],
            [
              v(t('Clássica (4.Bg5)', 'Classical (4.Bg5)'), 50, [
                ['Bg5', 'Crava o cavalo.', 'Pins the knight.'],
                ['Be7', 'Desfaz a cravada.', 'Breaks the pin.'],
                'e5',
                [
                  'Nfd7',
                  'O cavalo recua; agora ...c5 e ...f6 atacam a cadeia.',
                  'The knight retreats; now ...c5 and ...f6 attack the chain.',
                ],
                'Bxe7',
                'Qxe7',
                'f4',
                'O-O',
                'Nf3',
                [
                  'c5',
                  'A ruptura típica contra d4. Depois: ...Nc6 e ...f6.',
                  'The typical break against d4. Next: ...Nc6 and ...f6.',
                ],
              ]),
              v(t('Steinitz (4.e5)', 'Steinitz (4.e5)'), 50, [
                ['e5', 'Avança imediatamente.', 'Advances immediately.'],
                'Nfd7',
                ['f4', 'Reforça e5.', 'Reinforces e5.'],
                ['c5', 'Ataca a base d4.', 'Hits the base of the chain on d4.'],
                'Nf3',
                'Nc6',
                'Be3',
                'cxd4',
                'Nxd4',
                [
                  'Bc5',
                  'Pressiona o cavalo de d4. Plano: ...O-O, ...Qb6 e ...f6.',
                  'Pressures the d4-knight. Plan: ...O-O, ...Qb6 and ...f6.',
                ],
              ]),
            ],
          ),
          v(t('Tarrasch (3.Nd2)', 'Tarrasch (3.Nd2)'), 25, [
            ['Nd2', 'Evita a cravada ...Bb4.', 'Avoids the ...Bb4 pin.'],
            'Nf6',
            'e5',
            'Nfd7',
            'Bd3',
            ['c5', 'Ataque à base da cadeia.', 'Strikes at the base of the chain.'],
            'c3',
            'Nc6',
            'Ne2',
            'cxd4',
            'cxd4',
            [
              'f6',
              'Agora a ponta (e5): as pretas abrem a coluna f para as torres.',
              'Now the head (e5): Black opens the f-file for the rooks.',
            ],
          ]),
          v(
            t('Avanço (3.e5)', 'Advance (3.e5)'),
            25,
            [
              [
                'e5',
                'Ganha espaço; a cadeia d4–e5 aponta para o roque preto.',
                "Gains space; the d4–e5 chain points at Black's kingside.",
              ],
              ['c5', 'Sempre ataque a base da cadeia (d4)!', 'Always attack the base of the chain (d4)!'],
              'c3',
              ['Nc6', 'Mais pressão em d4.', 'More pressure on d4.'],
              'Nf3',
              ['Qb6', 'Terceira peça contra d4, e ataca b2.', 'A third piece aimed at d4, and it hits b2.'],
            ],
            [
              v(t('Com 6.Be2', 'With 6.Be2'), 50, [
                'Be2',
                'cxd4',
                'cxd4',
                ['Nh6', 'O cavalo vai a f5 atacar d4.', 'The knight heads for f5 to attack d4.'],
                'Nc3',
                [
                  'Nf5',
                  'Quatro ataques contra d4: as brancas precisam defendê-lo com cuidado.',
                  'Four attackers on d4: White has to defend it carefully.',
                ],
              ]),
              v(t('Gambito Milner-Barry (6.Bd3)', 'Milner-Barry Gambit (6.Bd3)'), 50, [
                ['Bd3', 'Prepara o Gambito Milner-Barry.', 'Prepares the Milner-Barry Gambit.'],
                'cxd4',
                'cxd4',
                [
                  'Bd7',
                  'Atenção: 7...Nxd4?? 8.Nxd4 Qxd4?? 9.Bb5+ perde a dama. Primeiro ...Bd7; depois ...Nxd4 é seguro.',
                  'Careful: 7...Nxd4?? 8.Nxd4 Qxd4?? 9.Bb5+ loses the queen. First ...Bd7; after that, ...Nxd4 is safe.',
                ],
              ]),
            ],
          ),
          v(t('Troca (3.exd5)', 'Exchange (3.exd5)'), 10, [
            ['exd5', 'Variante da Troca: simétrica e tranquila.', 'The Exchange Variation: symmetrical and quiet.'],
            [
              'exd5',
              'O bispo de c8 fica livre: o grande problema da Francesa desaparece.',
              "The c8-bishop is freed: the French's biggest problem disappears.",
            ],
            'Bd3',
            'Nc6',
            'c3',
            'Bd6',
            'Nf3',
            ['Nge7', 'O cavalo em e7 não bloqueia o peão f.', 'On e7, the knight does not block the f-pawn.'],
            'O-O',
            ['Bg4', 'Crava o cavalo.', 'Pins the knight.'],
            'Re1',
            ['Qd7', 'Prepara o roque grande, com jogo ativo.', 'Prepares to castle long, with active play.'],
          ]),
        ],
      ),
      v(t('Ataque Índio do Rei (2.d3)', "King's Indian Attack (2.d3)"), 10, [
        ['d3', 'Setup do Índio do Rei com as brancas.', "A King's Indian setup with White."],
        'd5',
        'Nd2',
        'Nf6',
        'Ngf3',
        'c5',
        'g3',
        'Nc6',
        'Bg2',
        'Be7',
        'O-O',
        'O-O',
        'Re1',
        [
          'b5',
          'Expansão na ala da dama (...b4, ...a5–a4), enquanto as brancas atacam no roque com e5, h4 e Nf1.',
          'Queenside expansion (...b4, ...a5–a4), while White attacks on the kingside with e5, h4 and Nf1.',
        ],
      ]),
    ],
  ),
};
