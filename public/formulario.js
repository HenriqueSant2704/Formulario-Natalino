// Formulário da criança, usado no cadastro público e no portal.
const CAMPOS = [
  ['nome', 'Nome completo da criança', 'largo', 'autocomplete="off" autocapitalize="words" maxlength="120"'],
  ['cpf', 'CPF da criança', '', 'inputmode="numeric" autocomplete="off" placeholder="000.000.000-00" maxlength="14"'],
  ['nascimento', 'Data de nascimento', '', 'type="date" min="2000-01-01"'],
  ['telefone', 'Telefone do responsável', '', 'type="tel" autocomplete="tel" placeholder="(00) 00000-0000" maxlength="15"'],
  ['cidade', 'Cidade', '', 'autocomplete="address-level2" maxlength="80"'],
  ['endereco', 'Endereço', 'largo', 'autocomplete="street-address" placeholder="Rua, número e bairro" maxlength="200"'],
];

export const mascaraCpf = (v) =>
  v.replace(/\D/g, '').slice(0, 11).replace(/^(\d{3})(\d)/, '$1.$2').replace(/^(\d{3}\.\d{3})(\d)/, '$1.$2').replace(/^(\d{3}\.\d{3}\.\d{3})(\d)/, '$1-$2');

export const mascaraTelefone = (v) => {
  const d = v.replace(/\D/g, '').slice(0, 11);
  if (d.length < 3) return d;
  const corte = d.length > 10 ? 7 : 6;
  return `(${d.slice(0, 2)}) ${d.slice(2, corte)}${d.length > corte ? '-' + d.slice(corte) : ''}`;
};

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

export function aplicarMascara(input, mascara) {
  input.addEventListener('input', () => {
    // Só formata com o cursor no fim, para não atrapalhar correções no meio.
    if (input.selectionStart === input.value.length) input.value = mascara(input.value);
  });
  input.addEventListener('blur', () => { input.value = mascara(input.value); });
}

export function montarFormulario(form, lugar) {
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
  aplicarMascara(campos.cpf, mascaraCpf);
  aplicarMascara(campos.telefone, mascaraTelefone);

  const marcar = (nome, mensagem) => {
    form.querySelector(`#e-${nome}`).textContent = mensagem || '';
    campos[nome].setAttribute('aria-invalid', String(Boolean(mensagem)));
  };
  const nomes = [...CAMPOS.map(([nome]) => nome), 'autorizacao'];
  nomes.forEach((nome) => campos[nome].addEventListener('input', () => marcar(nome)));

  return {
    dados: () => Object.fromEntries(nomes.map((n) => [n, n === 'autorizacao' ? campos[n].checked : campos[n].value])),
    mostrarErros(erros = {}) {
      nomes.forEach((nome) => marcar(nome, erros[nome]));
      const primeiro = nomes.find((nome) => erros[nome]);
      if (primeiro) campos[primeiro].focus();
    },
    limpar() { form.reset(); nomes.forEach((nome) => marcar(nome)); },
  };
}
