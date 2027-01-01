// Processadores de som do teste. Precisa de leve.js e mestre.js antes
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
registerProcessor('mesa', class extends AudioWorkletProcessor {   // ouvir: a mesma mesa e a mesma finalizacao do arquivo salvo. Entrada 0 = voz, 1 = playback, as duas comecando juntas
  constructor({ processorOptions: o }) { super(); this.i0 = o.quadro; this.pos = o.pos; this.m = new MESTRE.Mesa(o.plano, o.cfg); this.f = new MESTRE.Final(o.plano.T, o.plano.s, o.plano.G); this.E = new Float32Array(128); this.D = new Float32Array(128); this.z = new Float32Array(128); this.port.onmessage = ({ data: d }) => { if (d.cfg) Object.assign(this.m.cfg, d.cfg); if (d.final) this.f.muda(d.final.T, d.final.s, d.final.G); }; }
  process([v, p], [s]) { const n = s[0].length, z = this.z, q = currentFrame - this.i0, pos = this.pos + q; if (q + n <= 0) return true; this.m.passa(v[0] ? (v.length > 1 ? v : [v[0], v[0]]) : [z, z], p[0] || z, p[1] || p[0] || z, Math.max(0, pos), n, this.E, this.D); this.f.passa(this.E, this.D, n, s[0], s[1]); return true; }
});
