# VagDiário — Documento de Design

**Data:** 2026-12-16  
**Idioma da interface:** Português (pt-BR)

---

## 1. Intenção e Porquê

O **VagDiário** é um diário pessoal feito exclusivamente para uso no celular. A intenção é oferecer um espaço rápido, privado e sem fricção para registrar acontecimentos do dia a dia em uma caixa de texto grande, sem exigir ordem cronológica ou preenchimento de formulários, mas estruturando os registros por baixo dos panos (em tópicos individuais, datas, restaurantes e cidades) para gerar relatórios, alimentar uma base no Power BI e visualizar locais frequentados no Google Maps.

---

## 2. Objetivos, Não-Objetivos e Anti-Objetivos

### Objetivos
- Permitir escrita rápida no celular em uma **caixa de texto única e contínua** por data.
- Salvar cada parágrafo/item como um **tópico individual** vinculado à sua respectiva data (`YYYY-MM-DD`), sem exigir ordem cronológica de escrita ou leitura.
- Permitir inserir e editar entradas em **qualquer dia passado**.
- Oferecer **autocompletar 100% local** baseado no histórico do próprio usuário (restaurantes, cidades e termos/trechos frequentes).
- Vincular **restaurantes e cidades** aos tópicos, salvando **coordenadas (latitude/longitude) e datas** de visita.
- Gerar **relatórios no app** (por restaurante, cidade e período) e **exportar**:
  1. Tópicos individuais estruturados (CSV/JSON) para o **Power BI**.
  2. Pontos com coordenadas e datas (KML e CSV) para importar no **Google My Maps** e visualizar pontos agrupados / timeline no Google Maps.
  3. **Backup completo** restaurável para proteção contra troca de aparelho ou limpeza de cache.
- Proteger os dados com **autenticação e criptografia por senha local**.
- Ter **custo zero** de hospedagem, banco e APIs, com código versionado no **GitHub**.

### Não-Objetivos
- Sincronização automática em nuvem ou acesso multi-dispositivo em tempo real (decisão consciente pela simplicidade e custo zero 100% local).
- Uso de APIs pagas de IA ou APIs do Google Maps que exijam conta de faturamento/cartão de crédito.
- Experiência otimizada para desktop (o foco é 100% mobile, embora funcione em qualquer navegador).
- Recursos sociais, compartilhamento público ou múltiplos usuários.

### Anti-Objetivos
- Formulários pesados para cada tópico que quebrem a fluidez de escrever um diário rápido no celular.
- Armazenar texto do diário em texto plano no `localStorage` ou `IndexedDB` sem criptografia.
- Dependência de internet para abrir o app, escrever, usar o autocompletar ou consultar o histórico.

---

## 3. Restrições

- **Custo zero absoluto:** sem servidores pagos, sem bancos pagos e sem APIs que exijam cartão de crédito.
- **100% local no celular:** todos os dados residem no dispositivo do usuário (IndexedDB criptografado).
- **Uso exclusivo via celular:** layout *mobile-first*, legível com uma mão e confortável com teclado virtual aberto.
- **Privacidade:** descriptografia ocorre apenas em memória após o usuário informar a senha local.
- **Repositório GitHub:** código-fonte e publicação gratuita (GitHub Pages).

---

## 4. Abordagens Consideradas

1. **PWA em React + TypeScript (Vite) + IndexedDB criptografado (Web Crypto AES-GCM) no GitHub Pages *(Escolhida)***
   - *Como funciona:* Aplicação web estática compilada com Vite, publicada gratuitamente no GitHub Pages e instalável no celular como PWA (funciona offline). Dados são salvos no IndexedDB criptografados com AES-256-GCM via Web Crypto API nativa.
   - *Trade-offs:* Leve, rápida no celular, excelente ecossistema para editor com autocompletar inline (`@` / `#`) e exportadores CSV/KML. Exige que o usuário faça backup manual periódico caso troque de celular ou limpe os dados do navegador.

