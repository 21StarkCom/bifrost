---
name: stark-product-demo
runtimes:
  - claude
  - codex
description: >-
  Use to script, storyboard, record, edit or review a product demonstration,
  sales walkthrough or launch video that shows a working feature. Use for
  shot timing, screen evidence and narration tied to a product action.
argument-hint: "[product, task or footage] [audience, duration and output]"
---

## Help

If `$ARGUMENTS` contains a standalone `--help`, `-h` or `help`, follow
[standard help](../../standards/help.md), then stop.

## Arguments

- Use the product, task or source footage in the request. Respect the audience, length and format.
- For an open demo brief, give a timed script and a reproducible walkthrough. For a video request, deliver the video.

# Make one change visible

Use [product evidence](../../standards/product-evidence.md) or the winning concept from `stark-creative-director`.
Choose one person and the decision the demo should make easier. What would a skeptical viewer need to see?
Locate the exact screen, output or artifact that answers that question. Work back from it.

## Script the action

Open on the task already in progress. Give the viewer a reason to care about the next click.
Choose one change the viewer can track, such as a row count or the owner of a task.
Show the action, let the viewer see its consequence and close with one possible next step.
For a live talk, include the starting state, presenter actions, reset steps and a fallback for a failed step.

For a video script, give contiguous time ranges, the visible action, the words the audience hears or reads and the evidence for each shot.
Mark missing footage and proposed shots. Keep production notes outside the spoken script.
Time the read aloud when possible. If it runs long, cut a claim before you cut its proof.

Proposed silent sequence for a fictional print queue. Replace the capture requests with actual clip names and timecodes after recording.

| Time | Picture | Screen copy | Evidence needed |
|---|---|---|---|
| 0–3 s | A shared printer. The tray is empty. | Where's my payslip? | Wide shot before release |
| 3–7 s | The owner enters a test code. | It waits for your code. | Close shot with one held job and masked input |
| 7–10 s | The page comes out. | None | Continuous shot of the tray and job count |
| 10–12 s | Show the setting for the next job. | Try **Hold for pickup**. | Capture of the actual setting and its label |

## Capture and finish

For recording, editing or checking an existing cut, follow the [capture and review guide](references/capture.md).
Keep the same task and data across cuts. Disclose test agents, sample data, reconstructions and material time cuts.
Generated visuals can introduce a concept. Use real product evidence for the behavior.
If a shot fails, narrow the claim or mark the missing shot. Never present a script as a recording.

Deliver the requested asset, with captions or a text equivalent for a video.
Include the build, proof of the outcome and any remaining production limits in the handoff.
For a review, name the timestamp, what the viewer could wrongly conclude and the smallest useful edit.
Give `stark-product-docs` the starting state, verified steps and recovery path for a written version.

## Credits

Artemii Novoselov's [Product Demo Director](https://github.com/crimeacs/product-demo-director) (MIT)
informed the focus on one action, timed evidence and inspection of the finished cut.
The example and capture instructions here are original.
