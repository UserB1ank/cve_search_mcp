# CVE Search MCP Server

[中文](README.md) | English

A **Node.js MCP server** providing six CVE search tools backed by the [CIRCL CVE API](https://cve.circl.lu). The default stdio transport lets MCP clients start and stop their own process. No Python, uv, Docker, database, or manually managed background service is required.

## Start from scratch

Install [Node.js 22+](https://nodejs.org/en/download), including npm and npx:

```bash
node --version
npx --version
```

### One-command Codex / Claude Code setup

These short commands require the maintainer to publish the package to npm first. Until then, use the repository archive or local checkout options below.

```bash
# Requires the Codex CLI
npx -y cve-search-mcp install codex

# Requires the Claude Code CLI
npx -y cve-search-mcp install claude-code
```

npx downloads and caches the package and dependencies, then setup uses the client's own CLI to register `cve-search`. Restart the client to connect. Generated configurations pin the package version used for registration, keeping agents on the same version. Remove or update any existing server with that name before registering.

The client can also launch the server directly:

```bash
npx -y cve-search-mcp
```

No global npm installation is required. A stdio server launched manually in a terminal waits for protocol input; configure your MCP client to launch it instead.

### Run directly from the repository without an npm release

After remote `main` contains this Node.js version, use its source archive without installing Git:

```bash
npx -y --package=https://github.com/UserB1ank/cve_search_mcp/archive/refs/heads/main.tar.gz cve-search-mcp install codex --source https://github.com/UserB1ank/cve_search_mcp/archive/refs/heads/main.tar.gz
```

`--source` selects the package used by subsequent client launches. If omitted, setup selects `cve-search-mcp@the-current-version` from npm. For Claude Code, replace `install codex` with `install claude-code`.

To pin a repository version, replace `refs/heads/main.tar.gz` with `<full-commit-sha>.tar.gz`. See the [npm npx documentation](https://docs.npmjs.com/cli/v11/commands/npx/) and [package source formats](https://docs.npmjs.com/cli/v11/using-npm/package-spec/).

### Local changes before pushing

From the project root:

```bash
npm ci
node bin/cve-search-mcp.js install codex --local
# Or:
node bin/cve-search-mcp.js install claude-code --local
```

`--local` registers absolute paths to Node.js and this checkout's entry point, without requiring a published package. Retain the checkout and its `node_modules`. `--local` cannot be combined with `--source`.

## Multiple agents and clients

| Client | Command suffix | Format / destination |
|---|---|---|
| Codex | `config codex` | `~/.codex/config.toml`, TOML |
| Claude Code | `config claude-code` | Project `.mcp.json`, `mcpServers` |
| Claude Desktop | `config claude-desktop` | Application MCP settings, `mcpServers` |
| Cursor | `config cursor` | `~/.cursor/mcp.json` or project `.cursor/mcp.json` |
| VS Code / Copilot | `config vscode` | `.vscode/mcp.json`, `servers` + `type: stdio` |
| Other MCP clients | `config generic` | `mcpServers` JSON |

For example:

```bash
npx -y cve-search-mcp config cursor
# Local, unpublished version:
node bin/cve-search-mcp.js config cursor --local
```

`config` only prints configuration. Merge the `cve-search` entry into the existing file without replacing other servers. The generator finds the absolute npx path. Override it with `--npx /absolute/path/to/npx`, or choose a server name with `--name my-cves`.

Generic configuration after publishing:

```json
{
  "mcpServers": {
    "cve-search": {
      "command": "npx",
      "args": ["--yes", "--package", "cve-search-mcp@0.2.0", "cve-search-mcp"]
    }
  }
}
```

If a desktop app cannot find npx, use the absolute path printed by the generator. Before manual registration, run the launch command with `--version` to warm the cache and avoid startup timeouts. Generated Codex configuration also sets `startup_timeout_sec = 120`.

Each stdio connection owns an independent process without a listening port. Stopping one client does not affect others. Whether internal subagents inherit MCP tools is controlled by the client. Queries require network access to CIRCL.

Client references: [Codex](https://developers.openai.com/codex/mcp/), [Claude Code](https://code.claude.com/docs/en/mcp), [Cursor](https://cursor.com/docs/mcp), [VS Code](https://code.visualstudio.com/docs/agents/reference/mcp-configuration).

## Enable, disable, and update

- **Enable / disable:** use the client's MCP controls. Codex also supports `enabled = true/false`; restart to apply changes. Closing stdin or sending a shutdown signal cancels pending API requests and stops the stdio process.
- **Remove from Codex:** `codex mcp remove cve-search`.
- **Remove from Claude Code:** `claude mcp remove --scope user cve-search`.
- **Update to the latest npm release:** close connections, run `npx -y cve-search-mcp@latest install codex`, then restart the client. Remove an existing entry with that name before re-registering. Running processes do not upgrade automatically.
- **Migrate an old deployment:** replace Python / uv / Docker launcher entries with the new configuration. Stop old containers with `docker compose down`.

## MCP tools

| Tool | Description | Parameters |
|---|---|---|
| `browse_vendors` | List vendors | — |
| `browse_products` | List products under a vendor | `vendor` |
| `search_cves` | Search by vendor / product | `vendor`, `product` |
| `get_cve` | Get a CVE record | `cve_id` |
| `get_last_cves` | Last 30 updated CVEs | — |
| `get_db_info` | Database status | — |

Tool names and input parameters are preserved. Responses include JSON text and MCP structured content; arrays use `{ "result": [...] }`. API requests have a 30-second timeout, with vendor, product, and CVE identifiers encoded as URL path segments.

## Optional HTTP / SSE and Docker

```bash
# http://127.0.0.1:8000/mcp
node bin/cve-search-mcp.js --transport http

# Legacy SSE: http://127.0.0.1:8000/sse
node bin/cve-search-mcp.js --transport sse

# Optional container deployment after obtaining the repository
docker compose up -d --build
docker compose down
```

Network transports bind to `127.0.0.1:8000` by default. Override with `--host` and `--port`; stop with `Ctrl+C`. HTTP uses stateless Streamable HTTP; legacy SSE allocates an independent session for each connection. Docker preserves the SSE endpoint.

## Develop, verify, and publish

Plain JavaScript ESM, with no TypeScript compilation or installation build step.

```bash
npm ci
npm test
npm run test:deployment
npm pack --dry-run
npm publish --dry-run
```

Local tests cover tools, configuration, shutdown, and concurrent transports without contacting CIRCL. The deployment check packs the workspace and runs real npx processes outside the checkout with an empty npm cache. It downloads dependencies from npm without changing user client settings.

Maintainers can publish the first release with:

```bash
npm login
npm publish --access public
```

Confirm ownership and availability of the package name first. If choosing a scoped name, update `package.json` and README commands together. Tests run before publishing; `npm publish --dry-run` does not upload the package.

```text
bin/cve-search-mcp.js   Executable entry point
src/cli.js             Startup, registration, configuration commands
src/config.js          npx / local launchers and client formats
src/server.js          Six tools, CIRCL requests and cancellation
src/transports.js      stdio / HTTP / SSE lifecycle
test/                  Local functional tests
checks/deployment.js   Package and npx cold-start verification
```
