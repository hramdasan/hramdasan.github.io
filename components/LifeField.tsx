'use client';

import { useEffect, useRef, useState } from 'react';
import { area, nameGen, fromCells, type Dyn } from './forms';

// One screen, no scrolling. Conway's Game of Life runs from a random soup and its largest clusters darken
// one by one. Then the living cells leave their places and gather into your name, written letter by letter
// the way a language model predicts the next token. The links appear with the first letter.
// A click or key press skips straight to the name.
const GENS_PER_SECOND = 6;
const MAX_GENS_PER_FRAME = 6;
const SOUP_DENSITY = 0.25;
const COMMUNITIES = 6;
const LIFE_S = 0; // seconds of Life alone before the cells gather (0: the name starts forming at once)
const WARMUP = 40; // generations run before the first frame, so the field already looks like Life
const GATHER_S = 1.1; // seconds for the nearby cells to condense into the first letter
const CENTRE = 0.4; // vertical centre of the name, as a fraction of the screen (leaves room for the links)
const BG_ALPHA = 0.5; // strength of the Life field that keeps running behind the name (dimmer still around the text)
const SEED_EVERY = 3; // seconds between small random patches that keep the background from settling

export interface Link { label: string; href: string }

interface Cluster { root: number; size: number; cx: number; cy: number; x0: number; y0: number; x1: number; y1: number }

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(Math.max((x - a) / (b - a), 0), 1);
  return t * t * (3 - 2 * t);
};
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

