import assert from 'node:assert/strict';
import test from 'node:test';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { BASE_URL, createMcpServer } from '../src/server.js';

async function connect(t, options) {
  const app = createMcpServer(options);
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: 'test', version: '1' });
  await app.server.connect(serverTransport);
  await client.connect(clientTransport);
  t.after(async () => { await app.close(); await client.close(); });
  return { client, app };
}

test('all six tools preserve arguments, response shapes and API paths', async (t) => {
  let payload;
  let requested;
  const { client } = await connect(t, {
    fetchImpl: async (url) => { requested = url; return Response.json(payload); },
  });
  const cases = [
    ['browse_vendors', {}, '/browse/', ['apache'], ['apache']],
    ['browse_vendors', {}, '/browse/', { vendor: ['apache'] }, ['apache']],
    ['browse_products', { vendor: 'apache' }, '/browse/apache', ['server'], ['server']],
    ['browse_products', { vendor: 'apache' }, '/browse/apache', { product: ['server'] }, ['server']],
    ['search_cves', { vendor: 'apache', product: 'server' }, '/search/apache/server', { results: [] }, { results: [] }],
    ['get_cve', { cve_id: 'CVE-2024-3094' }, '/cve/CVE-2024-3094', { id: 'CVE-2024-3094' }, { id: 'CVE-2024-3094' }],
    ['get_last_cves', {}, '/last/', [{ id: 'CVE-2024-3094' }], [{ id: 'CVE-2024-3094' }]],
    ['get_db_info', {}, '/dbInfo', { db: 'ready' }, { db: 'ready' }],
    ['browse_products', { vendor: 'a/b' }, '/browse/a%2Fb', [], []],
  ];
  const { tools } = await client.listTools();
  assert.equal(tools.length, 6);
  for (const [name, args, path, body, expected] of cases) {
    payload = body;
    const schema = tools.find((tool) => tool.name === name).inputSchema;
    assert.deepEqual(Object.keys(schema.properties), Object.keys(args));
    const result = await client.callTool({ name, arguments: args });
    assert.equal(result.isError, undefined);
    assert.deepEqual(JSON.parse(result.content[0].text), expected);
    assert.deepEqual(result.structuredContent, Array.isArray(expected) ? { result: expected } : expected);
    assert.equal(requested, BASE_URL + path);
  }
});

test('API errors and invalid input are reported as MCP tool errors', async (t) => {
  const { client } = await connect(t, { fetchImpl: async () => new Response('', { status: 503 }) });
  const result = await client.callTool({ name: 'get_db_info', arguments: {} });
  assert.equal(result.isError, true);
  assert.match(result.content[0].text, /503/);
  const invalid = await client.callTool({ name: 'get_cve', arguments: {} });
  assert.equal(invalid.isError, true);
});

test('request timeouts and shutdown cancel pending upstream work', async (t) => {
  let started;
  const startedPromise = new Promise((resolve) => { started = resolve; });
  let upstreamSignal;
  const fetchImpl = async (_, { signal }) => {
    upstreamSignal = signal;
    started();
    return new Promise((resolve, reject) => {
      signal.addEventListener('abort', () => reject(signal.reason), { once: true });
    });
  };
  const { client } = await connect(t, { fetchImpl, timeout: 20 });
  const call = client.callTool({ name: 'get_db_info', arguments: {} });
  await startedPromise;
  const result = await call;
  assert.equal(result.isError, true);
  assert.equal(upstreamSignal.aborted, true);

  let signal;
  const app = createMcpServer({ fetchImpl: async (_, options) => {
    signal = options.signal;
    return Response.json({});
  } });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const other = new Client({ name: 'cleanup', version: '1' });
  await app.server.connect(serverTransport);
  await other.connect(clientTransport);
  await other.callTool({ name: 'get_db_info', arguments: {} });
  await app.close();
  assert.equal(signal.aborted, true);
  await other.close();
});
