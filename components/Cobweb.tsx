'use client';

import { useEffect, useRef } from 'react';

// A cobweb plot of the logistic map at one value of r, drawn in cells. The orbit bounces between the
// parabola x(n+1) = r x(n) (1 - x(n)) and the diagonal, one iterate at a time: it spirals into a point,
// settles on a cycle, or fills the web with chaos. Old strokes fade, so the picture keeps moving.
// With a branch, only the iterates landing on that side of the unstable fixed point 1 - 1/r are dark.

const N = 72; // cells per side
const SPEED = 210; // cells drawn per second along the orbit
const FADE_S = 7; // seconds for an old stroke to fade
const RESTART_S = 13; // periodic orbits start again from a new point, so the approach replays

type Props = { r: number; branch?: 'upper' | 'lower'; label: string };

export default function Cobweb({ r, branch, label }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const target = useRef({ r, branch });
  target.current = { r, branch };

  useEffect(() => {
    const canvas = ref.current!;
    const ctx = canvas.getContext('2d')!;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let dpr = 1, px = 3;
    let ink = '#111', soup = '#ccc';
    const readColors = () => {
      const cs = getComputedStyle(canvas);
      ink = cs.getPropertyValue('--ink').trim() || ink;
      soup = cs.getPropertyValue('--soup').trim() || soup;
    };
    const size = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = canvas.clientWidth;
      px = w / N;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(w * dpr);
    };

    const dark = new Float32Array(N * N), light = new Float32Array(N * N);
    const cx = (x: number) => Math.min(N - 1, Math.max(0, Math.round(x * (N - 1))));
    const cy = (y: number) => Math.min(N - 1, Math.max(0, Math.round((1 - y) * (N - 1))));

    // Orbit state: the current segment runs from (ax, ay) to (bx, by) in map coordinates.
    let rr = target.current.r, shownR = rr, br = target.current.branch;
    let x = 0, ax = 0, ay = 0, bx = 0, by = 0, along = 0, len = 1, emph = true, phase = 0;
    let begun = 0, clearing = 0;
    const startOrbit = (now: number) => {
      x = 0.12 + Math.random() * 0.2;
      ax = x; ay = x; bx = x; by = rr * x * (1 - x); // start on the diagonal
      phase = 0; along = 0; begun = now;
      setSeg();
    };
    const side = (v: number) => (br ? (v > 1 - 1 / rr) === (br === 'upper') : true);
    const setSeg = () => {
      len = Math.max(1, Math.hypot((bx - ax) * N, (by - ay) * N));
      // A vertical stroke lands on f(x); the horizontal one that follows carries it to the diagonal.
      emph = side(phase === 0 ? by : by);
    };
    const nextSeg = () => {
      if (phase === 0) {
        // from (x, f(x)) across to the diagonal (f(x), f(x))
        const fx = by;
        ax = x; ay = fx; bx = fx; by = fx; phase = 1;
        x = fx;
      } else {
        // from (x, x) up or down to the parabola (x, f(x))
        ax = x; ay = x; bx = x; by = rr * x * (1 - x); phase = 0;
      }
      along = 0;
      setSeg();
    };
    const stamp = (u0: number, u1: number) => {
      const buf = emph ? dark : light;
      const steps = Math.ceil((u1 - u0) * len * 1.5) + 1;
      for (let i = 0; i <= steps; i++) {
        const u = u0 + ((u1 - u0) * i) / steps;
        buf[cy(ay + (by - ay) * u) * N + cx(ax + (bx - ax) * u)] = 1;
      }
    };

    let raf = 0, last = performance.now();
    size(); readColors();
    startOrbit(last);
    if (still) {
      // Reduced motion: draw the settled picture once.
      for (let i = 0; i < 400; i++) { stamp(0, 1); nextSeg(); if (i < 120) { dark.fill(0); light.fill(0); } }
    }
    const holdUntil = last + 1800;
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const t = target.current;
      // Hold until the figure has faded in (the page reveals it about 1.8 s after load), so the visitor sees
      // the orbit from its first stroke. A direct link that picks another project meanwhile just swaps r.
      if (!still && now < holdUntil) {
        rr = t.r; br = t.branch; shownR = rr; clearing = 0;
        dark.fill(0); light.fill(0);
        startOrbit(now);
      } else if (t.r !== rr || t.branch !== br) {
        // A new landmark: the old web fades out quickly, then the new orbit starts.
        clearing += dt;
        const k = Math.exp(-dt / 0.08);
        for (let i = 0; i < N * N; i++) { dark[i] *= k; light[i] *= k; }
        if (clearing > 0.35) { rr = t.r; br = t.branch; clearing = 0; dark.fill(0); light.fill(0); startOrbit(now); }
      } else if (!still) {
        const k = Math.exp(-dt / FADE_S);
        for (let i = 0; i < N * N; i++) { dark[i] *= k; light[i] *= k; }
        let budget = (SPEED * dt) / 1; // cells to draw this frame
        while (budget > 0) {
          const rest = (1 - along) * len;
          const use = Math.min(rest, budget);
          const u1 = along + use / len;
          stamp(along, u1);
          along = u1; budget -= use;
          if (along >= 1 - 1e-6) nextSeg();
        }
        if (rr < 3.57 && now - begun > RESTART_S * 1000) startOrbit(now);
      }
      shownR += (rr - shownR) * Math.min(1, dt * 4);

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const sz = Math.max(px - 0.5, 1);
      // The parabola and the diagonal, faint.
      ctx.fillStyle = soup;
      ctx.globalAlpha = 0.9;
      for (let c = 0; c < N; c++) {
        const xx = c / (N - 1);
        ctx.fillRect(c * px, cy(shownR * xx * (1 - xx)) * px, sz, sz);
        ctx.fillRect(c * px, cy(xx) * px, sz, sz);
      }
      // Dark strokes in full ink; the other side of a branch in ink at low strength.
      ctx.fillStyle = ink;
      for (let i = 0; i < N * N; i++) {
        const a = Math.max(Math.min(1, dark[i] * 1.1), light[i] * 0.3);
        if (a < 0.03) continue;
        ctx.globalAlpha = a;
        ctx.fillRect((i % N) * px, Math.floor(i / N) * px, sz, sz);
      }
      ctx.globalAlpha = 1;
    };
    raf = requestAnimationFrame(loop);
    const ro = new ResizeObserver(() => size());
    ro.observe(canvas);
    const scheme = window.matchMedia('(prefers-color-scheme: dark)');
    scheme.addEventListener('change', readColors);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      scheme.removeEventListener('change', readColors);
    };
  }, []);

  return (
    <figure className="web">
      <canvas ref={ref} role="img" aria-label={`Cobweb plot of the logistic map at r = ${r.toFixed(3)}`} />
      <figcaption>{label}</figcaption>
    </figure>
  );
}
