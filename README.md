# CVE Search MCP Server

[English](README_EN.md) | 中文

基于 [CIRCL CVE API](https://cve.circl.lu) 的 **Node.js MCP 服务**，提供六个 CVE 查询工具。默认 stdio，由客户端自动启动、关闭；无需 Python、uv、Docker、数据库或手动维护后台服务。

## 从零开始

安装 [Node.js 22+](https://nodejs.org/en/download)（包含 npm / npx），确认：

```bash
node --version
npx --version
```

### 一键接入 Codex / Claude Code

以下短命令需要维护者先把本项目发布到 npm；未发布时使用下方的仓库或本地方式。

```bash
# Codex（需先安装 Codex CLI）
npx -y cve-search-mcp install codex

# Claude Code（需先安装 Claude Code CLI）
npx -y cve-search-mcp install claude-code
```

首次由 npx 下载并缓存包和依赖，随后调用客户端自己的 CLI 注册 `cve-search`。重启客户端即可使用。生成的启动配置固定为本次安装的包版本，避免不同 agent 意外运行不同版本。若已有同名服务，先移除或更新旧配置。

也可以只启动服务，让支持 stdio 的客户端执行：

```bash
npx -y cve-search-mcp
```

不需要先 `npm install -g`。stdio 应由 MCP 客户端启动，在终端手动执行时会等待协议输入。

### 不经过 npm 发布：直接从仓库运行

当远端 `main` 已包含本 Node.js 版本后，可直接使用 GitHub 源码归档，无需安装 Git：

```bash
npx -y --package=https://github.com/UserB1ank/cve_search_mcp/archive/refs/heads/main.tar.gz cve-search-mcp install codex --source https://github.com/UserB1ank/cve_search_mcp/archive/refs/heads/main.tar.gz
```

`--source` 指定后续客户端使用的包来源；省略时使用 npm 上的 `cve-search-mcp@当前版本`。Claude Code 将 `install codex` 换成 `install claude-code`。

团队需要固定仓库版本时，把 URL 中 `refs/heads/main.tar.gz` 换为 `<完整提交 SHA>.tar.gz`。npm 和归档安装方式见 [npm npx 文档](https://docs.npmjs.com/cli/v11/commands/npx/)和[包来源说明](https://docs.npmjs.com/cli/v11/using-npm/package-spec/)。

### 尚未推送的本地修改

在项目根目录执行：

```bash
npm ci
node bin/cve-search-mcp.js install codex --local
# 或
node bin/cve-search-mcp.js install claude-code --local
```

`--local` 用 Node.js 和本地入口的绝对路径注册，不依赖 npm 发布。需要保留本地目录及 `node_modules`。`--local` 与 `--source` 不能同时使用。

## 多 agent / 多客户端

配置生成支持以下客户端：

| 客户端 | 命令末尾参数 | 配置格式 / 位置 |
|---|---|---|
| Codex | `config codex` | `~/.codex/config.toml`，TOML |
| Claude Code | `config claude-code` | 项目 `.mcp.json`，`mcpServers` |
| Claude Desktop | `config claude-desktop` | 应用 MCP 配置，`mcpServers` |
| Cursor | `config cursor` | `~/.cursor/mcp.json` 或项目 `.cursor/mcp.json` |
| VS Code / Copilot | `config vscode` | `.vscode/mcp.json`，`servers` + `type: stdio` |
| 通用 MCP 客户端 | `config generic` | `mcpServers` JSON |

例如：

```bash
npx -y cve-search-mcp config cursor
# 本地未发布版本：
node bin/cve-search-mcp.js config cursor --local
```

`config` 只输出配置。把输出中的 `cve-search` 条目合并到已有配置，不要覆盖其他服务。生成器自动查找 npx 的绝对路径，支持 `--npx /absolute/path/to/npx` 和 `--name my-cves`。

发布后的通用配置示例：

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

桌面应用如果找不到 npx，请使用生成器输出的绝对路径。手工配置前可先用同一启动命令加 `--version` 完成首次下载，避免启动超时；Codex 生成配置另设 `startup_timeout_sec = 120`。

多个客户端可同时使用：**每个 stdio 连接各自运行独立进程，不占监听端口**。关闭一个客户端不影响其他客户端；内部子 agent 是否继承 MCP 工具由对应客户端决定。查询需要网络访问 CIRCL API。

客户端配置参考：[Codex](https://developers.openai.com/codex/mcp/)、[Claude Code](https://code.claude.com/docs/en/mcp)、[Cursor](https://cursor.com/docs/mcp)、[VS Code](https://code.visualstudio.com/docs/agents/reference/mcp-configuration)。

## 启用、关闭和更新

- **启用 / 关闭**：使用客户端的 MCP 开关。Codex 也可设置 `enabled = true/false` 后重启。stdio 输入流关闭或收到退出信号时，进程取消待处理的 API 请求并退出。
- **移除 Codex 配置**：`codex mcp remove cve-search`。
- **移除 Claude Code 配置**：`claude mcp remove --scope user cve-search`。
- **更新到 npm 最新发布版本**：关闭连接，执行 `npx -y cve-search-mcp@latest install codex` 重新注册，再重启客户端。已有同名服务时先移除旧配置。已运行的进程不会自动升级。
- **旧部署迁移**：用新配置替换 Python / uv / Docker 的旧启动条目；旧容器需用 `docker compose down` 停止。

## MCP 工具

| 工具 | 说明 | 参数 |
|---|---|---|
| `browse_vendors` | 浏览厂商 | — |
| `browse_products` | 列出厂商产品 | `vendor` |
| `search_cves` | 按厂商 / 产品搜索 CVE | `vendor`, `product` |
| `get_cve` | 查询 CVE 详情 | `cve_id` |
| `get_last_cves` | 最近 30 条更新的 CVE | — |
| `get_db_info` | 数据库状态 | — |

工具名和输入参数沿用旧版本。结果同时提供 JSON 文本及 MCP structured content；列表包装为 `{ "result": [...] }`。请求默认 30 秒超时，厂商、产品和 CVE ID 作为 URL 路径段编码。

## HTTP / SSE 与 Docker（可选）

```bash
# 客户端连接 http://127.0.0.1:8000/mcp
node bin/cve-search-mcp.js --transport http

# 旧 SSE 客户端连接 http://127.0.0.1:8000/sse
node bin/cve-search-mcp.js --transport sse

# 可选容器部署，保留 SSE 地址
# 需要先获取本仓库
docker compose up -d --build
docker compose down
```

默认绑定 `127.0.0.1:8000`，可用 `--host` 和 `--port` 修改，前台按 `Ctrl+C` 关闭。HTTP 使用无状态 Streamable HTTP；SSE 为每个连接建立独立会话。

## 开发、验证和发布

纯 JavaScript ESM，无 TypeScript 编译或安装构建步骤。

```bash
npm ci
npm test
npm run test:deployment
npm pack --dry-run
npm publish --dry-run
```

`npm test` 验证工具、配置、连接退出与多客户端传输，不访问 CIRCL。部署检查会打包当前工作区，在工作区之外用空 npm 缓存执行真实 npx 启动，需访问 npm 下载依赖，不修改用户的客户端配置。

维护者首次发布：

```bash
npm login
npm publish --access public
```

发布前确认 npm 包名可用并由自己维护；若换成 scoped 包名，同步修改 `package.json` 的 `name` 和 README 中的命令。发布前自动执行测试。`npm publish --dry-run` 不会上传包。

```text
bin/cve-search-mcp.js   命令入口
src/cli.js             stdio 启动、接入、配置命令
src/config.js          npx / 本地启动配置及多客户端格式
src/server.js          六个工具、CIRCL 请求和取消
src/transports.js      stdio / HTTP / SSE 生命周期
test/                  本地功能测试
checks/deployment.js   npm 打包与 npx 冷启动验证
```
