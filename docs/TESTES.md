# Testes e verificações

Execução de 10/12/2026, v8.2.0. Todos os testes usaram **bancos isolados**: IndexedDB simulado no Node e origens `localhost` próprias no navegador de testes. O banco real do usuário não foi tocado.

## 1. Testes automatizados (`npm test`): 36/36 aprovados

| Nº do requisito | Teste | Resultado |
|---|---|---|
| 2 | Migração do sistema anterior: senhas preservadas (login com a senha antiga), perfis viram Empilhador, Rios vira RiosFarma, fixo e detalhes, histórico e grupo CONTROLADOS migrados, banco antigo intacto, migração não repete | ✔ |
| 3 | Somente dois temas; preferências antigas (light, accessible, dark) convertidas | ✔ |
| 5 | Rua 07 fora de consultas, mapas, ocupação e vazios, com o registro preservado | ✔ |
| 6 | Todas as posições especiais têm só as alturas 04–06; 01.50.00 não é vaga; saldo fora do mapa é guardado e não conta como ocupação | ✔ |
| — | Mapa do pulmão pelo início e fim de cada rua (ímpar/par, altura inicial 00 ou 01); todos os 1.672 endereços participam | ✔ |
| 7 | Área de controlados (Rua 03, ímpar e par, 02–06) e exceções 49/51/22/24; classificação não deduzida da localização | ✔ |
| 8 | Endereço com saldo positivo nunca é vazio, mesmo com uma linha de saldo zero | ✔ |
| 9 | Soma das categorias = total; endereços distintos; sem vazios antes da 1ª importação | ✔ |
| 10 | Sequência 3 não gera irregularidade | ✔ |
| 11 | Alerta só para seq. 5 em 00–03 e seq. 6+ em 00–04; seq. 4 nunca alerta; sem saldo e controlado não geram | ✔ |
| — | Alturas permitidas por sequência (geral e controlados) | ✔ |
| 12 | Sequência preservada conforme a planilha; ausente, zero ou fracionária é erro e não vira 1; lote com zeros à esquerda; data dd/mm/aa | ✔ |
| 14 | Mapa de fixos só com fixos fisicamente válidos | ✔ |
| 15, 19 | Substituição completa do estoque; cadastro fixo preservado; ausência torna o endereço vazio | ✔ |
| 16 | Mapeamento COD, DESCRIÇÃO, END (flowrack) e END FIXO (pulmão) | ✔ |
| 17 | Produto incorreto no fixo: esperado somente em sequência 1, quantidades somadas, nada inventado | ✔ |
| 18 | Mesmo lote em vários endereços: código, lote, validade e sequência; aviso de endereço fixo | ✔ |
| — | Fixo vazio: produto correto em sequência 1 (prefere 05/06), senão a menor sequência; sem o produto, outro produto em seq. 1 de 05/06 (temporário), sempre com lote; sugestões; sequência 1 em altura irregular; tabela sequência × altura | ✔ |
| — | Cadastro fixo com várias abas (CODIGO, END.FLOWRACK, ENDEREÇO.FIXO), título de seção ignorado, aba CONTROLADO | ✔ |
| 20 | Linhas desconsideradas registradas no histórico | ✔ |
| 21 | Importação sem registros é bloqueada sem alterar dados | ✔ |
| 22 | Backup completo, restauração e recusa de backup inválido | ✔ |
| 23 | Tabela: filtro lista cada sequência disponível; ordenação e filtro sobre o conjunto completo antes da paginação; datas cronológicas; opção Todos; ações corretas após ordenar; CSV protegido contra fórmulas | ✔ |
| 25 | HTML independente contém todos os scripts da fonte, na mesma ordem e com conteúdo idêntico; bibliotecas embutidas; sem dependências externas | ✔ |
| — | Aplicação atômica: falha no meio da transação mantém o estoque anterior | ✔ |
| — | Restauração do histórico preserva o cadastro fixo | ✔ |
| — | Troca de senha exige a senha atual | ✔ |
| — | Validade: 14 meses de calendário com fim de mês e ano bissexto | ✔ |
| — | CSV: separador, aspas, zeros à esquerda; “ENDEREÇO DE LINHA” ignorado; cabeçalho repetido e rodapé reconhecidos; sem sequência sinalizado | ✔ |
| — | JSON validado; backup recusado como relatório | ✔ |
| — | Avaliador: só PULMAO; outros setores e catálogo contados | ✔ |
| — | **Relatórios reais** (opcional, arquivos não distribuídos) | ✔ |

