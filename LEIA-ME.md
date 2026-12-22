# Natal das Crianças

## Colocar na internet

### 1. Banco no Neon
1. Em https://neon.tech, crie um projeto na região **AWS US East 1 (N. Virginia)**, a mesma da Render.
2. Clique em **Connect** e copie o endereço que começa com `postgresql://`.

As tabelas são criadas sozinhas quando o sistema abre.

### 2. Código no GitHub
Crie um repositório **privado** e envie esta pasta. O `.gitignore` já deixa de fora os dados e as senhas.

### 3. Site na Render
1. Em https://render.com, clique em **New > Blueprint** e escolha o repositório.
2. Preencha as duas variáveis que ela pedir:
   - `DATABASE_URL`: o endereço copiado do Neon.
   - `SENHA_ADMIN`: a senha do portal, com 10 caracteres ou mais.
3. Confirme e espere terminar. O cadastro fica no endereço `.onrender.com` e o portal no mesmo endereço com `/portal`.

Para trocar a senha depois: Render > seu serviço > **Environment** > `SENHA_ADMIN`.

No plano grátis, o site dorme após 15 minutos sem acesso e leva cerca de 1 minuto para acordar.
No dia da entrega, abra o site antes de começar.

## Usar neste computador

Dê dois cliques em `iniciar.bat` (precisa do Node.js 24).

- Cadastro: http://localhost:2512
- Portal: http://localhost:2512/portal
- Senha do portal: em `dados/senha-admin.txt`

Aqui os dados ficam em um banco de teste, na pasta `dados`, separado do banco do Neon.

## Cuidados com os dados

O sistema guarda CPF e endereço de crianças. Não divulgue a `DATABASE_URL` nem a senha, e apague os cadastros quando a campanha acabar.

## Mudar a idade máxima

Está em `IDADE_MAXIMA`, no começo de `public/regras.mjs` (hoje: 17 anos).

## Testes

`npm test`
