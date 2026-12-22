// The forms the cells gather into, one per interest. Each form is a fixed set of points whose positions
// change with time t (seconds, so the form is always alive) and with u (0 to 1, how far you have scrolled
// through its stage, which moves its story along). Coordinates are in cells.

export interface Dyn {
  n: number;
  frame: (t: number, u: number, x: Float32Array, y: Float32Array, a: Float32Array, k: Float32Array) => void;
  order: Int32Array; // points ranked left to right, used to pair them with particles
  done?: () => boolean; // for forms that tell a story with an end (the name): has it finished?
  buf: { x: Float32Array; y: Float32Array; a: Float32Array; k: Float32Array };
}

export interface Area { cols: number; rows: number; cx: number; cy: number; W: number; H: number }

export const area = (cols: number, rows: number, cyFrac: number): Area => {
  const W = Math.min(cols * 0.84, rows * 1.9);
  const H = Math.min(rows * 0.46, W * 0.62);
  return { cols, rows, cx: cols / 2, cy: rows * cyFrac, W, H };
};

type P = [number, number];
const rng = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const clamp = (v: number, a = 0, b = 1) => Math.min(Math.max(v, a), b);
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

function make(n: number, frame: Dyn['frame']): Dyn {
  const buf = { x: new Float32Array(n), y: new Float32Array(n), a: new Float32Array(n), k: new Float32Array(n) };
  frame(0, 0.5, buf.x, buf.y, buf.a, buf.k);
  const idx = Array.from({ length: n }, (_, i) => i);
  idx.sort((i, j) => buf.x[i] - buf.x[j] || buf.y[i] - buf.y[j]);
  return { n, frame, order: Int32Array.from(idx), buf };
}

const line = (a: P, b: P, step: number): P[] => {
  const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step));
  return Array.from({ length: n + 1 }, (_, i) => [a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n] as P);
};
const quad = (a: P, c: P, b: P, step: number): P[] => {
  const len = Math.hypot(c[0] - a[0], c[1] - a[1]) + Math.hypot(b[0] - c[0], b[1] - c[1]);
  const n = Math.max(2, Math.ceil(len / step));
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n, s = 1 - t;
    return [s * s * a[0] + 2 * s * t * c[0] + t * t * b[0], s * s * a[1] + 2 * s * t * c[1] + t * t * b[1]] as P;
  });
};
const arc = (cx: number, cy: number, rx: number, ry: number, a0: number, a1: number, step: number): P[] => {
  const n = Math.max(2, Math.ceil((Math.abs(a1 - a0) * Math.max(rx, ry)) / step));
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = a0 + ((a1 - a0) * i) / n;
    return [cx + Math.cos(t) * rx, cy + Math.sin(t) * ry] as P;
  });
};
const disc = (cx: number, cy: number, r: number): P[] => {
  const out: P[] = [];
  for (let y = -Math.ceil(r); y <= Math.ceil(r); y++) for (let x = -Math.ceil(r); x <= Math.ceil(r); x++) if (x * x + y * y <= r * r + 0.3) out.push([cx + x, cy + y]);
  return out;
};

// A fixed set of cells (the frozen Life state).
export function fromCells(cells: number[], cols: number, ink: (i: number) => number): Dyn {
  const n = cells.length;
  const bx = Float32Array.from(cells, (c) => c % cols), by = Float32Array.from(cells, (c) => (c / cols) | 0);
  const bk = Float32Array.from(cells, ink);
  return make(n, (_t, _u, x, y, a, k) => {
    for (let i = 0; i < n; i++) {
      x[i] = bx[i];
      y[i] = by[i];
      a[i] = 1;
      k[i] = bk[i];
    }
  });
}

