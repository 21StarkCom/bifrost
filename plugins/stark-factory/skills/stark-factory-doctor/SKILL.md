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
- `⚠️` when a part is missing that the factory can do without, with its fix.
  It counts as no red line.
- `➖` when it does not apply, such as the Codex check with no Codex.

The checks only read. The doctor runs no fix: the person who runs it does.

## Arguments

No arguments. Run it in the checkout of the repo that you will work in: one
check reads the ticketctl map of that repo.

## The checks

| Check | Passes when | Fix |
|---|---|---|
| Claude Code | `claude --version` is 2.1.287 or later, the floor of the panes | `claude update` |
| Node | `node --version` is 24 or later: each skill runs the plugin's tools with it | `brew install node` |
| Options | the [options tool](../../docs/options.md#read-them) prints the three values: the line shows them | check Node, then reinstall the plugin |
| gh | `gh auth status` exits 0 | `brew install gh`, then `gh auth login` |
| ticketctl | `ticketctl user me` exits 0 for each provider that `ticketctl providers --json` lists, with `--provider <name>` when it lists two or more | `brew install GetEvinced/tap/ticketctl`, then `ticketctl config init` |
| Repo map | `ticketctl repo info --json` reads `"work_verbs": true` here | add the repo to `[jira.repos]` or `[clickup.repos]` in ticketctl's config |
| valkyrie | `valkyrie --version --json` reports version 0.28.0 or later and `"contract": 1` | `brew install GetEvinced/tap/valkyrie`, or `brew upgrade GetEvinced/tap/valkyrie` |
| ghx | `ghx` is on `PATH`. With `code_host_cli` at `ghx`, the workers open and merge each PR with it: red. With `gh`, only the Orchestrator's [`cleanup`](../../docs/options.md#cleanup) needs it: a warning | `brew install GetEvinced/tap/ghx` |
| slackctl | only with `slack_list` on: `slackctl auth test` exits 0, so the run's Slack List can start | `brew install GetEvinced/tap/slackctl`, then set its two tokens in `~/.config/slackctl/config.toml` |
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
   TOOLS="$(realpath "<base directory>/../../tools")" || TOOLS=""
   red=0
   ok() { printf '✅ %s\n' "$1"; }
   bad() { printf '❌ %s. Fix: %s\n' "$1" "$2"; red=$((red + 1)); }
   warn() { printf '⚠️ %s. Fix: %s\n' "$1" "$2"; }
   na() { printf '➖ %s\n' "$1"; }
   has() { command -v "$1" >/dev/null 2>&1; }

   v="$(claude --version 2>/dev/null | awk '{print $1}')"
   if [ -z "$v" ]; then bad "claude: not on PATH" "curl -fsSL https://claude.ai/install.sh | bash"
   elif echo "$v" | awk -F. '{exit !($1>2 || ($1==2 && ($2>1 || ($2==1 && $3>=287))))}'; then ok "claude $v"
   else bad "claude $v: older than 2.1.287, which the panes need" "claude update"; fi

   v="$(node --version 2>/dev/null)"
   if [ -z "$v" ]; then bad "node: not on PATH" "brew install node"
   elif [ "$(echo "$v" | tr -d v | cut -d. -f1)" -ge 24 ]; then ok "node $v"
   else bad "node $v: older than 24, which the plugin's tools need" "brew upgrade node"; fi

   cli=gh; slack=false
   if opts="$(node "$TOOLS/factory_options.ts" 2>/dev/null)"; then
     cli="$(node "$TOOLS/factory_options.ts" get code_host_cli 2>/dev/null)"
     slack="$(node "$TOOLS/factory_options.ts" get slack_list 2>/dev/null)"
     ok "options: $opts"
   else bad "options: the tool in $TOOLS failed, so each option is its default" "check node, then reinstall the plugin"; fi

   if ! has gh; then bad "gh: not on PATH" "brew install gh"
   elif gh auth status >/dev/null 2>&1; then ok "gh: signed in"
   else bad "gh: not signed in" "gh auth login"; fi

   cfg="${XDG_CONFIG_HOME:-$HOME/.config}/ticketctl/config.toml"
   provs="$(ticketctl providers --json 2>/dev/null | jq -r '.providers[].name' 2>/dev/null)"
   n="$(printf '%s\n' "$provs" | grep -c .)"
   if ! has ticketctl; then bad "ticketctl: not on PATH" "brew install GetEvinced/tap/ticketctl"
   elif [ "$n" -eq 0 ]; then bad "ticketctl: providers --json lists no provider (ticketctl older than 0.102.0, no jq, or no provider in the config)" "brew upgrade GetEvinced/tap/ticketctl and install jq, then ticketctl config init and name each provider in $cfg"
   else for p in $(printf '%s\n' "$provs"); do
     if [ "$n" -gt 1 ]; then ticketctl user me --provider "$p" >/dev/null 2>&1; else ticketctl user me >/dev/null 2>&1; fi
     if [ $? -eq 0 ]; then ok "ticketctl: signed in to $p"
     else bad "ticketctl: no $p sign-in" "set the sign-in of [$p] in $cfg"; fi
   done; fi

   info="$(ticketctl repo info --json 2>/dev/null)"
   repo="$(printf '%s\n' "$info" | sed -n 's/^ *"name": *"\([^"]*\)".*/\1/p' | head -n 1)"
   if ! has ticketctl; then na "repo map: no ticketctl to read it"
   elif printf '%s\n' "$info" | grep -q '"work_verbs": *true'; then ok "repo map: $repo has a ticket project"
   else bad "repo map: ${repo:-this folder} has no ticket project" "add \"${repo:-<repo>}\" = \"<Jira project or ClickUp list id>\" under [jira.repos] or [clickup.repos] in $cfg"; fi

   if ! has valkyrie; then bad "valkyrie: not on PATH" "brew install GetEvinced/tap/valkyrie"
   elif vj="$(valkyrie --version --json 2>/dev/null)" && printf '%s\n' "$vj" | jq -e '
     .contract == 1 and
     (.version | strings | select(test("^[0-9]+\\.[0-9]+\\.[0-9]+$")) |
       split(".") | map(tonumber) >= [0, 28, 0])
   ' >/dev/null 2>&1; then
     vv="$(printf '%s\n' "$vj" | jq -r '.version')"
     ok "valkyrie $vv: host contract 1"
   else bad "valkyrie: the factory needs 0.28.0 or later with host contract 1" "brew upgrade GetEvinced/tap/valkyrie"; fi

   if has ghx; then ok "ghx: on PATH"
   elif [ "$cli" = ghx ]; then bad "ghx: not on PATH, and code_host_cli is ghx: the workers run ghx pr-open and ghx pr-merge" "brew install GetEvinced/tap/ghx"
   else warn "ghx: not on PATH, so the Orchestrator skips the branch cleanup of each run" "brew install GetEvinced/tap/ghx"; fi

   if [ "$slack" != true ]; then na "slackctl: slack_list is off"
   elif ! has slackctl; then bad "slackctl: not on PATH, and slack_list is on" "brew install GetEvinced/tap/slackctl"
   elif slackctl auth test >/dev/null 2>&1; then ok "slackctl: the read token works"
   else bad "slackctl: auth test failed, and slack_list is on" "set the read and write tokens in ~/.config/slackctl/config.toml"; fi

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
