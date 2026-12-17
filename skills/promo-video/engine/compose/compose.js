// The compositor: the storyboard's timeline drawn on a stage, one frame at a time (render.mjs calls setup() once, then
// seek(frame) for every frame and screenshots the stage). Everything is a function of the frame number, so any frame
// can be drawn alone and a video can be split among parallel browsers.
//
// Clips (timeline[].kind):
//   scene   a schema scene of the project (scenes.js): {scene, dur}
//   blank   the background only, for big texts and titles (overlays)
//   app     a shot in a browser window: {shot, url, time, camera, spots, enter3d, scale, offset, cursor, ff}
//   full    a shot filling the frame (the default for a clip with a shot and no kind): {shot, time, from, camera,
//           fx: {kenburns: [from, to]}, reveal: {shot, at, dur}, fit: "cover"|"contain", cursor, ff}
//   stack   rows of people, each with a crop of their own shot of the same page: {crop, sides[], width, gap, left, offsetY, time}
//   split   two shots side by side in windows: {sides[2], time}
//   outro   the closing card over the last clip, blurred: {text, sub, tag, credits, logo}
// Each clip: dur, transition {kind, dur} (overlapping the previous clip), say[] (voice.mjs), overlays[].
import { EASE, sample } from './keys.js';

let W = 1920, H = 1080;
const $ = (tag, cls, parent, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; if (parent) parent.appendChild(e); return e; };
const clamp01 = (x) => Math.max(0, Math.min(1, x));
const lerp = (a, b, p) => a + (b - a) * p;
const ease = EASE.inOut;
const letters = (s) => [...String(s)].map((c) => `<span>${c === ' ' ? '&nbsp;' : c}</span>`).join('');
const center = (b) => [b[0] + b[2] / 2, b[1] + b[3] / 2];

let B, SHOTS, FPS, OPT, LOGO = '';
let items = [], overlays = [], total = 0;
let SCENES = {}, XOVERLAY = {};

// ---- helpers for schema scenes (passed to scenes.js as the kit) ---------------------------------------------------
const node = (parent, x, y, w, html, cls = '') => { const n = $('div', `node ${cls}`, parent, html); Object.assign(n.style, { left: `${x}px`, top: `${y}px`, width: `${w}px` }); return n; };
function svgEl(parent) { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('class', 'wires'); s.setAttribute('viewBox', `0 0 ${W} ${H}`); parent.appendChild(s); return s; }
function wire(svg, d, { color = 'rgba(255,255,255,.35)', width = 3, dash = null } = {}) {
  const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  p.setAttribute('d', d); p.setAttribute('fill', 'none'); p.setAttribute('stroke', color); p.setAttribute('stroke-width', width);
  p.setAttribute('stroke-linecap', 'round');
  if (dash) p.setAttribute('stroke-dasharray', dash);
  svg.appendChild(p);
  return p;
}
function drawIn(tl, p, at, dur = 0.8) {
  const len = p.getTotalLength();
  gsap.set(p, { strokeDasharray: len, strokeDashoffset: len });
  tl.to(p, { strokeDashoffset: 0, duration: dur, ease: 'power2.inOut' }, at);
}
// Dots that travel along a path forever; returns update(lt), to call from the scene's update.
function flow(svg, p, { n = 3, speed = 0.5, color = 'var(--accent)', r = 6, from = 0 } = {}) {
  const len = p.getTotalLength();
  const dots = Array.from({ length: n }, () => {
    const c = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    c.setAttribute('r', r); c.setAttribute('fill', color); c.style.filter = `drop-shadow(0 0 8px ${color})`;
    svg.appendChild(c); return c;
  });
  return (lt) => dots.forEach((c, i) => {
    if (lt <= from) { c.style.opacity = 0; return; }
    const q = ((lt - from) * speed + i / n) % 1;
    const pt = p.getPointAtLength(q * len);
    c.setAttribute('cx', pt.x); c.setAttribute('cy', pt.y);
    c.style.opacity = Math.min(1, Math.sin(q * Math.PI) * 2.5);
  });
}
const kit = (extra = {}) => ({ $, gsap, EASE, ease, clamp01, lerp, letters, sample, W, H, node, wire, drawIn, flow, svgEl,
  logo: LOGO, brand: B.brand, board: B, shots: SHOTS, fps: FPS, frameSrc, lines: OPT.lines || [], ...extra });

