# CVE Search MCP Server

中文 | [English](README_EN.md)

An MCP (Model Context Protocol) server built on the [CIRCL CVE API](https://cve.circl.lu), providing CVE vulnerability query capabilities.

## Features

- **Browse Vendors** — List all vendors in the CVE database
- **Browse Products** — List products by vendor
- **Search CVEs** — Retrieve vulnerabilities by vendor/product combination
- **CVE Details** — Fetch detailed CVE information (descriptions, affected products, CVSS scores, references)
- **Recent CVEs** — Get the last 30 updated CVEs
- **Database Info** — Check CVE database status

## Quick Start

### Local

```bash
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
fastmcp run server.py
```

### Docker

```bash
docker compose up -d
```

The server runs on `http://localhost:8000` using SSE transport.

## MCP Tools

| Tool | Description | Parameters |
|------|-------------|------------|
| `browse_vendors` | List all vendors | — |
| `browse_products` | List products under a vendor | `vendor` |
| `search_cves` | Search CVEs | `vendor`, `product` |
| `get_cve` | Get CVE details | `cve_id` |
| `get_last_cves` | Last 30 updated CVEs | — |
| `get_db_info` | Database info | — |

## Requirements

- Python 3.12+
- [FastMCP](https://github.com/jlowin/fastmcp) 3.2+
- httpx
