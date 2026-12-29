#!/usr/bin/env node
// Storyboard Studio. One project.json describes the film. No packages needed, Node 18+.
//   node board.mjs <step> <project-folder> [--only id,id] [--redo] [--port 4173]
// Steps, in order:
//   check      read project.json, list problems, show what each step costs (free)
//   bank       make the reference bank: characters, places, props, products, each alone on a clean background
//              (a character with "refs" is cleaned up from the user's photos)           -> STOP: approval 1
//   approve <folder> bank "what the user said"
//   scenes     one picture per scene, built from the bank pictures it uses
//   models     recommend a video model per scene (--apply writes it into project.json)
//   page       write board/index.html: per scene the bank pictures used, scene picture, dialogue, main idea, video prompt
//   serve      open the board on http://localhost:4173 - comments are saved to <folder>/comments.json
//   comments   print the comments (--all includes resolved ones)
//   resolve <folder> <comment id> "what changed"
//   approve <folder> video "what the user said"                                      -> approval 2
//   handoff    write handoff.json + prompts/<scene>.txt for the video skills
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";

const argv = process.argv.slice(2), flag = (n) => argv.includes(n);
const opt = (n) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : undefined; };
const valued = new Set(["--only", "--port"]);
const words = argv.filter((a, i) => !a.startsWith("--") && !valued.has(argv[i - 1]));
const only = opt("--only") ? opt("--only").split(",") : null;
const step = words[0], dir = words[1] && path.resolve(words[1]);
const stop = (m) => { console.error(`Stopped: ${m}`); process.exit(1); };
if (!step || !dir) { console.log(fs.readFileSync(new URL(import.meta.url), "utf8").split("\n").slice(1, 18).map((l) => l.replace(/^\/\/ ?/, "")).join("\n")); process.exit(1); }
const file = path.join(dir, "project.json");
if (!fs.existsSync(file)) stop(`no project.json in ${dir}. See the example in the skill's SKILL.md.`);
const P = JSON.parse(fs.readFileSync(file, "utf8").replace(/^\uFEFF/, ""));
const save = () => fs.writeFileSync(file, JSON.stringify(P, null, 2));
const SKILLS = path.join(os.homedir(), ".claude", "skills");
const HERE = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"));

// keys: environment first, then .env next to this file or in the project folder
for (const f of [path.join(HERE, ".env"), path.join(dir, ".env")]) {
  if (!fs.existsSync(f)) continue;
  for (const line of fs.readFileSync(f, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]] && m[2] && !/your-|here$/.test(m[2])) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}

// ---------- video models: list price per second, cheapest provider, live Pika/fal quotes, 29.12.2026 ----------
// The video skill shows the live price before anything is paid; these are for planning.
const VIDEO = {
  "seedance-2.6": { skill: "seedance", min: 4, max: 30, price: { "720p": 0.27, "1080p": 0.69 }, good: "cinematic and product shots, action, camera moves" },
  "seedance-2.6-flash": { skill: "seedance", min: 4, max: 30, price: { "720p": 0.081, "1080p": 0.16 }, good: "cheap Seedance drafts" },
  "seedance-2.5": { skill: "seedance", min: 4, max: 30, price: { "480p": 0.1, "720p": 0.23, "1080p": 0.56 }, good: "480p Seedance drafts" },
  "happy-wan": { skill: "happy-wan", min: 2, max: 45, price: { "480p": 0.05, "720p": 0.1, "1080p": 0.2 }, good: "people talking, dialogue, long takes" },
  "kling-4.5": { skill: "kling", min: 3, max: 45, price: { "480p": 0.07, "1080p": 0.25 }, good: "first frame to last frame, anime" },
};
const IMAGE_COST = { "nano-banana-3": 0.04, "gpt-image-2.5": 0.06 }; // rough, per picture at the sizes used here
const imageModel = P.image_model || "nano-banana-3", res = P.resolution || "720p", aspect = P.aspect || "16:9";
const assets = P.assets || [], scenes = P.scenes || [], byId = Object.fromEntries(assets.map((a) => [a.id, a]));
const KINDS = ["character", "place", "prop", "product", "logo"];
const pic = (kind, id) => path.join(dir, kind === "scene" ? "scenes" : "bank", `${id}.png`);
const assetFile = (a) => (a.file ? path.resolve(dir, a.file) : pic("asset", a.id));
const modelOf = (s) => s.video_model || P.video_model || recommend(s).model;
const priceOf = (s) => { const m = VIDEO[modelOf(s)]; const r = m?.price[res] != null ? res : m && Object.keys(m.price)[0]; return { usd: m ? m.price[r] * s.seconds : NaN, res: r }; };
const usd = (n) => (Number.isFinite(n) ? `$${n.toFixed(2)}` : "unknown");

