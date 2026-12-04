# OpenComputer mascot handoff

## Visual direction

The mascot is a friendly desktop monitor with a softly rounded slate bezel, bright ice-blue screen, oversized sparkling eyes, subtle rosy cheeks, a mint status light, and a retro whip antenna with an illuminated tip ball. A cyan-accented stand keeps the computer silhouette recognizable at small sizes. The animated face shifts between a gentle smile and a tiny open grin while the gaze and blink cycle stay restrained. Static masters use explicit colors; the component exposes CSS custom properties for light and dark surfaces.

## Files and ownership

- `../computer-thinking.js`: Design-owned custom element source with antenna spring and tier support.
- `computer-mascot.svg`: transparent static mascot source with antenna (viewBox 0 -24 120 144).
- `computer-mascot-antenna-light.svg`, `computer-mascot-antenna-dark.svg`: theme variants.
- `computer-icon.svg`: rounded-square application icon master. Export PNG/ICO and replace `desktop/icon.*` as part of Dev's packaging integration.
- `computer-icon.png`: 1024×1024 PNG export from the SVG master.

Design does not modify the app's original mascot files, `welcome-ghost.js`, `splash.js`, shared CSS, title-bar glyphs, or packaging files. Dev owns replacement and integration in those locations.

## Custom element API

Register `computer-thinking.js` before code that creates `<computer-thinking>`. The element exposes the same interface expected by the current mascot choreography:

```js
element.look(x, y, hold = 1800); // eye offset in the mascot's SVG coordinate space
element.blink();                 // one blink, ignored when reduced motion is enabled
```

The custom element owns and cancels its animation frame on disconnect, avoids starting the idle loop when `prefers-reduced-motion: reduce` is active, and responds if that media preference changes while it is connected. The gaze and mouth expression vary gently during idle; the shell/screen use `--computer-*` custom properties with robust defaults. `--computer-cheek` controls the blush tint.

Suggested theme variables:

```css
--computer-shell: #1b2733;
--computer-stand: #3b4e60;
--computer-outline: #58d9f5;
--computer-screen: #e7f8fc;
--computer-pupil: #182633;
--computer-mouth: #182633;
--computer-cheek: rgba(235,132,151,.42);
--computer-led: #64d8ac;
```

## Integration map for Dev

Replace visual mascot instances and references while preserving their surrounding behavior:

- `index.html`, script order: register `computer-thinking.js` before `welcome-ghost.js` and `splash.js`; replace the splash markup instance.
- `welcome-ghost.js` and `splash.js`: create/query the new element name; retain `look()`, `blink()`, flight and handoff choreography.
- `chat.js`, `quick-chat.js`, `mini-chat.js`, `chat-list.js`, `effort-paint.js`: replace custom-element markup/creation used as a thinking or working indicator.
- `glyphs.js` plus its consumers in `script.js`, `browser-panel.js`, `settings-appearance.js`, `notepad.js`, and mini-chat headers: replace only the ghost brand glyph; keep non-brand motion effects whose names happen to contain “ghost” (for example composer text ghosts) unchanged.
- `styles.css`: adapt layout and face/shell tokens; preserve light/dark theme contrast, host sizing, and reduced-motion behavior.
- `desktop/icon.svg/png/ico` and `package.json` build branding: derive from `computer-icon.svg`; keep app identifiers/paths consistent with the OpenComputer rename.

## Accessibility notes

The custom element is a labeled image by default, accepts an existing `aria-label`, and marks its inner SVG as decorative to assistive technology. Decorative instances can be wrapped in an existing `aria-hidden="true"` container. Reduced motion disables the continuous idle, eye, mouth, and blink loop. The static SVG masters include titles and descriptions and remain scalable/vector-first.
