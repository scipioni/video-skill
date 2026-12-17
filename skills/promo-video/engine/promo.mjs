#!/usr/bin/env node
// promo: the engine of the promo-video skill. Run it from a project's promo/ folder (or pass the storyboard's path):
//
//   promo init [dir]                    the skeleton of promo/ (storyboard.json, scenes.js, hooks.mjs, README.md)
//   promo check [storyboard.json]       storyboard against shots, marks, lines; what is missing and why
//   promo still <path> [--as person] [--out f.png] [--wait ms] [--full] [--dark] [--viewport WxH]
//   promo capture [board] [--only a,b] [--jobs n]
//   promo voice [board] [--try v1,v2 [--text "..."]] [--mux]
//   promo music [board] [--only N]      candidates from ElevenLabs Music (paid: ask first)
//   promo render [board] [--scale 0.5] [--still s] [--from s] [--to s] [--jobs n] [--cpu] [--out f] [--final]
//   promo sheet <video.mp4> [--every 3] [--cols 6]
//   promo web <video.mp4> [--out f.mp4] [--size 1080]   the web version: one 1080p H.264 MP4, <name>-web.mp4
//
// Every command reads the storyboard (default ./storyboard.json) and works in its folder.
const [cmd, ...rest] = process.argv.slice(2);
const COMMANDS = ['init', 'check', 'still', 'capture', 'voice', 'music', 'render', 'sheet', 'web'];
if (!cmd || !COMMANDS.includes(cmd)) {
  console.log('usage: promo <' + COMMANDS.join('|') + '> [args]   (see the header of promo.mjs)');
  process.exit(cmd ? 1 : 0);
}
const mod = await import(`./lib/${cmd}.mjs`);
try {
  await mod.main(rest);
} catch (e) {
  console.error(`promo ${cmd}: ${e.message}`);
  if (process.env.PROMO_DEBUG) console.error(e.stack);
  process.exit(1);
}
