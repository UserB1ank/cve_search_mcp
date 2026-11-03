import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import spawn from 'cross-spawn';
import { findExecutable } from '../src/config.js';
import { startProcess } from '../test-support/process-helper.js';

test('packed npm package runs through npx with an empty cache and independent agents', { timeout: 120_000 }, async (t) => {
  const directory = mkdtempSync(join(tmpdir(), 'cve npx deployment '));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const root = fileURLToPath(new URL('../', import.meta.url));
  const packed = spawn.sync('npm', ['pack', '--json', '--pack-destination', directory], {
    cwd: root, encoding: 'utf8',
  });
  assert.equal(packed.status, 0, packed.stderr);
  const [manifest] = JSON.parse(packed.stdout);
  assert.ok(manifest.files.some((file) => file.path === 'bin/cve-search-mcp.js'));
  assert.ok(manifest.files.some((file) => file.path === 'src/server.js'));
  assert.ok(manifest.files.every((file) => !/node_modules|\.py$|\.venv|test\//.test(file.path)));
  const source = join(directory, manifest.filename);
  const args = ['--yes', '--package', source, 'cve-search-mcp'];
  const env = { ...process.env, npm_config_cache: join(directory, 'cache'), npm_config_update_notifier: 'false' };
  const npx = findExecutable('npx');
  assert.ok(npx, 'npx must be available');
  // The working directory contains no checkout or node_modules.
  const first = await startProcess(t, npx, args, { cwd: directory, env });
  const second = await startProcess(t, npx, args, { cwd: directory, env });
  first.child.stdin.end();
  assert.equal((await first.exited).code, 0, first.stderr());
  assert.deepEqual((await second.request('ping')).result, {});
  second.child.stdin.end();
  assert.equal((await second.exited).code, 0, second.stderr());
});
