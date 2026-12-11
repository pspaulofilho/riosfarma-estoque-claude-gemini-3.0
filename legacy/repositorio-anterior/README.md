# RIOSFARMA — versão HTML atual

A versão atual está em [frontend/index.html](frontend/index.html), independente do servidor Python. Dados e contas ficam no navegador; use backup JSON para transferência.

## Regras e recursos vigentes

- Login RiosFarma, campo de usuário vazio e editável; senha existente preservada.
- Sem classificação de estoque baixo. Dashboard separa total de vazios, vazios de controlados (Rua 03, lado ímpar, alturas 03–06) e outros vazios. Somente posições conhecidas são consideradas.
- Sequência vem da planilha. Sequência 3 permitida em 04–06; sequências 4+ em 05–06. Sequência 1 em 05/06 tem prioridade máxima.
- Relatórios Delage e Avaliador reconhecidos. No Avaliador, importa Base de Dados com classificação PULMAO; abas de resumo e outras áreas não são somadas. Aplicação substitui estoque anterior e recalcula indicadores, preservando histórico.
- Linhas inválidas podem ser desconsideradas após confirmação explícita; descarte registrado no histórico. Relatórios sem válidos e duplicatas impeditivas continuam bloqueados.
- Endereços fixos: COD é código, DESCRIÇÃO é nome, END é flowrack, END FIXO é pulmão. Os quatro campos são revisados e preservados; flowrack não vira endereço de pulmão.
- Aba Lotes em vários endereços e indicador no dashboard: agrupa código, lote e validade iguais com saldo positivo em locais distintos; mostra quantidades por endereço, pesquisa e CSV.
- PDF/imagens exigem revisão/transcrição manual; sem OCR automático.

Testes locais validaram importação dos modelos, substituição do estoque, atualização de alertas e os quatro campos dos vínculos fixos. Nenhum relatório real ou cadastro privado está incluído no repositório.

## Arquivos históricos

Backend, database, tests e arquivos auxiliares de frontend pertencem à versão anterior com servidor. Os documentos antigos abaixo podem citar regras substituídas; prevalece a descrição vigente acima.

<details><summary>Documentação anterior preservada</summary>

# RIOSFARMA — versão local V4 para computador

## Acesso e aparência atualizados

A tela usa o acesso padrão **Rios**, com a senha definida pelo proprietário, sem opção de cadastrar novos usuários. Dados e contas anteriores são preservados. Em **Configurações > Aparência**, escolha RIOSFARMA, Escuro ou Corporativo acessível. A preferência é salva; animações discretas respeitam movimento reduzido. Veja [instruções de acesso e temas](docs/ACESSO_TEMAS.txt) e [testes](docs/TESTES_APARENCIA_ACESSO.txt).


A versão atual para uso individual no computador está em [frontend/index.html](frontend/index.html). Baixe o arquivo pelo botão **Download raw file** e abra no Chrome ou Edge. Não precisa de Python, Docker ou MySQL.

- [Instruções, migração e limitações](docs/LEIA-ME_RIOSFARMA_V4.txt)
- [Resultados dos 36 testes](docs/RESULTADOS_TESTES_V4.txt)

Faça backup na versão anterior antes de atualizar. Se os dados não aparecerem, restaure o JSON privado pela tela inicial ou por Configurações. Contas existentes migram para Empilhador, preservando senhas. O banco continua no navegador, não no HTML.

Esta cópia pública não inclui o cadastro interno inicial dos endereços fixos. Restaure seu backup ou importe a lista revisada. Nunca envie relatórios reais, cadastros privados, senhas, bancos ou backups ao repositório.

A V4 inclui contador de vazios, prioridade para sequência 1 em altura 05/06, tabelas ordenáveis, mapa com rua central, revisão de importação de fixos, localização do produto esperado somente sequência 1, validade até três meses e perfil único Empilhador. A importação de relatórios agora lê XLSX, XLS, XLSM, XLSB, XLTX, XLTM, XLT, ODS, XML, CSV, TSV, TXT, JSON e outras tabelas compatíveis. Permite escolher uma aba ou todas, com validação e revisão obrigatória. PDF e imagens exigem transcrição/revisão manual, sem OCR automático. Veja [formatos e limites](docs/DOCUMENTACAO_IMPORTACAO.txt) e os [33 testes de importação](docs/TESTES_IMPORTACAO_FORMATOS.txt). A biblioteca Excel está compactada e é carregada apenas ao importar. Cada posição conhecida agora inclui alturas 00 a 06. Cada novo relatório substitui o estoque atual e os endereços sem produto ficam vazios; o histórico é preservado. Há consultas separadas para produtos fora do endereço e sequência 3+ nas alturas 00 a 04. Sequências 3 ou maiores devem ficar em 05 ou 06. Ruas e posições nunca informadas não são inventadas.

