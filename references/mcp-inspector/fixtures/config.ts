import { fileURLToPath } from "node:url";
import type { ServerConfig } from "../config.js";

export const SERVER = fileURLToPath(new URL("./server.ts", import.meta.url));
/** tsx, resolved from here, so the server starts from any working directory. */
export const TSX = import.meta.resolve("tsx");

/** The fixture server, started with node + tsx (faster than npx), with one fault or none. */
export function fixture(fault = "", extra: Partial<ServerConfig> = {}): ServerConfig {
  return {
    command: process.execPath,
    args: ["--import", TSX, SERVER],
    callable: ["echo", "add"],
    ...extra,
    env: { FAULT: fault, ...(extra.env ?? {}) },
  };
}
