import { line, v } from '../model/build.ts';
import type { Opening } from '../model/types.ts';

export const espanhola: Opening = {
  id: 'espanhola',
  name: 'Abertura Espanhola (Ruy López)',
  englishName: 'Ruy Lopez',
  eco: 'C60–C99',
  side: 'white',
  description:
    'A abertura mais respeitada do 1.e4 e5. O bispo em b5 pressiona o cavalo que defende e5, criando uma pressão duradoura no centro. Jogo estratégico rico, com planos claros para as brancas.',
  ideas: [
    'Bb5 ataca o defensor de e5: a pressão é de longo prazo, não uma ameaça imediata.',
    'Contra 3...a6 recue para a4 mantendo a cravada; o bispo depois vive em b3 ou c2.',
    'Plano clássico: c3, d4 e h3, com o cavalo de b1 viajando por d2–f1–g3.',
    'Re1 defende e4 e transforma Bxc6 + Nxe5 numa ameaça real.',
    'Contra o Marshall (7...O-O) use 8.a4 ou 8.h3 para evitar o gambito.',
  ],
  traps: [
    {
      name: 'Armadilha de Tarrasch (Steinitz)',
      description:
        'Na Defesa Steinitz, se as pretas rocam cedo com 7...O-O?, a sequência 8.Bxc6 Bxc6 9.dxe5 dxe5 10.Qxd8 Raxd8 11.Nxe5 ganha material.',
      moves: [
        'e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'd6', 'd4', 'Bd7', 'Nc3', 'Nf6', 'O-O', 'Be7', 'Re1', 'O-O',
        'Bxc6', 'Bxc6', 'dxe5', 'dxe5', 'Qxd8', 'Raxd8', 'Nxe5', 'Bxe4', 'Nxe4', 'Nxe4', 'Nd3', 'f5', 'f3', 'Bc5+',
        'Nxc5', 'Nxc5', 'Bg5',
      ],
    },
    {
      name: 'Arca de Noé (cuidado!)',
      description:
        'Se as brancas capturam em d4 com a dama sem cuidado, ...c5 e ...c4 prendem o bispo de b3 na "arca" de peões a6–b5–c4.',
      moves: [
        'e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'd6', 'd4', 'b5', 'Bb3', 'Nxd4', 'Nxd4', 'exd4',
        'Qxd4', 'c5', 'Qd5', 'Be6', 'Qc6+', 'Bd7', 'Qd5', 'c4',
      ],
    },
  ],
  tree: line(
    [
      ['e4', 'Ocupa o centro e libera o bispo de f1.'],
      'e5',
      ['Nf3', 'Ataca e5.'],
      'Nc6',
      ['Bb5', 'A Espanhola: ataca o defensor de e5. A ameaça ainda não é real (Bxc6 e Nxe5? permitem ...Qd4), mas a pressão dura toda a partida.'],
    ],
    [
      v(
        'Defesa Morphy',
        70,
        [
          ['a6', 'Defesa Morphy: pergunta ao bispo imediatamente.'],
          ['Ba4', 'Mantém a cravada indireta sobre c6.'],
          'Nf6',
          ['O-O', 'O peão de e4 não precisa de defesa: se ...Nxe4, d4 ou Re1 recuperam com vantagem de desenvolvimento.'],
        ],
        [
          v(
            'Espanhola Fechada (5...Be7)',
            70,
            [
              ['Be7', 'O sistema mais clássico: as pretas preparam o roque.'],
              ['Re1', 'Defende e4 e agora Bxc6 seguido de Nxe5 é uma ameaça real.'],
              ['b5', 'Afasta o bispo e elimina a ameaça.'],
              ['Bb3', 'O bispo continua mirando f7 pela diagonal a2–g8.'],
            ],
            [
              v('Fechada clássica (7...d6)', 60, [
                ['d6', 'Defende e5 solidamente.'],
                ['c3', 'Prepara d4 e cria a casa c2 para o bispo. Plano: h3, d4 e Nbd2–f1–g3.'],
              ]),
              v('Rumo ao Marshall (7...O-O)', 40, [
                ['O-O', 'Prepara o Ataque Marshall (8.c3 d5!?), um gambito perigoso.'],
                ['a4', 'Anti-Marshall: pressiona b5 e evita a teoria afiada do gambito.'],
              ]),
            ],
          ),
          v('Espanhola Aberta (5...Nxe4)', 30, [
            ['Nxe4', 'Espanhola Aberta: as pretas aceitam o peão por ora.'],
            ['d4', 'Abre o centro contra o rei preto ainda não rocado.'],
            'b5',
            ['Bb3', 'Recuo obrigatório.'],
            ['d5', 'Mantém o cavalo de e4 apoiado.'],
            ['dxe5', 'Ganha espaço. Plano: c3, Nbd2 para trocar o forte cavalo de e4, e Bc2.'],
          ]),
        ],
      ),
      v('Defesa Berlim', 15, [
        ['Nf6', 'Defesa Berlinense: muito sólida, famosa pelo "Muro de Berlim".'],
        ['d3', 'Anti-Berlim: evita o final da Berlim (4.O-O Nxe4) e leva a um jogo de manobras parecido com a Italiana.'],
        ['Bc5', 'O desenvolvimento mais ativo.'],
        ['c3', 'Prepara d4 e um refúgio para o bispo.'],
        'O-O',
        'O-O',
        'd6',
        ['Nbd2', 'Rota clássica do cavalo: d2–f1–g3.'],
        'a6',
        ['Ba4', 'Mantém o bispo; ele voltará a c2 ou b3. Plano: Re1, Nf1, h3 e d4.'],
      ]),
      v('Gambito Schliemann', 5, [
        ['f5', 'Gambito Schliemann (Jaenisch): contragolpe agressivo no flanco do rei.'],
        ['Nc3', 'A resposta mais forte: desenvolve e prepara Nxe4.'],
        'fxe4',
        ['Nxe4', 'O cavalo central é forte.'],
        'd5',
        ['Nxe5', 'Contragolpe tático!'],
        'dxe4',
        ['Nxc6', 'Ataca a dama; ...bxc6 perderia a torre para Bxc6+.'],
        ['Qg5', 'Contra-ataca g2 e o bispo de b5.'],
        ['Qe2', 'Defende g2, crava o peão e4 e prepara f4. As brancas mantêm vantagem.'],
      ]),
      v('Defesa Steinitz', 10, [
        ['d6', 'Defesa Steinitz: sólida, mas passiva.'],
        ['d4', 'Pressiona e5 e ganha espaço.'],
        'Bd7',
        ['Nc3', 'Desenvolvimento.'],
        'Nf6',
        ['O-O', 'Rei em segurança.'],
        'Be7',
        ['Re1', 'Arma a Armadilha de Tarrasch: se 7...O-O? 8.Bxc6 Bxc6 9.dxe5 dxe5 10.Qxd8 Raxd8 11.Nxe5 ganha material.'],
        ['exd4', 'Obrigatório: as pretas cedem o centro.'],
        ['Nxd4', 'As brancas têm mais espaço e jogo livre. Plano: Bf1, f4 ou Nf5.'],
      ]),
    ],
  ),
};