function recommend(s) {
  const text = `${s.picture || ""} ${s.main_idea || ""} ${P.style || ""}`.toLowerCase();
  if (s.end_picture || /\b(anime|manga|cel[- ]shad)/.test(text)) return { model: "kling-4.5", why: s.end_picture ? "it moves from a first frame to a last frame" : "anime look" };
  if ((s.dialogue || "").trim()) return { model: "happy-wan", why: "someone speaks on screen; it handles dialogue and lip-sync" };
  if (s.seconds > 30) return { model: "happy-wan", why: "longer than 30 seconds in one take" };
  return { model: "seedance-2.6", why: "cinematic picture and camera; draft with 2.6 Flash first" };
}

function problems() {
  const out = [], ids = new Set();
  if (!P.title) out.push("title is missing");
  if (!["16:9", "9:16", "1:1", "4:3", "3:4", "21:9"].includes(aspect)) out.push("aspect must be 16:9, 9:16, 1:1, 4:3, 3:4 or 21:9");
  if (!IMAGE_COST[imageModel]) out.push(`image_model must be ${Object.keys(IMAGE_COST).join(" or ")}`);
  for (const x of [...assets, ...scenes]) {
    if (!/^[a-z0-9][a-z0-9-]*$/.test(x.id || "")) out.push(`"${x.id}" is not a valid id (small letters, digits, dashes)`);
    if (ids.has(x.id)) out.push(`id "${x.id}" is used twice`); ids.add(x.id);
  }
  for (const a of assets) {
    if (!KINDS.includes(a.kind)) out.push(`${a.id}: kind must be ${KINDS.join(", ")}`);
    if (a.file && !fs.existsSync(assetFile(a))) out.push(`${a.id}: file not found: ${a.file}`);
    for (const r of a.refs || []) if (!fs.existsSync(path.resolve(dir, r))) out.push(`${a.id}: photo not found: ${r}`);
    if (!a.file && !a.look) out.push(`${a.id}: write its "look", or give a "file"`);
    if (a.kind === "logo" && !a.file) out.push(`${a.id}: a logo needs the real file, never a generated one`);
  }
  for (const s of scenes) {
    for (const u of s.uses || []) if (!byId[u]) out.push(`${s.id} uses "${u}", which is not in assets`);
    if (!(s.uses || []).length) out.push(`${s.id}: list the bank items it uses`);
    if ((s.uses || []).length > 5) out.push(`${s.id}: use 5 bank items or fewer`);
    if (!s.picture) out.push(`${s.id}: "picture" is missing`);
    if (!s.main_idea) out.push(`${s.id}: "main_idea" is missing (what this scene must do, in one line)`);
    const m = VIDEO[modelOf(s)];
    if (!m) out.push(`${s.id}: unknown video model ${modelOf(s)}. Known: ${Object.keys(VIDEO).join(", ")}`);
    else if (!(s.seconds >= m.min && s.seconds <= m.max)) out.push(`${s.id}: seconds must be ${m.min}-${m.max} for ${modelOf(s)}`);
  }
  for (const a of assets) if (!scenes.some((s) => (s.uses || []).includes(a.id))) out.push(`${a.id} is not used in any scene. Drop it, or use it`);
  return out;
}

// An approval covers exactly what the user saw. Change it and the approval no longer counts.
const stamp = (f) => (fs.existsSync(f) ? crypto.createHash("sha1").update(fs.readFileSync(f)).digest("hex").slice(0, 12) : "missing");
const seen = {
  bank: () => assets.map((a) => `${a.id}:${a.look || ""}:${stamp(assetFile(a))}`).join("|"),
  video: () => res + scenes.map((s) => `${s.id}:${s.seconds}:${modelOf(s)}:${s.video_prompt}:${s.dialogue || ""}:${s.narration || ""}:${stamp(pic("scene", s.id))}`).join("|"),
};
const approved = (what) => P.approved?.[what] && P.approved[what].seen === seen[what]();

// ---------- comments ----------
const commentsFile = path.join(dir, "comments.json");
const loadComments = () => (fs.existsSync(commentsFile) ? JSON.parse(fs.readFileSync(commentsFile, "utf8")) : []);
const saveComments = (c) => { const tmp = `${commentsFile}.tmp`; fs.writeFileSync(tmp, JSON.stringify(c, null, 2)); fs.renameSync(tmp, commentsFile); };
const FIELDS = ["script", "asset", "refs", "image", "dialogue", "narration", "idea", "prompt"];

