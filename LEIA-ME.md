# Finança Jeito Simples — como ligar o Open Finance

Com o Open Finance ligado, o app puxa sozinho saldos, faturas de cartão e gastos do Inter, Nubank, PicPay, Itaú e outros bancos. A pessoa autoriza no app do próprio banco. O app nunca vê senha nem número de cartão.

A conexão é feita pela **Pluggy** (pluggy.ai), uma empresa autorizada que liga apps aos bancos.

## O que tem nesta pasta

| Arquivo | Para que serve |
| --- | --- |
| `financa-jeito-simples.html` | O app |
| `server.js` | Servidor que conversa com a Pluggy e guarda as chaves em segredo |
| `.env.example` | Modelo do arquivo de chaves |
| `iniciar.bat` | Abre o app com dois cliques (Windows) |

## Instalar no computador (Windows)

1. Instale o **Node.js** (versão LTS, grátis) em nodejs.org, se ainda não tiver.
2. Dê dois cliques em **`instalar.bat`**.
3. Pronto: aparece o ícone **Finança Jeito Simples** na área de trabalho e no menu Iniciar.
4. Clique no ícone. O app abre em janela própria, como um programa (sem barra de endereço).

- **Não mova nem apague esta pasta** depois de instalar: o ícone aponta para ela. Se quiser trocar de lugar, mova a pasta e rode o `instalar.bat` de novo.
- Para tirar os ícones, use **`desinstalar.bat`**. Seus dados continuam na pasta `dados/`.
- Também dá para instalar pelo navegador: com o app aberto no Chrome ou Edge, use o ícone de instalar na barra de endereço, ou **Planejar > Ajustes > Instalar no computador**.
- Se algo der errado ao abrir, veja o arquivo `registro.txt` nesta pasta.

## Passo a passo do Open Finance

1. **Instale o Node.js** (versão 18 ou mais nova) em nodejs.org, se ainda não tiver.
2. **Crie sua conta na Pluggy** em dashboard.pluggy.ai. Contas novas começam com o banco de teste.
3. No painel da Pluggy, crie uma aplicação e copie o **Client ID** e o **Client Secret**.
4. Nesta pasta, faça uma cópia de `.env.example` com o nome `.env` e cole as chaves:
   ```
   PLUGGY_CLIENT_ID=seu-client-id
   PLUGGY_CLIENT_SECRET=seu-client-secret
   PLUGGY_SANDBOX=true
   ```
5. Dê dois cliques em `iniciar.bat`. O app abre em http://localhost:3000.
6. Na aba **Início**, toque em **Conectar banco**.

## Contas de usuário e cadastro

Rodando pelo `iniciar.bat`, cada pessoa cria a própria conta e os dados ficam separados.

- **Cadastro com e-mail e senha:** já funciona, sem configurar nada.
- **Depois do cadastro**, o app faz 6 perguntas (nome, objetivo, renda, dia do salário, onde mais gasta e plano 50/30/20 ou outro) e monta sozinho: orçamento de cada categoria, meta com prazo e quanto pode gastar por dia. Dá para refazer em **Planejar > Ajustes > Refazer meu plano**.
- As contas e os dados ficam na pasta `dados/`. **Não apague essa pasta**, senão as contas somem. Faça cópia dela de vez em quando.

### Ligar o botão "Continuar com Google" (opcional)

1. Entre em console.cloud.google.com e crie um projeto.
2. Vá em **APIs e serviços > Tela de consentimento OAuth** e preencha o nome do app e seu e-mail.
3. Vá em **Credenciais > Criar credenciais > ID do cliente OAuth**, tipo **Aplicativo da Web**.
4. Em **Origens JavaScript autorizadas**, coloque `http://localhost:3000` (e depois o endereço do site, quando publicar).
5. Copie o **ID do cliente** para `GOOGLE_CLIENT_ID` no arquivo `.env` e reinicie.

## Testar sem banco de verdade

Com `PLUGGY_SANDBOX=true`, escolha **Pluggy Bank** na lista e entre com:

- usuário: `user-ok`
- senha: `password-ok`
- código, se pedir: `123456`

As contas, o cartão e os gastos de teste aparecem no app.

## Usar com bancos de verdade

- Troque para `PLUGGY_SANDBOX=false` e reinicie.
- Bancos reais precisam do plano de produção da Pluggy. Veja preços e liberação no painel da Pluggy.
- O **Client Secret** vence em 180 dias. Gere outro no painel quando vencer.

## Segurança

- O arquivo `.env` tem suas chaves. **Não mande para ninguém e não publique no GitHub.**
- O servidor só aceita conexões do próprio computador (localhost).
- As senhas são guardadas embaralhadas (scrypt), nunca em texto. Os dados de cada pessoa ficam na pasta `dados/`.
- Use também **Planejar > Ajustes e backup** para guardar uma cópia.

## Limites desta versão

- Funciona no seu computador. Para outras pessoas usarem pela internet, o servidor precisa ser hospedado (Render, Railway, Fly.io etc.) com HTTPS. O login já está pronto; falta só a hospedagem.
- O servidor escuta só no próprio computador (127.0.0.1). Ao hospedar, ajuste isso no fim do `server.js`.
- O chat com IA e a leitura de comprovante funcionam só pelo link do app no Claude. No servidor local, use **Importar extrato** e **Conectar banco**.
- Movimentações dos últimos 90 dias. Toque em **Atualizar** para buscar as novas.
