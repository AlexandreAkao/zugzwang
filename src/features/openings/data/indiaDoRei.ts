import { line, t, v } from '../model/build.ts';
import type { Opening } from '../model/types.ts';

export const indiaDoRei: Opening = {
  id: 'india-do-rei',
  name: t('Defesa Índia do Rei', "King's Indian Defense"),
  eco: 'E60–E99',
  side: 'black',
  description: t(
    'Uma defesa dinâmica contra 1.d4: as pretas permitem que as brancas montem um grande centro para depois atacá-lo com ...e5 ou ...c5. O bispo fianquetado em g7 é a peça-chave.',
    'A dynamic defense against 1.d4: Black lets White build a big center and then attacks it with ...e5 or ...c5. The fianchettoed bishop on g7 is the key piece.',
  ),
  ideas: [
    t(
      'Fianqueto (...g6, ...Bg7) e roque rápido antes de lutar pelo centro.',
      'Fianchetto (...g6, ...Bg7) and castle quickly before fighting for the center.',
    ),
    t('A ruptura ...e5 (ou ...c5) desafia o centro branco.', "The ...e5 (or ...c5) break challenges White's center."),
    t(
      'Com o centro fechado (d5), ataque no roque com ...Nd7/...Ne8, ...f5–f4 e ...g5.',
      'Once the center is closed (d5), attack on the kingside with ...Nd7/...Ne8, ...f5–f4 and ...g5.',
    ),
    t(
      'O bispo de g7 é precioso: evite trocá-lo sem motivo.',
      'The g7-bishop is precious: never trade it without a good reason.',
    ),
  ],
  traps: [
    {
      name: t('Corrida de ataques (Mar del Plata)', 'The Attacking Race (Mar del Plata)'),
      description: t(
        'Com o centro fechado, as brancas atacam na ala da dama (c5) e as pretas no roque (...f5–f4–g5). Não perca tempo com lances defensivos: velocidade decide.',
        'With the center closed, White attacks on the queenside (c5) and Black on the kingside (...f5–f4–g5). Do not waste time on defensive moves: speed decides.',
      ),
    },
    {
      name: t('Cuidado com e5 no Quatro Peões', 'Beware of e5 in the Four Pawns Attack'),
      description: t(
        'No Quatro Peões, se as pretas não atacarem o centro rápido com ...c5 e ...e6, o avanço e5 pode expulsar o cavalo de f6 e sufocar a posição.',
        "In the Four Pawns Attack, if Black does not hit the center quickly with ...c5 and ...e6, the e5 push can kick the f6-knight and smother Black's position.",
      ),
    },
  ],
  tree: line(
    [
      ['d4', '1.d4.', '1.d4.'],
      ['Nf6', 'Controla e4 sem se comprometer com ...d5.', 'Controls e4 without committing to ...d5.'],
    ],
    [
      v(
        t('Com 2.c4', 'With 2.c4'),
        80,
        [
          'c4',
          ['g6', 'Prepara o fianqueto.', 'Prepares the fianchetto.'],
        ],
        [
          v(
            t('Com 3.Nc3 e 4.e4', 'With 3.Nc3 and 4.e4'),
            75,
            [
              'Nc3',
              'Bg7',
              ['e4', 'O grande centro clássico.', 'The big classical center.'],
              ['d6', 'Controla e5 e prepara ...e5 ou ...c5.', 'Controls e5 and prepares ...e5 or ...c5.'],
            ],
            [
              v(t('Clássica (5.Nf3)', 'Classical (5.Nf3)'), 45, [
                'Nf3',
                'O-O',
                'Be2',
                ['e5', 'A ruptura típica: desafia d4.', 'The typical break: challenges d4.'],
                'O-O',
                ['Nc6', 'Pressiona d4 e força uma decisão.', 'Pressures d4 and forces a decision.'],
                'd5',
                [
                  'Ne7',
                  'Mar del Plata: as pretas atacam no roque com ...Nd7/...Ne8, ...f5–f4 e ...g5; as brancas atacam na ala da dama com c5.',
                  'The Mar del Plata: Black attacks on the kingside with ...Nd7/...Ne8, ...f5–f4 and ...g5; White attacks on the queenside with c5.',
                ],
              ]),
              v(t('Sämisch (5.f3)', 'Sämisch (5.f3)'), 25, [
                [
                  'f3',
                  'Sämisch: reforça e4 e prepara Be3, Qd2 e às vezes g4–h4.',
                  'The Sämisch: reinforces e4 and prepares Be3, Qd2 and sometimes g4–h4.',
                ],
                'O-O',
                'Be3',
                ['e5', 'Desafia o centro de imediato.', 'Challenges the center at once.'],
                'd5',
                ['Nh5', 'Prepara ...f5.', 'Prepares ...f5.'],
                'Qd2',
                [
                  'f5',
                  'Contra-ataque no centro e no roque. Com roques opostos, quem atacar mais rápido vence.',
                  'A counterattack in the center and on the kingside. With opposite-side castling, whoever attacks faster wins.',
                ],
              ]),
              v(t('Quatro Peões (5.f4)', 'Four Pawns Attack (5.f4)'), 15, [
                [
                  'f4',
                  'Quatro Peões: centro máximo — mas que pode virar alvo.',
                  'The Four Pawns Attack: the biggest possible center — but it can become a target.',
                ],
                'O-O',
                'Nf3',
                ['c5', 'Ataque imediato ao centro.', 'An immediate strike at the center.'],
                'd5',
                [
                  'e6',
                  'Abre a coluna e e a diagonal do bispo de g7.',
                  "Opens the e-file and the g7-bishop's diagonal.",
                ],
                'Be2',
                [
                  'exd5',
                  'Estrutura Benoni: ...Re8, ...b5 e pressão na coluna e.',
                  'A Benoni structure: ...Re8, ...b5 and pressure on the e-file.',
                ],
              ]),
              v(t('Averbakh (5.Be2 e 6.Bg5)', 'Averbakh (5.Be2 and 6.Bg5)'), 15, [
                'Be2',
                'O-O',
                [
                  'Bg5',
                  'Variante Averbakh: a cravada dificulta ...e5.',
                  'The Averbakh Variation: the pin makes ...e5 harder to achieve.',
                ],
                ['c5', 'Ataca d4 no lugar de ...e5.', 'Hits d4 instead of playing ...e5.'],
                'd5',
                ['h6', 'Pergunta ao bispo.', 'Puts the question to the bishop.'],
                'Be3',
                ['e6', 'Abre o centro, como numa Benoni.', 'Opens the center, as in a Benoni.'],
              ]),
            ],
          ),
          v(t('Fianqueto (3.g3)', 'Fianchetto (3.g3)'), 25, [
            ['g3', 'Variante do Fianqueto: posicional.', 'The Fianchetto Variation: a positional approach.'],
            'Bg7',
            'Bg2',
            'O-O',
            'Nf3',
            'd6',
            'O-O',
            'Nbd7',
            'Nc3',
            'e5',
            'e4',
            [
              'c6',
              'Prepara ...Qb6 ou ...a5, e ...exd4 quando for conveniente.',
              'Prepares ...Qb6 or ...a5, and ...exd4 when the timing is right.',
            ],
          ]),
        ],
      ),
      v(t('Sistema Londres (2.Bf4)', 'London System (2.Bf4)'), 20, [
        ['Bf4', 'O Londres contra a Índia do Rei.', "The London against the King's Indian."],
        'g6',
        'e3',
        'Bg7',
        'Nf3',
        'O-O',
        'Be2',
        'd6',
        'h3',
        ['c5', 'Ataca d4.', 'Attacks d4.'],
        'c3',
        ['Nc6', 'Plano: ...Qb6 contra b2, ...Nd7 e ...e5.', 'Plan: ...Qb6 hitting b2, then ...Nd7 and ...e5.'],
      ]),
    ],
  ),
};