### Conferência com os relatórios reais
“Avaliador de Sequêcia – Pulmão – 240.xlsx” e “ENDEREÇO FIXO PULMAO..xlsx”:
- Linhas lidas da aba **Base de Dados**: **4.566** registros PULMAO válidos e **0** erros. As sequências importadas são idênticas às da planilha.
- Todos os endereços do relatório estão dentro do mapa do pulmão; 40 registros da Rua 07 ficam guardados, mas fora das consultas.
- Cadastro fixo: **278** vínculos (abas CONTROLADO 48, RUA 1 100, RUA 2 48, RUA 3 82; a aba “1,2,3” repete 230 vínculos, que entram uma vez), **0** erros, 1 linha de título ignorada, Planilha1–3 ignoradas, **48** códigos controlados.
- Mapa: **1.672** endereços, **1.166** ocupados e **506** vazios (45 de controlados + 42 fixos + 419 demais = 506).
- Fixos: 161 corretos, **47 vazios** (37 com local em sequência 1 para pegar o produto) e 70 com outro produto.
- Alerta de sequência: **94** (com os 48 controlados cadastrados; 121 sem eles). Lotes em vários endereços: **812**. Alertas de validade: **425**.
- Controlados fora da área: **31** (área de controlados: Rua 03, alturas 02–06, incluindo os “NOVOS ENDEREÇOS” da altura 02).

## 2. Verificações de interface (navegador de testes, Chromium do app, origem localhost isolada)

| Nº do requisito | Verificação | Resultado |
|---|---|---|
| 1 | Login abre com Usuário e Senha vazios e o foco em Usuário, inclusive depois de Sair | ✔ |
| 3 | Configurações oferece só “Claro vivo” e “Escuro”; tema escuro aplicado | ✔ |
| — | Importação do cadastro fixo de várias abas pela tela; mapa dos fixos; janela do fixo vazio indica onde pegar (ex.: 01.01.02 ← 05.01.05) | ✔ |
| — | Relatórios reais (v8.2): 47 fixos vazios, todos com origem (37 com o produto correto em seq. 1, 10 com produto temporário em seq. 1 de 05/06); 70 fixos com produto incorreto; 88 registros de sequência 1 em 05/06; gráfico sequência × altura no Dashboard | ✔ |
| — | Janela de endereço aberta pela origem/destino em Alertas fecha com um clique, mesmo depois de visitar a página várias vezes | ✔ |
| — | Mapa do pulmão: rua central destacada; células com nº de produtos e total de unidades (1366 px) | ✔ |
| — | Mapa dos vazios mostra só os 506 vazios; “Imprimir página” inclui o mapa e as 506 linhas da tabela, sem paginação nem controles | ✔ |
| — | As 16 páginas têm “Imprimir página”, sem erros no console e sem os textos removidos (altura inexistente, bloqueado, sem informação, capacidade) | ✔ |
| 4 | Menu rolado até o fim (208 px); clique real em “Relatórios” mantém a rolagem em 208 px | ✔ |
| 13 | Clique em 01.01.01 com o filtro “Vazios” ativo (endereço esmaecido) abre o conteúdo exato; “Ver na lista de produtos” mostra só o endereço, com o botão “Mostrar todos” | ✔ |
| 20, 21 | CSV com erro: “Aplicar” sem a escolha explícita é recusado (estoque inalterado, 4.566); Cancelar não altera nada | ✔ |
| 24 | As 16 páginas abertas em 1440 px de largura sem rolagem horizontal (`scrollWidth = clientWidth`); abaixo de 1100 px as tabelas viram cartões | ✔ |
| 25 | HTML independente na mesma origem: mesmos indicadores do modular (2.063.808 un., 1.166 ocupados, 595 vazios…); importação de XLSX e PDF com as bibliotecas embutidas; sem erros no console | ✔ |
| — | Importação real pela interface: revisão completa em cerca de 5,5 s (arquivo de 3,3 MB e 23.943 linhas), com progresso | ✔ |
| — | PDF sintético no estilo WMS: colunas corretas, “ENDEREÇO DE LINHA” ignorado, linha inválida listada com o motivo, sinalização “sem sequência” | ✔ |
| — | Imagem: abre a transcrição manual com a imagem ao lado | ✔ |
| — | Mapa: alturas 00–03 das posições 50/52 hachuradas; área de controlados com 22/24 e 49/51 a partir de 04 | ✔ |

## 3. Pendências e o que não foi possível verificar aqui
- **Abrir o HTML direto do disco (`file://`) no Chrome ou Edge do usuário.** O navegador de testes não abre arquivos locais desse tamanho. O código usa só scripts clássicos e IndexedDB, que funcionam em `file://` no Chrome e no Edge. Ainda assim, recomenda-se abrir uma vez e conferir o login e uma importação.
- **Migração com o banco real do sistema anterior**: testada com um banco antigo simulado (mesmo formato do v7.0), não com o banco real do usuário, de propósito, para não alterá-lo. Na primeira abertura no navegador onde o v7.0 era usado, confira as contas e o estoque. Faça antes um backup pelo sistema anterior, se possível.
- **PDF real “WMS: Lote e Validade dos Produtos”**: testado com um PDF sintético do mesmo layout. Nenhum PDF real foi fornecido.
- Arquivos XLS, XLSB e ODS: suportados pelo SheetJS, mas não testados com arquivos reais.
