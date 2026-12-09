# CloudCDN data handling and security

This page describes what the hosted service at cloudcdn.pro processes and why. It is a factual description of the code, not a compliance statement. The [Privacy Policy](https://cloudcdn.pro/content/privacy) and [Terms of Service](https://cloudcdn.pro/content/terms) are separate pages. CloudCDN has no paid plans and offers no data processing agreement.

## What data CloudCDN processes

### Asset delivery

A browser requests a file, and Cloudflare's edge serves it. Cloudflare handles the connection and its own logs under Cloudflare's policies.

For each request the site's middleware also writes one data point to Cloudflare Workers Analytics Engine: the request path, response status, response size, duration, a trace ID and the visitor's country (from Cloudflare's `cf.country`). It does not record the IP address in that data point.

### Rate limiting

Rate limits (for example the Concierge's 10 questions per minute per IP) use counters keyed by IP address, held in a Durable Object or in Workers KV for the length of the window.

### Accounts and sign-in

The account system stores data in Cloudflare D1:

- **Users:** email address, and password hash, OAuth identity or passkey credential.
- **Sessions:** a hashed session token, the IP address and the user agent at sign-in.
- **Sign-up attempts:** email address, IP address, outcome and an anti-abuse score.
- **Consents:** consent type, policy version and the country of the request.
- **Audit events:** action, IP address and user agent.

Self-serve sign-up is open on the hosted service, so it holds this data for every account created through it.

### Audit log

Control-plane actions (token, webhook, zone and purge changes) are appended to a log in Workers KV with the IP address and user agent. Entries expire after 90 days.

### Concierge chat

The question is sent to Cloudflare Workers AI to find matching documentation and generate an answer. Answers are cached at the edge for up to 24 hours, keyed by a hash of the question and recent turns. Conversation history is kept in the browser page and sent with each question; the widget does not store it in browser storage.

## Cookies

The site sets cookies only for signed-in users:

- `__Host-cdn_session`: the account session cookie (HttpOnly, Secure).
- `__Host-cdn_admin`: the operator dashboard session cookie (HttpOnly, Secure).
- `cdn_logged_in`: a non-secret indicator so the page can show sign-in state.

There is no cookie banner and no third-party tracking or advertising script.

## Where data is stored

- **Source files:** the GitHub repository (github.com/sebastienrousseau/cloudcdn.pro).
- **Delivered assets:** cached at Cloudflare's edge locations worldwide.
- **Account, session and audit data:** Cloudflare D1 and Workers KV.
- **Request metrics:** Cloudflare Workers Analytics Engine.

There are no data-residency options.

## Security measures

- **Encryption in transit:** HTTPS only, with HSTS. Minimum TLS version 1.2; TLS 1.3 is enabled.
- **Cloudflare platform:** the zone is on Cloudflare's Free plan, which includes Cloudflare's DDoS protection. One custom WAF rule blocks `/.git`, `/.env` and `/.aws` paths and non-GET methods outside `/api/*` and `/dashboard/*`.
- **Application controls:** fail-closed API keys, constant-time key comparison, per-IP rate limits, and a user-agent blocklist for known AI-training crawlers on the transform and chat endpoints.
- **Signed commits:** every commit on `main` must carry a verified signature before deployment.
- **Secret management:** API tokens are stored as encrypted GitHub or Cloudflare secrets, never in code.

## Asset integrity

Every asset served by CloudCDN is traceable to a signed Git commit:

- **Provenance:** every file change is linked to a verified contributor.
- **Audit trail:** full Git history with signed commit verification.
- **Tamper detection:** an unsigned change fails the deployment gate.

## Acceptable use

CloudCDN is for static asset delivery. Do not use it for:

- Malware or phishing content.
- Video streaming or large file distribution (over 25 MB).
- Personal data, credentials or other sensitive information inside assets.

## Contact

- **Security vulnerabilities:** report privately through GitHub: <https://github.com/sebastienrousseau/cloudcdn.pro/security/advisories/new>. The contact in <https://cloudcdn.pro/.well-known/security.txt> also accepts reports.
- **Privacy questions and removal requests:** open a GitHub issue (<https://github.com/sebastienrousseau/cloudcdn.pro/issues>), or use a private security advisory if the matter is sensitive.
