---
name: storyboard-studio
description: Create a complete video storyboard end-to-end — from a one-line concept to a Swiss-design HTML deliverable with cover, hero profile, props, locations, and 5–15 scene cards including VEO 3.1 and Kling 3.0 prompts per shot. The skill handles character/prop/location generation on white backgrounds, keeps the same character consistent across every scene by attaching the hero portrait as a reference image, writes scene-by-scene VEO and Kling prompts using proven formulas, and assembles a print-ready HTML you can export as PDF via browser print. Use when the user wants to plan or produce a video, reel, ad, or short film and needs a real deliverable — not just one-off images.
allowed-tools: Read, Write, Edit, Bash, Glob, AskUserQuestion
---

# Storyboard Studio

Full video storyboard production pipeline — **one concept in, a client-ready storyboard out.**

Built on top of Gemini 3 Pro (image generation) and the VEO 3.1 + Kling 3.0 prompt formulas. Designed for non-coders who want to produce real video briefs.

---

## What this skill produces

For each project, in a folder the user specifies:

```
<project-folder>/
├── SCRIPT.md                      # Scene table + 3-act arc + style bible
├── SCENE_PROMPTS.md               # All VEO 3.1 + Kling 3.0 prompts, one section per scene
├── STORYBOARD_PRESENTATION.html   # Swiss-design HTML with all visuals + prompts
├── actors/hero_reference.png      # Hero portrait (locked reference)
├── props/*.png                    # Props isolated on white
├── locations/*.png                # Location establishing shots
└── horizontal_16x9/scene_NN.png   # One scene image per shot
```

Open the HTML in any browser → `Ctrl+P` / `Cmd+P` → **Save as PDF**. That's the deliverable.

---

## Prerequisites

- `GEMINI_API_KEY` in env (install Day 1 / `nano-banano-pro` skill first — same key)
- Node.js + `@google/genai` package installed in the skill folder
- A project folder where assets will be saved

Install SDK once:
```bash
npm install @google/genai --prefix ~/.claude/skills/storyboard-studio
```

---

## The run

**Phase 0 — Intake (the only interactive phase).** Ask the user these questions in one compact pass:

1. **Involvement mode:**
   - `Auto` — AI generates hero, props, locations from scratch (default)
   - `Guided` — user drops images into `<project>/inputs/` (photos, logos, products). AI inventories them and generates only what's missing.
   - `Reference` — use ONLY uploaded inputs, generate nothing new
2. **Project brief** — concept (1–2 sentences), client/brand, platform (IG Reel / YouTube / TikTok / film), duration in seconds, tone (funny / serious / inspirational / calm…), language (English / Hebrew / both).
3. **Shot math** — default average shot length based on platform:
   - Reel / TikTok: 4–5 sec
   - YouTube Short: 5–6 sec
   - Cinematic narrative: 6–8 sec
   - Compute `shots = round(duration / avg_shot)`. Confirm with user.
4. **Character(s)** — brief description (age, gender, look, costume, energy). If Guided/Reference, check `<project>/inputs/` for uploaded portraits.
5. **Must-includes** — specific props, logos, locations, or beats the user insists on.
6. **Output prefs** — aspect ratios (16:9 / 9:16 / both), PDF opt-in reminder (browser print), Excel opt-in (default no).

Pause here for user confirmation. After that, run the rest autonomously.

**Phase 1 — Asset generation.** In order:

1. **Hero portrait** (`actors/hero_reference.png`). Full body, isolated on pure white, photorealistic, 85mm lens feel, 3:4 aspect, 2K. Use the exact character description from Phase 0 — this description will be reused verbatim in every scene prompt, so make it precise.
2. **Props** — each isolated on pure white (`props/<name>.png`, 1:1, 2K). Generate only props the scenes need. If Guided mode, check `inputs/` first — only generate what's missing.
3. **Locations** — establishing shots of each location (`locations/<name>.png`, 16:9, 2K). No people in these.

If Reference mode, skip generation and just inventory `inputs/`.

