const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { cpfValido, nomeCompleto, idade } = require('./public/regras.mjs');

const PORTA = 3987;
const base = `http://localhost:${PORTA}`;
const ANA = { nome: 'Ana Júlia Souza', cpf: '529.982.247-25', telefone: '(81) 99999-0000', nascimento: '2018-05-10', cidade: 'Recife', endereco: 'Rua das Flores, 10, Centro', autorizacao: true };
const BETO = { ...ANA, nome: 'Beto Lima', cpf: '111.444.777-35' };

let cookie = '';
async function chamar(metodo, rota, corpo) {
  const r = await fetch(base + rota, { method: metodo, headers: { 'Content-Type': 'application/json', cookie }, body: corpo && JSON.stringify(corpo) });
  return { status: r.status, corpo: await r.json(), cookie: r.headers.get('set-cookie') };
}

test('CPF e idade', () => {
  assert.ok(cpfValido('529.982.247-25'));
  assert.ok(!cpfValido('529.982.247-24'));
  assert.ok(!cpfValido('111.111.111-11'));
  assert.equal(idade('2018-12-23', new Date(2026, 11, 22)), 7);
  assert.equal(idade('2018-12-22', new Date(2026, 11, 22)), 8);
  assert.equal(idade('2018-02-31'), null);
});

test('nome precisa de sobrenome', () => {
  for (const nome of ['Felipe Souza', "Ana D'Ávila", 'João da Silva', 'Maria-Clara Lima']) assert.ok(nomeCompleto(nome), nome);
  for (const nome of ['', 'Felipe', 'Felipe S', 'Felipe da', 'Felipe 123', 'Beto <b>Lima</b>']) assert.ok(!nomeCompleto(nome), nome);
});

test('máscaras', async () => {
  const m = await import('./public/formulario.js');
  assert.equal(m.mascaraCpf('52998224725999'), '529.982.247-25');
  assert.equal(m.mascaraData('10052018'), '10/05/2018');
  assert.equal(m.mascaraTelefone('8'), '(8');
  assert.equal(m.mascaraTelefone('8133334444'), '(81) 3333-4444');
  assert.equal(m.mascaraTelefone('+55 81 99999-0000'), '(81) 99999-0000');
  assert.equal(m.mascaraNome('MARIA  da silva 2'), 'Maria da Silva ');
  assert.equal(m.mascaraNome('ângela d’ávila'), 'Ângela D’Ávila');
  assert.equal(m.mascaraEndereco('rua das flores, 10 - centro'), 'Rua das Flores, 10 - Centro');
});

test('do cadastro à entrega', async (t) => {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'natal-'));
  const proc = spawn(process.execPath, ['server.js'], { cwd: __dirname, env: { ...process.env, PORTA, PASTA_DADOS: pasta, DATABASE_URL: process.env.TESTE_DATABASE_URL || '', SENHA_ADMIN: '', RENDER: '' } });
  t.after(async () => {
    const fim = new Promise((r) => proc.once('exit', r));
    proc.kill();
    await fim;
    fs.rmSync(pasta, { recursive: true, force: true });
  });
  await new Promise((r, falha) => { proc.stdout.once('data', r); proc.once('exit', falha); });

  // Cadastro público
  assert.equal((await chamar('POST', '/api/cadastro', ANA)).status, 201);
  assert.equal((await chamar('POST', '/api/cadastro', { ...ANA, cpf: '52998224725' })).status, 409);
  const ruim = await chamar('POST', '/api/cadastro', {});
  assert.equal(ruim.status, 422);
  assert.equal(Object.keys(ruim.corpo.erros).length, 7);
  assert.ok((await chamar('POST', '/api/cadastro', { ...BETO, nascimento: '1990-01-01' })).corpo.erros.nascimento);

  // Portal fechado sem senha
  assert.equal((await chamar('GET', '/api/admin/criancas')).status, 401);
  assert.equal((await chamar('POST', '/api/admin/criancas/1/presente', { presente: 'Bola' })).status, 401);
  assert.equal((await chamar('POST', '/api/login', { senha: 'errada' })).status, 401);
  const senha = fs.readFileSync(path.join(pasta, 'senha-admin.txt'), 'utf8').trim();
  cookie = (await chamar('POST', '/api/login', { senha })).cookie.split(';')[0];

  // Busca e cadastro na hora
  assert.equal((await chamar('POST', '/api/admin/criancas', BETO)).status, 201);
  const nomes = async (q, f = '') => (await chamar('GET', `/api/admin/criancas?q=${encodeURIComponent(q)}&filtro=${f}`)).corpo.criancas.map((c) => c.nome);
  assert.deepEqual(await nomes('ana julia'), [ANA.nome]);
  assert.deepEqual(await nomes('529.982'), [ANA.nome]);
  assert.deepEqual(await nomes('%'), []);
  assert.equal((await nomes('')).length, 2);
  assert.equal((await chamar('POST', '/api/admin/criancas/999999999/presente', { presente: 'Bola' })).status, 404);

  // Um presente por criança, mesmo com cliques ao mesmo tempo
  const id = (await chamar('GET', '/api/admin/criancas?q=ana')).corpo.criancas[0].id;
  assert.equal((await chamar('POST', `/api/admin/criancas/${id}/presente`, { presente: ' ' })).status, 422);
  const varios = await Promise.all(Array.from({ length: 8 }, (_, i) => chamar('POST', `/api/admin/criancas/${id}/presente`, { presente: `Bola ${i}` })));
  assert.deepEqual(varios.map((r) => r.status).sort(), [200, 409, 409, 409, 409, 409, 409, 409]);
  assert.deepEqual(await nomes('', 'receberam'), [ANA.nome]);
  assert.deepEqual(await nomes('', 'aguardam'), [BETO.nome]);
  assert.match((await chamar('GET', '/api/admin/criancas')).corpo.presentes.join(), /^Bola \d$/);

  // Sair encerra a sessão; muitas senhas erradas bloqueiam
  await chamar('POST', '/api/admin/sair', {});
  assert.equal((await chamar('GET', '/api/admin/criancas')).status, 401);
  for (let i = 0; i < 10; i++) await chamar('POST', '/api/login', { senha: 'x' });
  assert.equal((await chamar('POST', '/api/login', { senha })).status, 429);
});
