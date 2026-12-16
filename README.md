# VagDiário

Diário pessoal *mobile-first* 100% local, criptografado e gratuito (PWA), projetado para uso no celular com exportação para **Power BI** e **Google My Maps**.

## Funcionalidades
- **Caixa única contínua por data:** escreva tópicos sem ordem cronológica; cada linha vira um tópico individual no banco local.
- **Edição de dias passados:** navegue para qualquer data no calendário para inserir ou editar registros.
- **Autocompletar local:** `@` para restaurantes, `#` para cidades e sugestões baseadas no seu próprio histórico.
- **Locais e coordenadas:** cole links do Google Maps ou busque via OpenStreetMap (gratuito) para salvar latitude/longitude.
- **Criptografia local:** senha local com PBKDF2 + AES-256-GCM (Web Crypto API) e armazenamento no IndexedDB.
- **Exportações:**
  - **Power BI:** CSV (UTF-8 com BOM) e JSON com cada tópico individual.
  - **Google Maps:** KML e CSV com pontos, coordenadas e datas para importar no Google My Maps.
  - **Backup:** arquivo `.json` criptografado para restaurar em outro celular.

## Publicação gratuita no GitHub Pages
1. Crie um repositório no GitHub (ex.: `vagdiario`) e envie este projeto para a branch `main`.
2. No GitHub, vá em **Settings → Pages** e em **Build and deployment → Source** selecione **GitHub Actions**.
3. O workflow em `.github/workflows/deploy.yml` fará o build, rodará os testes e publicará o PWA automaticamente.
4. No celular, abra a URL do GitHub Pages e toque em **"Adicionar à tela inicial"** / **"Instalar aplicativo"**.

## Comandos locais
```bash
npm install
npm test
npm run build
npm run dev
```
