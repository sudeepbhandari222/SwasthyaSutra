import { flushSync } from 'react-dom';

// Deterministic 1D/2D value noise for organic ink lobes & tendrils
function hash(n) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

function noise1D(x) {
  const i = Math.floor(x);
  const f = x - i;
  const u = f * f * (3 - 2 * f);
  return hash(i) * (1 - u) + hash(i + 1) * u;
}

function inkNoise(angle, progress, seed) {
  // Periodic around 2*PI using cos/sin sampling so 0 and 2*PI meet seamlessly
  const cx = Math.cos(angle);
  const sy = Math.sin(angle);
  const t = progress * 1.4;
  const lobe =
    Math.sin(angle * 3 + seed) * 0.16 +
    Math.cos(angle * 5 - seed * 1.7) * 0.11 +
    Math.sin(angle * 9 + t * 2.0 + seed * 2.3) * 0.07;
  const tendril =
    (noise1D(cx * 3.5 + sy * 2.1 + t + seed) - 0.5) * 0.28 +
    (noise1D(cx * 8.0 - sy * 6.0 - t * 1.5 + seed * 3.1) - 0.5) * 0.16;
  // Ramp irregularity as ink spreads, then smoothly close gaps near the end
  const spread = Math.sin(Math.min(1, progress) * Math.PI);
  return 1 + (lobe + tendril) * (0.45 + 0.55 * spread);
}

function buildInkPolygon(cx, cy, radius, progress, seed, points = 96) {
  const coords = [];
  for (let i = 0; i < points; i++) {
    const a = (i / points) * Math.PI * 2;
    const r = Math.max(0, radius * inkNoise(a, progress, seed));
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    coords.push(`${x.toFixed(1)}px ${y.toFixed(1)}px`);
  }
  return `polygon(${coords.join(', ')})`;
}

function runInkOverlay(cx, cy, endRadius, duration, seed, toDark) {
  const canvas = document.createElement('canvas');
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = window.innerWidth;
  const h = window.innerHeight;
  canvas.width = Math.floor(w * dpr);
  canvas.height = Math.floor(h * dpr);
  canvas.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:99999;';
  document.body.appendChild(canvas);

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    canvas.remove();
    return;
  }
  ctx.scale(dpr, dpr);

  const t0 = performance.now();
  const rimRgb = toDark ? '15, 23, 42' : '248, 250, 252';
  const accentRgb = toDark ? '37, 99, 235' : '20, 184, 166';

  const draw = (now) => {
    const raw = Math.min(1, (now - t0) / duration);
    // Cubic ease-out matching the View Transition animation
    const k = 1 - Math.pow(1 - raw, 3);
    const baseR = endRadius * 1.35 * k;

    ctx.clearRect(0, 0, w, h);

    // Draw organic ink rim + scattered droplets along the frontier
    const pts = 96;
    ctx.beginPath();
    for (let i = 0; i <= pts; i++) {
      const a = (i / pts) * Math.PI * 2;
      const r = baseR * inkNoise(a, raw, seed);
      const x = cx + Math.cos(a) * r;
      const y = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();

    const alpha = (1 - raw) * 0.42;
    ctx.lineWidth = 14 * (1 - raw * 0.5);
    ctx.strokeStyle = `rgba(${rimRgb}, ${alpha})`;
    ctx.stroke();

    ctx.lineWidth = 4;
    ctx.strokeStyle = `rgba(${accentRgb}, ${alpha * 0.65})`;
    ctx.stroke();

    // Subtle ink droplets ahead of the frontier
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2 + seed;
      const r = baseR * inkNoise(a, raw, seed) + 8 + hash(i + seed) * 26;
      const dx = cx + Math.cos(a) * r;
      const dy = cy + Math.sin(a) * r;
      const dotR = 1.5 + hash(i * 3 + seed) * 3.5;
      ctx.fillStyle = `rgba(${rimRgb}, ${alpha * 0.8})`;
      ctx.beginPath();
      ctx.arc(dx, dy, dotR, 0, Math.PI * 2);
      ctx.fill();
    }

    if (raw < 1) {
      requestAnimationFrame(draw);
    } else {
      canvas.remove();
    }
  };

  requestAnimationFrame(draw);
}

export function triggerInkThemeTransition(event, nextDarkMode, setDarkMode) {
  if (!document.startViewTransition || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    setDarkMode(nextDarkMode);
    return;
  }

  const rect = event.currentTarget.getBoundingClientRect();
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  const endRadius = Math.hypot(Math.max(cx, window.innerWidth - cx), Math.max(cy, window.innerHeight - cy));
  const seed = Math.random() * 100;
  const duration = 850;

  // Precompute 14 organic ink-bleed polygon keyframes (same vertex count for smooth interpolation)
  const keyframes = [];
  const steps = 14;
  for (let s = 0; s <= steps; s++) {
    const raw = s / steps;
    const k = 1 - Math.pow(1 - raw, 3);
    const r = s === steps ? endRadius * 1.6 : endRadius * 1.35 * k;
    keyframes.push({
      clipPath: buildInkPolygon(cx, cy, r, raw, seed),
    });
  }

  const transition = document.startViewTransition(() => {
    flushSync(() => setDarkMode(nextDarkMode));
  });

  transition.ready.then(() => {
    document.documentElement.animate(keyframes, {
      duration,
      easing: 'linear',
      pseudoElement: '::view-transition-new(root)',
    });
    runInkOverlay(cx, cy, endRadius, duration, seed, nextDarkMode);
  });
}
