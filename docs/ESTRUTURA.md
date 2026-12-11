# Estrutura do projeto

```
RIOSFARMA-ESTOQUE/
├── frontend/                 Aplicação (fonte única das duas versões)
│   ├── index.html            Página da versão modular (lista ordenada de CSS e JS)
│   ├── assets/images/        Logotipo RIOSFARMA
│   ├── assets/vendor/        SheetJS (planilhas) e PDF.js (PDF), carregados só quando necessários
│   ├── css/                  themes · base · layout · components · map · print
│   └── js/
│       ├── core/             Infraestrutura: util, db (IndexedDB), migrate, store, auth, theme, vendor
│       ├── domain/           Regras de negócio puras: physical, analysis, suggestions
│       ├── import/           readers (formatos), mapping (cabeçalhos), validate (linhas), review (revisão na tela)
│       ├── ui/               dom (modal, avisos, impressão), table (tabelas), map (mapas), layout (login, menu, rotas)
│       ├── pages/            Uma página por arquivo
│       └── app.js            Inicialização
├── scripts/
│   ├── build.js              Gera o HTML independente e o ZIP a partir de frontend/
│   └── serve.js              Servidor local só para desenvolvimento e testes
├── tests/
│   ├── harness.js            Carrega os módulos no Node com IndexedDB simulado
│   └── run-tests.js          Testes automatizados (resultado em tests/output/)
├── dist/                     Gerado pelo build (não editar)
├── docs/                     Documentação e licenças
└── legacy/                   Versão anterior (v7.0), mantida só como referência histórica
```

## Responsabilidades

| Assunto | Arquivo(s) |
|---|---|
| Persistência e migrações | `core/db.js`, `core/migrate.js`, `core/store.js` |
| Login e sessão | `core/auth.js`, `ui/layout.js` (tela) |
| Regras físicas | `domain/physical.js` |
| Análise do estoque (vazios, irregularidades, fixos, controlados, validades, lotes) | `domain/analysis.js` |
| Sugestões | `domain/suggestions.js` |
| Leitores e revisão de arquivos | `import/readers.js`, `import/mapping.js`, `import/validate.js`, `import/review.js` |
| Dashboard | `pages/dashboard.js` |
| Mapas | `ui/map.js` (componente), `pages/map.js` |
| Fixos | `pages/fixed.js` |
| Controlados | `pages/controlled.js` |
| Vazios | `pages/empties.js` |
| Lotes em vários locais | `pages/lots.js` |
| Fora do endereço e sequência | `pages/irregular.js` |
| Validades | `pages/validity.js` |
| Tabelas e filtros | `ui/table.js` |
| Temas | `core/theme.js`, `css/themes.css` |
| Geração do HTML independente | `scripts/build.js` |

## Fluxo de dados
1. `app.js` aplica o tema, executa `migrate.ensure()` (cria ou migra o banco, sem apagar dados), carrega o estado (`store.load()`) e mostra o login ou o sistema.
2. Todas as páginas leem `RF.store.analysis()`, que executa `domain/analysis.js` **uma vez por versão do estado**. O resultado fica em cache, e por isso o dashboard, os mapas e as consultas usam sempre os mesmos números.
3. Alterações (importação, cadastro fixo, controlados, contas, backup) passam por `core/store.js`. O store grava no IndexedDB em transação e só depois atualiza a memória.

## Banco de dados (IndexedDB)
Banco `riosfarma-gestao`, versão 1:
- `kv`: `users`, `fixed`, `positions`, `blocked`, `controlledCodes`, `lastImport`, `settings`, `schema`, `legacy`, `migration`
- `stock`: chave `current`, com a lista completa do estoque atual
- `imports`: histórico com chave autoincremento, cópia restaurável nas 40 importações mais recentes

O banco do sistema anterior (`riosfarma-pulmao-local-v1`) é **somente lido** na primeira execução.

## Módulos sem bundler
Os arquivos JavaScript são scripts clássicos que registram funções no objeto global `RF`. Por isso funcionam abertos direto do disco (`file://`), sem servidor e sem etapa de compilação. A ordem de carregamento está em `frontend/index.html`, e o build usa essa mesma ordem.