// ---- overlays: DOM + a paused GSAP timeline sought each frame -----------------------------------------------------
const OVERLAY = {
  title(o) {
    const el = $('div', 'ov title', null, `<div class="word">${o.logo && LOGO ? LOGO : ''}<div>${letters(o.text)}</div></div><div class="bar"></div><div class="sub">${o.sub || ''}</div>`);
    const tl = gsap.timeline({ paused: true });
    const logo = el.querySelector('.logo');
    if (logo) tl.from(logo, { scale: 0, rotate: -120, opacity: 0, transformOrigin: '50% 50%', duration: 1.2, ease: 'expo.out' }, 0);
    tl.from(el.querySelectorAll('.word > div span'), { y: 120, opacity: 0, filter: 'blur(18px)', duration: 0.9, stagger: 0.05, ease: 'expo.out' }, 0.2)
      .from(el.querySelector('.bar'), { scaleX: 0, duration: 0.8, ease: 'expo.out' }, 0.6)
      .from(el.querySelector('.sub'), { y: 30, opacity: 0, filter: 'blur(10px)', duration: 0.8, ease: 'power3.out' }, 0.8)
      .to(el, { opacity: 0, scale: 1.06, filter: 'blur(14px)', duration: 0.6, ease: 'power2.in' }, o.dur - 0.6);
    return { el, tl };
  },
  lower(o) {
    const el = $('div', 'ov lower', null, `<div class="kicker">${o.kicker || ''}</div><div class="text">${o.text}</div>${o.sub ? `<div class="sub">${o.sub}</div>` : ''}`);
    if (o.right) el.classList.add('right');
    const tl = gsap.timeline({ paused: true })
      .from(el, { x: o.right ? 80 : -80, opacity: 0, clipPath: 'inset(0 100% 0 0 round 22px)', duration: 0.8, ease: 'expo.out' })
      .from(el.querySelectorAll('.kicker, .text, .sub'), { y: 24, opacity: 0, duration: 0.6, stagger: 0.1, ease: 'power3.out' }, 0.2)
      .to(el, { x: o.right ? 60 : -60, opacity: 0, duration: 0.5, ease: 'power2.in' }, o.dur - 0.5);
    return { el, tl };
  },
  chips(o) {
    const el = $('div', 'ov chips', null, o.items.map((c) => `<div class="chip"><i style="background:${c.color || 'var(--accent)'};color:${c.color || 'var(--accent)'}"></i>${c.text}</div>`).join(''));
    if (o.top !== undefined) el.style.top = `${o.top}px`;
    const tl = gsap.timeline({ paused: true })
      .from(el.children, { y: -40, opacity: 0, scale: 0.8, filter: 'blur(8px)', duration: 0.6, stagger: 0.15, ease: 'back.out(1.7)' })
      .to(el.children, { y: -30, opacity: 0, duration: 0.4, stagger: 0.06, ease: 'power2.in' }, o.dur - 0.5);
    return { el, tl };
  },
  big(o) {
    const el = $('div', 'ov big', null, `<div class="a">${letters(o.text)}</div>${o.accent ? `<div class="acc">${o.accent}</div>` : ''}`);
    const tl = gsap.timeline({ paused: true })
      .from(el.querySelectorAll('.a span'), { opacity: 0, y: 60, rotateX: -80, duration: 0.6, stagger: 0.03, ease: 'power4.out' })
      .to(el, { opacity: 0, y: -40, filter: 'blur(12px)', duration: 0.5, ease: 'power2.in' }, o.dur - 0.5);
    if (o.accent) tl.from(el.querySelector('.acc'), { opacity: 0, scale: 1.8, filter: 'blur(20px)', duration: 0.8, ease: 'expo.out' }, 0.5);
    return { el, tl };
  },
  caption(o) {
    const el = $('div', 'ov side-caption', null, `<div class="k">${o.kicker || ''}</div><div class="t">${o.text}</div>${o.sub ? `<div class="s">${o.sub}</div>` : ''}`);
    if (o.right) el.classList.add('right');
    const tl = gsap.timeline({ paused: true })
      .from(el.children, { x: o.right ? 60 : -60, opacity: 0, filter: 'blur(10px)', duration: 0.8, stagger: 0.12, ease: 'expo.out' })
      .to(el, { opacity: 0, x: o.right ? 40 : -40, duration: 0.5, ease: 'power2.in' }, o.dur - 0.5);
    return { el, tl };
  },
  counters(o) {
    const el = $('div', 'ov counters', null, o.items.map((c) => `<div class="counter"><div class="n" data-v="${c.value}">0</div><div class="l">${c.label}</div></div>`).join(''));
    const tl = gsap.timeline({ paused: true })
      .from(el.children, { y: 60, opacity: 0, filter: 'blur(10px)', duration: 0.7, stagger: 0.12, ease: 'expo.out' })
      .to(el.children, { y: 40, opacity: 0, duration: 0.4, stagger: 0.05, ease: 'power2.in' }, o.dur - 0.5);
    const update = (lt) => el.querySelectorAll('.n').forEach((n, i) => {
      const v = Number(n.dataset.v);
      const p = EASE.out(clamp01((lt - 0.2 - i * 0.12) / 1.4));
      n.textContent = Number.isFinite(v) ? Math.round(v * p).toLocaleString(B.capture?.locale || 'it-IT') : n.dataset.v;
    });
    return { el, tl, update };
  },
  // A small label in a corner: "IN ARRIVO", "BETA", a date.
  badge(o) {
    const el = $('div', `ov badge ${o.corner || 'top-right'}`, null, o.text);
    const tl = gsap.timeline({ paused: true })
      .from(el, { scale: 0.6, opacity: 0, duration: 0.5, ease: 'back.out(2)' })
      .to(el, { opacity: 0, duration: 0.4 }, o.dur - 0.4);
    return { el, tl };
  },
};

