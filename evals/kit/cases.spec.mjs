import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it } from 'vitest'
import { match } from './match.mjs'

const CASE_FILES = ['eval.json', 'golden.json', 'reference.json', 'broken.json']

const foldersIn = (dir) =>
  readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort()

// The faults of one case folder, a line each.
function problemsOf(dir) {
  const missing = CASE_FILES.filter((file) => !existsSync(join(dir, file)))
  if (missing.length > 0) return missing.map((file) => `missing ${file}`)

  const read = {}
  for (const file of CASE_FILES) {
    try {
      read[file] = JSON.parse(readFileSync(join(dir, file), 'utf8'))
    } catch (error) {
      return [`${file} is not JSON: ${error.message}`]
    }
  }

  const golden = read['golden.json']
  const problems = match(read['reference.json'], golden).failures.map(
    (line) => `reference.json fails its golden: ${line}`,
  )
  if (match(read['broken.json'], golden).pass) {
    problems.push('broken.json passes its golden, and must fail it')
  }
  return problems
}

// Every case under `<root>/linear-*/` must hold its four files, with a
// reference end state that passes its golden and a broken one that fails
// it. Returns the cases found and, in `problems`, a line for each fault.
// A case is any folder directly inside a `linear-*` folder.
export function checkCases(root) {
  const cases = foldersIn(root)
    .filter((skill) => skill.startsWith('linear-'))
    .flatMap((skill) => foldersIn(join(root, skill)).map((name) => `${skill}/${name}`))
  const problems = cases.flatMap((name) =>
    problemsOf(join(root, name)).map((problem) => `${name}: ${problem}`),
  )
  return { cases, problems }
}

const EVALS = join(dirname(fileURLToPath(import.meta.url)), '..')

describe('the cases under evals/', () => {
  it('each holds its four files, a reference that passes and a broken state that fails', () => {
    expect(checkCases(EVALS).problems).toEqual([])
  })
})

describe('checkCases', () => {
  const roots = []
  afterEach(() => {
    for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true })
  })

  // A temp folder laid out like evals/, holding the files given by path.
  const rootWith = (files) => {
    const root = mkdtempSync(join(tmpdir(), 'eval-cases-'))
    roots.push(root)
    for (const [path, content] of Object.entries(files)) {
      mkdirSync(dirname(join(root, path)), { recursive: true })
      writeFileSync(join(root, path), typeof content === 'string' ? content : JSON.stringify(content))
    }
    return root
  }

  // A whole case: its golden expects one issue, done.
  const aCase = (dir, files = {}) => {
    const done = (statusType) => ({ linear: { issues: [{ id: 'EV-1', statusType }] } })
    const whole = {
      'eval.json': { name: 'done', turns: ['Do EV-1.'] },
      'golden.json': { linear: { issueCount: 1, issues: [{ id: 'EV-1', statusType: 'completed' }] } },
      'reference.json': done('completed'),
      'broken.json': done('started'),
      ...files,
    }
    return Object.fromEntries(
      Object.entries(whole)
        .filter(([, content]) => content !== undefined)
        .map(([file, content]) => [`${dir}/${file}`, content]),
    )
  }

  it('passes a root with no case folders, whatever else it holds', () => {
    const root = rootWith({
      'kit/fake-linear/store.mjs': '',
      'stories/csv-export/seed.mjs': '',
      'linear-writing-plans/README.md': '',
    })
    expect(checkCases(root)).toEqual({ cases: [], problems: [] })
  })

  it('fails a case folder that lacks broken.json, naming the case and the file', () => {
    const root = rootWith(aCase('linear-executing-plans/all-proved', { 'broken.json': undefined }))
    expect(checkCases(root).problems).toEqual([
      'linear-executing-plans/all-proved: missing broken.json',
    ])
  })

  it('passes a whole case, and lists it', () => {
    const root = rootWith(aCase('linear-executing-plans/all-proved'))
    expect(checkCases(root)).toEqual({ cases: ['linear-executing-plans/all-proved'], problems: [] })
  })

  it("fails a case whose reference does not pass its golden, with the matcher's line", () => {
    const reference = { linear: { issues: [{ id: 'EV-1', statusType: 'started' }] } }
    const root = rootWith(aCase('linear-executing-plans/all-proved', { 'reference.json': reference }))
    expect(checkCases(root).problems).toEqual([
      'linear-executing-plans/all-proved: reference.json fails its golden: linear: EV-1 expected statusType completed, found started',
    ])
  })

  it('fails a case whose broken state passes its golden', () => {
    const broken = { linear: { issues: [{ id: 'EV-1', statusType: 'completed' }] } }
    const root = rootWith(aCase('linear-executing-plans/all-proved', { 'broken.json': broken }))
    expect(checkCases(root).problems).toEqual([
      'linear-executing-plans/all-proved: broken.json passes its golden, and must fail it',
    ])
  })

  it('fails a case with a file that is not JSON, naming the file', () => {
    const root = rootWith(aCase('linear-executing-plans/all-proved', { 'golden.json': '{ "linear": ' }))
    expect(checkCases(root).problems).toEqual([
      expect.stringMatching(/^linear-executing-plans\/all-proved: golden\.json is not JSON: /),
    ])
  })

  it('checks every case of every skill, in order', () => {
    const root = rootWith({
      ...aCase('linear-writing-plans/feature', { 'eval.json': undefined }),
      ...aCase('linear-executing-plans/all-proved'),
      ...aCase('linear-executing-plans/not-proved', { 'golden.json': undefined, 'broken.json': undefined }),
    })
    expect(checkCases(root)).toEqual({
      cases: [
        'linear-executing-plans/all-proved',
        'linear-executing-plans/not-proved',
        'linear-writing-plans/feature',
      ],
      problems: [
        'linear-executing-plans/not-proved: missing golden.json',
        'linear-executing-plans/not-proved: missing broken.json',
        'linear-writing-plans/feature: missing eval.json',
      ],
    })
  })
})
