// Banco Postgres. Na internet usa o Neon (DATABASE_URL).
// No seu computador, sem DATABASE_URL, usa um Postgres local dentro da pasta de dados.
const path = require('node:path');

const TABELAS = [
  `CREATE TABLE IF NOT EXISTS criancas (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    nome TEXT NOT NULL,
    nome_busca TEXT NOT NULL,
    cpf TEXT NOT NULL UNIQUE,
    telefone TEXT NOT NULL,
    nascimento TEXT NOT NULL,
    cidade TEXT NOT NULL,
    endereco TEXT NOT NULL,
    origem TEXT NOT NULL,
    cadastrado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
    presente TEXT,
    presente_em TIMESTAMPTZ
  )`,
  // Guarda só o resumo (hash) do token. Assim o login continua valendo quando a Render reinicia.
  `CREATE TABLE IF NOT EXISTS sessoes (
    token_hash TEXT PRIMARY KEY,
    expira_em TIMESTAMPTZ NOT NULL
  )`,
];

async function abrirBanco(url, pastaDados) {
  let banco;
  if (url) {
    const { Pool } = require('pg');
    banco = new Pool({ connectionString: url, max: 5, connectionTimeoutMillis: 15_000 });
    // O Neon fecha conexões paradas quando dorme. Sem isto, o servidor cairia junto.
    banco.on('error', (e) => console.error('Conexão com o banco encerrada:', e.message));
  } else {
    const { PGlite } = require('@electric-sql/pglite');
    banco = await PGlite.create(path.join(pastaDados, 'postgres'));
  }
  for (const tabela of TABELAS) await banco.query(tabela);
  return async (sql, valores) => (await banco.query(sql, valores)).rows;
}

module.exports = { abrirBanco };