// ---- shots ----------------------------------------------------------------------------------------------------------
function frameSrc(shotId, st) {
  const s = SHOTS[shotId];
  const i = Math.max(0, Math.min(s.frames - 1, Math.round(st * s.fps)));
  return `${OPT.project}${OPT.shotsDir}/${shotId}/${String(i).padStart(5, '0')}.jpg`;
}
// Clip time -> shot time: piecewise linear through clip.time [[clipT, shotT], ...] (default: from `from`, 1:1).
function shotTime(c, lt) {
  const k = c.time || [[0, c.from || 0], [1, (c.from || 0) + 1]];
  let i = 1;
  while (i < k.length - 1 && lt > k[i][0]) i++;
  const [a, b] = [k[i - 1], k[i]];
  const slope = (b[1] - a[1]) / (b[0] - a[0]);
  return { st: a[1] + (lt - a[0]) * slope, slope };
}
// Shot times in clip.time may name a mark of the shot: "answer-0.6" is 0.6 s before the mark "answer".
function resolveTime(c, shot) {
  if (!c.time || !shot) return c.time;
  return c.time.map(([a, b]) => {
    if (typeof b !== 'string') return [a, b];
    const m = b.match(/^([\w-]+?)([+-][\d.]+)?$/);
    const mark = m && shot.marks.find((x) => x.name === m[1]);
    if (!mark) throw new Error(`no mark ${b} in shot ${shot.id}`);
    return [a, Math.min(shot.duration, Math.max(0, mark.t + Number(m[2] || 0)))];
  });
}
const domain = () => B.brand.domain || (() => { try { return new URL(B.site).host; } catch { return ''; } })();
const CURSOR = '<svg viewBox="0 0 24 24" width="30" height="30"><path d="M4 2 L4 20 L9 15.5 L12.5 22.5 L15.5 21 L12 14 L19 14 Z" fill="#fff" stroke="#1d1b18" stroke-width="1.6" stroke-linejoin="round"/></svg>';
// A view of a shot: an app window (chrome: the bar with the address) or a bare frame; cursor, click ripple, spotlight.
function makeView(parent, c, shotId, chrome) {
  const shot = SHOTS[shotId];
  const [sw, sh] = shot.size;
  const bar = chrome ? 36 : 0;
  const url = c.url && !c.url.startsWith('/') ? c.url : `${domain()}${c.url || ''}`;
  const win = $('div', chrome ? 'win' : 'view', parent, chrome ? `<div class="bar"><i style="background:#ff5f57"></i><i style="background:#febc2e"></i><i style="background:#28c840"></i><div class="url">${url}</div></div>` : '');
  Object.assign(win.style, { width: `${sw}px`, height: `${sh + bar}px` });
  const img = $('img', '', win);
  Object.assign(img.style, { width: `${sw}px`, height: `${sh}px` });
  let rev = null, ring = null;
  if (c.reveal) {
    rev = $('img', 'reveal', win);
    Object.assign(rev.style, { width: `${sw}px`, height: `${sh}px`, top: `${bar}px` });
    ring = $('div', 'ring', win);
  }
  const spot = $('div', 'spot', win);
  const ripple = $('div', 'ripple', win);
  const cursor = $('div', 'cursor', win, CURSOR);
  return { win, img, rev, ring, spot, ripple, cursor, bar, size: [sw, sh] };
}
// The drawn cursor: it travels to each target in the `travel` seconds after the action noted it.
function cursorAt(shot, st) {
  const vis = shot.marks.filter((m) => m.kind === 'cursor' && m.t <= st).pop();
  if (vis?.hidden) return null;
  const pts = shot.marks.filter((m) => m.box && (m.kind === 'click' || m.kind === 'hover'));
  if (!pts.length) return null;
  let pos = [center(pts[0].box)[0] + 220, center(pts[0].box)[1] + 160];
  for (const m of pts) {
    const target = center(m.box);
    const tr = m.travel ?? 0.55;
    if (st >= m.t + tr) { pos = target; continue; }
    if (st > m.t) { const p = EASE.inOut((st - m.t) / tr); pos = [lerp(pos[0], target[0], p), lerp(pos[1], target[1], p)]; }
    break;
  }
  return pos;
}
function pressAt(shot, st) {
  for (const m of shot.marks) if (m.kind === 'press' && m.box && st >= m.t && st < m.t + 0.6) return { at: center(m.box), p: (st - m.t) / 0.6 };
  return null;
}
// Camera keys {at, zoom, x, y | mark}: the shot's point (x, y) brought towards the stage centre as the zoom grows.
function cameraAt(c, shot, lt) {
  const [sw, sh] = shot.size;
  const keys = (c.camera || [{ at: 0, zoom: 1 }]).map((k) => {
    let x = k.x ?? sw / 2, y = k.y ?? sh / 2;
    if (k.mark) { const m = shot.marks.find((mm) => mm.name === k.mark && mm.box); if (m) [x, y] = center(m.box); }
    return { at: k.at, zoom: k.zoom ?? 1, x, y, ease: k.ease };
  });
  if (lt <= keys[0].at) return keys[0];
  for (let i = 1; i < keys.length; i++) {
    if (lt <= keys[i].at) {
      const a = keys[i - 1], b = keys[i];
      const p = EASE[b.ease || 'inOut']((lt - a.at) / (b.at - a.at));
      return { zoom: lerp(a.zoom, b.zoom, p), x: lerp(a.x, b.x, p), y: lerp(a.y, b.y, p) };
    }
  }
  return keys[keys.length - 1];
}
function spotAt(c, shot, lt) {
  for (const s of c.spots || []) {
    if (lt < s.at || lt > s.at + s.dur) continue;
    let b = s.box;
    if (s.mark) { const m = shot.marks.find((mm) => mm.name === s.mark && mm.box); if (m) b = m.box; }
    if (!b) continue;
    const pad = s.pad ?? 10;
    const p = Math.min(clamp01((lt - s.at) / 0.4), clamp01((s.at + s.dur - lt) / 0.4));
    return { box: [b[0] - pad, b[1] - pad, b[2] + 2 * pad, b[3] + 2 * pad], p };
  }
  return null;
}
function setSrc(img, src, loads) { if (!img.src.endsWith(src)) { img.src = src; loads.push(img.decode().catch(() => {})); } }

