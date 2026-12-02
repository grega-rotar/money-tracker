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

async function authHeaders(): Promise<Record<string, string>> {
  if (Platform.OS === "web") return {}; // the HttpOnly cookie travels on its own
  // Native: the session lives in secure storage; getCookie() is async in @better-auth/expo.
  const getCookie = (authClient as unknown as { getCookie?: () => Promise<string> | string }).getCookie;
  const cookie = await getCookie?.();
  return cookie ? { cookie } : {};
}

/** Calls the API under /api. Throws ApiError with the server's `error` message. */
export async function api<T>(path: string, opts: { method?: string; body?: unknown; form?: FormData } = {}): Promise<T> {
  const headers: Record<string, string> = { ...(await authHeaders()) };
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
    // Web sends the HttpOnly cookie; native sends the stored one in the header above.
    credentials: Platform.OS === "web" ? "include" : "omit",
  });
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(res.status, (data && data.error) || "Something went wrong. Try again.", data?.code);
  return data as T;
}
