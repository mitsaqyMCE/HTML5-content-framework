# Separation Techniques Pt2 — Lab Spill Alert

An interactive science activity drawn on an HTML canvas. Learners look at lab spills, check what each substance is like, and pick the right separation techniques (filtration, evaporation, magnetic separation, and so on) before time runs out.

Most of the game is drawn on the canvas. Some text, buttons, and panels can opt in to **native HTML overlays**, so learners can select and copy text, use the keyboard, and screen readers can read the content.

## Features

- Canvas game rendered at 1920 × 1080 and scaled to fit the window.
- Opt-in HTML overlays (`renderMode: "html"`):
  - Text you can select and copy.
  - Native `<button>` elements that work with Tab, Shift+Tab, Enter, and Space.
  - Tooltips that appear on hover and on keyboard focus. Escape closes them.
  - Visible `:focus-visible` outlines and support for reduced-motion settings.
  - Stable `id` and `data-testid` attributes for automated tests.
- Designers can change content in `data.js` without editing game logic.
- No build step and no third-party dependencies.

## Quick start

The activity loads videos, images, and audio, so it must be **served over HTTP**. 

## Project structure

```
├── index.html            # Entry page (loads the scripts in order)
├── data.js               # Content and layout settings (designers edit this)
├── template.js           # Game logic and overlay state syncing
├── plugins/
│   ├── fx.js             # Canvas renderer, tweens, input, texture atlases
│   └── setup.js          # HtmlOverlay framework + Setup (canvas sizing, render loop)
├── images/  videos/  audio/
├── tests/
│   └── html-overlay.html # Smoke test you run in the browser
└── pt2Context.md         # Game design and architecture notes
```

Scripts load in this order: `data.js` → `plugins/fx.js` → `plugins/setup.js` → `template.js`.

## Architecture

| Layer | File | Responsibility |
|---|---|---|
| Framework | `plugins/fx.js` | Canvas drawing, tweens, hit-testing, button events. Skips items set to `renderMode: "html"`. |
| Framework | `plugins/setup.js` | `HtmlOverlay` (DOM layer aligned to the canvas) and `Setup` (resizing, 30 fps loop) |
| Project | `data.js` | `gStage`, `gScene` (scene items and panel styles), `gCustom` (spills, substances, messages, audio, `timeLimit`) |
| Project | `template.js` | Game flow and syncing overlay state each frame |

**Each frame:** `fx.step()` → `enterFrameHandler()` → `htmlOverlay.sync(fx.renderQ)`

- The overlay sits inside a container placed right after the canvas. A `ResizeObserver` and the `fullscreenchange` event keep it the same size and position as the canvas.
- DOM changes are dirty-checked: an element is updated only when its position, visibility, opacity, text, or enabled state changes.
- HTML buttons reuse the handlers that `fx.makeAsButton` registers, so game logic is not duplicated. Each interaction triggers its callback once.
- Areas of the overlay that are not interactive let pointer events pass through to the canvas.

## Configuring content (`data.js`)

### Editing text

Designers can edit `text` values directly. **Do not rename the scene keys** (for example `spill1Label`, `spill2Label`, `spill3Label`) because the game logic looks them up by name.

### Opting an element into HTML

The default is canvas rendering. To render an element as HTML, add `renderMode: "html"`:

```js
// Entries inside the gScene Map in data.js

// Selectable text
["introText", {
    renderMode: "html",
    x: 200, y: 150, w: 800, h: 120,
    text: "Clean up the spills by choosing the correct separation technique.",
    fontStyle: { font: "32px Arial", fillStyle: "#102e64", textAlign: "left" },
    visible: false
}],

// Accessible button with a tooltip
["pbNext", {
    renderMode: "html",
    isButton: true,
    x: 860, y: 800, w: 200, h: 70,
    text: "Next",
    tooltip: "Go to the next page"
}],
```

Supported overlay properties:

| Property | Purpose |
|---|---|
| `renderMode: "html"` | Render as a DOM element instead of drawing on the canvas |
| `text`, `fontStyle` | Text content and typography (size, weight, color, alignment) |
| `isButton` | Render as a native `<button>` |
| `tooltip` | Tooltip shown on hover and on focus |
| `disabled` / `enabled: false` | Disables the control and removes it from the Tab order |
| `ariaLabel`, `ariaHidden` | Override the accessible name, or hide decorative items from screen readers |
| `className` | Extra CSS class |
| `pointerEvents: false` | Let clicks pass through to the canvas |
| `overlayCovered` | Hide the element while a covering panel is open |
| `focusOutlineOffset` | CSS length for a button's keyboard focus outline offset |
| `htmlContent` | Structured panel: `kind`, `label`, `heading`, `intro`, `stepsHeading`, `steps`, `footer`, `decorations`, `styles` |
| `texture: { atlas, region }` | Use a region of a texture atlas as the image |

The scene key becomes the element's DOM `id` and its `data-testid`.

To update or show the text from `template.js`, use its scene key:

```js
gScene.get("introText").text = "Choose a technique.";
gScene.get("introText").visible = true; // Set to false to hide it.
```

Coordinates and sizes are in logical stage pixels, scaled with the canvas.
Buttons also need a corresponding case in `clickHandler` in `template.js`.

### Adding a popup

Add a panel and a separate close button as entries inside the `gScene` Map in
`data.js`. Their image, position, size, and text styles can all be edited there:

```js
["myPopup", {
    renderMode: "html",
    image: "images/popupPanel.png",
    x: 410, y: 310, w: 1100, h: 410,
    visible: false,
    htmlContent: {
        kind: "message",
        label: "Helpful information",
        heading: "Hello!",
        intro: ["This is my new popup."],
        styles: {
            content: {
                inset: "20% 10% 35%",
                font: "25px Arial",
                color: "#071651",
                textAlign: "center"
            },
            heading: { fontSize: "38px", color: "#10458e" }
        }
    }
}],
["pbCloseMyPopup", {
    renderMode: "html",
    isButton: true,
    image: "images/pbRectBtn.png",
    frames: 4,
    text: "Close",
    x: 810, y: 590, w: 300, h: 70,
    fontStyle: { font: "bold 30px Arial", fillStyle: "#102e64", textAlign: "center" },
    visible: false
}],
```

To show the popup, add this code to the game event in `template.js` where it
should appear. Adding the items to the render queue brings them to the front,
with the close button above the panel:

```js
showSceneItems(["myPopup", "pbCloseMyPopup"]);
fx.addToRenderQ(gScene.get("myPopup"));
fx.addToRenderQ(gScene.get("pbCloseMyPopup"));
```

Add a case inside the existing `clickHandler` switch to close both items:

```js
case "pbCloseMyPopup":
    hideSceneItems(["myPopup", "pbCloseMyPopup"]);
    break;
```

This is a visual popup, not a modal dialog: it does not automatically block
interaction with the rest of the game or trap keyboard focus.

### Styling panels

Panel position, size, and artwork use the scene item's `x`, `y`, `w`, `h`, and `image`.
Edit the shared panel styles in `data.js`, or supply a separate `htmlContent.styles`
object for a panel. Style objects use JavaScript CSS property names and CSS values:

```js
styles: {
    content: { inset: "25% 10% 12%", font: "25px Arial", color: "#071651" },
    heading: { fontSize: "38px" },
    intro: { fontSize: "25px" },
    stepsHeading: { fontSize: "28px" },
    list: { textAlign: "left" },
    step: { display: "flex", gap: "14px" },
    marker: { flex: "0 0 35px", height: "35px", borderRadius: "50%" },
    markerBackgrounds: ["blue", "green"],
    footer: { marginTop: "6px" }
}
```

`marker` enables decorative numbered bubbles; `markerBackgrounds` supplies their
backgrounds in order, falling back to the first background for later steps.
Styles are applied when the panel is created, so edit the data before loading
the activity. The framework still supplies structural and accessibility CSS.

## Accessibility

- Uses native semantics: `<button>` for controls and real text elements for content.
- Tab order follows the order in the scene. No positive `tabindex` values are used.
- Hidden and disabled controls are skipped when tabbing.
- Tooltips are linked to their controls with `aria-describedby`, and Escape closes them.
- Animations respect `prefers-reduced-motion`.

## Testing

Start the server, then open:

```
http://localhost:8765/tests/html-overlay.html
```

The page loads the activity in an iframe and prints **PASS** or **FAIL**. It checks:

- Overlay alignment after resizing.
- Keyboard activation.
- Callbacks firing exactly once.
- Tooltips.
- Editable spill labels.
- Panel layout bounds.
- Cleanup when the activity restarts.

With Playwright, prefer role-based selectors:

```js
await page.getByRole('button', { name: 'Start activity' }).click();
await page.getByTestId('spill1Label').isVisible();
```

> Browsers slow down animation frames in background tabs. When automating, keep the tab in the foreground or use Playwright's `page.clock` to control time.

## Reusing the overlay in other projects

`HtmlOverlay` in `plugins/setup.js` does not depend on this game. To reuse it:

1. Copy `plugins/fx.js` and `plugins/setup.js`.
2. Mark scene items with `renderMode: "html"`.
3. Configure panel `htmlContent.styles` in the scene data, or optionally register
   additional project-specific styles:

```js
HtmlOverlay.addStyles('my-theme', `
  .html-overlay button { background: #f5c242; color: #102e64; }
`);
```

## Requirements and known limitations

- A modern browser with `ResizeObserver` and `:focus-visible` support (current Chrome, Edge, Firefox, or Safari).
- HTML overlays are always drawn above the canvas, so they cannot be layered between canvas items.
- For fullscreen, request it on `document.documentElement` so the overlay is included.
- The technique cards stay on the canvas because they handle drag and drop.
- Some spill `sequenceVideos` and `hintVideo` entries are still placeholder images.

## More documentation

See [`pt2Context.md`](./pt2Context.md) for game design, the content flow, and the art-direction notes.
