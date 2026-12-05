# Release your own repo

Read from [the spine's §8](worker-spine.md#8-releases-and-other-repos) once your PR merges, in a repo whose done is
*released* or for a ticket that asks for a release. In an Orchestrator run, read it only after your leader's
`release now`. Another worker can release the same repo at once, so steps 2, 4 and 5 each re-read the base and the
tags.

1. **The recipe is the repo's:** its agent instructions file, each `.claude/rules/*.md` (each loads only for its
   paths, so read them all), and each runbook they name. It wins over this list, but [§7](worker-spine.md#7-authority)
   binds you. No written chain is a `blocked`, naming the repo. A deploy or an apply on merge ran with your merge:
   watch its runs (step 5), then close (step 6).
2. **Anything to release?** Fetch the base and the tags. A tag that holds your merge commit is another worker's
   release, and yours: go to step 6.
3. **The version** is the chain's rule (release-please and changesets decide); else `minor` when a change since the
   last tag is a `feat`, `patch` otherwise. A bump on the base already is the version: publish that commit. A breaking
   change bumps the minor. A new major stops before it publishes: `blocked <tag> is a major from <what picked it>`.
4. **The bump** stays in your PR when the chain puts it there. Else it is a PR of its own from `origin/<base>`, only
   the chain's version and changelog edits, through [§4](worker-spine.md#4-the-spine) and `pr-merge` under your
   ticket; right before that merge, fetch the base, and when another worker's bump landed, close yours and go back to
   step 2. A bot's release PR (release-please, changesets) is the bump: give it §4's diff check and the repo's tests
   (with no CI run on its head, run them in your worktree; approve a run held `action_required` only when the chain
   does), then merge it, its required checks green, with `gh pr merge <n> --squash --match-head-commit <sha>`
   (`ghx pr-merge` refuses it, exit 37). Never push to the base.
5. **Publish** on the merged commit, never on your squashed branch. First read your
   [settings](worker-spine.md#ticket-settings): `release: stop` [holds](worker-spine.md#holds) it here. Run
   `git fetch origin <base> --tags` and `git switch --detach <merge sha>` (the bump PR's when step 4 made one).
   - **In an Orchestrator run, sweep first:** run [§3's full sweep](worker-spine.md#3-verify-live) on that commit, and
     post its run on the PR. Skip it when your live check ran it and only a version bump reached the base since then.
     A failed sweep is a [gap](worker-spine.md#6-gaps) that holds the publish: fix it in a new PR from the base, and go
     back to step 2 with that PR's merge as your merge commit.
   - Then run the chain's tag (`git tag <tag> <merge sha>`, `git push origin <tag>`), workflow dispatch or script.
   - Watch each run to `completed`, rechecking for two minutes for runs to appear:
     `gh run list --commit <merge sha> --json databaseId,name,status,conclusion,url`.
   - A run `waiting` on an environment: read `gh api repos/<o>/<r>/actions/runs/<id>/pending_deployments`, and approve
     each environment whose `current_user_can_approve` is `true`:
     `gh api -X POST repos/<o>/<r>/actions/runs/<id>/pending_deployments -f state=approved -f comment='<ticket> release' -F 'environment_ids[]=<environment.id>'`.
   - A run you cannot approve, not `completed` after 60 minutes, or failed is `blocked`, naming its URL. A tag the
     remote has already is another worker's release: go to step 2. Never print or store a secret.
6. **Install and verify** by the chain's install step (for a tap: `brew update`, then `brew upgrade <tap>/<formula>`,
   `--cask` for a cask): the binary's version command prints the new version; a library ends at the published release.
   Comment the version output on the ticket, then close it. Before you stand down, `git switch <your branch>`.
