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