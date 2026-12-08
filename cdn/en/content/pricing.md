# CloudCDN pricing

## Summary

CloudCDN has no paid plans. There is no Free, Pro or Enterprise tier, no subscription, no trial and no billing.

- **Licence:** open source under Apache-2.0 OR MIT.
- **Self-hosting:** you can deploy the code to your own Cloudflare account. Cloudflare bills you directly for anything beyond its own free allowances.
- **Hosted service:** cloudcdn.pro is run by the maintainer on a Cloudflare account. It has no paid plans and no service-level agreement.

## What the hosted service is

cloudcdn.pro serves the assets committed to the public GitHub repository (github.com/sebastienrousseau/cloudcdn.pro) from Cloudflare's edge network. Changes reach the site through that repository.

Self-serve sign-up is open: the deployment flag `LAUNCH_PUBLIC` is `"1"` in the committed configuration. Setting it to `"0"` closes the sign-up, OAuth and passkey-registration endpoints, which then return `503 launch_gated`.

## Limits that exist

The hosted service has technical limits set in the code to protect shared resources. They are not plan quotas and cannot be bought up. See the Limits page for the list (transform API caps, Concierge caps, purge caps).

There is no bandwidth quota, no overage charge and no per-tier feature gating.

## What the hosted service does not offer

- No service-level agreement, uptime guarantee or service credits.
- No paid or priority support. Questions and bug reports go to GitHub issues.
- No SSO/SAML, IP allowlisting or data-residency options.
- No data processing agreement.

## Running your own copy

The repository contains the Cloudflare Pages site, Pages Functions, and configuration for KV, D1, Durable Objects, Workers AI, Vectorize and Analytics Engine (`wrangler.toml`). Deploying it to your own Cloudflare account gives you your own instance, with your own limits and your own Cloudflare bill.

## Questions

Open an issue: <https://github.com/sebastienrousseau/cloudcdn.pro/issues>
