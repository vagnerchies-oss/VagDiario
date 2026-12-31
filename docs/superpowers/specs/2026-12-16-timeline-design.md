# MeuDiario — Design da Timeline, Busca Rápida e Métricas Automáticas

**Data:** 2026-12-16  
**Abordagem escolhida:** Carregamento sob demanda de fotos com paginação incremental (`15` dias por página), mantendo texto e métricas 100% em memória.

## 1. Navegação
- A aba inferior **Aprendizados** passa a se chamar **Timeline** (ícone de linha do tempo/feed), mantendo 4 abas limpas no celular: `Diário`, `Timeline`, `Lugares`, `Ajustes`.
- A revisão rápida de *Aprendizados do Dia* passa a ser o filtro rápido **"Com Aprendizado"** dentro da própria **Timeline**.

## 2. Busca e Filtros
- **Busca por texto:** filtra dias cujo texto dos tópicos ou *Aprendizado do Dia* contenha a expressão (ignorando maiúsculas e acentos).
- **Filtro por data:** intervalo (`De` / `Até`) com calendário visual destacando os dias preenchidos.
- **Chips de filtro rápido:** `Com Fotos` e `Com Aprendizado` ativos por padrão (combinados com `OU`), além de `Com Categoria` opcional e seleção rápida por **Categoria** ou **`@Local`**.
- **Lembranças:** exibe no topo registros de *1 a 5 anos*, *6 meses* e *1 mês* atrás quando houver foto ou aprendizado na data.

## 3. Métricas Automáticas e Clicáveis
- Calculadas dinamicamente sobre os dias que correspondem ao filtro de busca/data atual:
  - Resumo geral: total de **dias registrados** e **fotos** no período.
  - Cards automáticos dos **`@Locais`** mais frequentes (contagem de dias únicos, ex.: *"10 dias em @CTG Trilha Serrana"*).
  - Cards automáticos das **Categorias** mais frequentes (contagem de dias únicos, ex.: *"18 dias com Exercício"*).
- **Interatividade:** tocar em qualquer card de métrica aplica (ou remove) o filtro daquele `@Local` ou `Categoria` na Timeline.

## 4. Cards da Timeline (Híbrido Diário + Feed)
- Ordenados do dia mais recente para o mais antigo, exibindo `15` dias por vez com botão **"Carregar mais"**.
- Cada card exibe:
  - **Cabeçalho:** data formatada, badges de categorias e `@Locais` do dia, e botão **"Editar"** (abre a data direto na aba `Diário`).
  - **Tópicos:** lista dos tópicos do dia com destaque visual nas tags `@Local`.
  - **Aprendizado do Dia:** bloco em destaque quando preenchido.
  - **Fotos do dia:** carregadas sob demanda do IndexedDB (`loadEncryptedPhotosByIds`) apenas para os cards visíveis, exibindo `TAG`, `Categoria` e `Observação` e abrindo em tela cheia ao tocar. IDs já tentados/ausentes são rastreados (`attemptedPhotoIds`) para evitar placeholders presos e cards em branco após exclusão.
