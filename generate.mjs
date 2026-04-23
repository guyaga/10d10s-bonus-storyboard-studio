#!/usr/bin/env node
// Storyboard Studio — phased runner
// Usage:
//   node generate.mjs --project <folder> --phase hero|props|locations|scenes|assemble|all
//
// Expects <project>/brief.json with the full project brief after Phase 0 intake.
// brief.json schema:
// {
//   "project": "Solopreneur Day",
//   "client": "personal",
//   "platform": "IG Reel",
//   "duration_seconds": 50,
//   "shot_count": 10,
//   "avg_shot_seconds": 5,
//   "tone": "aspirational-calm",
//   "language": "en",
//   "mode": "auto" | "guided" | "reference",
//   "aspect_ratios": ["16:9"] | ["16:9","9:16"],
//   "hero": {
//     "description": "...verbatim description reused in every scene prompt..."
//   },
//   "props": [ { "name": "coffee_mug", "prompt": "..." } ],
//   "locations": [ { "name": "rooftop", "prompt": "..." } ],
//   "scenes": [
//     {
//       "n": 1, "title": "...", "duration": "5s", "location": "rooftop",
//       "action": "...", "camera": "...", "props": ["coffee_mug"],
//       "veo_prompt": "...", "kling_prompt": "...",
//       "scene_prompt": "...",        // for image gen
//       "refs": ["actors/hero_reference.png","locations/rooftop.png","props/coffee_mug.png"]
//     }
//   ]
// }

import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
let GoogleGenAI;
try {
  ({ GoogleGenAI } = require("@google/genai"));
} catch {
  console.error("Error: @google/genai not installed.");
  console.error("Run: npm install @google/genai --prefix ~/.claude/skills/storyboard-studio");
  process.exit(1);
}

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const next = () => argv[++i];
    if (a === "--project") args.project = next();
    else if (a === "--phase") args.phase = next();
    else if (a === "-h" || a === "--help") args.help = true;
  }
  return args;
}

function help() {
  console.log(`Storyboard Studio runner

Usage:
  node generate.mjs --project <folder> --phase <phase>

Phases:
  hero       Generate hero_reference.png from brief.json
  props      Generate all props (or skip if reference mode)
  locations  Generate all location establishing shots
  scenes     Generate all scene images using hero+location+prop refs
  assemble   Render SCRIPT.md + SCENE_PROMPTS.md + STORYBOARD_PRESENTATION.html
  all        Run hero -> props -> locations -> scenes -> assemble
`);
}

async function genImage(ai, prompt, refs, aspect, outPath) {
  const contents = [{ text: prompt }];
  for (const r of refs || []) {
    const data = fs.readFileSync(r);
    contents.push({ inlineData: { mimeType: "image/png", data: data.toString("base64") } });
  }
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const resp = await ai.models.generateContent({
        model: "gemini-3-pro-image-preview",
        contents,
        config: { responseModalities: ["TEXT", "IMAGE"], imageConfig: { aspectRatio: aspect, imageSize: "2K" } },
      });
      for (const p of resp.candidates[0].content.parts) {
        if (p.inlineData) {
          fs.writeFileSync(outPath, Buffer.from(p.inlineData.data, "base64"));
          console.log(`  OK  ${path.basename(outPath)}`);
          return true;
        }
      }
    } catch (err) {
      console.log(`  ERR ${path.basename(outPath)} (${attempt}): ${String(err.message || err).slice(0, 120)}`);
      if (attempt < 3) await new Promise((r) => setTimeout(r, 5000));
    }
  }
  return false;
}

function loadBrief(project) {
  const briefPath = path.join(project, "brief.json");
  if (!fs.existsSync(briefPath)) {
    console.error(`Missing ${briefPath}`);
    console.error("Run Phase 0 (intake) first — ask Claude to create brief.json from the user's answers.");
    process.exit(1);
  }
  return JSON.parse(fs.readFileSync(briefPath, "utf8"));
}

function mkdirs(project) {
  for (const d of ["actors", "props", "locations", "horizontal_16x9", "vertical_9x16", "inputs"]) {
    fs.mkdirSync(path.join(project, d), { recursive: true });
  }
}

async function phaseHero(ai, project, brief) {
  console.log("Phase 1a: Hero");
  if (brief.mode === "reference") {
    const uploaded = fs.readdirSync(path.join(project, "inputs")).filter((f) => /^hero.*\.(png|jpg|jpeg|webp)$/i.test(f));
    if (uploaded[0]) {
      fs.copyFileSync(path.join(project, "inputs", uploaded[0]), path.join(project, "actors/hero_reference.png"));
      console.log(`  OK  hero_reference.png (copied from inputs/${uploaded[0]})`);
      return;
    }
  }
  const prompt = `Full-body portrait of ${brief.hero.description} isolated on pure white seamless background (#FFFFFF), clean character reference shot for storyboard consistency. Full body head to toe, centered, no shadows, even frontal studio lighting, 85mm portrait lens feel, deep focus, natural skin tones. Photorealistic, not glossy. 2K.`;
  await genImage(ai, prompt, [], "3:4", path.join(project, "actors/hero_reference.png"));
}

