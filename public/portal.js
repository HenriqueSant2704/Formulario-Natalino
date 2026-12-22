import { api, montarFormulario, mascaraCpf, mascaraTelefone, dataBr } from '/formulario.js';

const $ = (id) => document.getElementById(id);
const formulario = montarFormulario($('f-nova'), $('n-campos'));
let filtro = 'todas';
let pedido = 0;
let atual = null;
let ultima = null; // última resposta mostrada na tela
let assinatura = '';

// Cria elementos com textContent: nada digitado no cadastro vira HTML.
function el(tag, props = {}, ...filhos) {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...filhos);
  return e;
}

function mostrarLogin() {
  document.querySelectorAll('dialog[open]').forEach((d) => d.close());
  $('painel').hidden = $('sair').hidden = true;
  $('resultado').replaceChildren();
  assinatura = '';
  $('login').hidden = false;
  $('senha').focus();
}

// Sessão vencida em qualquer ação volta para a tela de senha.
async function admin(metodo, rota, corpo) {
  try {
    return await api(metodo, `/api/admin/${rota}`, corpo);
  } catch (e) {
    if (e.status === 401) mostrarLogin();
    throw e;
  }
}

let relogio;
function recado(texto) {
  $('recado').textContent = texto;
  clearTimeout(relogio);
  relogio = setTimeout(() => { $('recado').textContent = ''; }, 5000);
}

function idade(nascimento) {
  const [a, m, d] = nascimento.split('-').map(Number);
  const h = new Date();
  const anos = h.getFullYear() - a - (h.getMonth() + 1 < m || (h.getMonth() + 1 === m && h.getDate() < d) ? 1 : 0);
  return anos === 1 ? '1 ano' : `${anos} anos`;
}

function cartao(c) {
  const info = el('div', {},
    el('h3', { textContent: c.nome }),
    el('p', { className: 'cpf', textContent: `CPF ${mascaraCpf(c.cpf)}` }),
    el('p', { textContent: `${idade(c.nascimento)}, nasceu em ${dataBr(c.nascimento)}. Telefone ${mascaraTelefone(c.telefone)}` }),
    el('p', { textContent: `${c.endereco}, ${c.cidade}` }));

  let lado;
  if (c.presente) {
    const quando = new Date(c.presente_em).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
    lado = el('div', { className: 'entregue' }, el('strong', { textContent: 'Já recebeu' }), `${c.presente}, em ${quando}`);
  } else {
    lado = el('button', { className: 'botao verde', type: 'button', textContent: 'Registrar presente', onclick: () => abrirPresente(c) });
  }
  return el('li', { className: `crianca${c.presente ? ' recebeu' : ''}` }, info, lado);
}

async function carregar() {
  const meu = ++pedido;
  const q = $('q').value.trim();
  let r;
  try {
    r = await admin('GET', `criancas?q=${encodeURIComponent(q)}&filtro=${filtro}`);
  } catch (e) {
    if (e.status !== 401 && meu === pedido) $('resultado').replaceChildren(el('div', { className: 'aviso', textContent: e.message }));
    return;
  }
  if (meu !== pedido) return; // chegou uma busca mais nova
  $('login').hidden = true;
  $('painel').hidden = $('sair').hidden = false;

  // Nada mudou desde a última vez: não mexe na tela.
  const nova = JSON.stringify([q, filtro, r]);
  if (nova === assinatura) return;
  assinatura = nova;
  ultima = r;

  const { cadastradas, receberam } = r.totais;
  $('andamento-texto').textContent = cadastradas ? `${receberam} de ${cadastradas} presentes entregues` : 'Os presentes entregues aparecem aqui';
  $('andamento-barra').style.width = `${cadastradas ? (receberam / cadastradas) * 100 : 0}%`;
  const numeros = { todas: cadastradas, receberam, aguardam: cadastradas - receberam };
  for (const b of $('filtros').children) {
    b.querySelector('b').textContent = numeros[b.dataset.filtro];
    b.setAttribute('aria-pressed', String(b.dataset.filtro === filtro));
  }

  if (!r.criancas.length) {
    const vazio = el('div', { className: 'vazio' });
    if (q && filtro !== 'todas') {
      vazio.append(el('p', { textContent: `Ninguém com “${q}” neste filtro.` }),
        el('button', { className: 'botao claro', type: 'button', textContent: 'Buscar em todas', onclick: () => mudarFiltro('todas') }));
    } else if (q) {
      vazio.append(el('p', { textContent: `“${q}” ainda não tem cadastro.` }),
        el('button', { className: 'botao', type: 'button', textContent: 'Cadastrar agora', onclick: () => abrirNova(q) }));
    } else {
      vazio.append(el('p', { textContent: { todas: 'Nenhuma criança cadastrada ainda.', aguardam: 'Nenhum presente para entregar no momento.', receberam: 'Nenhum presente entregue ainda.' }[filtro] }));
    }
    $('resultado').replaceChildren(vazio);
    return;
  }
  const lista = el('ul', { className: 'lista' }, ...r.criancas.map(cartao));
  $('resultado').replaceChildren(lista);
  if (r.temMais) $('resultado').append(el('p', { className: 'nota', textContent: 'Mostrando os 50 cadastros mais recentes. Use a busca para achar os outros.' }));
}

