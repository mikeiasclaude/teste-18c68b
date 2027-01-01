// Teste de viabilidade: cantar com playback no navegador. Tudo acontece no aparelho; a pagina nem tem permissao de mandar nada pela internet (CSP connect-src 'none').
const $ = s => document.querySelector(s), SR = 48000, LIMITE = 360, B = 240, VERSAO = 'teste playback 1 (31/12/2026)';
const dorme = t => new Promise(r => setTimeout(r, t)), prazo = (p, ms) => Promise.race([p, dorme(ms)]), relogio = s => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.floor(Math.max(0, s)) % 60).padStart(2, '0')}`, num = (v, c = 0) => v.toFixed(c).replace('.', ',');
const sessao = t => { try { if (navigator.audioSession) navigator.audioSession.type = t; } catch { } };   // iPhone: avisa se e hora de gravar ou so de tocar
let trava = null; const acesa = async on => { try { if (on) trava = await navigator.wakeLock?.request('screen'); else { await trava?.release(); trava = null; } } catch { } };
const pb = { buf: null, nome: '', seg: 0, pico: [], tom: null }, voz = { buf: null, ini: 0, sr: 0, seg: 0, ganho: 1, pico: [], de: '', ms: 0 }, diario = { medidas: [], tempos: {} };
let fone = '', ajuste = 0, comEfeito = true, mic = null, estado = 'parado', toca = null, leitura = null, escolhido = '', vez = 0, pronto = null;
const medidas = {};   // por tipo de fone: { ms, varia, out }

// ---------- telas ----------
const diz = (id, txt, ruim) => { const e = $(id); e.hidden = !txt; e.textContent = txt || ''; e.classList.toggle('ruim', !!ruim); };
function vai(n) { paraTudo(); for (let i = 1; i < 5; i++) $('#t' + i).hidden = i !== n; document.querySelectorAll('.passos li').forEach(l => { const p = +l.dataset.p; l.className = p === n ? 'agora' : p < n ? 'feito' : ''; p === n ? l.setAttribute('aria-current', 'step') : l.removeAttribute('aria-current'); }); scrollTo(0, 0); $(`#t${n} h1`).focus({ preventScroll: true }); if (n === 3) telaGravar(); if (n === 4) telaOuvir(); }
function paraTudo() { if (toca) paraToque(); if (mic) { vez++; fechaMic(); estado = 'parado'; } }
document.querySelectorAll('[data-vai]').forEach(b => b.onclick = () => vai(+b.dataset.vai));