// One view at the clip's local time: the frame, cursor, ripple, spotlight and (with base) the camera's transform.
function drawView(v, c, shotId, lt, base, loads) {
  const shot = SHOTS[shotId];
  const { st, slope } = shotTime(c, lt);
  setSrc(v.img, frameSrc(shotId, st), loads);
  const showCursor = c.cursor !== false;
  const cur = showCursor ? cursorAt(shot, st) : null;
  v.cursor.style.display = cur ? 'block' : 'none';
  if (cur) { v.cursor.style.left = `${cur[0]}px`; v.cursor.style.top = `${cur[1] + v.bar}px`; }
  const pr = showCursor ? pressAt(shot, st) : null;
  if (pr) Object.assign(v.ripple.style, { left: `${pr.at[0]}px`, top: `${pr.at[1] + v.bar}px`, opacity: 1 - pr.p, transform: `scale(${1 + pr.p * 3})` });
  else v.ripple.style.opacity = 0;
  const sp = spotAt(c, shot, lt);
  if (sp) Object.assign(v.spot.style, { left: `${sp.box[0]}px`, top: `${sp.box[1] + v.bar}px`, width: `${sp.box[2]}px`, height: `${sp.box[3]}px`, opacity: sp.p });
  else v.spot.style.opacity = 0;
  if (v.rev) {
    // a second shot revealed in an expanding ring over the first (layers appearing on a photograph)
    const r = c.reveal;
    const p = clamp01((lt - r.at) / r.dur);
    setSrc(v.rev, frameSrc(r.shot, st), loads);
    const [sw, sh] = v.size;
    const rad = ease(p) * Math.hypot(sw, sh) * 0.56;
    v.rev.style.clipPath = `circle(${rad}px at 50% 52%)`;
    v.ring.style.display = p > 0 && p < 1 ? 'block' : 'none';
    Object.assign(v.ring.style, { left: `${sw / 2 - rad}px`, top: `${sh * 0.52 - rad + v.bar}px`, width: `${rad * 2}px`, height: `${rad * 2}px`, opacity: 1 - p * 0.6 });
  }
  if (base) {
    const cam = cameraAt(c, shot, lt);
    let zoom = cam.zoom;
    if (c.fx?.kenburns) { const [a, b] = c.fx.kenburns; zoom *= a + (b - a) * EASE.out(clamp01(lt / c.dur)); }
    const s = base.scale * zoom;
    const k = clamp01((zoom - 1) / 0.5);
    const restX = base.x + cam.x * base.scale, restY = base.y + (cam.y + v.bar) * base.scale;
    const sx = lerp(restX, W / 2, k), sy = lerp(restY, H / 2, k);
    let tx = sx - cam.x * s, ty = sy - (cam.y + v.bar) * s;
    if (base.cover) {
      // a full-frame shot never shows its edges
      const [sw, sh] = v.size;
      tx = Math.min(0, Math.max(W - sw * s, tx));
      ty = Math.min(0, Math.max(H - sh * s, ty));
    }
    const intro = c.enter3d ? clamp01(lt / 1.2) : 1;
    const rot = c.enter3d ? `perspective(2200px) rotateX(${(1 - ease(intro)) * 18}deg) rotateY(${(1 - ease(intro)) * -16}deg)` : '';
    v.win.style.transform = `translate(${tx}px, ${ty + (1 - ease(intro)) * 120}px) ${rot} scale(${s})`;
  }
  return slope;
}

