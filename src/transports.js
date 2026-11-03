import { createServer } from 'node:http';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { SSEServerTransport } from '@modelcontextprotocol/sdk/server/sse.js';
import { createMcpServer } from './server.js';

export async function startStdio(options) {
  const app = createMcpServer(options);
  await app.server.connect(new StdioServerTransport());
  return { close: () => app.close() };
}

export async function startNetwork({ transport, host = '127.0.0.1', port = 8000, ...options }) {
  const apps = new Set();
  const sessions = new Map();
  let closing = false;

  function application() {
    const app = createMcpServer(options);
    const close = app.close;
    app.close = async () => {
      apps.delete(app);
      await close();
    };
    apps.add(app);
    return app;
  }

  const http = createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://localhost');
      if (closing) {
        res.writeHead(503).end();
      } else if (transport === 'http' && url.pathname === '/mcp') {
        if (req.method !== 'POST') {
          res.writeHead(405, { Allow: 'POST' }).end();
          return;
        }
        // Requests carry no server state, so concurrent clients cannot share a session.
        const app = application();
        res.once('close', () => void app.close().catch(console.error));
        const channel = new StreamableHTTPServerTransport({
          sessionIdGenerator: undefined, enableJsonResponse: true,
        });
        await app.server.connect(channel);
        await channel.handleRequest(req, res);
      } else if (transport === 'sse' && url.pathname === '/sse' && req.method === 'GET') {
        const app = application();
        const channel = new SSEServerTransport('/messages/', res);
        sessions.set(channel.sessionId, channel);
        res.once('close', () => {
          sessions.delete(channel.sessionId);
          void app.close().catch(console.error);
        });
        await app.server.connect(channel);
      } else if (transport === 'sse' && url.pathname === '/messages/' && req.method === 'POST') {
        const channel = sessions.get(url.searchParams.get('sessionId'));
        if (channel) await channel.handlePostMessage(req, res);
        else res.writeHead(404).end('Unknown session');
      } else {
        res.writeHead(404).end('Not found');
      }
    } catch (error) {
      console.error(error.message);
      if (!res.headersSent) res.writeHead(500).end('MCP request failed');
      else res.destroy();
    }
  });
  await new Promise((resolve, reject) => {
    http.once('error', reject);
    http.listen(port, host, resolve);
  });
  return {
    address: http.address(),
    async close() {
      if (closing) return;
      closing = true;
      const stopped = new Promise((resolve) => http.close(resolve));
      await Promise.allSettled([...apps].map((app) => app.close()));
      http.closeAllConnections();
      await stopped;
    },
  };
}
