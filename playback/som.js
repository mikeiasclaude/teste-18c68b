// Processadores de som do teste. Nenhum atrasa a voz: cada amostra sai no mesmo instante em que entra.
class Leve {   // voz leve para se ouvir na hora: tira grave de sopro, abre presenca, segura o volume e poe um pouco de reverb. NAO e o motor do Korean Voice
  constructor(sr) {
    const bq = (tipo, f, q, db) => { const w = 2 * Math.PI * f / sr, c = Math.cos(w), s = Math.sin(w), A = 10 ** (db / 40), al = s / (2 * q); let b0, b1, b2, a0, a1, a2; if (tipo === 'pa') { b0 = (1 + c) / 2; b1 = -(1 + c); b2 = b0; a0 = 1 + al; a1 = -2 * c; a2 = 1 - al; } else if (tipo === 'sino') { b0 = 1 + al * A; b1 = -2 * c; b2 = 1 - al * A; a0 = 1 + al / A; a1 = b1; a2 = 1 - al / A; } else { const r = 2 * Math.sqrt(A) * al; b0 = A * (A + 1 + (A - 1) * c + r); b1 = -2 * A * (A - 1 + (A + 1) * c); b2 = A * (A + 1 + (A - 1) * c - r); a0 = A + 1 - (A - 1) * c + r; a1 = 2 * (A - 1 - (A + 1) * c); a2 = A + 1 - (A - 1) * c - r; } return { b0: b0 / a0, b1: b1 / a0, b2: b2 / a0, a1: a1 / a0, a2: a2 / a0, x: 0, y: 0 }; };
    this.f = [bq('pa', 85, .71), bq('sino', 300, .9, -2), bq('sino', 3200, .8, 2)]; if (sr > 30000) this.f.push(bq('alta', 9000, .7, 3)); this.env = 0; this.at = 1 - Math.exp(-1 / (.004 * sr)); this.so = 1 - Math.exp(-1 / (.13 * sr));
    const t = v => Math.round(v * sr / 44100); this.C = [[1557, 1617, 1491, 1422], [1580, 1640, 1514, 1445]].map(l => l.map(v => ({ b: new Float32Array(t(v)), i: 0, l: 0 }))); this.A = [[225, 556], [248, 579]].map(l => l.map(v => ({ b: new Float32Array(t(v)), i: 0 })));
  }
  passa(x, E, D, n) {
    for (let i = 0; i < n; i++) { let v = x ? x[i] : 0; for (const f of this.f) { const y = f.b0 * v + f.x; f.x = f.b1 * v - f.a1 * y + f.y + 1e-20; f.y = f.b2 * v - f.a2 * y; v = y; }
      const a = Math.abs(v); this.env += (a - this.env) * (a > this.env ? this.at : this.so); const g = this.env > .09 ? (this.env / .09) ** -.62 : 1; v *= g * 1.9; const r = [0, 0];
      for (let c = 0; c < 2; c++) { let s = 0; for (const k of this.C[c]) { const y = k.b[k.i]; k.l = y * .72 + k.l * .28; k.b[k.i] = v * .12 + k.l * .8 + 1e-20; if (++k.i === k.b.length) k.i = 0; s += y; } for (const k of this.A[c]) { const y = k.b[k.i], z = s + y * .5; k.b[k.i] = z; s = y - z * .5; if (++k.i === k.b.length) k.i = 0; } r[c] = s; }
      E[i] = v + .5 * r[0]; D[i] = v + .5 * r[1]; }
  }
}
// microfone: guarda a voz crua com o numero do instante de cada pedaco e, se a pessoa pedir, devolve a voz com o efeito leve no fone
registerProcessor('mic', class extends AudioWorkletProcessor {
  constructor() { super(); this.b = new Int16Array(2048); this.n = 0; this.ini = -1; this.L = new Leve(sampleRate); this.liga = 0; this.g = 0; this.vol = 1; this.alto = 0; this.port.onmessage = ({ data: d }) => { if (d.ouvir !== undefined) this.liga = d.ouvir ? 1 : 0; if (d.vol) this.vol = d.vol; if (d.fim) this.solta(); }; }
  solta() { if (this.n) { const b = this.b.slice(0, this.n); this.port.postMessage({ b, ini: this.ini }, [b.buffer]); } this.n = 0; this.ini = -1; this.port.postMessage({ fim: true }); }
  process([e], [s]) {
    const x = e[0], y = e[1], n = s[0].length, E = s[0], D = s[1] || s[0]; for (let i = 0; i < n; i++) { if (this.ini < 0) this.ini = currentFrame + i; const v = x ? (y ? (x[i] + y[i]) / 2 : x[i]) : 0, q = Math.round(v * 32767); this.b[this.n] = q > 32767 ? 32767 : q < -32768 ? -32768 : q; if (++this.n === 2048) { const b = this.b; this.port.postMessage({ b, ini: this.ini }, [b.buffer]); this.b = new Int16Array(2048); this.n = 0; this.ini = -1; } }   // sem sinal do microfone = silencio, para a conta do tempo nao andar
    if (this.liga || this.g > 1e-4) { this.L.passa(x, E, D, n); let p = 0; for (let i = 0; i < n; i++) { this.g += (this.liga - this.g) * .002; const k = this.g * this.vol, t = v => v > .7 ? .7 : v < -.7 ? -.7 : v; p = Math.max(p, Math.abs(E[i] * this.vol)); E[i] = t(E[i] * k); if (D !== E) D[i] = t(D[i] * k); } this.alto = p > .68 && this.liga ? this.alto + n : Math.max(0, this.alto - 2 * n); if (this.alto > .35 * sampleRate) { this.liga = 0; this.alto = 0; this.port.postMessage({ apito: true }); } }   // apito de microfonia: desliga o retorno sozinho
    return true;
  }
});
registerProcessor('efeito', class extends AudioWorkletProcessor {   // o mesmo efeito leve, na hora de ouvir e de salvar. on = 1 com efeito, 0 voz limpa
  static get parameterDescriptors() { return [{ name: 'on', defaultValue: 1, minValue: 0, maxValue: 1, automationRate: 'k-rate' }]; }
  constructor() { super(); this.L = new Leve(sampleRate); this.m = -1; }
  process([e], [s], { on }) { const x = e[0], n = s[0].length; if (this.m < 0) this.m = on[0]; this.L.passa(x, s[0], s[1], n); for (let i = 0; i < n; i++) { this.m += (on[0] - this.m) * .002; const c = x ? x[i] : 0; s[0][i] = c + (s[0][i] - c) * this.m; s[1][i] = c + (s[1][i] - c) * this.m; } return true; }
});
registerProcessor('teto', class extends AudioWorkletProcessor {   // a soma nunca passa de -1 dB
  constructor() { super(); this.g = 1; this.v = 1 - Math.exp(-1 / (.12 * sampleRate)); }
  process([e], [s]) { const a = e[0], b = e[1] || a, n = s[0].length; for (let i = 0; i < n; i++) { const x = a ? a[i] : 0, y = b ? b[i] : 0, p = Math.max(Math.abs(x), Math.abs(y)), q = p * this.g > .89 ? .89 / p : 1; if (q < 1) this.g = q; else this.g += (1 - this.g) * this.v; if (p * this.g > .89) this.g = .89 / p; s[0][i] = x * this.g; s[1][i] = y * this.g; } return true; }
});