// Mass spectrometry: consecutive scans of a spectrum. Peaks (and their isotope envelopes) rise and fall
// as compounds elute, so the spectrum keeps changing like a live acquisition.
export function spectrum(ar: Area): Dyn {
  const { cx, cy, W, H } = ar;
  const r = rng(17);
  const x0 = cx - W / 2, base = Math.round(cy + H / 2);
  const sticks: { x: number; h: number; rt: number }[] = [];
  let x = x0 + 3;
  while (x < x0 + W - 4) {
    const rt = r();
    if (r() < 0.3) {
      const h = H * (0.35 + r() * 0.65);
      const n = 3 + Math.floor(r() * 2);
      for (let k = 0; k < n; k++) sticks.push({ x: Math.round(x + k * 2.2), h: h * [1, 0.62, 0.3, 0.12][k], rt });
      x += n * 2.2 + 3 + r() * 5;
    } else {
      sticks.push({ x: Math.round(x), h: H * (0.06 + r() ** 2.4 * 0.5), rt });
      x += 2 + r() * 5;
    }
  }
  const baseN = Math.ceil(W);
  const pts: { s: number; q: number }[] = [];
  sticks.forEach((s, si) => { for (let q = 1; q <= Math.ceil(s.h); q++) pts.push({ s: si, q }); });
  const n = baseN + pts.length;
  return make(n, (t, u, X, Y, A, K) => {
    for (let i = 0; i < baseN; i++) { X[i] = x0 + i; Y[i] = base; A[i] = 1; K[i] = 0.55; }
    const T = t * 0.07 + u * 0.5; // elution time, in cycles
    const level = sticks.map((s) => {
      const d = ((((T - s.rt) % 1) + 1) % 1) - 0.5;
      return s.h * (0.08 + 0.92 * Math.exp(-(d * d) / (2 * 0.13 * 0.13)));
    });
    pts.forEach((p, j) => {
      const i = baseN + j;
      const s = sticks[p.s];
      X[i] = s.x;
      const on = p.q <= level[p.s];
      Y[i] = on ? base - p.q : base;
      A[i] = on ? 1 : 0;
      K[i] = 1;
    });
  });
}

// Protein design: a folded protein in cartoon style (three helices, a three-stranded sheet, loops).
// As you scroll, the chain folds from an extended strand, one end first; then it breathes gently.
export function protein(ar: Area): Dyn {
  const { cx, cy, W, H } = ar;
  const U = (ux: number, uy: number): P => [cx + ux * W * 0.46, cy + uy * H * 0.5];
  const unit = clamp(W / 150, 0.6, 1.4);
  type Seg = { kind: 'loop' | 'helix' | 'strand'; path: P[] };
  const loop = (a: P, c: P, b: P): Seg => ({ kind: 'loop', path: quad(U(...a), U(...c), U(...b), 0.4) });
  const el = (kind: 'helix' | 'strand', a: P, b: P): Seg => ({ kind, path: line(U(...a), U(...b), 0.3) });
  const segs: Seg[] = [
    loop([-0.98, 0.7], [-0.8, 0.95], [-0.64, 0.62]),
    el('helix', [-0.64, 0.62], [-0.64, -0.62]),
    loop([-0.64, -0.62], [-0.53, -0.95], [-0.4, -0.62]),
    el('helix', [-0.4, -0.62], [-0.4, 0.62]),
    loop([-0.4, 0.62], [-0.27, 0.95], [-0.13, 0.6]),
    el('strand', [-0.13, 0.6], [-0.13, -0.6]),
    loop([-0.13, -0.6], [-0.01, -0.95], [0.11, -0.6]),
    el('strand', [0.11, -0.6], [0.11, 0.6]),
    loop([0.11, 0.6], [0.23, 0.95], [0.35, 0.6]),
    el('strand', [0.35, 0.6], [0.35, -0.6]),
    loop([0.35, -0.6], [0.5, -0.95], [0.64, -0.62]),
    el('helix', [0.64, -0.62], [0.64, 0.62]),
    loop([0.64, 0.62], [0.82, 0.95], [0.98, 0.7]),
  ];
  const fx: number[] = [], fy: number[] = [], sArr: number[] = [], off: number[] = [], ink: number[] = [];
  let S = 0;
  segs.forEach((seg) => {
    const path = seg.path;
    let segLen = 0;
    for (let i = 1; i < path.length; i++) segLen += Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]);
    let sl = 0;
    path.forEach((p, i) => {
      if (i > 0) sl += Math.hypot(p[0] - path[i - 1][0], p[1] - path[i - 1][1]);
      const q = path[Math.min(i + 1, path.length - 1)], o = path[Math.max(i - 1, 0)];
      const tl = Math.hypot(q[0] - o[0], q[1] - o[1]) || 1;
      const nx = -(q[1] - o[1]) / tl, ny = (q[0] - o[0]) / tl;
      const push = (d: number, kk: number) => { fx.push(p[0] + nx * d); fy.push(p[1] + ny * d); sArr.push(S + sl); off.push(d); ink.push(kk); };
      if (seg.kind === 'loop') push(0, 0.55);
      else if (seg.kind === 'helix') push(1.8 * unit * Math.sin((2 * Math.PI * sl) / (3.6 * unit)), 1);
      else {
        const f = sl / segLen;
        if (f < 0.7) [-1.5, 0, 1.5].forEach((d) => push(d * unit, 1));
        else {
          const w = 3.6 * unit * (1 - (f - 0.7) / 0.3);
          for (let d = -w; d <= w + 0.01; d += 1) push(d, 1);
        }
      }
    });
    S += segLen;
  });
  const n = fx.length;
  const span = W * 0.92;
  return make(n, (t, u, X, Y, A, K) => {
    const g = (u - 0.04) / 0.56;
    for (let i = 0; i < n; i++) {
      const e = ease(clamp(g * 1.5 - (sArr[i] / S) * 0.5));
      const ex = cx - span / 2 + (sArr[i] / S) * span, ey = cy + off[i] * 0.5;
      X[i] = ex + (fx[i] - ex) * e + 0.35 * Math.sin(t * 1.7 + sArr[i] * 0.21);
      Y[i] = ey + (fy[i] - ey) * e + 0.35 * Math.cos(t * 1.3 + sArr[i] * 0.17);
      A[i] = 1;
      K[i] = ink[i];
    }
  });
}