export default function LifeField({ name, role, line, projects = [], links }: { name: string; role: string; line: string; projects?: Link[]; links: Link[] }) {
  // The copied address stays visible (and selectable) for a few seconds, in case the clipboard is blocked.
  const [copied, setCopied] = useState('');
  const copyTimer = useRef(0);
  const copyEmail = (addr: string) => {
    const done = () => {
      setCopied(addr);
      window.clearTimeout(copyTimer.current);
      copyTimer.current = window.setTimeout(() => setCopied(''), 6000);
    };
    if (navigator.clipboard?.writeText) navigator.clipboard.writeText(addr).then(done, done);
    else done();
  };
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const contactRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current!;
    const ctx = canvas.getContext('2d')!;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const serif = getComputedStyle(document.documentElement).getPropertyValue('--serif').trim() || 'Georgia, serif';

    let cols = 0, rows = 0, cell = 8, dpr = 1;
    let grid = new Uint8Array(0), next = new Uint8Array(0);
    let parent = new Int32Array(0), rootOf = new Int32Array(0);
    let lvl = new Float32Array(0), ink = new Float32Array(0), cls = new Uint8Array(0);
    let mask = new Float32Array(0); // behind the name and links the background fades almost away
    let forms: Dyn[] = []; // the name
    let fontsIn = false;
    let colors = { soup: '#cfcfca', ink: '#161616' };
    let assigned: (Cluster | null)[] = [];
    let shown = 0;
    const FADE = still ? 1 : 0.3, INK_FADE = still ? 1 : 0.08;

    // Particles for the gathering phase. Stage 0 is the frozen Life state; stage 1 is the name.
    // For each stage every particle has a position, an opacity (spares are hidden) and an ink amount.
    interface Plan { n: number; stages: Dyn[]; map: Int32Array[]; vis: Uint8Array[]; delay: Float32Array[] }
    let plan: Plan | null = null;

    const readColors = () => {
      const cs = getComputedStyle(document.documentElement);
      colors = { soup: cs.getPropertyValue('--soup').trim() || colors.soup, ink: cs.getPropertyValue('--ink').trim() || colors.ink };
    };

    const setup = () => {
      const w = window.innerWidth, h = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      cell = Math.max(4, Math.min(8, Math.min(w, h) / 110));
      cols = Math.ceil(w / cell);
      rows = Math.ceil(h / cell);
      const N = cols * rows;
      grid = new Uint8Array(N);
      next = new Uint8Array(N);
      parent = new Int32Array(N);
      rootOf = new Int32Array(N);
      lvl = new Float32Array(N);
      ink = new Float32Array(N);
      cls = new Uint8Array(N);
      mask = new Float32Array(N);
      for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
        const d = ((x - cols / 2) / (cols * 0.44)) ** 2 + ((y - rows * 0.52) / (rows * 0.3)) ** 2;
        mask[y * cols + x] = 0.12 + 0.88 * smooth(0.55, 1.35, d);
      }
      for (let i = 0; i < N; i++) grid[i] = Math.random() < SOUP_DENSITY ? 1 : 0;
      assigned = Array.from({ length: COMMUNITIES }, () => null);
      plan = null;
      readColors();
      if (fontsIn) buildName();
    };
    // The name needs its font measured, so it is built once the font has loaded (Life does not wait).
    // After a resize mid-way (or with reduced motion) the name is shown complete.
    const buildName = () => {
      forms = [nameGen(area(cols, rows, cols < rows ? CENTRE : CENTRE - 0.045), name, serif, gatherAt >= 0 || still)];
    };

    const life = () => {
      for (let y = 0; y < rows; y++) {
        const up = ((y - 1 + rows) % rows) * cols, mid = y * cols, dn = ((y + 1) % rows) * cols;
        for (let x = 0; x < cols; x++) {
          const l = (x - 1 + cols) % cols, r = (x + 1) % cols;
          const s = grid[up + l] + grid[up + x] + grid[up + r] + grid[mid + l] + grid[mid + r] + grid[dn + l] + grid[dn + x] + grid[dn + r];
          next[mid + x] = s === 3 || (grid[mid + x] && s === 2) ? 1 : 0;
        }
      }
      [grid, next] = [next, grid];
    };

    const find = (i: number): number => {
      while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; }
      return i;
    };
    // Communities: clusters of living cells (touching while dense, within two cells once sparse).
    const communities = () => {
      let alive = 0;
      for (let i = 0; i < grid.length; i++) alive += grid[i];
      const reach = alive / grid.length < 0.08 ? 2 : 1;
      for (let i = 0; i < grid.length; i++) parent[i] = grid[i] ? i : -1;
      for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
        const i = y * cols + x;
        if (!grid[i]) continue;
        for (let dy = -reach; dy <= 0; dy++) {
          const yy = y + dy;
          if (yy < 0) continue;
          for (let dx = -reach; dx <= reach; dx++) {
            if (dy === 0 && dx >= 0) break;
            const xx = x + dx;
            if (xx < 0 || xx >= cols) continue;
            const j = yy * cols + xx;
            if (!grid[j]) continue;
            const a = find(i), b = find(j);
            if (a !== b) parent[a] = b;
          }
        }
      }
      const map = new Map<number, Cluster>();
      for (let i = 0; i < grid.length; i++) {
        if (!grid[i]) { rootOf[i] = -1; continue; }
        const r = find(i);
        rootOf[i] = r;
        const x = i % cols, y = (i / cols) | 0;
        let c = map.get(r);
        if (!c) { c = { root: r, size: 0, cx: 0, cy: 0, x0: x, y0: y, x1: x, y1: y }; map.set(r, c); }
        c.size++; c.cx += x; c.cy += y;
        if (x < c.x0) c.x0 = x; if (x > c.x1) c.x1 = x; if (y < c.y0) c.y0 = y; if (y > c.y1) c.y1 = y;
      }
      const list = [...map.values()];
      list.forEach((c) => { c.cx /= c.size; c.cy /= c.size; });
      const pool = list
        .filter((c) => c.size >= 5 && c.x1 - c.x0 < cols * 0.35 && c.y1 - c.y0 < rows * 0.35)
        .sort((a, b) => b.size - a.size)
        .slice(0, 40);
      // Keep following the same clusters where possible, so the highlight doesn't hop around.
      const taken = new Set<number>();
      const nextA: (Cluster | null)[] = assigned.map(() => null);
      assigned.forEach((prev, k) => {
        if (!prev) return;
        let best: Cluster | null = null, bd = 10;
        for (const c of pool) {
          if (taken.has(c.root)) continue;
          const d = Math.hypot(c.cx - prev.cx, c.cy - prev.cy);
          if (d < bd) { bd = d; best = c; }
        }
        if (best) { nextA[k] = best; taken.add(best.root); }
      });
      nextA.forEach((a, k) => {
        if (a) return;
        const free = pool.find((c) => !taken.has(c.root) && nextA.every((o) => !o || Math.hypot(o.cx - c.cx, o.cy - c.cy) > 14));
        if (free) { nextA[k] = free; taken.add(free.root); }
      });
      assigned = nextA;
    };

    // Freeze the current living cells as stage 0, then pair every particle with a point in each stage.
    // Particles and points are both ranked left to right, so cells flow in coherent sweeps.
    const makePlan = (t: number): Plan => {
      const src: number[] = [];
      for (let i = 0; i < grid.length; i++) if (grid[i]) src.push(i);
      if (!src.length) src.push(((rows / 2) | 0) * cols + ((cols / 2) | 0));
      const inkAt = new Float32Array(src.length);
      src.forEach((c, j) => (inkAt[j] = ink[c]));
      const life = fromCells(src, cols, (j) => inkAt[j]);
      const stages = [life, ...forms];
      const n = Math.max(...stages.map((d) => d.n));
      const out: Plan = { n, stages, map: [], vis: [], delay: [] };
      for (const d of stages) {
        const map = new Int32Array(n), vis = new Uint8Array(n), delay = new Float32Array(n);
        for (let j = 0; j < n; j++) {
          const slot = Math.floor((j * d.n) / n);
          map[j] = d.order[slot];
          // Several particles can share a point when a stage has fewer points; only the first is shown.
          vis[j] = j === 0 || slot !== Math.floor(((j - 1) * d.n) / n) ? 1 : 0;
          delay[j] = Math.random() * 0.35;
        }
        out.map.push(map); out.vis.push(vis); out.delay.push(delay);
      }
      // Only the cells that form the first letter move, and each one comes from the nearest living cell,
      // so the letter condenses out of the Life around it instead of cells streaming across the screen.
      // Everything else stays in the background field; later letters appear in place as they are predicted.
      const B = forms[0];
      B.frame(t, 0, B.buf.x, B.buf.y, B.buf.a, B.buf.k);
      life.frame(t, 1, life.buf.x, life.buf.y, life.buf.a, life.buf.k);
      const mA = out.map[0], vA = out.vis[0], mB = out.map[1], vB = out.vis[1], dl = out.delay[1];
      const used = new Uint8Array(life.n);
      for (let j = 0; j < n; j++) {
        if (!vB[j] || B.buf.a[mB[j]] < 0.5) { vA[j] = 0; continue; }
        const tx = B.buf.x[mB[j]], ty = B.buf.y[mB[j]];
        let best = -1, bd = Infinity;
        for (let q = 0; q < life.n; q++) {
          if (used[q]) continue;
          const d = (life.buf.x[q] - tx) ** 2 + (life.buf.y[q] - ty) ** 2;
          if (d < bd) { bd = d; best = q; }
        }
        if (best < 0) { vA[j] = 0; continue; }
        used[best] = 1;
        mA[j] = best; vA[j] = 1;
        // Nearer cells set off a little sooner, so the letter fills from its own surroundings.
        dl[j] = Math.min(0.35, Math.sqrt(bd) / 60) + Math.random() * 0.08;
      }
      return out;
    };

    const BUCKETS = 6;
    const soupB: number[][] = Array.from({ length: BUCKETS }, () => []);
    const inkB: number[][] = Array.from({ length: BUCKETS }, () => []);
    // scale dims the whole field; behind > 0 also applies the mask (the background mode, after the name forms).
    const drawLife = (scale = 1, behind = 0) => {
      const roots = new Set<number>();
      assigned.forEach((c, k) => { if (c && k < shown) roots.add(c.root); });
      soupB.forEach((b) => (b.length = 0));
      inkB.forEach((b) => (b.length = 0));
      for (let i = 0; i < grid.length; i++) {
        lvl[i] += (grid[i] - lvl[i]) * FADE;
        if (grid[i]) cls[i] = roots.has(rootOf[i]) ? 1 : 0;
        ink[i] += (cls[i] - ink[i]) * INK_FADE;
        const a = lvl[i] * scale * (behind ? 1 - behind + behind * mask[i] : 1);
        if (a < 0.04) continue;
        const ia = a * ink[i], sa = a - ia;
        if (sa > 0.04) soupB[Math.min(BUCKETS - 1, (sa * BUCKETS) | 0)].push(i);
        if (ia > 0.04) inkB[Math.min(BUCKETS - 1, (ia * BUCKETS) | 0)].push(i);
      }
      const sz = Math.max(cell - 1, 1.5);
      const paint = (lists: number[][], color: string) => {
        ctx.fillStyle = color;
        lists.forEach((list, b) => {
          ctx.globalAlpha = (b + 1) / BUCKETS;
          for (const i of list) ctx.fillRect((i % cols) * cell, ((i / cols) | 0) * cell, sz, sz);
        });
      };
      paint(soupB, colors.soup);
      paint(inkB, colors.ink);
      ctx.globalAlpha = 1;
    };

    // Draw the particles part-way from stage k-1 to stage k (c from 0 to 1). Both stages keep moving:
    // stage k-1 at the end of its story, stage k at story position u. Settled particles snap to the grid.
    const drawGather = (k: number, c: number, u: number, t: number) => {
      const p = plan!;
      const A = p.stages[k - 1], B = p.stages[k];
      const travelling = c < 1;
      if (travelling) A.frame(t, 1, A.buf.x, A.buf.y, A.buf.a, A.buf.k);
      B.frame(t, u, B.buf.x, B.buf.y, B.buf.a, B.buf.k);
      const mA = p.map[k - 1], vA = p.vis[k - 1], mB = p.map[k], vB = p.vis[k], delay = p.delay[k];
      const sz = Math.max(cell - 1, 1.5);
      for (let j = 0; j < p.n; j++) {
        const pb = mB[j];
        let x = B.buf.x[pb], y = B.buf.y[pb], a = vB[j] ? B.buf.a[pb] : 0, kk = B.buf.k[pb];
        const tt = travelling ? easeInOut(Math.min(Math.max((c - delay[j]) / 0.65, 0), 1)) : 1;
        if (tt < 1) {
          const pa = mA[j];
          const ax = A.buf.x[pa], ay = A.buf.y[pa];
          // Recruited cells start as faint Life cells and darken into ink as they arrive.
          const aa = vA[j] ? A.buf.a[pa] * (k === 1 ? 0.5 : 1) : 0, ak = k === 1 ? 0 : A.buf.k[pa];
          const dx = x - ax;
          // A slight arc makes the paths read as flowing rather than sliding.
          y = ay + (y - ay) * tt + Math.sin(Math.PI * tt) * dx * 0.08;
          x = ax + dx * tt;
          a = aa + (a - aa) * tt;
          kk = ak + (kk - ak) * tt;
        } else {
          x = Math.round(x);
          y = Math.round(y);
        }
        if (a < 0.03) continue;
        ctx.globalAlpha = a * (1 - kk);
        ctx.fillStyle = colors.soup;
        ctx.fillRect(x * cell, y * cell, sz, sz);
        ctx.globalAlpha = a * kk;
        ctx.fillStyle = colors.ink;
        ctx.fillRect(x * cell, y * cell, sz, sz);
      }
      ctx.globalAlpha = 1;
    };

    let contactVis = 0;
    let t0 = -1; // when Life started
    let gatherAt = -1; // when the cells started gathering (-1: still in Life)
    let skipTravel = false; // after a resize, the name appears in place without travelling
    let bgVis = 0, lastSeed = 0;
    // A small random patch somewhere, so the background never settles into still ash.
    const seed = () => {
      const S = 10, x0 = Math.floor(Math.random() * cols), y0 = Math.floor(Math.random() * rows);
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
        if (Math.random() < 0.4) grid[((y0 + y) % rows) * cols + ((x0 + x) % cols)] = 1;
      }
    };

    // Life starts on the first frame. The name starts once its font is in (at most 1.5 s later).
    let ready = false, maskAmt = 0;
    setup();
    for (let g = 0; g < WARMUP; g++) life();
    communities();
    ready = true;
    // The name is drawn in Spectral 600, which nothing else on the page uses, so ask for it explicitly.
    Promise.race([Promise.all([document.fonts.load(`600 48px ${serif}`), document.fonts.ready]), new Promise((r) => setTimeout(r, 1500))]).catch(() => {}).then(() => {
      fontsIn = true;
      buildName();
    });

    const gather = (now: number) => {
      if (gatherAt >= 0 || !ready || !fontsIn) return;
      gatherAt = now;
    };

    let raf = 0, acc = 0, last = performance.now();
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      if (!ready) return;
      if (t0 < 0) t0 = now;
      const dt = Math.min(now - last, 250);
      last = now;
      if (still || (now - t0) / 1000 >= LIFE_S) gather(now);

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, cols * cell, rows * cell);

      // The faint Life field runs from the first frame. Around the name it dims, but only as the name
      // forms, so there is never an empty patch waiting for it.
      bgVis += (1 - bgVis) * (still ? 1 : Math.min(1, dt / 200));
      maskAmt += ((gatherAt >= 0 ? 1 : 0) - maskAmt) * (still ? 1 : Math.min(1, dt / 1400));
      if (!still) {
        acc += (dt / 1000) * GENS_PER_SECOND;
        const steps = Math.min(Math.floor(acc), MAX_GENS_PER_FRAME);
        acc -= steps;
        for (let s = 0; s < steps; s++) life();
        if (now - lastSeed > SEED_EVERY * 1000) { lastSeed = now; seed(); }
      }
      shown = 0;
      drawLife(BG_ALPHA * bgVis, maskAmt);

      if (gatherAt >= 0) {
        if (!plan) {
          plan = makePlan(now / 1000);
          // The background is plain Life: no darkened clusters.
          cls.fill(0); ink.fill(0);
        }
        const c = still || skipTravel ? 1 : Math.min(1, (now - gatherAt) / 1000 / GATHER_S);
        const arrived = c >= 1;
        drawGather(1, smooth(0, 1, c), arrived ? 1 : 0, now / 1000);
        // The links appear as soon as the cells arrive, below the candidate letters, and move up
        // closer to the name once it is complete.
        const nameDone = arrived && !!forms[0]?.done?.();
        contactVis += ((arrived ? 1 : 0) - contactVis) * (still ? 1 : Math.min(1, dt / 600));
        if (contactRef.current) {
          contactRef.current.classList.toggle('compact', nameDone);
          contactRef.current.style.opacity = String(contactVis);
          contactRef.current.style.transform = `translate(-50%, ${(1 - contactVis) * 10}px)`;
          contactRef.current.style.pointerEvents = contactVis > 0.5 ? 'auto' : 'none';
        }
        return;
      }
    };
    raf = requestAnimationFrame(loop);

    const scheme = window.matchMedia('(prefers-color-scheme: dark)');
    const onScheme = () => readColors();
    const onResize = () => {
      if (!ready) return;
      if (gatherAt >= 0) skipTravel = true;
      setup();
      communities();
    };
    // Skip to the name: any click or key press during Life (links keep working as usual).
    const onSkip = (e: Event) => {
      if (e instanceof KeyboardEvent && (e.metaKey || e.ctrlKey || e.altKey || e.key === 'Tab')) return;
      gather(performance.now());
    };
    scheme.addEventListener('change', onScheme);
    window.addEventListener('resize', onResize);
    window.addEventListener('pointerdown', onSkip);
    window.addEventListener('keydown', onSkip);
    return () => {
      cancelAnimationFrame(raf);
      scheme.removeEventListener('change', onScheme);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('pointerdown', onSkip);
      window.removeEventListener('keydown', onSkip);
    };
  }, [name]);

  return (
    <>
      <canvas ref={canvasRef} className="life" aria-hidden="true" />
      <footer ref={contactRef} className="contact" id="contact">
        <h1 className="sr-only">{name}</h1>
        <p className="role">{role}</p>
        <p>{line}</p>
        {projects.length > 0 && (
          <p className="projects">
            {projects.map((pr, k) => (
              <span key={pr.label}>
                <a href={pr.href}>{pr.label}</a>
                {k < projects.length - 2 ? ', ' : k === projects.length - 2 ? ' and ' : ''}
              </span>
            ))}
          </p>
        )}
        <nav aria-label="Links">
          {links.map((l) =>
            l.href.startsWith('mailto:') ? (
              // Copies the address: many people use webmail, where mailto links open the wrong app.
              <button key={l.label} type="button" onClick={() => copyEmail(l.href.slice(7))}>
                {l.label}
              </button>
            ) : (
              <a
                key={l.label}
                href={l.href}
                {...(l.href.endsWith('.pdf') ? { target: '_blank', rel: 'noopener' } : {})}
              >
                {l.label}
              </a>
            ),
          )}
        </nav>
        <p className={`copied${copied ? ' on' : ''}`} aria-live="polite">
          {copied && (
            <>
              <span className="addr">{copied}</span> copied
            </>
          )}
        </p>
      </footer>
    </>
  );
}
