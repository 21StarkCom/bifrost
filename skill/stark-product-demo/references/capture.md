# Capture and review

## Record the evidence

Find the safest reproducible route before recording. Prefer an isolated product fixture with a known reset.
If supplied footage already proves the point, keep its original and work on a copy.
Record the build, source clip or screenshot, action and observed result for each shot.
Keep a recognizable detail before and after a cut so the viewer knows this is the same job.

- For web content use the [Huginn checks](../../../standards/product-evidence.md#check-a-real-path-when-it-matters).
  A page capture may omit the browser toolbar, extension panel or native dialog.
- For a Mac window use the Goldfinger recording skill when available. Pin the window ID to the test process.
  Use a new session, window-only video and no audio for a silent cut. Stop that session in cleanup.
- For a CLI, use sample inputs in a clean folder. Hide personal prompt details.
  Keep the command and the actual result on screen together.
- For a sequence of stills, label it a walkthrough. Keep the order of events.
  A title or callout belongs outside the controls it explains.

Read the whole frame for identities, unrelated tabs, notifications and private fields before sharing any shot.
Use a fresh capture with safe data if necessary. Identify a scripted agent on screen when it could look autonomous.

## Edit and inspect

Use the project's editor or a local video tool. Give the viewer time to find a control before the action.
Keep the result still long enough to read. Show changes of speed or omitted waits when timing affects the claim.
Make the story work on mute. Match speech captions to the actual words and keep them clear of the controls.

With Lumiere installed, check its local options with `lumiere help frame` and `lumiere help sub`.
For a quick visual pass, use `lumiere frame -sheet 8 -out review.png <clip>` with a fresh output path.
Run `lumiere flash <clip>` for rapid transitions. Inspect the actual export at delivery size too.

- Check the first frame, the last frame and both sides of each cut.
- Play through each transition. Confirm legible labels, accurate callouts, stable holds and the same item throughout.
- Check the file's duration, dimensions and playback. Listen to the mix if present.
- Follow the change with sound off. Can you tell what the person did, what the product did and what changed?
- Fix any privacy leak, missing action or unsupported claim. Recheck the affected section of the new export.