// Signal peptides: a ribosome on the ER makes a chain whose signal peptide leads it into the ER, where the
// signal is cut off. The epitope travels on to the cell surface and is shown in an MHC cup. As you scroll,
// more epitopes are presented: better presentation, better vaccines.
export function signal(ar: Area): Dyn {
  const { cx, cy, W, H } = ar;
  const rx = Math.min(W * 0.48, H * 1.2), ry = H * 0.52;
  const u0 = Math.max(0.7, ry / 22);
  const ncx = cx - rx * 0.42, ncy = cy, rn = ry * 0.34;
  const r2 = rn + 5 * u0, r3 = rn + 8 * u0, rl = (r2 + r3) / 2;
  const deg = Math.PI / 180;
  const th0 = -42 * deg, th1 = 38 * deg;

  // Fixed scenery: membrane (grey), nucleus (dotted), ER sheets, ribosome.
  const scenery: { p: P; k: number }[] = [];
  arc(cx, cy, rx, ry, 0, Math.PI * 2, 1.1).forEach((p) => scenery.push({ p, k: 0.15 }));
  arc(ncx, ncy, rn, rn, 0, Math.PI * 2, 2).forEach((p) => scenery.push({ p, k: 0.35 }));
  [rn + 2.5 * u0, r2, r3].forEach((r) => arc(ncx, ncy, r, r, -75 * deg, 75 * deg, 1).forEach((p) => scenery.push({ p, k: 0.1 })));
  const ribo: P = [ncx + Math.cos(th0) * (r3 + 2.6 * u0), ncy + Math.sin(th0) * (r3 + 2.6 * u0)];
  disc(ribo[0], ribo[1], 1.9 * u0).forEach((p) => scenery.push({ p, k: 0.8 }));

  // Presentation sites on the surface, and the path a chain takes to reach each one.
  const K = 6;
  const sites = Array.from({ length: K }, (_, k) => {
    const phi = (-56 + k * 22.4) * deg;
    const s: P = [cx + Math.cos(phi) * rx, cy + Math.sin(phi) * ry];
    let nx = Math.cos(phi) / rx, ny = Math.sin(phi) / ry;
    const l = Math.hypot(nx, ny);
    nx /= l; ny /= l;
    return { s, nx, ny, tx: -ny, ty: nx };
  });
  const lumen0: P = [ncx + Math.cos(th0) * rl, ncy + Math.sin(th0) * rl];
  const lumen1: P = [ncx + Math.cos(th1) * rl, ncy + Math.sin(th1) * rl];
  const paths = sites.map((st) => {
    const end: P = [st.s[0] - st.nx * 1.5 * u0, st.s[1] - st.ny * 1.5 * u0];
    const mid: P = [(lumen1[0] + end[0]) / 2 + 6 * u0, (lumen1[1] + end[1]) / 2];
    const pts = [...line(ribo, lumen0, 0.5), ...arc(ncx, ncy, rl, rl, th0, th1, 0.5).slice(1), ...quad(lumen1, mid, end, 0.5).slice(1)];
    const cum = [0];
    for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    const lumenEnd = Math.hypot(lumen0[0] - ribo[0], lumen0[1] - ribo[1]) + rl * (th1 - th0);
    return { pts, cum, L: cum[cum.length - 1], lumenEnd };
  });
  const at = (pi: number, s: number): P => {
    const { pts, cum } = paths[pi];
    let lo = 0, hi = cum.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (cum[m] < s) lo = m; else hi = m; }
    const f = (s - cum[lo]) / (cum[hi] - cum[lo] || 1);
    return [pts[lo][0] + (pts[hi][0] - pts[lo][0]) * f, pts[lo][1] + (pts[hi][1] - pts[lo][1]) * f];
  };

  const M = 30, sp = 1.25; // beads in the chain and their spacing
  const SIG = 6, EPI0 = 13, EPI1 = 18; // signal peptide beads, epitope beads
  // Each presentation site: an MHC cup (grey) holding an epitope (ink).
  const cup: { d: number; t: number; k: number }[] = [];
  for (let d = 0; d <= 3; d++) [-1.7, 1.7].forEach((tt) => cup.push({ d, t: tt, k: 0.45 }));
  [-0.8, 0, 0.8].forEach((tt) => cup.push({ d: 0, t: tt, k: 0.45 }));
  [[1.2, -0.5], [1.2, 0.5], [2.2, 0]].forEach(([d, tt]) => cup.push({ d, t: tt, k: 1 }));

  const n = scenery.length + M + K * cup.length;
  const period = 4.6;
  return make(n, (t, u, X, Y, A, Kk) => {
    let i = 0;
    for (const s of scenery) { X[i] = s.p[0]; Y[i] = s.p[1]; A[i] = 1; Kk[i] = s.k; i++; }
    const shown = 1 + Math.floor(clamp(u, 0, 0.999) * K);
    const cyc = Math.floor(t / period), tau = (t / period) % 1;
    const pi = cyc % shown;
    const { L, lumenEnd } = paths[pi];
    const head = tau * (L + M * sp);
    for (let b = 0; b < M; b++, i++) {
      const s = head - b * sp;
      const sig = b < SIG, epi = b >= EPI0 && b < EPI1;
      // Signal peptide is cleaved in the ER; the rest of the chain is absorbed at the surface.
      const gone = s < 0 || s > L || (sig && s > lumenEnd);
      const p = at(pi, clamp(s, 0, L));
      X[i] = p[0]; Y[i] = p[1];
      A[i] = gone ? 0 : 1;
      Kk[i] = sig || epi ? 1 : 0.4;
    }
    sites.forEach((st, k) => {
      const on = k < shown;
      const wob = 0.25 * Math.sin(t * 2 + k);
      for (const c of cup) {
        X[i] = st.s[0] + st.nx * (c.d * u0 + wob) + st.tx * c.t * u0;
        Y[i] = st.s[1] + st.ny * (c.d * u0 + wob) + st.ty * c.t * u0;
        A[i] = on ? 1 : 0;
        Kk[i] = c.k;
        i++;
      }
    });
  });
}

