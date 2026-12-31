# MeuDiario

Diário pessoal *mobile-first* 100% local, criptografado e gratuito (PWA), projetado para uso no celular com exportação para **Power BI** e **Google My Maps**.

## Funcionalidades
- **Caixa única contínua por data:** escreva tópicos sem ordem cronológica; cada linha exibe marcador visual `•` e vira um tópico individual no banco local.
- **Edição de dias passados:** navegue pelo calendário visual com destaque nos dias preenchidos (formato `qua, 16/12/2026`) para inserir ou editar registros.
- **Atalhos e gerenciamento de categorias:** barra rápida com `+ Filme`, `+ Série`, `+ Livro`, `+ Festa`, `+ Futebol`, `+ Ensaio`, `+ Trabalho`, `+ Academia` e `+ Exercício` (tag `[Categoria]` inserível no início ou no meio da frase), com cadastro/remoção em **Ajustes** preservando o histórico em tópicos e fotos antigas.
- **Timeline, lembranças e métricas automáticas:** aba dedicada com filtros **`Com Fotos`** e **`Com Aprendizado`** ativos por padrão (e **`Com Categoria`** opcional), busca por descrição, intervalo de datas (`De` / `Até` com calendário destacado), lembranças (*1–5 anos*, *6 meses*, *1 mês* atrás quando houver foto ou aprendizado), carregamento sob demanda das fotos (sem cards em branco após exclusão) e cards clicáveis de métricas automáticas (ex.: *"10 dias em @CTG"*, *"18 dias com Exercício"*).
- **Aprendizado do Dia:** campo secundário dedicado para registrar insights ou fatos marcantes.
- **Fotos do dia (1 a 3):** anexo com compressão automática no navegador (máx. `1280px`, JPEG), campo de **TAG (`@Local`)**, **Categoria** e **Observação**, modal de confirmação antes da exclusão e armazenamento criptografado separado no IndexedDB (`photos`) para manter digitação e busca instantâneas.
- **Lugares e ordenação por uso recente:** lista de locais cadastrados ordenada automaticamente do mais recentemente utilizado para o mais antigo (`lastUsedAt`, atualizada a cada uso da TAG em tópicos ou fotos), contabilizando tanto tópicos de texto quanto fotos vinculadas pela TAG (também refletidas nas exportações KML e CSV).
- **Busca global e dias preenchidos:** modal de busca por palavra, categoria, `@local` ou data, exibindo todos os dias com anotações, contagem de tópicos e indicador de aprendizado.
- **Autocompletar e destaque de `@Local`:** `@` para locais em geral (com cidade e coordenadas no cadastro), destaque visual com borda lilás no editor, auto-cadastro ao finalizar com pontuação e sugestões de termos recorrentes do próprio histórico.
- **Coordenadas (Online OSM / Offline GPS):** cole links do Google Maps ou use **Buscar coordenadas (OSM / GPS)** — consulta o **OpenStreetMap** quando conectado à internet e recorre automaticamente ao **GPS do celular** quando offline, podendo editar o local a qualquer momento.
- **Segurança e criptografia local:**
  - Senha local (mínimo 8 caracteres) com PBKDF2 (`600.000` iterações, SHA-256) + AES-256-GCM com vinculação de contexto (`AAD` v2) via Web Crypto API no IndexedDB.
  - Bloqueio automático após 2 minutos em segundo plano ou 5 minutos de inatividade.
  - Lembrete de backup após 14 dias sem exportação, bloqueio de *pull-to-refresh* acidental, validação de URLs (`http:`/`https:`), limites de tamanho (50 MB para backups, 20 MB por foto com allowlist de MIME), validação estrita na restauração e Content Security Policy (CSP).
- **Exportações:**
  - **Power BI:** CSV (UTF-8 com BOM) e JSON (`meudiario-topicos-*`) com cada tópico individual (`topic_id`, `date`, `topic_order`, `category`, `text`, `learning_of_the_day`, `restaurants`, `cities`, `latitudes`, `longitudes`, `updated_at`).
  - **Google Maps:** KML e CSV (`meudiario-locais-*`) com pontos, coordenadas e datas para importar no Google My Maps.
  - **Backup:** arquivo `.json` criptografado (`meudiario-backup-*`, com opção de incluir ou não as fotos comprimidas) para restaurar em outro celular.

## Publicação gratuita no GitHub Pages
1. Crie um repositório **Público** no GitHub (ex.: `vagdiario` ou `meudiario`) e envie este projeto para a branch `main`.
2. No GitHub, vá em **Settings → Pages** e em **Build and deployment → Source** selecione **GitHub Actions**.
3. O workflow em `.github/workflows/deploy.yml` (Node.js 24) executará os testes, o build e publicará o PWA automaticamente.
4. No celular, abra a URL do GitHub Pages e toque em **"Adicionar à tela inicial"** / **"Instalar aplicativo"**.

## Stack e requisitos
- **React 19**, **TypeScript 7**, **Tailwind CSS 4**, **Vite 8** e **vite-plugin-pwa 2** (Node.js 24 no CI).
- **Testes:** Vitest 5 + Testing Library + `jsdom` 31 (`36` testes em `10` arquivos).
- **Ícones:** `lucide-react` 1.

## Comandos locais
```bash
npm install
npm test
npm run build
npm run dev
```
