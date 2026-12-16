// Schema scenes and overlays of this project, loaded by the compositor of the promo-video skill.
//
//   export const scenes = { name(clip, kit) { ...; return { el, tl, update? }; } }
//   export const overlays = { name(o, item, kit) { ...; return { el, tl, update? }; } }
//   export const css = '...'   styles of these scenes (and overrides of the engine's)
//
// A scene builds its DOM once (el) and a paused GSAP timeline (tl); the compositor seeks tl to the clip's local time on
// every frame, and calls update(lt) for what a timeline cannot do (dots along a wire, counters). Nothing may depend on
// the clock or on the previous frame: any frame must be drawable alone.
// kit: { $, gsap, EASE, ease, clamp01, lerp, letters, sample, W, H, dur, node, wire, drawIn, flow, svgEl, logo, brand,
//        board, shots, frameSrc, lines }
//   $(tag, class, parent, html)          an element
//   node(parent, x, y, w, html, cls)     a glass box at (x, y) on the 1920x1080 stage (cls: "hot", "ghost")
//   svgEl(parent), wire(svg, d), drawIn(tl, path, at, dur), flow(svg, path, opts) -> update(lt)
// Numbers in schema scenes are illustrative: say so in the voice or keep them plausible, never present them as data.

export const scenes = {
  // The problem, before the product: three things that go wrong, one after the other.
  problema(c, { $, gsap, node }) {
    const el = $('div', 'scene');
    $('div', 'heading', el, 'Il <span class="acc">problema</span>, in breve');
    const items = ['Prima cosa che non va', 'Seconda cosa', 'Terza cosa'].map((t, i) => node(el, 260 + i * 480, 430, 420, t));
    const tl = gsap.timeline({ paused: true });
    tl.from(el.querySelector('.heading'), { y: -30, opacity: 0, duration: 0.8, ease: 'expo.out' }, 0);
    items.forEach((n, i) => tl.from(n, { y: 60, opacity: 0, scale: 0.9, duration: 0.6, ease: 'back.out(1.6)' }, 0.6 + i * 0.7));
    tl.to(el, { opacity: 0, scale: 0.96, duration: 0.5 }, c.dur - 0.5);
    return { el, tl };
  },
};

export const overlays = {};

export const css = `
`;
