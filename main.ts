// Top-10 word frequency, least CPU wins.
// Input bytes are only lowercase a-z plus space/tab/LF/CR, so a byte
// above 32 is a letter and anything else separates words.
// Two exact counting paths, chosen by sampling the head of the file
// (small inputs also start from a smaller table to skip allocation):
// normal prose packs each word of up to 12 letters into two 5-bit-per
// -letter integers (zero padded, so numeric order is lexicographic);
// very long words go through a byte hash table with exact comparison.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';

const name = readdirSync('/input')[0];
const buf = readFileSync('/input/' + name);
const n = buf.length;

let letters = 0;
let spaces = 0;
const sampleEnd = n < 4096 ? n : 4096;
for (let i = 0; i < sampleEnd; i++) {
  if (buf[i] > 32) letters++;
  else spaces++;
}

let answer = '';

if (spaces > 0 && letters > spaces * 15) {
  // Long-word regime: open-addressing table over the raw bytes.
  let cap = n < 65536 ? 1024 : 16384;
  let mask = cap - 1;
  let shift = n < 65536 ? 22 : 18;
  let limit = (cap * 7) / 10;
  let hashes = new Int32Array(cap);
  let starts = new Int32Array(cap);
  let lens = new Int32Array(cap);
  let counts = new Int32Array(cap);
  let slots = [];
  let distinct = 0;
  let i = 0;
  while (i < n) {
    while (i < n && buf[i] <= 32) i++;
    if (i >= n) break;
    const start = i;
    let h = 0;
    while (i < n && buf[i] > 32) {
      h = (Math.imul(h, 31) + buf[i]) | 0;
      i++;
    }
    const len = i - start;
    h ^= h >>> 16;
    h = Math.imul(h, 2246822519);
    h ^= h >>> 13;
    let at = h >>> shift;
    for (;;) {
      if (counts[at] === 0) {
        if (distinct >= limit) {
          const oldSlots = slots;
          const oldHashes = hashes;
          const oldStarts = starts;
          const oldLens = lens;
          const oldCounts = counts;
          cap *= 2;
          mask = cap - 1;
          shift--;
          limit = (cap * 7) / 10;
          hashes = new Int32Array(cap);
          starts = new Int32Array(cap);
          lens = new Int32Array(cap);
          counts = new Int32Array(cap);
          slots = [];
          for (let s = 0; s < oldSlots.length; s++) {
            const from = oldSlots[s];
            let to = oldHashes[from] >>> shift;
            while (counts[to] !== 0) to = (to + 1) & mask;
            hashes[to] = oldHashes[from];
            starts[to] = oldStarts[from];
            lens[to] = oldLens[from];
            counts[to] = oldCounts[from];
            slots.push(to);
          }
          at = h >>> shift;
          continue;
        }
        hashes[at] = h;
        starts[at] = start;
        lens[at] = len;
        counts[at] = 1;
        slots.push(at);
        distinct++;
        break;
      }
      if (hashes[at] === h && lens[at] === len) {
        let same = true;
        const other = starts[at];
        for (let k = 0; k < len; k++) {
          if (buf[other + k] !== buf[start + k]) {
            same = false;
            break;
          }
        }
        if (same) {
          counts[at]++;
          break;
        }
      }
      at = (at + 1) & mask;
    }
  }
  // Keep the best ten; compare bytes only on a count tie.
  const topCount = [];
  const topStart = [];
  const topLen = [];
  for (let s = 0; s < slots.length; s++) {
    const at = slots[s];
    const c = counts[at];
    const start = starts[at];
    const len = lens[at];
    let pos = topCount.length;
    if (pos === 10 && c < topCount[9]) continue;
    while (pos > 0) {
      const pc = topCount[pos - 1];
      if (pc > c) break;
      if (pc === c) {
        const ps = topStart[pos - 1];
        const pl = topLen[pos - 1];
        const lim = pl < len ? pl : len;
        let cmp = 0;
        for (let k = 0; k < lim; k++) {
          if (buf[ps + k] !== buf[start + k]) {
            cmp = buf[ps + k] - buf[start + k];
            break;
          }
        }
        if (cmp === 0) cmp = pl - len;
        if (cmp < 0) break;
      }
      pos--;
    }
    if (pos < 10) {
      topCount.splice(pos, 0, c);
      topStart.splice(pos, 0, start);
      topLen.splice(pos, 0, len);
      if (topCount.length > 10) {
        topCount.pop();
        topStart.pop();
        topLen.pop();
      }
    }
  }
  for (let t = 0; t < topCount.length; t++) {
    answer += buf.toString('latin1', topStart[t], topStart[t] + topLen[t]);
    answer += ' ' + topCount[t] + '\n';
  }
} else {
  // Packed regime. Words of 1-3 letters index a direct array by their
  // top 15 packed bits; 4-12 letters use an open-addressing table keyed
  // by the packed pair; longer words (rare here) fall back to a Map.
  const direct = new Int32Array(32768);
  const touched = [];
  let cap = n < 65536 ? 1024 : 16384;
  let mask = cap - 1;
  let shift = n < 65536 ? 22 : 18;
  let limit = (cap * 7) / 10;
  let keyLo = new Int32Array(cap);
  let keyHi = new Int32Array(cap);
  let counts = new Int32Array(cap);
  let slots = [];
  let distinct = 0;
  let longWords = null;
  let i = 0;
  while (i < n) {
    while (i < n && buf[i] <= 32) i++;
    if (i >= n) break;
    const start = i;
    let lo = 0;
    let len = 0;
    while (i < n && buf[i] > 32 && len < 6) {
      lo = (lo << 5) | (buf[i] - 96);
      i++;
      len++;
    }
    let hi = 0;
    if (i < n && buf[i] > 32) {
      let len2 = 0;
      while (i < n && buf[i] > 32 && len2 < 6) {
        hi = (hi << 5) | (buf[i] - 96);
        i++;
        len2++;
      }
      if (i < n && buf[i] > 32) {
        while (i < n && buf[i] > 32) i++;
        if (longWords === null) longWords = new Map();
        const word = buf.toString('latin1', start, i);
        longWords.set(word, (longWords.get(word) || 0) + 1);
        continue;
      }
      hi <<= 5 * (6 - len2);
    } else if (len <= 3) {
      const code = lo << (5 * (6 - len));
      const at = code >>> 15;
      if (direct[at] === 0) touched.push(at);
      direct[at]++;
      continue;
    }
    lo <<= 5 * (6 - len);
    let at = Math.imul(lo ^ Math.imul(hi, 2654435761), 2654435761) >>> shift;
    for (;;) {
      if (counts[at] === 0) {
        if (distinct >= limit) {
          const oldSlots = slots;
          const oldLo = keyLo;
          const oldHi = keyHi;
          const oldCounts = counts;
          cap *= 2;
          mask = cap - 1;
          shift--;
          limit = (cap * 7) / 10;
          keyLo = new Int32Array(cap);
          keyHi = new Int32Array(cap);
          counts = new Int32Array(cap);
          slots = [];
          for (let s = 0; s < oldSlots.length; s++) {
            const from = oldSlots[s];
            const olo = oldLo[from];
            const ohi = oldHi[from];
            let to = Math.imul(olo ^ Math.imul(ohi, 2654435761), 2654435761) >>> shift;
            while (counts[to] !== 0) to = (to + 1) & mask;
            keyLo[to] = olo;
            keyHi[to] = ohi;
            counts[to] = oldCounts[from];
            slots.push(to);
          }
          at = Math.imul(lo ^ Math.imul(hi, 2654435761), 2654435761) >>> shift;
          continue;
        }
        keyLo[at] = lo;
        keyHi[at] = hi;
        counts[at] = 1;
        slots.push(at);
        distinct++;
        break;
      }
      if (keyLo[at] === lo && keyHi[at] === hi) {
        counts[at]++;
        break;
      }
      at = (at + 1) & mask;
    }
  }
  // Best ten across direct + table; packed order is lexicographic.
  const topCount = [];
  const topLo = [];
  const topHi = [];
  const consider = (c, lo, hi) => {
    let pos = topCount.length;
    if (pos === 10) {
      if (c < topCount[9]) return;
      if (c === topCount[9] && (lo > topLo[9] || (lo === topLo[9] && hi >= topHi[9]))) return;
    }
    while (pos > 0) {
      const pc = topCount[pos - 1];
      if (pc > c) break;
      if (pc === c && (topLo[pos - 1] < lo || (topLo[pos - 1] === lo && topHi[pos - 1] < hi))) break;
      pos--;
    }
    topCount.splice(pos, 0, c);
    topLo.splice(pos, 0, lo);
    topHi.splice(pos, 0, hi);
    if (topCount.length > 10) {
      topCount.pop();
      topLo.pop();
      topHi.pop();
    }
  };
  for (let t = 0; t < touched.length; t++) {
    const at = touched[t];
    consider(direct[at], at << 15, 0);
  }
  for (let s = 0; s < slots.length; s++) {
    const at = slots[s];
    consider(counts[at], keyLo[at], keyHi[at]);
  }
  const decode = (lo, hi) => {
    let word = '';
    for (let s = 25; s >= 0; s -= 5) {
      const g = (lo >>> s) & 31;
      if (g !== 0) word += String.fromCharCode(96 + g);
    }
    for (let s = 25; s >= 0; s -= 5) {
      const g = (hi >>> s) & 31;
      if (g !== 0) word += String.fromCharCode(96 + g);
    }
    return word;
  };
  if (longWords === null) {
    for (let t = 0; t < topCount.length; t++) {
      answer += decode(topLo[t], topHi[t]) + ' ' + topCount[t] + '\n';
    }
  } else {
    const merged = [];
    for (let t = 0; t < topCount.length; t++) {
      merged.push([decode(topLo[t], topHi[t]), topCount[t]]);
    }
    const longTop = [...longWords.entries()]
      .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))
      .slice(0, 10);
    for (const entry of longTop) merged.push(entry);
    merged.sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
    const best = merged.slice(0, 10);
    for (const entry of best) answer += entry[0] + ' ' + entry[1] + '\n';
  }
}

writeFileSync('/output/' + name.replace(/\.in$/, '.out'), answer);
