import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

/** How to start the server under inspection, and what may be called. */
export interface ServerConfig {
  /** The executable, in any language: "npx", "node", "uv", "python", "go", a binary. */
  command: string;
  args?: string[];
  /** Added to the inherited environment. */
  env?: Record<string, string>;
  cwd?: string;
  /**
   * Tools that `check` and Claude's checks may call. Missing or empty means
   * none: every tool is still listed and schema-checked, but never called.
   */
  callable?: string[];
}

export const CONFIG_FILE = "mcp-inspect.json";

export class ConfigError extends Error {}

/** Split a command line on spaces, keeping "quoted" and 'quoted' parts whole. */
export function splitCommand(line: string): string[] {
  const parts: string[] = [];
  const re = /"([^"]*)"|'([^']*)'|(\S+)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(line)) !== null) parts.push(m[1] ?? m[2] ?? m[3]);
  return parts;
}

/**
 * Find mcp-inspect.json: in `from`, then in each folder above it. The kit can
 * live in its own Node folder (tools/mcp-inspector/ in a Python or Go repo)
 * and still find the project's config at the root.
 */
export function findConfig(from: string): string | undefined {
  let dir = resolve(from);
  for (;;) {
    const candidate = join(dir, CONFIG_FILE);
    if (existsSync(candidate)) return candidate;
    const up = dirname(dir);
    if (up === dir) return undefined;
    dir = up;
  }
}

/**
 * The server config: `--server "<cmd>"` wins over `mcp-inspect.json`. A
 * `--server` keeps the file's `env`, `cwd` and `callable` when the file exists.
 * The server starts in the config file's folder (or its `cwd`, relative to
 * that folder); with no file, in the working directory.
 */
export function loadConfig(opts: { server?: string; configPath?: string; cwd?: string } = {}): ServerConfig {
  const cwd = opts.cwd ?? process.cwd();
  let path: string | undefined;
  if (opts.configPath) {
    path = resolve(cwd, opts.configPath);
    if (!existsSync(path)) throw new ConfigError(`${path} does not exist`);
  } else {
    path = findConfig(cwd);
  }

  let file: Partial<ServerConfig> = {};
  if (path) {
    try {
      file = JSON.parse(readFileSync(path, "utf8"));
    } catch (e) {
      throw new ConfigError(`${path} is not valid JSON: ${(e as Error).message}`);
    }
  }
  const base = path ? dirname(path) : cwd;
  const serverCwd = file.cwd ? resolve(base, file.cwd) : base;

  if (opts.server) {
    const [command, ...args] = splitCommand(opts.server);
    if (!command) throw new ConfigError("--server is empty");
    return { ...file, cwd: serverCwd, command, args };
  }
  if (!file.command) {
    throw new ConfigError(
      `No server to inspect. Pass --server "<command>", or create ${CONFIG_FILE} in the project root:\n` +
        `  { "command": "npx", "args": ["tsx", "src/server.ts"], "callable": [] }\n` +
        `  { "command": "uv", "args": ["run", "server.py"], "callable": [] }`,
    );
  }
  return { ...file, cwd: serverCwd, command: file.command };
}
