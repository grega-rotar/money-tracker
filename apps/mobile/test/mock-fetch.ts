type MockResponse = { status: number; body: unknown };
export type FetchCall = { method: string; path: string; body: unknown };

/**
 * Replaces global fetch with a router keyed by "METHOD /path". Unmatched requests
 * return 404. Returns the recorded calls so tests can assert what was (not) sent.
 */
export function mockFetch(routes: Record<string, MockResponse | ((body: unknown) => MockResponse | Promise<MockResponse>)>) {
  const calls: FetchCall[] = [];
  const fn = jest.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url, "http://localhost");
    const method = (init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase();
    let body: unknown = undefined;
    if (typeof init?.body === "string") {
      try {
        body = JSON.parse(init.body);
      } catch {
        body = init.body;
      }
    } else if (init?.body) body = init.body;
    calls.push({ method, path: url.pathname + url.search, body });
    const route = routes[`${method} ${url.pathname}`] ?? routes[`${method} ${url.pathname}${url.search}`];
    const res = typeof route === "function" ? await route(body) : route;
    const r = res ?? { status: 404, body: { error: "Not found" } };
    return new Response(JSON.stringify(r.body), {
      status: r.status,
      headers: { "content-type": "application/json" },
    });
  });
  // Expo installs fetch as a lazy getter, so plain assignment is ignored.
  Object.defineProperty(globalThis, "fetch", { value: fn, writable: true, configurable: true });
  return calls;
}
