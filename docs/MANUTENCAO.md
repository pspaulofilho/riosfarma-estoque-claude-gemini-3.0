# Manutenção

## Alterar o sistema
1. Edite somente `frontend/`. O HTML em `dist/` é gerado e não deve ser editado.
2. Para mudar uma regra operacional, altere o arquivo indicado em [REGRAS.md](REGRAS.md) e atualize esse documento.
3. Rode `npm test`, depois `npm run build`, e abra `dist/RIOSFARMA_Estoque_Pulmao.html` para conferir.

## Nova página
1. Crie `frontend/js/pages/minha-pagina.js` com `RF.router.register('chave', { title, render(el, params) {...} })`.
2. Inclua o `<script>` em `frontend/index.html`, depois de `pages/common.js` e antes de `app.js`.
3. Adicione o item em `MENU`, em `frontend/js/ui/layout.js`.

## Mudar a estrutura do banco
- **Novo store ou índice**: aumente `DB_VERSION` em `core/db.js` e acrescente um bloco `if (ev.oldVersion < N)` em `onupgradeneeded`. Nunca apague stores existentes.
- **Mudança de formato dos dados**: aumente `SCHEMA` em `core/migrate.js` e escreva a conversão em `ensure()` para `kv.schema < SCHEMA`. A conversão precisa ser idempotente e não pode apagar dados.
- Crie um teste de migração em `tests/run-tests.js`.

## Bibliotecas
- SheetJS (`xlsx.full.min.js`, 0.18.5) e PDF.js (`pdf.min.js` e `pdf.worker.min.js`, 3.11.174, build *legacy* UMD), ambas Apache-2.0. As licenças estão em `docs/licenses/`.
- Para atualizar: `npm install` da nova versão e copie os arquivos de `node_modules` para `frontend/assets/vendor/`. O PDF.js precisa ser um build UMD, não `.mjs`, para funcionar via `file://`.

## Publicar no GitHub (somente quando solicitado)
Repositório: `https://github.com/pspaulofilho/RIOSFARMA-ESTOQUE`. Preserve o histórico (faça commit sobre o branch existente) e não crie outro repositório. Antes de cada envio, confira que não há relatórios (`*.xlsx`), backups ou credenciais. Nenhuma etapa depende da Netlify.