// ---------- pictures ----------
const STYLE = P.style ? ` Look: ${P.style}` : "";
const BG = P.background || "plain light grey (#D9D9D9)";
const assetPrompt = (a) => ({
  character: (a.refs || []).length
    ? `Character reference sheet of the person in the photos, on one solid ${BG} background. Keep exactly their face, hair, skin, build and age. Three views of the same person: full body from the front, full body from the side, and a large close-up of the face with a neutral expression. ${a.look || ""} Remove the original background and any other people. Even, soft light. No text.`
    : `Character reference sheet on one solid ${BG} background. Exactly the same person three times: full body from the front, full body from the side, and a large close-up of the face with a neutral expression. ${a.look} Even, soft light. Same clothes, hair and proportions in all three views. No text, no other people, no furniture.`,
  place: `An empty location for a film, with no people and no animals. ${a.look} Wide view that shows the whole space and where the light comes from. No text unless described.`,
  prop: `One object alone, complete and centred, on a solid ${BG} background with a soft contact shadow. ${a.look || ""} No hands, no other objects, no text.`,
  product: `One product alone, complete and centred, on a solid ${BG} background with a soft contact shadow. Keep its exact shape, colours, label and markings. ${a.look || ""} No hands, no other objects.`,
}[a.kind] + STYLE);
const scenePrompt = (s) => `One film frame. ${s.picture}${s.camera ? ` Camera: ${s.camera}.` : ""} ` +
  s.uses.map((u, i) => `Image ${i + 1} is ${byId[u].name || u} (${byId[u].kind})${byId[u].kind === "character" ? ": keep the same face, hair, clothes and build, drawn once, not as a sheet" : byId[u].kind === "place" ? ": same room or street, same materials and light direction" : ": same shape, colours and markings"}.`).join(" ") +
  `${STYLE} Natural scale between people and objects. No captions, no borders, no split screen, no text.`;

