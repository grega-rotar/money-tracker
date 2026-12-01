import net from "node:net";

/** A localhost port with nothing listening on it (SMTP "refuses the connection"). */
export async function closedPort(): Promise<number> {
  const server = net.createServer();
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const { port } = server.address() as net.AddressInfo;
  await new Promise<void>((r) => server.close(() => r()));
  return port;
}

export function linkIn(text: string, prefix: string): string {
  const escaped = prefix.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const m = text.match(new RegExp(`${escaped}[^\\s"<>]*`));
  if (!m) throw new Error(`no link starting with ${prefix} in:\n${text}`);
  return m[0];
}
