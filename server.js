const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { abrirBanco } = require('./banco');
const { soDigitos, limpar, paraBusca, validarCadastro } = require('./public/regras.mjs');

const PORTA = Number(process.env.PORTA || process.env.PORT || 2512);
const PASTA_DADOS = process.env.PASTA_DADOS || path.join(__dirname, 'dados');
const ARQUIVO_SENHA = path.join(PASTA_DADOS, 'senha-admin.txt');
const NA_RENDER = Boolean(process.env.RENDER);
const LIMITE_LISTA = 50;
const COLUNAS = 'id, nome, cpf, telefone, nascimento, cidade, endereco, origem, cadastrado_em, presente, presente_em';

// ---------- Configuração ----------
function parar(mensagem) {
  console.error(`\n  ${mensagem}\n`);
  process.exit(1);
}

if (NA_RENDER) {
  if (!process.env.DATABASE_URL) parar('Falta a variável DATABASE_URL, com o endereço do banco no Neon.');
  if (!process.env.SENHA_ADMIN) parar('Falta a variável SENHA_ADMIN, com a senha do portal.');
}
if (process.env.SENHA_ADMIN && process.env.SENHA_ADMIN.trim().length < 10) parar('A SENHA_ADMIN precisa ter 10 caracteres ou mais.');

if (!process.env.SENHA_ADMIN || !process.env.DATABASE_URL) fs.mkdirSync(PASTA_DADOS, { recursive: true });
if (!process.env.SENHA_ADMIN && !fs.existsSync(ARQUIVO_SENHA)) {
  fs.writeFileSync(ARQUIVO_SENHA, `natal-${crypto.randomInt(100000, 1000000)}-${crypto.randomBytes(3).toString('hex')}\n`);
}
const senhaAdmin = () => (process.env.SENHA_ADMIN || fs.readFileSync(ARQUIVO_SENHA, 'utf8').replace(/^\uFEFF/, '')).trim();

let consultar; // definido em iniciar()

// ---------- Respostas ----------
class Erro extends Error {
  constructor(status, mensagem, extra = {}) {
    super(mensagem);
    this.status = status;
    this.extra = extra;
  }
}

function json(res, status, corpo, cabecalhos = {}) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...cabecalhos });
  res.end(JSON.stringify(corpo));
}

async function lerJson(req) {
  if (!(req.headers['content-type'] || '').startsWith('application/json')) throw new Erro(415, 'Formato inválido.');
  const partes = [];
  let tamanho = 0;
  for await (const parte of req) {
    tamanho += parte.length;
    if (tamanho > 10_000) throw new Erro(413, 'Dados grandes demais.');
    partes.push(parte);
  }
  try {
    const corpo = JSON.parse(Buffer.concat(partes).toString('utf8'));
    if (corpo && typeof corpo === 'object') return corpo;
  } catch {}
  throw new Erro(400, 'Dados inválidos.');
}

// ---------- Limite por aparelho ou rede ----------
// Na Render todo acesso chega pelo proxy; o IP de quem acessa vem neste cabeçalho.
const ipDe = (req) => (NA_RENDER && req.headers['cf-connecting-ip']) || req.socket.remoteAddress;

function criarLimite(maximo, minutos) {
  const contagem = new Map(); // ip -> { total, ate }
  return {
    estourou(ip) {
      const agora = Date.now();
      for (const [chave, c] of contagem) if (c.ate < agora) contagem.delete(chave);
      return (contagem.get(ip)?.total || 0) >= maximo;
    },
    somar(ip) {
      const c = contagem.get(ip) || { total: 0, ate: Date.now() + minutos * 60_000 };
      c.total++;
      contagem.set(ip, c);
    },
    zerar: (ip) => contagem.delete(ip),
  };
}
const senhasErradas = criarLimite(10, 15);
// Folgado de propósito: escolas e redes de celular dividem o mesmo IP entre muitas famílias.
const enviosDeCadastro = criarLimite(100, 10);

// ---------- Login ----------
const DURACAO_SESSAO = 12 * 60 * 60 * 1000;
const resumo = (v) => crypto.createHash('sha256').update(String(v ?? '')).digest('hex');
const tokenDe = (req) => /(?:^|;\s*)sessao=([a-f0-9]{64})/.exec(req.headers.cookie || '')?.[1];

async function exigirAdmin(req) {
  const token = tokenDe(req);
  const [sessao] = token ? await consultar('SELECT 1 AS ok FROM sessoes WHERE token_hash = $1 AND expira_em > now()', [resumo(token)]) : [];
  if (!sessao) throw new Erro(401, 'Entre com a senha para continuar.');
}