// ---------- 1. playback ----------
const picosDe = (canais, seg, sr) => { const n = canais[0].length, o = new Array(B).fill(0); for (let b = 0; b < B; b++) { const a = Math.floor(b * n / B), z = Math.floor((b + 1) * n / B), p = Math.max(1, Math.floor((z - a) / 400)); let m = 0; for (let i = a; i < z; i += p) m = Math.max(m, Math.abs(canais[0][i])); o[b] = m; } const t = Math.max(...o, .01); return o.map(v => v / t); };
async function recebe(buf, nome) {
  const eu = ++vez; Object.assign(pb, { buf, nome, seg: buf.duration, tom: null }); voz.buf = null; pb.pico = picosDe([buf.getChannelData(0)]); $('#nome').textContent = nome; $('#dura').textContent = relogio(buf.duration); $('#tom').textContent = 'Ouvindo'; $('#tom2').textContent = ''; $('#ficha').hidden = $('#ir2').hidden = false; $('#escolher').textContent = 'TROCAR PLAYBACK'; $('#escolher').classList.add('claro'); $('#exemplo').hidden = true; diz('#r1');
  await dorme(40); const t0 = performance.now(), z = CONTA.paraTom([...Array(Math.min(2, buf.numberOfChannels)).keys()].map(c => buf.getChannelData(c)), buf.sampleRate);
  const r = await new Promise(f => { const w = new Worker('conta.js'); w.onmessage = ({ data }) => { w.terminate(); f(data); }; w.onerror = () => { w.terminate(); f(null); }; w.postMessage(z, [z.x.buffer]); }); if (eu !== vez && pb.buf !== buf) return; diario.tempos.tom = Math.round(performance.now() - t0); pb.tom = r;
  $('#tom').textContent = r ? r.nome : 'Não deu para achar'; $('#tom2').textContent = !r ? '' : r.certeza === 'alta' ? 'Certeza alta' : `Certeza ${r.certeza}. Também pode ser ${r.outro}`;
}
$('#escolher').onclick = () => { $('#arq').value = ''; $('#arq').click(); };
$('#arq').onchange = async e => {
  const f = e.target.files[0]; if (!f) return; diz('#r1', 'Abrindo a música'); $('#r1').classList.remove('ruim'); const t0 = performance.now();
  try { if (f.size > 150e6) throw Error('grande'); const b = await new OfflineAudioContext(2, 1, SR).decodeAudioData(await f.arrayBuffer()); diario.tempos.abrir = Math.round(performance.now() - t0); if (b.duration > LIMITE) throw Error('longa'); if (b.duration < 3) throw Error('curta'); recebe(b, f.name.replace(/\.[^.]+$/, '')); }
  catch (x) { diz('#r1', { grande: 'Esse arquivo é grande demais. Use um MP3 ou M4A.', longa: 'A música passa de 6 minutos. Escolha uma menor.', curta: 'Essa música é curta demais.' }[x.message] || 'Não consegui abrir esse arquivo. Tente MP3, M4A ou WAV.', true); }
};
$('#exemplo').onclick = async () => { $('#exemplo').disabled = true; $('#exemplo').textContent = 'PREPARANDO'; await dorme(40); const m = compoe({ sr: SR }), b = new AudioBuffer({ length: m.E.length, numberOfChannels: 2, sampleRate: SR }); b.copyToChannel(m.E, 0); b.copyToChannel(m.D, 1); $('#exemplo').disabled = false; $('#exemplo').textContent = 'USAR UM EXEMPLO'; recebe(b, 'Exemplo Korean Voice'); };
$('#ir2').onclick = () => vai(2);

// ---------- microfone ----------
async function abreMic() {   // sem filtro de eco, ruido nem ganho automatico: eles atrasam, abafam a voz e comeriam o playback
  paraToque(); sessao('play-and-record'); let s, c; try {
    const q = id => navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, ...(id ? { deviceId: { exact: id } } : {}) } });
    try { s = await q(escolhido); } catch (e) { if (!escolhido || e.name === 'NotAllowedError') throw e; escolhido = ''; s = await q(); }
    c = new AudioContext({ latencyHint: 'interactive' }); await prazo(c.resume(), 2000); if (c.state !== 'running') throw Error('parado'); await c.audioWorklet.addModule('som.js');
    const t = s.getAudioTracks()[0], f = c.createMediaStreamSource(s), n = new AudioWorkletNode(c, 'mic', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2] }); f.connect(n); n.connect(c.destination);
    const m = mic = { s, c, t, f, n, l: [], pico: 0, nome: t.label, aviso: null }; n.port.onmessage = ({ data: d }) => { if (d.fim) return m.fim?.(); if (d.apito) return m.apito?.(); m.l.push(d); let p = 0; for (let i = 0; i < d.b.length; i++) { const a = Math.abs(d.b[i]); if (a > p) p = a; } p /= 32768; if (p > m.pico) m.pico = p; m.nivel?.(p, d.ini); };
    t.onended = () => mic === m && m.caiu?.(); c.onstatechange = () => mic === m && c.state !== 'running' && m.caiu?.(); acesa(true); listaMics(); await dorme(350);
    const g = t.getSettings?.() || {}; diario.mic = { nome: t.label, taxaContexto: c.sampleRate, taxaMic: g.sampleRate, eco: g.echoCancellation, ruido: g.noiseSuppression, ganho: g.autoGainControl, atrasoMic: g.latency }; le(c); return m;
  } catch (e) { s?.getTracks().forEach(t => t.stop()); c?.close(); mic = null; sessao('playback'); acesa(false); throw e; }
}
async function fechaMic() { const m = mic; if (!m) return; mic = null; await prazo(new Promise(r => { m.fim = r; try { m.n.port.postMessage({ fim: true }); } catch { r(); } }), 250); m.s.getTracks().forEach(t => t.stop()); m.c.onstatechange = null; await prazo(m.c.close().catch(() => { }), 500); sessao('playback'); acesa(false); return m; }
function junta(m) { if (!m.l.length) return null; const ini = m.l[0].ini, u = m.l.at(-1), x = new Float32Array(u.ini + u.b.length - ini); for (const d of m.l) for (let i = 0, o = d.ini - ini; i < d.b.length; i++) x[o + i] = d.b[i] / 32768; return { x, ini }; }
const erroMic = e => e?.name === 'NotAllowedError' ? 'O microfone está bloqueado. Libere nos ajustes do navegador e tente de novo.' : e?.name === 'NotFoundError' ? 'Não achei nenhum microfone.' : 'O microfone não abriu. Feche outros apps que usam o microfone e tente de novo.';
async function listaMics() { try { const l = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'audioinput' && d.label && d.deviceId !== 'default' && d.deviceId !== 'communications'), s = $('#mics'); $('#qualmic').hidden = l.length < 2; s.replaceChildren(new Option('Automático', ''), ...l.map(d => new Option(d.label, d.deviceId))); s.value = l.some(d => d.deviceId === escolhido) ? escolhido : ''; } catch { } }
$('#mics').onchange = e => { escolhido = e.target.value; delete medidas[fone]; mostraMedida(); };

