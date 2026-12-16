# Classificação de lances pelo rating dos jogadores

Data: 2026-12-16. Estado: o usuário escolheu a abordagem, o Brilhante tático e a precisão inalterada. Depois aceitou as quatro recomendações da revisão em grupo (seção 12). O documento aguarda a aprovação final. Escolhas que o usuário não fez estão marcadas como "decisão do assistente" e podem ser revertidas.

Duas revisões vieram antes desta versão:

1. Um revisor independente leu o documento contra o código e contra as avaliações do diagnóstico.
2. Um grupo de quatro especialistas revisou o plano: um pela ótica do chess.com, um pela do lichess, um treinador neutro e um piloto de calibração com dados reais (seção 12).

Os arquivos do diagnóstico ficam em `2026-12-16-classificacao-por-rating/`, ao lado deste documento:

- o PGN sem nomes;
- as avaliações em profundidade 18 com MultiPV 2;
- os scripts usados;
- em `piloto/`, o script e os resultados da calibração piloto.

## 1. Intenção e porquê

O usuário comparou a revisão do Zugzwang com a do chess.com numa partida dele: 676 contra 707, blitz 3+0, Defesa Francesa, 25 lances, com o usuário de brancas. As classes e a precisão vieram muito diferentes. A pergunta era se o Zugzwang podia melhorar ou se aquilo era um ajuste fino do chess.com.

O diagnóstico (seção 11) rodou a partida pelo pipeline do próprio app e mostrou:

- **A curva não considera o rating.** O Zugzwang usa a curva do lichess, que converte a avaliação do motor (centipawns) em chance de vitória com a mesma inclinação para qualquer jogador. O chess.com usa "Expected Points", que dependem do rating: entre jogadores de ~700, estar +3,6 está longe de ser partida ganha.
- **O limite de blunder não explica a diferença.** Na curva objetiva, 15 (lichess) ou 20 (chess.com) dá o mesmo resultado nesta partida, porque todos os blunders perderam mais de 20. Na curva por rating o limite passa a importar, e por isso fica fixado em 15 antes da calibração (seção 7.4).
- **Uma curva mais plana reproduz o chess.com.** Com metade da inclinação, e "Perdeu" medido pela vantagem real, os blunders ficam exatamente os do chess.com (15...b6, 18...Qe7, 25.Qxa5). O usuário conferiu os blunders no chess.com depois da previsão, e ela se confirmou.
- **Os dados confirmam a premissa.** Três medições independentes na base do lichess, feitas na revisão em grupo, deram essa mesma inclinação para a faixa de rating da partida: 0,46–0,49 de `k₀` (seção 12).

O objetivo é uma classificação mais útil para quem joga, principalmente em rating baixo. Não é copiar o chess.com: a curva vem de dados reais, e a partida do usuário serve só de conferência.

## 2. Objetivos

1. **Classes pela chance do jogador real.** De Excelente a Blunder, as classes passam a ser medidas na chance de vitória para jogadores daquele rating e ritmo, quando o PGN traz o rating dos dois lados. Cada lado é julgado pelo próprio rating.
2. **Curva calibrada com dados.** Partidas reais da base aberta do lichess, por ritmo, com um método fixado antes de olhar a partida de referência.
3. **Rating do chess.com convertido** para a escala do lichess antes de consultar a curva.
4. **Piso por material.** Um lance que entrega material na hora nunca fica como Bom ou Excelente, por mais plana que seja a curva (decisão do usuário, seção 7.4).
5. **Treinos com perda de material.** Um Erro objetivo que entrega material continua nos treinos, mesmo que a classe por rating o rebaixe (decisão do usuário).
6. **Brilhante tático.** Passa a valer também para sacrifício recuperado por tática logo em seguida, como 21.Rxa6 Rxa6 22.Bxb5+ na partida do usuário (decisão do usuário).
7. **Reclassificação sem motor.** Revisões já salvas são reclassificadas a partir das avaliações guardadas.

## 3. Não-objetivos