async function entrar(ip, senha) {
  if (senhasErradas.estourou(ip)) throw new Erro(429, 'Muitas tentativas. Espere 15 minutos e tente de novo.');
  const correta = senhaAdmin();
  if (!correta || !crypto.timingSafeEqual(Buffer.from(resumo(senha)), Buffer.from(resumo(correta)))) {
    senhasErradas.somar(ip);
    throw new Erro(401, 'Senha incorreta.');
  }
  senhasErradas.zerar(ip);
  await consultar('DELETE FROM sessoes WHERE expira_em < now()');
  const token = crypto.randomBytes(32).toString('hex');
  await consultar('INSERT INTO sessoes (token_hash, expira_em) VALUES ($1, $2)', [resumo(token), new Date(Date.now() + DURACAO_SESSAO)]);
  return token;
}

const cookie = (token, segundos) => ({
  'Set-Cookie': `sessao=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${segundos}${NA_RENDER ? '; Secure' : ''}`,
});

// ---------- Crianças ----------
async function cadastrar(corpo, origem) {
  const { dados, erros } = validarCadastro(corpo);
  if (Object.keys(erros).length) throw new Erro(422, 'Confira os campos marcados.', { erros });
  const [crianca] = await consultar(
    `INSERT INTO criancas (nome, nome_busca, cpf, telefone, nascimento, cidade, endereco, origem)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8) ON CONFLICT (cpf) DO NOTHING RETURNING ${COLUNAS}`,
    [dados.nome, paraBusca(dados.nome), dados.cpf, dados.telefone, dados.nascimento, dados.cidade, dados.endereco, origem]);
  if (!crianca) {
    throw new Erro(409, 'Este CPF já está cadastrado.', { erros: { cpf: 'Este CPF já está cadastrado.' }, cpf: dados.cpf });
  }
  return crianca;
}

async function buscar(q, filtro) {
  const digitos = soDigitos(q);
  const temLetra = /\p{L}/u.test(q);
  const nome = paraBusca(q).replace(/[\\%_]/g, '\\$&');
  // Só números e pontuação: procura no CPF. Com letras: procura no nome.
  const porCpf = digitos && !temLetra ? `%${digitos}%` : '';
  const linhas = await consultar(
    `SELECT ${COLUNAS} FROM criancas
     WHERE (nome_busca LIKE $1 OR cpf LIKE $2)
       AND ($3::text = 'todas' OR ($3::text = 'receberam') = (presente IS NOT NULL))
     ORDER BY id DESC LIMIT ${LIMITE_LISTA + 1}`,
    [`%${nome}%`, porCpf, filtro]);
  return { criancas: linhas.slice(0, LIMITE_LISTA), temMais: linhas.length > LIMITE_LISTA };
}

async function entregar(id, texto) {
  const presente = limpar(texto);
  if (!presente || presente.length > 120) throw new Erro(422, 'Escreva qual presente foi entregue.');
  // "presente IS NULL" garante um só presente, mesmo com dois admins clicando juntos.
  const [entregue] = await consultar(
    `UPDATE criancas SET presente = $1, presente_em = now() WHERE id = $2 AND presente IS NULL RETURNING ${COLUNAS}`,
    [presente, id]);
  if (entregue) return entregue;
  const [crianca] = await consultar(`SELECT ${COLUNAS} FROM criancas WHERE id = $1`, [id]);
  if (!crianca) throw new Erro(404, 'Criança não encontrada.');
  throw new Erro(409, `${crianca.nome} já recebeu o presente: ${crianca.presente}.`, { crianca });
}

// ---------- Rotas ----------
const ARQUIVOS = {
  '/': ['index.html', 'text/html'],
  '/portal': ['portal.html', 'text/html'],
  '/estilo.css': ['estilo.css', 'text/css'],
  '/regras.mjs': ['regras.mjs', 'text/javascript'],
  '/formulario.js': ['formulario.js', 'text/javascript'],
  '/cadastro.js': ['cadastro.js', 'text/javascript'],
  '/portal.js': ['portal.js', 'text/javascript'],
};