// ---------- 2. fone e atraso ----------
function le(c) { leitura = { base: (c.baseLatency || 0) * 1e3, saida: (c.outputLatency || 0) * 1e3, taxa: c.sampleRate }; }
async function informado() { const c = new AudioContext({ latencyHint: 'interactive' }); try { await prazo(c.resume(), 800); const g = c.createConstantSource(); g.offset.value = 0; g.connect(c.destination); g.start(); await dorme(450); if (!mic) le(c); } finally { c.close(); } }
function atrasoAgora() {   // quanto empurrar a voz. Medido vale mais; sem medida, usa o que o aparelho informa
  const m = medidas[fone]; if (m) return { ms: m.ms, de: 'medido' }; const o = Object.values(medidas).at(-1), s = leitura ? leitura.base + leitura.saida : 0; return o ? { ms: Math.max(5, o.ms + s - o.out), de: 'calculado' } : { ms: s + 1e3 * (diario.mic?.atrasoMic || .01), de: 'estimado' };
}
const juizo = ms => ms <= 15 ? 'Dá para cantar se ouvindo no fone.' : ms <= 30 ? 'Dá para se ouvir no fone, com um leve atraso.' : ms <= 60 ? 'Se ouvindo no fone você vai sentir o atraso.' : 'Muito atraso para se ouvir no fone. Cante só com o playback.';
const COMO = { fio: 'Volume alto e um lado do fone encostado no microfone. São 10 cliques em 8 segundos.', bt: 'Volume alto e um lado do fone encostado no microfone. São 10 cliques em 8 segundos.', sem: 'Volume alto, celular parado e silêncio. São 10 cliques em 8 segundos.' };
function mostraMedida() {
  const m = medidas[fone]; $('#medida').hidden = !fone; if (!fone) return; $('#rot').textContent = m ? 'Atraso real, ida e volta' : 'Atraso informado pelo aparelho'; $('#ms').textContent = m ? num(m.ms) : leitura ? num(leitura.base + leitura.saida) : '?';
  $('#expl').textContent = m ? `Medido com ${m.cliques} cliques. Variou ${num(m.varia, 1)} ms. ${fone === 'sem' ? 'Com fone o número pode ser outro.' : juizo(m.ms)}` : 'Esse número não conta o microfone. Meça o atraso real. ' + COMO[fone]; $('#medir').textContent = m ? 'MEDIR DE NOVO' : 'MEDIR O ATRASO'; $('#medir').className = m ? 'b claro' : 'b ambar'; $('#ir3').className = m ? 'b ambar' : 'b claro'; $('#ir3').textContent = m ? 'CONTINUAR' : 'CONTINUAR SEM MEDIR';
}
document.querySelectorAll('.esc').forEach((b, i, l) => { b.onclick = async () => { if (estado === 'medindo') return; fone = b.dataset.fone; l.forEach(x => x.setAttribute('aria-checked', x === b)); diz('#r2', fone === 'bt' ? 'Fone sem fio atrasa mais e pode piorar o som do microfone. Com fio fica melhor.' : ''); mostraMedida(); try { await informado(); } catch { } if (estado !== 'medindo') mostraMedida(); $('#medida').scrollIntoView({ block: 'end', behavior: 'smooth' }); }; });
$('#medir').onclick = async () => {
  if (estado !== 'parado') return; estado = 'medindo'; const eu = ++vez, q = fone; $('#medir').disabled = $('#ir3').disabled = true; $('#medir').textContent = 'MEDINDO. FIQUE EM SILÊNCIO'; diz('#r2'); let m;
  try {
    m = await abreMic(); if (eu !== vez) return; const sr = m.c.sampleRate, f = CONTA.fitaDeTics(sr), b = new AudioBuffer({ length: f.x.length, sampleRate: sr }); b.copyToChannel(f.x, 0); const s = m.c.createBufferSource(); s.buffer = b; s.connect(m.c.destination); const fr = Math.ceil((m.c.currentTime + .12) * sr); s.start(fr / sr);
    const i = $('#bmede i'), t0 = performance.now(), T = (f.total + .25) * 1e3; $('#bmede').hidden = false; let caiu = false; m.caiu = () => caiu = true; while (performance.now() - t0 < T && !caiu && eu === vez) { i.style.transform = `scaleX(${(performance.now() - t0) / T})`; await dorme(60); } le(m.c); await fechaMic(); if (eu !== vez) return; if (caiu) throw Error('caiu');
    const g = junta(m), r = CONTA.atraso(g.x, sr, fr - g.ini, f.pos); diario.medidas.push({ fone: q, ok: r.ok, ms: r.ok ? +r.ms.toFixed(2) : null, varia: r.ok ? +r.varia.toFixed(2) : null, cliques: r.cliques, ruido: Math.round(r.ruido), pico: +r.pico.toFixed(4), taxa: sr, base: +leitura.base.toFixed(1), saida: +leitura.saida.toFixed(1), mic: m.nome, motivo: r.motivo });
    if (r.ok) { medidas[q] = { ms: r.ms, varia: r.varia, cliques: r.cliques, out: leitura.base + leitura.saida }; if (r.barulhento) diz('#r2', 'Deu certo, mas o lugar está barulhento. Em silêncio a medida fica mais firme.'); }
    else diz('#r2', { barulho: 'Muito barulho em volta. Vá para um lugar mais quieto e meça de novo.', mudo: 'O microfone não captou nada. Veja se ele está liberado.', baixo: q === 'sem' ? 'Não ouvi os cliques. Aumente o volume do celular e meça de novo.' : 'Não ouvi os cliques. Encoste o fone no microfone do celular, aumente o volume e meça de novo.' }[r.motivo], true);
  } catch (e) { await fechaMic(); diz('#r2', e.message === 'caiu' ? 'O som foi interrompido. Meça de novo.' : erroMic(e), true); }
  finally { if (estado === 'medindo') estado = 'parado'; $('#medir').disabled = $('#ir3').disabled = false; $('#bmede').hidden = true; mostraMedida(); numeros(); }
};
$('#ir3').onclick = () => vai(3);

