// Trabalhador: equilibra, masteriza, salva e confere. Recebe a musica em pedacos de 1 s e nao guarda copia dela.
importScripts('leve.js', 'mestre.js', 'm4a.js'); const M = MESTRE; let vez = 0, P = null, S = null, F = null, cfg = null, N = 0; const pedidos = new Map();
const peca = v => { const c = new Map(), pede = k => { if (!c.has(k)) c.set(k, new Promise(r => { pedidos.set(v + '/' + k, r); postMessage({ quer: k, vez: v }); })); return c.get(k); }; return async k => { for (let j = k; j < Math.min(k + 4, Math.ceil(N / M.SR)); j++) pede(j); const d = await pede(k); c.delete(k); return d; }; };   // pede 4 adiante
const diz = (d, o = {}) => postMessage({ ...d, plano: { ...P, T: F.T, s: F.s, G: F.G, ...o } });
function wav16(E, D, n) { const b = new Int16Array(2 * n); for (let i = 0; i < n; i++) { const r = Math.random() - Math.random(); b[2 * i] = Math.max(-32768, Math.min(32767, Math.round(E[i] * 32767 + r))); b[2 * i + 1] = Math.max(-32768, Math.min(32767, Math.round(D[i] * 32767 + r))); } return b; }
function cab(n) { const h = new DataView(new ArrayBuffer(44)), s = (o, t) => [...t].forEach((c, i) => h.setUint8(o + i, c.charCodeAt(0))); s(0, 'RIFF'); h.setUint32(4, 36 + n * 4, true); s(8, 'WAVEfmt '); h.setUint32(16, 16, true); h.setUint16(20, 1, true); h.setUint16(22, 2, true); h.setUint32(24, M.SR, true); h.setUint32(28, M.SR * 4, true); h.setUint16(32, 4, true); h.setUint16(34, 16, true); s(36, 'data'); h.setUint32(40, n * 4, true); return h.buffer; }
async function salva(v, anda) {
  let c = null, at = 0, modo = ''; try { c = await M4A.serve(); if (c) at = await M4A.atraso(c); } catch { c = null; } let teto = M.AJ.teto, lim = 0;
  for (let t = 0; ; t++) { const R = { ...M.resolve(S, teto), teto }; R.G += lim; const q = new M.Medida(), partes = []; let n = 0, m2 = null, blob, a; const cod = c && new M4A.Codifica(c);
    try { a = await M.acaba(peca(v + '.' + t), P, cfg, R, async (E, D, n1) => { q.poe(E, D, n1); n += n1; if (cod) await cod.poe(E, D, n1); else partes.push(wav16(E, D, n1)); }, p => anda(.1 + .7 * p)); if (!a) return null; if (cod) { const z = new Float32Array(4096); await cod.poe(z, z, 4096); const r = await cod.fim(); if (globalThis.AudioDecoder) { const w = new M.Medida(); let pula = at; await M4A.abre(r, (E, D) => { w.poe(E, D); }); m2 = w.fim(); } blob = M4A.arquivo(r, n, at); modo = 'm4a ' + c.bitrate / 1000; } else { blob = new Blob([cab(n), ...partes], { type: 'audio/wav' }); modo = 'wav'; } }
    catch (e) { if (!c) throw e; c = null; t--; if (v !== vez) return null; continue; }   // codificador falhou no meio: entrega WAV
    const m = q.fim(), fora = m2 || m; if (v !== vez) return null; if (t < 3 && M.AJ.lufs - fora.lufs !== 0 && (fora.pico > -1.02 || Math.abs(M.AJ.lufs - fora.lufs) > .3) && fora.lufs > -60) { if (fora.pico > -1.02) teto -= fora.pico + 1.02 + .12; if (Math.abs(M.AJ.lufs - fora.lufs) > .3) lim += M.AJ.lufs - fora.lufs; continue; }   // conferiu e passou do ponto: refaz mais folgado
    return { blob, modo, ext: c ? 'm4a' : 'wav', antes: m, depois: m2, voltas: t + 1, atraso: at, aperto: a.aperto, teto }; }
}
onmessage = async ({ data: d }) => {
  if (d.peca !== undefined) { const r = pedidos.get(d.vez + '/' + d.peca); pedidos.delete(d.vez + '/' + d.peca); r?.(d); return; } const v = ++vez, t0 = performance.now(), vivo = () => v === vez; for (const k of pedidos.keys()) pedidos.delete(k); let ult = 0; const anda = p => { if (vivo() && p - ult > .03) { ult = p; postMessage({ anda: p, id: d.id }); } return vivo(); };
  try {
    if (d.tipo === 'tudo') { N = d.n; cfg = d.cfg; P = null; const p = await M.planeja(peca(v), N, { ganho: d.ganho, tratada: cfg.tratada, efeito: cfg.efeito, fim: d.fim }, q => anda(q * .45)); if (!p) return; P = p; }
    if (d.tipo === 'salva') { const r = await salva(v, anda); if (r) postMessage({ id: d.id, salvo: r, ms: Math.round(performance.now() - t0) }); return; }
    cfg = d.cfg; const s = await M.soma(peca(v + '.s'), P, cfg, q => anda(.45 + q * .5)); if (!s) return; S = s; F = M.resolve(S); diz({ id: d.id, tipo: 'plano', F: { ...F }, S: { vv: S.vv, pp: S.pp, vp: S.vp, cfg: S.cfg }, ms: Math.round(performance.now() - t0) });
  } catch (e) { if (vivo()) postMessage({ id: d.id, erro: String(e?.message || e) }); }
};
