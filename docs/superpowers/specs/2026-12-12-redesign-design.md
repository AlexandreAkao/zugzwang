# Redesign do Zugzwang: sistema visual "Ardósia e cobre"

Data: 2026-12-12, revisado em 2026-12-13. Estado: aprovado pelo usuário em 2026-12-13, sem sequência de dias nem meta diária. Um revisor independente leu o documento contra o código; as decisões tomadas a partir dessa leitura estão marcadas como "decisão minha" e podem ser revertidas.

Os adendos da auditoria de 2026-12-14 são posteriores à aprovação do usuário. As novas escolhas estão marcadas como "decisão do assistente".
O foco das confirmações, o aviso de falha ao gravar dados e a inclusão de `DataSection` no diálogo "Seus dados" entram em paralelo ao redesign.

## 1. Intenção e porquê

O Zugzwang funciona bem: aberturas com repetição espaçada, táticas, partidas contra o Stockfish, revisão com classes de lance e insights, tudo no navegador. A interface, porém, parece template: zinc com verde esmeralda, cada bloco dentro de um card com borda, emoji no lugar de ícones, seis seções soltas no topo e uma Home que dá boas-vindas para sempre em vez de dizer o que treinar hoje.

Este redesign cria um sistema visual próprio, uma navegação coerente no desktop e no celular, um layout único para as telas de tabuleiro e uma Home orientada ao dia. Não muda funcionalidades, regras de xadrez, motor, rotas nem dados salvos.

Identidade escolhida pelo usuário em 2026-12-12 entre três mockups: **B, "Ardósia e cobre"**. Cinzas quentes, acento cobre reservado para ação, sucesso e erro com cores próprias, tema claro e escuro.

## 2. Objetivos

1. Tokens semânticos de cor, tipografia e espaçamento, com tema claro e escuro.
2. Conjunto de componentes reutilizado por todas as telas: botão, botão de ícone, card, abas, controle segmentado, select, checkbox e radio, diálogo, toast, estado vazio, tile de estatística, barra de progresso, badge.
3. Layout compartilhado `BoardWorkspace` para as seis telas com tabuleiro: Táticas, Jogar, Análise, Revisão de partida, Estudo e Treino de abertura, Treinar meus erros.
4. Navegação: barra lateral fina no desktop, barra inferior de abas no celular.
5. Home vira "Hoje": fila do dia agregando o que já existe, estatísticas e últimas partidas.
6. Corrigir os defeitos visuais levantados na auditoria: coordenadas do tabuleiro, fonte não carregada, controles nativos sem estilo, watermark recortado, vão morto ao lado do tabuleiro, contraste baixo, emoji.

## 3. Não-objetivos

- Não unificar os três modelos de repetição espaçada (linhas de abertura, erros das partidas, táticas). "Hoje" apenas agrega e aponta para cada treinador.
- Não mudar URLs, chaves do localStorage, formato de backup, motor, classificação de lances, SRS ou rating.
- Não criar onboarding em assistente de vários passos nem PWA. Fica para uma fase futura.
- Não trocar a biblioteca de tabuleiro (react-chessboard v5) nem o conjunto de peças.
- Não nomear cada peça para leitores de tela nem traduzir as instruções de arrastar, salvo se a biblioteca oferecer essa opção. (auditoria de 2026-12-14: decisão do assistente)
- Não redesenhar o conteúdo dos cursos nem os textos explicativos, só a apresentação.
- Não criar sequência de dias, meta diária de táticas, estimativa de tempo nem variação semanal de rating. Esses elementos apareciam no mockup B só como ilustração; exigiriam um registro de atividade novo gravado pelos três treinadores e ficam para uma fase futura. (decisão minha)

## 4. Anti-objetivos

- Virar um clone do chess.com ou do Lichess.
- Perder densidade de informação. O usuário é um estudante que quer dados na tela, não seções de marketing.
- Regredir em acessibilidade. Hoje há rótulos nos tabuleiros, na barra de avaliação, no gráfico e na navegação. Os controles têm navegação por teclado. Para quem usa leitor de tela, as peças aparecem como botões sem nome e as instruções de arrastar estão só em inglês.
- Tema claro feito por inversão, com contraste ruim ou tabuleiro apagado.
- Quebrar a suíte de testes sem atualizar os testes junto.

## 5. Restrições