2. **PWA com SQLite em WebAssembly (SQL.js / wa-sqlite) + arquivo criptografado**
   - *Como funciona:* Roda um banco SQLite completo no navegador e criptografa o arquivo binário do banco.
   - *Trade-offs:* Permite SQL direto e exportação `.db`, mas tem carregamento inicial mais pesado no celular e maior complexidade para criptografar/salvar a cada digitação automática.

3. **HTML/CSS/JS puro (Vanilla JS sem build)**
   - *Como funciona:* Arquivos estáticos sem framework nem bundler.
   - *Trade-offs:* Dispensa etapa de build, mas dificulta a manutenção do parser de tópicos, do autocompletar inline e dos fluxos de estado conforme o app cresce.

**Por que a Opção 1 foi escolhida:** Oferece a melhor fluidez no celular, suporte sólido a PWA offline, facilidade para implementar o editor contínuo com autocompletar e custo zero no GitHub Pages.

---

## 5. Especificação Funcional e Arquitetura Decidida

### 5.1 Autenticação e Criptografia Local
- No primeiro acesso, o usuário define uma **senha local**.
- A senha nunca é salva em texto plano: um *salt* aleatório é gerado e uma chave AES-256-GCM é derivada via **PBKDF2** (Web Crypto API).
- Um registro verificador criptografado permite validar a senha nos acessos seguintes.
- Ao abrir o app (ou após bloqueio por inatividade/botão de bloquear), uma tela de desbloqueio pede a senha para carregar e descriptografar os dados em memória.
- Deve existir opção para alterar a senha (recriptografando os dados locais).

### 5.2 Tela Principal — Diário Contínuo por Data
- **Seletor de data no topo:** abre por padrão na data de hoje, com botões rápidos (dia anterior / próximo dia) e seletor de calendário para navegar para **qualquer dia passado** (para inserir ou editar registros fora de ordem). Indicadores visuais no calendário mostram dias que já possuem anotações.
- **Caixa de texto única e contínua:** ocupa a maior parte da tela, com salvamento automático (debounce curto) após parar de digitar.
- **Separação automática em tópicos:**
  - O usuário escreve livremente sem ordem cronológica.
  - Cada bloco separado por quebra de linha / parágrafo (ou item iniciado por `- ` / `* `, tratando linhas contínuas do mesmo parágrafo como um único tópico) é interpretado pelo parser como um **tópico individual** daquela data, mantendo a ordem em que aparece no texto (`topic_order`), mas sem exigir horário.
  - A edição posterior do texto na caixa atualiza os tópicos daquele dia no banco local.

### 5.3 Autocompletar Local Baseado no Histórico
- Enquanto digita na caixa contínua, o sistema oferece sugestões em um popover discreto acima/próximo ao texto (adaptado ao teclado do celular):
  - `@` abre sugestão de **restaurantes** já cadastrados (com opção rápida "+ Novo restaurante" se não existir).
  - `#` abre sugestão de **cidades** já cadastradas (com opção rápida "+ Nova cidade" se não existir).
  - Durante a digitação normal de palavras (ex.: a partir de 3 caracteres), sugere **termos e trechos recorrentes** extraídos do histórico local de tópicos do próprio usuário.
- Tudo indexado em memória após o desbloqueio, sem chamadas externas.

### 5.4 Restaurantes, Cidades e Coordenadas
- Cada lugar cadastrado armazena:
  - `id`, `name`, `type` (`restaurant` | `city`)
  - `cityId` / `cityName` (opcional para restaurantes)
  - `latitude`, `longitude` (opcionais na criação rápida, mas incentivados para o mapa/timeline)
  - `googleMapsUrl` (opcional)
- **Como capturar coordenadas sem custo:**
  1. O usuário pode **colar um link do Google Maps** (ex.: compartilhado do app do Google Maps), e o sistema extrai latitude/longitude da URL quando presentes.
  2. Quando estiver online, pode usar busca gratuita via **OpenStreetMap Nominatim** por nome/endereço.
  3. Ou preencher latitude/longitude manualmente.
