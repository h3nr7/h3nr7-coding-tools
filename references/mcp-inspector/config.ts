import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

/** How to start the server under inspection, and what may be called. */
export interface ServerConfig {
  /** The executable, e.g. "node" or "npx". */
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
 * The server config: `--server "<cmd>"` wins over `mcp-inspect.json`. A
 * `--server` keeps the file's `env`, `cwd` and `callable` when the file exists.
 */
export function loadConfig(opts: { server?: string; configPath?: string; cwd?: string } = {}): ServerConfig {
  const cwd = opts.cwd ?? process.cwd();
  const path = resolve(cwd, opts.configPath ?? CONFIG_FILE);
  let file: Partial<ServerConfig> = {};
  if (existsSync(path)) {
    try {
      file = JSON.parse(readFileSync(path, "utf8"));
    } catch (e) {
      throw new ConfigError(`${path} is not valid JSON: ${(e as Error).message}`);
    }
  } else if (opts.configPath) {
    throw new ConfigError(`${path} does not exist`);
  }

  if (opts.server) {
    const [command, ...args] = splitCommand(opts.server);
    if (!command) throw new ConfigError("--server is empty");
    return { ...file, cwd: file.cwd ? resolve(cwd, file.cwd) : cwd, command, args };
  }
  if (!file.command) {
    throw new ConfigError(
      `No server to inspect. Pass --server "<command>", or create ${CONFIG_FILE} in the project root:\n` +
        `  { "command": "npx", "args": ["tsx", "src/server.ts"], "callable": [] }`,
    );
  }
  return { ...file, cwd: file.cwd ? resolve(cwd, file.cwd) : cwd, command: file.command };
}