async function phaseProps(ai, project, brief) {
  console.log("Phase 1b: Props");
  for (const p of brief.props || []) {
    const out = path.join(project, `props/${p.name}.png`);
    if (brief.mode === "reference" && fs.existsSync(out)) {
      console.log(`  SKIP ${p.name} (reference mode, already present)`);
      continue;
    }
    await genImage(ai, p.prompt, [], "1:1", out);
    await new Promise((r) => setTimeout(r, 2000));
  }
}

async function phaseLocations(ai, project, brief) {
  console.log("Phase 1c: Locations");
  for (const l of brief.locations || []) {
    const out = path.join(project, `locations/${l.name}.png`);
    if (brief.mode === "reference" && fs.existsSync(out)) {
      console.log(`  SKIP ${l.name} (reference mode)`);
      continue;
    }
    await genImage(ai, l.prompt, [], "16:9", out);
    await new Promise((r) => setTimeout(r, 2000));
  }
}

async function phaseScenes(ai, project, brief) {
  console.log("Phase 3: Scenes");
  for (const s of brief.scenes || []) {
    const refs = (s.refs || []).map((r) => path.join(project, r));
    const out = path.join(project, `horizontal_16x9/scene_${String(s.n).padStart(2, "0")}.png`);
    await genImage(ai, s.scene_prompt, refs, "16:9", out);
    await new Promise((r) => setTimeout(r, 2000));
    if ((brief.aspect_ratios || []).includes("9:16")) {
      const vOut = path.join(project, `vertical_9x16/scene_${String(s.n).padStart(2, "0")}.png`);
      const vRefs = [...refs, out]; // horizontal as additional ref
      const vPrompt = `${s.scene_prompt}\n\nVertical portrait composition (9:16 aspect ratio). Show full body of the character when possible.`;
      await genImage(ai, vPrompt, vRefs, "9:16", vOut);
      await new Promise((r) => setTimeout(r, 2000));
    }
  }
}

function renderScript(project, brief) {
  const propsList = (brief.props || []).map((p) => `- \`${p.name}.png\``).join("\n") || "- _(none)_";
  const locsList = (brief.locations || []).map((l) => `- \`${l.name}.png\``).join("\n") || "- _(none)_";
  const sceneRows = (brief.scenes || []).map((s) =>
    `| ${s.n} | ${s.title} | ${s.duration} | ${s.location} | ${s.action.replace(/\|/g, "\\|")} | ${s.camera.replace(/\|/g, "\\|")} | ${s.dialogue || "—"} |`
  ).join("\n");
  const md = `# ${brief.project} — Storyboard

**Platform:** ${brief.platform}
**Duration:** ${brief.duration_seconds}s
**Shots:** ${brief.shot_count} × ${brief.avg_shot_seconds}s avg
**Language:** ${brief.language}
**Tone:** ${brief.tone}

## Character

${brief.hero.description}

*Reference:* \`actors/hero_reference.png\`

## Props

${propsList}

## Locations

${locsList}

## Scene Table

| # | Title | Duration | Location | Action | Camera | Dialogue |
|---|-------|----------|----------|--------|--------|----------|
${sceneRows}
`;
  fs.writeFileSync(path.join(project, "SCRIPT.md"), md);
  console.log("  OK  SCRIPT.md");
}

function renderPrompts(project, brief) {
  let md = `# Scene Prompts — VEO 3.1 & Kling 3.0\n\n**Hero** (reused verbatim in every prompt):\n> ${brief.hero.description}\n\n---\n\n`;
  for (const s of brief.scenes || []) {
    md += `## Scene ${s.n} — ${s.title} (${s.duration}, ${s.location})\n\n`;
    md += `**VEO 3.1:**\n\n> ${s.veo_prompt}\n\n`;
    md += `**Kling 3.0:**\n\n> ${s.kling_prompt.replace(/\n/g, "\n> ")}\n\n---\n\n`;
  }
  fs.writeFileSync(path.join(project, "SCENE_PROMPTS.md"), md);
  console.log("  OK  SCENE_PROMPTS.md");
}

