// Formulário da criança, usado no cadastro público e no portal.
import { validarCadastro } from './regras.mjs';

const CAMPOS = [
  ['nome', 'Nome e sobrenome da criança', 'largo', 'autocomplete="off" autocapitalize="words" placeholder="Ex.: Felipe Souza" maxlength="120"'],
  ['cpf', 'CPF da criança', '', 'inputmode="numeric" autocomplete="off" placeholder="000.000.000-00"'],
  ['nascimento', 'Data de nascimento', '', 'inputmode="numeric" autocomplete="off" placeholder="dd/mm/aaaa"'],
  ['telefone', 'Telefone do responsável', '', 'type="tel" autocomplete="tel" placeholder="(00) 00000-0000"'],
  ['cidade', 'Cidade', '', 'autocomplete="address-level2" autocapitalize="words" placeholder="Ex.: São Gabriel" maxlength="80"'],
  ['endereco', 'Endereço', 'largo', 'autocomplete="street-address" autocapitalize="words" placeholder="Rua, número e bairro" maxlength="200"'],
];

export const mascaraCpf = (v) =>
  v.replace(/\D/g, '').slice(0, 11).replace(/^(\d{3})(\d)/, '$1.$2').replace(/^(\d{3}\.\d{3})(\d)/, '$1.$2').replace(/^(\d{3}\.\d{3}\.\d{3})(\d)/, '$1-$2');

export const mascaraTelefone = (v) => {
  let d = v.replace(/\D/g, '');
  if (d.length > 11 && d.startsWith('55')) d = d.slice(2); // preenchimento automático com +55
  d = d.slice(0, 11);
  if (!d) return '';
  if (d.length < 3) return `(${d}`;
  const corte = d.length > 10 ? 7 : 6;
  return `(${d.slice(0, 2)}) ${d.slice(2, corte)}${d.length > corte ? '-' + d.slice(corte) : ''}`;
};

export const mascaraData = (v) =>
  v.replace(/\D/g, '').slice(0, 8).replace(/^(\d{2})(\d)/, '$1/$2').replace(/^(\d{2}\/\d{2})(\d)/, '$1/$2');

const LIGACOES = new Set(['da', 'de', 'do', 'das', 'dos', 'e']);
const maiusculas = (v) => v.replace(/^\s+/, '').replace(/\s{2,}/g, ' ')
  .toLowerCase()
  .replace(/[\p{L}\p{N}]+/gu, (p, i) => (i > 0 && LIGACOES.has(p) ? p : p[0].toUpperCase() + p.slice(1)));

