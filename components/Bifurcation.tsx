'use client';

import { useEffect, useRef, useState } from 'react';
import Cobweb from './Cobweb';

// The logistic map x(n+1) = r x(n) (1 - x(n)), iterated live for every column of r and drawn in cells.
// Stable orbits show as solid branches; chaos shows as a shimmering band. Each project sits at a
// landmark of the period-doubling route to chaos.

export interface WorkLink { label: string; href: string }
export interface WorkNode {
  label: string; // short name in the list
  title: string;
  r: number; // where on the map it sits
  pick: 'max' | 'min' | 'mid' | 'fixed'; // which point to mark: top or bottom of the orbit, its middle, or the unstable fixed point 1 - 1/r
  id?: string; // anchor for direct links, e.g. /work/#ophelia
  was?: string; // an earlier anchor that should keep working
  core?: string; // Noether's region: label for the centre ring
  rings?: string[]; // Noether's region: labels for the rings around it, inside out
  branch?: 'upper' | 'lower'; // highlight only the branches above or below the unstable fixed point 1 - 1/r
  where: string; // the physics annotation, e.g. "r = 3, the first bifurcation"
  body: string;
  facts?: { k: string; v: string }[]; // optional short facts under the description
  links: WorkLink[];
  // Beyond the route to chaos: 'chaos' melts the whole map into r = 4; 'noether' gathers the chaos into a symmetric structure.
  mode?: 'chaos' | 'noether';
}

// The ending: once the note is in, its four verbs and their rings light up together, from the inside out.
const LIT0 = 1500, LITSTEP = 750; // ms after the note appears; ms between verbs

const R0 = 2.85, R1 = 4.0;

// The attractor at r: iterate past the transient, then collect the orbit.
function orbit(r: number) {
  let x = 0.5;
  for (let i = 0; i < 3000; i++) x = r * x * (1 - x);
  const pts: number[] = [];
  for (let i = 0; i < 256; i++) { x = r * x * (1 - x); pts.push(x); }
  return pts.sort((a, b) => a - b);
}