- Stack atual: React 19, Vite 8, TypeScript estrito, Tailwind CSS v4 com `@theme`, react-router 7, react-chessboard v5, chess.js, Vitest com Testing Library, i18n próprio pt-BR/en com `messages.ts` por feature.
- Tudo roda no cliente, sem servidor. Fontes e ícones precisam ser empacotados, nunca carregados de CDN.
- As figurinas de lances dependem do `@font-face` "Chess Figurines" com `unicode-range`; ele se mantém no topo da pilha de fontes.
- Há 7 arquivos de teste de UI que consultam papéis, textos e 11 `data-testid`. Os testids existentes se mantêm. Textos mudam só onde o emoji sai e nas mensagens e ações previstas na auditoria.
- Há 5 usos de `window.confirm` (reset de abertura, desistir, abandonar partida, apagar partida, importar backup). Eles viram diálogo; os testes correspondentes passam a interagir com o diálogo.
- O bundle da interface deve crescer pouco. Fonte variável, um pacote de ícones com tree-shaking e, no máximo, primitivos acessíveis sem estilo para diálogo e abas.

## 6. Abordagens consideradas

**Escopo**

1. Polimento dentro da identidade atual. Corrige bugs e hierarquia em um ou dois dias. Rejeitado: o usuário quer mais personalidade do que o zinc com esmeralda entrega.
2. **Redesign de sistema (escolhido).** Nova identidade, tokens, componentes, layout compartilhado, nova navegação e Home "Hoje". Uma a duas semanas em fases.
3. Reestruturar o produto: além do item 2, nova arquitetura de informação em quatro áreas, onboarding guiado, unificação das filas de repetição e PWA. Adiado por mexer em rotas, dados e testes. Os itens baratos dele, Home "Hoje" e abas no celular, entraram no item 2.

**Identidade** (mockups em `.superpowers/brainstorm/82791-1797130098/content/identidade-visual.html`)

- A. Esmeralda refinada: manter a marca e corrigir. Sensação de ferramenta técnica e discreta.
- **B. Ardósia e cobre (escolhida):** cinzas quentes, cobre para ação, estados com cores próprias, claro e escuro.
- C. Clube de xadrez: marfim, verde profundo, títulos em serifa. Mais editorial, risco de parecer antiquado.

## 7. Decisões de design

### 7.1 Tokens

Definidos em `src/index.css` dentro de `@theme`, apontando para variáveis CSS que mudam por tema. Os componentes usam só os nomes semânticos, então quase nenhum precisa de variante `dark:`.

| Token | Escuro | Claro | Uso |
| --- | --- | --- | --- |
| bg | #141517 | #f3efe8 | fundo da página |
| surface | #1b1d21 | #ffffff | cards, painéis, barra lateral |
| surface-2 | #25282d | #ece7df | áreas internas, hover, trilhas de progresso |
| border | #2e3238 | #ddd6cb | bordas padrão |
| border-strong | #3b4047 | #c9c1b4 | foco de inputs, divisores de ênfase |
| fg | #ece8e1 | #1b1a18 | texto principal |
| fg-muted | #9a948b | #6b655d | texto secundário (mínimo 4,5:1 sobre bg) |
| fg-subtle | #6f6a62 | #8a847b | só para texto decorativo ou de 14px para cima |
| accent | #e08a3c | #c8702a | ação primária, links, aba ativa, seta do usuário |
| accent-hover | #eb9a52 | #b4621f | hover do primário |
| accent-fg | #1f1206 | #1f1206 | texto sobre o acento (claro corrigido: #fff8f0 dava 3,4:1) |
| accent-text | #e08a3c | #9c4f12 | acento usado como texto: links, aba ativa, contagens (no claro, #c8702a dá 3,2:1 sobre o fundo) |
| accent-soft | 14% de accent | 14% de accent | fundos de seleção e destaque |
| success | #5cc48a | #257446 | acerto, vitória, "em dia" (claro corrigido: #2f8a57 dava 3,8:1) |
| danger | #e5564f | #c23b34 | erro, derrota, desistir |
| warning | #e0b04a | #8a5a0b | "aprendendo", atenção (claro corrigido: #a66f12 dava 3,7:1) |
| info | #6aa6e8 | #2f6fa8 | lado do oponente, "para revisar" |

Cada cor de estado tem uma variante `-soft` a 14% para fundos de caixas de feedback.

