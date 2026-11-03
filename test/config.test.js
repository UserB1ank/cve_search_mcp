import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, chmodSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import test from 'node:test';
import { parse } from 'smol-toml';
import { CLIENTS, DEFAULT_SOURCE, renderConfig } from '../src/config.js';

const bin = fileURLToPath(new URL('../bin/cve-search-mcp.js', import.meta.url));
const cli = (args, options) => spawnSync(process.execPath, [bin, ...args], { encoding: 'utf8', ...options });

test('client configs preserve Unicode, Windows paths and argument boundaries', () => {
  const launcher = { command: 'C:\\Users\\Example User\\工具🚀\\npx.cmd', args: ['--yes', '--package', 'a path; & literal', 'cve-search-mcp'] };
  for (const client of CLIENTS) {
    const output = renderConfig(client, launcher, 'my-cves');
    const entry = client === 'codex' ? parse(output).mcp_servers['my-cves']
      : JSON.parse(output)[client === 'vscode' ? 'servers' : 'mcpServers']['my-cves'];
    assert.equal(entry.command, launcher.command);
    assert.deepEqual(entry.args, launcher.args);
    if (client === 'codex') assert.equal(entry.startup_timeout_sec, 120);
    if (['cursor', 'vscode', 'claude-code'].includes(client)) assert.equal(entry.type, 'stdio');
  }
});

test('CLI emits pinned npx configs and local configs work outside the checkout', () => {
  for (const client of CLIENTS) {
    const result = cli(['config', client]);
    assert.equal(result.status, 0, result.stderr);
    const entry = client === 'codex' ? parse(result.stdout).mcp_servers['cve-search']
      : JSON.parse(result.stdout)[client === 'vscode' ? 'servers' : 'mcpServers']['cve-search'];
    assert.deepEqual(entry.args, ['--yes', '--package', DEFAULT_SOURCE, 'cve-search-mcp']);
  }
  const result = cli(['config', 'generic', '--local'], { cwd: tmpdir() });
  assert.equal(result.status, 0, result.stderr);
  const entry = JSON.parse(result.stdout).mcpServers['cve-search'];
  assert.equal(entry.command, process.execPath);
  assert.deepEqual(entry.args, [bin]);
  assert.equal(spawnSync(entry.command, [...entry.args, '--version'], { cwd: tmpdir() }).status, 0);
});

test('invalid setup and transport options fail without emitting configuration', () => {
  for (const args of [
    ['config', 'codex', '--name', 'x\n[other]'], ['config', 'unknown'],
    ['config', 'codex', '--local', '--source', 'other'], ['install', 'cursor'],
    ['--port', '8000'], ['--transport', 'http', '--port', '0'],
  ]) {
    const result = cli(args);
    assert.notEqual(result.status, 0, args.join(' '));
    assert.equal(result.stdout, '');
  }
});

test('install uses the client CLI, preserves literal arguments, and reports failure', { skip: process.platform === 'win32' }, (t) => {
  const directory = mkdtempSync(join(tmpdir(), 'mcp install '));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const source = join(directory, 'source; & literal.tgz');
  for (const [client, executable] of [['codex', 'codex'], ['claude-code', 'claude']]) {
    const path = join(directory, executable);
    writeFileSync(path, `#!${process.execPath}\nconsole.log(JSON.stringify(process.argv.slice(2))); process.exit(Number(process.env.MCP_TEST_EXIT ?? 0));\n`);
    chmodSync(path, 0o755);
    const env = { ...process.env, PATH: directory + ':' + dirname(process.execPath) };
    const args = ['install', client, '--source', source, '--name', 'my-cves'];
    const result = cli(args, { env });
    assert.equal(result.status, 0, result.stderr);
    const registered = JSON.parse(result.stdout.split('\n')[0]);
    const boundary = registered.indexOf('--');
    assert.equal(registered[boundary - 1], 'my-cves');
    assert.deepEqual(registered.slice(boundary + 2), ['--yes', '--package', source, 'cve-search-mcp']);
    if (client === 'claude-code') assert.ok(registered.includes('user'));
    const failed = cli(args, { env: { ...env, MCP_TEST_EXIT: '7' } });
    assert.equal(failed.status, 1);
    assert.match(failed.stderr, /exit 7/);
    assert.doesNotMatch(failed.stdout, /Registered/);
  }
});
