import { parseArgs } from 'node:util';
import { isAbsolute, resolve } from 'node:path';
import { CLIENTS, DEFAULT_SOURCE, findExecutable, launchConfig, registrationCommand, renderConfig } from './config.js';
import { version } from './server.js';

const help = `CVE search MCP server (Node.js)

Usage:
  cve-search-mcp                          Start stdio (managed by your MCP client)
  cve-search-mcp install codex            Register with Codex
  cve-search-mcp install claude-code      Register with Claude Code (user scope)
  cve-search-mcp config <client>          Print configuration without editing files
  cve-search-mcp --transport http|sse [--host 127.0.0.1] [--port 8000]

Clients: ${CLIENTS.join(', ')}
Setup options:
  --source <npm-spec>   Package/version, GitHub archive URL, or local .tgz
                       Default: ${DEFAULT_SOURCE}
  --npx <path>          npx executable (auto-detected)
  --local               Use this checkout directly via Node.js
  --name <name>         MCP server name (default: cve-search)
  --help, --version
`;

async function register(command) {
  const executable = findExecutable(command[0]);
  if (!executable) throw new Error(`${command[0]} CLI was not found. Use 'config' for manual setup.`);
  // On Windows the standard npm/client launchers are .cmd files. cross-spawn
  // handles their quoting without interpolating arguments into a shell command.
  const { default: crossSpawn } = await import('cross-spawn');
  await new Promise((resolve, reject) => {
    const child = crossSpawn(executable, command.slice(1), { stdio: 'inherit' });
    child.once('error', reject);
    child.once('exit', (code, signal) => {
      if (code === 0) resolve();
      else reject(new Error(`Client registration failed (${signal ?? `exit ${code}`}).`));
    });
  });
}

export async function main(argv = process.argv.slice(2)) {
  const { values, positionals } = parseArgs({ args: argv, allowPositionals: true, options: {
    help: { type: 'boolean', short: 'h' }, version: { type: 'boolean' },
    transport: { type: 'string' }, host: { type: 'string' }, port: { type: 'string' },
    source: { type: 'string' }, npx: { type: 'string' }, local: { type: 'boolean' },
    name: { type: 'string' },
  } });
  if (values.help) { console.log(help); return; }
  if (values.version) { console.log(version); return; }

  if (positionals.length) {
    const [action, client, ...extra] = positionals;
    if (!['config', 'install'].includes(action) || !CLIENTS.includes(client) || extra.length) {
      throw new Error('Expected config <client> or install codex|claude-code. Use --help for details.');
    }
    if (values.transport || values.host || values.port) throw new Error('Transport options cannot be combined with setup commands.');
    if (values.local && values.source) throw new Error('--local and --source cannot be combined.');
    const name = values.name ?? 'cve-search';
    if (!/^[A-Za-z0-9_-]+$/.test(name)) throw new Error('--name must contain only letters, numbers, underscores or hyphens.');
    let source = values.source;
    if (source && (/^\.{1,2}[\\/]/.test(source) || isAbsolute(source))) source = resolve(source);
    const launcher = launchConfig({ source, npx: values.npx, local: values.local });
    if (action === 'config') { process.stdout.write(renderConfig(client, launcher, name)); return; }
    if (!values.local && !findExecutable(launcher.command)) throw new Error('npx was not found; install Node.js or specify --npx.');
    await register(registrationCommand(client, launcher, name));
    console.log(`Registered ${name} in ${client}. Restart the client to connect.`);
    return;
  }
  if (values.source || values.npx || values.local || values.name) throw new Error('Setup options require config or install.');
  const transport = values.transport ?? 'stdio';
  if (!['stdio', 'http', 'sse'].includes(transport)) throw new Error('--transport must be stdio, http or sse.');
  if (transport === 'stdio' && (values.host || values.port)) throw new Error('--host and --port require HTTP/SSE transport.');
  const port = values.port === undefined ? 8000 : Number(values.port);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('--port must be between 1 and 65535.');
  const { startNetwork, startStdio } = await import('./transports.js');
  const running = transport === 'stdio' ? await startStdio()
    : await startNetwork({ transport, host: values.host ?? '127.0.0.1', port });
  if (transport !== 'stdio') console.error(`CVE MCP listening on ${values.host ?? '127.0.0.1'}:${port}/${transport === 'http' ? 'mcp' : 'sse'}`);
  await new Promise((resolve, reject) => {
    let stopping = false;
    const stop = () => {
      if (stopping) return;
      stopping = true;
      process.off('SIGINT', stop);
      process.off('SIGTERM', stop);
      process.stdin.off('end', stop);
      running.close().then(resolve, reject);
    };
    process.once('SIGINT', stop);
    process.once('SIGTERM', stop);
    if (transport === 'stdio') {
      process.stdin.once('end', stop);
      if (process.stdin.readableEnded) stop();
    }
  });
}