Os valores do tema claro marcados como corrigidos foram ajustados em 2026-12-13 depois de calcular o contraste WCAG; um teste automatizado (`src/tokens.test.ts`) garante 4,5:1 para fg, fg-muted, accent-text e as quatro cores de estado sobre o fundo, e para accent-fg sobre accent, nos dois temas. (decisão minha)

Tabuleiro: `board-light` #dcd3c4 / #e9e1d2, `board-dark` #8a7d70 / #9a8b79, `board-last-move` acento a 42%, `board-selected` acento a 30%, `board-hint` acento sólido como anel interno, `board-check` radial vermelho (mantido). As coordenadas usam a cor da casa oposta, nunca o padrão marrom da biblioteca.

Classes de lance mantêm a paleta de `labels.ts` (livro, brilhante, ótimo, melhor, excelente, bom, imprecisão, erro, falha, erro grave, forçado). O builder confere que os tons continuam legíveis sobre o fundo claro e ajusta o texto sobre badges coloridos.

Raio: 6px em botões e inputs, 10px em cards, 999px em pílulas. Sombra só no tabuleiro e em diálogos. Espaçamento na escala do Tailwind, com 16px entre cards e 24px entre seções.

### 7.2 Tema

- Três estados: sistema, claro, escuro. Padrão: sistema.
- Persistido em `settings:theme` (chave nova, aditiva, entra no backup como qualquer `zugzwang:*`).
- Aplicado como `data-theme` no elemento `html` por um script inline no `index.html` antes da primeira pintura, para não piscar. `color-scheme` e `meta theme-color` acompanham.
- Alternância no rodapé da barra lateral e no menu "Mais" do celular, ao lado de PT | EN.

### 7.3 Tipografia

- Inter Variable empacotada no projeto (pacote fontsource ou arquivo woff2 em `public/fonts`; o builder escolhe e confirma a licença). A pilha vira "Chess Figurines", Inter Variable, system-ui.
- Interface em 14px com entrelinha 1,5. Textos de leitura (descrições de abertura, ideias, comentários) em 15px.
- Título de página 24px semibold com tracking leve negativo. Título de seção 15px semibold em caixa normal. Caixa alta só em rótulos de estatística, 11px.
- Mono só para FEN, PGN e linhas cruas. Lances usam a fonte do texto com figurinas e `tabular-nums` para números.

### 7.4 Ícones

- Um pacote de ícones de traço (Lucide) com tree-shaking. 16px dentro de botões e na lateral, 20px na barra inferior.
- Mapa inicial: Hoje = sol, Aberturas = livro aberto, Táticas = alvo, Jogar = espadas, Análise = microscópio, Partidas = histórico, Dica = lâmpada, Ver solução = olho, Pular = avançar, Virar = setas verticais, navegação de lances = chevrons, Apagar = lixeira, Importar = download, Exportar = upload, Analisar no tabuleiro = link externo.
- Todo emoji sai das strings de `messages.ts` (alvo, lâmpada, livro, festa, documento, cérebro, lupa, fogo, lixeira). Figurinas e os símbolos ♔ ♚ do `SideBadge` ficam, porque são conteúdo.
- Os símbolos de classe de lance em `labels.ts` (`CLASS_SYMBOL`) perdem os dois emoji: teórico vira o ícone de livro aberto e excelente vira o ícone de joinha, ambos do mesmo pacote. Um componente `ClassGlyph` renderiza texto (!!, !, ★, ✓, ?!, ?, ✗, ??, □) ou ícone conforme a classe, e `SquareBadge.icon` passa a aceitar um nó React. Isso entra na fase 2, junto com o tabuleiro, e não na passagem de emoji da fase 4. (decisão minha)

### 7.5 Componentes (`src/components/ui/`)

