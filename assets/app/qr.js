// QR code for the authenticator key, made on the device: the key never goes to a picture service. Byte mode, level M, versions 1 to 10.
const BLOCOS = [[10, 1, 16], [16, 1, 28], [26, 1, 44], [18, 2, 32], [24, 2, 43], [16, 4, 27], [18, 4, 31], [22, 2, 38, 2, 39], [22, 3, 36, 2, 37], [26, 4, 43, 1, 44]];
const ALINHA = [[], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]];
const EXP = [], LOG = [];
for (let i = 0, x = 1; i < 255; i++) { EXP[i] = EXP[i + 255] = x; LOG[x] = i; x = x << 1 ^ (x & 128 ? 0x11d : 0); }
const vezes = (a, b) => a && b ? EXP[LOG[a] + LOG[b]] : 0;
function resto(dados, n) {
  let g = [1];
  for (let i = 0; i < n; i++) g = [...g, 0].map((c, j) => c ^ (j ? vezes(g[j - 1], EXP[i]) : 0));
  const r = [...dados, ...Array(n).fill(0)];
  for (let i = 0; i < dados.length; i++) { const f = r[i]; if (f) for (let j = 0; j <= n; j++) r[i + j] ^= vezes(g[j], f); }
  return r.slice(dados.length);
}
const bch = (v, g, n) => { let r = v << n; const topo = Math.floor(Math.log2(g)); while (r && Math.floor(Math.log2(r)) >= topo) r ^= g << Math.floor(Math.log2(r)) - topo; return v << n | r; };
export function qr(texto) {
  const bytes = [...new TextEncoder().encode(texto)];
  const v = 1 + BLOCOS.findIndex(([, a, b, c = 0, d = 0], i) => a * b + c * d >= bytes.length + (i > 8 ? 3 : 2));
  if (!v) throw new Error('too long');
  const [ec, a, b, c = 0, d = 0] = BLOCOS[v - 1], total = a * b + c * d, larg = v > 9 ? 16 : 8;
  let bits = '0100' + bytes.length.toString(2).padStart(larg, '0') + bytes.map(x => x.toString(2).padStart(8, '0')).join('') + '0000';
  bits = bits.slice(0, total * 8); bits = bits.padEnd(Math.ceil(bits.length / 8) * 8, '0');
  const cod = bits.match(/.{8}/g).map(x => parseInt(x, 2));
  for (let i = 0; cod.length < total; i++) cod.push(i % 2 ? 17 : 236);
  const partes = []; for (let i = 0, p = 0; i < a + c; i++) { const n = i < a ? b : d; partes.push(cod.slice(p, p += n)); }
  const correcao = partes.map(p => resto(p, ec)), fluxo = [];
  for (let i = 0; i < Math.max(b, d); i++) for (const p of partes) if (i < p.length) fluxo.push(p[i]);
  for (let i = 0; i < ec; i++) for (const p of correcao) fluxo.push(p[i]);
  const n = 17 + 4 * v, m = Array.from({ length: n }, () => Array(n).fill(null)), fixo = Array.from({ length: n }, () => Array(n).fill(false));
  const poe = (y, x, on) => { if (y >= 0 && x >= 0 && y < n && x < n) { m[y][x] = !!on; fixo[y][x] = true; } };
  for (const [y0, x0] of [[0, 0], [0, n - 7], [n - 7, 0]]) for (let y = -1; y < 8; y++) for (let x = -1; x < 8; x++) { const k = Math.max(Math.abs(y - 3), Math.abs(x - 3)); poe(y0 + y, x0 + x, k !== 2 && k < 4); }
  for (let i = 8; i < n - 8; i++) { poe(6, i, i % 2 === 0); poe(i, 6, i % 2 === 0); }
  const al = ALINHA[v - 1];
  for (const y of al) for (const x of al) if (!(y === 6 && x === 6 || y === 6 && x === n - 7 || y === n - 7 && x === 6)) for (let dy = -2; dy < 3; dy++) for (let dx = -2; dx < 3; dx++) poe(y + dy, x + dx, Math.max(Math.abs(dy), Math.abs(dx)) !== 1);
  const formato = mascara => { const f = bch(mascara, 0x537, 10) ^ 0x5412; for (let i = 0; i < 15; i++) { const on = f >> i & 1; poe(i < 6 ? i : i < 8 ? i + 1 : n - 15 + i, 8, on); poe(8, i < 8 ? n - 1 - i : i < 9 ? 7 : 14 - i, on); } poe(n - 8, 8, 1); };
  formato(0);
  if (v > 6) { const f = bch(v, 0x1f25, 12); for (let i = 0; i < 18; i++) { const on = f >> i & 1; poe(Math.floor(i / 3), n - 11 + i % 3, on); poe(n - 11 + i % 3, Math.floor(i / 3), on); } }
  let i = 0, sobe = true;
  for (let x = n - 1; x > 0; x -= 2) { if (x === 6) x--; for (let k = 0; k < n; k++) { const y = sobe ? n - 1 - k : k; for (const cx of [x, x - 1]) if (!fixo[y][cx]) { const bit = fluxo[i >> 3] >> 7 - (i & 7) & 1; m[y][cx] = !!bit !== ((y + cx) % 2 === 0); i++; } } sobe = !sobe; }
  return m; // mask 0 always: readers accept any, the penalty score only picks a prettier one
}
export const desenho = texto => { const m = qr(texto), n = m.length; let d = ''; m.forEach((l, y) => l.forEach((on, x) => { if (on) d += `M${x + 4} ${y + 4}h1v1h-1z`; })); return { d, lado: n + 8 }; };