**Phase 2 — Script.** Write `SCRIPT.md` with:
- Project meta (platform, duration, shots, tone, language)
- Hero block (full description, reference path)
- Props + Locations lists
- Scene table (number, title, duration, location, action, camera, dialogue)
- Three-act structure
- Style bible (lighting, grading, film stock feel, lens feel)

**Phase 3 — Scene images.** For each scene:
- Compose prompt = hero description (verbatim) + scene action + location match + prop usage + style bible
- Attach references as inline images: hero portrait + relevant location + relevant props
- Generate at 16:9, 2K
- If user opted in to vertical, also generate 9:16 using the horizontal as an additional reference

Rate limit: 2-second delay between calls. Retry logic: 3 attempts with 5-second backoff.

**Phase 4 — Prompts.** Write `SCENE_PROMPTS.md` with VEO 3.1 and Kling 3.0 prompts per scene.

**VEO 3.1 formula** (5 parts):
```
[Cinematography] + [Subject — verbatim hero description] + [Action]
+ [Context — location + time of day] + [Style & ambiance]
+ SFX: ... + Ambient: ...
```

**Kling 3.0 structure** (5 layers):
```
[Scene / environment]
[Character A: full description] (character label consistent across all scenes)
Shot 1 (0–Xs): [camera] [action + micro-motions]
Shot 2 (X–Ys): [camera] [action + dialogue if any]
Ambient: ... SFX: ...
Style: ...
Negative: no morphing clothes, stable facial features, no warped hands, [scene-specific]
```

**Phase 5 — Assembly.** Render `STORYBOARD_PRESENTATION.html` from the template at `templates/presentation.html` with substitutions for: project meta, hero, props/locations grid, and one scene card per shot containing the scene image + VEO/Kling prompts.

---

## Production rules (the craft knowledge that makes output good)

1. **Character description must be identical across every scene prompt.** Define once in Phase 0, store as a constant, paste verbatim. Any drift and the character face starts morphing.
2. **Attach the hero portrait as a reference image** on every scene generation. Text alone isn't enough for consistency — Gemini needs the visual.
3. **Also attach location + relevant props** as references per scene. The model anchors to them.
4. **NIGHTTIME in CAPS** when the video is at night — repeat in every scene prompt. Same for GOLDEN HOUR, DAWN. Caps trigger stronger priors.
5. **No ellipsis or em-dash in dialogue** — these cause garbled audio output in VEO. Use commas and periods.
6. **Props on white backgrounds first.** Generate isolated props before scenes — makes them referenceable and consistent.
7. **Negative prompts on Kling only** — include "no morphing clothes, stable facial features, no warped hands, no distorted objects" on every scene.
8. **Micro-motions on Kling** — add breathing, blinking, fabric sway, steam, hair shifting. Prevents static lifeless output.
9. **Describe humor/emotion through action**, not by telling the model "be funny/sad."
10. **Rate limit Gemini** — 2-second delays between calls, 3-retry backoff on failures.

---

## PDF export (no puppeteer dependency)

The HTML template includes proper `@media print` CSS:
- `page-break-inside: avoid` on scene cards
- `@page { size: A4; margin: 0 }`
- Hides dev-only elements

Tell the user: **open the HTML in Chrome/Safari, press `Ctrl+P` / `Cmd+P`, choose "Save as PDF"**. That's the entire PDF workflow. No extra install.

---

## CLI runner

The skill ships a runner at `~/.claude/skills/storyboard-studio/generate.mjs`:

```bash
node ~/.claude/skills/storyboard-studio/generate.mjs \
  --project ./my-reel-storyboard \
  --phase hero|props|locations|scenes|assemble|all
```

Phases can run individually (for iteration on one asset without redoing everything) or `--phase all` for the full pipeline after Phase 0 intake is logged in `<project>/brief.json`.

See `README.md` for full CLI and usage examples.

---

## When this skill is the right tool

- User wants a **real deliverable** — an HTML/PDF they can send to a client or a collaborator
- User wants **consistent characters across scenes** — this is the hard thing, and the skill solves it with the hero-portrait reference approach
- User wants **dual VEO + Kling prompts** ready to paste into the actual video models

If they just want a single test image or a one-off video, use `nano-banano-pro` or `fal-ai-video-generation` directly instead.