- **Button**: variantes primary (acento), secondary (surface-2 com borda), ghost, danger, link. Tamanhos sm 32px e md 40px. Prop `icon` à esquerda, estado `loading` com spinner, anel de foco visível no acento.
- **IconButton**: quadrado, com `aria-label` obrigatório.
- **Card**: uma borda só. Props `title` (15px, caixa normal), `description`, `actions`, `padding` sm ou md. Variante `inset` (surface-2, sem borda) para listas aninhadas. Regra: card dentro de card não existe; dentro usa-se `inset` ou divisores.
- **PageHeader**: título, subtítulo, ações, link de voltar opcional. No celular as ações quebram abaixo do título.
- **Tabs**: estilo sublinhado para abas de página (Revisão) e estilo segmentado para abas de painel. Acessíveis por teclado (setas, Home, End).
- **SegmentedControl**: dificuldade, filtros Todas/Brancas/Pretas, cor em Jogar.
- **Select**: elemento `select` nativo com `appearance: none`, chevron próprio e `color-scheme` coerente com o tema. Mantém o comportamento nativo no celular.
- **Checkbox e Radio**: inputs nativos com aparência própria via tokens, estado indeterminado no checkbox (árvore de variações).
- **Dialog**: substitui os cinco `window.confirm`. Foco preso, Esc fecha, botão destrutivo em danger. Um primitivo acessível sem estilo pode ser usado; o builder confirma compatibilidade com React 19.
  - Confirmação destrutiva (danger) abre com foco em "Cancelar". Nas demais, o foco inicial fica no botão de confirmar. (auditoria de 2026-12-14: decisão do assistente)
- **Toast**: região `aria-live` no rodapé, um toast por vez, some em 4s. Só para confirmações curtas: copiado, exportado, partida apagada, dados apagados, backup restaurado. Não existe variante persistente de toast. O relatório de importação continua como card. (escopo: decisão minha)
  - Quando há um controle na tela, o erro continua inline ao lado dele, como `FeedbackBox` em danger com `role="alert"`. Vale para backup rejeitado, FEN ou PGN inválido e erros na importação de partidas.
  - Se falhar uma gravação no armazenamento do navegador, inclusive por falta de espaço, o `AppShell` mostra um banner persistente com `role="alert"` e atalho para "Seus dados". O app salva o progresso do treino e as estatísticas mesmo sem um controle na tela. (auditoria de 2026-12-14: decisão do assistente)
- **EmptyState**: ícone, título, texto, ação primária e secundária. Usado na Home sem partidas, em Minhas partidas, Onde estou errando, Treinar meus erros, Táticas sem problemas, fila de revisão vazia.
- **Stat**: valor, rótulo, tom (success, danger, neutro) e dica. Substitui os três tiles diferentes de Home, Táticas e Revisão.
- **ProgressBar**: substitui as três barras atuais (aberturas, home, insights), com cor por tom.
- **Badge**: status de linha, resultado de partida, lado, origem da partida.
- **FeedbackBox**: caixa de acerto, erro, informação e neutra com fundo `-soft` e barra lateral colorida de 3px. Substitui `CommentBox` e as caixas vermelhas cheias do treino.

Os componentes atuais `Button`, `Card`, `PageHeader` e `Spinner` mantêm a API para não quebrar imports; ganham o visual novo e as props novas.

### 7.6 Navegação e AppShell

**Desktop, 1024px ou mais.** Barra lateral fixa de 72px à esquerda: logo (cavalo atual sobre fundo cobre), seis itens com ícone e rótulo de 11px (Hoje, Aberturas, Táticas, Jogar, Análise, Partidas), e no rodapé o botão de som dos lances, a alternância de tema e PT | EN. (auditoria de 2026-12-14: decisão do assistente) Conteúdo com largura máxima de 1280px e 24px de respiro.

**Celular e tablet, abaixo de 1024px.** Barra superior de 52px com logo e título da página, e botão "Mais" que abre uma folha com Análise, botão de som dos lances, idioma, tema e Seus dados. (auditoria de 2026-12-14: decisão do assistente) Barra inferior fixa com cinco abas: Hoje, Aberturas, Táticas, Jogar, Partidas, respeitando a área segura. Análise continua acessível por todos os links "Analisar no tabuleiro".

**Partidas (Revisão).** `ReviewPage` passa a ter um único `PageHeader` "Partidas" com as quatro abas sublinhadas logo abaixo (Minhas partidas, Importar, Onde estou errando, Treinar meus erros). As quatro views perdem seus `PageHeader` próprios: a ação primária de cada uma (Importar partidas, Treinar N erros) vai para o slot de ações do cabeçalho e muda com a aba; o subtítulo de cada view vira uma linha de descrição no topo do corpo da aba. No celular as abas rolam na horizontal com sombra indicando continuação. A revisão de uma partida (`/review/game/:id`) sai do conjunto de abas e vira página própria: `PageHeader` com link de voltar para Minhas partidas, título com jogadores e resultado, e o `BoardWorkspace` abaixo, para sobrar altura para o tabuleiro no celular. O item "Partidas" da lateral e da barra inferior continua ativo em toda `/review/*`. (estrutura: decisão minha)

