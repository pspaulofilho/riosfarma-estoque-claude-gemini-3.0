# Limitações conhecidas

## OCR e PDF
- **PDF com camada de texto**: o texto é extraído pelo PDF.js, embutido e offline. As colunas são reconstruídas pela posição do texto na página. Por isso, layouts muito diferentes podem exigir ajuste do mapeamento. A revisão mostra os valores duvidosos (sem lote, validade ou descrição) e as linhas com erro.
- **PDF digitalizado e imagens (JPG, PNG etc.)**: **não há OCR embutido**. Um OCR confiável e offline exigiria dezenas de MB de modelos de idioma, e o resultado ainda precisaria de revisão linha a linha. O sistema mostra as páginas ao lado de uma **grade de transcrição manual**, onde dá para colar dados tabulados vindos de outra ferramenta. Nenhum arquivo é enviado a serviços externos.
- Arquivos protegidos por senha, criptografados ou corrompidos são identificados e recusados com uma mensagem explicativa. O suporte a formatos não é universal.

## Armazenamento local
- Os dados ficam no **IndexedDB do navegador**, ligados à origem: o navegador e o local de onde o sistema foi aberto. **Não há sincronização** entre computadores, navegadores, perfis ou cópias do arquivo.
- Ao abrir o HTML direto do disco (`file://`), o Chrome e o Edge compartilham o mesmo armazenamento entre arquivos locais. Por isso, a migração encontra os dados das versões anteriores. Outros navegadores podem se comportar de outro jeito.
- Limpar os dados de navegação, usar janela anônima ou trocar de perfil faz os dados desaparecerem daquele contexto. **Faça backups periódicos** em *Configurações*.
- O login local não é autenticação de servidor nem proteção multiusuário: quem tem acesso ao computador e ao perfil do navegador tem acesso aos dados.

## Identificação de vazios
- Um endereço vazio significa “sem saldo **no último relatório aplicado**”, dentro do mapa do pulmão definido nas regras. Se o relatório estiver incompleto ou se linhas com erro forem desconsideradas, a conclusão fica limitada.
- A capacidade física dos endereços não consta nos relatórios.

## Classificação de controlados
O relatório “Avaliador de Sequência” atual não informa se um produto é controlado. Para gerar o aviso de “controlado fora da área”, importe o cadastro fixo com a aba CONTROLADO, cadastre os códigos em *Controlados → Produtos classificados como controlados*, ou use um relatório com a coluna Grupo/Controlado.
