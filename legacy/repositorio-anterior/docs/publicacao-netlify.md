# Publicação GitHub + Netlify

## 1. GitHub
Crie um repositório privado (ex.: riosfarma-estoque-pulmao). Envie o conteúdo da raiz extraída, incluindo netlify.toml, frontend, backend e os demais arquivos do código. Confira os arquivos ocultos e .gitignore; o upload pelo navegador não deve ser usado para dados privados. Nunca envie planilhas, relatórios PDF, JSON privado de endereços fixos, banco SQLite ou backups, mesmo em repositório privado. Confirme autorização para uso da marca e publicação. Não ative o workflow GitHub Pages se a hospedagem será na Netlify.

## 2. Netlify
Entre em https://app.netlify.com/start, escolha importar projeto de Git, selecione GitHub, autorize o repositório e selecione-o. Branch: main (ou a branch usada). Base directory: raiz (vazio). Build command: vazio. Publish directory: frontend. O arquivo netlify.toml já indica a pasta. Publique. A tela de login aparecerá, mas o estoque depende da API.

## 3. Backend separado
O servidor Python desta versão é um protótipo para execução local, não homologado para exposição pública. Não encaminhe a porta 8000 diretamente para a internet. Solicite à TI da empresa infraestrutura autorizada, revisão do backend, HTTPS, proteção da rede, armazenamento persistente privado e backup. Configure FRONTEND_ORIGIN exatamente com a origem publicada (ex.: https://seu-projeto.netlify.app, sem barra final). A API deve ser acessível aos funcionários autorizados e estar protegida por autenticação. O administrador inicial é criado no terminal do servidor, sem senha padrão. Se houver proxy HTTPS, o backend pode ouvir apenas na rede privada. Não armazene o banco no filesystem temporário de uma função serverless. A Netlify não é o servidor do backend Python/SQLite desta arquitetura.

Na tela de login da Netlify, informe a origem HTTPS do backend autorizado, clique em Salvar endereço do servidor e entre com as credenciais criadas pela TI. Não informe URLs de servidores desconhecidos. Para domínio customizado, ajuste FRONTEND_ORIGIN e informe a URL da API novamente. Se a publicação for apenas para teste, utilize dados fictícios. O cabeçalho noindex não garante privacidade; use controles de acesso apropriados.

## 4. Atualizações
Altere o código no VS Code, envie ao GitHub e a Netlify atualizará o frontend conforme o deploy configurado. Atualizações do backend exigem publicação separada e backup do banco. Nenhum dado real acompanha este pacote. PDF experimental sem OCR e recuperação de senha por e-mail ainda não implementada; ver README.md.
