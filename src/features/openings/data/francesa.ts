import { line, v } from '../model/build.ts';
import type { Opening } from '../model/types.ts';

export const francesa: Opening = {
  id: 'francesa',
  name: 'Defesa Francesa',
  englishName: 'French Defence',
  eco: 'C00–C19',
  side: 'black',
  description:
    'Uma defesa sólida e estratégica: as pretas cedem espaço em troca de uma estrutura firme e de ataques precisos à cadeia de peões das brancas. O grande tema é o bispo de c8, que fica preso atrás de e6.',
  ideas: [
    'Ataque sempre a base da cadeia (d4) com ...c5, e depois a ponta (e5) com ...f6.',
    'Pressione d4 com ...Nc6, ...Qb6 e ...Nf5/...Nh6.',
    'O bispo de c8 é o problema da Francesa: troque-o ou ative-o com ...b6/...Ba6 ou ...Bd7.',
    'Na Troca, a estrutura simétrica dá às pretas um jogo fácil e ativo.',
  ],
  traps: [
    {
      name: 'Armadilha Milner-Barry (cuidado!)',
      description:
        'No Avanço com 6.Bd3, capturar 7...Nxd4?? 8.Nxd4 Qxd4?? perde a dama para 9.Bb5+ (ataque descoberto). Jogue 7...Bd7 primeiro.',
      moves: ['e4', 'e6', 'd4', 'd5', 'e5', 'c5', 'c3', 'Nc6', 'Nf3', 'Qb6', 'Bd3', 'cxd4', 'cxd4', 'Nxd4', 'Nxd4', 'Qxd4', 'Bb5+'],
    },
    {
      name: 'Golpe Bxh7+ (Grego)',
      description:
        'Com cavalo de f6 expulso por e5 e o rei preto rocado, Bxh7+ seguido de Ng5+ e Qh5 é um ataque clássico. Mantenha um defensor em f6/h7 ou prepare ...f5.',
    },
  ],
  tree: line(
    [
      ['e4', '1.e4.'],
      ['e6', 'A Francesa: prepara ...d5 com apoio do peão e.'],
    ],
    [
      v(
        'Com 2.d4',
        90,
        [
          'd4',
          ['d5', 'Desafia e4.'],
        ],
        [
          v(
            'Com 3.Nc3',
            40,
            [
              ['Nc3', 'Defende e4.'],
              ['Nf6', 'A Clássica: ataca e4 de novo.'],
            ],
            [
              v('Clássica (4.Bg5)', 50, [
                ['Bg5', 'Crava o cavalo.'],
                ['Be7', 'Desfaz a cravada.'],
                'e5',
                ['Nfd7', 'O cavalo recua; agora ...c5 e ...f6 atacam a cadeia.'],
                'Bxe7',
                'Qxe7',
                'f4',
                'O-O',
                'Nf3',
                ['c5', 'A ruptura típica contra d4. Depois: ...Nc6 e ...f6.'],
              ]),
              v('Steinitz (4.e5)', 50, [
                ['e5', 'Avança imediatamente.'],
                'Nfd7',
                ['f4', 'Reforça e5.'],
                ['c5', 'Ataca a base d4.'],
                'Nf3',
                'Nc6',
                'Be3',
                'cxd4',
                'Nxd4',
                ['Bc5', 'Pressiona o cavalo de d4. Plano: ...O-O, ...Qb6 e ...f6.'],
              ]),
            ],
          ),
          v('Tarrasch (3.Nd2)', 25, [
            ['Nd2', 'Evita a cravada ...Bb4.'],
            'Nf6',
            'e5',
            'Nfd7',
            'Bd3',
            ['c5', 'Ataque à base da cadeia.'],
            'c3',
            'Nc6',
            'Ne2',
            'cxd4',
            'cxd4',
            ['f6', 'Agora a ponta (e5): as pretas abrem a coluna f para as torres.'],
          ]),
          v(
            'Avanço (3.e5)',
            25,
            [
              ['e5', 'Ganha espaço; a cadeia d4–e5 aponta para o roque preto.'],
              ['c5', 'Sempre ataque a base da cadeia (d4)!'],
              'c3',
              ['Nc6', 'Mais pressão em d4.'],
              'Nf3',
              ['Qb6', 'Terceira peça contra d4, e ataca b2.'],
            ],
            [
              v('Com 6.Be2', 50, [
                'Be2',
                'cxd4',
                'cxd4',
                ['Nh6', 'O cavalo vai a f5 atacar d4.'],
                'Nc3',
                ['Nf5', 'Quatro ataques contra d4: as brancas precisam defendê-lo com cuidado.'],
              ]),
              v('Gambito Milner-Barry (6.Bd3)', 50, [
                ['Bd3', 'Prepara o Gambito Milner-Barry.'],
                'cxd4',
                'cxd4',
                ['Bd7', 'Atenção: 7...Nxd4?? 8.Nxd4 Qxd4?? 9.Bb5+ perde a dama. Primeiro ...Bd7; depois ...Nxd4 é seguro.'],
              ]),
            ],
          ),
          v('Troca (3.exd5)', 10, [
            ['exd5', 'Variante da Troca: simétrica e tranquila.'],
            ['exd5', 'O bispo de c8 fica livre: o grande problema da Francesa desaparece.'],
            'Bd3',
            'Nc6',
            'c3',
            'Bd6',
            'Nf3',
            ['Nge7', 'O cavalo em e7 não bloqueia o peão f.'],
            'O-O',
            ['Bg4', 'Crava o cavalo.'],
            'Re1',
            ['Qd7', 'Prepara o roque grande, com jogo ativo.'],
          ]),
        ],
      ),
      v('Ataque Índio do Rei (2.d3)', 10, [
        ['d3', 'Setup do Índio do Rei com as brancas.'],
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
        ['b5', 'Expansão na ala da dama (...b4, ...a5–a4), enquanto as brancas atacam no roque com e5, h4 e Nf1.'],
      ]),
    ],
  ),
};
