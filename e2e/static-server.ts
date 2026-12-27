import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { extname, join, normalize } from 'node:path';

const types: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8', '.webmanifest': 'application/manifest+json',
};

export interface StaticServer {
  /** With the trailing slash. */
  url: string;
  /** Serves another folder from now on, as after a new deployment. */
  publish(folder: string): void;
  /** Everything that was asked for since the last call. */
  takeRequests(): string[];
  /** Nobody gets an answer any more. */
  stop(): Promise<void>;
}

/** Serves `folder` below `path` and nothing else, like GitHub Pages. */
export async function serve(folder: string, path: string): Promise<StaticServer> {
  let current = folder;
  let requests: string[] = [];
  const server = createServer(async (request, response) => {
    const { pathname } = new URL(request.url!, 'http://localhost');
    requests.push(pathname);
    try {
      if (!pathname.startsWith(path)) throw new Error('outside');
      const name = normalize(decodeURIComponent(pathname.slice(path.length))) || '.';
      const file = join(current, name === '.' ? 'index.html' : name);
      if (!file.startsWith(current)) throw new Error('outside');
      const content = await readFile(file);
      // GitHub Pages lets browsers keep everything for ten minutes, the service worker included.
      response.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream', 'cache-control': 'max-age=600' });
      response.end(content);
    } catch {
      response.writeHead(404).end();
    }
  });
  await new Promise<void>((resolve) => { server.listen(0, 'localhost', resolve); });
  return {
    url: `http://localhost:${(server.address() as AddressInfo).port}${path}`,
    publish: (next) => { current = next; },
    takeRequests() {
      const taken = requests;
      requests = [];
      return taken;
    },
    stop: () => new Promise((resolve) => {
      if (!server.listening) {
        resolve();
        return;
      }
      server.close(() => resolve());
      server.closeAllConnections();
    }),
  };
}
