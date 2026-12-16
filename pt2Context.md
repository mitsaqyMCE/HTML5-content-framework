# COPILOT_CONTEXT.md

# Project
Separation Techniques Simulation
Part 2: Lab Spill Alert

# Purpose

This document provides implementation context for GitHub Copilot / VS Code AI assistance.

The goal is to develop a functional prototype for Part 2 (Apply Section) of the Separation Techniques simulation using placeholder assets.

Graphics, audio and final animations will be provided later by external vendors.

Current objective:
- Build complete gameplay flow.
- Implement interaction logic.
- Implement answer validation.
- Implement timer system.
- Support placeholder assets.
- Create reusable architecture.

## HTML overlays

### Architecture (framework vs project layer)

| Layer | File | Responsibility |
|---|---|---|
| Framework | `plugins/fx.js` | Canvas renderer, tweens, input. Skips `renderMode: "html"` items when drawing and hit-testing; resolves atlas textures (`fx.resolveTexture`, `fx.textureAtlases`). |
| Framework | `plugins/setup.js` → `HtmlOverlay` | Generic DOM mirror: creates/updates/disposes elements, aligns and scales them over the canvas, bridges button events, tooltips, injects structural CSS. |
| Framework | `plugins/setup.js` → `Setup` | Creates the overlay, calls `htmlOverlay.sync(fx.renderQ)` after `enterFrameHandler` each frame, `resize()` on window resize, `destroy()` on teardown. |
| Project | `data.js` | Which items opt in (`renderMode: "html"`), text, tooltips, `htmlContent` panels, atlases. |
| Project | `template.js` | Theme CSS (`PT2_OVERLAY_THEME_CSS`, registered with `HtmlOverlay.addStyles`), and `syncHtmlOverlayState()` which derives overlay visibility from canvas state (`overlayCovered`). |

`index.html` is unchanged from the canvas-only template: the overlay creates its
own container (inserted right after the canvas) and its own `<style>` elements.
To reuse in another project, copy `fx.js`/`setup.js`, mark items with
`renderMode: "html"`, and optionally register a theme with
`HtmlOverlay.addStyles("my-theme", css)`.

Per frame: `fx.step()` draws canvas items → `enterFrameHandler()` (game logic +
overlay state) → `HtmlOverlay.sync()` writes only changed DOM properties.
HTML buttons call the same `onOver/onOut/onDown/onUp/onClick` handlers that
`fx.makeAsButton` installs, so `clickHandler` runs once per activation for both
mouse and keyboard (native `<button>` gives Tab, Shift+Tab, Enter, Space).

### Usage

Scene items remain canvas-rendered by default. To opt in, set
`renderMode: "html"` on a text item, an `isButton` item, or a panel with
`htmlContent`. The opening objectives and instruction panels use declarative
headings, paragraphs and ordered lists in `data.js`; their background artwork is
decorative. Panel content is created when its render-queue item is added.
Substance labels and property text also use HTML. Map keys provide the DOM `id` and
`data-testid`; an explicit `id` overrides them. Buttons use `text` (or
`ariaLabel`) as their accessible name, and may specify `tooltip`, `disabled`,
or `enabled: false`. Text and other supported scene properties can still be
changed on the scene object; the overlay follows the render queue and tweens.

HTML is always above the canvas, although HTML items respect their render queue
order relative to one another. Hide HTML items when a later canvas modal covers
them (`visible: false` or `overlayCovered: true`), as the successful-process
screen does. The instruction and substance
overlays are hidden while the canvas techniques-details panel is open. The intro
has an HTML skip button; the activity's remaining canvas-only controls are not
keyboard accessible yet. HTML text is selectable and blocks canvas input beneath
its bounds. Click the uncovered part of a substance panel to dismiss it. During
technique dragging, HTML overlays temporarily pass pointer events through to the
canvas. Sprite backgrounds support vertical frame sheets and named atlas regions,
but not batch positions; canvas
text metrics and rotated clipping are approximations. For fullscreen, request it
on `document.documentElement` (the overlay is a sibling of the canvas, so a
fullscreen canvas alone would hide it). Overlay support requires
`ResizeObserver`. The dependency-free browser smoke test is available at
`tests/html-overlay.html` when the project is served over HTTP.

### Changing artwork and texture regions

