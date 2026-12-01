import type { Context } from "hono";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID.test(value);
}

/** Another user's record and a missing one look the same: 404, never 403. */
export function notFound(c: Context) {
  return c.json({ error: "Not found" }, 404);
}

export function unprocessable(c: Context, error: string) {
  return c.json({ error }, 422);
}

/** Parses a JSON body; returns an empty object for a missing or malformed body. */
export async function readJson(c: Context): Promise<Record<string, unknown>> {
  try {
    const body = await c.req.json();
    return body && typeof body === "object" && !Array.isArray(body) ? (body as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}