// ---- background -------------------------------------------------------------------------------------------------------
let blobs = [];
function makeBackground() {
  const bg = document.getElementById('bg');
  const mode = B.look?.background ?? 'blobs';
  if (mode === 'none') { bg.style.display = 'none'; return; }
  if (mode !== 'blobs') { bg.querySelector('.grid').remove(); bg.style.background = mode; return; }
  const cs = [B.brand.accent2 || 'var(--accent2)', B.brand.accent3 || 'var(--accent3)', B.brand.accent || 'var(--accent)'];
  blobs = [[0.1, 0.14], [0.68, 0.56], [0.47, -0.28]].map(([x, y], i) => {
    const b = $('div', 'blob', bg); b.style.background = cs[i]; b.dataset.x = x * W; b.dataset.y = y * H; return b;
  });
}
function background(t) {
  blobs.forEach((b, i) => {
    const x = Number(b.dataset.x) + Math.sin(t * 0.21 + i * 2) * 160;
    const y = Number(b.dataset.y) + Math.cos(t * 0.17 + i) * 120;
    b.style.transform = `translate(${x}px, ${y}px)`;
  });
  const grid = document.querySelector('#bg .grid');
  if (grid) grid.style.transform = `translateY(${(t * 12) % 80}px)`;
}

// ---- brand -------------------------------------------------------------------------------------------------------------
async function applyBrand() {
  const br = B.brand;
  const root = document.documentElement.style;
  for (const [k, v] of Object.entries({ accent: br.accent, accent2: br.accent2, accent3: br.accent3, bg: br.bg, ink: br.ink, ok: br.ok, warn: br.warn })) if (v) root.setProperty(`--${k}`, v);
  if (br.font_display) root.setProperty('--font-display', `'${br.font_display}'`);
  if (br.font_text) root.setProperty('--font-text', `'${br.font_text}'`);
  // fonts of the project: [{family, src (path in promo/), weight: "100 900", style}]
  for (const f of br.fonts || []) {
    const ff = new FontFace(f.family, `url(${OPT.project}${f.src})`, { weight: f.weight || '100 900', style: f.style || 'normal' });
    document.fonts.add(await ff.load());
  }
  if (br.logo) {
    const svg = br.logo.trim().startsWith('<') ? br.logo : await (await fetch(`${OPT.project}${br.logo}`)).text();
    const tmp = $('div', '', null, svg);
    const el = tmp.querySelector('svg');
    if (el) { el.classList.add('logo'); el.removeAttribute('width'); el.removeAttribute('height'); LOGO = el.outerHTML; }
  }
}

