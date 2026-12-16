// Scenes of the example: post-its flying around, then falling into a list.
export const scenes = {
  caos(c, { $, gsap }) {
    const el = $('div', 'scene');
    const notes = ['Riunione?', 'Budget!!', 'chiamare Marco', 'preventivo', 'scadenza IVA', 'slide'].map((t, i) => {
      const n = $('div', 'postit', el, t);
      Object.assign(n.style, { left: `${240 + (i % 3) * 520}px`, top: `${250 + Math.floor(i / 3) * 330}px`, transform: `rotate(${[-8, 5, -3, 7, -6, 4][i]}deg)` });
      return n;
    });
    const tl = gsap.timeline({ paused: true });
    notes.forEach((n, i) => tl.from(n, { y: -400, opacity: 0, duration: 0.7, ease: 'back.out(1.4)' }, 0.1 + i * 0.25));
    tl.to(notes, { x: (i) => [-30, 40, -20, 25, -35, 30][i], y: (i) => [20, -15, 30, -25, 10, -20][i], duration: 0.12, repeat: 7, yoyo: true }, 2.4);
    tl.to(el, { opacity: 0, scale: 0.95, filter: 'blur(8px)', duration: 0.5 }, c.dur - 0.5);
    return { el, tl };
  },
};

export const css = `
.postit { position: absolute; width: 360px; padding: 40px 30px; background: #fde68a; color: #3b2f0b; font: 700 40px var(--font-display);
  box-shadow: 0 20px 40px rgba(0,0,0,.35); border-radius: 6px; text-align: center; }
`;
