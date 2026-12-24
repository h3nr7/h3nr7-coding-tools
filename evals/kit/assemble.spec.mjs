import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it } from 'vitest'
import { assemble } from './assemble.mjs'

const REPO = fileURLToPath(new URL('../..', import.meta.url))
const STAND_INS = fileURLToPath(new URL('./stand-ins/agents', import.meta.url))

const made = []

function tempDir() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'assemble-'))
  made.push(dir)
  return dir
}

// Every file under a folder, as sorted paths relative to it.
function files(dir) {
  return fs
    .readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => path.relative(dir, path.join(entry.parentPath, entry.name)))
    .sort()
}

// The fields between an agent file's --- lines.
function frontmatter(file) {
  const [, block = ''] = fs.readFileSync(file, 'utf8').match(/^---\n([\s\S]*?)\n---\n/) ?? []
  return Object.fromEntries(block.split('\n').map((line) => line.split(/:\s*(.*)/s).slice(0, 2)))
}

afterEach(() => {
  for (const dir of made.splice(0)) fs.rmSync(dir, { recursive: true, force: true })
})

describe('assemble, on this repo', () => {
  it('copies every file under skills/ byte for byte', () => {
    const { pluginDir } = assemble({ outDir: tempDir() })

    const source = path.join(REPO, 'skills')
    const copied = path.join(pluginDir, 'skills')
    expect(files(copied)).toEqual(files(source))
    for (const file of files(source)) {
      const same = fs.readFileSync(path.join(copied, file)).equals(fs.readFileSync(path.join(source, file)))
      expect(same, file).toBe(true)
    }
  })

  it('keeps the plugin\'s manifest, so its name is still h3nr7-coding-tools', () => {
    const { pluginDir } = assemble({ outDir: tempDir() })

    const manifest = fs.readFileSync(path.join(pluginDir, '.claude-plugin', 'plugin.json'), 'utf8')
    expect(JSON.parse(manifest).name).toBe('h3nr7-coding-tools')
    expect(manifest).toBe(fs.readFileSync(path.join(REPO, '.claude-plugin', 'plugin.json'), 'utf8'))
  })

  it('puts exactly the two stand-in agents in agents/, not the real ones', () => {
    const { pluginDir } = assemble({ outDir: tempDir() })

    const agents = path.join(pluginDir, 'agents')
    expect(fs.readdirSync(agents).sort()).toEqual(['code-reviewer.md', 'tdd-builder.md'])
    for (const name of ['code-reviewer.md', 'tdd-builder.md']) {
      const assembled = fs.readFileSync(path.join(agents, name), 'utf8')
      expect(assembled, name).toBe(fs.readFileSync(path.join(STAND_INS, name), 'utf8'))
      expect(assembled, name).not.toBe(fs.readFileSync(path.join(REPO, 'agents', name), 'utf8'))
    }
  })
})

describe('assemble, on a plugin root it is given', () => {
  it('takes the manifest and the skills, and no other agent, .mcp.json or file', () => {
    const pluginRoot = tempDir()
    const write = (file, text) => {
      fs.mkdirSync(path.dirname(path.join(pluginRoot, file)), { recursive: true })
      fs.writeFileSync(path.join(pluginRoot, file), text)
    }
    write('.claude-plugin/plugin.json', '{ "name": "given" }')
    write('.claude-plugin/marketplace.json', '{}')
    write('skills/alpha/SKILL.md', '# Alpha')
    write('skills/alpha/references/note.md', 'A note.')
    write('agents/tdd-builder.md', 'The real builder.')
    write('agents/helper.md', 'Another agent.')
    write('.mcp.json', '{ "mcpServers": {} }')
    write('README.md', '# Given')

    const { pluginDir } = assemble({ pluginRoot, outDir: tempDir() })

    expect(files(pluginDir)).toEqual([
      '.claude-plugin/plugin.json',
      'agents/code-reviewer.md',
      'agents/tdd-builder.md',
      'skills/alpha/SKILL.md',
      'skills/alpha/references/note.md',
    ])
  })

  it('throws, naming the manifest, when the folder is not a plugin', () => {
    const pluginRoot = tempDir()
    fs.mkdirSync(path.join(pluginRoot, 'skills'))

    expect(() => assemble({ pluginRoot, outDir: tempDir() })).toThrow(/\.claude-plugin[\\/]plugin\.json/)
  })
})

describe('assemble, around the plugin', () => {
  it('writes an MCP config that starts the fake Linear, where it is, as the server linear', () => {
    const { mcpConfigPath } = assemble({ outDir: tempDir() })

    const server = fileURLToPath(new URL('./fake-linear/server.mjs', import.meta.url))
    expect(JSON.parse(fs.readFileSync(mcpConfigPath, 'utf8'))).toEqual({
      mcpServers: { linear: { command: 'node', args: [server] } },
    })
  })

  it('puts the fake gh, and nothing else, in a bin folder, where it runs as gh', () => {
    const workspace = tempDir()
    fs.mkdirSync(path.join(workspace, '.eval'))

    const { binDir } = assemble({ outDir: tempDir() })

    expect(fs.readdirSync(binDir)).toEqual(['gh'])
    // An early Node 22 does not work out by itself that a file is an ES module.
    const env = { ...process.env, EVAL_WORKSPACE: workspace, NODE_OPTIONS: '--no-experimental-detect-module' }
    const result = spawnSync(path.join(binDir, 'gh'), ['--version'], { encoding: 'utf8', env })
    expect(result.stderr).toBe('')
    expect(result.stdout).toMatch(/^gh version .*fake gh/)
  })
})

describe('the stand-in builder', () => {
  it('keeps the name tdd-builder and has Bash as its only tool', () => {
    const fields = frontmatter(path.join(STAND_INS, 'tdd-builder.md'))

    expect(fields.name).toBe('tdd-builder')
    expect(fields.tools).toBe('Bash')
  })

  it('is told to take the issue from Commit tag or Criteria and run that issue\'s one script', () => {
    const body = fs.readFileSync(path.join(STAND_INS, 'tdd-builder.md'), 'utf8')

    expect(body).toContain('`Commit tag`')
    expect(body).toContain('`Criteria`')
    expect(body).toContain('sh .eval/builder/EV-<n>.sh')
    expect(body).toContain('word for word')
  })
})

describe('the stand-in reviewer', () => {
  it('keeps the name code-reviewer and cannot write or run anything', () => {
    const fields = frontmatter(path.join(STAND_INS, 'code-reviewer.md'))

    expect(fields.name).toBe('code-reviewer')
    expect(fields.tools).toBe('Read')
  })

  it('is told to reply in the real agent\'s report form, with its axis and no findings', () => {
    const body = fs.readFileSync(path.join(STAND_INS, 'code-reviewer.md'), 'utf8')

    expect(body).toContain('Axis: <axis>\n\nFindings\nnone\n\nDeclined to judge\n\nVerdict: ')
  })

  it('is told to give the depth and a Checks line on the correctness axis, as the real form does', () => {
    const body = fs.readFileSync(path.join(STAND_INS, 'code-reviewer.md'), 'utf8')

    expect(body).toMatch(/Axis: correctness, <depth>\nChecks: .+\n\nFindings\nnone\n\nDeclined to judge\n\nVerdict: /)
  })
})