Edit `data.js` to change the `image` of `spill1`, `spill2`, or `spill3`, or the
text and image of their corresponding `spill1Label`, `spill2Label`, or
`spill3Label`. The labels select the same spill as the pictures and are
automatically disabled after completion. `images/popupPanel.png` is the popup
background.

Designer text stays in `data.js`: edit the `text` of `spill1Label`,
`spill2Label`, and `spill3Label` without renaming their scene keys. Material
hint titles and lines come from `gCustom.substances[*].name` and `.texts`.
The `substanceProperty*` scene entries control their padded illustration/text
layout; the four lines are sized for the existing copy. Longer replacement
copy may require adjusting those text boxes.

The `stepsPanel` and `techniquesPanel` entries set the two activity container
images. `gCustom.dropArea` sets the drop-card image, dimensions and step-label
font; `gCustom.dropAreaIcon` sets the decorative icon image and dimensions.
Step labels remain selectable, while the icons do not intercept input.
The techniques container reserves a separate header row and equal card gaps,
including room for the existing rollover enlargement. Gold activity controls
and material labels use navy text to match the blue illustrated panels and
remain readable across the existing normal, hover and selected sprite frames.

`gTextureAtlases` maps names to source-image pixel rectangles. For example,
the existing `decorations` atlas contains `atom`, `flask`, `moleculeLeft`,
`moleculeRight`, `yellowRays`, `blueRays`, `bubbles`, and `sparkles`. To add a
region, enter its `x`, `y`, `w`, and `h` in pixels under `regions`, and keep the
atlas image's `width` and `height` in sync with the actual image. Use it on a
canvas or HTML scene item like this:

```js
{texture: {atlas: "decorations", region: "sparkles"}, x: 100, y: 100, w: 80, h: 80}
```

For HTML popup decorations, edit `gPopupDecorations` or
`gObjectiveDecorations`; their `x`, `y`, `w`, and `h` are percentages of the
panel, not source-image pixels. Decorations are decorative for screen readers
and do not intercept clicks. Atlas regions cannot be combined with sprite
`frames`. If changing a scene item's texture at runtime, re-add it to the
render queue to load the new image and region.

Run the activity from a local HTTP server (for example,
`python -m http.server`), rather than relying on `file://` media access.
The configured spill process and hint assets are currently placeholder images;
`sequenceVideos` and `hintVideo` can instead point to video files. Skipping the
completion video shows its last frame only when the server supports HTTP range
requests (e.g. VS Code Live Server); otherwise it stays on the current frame.

---

# Learning Objective

Students apply knowledge of separation techniques to determine the correct sequence of techniques needed to recover substances from laboratory spills.

Available techniques:

- Magnetic Attraction
- Filtration
- Evaporation
- Distillation

---

# High-Level Game Flow

Intro Animation 2

→ Lesson Objective Screen
→ Main Menu
→ Spill Activity
→ Success / Timeout
→ Back to Main Menu
→ Repeat for remaining spills
→ Ending
→ Summary

---

# Main Menu

Display:

- Messy laboratory background
- Damaged environment
- Flickering light
- Three spill hotspots

Selectable spills:

Spill 1
Spill 2
Spill 3

When clicked:

navigate to Spill Activity screen

---

# Completion Rules

A spill is considered completed when:

- Correct answer sequence entered
- Success video played

Completed spills cannot be replayed unless game restarted.

Player may return to incomplete spills.

When all spills completed:

Go to Ending screen.

---

# Spill Data Model

Use a JSON-driven structure.

Example:

{
  id: "spill1",
  title: "Spill 1",
  substances: [...],
  validSequences: [...]
}

---

# Substance Property Popups

Each substance label is clickable.

Shows modal:

Example:

Steel Clips

- Magnetic ✔
- Soluble in water ✘
- Soluble in ethanol ✘

Must support:

- Title
- Property list
- Close button

---

# Hint System

Hint button opens modal.

Displays Separation Techniques Summary chart.

Implementation Phase:

Use placeholder image.

Final asset supplied later.

---

# Available Techniques

Technique cards draggable:

- Magnetic Attraction
- Filtration
- Evaporation
- Distillation

Preferred implementation:

HTML5 Drag & Drop

or

Custom pointer-based drag system.

Technique cards must be reusable components.

---

# Answer Slots

Spill 1:
2 slots

Spill 2:
3 slots

Spill 3:
3 slots

