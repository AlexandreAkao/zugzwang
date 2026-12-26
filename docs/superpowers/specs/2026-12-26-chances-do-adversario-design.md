# Chances que o adversário deu

Data: 2026-12-26. Estado: aprovado pelo usuário em 2026-12-26. Escolhas que ele não fez estão marcadas como "decisão do assistente" e podem ser revertidas.

## 1. Intenção e porquê

O índice de revisões guarda os erros dos dois lados, mas nenhuma tela lê os do adversário, e eles ocupam metade do índice. A primeira ideia era deixar de guardá-los. O usuário perguntou se dava para usá-los.

Dá: um erro sério do adversário é uma **chance** para quem joga. Saber quantas chances foram aproveitadas, e quais escapam, ensina mais do que só listar os próprios erros.

## 2. O que foi medido

| Medida | Valor | Base |
|---|---|---|
| Chances por jogador e partida | 1,85 | 839 partidas públicas 3+0 do Lichess, faixa ~550–850 do chess.com |
| Aproveitadas / devolvidas / no meio | 61% / 34% / 6% | mesma base, curva objetiva |
| Chances com as classes do app | 1,86 | 11 partidas, vistas dos dois lados (22 amostras) |
| Chances perdidas que já são exercício hoje | todas (0,45 de 0,45) | as mesmas 22 |
| Tamanho dos erros do adversário no índice | 4.522 de 9.574 caracteres por partida | as mesmas 22 |
| Tamanho do registro de chances | menos de 200 caracteres por lado | as mesmas 22 |

As 11 partidas são uma amostra pequena: servem para tamanho e desenho, não para prometer uma taxa. Só foi medida uma faixa de rating.

**Consequência:** o exercício "Puna o erro" não precisa de uma fila nova. A posição da chance perdida é a mesma do erro que o usuário já treina. O que falta é mostrar o lance do adversário e perguntar o que ele deixou.

## 3. Objetivos

1. **Placar de chances** em "Onde estou errando": quantas o adversário deu, quantas foram aproveitadas e que tipo mais escapa.
2. **Contexto no exercício:** quando o erro veio logo depois de um erro sério do adversário, o treino mostra esse lance e pergunta o que ele deixou.
3. **Treinar só as chances perdidas,** por tipo, a partir do placar.
4. **Índice menor:** sair de cerca de 440 para cerca de 680 partidas revisadas (estimativa), sem perder nada que alguma tela use.
5. **Partidas contra o bot fora das estatísticas** de "Onde estou errando" e do resumo de Hoje, que usa o mesmo cálculo (decisão do usuário para o ponto fraco; estender às estatísticas é decisão do assistente).

## 4. Não-objetivos

- Não mudar as classes, a curva por rating nem a precisão.
- Não mudar a fila diária, o limite de 10 novos por dia nem os intervalos.
- Não transformar em exercício as chances que o usuário **já aproveitou** (decisão do assistente: ele já achou o lance na partida).
- Não tirar as partidas contra o bot dos exercícios.
- Não mudar o formato do arquivo de backup.
- Rascunhos abandonados que ocupam espaço ficam para outro momento.

## 5. O que conta como chance

Uma chance existe quando as três condições valem:

1. O lance do adversário foi Erro, Perdeu ou Blunder.
2. Depois dele, a chance de vitória do usuário era de 60% ou mais na curva objetiva.
3. O usuário respondeu, e a resposta não era o único lance legal.

**Aproveitada:** a resposta não foi Erro, Perdeu nem Blunder. São as mesmas classes que a revisão mostra, então o placar nunca contradiz a tela da partida.

**Tipo,** tirado dos motivos já calculados para o lance do adversário:

| Tipo | Quando |
|---|---|
| Mate | permitiu mate |
| Peça ou material | deixou peça pendurada, perdeu material ou fez troca ruim |
| Outras | o resto; na amostra, 16 de 41 chances não tinham motivo nenhum |

## 6. Como aparece

"Onde estou errando", logo abaixo dos números gerais:

```
Erros do adversário
Você puniu 26 de 41 (63%)

Deixou passar 15
  Peça ou material   7   [Treinar]
  Mate               5   [Treinar]
  Outros             3   [Treinar]
```

