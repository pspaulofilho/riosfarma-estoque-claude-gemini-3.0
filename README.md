# RIOSFARMA — Gestão de Estoque e Pulmão (v8.0.0)

Sistema local para consultar e organizar o estoque do pulmão: importa relatórios, substitui o estoque pelo mais recente e calcula ocupação, vazios, irregularidades de sequência e altura, endereços fixos, controlados, validades e lotes em vários endereços.

Funciona **no navegador do computador** (Chrome ou Edge), sem servidor e sem internet. Os dados ficam no IndexedDB do navegador.

## Como usar

| Opção | Como abrir |
|---|---|
| **HTML independente** (recomendado) | Dê dois cliques em `dist/RIOSFARMA_Estoque_Pulmao.html`. Um único arquivo com tudo embutido, inclusive leitor de planilhas e de PDF, e funciona offline. |
| Projeto modular | Abra `frontend/index.html` (ou rode `npm run serve` e acesse `http://localhost:5173/frontend/`). |

As duas versões são geradas **da mesma fonte** (`frontend/`). O HTML independente é produzido por `npm run build`.

> Os dados pertencem ao navegador e ao local de onde o sistema foi aberto. Abrir o arquivo em outro computador ou em outro navegador **não** traz os dados junto. Para transferir, use *Configurações → Backup completo* e *Restaurar backup*.

### Primeiro acesso
- A conta padrão das versões anteriores (**RiosFarma**) continua valendo, com a mesma senha. A tela de login começa com os campos vazios.
- Se o sistema anterior (v1–v7) já foi usado neste navegador, os dados dele são **migrados automaticamente**: contas e senhas, estoque, histórico e cadastro fixo. O banco antigo não é apagado.
- Depois, troque a senha em *Minha conta*.

### Fluxo diário
1. *Importar relatórios → Relatório de estoque*: escolha o arquivo (ex.: “Avaliador de Sequência – Pulmão”).
2. Confira a revisão: registros válidos, erros com o número da linha e o motivo, registros novos e os que vão sair. Depois confirme.
3. Consulte *Dashboard*, *Mapa do pulmão*, *Endereços vazios*, *Alertas e sugestões* e as demais páginas.

O cadastro fixo (CODIGO, DESCRIÇÃO, END.FLOWRACK, ENDEREÇO.FIXO; aceita várias abas) é importado uma vez em *Endereços fixos* ou em *Importar relatórios → Cadastro fixo* e fica guardado entre os relatórios.

## Desenvolvimento

```powershell
npm install
```
```powershell
npm test
```
```powershell
npm run build
```

- `npm test`: executa os testes automatizados num banco simulado e isolado. Para conferir também com os relatórios reais, defina `RF_REAL_REPORT` e `RF_REAL_FIXED`. Veja [docs/TESTES.md](docs/TESTES.md).
- `npm run build`: gera `dist/RIOSFARMA_Estoque_Pulmao.html` e `dist/RIOSFARMA_Estoque_Pulmao_projeto.zip`.

## Documentação

- [docs/USO.md](docs/USO.md): guia de uso, página por página
- [docs/REGRAS.md](docs/REGRAS.md): regras operacionais implementadas (fonte de verdade)
- [docs/ESTRUTURA.md](docs/ESTRUTURA.md): pastas, módulos e fluxo de dados
- [docs/MANUTENCAO.md](docs/MANUTENCAO.md): como alterar, migrar, gerar e publicar
- [docs/TESTES.md](docs/TESTES.md): testes executados e resultados
- [docs/LIMITACOES.md](docs/LIMITACOES.md): OCR, armazenamento local e identificação de vazios
- [docs/FUNCIONALIDADES-ADICIONAIS.md](docs/FUNCIONALIDADES-ADICIONAIS.md): o que foi acrescentado além do pedido
- [docs/licenses/](docs/licenses/): licenças das bibliotecas incluídas (SheetJS e PDF.js, Apache-2.0)

**Não inclua no repositório** relatórios da empresa, backups (`*.json` de backup) nem credenciais. O `.gitignore` já bloqueia os casos comuns.
