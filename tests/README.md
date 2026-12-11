# tests/

- `harness.js`: carrega os módulos no Node com IndexedDB simulado (`fake-indexeddb`). Nunca acessa o banco real do usuário.
- `run-tests.js`: testes automatizados. Uso: `npm test`. Opcionalmente, `RF_REAL_REPORT` e `RF_REAL_FIXED` apontam para relatórios reais, que não são distribuídos.
- `output/`: resultado da última execução (ignorado no Git).

Resultados e testes de interface: `../docs/TESTES.md`.