// ---------- desenho: playback em cinza, voz por cima ----------
function desenha(id, pos) { const c = $(id), w = c.clientWidth, h = 120, d = Math.min(2, devicePixelRatio || 1); if (c.width !== w * d) { c.width = w * d; c.height = h * d; } const g = c.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, w, h); const l = w / B; for (let i = 0; i < B; i++) { const p = pb.pico[i] || 0, v = Math.min(1, voz.pico[i] || 0); g.fillStyle = '#DBD7D3'; g.fillRect(i * l, h / 2 - p * 52, Math.max(1, l - .6), Math.max(1, p * 104)); if (v) { g.fillStyle = '#151311'; g.fillRect(i * l, h / 2 - v * 44, Math.max(1, l - .6), Math.max(1, v * 88)); } } g.fillStyle = '#F7A320'; g.fillRect(Math.min(w - 2, Math.max(0, pos) * w), 0, 2, h); }

// ---------- 3. gravar ----------
let ouvirVoz = false;
function textoRetorno() { const sem = fone === 'sem', a = atrasoAgora(); $('#ouvir').disabled = sem; if (sem) ouvirVoz = false; $('#ouvir').setAttribute('aria-checked', ouvirVoz); $('#so').textContent = sem ? 'Precisa de fone. Sem ele o som apita.' : `Sua voz volta com ${a.de === 'medido' ? '' : 'cerca de '}${num(a.ms)} ms de atraso. ${a.ms > 60 ? 'Melhor deixar desligado.' : ''}`; }
function telaGravar() { voz.pico = []; $('#h3').textContent = 'Cante junto'; $('#p3').textContent = 'Você tem 3 segundos para se preparar. Depois o playback começa.'; $('#gravar').textContent = 'GRAVAR'; $('#gravar').className = 'b ambar'; $('#volta3').disabled = false; $('#t3a').textContent = '0:00'; $('#t3b').textContent = relogio(pb.seg); diz('#r3'); textoRetorno(); desenha('#onda3', 0); }
$('#ouvir').onclick = () => { ouvirVoz = !ouvirVoz; textoRetorno(); mic?.n.port.postMessage({ ouvir: ouvirVoz }); };
$('#gravar').onclick = async () => {
  if (estado === 'contando') { vez++; estado = 'parado'; await fechaMic(); telaGravar(); return; } if (estado === 'gravando') { parar(); return; } if (estado !== 'parado') return;
  estado = 'contando'; const eu = ++vez; voz.buf = null; voz.pico = []; diz('#r3'); $('#gravar').textContent = 'CANCELAR'; $('#gravar').className = 'b claro'; $('#volta3').disabled = true; $('#h3').textContent = 'Prepare-se'; let m;
  try { m = await abreMic(); } catch (e) { if (eu === vez) { estado = 'parado'; telaGravar(); diz('#r3', erroMic(e), true); } return; } if (eu !== vez) { await fechaMic(); return; }
  m.caiu = () => parar('O som foi interrompido (ligação ou alarme). Guardei o que já estava gravado.'); m.apito = () => { ouvirVoz = false; textoRetorno(); diz('#r3', 'Desliguei o som da sua voz no fone: estava apitando.', true); };
  const sr = m.c.sampleRate, s = m.c.createBufferSource(), g = m.c.createGain(); s.buffer = pb.buf; g.gain.value = .8; s.connect(g).connect(m.c.destination); const fr = Math.ceil((m.c.currentTime + 3.1) * sr); s.start(fr / sr); m.fr = fr; m.n.port.postMessage({ ouvir: ouvirVoz }); m.l = []; m.pico = 0;
  const at = atrasoAgora(); m.at = at; textoRetorno(); m.nivel = (p, ini) => { const t = (ini - fr) / sr - at.ms / 1e3, b = Math.floor(t / pb.seg * B); if (b >= 0 && b < B) voz.pico[b] = Math.max(voz.pico[b] || 0, Math.min(1, p * 2.2)); }; if (sr < 32000) diz('#r3', 'O fone sem fio baixou a qualidade do microfone. Com fone de fio a voz fica melhor.', true);
  while (eu === vez && mic === m) { const t = m.c.currentTime - fr / sr; if (t < 0) $('#h3').textContent = String(Math.max(1, Math.ceil(-t))); else if (estado === 'contando') { estado = 'gravando'; $('#h3').textContent = 'Gravando'; $('#p3').textContent = 'Cante. Para terminar, toque em PARAR.'; $('#gravar').textContent = 'PARAR'; $('#gravar').className = 'b'; } $('#t3a').textContent = relogio(t); desenha('#onda3', t / pb.seg); if (t > pb.seg + at.ms / 1e3 + .2) { parar(); return; } await dorme(66); }
};
async function parar(recado) {
  if (estado !== 'gravando' && estado !== 'contando') return; estado = 'fechando'; vez++; const m = await fechaMic(); estado = 'parado'; if (!m) return; const g = junta(m), sr = m.c.sampleRate; m.l = []; if (!g || m.pico < 2e-4) { telaGravar(); diz('#r3', 'O microfone não captou a sua voz. Confira o microfone e grave de novo.', true); return; }
  // instante da voz que corresponde ao inicio da musica: inicio do playback + atraso de ida e volta
  voz.ini = (m.fr - g.ini) / sr + m.at.ms / 1e3; voz.seg = Math.min(pb.seg, g.x.length / sr - voz.ini); if (voz.seg < 1) { telaGravar(); diz('#r3', recado || 'Ficou curto demais. Grave pelo menos 1 segundo.', true); return; }
  const n = Math.round(sr / 10), R = []; for (let o = Math.max(0, Math.round(voz.ini * sr)); o + n <= g.x.length; o += n) { let e = 0; for (let i = 0; i < n; i++) e += g.x[o + i] ** 2; R.push(Math.sqrt(e / n)); } voz.ganho = Math.max(.5, Math.min(16, .12 / (CONTA.pct(R, .9) + 1e-6)));
  voz.buf = new AudioBuffer({ length: g.x.length, sampleRate: sr }); voz.buf.copyToChannel(g.x, 0); voz.sr = sr; voz.de = m.at.de; voz.ms = m.at.ms; ajuste = 0; diario.gravou = { seg: +voz.seg.toFixed(1), taxa: sr, pico: +m.pico.toFixed(3), ganho: +voz.ganho.toFixed(1), atrasoUsado: +voz.ms.toFixed(1), de: voz.de, retorno: ouvirVoz, fone };
  const mx = Math.max(...voz.pico.filter(Boolean), .01); voz.pico = voz.pico.map(v => v / mx); vai(4); if (recado) diz('#r4', recado);
}
document.addEventListener('visibilitychange', () => { if (document.hidden) { if (estado === 'gravando') parar('Você saiu da página. Guardei o que já estava gravado.'); else if (estado === 'contando' || estado === 'medindo') { vez++; fechaMic(); estado = 'parado'; if (!$('#t3').hidden) telaGravar(); } } });

