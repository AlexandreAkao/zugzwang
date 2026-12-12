import { line, v } from '../model/build.ts';
import type { Opening } from '../model/types.ts';

export const gambitoDama: Opening = {
  id: 'gambito-da-dama',
  name: 'Gambito da Dama',
  englishName: "Queen's Gambit",
  eco: 'D06–D69',
  side: 'white',
  description:
    'A abertura clássica de 1.d4. Com 2.c4 as brancas oferecem um peão lateral para desviar o peão central das pretas. Não é um gambito de verdade: o peão quase sempre é recuperado, e as brancas ganham um centro forte.',
  ideas: [
    'O peão de c4 ataca d5: se as pretas cederem o centro, e4 vem com força.',
    'Contra o GDR, a cravada Bg5 aumenta a pressão sobre d5.',
    'Torre em c1 e minoria (b4–b5) são planos típicos quando a coluna c se abre.',
    'Contra o Gambito Aceito, recupere o peão com e3 e Bxc4 sem pressa.',
    'Contra Albin e Chigorin, desenvolva com calma: a atividade das pretas é passageira.',
  ],
  traps: [
    {
      name: 'Armadilha do Elefante (cuidado!)',
      description:
        'No GDR com ...Nbd7, a captura 6.Nxd5?? perde peça: 6...Nxd5! 7.Bxd8 Bb4+ 8.Qd2 Kxd8.',
      moves: ['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6', 'Bg5', 'Nbd7', 'cxd5', 'exd5', 'Nxd5', 'Nxd5', 'Bxd8', 'Bb4+', 'Qd2', 'Kxd8'],
    },
    {
      name: 'Armadilha de Lasker (Albin)',
      description:
        'Contra o Albin, 4.e3? permite 4...Bb4+ 5.Bd2 dxe3! e se 6.Bxb4?? exf2+ 7.Ke2 fxg1=N+! — promoção a cavalo com xeque.',
      moves: ['d4', 'd5', 'c4', 'e5', 'dxe5', 'd4', 'e3', 'Bb4+', 'Bd2', 'dxe3', 'Bxb4', 'exf2+', 'Ke2', 'fxg1=N+'],
    },
    {
      name: 'Segurar o peão no GDA',
      description:
        'Se as pretas tentam manter o peão de c4 com ...b5, a4 e Qf3 exploram a diagonal longa: a torre de a8 cai.',
      moves: ['d4', 'd5', 'c4', 'dxc4', 'e3', 'b5', 'a4', 'c6', 'axb5', 'cxb5', 'Qf3'],
    },
  ],
  tree: line(
    [
      ['d4', 'Ocupa o centro; o peão já nasce defendido pela dama.'],
      'd5',
      ['c4', 'O Gambito da Dama: oferece um peão lateral para desviar o peão central preto.'],
    ],
    [
      v(
        'Gambito da Dama Recusado',
        40,
        [
          ['e6', 'GDR: sólido, mantém d5, mas tranca o bispo de c8.'],
          ['Nc3', 'Aumenta a pressão sobre d5.'],
          'Nf6',
          ['Bg5', 'Crava o cavalo que defende d5.'],
          'Be7',
          ['e3', 'Abre a diagonal do bispo de f1.'],
          'O-O',
          ['Nf3', 'Desenvolvimento harmonioso.'],
        ],
        [
          v('Ortodoxa (6...Nbd7)', 40, [
            ['Nbd7', 'Defesa Ortodoxa.'],
            ['Rc1', 'Torre na coluna c, que tende a se abrir.'],
            'c6',
            ['Bd3', 'A luta pelo tempo: as pretas esperavam Bd3 para jogar ...dxc4. Agora vem a manobra libertadora de Capablanca (...dxc4 e ...Nd5).'],
          ]),
          v(
            'Com 6...h6',
            60,
            [
              ['h6', 'Pergunta ao bispo.'],
              ['Bh4', 'Mantém a cravada.'],
            ],
            [
              v('Tartakower (7...b6)', 60, [
                ['b6', 'Prepara o fianqueto do bispo "ruim" de c8 em b7.'],
                ['Be2', 'Desenvolvimento simples; Bxf6 e cxd5 podem vir a seguir, criando peões pendurados nas pretas.'],
              ]),
              v('Lasker (7...Ne4)', 40, [
                ['Ne4', 'Defesa Lasker: troca peças para aliviar a posição.'],
                ['Bxe7', 'Troca os bispos. Depois de 8...Qxe7 9.cxd5 Nxc3 10.bxc3 exd5, Qb3 e c4 dão pressão às brancas.'],
              ]),
            ],
          ),
        ],
      ),
      v(
        'Defesa Eslava',
        30,
        [
          ['c6', 'Defesa Eslava: defende d5 sem trancar o bispo de c8.'],
          ['Nf3', 'Desenvolvimento flexível.'],
          'Nf6',
          ['Nc3', 'Mais pressão em d5.'],
        ],
        [
          v('Eslava principal (4...dxc4)', 55, [
            ['dxc4', 'Agora as pretas tomam o peão, com a ideia de ...b5.'],
            ['a4', 'Impede ...b5 e prepara recuperar c4.'],
            ['Bf5', 'O bispo sai antes de ...e6.'],
            ['e3', 'Abre a diagonal do bispo.'],
            'e6',
            ['Bxc4', 'Peão recuperado.'],
            'Bb4',
            ['O-O', 'Plano: Qe2, e4 e, às vezes, Nh4 para trocar o bispo de f5.'],
          ]),
          v('Semi-Eslava (4...e6)', 45, [
            ['e6', 'Semi-Eslava: estrutura muito sólida.'],
            ['e3', 'Evita os sistemas afiados Botvinnik e Moscou (5.Bg5).'],
            'Nbd7',
            ['Qc2', 'Anti-Meran: controla e4 e evita ...dxc4 seguido de ...b5 com ganho de tempo.'],
            'Bd6',
            ['Bd3', 'Desenvolve mirando h7.'],
            'O-O',
            ['O-O', 'Plano: e4 central, ou b3 e Bb2.'],
          ]),
        ],
      ),
      v('Gambito da Dama Aceito', 15, [
        ['dxc4', 'GDA: as pretas aceitam o peão, mas não tentarão mantê-lo; buscam jogo livre com ...c5.'],
        ['Nf3', 'Impede ...e5 e desenvolve.'],
        'Nf6',
        ['e3', 'Abre a diagonal do bispo para recuperar c4.'],
        'e6',
        ['Bxc4', 'Peão recuperado, com um centro um pouco maior.'],
        ['c5', 'O golpe típico contra o centro branco.'],
        ['O-O', 'Rei em segurança.'],
        'a6',
        ['a4', 'Impede ...b5, que ganharia tempo sobre o bispo.'],
        'Nc6',
        ['Qe2', 'Prepara Rd1 e o avanço d5 ou e4.'],
      ]),
      v('Contragambito Albin', 7, [
        ['e5', 'Contragambito Albin: agressivo e arriscado.'],
        ['dxe5', 'Aceite o peão.'],
        ['d4', 'O peão de d4 atrapalha o desenvolvimento branco. Cuidado: 4.e3? Bb4+ 5.Bd2 dxe3! é a Armadilha de Lasker.'],
        ['Nf3', 'Desenvolve e pressiona d4.'],
        'Nc6',
        ['g3', 'Fianqueto: o bispo de g2 vai pressionar a diagonal longa e b7.'],
        'Be6',
        ['Nbd2', 'O cavalo vai a b3 para atacar d4.'],
        'Qd7',
        ['Bg2', 'Bispo na diagonal longa.'],
        ['O-O-O', 'Roques opostos: as pretas jogarão ...Bh3 e ...h5.'],
        ['O-O', 'As brancas atacam na ala da dama (a3, b4, Qa4) contra o rei preto.'],
      ]),
      v('Defesa Chigorin', 8, [
        ['Nc6', 'Chigorin: desenvolvimento rápido e peças ativas, abrindo mão da estrutura.'],
        ['Nf3', 'Evita ...e5.'],
        ['Bg4', 'Pressiona d4 através do cavalo de f3.'],
        ['cxd5', 'Troca no centro.'],
        'Bxf3',
        ['gxf3', 'O par de bispos compensa a estrutura danificada.'],
        'Qxd5',
        ['e3', 'Sólido: protege d4.'],
        'e5',
        ['Nc3', 'Ganha tempo sobre a dama.'],
        'Bb4',
        ['Bd2', 'Desfaz a cravada; o par de bispos e o centro dão vantagem às brancas.'],
      ]),
    ],
  ),
};
