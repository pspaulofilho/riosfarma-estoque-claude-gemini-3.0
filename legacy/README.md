# legacy/

**Referência histórica. O sistema atual não usa estes arquivos.**

- `repositorio-anterior/`: conteúdo do repositório antes da v8, movido com `git mv`, então o histórico de cada arquivo continua acessível. Inclui o HTML anterior (`frontend/index.html`), o backend Python, o schema SQL, os testes antigos e a documentação antiga. Algumas regras citadas ali foram substituídas: valem as de [docs/REGRAS.md](../docs/REGRAS.md).
- `RIOSFARMA_Estoque_Pulmao_7.0.html`: última versão local anterior à reestruturação.

As duas versões guardavam os dados no IndexedDB `riosfarma-pulmao-local-v1` (store `data`, chave `main`, contas com hash PBKDF2-SHA-256 de 210.000 iterações). Na primeira execução, a v8 só lê esse banco, sem alterá-lo, e migra contas, senhas, estoque, histórico, cadastro fixo e bloqueios.
