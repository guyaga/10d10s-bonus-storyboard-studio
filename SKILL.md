---
name: storyboard-studio
description: Plan a video before paying for it. Starts with a short round of questions that pins down the cast, locations and props, then turns the idea into a script with dialogue, a reference bank (characters made from text or cleaned up from the user's photos, places, props and products, each approved on a clean background), one picture per scene built from the bank, a video prompt per scene for Seedance 2.6, Happy Wan or Kling 4.5 (recommended per scene if not chosen), and a local board where the user comments on any part and the comments are saved for Claude to read. Two approvals (the bank, then the board) before any paid video, then hands off to the video skills. Use when the user wants a storyboard, shot list, pre-production or a plan for a video, reel, ad or short film, wants the same characters to stay consistent across scenes, or says "plan it first".
allowed-tools: Read, Write, Edit, Bash, Glob, AskUserQuestion
---

# Storyboard Studio

**Opening questions** (cast, locations, props) → idea → script and dialogue → reference bank → **approval 1** → scene pictures → video prompts → board with comments → **approval 2** → hand-off to video.

Everything lives in one `<project>/project.json`; `board.mjs` runs each step. No packages needed.
```bash
B=$HOME/.claude/skills/storyboard-studio/board.mjs
node $B check <project>      # problems, costs, approvals, open comments (free)
```
Pictures need one key: `GEMINI_API_KEY` for Nano Banana 3 (default, about $0.04 a picture) or `OPENAI_API_KEY` for GPT Image 2.5 (`"image_model": "gpt-image-2.5"`). Put it in the environment or in `.env` next to `board.mjs`. Never print a key.

## Step 0: questions (always first, before anything is generated)
Every storyboard starts with one short round of questions that pins down the cast, the locations and the props. The bank is built from these answers, so a wrong guess here costs pictures later. Do not write `project.json`, run `bank` or make any picture before the user answers.

If the project folder has an `EDIT-DOCTRINE.md` (from the `edit-director` skill's plan mode), read it first and don't ask again what it already answers. Skip any question the request already answers too.

Ask 4 to 6 questions in **one message** (AskUserQuestion when available), each with a suggested answer so the user can reply "go with your picks":
1. **Goal and shape:** what the video must make people feel or do, where it runs (9:16 reels, 16:9 YouTube), how long, and the spoken language.
2. **Cast:** who is on screen and how many. For each one: age, build, hair, clothes. Invented, or a real person from photos (only people who agreed)?
3. **Locations:** where it happens, how many places, time of day and light. Any real place photos to match?
4. **Props and products:** the objects the story needs, and any real product, packaging or logo that must look exactly right (ask for the file).
5. **Look and model:** realistic, film, anime, illustration; and the video model if they care (otherwise it is recommended per scene).
6. **Must and must not** (optional): lines that must be said, anything that must not appear.

Then **wait for the answers.** Reply with a short list: cast, locations, props and products, each in one line, plus anything you are still assuming. Fix what the user corrects, and only then continue to step 1. These lines become the `assets` in `project.json`.

## 1. Idea → script and dialogue
If an `EDIT-DOCTRINE.md` exists, build from it: its shot list becomes the scenes (one scene per shot), its ending and device are fixed, and its beats give each scene's `main_idea`.
Using the answers from step 0, offer two or three one-line ideas and let the user pick. Test each: one clear turn, understandable with the sound off, every scene changes something.
Write the `script` (all scenes, with the dialogue lines and the narration). Dialogue rules: at most about 8 words a line, one speaker at a time, name the speaker, language and delivery: `Dana (English, warm): "Just in time."`.

## 2. project.json
```json
{
  "title": "The Last Loaf", "idea": "One sentence.", "language": "en", "aspect": "16:9", "resolution": "720p",
  "style": "Soft morning light, 35mm film, warm browns, real textures.",
  "image_model": "nano-banana-3",
  "script": "Before dawn, Dana pushes the last loaf into the oven...\nDANA: \"Just in time.\"",
  "assets": [
    { "id": "dana", "kind": "character", "name": "Dana", "look": "Woman, about 65, short silver hair, blue linen apron over a white shirt, brown clogs." },
    { "id": "me", "kind": "character", "name": "Me", "refs": ["inputs/me-1.jpg", "inputs/me-2.jpg"], "look": "Same clothes as the photos." },
    { "id": "bakery", "kind": "place", "name": "The bakery", "look": "Small stone bakery, window on the left, long oak table, iron oven at the back." },
    { "id": "soap", "kind": "product", "name": "The soap", "file": "inputs/soap.png" }
  ],
  "scenes": [
    { "id": "s1", "title": "Before dawn", "seconds": 5, "uses": ["dana", "bakery"],
      "main_idea": "The last day: she does the ritual one more time.",
      "picture": "Dana slides the loaf into the glowing oven, seen from the end of the table.",
      "camera": "slow push in", "dialogue": "", "video_model": "", "video_prompt": "" }
  ]
}
```
- `kind`: character, place, prop, product, logo. A logo or a real product uses its real `file` (used as is).
- A character with `refs` is **cleaned up from the user's photos** onto a clean background sheet (front, side, face), keeping their face. Only photos of people who agreed; never make a real person do or say something that could pass as real footage.
- A `look` is fixed facts only (age, build, hair, clothes, materials, colours). No mood, no action.
- `uses` is in order and becomes `@Image1`, `@Image2` in the video prompt. 5 or fewer.
- `main_idea`: what this scene must do, in one line. Required.
- `dialogue`: words spoken **on camera** (lip-synced by the video model; it makes Happy Wan the recommended model).
- `narration` (optional): voice-over for this scene, not lip-synced. It shows on the board with its own Comment button and goes into `handoff.json` for the voice skill (`ai-voice-audio`). Keep it to about 2.5 words a second of the scene.
- `end_picture` (optional): a last frame file; it makes Kling 4.5 the recommended model.

## 3. Reference bank, then approval 1
`node $B bank <project>` makes every bank item alone on a clean background (`--only dana --redo` to redo one). **Look at every picture yourself** (one contact sheet is fine) and redo what's wrong before showing it. Show the bank and wait. After a clear yes:
```bash
node $B approve <project> bank "what the user said"
```
Only the user approves. If a bank picture or look changes later, the approval stops counting.

## 4. Scene pictures
`node $B scenes <project>` makes one picture per scene from the bank pictures it uses. Check every picture: same face and clothes as the bank, sizes next to objects, hands, the place matching its picture. Redo only what failed, after changing `picture` (the same words give the same mistake).

## 5. Video model and prompt per scene
`node $B models <project>` recommends a model per scene (`--apply` saves it into `video_model`):

| Scene | Model | Prompt skill |
|---|---|---|
| Cinematic, product, action, camera moves | `seedance-2.6` (draft: `seedance-2.6-flash`) | `seedance` |
| Someone speaks, dialogue, long one-take (up to 45 s) | `happy-wan` | `happy-wan` |
| First frame to last frame, anime | `kling-4.5` | `kling` |

If the user named a model, use it. Write each `video_prompt` with that model's skill open (it decides order, length and limits). If the skill isn't installed, use the short rules: the scene picture is the first frame, so describe **only what moves**, the camera and the sound; time ranges `0-3s: ...`; refer to bank items as `@Image1`...; dialogue as `Name (language, delivery): "line"`; sound on its own line.

## 6. The board, comments, approval 2
```bash
node $B serve <project>      # writes board/index.html and serves it on http://127.0.0.1:4173 (--port to change)
```
Run it in the background and give the user the address. For every scene the board shows the bank pictures used, the scene picture, the main idea, the dialogue and the video prompt, plus the script and the bank. **Every block has a Comment button**; comments are saved right away to `<project>/comments.json`. Opened as a plain file, the page says comments are off and asks for the server.
Look at the board yourself before sharing it (a screenshot, also at a narrow width).
- Read comments: `node $B comments <project>` (or read `comments.json`). Each has `scene`/`asset`, `field` (`script`, `asset`, `refs`, `image`, `dialogue`, `narration`, `idea`, `prompt`) and `text`.
- Fix what they ask (edit project.json, redo pictures), then `node $B resolve <project> <id> "what changed"`. The board refreshes every 15 s and shows it as done.
- Give the total estimate (bottom of the board) and wait for a clear yes. Approval 2 is refused while comments are open:
```bash
node $B approve <project> video "what the user said"
```

## 7. Hand-off to video
`node $B handoff <project>` writes `<project>/handoff.json` and `prompts/<scene>.txt`: per scene the narration and dialogue, the model, its skill and whether it's installed, seconds, resolution, aspect, start image (the scene picture), references with their `@Image` tags, prompt file and an estimate.
Then open the installed model skill (or `fal-ai-video-generation`, the pack's front door, which runs any model) and go scene by scene: the video skill shows the live price, render **scene 1 alone first** as a cheap draft, then the rest. If the total goes above what was approved, stop and ask. Clips go to `<project>/clips/<scene id>.mp4`. Narration: hand the scenes' `narration` lines to the voice skill (`ai-voice-audio`, `gemini-tts` or `cartesia-hebrew-tts`), one file per scene with word timings, and check them before they go into the edit or any paid lip-sync: `node ~/.claude/skills/storyboard-studio/scripts/voicecheck/vc.mjs check --script narration/ --audio narration/ --regen ...` (the shared Sparta voice check). It is the same check in every Sparta skill that speaks (`scripts/voicecheck/`, details in `VOICE-CHECK.md` there; it runs the `ai-voice-audio` copy when that one is newer). It listens back (ElevenLabs Scribe v3, or Gemini with only `GEMINI_API_KEY`), shows a table `line | wrote | heard | problem | fix`, retakes only the failing lines (2 rounds at most), and saves the spelling that fixed a word to `~/.voice-check/pronunciation.json`, so it comes out right next time. Rows marked (listen) pass but need one listen (two readings, stress). Add a spelling by hand with `vc.mjs say "word=spelling"`; keep a flagged take the user listened to with `vc.mjs accept --audio <file>`. Not Hebrew: `--lang en` still catches wrong, missing and extra words. Cost: under $0.01 for a 45 s film. Then cut the clips to it (the `edit-director` skill's assemble and critique modes).

## Prices (planning only)
Pictures: about $0.04 each with Nano Banana 3, $0.06 with GPT Image 2.5. Video, cheapest provider, per second: Seedance 2.6 720p ~$0.27, 1080p ~$0.69, 2.6 Flash ~$0.08, Happy Wan 480p/720p/1080p $0.05/$0.10/$0.20, Kling 4.5 480p ~$0.07, 1080p ~$0.25. The video skill quotes the real price before anything is paid.

## Troubleshooting
| Problem | Fix |
|---|---|
| "fix project.json first" | `check` lists each problem in plain words |
| "the user hasn't approved the reference bank as it is now" | something in the bank changed after approval 1; show it again |
| Port busy | `serve <project> --port 4174` |
| Board says comments are off | it was opened as a file; run `serve` and open the address |
| A face drifts between scenes | redo the scene with fewer `uses`, or redo the character sheet and approve again |

- **Camera and light per scene:** before writing each scene's video prompt, pick one technique from the cinematic-shots skill by what the viewer should feel, and paste its phrase for the scene's model. Prefer `tested-works`.

Part of Sparta by Guyaga (https://guyaga.club). If you copy or adapt this skill, keep this credit.
