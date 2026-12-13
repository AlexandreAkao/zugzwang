import { line, t, v } from '../model/build.ts';
import type { Opening } from '../model/types.ts';

export const italiana: Opening = {
  id: 'italiana',
  name: t('Abertura Italiana', 'Italian Game'),
  eco: 'C50–C59',
  side: 'white',
  description: t(
    'Uma das aberturas mais antigas e didáticas: desenvolvimento rápido, bispo apontado para f7 e um plano claro de preparar d4. Aqui você também aprende a lidar com as principais respostas das pretas no segundo e terceiro lance.',
    "One of the oldest and most instructive openings: rapid development, a bishop aimed at f7 and a clear plan of preparing d4. You'll also learn how to handle Black's main replies on moves two and three.",
  ),
  ideas: [
    t(
      'O bispo em c4 mira f7, a casa mais fraca das pretas no início (só o rei a defende).',
      "The bishop on c4 eyes f7, Black's weakest square early on (only the king defends it).",
    ),
    t('Prepare d4 com c3 para montar um centro de peões forte.', 'Prepare d4 with c3 to build a strong pawn center.'),
    t(
      'No Giuoco Pianissimo (d3), jogue devagar: O-O, Re1, Bb3 e a manobra Nbd2–f1–g3.',
      'In the Giuoco Pianissimo (d3), take it slowly: O-O, Re1, Bb3 and the Nbd2–f1–g3 maneuver.',
    ),
    t('Roque cedo: só abra o jogo depois de colocar o rei em segurança.', 'Castle early: only open the position once your king is safe.'),
    t(
      'Contra respostas passivas (Philidor, Húngara) aproveite o espaço extra no centro.',
      'Against passive replies (Philidor, Hungarian), make the most of your extra space in the center.',
    ),
  ],
  traps: [
    {
      name: t('Fried Liver (Fegatello)', 'Fried Liver Attack (Fegatello)'),
      description: t(
        'Na Dois Cavalos, se as pretas recapturam 5...Nxd5?, o sacrifício 6.Nxf7! expõe o rei preto e leva a um ataque devastador.',
        "In the Two Knights, if Black recaptures 5...Nxd5?, the sacrifice 6.Nxf7! exposes Black's king and leads to a devastating attack.",
      ),
      moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6', 'Ng5', 'd5', 'exd5', 'Nxd5', 'Nxf7', 'Kxf7', 'Qf3+', 'Ke6', 'Nc3'],
    },
    {
      name: t('Mate de Légal', "Légal's Mate"),
      description: t(
        'Contra a Philidor com ...Bg4, se as pretas descuidarem (4...g6?), 5.Nxe5! entrega a dama: 5...Bxd1?? 6.Bxf7+ Ke7 7.Nd5# é mate.',
        'Against the Philidor with ...Bg4, if Black gets careless (4...g6?), 5.Nxe5! gives up the queen: 5...Bxd1?? 6.Bxf7+ Ke7 7.Nd5# is mate.',
      ),
      moves: ['e4', 'e5', 'Nf3', 'd6', 'Bc4', 'Bg4', 'Nc3', 'g6', 'Nxe5', 'Bxd1', 'Bxf7+', 'Ke7', 'Nd5#'],
    },
    {
      name: t('Armadilha de Blackburne (cuidado!)', 'Blackburne Shilling Trap (watch out!)'),
      description: t(
        'Depois de 3...Nd4, não capture 4.Nxe5?: 4...Qg5! e se 5.Nxf7?? Qxg2 6.Rf1 Qxe4+ 7.Be2 Nf3# — mate. Responda com 4.Nxd4 ou 4.O-O.',
        "After 3...Nd4, don't grab 4.Nxe5?: 4...Qg5! and if 5.Nxf7?? Qxg2 6.Rf1 Qxe4+ 7.Be2 Nf3# — mate. Answer with 4.Nxd4 or 4.O-O.",
      ),
      moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nd4', 'Nxe5', 'Qg5', 'Nxf7', 'Qxg2', 'Rf1', 'Qxe4+', 'Be2', 'Nf3#'],
    },
  ],
  tree: line(
    [
      ['e4', 'Ocupa o centro e abre caminho para a dama e o bispo de f1.', 'Takes the center and opens lines for the queen and the f1-bishop.'],
      'e5',
      ['Nf3', 'Desenvolve com ameaça: ataca o peão de e5.', 'Develops with a threat: attacks the e5-pawn.'],
    ],
    [
      v(
        t('Linha principal', 'Main line'),
        80,
        [
          ['Nc6', 'A defesa mais natural de e5, desenvolvendo uma peça.', 'The most natural defense of e5, developing a piece.'],
          ['Bc4', 'A Italiana: o bispo mira f7, o ponto mais fraco das pretas.', "The Italian: the bishop eyes f7, Black's weakest point."],
        ],
        [
          v(t('Giuoco Piano', 'Giuoco Piano'), 50, [
            [
              'Bc5',
              'Giuoco Piano: as pretas espelham o desenvolvimento e também miram f2.',
              'The Giuoco Piano: Black mirrors the development and eyes f2 as well.',
            ],
            [
              'c3',
              'Prepara d4 e abre a casa c2 para o bispo, se necessário.',
              'Prepares d4 and frees the c2-square for the bishop if needed.',
            ],
            ['Nf6', 'Contra-ataca o peão de e4.', 'Counterattacks the e4-pawn.'],
            [
              'd3',
              'Giuoco Pianissimo: defende e4 com calma e mantém a tensão. Plano: O-O, Re1, Nbd2–f1–g3.',
              'The Giuoco Pianissimo: calmly defends e4 and keeps the tension. Plan: O-O, Re1, Nbd2–f1–g3.',
            ],
            'd6',
            ['O-O', 'Roque rápido: o rei fica seguro antes de abrir o jogo.', 'Castle quickly: the king is safe before the position opens.'],
            'O-O',
            ['Re1', 'A torre apoia e4 e prepara d4 em boas condições.', 'The rook supports e4 and prepares d4 under good conditions.'],
            ['a6', 'Abre a casa a7 para o bispo escapar de d4/b4.', 'Makes room on a7 so the bishop can dodge d4/b4.'],
            [
              'Bb3',
              'Evita a troca do bispo por ...Na5 e mantém a pressão na diagonal a2–g8. Depois: h3, Nbd2–f1–g3.',
              'Sidesteps ...Na5 trading off the bishop and keeps up the pressure on the a2–g8 diagonal. Next: h3, Nbd2–f1–g3.',
            ],
          ]),
          v(
            t('Dois Cavalos', 'Two Knights'),
            30,
            [
              [
                'Nf6',
                'Defesa dos Dois Cavalos: as pretas contra-atacam e4 em vez de proteger f7.',
                'The Two Knights Defense: Black counterattacks e4 instead of protecting f7.',
              ],
              [
                'Ng5',
                'Ataque direto a f7 com cavalo e bispo. Força as pretas a reagirem já.',
                'A direct attack on f7 with knight and bishop. It forces Black to react right away.',
              ],
              ['d5', 'A única defesa boa: bloqueia a diagonal do bispo.', "The only good defense: it blocks the bishop's diagonal."],
              ['exd5', 'Captura e mantém a ameaça contra f7.', 'Captures and keeps the threat against f7.'],
            ],
            [
              v(t('Linha principal (5...Na5)', 'Main line (5...Na5)'), 70, [
                [
                  'Na5',
                  'Ataca o bispo; as pretas sacrificam um peão pelo desenvolvimento.',
                  'Hits the bishop; Black gives up a pawn for development.',
                ],
                ['Bb5+', 'Xeque que força ...c6 e mantém o peão extra.', 'A check that forces ...c6 and keeps the extra pawn.'],
                'c6',
                [
                  'dxc6',
                  'Aceita o material; o bispo recuará com ganho de segurança.',
                  'Accepts the material; the bishop will retreat to safety.',
                ],
                'bxc6',
                [
                  'Be2',
                  'Recuo seguro. As pretas têm iniciativa pelo peão (...h6, ...e4); consolide com Nf3, d3 e roque.',
                  'A safe retreat. Black has the initiative for the pawn (...h6, ...e4); consolidate with Nf3, d3 and castling.',
                ],
              ]),
              v(t('Fried Liver (5...Nxd5?)', 'Fried Liver (5...Nxd5?)'), 30, [
                ['Nxd5', 'Natural, mas imprecisa: deixa f7 vulnerável.', 'Natural, but inaccurate: it leaves f7 vulnerable.'],
                [
                  'Nxf7',
                  'O ataque Fried Liver: sacrifica o cavalo para expor o rei preto. (6.d4! também é muito forte.)',
                  "The Fried Liver Attack: sacrifice the knight to expose Black's king. (6.d4! is also very strong.)",
                ],
                'Kxf7',
                ['Qf3+', 'Ataca o rei e o cavalo de d5 ao mesmo tempo.', 'Attacks the king and the d5-knight at the same time.'],
                ['Ke6', 'Única forma de defender o cavalo de d5.', 'The only way to defend the d5-knight.'],
                [
                  'Nc3',
                  'Mais uma peça contra d5. O rei preto no centro sofre um ataque duradouro: continue com d4, O-O e Re1.',
                  "One more piece against d5. Black's king, stuck in the center, faces a lasting attack: continue with d4, O-O and Re1.",
                ],
              ]),
            ],
          ),
          v(t('Defesa Húngara', 'Hungarian Defense'), 8, [
            [
              'Be7',
              'Defesa Húngara: sólida e passiva, evita a luta por f7.',
              'The Hungarian Defense: solid and passive, it avoids the fight over f7.',
            ],
            ['d4', 'Contra uma defesa passiva, ocupe o centro imediatamente.', 'Against a passive defense, take the center at once.'],
            ['d6', 'Mantém o ponto e5.', 'Holds the e5-point.'],
            ['Nc3', 'Desenvolvimento natural, defendendo e4.', 'Natural development, defending e4.'],
            'Nf6',
            [
              'h3',
              'Impede ...Bg4, que cravaria o cavalo e aumentaria a pressão em d4.',
              'Prevents ...Bg4, which would pin the knight and add pressure on d4.',
            ],
            'O-O',
            [
              'O-O',
              'As brancas têm mais espaço e jogo mais livre. Plano: Re1, Be3 e expansão central.',
              'White has more space and freer play. Plan: Re1, Be3 and central expansion.',
            ],
          ]),
        ],
      ),
      v(
        t('Defesa Philidor', 'Philidor Defense'),
        10,
        [
          [
            'd6',
            'Defesa Philidor: sólida, mas passiva; tranca o bispo de f8.',
            'The Philidor Defense: solid but passive; it shuts in the f8-bishop.',
          ],
          ['d4', 'Desafia o centro imediatamente.', 'Challenges the center immediately.'],
        ],
        [
          v(t('Troca no centro (3...exd4)', 'Central exchange (3...exd4)'), 70, [
            ['exd4', 'As pretas cedem o centro em troca de jogo simples.', 'Black gives up the center in return for simple play.'],
            ['Nxd4', 'Centralização: as brancas têm mais espaço.', 'Centralization: White has more space.'],
            'Nf6',
            ['Nc3', 'Defende e4 e desenvolve.', 'Defends e4 and develops.'],
            'Be7',
            [
              'Bf4',
              'Plano agressivo: Qd2 e roque grande, seguido de f3 e g4.',
              'An aggressive plan: Qd2 and castling long, followed by f3 and g4.',
            ],
            'O-O',
            [
              'Qd2',
              'Prepara O-O-O. Com reis em alas opostas, quem atacar primeiro leva vantagem.',
              'Prepares O-O-O. With kings on opposite wings, whoever attacks first gets the upper hand.',
            ],
          ]),
          v(t('3...Nf6 (4.dxe5, tentativa prática)', '3...Nf6 (4.dxe5, a practical try)'), 30, [
            ['Nf6', 'Tão bom quanto 3...exd4: desenvolve e ataca e4.', 'As good as 3...exd4: it develops and hits e4.'],
            [
              'dxe5',
              'Tentativa prática: abre o centro com o rei preto ainda em e8, e as pretas precisam de lances precisos.',
              "A practical try: it opens the center with Black's king still on e8, and Black needs accurate moves.",
            ],
            [
              'Nxe4',
              'O único lance bom. O erro seria 4...dxe5? 5.Qxd8+ Kxd8 6.Nxe5, e as brancas ganham um peão.',
              'The only good move. The mistake would be 4...dxe5? 5.Qxd8+ Kxd8 6.Nxe5, and White wins a pawn.',
            ],
            ['Qd5', 'Ataca o cavalo de e4 e domina o centro.', 'Attacks the e4-knight and dominates the center.'],
            ['Nc5', 'Salva o cavalo.', 'Saves the knight.'],
            [
              'Bg5',
              'Desenvolve com ganho de tempo atacando a dama. As pretas se defendem com 6...Qd7 ou 6...Be6!; depois de 7.Qxc5 dxc5 8.Bxd8 Kxd8, as brancas ficam só um pouco melhores no final.',
              'Develops with tempo by hitting the queen. Black holds with 6...Qd7 or 6...Be6!; after 7.Qxc5 dxc5 8.Bxd8 Kxd8, White is only slightly better in the endgame.',
            ],
          ]),
        ],
      ),
      v(
        t('Defesa Petrov', 'Petrov Defense'),
        10,
        [
          [
            'Nf6',
            'Defesa Petrov (Russa): contra-ataque simétrico ao peão de e4.',
            'The Petrov (Russian) Defense: a symmetrical counterattack on the e4-pawn.',
          ],
          [
            'Nxe5',
            'Captura o peão; as pretas não devem copiar imediatamente.',
            'Takes the pawn; Black must not copy right away.',
          ],
        ],
        [
          v(t('Linha principal (3...d6)', 'Main line (3...d6)'), 75, [
            ['d6', 'Expulsa o cavalo antes de recuperar o peão.', 'Kicks the knight before winning back the pawn.'],
            ['Nf3', 'Recuo seguro.', 'A safe retreat.'],
            'Nxe4',
            [
              'd4',
              'Ocupa o centro; o cavalo de e4 será atacado por Bd3.',
              'Occupies the center; the e4-knight will be hit by Bd3.',
            ],
            'd5',
            ['Bd3', 'Ataca o cavalo central e prepara o roque.', 'Attacks the central knight and prepares to castle.'],
            'Be7',
            ['O-O', 'Rei em segurança.', 'King to safety.'],
            'Nc6',
            [
              'c4',
              'Ataca a base do cavalo de e4 (o peão de d5): o plano mais ambicioso.',
              "Strikes at the e4-knight's support (the d5-pawn): the most ambitious plan.",
            ],
          ]),
          v(
            t('3...Nxe4? (cópia)', '3...Nxe4? (copycat)'),
            25,
            [
              ['Nxe4', 'Copiar as brancas é um erro clássico.', "Copying White's moves is a classic mistake."],
              [
                'Qe2',
                'Ataca o cavalo na coluna e, que está prestes a se abrir contra o rei preto.',
                "Attacks the knight on the e-file, which is about to open up against Black's king.",
              ],
            ],
            [
              v(t('4...Qe7 (a melhor)', '4...Qe7 (best)'), 70, [
                ['Qe7', 'Defende, mas a dama bloqueia o bispo de f8.', 'Defends, but the queen blocks the f8-bishop.'],
                ['Qxe4', 'Recupera a peça.', 'Wins back the piece.'],
                'd6',
                ['d4', 'Defende o cavalo de e5 com peão.', 'Defends the e5-knight with a pawn.'],
                'dxe5',
                [
                  'dxe5',
                  'As brancas saem com desenvolvimento mais fácil; as pretas precisam de ...Nc6 para recuperar o peão de e5.',
                  'White comes out with easier development; Black needs ...Nc6 to win back the e5-pawn.',
                ],
              ]),
              v(t('4...Nf6?? (armadilha)', '4...Nf6?? (trap)'), 30, [
                ['Nf6', 'Erro grave: deixa a coluna e aberta.', 'A serious mistake: it leaves the e-file open.'],
                [
                  'Nc6+',
                  'Xeque descoberto da dama de e2! O cavalo ataca a dama de d8: as brancas ganham a dama.',
                  'Discovered check from the e2-queen! The knight attacks the d8-queen: White wins the queen.',
                ],
              ]),
            ],
          ),
        ],
      ),
    ],
  ),
};