const mime = (f) => ({ ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp" })[path.extname(f).toLowerCase()] || "image/png";
async function nanoBanana(prompt, ratio, refs, out) {
  const key = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
  if (!key) throw new Error("GEMINI_API_KEY is not set (https://aistudio.google.com/apikey)");
  const input = refs.map((f) => ({ type: "image", mime_type: mime(f), data: fs.readFileSync(f).toString("base64") }));
  input.push({ type: "text", text: prompt });
  const body = { model: "gemini-nano-banana-3", input, response_format: { type: "image", mime_type: "image/png", image_size: P.image_size || "1K", aspect_ratio: ratio }, generation_config: { thinking_level: "minimal" } };
  let j;
  for (let attempt = 1; ; attempt++) {
    const r = await fetch("https://generativelanguage.googleapis.com/v1beta/interactions", { method: "POST", headers: { "content-type": "application/json", "x-goog-api-key": key }, body: JSON.stringify(body), signal: AbortSignal.timeout(600000) });
    j = await r.json().catch(() => ({}));
    if (r.ok) break;
    if ([429, 500, 503].includes(r.status) && attempt < 4) { await new Promise((ok) => setTimeout(ok, 4000 * attempt)); continue; }
    throw new Error(`${r.status} ${JSON.stringify(j.error || j).slice(0, 300)}`);
  }
  const found = [];
  const walk = (o) => { if (!o || typeof o !== "object" || o.type === "thought") return; if (o.type === "image" && o.data) { found.push(o.data); return; } for (const v of Object.values(o)) walk(v); };
  walk(j.steps || j.outputs || j);
  if (!found.length) throw new Error(`no image came back: ${JSON.stringify(j).slice(0, 200)}`);
  fs.writeFileSync(out, Buffer.from(found[found.length - 1], "base64"));
}
async function gptImage(prompt, ratio, refs, out) {
  const key = process.env.OPENAI_API_KEY;
  if (!key) throw new Error("OPENAI_API_KEY is not set (https://platform.openai.com/api-keys)");
  const size = { "16:9": "1536x1024", "21:9": "1536x1024", "4:3": "1536x1024", "9:16": "1024x1536", "3:4": "1024x1536", "1:1": "1024x1024" }[ratio];
  const model = P.gpt_model || "gpt-image-2.5-sunburst";
  let r;
  if (refs.length) {
    const fd = new FormData();
    fd.append("model", model); fd.append("prompt", prompt); fd.append("size", size); fd.append("quality", "medium");
    for (const f of refs) fd.append("image[]", new Blob([fs.readFileSync(f)], { type: mime(f) }), path.basename(f));
    r = await fetch("https://api.openai.com/v1/images/edits", { method: "POST", headers: { Authorization: `Bearer ${key}` }, body: fd, signal: AbortSignal.timeout(600000) });
  } else {
    r = await fetch("https://api.openai.com/v1/images/generations", { method: "POST", headers: { Authorization: `Bearer ${key}`, "content-type": "application/json" }, body: JSON.stringify({ model, prompt, size, quality: "medium" }), signal: AbortSignal.timeout(600000) });
  }
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.data?.[0]?.b64_json) throw new Error(`${r.status} ${JSON.stringify(j.error || j).slice(0, 300)}`);
  fs.writeFileSync(out, Buffer.from(j.data[0].b64_json, "base64"));
}
async function make(jobs) {
  if (only) for (const id of only) if (!jobs.some((j) => j.id === id)) stop(`"${id}" is not part of this step`);
  const todo = jobs.filter((j) => (!only || only.includes(j.id)) && (flag("--redo") || !fs.existsSync(j.out)));
  if (!todo.length) { console.log("Nothing to make. Use --only <id> --redo to make one again."); return true; }
  console.log(`${todo.length} pictures with ${imageModel}, about ${usd(todo.length * IMAGE_COST[imageModel])}`);
  const queue = [...todo]; let bad = 0;
  await Promise.all(Array.from({ length: 3 }, async () => {
    while (queue.length) {
      const j = queue.shift();
      fs.mkdirSync(path.dirname(j.out), { recursive: true });
      const tmp = j.out.replace(/\.png$/, ".new.png");
      try { await (imageModel === "gpt-image-2.5" ? gptImage : nanoBanana)(j.prompt, j.ratio, j.refs, tmp); fs.renameSync(tmp, j.out); console.log(`ok     ${path.relative(dir, j.out)}`); }
      catch (e) { bad++; console.log(`FAILED ${path.relative(dir, j.out)}  ${e.message}`); }
    }
  }));
  return !bad;
}
const bankJob = (a) => ({ id: a.id, out: pic("asset", a.id), prompt: assetPrompt(a), ratio: a.kind === "place" ? aspect : a.kind === "character" ? "16:9" : "1:1", refs: (a.refs || []).map((r) => path.resolve(dir, r)) });

// ---------- the board page ----------
const e = (x) => String(x ?? "").replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[m]);
function writePage() {
  const out = path.join(dir, "board"), img = path.join(out, "img");
  fs.mkdirSync(img, { recursive: true });
  const hasFfmpeg = spawnSync("ffmpeg", ["-version"]).status === 0;
  const copy = (src, name, width) => {
    if (!fs.existsSync(src)) return null;
    const dst = path.join(img, `${name}.jpg`);
    if (hasFfmpeg && spawnSync("ffmpeg", ["-v", "error", "-y", "-i", src, "-vf", `scale='min(${width},iw)':-2`, "-q:v", "3", dst]).status === 0) return `img/${name}.jpg?${stamp(src)}`;
    const raw = path.join(img, `${name}${path.extname(src)}`); fs.copyFileSync(src, raw); return `img/${path.basename(raw)}?${stamp(src)}`;
  };
  const pics = {};
  for (const a of assets) pics[a.id] = copy(assetFile(a), `a-${a.id}`, 900);
  for (const s of scenes) pics[`scene:${s.id}`] = copy(pic("scene", s.id), `s-${s.id}`, 1400);
  const he = P.language === "he";
  const im = (k, alt) => (pics[k] ? `<img src="${e(pics[k])}" alt="${e(alt)}" loading="lazy">` : `<div class="none">No picture yet</div>`);
  const box = (scene, asset, field, label, inner) =>
    `<div class="box" data-scene="${e(scene || "")}" data-asset="${e(asset || "")}" data-field="${field}"><div class="bh"><span class="lb">${label}</span><button class="cb" type="button">Comment</button></div>${inner}<ol class="cl"></ol></div>`;
  const total = scenes.reduce((n, s) => n + priceOf(s).usd, 0), secs = scenes.reduce((n, s) => n + s.seconds, 0);
  const html = `<!doctype html><html lang="${he ? "he" : "en"}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${e(P.title)} - storyboard</title><style>
*{box-sizing:border-box}body{margin:0;background:#fafaf8;color:#151515;font:16px/1.55 "Segoe UI",Heebo,Arial,sans-serif}main{max-width:1180px;margin:auto;padding:32px 24px 80px}
h1{font-size:38px;line-height:1.1;margin:0 0 8px}h2{font-size:22px;margin:48px 0 14px}h3{font-size:20px;margin:0}.m{color:#5c5c5c}p{margin:4px 0}
#bar{position:sticky;top:0;z-index:5;background:#151515;color:#fff;padding:10px 24px;font-size:14px;display:flex;gap:16px;flex-wrap:wrap;justify-content:space-between}#bar.off{background:#b3261e}
img,.none{display:block;width:100%;background:#e9e9e6;border-radius:4px}.none{display:grid;place-items:center;min-height:120px;color:#5c5c5c;font-size:14px}
.bank{display:grid;gap:18px;grid-template-columns:repeat(auto-fill,minmax(220px,1fr))}.bank .box img{aspect-ratio:auto}
.s{display:grid;grid-template-columns:minmax(0,${aspect === "9:16" || aspect === "3:4" ? "1fr" : "3fr"}) minmax(0,2fr);gap:22px;padding:24px 0;border-top:1px solid #cfcfcf}
.box{background:#fff;border:1px solid #e1e1dc;border-radius:6px;padding:10px 12px;margin-bottom:12px}.bh{display:flex;justify-content:space-between;align-items:center;margin-bottom:6px}.lb{font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:.04em;color:#5c5c5c}
.cb{font:inherit;font-size:13px;border:1px solid #151515;background:#fff;border-radius:999px;padding:2px 12px;cursor:pointer}.cb:hover{background:#151515;color:#fff}
.refs{display:flex;gap:10px;flex-wrap:wrap}.refs figure{margin:0;width:96px;font-size:12px;line-height:1.3}.refs img,.refs .none{height:68px;object-fit:cover;min-height:0}
pre{white-space:pre-wrap;unicode-bidi:plaintext;font:14px/1.5 Consolas,monospace;background:#f4f4f2;padding:10px;margin:0;overflow-wrap:anywhere}
.cl{margin:8px 0 0;padding:0;list-style:none}.cl li{font-size:14px;background:#fff6d6;border-left:3px solid #e0a800;padding:6px 8px;margin-top:6px}.cl li.resolved{background:#eef6ee;border-color:#4c9a4c;color:#444}.cl small{color:#5c5c5c;display:block}
form.cf{margin-top:8px}form.cf textarea{width:100%;min-height:70px;font:inherit;padding:6px}form.cf button{margin-top:4px}
.t{border-top:2px solid #151515;padding-top:14px;font-size:19px}@media(max-width:780px){.s{grid-template-columns:minmax(0,1fr)}h1{font-size:28px}}
</style></head><body><div id="bar"><span id="state">Checking the comment server...</span><span>${scenes.length} scenes, ${secs} s, ${e(aspect)}, ${e(res)}, video about ${usd(total)}</span></div><main>
<h1 dir="auto">${e(P.title)}</h1><p dir="auto">${e(P.idea || "")}</p>
${P.script ? `<h2>Script</h2>${box("", "", "script", "Script and dialogue", `<pre dir="auto">${e(P.script)}</pre>`)}` : ""}
<h2>Reference bank</h2><div class="bank">${assets.map((a) => box("", a.id, "asset", `${e(a.kind)}: ${e(a.name || a.id)}`, `${im(a.id, a.name || a.id)}<p class="m" dir="auto" style="font-size:14px">${e(a.look || a.note || "")}</p>`)).join("")}</div>
<h2>Scenes</h2>${scenes.map((s, i) => { const pr = priceOf(s); return `<section class="s" id="${e(s.id)}"><div>
${box(s.id, "", "image", "Scene picture", im(`scene:${s.id}`, s.picture))}
${box(s.id, "", "refs", "Bank pictures used (in order: @Image1, @Image2...)", `<div class="refs">${s.uses.map((u, n) => `<figure>${im(u, byId[u].name || u)}<figcaption dir="auto">@Image${n + 1} ${e(byId[u].name || u)}</figcaption></figure>`).join("")}</div>`)}
</div><div><div class="bh"><h3 dir="auto">${i + 1}. ${e(s.title || s.id)}</h3><span class="m">${s.seconds} s, ${e(modelOf(s))} ${e(pr.res)}, about ${usd(pr.usd)}</span></div>
${box(s.id, "", "idea", "Main idea", `<p dir="auto">${e(s.main_idea || "")}</p>`)}
${box(s.id, "", "dialogue", "Dialogue (spoken on camera)", `<p dir="auto">${e(s.dialogue || "(no dialogue)")}</p>`)}
${P.narration_voice || scenes.some((x) => x.narration) ? box(s.id, "", "narration", "Narration (voice-over, made with the voice skill)", `<p dir="auto">${e(s.narration || "(no narration)")}</p>`) : ""}
${box(s.id, "", "prompt", `Video prompt (${e(modelOf(s))})`, `<pre dir="auto">${e(s.video_prompt || "Not written yet")}</pre>`)}
</div></section>`; }).join("")}
<p class="t">Estimated video cost, one take of each scene: <b>${usd(total)}</b>. The video skill shows the exact price before anything is paid.</p></main>
<script>
const live = location.protocol.startsWith("http");
const state = document.getElementById("state"), bar = document.getElementById("bar");
const keyOf = (el) => [el.dataset.scene, el.dataset.asset, el.dataset.field].join("|");
const esc = (t) => String(t).replace(/[&<>"]/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[m]);
async function load() {
  if (!live) { bar.classList.add("off"); state.textContent = "Comments are off: this page was opened as a file. Ask Claude to run the board server (node board.mjs serve <folder>) and open the address it gives."; return; }
  try {
    const list = await (await fetch("api/comments")).json();
    document.querySelectorAll(".box .cl").forEach((ol) => (ol.innerHTML = ""));
    for (const c of list) {
      const el = document.querySelector('.box[data-scene="' + (c.scene || "") + '"][data-asset="' + (c.asset || "") + '"][data-field="' + c.field + '"]');
      if (el) el.querySelector(".cl").insertAdjacentHTML("beforeend", '<li class="' + c.status + '">' + esc(c.text) + '<small>' + (c.status === "resolved" ? "Done" + (c.reply ? ": " + esc(c.reply) : "") : "Open") + ' · ' + new Date(c.at).toLocaleString() + '</small></li>');
    }
    const open = list.filter((c) => c.status === "open").length;
    state.textContent = "Comments are saved for Claude (comments.json). Open: " + open;
  } catch (err) { bar.classList.add("off"); state.textContent = "The comment server isn't answering. Ask Claude to start it again."; }
}
document.addEventListener("click", (ev) => {
  const b = ev.target.closest(".cb"); if (!b) return;
  const box = b.closest(".box"); if (box.querySelector("form")) return;
  if (!live) { alert("Comments need the board server. Ask Claude to run: node board.mjs serve <folder>"); return; }
  box.insertAdjacentHTML("beforeend", '<form class="cf"><textarea dir="auto" placeholder="What should change here?"></textarea><button type="submit" class="cb">Save comment</button> <button type="button" class="cb x">Cancel</button></form>');
  const f = box.querySelector("form"); f.querySelector("textarea").focus();
  f.querySelector(".x").onclick = () => f.remove();
  f.onsubmit = async (e2) => {
    e2.preventDefault(); const text = f.querySelector("textarea").value.trim(); if (!text) return;
    const r = await fetch("api/comments", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ scene: box.dataset.scene || null, asset: box.dataset.asset || null, field: box.dataset.field, text }) });
    if (r.ok) { f.remove(); load(); } else alert("Not saved: " + (await r.text()));
  };
});
load(); if (live) setInterval(load, 15000);
</script></body></html>`;
  fs.writeFileSync(path.join(out, "index.html"), html);
  return path.join(out, "index.html");
}

