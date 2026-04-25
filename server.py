from fastmcp import FastMCP
import httpx

mcp = FastMCP("cve-search")

BASE_URL = "https://cve.circl.lu/api"

_client = httpx.AsyncClient(base_url=BASE_URL, timeout=30, follow_redirects=True)


async def _get(path: str) -> dict | list:
    r = await _client.get(path)
    r.raise_for_status()
    return r.json()


@mcp.tool()
async def browse_vendors() -> list[str]:
    """List all vendors in the CVE database."""
    data = await _get("/browse/")
    return data if isinstance(data, list) else data.get("vendor", [])


@mcp.tool()
async def browse_products(vendor: str) -> list[str]:
    """List all products for a given vendor.

    Args:
        vendor: Vendor name, e.g. "microsoft", "apache"
    """
    data = await _get(f"/browse/{vendor}")
    return data if isinstance(data, list) else data.get("product", [])


@mcp.tool()
async def search_cves(vendor: str, product: str) -> dict:
    """Search CVEs for a specific vendor/product combination.

    Returns matching CVEs from NVD in CVE JSON 5.0 format.

    Args:
        vendor: Vendor name, e.g. "microsoft"
        product: Product name, e.g. "office"
    """
    return await _get(f"/search/{vendor}/{product}")


@mcp.tool()
async def get_cve(cve_id: str) -> dict:
    """Get detailed information for a specific CVE.

    Returns the CVE record in CVE JSON 5.0 format, including
    descriptions, affected products, CVSS metrics, and references.

    Args:
        cve_id: CVE identifier, e.g. "CVE-2024-3094"
    """
    return await _get(f"/cve/{cve_id}")


@mcp.tool()
async def get_last_cves() -> list[dict]:
    """Get the last 30 updated CVEs."""
    return await _get("/last/")


@mcp.tool()
async def get_db_info() -> dict:
    """Get information about the CVE database (last update time, etc)."""
    return await _get("/dbInfo")


if __name__ == "__main__":
    mcp.run()
