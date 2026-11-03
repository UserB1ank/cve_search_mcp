import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { SSEClientTransport } from '@modelcontextprotocol/sdk/client/sse.js';
import { startNetwork } from '../src/transports.js';
import { startProcess } from '../test-support/process-helper.js';

const bin = fileURLToPath(new URL('../bin/cve-search-mcp.js', import.meta.url));

test('two stdio agents remain independent and stop on EOF or SIGINT', { timeout: 15_000 }, async (t) => {
  const first = await startProcess(t, process.execPath, [bin]);
  const second = await startProcess(t, process.execPath, [bin]);
  assert.notEqual(first.child.pid, second.child.pid);
  first.child.stdin.end();
  assert.equal((await first.exited).code, 0, first.stderr());
  assert.deepEqual((await second.request('ping')).result, {});
  if (process.platform === 'win32') second.child.stdin.end();
  else second.child.kill('SIGINT');
  assert.equal((await second.exited).code, 0, second.stderr());
});

for (const transport of ['http', 'sse']) {
  test(`${transport} supports concurrent clients and releases connections on shutdown`, { timeout: 15_000 }, async (t) => {
    const running = await startNetwork({ transport, port: 0 });
    t.after(() => running.close());
    const url = new URL(`http://127.0.0.1:${running.address.port}/${transport === 'http' ? 'mcp' : 'sse'}`);
    const clients = [new Client({ name: 'first', version: '1' }), new Client({ name: 'second', version: '1' })];
    t.after(async () => { await Promise.all(clients.map((client) => client.close())); });
    const Transport = transport === 'http' ? StreamableHTTPClientTransport : SSEClientTransport;
    await Promise.all(clients.map((client) => client.connect(new Transport(url))));
    assert.deepEqual(await Promise.all(clients.map(async (client) => (await client.listTools()).tools.length)), [6, 6]);
    await clients[0].close();
    await clients[1].ping();
    await clients[1].close();
    await running.close();
    await assert.rejects(fetch(url));
  });
}