// Agentic engineering: an agent "thinks" (a dark arc sweeps its ring), calls one tool after another
// (a pulse goes out, the tool reacts, the result comes back), and writes its output line by line.
// As you scroll, the output grows.
export function agents(ar: Area): Dyn {
  const { cx, cy, W, H } = ar;
  const deg = Math.PI / 180;
  const ax = cx - W * 0.2, ay = cy;
  const R = Math.max(4, H * 0.17);
  const Rt = Math.min(H * 0.46, W * 0.24);
  const unit = Math.max(1, H / 40);

  // Agent ring.
  const ring = arc(ax, ay, R, R, 0, Math.PI * 2, 0.9);
  const ringAng = ring.map((p) => Math.atan2(p[1] - ay, p[0] - ax));
  const core = disc(ax, ay, Math.max(1.2, R * 0.28));

  // Tools around the left of the agent, each a different small shape.
  const toolAng = [110, 145, 180, 215, 250].map((d) => d * deg);
  const s2 = Math.max(2, Math.round(1.6 * unit));
  const shapes: P[][] = [
    // outlined square
    (() => { const o: P[] = []; for (let a = -s2; a <= s2; a++) { o.push([a, -s2], [a, s2]); if (Math.abs(a) < s2) o.push([-s2, a], [s2, a]); } return o; })(),
    // filled disc
    disc(0, 0, s2),
    // stack of three bars (a database)
    (() => { const o: P[] = []; [-s2, 0, s2].forEach((y) => { for (let a = -s2; a <= s2; a++) o.push([a, y]); }); return o; })(),
    // plus sign
    (() => { const o: P[] = []; for (let a = -s2; a <= s2; a++) { o.push([a, 0]); if (a) o.push([0, a]); } return o; })(),
    // triangle outline
    (() => { const o: P[] = []; for (let a = -s2; a <= s2; a++) { o.push([a, s2]); const yy = Math.round(s2 - (s2 - Math.abs(a)) * 2); o.push([a, yy]); } return o; })(),
  ];
  const tools = toolAng.map((a, i) => ({ x: ax + Math.cos(a) * Rt, y: ay + Math.sin(a) * Rt * 0.92, shape: shapes[i] }));
  const links = tools.map((t) => {
    const a0: P = [ax + ((t.x - ax) / Rt) * (R + 1.5), ay + ((t.y - ay) / Rt) * (R + 1.5)];
    const a1: P = [t.x - ((t.x - ax) / Rt) * (s2 + 2), t.y - ((t.y - ay) / Rt) * (s2 + 2)];
    return { a0, a1, dots: line(a0, a1, 2) };
  });

  // Output panel on the right: a frame and lines of text that appear one by one.
  const px0 = cx + W * 0.04, px1 = cx + W * 0.46;
  const py0 = cy - H * 0.44, py1 = cy + H * 0.44;
  const frame = [...line([px0, py0], [px1, py0], 0.9), ...line([px1, py0], [px1, py1], 0.9), ...line([px1, py1], [px0, py1], 0.9), ...line([px0, py1], [px0, py0], 0.9)];
  const gapY = Math.max(3, Math.round((py1 - py0 - 4) / 11));
  const ROWS = Math.max(4, Math.floor((py1 - py0 - 4) / gapY));
  const r = rng(53);
  const rowLen = Array.from({ length: ROWS }, (_, i) => Math.round((px1 - px0 - 6) * (i % 4 === 3 ? 0.45 + r() * 0.2 : 0.7 + r() * 0.3)));
  const rowMax = Math.max(...rowLen);
  const toPanel = line([ax + R + 1.5, ay], [px0 - 2, ay], 2);

  const n = ring.length + core.length + tools.reduce((s, t) => s + t.shape.length, 0) + links.reduce((s, l) => s + l.dots.length, 0)
    + frame.length + toPanel.length + ROWS * rowMax + 3;
  const period = 2.4;
  return make(n, (t, u, X, Y, A, K) => {
    let i = 0;
    const cyc = Math.floor(t / period), tau = (t / period) % 1;
    const active = cyc % tools.length;
    // Thinking: an arc of the ring is dark, and it sweeps faster while waiting for a tool.
    const sweep = t * 2.2;
    ring.forEach((p, j) => {
      const d = Math.atan2(Math.sin(ringAng[j] - sweep), Math.cos(ringAng[j] - sweep));
      X[i] = p[0]; Y[i] = p[1]; A[i] = 1; K[i] = Math.abs(d) < 0.7 ? 1 : 0.3; i++;
    });
    core.forEach((p) => { X[i] = p[0]; Y[i] = p[1]; A[i] = 1; K[i] = 1; i++; });
    tools.forEach((tl, ti) => {
      // The tool being called reacts: it pops outward briefly and turns dark.
      const busy = ti === active && tau > 0.38 && tau < 0.58;
      const pop = busy ? Math.sin(((tau - 0.38) / 0.2) * Math.PI) * 1.2 : 0;
      const ox = ((tl.x - ax) / Rt) * pop, oy = ((tl.y - ay) / Rt) * pop;
      tl.shape.forEach((p) => { X[i] = tl.x + p[0] + ox; Y[i] = tl.y + p[1] + oy; A[i] = 1; K[i] = busy ? 1 : 0.55; i++; });
    });
    links.forEach((l, li) => l.dots.forEach((p) => { X[i] = p[0]; Y[i] = p[1]; A[i] = 1; K[i] = li === active ? 0.3 : 0.1; i++; }));
    frame.forEach((p) => { X[i] = p[0]; Y[i] = p[1]; A[i] = 1; K[i] = 0.25; i++; });
    toPanel.forEach((p) => { X[i] = p[0]; Y[i] = p[1]; A[i] = 1; K[i] = 0.12; i++; });
    // Output: rows written so far, and the newest one typing itself in.
    const done = Math.min(ROWS - 1, Math.floor(clamp(u) * ROWS * 0.85) + (cyc % 3));
    for (let row = 0; row < ROWS; row++) {
      const typing = row === done ? clamp(tau * 1.15) : row < done ? 1 : 0;
      const len = Math.round(rowLen[row] * typing);
      const yy = Math.round(py0 + 3 + row * gapY);
      for (let c = 0; c < rowMax; c++, i++) {
        X[i] = px0 + 3 + Math.min(c, Math.max(len - 1, 0)); Y[i] = yy;
        A[i] = c < len ? 1 : 0; K[i] = row === done ? 1 : 0.6;
      }
    }
    // The pulse: out to the tool, then back with the result.
    const l = links[active];
    const out = tau < 0.38 ? tau / 0.38 : tau > 0.58 ? 1 - (tau - 0.58) / 0.38 : 1;
    for (let q = 0; q < 3; q++, i++) {
      const f = clamp(out - q * 0.05);
      X[i] = l.a0[0] + (l.a1[0] - l.a0[0]) * f; Y[i] = l.a0[1] + (l.a1[1] - l.a0[1]) * f;
      A[i] = tau < 0.96 ? 1 : 0; K[i] = 1;
    }
  });
}

