// What the specs share, for runs against the fake claude: a story that
// seeds a small workspace holding the fake claude's script, and a case
// folder that starts from it, made in a folder the spec owns.

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { startRepo } from '../../stories/workspace.mjs'

export const FAKE_CLAUDE = fileURLToPath(new URL('./fake-claude.mjs', import.meta.url))
const REPO = fileURLToPath(new URL('./repo', import.meta.url))

const writeJson = (file, value) => {
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, JSON.stringify(value, null, 2) + '\n')
}

// The seed of a spec's story: a repo on `main` with its origin, as every
// story has, the script the fake claude plays, and a note of the stage and
// variant it was asked for.
export function seedFake(workspace, options, script) {
  startRepo(workspace, REPO, { message: 'A seeded workspace', date: '2026-01-01T00:00:00Z' })
  writeJson(path.join(workspace, '.eval', 'fake-claude.json'), script)
  writeJson(path.join(workspace, '.eval', 'seeded.json'), options)
}

// A story's seed.mjs that seeds with seedFake, and then runs `after`, the
// text of statements that may use `workspace`, `git` and `fs`.
const seedModule = (script, after = '') => `
import fs from 'node:fs'
import { seedFake } from ${JSON.stringify(import.meta.url)}
import { git } from ${JSON.stringify(new URL('../../stories/workspace.mjs', import.meta.url).href)}

export function seed(workspace, options) {
  seedFake(workspace, options, ${JSON.stringify(script)})
  ${after}
}
`

// Makes `<root>/<skill>/<name>/` with its eval.json and golden.json, and
// the story `<root>/stories/<name>/` whose seed hands `script` to the fake
// claude. Returns the case's folder.
export function makeFakeCase(root, given = {}) {
  const { name = 'a-case', skill = 'linear-fake', script = { turns: [] }, golden = {} } = given
  const { title = 'A case', turns = ['Start.'], maxTurns = 5, timeoutSeconds = 10 } = given
  const { stage = 'seeded', variant, afterSeed } = given

  const story = path.join(root, 'stories', name)
  fs.mkdirSync(story, { recursive: true })
  fs.writeFileSync(path.join(story, 'seed.mjs'), seedModule(script, afterSeed))

  const caseDir = path.join(root, skill, name)
  writeJson(path.join(caseDir, 'eval.json'), {
    name,
    title,
    story: name,
    stage,
    variant,
    turns,
    maxTurns,
    timeoutSeconds,
  })
  writeJson(path.join(caseDir, 'golden.json'), golden)
  return caseDir
}

// The lines of the file EVAL_FAKE_CLAUDE_LOG names: how the fake claude
// was called at each start, and which turns reached their end.
export function fakeClaudeLog(file) {
  if (!fs.existsSync(file)) return { calls: [], finished: [] }
  const lines = fs
    .readFileSync(file, 'utf8')
    .split('\n')
    .filter(Boolean)
    .map((line) => JSON.parse(line))
  return {
    calls: lines.filter((line) => line.argv),
    finished: lines.filter((line) => line.finished).map((line) => line.finished),
  }
}
