import { api, montarFormulario } from './formulario.js';

const $ = (id) => document.getElementById(id);
const NATAL = new Date(2026, 11, 25);
const semMovimento = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- Cadastro ----------
const form = $('form');
const luzes = [...$('varal').querySelectorAll('i')];
const formulario = montarFormulario(form, $('campos'), (certos) => {
  luzes.forEach((luz, i) => luz.classList.toggle('acesa', certos[i]));
});
const botao = form.querySelector('[type=submit]');
let convidado = '';

form.addEventListener('submit', async (ev) => {
  ev.preventDefault();
  if (botao.disabled) return;
  $('aviso').textContent = '';
  botao.disabled = true;
  botao.textContent = 'Enviando...';
  try {
    const { nome } = await api('POST', '/api/cadastro', formulario.dados());
    convidado = nome;
    $('pronto-titulo').textContent = `Parabéns, ${nome.split(' ')[0]}!`;
    $('convite-nome').textContent = nome;
    form.hidden = true;
    $('pronto').hidden = false;
    $('presente').classList.add('aberta');
    $('pronto-titulo').focus({ preventScroll: true });
    $('presente').scrollIntoView({ block: 'center' });
    formulario.limpar();
    soltarConfete();
  } catch (e) {
    formulario.mostrarErros(e.dados.erros);
    $('aviso').textContent = e.status === 409
      ? 'Este CPF já está cadastrado. É um cadastro por criança: agora é só buscar o presente dia 25/12 na Praça Central, em São Gabriel.'
      : e.message;
  } finally {
    botao.disabled = false;
    botao.textContent = 'Quero meu presente';
  }
});

$('outra').addEventListener('click', () => {
  $('pronto').hidden = true;
  form.hidden = false;
  $('presente').classList.remove('aberta');
  form.elements.nome.focus();
});

function soltarConfete() {
  if (semMovimento) return;
  const { left, top, width } = $('presente').getBoundingClientRect();
  const cores = ['#ffc93c', '#d3202f', '#1d9455', '#3f62b8', '#ffffff'];
  for (let i = 0; i < 70; i++) {
    const p = document.createElement('i');
    const angulo = Math.PI * (1.08 + Math.random() * 0.84);
    const forca = 140 + Math.random() * 320;
    p.className = 'confete';
    p.style.cssText = `left:${left + width / 2}px;top:${top + 40}px;width:${7 + Math.random() * 7}px;height:${7 + Math.random() * 9}px;`
      + `background:${cores[i % 5]};border-radius:${i % 3 ? 2 : 50}${i % 3 ? 'px' : '%'};`
      + `--x:${Math.cos(angulo) * forca}px;--y:${Math.sin(angulo) * forca + 120}px;--g:${Math.random() * 900}deg`;
    p.addEventListener('animationend', () => p.remove());
    document.body.append(p);
  }
}