- Os tópicos armazenam referências aos IDs dos restaurantes e cidades marcados no texto (`@Nome`, `#Cidade`).

### 5.5 Relatórios e Exportação (Power BI + Google Maps + Backup)
Uma aba/tela dedicada a **Lugares, Relatórios e Exportação** reúne:
1. **Relatório no app:** contagem de visitas e lista de tópicos/datas filtráveis por **cidade**, **restaurante** e **intervalo de datas**, além de botão direto para abrir qualquer local no app do Google Maps (`https://www.google.com/maps/search/?api=1&query=lat,lng`).
2. **Exportação para Power BI (tópicos individuais):**
   - Arquivo **CSV** (UTF-8 com BOM, delimitador compatível) e/ou **JSON**.
   - Cada linha representa **um tópico individual** com: `topic_id`, `date`, `topic_order`, `text`, `restaurants`, `cities`, `latitudes`, `longitudes`, `updated_at`.
3. **Exportação para Google Maps (timeline/pontos agrupados):**
   - Arquivo **KML** (e opção CSV) compatível com importação direta no **Google My Maps**, contendo os pontos com coordenadas, nome do local, cidade, datas de visita e resumo dos tópicos associados.
4. **Backup e Restauração:**
   - Exportar backup completo em arquivo `.json` (criptografado com a senha local, ou opção de exportar descriptografado com aviso explícito).
   - Importar backup para restaurar em outro celular ou navegador.

---

## 6. O que fica a cargo do implementador

- Escolha de biblioteca auxiliar de UI/ícones e estilização (ex.: Tailwind CSS + ícones leves).
- Configuração do `vite-plugin-pwa` (manifest, ícones, service worker offline) e workflow de deploy no **GitHub Actions -> GitHub Pages**.
- Wrapper de IndexedDB (ex.: `idb`) e detalhes do formato de envelope criptográfico (versão, salt, IV, ciphertext).
- Implementação exata do parser de tópicos/menções (`@` / `#`) dentro do editor contínuo no mobile (garantindo boa usabilidade em Android/iOS com teclado virtual).
- Padrões de regex para extração de coordenadas a partir de URLs do Google Maps e formatação do arquivo KML.
- Cobertura de testes unitários para criptografia, parser de tópicos, motor de autocompletar e geradores de CSV/KML.

---

## 7. Evoluções Implementadas (v1.1)

Além do escopo inicial, foram incorporadas as seguintes evoluções:
- **Atalhos rápidos de categorias:** barra rolável no editor para `[Filme]`, `[Série]`, `[Livro]`, `[Festa]`, `[Futebol]`, `[Academia]` e `[Exercício]`, com extração para a coluna `category` na exportação do Power BI.
- **Aprendizado do Dia:** campo secundário por data e aba dedicada **Aprendizados** para revisão rápida, também exportado na coluna `learning_of_the_day` do Power BI.
- **Busca global e lista de dias preenchidos:** modal único para localizar registros por palavra, categoria, local ou data e listar todos os dias já preenchidos.
- **Anexo de fotos (1 a 3 por dia):** compressão automática no navegador (`1280px`, JPEG `0.78`) e armazenamento criptografado em *store* separada no IndexedDB (`photos`), com opção de inclusão no backup `.json`.
- **Endurecimento de segurança:** senha mínima de 8 caracteres, bloqueio automático (2 min em segundo plano / 5 min inativo), lembrete de backup (14 dias), sanitização de URLs (`http:`/`https:`), validação de parâmetros e estrutura na importação de backup e CSP em `index.html`.

---

## 8. Evoluções Implementadas (v1.2 — MeuDiario)

