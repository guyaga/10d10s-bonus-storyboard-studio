# 🎬 Bonus: Storyboard Studio

> **10 Days 10 Skills — course bonus**
> A full video storyboard pipeline — from a one-line concept to a client-ready HTML/PDF deliverable.

![Cover](cover.jpg)

Turn any video idea into a complete storyboard: hero character + props + locations + 5–15 scene images with **character consistency locked across every shot**, plus VEO 3.1 and Kling 3.0 prompts ready to paste into the real video models.

---

## What you get from one run

For every project, in a folder you specify:

```
<project>/
├── SCRIPT.md                      # Scene table + tone + style bible
├── SCENE_PROMPTS.md               # All VEO 3.1 + Kling 3.0 prompts
├── STORYBOARD_PRESENTATION.html   # Swiss-design deliverable
├── actors/hero_reference.png      # Hero portrait (locked reference)
├── props/*.png                    # Props isolated on white
├── locations/*.png                # Location establishing shots
└── horizontal_16x9/scene_NN.png   # One image per shot
```

Open the HTML → `Ctrl+P` / `Cmd+P` → **Save as PDF**. Send to the client.

---

## ⚠️ Prerequisite

This bonus requires **Day 1 (Image Generation)** to be installed first, since it uses the same `GEMINI_API_KEY` environment variable. If you've finished Day 1, you already have everything you need.

No separate API key. No separate billing.

---

## 💰 Pricing

A typical run (10 scenes, 3 props, 5 locations, 1 hero in 16:9 at 2K) costs **~$3–5** in Gemini 3 Pro API calls. Roughly:

| Step | Images | Approx cost |
|---|---|---|
| Hero portrait | 1 × 2K | $0.24 |
| Props | ~3 × 2K | $0.72 |
| Locations | ~5 × 2K | $1.20 |
| Scene images (16:9) | ~10 × 2K | $2.40 |
| **Total** | **~19 images** | **~$4.50** |

Add `~$2.40` if you also generate vertical 9:16 scene versions.

---

## 🚀 Install

Paste this prompt into Claude Code:

```
Install the storyboard-studio skill from https://github.com/guyaga/10d10s-bonus-storyboard-studio and run `npm install @google/genai --prefix ~/.claude/skills/storyboard-studio` to install the SDK.
```

Claude will clone the repo, install the SDK, and you're ready.

---

## ✏️ How to use it

Just ask Claude naturally. For example:

> "Use storyboard-studio to plan a 45-second Instagram Reel about a baker opening her Jerusalem bakery at dawn. Auto mode. Save to ./bakery-reel/."

Claude will:

1. **Phase 0 — Intake (interactive).** Confirms your answers: duration, shot count (computed from duration / avg shot length), character description, tone, language. Creates a `brief.json`.
2. **Phase 1 — Asset generation (autonomous).** Generates hero portrait on white, props on white, location establishing shots. All saved to their folders.
3. **Phase 2 — Script.** Writes `SCRIPT.md` with scene table and style bible.
4. **Phase 3 — Scene images.** Generates one image per shot, with the hero portrait + location + relevant props attached as reference images. This is what makes the character look the same in every shot.
5. **Phase 4 — Prompts.** Writes `SCENE_PROMPTS.md` with VEO 3.1 (5-part formula) and Kling 3.0 (5-layer structure) prompts for every shot.
6. **Phase 5 — Assembly.** Renders the Swiss-design HTML deliverable.

End-to-end: ~15 minutes for a 10-shot storyboard.

---

## 🎨 Three involvement modes

| Mode | When to use | How it works |
|---|---|---|
| **Auto** | Starting from a concept, no assets yet | AI generates hero, props, locations. You confirm the brief, then it runs. |
| **Guided** (default) | You have a logo, a product photo, or 1–2 reference images | Drop files into `<project>/inputs/`. Skill inventories them and generates only what's missing. |
| **Reference** | You want to use ONLY your assets — no generation | Drop your hero photo + props + locations in `inputs/`. Skill composes scenes using only your images. |

---

## 🧠 Why character consistency works

The hard problem in AI storyboards is keeping the character's face the same across 10 different shots. This skill solves it three ways:

1. **Hero portrait on white background** — generated once, locked as the character reference.
2. **Verbatim description reuse** — the exact same text description is pasted into every scene prompt.
3. **Reference image attachment** — the hero portrait is attached to every scene generation as a visual reference. Gemini matches the face, hair, clothing, proportions.

Plus location + prop references per scene, so those stay consistent too.

---

## 📄 PDF export

The HTML template includes proper print CSS (`@media print`, `page-break-inside: avoid`, `@page { size: A4 }`).

To export PDF: open the HTML in Chrome/Safari/Edge, press `Ctrl+P` / `Cmd+P`, choose **Save as PDF**. That's it. No puppeteer, no extra install.

---

## 🔧 CLI (advanced)

The skill ships a runner at `~/.claude/skills/storyboard-studio/generate.mjs`:

```bash
# Run a single phase (e.g. regenerate only the scenes after editing the script)
node ~/.claude/skills/storyboard-studio/generate.mjs --project ./my-reel --phase scenes

# Run everything from brief.json
node ~/.claude/skills/storyboard-studio/generate.mjs --project ./my-reel --phase all
```

Phases: `hero` | `props` | `locations` | `scenes` | `assemble` | `all`.

---

## 🛠️ Troubleshooting

| Problem | Fix |
|---|---|
| `GEMINI_API_KEY not set` | Run Day 1 setup first |
| `Cannot find module '@google/genai'` | `npm install @google/genai --prefix ~/.claude/skills/storyboard-studio` |
| Character face drifts between scenes | Make sure the hero portrait is attached as a reference in every scene call — check `brief.json` `scenes[].refs` includes `actors/hero_reference.png` |
| Scene generation fails with "fetch failed" | Transient Gemini network error — the skill retries 3× with 5-second backoff. If persistent, run just that scene: `--phase scenes` with the single scene in `brief.json` |
| HTML looks broken in print | Open it in Chrome for best print rendering. Safari works too. |

---

## 📚 Part of the 10 Days 10 Skills course

Full course: https://bestguy.ai/course/10-days-10-skills

Course hub (enrolled students): https://bestguy.ai/course/hub → **Bonuses** tab.