function serve() {
  const board = path.join(dir, "board");
  if (!fs.existsSync(path.join(board, "index.html"))) writePage();
  const port = Number(opt("--port") || 4173);
  const types = { ".html": "text/html; charset=utf-8", ".jpg": "image/jpeg", ".png": "image/png", ".webp": "image/webp", ".json": "application/json" };
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, "http://localhost");
    const send = (code, body, type = "application/json") => { res.writeHead(code, { "content-type": type, "cache-control": "no-store" }); res.end(body); };
    if (url.pathname === "/api/comments" && req.method === "GET") return send(200, JSON.stringify(loadComments()));
    if (url.pathname === "/api/comments" && req.method === "POST") {
      let raw = "";
      req.on("data", (d) => { raw += d; if (raw.length > 20000) req.destroy(); });
      req.on("end", () => {
        let c; try { c = JSON.parse(raw); } catch { return send(400, "bad JSON", "text/plain"); }
        const text = String(c.text || "").trim();
        if (!text || text.length > 4000) return send(400, "write a comment (up to 4000 characters)", "text/plain");
        if (!FIELDS.includes(c.field)) return send(400, "unknown field", "text/plain");
        if (c.scene && !scenes.some((s) => s.id === c.scene)) return send(400, "unknown scene", "text/plain");
        if (c.asset && !byId[c.asset]) return send(400, "unknown bank item", "text/plain");
        const list = loadComments();
        const item = { id: `c${Date.now().toString(36)}${crypto.randomBytes(2).toString("hex")}`, scene: c.scene || null, asset: c.asset || null, field: c.field, text, status: "open", at: new Date().toISOString() };
        list.push(item); saveComments(list);
        console.log(`comment ${item.id} on ${item.scene || item.asset || "script"} / ${item.field}: ${text.slice(0, 80)}`);
        return send(201, JSON.stringify(item));
      });
      return;
    }
    if (req.method !== "GET") return send(405, "", "text/plain");
    const rel = decodeURIComponent(url.pathname === "/" ? "/index.html" : url.pathname);
    const f = path.resolve(board, `.${rel}`);
    if (!f.startsWith(board + path.sep) || !fs.existsSync(f) || !fs.statSync(f).isFile()) return send(404, "not found", "text/plain");
    send(200, fs.readFileSync(f), types[path.extname(f).toLowerCase()] || "application/octet-stream");
  });
  server.on("error", (err) => stop(err.code === "EADDRINUSE" ? `port ${port} is busy. Add --port 4174` : err.message));
  server.listen(port, "127.0.0.1", () => console.log(`Board: http://127.0.0.1:${port}/\nComments are saved to ${commentsFile}\nLeave this running while the user reviews. Stop it with Ctrl+C.`));
}

