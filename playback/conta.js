// Contas do teste: atraso de ida e volta pelos tics, e tom do playback. Roda na pagina, num trabalhador (tom) e nos testes do computador. Nada aqui usa a internet.
const CONTA = (() => {
  function fft(re, im, inv) {
    const n = re.length; for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
    const C = new Float64Array(n / 2), S = new Float64Array(n / 2), s = inv ? 1 : -1; for (let i = 0; i < n / 2; i++) { C[i] = Math.cos(2 * Math.PI * i / n); S[i] = s * Math.sin(2 * Math.PI * i / n); }
    for (let L = 2; L <= n; L <<= 1) { const h = L >> 1, p = n / L; for (let i = 0; i < n; i += L) for (let k = 0; k < h; k++) { const a = i + k, b = a + h, c = C[k * p], d = S[k * p], x = re[b] * c - im[b] * d, y = re[b] * d + im[b] * c; re[b] = re[a] - x; im[b] = im[a] - y; re[a] += x; im[a] += y; } }
    if (inv) for (let i = 0; i < n; i++) { re[i] /= n; im[i] /= n; }
  }
  const pct = (l, p) => { if (!l.length) return NaN; const s = Float64Array.from(l).sort(), i = p * (s.length - 1), k = Math.floor(i); return s[k] + (s[Math.min(k + 1, s.length - 1)] - s[k]) * (i - k); };

  // ---------- atraso ----------
  // tic = assobio curto que sobe de 800 a 5000 Hz. Soa como um clique, mas a conta acha o instante dele mesmo com barulho
  const DUR = .016, INTERVALOS = [.52, .61, .55, .67, .58, .5, .64, .56, .7];   // irregulares de proposito: um atraso grande nao se confunde com o tic seguinte
  const SILENCIO = .7, MAXIMO = .9;
  function tic(sr) { const n = Math.round(DUR * sr), o = new Float32Array(n); for (let i = 0; i < n; i++) { const t = i / sr; o[i] = Math.sin(2 * Math.PI * (800 * t + (5000 - 800) * t * t / (2 * DUR))) * Math.sin(Math.PI * (i + .5) / n) ** 2; } return o; }
  function fitaDeTics(sr) { const pos = [Math.round(SILENCIO * sr)]; for (const v of INTERVALOS) pos.push(pos.at(-1) + Math.round(v * sr)); const t = tic(sr), x = new Float32Array(pos.at(-1) + t.length); for (const p of pos) for (let i = 0; i < t.length; i++) x[p + i] = .85 * t[i]; return { x, pos, total: pos.at(-1) / sr + MAXIMO + .1 }; }
  // rec = som do microfone; ini = posicao, dentro de rec, do instante em que a fita comecou a tocar; pos = posicao de cada tic na fita
  function atraso(rec, sr, ini, pos) {
    const t = tic(sr); let n = 1; while (n < rec.length + t.length) n <<= 1; const a = new Float64Array(n), b = new Float64Array(n), c = new Float64Array(n), d = new Float64Array(n); a.set(rec); c.set(t); fft(a, b); fft(c, d);
    for (let k = 0; k < n; k++) { const x = a[k] * c[k] + b[k] * d[k], y = b[k] * c[k] - a[k] * d[k], g = k === 0 || k === n / 2 ? 1 : k < n / 2 ? 2 : 0, f = k * sr / n, w = f < 500 || f > 6000 ? 0 : g; a[k] = x * w; b[k] = y * w; } fft(a, b, true);
    const E = new Float32Array(rec.length); for (let i = 0; i < E.length; i++) E[i] = Math.hypot(a[i], b[i]);   // quanto cada instante se parece com o tic
    const M = Math.round(MAXIMO * sr), K = pos.length, de = pos.map(p => ini + p), S = new Float32Array(M), topo = de.map(p => { let m = 0; for (let i = 0; i < M; i++) { const v = E[p + i] || 0; if (v > m) m = v; } return m; }), teto = 1.5 * pct(topo, .5);   // uma palma ou porta batendo nao manda na conta
    for (const p of de) for (let i = 0; i < M; i++) S[i] += Math.min(teto, E[p + i] || 0);
    let L = 0; for (let i = 1; i < M; i++) if (S[i] > S[L]) L = i; const mm = Math.round(.012 * sr); for (let i = Math.max(1, L - mm); i < L; i++) if (S[i] > .6 * S[L] && S[i] >= S[i - 1] && S[i] >= S[i + 1]) { L = i; break; }   // primeiro som que chega, nao o eco da parede
    const q0 = Math.max(0, ini + Math.round(.05 * sr)), q1 = Math.max(q0 + 1, ini + pos[0] - Math.round(.02 * sr)); let s = 0, pico = 0, r = 0; for (let i = q0; i < q1; i++) { r += rec[i] * rec[i]; s += E[i] * E[i]; } const fundo = Math.sqrt(s / (q1 - q0)) + 1e-9, ruido = 10 * Math.log10(r / (q1 - q0) + 1e-12); for (let i = ini + pos[0]; i < rec.length; i++) pico = Math.max(pico, Math.abs(rec[i]));
    const J = Math.round(.025 * sr), bons = [], todos = []; for (const p of de) { let m = Math.max(0, L - J); for (let i = Math.max(0, L - J); i <= L + J; i++) if ((E[p + i] || 0) > (E[p + m] || 0)) m = i; const pe = E[p + m] || 0; for (let i = Math.max(1, m - mm); i < m; i++) { const v = E[p + i]; if (v > .6 * pe && v >= E[p + i - 1] && v >= E[p + i + 1]) { m = i; break; } } const u = E[p + m - 1] || 0, v = E[p + m] || 0, w = E[p + m + 1] || 0, den = u - 2 * v + w, f = den < 0 ? .5 * (u - w) / den : 0, ms = (m + Math.max(-.5, Math.min(.5, f))) / sr * 1e3, ok = v > 5 * fundo; todos.push(ms); if (ok) bons.push(ms); }
    const mediana = pct(bons, .5), perto = bons.filter(v => Math.abs(v - mediana) < 6), fora = S[L] / (pct(S.filter((_, i) => Math.abs(i - L) > .03 * sr), .99) + 1e-9), certo = perto.length >= 7 && fora > 1.6;
    return { ok: certo, ms: certo ? pct(perto, .5) : NaN, varia: certo ? Math.max(...perto) - Math.min(...perto) : NaN, cliques: perto.length, de: K, ruido, pico, barulhento: ruido > -42, motivo: certo ? '' : pico < 2e-4 ? 'mudo' : ruido > -42 ? 'barulho' : 'baixo', forca: fora };
  }

  // ---------- tom ----------
  const NOTAS = ['Dó', 'Dó#', 'Ré', 'Mib', 'Mi', 'Fá', 'Fá#', 'Sol', 'Láb', 'Lá', 'Sib', 'Si'];
  const MAIOR = [6.6, 2, 3.5, 2.3, 4.6, 4, 2.5, 5.2, 2.4, 3.7, 2.3, 3.4], MENOR = [6.5, 2.7, 3.5, 5.4, 2.6, 3.5, 2.5, 5.2, 4, 2.7, 4.3, 3.2];
  const AJ = { baixo: .1, fim: .1, terca: .1 };
  function corr(a, b) { let ma = 0, mb = 0; for (let i = 0; i < 12; i++) { ma += a[i] / 12; mb += b[i] / 12; } let s = 0, x = 0, y = 0; for (let i = 0; i < 12; i++) { const u = a[i] - ma, v = b[i] - mb; s += u * v; x += u * u; y += v * v; } return x && y ? s / Math.sqrt(x * y) : 0; }
  function tom(x, sr) {   // x = mono, em torno de 12 kHz
    const n = 8192, Q = Math.floor((x.length - n) / (n / 2)) + 1; if (Q < 4) return null; const passo = Math.max(1, Q / 600), w = Float64Array.from({ length: n }, (_, i) => .5 - .5 * Math.cos(2 * Math.PI * i / n)), P = []; let cr = 0, ci = 0;
    for (let u = 0; u < Q; u += passo) { const o = Math.floor(u) * n / 2, re = new Float64Array(n), im = new Float64Array(n); let e = 0; for (let i = 0; i < n; i++) { re[i] = x[o + i] * w[i]; e += x[o + i] ** 2; } if (e / n < 1e-7) continue; fft(re, im);
      const A = new Float64Array(n / 2); for (let k = 0; k < n / 2; k++) A[k] = Math.hypot(re[k], im[k]); let mx = 0; const k0 = Math.ceil(50 * n / sr), k1 = Math.min(n / 2 - 2, Math.floor(2200 * n / sr)); for (let k = k0; k < k1; k++) mx = Math.max(mx, A[k]); const pk = [];
      for (let k = k0; k < k1; k++) if (A[k] > A[k - 1] && A[k] >= A[k + 1] && A[k] > mx * .012) { let m = 0; for (const j of [-7, -6, -5, 5, 6, 7]) m += (A[k + j] || 0) / 6; if (A[k] < 2.2 * m) continue; const a = Math.log(A[k - 1] + 1e-12), b = Math.log(A[k]), c = Math.log(A[k + 1] + 1e-12), f = (k + .5 * (a - c) / (a - 2 * b + c)) * sr / n, p = 69 + 12 * Math.log2(f / 440), g = Math.sqrt(A[k] / mx); pk.push([p, g, f]); if (f > 180) { cr += g * Math.cos(2 * Math.PI * p); ci += g * Math.sin(2 * Math.PI * p); } }
      P.push({ pk, e: Math.sqrt(e / n) }); }
    if (P.length < 4) return null; const ref = Math.atan2(ci, cr) / 2 / Math.PI, C = new Float64Array(12), B = new Float64Array(12), F = new Float64Array(12), alto = pct(P.map(q => q.e), .9), vivos = P.filter(q => q.e > alto * .08);
    vivos.forEach((q, i) => { const c = new Float64Array(12), b = new Float64Array(12); let g0 = null; for (const [p, g, f] of q.pk) { for (let h = 1, v = 1; h <= 4; h++, v *= .45) { const z = p - ref - 12 * Math.log2(h), r = Math.round(z); if (z < 28) break; c[((r % 12) + 12) % 12] += g * v * Math.exp(-(((z - r) / .25) ** 2)); } if (f < 260 && (!g0 || (f < g0[2] && g > .35))) g0 = [p, g, f]; } if (g0) b[((Math.round(g0[0] - ref) % 12) + 12) % 12] = 1; const m = Math.max(...c) || 1; for (let k = 0; k < 12; k++) { C[k] += c[k] / m; B[k] += b[k]; if (i > vivos.length * .94) F[k] += b[k] + .5 * c[k] / m; } });
    if (AJ.conta) AJ.conta(C, B, F, ref); return decide(C, B, F, ref);
  }
  function decide(C, B, F, ref) {
    const mb = Math.max(...B) || 1, mf = Math.max(...F) || 1, mc = Math.max(...C) || 1, L = []; for (let t = 0; t < 12; t++) for (const menor of [0, 1]) { const R = Array.from({ length: 12 }, (_, i) => C[(i + t) % 12]), terca = (R[menor ? 3 : 4] - R[menor ? 4 : 3]) / mc; L.push({ t, menor, v: corr(R, menor ? MENOR : MAIOR) + AJ.baixo * B[t] / mb + AJ.fim * F[t] / mf + AJ.terca * terca }); } L.sort((a, b) => b.v - a.v);
    const nome = k => `${NOTAS[k.t]} ${k.menor ? 'menor' : 'maior'}`, folga = L[0].v - L[1].v; return { nota: L[0].t, menor: !!L[0].menor, nome: nome(L[0]), outro: nome(L[1]), folga, certeza: folga > .28 ? 'alta' : folga > .12 ? 'média' : 'baixa', afinacao: Math.round(ref * 100) };
  }
  function paraTom(canais, sr) {   // soma os lados e baixa a taxa (media com janela) para ~12 kHz
    const p = Math.max(1, Math.round(sr / 12000)), m = Math.floor(canais[0].length / p), o = new Float32Array(Math.max(0, m - 8)), T = 4 * p, h = Float32Array.from({ length: 2 * T + 1 }, (_, i) => { const d = (i - T) / p; return (d ? Math.sin(Math.PI * d * .9) / (Math.PI * d) : .9) * (.5 + .5 * Math.cos(Math.PI * d / 4)) / p; });
    for (let i = 0; i < o.length; i++) { const c = (i + 4) * p; let s = 0; for (const x of canais) for (let k = -T; k <= T; k++) s += x[c + k] * h[k + T]; o[i] = s / canais.length; } return { x: o, sr: sr / p };
  }
  return { fft, pct, tic, fitaDeTics, atraso, tom, decide, paraTom, NOTAS, AJ };
})();
if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) self.onmessage = ({ data: d }) => self.postMessage(CONTA.tom(d.x, d.sr));
else globalThis.CONTA = CONTA;
