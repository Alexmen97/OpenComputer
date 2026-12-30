(() => {
'use strict';

// How a chat of the list says that its answer has come (chat-list.js). While its agent works a small computer stands in its
// row; when the answer is there and the chat is not on screen, the computer shuts its eyes, takes in its antenna, its
// screen goes off, and it draws itself together into the stroke at the row's edge, which stays until the chat is opened.
// The stroke itself is the row's own (styles.css): here is only the way from one to the other, drawn as one outline that
// never breaks (computer-shape.js).
const TIME = 820;
const POINTS = 120;
// The stroke, px: the same as `.chat-stroke`. The computer is drawn on a sheet of 120, its outline in a box of 106 by 98.
const BAR = { x: 1, w: 3, h: 26 };
const { OUTLINE, BOX, SCREEN, EYES, MOUTH, ANTENNA } = window.ComputerShape, SHEET = 120;
const TRAIL = 0.075;
const NS = 'http://www.w3.org/2000/svg';
const clamp = value => Math.min(1, Math.max(0, value));
const mix = (from, to, k) => from + (to - from) * k;
// The part of the way between two moments, off and to rest softly.
const part = (p, from, to) => { const k = clamp((p - from) / (to - from)); return k * k * k * (k * (k * 6 - 15) + 10); };
const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

let outline = null;
// The outline as points, each with its place in the outline's box: u from its middle to its side (-1 to 1), v down.
function points() {
 if (outline) return outline;
 const path = document.createElementNS(NS, 'path');
 path.setAttribute('d', OUTLINE);
 const length = path.getTotalLength(), found = Array.from({ length: POINTS }, (_, k) => path.getPointAtLength(length * k / POINTS));
 outline = found.map(({ x, y }) => ({ u: (x - BOX.x) / BOX.w * 2 - 1, v: clamp((y - BOX.y) / BOX.h) }));
 return outline;
}

// The outline on the way: a box w by h round cx, cy, the computer in it at `k` 0 and a stroke at 1. Its upper edge goes to
// the stroke's upper end, its sides to the sides, and the chin, the neck and the foot fold together into the lower end.
function shape({ cx, cy, w, h, k }) {
 const r = Math.min(w, h) / 2, bend = x => Math.sqrt(Math.max(0, r * r - x * x));
 return `${points().map(({ u, v }, n) => {
  const x = u * w / 2, inner = Math.max(-r, Math.min(r, x));
  const goal = v < BOX.round ? r - bend(inner) : v > BOX.chin ? h - r + bend(inner) : r + (v - BOX.round) / (BOX.chin - BOX.round) * (h - 2 * r);
  return `${n ? 'L' : 'M'}${(cx + x).toFixed(2)} ${(cy - h / 2 + mix(v * h, goal, k)).toFixed(2)}`;
 }).join('')}Z`;
}

// Where everything is at `p`, 0 to 1, of the way.
function at(p, from, to) {
 const go = part(p, 0.13, 0.8);
 return {
  cx: mix(from.cx, to.cx, part(p, 0.2, 0.86)), cy: mix(from.cy, to.cy, go),
  w: mix(from.w, to.w, part(p, 0.13, 0.7)), h: mix(from.h, to.h, part(p, 0.24, 0.9)), k: part(p, 0.08, 0.46),
 };
}

// Turns the computer of a row into the row's stroke; `done` once the stroke itself may show. → a way to end it at once.
function turn(row, ghost, done) {
 const frame = row.getBoundingClientRect(), box = ghost.getBoundingClientRect();
 const finish = () => { ghost.remove(); done(); };
 if (reducedMotion() || !box.width || !frame.width) { finish(); return () => {}; }
 const unit = box.width / SHEET, x = box.left - frame.left, y = box.top - frame.top;
 const from = { cx: x + (BOX.x + BOX.w / 2) * unit, cy: y + (BOX.y + BOX.h / 2) * unit, w: BOX.w * unit, h: BOX.h * unit };
 const to = { cx: BAR.x + BAR.w / 2, cy: frame.height / 2, w: BAR.w, h: BAR.h };
 const svg = document.createElementNS(NS, 'svg');
 svg.setAttribute('class', 'chat-turning');
 svg.setAttribute('aria-hidden', 'true');
 svg.setAttribute('width', Math.ceil(x + box.width + 6));
 svg.setAttribute('height', Math.ceil(frame.height));
 // From the back: what stays behind, the antenna, the computer in its own colours, and over it the same outline in the
 // stroke's colour, which comes as the screen goes off.
 svg.innerHTML = '<path class="chat-turning-trail"/><g class="chat-turning-antenna"><path/><circle/></g><path class="chat-turning-body"/><rect class="chat-turning-screen"/><ellipse/><ellipse/><path class="chat-turning-smile"/><path class="chat-turning-ink"/>';
 const [trail, antenna, body, screen, ...eyes] = svg.children, ink = eyes.pop(), smile = eyes.pop();
 body.style.strokeWidth = `${(1.8 * unit).toFixed(2)}px`;
 smile.setAttribute('d', MOUTH);
 row.append(svg);
 ghost.remove();
 let raf = 0, over = false;
 const end = () => {
  if (over) return;
  over = true;
  cancelAnimationFrame(raf);
  clearTimeout(late);
  svg.remove();
  done();
 };
 const start = performance.now();
 const step = now => {
  const p = clamp((now - start) / TIME), way = at(p, from, to);
  const drawn = shape(way), sx = way.w / BOX.w, sy = way.h / BOX.h, left = way.cx - way.w / 2, top = way.cy - way.h / 2;
  body.setAttribute('d', drawn);
  ink.setAttribute('d', drawn);
  ink.style.opacity = part(p, 0.1, 0.34).toFixed(3);
  // Under the ink nothing is needed any more, and its cyan rim would stay on the stroke.
  body.style.opacity = p < 0.34 ? 1 : 0;
  // A breath of it stays behind on the way.
  trail.setAttribute('d', shape(at(Math.max(0, p - TRAIL), from, to)));
  trail.style.opacity = (0.34 * part(p, 0.15, 0.4) * (1 - part(p, 0.62, 0.96))).toFixed(3);
  const shut = part(p, 0, 0.17), gone = part(p, 0.3, 0.34);
  // The antenna goes in with the eyes, down into its mount, before anything else moves.
  const [ax, ay] = ANTENNA.foot, reach = 1 - shut, tip = [ax + (ANTENNA.ball[0] - ax) * reach, ay + (ANTENNA.ball[1] - ay) * reach];
  const px = X => (left + (X - BOX.x) * sx).toFixed(2), py = Y => (top + (Y - BOX.y) * sy).toFixed(2);
  antenna.firstChild.setAttribute('d', `M${px(ax)} ${py(BOX.y + 2)}L${px(tip[0])} ${py(tip[1])}`);
  antenna.firstChild.style.strokeWidth = `${(3 * unit).toFixed(2)}px`;
  antenna.lastChild.setAttribute('cx', px(tip[0]));
  antenna.lastChild.setAttribute('cy', py(tip[1]));
  antenna.lastChild.setAttribute('r', (ANTENNA.r * unit * reach).toFixed(2));
  antenna.style.opacity = reach > 0.02 ? 1 : 0;
  for (const [name, value] of [['x', left + (SCREEN.x - BOX.x) * sx], ['y', top + (SCREEN.y - BOX.y) * sy], ['width', SCREEN.w * sx], ['height', SCREEN.h * sy], ['rx', SCREEN.r * Math.min(sx, sy)]]) screen.setAttribute(name, value.toFixed(2));
  screen.style.opacity = (1 - gone).toFixed(3);
  smile.setAttribute('transform', `translate(${(left - BOX.x * sx).toFixed(2)} ${(top - BOX.y * sy).toFixed(2)}) scale(${sx.toFixed(4)} ${sy.toFixed(4)})`);
  smile.style.opacity = reach.toFixed(3);
  eyes.forEach((eye, n) => {
   eye.setAttribute('cx', px(EYES.x[n]));
   eye.setAttribute('cy', py(EYES.y));
   eye.setAttribute('rx', (EYES.rx * sx).toFixed(2));
   eye.setAttribute('ry', Math.max(0.28, EYES.ry * unit * (1 - shut)).toFixed(2));
   eye.style.opacity = (1 - gone).toFixed(3);
  });
  if (p < 1) raf = requestAnimationFrame(step);
  else end();
 };
 // A window out of sight draws no frames: the stroke must stand there all the same.
 const late = setTimeout(end, TIME + 500);
 step(start);
 return end;
}

// The cloud over the other mode's name (workspace-mode.js): an answer waits there. Two lines are cut out of it, and are
// written as it comes. `name` keeps the cuts of two clouds apart.
const cloud = name => `<svg viewBox="0 0 24 24" aria-hidden="true"><mask id="answer-cut-${name}" maskUnits="userSpaceOnUse" x="0" y="0" width="24" height="24"><rect width="24" height="24" fill="#fff"/><g stroke="#000" stroke-width="2.6" stroke-linecap="round" fill="none"><path class="answer-line" pathLength="1" d="M7.6 9.7h8.8"/><path class="answer-line" pathLength="1" d="M7.6 13.6h5.2"/></g></mask><path d="M12 3.2c-5.4 0-9.6 3.6-9.6 8.2 0 2.5 1.2 4.7 3.2 6.2l-.7 3.2c-.1.6.5 1 1 .8l3.7-1.7c.8.1 1.6.2 2.4.2 5.4 0 9.6-3.9 9.6-8.7s-4.2-8.2-9.6-8.2Z" fill="currentColor" mask="url(#answer-cut-${name})"/></svg>`;

window.AnswerSign = { turn, cloud };
})();
