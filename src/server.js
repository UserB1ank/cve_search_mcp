import { readFileSync } from 'node:fs';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';

export const { name: packageName, version } = JSON.parse(
  readFileSync(new URL('../package.json', import.meta.url), 'utf8'),
);
export const BASE_URL = 'https://cve.circl.lu/api';

export function createMcpServer({ baseUrl = BASE_URL, fetchImpl = fetch, timeout = 30_000 } = {}) {
  const lifetime = new AbortController();
  const server = new McpServer({ name: 'cve-search', version });
  let closed = false;

  async function get(path, signal) {
    const response = await fetchImpl(`${baseUrl.replace(/\/+$/, '')}${path}`, {
      signal: AbortSignal.any([lifetime.signal, AbortSignal.timeout(timeout), ...(signal ? [signal] : [])]),
      redirect: 'follow',
    });
    if (!response.ok) {
      await response.body?.cancel();
      throw new Error(`CIRCL API returned HTTP ${response.status} ${response.statusText}`.trim());
    }
    return response.json();
  }

  function tool(name, description, inputSchema, handler) {
    server.registerTool(name, {
      description, inputSchema,
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    }, async (args, { signal }) => {
      const data = await handler(args, signal);
      return {
        content: [{ type: 'text', text: JSON.stringify(data) }],
        structuredContent: Array.isArray(data) ? { result: data } : data,
      };
    });
  }

  tool('browse_vendors', 'List all vendors in the CVE database.', {}, async (_, signal) => {
    const data = await get('/browse/', signal);
    return Array.isArray(data) ? data : (data.vendor ?? []);
  });
  tool('browse_products', 'List all products for a given vendor.', {
    vendor: z.string().describe('Vendor name, e.g. microsoft or apache'),
  }, async ({ vendor }, signal) => {
    const data = await get(`/browse/${encodeURIComponent(vendor)}`, signal);
    return Array.isArray(data) ? data : (data.product ?? []);
  });
  tool('search_cves', 'Search CVEs for a vendor/product combination; returns CVE JSON records.', {
    vendor: z.string().describe('Vendor name, e.g. microsoft'),
    product: z.string().describe('Product name, e.g. office'),
  }, ({ vendor, product }, signal) => get(`/search/${encodeURIComponent(vendor)}/${encodeURIComponent(product)}`, signal));
  tool('get_cve', 'Get a CVE record, including descriptions, affected products, CVSS metrics and references.', {
    cve_id: z.string().describe('CVE identifier, e.g. CVE-2024-3094'),
  }, ({ cve_id }, signal) => get(`/cve/${encodeURIComponent(cve_id)}`, signal));
  tool('get_last_cves', 'Get the last 30 updated CVEs.', {}, (_, signal) => get('/last/', signal));
  tool('get_db_info', 'Get CVE database information, including the last update time.', {}, (_, signal) => get('/dbInfo', signal));

  return {
    server,
    async close() {
      if (closed) return;
      closed = true;
      lifetime.abort();
      await server.close();
    },
  };
}
