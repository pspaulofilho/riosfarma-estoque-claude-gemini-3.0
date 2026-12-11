# Regras operacionais implementadas

Cada regra existe em **um único lugar** no código. Entre parênteses está o arquivo responsável.

## Endereços (`frontend/js/domain/physical.js`)
- O formato é `RR.PP.AA` (rua, posição, altura), com zeros à esquerda preservados. Entradas como `3.21.5` ou `03-21-05` são normalizadas para `03.21.05`.
- As alturas vão de `00` a `06`. Altura acima de 06 é erro de importação.
- A **Rua 07** fica fora das consultas, mapas, ocupação, estoque operacional e contagem de vazios. Os registros continuam guardados internamente e nos backups.
- **Mapa do pulmão** (início e fim de cada rua, lado ímpar e lado par):

  | Rua | Lado ímpar | Lado par | Altura inicial |
  |---|---|---|---|
  | 01 | 01.01.01 a 01.51.01 | 01.02.01 a 01.52.04 | 01 |
  | 02 | 02.01.00 a 02.51.04 | 02.02.00 a 02.52.04 | 00 |
  | 03 | 03.01.00 a 03.51.04 | 03.02.00 a 03.38.00 | 00 |
  | 04 | 04.01.00 a 04.37.00 | 04.02.00 a 04.40.00 | 00 |
  | 05 | 05.01.01 a 05.39.01 | 05.02.01 a 05.40.01 | 01 |
  | 06 | 06.01.01 a 06.39.01 | 06.02.01 a 06.40.01 | 01 |

  Todas as posições vão até a altura 06. São 1.672 endereços no total.
- **Posições que começam na altura 04** (só existem 04, 05 e 06): Rua 01: 50 e 52 · Rua 02: 49, 50, 51 e 52 · Rua 03: 49 e 51 (ímpar), 22 e 24 (par) · Rua 04: 21 a 24 · Rua 05: 21 a 24 · Rua 06: 21 e 23. No mapa, as alturas que não existem ficam em branco e nunca contam como vaga ou destino.
- Registro com endereço fora do mapa é guardado, mas não aparece nas consultas. A revisão da importação avisa quando isso acontece.

## Vazios (`frontend/js/domain/analysis.js`)
- Um endereço do mapa é **vazio** quando, no último relatório aplicado, não tem nenhum registro com saldo. Linhas com saldo zero não esvaziam um endereço que tem outro produto com saldo.
- A contagem é por **endereço distinto**. A Rua 07 fica de fora. A página de vazios mostra um mapa só com os endereços vazios.
- Categorias: **área de controlados**, **endereço fixo** e **demais**. A soma das três é igual ao total. Um endereço fixo dentro da área de controlados conta como *controlados*.
- Antes da primeira importação, nenhum endereço é tratado como vazio.

## Controlados
- **Área de controlados** (endereço): Rua 03, lados ímpar e par, alturas 02 a 06, respeitando as exceções físicas (49, 51, 22 e 24 só têm 04 a 06).
- **Produto controlado** (classificação): código incluído no cadastro *Controlados → Produtos classificados como controlados*, código da aba **CONTROLADO** do cadastro fixo (quando a opção é marcada na importação), ou coluna Grupo/Controlado do relatório com o valor “CONTROLADO(S)”. **A classificação nunca é deduzida da localização.**
- Um produto controlado com saldo fora da área gera um aviso próprio. O próprio endereço fixo do produto não gera esse aviso.

## Sequência
- Vale a sequência informada na planilha. Ela **não é recalculada** por validade, quantidade ou lote. Precisa ser um inteiro positivo; ausente ou inválida é erro de importação e nunca vira 1.
- **Alturas permitidas por sequência**:

  | Sequência | Produtos em geral | Controlados |
  |---|---|---|
  | 1 | não pode ficar em 05 e 06 | não pode ficar em 05 e 06 |
  | 2 | qualquer altura | qualquer altura |
  | 3 e 4 | da altura 03 em diante | qualquer altura |
  | 5 | da altura 04 em diante | qualquer altura |
  | 6 ou mais | somente 05 e 06 | qualquer altura |

- **Alerta de sequência**: somente sequência 5 ou maior, com saldo, na altura 04 ou abaixo e fora da altura permitida (sequência 5 em 00–03; 6 ou mais em 00–04). Produtos controlados não geram esse alerta.
- **Sequência 1 em altura irregular** (05 e 06) tem tabela própria na página de sequência e indicador no Dashboard, e aparece nas sugestões com prioridade máxima. As outras regras da tabela orientam os destinos sugeridos.
- Arquivo sem coluna de sequência (ex.: PDF do WMS): a sequência fica “sem sequência”. A revisão exige complementar na grade ou confirmar a aplicação sem ela.

