import { line, v } from '../model/build.ts';
import type { Opening } from '../model/types.ts';

export const caroKann: Opening = {
  id: 'caro-kann',
  name: 'Defesa Caro-Kann',
  englishName: 'Caro-Kann Defence',
  eco: 'B10–B19',
  side: 'black',
  description:
    'Uma defesa sólida e confiável contra 1.e4. As pretas preparam ...d5 com o peão c, mantendo livre o bispo de c8 — a grande diferença em relação à Francesa. Estrutura saudável e finais favoráveis.',
  ideas: [
    '...c6 e ...d5 desafiam e4 sem trancar o bispo de c8.',
    'Desenvolva o bispo (…Bf5 ou …Bg4) ANTES de jogar ...e6.',
    'No Avanço, ataque a base da cadeia com ...c5.',
    'Na Clássica, ...h6 e ...Bh7 deixam o bispo seguro contra h4–h5.',
    'Na Troca, o ataque de minoria (...b5–b4) é um plano típico.',
  ],
  traps: [
    {
      name: 'Mate de Nd6 (cuidado!)',
      description:
        'Com a dama branca em e2, nunca jogue ...Ngf6?? enquanto o cavalo branco está em e4: Nd6# é mate abafado, pois o peão de e7 está cravado.',
      moves: ['e4', 'c6', 'd4', 'd5', 'Nc3', 'dxe4', 'Nxe4', 'Nd7', 'Qe2', 'Ngf6', 'Nd6#'],
    },
    {
      name: 'Bispo preso no Avanço',
      description:
        'No Avanço com g4 e h4, o bispo de f5/g6 pode ficar sem casas. Responda com ...h5 ou ...h6 e prepare a casa h7 a tempo.',
    },
  ],
  tree: line(
    [
      ['e4', '1.e4.'],
      ['c6', 'Caro-Kann: prepara ...d5 com apoio do peão c.'],
    ],
    [
      v(
        'Com 2.d4',
        80,
        [
          'd4',
          ['d5', 'Desafia e4 imediatamente.'],
        ],
        [
          v('Clássica (3.Nc3)', 35, [
            ['Nc3', 'Defende e4 (3.Nd2 costuma transpor).'],
            ['dxe4', 'Troca no centro.'],
            'Nxe4',
            ['Bf5', 'A Clássica: o bispo sai antes de ...e6.'],
            ['Ng3', 'Ataca o bispo.'],
            ['Bg6', 'Recua mantendo a diagonal.'],
            ['h4', 'Ameaça h5, prendendo o bispo.'],
            ['h6', 'Prepara um refúgio em h7.'],
            'Nf3',
            ['Nd7', 'Controla e5, impedindo Ne5.'],
            'h5',
            ['Bh7', 'O bispo está seguro. Depois de Bd3 Bxd3 Qxd3: ...e6, ...Ngf6, ...Qc7 e roque grande.'],
          ]),
          v(
            'Avanço (3.e5)',
            30,
            [
              ['e5', 'Ganha espaço e tira a casa f6 do cavalo.'],
              ['Bf5', 'O bispo sai antes de ...e6 — por isso o Avanço é menos incômodo que na Francesa.'],
            ],
            [
              v('Sistema Short (4.Nf3)', 60, [
                ['Nf3', 'Desenvolvimento tranquilo.'],
                'e6',
                'Be2',
                ['c5', 'Ataca a base da cadeia de peões: a ruptura típica.'],
                'Be3',
                ['Nd7', 'Reforça c5 e pressiona e5.'],
                'O-O',
                ['Ne7', 'O cavalo vai a c6 ou f5. Plano: ...Nc6, ...cxd4 e pressão em d4.'],
              ]),
              v('Ataque com 4.Nc3 e 5.g4', 40, [
                ['Nc3', 'Prepara g4, caçando o bispo.'],
                'e6',
                ['g4', 'Ganha espaço com tempo sobre o bispo.'],
                'Bg6',
                'Nge2',
                ['c5', 'Contragolpe central: a melhor resposta a um ataque na ala.'],
                'h4',
                ['h5', 'Freia o avanço do peão h.'],
                'Nf4',
                ['Bh7', 'O bispo fica seguro. Jogo afiado: após 9.Nxh5 cxd4 as pretas contra-atacam no centro.'],
              ]),
            ],
          ),
          v(
            'Troca e Panov (3.exd5)',
            25,
            [
              ['exd5', 'Abre o jogo.'],
              ['cxd5', 'Estrutura simétrica.'],
            ],
            [
              v('Troca (4.Bd3)', 55, [
                ['Bd3', 'Variante da Troca: as brancas miram o roque.'],
                'Nc6',
                'c3',
                'Nf6',
                'Bf4',
                ['Bg4', 'Desenvolve o bispo ativamente antes de ...e6.'],
                ['Qb3', 'Ataca b7.'],
                ['Qd7', 'Defende b7 com simplicidade.'],
                'Nd2',
                ['e6', 'Agora sim. Plano: ...Bd6, ...O-O e o ataque de minoria ...b5–b4.'],
              ]),
              v('Ataque Panov (4.c4)', 45, [
                ['c4', 'Ataque Panov: jogo aberto, geralmente com peão isolado.'],
                'Nf6',
                'Nc3',
                ['e6', 'Sólido.'],
                'Nf3',
                ['Bb4', 'Pressiona c3 e o centro.'],
                'cxd5',
                'Nxd5',
                'Bd2',
                ['Nc6', 'Plano: bloquear o peão isolado em d5 e trocar peças.'],
              ]),
            ],
          ),
        ],
      ),
      v('Dois Cavalos (2.Nc3)', 12, [
        ['Nc3', 'Sistema dos Dois Cavalos.'],
        'd5',
        'Nf3',
        ['Bg4', 'Crava o cavalo.'],
        'h3',
        ['Bxf3', 'Troca o bispo para não perder tempo.'],
        'Qxf3',
        ['e6', 'Estrutura sólida nas casas claras.'],
        'd3',
        ['Nf6', 'Plano: ...Nbd7, ...Bb4 ou ...Be7 e roque.'],
      ]),
      v('Ataque Índio do Rei (2.d3)', 8, [
        ['d3', 'Setup do Índio do Rei com as brancas.'],
        ['d5', 'Ocupa o centro.'],
        'Nd2',
        ['e5', 'Grande centro.'],
        'Ngf3',
        'Bd6',
        'g3',
        'Nf6',
        'Bg2',
        'O-O',
        'O-O',
        ['Re8', 'Protege e5; ...Nbd7–f8–g6 é uma manobra típica.'],
      ]),
    ],
  ),
};
