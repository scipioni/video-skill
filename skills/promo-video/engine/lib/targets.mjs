// Targets of actions, as the storyboard writes them, turned into Playwright locators.
//
//   "css selector"                      the first match
//   {css, nth}                          a CSS selector, the nth match
//   {text, exact?, re?, nth?}           visible text (exact by default; re: a regular expression)
//   {role, name?, exact?, re?}          an ARIA role and accessible name
//   {label} | {placeholder} | {testid}  a form field by label or placeholder, an element by data-testid
// Every form may add `within`: a CSS selector of the container to search in.

export function locate(page, t) {
  if (typeof t === 'string') return page.locator(t).first();
  const root = t.within ? page.locator(t.within).first() : page;
  let l;
  if (t.css) l = root.locator(t.css);
  else if (t.testid) l = root.getByTestId(t.testid);
  else if (t.role) l = root.getByRole(t.role, t.name !== undefined ? { name: t.re ? new RegExp(t.name) : t.name, exact: t.exact ?? false } : {});
  else if (t.label) l = root.getByLabel(t.label, { exact: t.exact ?? false });
  else if (t.placeholder) l = root.getByPlaceholder(t.placeholder, { exact: t.exact ?? false });
  else if (t.text) l = root.getByText(t.re ? new RegExp(t.text) : t.text, { exact: t.re ? undefined : (t.exact ?? true) });
  else throw new Error(`unknown target ${JSON.stringify(t)}`);
  return t.nth != null ? l.nth(t.nth) : l.first();
}

// A locator's box in CSS pixels of the page, [x, y, w, h], or null when it is not on screen.
export async function box(loc) {
  const b = await loc.boundingBox().catch(() => null);
  return b ? [b.x, b.y, b.width, b.height].map((v) => Math.round(v * 10) / 10) : null;
}

// Things every capture does to the page before filming: hide what a customer never sees (dev banners, cookie bars).
// capture.hide: CSS selectors; capture.hide_text: elements whose own text starts with one of these strings.
export async function hideOnFilm(context, capture = {}) {
  const css = (capture.hide || []).map((s) => `${s} { display: none !important; }`).join('\n');
  const texts = capture.hide_text || [];
  if (!css && !texts.length) return;
  await context.addInitScript(([css, texts]) => {
    const apply = () => {
      if (css && !document.getElementById('promo-hide')) {
        const st = document.createElement('style');
        st.id = 'promo-hide'; st.textContent = css;
        (document.head || document.documentElement).appendChild(st);
      }
      if (!texts.length || !document.body) return;
      document.querySelectorAll('body *').forEach((e) => {
        if (e.style.display === 'none') return;
        const own = e.textContent.trim();
        if (!texts.some((t) => own.startsWith(t))) return;
        if ([...e.children].some((c) => texts.some((t) => c.textContent.trim().startsWith(t)))) return;
        e.style.display = 'none';
      });
    };
    new MutationObserver(apply).observe(document, { childList: true, subtree: true });
    document.addEventListener('DOMContentLoaded', apply);
  }, [css, texts]);
}
