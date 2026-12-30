<p align="center">
  <img src="cover.jpg" alt="Storyboard Studio" width="100%">
</p>

# Storyboard Studio

A Claude Code skill that plans a video before you pay for it. It works on its own, and it's also the planning step of the video pack.

## At a glance

- **What it makes:** a video plan in a project folder: a script with dialogue, an approved reference bank, one picture per scene, a video prompt per scene, a local board in your browser you can comment on, and a `handoff.json` for the video skills.
- **Good for:** planning an ad or reel before paying for video; keeping faces, clothes and places the same across scenes; a reel starring you from your own photos; an anime short planned scene by scene.
- **Models and tools:** Nano Banana 3 for pictures (default) or GPT Image 2.5; video prompts written for Seedance 2.6, Happy Wan or Kling 4.5. Optional: ffmpeg to make the board lighter.
- **What you need:** Claude Code and Node.js 18+ (no npm packages, no CLI). One image key: `GEMINI_API_KEY` (from https://aistudio.google.com/apikey) or `OPENAI_API_KEY`. Video is made later by the video skills, with their own keys.
- **Cost:** about $0.04 a picture with Nano Banana 3 ($0.06 with GPT Image 2.5); a 3-scene board with 3 bank items is about $0.25. Video is paid only after approval 2, and the video skill quotes the price first.
- **Time:** a 3-scene board takes a few minutes of picture making, plus your two approvals (estimate).
- **Works with:** the video pack (fal-ai-video-generation), seedance, happy-wan, kling, nano-banano-pro, gpt2-image, edit-director.
- **Voice check:** before narration goes into the edit, the voice is heard back and compared with the script (the shared Sparta voice check): a table of written / heard / fix, retakes of only the failing lines, and fixes saved to your pronunciation list for next time. Uses your ElevenLabs key (Scribe) or your Gemini key, under $0.01 a film.
- **Install:** Members: copy the install prompt from the skill's page at guyaga.club. Or by hand: `git clone https://github.com/guyaga/10d10s-bonus-storyboard-studio ~/.claude/skills/storyboard-studio`

## What it makes
- **Opening questions first.** Before anything is generated, Claude asks 4 to 6 short questions in one message: the goal and shape of the video, the cast (who, how many, how they look, invented or from your photos), the locations, the props and products, and the look. Each comes with a suggested answer, so "go with your picks" works. It waits for your answers, sums up the cast, places and props in a short list, and only then starts.
- **A script with dialogue** from your idea.
- **A reference bank:** characters (made from a description, or cleaned up from your own photos), places, props and products, each as an approved picture on a clean background.
- **One picture per scene**, built from the bank so faces, clothes and places stay the same.
- **A video prompt per scene** for Seedance 2.6, Happy Wan or Kling 4.5, with the model recommended per scene if you didn't pick one.
- **A local board** in your browser. For every scene it shows the bank pictures used, the scene picture, the dialogue, the main idea and the video prompt. **You can comment on any of them.** Comments are saved straight into your project folder, and Claude reads them and fixes things.
- **Two approvals.** First the bank, then the whole board with its estimated video cost. After that it hands each scene to the video skill (`handoff.json`).

## What you need
- **Claude Code** and **Node.js 18+**. No npm packages. ffmpeg is optional (it makes the board lighter).
- **One image key:**
  - `GEMINI_API_KEY` for Nano Banana 3 (the default, about $0.04 a picture). Get it at [aistudio.google.com/apikey](https://aistudio.google.com/apikey).
  - Or `OPENAI_API_KEY` for GPT Image 2.5 (about $0.06 a picture).
- **Cost of a plan:** a 3-scene board with 3 bank items is 6 pictures, about **$0.25**. Video is paid later, only after approval 2, through the video skills.
- For the video itself: the [AI video pack](https://github.com/guyaga/10d10s-day04-video-generation) and the model skills you use.

## Install
Paste this into Claude Code:

```
Install the storyboard-studio skill from https://github.com/guyaga/10d10s-bonus-storyboard-studio into ~/.claude/skills/storyboard-studio (if the folder exists, run git pull there instead). It needs no npm packages. Check that GEMINI_API_KEY (or OPENAI_API_KEY) is set, and if not, help me put it in ~/.claude/skills/storyboard-studio/.env.
```

> Installed the old version? `git pull` replaces it. The old `generate.mjs` and `@google/genai` are no longer used. Your old project folders are not touched.

## First requests to try
- "Storyboard a 20-second ad for my coffee shop: 3 scenes, vertical, someone orders and smiles."
- "Make a reference bank of me from these two photos, then storyboard a 4-scene reel where I explain my product." (attach photos you're allowed to use)
- "Plan a 30-second anime short with Kling: a girl on a rooftop at sunset. Show me the board."
- "Read my comments on the board and fix them."
- "The board is approved. Make scene 1 as a cheap draft."

## How it works
| Step | Command (`B=~/.claude/skills/storyboard-studio/board.mjs`) |
|---|---|
| Opening questions: cast, locations, props (nothing is generated yet) | Claude asks in one message and waits for your answers |
| Check the plan and costs | `node $B check <project>` |
| Reference bank (then approval 1) | `node $B bank <project>`, then `node $B approve <project> bank "..."` |
| Scene pictures | `node $B scenes <project>` |
| Recommended model per scene | `node $B models <project> --apply` |
| Board with comments | `node $B serve <project>` opens http://127.0.0.1:4173 |
| Read and resolve comments | `node $B comments <project>`, `node $B resolve <project> <id> "..."` |
| Approval 2 and hand-off | `node $B approve <project> video "..."`, `node $B handoff <project>` |

Claude runs these for you. The project folder holds `project.json`, `bank/`, `scenes/`, `board/`, `comments.json` and `handoff.json`.

## Troubleshooting
| Problem | Fix |
|---|---|
| The board says "comments are off" | It was opened as a file. Ask Claude to run the board server and open the address it gives |
| Port 4173 is busy | `serve <project> --port 4174` |
| A face changes between scenes | Ask Claude to redo that scene with fewer bank items, or to redo the character |
| "GEMINI_API_KEY is not set" | Put it in `~/.claude/skills/storyboard-studio/.env` (copy `.env.example`) |

---

Made by Guy Aga for **Sparta by Guyaga**, the Hebrew-first AI club at https://guyaga.club. Members get the step-by-step video for this skill, the courses, hourly AI news and the community.