export default function Bifurcation({ nodes }: { nodes: WorkNode[] }) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const tagRef = useRef<HTMLDivElement>(null);
  const nameRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const [copied, setCopied] = useState(false);
  const copyEmail = async (href: string) => {
    try {
      await navigator.clipboard.writeText(href.slice(7));
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      window.location.href = href; // no clipboard access: open the mail app instead
    }
  };
  const cardRef = useRef<HTMLElement>(null); // the floating note for the selected project
  const lineRef = useRef<SVGLineElement>(null); // the thin line from the note to its marker
  const ringLabelRefs = useRef<(HTMLSpanElement | null)[]>([]); // Noether's region: ring labels
  const coreRef = useRef<HTMLSpanElement>(null);
  const pickRef = useRef<(k: number) => void>(() => {});
  const navRef = useRef({ forward: () => {}, back: () => {} });
  const [sel, setSel] = useState(0);
  const [touring, setTouring] = useState(true);
  const [wide, setWide] = useState(false);
  const [noteIn, setNoteIn] = useState(false); // Noether's region: the note follows once the rings have formed // Noether's region: the panel steps aside and the map fills the page
  const noteAt = useRef(0); // when the note came in, 0 while it is hidden
  useEffect(() => { noteAt.current = noteIn ? performance.now() : 0; }, [noteIn]);
  const selRef = useRef(0);
  selRef.current = sel;
  // The map landmarks come first; the 'future' stages (chaos, then Noether) are reached only through the Future button.
  const nMap = nodes.findIndex((n) => n.mode) < 0 ? nodes.length : nodes.findIndex((n) => n.mode);
  const lastMap = nMap - 1;
  const inFuture = sel >= nMap;
  // Any choice by the visitor ends the guided tour.
  const pick = (k: number) => {
    setTouring(false);
    const j = Math.max(0, Math.min(nodes.length - 1, k));
    setSel(j);
    // Keep the address in step with the chosen project, so it can be shared.
    const id = nodes[j].id;
    history.replaceState(null, '', id ? `#${id}` : location.pathname);
    // On phones the map sits above the panel: bring it back into view so the change can be seen.
    const map = wrapRef.current;
    if (map && window.innerWidth <= 820 && map.getBoundingClientRect().bottom < window.innerHeight * 0.35) {
      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      map.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
    }
  };
  const DWELL = 6000; // ms per landmark on the tour
  const REVEAL = 2200; // ms for the map to unfold
  const CHAOS = 5200; // ms of complete chaos before it starts to converge
  const goFuture = () => pick(nMap);
  const back = () => pick(inFuture ? lastMap : sel - 1);
  const forward = () => (sel === lastMap ? goFuture() : pick(sel + 1));

  useEffect(() => {
    const wrap = wrapRef.current!, canvas = canvasRef.current!;
    const ctx = canvas.getContext('2d')!;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let cell = 3, cols = 0, rows = 0, dpr = 1, W = 0, H = 0;
    let xs = new Float64Array(0);
    let colors = { soup: '#cfcfca', ink: '#161616', mute: '#888' };
    const box = { l: 0, r: 0, t: 0, b: 0 };
    let marks: { x: number; y: number }[] = [];
    const lit = [1, 0, 0, 0, 0]; // how far each ring is lit; the centre ring always is
    let ringY = 0; // height of the rings' centre, in px
    const start = performance.now(); // the unfolding plays once, on first load

    const readColors = () => {
      const cs = getComputedStyle(document.documentElement);
      colors = {
        soup: cs.getPropertyValue('--soup').trim() || colors.soup,
        ink: cs.getPropertyValue('--ink').trim() || colors.ink,
        mute: cs.getPropertyValue('--mute').trim() || colors.mute,
      };
    };
    const toX = (r: number) => box.l + ((r - R0) / (R1 - R0)) * (box.r - box.l);
    const toY = (x: number) => box.b - x * (box.b - box.t);

    const setup = () => {
      W = wrap.clientWidth; H = wrap.clientHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
      cell = W < 700 ? 2.5 : 3;
      cols = Math.floor(W / cell); rows = Math.floor(H / cell);
      desk = window.matchMedia('(min-width: 821px)').matches;
      box.l = Math.round(cols * 0.06); box.r = Math.round(cols * 0.97);
      box.t = Math.round(rows * 0.12); box.b = Math.round(rows * 0.9);
      xs = new Float64Array(cols);
      for (let c = 0; c < cols; c++) {
        const r = R0 + ((c - box.l) / (box.r - box.l)) * (R1 - R0);
        let x = 0.3 + Math.random() * 0.4;
        for (let i = 0; i < 400; i++) x = r * x * (1 - x);
        xs[c] = x;
      }
      marks = nodes.map((nd) => {
        // Sample just before the landmark, where its branches meet. The period-3 window ('mid') is the exception:
        // just before it the map is still chaotic, so sample inside it, on the middle point of the period-3 cycle.
        // Right at the window's edge the orbit takes a long time to settle, so the visible tip of the branch
        // starts a little inside; the marker sits there.
        const rr = nd.pick === 'mid' ? nd.r + 0.006 : nd.r - 0.0015;
        const o = orbit(rr);
        const x = nd.pick === 'fixed' ? 1 - 1 / nd.r : nd.pick === 'max' ? o[o.length - 1] : nd.pick === 'min' ? o[0] : o[Math.floor(o.length / 2)];
        return { x: toX(nd.pick === 'mid' ? rr : nd.r), y: toY(x) };
      });
      readColors();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
    };

    let raf = 0, last = performance.now();
    let curA = nodes[0].r, curB = nodes.length > 1 ? nodes[1].r : R1;
    let hiUp = 1, hiLo = 1; // how strongly the upper and lower branches are highlighted
    let cardX = -1e6, cardY = 0, lineFade = 0;
    let desk = true; // wide screens float the note over the map; phones put it under the map
    // chaosAmt pushes every column toward r = 4; order gathers the chaos into Noether's symmetric rings.
    let chaosAmt = 0, order = 0;
    // The markers (and their label and line) fade back only once the map has re-formed after chaos or Noether.
    let markVis = 1;
    const P = 1800;
    const pc = new Float32Array(P), px = new Float64Array(P), pd = new Float32Array(P), pring = new Uint8Array(P), pang = new Float32Array(P);
    const pw = new Float32Array(P), pph = new Float32Array(P), pm = new Float32Array(P);
    const RINGS = 5, FOLD = 6;
    // Share of the time each ring (inside out) holds its cells. 1 is a complete ring; lower values make
    // cells drift in and out on their own slow cycles, so the ring looks unfinished.
    const HOLD = [1, 1, 1, 1, 1];
    for (let j = 0; j < P; j++) {
      pc[j] = Math.random(); px[j] = 0.1 + Math.random() * 0.8; pd[j] = Math.random();
      pring[j] = j % RINGS; pang[j] = Math.random() * Math.PI * 2;
      pw[j] = 0.12 + Math.random() * 0.25; pph[j] = Math.random() * Math.PI * 2;
    }
    const sstep = (a: number, b: number, x: number) => { const t = Math.min(Math.max((x - a) / (b - a), 0), 1); return t * t * (3 - 2 * t); };
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(now - last, 100);
      last = now;
      const s = selRef.current;
      const mode = nodes[s].mode;
      // The highlighted span glides to the selected landmark instead of jumping.
      // The span runs to the next landmark further along r (two projects can share a bifurcation, one per branch).
      const nextMap = nodes.findIndex((n, j) => j > s && !n.mode && n.r > nodes[s].r + 1e-6);
      const br = mode ? undefined : nodes[s].branch;
      const tA = mode ? R0 : nodes[s].r, tB = mode ? R1 + 0.05 : nextMap > 0 ? nodes[nextMap].r : R1 + 0.05;
      chaosAmt += ((mode ? 1 : 0) - chaosAmt) * (still ? 1 : Math.min(1, dt / 900));
      order += ((mode === 'noether' ? 1 : 0) - order) * (still ? 1 : Math.min(1, dt / (mode === 'noether' ? 2200 : 700)));
      const k = still ? 1 : Math.min(1, dt / 380);
      curA += (tA - curA) * k;
      curB += (tB - curB) * k;
      hiUp += ((br === 'lower' ? 0 : 1) - hiUp) * k;
      hiLo += ((br === 'upper' ? 0 : 1) - hiLo) * k;
      // The map unfolds from left to right when the page opens.
      const reveal = still ? 1 : Math.min(1, (now - start) / REVEAL);
      const lastCol = box.l + Math.floor(reveal * (box.r - box.l));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.globalCompositeOperation = 'destination-out';
      // A stronger fade in Noether's region, so faint leftovers of the chaos clear fully (8-bit alpha rounding).
      ctx.fillStyle = still ? 'rgba(0,0,0,1)' : `rgba(0,0,0,${(0.09 + 0.21 * order).toFixed(3)})`;
      ctx.fillRect(0, 0, W, H);
      ctx.globalCompositeOperation = 'source-over';
      const sz = Math.max(cell - 0.6, 1);
      const steps = still ? 120 : 4;
      const mapAlpha = 1 - sstep(0, 0.6, order); // the map is fully gone well before the rings settle
      for (let c = box.l; c <= Math.min(lastCol, box.r) && mapAlpha > 0.02; c++) {
        const r0 = R0 + ((c - box.l) / (box.r - box.l)) * (R1 - R0);
        const r = r0 + (4 - r0) * chaosAmt; // complete chaos: every column driven to r = 4
        // Soft edges where the highlighted span meets the grey, so the joins are seamless.
        const w = sstep(curA - 0.003, curA + 0.003, r0) * (1 - sstep(curB - 0.012, curB - 0.001, r0));
        const xm = 1 - 1 / r; // the upper and lower bands lie either side of this point until they merge
        const w0 = w;
        let x = xs[c];
        for (let i = 0; i < steps; i++) {
          x = r * x * (1 - x);
          // Split each point between the two rows it falls between, weighted by distance, so slowly rising
          // branches climb smoothly through the rows instead of jumping a whole cell at a time.
          const fy = toY(x), y0 = Math.floor(fy), f = fy - y0;
          const w = w0 * (x > xm ? hiUp : hiLo);
          for (let h = 0; h < 2; h++) {
            const share = h ? f : 1 - f;
            if (share < 0.04) continue;
            const yy = (y0 + h) * cell;
            if (w < 0.98) { ctx.globalAlpha = (1 - w) * mapAlpha * share; ctx.fillStyle = colors.soup; ctx.fillRect(c * cell, yy, sz, sz); }
            if (w > 0.02) { ctx.globalAlpha = w * mapAlpha * share; ctx.fillStyle = colors.ink; ctx.fillRect(c * cell, yy, sz, sz); }
          }
        }
        ctx.globalAlpha = 1;
        xs[c] = x;
      }
      // Branch points: a ring for each project, the selected one dark, with a faint line down to the axis.
      // Noether's region: chaotic cells gather into rings with six-fold symmetry. Neighbouring rings turn in
      // opposite directions, so the total angular momentum stays zero: a symmetry with its conserved quantity.
      if (order <= 0.01) for (let j = 0; j < P; j++) pm[j] = 0;
      if (order > 0.01) {
        // On phones the rings move left and shrink, to leave a column for their labels.
        const cxm = desk ? Math.min(box.l + (box.r - box.l) * 0.585, (W - 110) / cell - Math.min(box.r - box.l, box.b - box.t) * 0.482) : box.l + (box.r - box.l) * 0.3, cym = (box.t + box.b) / 2;
        const R = Math.min(box.r - box.l, box.b - box.t) * (desk ? 0.415 : 0.27);
        const t = now / 1000;
        for (let i = 1; i < lit.length; i++) {
          const on = noteAt.current > 0 && (still || now - noteAt.current > LIT0 + (i - 1) * LITSTEP);
          lit[i] += ((on ? 1 : 0) - lit[i]) * (still ? 1 : Math.min(1, dt / 260));
        }
        ctx.fillStyle = colors.ink;
        for (let j = 0; j < P; j++) {
          px[j] = 4 * px[j] * (1 - px[j]);
          if (px[j] < 1e-6 || px[j] > 1 - 1e-6) px[j] = Math.random();
          const chx = box.l + pc[j] * (box.r - box.l), chy = toY(px[j]);
          const ring = pring[j];
          const dir = ring % 2 === 0 ? 1 : -1;
          const th = pang[j] + dir * t * (0.18 + 0.05 * ring);
          const rr = R * (0.28 + 0.18 * ring) * (1 + 0.07 * Math.cos(FOLD * th + ring)) * (1 + 0.015 * Math.sin(t * 0.7 + ring));
          const ox = cxm + Math.cos(th) * rr, oy = cym + Math.sin(th) * rr;
          // A cell is bound while its cycle sits above the ring's threshold; it glides in and out rather than jumping.
          const thr = Math.cos(Math.PI * HOLD[ring]);
          const bound = HOLD[ring] >= 1 ? 1 : still ? (Math.cos(pph[j]) > thr ? 1 : 0) : sstep(thr - 0.12, thr + 0.12, Math.cos(pw[j] * t + pph[j]));
          pm[j] += (bound - pm[j]) * (still ? 1 : Math.min(1, dt / 1400));
          const e = Math.min(1, Math.max(0, order * 1.5 - pd[j] * 0.5)) * pm[j];
          const k2 = e * e * (3 - 2 * e);
          const x = chx + (ox - chx) * k2, y = chy + (oy - chy) * k2;
          ctx.globalAlpha = Math.min(1, order * 2) * (0.35 + 0.65 * k2) * (1 - 0.62 * k2 * (1 - (lit[ring] ?? 1)));
          ctx.fillRect(Math.round(x) * cell, Math.round(y) * cell, sz, sz);
        }
        ctx.globalAlpha = 1;
        // Labels, like a figure: the centre ring gets a word in the middle; each outer ring a thin leader out to
        // a column on the right. Leaders meet each ring at its mean radius.
        const lab = nodes[s].mode === 'noether' ? nodes[s].rings ?? [] : [];
        const la = sstep(0.8, 1, order);
        const ccx = (cxm + 0.5) * cell, ccy = (cym + 0.5) * cell;
        if (coreRef.current) coreRef.current.style.transform = `translate(${ccx.toFixed(1)}px, ${ccy.toFixed(1)}px) translate(-50%, -50%)`;
        ringY = ccy;
        wrap.style.setProperty('--ringx', `${(ccx - W * 0.06).toFixed(1)}px`);
        const colX = ccx + R * 1.16 * cell + (desk ? 26 : 14);
        lab.forEach((_, i) => {
          const ring = i + 1;
          const base = R * (0.28 + 0.18 * ring) * cell;
          const dy = (i - (lab.length - 1) / 2) * (desk ? 46 : 30);
          // The ring's wavy shape is fixed in space (cells flow along it), so solve for the point on its edge
          // at this height: radius r(phi) as in the particle loop above, then phi from y = r sin(phi).
          let phi = Math.asin(Math.max(-1, Math.min(1, dy / base))), rad = base;
          for (let it = 0; it < 6; it++) {
            rad = base * (1 + 0.07 * Math.cos(FOLD * phi + ring)) * (1 + 0.015 * Math.sin(t * 0.7 + ring));
            phi = Math.asin(Math.max(-1, Math.min(1, dy / rad)));
          }
          const yy = ccy + dy, xx = ccx + rad * Math.cos(phi);
          if (la > 0.01) {
            ctx.globalAlpha = la * (0.2 + 0.3 * lit[ring]);
            ctx.fillStyle = colors.ink;
            ctx.fillRect(xx, yy - 0.5, colX - 8 - xx, 1);
            ctx.globalAlpha = la * (0.35 + 0.6 * lit[ring]);
            ctx.fillRect(xx - 2, yy - 2, 4, 4);
            ctx.globalAlpha = 1;
          }
          const el = ringLabelRefs.current[i];
          if (el) el.style.color = `color-mix(in srgb, var(--ink) ${Math.round(45 + 55 * lit[ring])}%, var(--bg))`;
          if (el) el.style.transform = `translate(${colX.toFixed(1)}px, ${yy.toFixed(1)}px)`;
        });
      }

      const settled = !mode && chaosAmt < 0.08 && order < 0.05;
      markVis += ((settled ? 1 : 0) - markVis) * (still ? 1 : Math.min(1, dt / (settled ? 600 : 150)));
      // Branch points: each ring clears its inside, so branches stop at its edge.
      marks.forEach((m, j) => {
        if (m.x > lastCol || nodes[j].mode || markVis < 0.02) return;
        ctx.globalAlpha = markVis;
        const on = j === s;
        const rad = on ? 10 : 7;
        const cx = (m.x + 0.5) * cell, cy = (m.y + 0.5) * cell;
        ctx.globalCompositeOperation = 'destination-out';
        ctx.beginPath();
        ctx.arc(cx, cy, rad + 1.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalCompositeOperation = 'source-over';
        ctx.strokeStyle = on ? colors.ink : colors.mute;
        ctx.lineWidth = on ? 1.6 : 1.1;
        ctx.beginPath();
        ctx.arc(cx, cy, rad, 0, Math.PI * 2);
        ctx.stroke();
        if (on) {
          ctx.fillStyle = colors.ink;
          ctx.beginPath();
          ctx.arc(cx, cy, 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      });
      const m = marks[s];
      if (tagRef.current && m) {
        tagRef.current.style.transform = `translate(${(m.x + 0.5) * cell}px, ${(m.y + 0.5) * cell}px)`;
        // Labels sit to the left of the marker (clear of the clustered landmarks to the right), except near the left edge.
        tagRef.current.classList.toggle('left', m.x * cell > W * 0.3);
        tagRef.current.style.opacity = m.x <= lastCol && !nodes[s].mode ? markVis.toFixed(3) : '0';
      }
      // The other projects keep their names beside their circles, faint until pointed at.
      marks.forEach((mk, j) => {
        const el = nameRefs.current[j];
        if (!el) return;
        const o = j === s || mk.x > lastCol || nodes[j].mode ? 0 : markVis;
        el.style.left = `${(mk.x + 0.5) * cell}px`;
        el.style.top = `${(mk.y + 0.5) * cell}px`;
        el.style.opacity = o.toFixed(3);
        el.style.visibility = o < 0.05 ? 'hidden' : 'visible';
      });
      // The note sits in the empty corner below the early branches; a thin line ties it to the selected marker
      // and swings to each new one. The note glides as its height changes.
      const card = cardRef.current, line = lineRef.current;
      if (card && line) {
        if (!desk) {
          card.style.transform = '';
          line.style.opacity = '0';
        } else {
          const cw = card.offsetWidth, ch = card.offsetHeight;
          const hasM = !!m && !nodes[s].mode;
          const mx = m ? (m.x + 0.5) * cell : 0, my = m ? (m.y + 0.5) * cell : 0;
          const tx = Math.round(W * 0.04), ty = nodes[s].mode === 'noether' && ringY ? Math.min(ringY - ch / 2, H * 0.89 - ch) : H * 0.89 - ch;
          if (cardX < -1e5) { cardX = tx; cardY = ty; }
          cardX += (tx - cardX) * k; cardY += (ty - cardY) * k;
          card.style.transform = `translate(${cardX.toFixed(1)}px, ${cardY.toFixed(1)}px)`;
          const show = hasM && m.x <= lastCol && markVis > 0.5;
          if (show) {
            // From the nearest point of the note to the edge of the marker's ring.
            const ax = Math.min(Math.max(mx, cardX), cardX + cw), ay = Math.min(Math.max(my, cardY), cardY + ch);
            const d = Math.hypot(mx - ax, my - ay) || 1, cut = 14 / d;
            line.setAttribute('x1', ax.toFixed(1)); line.setAttribute('y1', ay.toFixed(1));
            line.setAttribute('x2', (mx - (mx - ax) * cut).toFixed(1)); line.setAttribute('y2', (my - (my - ay) * cut).toFixed(1));
          }
          lineFade += ((show ? 1 : 0) - lineFade) * k;
          line.style.opacity = (lineFade * 0.55).toFixed(3);
        }
      }
    };

    const onClick = (e: MouseEvent) => {
      const rect = canvas.getBoundingClientRect();
      const px = e.clientX - rect.left, py = e.clientY - rect.top;
      let best = -1, bd = 26;
      marks.forEach((m, k) => {
        const d = Math.hypot((m.x + 0.5) * cell - px, (m.y + 0.5) * cell - py);
        if (d < bd) { bd = d; best = k; }
      });
      if (best >= 0) pickRef.current(best);
    };
    const ev0 = (e: MouseEvent) => { const b = canvas.getBoundingClientRect(); return { x: e.clientX - b.left, y: e.clientY - b.top }; };
    const onMove = (e: MouseEvent) => {
      const rect = canvas.getBoundingClientRect();
      const px = e.clientX - rect.left, py = e.clientY - rect.top;
      canvas.style.cursor = marks.some((m) => Math.hypot((m.x + 0.5) * cell - px, (m.y + 0.5) * cell - py) < 26) ? 'pointer' : 'default';
      marks.forEach((mk, j) => {
        const over = Math.hypot((mk.x + 0.5) * cell - ev0(e).x, (mk.y + 0.5) * cell - ev0(e).y) < 22;
        nameRefs.current[j]?.classList.toggle('on', over);
      });
    };

    setup();
    raf = requestAnimationFrame(loop);
    const ro = new ResizeObserver(() => setup());
    ro.observe(wrap);
    const scheme = window.matchMedia('(prefers-color-scheme: dark)');
    const onScheme = () => readColors();
    scheme.addEventListener('change', onScheme);
    canvas.addEventListener('click', onClick);
    canvas.addEventListener('mousemove', onMove);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      scheme.removeEventListener('change', onScheme);
      canvas.removeEventListener('click', onClick);
      canvas.removeEventListener('mousemove', onMove);
    };
  }, [nodes]);

  // Arrow keys step along the route to chaos.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') navRef.current.forward();
      if (e.key === 'ArrowLeft') navRef.current.back();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [nodes]);

  // The guided tour: after the map unfolds, visit each landmark in turn, then stop on the last.
  useEffect(() => {
    if (!touring) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce) { setTouring(false); return; }
    const delay = sel === 0 && !tourStarted.current ? REVEAL + DWELL : DWELL;
    tourStarted.current = true;
    const id = setTimeout(() => {
      if (sel < lastMap) setSel(sel + 1);
      else setTouring(false);
    }, delay);
    return () => clearTimeout(id);
  }, [touring, sel, lastMap]);
  // Complete chaos plays for a while, then converges on its own into the next stage.
  useEffect(() => {
    if (nodes[sel].mode !== 'chaos' || sel + 1 >= nodes.length) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const id = setTimeout(() => setSel(sel + 1), reduce ? 2500 : CHAOS);
    return () => clearTimeout(id);
  }, [sel, nodes]);
  const tourStarted = useRef(false);
  // A direct link (/work/#narsil) opens on that project, without the tour.
  useEffect(() => {
    const open = () => {
      const k = nodes.findIndex((n) => !!location.hash && [n.id, n.was].includes(location.hash.slice(1)));
      if (k >= 0) { setTouring(false); setSel(k); }
    };
    open();
    window.addEventListener('hashchange', open);
    return () => window.removeEventListener('hashchange', open);
  }, [nodes]);
  const toggleTour = () => {
    if (touring) { setTouring(false); return; }
    tourStarted.current = true;
    if (sel >= lastMap) setSel(0);
    setTouring(true);
  };

  pickRef.current = pick;
  navRef.current = { forward, back };
  const nd = nodes[sel];
  const coda = nd.mode === 'noether';
  const webR = nd.mode ? 4 : Math.min(4, nd.r + 0.0008);
  useEffect(() => {
    if (!coda) { setNoteIn(false); return; }
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    // After the rings settle and their labels have appeared (the last at about 4.1 s).
    const id = setTimeout(() => setNoteIn(true), reduce ? 0 : 5600);
    return () => clearTimeout(id);
  }, [coda]);
  useEffect(() => {
    if (!coda) { setWide(false); return; }
    const id = setTimeout(() => setWide(true), 600);
    return () => clearTimeout(id);
  }, [coda]);
  return (
    <div className={`work${coda ? ' calm' : ''}${wide ? ' wide' : ''}${nd.mode === 'chaos' ? ' chaos' : ''}${noteIn ? ' notein' : ''}${sel > 0 ? ' begun' : ''}`}>
      <div className="map" ref={wrapRef}>
        <canvas ref={canvasRef} aria-label="Bifurcation diagram of the logistic map, with a marker for each project" role="img" />
        {nodes.map((n, j) => !n.mode && (
          <button key={n.title} type="button" className="name" data-at={n.id} ref={(el) => { nameRefs.current[j] = el; }} onClick={() => pick(j)}>
            {n.title}
          </button>
        ))}
        <div className="tag" data-at={nd.id} ref={tagRef} aria-hidden="true">
          <span>{nd.label}</span>
        </div>
        {coda && (
          // Noether's region: the centre ring and the rings around it are labelled like a figure.
          <div className="ringlabels" aria-hidden="true">
            {nd.core && <span className="core" ref={coreRef}>{nd.core}</span>}
            {(nd.rings ?? []).map((t, i) => (
              <span key={t} className="ringlabel" ref={(el) => { ringLabelRefs.current[i] = el; }} style={{ animationDelay: `${2.6 + i * 0.5}s` }}>
                {t}
              </span>
            ))}
          </div>
        )}
        {coda ? (
          <div className="axis coda-axis" key="noether">
            <span />
            <em>
              L<sub>total</sub> = 0
            </em>
            <span />
          </div>
        ) : (
          <div className="axis" key="map">
            <span>r = {R0}</span>
            <em>x(n+1) = r x(n) (1 − x(n))</em>
            <span>r = {R1.toFixed(1)}</span>
          </div>
        )}
      </div>

      <svg className="tie" aria-hidden="true">
        <line ref={lineRef} />
      </svg>
      <p className="intro">Each branch of the logistic map is a strand of my work. Follow the route from order to chaos.</p>
      {/* The dynamics at the selected landmark, as a cobweb plot. Nudged just past each landmark's r, so the
          orbit shows the behaviour that begins there (the period-3 window, for example, opens at exactly 1 + √8). */}
      <Cobweb
        r={webR}
        branch={nd.mode ? undefined : nd.branch}
        label={`the orbit at r ${Number.isInteger(nd.r) ? '= ' + nd.r : '≈ ' + nd.r.toFixed(3)}`}
      />
      <section className="card" ref={cardRef} aria-live="polite">
        <article key={nd.title}>
          <p className="where">{nd.where}</p>
          <h2>{nd.title}</h2>
          {nd.body && (
            <p className="body">
              {nd.rings
                ? nd.body.split(new RegExp(`\\b(${nd.rings.join('|')})\\b`)).map((t, i) => {
                    const k = nd.rings!.indexOf(t);
                    return k < 0 ? t : <span key={i} className="verb" style={{ animationDelay: `${LIT0 + k * LITSTEP}ms` }}>{t}</span>;
                  })
                : nd.body}
              {/* A paper link closes the text, so it adds no height to the note */}
              {nd.links.filter((l) => l.href.startsWith('https:')).map((l) => (
                <span key={l.href}> <a className="paper" href={l.href} target="_blank" rel="noopener">{l.label}</a></span>
              ))}
            </p>
          )}
          {nd.facts && nd.facts.length > 0 && (
            <dl>
              {nd.facts.map((f) => (
                <div key={f.k}>
                  <dt>{f.k}</dt>
                  <dd>{f.v}</dd>
                </div>
              ))}
            </dl>
          )}
          {nd.links.some((l) => !l.href.startsWith('https:')) && (
            <nav className="links" aria-label={`${nd.title} links`}>
              {nd.links.filter((l) => !l.href.startsWith('https:')).map((l) =>
                l.href.startsWith('mailto:') ? (
                  // Copies the address, as on the front page.
                  <button key={l.label} type="button" onClick={() => copyEmail(l.href)}>
                    {copied ? 'Address copied' : l.label}
                  </button>
                ) : (
                  <a key={l.label} href={l.href} {...(l.href.endsWith('.pdf') ? { target: '_blank', rel: 'noopener' } : {})}>
                    {l.label}
                  </a>
                ),
              )}
            </nav>
          )}
        </article>
        <div className="stepper">
          <button onClick={back} disabled={sel === 0}>
            Previous
          </button>
          {!inFuture && (
            <button onClick={forward} className={sel === lastMap && nMap < nodes.length ? 'future' : undefined}>
              {sel === lastMap && nMap < nodes.length ? 'Future' : 'Next'}
            </button>
          )}
          {/* Shown only while the tour runs; once it stops, reloading the page starts it again. */}
          {touring && (
            <button className="tour" onClick={toggleTour}>
              Pause tour
            </button>
          )}
        </div>
        {touring && <i className="dwell" key={sel} style={{ animationDuration: `${sel === 0 && !tourStarted.current ? REVEAL + DWELL : DWELL}ms` }} />}
      </section>
    </div>
  );
}
