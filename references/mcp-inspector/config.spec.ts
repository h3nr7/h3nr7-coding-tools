import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { ConfigError, findConfig, loadConfig } from "./config.js";

/** A repo with mcp-inspect.json at its root and the kit in tools/mcp-inspector, as in a Python project. */
function repo(config: Record<string, unknown>) {
  const root = mkdtempSync(join(tmpdir(), "mcp-inspect-repo-"));
  writeFileSync(join(root, "mcp-inspect.json"), JSON.stringify(config));
  const kit = join(root, "tools", "mcp-inspector");
  mkdirSync(kit, { recursive: true });
  return { root, kit };
}

describe("loadConfig", () => {
  it("finds mcp-inspect.json in a folder above the working directory", () => {
    const { root, kit } = repo({ command: "uv", args: ["run", "server.py"], callable: ["get_note"] });
    expect(findConfig(kit)).toBe(join(root, "mcp-inspect.json"));
    expect(loadConfig({ cwd: kit })).toEqual({
      command: "uv",
      args: ["run", "server.py"],
      callable: ["get_note"],
      cwd: root,
    });
  });

  it("starts the server in the config's folder, or its cwd relative to that folder", () => {
    const { root, kit } = repo({ command: "python", args: ["-m", "notes"], cwd: "server" });
    expect(loadConfig({ cwd: kit }).cwd).toBe(join(root, "server"));
  });

  it("keeps the file's callable and env when --server overrides the command", () => {
    const { root, kit } = repo({ command: "uv", env: { A: "1" }, callable: ["x"] });
    expect(loadConfig({ cwd: kit, server: "go run ./cmd/server" })).toEqual({
      command: "go",
      args: ["run", "./cmd/server"],
      env: { A: "1" },
      callable: ["x"],
      cwd: root,
    });
  });

  it("uses the working directory when there is only --server", () => {
    const dir = mkdtempSync(join(tmpdir(), "mcp-inspect-bare-"));
    expect(loadConfig({ cwd: dir, server: "python server.py" })).toMatchObject({ command: "python", cwd: dir });
  });

  it("says how to create the file when there is none, with a non-Node example", () => {
    const dir = mkdtempSync(join(tmpdir(), "mcp-inspect-bare-"));
    expect(() => loadConfig({ cwd: dir })).toThrow(ConfigError);
    expect(() => loadConfig({ cwd: dir })).toThrow(/"command": "uv"/);
  });

  it("fails on a --config path that does not exist", () => {
    const dir = mkdtempSync(join(tmpdir(), "mcp-inspect-bare-"));
    expect(() => loadConfig({ cwd: dir, configPath: "nope.json" })).toThrow(/does not exist/);
  });
});
