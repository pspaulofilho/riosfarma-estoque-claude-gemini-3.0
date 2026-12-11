# frontend/js/

| Pasta | Conteúdo |
|---|---|
| `core/` | util (datas, números, texto), db (IndexedDB), migrate (migração do sistema anterior), store (estado e operações atômicas), auth (login local), theme (2 temas), vendor (bibliotecas sob demanda) |
| `domain/` | Regras puras, sem interface: physical (endereços e alturas), analysis (vazios, irregularidades, fixos, controlados, validades, lotes), suggestions |
| `import/` | readers (formatos de arquivo), mapping (cabeçalhos), validate (linhas e erros), review (revisão antes de aplicar) |
| `ui/` | dom (modal, avisos, impressão), table (tabela com filtros), map (mapa do pulmão), layout (login, menu, rotas) |
| `pages/` | Uma página por arquivo |

Scripts clássicos registrados no objeto global `RF`. A ordem de carregamento está em `../index.html`.