**Rodapé** da página some. A frase sobre dados locais e licença do Stockfish vai para o diálogo "Seus dados" e para o menu "Mais".

### 7.7 BoardWorkspace

Componente de layout com quatro áreas: coluna do tabuleiro, linha de retorno, painel e barra de ações.

- **Desktop.** Grid com duas colunas: tabuleiro `minmax(0, 640px)` e painel `minmax(320px, 440px)`, centralizadas no container com 24px de intervalo. O lado do tabuleiro é `clamp(320px, 100vh - reservado, 640px)`, calculado em `src/components/boardLayout.ts`: o reservado soma 220px de moldura, mais 52px quando há etiquetas de jogador e a altura (`extraHeight`) que a página cede ao próprio conteúdo. Numa janela baixa a página rola em vez de encolher o tabuleiro abaixo de 320px. (fase 2: decisão do assistente) O painel cresce até 440px em vez de deixar vão vazio.
- **Coluna do tabuleiro.** Barra de avaliação opcional à esquerda, etiquetas de jogador acima e abaixo (Jogar), tabuleiro, e barra de controles abaixo: navegação de lances, virar, ações extras da página.
- **Painel.** Abas segmentadas no topo, corpo rolável, área de ações fixa no rodapé do painel quando a página tem ações primárias.
- **Linha de retorno.** Mostra o veredito do lance. No desktop fica visível sem rolar o painel. No celular fica logo abaixo do tabuleiro, junto da barra de ações. (auditoria de 2026-12-14: decisão do assistente)
- **Celular.** Tabuleiro em largura total, linha de retorno e barra de ações grudada logo abaixo, com fundo surface e borda superior. Só depois vêm as seções do painel empilhadas, cada uma como card. Nenhum card fica entre o tabuleiro e a linha de retorno, nem mesmo o de estatísticas, resumo ou progresso da sessão.

Em 390×844, o tabuleiro e a primeira linha do retorno ficam visíveis juntos, sem rolar a página.
Vale para Táticas (referência), Treino de abertura, Treinar meus erros e Revisão de partida. (auditoria de 2026-12-14: decisão do assistente)

**Contrato de erro** (auditoria de 2026-12-14: decisão do assistente)

Vale para Táticas, Treino de abertura e Treinar meus erros.

1. Enquanto o motor confere o lance, a posição jogada fica no tabuleiro. A linha de retorno avisa que o lance está em análise.
2. Se o lance estiver errado, a linha de retorno mostra um `FeedbackBox` em danger com o lance jogado e o motivo, quando disponível. A tentativa fica marcada no tabuleiro em danger, na mesma cor da seta de erro (§7.9).
3. O tabuleiro volta sozinho à posição a resolver e já aceita outro lance. Não é preciso clicar em "Tentar de novo". Com `prefers-reduced-motion`, a volta é sem animação.
4. "Dica" e "Ver solução" continuam ações explícitas. O erro por si só nunca revela a solução, nem no texto nem nas setas.
5. O contrato só muda a interação e a apresentação. Cada treinador mantém suas regras de pontuação e de agendamento das revisões (§3).

Mapeamento das abas por página:

| Página | Abas do painel |
| --- | --- |
| Táticas | Problema, Desempenho, Filtros |
| Jogar (partida) | Partida (status e ações), Lances |
| Jogar (configuração) | painel único "Nova partida" com cor e nível |
| Análise | Motor, Lances, Carregar |
| Revisão de partida | Lance, Lances, Resumo |
| Estudo de abertura | Jogada (escolhas e comentário), Lances |
| Treino de abertura | Treino, Linha |
| Treinar meus erros | Problema |

Na Revisão de partida o gráfico de avaliação fica abaixo da linha de retorno e da barra de ações no celular. No desktop fica sob o tabuleiro. A barra de análise com progresso vira uma faixa fina acima do workspace.

### 7.8 Home "Hoje"

