import { Ajv2020 } from "ajv/dist/2020.js";

const ajv = new Ajv2020({ strict: false, allErrors: true, validateFormats: false });

export type Compiled =
  | { ok: true; validate: (data: unknown) => { ok: true } | { ok: false; error: string } }
  | { ok: false; error: string };

/**
 * Compile a JSON Schema as a tool's inputSchema or outputSchema. The `$schema`
 * key is dropped so draft-07 and 2020-12 schemas both compile.
 */
export function compileSchema(schema: unknown): Compiled {
  if (typeof schema !== "object" || schema === null || Array.isArray(schema)) {
    return { ok: false, error: "is not an object" };
  }
  const { $schema: _ignored, ...rest } = schema as Record<string, unknown>;
  try {
    const fn = ajv.compile(rest);
    return {
      ok: true,
      validate: (data) => (fn(data) ? { ok: true } : { ok: false, error: ajv.errorsText(fn.errors) }),
    };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}