// ---- setup -------------------------------------------------------------------------------------------------------------
window.setup = async function setup(board, shots, opt) {
  B = board; SHOTS = shots; OPT = opt; FPS = board.video.fps;
  W = board.video.stage_width || (board.video.height > board.video.width ? 1080 : 1920);
  H = Math.round((board.video.height * W) / board.video.width);
  const stage = document.getElementById('stage');
  Object.assign(stage.style, { width: `${W}px`, height: `${H}px` });
  stage.classList.toggle('portrait', H > W);
  await applyBrand();
  if (opt.scenes) {
    const mod = await import(`${opt.project}scenes.js`);
    SCENES = mod.scenes || {};
    XOVERLAY = mod.overlays || {};
    if (mod.css) $('style', '', document.head, mod.css);
  }
  const look = board.look || {};
  document.getElementById('vignette').style.display = look.vignette === false ? 'none' : 'block';
  document.getElementById('grain').style.opacity = look.grain ?? 0.05;
  makeBackground();
  const clips = document.getElementById('clips');
  const ovRoot = document.getElementById('overlays');
  let t = 0;
  board.timeline.forEach((c0, idx) => {
    const c = { ...c0, kind: c0.kind || (c0.shot ? 'full' : 'blank') };
    const tr = c.transition || null;
    const start = idx === 0 ? 0 : t - (tr ? tr.dur : 0);
    const item = { ...c, start, end: start + c.dur, idx };
    if (c.shot) item.time = resolveTime(c, SHOTS[c.shot]);
    item.el = $('div', 'clip', clips);
    if (c.kind === 'app') {
      item.view = makeView(item.el, c, c.shot, true);
      const [sw, sh] = item.view.size;
      const scale = c.scale ?? 0.85 * Math.min(W / sw, H / (sh + 36));
      item.base = { scale, x: (W - sw * scale) / 2 + (c.offset?.[0] || 0), y: (H - (sh + 36) * scale) / 2 + (c.offset?.[1] || 0) };
    } else if (c.kind === 'full') {
      item.view = makeView(item.el, c, c.shot, false);
      const [sw, sh] = item.view.size;
      const cover = c.fit !== 'contain';
      const scale = cover ? Math.max(W / sw, H / sh) : Math.min(W / sw, H / sh);
      item.base = { scale, x: (W - sw * scale) / 2, y: (H - sh * scale) / 2, cover };
    } else if (c.kind === 'split') {
      const sp = $('div', 'split', item.el);
      const colW = (W - 160) / 2;
      item.sides = c.sides.map((s, k) => {
        const side = $('div', 'side', sp, `<div class="who"><b style="background:${s.color || 'var(--accent)'}">${s.initials || ''}</b>${s.who || ''}<span>${s.role || ''}</span></div>`);
        Object.assign(side.style, { left: `${60 + k * (colW + 40)}px`, width: `${colW}px` });
        const v = makeView(side, s, s.shot, true);
        const sc = colW / v.size[0];
        v.win.style.transform = `scale(${sc})`;
        side.style.height = `${(v.size[1] + 36) * sc + 70}px`;
        return { ...s, side, view: v, time: resolveTime({ time: c.time }, SHOTS[s.shot]) };
      });
    } else if (c.kind === 'stack') {
      // rows: a person on the left, a crop of the same page as that person on the right
      const [, , cw, ch] = c.crop;
      const sc = (c.width ?? 1320) / cw;
      const gap = c.gap ?? 30;
      const h = c.sides.length * ch * sc + (c.sides.length - 1) * gap;
      const top0 = (H - h) / 2 + (c.offsetY || 0);
      item.rows = c.sides.map((s, k) => {
        const row = $('div', 'stackrow', item.el, `<div class="who"><b style="background:${s.color || 'var(--accent)'}">${s.initials || ''}</b>${s.who || ''}<span>${s.role || ''}</span>${s.note ? `<em>${s.note}</em>` : ''}</div>`);
        Object.assign(row.style, { top: `${top0 + k * (ch * sc + gap)}px`, height: `${ch * sc}px` });
        const crop = $('div', 'crop', row);
        Object.assign(crop.style, { width: `${cw * sc}px`, height: `${ch * sc}px`, left: `${c.left ?? W - 80 - cw * sc}px` });
        const img = $('img', '', crop);
        const [sw, sh] = SHOTS[s.shot].size;
        Object.assign(img.style, { width: `${sw}px`, height: `${sh}px`, transform: `scale(${sc}) translate(${-c.crop[0]}px, ${-c.crop[1]}px)` });
        row.querySelector('.who').style.top = `${(ch * sc - 150) / 2}px`;
        return { ...s, row, img };
      });
    } else if (c.kind === 'scene') {
      const make = SCENES[c.scene];
      if (!make) throw new Error(`scene "${c.scene}" is not in scenes.js`);
      const made = make(c, kit({ dur: c.dur, clip: item }));
      item.el.appendChild(made.el);
      item.scene = made;
    }
    if (c.transition?.kind === 'scan') item.grid = $('div', 'scan-grid', item.el);
    if ((c.kind === 'app' || c.kind === 'full') && c.ff !== false) item.ffEl = $('div', 'ff', item.el, '');
    items.push(item);
    for (const o of c.overlays || []) {
      const make = XOVERLAY[o.kind] || OVERLAY[o.kind];
      if (!make) throw new Error(`overlay "${o.kind}" unknown (clip ${idx})`);
      const made = make(o, item, kit({ dur: o.dur }));
      ovRoot.appendChild(made.el);
      overlays.push({ ...made, start: start + o.at, dur: o.dur });
    }
    if (c.kind === 'outro') {
      const logo = c.logo !== false && LOGO ? LOGO : '';
      const url = B.brand.url ? `<div class="url">${B.brand.url}</div>` : '';
      const el = $('div', 'ov outro', null, `<div class="word">${logo}<div>${letters(c.text || B.brand.name || '')}</div></div><div class="sub">${c.sub || ''}</div>${c.url === false ? '' : url}<div class="tag">${c.tag || ''}</div><div class="credits">${c.credits || ''}</div>`);
      const tl = gsap.timeline({ paused: true })
        .from(el, { opacity: 0, duration: 0.6 })
        .from(el.querySelectorAll('.word > div span'), { y: 100, opacity: 0, filter: 'blur(16px)', duration: 0.8, stagger: 0.05, ease: 'expo.out' }, 0.3)
        .from(el.querySelector('.sub'), { y: 30, opacity: 0, duration: 0.7, ease: 'power3.out' }, 0.9)
        .from(el.querySelectorAll('.url, .tag, .credits'), { opacity: 0, duration: 0.6, stagger: 0.15 }, 1.3);
      const lg = el.querySelector('.logo');
      if (lg) tl.from(lg, { scale: 0, rotate: -120, opacity: 0, transformOrigin: '50% 50%', duration: 1.2, ease: 'expo.out' }, 0.2);
      ovRoot.appendChild(el);
      overlays.push({ el, tl, start, dur: c.dur });
    }
    t = item.end;
  });
  total = t;
  return { duration: total, frames: Math.round(total * FPS) };
};