- **Não mudar a fórmula da precisão** (decisão do usuário). Ela continua com a fórmula do lichess sobre a curva objetiva, inclusive os pesos de volatilidade. Só ganha um rótulo (seção 7.5). Revisitar só com a precisão do chess.com de 15–20 partidas do usuário.
- **Não imitar o CAPS2** nem as regras de Ótimo do chess.com.
- **Não tornar ritmo ou rating configuráveis** pelo usuário.
- **Não mudar a barra de avaliação** nem a escolha do melhor lance pelo motor.
- **Não mudar a correção dos Treinos de erros.** A tentativa continua aceita se perder até 5 de chance na curva objetiva.
- **Não fazer agora** os itens da seção 13.

## 4. Anti-objetivos

- **Escolher filtros, modelo ou limites depois de ver a partida de referência,** ou ajustar constantes à mão até ela bater. O método fica fixado na seção 7.2, e o script vai para o commit antes de rodar na partida. A curva calibrada é mostrada ao usuário, que aceita ou recusa (seção 9).
- **Um lance que entrega material aparecer como Bom ou Excelente.**
- **Um lance mostrar uma classe que contradiz a legenda** ("Erro: perde de 10% a 15%" ao lado de "−21,7"), ou números de escalas diferentes lado a lado sem aviso.
- **O build da Vercel baixar ou processar dados.** O site é estático (Vite, `vercel.json` sem funções), e a calibração roda só no computador do desenvolvedor.
- **Dados brutos do lichess no git.**

## 5. Restrições

- **Tabela pequena.** Tudo roda no navegador, e a tabela gerada tem poucos números: três coeficientes e uma faixa válida por ritmo.
- **Partidas salvas sem mudança de formato.** O rating, o site e o ritmo vêm dos cabeçalhos do PGN (`WhiteElo`, `BlackElo`, `Site`, `TimeControl`), que `parseGame` já devolve em `headers`.
- **Revisão reconstruída a cada abertura.** A revisão completa é refeita a partir das avaliações guardadas sempre que é aberta (`buildGameReview` em `store.ts`). Só as entradas do índice têm geração (`CLASSIFIER_VERSION`). Elas ganham dois campos (seção 7.4) e são reconstruídas na reclassificação.
- **Leitura parcial da base.** Cada mês do lichess tem ~31 GB compactados. O script lê só o começo de cada arquivo, por streaming (`curl` com faixa de bytes e `zstd -dc`), como `scripts/build-puzzles.mjs` já faz com os problemas.
- **Fixture sem nomes.** O fixture de teste usa a partida do usuário sem nomes nem link: só ratings, site, ritmo e lances. O repositório pode ser público. (decisão do assistente)

## 6. Abordagens

Três formas de chegar na curva por rating foram consideradas:

1. **Base aberta do lichess + tabela de conversão de rating.** Uns 10% das partidas do lichess vêm com a avaliação do motor em cada lance (`[%eval]`); na amostra do piloto, 9,9%. Mede-se, por ritmo e rating, quanto cada vantagem vira vitória. O ponto fraco é que o rating do chess.com precisa ser convertido para a escala do lichess, por uma tabela aproximada (±70 pontos no blitz).
2. **Partidas do chess.com avaliadas localmente.** Baixar partidas pela API pública e avaliar com o Stockfish. A escala de rating já é a certa, mas são horas de CPU, muitas consultas a partidas de terceiros e avaliações mais rasas.
3. **Ajuste à mão.** Curva do lichess no alto, "metade" em ~700 do chess.com, interpolando entre os dois. Fica pronto na hora, mas o meio da escala sai chutado e tudo se baseia numa partida.

**Escolhida pelo usuário: 1.** São dados reais e em volume, e o erro da conversão de rating é pequeno perto do efeito que se quer medir. A curva muda devagar com o rating, ~+0,1·`k₀` a cada 400 pontos no blitz. Nenhuma das três afeta o deploy, porque todas rodam fora dele.

## 7. Design

### 7.1 Modelo

A chance de vitória com avaliação `cp` (centipawns, limitada a ±1000 como hoje) é

`chance(cp) = 100 / (1 + exp(−k · cp))`

É a mesma forma da curva atual (`winPercentFromCp`, com `k₀ = 0,00368208`). Só a inclinação `k` passa a depender do rating de quem joga e do ritmo. A curva atual continua existindo como **curva objetiva**.

