# CloudCDN vs Cloudinary

## At a glance

| Feature | CloudCDN | Cloudinary |
|---------|----------|------------|
| **Model** | Open-source software (Apache-2.0 OR MIT), self-hosted on your Cloudflare account | Commercial hosted media platform |
| **Cost** | No paid plans; self-hosting costs whatever Cloudflare bills you | Paid plans, credit-based billing |
| **Workflow** | Git-native (git push) | Dashboard, SDK or API upload |
| **Auto-optimization** | WebP + AVIF (and JPEG XL where supported) generated at push | On-the-fly transformation |
| **AI features** | Semantic search, RAG concierge, MCP server | AI image features such as background removal |
| **Signed commits** | Required (supply chain integrity) | Not applicable |
| **Edge network** | Cloudflare | Cloudinary's CDN |
| **Asset provenance** | Cryptographic (signed Git commits) | Upload timestamp only |

## When to choose CloudCDN

- You want a **Git-native workflow**: no dashboard, no SDK, just `git push`.
- You want to **run the software yourself** on your own Cloudflare account.
- You need **cryptographic provenance** for every asset.
- You serve **static assets** (logos, icons, banners, images).
- You want **AI-powered asset search** and an **MCP server** for agent-driven workflows.

## When to choose Cloudinary

- You want a **managed, commercially supported** service with a contract and support.
- You need **advanced image AI** (background removal, generative fill, auto-cropping).
- You need **video transcoding** with adaptive streaming.
- You need a **large transformation parameter set** for complex image pipelines.
- You have an existing Cloudinary integration with SDKs.

## Cost

CloudCDN has no paid plans. If you self-host, Cloudflare bills you directly for anything beyond its free allowances. The hosted service at cloudcdn.pro has no paid plans and no service-level agreement. Check Cloudinary's own pricing page for its current prices.