// Grain: a seeded noise field per frame (the same frame always gets the same grain).
function grain(frame) {
  const g = document.getElementById('grain');
  if (g.style.opacity === '0') return;
  const ctx = g.getContext('2d');
  const img = ctx.createImageData(g.width, g.height);
  let s = (frame * 2654435761) >>> 0;
  for (let i = 0; i < img.data.length; i += 4) {
    s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0;
    const v = s & 255;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
}

// ---- one frame --------------------------------------------------------------------------------------------------------
window.seek = async function seek(frame) {
  const t = frame / FPS;
  const loads = [];
  const flash = document.getElementById('flash');
  const scanline = document.getElementById('scanline');
  flash.style.opacity = 0;
  scanline.style.display = 'none';
  background(t);
  for (const it of items) {
    const next = items[it.idx + 1];
    let on = t >= it.start && t < it.end;
    // the last clip stays, blurred, under the outro
    if (!on && next && next.kind === 'outro' && t >= it.end && t < next.end) on = true;
    it.el.style.visibility = on ? 'visible' : 'hidden';
    if (!on) continue;
    const lt = Math.min(t - it.start, it.dur);
    let tf = '', filter = '', opacity = 1, clip = 'none';
    if (it.view) {
      const slope = drawView(it.view, it, it.shot, lt, it.base, loads);
      if (it.ffEl) {
        it.ffEl.textContent = `▶▶ ×${Math.round(slope)}`;
        it.ffEl.style.opacity = slope > 1.5 ? 1 : 0;
      }
    }
    if (it.sides && it.kind === 'split') it.sides.forEach((s, k) => {
      drawView(s.view, s, s.shot, lt, null, loads);
      const p = clamp01((lt - 0.3 - k * 0.35) / 0.8);
      s.side.style.opacity = EASE.out(p);
      s.side.style.transform = `translateY(${(1 - EASE.out(p)) * 80}px)`;
    });
    if (it.rows) it.rows.forEach((s, k) => {
      const { st } = shotTime(it, lt);
      setSrc(s.img, frameSrc(s.shot, st), loads);
      const p = clamp01((lt - 0.2 - k * (it.stagger ?? 0.45)) / 0.7);
      s.row.style.opacity = EASE.out(p);
      s.row.style.transform = `translateX(${(1 - EASE.out(p)) * 120}px)`;
    });
    if (it.scene) {
      it.scene.tl.seek(lt, false);
      if (it.scene.update) it.scene.update(lt);
      if (it.scene.ready) loads.push(it.scene.ready);   // images and data a scene loads (e.g. Promise.all of img.decode())
    }

    // the incoming side of this clip's transition
    const tr = it.transition;
    if (tr && lt < tr.dur) {
      const p = clamp01(lt / tr.dur);
      const e = ease(p);
      if (tr.kind === 'zoomblur') { tf += ` scale(${1.15 - 0.15 * e})`; filter += ` blur(${(1 - e) * 16}px)`; opacity = e; }
      if (tr.kind === 'fade') opacity = e;
      if (tr.kind === 'rise') { tf += ` translateY(${(1 - e) * 140}px)`; opacity = e; }
      if (tr.kind === 'blur') { filter += ` blur(${(1 - e) * 18}px)`; opacity = e; }
      if (tr.kind === 'slide') tf += ` translateX(${(1 - e) * W}px)`;
      if (tr.kind === 'wipe') clip = `inset(0 ${(1 - e) * 100}% 0 0)`;
      if (tr.kind === 'flash') { flash.style.opacity = Math.max(0, 1 - Math.abs(p - 0.5) * 2.4) * 0.85; opacity = p < 0.5 ? 0 : 1; }
      if (tr.kind === 'scan') {
        // a scan line sweeping up, the new clip below it, a grid glowing in its wake
        const y = (1 - e) * 100;
        clip = `inset(${y}% 0 0 0)`;
        scanline.style.display = 'block';
        scanline.style.top = `${(y / 100) * H - 2}px`;
        if (it.grid) {
          it.grid.style.opacity = 0.9 * Math.sin(Math.PI * p);
          it.grid.style.webkitMaskImage = it.grid.style.maskImage = `linear-gradient(to bottom, black ${y}%, transparent ${y + 22}%)`;
        }
        filter += ` saturate(${0.6 + 0.4 * p}) brightness(${1.25 - 0.25 * p})`;
      }
    } else if (it.grid) it.grid.style.opacity = 0;
    // the outgoing side: the next clip's transition overlaps our end (an opaque full-frame clip needs no fade under it)
    if (next && next.transition && t >= next.start && next.kind !== 'outro') {
      const p = clamp01((t - next.start) / next.transition.dur);
      const e = ease(p);
      const k = next.transition.kind;
      const fade = next.kind !== 'full';
      if (k === 'zoomblur') { tf += ` scale(${1 + 0.2 * e})`; filter += ` blur(${e * 16}px)`; if (fade) opacity *= 1 - e; }
      if (k === 'blur') { filter += ` blur(${e * 22}px) brightness(${1 - 0.35 * e})`; if (fade) opacity *= 1 - e; }
      if (k === 'scan') { tf += ` scale(${1 + 0.06 * e})`; filter += ` brightness(${1 - 0.35 * p})`; }
      if (k === 'slide') { tf += ` translateX(${-e * W * 0.3}px)`; opacity *= 1 - 0.6 * e; }
      if ((k === 'fade' || k === 'rise' || k === 'flash') && fade) opacity *= 1 - e;
    }
    if (next && next.kind === 'outro' && t >= next.start) {
      const p = clamp01((t - next.start) / (next.transition ? next.transition.dur : 0.8));
      filter = ` blur(${ease(p) * 22}px) brightness(${1 - 0.45 * ease(p)})`;
    }
    it.el.style.transform = tf;
    it.el.style.filter = filter || 'none';
    it.el.style.opacity = opacity;
    it.el.style.clipPath = clip;
  }
  for (const o of overlays) {
    const lt = t - o.start;
    const on = lt >= 0 && lt < o.dur;
    o.el.style.visibility = on ? 'visible' : 'hidden';
    if (!on) continue;
    o.tl.seek(lt, false);
    if (o.update) o.update(lt);
  }
  const leak = document.getElementById('leak');
  if (B.look?.leak) {
    leak.style.opacity = 0.55 * Math.max(0, 1 - t / 3.5) * (0.6 + 0.4 * Math.sin(t * 1.3));
    leak.style.transform = `translateX(${Math.sin(t * 0.6) * 8}%)`;
  } else leak.style.opacity = 0;
  grain(frame);
  await Promise.all(loads);
  await document.fonts.ready;
  return t;
};
window.ready = true;
