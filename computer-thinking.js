(() => {
'use strict';

const HOLD = [1700, 3600];
const BLINK_EVERY = [2600, 5200];
const BLINK_DURATION = 170;
const GAZE_HOLD = 1800;
const FLOAT = { period: 3.1, amp: 1.15 };
// Antenna: pivot at the mount, spring that follows the sway and the gaze (angles in degrees).
const ANTENNA = { pivot: [82, 5], amp: 2.2, ampWorking: 3.6, lag: 0.55, gaze: 0.8, k: 70, c: 7, minFull: 28, minShow: 18 };
const POSES = [
 { x: 0, y: 0 }, { x: -2.8, y: 0.2 }, { x: 2.8, y: -0.2 },
 { x: -1.4, y: -1.6 }, { x: 1.3, y: -1.5 }, { x: 0.5, y: 1.4 },
];
const MOUTHS = [
 { d: 'M51 60 Q60 69 69 60', fill: 'none' },
 { d: 'M52 60 Q60 66.5 68 60', fill: 'none' },
 { d: 'M50 60 Q60 72 70 60 Q69.5 68 60 68 Q50.5 68 50 60Z', fill: 'var(--computer-mouth,#182633)' },
];

const STYLE = `
:host{display:block;width:100%;height:100%;color:var(--computer-shell,#1b2733)}
svg{display:block;width:100%;height:100%;overflow:visible}
.shell{fill:var(--computer-shell,#1b2733);stroke:var(--computer-outline,#58d9f5);stroke-width:1.8}
.screen{fill:var(--computer-screen,#e7f8fc)}
.screen-glint{fill:var(--computer-glint,rgba(255,255,255,.52))}
.bezel-detail{fill:var(--computer-shell,#1b2733)}
.stand{fill:var(--computer-stand,#3b4e60)}
.stand-edge{fill:var(--computer-outline,#58d9f5)}
.eye-white{fill:var(--computer-eye-white,#fff)}
.pupil{fill:var(--computer-pupil,#182633)}
.shine{fill:#fff}
.cheek{fill:var(--computer-cheek,rgba(235,132,151,.42))}
.mouth{stroke:var(--computer-mouth,#182633);stroke-width:2.8;stroke-linecap:round}
.led{fill:var(--computer-led,#64d8ac)}
.antenna-stem{fill:none;stroke:var(--computer-antenna,#1a1a1f);stroke-width:3;stroke-linecap:round}
.antenna-mount{fill:var(--computer-shell,#1b2733);stroke:var(--computer-outline,#58d9f5);stroke-width:1.6}
.antenna-ball{fill:var(--computer-tip,#2d3fa0);animation:antenna-breathe 3.1s ease-in-out infinite}
.antenna-shine{fill:var(--computer-tip-shine,#fff);opacity:.8}
.antenna-halo{fill:none;stroke:var(--computer-tip,#2d3fa0);stroke-width:2.4;opacity:0;transform-box:fill-box;transform-origin:center}
:host([data-tier="none"]) .antenna{display:none}
:host([data-tier="s"]) .antenna-ball{animation:none}
:host([working]:not([data-tier="s"])) .antenna-halo{animation:antenna-ping 1.6s cubic-bezier(.2,.6,.3,1) infinite}
@keyframes antenna-breathe{0%,100%{opacity:.82}50%{opacity:1}}
@keyframes antenna-ping{0%{transform:scale(1);opacity:.7}100%{transform:scale(2.2);opacity:0}}
.shadow{fill:var(--computer-shadow,rgba(14,25,38,.16))}
.iris{transform-box:fill-box;transform-origin:center}
.eye{transform-box:fill-box;transform-origin:center}
@media(prefers-reduced-motion:reduce){svg *{animation:none!important;transition:none!important}}
`;

const SVG = `
<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
 <ellipse class="shadow" cx="60" cy="109" rx="29" ry="3.4"/>
 <g class="computer">
  <g class="antenna">
   <g class="antenna-swing">
    <path class="antenna-stem" d="M82 5 L88 -9"/>
    <g class="antenna-tip">
     <circle class="antenna-halo" cx="88.4" cy="-12.6" r="5.4"/>
     <circle class="antenna-ball" cx="88.4" cy="-12.6" r="5.4"/>
     <circle class="antenna-shine" cx="86.6" cy="-14.5" r="1.5"/>
    </g>
   </g>
   <rect class="antenna-mount" x="75.5" y="2.4" width="13" height="7" rx="3.5"/>
  </g>
  <path class="stand" d="M54 84h12v13.5H54z"/>
  <path class="stand" d="M48 95h24q4 0 6 3l5 8H37l5-8q2-3 6-3z"/>
  <path class="stand-edge" d="M40 103h40l3 3H37z"/>
  <g class="screen-body">
   <rect class="shell" x="7" y="8" width="106" height="80" rx="22"/>
   <rect class="screen" x="13" y="14" width="94" height="66" rx="16"/>
   <path class="screen-glint" d="M25 18h30a3.5 3.5 0 0 1 0 7H25a3.5 3.5 0 0 1 0-7z"/>
   <g class="eye eye-left" transform="translate(40 42)">
    <ellipse class="eye-white" rx="9.2" ry="11.2"/>
    <g class="iris"><ellipse class="pupil" rx="5" ry="7.1"/><circle class="shine" cx="1.8" cy="-2.5" r="1.8"/><circle class="shine" cx="-1.4" cy="1.7" r=".72" opacity=".8"/></g>
   </g>
   <g class="eye eye-right" transform="translate(80 42)">
    <ellipse class="eye-white" rx="9.2" ry="11.2"/>
    <g class="iris"><ellipse class="pupil" rx="5" ry="7.1"/><circle class="shine" cx="1.8" cy="-2.5" r="1.8"/><circle class="shine" cx="-1.4" cy="1.7" r=".72" opacity=".8"/></g>
   </g>
   <ellipse class="cheek" cx="26" cy="56" rx="4.2" ry="2.25"/>
   <ellipse class="cheek" cx="94" cy="56" rx="4.2" ry="2.25"/>
   <path class="mouth" d="M51 60 Q60 69 69 60" fill="none"/>
   <circle class="led" cx="99" cy="84" r="2.2"/>
  </g>
 </g>
</svg>`;

const random = ([min, max]) => min + Math.random() * (max - min);
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const fixed = value => value.toFixed(2);

class ComputerThinking extends HTMLElement {
 constructor() {
  super();
  this.attachShadow({ mode: 'open' }).innerHTML = `<style>${STYLE}</style>${SVG}`;
  this.svg = this.shadowRoot.querySelector('svg');
  this.computer = this.shadowRoot.querySelector('.computer');
  this.shadow = this.shadowRoot.querySelector('.shadow');
  this.eyes = [...this.shadowRoot.querySelectorAll('.eye')];
  this.irises = [...this.shadowRoot.querySelectorAll('.iris')];
  this.mouth = this.shadowRoot.querySelector('.mouth');
  this.swing = this.shadowRoot.querySelector('.antenna-swing');
  this.ant = { a: 0, v: 0 };
  this.frame = 0;
  this.tick = this.tick.bind(this);
  this.onMotionChange = this.onMotionChange.bind(this);
  this.motion = matchMedia('(prefers-reduced-motion: reduce)');
  this.pose = POSES[0];
  this.eye = { x: [0, 0], y: [0, 0] };
  this.gaze = null;
  this.blinkAt = -Infinity;
 }

 connectedCallback() {
  this.setAttribute('role', 'img');
  if (!this.hasAttribute('aria-label')) {
   const label = globalThis.I18n?.t?.('chat.thinking');
   this.setAttribute('aria-label', label || 'Computer in attesa');
  }
  this.motion.addEventListener?.('change', this.onMotionChange);
  if (!this.motion.addEventListener) this.motion.addListener?.(this.onMotionChange);
  this.measure();
  this.sizes = new ResizeObserver(() => this.measure());
  this.sizes.observe(this);
  if (!this.motion.matches) this.start();
 }

 // Layout width, not the drawn one: the welcome mascot is scaled by transforms while it appears.
 measure() {
  const width = this.offsetWidth;
  this.dataset.tier = width < ANTENNA.minShow ? 'none' : width < ANTENNA.minFull ? 's' : 'full';
 }

 // Optional: a push from the outside (flights in welcome-computer.js and splash.js), vx in -1..1.
 kick(vx) {
  this.ant.v += clamp(Number(vx) || 0, -1, 1) * 40;
 }

 disconnectedCallback() {
  this.motion.removeEventListener?.('change', this.onMotionChange);
  if (!this.motion.removeEventListener) this.motion.removeListener?.(this.onMotionChange);
  this.sizes?.disconnect();
  cancelAnimationFrame(this.frame);
  this.frame = 0;
 }

 // It is not seen any more (agent-line.js): nothing of it is drawn from here on, wherever it is moved to.
 rest() {
  this.resting = true;
  this.disconnectedCallback();
 }

 start() {
  if (this.frame || !this.isConnected || this.motion.matches || this.resting) return;
  const now = performance.now();
  this.startAt = now;
  this.last = now;
  this.pose = POSES[0];
  this.nextPose = now + random(HOLD) * 0.55;
  this.nextBlink = now + random(BLINK_EVERY) * 0.6;
  this.blinkAt = -Infinity;
  this.eye = { x: [0, 0], y: [0, 0] };
  this.mouthIndex = 0;
  this.nextMouth = now + random([2600, 5000]);
  this.frame = requestAnimationFrame(this.tick);
 }

 onMotionChange() {
  if (this.motion.matches) {
   cancelAnimationFrame(this.frame);
   this.frame = 0;
   this.computer.setAttribute('transform', '');
   this.swing.setAttribute('transform', '');
   this.ant = { a: 0, v: 0 };
   this.shadow.setAttribute('opacity', '1');
   this.setGaze(0, 0);
  } else this.start();
 }

 look(x, y, hold = GAZE_HOLD) {
  const point = { x: clamp(Number(x) || 0, -4.5, 4.5), y: clamp(Number(y) || 0, -3.5, 3.5) };
  this.gaze = point;
  this.gazeUntil = performance.now() + Math.max(0, hold);
  if (this.motion.matches) this.setGaze(point.x, point.y);
 }

 blink() {
  if (!this.motion.matches) this.blinkAt = performance.now();
 }

 pickPose() {
  if (this.pose !== POSES[0] && Math.random() < 0.38) return POSES[0];
  let pose;
  do pose = POSES[1 + Math.floor(Math.random() * (POSES.length - 1))]; while (pose === this.pose);
  return pose;
 }

 setGaze(x, y) {
  for (const iris of this.irises) iris.setAttribute('transform', `translate(${fixed(x)} ${fixed(y)})`);
 }

 tick(now) {
  const dt = Math.min(Math.max((now - this.last) / 1000, 0), 0.032);
  this.last = now;
  if (this.gaze && now >= this.gazeUntil) {
   this.gaze = null;
   this.nextPose = now + random(HOLD) * 0.45;
  }
  if (!this.gaze && now >= this.nextPose) {
   this.pose = this.pickPose();
   this.nextPose = now + random(HOLD);
  }
  if (now >= this.nextBlink) {
   this.blinkAt = now;
   this.nextBlink = now + random(BLINK_EVERY);
  }
  if (now >= this.nextMouth) {
   this.mouthIndex = (this.mouthIndex + 1) % MOUTHS.length;
   this.mouth.setAttribute('d', MOUTHS[this.mouthIndex].d);
   this.mouth.setAttribute('fill', MOUTHS[this.mouthIndex].fill);
   this.nextMouth = now + random([2600, 5000]);
  }

  const target = this.gaze || this.pose;
  const steps = Math.max(1, Math.ceil(dt / 0.008)), step = dt / steps;
  for (const [axis, goal] of [['x', target.x], ['y', target.y]]) {
   const values = this.eye[axis];
   for (let i = 0; i < steps; i++) {
    values[1] += ((goal - values[0]) * 260 - values[1] * 24) * step;
    values[0] += values[1] * step;
   }
  }
  this.setGaze(this.eye.x[0], this.eye.y[0]);

  const blinkT = (now - this.blinkAt) / BLINK_DURATION;
  const blinkScale = blinkT < 1 ? Math.max(0.08, 1 - 0.92 * Math.sin(Math.PI * blinkT)) : 1;
  for (const eye of this.eyes) eye.setAttribute('transform', `translate(${eye.classList.contains('eye-left') ? 40 : 80} 42) scale(1 ${blinkScale.toFixed(3)})`);

  const t = (now - this.startAt) / 1000;
  const float = Math.sin(t * 2 * Math.PI / FLOAT.period) * FLOAT.amp;
  const sway = Math.sin(t * 2 * Math.PI / 4.8) * 0.45;
  this.computer.setAttribute('transform', `translate(${fixed(sway)} ${fixed(float)})`);
  if (this.dataset.tier === 'full') {
   const amp = this.hasAttribute('working') ? ANTENNA.ampWorking : ANTENNA.amp;
   const aim = Math.sin((t - ANTENNA.lag) * 2 * Math.PI / 4.8) * amp - this.eye.x[0] * ANTENNA.gaze;
   for (let i = 0; i < steps; i++) {
    this.ant.v += ((aim - this.ant.a) * ANTENNA.k - this.ant.v * ANTENNA.c) * step;
    this.ant.a += this.ant.v * step;
   }
   this.swing.setAttribute('transform', `rotate(${fixed(clamp(this.ant.a, -8, 8))} ${ANTENNA.pivot[0]} ${ANTENNA.pivot[1]})`);
  }
  this.shadow.setAttribute('opacity', (0.72 + (float / FLOAT.amp) * 0.12).toFixed(2));
  this.frame = requestAnimationFrame(this.tick);
 }
}

if (!customElements.get('computer-thinking')) customElements.define('computer-thinking', ComputerThinking);
})();
