---
name: stark-factory-doctor
runtimes:
  - claude
  - codex
description: >-
  Use when you set up stark-factory, or when a factory run fails on a missing tool
  or sign-in. Checks each part the factory needs on this machine and prints the
  fix of each part that fails.
argument-hint: ""
---

## Help

If `$ARGUMENTS` contains a standalone `--help`, `-h`, or `help`,
follow [standard help](../../docs/help.md), then stop.

# stark-factory-doctor

Check the setup of stark-factory on this machine. Each check prints one line:

- `✅` when it passes.
- `❌` when it fails, with its fix on the same line.
- `➖` when it does not apply, such as the Codex check with no Codex.

The checks only read. The doctor runs no fix: the person who runs it does.

## Arguments

No arguments. Run it in the checkout of the repo that you will work in: one
check reads the ticketctl map of that repo.

## The checks

| Check | Passes when | Fix |
|---|---|---|
| Claude Code | `claude --version` is 2.1.287 or later, the floor of the panes | `claude update` |
| gh | `gh auth status` exits 0 | `brew install gh`, then `gh auth login` |
| ticketctl | `ticketctl user me` exits 0 | `brew install GetEvinced/tap/ticketctl`, then `ticketctl config init` |
| Repo map | `ticketctl repo info --json` reads `"work_verbs": true` here | add the repo to `[jira].repos` in ticketctl's config |
| valkyrie | `valkyrie --version` exits 0 | `brew install GetEvinced/tap/valkyrie` |
| muxctl | `muxctl` is on `PATH`: the workers send messages and stand down with it | `brew install GetEvinced/tap/muxctl` |
| ghx | `ghx` is on `PATH`: the workers open and merge each PR with it | `brew install GetEvinced/tap/ghx` |
| jq | `jq` is on `PATH`: the workers write the progress files with it | `brew install jq` |
| Terminal | `cmux` or `tmux` is on `PATH` | `brew install tmux` |
| Codex links | with `codex` on `PATH`: each skill of this plugin has the same `SKILL.md` in `~/.agents/skills` | link each skill folder there, or update the folder a link points to |

## Steps

1. Write this skill's folder in place of `<base directory>`. Claude names it
   when the skill loads (`Base directory for this skill: …`). Codex names the
   SKILL.md path in its list of skills, under a root alias such as `r0` that
   its instructions define: drop the `/SKILL.md`.
2. Run the block as one shell command, from the checkout of the repo.

   ```sh
   SKILLS="$(realpath "<base directory>/..")" || SKILLS=""
   red=0
   ok() { printf '✅ %s\n' "$1"; }
   bad() { printf '❌ %s. Fix: %s\n' "$1" "$2"; red=$((red + 1)); }
   na() { printf '➖ %s\n' "$1"; }
   has() { command -v "$1" >/dev/null 2>&1; }

   v="$(claude --version 2>/dev/null | awk '{print $1}')"
   if [ -z "$v" ]; then bad "claude: not on PATH" "curl -fsSL https://claude.ai/install.sh | bash"
   elif echo "$v" | awk -F. '{exit !($1>2 || ($1==2 && ($2>1 || ($2==1 && $3>=287))))}'; then ok "claude $v"
   else bad "claude $v: older than 2.1.287, which the panes need" "claude update"; fi

   if ! has gh; then bad "gh: not on PATH" "brew install gh"
   elif gh auth status >/dev/null 2>&1; then ok "gh: signed in"
   else bad "gh: not signed in" "gh auth login"; fi

   cfg="${XDG_CONFIG_HOME:-$HOME/.config}/ticketctl/config.toml"
   if ! has ticketctl; then bad "ticketctl: not on PATH" "brew install GetEvinced/tap/ticketctl"
   elif ticketctl user me >/dev/null 2>&1; then ok "ticketctl: signed in to Jira"
   else bad "ticketctl: no Jira sign-in" "ticketctl config init, then set the Jira site and key file in $cfg"; fi

   info="$(ticketctl repo info --json 2>/dev/null)"
   repo="$(printf '%s\n' "$info" | sed -n 's/^ *"name": *"\([^"]*\)".*/\1/p' | head -n 1)"
   if ! has ticketctl; then na "repo map: no ticketctl to read it"
   elif printf '%s\n' "$info" | grep -q '"work_verbs": *true'; then ok "repo map: $repo has a Jira project"
   else bad "repo map: ${repo:-this folder} has no Jira project" "add \"${repo:-<repo>}\" = \"<PROJECT>\" under [jira.repos] in $cfg"; fi

   if ! has valkyrie; then bad "valkyrie: not on PATH" "brew install GetEvinced/tap/valkyrie"
   elif v="$(valkyrie --version 2>/dev/null)"; then ok "valkyrie $v"
   else bad "valkyrie: --version failed" "brew reinstall GetEvinced/tap/valkyrie"; fi

   if has muxctl; then ok "muxctl: on PATH"
   else bad "muxctl: not on PATH" "brew install GetEvinced/tap/muxctl"; fi

   if has ghx; then ok "ghx: on PATH"
   else bad "ghx: not on PATH, and the workers run ghx pr-open and ghx pr-merge" "brew install GetEvinced/tap/ghx"; fi

   if has jq; then ok "jq: on PATH"
   else bad "jq: not on PATH" "brew install jq"; fi

   if has cmux; then ok "terminal: cmux"
   elif has tmux; then ok "terminal: tmux"
   else bad "terminal: neither cmux nor tmux is on PATH" "brew install tmux"; fi

   if ! has codex; then na "codex: not installed"
   elif [ -z "$SKILLS" ]; then bad "codex: the plugin's skills folder did not resolve" "write this skill's real folder in place of <base directory>"
   else
     missing=""; other=""
     for d in "$SKILLS"/*/; do
       n="$(basename "$d")"
       if [ ! -f "$HOME/.agents/skills/$n/SKILL.md" ]; then missing="$missing $n"
       elif ! cmp -s "$HOME/.agents/skills/$n/SKILL.md" "$SKILLS/$n/SKILL.md"; then other="$other $n"; fi
     done
     if [ -z "$missing$other" ]; then ok "codex: each skill in ~/.agents/skills matches this plugin"; fi
     [ -z "$missing" ] || bad "codex: not linked:$missing" "mkdir -p ~/.agents/skills; for n in$missing; do ln -sfn \"$SKILLS/\$n\" ~/.agents/skills/\$n; done"
     [ -z "$other" ] || bad "codex: another version of:$other" "update the folder each one links to (ls -l ~/.agents/skills), or link it to $SKILLS"
   fi

   echo "$red red"
   ```

3. Report each line as it printed, then the count of red lines.
