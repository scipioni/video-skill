// Hooks of this project for the promo-video engine. Every export is optional: delete what is not needed.

// Signs a person in before a shot with `person` (and `promo still --as`). The session lands in the context's cookies or
// storage. Never write real passwords here: a demo instance with demo people, or a token minted for the video.
// export async function signIn(context, board, person) {
//   const page = await context.newPage();
//   await page.goto(`${board.site}/login`);
//   await page.fill('input[name=user]', person);
//   await page.fill('input[name=password]', board.passwords?.[person] ?? person);
//   await Promise.all([page.waitForURL(/\/app\//), page.press('input[name=password]', 'Enter')]);
//   await page.close();
// }

// Prepares every browser context: init scripts, routes (e.g. replacing a real name in an API answer), storage.
// export async function prepare(context, board, shot) {
//   await context.addInitScript(() => localStorage.setItem('tour.done', '1'));
// }

// Project actions for shots: {<name>: ...} in setup or actions runs actions[name](page, action, api).
// api: { board, shot, note(mark), now(), locate(target), box(locator), wait(ms), log(...) }
// note({kind: 'mark', name, box}) records a mark at the current time (only while recording).
// export const actions = {
//   async answer(page, a, api) {
//     await api.locate({ placeholder: 'La tua risposta' }).fill(a.answer);
//     api.note({ kind: 'mark', name: a.name || 'answered' });
//   },
// };

// Values for {placeholders} in the storyboard's texts, read from the project (never typed by hand).
// export async function data(board) {
//   return { count: { items: 42 } };
// }

// Frame shots (mode "frames"): the app's own state for the frame's time, e.g. a 3D camera from the shot's keys.
// export async function open(page, shot, api) { await page.waitForFunction(() => window.viewer?.ready); }
// export async function frame(page, shot, t, api) {
//   const v = api.sample(shot.keys, t);
//   await page.evaluate((v) => window.viewer.setView(v), v);
// }
// export async function ready(page, shot, t, api) { await page.waitForFunction(() => window.viewer.idle); }