Slots accept one technique each.

---

# Answer Validation Logic

Validate after Submit.

Cases:

## All Correct

- Green tick
- Success audio
- Voiceover message

"You've nailed it, Agent!"

- Show success video placeholder
- Enable Next button

## Partially Correct

- Correct techniques remain
- Incorrect techniques reset

Show:

"Not quite right. We are running out of time, Agent."

Attempt counter += 1

After 2 incorrect attempts:

Glow:
- Substance Labels
- Hint Button

---

# Timer System

Each spill:

2 minutes

Display countdown timer.

Format:

MM:SS

Upon timeout:

- Fail audio
- Voiceover

"We've missed this, Agent. Let's move on."

Show Next button.

If more spills remain:
return Main Menu

Otherwise:
go Ending

---

# Spill Definitions

################################################
# SPILL 1
################################################

Name:
Chalk + Salt

Substances:

- Chalk
- Salt

Valid Sequences:

1.
Filtration
→ Evaporation

2.
Filtration
→ Distillation

Reasoning:

Salt dissolves in water.
Chalk remains insoluble.

Filter first.

Then either:

- Evaporate water
or
- Distill water

################################################
# SPILL 2
################################################

Name:
Chalk + Iron Sulfate Solution + Steel Clips

Substances:

- Chalk
- Iron Sulfate Solution
- Steel Clips

Valid Sequences:

1.
Magnetic Attraction
→ Filtration
→ Evaporation

2.
Magnetic Attraction
→ Filtration
→ Distillation

3.
Filtration
→ Magnetic Attraction
→ Evaporation

4.
Filtration
→ Magnetic Attraction
→ Distillation

################################################
# SPILL 3
################################################

Name:
Iron Sulfate Solution + Chalk + Steel Clips + Water + Ethanol

Substances:

- Iron Sulfate Solution
- Chalk
- Steel Clips
- Water
- Ethanol

Only Valid Sequence:

Magnetic Attraction
→ Filtration
→ Distillation

This is the hardest challenge.

---

# Substance Database

{
  "steel_clips": {
    "magnetic": true,
    "waterSoluble": false,
    "ethanolSoluble": false
  },

  "salt": {
    "magnetic": false,
    "waterSoluble": true,
    "ethanolSoluble": false
  },

  "chalk": {
    "magnetic": false,
    "waterSoluble": false,
    "ethanolSoluble": false
  },

  "iron_sulfate": {
    "magnetic": false,
    "waterSoluble": true,
    "ethanolSoluble": false
  },

  "water": {
    "magnetic": false,
    "ethanolSoluble": true,
    "boilingPoint": 100
  },

  "ethanol": {
    "magnetic": false,
    "waterSoluble": true,
    "boilingPoint": 78
  }
}

---

# Screen Components

Recommended Components

MainMenu

SpillActivity

TechniqueCard

DropZone

Timer

HintModal

PropertyModal

FeedbackToast

ResultScreen

EndingScreen

SummaryScreen

---

# Suggested Architecture

src/

  data/

    spills.json
    substances.json

  screens/

    MainMenu.js
    SpillActivity.js
    Ending.js
    Summary.js

  components/

    TechniqueCard.js
    DropZone.js
    Timer.js
    Modal.js

  logic/

    validator.js
    timer.js
    gameState.js

  assets/

    placeholders/

---

# Validation Behaviour

Order matters.

Example:

Spill 3

Correct:

Magnetic Attraction
→ Filtration
→ Distillation

Incorrect:

Filtration
→ Magnetic Attraction
→ Distillation

Must fail validation.

---

# State Model

Track:

completedSpills

attemptCount

timerRemaining

currentSpill

gameCompleted

Example:

{
  completedSpills: [],
  currentSpill: null,
  gameCompleted: false
}

---

# Prototype Scope

For first delivery:

Implement:

✔ Navigation

✔ Drag and drop

✔ Validation

✔ Hints

✔ Property popups

✔ Timer

✔ Success / Failure states

✔ Placeholder images

Can defer:

✘ Final artwork

✘ Final animations

✘ VO

✘ Final video assets

Use placeholders for all pending assets.

---

# Key Requirement

Build the gameplay engine so future projects can reuse:

- Drag/drop question flows
- Multi-stage validation
- Hint system
- Timer framework
- Modal framework

The architecture should be generic and reusable.