O arquivo `frontend/index.html` agora contém a V4 independente para computador, com armazenamento local no navegador. O backend e os arquivos auxiliares anteriores permanecem no repositório, mas esta interface não usa o banco do servidor. Backups SQLite da versão com servidor não são compatíveis com a restauração JSON local. A atualização do repositório não solicita uma publicação do site.

---

## Documentação da versão anterior com servidor

# RIOSFARMA — Controle de Estoque Pulmão

Versão inicial funcional, modular, para execução local. Frontend HTML/CSS/JavaScript; backend Python HTTP + SQLite (alternativa executável sem npm). Não é a implementação integral React/Node/MySQL do prompt e não foi homologada para produção.

## Iniciar no Windows
1. Instale Python 3.10+ com opção Add Python to PATH. Extraia o ZIP.
2. Abra a pasta no VS Code e o terminal ou clique duas vezes em `iniciar-windows.bat`.
3. Opcionalmente, no terminal: `python -m pip install -r requirements.txt` para XLS binário, XLSX e PDF. O relatório XML Spreadsheet original funciona sem instalar bibliotecas extras.
4. Na primeira execução, informe o usuário administrador e crie uma senha de pelo menos 10 caracteres. Não existe senha padrão. A senha digitada não aparece no terminal.
5. Abra http://127.0.0.1:8000 no navegador, entre com o usuário e senha e importe o arquivo original `Relatorio Pulmao.xls` (não incluído no ZIP). Selecione relatório completo e confirme.
6. Na página Endereços fixos, importe o JSON privado entregue separadamente depois de conferir os códigos nas duas fotos. A capacidade física deve ser cadastrada em Cadastro de endereços.

Para parar, Ctrl+C no terminal. Para recuperar a senha do administrador, com o servidor parado execute `python backend/server.py --reset-admin`. Outros usuários podem solicitar redefinição ao administrador. O servidor grava os dados em `private/estoque.sqlite3`. Não envie essa pasta ao GitHub.

## O que funciona
Login, hash PBKDF2, sessões, perfis, redefinição administrativa, importação com prévia, snapshots completos/parciais, mapa, filtros, endereços fixos, capacidade e bloqueio, alertas de controlados/validade/altura/abastecimento, sugestões condicionadas a destino confirmado, tarefas, contagem e divergências, CSV/impressão PDF, histórico, auditoria, backup manual, modo escuro e interface responsiva.

## Limitações
PDF: extração de tabelas de texto é experimental e depende do layout, sem OCR integrado. Arquivos com erros/avisos são bloqueados; use Excel como alternativa. XLS binário necessita xlrd; dependências opcionais não foram todas testadas. Não há recuperação por e-mail, QR Code/leitura por câmera, confirmação automática pelo ERP, exportação XLSX nativa, backup programado ou integração ERP. Confirmação de tarefa é manual, após conferência do ERP. O limite e exclusividade dos controlados são configuráveis; outras regras são definidas em backend/rules.py. Não há previsão de consumo nem otimização de rota avançada. O servidor HTTP da biblioteca padrão é adequado a testes locais, não produção direta; precisa de infraestrutura segura, revisão de segurança e homologação antes do uso empresarial. SQLite é suficiente para protótipo, mas a migração para MySQL e React/Node deve ser planejada se exigida pela empresa.

## GitHub Pages
O workflow manual publica somente `frontend/`. Nunca envie os relatórios, JSON de endereços fixos, banco ou backups ao GitHub. Use repositório privado, obtenha autorização da empresa e revise `.gitignore`. Em Settings > Pages selecione GitHub Actions. Execute o workflow manual apenas após revisão. No login do GitHub Pages, informe a URL HTTPS do servidor backend autorizado. Configure `FRONTEND_ORIGIN=https://SEU-USUARIO.github.io` no backend. GitHub Pages não executa Python nem banco de dados. Use um servidor de aplicação apropriado, HTTPS e controle de rede; não exponha diretamente a porta 8000 à internet. Nenhuma publicação foi feita.

## Backup
Configurações > Criar backup agora. Para restaurar integralmente, pare o servidor, preserve a cópia atual da pasta private, substitua `private/estoque.sqlite3` por um backup íntegro e remova arquivos WAL/SHM antigos somente após garantir o desligamento. Reinicie. Para restaurar apenas estoque, use Histórico de importações.

## Testes
`python -m unittest discover -s tests`.

## GitHub + Netlify (alternativa ao GitHub Pages)
O arquivo `netlify.toml` publica exclusivamente `frontend/`, sem comando de build. Não é necessário ativar GitHub Pages. Consulte `docs/publicacao-netlify.md` para os passos. O backend Python e o banco SQLite não rodam nessa publicação estática. Não use dados reais antes da autorização e homologação de segurança da empresa.


</details>