## Endereços fixos
- Colunas: **CODIGO/COD** (código), **DESCRIÇÃO** (nome), **END.FLOWRACK/END** (endereço do *flowrack*) e **ENDEREÇO.FIXO/END FIXO** (endereço fixo do *pulmão*), além de Obs, opcional.
- Arquivo com várias abas: todas as abas com código e endereço fixo são lidas (ex.: CONTROLADO, RUA 1, RUA 2, RUA 3). Vínculos repetidos em outra aba entram uma vez. Abas sem essas colunas são ignoradas e listadas. Linhas de título, como “NOVOS ENDEREÇOS”, são ignoradas.
- O cadastro só muda por edição, importação explícita (mesclar ou substituir) ou restauração de backup. Ele **não** muda ao importar estoque.
- **Produto incorreto no fixo**: há produto com saldo diferente do esperado. A tela mostra o endereço, os produtos encontrados (registros repetidos somados), o produto esperado, se ele está ausente ou também presente, e **todas as localizações do código esperado em sequência 1 com saldo positivo**, com a quantidade de cada uma. Outras sequências nunca entram nessa lista. Se não houver nenhuma, isso é informado.
- **Endereço fixo vazio**: nenhum produto no fixo. O sistema mostra **onde pegar o produto**, sempre com o **lote** e a sequência:
  1. o produto correto em **sequência 1**, preferindo um local nas alturas 05/06 (que também precisa descer), depois a mesma rua e a posição mais próxima;
  2. sem sequência 1 em outro local, o produto correto na **menor sequência disponível** (2, depois 3, 4…);
  3. sem o produto em nenhum local, **outro produto em sequência 1 nas alturas 05/06**, para ocupar o fixo **temporariamente** até o produto correto voltar. Cada local é sugerido para um único fixo, e a área de controlados só recebe produto controlado (e vice-versa).

  Outro endereço fixo do mesmo produto nunca é usado como origem. A tela também lista os demais locais do produto, com sequência e lote.
- A página de endereços fixos mostra o **mapa do pulmão completo** (todas as alturas), com destaque só nos endereços fixos, coloridos pela situação: correto, vazio (com o local de onde pegar) e outro produto. Os demais endereços aparecem esmaecidos.
- **Fixos sem produto correto**: fixos válidos onde o produto esperado não tem saldo.

## Fora do endereço correto
Cada tipo é listado separadamente: produto incorreto no fixo e controlado fora da área. A irregularidade de sequência tem página própria.

## Lotes em vários endereços
Agrupa por código, **lote, validade e sequência**: só esses são os mesmos produtos. Mostra os grupos com saldo em **mais de um endereço distinto**; várias linhas no mesmo endereço contam como um endereço. Quando o produto tem endereço fixo, a tela avisa e mostra o fixo. O cálculo é refeito a cada importação.

## Validades
Considera produtos com saldo positivo **vencidos** ou com vencimento em até **14 meses de calendário**, contados a partir de hoje. O cálculo de meses trata viradas de mês e de ano, inclusive fim de mês e ano bissexto.

## Importação (`frontend/js/import/`)
- Cada relatório confirmado **substitui integralmente** o estoque. A gravação é **atômica**: uma única transação do IndexedDB, então uma falha mantém o estoque anterior.
- **Avaliador de Sequência**: usa a aba detalhada “Base de Dados” e ignora as abas de resumo. Só o setor **PULMAO** compõe o pulmão. As linhas de FLOWRACK, SEGREGADO e STAGING e as linhas de catálogo sem endereço e sem saldo são contadas e mostradas na revisão, nunca descartadas em silêncio.
- **PDF “WMS: Lote e Validade dos Produtos”**: PRODUTO vai para código, DESCRIÇÃO para nome, FORNECEDOR para fornecedor, ENDEREÇO para endereço do pulmão, ESTOQUE para quantidade, LOTE para lote e VALIDADE para validade. “ENDEREÇO DE LINHA” e “MOTIVO SEGREGADO” não são usados.
- Linhas com erro aparecem com o número da linha, o motivo e os dados. Só são desconsideradas por **escolha explícita e confirmação**, e ficam registradas no histórico. Cancelar não altera nada. Uma importação sem registros válidos é bloqueada.
- Cabeçalhos repetidos, rodapés e totais são reconhecidos e não contam como erro.

## Sugestões de organização (`frontend/js/domain/suggestions.js`)
- Prioridade máxima: **sequência 1 nas alturas 05/06**, para descer a 00–04. Quando o produto tem endereço fixo vazio, o destino é esse fixo.
- Depois vêm **abastecer endereço fixo vazio** (pela ordem acima, inclusive o temporário), controlado fora da área, liberar endereço fixo e sequência 5+ abaixo da altura permitida.
- Destinos possíveis: só endereços do mapa, vazios no último relatório e na altura permitida para a sequência. O destino respeita o vínculo fixo: um fixo só recebe o próprio produto, que tem preferência. A área de controlados fica reservada aos produtos controlados. Cada destino é sugerido uma única vez.

## Dashboard
Além dos indicadores, mostra **fixos abastecidos com produto incorreto**, **sequência 1 em altura irregular** e o gráfico **Em qual altura está cada sequência**: registros com saldo por sequência (linhas) e altura (colunas), com a altura mais comum de cada sequência em destaque e as alturas fora da regra geral marcadas.

## Mapa do pulmão
A rua central tem cor própria (corredor cinza-escuro com faixa amarela) para separar os lados ímpar e par. Cada endereço ocupado mostra **quantos produtos** tem e o **total de unidades**; o código aparece ao abrir o endereço.

## Filtros de sequência
O filtro de sequência das tabelas lista cada sequência presente (somente a 1, somente a 2…) e “Todas as sequências”.

## Impressão
Toda página tem o botão **🖨 Imprimir página**. Ele imprime, ou salva em PDF, os indicadores, mapas e cartões da página e **todas as linhas** de cada tabela com os filtros aplicados, sem paginação. Cada tabela também tem o próprio botão Imprimir, e a janela de um endereço também pode ser impressa.
