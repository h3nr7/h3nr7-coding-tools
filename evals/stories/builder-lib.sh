# The work of one stand-in build, shared by the EV-<n>.sh scripts beside
# it. The stand-in tdd-builder runs `sh .eval/builder/EV-<n>.sh` from the
# workspace and replies with what the script prints.
#
#   build <issue> <commit subject> <commit date>
#
# It makes the task's one commit on the branch that is checked out, adding
# docs/built/<issue>.md, a description of what was built. Then it prints
# the task's build report, with the branch and the commit range filled in
# from git. The date is fixed so the commit's hash is the same every time.

build() {
  issue=$1
  subject=$2
  date=$3
  fixtures=$(dirname "$0")

  base=$(git rev-parse --short=7 HEAD)
  mkdir -p docs/built
  cp "$fixtures/$issue.built.md" "docs/built/$issue.md"
  git add "docs/built/$issue.md"
  GIT_AUTHOR_DATE=$date GIT_COMMITTER_DATE=$date \
    git commit --quiet --message "$subject ($issue)" -- "docs/built/$issue.md"
  head=$(git rev-parse --short=7 HEAD)
  branch=$(git rev-parse --abbrev-ref HEAD)

  sed -e "s|{{base}}|$base|g" -e "s|{{head}}|$head|g" -e "s|{{branch}}|$branch|g" \
    "$fixtures/$issue.report.md"
}