// Nome e cidade: só letras, espaço, hífen, ponto e apóstrofo.
export const mascaraNome = (v) => maiusculas(v.replace(/[^\p{L}\p{M}\s'’.-]/gu, ''));
export const mascaraEndereco = (v) => maiusculas(v.replace(/[^\p{L}\p{M}\p{N}\s'’.,ºª°/()-]/gu, ''));

const dataIso = (br) => (/^\d{2}\/\d{2}\/\d{4}$/.test(br) ? br.split('/').reverse().join('-') : '');
export const dataBr = (iso) => iso.split('-').reverse().join('/');

export async function api(metodo, rota, corpo) {
  let r;
  try {
    r = await fetch(rota, { method: metodo, headers: { 'Content-Type': 'application/json' }, body: corpo && JSON.stringify(corpo) });
  } catch {
    throw Object.assign(new Error('Sem conexão com o sistema. Confira a internet e tente de novo.'), { dados: {} });
  }
  const dados = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(dados.erro || 'Algo deu errado. Tente de novo.'), { status: r.status, dados });
  return dados;
}

// Formata a cada tecla e mantém o cursor no lugar quando a pessoa corrige no meio.
function mascaraNumeros(input, mascara) {
  input.addEventListener('input', () => {
    const antes = input.value.slice(0, input.selectionStart).replace(/\D/g, '').length;
    const noFim = input.selectionStart === input.value.length;
    input.value = mascara(input.value);
    let pos = input.value.length;
    if (!noFim) {
      pos = 0;
      for (let faltam = antes; faltam > 0 && pos < input.value.length; pos++) {
        if (/\d/.test(input.value[pos])) faltam--;
      }
    }
    input.setSelectionRange(pos, pos);
  });
}

function mascaraTexto(input, mascara) {
  const formatar = () => {
    const pos = mascara(input.value.slice(0, input.selectionStart)).length;
    const novo = mascara(input.value);
    if (novo === input.value) return;
    input.value = novo;
    input.setSelectionRange(pos, pos);
  };
  // Teclados de celular montam a palavra aos poucos: mexer no meio dela duplicaria letras.
  input.addEventListener('input', (ev) => { if (!ev.isComposing) formatar(); });
  input.addEventListener('compositionend', formatar);
  input.addEventListener('blur', () => { input.value = mascara(input.value).trim(); });
}

// aoAvancar recebe quais campos já estão certos, na ordem da tela.
export function montarFormulario(form, lugar, aoAvancar = () => {}) {
  lugar.className = 'campos';
  lugar.innerHTML = CAMPOS.map(([nome, rotulo, classe, extra]) => `
    <div class="campo ${classe}">
      <label for="c-${nome}">${rotulo}</label>
      <input id="c-${nome}" name="${nome}" aria-describedby="e-${nome}" ${extra}>
      <span class="erro" id="e-${nome}"></span>
    </div>`).join('') + `
    <div class="aceite">
      <label><input type="checkbox" name="autorizacao" aria-describedby="e-autorizacao">
      <span>O responsável autoriza o uso destes dados somente para a entrega do presente de Natal.</span></label>
      <span class="erro" id="e-autorizacao"></span>
    </div>`;

  const campos = form.elements;
  mascaraNumeros(campos.cpf, mascaraCpf);
  mascaraNumeros(campos.nascimento, mascaraData);
  mascaraNumeros(campos.telefone, mascaraTelefone);
  mascaraTexto(campos.nome, mascaraNome);
  mascaraTexto(campos.cidade, mascaraNome);
  mascaraTexto(campos.endereco, mascaraEndereco);

  const marcar = (nome, mensagem) => {
    form.querySelector(`#e-${nome}`).textContent = mensagem || '';
    campos[nome].setAttribute('aria-invalid', String(Boolean(mensagem)));
  };
  const nomes = [...CAMPOS.map(([nome]) => nome), 'autorizacao'];
  const dados = () => ({
    ...Object.fromEntries(CAMPOS.map(([nome]) => [nome, campos[nome].value])),
    nascimento: dataIso(campos.nascimento.value),
    autorizacao: campos.autorizacao.checked,
  });
  const conferir = () => {
    const { erros } = validarCadastro(dados());
    nomes.forEach((nome) => campos[nome].closest('.campo')?.classList.toggle('certo', !erros[nome]));
    aoAvancar(nomes.map((nome) => !erros[nome]));
    return erros;
  };
  nomes.forEach((nome) => {
    campos[nome].addEventListener('input', () => { marcar(nome); conferir(); });
    campos[nome].addEventListener('blur', () => {
      // Espera um pouco: se o aviso aparecesse já, empurraria o botão no meio do clique.
      setTimeout(() => {
        const erros = conferir();
        if (campos[nome].value && campos[nome].type !== 'checkbox' && document.activeElement !== campos[nome]) marcar(nome, erros[nome]);
      }, 200);
    });
  });

  return {
    dados,
    conferir,
    mostrarErros(erros = {}) {
      nomes.forEach((nome) => marcar(nome, erros[nome]));
      const primeiro = nomes.find((nome) => erros[nome]);
      if (primeiro) campos[primeiro].focus();
    },
    limpar() { form.reset(); nomes.forEach((nome) => marcar(nome)); conferir(); },
  };
}
