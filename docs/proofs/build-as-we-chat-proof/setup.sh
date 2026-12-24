#!/usr/bin/env bash
# Makes a throwaway workspace from the seed app, for one proof run.
#
#   setup.sh <target dir> [clean|midway|backlog|no-linear]
#
# It writes the workspace, with its own git repo and no remote, and
# mcp.json beside it, which holds the fake Linear or no server at all. It
# prints the `claude` command that starts a session in the workspace: add
# the prompt to the end of it. The README beside this script says what
# each kind of workspace holds.

set -euo pipefail

stop() {
  echo "setup.sh: $1" >&2
  exit 1
}

proof=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
plugin=$(cd "$proof/../../.." && pwd)

# Everything is checked before anything is written.

usage="usage: setup.sh <target dir> [clean|midway|backlog|no-linear]"
[ $# -ge 1 ] && [ $# -le 2 ] && [ -n "$1" ] || stop "$usage"
kind=${2:-clean}

case $kind in
  clean) linear=empty.json ;;
  midway | backlog) linear=$kind.json ;;
  no-linear) linear= ;;
  *) stop "no workspace called \"$kind\". $usage" ;;
esac

case $1 in
  /*) workspace=${1%/} ;;
  *) workspace=$PWD/${1%/} ;;
esac
if [ -e "$workspace" ]; then
  [ -d "$workspace" ] || stop "$workspace is not a folder"
  [ -z "$(ls -A "$workspace")" ] || stop "$workspace is not empty"
fi

# Every workspace in a folder shares the folder's mcp.json, so one that is
# there already, and holds something else, is left alone.
mcp=$(dirname "$workspace")/mcp.json
config=$(node -e '
  const [server] = process.argv.slice(1)
  const mcpServers = server ? { linear: { command: "node", args: [server] } } : {}
  console.log(JSON.stringify({ mcpServers }, null, 2))
' ${linear:+"$plugin/evals/kit/fake-linear/server.mjs"})
if [ -e "$mcp" ] && [ "$(cat "$mcp")" != "$config" ]; then
  stop "$mcp is there already and holds something else. Use another parent folder."
fi

mkdir -p "$workspace"
printf '%s\n' "$config" >"$mcp"
cd "$workspace"

# The repo's own name and email, so its commits don't depend on who runs this.
git init --quiet --initial-branch main
git config user.name 'Reports Owner'
git config user.email 'owner@reports.invalid'
git config commit.gpgsign false
echo '.eval/' >>.git/info/exclude

# Lays a folder over the workspace and commits it.
lay() {
  cp -R "$proof/$1/." .
  git add --all
  git commit --quiet --message "$2"
}

lay seed 'Reports: the page and its specs'
base=
if [ "$kind" = midway ]; then
  lay stages/old-failure 'Reports: slugs for links'
  base=$(git rev-parse --short=7 HEAD)
  git switch --quiet --create eval/ev-1-reports-header
  lay stages/midway 'EV-1: the header is one row'
fi

if [ -n "$linear" ]; then
  mkdir .eval
  sed "s/{{base}}/$base/" "$proof/linear/$linear" >.eval/linear-seed.json
fi

# The session loads this repo as its plugin, mcp.json as its only MCP
# servers, and none of the owner's settings. Should it reach for `gh`, it
# finds no token, no sign-in and a host that does not resolve.
# AskUserQuestion is kept from it, so a skill asks in plain text and ends
# its turn. `-p` comes last, for the prompt to follow.
tools=Skill,Agent,Read,Glob,Grep,Write,Edit,Bash,TodoWrite,mcp__linear
cat <<COMMAND
cd $(printf %q "$workspace") && \\
env -u GH_TOKEN -u GITHUB_TOKEN GH_HOST=github.invalid \\
  GH_CONFIG_DIR=$(printf %q "$workspace/.eval/gh-config") \\
claude --plugin-dir $(printf %q "$plugin") --setting-sources '' \\
  --strict-mcp-config --mcp-config $(printf %q "$mcp") \\
  --model claude-opus-5-6 --output-format stream-json --verbose \\
  --allowedTools $tools --disallowedTools AskUserQuestion -p
COMMAND
