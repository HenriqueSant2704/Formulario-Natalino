// Regras do cadastro. O mesmo arquivo roda no navegador (aviso na hora) e no servidor (decisão final).
const IDADE_MAXIMA = 17;

const soDigitos = (v) => String(v ?? '').replace(/\D/g, '');
const limpar = (v) => String(v ?? '').replace(/[\s\p{Cc}]+/gu, ' ').trim();

// Tira acentos e maiúsculas, para "jose" encontrar "José".
const paraBusca = (v) => limpar(v).normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

function cpfValido(valor) {
  const cpf = soDigitos(valor);
  if (cpf.length !== 11 || /^(\d)\1{10}$/.test(cpf)) return false;
  const digito = (n) => {
    let soma = 0;
    for (let i = 0; i < n; i++) soma += Number(cpf[i]) * (n + 1 - i);
    return ((soma * 10) % 11) % 10;
  };
  return digito(9) === Number(cpf[9]) && digito(10) === Number(cpf[10]);
}

// Só letras, com pelo menos duas palavras de verdade: "Felipe", "Felipe S" e "Felipe da" não passam.
function nomeCompleto(nome) {
  if (nome.length > 120 || !/^[\p{L}\p{M}\s'’.-]+$/u.test(nome)) return false;
  const palavras = nome.split(' ').filter((p) => /\p{L}.*\p{L}/u.test(p) && !/^(d[aeo]s?|e)$/i.test(p));
  return palavras.length >= 2;
}

function idade(nascimento, hoje = new Date()) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(nascimento);
  if (!m) return null;
  const [ano, mes, dia] = m.slice(1).map(Number);
  const d = new Date(ano, mes - 1, dia);
  if (d.getFullYear() !== ano || d.getMonth() !== mes - 1 || d.getDate() !== dia) return null;
  const jaFezAniversario =
    hoje.getMonth() > mes - 1 || (hoje.getMonth() === mes - 1 && hoje.getDate() >= dia);
  return hoje.getFullYear() - ano - (jaFezAniversario ? 0 : 1);
}

function validarCadastro(corpo) {
  const dados = {
    nome: limpar(corpo.nome),
    cpf: soDigitos(corpo.cpf),
    telefone: soDigitos(corpo.telefone),
    nascimento: limpar(corpo.nascimento),
    cidade: limpar(corpo.cidade),
    endereco: limpar(corpo.endereco),
  };
  const erros = {};

  if (!nomeCompleto(dados.nome)) erros.nome = 'Escreva o nome e o sobrenome da criança.';
  if (!dados.cpf) erros.cpf = 'Escreva o CPF da criança.';
  else if (!cpfValido(dados.cpf)) erros.cpf = 'Este CPF não existe. Confira os números.';
  if (!/^\d{10,11}$/.test(dados.telefone)) erros.telefone = 'Escreva o telefone com DDD.';

  const anos = idade(dados.nascimento);
  if (anos === null) erros.nascimento = 'Escreva uma data válida, com dia, mês e ano.';
  else if (anos < 0) erros.nascimento = 'Esta data ainda não chegou. Confira o ano.';
  else if (anos > IDADE_MAXIMA) erros.nascimento = `O presente é para quem tem até ${IDADE_MAXIMA} anos. Use a data da criança.`;

  if (dados.cidade.length < 2 || dados.cidade.length > 80) erros.cidade = 'Escreva o nome da cidade.';
  if (dados.endereco.length < 5 || dados.endereco.length > 200) erros.endereco = 'Escreva a rua, o número e o bairro.';
  if (corpo.autorizacao !== true) erros.autorizacao = 'O responsável precisa autorizar o cadastro.';

  return { dados, erros };
}

export { IDADE_MAXIMA, soDigitos, limpar, paraBusca, cpfValido, nomeCompleto, idade, validarCadastro };
