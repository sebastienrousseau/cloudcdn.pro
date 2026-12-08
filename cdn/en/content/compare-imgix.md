# CloudCDN vs Imgix

## At a glance

| Feature | CloudCDN | Imgix |
|---------|----------|-------|
| **Model** | Open-source software (Apache-2.0 OR MIT), self-hosted on your Cloudflare account | Commercial hosted image-processing service |
| **Cost** | No paid plans; self-hosting costs whatever Cloudflare bills you | Paid plans |
| **Workflow** | Git-native (git push) | Connects to your existing storage (for example S3 or GCS) |
| **Auto-optimization** | WebP + AVIF (and JPEG XL where supported) generated at push | On-the-fly rendering |
| **Transform parameters** | 8 options on the authenticated `/api/transform` endpoint (w, h, fit, format, q, blur, sharpen, gravity) | Large parameter set |
| **AI features** | Semantic search, RAG concierge, MCP server | Face detection, auto-crop |
| **Signed commits** | Required (supply chain integrity) | Not applicable |
| **Edge network** | Cloudflare | Imgix's CDN |
| **Asset provenance** | Cryptographic (signed Git commits) | None |

## When to choose CloudCDN

- You want to **run the software yourself** on your own Cloudflare account.
- You want a **Git-native workflow** with zero SDKs.
- You need **cryptographic asset provenance**.
- You serve mostly static brand assets and do not need a large transform parameter set.
- You want **AI agent integration** via MCP.

## When to choose Imgix

- You want a **managed, commercially supported** service.
- You need a **large transform parameter set** for complex image pipelines.
- You need **real-time rendering** of user-uploaded content.
- Your images are stored in S3 or GCS and you need a processing proxy.

## Cost

CloudCDN has no paid plans. If you self-host, Cloudflare bills you directly for anything beyond its free allowances. The hosted service at cloudcdn.pro has no paid plans and no service-level agreement. Check Imgix's own pricing page for its current prices.
