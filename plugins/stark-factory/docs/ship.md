# Ship a run's repo

Read from [the spine's §8](worker-spine.md#8-releases-and-other-repos) on your leader's `ship now`. The run branch
`factory/<launch id>` holds each ticket of your repo that merged in this run, with no test, no CI run and no publish.
The ship runs them one time, by [the charter](charter.md#one-ship-for-each-repo): the full sweep, CI, the merge to the
base, and the release or deploy. Ship on the run branch, never on your own branch.

1. **Take the run branch.** Run `git fetch origin <base> <run branch>`, `git switch -C <run branch> origin/<run branch>` (a local copy left by an earlier ship can be stale),
   `git rebase origin/<base>` and `git push --force-with-lease`. The sweep then tests what the base will get. A rebase
   conflict is a gap of the run: resolve it in the rebase.
2. **Open the run PR** with `pr-open` and `--base <base>`: the title `feat(<your ticket>): <what the run adds>`, and a
   body that names each ticket of the run branch with its PR. List them with
   `gh pr list --base <run branch> --state merged --json number,title,url`.
3. **Run the full sweep** on the run branch, by [§3](worker-spine.md#3-verify-live): the repo's whole gate (unit
   tests, typecheck, lint, the whole e2e suite), and the Verification of each ticket of step 2
   (`ticketctl task show <ticket>`), live. Post the commands and their output on the run PR, and comment 🧪 on your
   ticket with its link.
4. **A failure is a gap of the run.** Fix it on the run branch, with no skip token in the commit message. Review its
   uncommitted diff by [the charter](charter.md#review-by-change-type), commit, and push. Re-run what the fix changed by
   [§5](worker-spine.md#5-re-verify-after---fix-and-post-the-runs-on-the-pr), and post that run on the run PR. A fix
   in another repo is a `blocked` by §8.
5. **Merge the run PR** by `pr-merge`, which waits for the base's required checks. Before it:
   - Read the `mergeOnGreen` [setting](worker-spine.md#ticket-settings), and [hold](worker-spine.md#holds) while it
     is `false`.
   - A skip token in the head commit (`[skip ci]`, `[ci skip]`, `[no ci]`, `[skip actions]`, `[actions skip]` or a
     `skip-checks: true` trailer) starts no CI run. Read `git log -1 --format=%B`. When it holds one, push an empty
     commit with none: `git commit --allow-empty -m 'chore(<your ticket>): run the checks of <launch id>'`.
   - A token in the squash commit on the base stops each push workflow there, a deploy or a release included. Read
     `git log --format=%B origin/<base>..HEAD`. When it holds one, merge by the `gh` form of
     [`pr-merge`](options.md#pr-merge), and in its step 4 add `--subject '<run PR title>' --body '<the tickets>'`.
6. **Release or deploy** by [the release doc](release.md) from its step 1, on the run PR's merge sha. Run it when the
   repo's done is *released* or a ticket of the run asks for a release. A bump PR of its step 4 goes from the base
   into the base, by §4's `pr-merge`, with no skip token: §8's run-branch steps do not apply to it. A chain that runs on the merge (a deploy or an
   apply) ran with the merge: watch its runs. With neither, close your ticket
   (`ticketctl task move <ticket> done`).
7. **Report** by [§8](worker-spine.md#8-releases-and-other-repos)'s `ship now` step. Your leader closes each other
   ticket of the run branch. Before you stand down, `git switch <your branch>`: the stop removes your branch, and
   your leader's `cleanup` removes the run branch.
