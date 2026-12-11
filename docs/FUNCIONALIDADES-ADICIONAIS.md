# Funcionalidades acrescentadas (além do pedido)

Melhorias de baixo impacto, que não alteram as regras operacionais:

1. **Cadastro persistente de produtos controlados** (*Controlados*). O relatório atual não informa essa classificação, e sem o cadastro não haveria como avisar sobre controlados fora da área. A classificação continua sem ser deduzida da localização.
2. **Cadastro de controlados a partir da aba CONTROLADO** do cadastro fixo, opcional e marcado por padrão na revisão.
3. **Destaque de produto no mapa**: pesquisa por código, descrição ou lote, esmaecendo os demais endereços. Há também os filtros “Vazios em endereço fixo” e “Com irregularidade”.
4. **Ocupação por rua** no dashboard, com barras que abrem o mapa da rua.
5. **Contadores no menu lateral** com o número de ocorrências de cada consulta.
6. **Comparação na revisão da importação**: além de novos e ausentes, mostra as quantidades alteradas.
7. **Complementar sequência na grade** quando o arquivo não informa a sequência, como no PDF do WMS.
8. **União de linhas de continuação** de descrição quebrada em PDFs.
9. **Filtro numérico por coluna** (`>10`, `<5`, `=0`) nas tabelas.
10. **Restauração de backups do sistema anterior** (formato v7).
11. **Retenção de cópias restauráveis**: as 40 importações mais recentes guardam uma cópia completa do estoque. Nas mais antigas, os dados do histórico (data, arquivo, usuário, quantidade e erros) continuam guardados, mas a cópia é descartada para economizar espaço.
12. **Conferência visível da soma dos vazios** por categoria na página de vazios.
13. **Contas existentes** podem entrar com o nome ignorando maiúsculas e minúsculas, quando não houver ambiguidade.
14. **Botão Imprimir na janela do endereço**, além do “Imprimir página” pedido.
15. **Filtro “Somente produtos com endereço fixo”** na página de lotes.
16. **Sugestão que leva a sequência 1 em 05/06 direto ao endereço fixo vazio** do produto, quando existe.