- Título "Hoje" com a data por extenso no idioma ativo. Sem o texto de boas-vindas.
- **Card "Treino do dia"** com barra lateral cobre. Lista três linhas, cada uma com contagem e link: linhas de abertura vencendo (`/openings/review`), erros das partidas para refazer (`/review/train`), táticas com rating e sequência atual (`/tactics`). Botão primário "Começar treino" abre a primeira fila não vazia nessa ordem. Linhas com contagem zero aparecem em muted com texto "em dia". O card mostra só o que os dados atuais sustentam: sem sequência de dias, meta diária ou estimativa de tempo (ver não-objetivos).
- **Três Stats**: precisão média nas partidas revisadas, rating tático com sequência, erros graves por partida em danger quando acima de 1.
- **Duas colunas**: "Últimas partidas" (lista atual, com badge de resultado e origem) e "Onde estou errando" (principal ponto fraco, barras por fase vindas dos insights e link "Treinar este tema"). Quando não há partidas revisadas, a segunda coluna vira EmptyState apontando para importar.
- **Primeiro acesso.** Sem partidas, sem progresso de abertura e sem táticas jogadas, o card do treino dá lugar a "Comece por aqui": três ações lado a lado, importar partidas, jogar contra o Stockfish, aprender a primeira linha.
- **Seus dados.** Desde 2026-12-14, o diálogo aberto pelo rodapé da barra lateral e pelo menu "Mais" já contém `DataSection` para exportar e restaurar backup e exportar partidas. Na fase 4 só sai a cópia da Home. (auditoria de 2026-12-14: decisão do assistente)

### 7.9 Ajustes por tela

- **Catálogo de aberturas.** Progresso e "para revisar hoje" viram dois Stats numa linha; busca e filtro segmentado na mesma linha; cards de abertura com uma borda, badge de lado, barra de progresso e contagem de vencidas em info.
- **Detalhe da abertura.** Sobre, ideias e armadilhas em uma coluna com divisores em vez de três cards; árvore de variações como lista indentada com linha-guia, status em badge, ações em link de ícone. Armadilhas em itens recolhíveis com o tabuleiro aberto por demanda.
- **Estudo e Treino.** Usam o `BoardWorkspace`. Setas: usuário em acento, oponente em info, lance correto em success, errado em danger. Caixas de comentário em `FeedbackBox`.
- **Táticas.** Desempenho por tema com `ProgressBar` colorida por tom. Rodapé de fonte dos puzzles vai para o painel Filtros.
- **Jogar.** Configuração com `SegmentedControl` de cor e grid de níveis como cards selecionáveis; na partida, status e ações na aba Partida, lista de lances na aba Lances; fim de partida como `FeedbackBox` grande com as três ações.
- **Análise.** Linhas do motor com barra lateral colorida por linha, pontuação em badge; lista de lances com ícone de classe discreto, sem emoji de livro em cada lance (lances de livro ganham só o símbolo pequeno em muted); legenda de classes recolhível.
- **Minhas partidas.** Tabela no desktop, lista de cards no celular; seletor de cor jogada como `Select` pequeno; apagar via `Dialog`.
- **Importar.** Três cards lado a lado no desktop, empilhados no celular; relatório como card com lista.
- **Onde estou errando.** Ponto fraco principal em card com barra lateral danger; Stats em uma linha; gráficos existentes recebem as cores dos tokens; piores posições em cards com tabuleiro pequeno e uma borda.
- **Revisão de partida.** No celular, o veredito do lance atual vem antes do resumo da partida. (auditoria de 2026-12-14: decisão do assistente)
- **Treino de abertura.** O aviso de linha concluída e o erro de lance aparecem na linha de retorno, antes do card "Treino" no celular. (auditoria de 2026-12-14: decisão do assistente)
- **Treinar meus erros.** Usa o `BoardWorkspace`. No desktop, Stats em linha. No celular, os Stats ficam abaixo do tabuleiro e da linha de retorno ou numa linha compacta que não empurra o tabuleiro para baixo. (auditoria de 2026-12-14: decisão do assistente)
- **Página 404** com `EmptyState`.

### 7.10 Microinterações e acessibilidade

- Transições de cor de 150ms; `prefers-reduced-motion` desliga animações do tabuleiro e de toasts.
- Anel de foco visível em todo controle, no acento, 2px fora.
- Contraste mínimo 4,5:1 para texto até 14px e 3:1 para texto maior e ícones, nos dois temas.
- Todo tabuleiro mantém um nome acessível. A barra de avaliação, o gráfico e a navegação mantêm seus rótulos.
- **Linha de retorno.** É uma região viva do `BoardWorkspace` com `aria-live="polite"`. Faz três anúncios no idioma ativo. (auditoria de 2026-12-14: decisão do assistente)
  - Lance do oponente ou do bot em SAN.
  - Veredito do lance do usuário.
  - De quem é a vez.