// Next-token prediction: the name writes itself the way a language model generates text. The first
// letter is the prompt. For each next letter a few candidates appear; lines run from the recent letters
// to each candidate, densest to the most likely one; the winner moves into place and the rest fade.
// It runs by itself once you arrive, and scrolling pushes it along faster. A cursor blinks at the end.
function glyph(ch: string, size: number, serif: string): { cells: P[]; w: number } {
  const c = document.createElement('canvas');
  const g = c.getContext('2d')!;
  // A heavier weight than the text on the page: thin strokes would be lost in the grid of cells.
  const font = `600 ${size}px ${serif}`;
  g.font = font;
  const w = g.measureText(ch).width;
  c.width = Math.ceil(w + 6);
  c.height = Math.ceil(size * 1.6);
  g.font = font;
  g.fillStyle = '#000';
  g.textBaseline = 'alphabetic';
  const base = Math.round(size * 1.2);
  g.fillText(ch, 3, base);
  const d = g.getImageData(0, 0, c.width, c.height).data;
  const cells: P[] = [];
  for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) if (d[(y * c.width + x) * 4 + 3] > 110) cells.push([x - 3, y - base]);
  return { cells, w };
}

export function nameGen(ar: Area, text: string, serif: string, instant = false): Dyn {
  const { cols, rows, cx, cy } = ar;
  const r = rng(71);
  const lines = text.split(' ');
  const measure = (line: string, size: number) => {
    const c = document.createElement('canvas').getContext('2d')!;
    c.font = `600 ${size}px ${serif}`;
    return c.measureText(line).width;
  };
  let f = cols < rows ? rows * 0.085 : rows * 0.13;
  const widest = Math.max(...lines.map((l) => measure(l, f)));
  f = Math.min(f, (f * cols * (cols < rows ? 0.88 : 0.84)) / widest);
  f = Math.round(f);
  const lh = f * 1.25;

  // Lay out the letters (spaces only advance the pen).
  type Tok = { ch: string; cells: P[]; x0: number; x1: number; base: number; mx: number; top: number; bot: number };
  const toks: Tok[] = [];
  // One gap for both lines: two cells if the longest line still fits, else one.
  const inkOf = (line: string) => [...line].reduce((n, ch) => {
    const gx = glyph(ch, f, serif).cells.map((c) => c[0]);
    return n + Math.max(...gx) - Math.min(...gx) + 1;
  }, 0);
  const gap = lines.every((l) => inkOf(l) + 2 * (l.length - 1) <= cols * 0.9) ? 2 : 1;
  lines.forEach((line, li) => {
    const base = Math.round(cy + (li - (lines.length - 1) / 2) * lh + f * 0.32);
    // Set by whole cells: the same clear gap between every pair of letters, so none run together on the grid.
    const set = [...line].map((ch) => {
      const { cells } = glyph(ch, f, serif);
      const gx = cells.map((c) => c[0]);
      const min = Math.min(...gx);
      return { ch, cells, min, w: Math.max(...gx) - min + 1 };
    });
    const ink = set.reduce((n, g) => n + g.w, 0);
    let x = Math.round(cx - (ink + gap * (set.length - 1)) / 2);
    for (const gl of set) {
      const ch = gl.ch;
      {
        const cells = gl.cells.map(([dx, dy]) => [x + dx - gl.min, base + dy] as P);
        const xs = cells.map((c) => c[0]), ys = cells.map((c) => c[1]);
        toks.push({ ch, cells, x0: Math.min(...xs), x1: Math.max(...xs), base, mx: (Math.min(...xs) + Math.max(...xs)) / 2, top: Math.min(...ys), bot: Math.max(...ys) });
      }
      x += gl.w + gap;
    }
  });
  const T = toks.length;
  const nameBottom = Math.max(...toks.map((t) => t.bot));
  // Each line's extent, so the line being written can stay centred as it grows.
  const lineL = new Map<number, number>(), lineR = new Map<number, number>();
  toks.forEach((t) => {
    lineL.set(t.base, Math.min(lineL.get(t.base) ?? Infinity, t.x0));
    lineR.set(t.base, Math.max(lineR.get(t.base) ?? -Infinity, t.x1));
  });

  // Candidates for each letter after the first: the right letter plus three plausible others.
  const fc = f * 0.78, sc = fc / f;
  const pool = 'aeiorntslmdhucy';
  const SLOTS = 4;
  const candBase = Math.round(nameBottom + fc * 1.55);
  const glyphCache = new Map<string, { cells: P[]; w: number }>();
  const small = (ch: string) => { if (!glyphCache.has(ch)) glyphCache.set(ch, glyph(ch, fc, serif)); return glyphCache.get(ch)!; };
  const slotW = fc * 1.25;
  type Step = { win: number; slots: { ch: string; p: number; cx: number; top: number; bot: number; cells: P[] }[] };
  const steps: Step[] = toks.map((tk, i) => {
    if (i === 0) return { win: 0, slots: [] };
    const others: string[] = [];
    while (others.length < SLOTS - 1) {
      const c = pool[Math.floor(r() * pool.length)];
      if (c !== tk.ch.toLowerCase() && !others.includes(c)) others.push(c);
    }
    const pWin = 0.5 + r() * 0.3;
    const rest = [0.55, 0.3, 0.15].map((v) => v * (1 - pWin));
    const win = Math.floor(r() * SLOTS);
    const rowW = SLOTS * slotW;
    const left = Math.min(Math.max(tk.mx - rowW / 2, 2), cols - rowW - 2);
    let oi = 0;
    const slots = Array.from({ length: SLOTS }, (_, k) => {
      const ch = k === win ? tk.ch : others[oi];
      const p = k === win ? pWin : rest[oi++];
      const gl = small(ch);
      const sx = left + k * slotW + (slotW - gl.w) / 2;
      const cells = gl.cells.map(([dx, dy]) => [Math.round(sx + dx), candBase + dy] as P);
      const ys = cells.map((c) => c[1]);
      return { ch, p, cx: sx + gl.w / 2, top: Math.min(...ys), bot: Math.max(...ys), cells };
    });
    return { win, slots };
  });

  const CTX = 4; // context letters that send lines
  const M = Math.max(10, Math.ceil(Math.hypot(cols * 0.3, candBase - nameBottom)));
  const thresh = Array.from({ length: CTX * SLOTS * M }, () => r());
  const caretH = Math.max(3, Math.round(f * 0.75)), caretW = Math.max(1, Math.round(f * 0.08));
  const altCount = steps.reduce((a, st) => a + st.slots.reduce((b, sl, k) => b + (k === st.win ? 0 : sl.cells.length), 0), 0);
  const n = toks.reduce((a, t) => a + t.cells.length, 0) + altCount + CTX * SLOTS * M + caretH * caretW;
  // Seconds per letter: slow at first so the idea lands, then quicker.
  // Seconds per letter: the first few slow enough to follow the prediction, then quicker (at least 0.28 s).
  const durs = Array.from({ length: Math.max(T - 1, 1) }, (_, k) => Math.max(0.28, 1.0 * 0.8 ** k));
  const cum = [0];
  durs.forEach((d) => cum.push(cum[cum.length - 1] + d));
  const byTime = (dt: number) => {
    if (dt >= cum[cum.length - 1]) return durs.length;
    let k = 0;
    while (cum[k + 1] <= dt) k++;
    return k + (dt - cum[k]) / durs[k];
  };
  // Generation starts once the cells have fully arrived and then runs on its own clock, whatever the scroll does.
  // It only starts over if you scroll well back out of this stage.
  let enterT = -1, finished = false;
  const d = make(n, (t, u, X, Y, A, K) => {
    if (u < 0.6) enterT = -1;
    else if (enterT < 0 && u >= 0.999) enterT = t;
    const total = T - 1;
    const g = instant ? total : enterT < 0 ? 0 : Math.min(total, byTime(t - enterT));
    finished = instant || (enterT >= 0 && g >= total);
    const cur = Math.min(T, 1 + Math.floor(g));
    const phi = cur < T ? g - Math.floor(g) : 1;
    const appear = clamp(phi / 0.15);
    const edgeVis = clamp((phi - 0.08) / 0.12) * (1 - clamp((phi - 0.66) / 0.08));
    const landing = ease(clamp((phi - 0.65) / 0.33));
    // Centred writing: the line being written is shifted so its letters so far sit in the middle, and the
    // shift shrinks as each letter lands, reaching zero when the line is complete. Earlier lines stay put.
    const lb = cur < T ? toks[cur].base : toks[T - 1].base;
    let typedR = lineL.get(lb)!;
    for (let k = 0; k < cur; k++) if (toks[k].base === lb) typedR = toks[k].x1;
    if (cur < T) typedR += (toks[cur].x1 - typedR) * landing;
    const off = cur < T ? (lineR.get(lb)! - typedR) / 2 : 0;
    const offOf = (tk: Tok) => (tk.base === lb ? off : 0);
    let i = 0;
    toks.forEach((tk, ti) => {
      const st = steps[ti];
      for (const c of tk.cells) {
        if (ti < cur) { X[i] = c[0] + offOf(tk); Y[i] = c[1]; A[i] = 1; K[i] = 1; }
        else {
          // The winner sits among the candidates (scaled down), then moves up into its place.
          const sl = st.slots[st.win];
          const sx = sl ? sl.cx + (c[0] - tk.mx) * sc : c[0];
          const sy = sl ? candBase + (c[1] - tk.base) * sc : c[1];
          const live = ti === cur;
          X[i] = (live ? sx + (c[0] - sx) * landing : sx) + off;
          Y[i] = live ? sy + (c[1] - sy) * landing : sy;
          A[i] = live ? appear : 0;
          K[i] = live ? 0.55 + 0.45 * landing : 0;
        }
        i++;
      }
    });
    steps.forEach((st, ti) => {
      st.slots.forEach((sl, k) => {
        if (k === st.win) return;
        const live = ti === cur;
        const fade = live ? appear * (1 - clamp((phi - 0.62) / 0.2)) : 0;
        for (const c of sl.cells) { X[i] = c[0] + off; Y[i] = c[1]; A[i] = fade; K[i] = 0.3 + 0.5 * (sl.p / st.slots[st.win].p); i++; }
      });
    });
    // Lines from the recent letters to each candidate; density follows probability and recency.
    const st = cur < T ? steps[cur] : null;
    for (let j = 0; j < CTX; j++) {
      const ctxTok = cur - 1 - j >= 0 ? toks[cur - 1 - j] : null;
      for (let k = 0; k < SLOTS; k++) {
        const sl = st ? st.slots[k] : null;
        const ok = !!(ctxTok && sl);
        const pRel = sl && st ? sl.p / st.slots[st.win].p : 0;
        const dens = ok ? edgeVis * pRel * [1, 0.7, 0.5, 0.35][j] * (0.85 + 0.15 * Math.sin(t * 3 + j * 1.7 + k)) : 0;
        const ax = ctxTok ? ctxTok.mx + offOf(ctxTok) : 0, ay = ctxTok ? ctxTok.bot + 1.5 : 0;
        const bx = sl ? sl.cx + off : 0, by = sl ? sl.top - 1.5 : 0;
        for (let m = 0; m < M; m++, i++) {
          const q = (m + 0.5) / M;
          X[i] = ax + (bx - ax) * q; Y[i] = ay + (by - ay) * q;
          A[i] = ok && thresh[(j * SLOTS + k) * M + m] < dens * 1.05 ? 1 : 0;
          K[i] = 0.3 + 0.6 * pRel;
        }
      }
    }
    // Cursor after the newest letter.
    // Cursor after the newest letter; it goes once the name is complete, so the finished name is centred.
    const last = toks[Math.max(0, cur - 1)];
    const on = !finished && Math.sin(t * 6) > -0.2 ? 1 : 0;
    for (let w = 0; w < caretW; w++) for (let h = 0; h < caretH; h++, i++) {
      X[i] = last.x1 + 2 + w + offOf(last); Y[i] = last.base - h; A[i] = on * 0.9; K[i] = 0.8;
    }
  });
  d.done = () => finished;
  return d;
}
