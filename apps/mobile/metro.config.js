// Learn more https://docs.expo.dev/guides/customizing-metro
const http = require("node:http");
const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);

// Test files live next to the screens they test (including inside app/), but
// Expo Router treats every file in app/ as a route. Keep them out of the bundle.
const testFiles = /.*\.test\.[jt]sx?$/;
const existing = config.resolver.blockList;
config.resolver.blockList = existing ? [].concat(existing, testFiles) : testFiles;

// Local development: proxy /api to the API so the web build and the API share one
// origin, as Caddy does in production (session cookie with SameSite=Lax, no CORS).
const apiTarget = new URL(process.env.API_PROXY_TARGET || "http://localhost:3000");
config.server = config.server || {};
config.server.enhanceMiddleware = (middleware) => (req, res, next) => {
  if (!req.url || !req.url.startsWith("/api/")) return middleware(req, res, next);
  const upstream = http.request(
    {
      host: apiTarget.hostname,
      port: apiTarget.port,
      method: req.method,
      path: req.url,
      headers: { ...req.headers, "x-forwarded-for": req.socket.remoteAddress || "127.0.0.1" },
    },
    (up) => {
      res.writeHead(up.statusCode || 502, up.headers);
      up.pipe(res);
    },
  );
  upstream.on("error", () => {
    res.writeHead(502, { "content-type": "application/json" });
    res.end(JSON.stringify({ error: "API unavailable" }));
  });
  req.pipe(upstream);
};

module.exports = config;
