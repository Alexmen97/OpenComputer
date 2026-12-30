(() => {
'use strict';

// The computer's figure for whatever draws it by hand: the sign of an answer (answer-sign.js), the picture of the search
// (search-sky.js) and the sign of a helper's step (agent-line.js). The same drawing as computer-thinking.js, in its units:
// a sheet of 120, the screen from 7 to 113 across, the foot down to 106, the antenna 18 above the sheet.
const SHEET = { x: 7, y: -18, w: 106, h: 124, cx: 60, cy: 44 };

// One closed outline, clockwise from the middle of the upper edge: frame, neck and foot. The antenna is not in it.
const OUTLINE = 'M60 8H91A22 22 0 0 1 113 30V66A22 22 0 0 1 91 88H66V95H72Q76 95 78 98L83 106H37L42 98Q44 95 48 95H54V88H29A22 22 0 0 1 7 66V30A22 22 0 0 1 29 8Z';
// The box of that outline, and where in it (0 to 1) the round of the head ends and the round of the chin begins.
const BOX = { x: 7, y: 8, w: 106, h: 98, round: 22 / 98, chin: 58 / 98 };
const SCREEN = { x: 13, y: 14, w: 94, h: 66, r: 16 };
const EYES = { x: [40, 80], y: 42, rx: 5, ry: 7.1 };
const MOUTH = 'M51 60Q60 69 69 60';
const ANTENNA = { mount: { x: 75.5, y: 2.4, w: 13, h: 7, r: 3.5 }, foot: [82, 5], top: [88, -9], ball: [88.4, -12.6], r: 5.4 };

// What dust makes of it (gather.js has the same): a hollow frame, foot and antenna, and the face apart, for it is thicker.
// This sheet lies 18 lower, so the antenna is on it: 120 by 124, its middle at 60, 62.
const DUST = {
 body: 'M29 26h62a22 22 0 0 1 22 22v36a22 22 0 0 1-22 22H29A22 22 0 0 1 7 84V48A22 22 0 0 1 29 26ZM30 34h60a15 15 0 0 1 15 15v32a15 15 0 0 1-15 15H30a15 15 0 0 1-15-15V49a15 15 0 0 1 15-15ZM53 106h14v7H53ZM48 113h24q4 0 6 3l5 8H37l5-8q2-3 6-3ZM80 26L84.9 12.6H90L85 26ZM82.2 6.4a6.2 6.2 0 1 0 12.4 0a6.2 6.2 0 1 0-12.4 0Z',
 face: 'M30 59a10 12 0 1 0 20 0a10 12 0 1 0-20 0ZM70 59a10 12 0 1 0 20 0a10 12 0 1 0-20 0ZM49 76Q60 87 71 76Q73.5 74.5 75 77Q76 79 74 81Q60 95 46 81Q44 79 45 77Q46.5 74.5 49 76Z',
 w: 120, h: 124, share: 0.78,
};

// The sign of a helper's step on the 24 grid of agent-line.js: → the figure, what is cut out of it. One path for all of
// it: the sign's colour is not quite opaque, and pieces laid over each other would show.
const SIGN = [
 '<path d="M6.6 5.6h10.8a4.2 4.2 0 0 1 4.2 4.2v4.4a4.2 4.2 0 0 1-4.2 4.2h-3.6v1.5h1.5c.6 0 1.1.3 1.4.8l.5.8c.3.5 0 1.1-.6 1.1H7.4c-.6 0-.9-.6-.6-1.1l.5-.8c.3-.5.8-.8 1.4-.8h1.5v-1.5H6.6a4.2 4.2 0 0 1-4.2-4.2V9.8a4.2 4.2 0 0 1 4.2-4.2ZM15.3 5.9 16.3 3.1 17.7 3.6 16.7 6.4ZM15.5 2.5a1.7 1.7 0 1 1 3.4 0a1.7 1.7 0 1 1-3.4 0Z" fill="currentColor"/>',
 '<ellipse cx="8.7" cy="11.6" rx="1.7" ry="2.3" fill="currentColor"/><ellipse cx="15.3" cy="11.6" rx="1.7" ry="2.3" fill="currentColor"/>',
];

window.ComputerShape = { SHEET, OUTLINE, BOX, SCREEN, EYES, MOUTH, ANTENNA, DUST, SIGN };
})();
