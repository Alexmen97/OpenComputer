# OpenComputer mascot handoff

## Visual direction

The mascot is a friendly desktop monitor with a softly rounded slate bezel, bright ice-blue screen, oversized sparkling eyes, subtle rosy cheeks, a mint status light, and a retro whip antenna with an illuminated tip ball. A cyan-accented stand keeps the computer silhouette recognizable at small sizes. The animated face shifts between a gentle smile and a tiny open grin while the gaze and blink cycle stay restrained. Static masters use explicit colors; the component exposes CSS custom properties for light and dark surfaces.

## Files and ownership

- `../computer-thinking.js`: Design-owned custom element source with antenna spring and tier support.
- `computer-mascot.svg`: transparent static mascot source with antenna (viewBox 0 -24 120 144).
- `computer-mascot-antenna-light.svg`, `computer-mascot-antenna-dark.svg`: theme variants.
- `computer-icon.svg`: rounded-square application icon master. Export PNG/ICO and replace `desktop/icon.*` as part of Dev's packaging integration.
- `computer-icon.png`: 1024×1024 PNG export from the SVG master.

Design owns the custom element and static masters in this folder; the mascot has been integrated in the app since OpenComputer 1.6.0, and Dev owns the welcome and splash choreography, shared CSS, title-bar and brand glyphs, application and tray icons, and packaging files that host it (map below).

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

Integration is complete since OpenComputer 1.6.0. Where the mascot lives today, verified in the 1.6.6 code:

- `index.html`: loads `computer-thinking.js` before the welcome screen script and `splash.js`, and mounts `<computer-thinking>` in the splash markup.
- the welcome screen script and `splash.js`: create and query `<computer-thinking>`, keeping the gaze, blink, flight and handoff choreography from the opening splash to the welcome and the first reply.
- `chat.js`, `multi-chat.js`, `chat-list.js`, `agent-line.js`, `effort-paint.js`: the animated element marks the agent at work in reply status and wait states, in each multi-model card, on working chat rows, and on the effort slider, with the status line beside it.
- `helper-island.js` and `approval-card.js`: helper status and launch-card mascots, tinted per helper through the colour custom property.
- `mini-chat.js`, `quick-chat.js`, `welcome-tour.js`: empty states, chat headers and the tour's mini chat use the mascot.
- `glyphs.js` and its consumers: `Glyphs.computer` is the flat computer brand glyph used by the title bar (`script.js`), the browser empty state, driving badge, mini tab icon and live card (`browser-panel.js`, `browser-live-card.js`), chat headers, appearance theme previews (`settings-appearance.js`), composer prediction preview (`settings-composer.js`), notifications preview (`settings-notify.js`), calendar agent markers (`calendar.js`, `calendar-hand.js`), mini and split-view toggles, and the welcome tour; the historic `Glyphs` key stays as an alias for existing callers.
- `styles.css`: layout, sizes and light/dark tokens for the element and the glyph, with reduced-motion behaviour.
- `desktop/icon.svg`, `desktop/icon.png`, `desktop/icon.ico`, `build/icon.icns`, `desktop/trayTemplate.png`, `desktop/trayTemplate@2x.png` and `package.json` build branding: the application, installer and tray icons come from `computer-icon.svg`; `desktop/chatgpt.js` and `desktop/mcp-oauth.js` embed `desktop/icon.svg` in their local browser pages.

## Accessibility notes

The custom element is a labeled image by default, accepts an existing `aria-label`, and marks its inner SVG as decorative to assistive technology. Decorative instances can be wrapped in an existing `aria-hidden="true"` container. Reduced motion disables the continuous idle, eye, mouth, and blink loop. The static SVG masters include titles and descriptions and remain scalable/vector-first.
