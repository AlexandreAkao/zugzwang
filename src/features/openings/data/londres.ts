import { line, v } from '../model/build.ts';
import type { Opening } from '../model/types.ts';

export const londres: Opening = {
  id: 'londres',
  name: 'Sistema Londres',
  englishName: 'London System',
  eco: 'D02 / A46 / A48',
  side: 'white',
  description:
    'Um sistema de desenvolvimento fácil de aprender: d4, Bf4, e3, c3, Nf3, Nbd2 e Bd3, quase independentemente do que as pretas fizerem. Sólido, com planos de ataque claros no roque preto.',
  ideas: [
    'Tire o bispo para f4 ANTES de jogar e3, para ele não ficar preso.',
    'A pirâmide c3–d4–e3 mantém o centro firme.',
    'Contra ...Bd6, recue para g3: se ...Bxg3, hxg3 abre a coluna h.',
    'h3 dá ao bispo a casa h2 contra ...Nh5.',
    'Plano de ataque: Ne5, f4 ou Qf3/Qh5, com o bispo de d3 mirando h7.',
  ],
  traps: [
    {
      name: 'A ameaça ...Qb6 (cuidado!)',
      description:
        'Depois de Bf4, a casa b2 fica sem defesa. Contra ...c5 e ...Qb6, responda com Qb3 ou Qc1 em vez de ignorar: senão ...Qxb2 ganha um peão e ameaça a torre.',
    },
    {
      name: 'Ataque ao roque com Bxh7+',
      description:
        'Com o bispo em d3, cavalo pronto para g5 e a dama chegando a h5, o sacrifício clássico Bxh7+ costuma ser decisivo se as pretas rocaram sem um cavalo em f6.',
    },
  ],
  tree: line(
    [['d4', 'Ocupa o centro. No Londres, o plano é o mesmo contra quase tudo.']],
    [
      v(
        'Contra 1...d5',
        55,
        [
          'd5',
          ['Bf4', 'O Sistema Londres: o bispo sai antes de e3 para não ficar trancado.'],
        ],
        [
          v('Setup clássico (...Nf6, ...e6, ...c5)', 60, [
            'Nf6',
            ['e3', 'A pirâmide c3–d4–e3 é a base do sistema.'],
            'e6',
            ['Nf3', 'Desenvolvimento.'],
            ['c5', 'O plano mais comum das pretas: atacar d4.'],
            ['c3', 'Mantém d4 firme.'],
            'Nc6',
            ['Nbd2', 'O cavalo apoia e4 e deixa c3 para o peão.'],
            ['Bd6', 'Oferece a troca do bispo forte das brancas.'],
            ['Bg3', 'Mantém o bispo; se ...Bxg3, hxg3 abre a coluna h para a torre.'],
            'O-O',
            ['Bd3', 'Bispo na diagonal b1–h7, mirando o roque preto. Plano: O-O, Ne5, Qf3 ou Qe2 e e4.'],
          ]),
          v(
            'Ataque rápido com ...c5 e ...Qb6',
            40,
            [
              ['c5', 'As pretas atacam d4 antes de desenvolver o cavalo de g8.'],
              ['e3', 'Mantém a estrutura.'],
              'Nc6',
              ['c3', 'Apoia d4.'],
              ['Qb6', 'Ataca b2, que o bispo de f4 deixou sem defesa.'],
              ['Qb3', 'Defende b2 e oferece a troca de damas.'],
              ['c4', 'Ganha tempo sobre a dama.'],
              ['Qc2', 'A dama volta: defende b2 e vigia a diagonal c2–h7.'],
            ],
            [
              v('6...Nf6 (sólido)', 75, [
                ['Nf6', 'Desenvolvimento natural; o cavalo controla e4.'],
                ['Nd2', 'Prepara e4 (ou b3) para quebrar a cadeia c4–d5. Depois: Ngf3, Be2 e roque.'],
              ]),
              v('6...Bf5? (erro)', 25, [
                ['Bf5', 'Parece ganhar tempo atacando a dama, mas a diagonal c2–f5 está aberta!'],
                ['Qxf5', 'Ganha o bispo de graça. Se 7...Qxb2 8.Qxd5, as brancas ficam com uma peça a mais.'],
              ]),
            ],
          ),
        ],
      ),
      v(
        'Contra 1...Nf6',
        45,
        [
          'Nf6',
          ['Bf4', 'O mesmo plano: bispo fora antes de e3.'],
        ],
        [
          v('Setup Índio do Rei (...g6)', 55, [
            ['g6', 'Preparando o fianqueto.'],
            ['e3', 'Estrutura sólida.'],
            'Bg7',
            ['Nf3', 'Desenvolvimento.'],
            'O-O',
            ['Be2', 'Contra o fianqueto, o bispo em e2 é mais útil que em d3 (o g7 bloqueia a diagonal até h7).'],
            'd6',
            ['h3', 'Dá ao bispo de f4 a casa h2 contra ...Nh5 e impede ...Bg4.'],
            'c5',
            ['c3', 'Mantém a estrutura. Plano: O-O, Nbd2, a4 e expansão na ala da dama.'],
          ]),
          v('Setup Índia da Dama (...e6, ...b6)', 45, [
            ['e6', 'Estrutura sólida.'],
            ['e3', 'Mesmo plano.'],
            ['b6', 'Prepara o fianqueto do bispo de c8, mirando e4.'],
            'Nf3',
            'Bb7',
            ['Bd3', 'Controla e4, a casa-chave do bispo preto.'],
            'c5',
            ['c3', 'Mantém d4.'],
            'Be7',
            ['Nbd2', 'Mais uma peça para e4. Plano: O-O, Qe2 e o avanço e4.'],
          ]),
        ],
      ),
    ],
  ),
};
