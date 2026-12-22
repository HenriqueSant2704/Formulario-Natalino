import { api, montarFormulario } from '/formulario.js';

const $ = (id) => document.getElementById(id);
const form = $('form');
const formulario = montarFormulario(form, $('campos'));
const botao = form.querySelector('[type=submit]');

form.addEventListener('submit', async (ev) => {
  ev.preventDefault();
  $('aviso').textContent = '';
  botao.disabled = true;
  try {
    const { nome } = await api('POST', '/api/cadastro', formulario.dados());
    $('pronto-titulo').textContent = `Parabéns, ${nome.split(' ')[0]}!`;
    form.hidden = true;
    $('pronto').hidden = false;
    $('presente').classList.add('aberta');
    $('pronto-titulo').focus({ preventScroll: true });
    $('presente').scrollIntoView({ block: 'center' });
    formulario.limpar();
  } catch (e) {
    formulario.mostrarErros(e.dados.erros);
    $('aviso').textContent = e.status === 409
      ? 'Este CPF já está cadastrado. É um cadastro por criança: agora é só buscar o presente dia 25/12 na Praça Central, em São Gabriel.'
      : e.message;
  } finally {
    botao.disabled = false;
  }
});

$('outra').addEventListener('click', () => {
  $('pronto').hidden = true;
  form.hidden = false;
  $('presente').classList.remove('aberta');
  form.elements.nome.focus();
});

const flocos = $('flocos');
for (let i = 0; i < 45; i++) {
  const f = document.createElement('i');
  const t = 3 + Math.random() * 6;
  Object.assign(f.style, {
    left: `${Math.random() * 100}%`, width: `${t}px`, height: `${t}px`, opacity: 0.4 + Math.random() * 0.6,
    animationDuration: `${9 + Math.random() * 10}s`, animationDelay: `-${Math.random() * 19}s`,
  });
  flocos.append(f);
}
