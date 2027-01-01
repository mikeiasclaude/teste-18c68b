// Efeito leve do teste, usado no fone, na hora de ouvir e na hora de salvar. NAO e o motor do Korean Voice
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
globalThis.Leve = Leve;