- **Tabuleiro só de leitura.** Não acrescenta nenhuma parada de Tab nem expõe papéis interativos. (auditoria de 2026-12-14: decisão do assistente)
  - Em `Board`, o builder pode aplicar `inert` ao container do tabuleiro. Como `inert` também tira o conteúdo da árvore de acessibilidade, o nome fica num elemento externo que envolve o container, com `role="img"` e `aria-label`.
  - O builder pode usar outro mecanismo com o mesmo resultado.

Jogar lances com leitor de tela depende do que react-chessboard e dnd-kit expõem.
O react-chessboard v5 não oferece opção para nomear cada peça ou traduzir as instruções de arrastar do dnd-kit. Esses dois ajustes ficam fora do redesign enquanto a biblioteca não oferecer essa opção (§3).

## 8. Fases de entrega

1. **Fundamentos.** Tokens e temas, fonte, ícones, componentes de `src/components/ui/`, AppShell com barra lateral e barra inferior, cores e coordenadas do tabuleiro, diálogo e toast. As páginas continuam funcionando com a marcação antiga sobre os tokens novos.
2. **BoardWorkspace**, `ClassGlyph` e badge de casa com ícone, e migração de Táticas, Jogar e Análise.
   - `BoardWorkspace` entrega a linha de retorno, a região viva e o contrato de erro. `Board` aplica a regra de tabuleiro só de leitura. A migração aplica essas regras nas três telas, com o contrato de erro só em Táticas. (auditoria de 2026-12-14: decisão do assistente)
3. **Revisão** (partidas, importar, revisão de partida, insights, treinar erros) e **Aberturas** (catálogo, detalhe, estudo, treino, fila).
   - Revisão de partida, Treino de abertura e Treinar meus erros recebem as mesmas regras da fase 2. O contrato de erro vale para os dois treinadores. (auditoria de 2026-12-14: decisão do assistente)
4. **Home "Hoje"**, estados vazios, remoção dos emoji e revisão de textos nos dois idiomas.
   - O diálogo "Seus dados" já contém `DataSection` desde 2026-12-14. Só falta retirar a seção da Home.
5. **Qualidade.** Testes atualizados, lint, build, capturas nos dois temas em 390, 768, 1024 e 1440px, checagem de contraste e teclado.

Cada fase termina com `pnpm test`, `pnpm lint` e `pnpm build` passando.

## 9. O que fica para o builder

- Ícone exato por ação dentro do pacote escolhido, e o pacote exato da fonte.
- Usar ou não um primitivo acessível sem estilo para Dialog e Tabs, desde que foco, Esc e teclado funcionem.
- Assinatura de props do `BoardWorkspace` (slots para tabuleiro, controles, linha de retorno, painel, barra de ações).
- Estrutura interna das pastas em `src/components/ui/`.
- Ordem das tarefas dentro de cada fase e a estratégia para atualizar os testes que dependem de `window.confirm` e dos textos com emoji.
- Detalhes de espaçamento e tamanhos intermediários não listados aqui.

## 10. Verificação de aceite

- `pnpm test`, `pnpm lint` e `pnpm build` passam.
- `grep` por emoji em `src/**/messages.ts` e em `src/features/review/labels.ts`, e por `window.confirm` em `src/**/*.tsx`, retorna vazio.
- Capturas de Hoje, Aberturas, Táticas, Jogar, Análise e Revisão de partida nos dois temas e nas quatro larguras, sem vão morto ao lado do tabuleiro e sem texto cortado.
- Em 390×844, quatro capturas mostram o tabuleiro e a primeira linha do retorno juntos, sem rolar a página.
  - Em Táticas, Treino de abertura e Treinar meus erros, capturar logo após um lance errado, assim que sair o veredito.
  - Na Revisão de partida, selecionar um lance já classificado e capturar o veredito.
- Nos três treinadores, o lance errado segue o mesmo contrato de erro (§7.7). O tabuleiro volta sozinho e aceita nova tentativa sem revelar a solução.
- Tab nunca para dentro de um tabuleiro só de leitura.
- O leitor de tela anuncia o veredito pela região viva no idioma ativo, tanto em pt-BR quanto em inglês.
- Coordenadas do tabuleiro na cor da casa oposta nos dois temas.
- Navegação completa por teclado na barra lateral, nas abas e nos diálogos.
- Troca de tema sem piscar no carregamento e persistida entre visitas.