async function api(req, res, url) {
  const rota = `${req.method} ${url.pathname}`;

  if (rota === 'POST /api/cadastro') {
    const ip = ipDe(req);
    if (enviosDeCadastro.estourou(ip)) throw new Erro(429, 'Muitos cadastros seguidos. Espere alguns minutos e tente de novo.');
    enviosDeCadastro.somar(ip);
    const { nome } = await cadastrar(await lerJson(req), 'site');
    return json(res, 201, { nome });
  }
  if (rota === 'POST /api/login') {
    const token = await entrar(ipDe(req), (await lerJson(req)).senha);
    return json(res, 200, { ok: true }, cookie(token, DURACAO_SESSAO / 1000));
  }

  if (!url.pathname.startsWith('/api/admin/')) throw new Erro(404, 'Não encontrado.');
  await exigirAdmin(req);

  if (rota === 'POST /api/admin/sair') {
    await consultar('DELETE FROM sessoes WHERE token_hash = $1', [resumo(tokenDe(req))]);
    return json(res, 200, { ok: true }, cookie('', 0));
  }
  if (rota === 'GET /api/admin/criancas') {
    const filtro = url.searchParams.get('filtro');
    const [lista, [totais], presentes] = await Promise.all([
      buscar(url.searchParams.get('q') || '', ['receberam', 'aguardam'].includes(filtro) ? filtro : 'todas'),
      consultar('SELECT COUNT(*)::int AS cadastradas, COUNT(presente)::int AS receberam FROM criancas'),
      // Os mais entregues viram botões, para o admin não digitar toda hora.
      consultar(`SELECT MIN(presente) AS nome FROM criancas WHERE presente IS NOT NULL
        GROUP BY LOWER(presente) ORDER BY COUNT(*) DESC, MAX(presente_em) DESC LIMIT 6`),
    ]);
    return json(res, 200, { ...lista, totais, presentes: presentes.map((p) => p.nome) });
  }
  if (rota === 'POST /api/admin/criancas') return json(res, 201, { crianca: await cadastrar(await lerJson(req), 'portal') });

  const m = /^POST \/api\/admin\/criancas\/(\d{1,9})\/presente$/.exec(rota);
  if (m) return json(res, 200, { crianca: await entregar(Number(m[1]), (await lerJson(req)).presente) });

  throw new Erro(404, 'Não encontrado.');
}

const servidor = http.createServer(async (req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Content-Security-Policy', "default-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data:; frame-ancestors 'none'; form-action 'self'; base-uri 'none'");
  try {
    const url = new URL(req.url, 'http://local');
    if (url.pathname.startsWith('/api/')) return await api(req, res, url);
    const arquivo = ARQUIVOS[url.pathname.replace(/(.)\/$/, '$1')];
    if (!arquivo || !['GET', 'HEAD'].includes(req.method)) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('Página não encontrada.');
    }
    res.writeHead(200, { 'Content-Type': `${arquivo[1]}; charset=utf-8`, 'Cache-Control': 'no-cache' });
    res.end(fs.readFileSync(path.join(__dirname, 'public', arquivo[0])));
  } catch (e) {
    if (!(e instanceof Erro)) console.error(e);
    if (res.headersSent) return res.end();
    json(res, e.status || 500, { erro: e instanceof Erro ? e.message : 'Algo deu errado. Tente de novo.', ...e.extra });
  }
});

servidor.on('error', (e) => parar(e.code === 'EADDRINUSE'
  ? `A porta ${PORTA} já está em uso. O sistema já está aberto em outra janela?`
  : e.message));

async function iniciar() {
  try {
    consultar = await abrirBanco(process.env.DATABASE_URL, PASTA_DADOS);
  } catch (e) {
    parar(`Não consegui abrir o banco de dados: ${e.message}`);
  }
  servidor.listen(PORTA, avisar);
}

function avisar() {
  if (NA_RENDER) return console.log(`Natal das Crianças está no ar na porta ${PORTA}.`);
  const redes = Object.values(os.networkInterfaces()).flat().filter((i) => i.family === 'IPv4' && !i.internal);
  console.log('\n  Natal das Crianças está no ar!\n');
  console.log(`  Cadastro:         http://localhost:${PORTA}`);
  console.log(`  Portal do admin:  http://localhost:${PORTA}/portal`);
  for (const r of redes) console.log(`  Na mesma rede:    http://${r.address}:${PORTA}`);
  console.log(`\n  Senha do portal:  ${process.env.SENHA_ADMIN ? 'a SENHA_ADMIN do arquivo .env' : `está no arquivo ${ARQUIVO_SENHA}`}`);
  console.log(`  Banco de dados:   ${process.env.DATABASE_URL ? 'Neon (DATABASE_URL)' : 'local, só neste computador'}`);
  console.log('  Para desligar, feche esta janela.\n');
}

iniciar();
