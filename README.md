# MeuDiario

Diário pessoal *mobile-first* 100% local, criptografado e gratuito (PWA), projetado para uso no celular com exportação para **Power BI** e **Google My Maps**.

## Funcionalidades
- **Caixa única contínua por data:** escreva tópicos sem ordem cronológica; cada linha vira um tópico individual no banco local.
- **Edição de dias passados:** navegue para qualquer data no calendário para inserir ou editar registros.
- **Atalhos de categorias:** barra rápida com `+ Filme`, `+ Série`, `+ Livro`, `+ Festa`, `+ Futebol`, `+ Ensaio`, `+ Trabalho`, `+ Academia` e `+ Exercício` (tag `[Categoria]`), exportada como coluna `category` no Power BI.
- **Timeline e métricas automáticas:** aba dedicada estilo feed + diário com busca por descrição, intervalo de datas, filtros (`Com Fotos`, `Com Aprendizado`), carregamento sob demanda das fotos e cards clicáveis de métricas automáticas (ex.: *"10 dias em @CTG"*, *"18 dias com Exercício"*).
- **Aprendizado do Dia:** campo secundário dedicado para registrar insights ou fatos marcantes, revisitado pelo filtro rápido na **Timeline**.
- **Fotos do dia (1 a 3):** anexo com compressão automática no navegador (máx. `1280px`, JPEG) e armazenamento criptografado separado no IndexedDB (`photos`) para manter digitação e busca instantâneas.
- **Busca global e dias preenchidos:** modal de busca por palavra, categoria, `@local` ou data, exibindo todos os dias com anotações, contagem de tópicos e indicador de aprendizado.
- **Autocompletar local:** `@` para locais em geral (com cidade e coordenadas no cadastro do local) e sugestões de palavras/trechos recorrentes do próprio histórico.
- **Locais e coordenadas:** cole links do Google Maps ou busque via OpenStreetMap (gratuito) para salvar latitude/longitude.
- **Segurança e criptografia local:**
  - Senha local (mínimo 8 caracteres) com PBKDF2 (`120.000` iterações, SHA-256) + AES-256-GCM (Web Crypto API) no IndexedDB.
  - Bloqueio automático após 2 minutos em segundo plano ou 5 minutos de inatividade.
  - Lembrete discreto de backup, validação de URLs (`http:`/`https:`), validação de backup na restauração e Content Security Policy (CSP).
- **Exportações:**
  - **Power BI:** CSV (UTF-8 com BOM) e JSON com cada tópico individual (`topic_id`, `date`, `topic_order`, `category`, `text`, `learning_of_the_day`, `restaurants`, `cities`, `latitudes`, `longitudes`, `updated_at`).
  - **Google Maps:** KML e CSV com pontos, coordenadas e datas para importar no Google My Maps.
  - **Backup:** arquivo `.json` criptografado (com opção de incluir ou não as fotos comprimidas) para restaurar em outro celular.

## Publicação gratuita no GitHub Pages
1. Crie um repositório **Público** no GitHub (ex.: `meudiario`) e envie este projeto para a branch `main`.
2. No GitHub, vá em **Settings → Pages** e em **Build and deployment → Source** selecione **GitHub Actions**.
3. O workflow em `.github/workflows/deploy.yml` (Node.js 24) executará os testes, o build e publicará o PWA automaticamente.
4. No celular, abra a URL do GitHub Pages e toque em **"Adicionar à tela inicial"** / **"Instalar aplicativo"**.

## Comandos locais
```bash
npm install
npm test
npm run build
npm run dev
```
