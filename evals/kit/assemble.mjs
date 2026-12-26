// Builds what a run loads around the skills under test: a copy of the
// plugin with stand-in agents, an MCP config holding only the fake Linear,
// and a bin folder holding only the fake gh.
//
// The skills and the manifest are copied unchanged, so the plugin keeps its
// name and a skill's dispatch of `<name>:tdd-builder` reaches the stand-in.
// The plugin's own agents and its .mcp.json are left behind. The kit's own
// files are used where they are: the config names server.mjs by its path,
// and bin/gh is a link, so each still runs inside this package and as an ES
// module.

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const REPO = fileURLToPath(new URL('../..', import.meta.url))
const STAND_INS = fileURLToPath(new URL('./stand-ins/agents', import.meta.url))
const FAKE_LINEAR = fileURLToPath(new URL('./fake-linear/server.mjs', import.meta.url))
const FAKE_GH = fileURLToPath(new URL('./fake-gh/gh', import.meta.url))

// pluginRoot is the plugin whose skills are under test: this repo unless
// one is given. outDir is a fresh folder for the three things returned.
export function assemble({ pluginRoot = REPO, outDir }) {
  const pluginDir = path.join(outDir, 'plugin')
  for (const kept of ['.claude-plugin/plugin.json', 'skills']) {
    fs.cpSync(path.join(pluginRoot, kept), path.join(pluginDir, kept), { recursive: true })
  }
  fs.cpSync(STAND_INS, path.join(pluginDir, 'agents'), { recursive: true })

  const mcpConfigPath = path.join(outDir, 'mcp.json')
  const mcpConfig = { mcpServers: { linear: { command: 'node', args: [FAKE_LINEAR] } } }
  fs.writeFileSync(mcpConfigPath, JSON.stringify(mcpConfig, null, 2) + '\n')

  const binDir = path.join(outDir, 'bin')
  fs.mkdirSync(binDir)
  fs.symlinkSync(FAKE_GH, path.join(binDir, 'gh'))

  return { pluginDir, mcpConfigPath, binDir }
}
