import { line, v } from '../model/build.ts';
import type { Opening } from '../model/types.ts';

export const indiaDoRei: Opening = {
  id: 'india-do-rei',
  name: 'Defesa Índia do Rei',
  englishName: "King's Indian Defence",
  eco: 'E60–E99',
  side: 'black',
  description:
    'Uma defesa dinâmica contra 1.d4: as pretas permitem que as brancas montem um grande centro para depois atacá-lo com ...e5 ou ...c5. O bispo fianquetado em g7 é a peça-chave.',
  ideas: [
    'Fianqueto (...g6, ...Bg7) e roque rápido antes de lutar pelo centro.',
    'A ruptura ...e5 (ou ...c5) desafia o centro branco.',
    'Com o centro fechado (d5), ataque no roque com ...Nd7/...Ne8, ...f5–f4 e ...g5.',
    'O bispo de g7 é precioso: evite trocá-lo sem motivo.',
  ],
  traps: [
    {
      name: 'Corrida de ataques (Mar del Plata)',
      description:
        'Com o centro fechado, as brancas atacam na ala da dama (c5) e as pretas no roque (...f5–f4–g5). Não perca tempo com lances defensivos: velocidade decide.',
    },
    {
      name: 'Cuidado com e5 no Quatro Peões',
      description:
        'No Quatro Peões, se as pretas não atacarem o centro rápido com ...c5 e ...e6, o avanço e5 pode expulsar o cavalo de f6 e sufocar a posição.',
    },
  ],
  tree: line(
    [
      ['d4', '1.d4.'],
      ['Nf6', 'Controla e4 sem se comprometer com ...d5.'],
    ],
    [
      v(
        'Com 2.c4',
        80,
        [
          'c4',
          ['g6', 'Prepara o fianqueto.'],
        ],
        [
          v(
            'Com 3.Nc3 e 4.e4',
            75,
            [
              'Nc3',
              'Bg7',
              ['e4', 'O grande centro clássico.'],
              ['d6', 'Controla e5 e prepara ...e5 ou ...c5.'],
            ],
            [
              v('Clássica (5.Nf3)', 45, [
                'Nf3',
                'O-O',
                'Be2',
                ['e5', 'A ruptura típica: desafia d4.'],
                'O-O',
                ['Nc6', 'Pressiona d4 e força uma decisão.'],
                'd5',
                ['Ne7', 'Mar del Plata: as pretas atacam no roque com ...Nd7/...Ne8, ...f5–f4 e ...g5; as brancas atacam na ala da dama com c5.'],
              ]),
              v('Sämisch (5.f3)', 25, [
                ['f3', 'Sämisch: reforça e4 e prepara Be3, Qd2 e às vezes g4–h4.'],
                'O-O',
                'Be3',
                ['e5', 'Desafia o centro de imediato.'],
                'd5',
                ['Nh5', 'Prepara ...f5.'],
                'Qd2',
                ['f5', 'Contra-ataque no centro e no roque. Com roques opostos, quem atacar mais rápido vence.'],
              ]),
              v('Quatro Peões (5.f4)', 15, [
                ['f4', 'Quatro Peões: centro máximo — mas que pode virar alvo.'],
                'O-O',
                'Nf3',
                ['c5', 'Ataque imediato ao centro.'],
                'd5',
                ['e6', 'Abre a coluna e e a diagonal do bispo de g7.'],
                'Be2',
                ['exd5', 'Estrutura Benoni: ...Re8, ...b5 e pressão na coluna e.'],
              ]),
              v('Averbakh (5.Be2 e 6.Bg5)', 15, [
                'Be2',
                'O-O',
                ['Bg5', 'Variante Averbakh: a cravada dificulta ...e5.'],
                ['c5', 'Ataca d4 no lugar de ...e5.'],
                'd5',
                ['h6', 'Pergunta ao bispo.'],
                'Be3',
                ['e6', 'Abre o centro, como numa Benoni.'],
              ]),
            ],
          ),
          v('Fianqueto (3.g3)', 25, [
            ['g3', 'Variante do Fianqueto: posicional.'],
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
            ['c6', 'Prepara ...Qb6 ou ...a5, e ...exd4 quando for conveniente.'],
          ]),
        ],
      ),
      v('Sistema Londres (2.Bf4)', 20, [
        ['Bf4', 'O Londres contra a Índia do Rei.'],
        'g6',
        'e3',
        'Bg7',
        'Nf3',
        'O-O',
        'Be2',
        'd6',
        'h3',
        ['c5', 'Ataca d4.'],
        'c3',
        ['Nc6', 'Plano: ...Qb6 contra b2, ...Nd7 e ...e5.'],
      ]),
    ],
  ),
};