function renderHTML(project, brief) {
  const tplPath = path.join(path.dirname(new URL(import.meta.url).pathname.replace(/^\//, "")), "templates", "presentation.html");
  let tpl = fs.readFileSync(tplPath, "utf8");

  // Props grid
  const propsHTML = (brief.props || []).map((p, i) => `
    <div class="asset-card">
      <div class="asset-img"><img src="props/${p.name}.png" alt="${p.name}"></div>
      <div class="asset-info"><div class="label">Prop ${String(i + 1).padStart(2, "0")}</div><div class="name">${p.name.replace(/_/g, " ")}</div></div>
    </div>`).join("");

  // Locations grid
  const locsHTML = (brief.locations || []).map((l, i) => `
    <div class="location-card"><div class="location-img"><img src="locations/${l.name}.png" alt="${l.name}"></div>
      <div class="info"><div class="label">Location ${String(i + 1).padStart(2, "0")}</div><div class="name">${l.name.replace(/_/g, " ")}</div></div></div>`).join("");

  // Scene cards
  const scenesHTML = (brief.scenes || []).map((s) => {
    const propsLabel = (s.props || []).length ? s.props.join(", ") : "—";
    return `
  <div class="scene">
    <div>
      <div class="scene-image">
        <img src="horizontal_16x9/scene_${String(s.n).padStart(2, "0")}.png" alt="Scene ${s.n}">
        <div class="scene-header"><span class="scene-num">${String(s.n).padStart(2, "0")}</span><span class="scene-duration">${s.duration}</span></div>
      </div>
      <div class="prompt-box" style="margin-top:16px;"><div class="prompt-label">VEO 3.1 · Scene ${String(s.n).padStart(2, "0")}</div><pre>${escapeHTML(s.veo_prompt)}</pre></div>
      <div class="prompt-box"><div class="prompt-label">Kling 3.0 · Scene ${String(s.n).padStart(2, "0")}</div><pre>${escapeHTML(s.kling_prompt)}</pre></div>
    </div>
    <div class="scene-details">
      <h3>${s.title}</h3>
      <span class="location-tag">${s.location}</span>
      <dl class="scene-meta">
        <dt>Camera</dt><dd>${s.camera}</dd>
        <dt>Props</dt><dd>${propsLabel}</dd>
        <dt>Duration</dt><dd>${s.duration}</dd>
      </dl>
      <p class="action">${s.action}</p>
    </div>
  </div>`;
  }).join("");

  tpl = tpl
    .replace(/{{PROJECT_NAME}}/g, brief.project)
    .replace(/{{TAGLINE}}/g, brief.tagline || "")
    .replace(/{{PLATFORM}}/g, brief.platform)
    .replace(/{{DURATION}}/g, `~${brief.duration_seconds}s`)
    .replace(/{{SHOTS}}/g, `${brief.shot_count} × ${brief.avg_shot_seconds}s`)
    .replace(/{{TONE}}/g, brief.tone)
    .replace(/{{HERO_DESCRIPTION}}/g, escapeHTML(brief.hero.description))
    .replace(/{{CONCEPT}}/g, brief.concept || "")
    .replace(/{{PROPS_GRID}}/g, propsHTML)
    .replace(/{{LOCATIONS_GRID}}/g, locsHTML)
    .replace(/{{SCENE_CARDS}}/g, scenesHTML);

  fs.writeFileSync(path.join(project, "STORYBOARD_PRESENTATION.html"), tpl);
  console.log("  OK  STORYBOARD_PRESENTATION.html");
}

function escapeHTML(s) {
  return String(s || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

async function phaseAssemble(project, brief) {
  console.log("Phase 5: Assemble");
  renderScript(project, brief);
  renderPrompts(project, brief);
  renderHTML(project, brief);
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help || !args.project || !args.phase) {
    help();
    process.exit(args.help ? 0 : 1);
  }
  if (!process.env.GEMINI_API_KEY) {
    console.error("Error: GEMINI_API_KEY not set.");
    process.exit(1);
  }
  const project = path.resolve(args.project);
  mkdirs(project);
  const brief = loadBrief(project);
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

  const run = args.phase;
  if (run === "hero" || run === "all") await phaseHero(ai, project, brief);
  if (run === "props" || run === "all") await phaseProps(ai, project, brief);
  if (run === "locations" || run === "all") await phaseLocations(ai, project, brief);
  if (run === "scenes" || run === "all") await phaseScenes(ai, project, brief);
  if (run === "assemble" || run === "all") await phaseAssemble(project, brief);

  console.log(`\nDone. Output: ${project}`);
  console.log(`Open: ${path.join(project, "STORYBOARD_PRESENTATION.html")}`);
}

main().catch((err) => {
  console.error("Fatal:", err.message || err);
  process.exit(1);
});
