# CloudCDN vs Bunny CDN

## At a glance

| Feature | CloudCDN | Bunny CDN |
|---------|----------|-----------|
| **Model** | Open-source software (Apache-2.0 OR MIT), self-hosted on your Cloudflare account | Commercial hosted CDN |
| **Cost** | No paid plans; self-hosting costs whatever Cloudflare bills you | Paid service, usage-based billing |
| **Workflow** | Git-native (git push) | Dashboard, FTP or API |
| **Auto-optimization** | WebP + AVIF (and JPEG XL where supported) generated at push | Bunny Optimizer |
| **Storage API** | Bunny.net-compatible JSON schema | Native |
| **AI features** | Semantic search, RAG concierge, MCP server | None built in |
| **Signed commits** | Required (supply chain integrity) | Not applicable |
| **Edge network** | Cloudflare | Bunny's own network |
| **Edge compute** | Cloudflare Workers (full JS runtime) | Bunny's edge scripting |
| **Asset provenance** | Cryptographic (signed Git commits) | None |

## Why CloudCDN uses Bunny-compatible APIs

CloudCDN's Storage API returns a Bunny.net-compatible JSON schema (Guid, StorageZoneName, Path, ObjectName and so on). Migration tools and scripts built for Bunny can work with CloudCDN with little change.

## When to choose CloudCDN

- You want a **Git-native workflow** (no FTP, no dashboard uploads).
- You want to **run the software yourself** on your own Cloudflare account.
- You need **AI-powered search** and **agent integration** (MCP).
- You need **cryptographic provenance** for every asset.

## When to choose Bunny CDN

- You want a **managed, commercially supported** CDN.
- You need **FTP/SFTP access** to your storage.
- You need **Bunny Stream** for video hosting.
- You serve very high bandwidth and want a provider's volume pricing.

## Cost

CloudCDN has no paid plans. If you self-host, Cloudflare bills you directly for anything beyond its free allowances. The hosted service at cloudcdn.pro has no paid plans and no service-level agreement. Check Bunny's own pricing page for its current prices.