- O cartão diz "erros do adversário" e "puniu", não "chances", porque "Chance perdida" já é o nome de uma classe de lance no app (decisão do assistente, depois da aprovação).
- Com menos de 5 chances, sem porcentagem: "Você puniu 3 de 4".
- Sem nenhuma chance, o cartão não aparece.
- O botão diz só "Treinar", sem número (decisão do assistente, na conferência): a fila inclui as partidas contra o bot, que o cartão não conta, e "6 [Treinar 7]" confundia.
- Se houver partidas contra o bot, uma linha no fim da tela: "3 partidas contra o Stockfish não entram aqui. Seus erros nelas continuam no treino."
- Só com partidas contra o bot, a tela mostra o estado vazio e explica o motivo.

Exercício de uma chance perdida:

```
O adversário jogou 18...♛e7.
O que esse lance deixou? Jogam as brancas.
```

O tabuleiro destaca o lance do adversário. O retorno, a dica e a solução continuam iguais. O endereço `/review/train?chance=mate|material|other` filtra a fila, como já acontece com `motif` e `phase`.

## 7. Caminhos considerados

| Caminho | Partidas que cabem | Prós e contras |
|---|---|---|
| **A. Trocar o registro do adversário pelo de chances** (recomendado) | ~680 | Placar e espaço de uma vez. Trocar a cor de uma partida exige refazer a entrada (seção 8). |
| B. Só acrescentar as chances | ~435 | O mais simples e sem migração, mas mantém metade do índice sem uso. |
| C. Calcular na hora, sem guardar | ~440 | Nada novo guardado, mas o placar perde as partidas cuja análise já foi despejada, o que começa perto de 150. |

## 8. Dados

`ReviewIndexEntry` ganha dois campos opcionais:

- `chances`: por cor, uma lista de `{ ply, kind, taken }`, em que `ply` é o lance do adversário. É guardada para as duas cores, porque é pequena e sobrevive à troca de cor.
- `mistakesOf`: a cor cujos erros a entrada guarda. Ausente significa as duas, como hoje.

Regras:

- **Cor conhecida:** guarda só os erros do usuário. **Cor desconhecida:** guarda os dois lados, como hoje.
- **O usuário troca a cor:** a entrada é refeita a partir da análise bruta. Se ela já foi despejada, a partida volta a aparecer como não revisada, em vez de mostrar números errados. A entrada continua guardada, sem uso, e voltar à cor anterior traz a revisão de volta (decisão do assistente, depois da revisão independente: removê-la perdia a revisão num clique errado).
- **Entrada danificada:** conta como não revisada e é refeita quando ainda há análise bruta.
- **O usuário define a cor que faltava:** a entrada só é reduzida, sem refazer nada.

**Revisões antigas.** Uma migração (versão 3 dos dados) converte cada entrada sem motor e sem refazer a revisão: os erros dos dois lados já trazem o lance, a classe, os motivos e a chance de vitória. Uma chance conta como aproveitada quando o usuário não tem erro sério no lance seguinte. A única diferença é a resposta forçada, que a entrada antiga não registra. Um backup antigo passa pela mesma migração ao ser restaurado.

## 9. Riscos

- **A migração apaga dados que não voltam sem reanálise.** Ela só remove os erros do adversário de partidas com cor conhecida e grava o índice numa única escrita: ou troca tudo, ou nada.
- **Taxa alta demais em posição ganha.** Com vantagem grande, muitos lances mantêm a classe boa. O texto diz "puniu", não "achou o melhor lance".
- **Os números de Hoje mudam** para quem joga contra o bot: precisão e erros por partida passam a contar só partidas contra pessoas.

## 10. Pronto quando

1. Numa partida de teste com três erros do adversário (um punido, um devolvido e um com menos de 60%), o placar mostra 1 de 2.
2. O exercício de uma chance perdida mostra o lance do adversário na tela e na região viva; um erro sem chance antes continua como hoje.
3. A migração de um índice com os dois lados dá o mesmo placar que a revisão refeita, fora respostas forçadas, e os exercícios e o progresso ficam iguais.
4. Trocar a cor com e sem análise guardada segue a seção 8.
5. Com 11 partidas reais, o índice fica abaixo de 5.700 caracteres por partida.
6. Português e inglês, celular e computador, tema claro e escuro, sem erro de contraste ou de teclado.

## 11. O que fica com quem implementa

Nomes internos, divisão dos arquivos e texto final das mensagens, dentro do tom das telas atuais.
