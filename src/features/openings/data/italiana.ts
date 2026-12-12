import { line, v } from '../model/build.ts';
import type { Opening } from '../model/types.ts';

export const italiana: Opening = {
  id: 'italiana',
  name: 'Abertura Italiana',
  englishName: 'Italian Game',
  eco: 'C50–C59',
  side: 'white',
  description:
    'Uma das aberturas mais antigas e didáticas: desenvolvimento rápido, bispo apontado para f7 e um plano claro de preparar d4. Aqui você também aprende a lidar com as principais respostas das pretas no segundo e terceiro lance.',
  ideas: [
    'O bispo em c4 mira f7, a casa mais fraca das pretas no início (só o rei a defende).',
    'Prepare d4 com c3 para montar um centro de peões forte.',
    'No Giuoco Pianissimo (d3), jogue devagar: O-O, Re1, Bb3 e a manobra Nbd2–f1–g3.',
    'Roque cedo: só abra o jogo depois de colocar o rei em segurança.',
    'Contra respostas passivas (Philidor, Húngara) aproveite o espaço extra no centro.',
  ],
  traps: [
    {
      name: 'Fried Liver (Fegatello)',
      description:
        'Na Dois Cavalos, se as pretas recapturam 5...Nxd5?, o sacrifício 6.Nxf7! expõe o rei preto e leva a um ataque devastador.',
      moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6', 'Ng5', 'd5', 'exd5', 'Nxd5', 'Nxf7', 'Kxf7', 'Qf3+', 'Ke6', 'Nc3'],
    },
    {
      name: 'Mate de Légal',
      description:
        'Contra a Philidor com ...Bg4, se as pretas descuidarem (4...g6?), 5.Nxe5! entrega a dama: 5...Bxd1?? 6.Bxf7+ Ke7 7.Nd5# é mate.',
      moves: ['e4', 'e5', 'Nf3', 'd6', 'Bc4', 'Bg4', 'Nc3', 'g6', 'Nxe5', 'Bxd1', 'Bxf7+', 'Ke7', 'Nd5#'],
    },
    {
      name: 'Armadilha de Blackburne (cuidado!)',
      description:
        'Depois de 3...Nd4, não capture 4.Nxe5?: 4...Qg5! e se 5.Nxf7?? Qxg2 6.Rf1 Qxe4+ 7.Be2 Nf3# — mate. Responda com 4.Nxd4 ou 4.O-O.',
      moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nd4', 'Nxe5', 'Qg5', 'Nxf7', 'Qxg2', 'Rf1', 'Qxe4+', 'Be2', 'Nf3#'],
    },
  ],
  tree: line(
    [
      ['e4', 'Ocupa o centro e abre caminho para a dama e o bispo de f1.'],
      'e5',
      ['Nf3', 'Desenvolve com ameaça: ataca o peão de e5.'],
    ],
    [
      v(
        'Linha principal',
        80,
        [
          ['Nc6', 'A defesa mais natural de e5, desenvolvendo uma peça.'],
          ['Bc4', 'A Italiana: o bispo mira f7, o ponto mais fraco das pretas.'],
        ],
        [
          v('Giuoco Piano', 50, [
            ['Bc5', 'Giuoco Piano: as pretas espelham o desenvolvimento e também miram f2.'],
            ['c3', 'Prepara d4 e abre a casa c2 para o bispo, se necessário.'],
            ['Nf6', 'Contra-ataca o peão de e4.'],
            ['d3', 'Giuoco Pianissimo: defende e4 com calma e mantém a tensão. Plano: O-O, Re1, Nbd2–f1–g3.'],
            'd6',
            ['O-O', 'Roque rápido: o rei fica seguro antes de abrir o jogo.'],
            'O-O',
            ['Re1', 'A torre apoia e4 e prepara d4 em boas condições.'],
            ['a6', 'Abre a casa a7 para o bispo escapar de d4/b4.'],
            ['Bb3', 'Evita a troca do bispo por ...Na5 e mantém a pressão na diagonal a2–g8. Depois: h3, Nbd2–f1–g3.'],
          ]),
          v(
            'Dois Cavalos',
            30,
            [
              ['Nf6', 'Defesa dos Dois Cavalos: as pretas contra-atacam e4 em vez de proteger f7.'],
              ['Ng5', 'Ataque direto a f7 com cavalo e bispo. Força as pretas a reagirem já.'],
              ['d5', 'A única defesa boa: bloqueia a diagonal do bispo.'],
              ['exd5', 'Captura e mantém a ameaça contra f7.'],
            ],
            [
              v('Linha principal (5...Na5)', 70, [
                ['Na5', 'Ataca o bispo; as pretas sacrificam um peão pelo desenvolvimento.'],
                ['Bb5+', 'Xeque que força ...c6 e mantém o peão extra.'],
                'c6',
                ['dxc6', 'Aceita o material; o bispo recuará com ganho de segurança.'],
                'bxc6',
                ['Be2', 'Recuo seguro. As pretas têm iniciativa pelo peão (...h6, ...e4); consolide com Nf3, d3 e roque.'],
              ]),
              v('Fried Liver (5...Nxd5?)', 30, [
                ['Nxd5', 'Natural, mas imprecisa: deixa f7 vulnerável.'],
                ['Nxf7', 'O ataque Fried Liver: sacrifica o cavalo para expor o rei preto. (6.d4! também é muito forte.)'],
                'Kxf7',
                ['Qf3+', 'Ataca o rei e o cavalo de d5 ao mesmo tempo.'],
                ['Ke6', 'Única forma de defender o cavalo de d5.'],
                ['Nc3', 'Mais uma peça contra d5. O rei preto no centro sofre um ataque duradouro: continue com d4, O-O e Re1.'],
              ]),
            ],
          ),
          v('Defesa Húngara', 8, [
            ['Be7', 'Defesa Húngara: sólida e passiva, evita a luta por f7.'],
            ['d4', 'Contra uma defesa passiva, ocupe o centro imediatamente.'],
            ['d6', 'Mantém o ponto e5.'],
            ['Nc3', 'Desenvolvimento natural, defendendo e4.'],
            'Nf6',
            ['h3', 'Impede ...Bg4, que cravaria o cavalo e aumentaria a pressão em d4.'],
            'O-O',
            ['O-O', 'As brancas têm mais espaço e jogo mais livre. Plano: Re1, Be3 e expansão central.'],
          ]),
        ],
      ),
      v(
        'Defesa Philidor',
        10,
        [
          ['d6', 'Defesa Philidor: sólida, mas passiva; tranca o bispo de f8.'],
          ['d4', 'Desafia o centro imediatamente.'],
        ],
        [
          v('Troca no centro (3...exd4)', 70, [
            ['exd4', 'As pretas cedem o centro em troca de jogo simples.'],
            ['Nxd4', 'Centralização: as brancas têm mais espaço.'],
            'Nf6',
            ['Nc3', 'Defende e4 e desenvolve.'],
            'Be7',
            ['Bf4', 'Plano agressivo: Qd2 e roque grande, seguido de f3 e g4.'],
            'O-O',
            ['Qd2', 'Prepara O-O-O. Com reis em alas opostas, quem atacar primeiro leva vantagem.'],
          ]),
          v('3...Nf6? (imprecisão)', 30, [
            ['Nf6', 'Parece natural, mas permite um golpe.'],
            ['dxe5', 'Abre o jogo contra o rei preto.'],
            ['Nxe4', 'Se 4...dxe5 5.Qxd8+ Kxd8 6.Nxe5, as brancas ganham um peão.'],
            ['Qd5', 'Ataca o cavalo de e4 e domina o centro.'],
            ['Nc5', 'Salva o cavalo.'],
            ['Bg5', 'Desenvolve com ganho de tempo atacando a dama; as pretas têm sérios problemas (ameaça exd6).'],
          ]),
        ],
      ),
      v(
        'Defesa Petrov',
        10,
        [
          ['Nf6', 'Defesa Petrov (Russa): contra-ataque simétrico ao peão de e4.'],
          ['Nxe5', 'Captura o peão; as pretas não devem copiar imediatamente.'],
        ],
        [
          v('Linha principal (3...d6)', 75, [
            ['d6', 'Expulsa o cavalo antes de recuperar o peão.'],
            ['Nf3', 'Recuo seguro.'],
            'Nxe4',
            ['d4', 'Ocupa o centro; o cavalo de e4 será atacado por Bd3.'],
            'd5',
            ['Bd3', 'Ataca o cavalo central e prepara o roque.'],
            'Be7',
            ['O-O', 'Rei em segurança.'],
            'Nc6',
            ['c4', 'Ataca a base do cavalo de e4 (o peão de d5): o plano mais ambicioso.'],
          ]),
          v(
            '3...Nxe4? (cópia)',
            25,
            [
              ['Nxe4', 'Copiar as brancas é um erro clássico.'],
              ['Qe2', 'Ataca o cavalo na coluna e, que está prestes a se abrir contra o rei preto.'],
            ],
            [
              v('4...Qe7 (a melhor)', 70, [
                ['Qe7', 'Defende, mas a dama bloqueia o bispo de f8.'],
                ['Qxe4', 'Recupera a peça.'],
                'd6',
                ['d4', 'Defende o cavalo de e5 com peão.'],
                'dxe5',
                ['dxe5', 'As brancas saem com desenvolvimento mais fácil; as pretas precisam de ...Nc6 para recuperar o peão de e5.'],
              ]),
              v('4...Nf6?? (armadilha)', 30, [
                ['Nf6', 'Erro grave: deixa a coluna e aberta.'],
                ['Nc6+', 'Xeque descoberto da dama de e2! O cavalo ataca a dama de d8: as brancas ganham a dama.'],
              ]),
            ],
          ),
        ],
      ),
    ],
  ),
};
