import { Platform } from "react-native";
import { authClient } from "./auth-client";
import { apiOrigin } from "./config";

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    /** The server's machine-readable `code` (AI_UNAVAILABLE, RATE_LIMITED, ...), if any. */
    readonly code?: string,
  ) {
    super(message);
  }
}

function authHeaders(): Record<string, string> {
  if (Platform.OS === "web") return {}; // the HttpOnly cookie travels on its own
  const getCookie = (authClient as unknown as { getCookie?: () => string }).getCookie;
  const cookie = getCookie?.();
  return cookie ? { cookie } : {};
}

/** Calls the API under /api. Throws ApiError with the server's `error` message. */
export async function api<T>(path: string, opts: { method?: string; body?: unknown; form?: FormData } = {}): Promise<T> {
  const headers: Record<string, string> = { ...authHeaders() };
  let body: BodyInit | undefined;
  if (opts.form) body = opts.form;
  else if (opts.body !== undefined) {
    headers["content-type"] = "application/json";
    body = JSON.stringify(opts.body);
  }
  const res = await fetch(`${apiOrigin()}/api${path}`, {
    method: opts.method ?? "GET",
    headers,
    body,
    credentials: "include",
  });
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(res.status, (data && data.error) || "Something went wrong. Try again.", data?.code);
  return data as T;
}