- **Identidade e Visual:** aplicativo renomeado para **MeuDiario** (mantendo `vagdiario-db` e formato `vagdiario-backup` para compatibilidade), paleta grafite (`#1e1f26`/`#262830`/`#2f313a`) com destaque lilás (`#a78bfa`), ícone atualizado em `public/icon.svg`, transição inicial suave para o login e bloqueio de *pull-to-refresh* em PWA.
- **Editor e Categorias:** remoção da TAG `#Cidade` (cidade e coordenadas unificadas no cadastro de `@Local`), novas categorias `Ensaio` e `Trabalho`, inserção de `[Categoria]` na posição do cursor (inclusive no meio da frase), marcadores visuais `•` alinhados por linha, destaque lilás nas tags `@Local`, correção de condição de corrida (`vaultRef`) ao cadastrar `@Local` durante a escrita, e gerenciamento manual de categorias em **Ajustes** com confirmação e preservação de histórico.
- **Fotos e Coordenadas:** suporte a `TAG (@Local)`, `Categoria` e `Observação` por foto; busca de coordenadas via **OpenStreetMap** quando online e **GPS do celular** (`navigator.geolocation`) como fallback offline.
- **Timeline e Calendário:** aba dedicada **Timeline** com filtros `Com Fotos` e `Com Aprendizado` ativos por padrão e `Com Categoria` opcional, intervalo de datas (`De`/`Até`) via calendário visual com destaque nos dias preenchidos, e seção **Lembranças** (*1–5 anos*, *6 meses*, *1 mês* atrás para dias com foto ou aprendizado).

---

## 9. Evoluções de Segurança (v1.3)

- **Criptografia e Armazenamento:** elevação de PBKDF2 para `600.000` iterações (SHA-256), vinculação de contexto (`AAD` v2) no AES-256-GCM para verificador, cofre e fotos, transações atômicas no IndexedDB e upgrade automático de backups legados durante a restauração.
- **Validação de Backups e Fotos:** checagem de tamanho antes da leitura (`50 MB` para backup JSON, `20 MB` e allowlist de MIME por foto), validação estrita de tópicos/categorias/fotos descriptografadas, proteção contra chaves de prototype (`__proto__`/`constructor`) e guards contra submissões concorrentes ou commits pós-bloqueio.
- **Exportações e CI/CD:** neutralização de injeção de fórmulas em CSV preservando coordenadas numéricas, sanitização de URLs/coordenadas no CSV e KML, aviso explícito de exportação em texto claro, e workflow do GitHub Actions com permissões mínimas no job `deploy` e actions fixadas por commit SHA.

---

## 10. Evoluções Recentes (v1.4)

- **Fotos e Timeline:** modal de confirmação antes de excluir foto no editor (`DiaryEditor`), sincronização de `handleAttachPhotos`/`handleDeletePhoto` via `vaultRef` (`commitVault`) e rastreamento de `attemptedPhotoIds` na **Timeline** para nunca exibir cards em branco após exclusão da última foto do dia.
- **Lugares (ordenação e fotos):** campo opcional `lastUsedAt` em `Place` (atualizado a cada uso da TAG em tópicos novos/editados, fotos ou criação do local), ordenação automática em **Locais Cadastrados** (e no seletor de TAGs das fotos) do mais recentemente utilizado para o mais antigo, e contabilização de fotos vinculadas via `photo.tag` em `buildPlaceVisitSummaries`, `exportPlacesKml` e `exportPlacesCsv` (com carregamento das fotos criptografadas em `ReportsAndPlacesView`).
- **Repositório e Stack:** `.agents/` adicionado ao `.gitignore` para manter skills apenas localmente; criado `src/vite-env.d.ts` (`/// <reference types="vite/client" />`); dependências atualizadas para **Vite 8**, **`vite-plugin-pwa` 2**, **`@vitejs/plugin-react` 6**, **TypeScript 7**, **Vitest 5**, **`jsdom` 31**, **`@testing-library/jest-dom` 8** e **`lucide-react` 1** (com `overrides` para `glob`, `minimatch` e `@babel/plugin-transform-runtime` em `package.json` por compatibilidade com `workbox-build@7.4.1`).