// ---------- steps ----------
const bad = problems();
const needClean = !["check", "approve", "comments", "resolve", "serve", "models"].includes(step);
if (needClean && bad.length) stop(`fix project.json first:\n- ${bad.join("\n- ")}`);

if (step === "check") {
  const toMake = assets.filter((a) => !a.file).length + scenes.length, total = scenes.reduce((n, s) => n + priceOf(s).usd, 0);
  console.log(`${P.title}: ${scenes.length} scenes, ${scenes.reduce((n, s) => n + (s.seconds || 0), 0)} seconds, ${aspect}, ${res}`);
  console.log(`Pictures: ${toMake}, about ${usd(toMake * (IMAGE_COST[imageModel] || 0))} (${imageModel}, key ${imageModel === "gpt-image-2.5" ? (process.env.OPENAI_API_KEY ? "found" : "MISSING: OPENAI_API_KEY") : (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY ? "found" : "MISSING: GEMINI_API_KEY")})`);
  console.log(`Video, one take of each scene: about ${usd(total)}`);
  for (const what of ["bank", "video"]) console.log(`Approval ${what === "bank" ? "1 (bank)" : "2 (video)"}: ${approved(what) ? "yes" : P.approved?.[what] ? "out of date, something changed since" : "not yet"}`);
  const open = loadComments().filter((c) => c.status === "open").length;
  if (open) console.log(`Open comments: ${open}. Run: comments`);
  if (bad.length) { console.log(`\nFix:\n- ${bad.join("\n- ")}`); process.exit(1); }
} else if (step === "bank" || step === "characters") {
  const ok = await make(assets.filter((a) => !a.file).map(bankJob));
  if (ok) console.log("\nLook at every picture, redo what is wrong (--only id --redo), then show the bank to the user and wait. After a clear yes: approve <folder> bank \"what they said\"");
  process.exit(ok ? 0 : 1);
} else if (step === "approve") {
  const what = words[2], said = words[3];
  if (!seen[what]) stop("approve what? bank or video");
  if (!said) stop("add what the user said, in quotes. Only the user can approve.");
  if (what === "bank") for (const a of assets) if (!fs.existsSync(assetFile(a))) stop(`${a.id} has no picture yet`);
  if (what === "video") {
    for (const s of scenes) { if (!fs.existsSync(pic("scene", s.id))) stop(`${s.id} has no picture yet`); if (!s.video_prompt) stop(`${s.id} has no video_prompt yet`); }
    const open = loadComments().filter((c) => c.status === "open");
    if (open.length) stop(`${open.length} comment(s) are still open. Handle them, then: resolve <folder> <id> "what changed". See: comments`);
  }
  P.approved = { ...P.approved, [what]: { said, at: new Date().toISOString(), seen: seen[what]() } }; save();
  console.log(`Saved: ${what} approved`);
} else if (step === "scenes") {
  if (!approved("bank")) stop("the user hasn't approved the reference bank as it is now (approval 1).");
  for (const s of scenes) for (const u of s.uses) if (!fs.existsSync(assetFile(byId[u]))) stop(`${s.id} needs "${u}", which has no picture yet`);
  process.exit((await make(scenes.map((s) => ({ id: s.id, out: pic("scene", s.id), prompt: scenePrompt(s), ratio: aspect, refs: s.uses.map((u) => assetFile(byId[u])) })))) ? 0 : 1);
} else if (step === "models") {
  for (const s of scenes) {
    const r = recommend(s), chosen = s.video_model || P.video_model;
    const skill = VIDEO[chosen || r.model]?.skill, installed = skill && fs.existsSync(path.join(SKILLS, skill, "SKILL.md"));
    console.log(`${s.id.padEnd(10)} ${chosen ? `${chosen} (chosen)` : `${r.model} (recommended: ${r.why})`}   prompt skill: ${skill}${installed ? "" : " - not installed"}`);
    if (flag("--apply") && !s.video_model) s.video_model = r.model;
  }
  if (flag("--apply")) { save(); console.log("Saved the recommended models into project.json"); }
} else if (step === "page") {
  console.log(`${writePage()}\nStart the board so the user can comment: serve <folder>. Nothing is paid for until approval 2.`);
} else if (step === "serve") {
  writePage(); serve();
} else if (step === "comments") {
  const list = loadComments().filter((c) => flag("--all") || c.status === "open");
  if (!list.length) console.log(`No ${flag("--all") ? "" : "open "}comments in ${commentsFile}`);
  for (const c of list) console.log(`${c.id}  [${c.status}]  ${c.scene ? `scene ${c.scene}` : c.asset ? `bank ${c.asset}` : "script"} / ${c.field}\n    ${c.text}${c.reply ? `\n    reply: ${c.reply}` : ""}`);
} else if (step === "resolve") {
  const id = words[2], reply = words[3] || "";
  const list = loadComments(), c = list.find((x) => x.id === id);
  if (!c) stop(`no comment ${id}`);
  Object.assign(c, { status: "resolved", reply, resolved_at: new Date().toISOString() }); saveComments(list);
  console.log(`Resolved ${id}`);
} else if (step === "handoff") {
  if (!approved("video")) stop("approval 2 is missing or out of date. Show the board with its prices and wait for a yes.");
  fs.mkdirSync(path.join(dir, "prompts"), { recursive: true });
  const items = scenes.map((s) => {
    const promptFile = path.join(dir, "prompts", `${s.id}.txt`);
    fs.writeFileSync(promptFile, s.video_prompt);
    const m = modelOf(s), skill = VIDEO[m].skill;
    return { id: s.id, title: s.title || s.id, model: m, skill, skill_installed: fs.existsSync(path.join(SKILLS, skill, "SKILL.md")), seconds: s.seconds, resolution: priceOf(s).res, aspect,
      narration: s.narration || "", dialogue: s.dialogue || "", start_image: pic("scene", s.id), end_image: s.end_picture ? path.resolve(dir, s.end_picture) : null,
      references: s.uses.map((u, i) => ({ tag: `@Image${i + 1}`, id: u, file: assetFile(byId[u]) })), prompt_file: promptFile, estimate_usd: Number(priceOf(s).usd.toFixed(2)) };
  });
  const h = { title: P.title, approved: { said: P.approved.video.said, at: P.approved.video.at }, total_estimate_usd: Number(items.reduce((n, x) => n + x.estimate_usd, 0).toFixed(2)), clips_dir: path.join(dir, "clips"), scenes: items };
  fs.writeFileSync(path.join(dir, "handoff.json"), JSON.stringify(h, null, 2));
  console.log(`${path.join(dir, "handoff.json")}\n`);
  for (const x of items) console.log(`${x.id.padEnd(10)} ${x.model.padEnd(18)} ${x.seconds}s ${x.resolution}  about ${usd(x.estimate_usd)}  skill: ${x.skill}${x.skill_installed ? "" : " (not installed: use fal-ai-video-generation or install it)"}`);
  console.log(`\nTotal about ${usd(h.total_estimate_usd)}. The video skill prices each scene live and asks once more before paying. Render scene 1 alone first.`);
} else stop(`unknown step "${step}"`);