// ---------- Convite em imagem ----------
async function desenharConvite(nome) {
  await Promise.allSettled([document.fonts.load('800 80px "Baloo 2"'), document.fonts.load('700 40px "Nunito"')]);
  const tela = Object.assign(document.createElement('canvas'), { width: 1080, height: 1350 });
  const c = tela.getContext('2d');
  const titulo = (px) => `800 ${px}px "Baloo 2", sans-serif`;
  const texto = (px) => `700 ${px}px "Nunito", sans-serif`;
  const escrever = (t, y, fonte, cor) => { c.font = fonte; c.fillStyle = cor; c.fillText(t, 540, y, 860); };

  const ceu = c.createLinearGradient(0, 0, 0, 1350);
  [[0, '#0e1a4d'], [0.55, '#2a3e95'], [0.8, '#7a72c6'], [1, '#f4b6a8']].forEach(([p, cor]) => ceu.addColorStop(p, cor));
  c.fillStyle = ceu;
  c.fillRect(0, 0, 1080, 1350);
  c.fillStyle = '#ffffff';
  for (let i = 0; i < 90; i++) {
    c.globalAlpha = 0.35 + ((i * 37) % 60) / 100;
    c.beginPath();
    c.arc((i * 397) % 1080, (i * 613) % 1180, 2 + (i % 5), 0, 7);
    c.fill();
  }
  c.globalAlpha = 1;
  c.fillStyle = '#f1f6ff';
  c.beginPath();
  c.ellipse(540, 1420, 900, 260, 0, 0, 7);
  c.fill();

  // Caixa de presente
  c.fillStyle = '#ffffff';
  c.beginPath(); c.roundRect(90, 330, 900, 800, [0, 0, 44, 44]); c.fill();
  c.fillStyle = '#d3202f';
  c.beginPath(); c.roundRect(66, 240, 948, 104, 20); c.fill();
  c.fillStyle = '#ffc93c';
  c.fillRect(490, 240, 100, 104);
  c.lineWidth = 34;
  c.strokeStyle = '#ffc93c';
  for (const lado of [-1, 1]) {
    c.beginPath(); c.ellipse(540 + lado * 78, 186, 84, 46, lado * -0.5, 0, 7); c.stroke();
  }
  c.beginPath(); c.roundRect(502, 188, 76, 64, 20); c.fillStyle = '#ffd96e'; c.fill();

  c.textAlign = 'center';
  escrever('Convite de Natal', 462, titulo(78), '#13733f');
  escrever(nome, 548, titulo(56), '#1b2447');
  escrever('Seu presente espera por você!', 612, texto(38), '#56618a');
  c.fillStyle = '#13733f';
  c.beginPath(); c.roundRect(150, 660, 780, 370, 36); c.fill();
  escrever('25 de dezembro', 772, titulo(88), '#ffc93c');
  escrever('Praça Central', 876, titulo(74), '#ffffff');
  escrever('São Gabriel', 942, texto(46), '#ffffff');
  escrever('Leve o CPF da criança', 1000, texto(36), '#ddf3e4');
  escrever('Um presente por criança', 1090, texto(34), '#56618a');
  escrever('Apoio da Prefeitura e do Comércio', 1270, texto(36), '#1b2447');
  return new Promise((ok) => tela.toBlob(ok, 'image/png'));
}

$('salvar').addEventListener('click', async () => {
  const blob = await desenharConvite(convidado);
  const arquivo = new File([blob], 'convite-de-natal.png', { type: 'image/png' });
  // No celular abre o menu de compartilhar (WhatsApp, salvar foto). No computador, baixa.
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [arquivo] })) {
    try { return await navigator.share({ files: [arquivo] }); } catch (e) { if (e.name === 'AbortError') return; }
  }
  const link = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: arquivo.name });
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
});

// ---------- Contagem para o Natal ----------
function contar() {
  const agora = new Date();
  const horas = Math.ceil((NATAL - agora) / 3_600_000);
  const dias = Math.round((NATAL - new Date(agora.getFullYear(), agora.getMonth(), agora.getDate())) / 86_400_000);
  let partes;
  if (horas > 24) partes = ['Faltam', dias, 'dias para o Natal'];
  else if (horas > 1) partes = ['Faltam', horas, 'horas para o Natal'];
  else if (horas === 1) partes = ['Falta', 1, 'hora para o Natal'];
  else if (dias === 0) partes = ['É hoje, dia', 25, 'Feliz Natal!'];
  $('contagem').hidden = !partes;
  if (!partes) return;
  const numero = Object.assign(document.createElement('b'), { textContent: partes[1] });
  $('contagem').replaceChildren(`${partes[0]} `, numero, ` ${partes[2]}`);
}
contar();
setInterval(contar, 60_000);

// ---------- Neve e profundidade do cenário ----------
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
const ceu = document.querySelector('.ceu');
if (!semMovimento) {
  ceu.addEventListener('pointermove', (ev) => {
    if (ev.pointerType === 'mouse') ceu.style.setProperty('--mx', (0.5 - ev.clientX / innerWidth) * 2);
  });
}