function mudarFiltro(novo) { filtro = novo; carregar(); }

function abrirPresente(c) {
  atual = c;
  $('p-nome').textContent = `Presente de ${c.nome}`;
  $('p-resumo').textContent = `CPF ${mascaraCpf(c.cpf)}, ${idade(c.nascimento)}`;
  $('p-texto').value = $('p-aviso').textContent = '';
  $('p-sugestoes').replaceChildren(...(ultima?.presentes || []).map((nome) =>
    el('button', { type: 'button', textContent: nome, onclick: () => { $('p-texto').value = nome; $('f-presente').querySelector('[type=submit]').focus(); } })));
  $('d-presente').showModal();
  $('p-texto').focus();
}

function abrirNova(q = '') {
  formulario.limpar();
  $('n-aviso').textContent = '';
  const campos = $('f-nova').elements;
  if (/\p{L}/u.test(q)) campos.nome.value = q;
  else campos.cpf.value = mascaraCpf(q);
  $('d-nova').showModal();
  (campos.nome.value ? campos.cpf : campos.nome).focus();
}

async function enviar(form, acao) {
  const botao = form.querySelector('[type=submit]');
  if (botao.disabled) return;
  botao.disabled = true;
  try { await acao(); } finally { botao.disabled = false; }
}

$('login').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  $('erro-login').textContent = '';
  try {
    await api('POST', '/api/login', { senha: $('senha').value });
    $('senha').value = '';
    await carregar();
    $('q').focus();
  } catch (e) {
    $('erro-login').textContent = e.message;
  }
});

$('sair').addEventListener('click', async () => {
  try { await admin('POST', 'sair', {}); } catch (e) { if (e.status !== 401) return recado(e.message); }
  $('q').value = '';
  filtro = 'todas';
  mostrarLogin();
});

$('f-presente').addEventListener('submit', (ev) => {
  ev.preventDefault();
  enviar(ev.target, async () => {
    try {
      const { crianca } = await admin('POST', `criancas/${atual.id}/presente`, { presente: $('p-texto').value });
      $('d-presente').close();
      recado(`Presente de ${crianca.nome} registrado!`);
    } catch (e) {
      $('p-aviso').textContent = e.message;
      if (e.status !== 409) return;
    }
    await carregar();
  });
});

$('f-nova').addEventListener('submit', (ev) => {
  ev.preventDefault();
  enviar(ev.target, async () => {
    $('n-aviso').textContent = '';
    try {
      const { crianca } = await admin('POST', 'criancas', formulario.dados());
      $('d-nova').close();
      $('q').value = mascaraCpf(crianca.cpf);
      filtro = 'todas';
      await carregar();
      abrirPresente(crianca);
    } catch (e) {
      if (e.status === 409) {
        // Já existe: mostra o cadastro que está no sistema.
        $('d-nova').close();
        $('q').value = mascaraCpf(e.dados.cpf);
        filtro = 'todas';
        recado('Este CPF já estava cadastrado. Veja abaixo.');
        return carregar();
      }
      formulario.mostrarErros(e.dados.erros);
      $('n-aviso').textContent = e.message;
    }
  });
});

let espera;
$('q').addEventListener('input', () => { clearTimeout(espera); espera = setTimeout(carregar, 200); });
// Enter com uma só criança na lista já abre a entrega.
$('q').addEventListener('keydown', async (ev) => {
  if (ev.key !== 'Enter' || !$('q').value.trim()) return;
  ev.preventDefault();
  clearTimeout(espera);
  await carregar();
  if (ultima?.criancas.length !== 1 || document.querySelector('dialog[open]')) return;
  const [c] = ultima.criancas;
  if (c.presente) recado(`${c.nome} já recebeu: ${c.presente}`);
  else abrirPresente(c);
});
// Mantém a tela em dia quando outra pessoa cadastra ou entrega em outro aparelho.
setInterval(() => {
  if (!document.hidden && !$('painel').hidden && !document.querySelector('dialog[open]')) carregar();
}, 20_000);
$('nova').addEventListener('click', () => abrirNova());
$('filtros').addEventListener('click', (ev) => {
  const b = ev.target.closest('button');
  if (b) mudarFiltro(b.dataset.filtro);
});
document.querySelectorAll('[data-fechar]').forEach((b) => b.addEventListener('click', () => b.closest('dialog').close()));

carregar();