// ---------- 4. ouvir e salvar ----------
const vol = id => ($(id).value / 100) ** 1.5;
function ligaVoz(c, f, quando, pos) { const s = c.createBufferSource(); s.buffer = voz.buf; s.connect(f.g); const i = voz.ini + pos + ajuste / 1e3; if (i >= 0) s.start(quando, i); else s.start(quando - i, 0); return s; }
async function cadeia(c) { await c.audioWorklet.addModule('som.js'); const g = c.createGain(), e = new AudioWorkletNode(c, 'efeito', { outputChannelCount: [2], parameterData: { on: comEfeito ? 1 : 0 } }), v = c.createGain(), p = c.createGain(), t = new AudioWorkletNode(c, 'teto', { outputChannelCount: [2], channelCount: 2, channelCountMode: 'explicit' }); g.gain.value = voz.ganho; v.gain.value = vol('#vv'); p.gain.value = vol('#vp'); g.connect(e).connect(v).connect(t); p.connect(t); t.connect(c.destination); return { g, e, v, p, t }; }
const posicao = () => !toca ? inicio : Math.min(voz.seg, toca.p + Math.max(0, toca.c.currentTime - toca.t - (toca.c.outputLatency || 0))); let inicio = 0;
function paraToque() { const k = toca; if (!k) return; inicio = posicao(); if (inicio >= voz.seg - .1) inicio = 0; toca = null; k.c.close(); $('#tocar').textContent = 'OUVIR'; }
async function tocar(p = inicio) {
  paraToque(); sessao('playback'); const c = new AudioContext(), eu = ++vez; prazo(c.resume(), 1500); const f = await cadeia(c); if (eu !== vez) { c.close(); return; } const t = c.currentTime + .08, s = c.createBufferSource(); s.buffer = pb.buf; s.connect(f.p); s.start(t, p); toca = { c, f, t, p, v: ligaVoz(c, f, t, p) }; $('#tocar').textContent = 'PARAR'; const k = toca;
  while (toca === k) { const x = posicao(); $('#t4a').textContent = relogio(x); desenha('#onda4', x / pb.seg); if (x >= voz.seg - .02) { inicio = 0; paraToque(); inicio = 0; desenha('#onda4', 0); $('#t4a').textContent = '0:00'; return; } await dorme(66); }
}
function telaOuvir() { inicio = 0; pronto = null; botoesSalvar(); $('#t4a').textContent = '0:00'; $('#t4b').textContent = relogio(voz.seg); diz('#r4'); $('#efeito').setAttribute('aria-checked', comEfeito); textoAjuste(); desenha('#onda4', 0); numeros(); }
const textoAjuste = () => $('#aj').textContent = `Ouça e toque no que você notar. Cada toque corrige 10 ms. ${ajuste ? `Correção: ${num(Math.abs(ajuste))} ms para ${ajuste > 0 ? 'adiantar' : 'atrasar'}.` : `Já alinhada pelo atraso ${voz.de} de ${num(voz.ms)} ms.`}`;
function corrige(d) { ajuste = Math.max(-500, Math.min(500, ajuste + d)); textoAjuste(); mudou(); numeros(); if (toca) { const k = toca, t = k.c.currentTime + .03; try { k.v.stop(t); } catch { } k.v = ligaVoz(k.c, k.f, t, k.p + t - k.t); } }
$('#adianta').onclick = () => corrige(10); $('#atrasa').onclick = () => corrige(-10);
$('#tocar').onclick = () => toca ? paraToque() : tocar(); $('#onda4').onclick = e => { const r = e.currentTarget.getBoundingClientRect(), p = Math.min(voz.seg - .1, (e.clientX - r.left) / r.width * pb.seg); if (toca) tocar(p); else { inicio = p; desenha('#onda4', p / pb.seg); $('#t4a').textContent = relogio(p); } };
const mudou = () => { if (pronto) { pronto = null; botoesSalvar(); } }; for (const [id, n] of [['#vv', 'v'], ['#vp', 'p']]) $(id).oninput = () => { mudou(); toca?.f[n].gain.setTargetAtTime(vol(id), toca.c.currentTime, .02); };
$('#efeito').onclick = () => { comEfeito = !comEfeito; $('#efeito').setAttribute('aria-checked', comEfeito); mudou(); if (toca) toca.f.e.parameters.get('on').value = comEfeito ? 1 : 0; };
function wav(canais, sr) { const q = canais.length, n = canais[0].length, P = 1 << 18, l = [], h = new DataView(new ArrayBuffer(44)), s = (o, t) => [...t].forEach((c, i) => h.setUint8(o + i, c.charCodeAt(0))); s(0, 'RIFF'); h.setUint32(4, 36 + n * q * 2, true); s(8, 'WAVEfmt '); h.setUint32(16, 16, true); h.setUint16(20, 1, true); h.setUint16(22, q, true); h.setUint32(24, sr, true); h.setUint32(28, sr * q * 2, true); h.setUint16(32, q * 2, true); h.setUint16(34, 16, true); s(36, 'data'); h.setUint32(40, n * q * 2, true); l.push(h.buffer); for (let o = 0; o < n; o += P) { const m = Math.min(P, n - o), b = new Int16Array(m * q); for (let i = 0; i < m; i++) for (let c = 0; c < q; c++) b[i * q + c] = Math.max(-32768, Math.min(32767, Math.round(canais[c][o + i] * 32767))); l.push(b); } return new Blob(l, { type: 'audio/wav' }); }
async function fazMusica() { const c = new OfflineAudioContext(2, Math.round(voz.seg * SR), SR), f = await cadeia(c), s = c.createBufferSource(); s.buffer = pb.buf; s.connect(f.p); s.start(0); ligaVoz(c, f, 0, 0); const r = await c.startRendering(); return wav([r.getChannelData(0), r.getChannelData(1)], SR); }
function fazVoz() { const sr = voz.sr, x = voz.buf.getChannelData(0), o = new Float32Array(Math.round(voz.seg * sr)), d = Math.round((voz.ini + ajuste / 1e3) * sr); for (let i = 0; i < o.length; i++) o[i] = x[i + d] || 0; return wav([o], sr); }   // crua, ja no tempo do playback: serve para abrir no app do Beta
const SALVA = { salvar: ['SALVAR A MÚSICA', 'Korean Voice teste - musica.wav', fazMusica], soVoz: ['SALVAR SÓ A VOZ', 'Korean Voice teste - voz.wav', fazVoz] };
function botoesSalvar() { for (const id in SALVA) { const b = $('#' + id); b.disabled = false; b.textContent = pronto?.id === id ? 'PRONTO. TOQUE PARA GUARDAR' : SALVA[id][0]; } }
for (const id in SALVA) $('#' + id).onclick = async () => {   // dois toques: preparar demora e o iPhone so abre a janela de guardar logo depois de um toque
  if (pronto?.id === id) { const a = pronto.a; try { if (navigator.canShare?.({ files: [a] }) && matchMedia('(pointer:coarse)').matches) await navigator.share({ files: [a] }); else { const u = URL.createObjectURL(a), l = document.createElement('a'); l.href = u; l.download = a.name; l.click(); setTimeout(() => URL.revokeObjectURL(u), 60000); } } catch (e) { if (e.name !== 'AbortError') diz('#r4', 'Não consegui guardar. Tente de novo.', true); } return; }
  paraToque(); for (const k in SALVA) $('#' + k).disabled = true; $('#' + id).textContent = 'PREPARANDO'; diz('#r4'); await dorme(40); const t0 = performance.now(); try { const b = await SALVA[id][2](); diario.tempos[id] = Math.round(performance.now() - t0); pronto = { id, a: new File([b], SALVA[id][1], { type: 'audio/wav' }) }; } catch { pronto = null; diz('#r4', 'Faltou memória para preparar. Feche outras abas e tente de novo.', true); } botoesSalvar(); numeros();
};