Observação da revisão: `k₀` não é "a curva dos jogadores fortes". Ele foi ajustado com 75 mil posições de partidas rápidas 2300+ de junho de 2022, sem perdas no tempo, por mínimos quadrados (lila PR #11148). A curva calibrada aqui não precisa coincidir com ele em rating alto.

### 7.2 Calibração (`scripts/build-rating-curve.mjs`)

Script de desenvolvimento, fora do `pnpm build`, no molde de `build-book.mjs` e `build-puzzles.mjs`. Ponto de partida: `piloto/calibrate.mjs`. **Os parâmetros abaixo ficam fixados.** O script vai para o commit antes de rodar na partida de referência, e mudar qualquer um deles exige o usuário.

**Dados de entrada**
- **Arquivos:** os quatro meses mais recentes publicados de partidas ranqueadas do lichess (`https://database.lichess.org/standard/lichess_db_standard_rated_<AAAA-MM>.pgn.zst`, CC0), lendo os primeiros ~300 MB compactados de cada um. Meses e tamanho podem ser trocados por argumento, mas esses são os valores da calibração oficial. O script também aceita arquivos locais (`.pgn` ou `.pgn.zst`), para testes e para não baixar de novo.
- **Partidas aceitas:**
  - com `[%eval]` e `[%clk]` nos lances;
  - `WhiteElo` e `BlackElo` numéricos, com no máximo 150 pontos de diferença;
  - `Termination` diferente de `Abandoned` e `Rules infraction`.

  As partidas perdidas no tempo entram, porque o filtro de relógio abaixo tira as posições de aperto. Excluí-las pelo `Termination` condicionaria no resultado e inflaria o `k`.
- **Posições usadas:**
  - do 10º meio-lance em diante;
  - só com avaliação em centipawns (mates ficam de fora), limitada a ±1000;
  - **só posições em que os dois relógios têm pelo menos 25% do tempo-base** (decisão do usuário). O relógio de cada lado é a última leitura de `[%clk]` dele até aquela posição. A curva passa a medir "quanto vale essa posição para jogadores desse nível, com tempo para jogar".
- **Alvo:** o resultado da partida para as Brancas (1, ½ ou 0).
- **Ritmo:** pela regra do lichess, duração estimada = base + 40 × incremento. Abaixo de 179 s é bullet (ultrabullet entra junto), abaixo de 479 s é blitz, e o resto é rápida (clássica entra junto). Correspondência fica de fora.

**Modelo**
- **Forma:** um modelo suave por ritmo, `ln k = a + b·r + c·r²`, com `r` = rating médio do par (já que os dois diferem no máximo 150). Ajustado por máxima verossimilhança (entropia cruzada com alvo fracionário) sobre todas as posições do ritmo. Se a parábola não for crescente dentro da faixa válida, usa-se a reta (`c = 0`). (decisão do assistente, a partir da revisão do lichess)
- **Faixa válida:** da menor à maior faixa de 100 pontos com pelo menos 1.000 partidas aceitas. Fora dela, `k` fica preso no valor da borda.
- **Bullet:** tem curva própria só se a faixa válida cobrir pelo menos de 1000 a 2000. Senão, usa a curva de blitz. No piloto, com 100 MB, quase todo o bullet ficou abaixo de 1.000 partidas por faixa.

**Log da calibração** (nada disso faz o script falhar)
- Por faixa de 100 pontos:
  - partidas e posições;
  - o `k` ajustado só com a faixa, com intervalo de confiança por bootstrap **de partidas** (B = 200);
  - o `k` do modelo suave.
- O `k` de cada mês na faixa 1200 do blitz, para ver se a curva é estável.
- **Tabela de confiabilidade:** chance observada contra prevista, por intervalo de `cp`.
- **Conferência do pipeline:** o blitz e a rápida a partir de 2200 devem ficar em `k₀` ±20%. No piloto, sem perdas no tempo, ficou entre 0,95 e 1,14 de `k₀`. Fora disso, há suspeita de erro no pipeline.

**Validação única do motor**
As avaliações da base vêm dos servidores do lichess, e o app usa o Stockfish 19 lite. Para medir a diferença:
1. Pegar 300–500 partidas de blitz 1100–1400 *sem* `[%eval]` da mesma amostra.
2. Avaliá-las no Node com o Stockfish do app, a uma profundidade escolhida pelo construtor (≥ 10).
3. Ajustar `k` com os mesmos filtros.
4. Comparar com o `k` das avaliações do lichess na mesma faixa.

O resultado vai para a conferência com o usuário. Uma diferença acima de 15% é destacada.

**Saída**
`src/features/review/ratingCurveData.ts`, gerado, com cabeçalho "não editar à mão":
- meses e bytes lidos, partidas e posições por ritmo, data;
- para cada ritmo, `a`, `b`, `c` e a faixa válida `[rmin, rmax]`, ou a indicação de que o bullet usa a curva de blitz.

### 7.3 Rating e ritmo de uma partida (`ratingCurve.ts`)

- **Ritmo da curva:** sai de `TimeControl` pela regra da seção 7.2. Sem `TimeControl`, vale blitz.
- **Site:** sai de `Site`. Se contém `chess.com` ou é igual a `Chess.com`, é chess.com; se contém `lichess.org`, é lichess. Qualquer outro site, ou nenhum, usa a curva objetiva. (decisão do assistente: nada de adivinhar a escala de um FIDE ou de um PGN colado)
- **Pool do rating do chess.com:** o rating de uma partida do chess.com pertence ao pool do ritmo *pelas regras do chess.com*, que não são as do lichess. Por exemplo, 5+5 e 8+0 contam como blitz no chess.com e como rápida no lichess. O construtor confirma os limites na central de ajuda do chess.com. Até onde se sabe, a duração estimada é base + 40 × incremento: bullet abaixo de 3 min, blitz abaixo de 10 min, rápida a partir de 10. Uma partida 8+0, então, lê o rating como blitz do chess.com, converte para o lichess e usa a curva de rápida.
- **Partidas por correspondência** (`TimeControl` `1/…` ou `-`, Daily no chess.com) usam a curva objetiva. (decisão do assistente)
- **Conversão do chess.com.** A tabela de comparação da ChessGoals (atualizada em julho de 2026, https://chessgoals.com/rating-comparison/) dá, para cada rating de blitz do chess.com de 500 a 3000, o equivalente no lichess em bullet, blitz e rápida. Uma segunda tabela da mesma página dá o bullet e a rápida do chess.com para cada blitz.
  - O rating do chess.com no ritmo da partida passa para o blitz do chess.com pela tabela inversa, e daí para o lichess no mesmo ritmo.
  - Entre as linhas, interpolação linear; abaixo de 500, extrapolação pelas duas primeiras linhas.
  - A página não declara licença. Copiar só os pontos necessários, com fonte e data no comentário. (decisão do assistente)
- **Um `k` por lado.** Os lances das Brancas usam o `k` do rating das Brancas, e os das Pretas o das Pretas, cada um já convertido. É o critério do chess.com: o rating do jogador. O gráfico da revisão, que mostra a chance das Brancas na partida toda, usa o `k` da média dos dois. (decisão do assistente, a partir da revisão do chess.com)
- **Sem os dois ratings numéricos,** ou com site desconhecido, a revisão usa `k₀`, o comportamento de hoje. Isso cobre partidas contra o bot, que não gravam `Elo`.

### 7.4 Classificação

A classificação passa a ter três etapas.

**1. Classes especiais, na curva objetiva.** Elas usam a classe objetiva e os limites de hoje (decisão do assistente, a partir da revisão):

- **Teórico** aceita até Imprecisão *objetiva*.
- **Forçado** não muda.
- **Brilhante** exige Melhor ou Excelente *objetivo* (seção 7.6).
- **Ótimo** usa os limites de hoje.
- **Perdeu** usa os limites objetivos de hoje e dispara quando o lance é Erro ou Blunder *objetivo*. Mudou a condição sobre o adversário: em vez de "o lance anterior do adversário perdeu ≥ 10 de chance objetiva", passa a ser **"o lance anterior do adversário tem classe final Erro, Perdeu ou Blunder"**, ou quem joga tinha mate forçado, como hoje. Assim não aparece "não aproveitou o erro" logo depois de um lance mostrado como Imprecisão. (a partir da revisão do chess.com)

**2. Faixa de perda, na curva de quem jogou.** Quando nenhuma especial se aplica, a perda de chance na curva do rating de quem jogou dá Excelente, Bom, Imprecisão, Erro ou Blunder. Os limites são os de hoje e ficam fixados: menos de 2, menos de 5, a partir de 5, a partir de 10 e **a partir de 15** (decisão do usuário). O 15 é o valor que já existia, e não foi escolhido depois de ver a partida.

**3. Piso por material** (decisão do usuário):

- **Material perdido:** o saldo de material de quem jogou antes do lance, menos o saldo depois de replicar três meios-lances: o lance jogado, a melhor resposta do adversário e o lance seguinte de quem jogou, os dois últimos tirados da linha do motor. Lê-se de forma conservadora, como em `materialGivenUp`: vale a melhor das duas últimas posições.
- **Quando vale:** só quando a classe objetiva é Imprecisão ou pior e nenhuma especial se aplicou. Assim, um gambito correto, sem perda objetiva, não é tocado.
- **Mínimos:** com ≥ 1 peão perdido, a classe é no mínimo Imprecisão; com ≥ 3, no mínimo Erro. **O piso nunca passa da classe objetiva.**
- **Por quê:** com `k` ≈ 0,5·`k₀`, pendurar um peão em posição igual perde ~4,6 e daria "Bom". Para quem joga 700, peça pendurada é a lição número 1.

**`judgeMove` e o que continua objetivo**

`judgeMove` passa a devolver a classe objetiva (guardada em `judged`, como hoje) e a classe da faixa por rating. `classifyMove` aplica as três etapas. Continuam na curva objetiva:

- os campos `winBefore`, `winAfter`, `winLoss` e `accuracy` do julgamento;
- a precisão por lance e da partida, e os pesos de volatilidade;
- a reconciliação das avaliações (`effectiveBefore`/`reconcileGame`) e "claramente melhor";
- as transições de mate (mate criado ou perdido), que já usam centipawns.

**Explicações.** `explainReasons` decide se explica o lance como erro pela **classe final**, a que o usuário vê. O conteúdo da explicação (motivos, perda de vantagem) continua calculado com os dados objetivos. Com o piso, um lance que entrega material é sempre pelo menos Imprecisão e não perde a explicação. (a partir das revisões do chess.com e do treinador)

**Treinos, Insights e registro de erros**

- **Seleção dos treinos.** `buildPuzzles` (`drills.ts`) escolhe um lance para treino se:
  - a classe final é Erro, Perdeu ou Blunder, ou houve mate perdido, como hoje; **ou**
  - a classe objetiva é Erro ou Blunder e o lance perdeu ≥ 1 peão de material (decisão do usuário).

  Na partida do usuário, 10.Bc4 entrega o peão de b2 e continua nos treinos. 15.Bf4 não perde material e sai, o que o treinador considerou certo.
- **Novos campos.** `MistakeRecord` ganha `judged` (classe objetiva) e `materialLost`. As entradas do índice são reconstruídas na reclassificação (seção 7.8).
- **Progresso guardado.** O progresso de um treino que sai fica guardado pela chave `gameId:ply`. Volta se o lance voltar a ser treino; nada é apagado.
- **Contagens.** Os Insights e `isMistakeMove` contam pela classe final.
- **Números objetivos.** `winLoss` e `winBefore` do registro continuam objetivos, porque a correção dos treinos e a ordenação das piores posições comparam partidas de ratings diferentes.

### 7.5 O que a interface mostra (decisão do assistente, com ajustes da revisão)

- **Detalhes do lance** (`MoveDetails`):
  - "chance antes → depois (−perda)" usa a curva de quem jogou, e o número bate com a classe e com a legenda;
  - **sai a precisão por lance** desse painel. Ela é objetiva e contradiria a perda mostrada ao lado; o chess.com também não a mostra. A precisão por lance continua existindo para a precisão da partida.
- **Gráfico de chance de vitória:**
  - usa a curva da média dos dois ratings;
  - quando a curva por rating está em uso, ganha um rótulo curto, como "chance para jogadores deste nível";
  - a precisão continua calculada sobre a série objetiva, guardada à parte.
- **Barra de avaliação:** continua mostrando o motor (objetiva), porque também é usada no quadro de análise, no jogo e nas táticas.
- **Piores posições dos Insights:** os números continuam objetivos, porque comparam partidas de ratings diferentes.
- **Legenda das classes** (`labels.ts`, pt-BR e en): as faixas continuam 2/5/10/15. O texto passa a dizer que a chance considera o rating dos jogadores quando ele é conhecido, e que lances que entregam material são no mínimo Imprecisão.
- **Resumo da revisão:**
  - a precisão vira "Precisão (fórmula do lichess)";
  - quando a curva por rating foi usada, uma linha curta diz isso, por exemplo "Classes ajustadas ao rating dos jogadores (676 e 707, chess.com)". Sem rating, essa linha não aparece.

### 7.6 Brilhante tático (decisão do usuário)

Hoje `isSacrifice` aceita duas formas: peça deixada en prise (teste estático) ou linha do motor que termina com ≥ 2 de material a menos. 21.Rxa6 falha nas duas:
- o bispo de a4 já estava atacado pelo peão de b5, o que zera o teste estático;
- a linha termina com as Brancas ganhando material (22.Bxb5+ garfa rei e torre).

Entra uma terceira forma, o **sacrifício recuperado por tática**. Todas as condições abaixo valem:

1. A primeira resposta do adversário na linha do motor é uma captura.
2. Logo depois dessa captura, quem jogou está ≥ 2 de material abaixo da posição antes do lance, já contando o que o próprio lance capturou. Uma troca igual (Bxc6 dxc6) não conta.
3. O lance seguinte de quem jogou, na linha, é forçante: xeque ou captura. Se for captura, não pode ser na casa onde o adversário acabou de capturar, porque isso é uma simples retomada. Ameaça de mate ou ataque à dama não contam (decisão do usuário; reavaliar com a seção 13).
4. A peça que o adversário captura não estava en prise antes do lance. Na posição anterior, com a vez passada ao adversário (`passTurn`), a troca estática (`staticExchange`) na casa de onde essa peça saiu é 0. Isso afasta o "desesperado", em que a peça ia se perder de qualquer jeito. Na partida do usuário, a torre de c6 tinha troca 0 e o bispo de a4 tinha 2. (decisão do assistente)
5. Continuam valendo as guardas de hoje:
   - o lance é Melhor ou Excelente na classe objetiva;
   - não perde nem permite mate;
   - a chance depois é ≥ 45, e sem o lance é < 95, na curva objetiva;
   - não sai de xeque, não dá mate e não é promoção.

A primeira versão desta regra comparava com a 2ª linha do MultiPV ("a alternativa perde 2 a menos"). O revisor mostrou que ela recusava o próprio 21.Rxa6: a 2ª linha (21.Qf3 bxa4) perde o bispo de a4, que já estava atacado, e fica pior em material que o sacrifício.

**Testes.** Os testes de hoje que dizem "não é Brilhante" continuam passando: a retomada na Escandinava, Bxc6 na Ruy Lopez Troca e a peça que não pode ser tomada de verdade. Testes novos:
- 21.Rxa6 na posição da partida é Brilhante;
- um sacrifício recuperado por lance quieto não conta;
- um "desesperado" com peça já atacada não conta.

### 7.7 Quadro de análise

"Abrir na análise" na revisão passa o PGN completo (`paths.analysis({ pgn: game.pgn })`), e `parseInput` guarda os cabeçalhos em `line.headers`. `classifyPly` passa a receber o `k` de cada lado, calculado desses cabeçalhos pela regra da seção 7.3. Também recebe a classe final do lance anterior, para a regra de Perdeu. Assim uma partida aberta na análise mostra as mesmas classes da revisão. Posições soltas (FEN) e linhas novas usam a curva objetiva.

### 7.8 Reclassificação

`CLASSIFIER_VERSION` vai de 4 para 6, e `CLASSIFIER_VERSION_NO_BOOK` de 3 para 5, seguindo o padrão atual: número par com o livro, ímpar sem. O caminho que já existe (`isStaleEntry` e `refreshStaleIndex`) reconstrói as entradas antigas a partir das avaliações guardadas, sem motor, já com os campos novos de `MistakeRecord`. As contagens de classes nos Insights e nas tendências mudam para as partidas antigas, e isso é esperado.

### 7.9 Documentação

- README (en e pt-BR):
  - a classificação considera o rating dos jogadores e tem piso por material;
  - a curva vem da base do lichess (CC0), e a conversão de rating da ChessGoals;
  - como rodar `build-rating-curve.mjs`.
- O cabeçalho de `moveClass.ts`/`classify.ts` deixa de dizer "lichess thresholds" sem ressalva.

## 8. Ferramentas

- **`scripts/review-pgn.mjs`** (decisão do assistente): a ferramenta do diagnóstico (`run.mjs`) entra no repositório.
  - Carrega os módulos TypeScript do app via Vite (`ssrLoadModule`) e roda o Stockfish do pacote `stockfish` (`lite-single`) no Node.
  - Recebe um PGN, a profundidade e o MultiPV; grava as avaliações em JSON e imprime as classes e a perda de cada lance.
  - Aceita um `k` por argumento, como `sweep2.mjs` e `piloto/sweep-k.mjs`, para comparar curvas.
  - Serve para gerar fixtures e para comparar com o chess.com no futuro. Não faz parte do build nem dos testes.
- **`scripts/build-rating-curve.mjs`:** seção 7.2.

## 9. Verificação

**Testes de unidade**
- **Calibração:**
  - a função de ajuste recupera `a` e `b` conhecidos de dados sintéticos;
  - o leitor de PGN do lichess extrai `[%eval]` e `[%clk]` de um trecho pequeno de fixture, sem rede;
  - o filtro de relógio de 25% funciona, inclusive com incremento.
- **Rating e ritmo:**
  - `TimeControl`: 180, 180+2, 300+5, 480, 600, 15+10, 1/259200 e ausente;
  - pool do chess.com contra ritmo do lichess;
  - site: chess.com, lichess, outro e ausente;
  - ratings ausentes ou inválidos;
  - conversão: chess.com blitz 700 → lichess blitz 1225;
  - um `k` por lado.
- **Classificação:**
  - com `k` menor, a classe muda e a precisão não;
  - sem rating, as classes são idênticas às de hoje.
- **Piso por material:**
  - um peão pendurado em posição igual, com `k` baixo, vira Imprecisão, não Bom;
  - uma peça pendurada vira no mínimo Erro;
  - um gambito sem perda objetiva não é tocado;
  - o piso nunca passa da classe objetiva.
- **Perdeu:** não dispara depois de um lance do adversário com classe final Imprecisão.
- **Treinos:** um Erro objetivo com perda de material entra, mesmo com classe final Imprecisão; sem perda de material, não entra.
- **Brilhante:** os testes da seção 7.6.

**Partida do usuário**

Fixture com o PGN sem nomes e as avaliações em profundidade 18 com MultiPV 2. Os dois arquivos já existem em `2026-12-16-classificacao-por-rating/` e vão para os testes.

- **Teste fixo, com `k` = 0,5·`k₀` injetado**, que não depende da tabela calibrada:
  - Blunders exatamente 15...b6, 18...Qe7 e 25.Qxa5;
  - Perdeu exatamente 14.Rc1, 16.Ne5 e 18.Re1;
  - 21.Rxa6 Brilhante;
  - 10.Bc4 nos treinos e 15.Bf4 fora;
  - precisão igual à de antes (45,4 / 70,5).
- **Teste fixo sem ratings no PGN:** as classes idênticas às de hoje, com 21.Rxa6 Brilhante como única diferença esperada.
- **Conferência com o usuário, antes da reclassificação e do PR.** Com a tabela calibrada pelo método fixado, o construtor mostra ao usuário:
  - os `k` obtidos para os dois lados, comparados com `k₀`;
  - o log da calibração (seção 7.2), com a validação do motor;
  - a perda de cada lance na curva por rating;
  - a tabela de classes ao lado da do chess.com.

  Pelos três pilotos, espera-se `k` entre ~0,46 e ~0,52 de `k₀` nessa faixa. Com o filtro de relógio, um deles mediu 0,52. A conferência não é um teste de passa/falha: é o usuário quem decide se a curva está boa. **Não se ajusta nada à mão para bater a partida.** Se o usuário recusar, volta-se ao desenho da calibração.

**Suíte atual:** `pnpm test`, `pnpm lint` e `pnpm build` continuam passando. Os testes que mudarem de resultado de propósito (classes por rating, piso, Perdeu, Brilhante) ficam listados no PR.

## 10. Deixado para quem constrói

- Nomes e assinaturas exatos (`ratingCurve.ts`, parâmetros de `judgeMove` e `classifyMove`), e onde a série de chance da partida é guardada em `GameReview`.
- A profundidade da validação do motor (≥ 10).
- O texto final da legenda, do rótulo do gráfico e da linha do Resumo, em pt-BR e en.
- Se `review-pgn.mjs` reaproveita a ferramenta do diagnóstico como está ou é reescrita.

## 11. Diagnóstico (2026-12-16)

Partida do usuário em profundidade 18, MultiPV 2, pelo pipeline do app no Node. A precisão saiu 45,4 / 70,5, contra 44,6 / 70,4 no navegador. A diferença vem do estado do hash do motor.

| | Brancas (usuário): imp / erro / perdeu / blunder | Pretas: imp / erro / blunder | Precisão |
|---|---|---|---|
| chess.com | 3 / 1 / 3 / 1 | 1 / 3 / 2 | 59,9 / 63,7 |
| Zugzwang hoje | 2 / 2 / 3 / 1 | 2 / 1 / 4 | 45,4 / 70,5 |
| Blunder a partir de 20, curva objetiva | sem mudança | sem mudança | sem mudança |
| `k` × 0,5, Perdeu na curva objetiva | 3 / 0 / 3 / 1 | 2 / 2 / 2 | 64,8 / 80,8 (precisão também na curva nova; fora do escopo) |

Perdas na curva objetiva dos quatro blunders do Zugzwang: 13...a5 21,7; 15...b6 29,9; 17...Ba6 24,9; 18...Qe7 28,6. O chess.com marcou como Blunder só 15...b6, 18...Qe7 e 25.Qxa5, e como Brilhante 21.Rxa6.

## 12. Revisão em grupo (2026-12-16)

Quatro revisores trabalharam em sessões separadas, só lendo (swarm `sw_dcbah`):

- **chess.com:** o algoritmo deles e onde o plano diverge;
- **lichess:** metodologia e calibração;
- **treinador neutro:** o que é melhor para quem aprende em ~700;
- **piloto:** calibração com 100 MB reais.

Todos deram o mesmo veredito: **bom com ajustes**.

**A premissa foi confirmada.** Três amostras independentes de novembro de 2026, com os filtros da primeira versão e as perdas no tempo incluídas, mediram `k/k₀` no blitz da faixa da partida:
- 0,49 (IC 0,43–0,57), revisor do lichess, faixa 1200–1399;
- 0,49, revisor do chess.com, faixa 1200–1300;
- 0,46 (IC 0,42–0,52), piloto, faixa 1150–1300, com 1.195 partidas.

`k` cresce com o rating. No piloto, em blitz: 0,29 (700), 0,39 (1000), 0,50 (1200), 0,59 (1500), 0,61 (1800), 0,70 (2100). Com o `k` do piloto, os três blunders do chess.com saíram exatos.

**O que mudou no documento por causa da revisão:**
- **Filtro de relógio** no lugar de decidir pelas perdas no tempo. Era o fator que mais pesava: −20% no blitz baixo e até 3× no bullet baixo.
- **Modelo suave por ritmo**, com mínimo contado em partidas, bootstrap por partida, quatro meses de dados, tabela de confiabilidade e validação do motor.
- **Conferência de rating alto corrigida:** perto de `k₀` só com o relógio filtrado, e com tolerância.
- **Método fixado antes de ver a partida.**
- **Um `k` por lado.**
- **Piso por material** e treinos com Erro objetivo que entrega material.
- **Perdeu condicionado à classe final do lance anterior.**
- **Explicações pela classe final.**
- **Interface:** saem os números de escalas diferentes lado a lado; a precisão ganha rótulo.

**Respostas do usuário às perguntas da revisão:**
1. Usar o filtro de relógio.
2. Ter o piso por material.
3. Manter o limite de blunder em 15.
4. Brilhante só com xeque ou captura.

## 13. Fora do escopo, para depois

- **Brilhante com ameaça** (de mate ou à dama): contar os Brilhantes contra o chess.com em 15–20 partidas do usuário antes de decidir. O treinador alertou para o excesso em posições já ganhas.
- **Precisão:** revisitar com a precisão do chess.com de 15–20 partidas.
- **Ótimo em retomadas óbvias:** hoje 9.Bxf6 e 25...Qxa5 (tomar a dama pendurada) saem como Ótimo, o que esvazia a classe.
- **Explicação de peão pendurado:** `hanging_piece` ignora peões, e `material_loss` exige ≥ 2.
- **Análise do relógio:** a exportação do chess.com traz `[%clk]`, e o tempo gasto nos lances críticos importa no 3+0.
- **Erros agrupados por tema:** por exemplo, a mesma pressão em e6/f7 perdida em 14.Rc1, 15.Bf4, 16.Ne5 e 18.Re1.
