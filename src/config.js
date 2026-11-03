import { delimiter, dirname, isAbsolute, join, resolve } from 'node:path';
import { accessSync, constants } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { packageName, version } from './server.js';

export const CLIENTS = ['codex', 'claude-code', 'claude-desktop', 'cursor', 'vscode', 'generic'];
export const DEFAULT_SOURCE = `${packageName}@${version}`;
export const entryPoint = fileURLToPath(new URL('../bin/cve-search-mcp.js', import.meta.url));

export function findExecutable(command, env = process.env) {
  const directories = isAbsolute(command) || /[\\/]/.test(command)
    ? [''] : (env.PATH ?? env.Path ?? '').split(delimiter);
  const extensions = process.platform === 'win32'
    ? ['', ...(env.PATHEXT ?? '.EXE;.CMD;.BAT').split(';')] : [''];
  for (const directory of directories) {
    for (const extension of extensions) {
      const path = resolve(directory, command + extension);
      try {
        accessSync(path, process.platform === 'win32' ? constants.F_OK : constants.X_OK);
        return path;
      } catch { /* Try the next PATH entry. */ }
    }
  }
  return undefined;
}

export function launchConfig({ source = DEFAULT_SOURCE, npx = 'npx', local = false } = {}) {
  if (local) return { command: process.execPath, args: [entryPoint] };
  let command = findExecutable(npx);
  if (!command && npx === 'npx') command = findExecutable(join(dirname(process.execPath), 'npx'));
  return { command: command ?? npx, args: ['--yes', '--package', source, 'cve-search-mcp'] };
}

// TOML basic strings share JSON escaping, except supplementary Unicode must stay literal.
function tomlString(value) {
  return JSON.stringify(value).replace(/\u007f/g, '\\u007f');
}

export function renderConfig(client, launcher, name = 'cve-search') {
  if (client === 'codex') {
    return `[mcp_servers.${name}]\ncommand = ${tomlString(launcher.command)}\n`
      + `args = [${launcher.args.map(tomlString).join(', ')}]\n`
      + 'enabled = true\nstartup_timeout_sec = 120\n';
  }
  const entry = { ...launcher };
  if (['cursor', 'claude-code', 'vscode'].includes(client)) entry.type = 'stdio';
  return JSON.stringify({ [client === 'vscode' ? 'servers' : 'mcpServers']: { [name]: entry } }, null, 2) + '\n';
}

export function registrationCommand(client, launcher, name = 'cve-search') {
  const tail = [name, '--', launcher.command, ...launcher.args];
  if (client === 'codex') return ['codex', 'mcp', 'add', ...tail];
  if (client === 'claude-code') return ['claude', 'mcp', 'add', '--scope', 'user', '--transport', 'stdio', ...tail];
  throw new Error(`Automatic registration is not supported for ${client}`);
}