// ---------- numeros para mandar no Telegram ----------
function numeros() { const j = o => Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== '').map(([k, v]) => k + ' ' + v).join(', '); const t = [VERSAO, navigator.userAgent, leitura && `Informado: entrada do som no aparelho ${leitura.base.toFixed(1)} + saida ${leitura.saida.toFixed(1)} ms, taxa ${leitura.taxa}`, diario.mic && 'Microfone: ' + j(diario.mic), ...diario.medidas.map((m, i) => `Medida ${i + 1}: ` + j(m)), pb.buf && `Playback: ${pb.seg.toFixed(0)} s, tom ${pb.tom ? pb.tom.nome + ', certeza ' + pb.tom.certeza + ', outro ' + pb.tom.outro : '-'}`, diario.gravou && 'Gravacao: ' + j(diario.gravou), diario.gravou && `Correcao manual: ${ajuste} ms`, Object.keys(diario.tempos).length && 'Tempos em ms: ' + j(diario.tempos)].filter(Boolean).join('\n'); $('#numeros').textContent = t; return t; }
$('#copiar').onclick = async () => { const t = numeros(); $('#numeros').hidden = false; try { await navigator.clipboard.writeText(t); $('#copiar').textContent = 'Copiado. Cole no Telegram'; } catch { $('#copiar').textContent = 'Selecione e copie o texto abaixo'; } setTimeout(() => $('#copiar').textContent = 'Copiar números do teste', 4000); };
navigator.mediaDevices?.addEventListener?.('devicechange', () => { listaMics(); if (estado === 'parado' && fone) { for (const k in medidas) if (k !== 'sem') delete medidas[k]; mostraMedida(); } });   // trocou de fone: a medida antiga nao vale
if (!navigator.mediaDevices?.getUserMedia || !window.AudioWorkletNode) { diz('#r1', 'Este navegador não grava. Abra no Safari ou no Chrome atualizado.', true); $('#escolher').disabled = $('#exemplo').disabled = true; }
vai(1);
