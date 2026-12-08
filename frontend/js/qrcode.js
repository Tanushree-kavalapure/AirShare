/* Minimal offline QR encoder: byte mode, error correction M, versions 1-6 (up to 106 bytes).
   AirShare.qrMatrix(text) -> array of rows of booleans (true = dark), without quiet zone. */
(function (AS) {
  // [data codewords, EC codewords per block, blocks, alignment centre]
  const V = [[16, 10, 1, 0], [28, 16, 1, 18], [44, 26, 1, 22], [64, 18, 2, 26], [86, 24, 2, 30], [108, 16, 4, 34]];

  const EXP = [], LOG = [];
  for (let i = 0, x = 1; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x & 256) x ^= 0x11d; }
  const mul = (a, b) => (a && b ? EXP[(LOG[a] + LOG[b]) % 255] : 0);

  function reedSolomon(data, degree) {
    let gen = [1];
    for (let i = 0; i < degree; i++) {
      const next = new Array(gen.length + 1).fill(0);
      gen.forEach((c, j) => { next[j] ^= c; next[j + 1] ^= mul(c, EXP[i]); });
      gen = next;
    }
    const rem = new Array(degree).fill(0);
    data.forEach((byte) => {
      const factor = byte ^ rem.shift();
      rem.push(0);
      for (let i = 0; i < degree; i++) rem[i] ^= mul(gen[i + 1], factor);
    });
    return rem;
  }

  function codewords(bytes, version) {
    const [capacity, ecLen, blocks] = V[version];
    const bits = [];
    const push = (value, length) => { for (let i = length - 1; i >= 0; i--) bits.push((value >>> i) & 1); };
    push(4, 4);
    push(bytes.length, 8);
    bytes.forEach((b) => push(b, 8));
    push(0, Math.min(4, capacity * 8 - bits.length));
    while (bits.length % 8) bits.push(0);
    const data = [];
    for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(""), 2));
    for (let pad = 0; data.length < capacity; pad++) data.push(pad % 2 ? 0x11 : 0xec);

    const size = capacity / blocks;
    const dataBlocks = [], ecBlocks = [];
    for (let i = 0; i < blocks; i++) {
      const block = data.slice(i * size, (i + 1) * size);
      dataBlocks.push(block);
      ecBlocks.push(reedSolomon(block, ecLen));
    }
    const out = [];
    for (let i = 0; i < size; i++) dataBlocks.forEach((b) => out.push(b[i]));
    for (let i = 0; i < ecLen; i++) ecBlocks.forEach((b) => out.push(b[i]));
    return out;
  }

  const MASKS = [
    (r, c) => (r + c) % 2 === 0, (r) => r % 2 === 0, (r, c) => c % 3 === 0, (r, c) => (r + c) % 3 === 0,
    (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0, (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0,
    (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0, (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0
  ];

  function build(words, version, mask) {
    const n = 21 + version * 4;
    const m = Array.from({ length: n }, () => new Array(n).fill(false));
    const fixed = Array.from({ length: n }, () => new Array(n).fill(false));
    const set = (r, c, dark) => { m[r][c] = !!dark; fixed[r][c] = true; };

    for (let i = 0; i < n; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
    [[3, 3], [3, n - 4], [n - 4, 3]].forEach(([cr, cc]) => {
      for (let dr = -4; dr <= 4; dr++) for (let dc = -4; dc <= 4; dc++) {
        const r = cr + dr, c = cc + dc, d = Math.max(Math.abs(dr), Math.abs(dc));
        if (r >= 0 && r < n && c >= 0 && c < n) set(r, c, d !== 2 && d !== 4);
      }
    });
    const a = V[version][3];
    if (a) for (let dr = -2; dr <= 2; dr++) for (let dc = -2; dc <= 2; dc++) set(a + dr, a + dc, Math.max(Math.abs(dr), Math.abs(dc)) !== 1);

    // Format information (level M = 00)
    let rem = mask;
    for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
    const format = ((mask << 10) | rem) ^ 0x5412;
    const bit = (i) => (format >>> i) & 1;
    for (let i = 0; i <= 5; i++) set(i, 8, bit(i));
    set(7, 8, bit(6)); set(8, 8, bit(7)); set(8, 7, bit(8));
    for (let i = 9; i < 15; i++) set(8, 14 - i, bit(i));
    for (let i = 0; i < 8; i++) set(8, n - 1 - i, bit(i));
    for (let i = 8; i < 15; i++) set(n - 15 + i, 8, bit(i));
    set(n - 8, 8, true);

    // Data, zig-zag from bottom right
    let index = 0;
    for (let right = n - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (let v = 0; v < n; v++) {
        const row = ((right + 1) & 2) === 0 ? n - 1 - v : v;
        for (let j = 0; j < 2; j++) {
          const col = right - j;
          if (fixed[row][col]) continue;
          let dark = false;
          if (index < words.length * 8) dark = !!((words[index >>> 3] >>> (7 - (index & 7))) & 1);
          index++;
          m[row][col] = dark !== MASKS[mask](row, col);
        }
      }
    }
    return m;
  }

  function penalty(m) {
    const n = m.length;
    let score = 0, dark = 0;
    for (let i = 0; i < n; i++) {
      for (const line of [m[i], m.map((r) => r[i])]) {
        let run = 1;
        for (let j = 1; j <= n; j++) {
          if (j < n && line[j] === line[j - 1]) run++;
          else { if (run >= 5) score += run - 2; run = 1; }
        }
        const s = line.map(Number).join("");
        score += 40 * (s.split("10111010000").length - 1 + s.split("00001011101").length - 1);
      }
      for (let j = 0; j < n; j++) {
        if (m[i][j]) dark++;
        if (i < n - 1 && j < n - 1 && m[i][j] === m[i + 1][j] && m[i][j] === m[i][j + 1] && m[i][j] === m[i + 1][j + 1]) score += 3;
      }
    }
    return score + 10 * Math.floor(Math.abs((dark * 100) / (n * n) - 50) / 5);
  }

  AS.qrMatrix = function (text) {
    const bytes = Array.from(new TextEncoder().encode(text));
    const version = V.findIndex((v) => bytes.length + 2 <= v[0]);
    if (version < 0) throw new Error("Address is too long for a QR code");
    const words = codewords(bytes, version);
    let best = null, bestScore = Infinity;
    for (let mask = 0; mask < 8; mask++) {
      const m = build(words, version, mask);
      const score = penalty(m);
      if (score < bestScore) { best = m; bestScore = score; }
    }
    return best;
  };
})(window.AirShare);
