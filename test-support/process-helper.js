import assert from 'node:assert/strict';
import spawn from 'cross-spawn';
import { createInterface } from 'node:readline';

export async function startProcess(t, command, args, options = {}) {
  const child = spawn(command, args, { stdio: ['pipe', 'pipe', 'pipe'], ...options });
  let stderr = '';
  child.stderr.on('data', (data) => { stderr += data; });
  const exited = new Promise((resolve, reject) => {
    child.once('error', reject);
    child.once('exit', (code, signal) => resolve({ code, signal }));
  });
  const requests = new Map();
  let id = 0;
  const lines = createInterface({ input: child.stdout });
  lines.on('line', (line) => {
    try {
      const message = JSON.parse(line);
      const pending = requests.get(message.id);
      if (pending) {
        requests.delete(message.id);
        pending.resolve(message);
      }
    } catch (error) {
      for (const pending of requests.values()) pending.reject(error);
    }
  });
  lines.on('close', () => {
    for (const pending of requests.values()) pending.reject(new Error(`Server exited before replying: ${stderr}`));
  });
  child.stdin.on('error', () => {});
  t.after(async () => {
    if (child.exitCode === null && child.signalCode === null) child.kill();
    await exited;
    lines.close();
  });
  const send = (message) => child.stdin.write(JSON.stringify({ jsonrpc: '2.0', ...message }) + '\n');
  const request = (method, params) => {
    const requestId = ++id;
    const response = new Promise((resolve, reject) => { requests.set(requestId, { resolve, reject }); });
    send({ id: requestId, method, ...(params ? { params } : {}) });
    return response;
  };
  const initialized = await request('initialize', {
    protocolVersion: '2025-11-25', capabilities: {}, clientInfo: { name: 'process-test', version: '1' },
  });
  assert.ok(initialized.result.serverInfo, stderr);
  send({ method: 'notifications/initialized' });
  assert.equal((await request('tools/list')).result.tools.length, 6);
  return { child, exited, request, stderr: () => stderr };
}
