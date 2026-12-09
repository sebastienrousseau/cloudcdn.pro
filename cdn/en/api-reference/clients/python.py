"""
CloudCDN API Client -- Python (requests).
Auto-generated from openapi.json -- do not edit manually.

Base URL: https://cloudcdn.pro

Usage:
    from python import CloudCDNClient

    with CloudCDNClient(access_key='sk_live_...') as client:
        summary = client.get_insights_summary(query={'days': 30})
        print(summary['totalRequests'])

Every method returns parsed JSON (dict / list) for ``application/json``
responses, or the raw ``requests.Response`` otherwise.
Non-2xx responses raise ``CloudCDNError`` carrying ``status``, ``body``,
and ``url``.
"""

from __future__ import annotations

from typing import Any, Optional, Union
import requests

BASE_URL = "https://cloudcdn.pro"


class CloudCDNError(Exception):
    """Raised for any non-2xx response from the CloudCDN API.

    Attributes:
        status: HTTP status code returned by the edge.
        body: The parsed JSON error body, or ``{'error': <statusText>}``.
        url: The full URL that was requested (for log scraping).
    """

    def __init__(self, message: str, *, status: int, body: Any, url: str) -> None:
        super().__init__(message)
        self.status = status
        self.body = body
        self.url = url


class CloudCDNClient:
    """Production-quality client for the CloudCDN REST API.

    Pass auth keys once at construction time; per-call inputs go in
    via ``query``, ``body``, ``timeout``, etc. Supports context-manager
    use so the underlying ``requests.Session`` is closed deterministically:

        with CloudCDNClient(access_key='sk_live_...') as client:
            data = client.list_assets(query={'project': 'akande'})
    """

    def __init__(
        self,
        base_url: str = BASE_URL,
        *,
        access_key: Optional[str] = None,
        account_key: Optional[str] = None,
        purge_key: Optional[str] = None,
        analytics_key: Optional[str] = None,
        bearer_token: Optional[str] = None,
        timeout: Optional[float] = 30.0,
        session: Optional[requests.Session] = None,
    ) -> None:
        """Construct a client.

        Args:
            base_url: API base URL. Defaults to production edge.
            access_key: Storage / Assets / Insights ``AccessKey`` header.
            account_key: Core / control-plane ``AccountKey`` header.
            purge_key: Cache purge ``x-api-key`` header.
            analytics_key: Analytics ``x-api-key`` header.
            bearer_token: Scoped token used as ``Authorization: Bearer …``.
            timeout: Default per-request timeout in seconds.
            session: Optional ``requests.Session`` for connection pooling.
        """
        self.base_url = base_url.rstrip('/')
        self.access_key = access_key or ''
        self.account_key = account_key or ''
        self.purge_key = purge_key or ''
        self.analytics_key = analytics_key or ''
        self.bearer_token = bearer_token or ''
        self.timeout = timeout
        self._session = session or requests.Session()
        self._owns_session = session is None

    def __enter__(self) -> 'CloudCDNClient':
        return self

    def __exit__(self, exc_type, exc, tb) -> None:
        self.close()

    def close(self) -> None:
        """Close the underlying session if we created it."""
        if self._owns_session:
            self._session.close()

    def _auth_headers(self, scheme: Optional[str]) -> dict:
        if scheme == 'AccessKey' and self.access_key:
            return {'AccessKey': self.access_key}
        if scheme == 'AccountKey' and self.account_key:
            return {'AccountKey': self.account_key}
        if scheme == 'PurgeKey' and self.purge_key:
            return {'x-api-key': self.purge_key}
        if scheme == 'AnalyticsKey' and self.analytics_key:
            return {'x-api-key': self.analytics_key}
        if scheme == 'BearerToken' and self.bearer_token:
            return {'Authorization': f'Bearer {self.bearer_token}'}
        return {}

    def _request(
        self,
        method: str,
        path: str,
        *,
        scheme: Optional[str] = None,
        json_body: Any = None,
        data: Any = None,
        params: Optional[dict] = None,
        headers: Optional[dict] = None,
        stream: bool = False,
        raw: bool = False,
        timeout: Optional[float] = None,
    ) -> Any:
        """Send a request and return parsed JSON, or raw Response when ``raw``."""
        url = f'{self.base_url}{path}'
        merged = {**self._auth_headers(scheme), **(headers or {})}
        resp = self._session.request(
            method,
            url,
            headers=merged,
            json=json_body,
            data=data,
            params=params,
            stream=stream,
            timeout=timeout if timeout is not None else self.timeout,
        )
        if not resp.ok:
            try:
                body = resp.json()
            except Exception:  # noqa: BLE001 — body may be non-JSON
                body = {'error': resp.reason}
            # RFC 9457 Problem Details: `detail` first, then the legacy members.
            err = body.get('error')
            err_msg = err.get('message') if isinstance(err, dict) else err
            msg = body.get('detail') or body.get('Message') or err_msg or f'{method} {path} -> HTTP {resp.status_code}'
            raise CloudCDNError(msg, status=resp.status_code, body=body, url=url)
        if raw:
            return resp
        ct = resp.headers.get('content-type', '')
        if 'application/json' in ct:
            return resp.json()
        return resp

    def create_account_api_key(self, *, body: Optional[dict] = None, timeout: Optional[float] = None) -> Any:
        """Create an API key -- [POST /api/account/api-keys].

        Creates a scoped key. The full secret is in this response only; store it now. At most 50 active keys per account. Without `scopes` the key gets `read` and `write`.

        Args:
            body: Request body (JSON-serialised).
            timeout: Per-call timeout in seconds (overrides the client default).

        Returns: Parsed JSON or raw ``requests.Response`` for non-JSON.

        Raises:
            CloudCDNError: For any non-2xx response.
        """
        return self._request('POST', f'/api/account/api-keys', scheme='SessionCookie', json_body=body, timeout=timeout)

    def delete_account(self, *, body: Optional[dict] = None, timeout: Optional[float] = None) -> Any:
        """Delete your account -- [DELETE /api/account].

        Deletes the signed-in user and the accounts they own, with every linked row: projects, API keys, sign-in methods, passkeys, sessions, consent records, audit events, sign-up attempts and email codes. All of it goes in one transaction, so a failure removes nothing. The body must repeat the account's email address. Refused with 409 while an owned account has other members. Clears the session cookies.

        Args:
            body: Request body (JSON-serialised).
            timeout: Per-call timeout in seconds (overrides the client default).

        Returns: Parsed JSON or raw ``requests.Response`` for non-JSON.

        Raises:
            CloudCDNError: For any non-2xx response.
        """
        return self._request('DELETE', f'/api/account', scheme='SessionCookie', json_body=body, timeout=timeout)

    def get_account_spend_cap(self, *, timeout: Optional[float] = None) -> Any:
        """Read the monthly spend cap -- [GET /api/account/cap].

        The account's cap in US dollars. `0` means degrade-only: past the free allowance requests get 402 and nothing is ever billed.


        Returns: Parsed JSON or raw ``requests.Response`` for non-JSON.

        Raises:
            CloudCDNError: For any non-2xx response.
        """
        return self._request('GET', f'/api/account/cap', scheme='SessionCookie', timeout=timeout)

    def list_account_api_keys(self, *, timeout: Optional[float] = None) -> Any:
        """List the account's API keys -- [GET /api/account/api-keys].

        Every key of the account, newest first, revoked ones included. Secrets are never returned: only the prefix.


        Returns: Parsed JSON or raw ``requests.Response`` for non-JSON.

        Raises:
            CloudCDNError: For any non-2xx response.
        """
        return self._request('GET', f'/api/account/api-keys', scheme='SessionCookie', timeout=timeout)

    def revoke_account_api_key(self, *, query: Optional[dict] = None, timeout: Optional[float] = None) -> Any:
        """Revoke an API key -- [DELETE /api/account/api-keys].

        Revokes the key at once. Idempotent: revoking an unknown or already revoked key of this account also answers 200.

        Args:
            query: Query parameters.
            timeout: Per-call timeout in seconds (overrides the client default).

        Returns: Parsed JSON or raw ``requests.Response`` for non-JSON.

        Raises:
            CloudCDNError: For any non-2xx response.
        """
        return self._request('DELETE', f'/api/account/api-keys', scheme='SessionCookie', params=query, timeout=timeout)

    def set_account_spend_cap(self, *, body: Optional[dict] = None, timeout: Optional[float] = None) -> Any:
        """Set the monthly spend cap -- [PATCH /api/account/cap].

        Sets the cap (a whole number of US dollars, 0 to 1,000,000) and records the change in the audit log.

        Args:
            body: Request body (JSON-serialised).
            timeout: Per-call timeout in seconds (overrides the client default).

        Returns: Parsed JSON or raw ``requests.Response`` for non-JSON.

        Raises:
            CloudCDNError: For any non-2xx response.
        """
        return self._request('PATCH', f'/api/account/cap', scheme='SessionCookie', json_body=body, timeout=timeout)

    def alt_text_get(self, *, query: Optional[dict] = None, timeout: Optional[float] = None) -> Any:
        """Generate alt text (GET) -- [GET /api/ai/alt-text].

        Generate accessibility-quality alt text for an image using a Workers AI vision model (LLaVA). Result is cached for 24 hours per asset path; repeated requests cost zero neurons. When the daily Workers AI neuron budget is exhausted the endpoint returns 503 rather than a hallucinated answer.

        Args:
            query: Query parameters.
            timeout: Per-call timeout in seconds (overrides the client default).

        Returns: Parsed JSON or raw ``requests.Response`` for non-JSON.

        Raises:
            CloudCDNError: For any non-2xx response.
        """
        return self._request('GET', f'/api/ai/alt-text', scheme='AccountKey', params=query, timeout=timeout)

    def alt_text_post(self, *, body: Optional[dict] = None, timeout: Optional[float] = None) -> Any:
        """Generate alt text (POST) -- [POST /api/ai/alt-text].

        Same as GET but accepts the asset URL in a JSON body — useful for clients that prefer POST semantics for AI calls.

        Args:
            body: Request body (JSON-serialised).
            timeout: Per-call timeout in seconds (overrides the client default).

        Returns: Parsed JSON or raw ``requests.Response`` for non-JSON.

        Raises:
            CloudCDNError: For any non-2xx response.
        """
        return self._request('POST', f'/api/ai/alt-text', scheme='AccountKey', json_body=body, timeout=timeout)

    def background_remove_get(self, *, query: Optional[dict] = None, timeout: Optional[float] = None) -> Any:
        """Remove image background (not yet implemented) -- [GET /api/ai/background-remove].

        Isolate the subject of an image on a transparent alpha layer. **This endpoint is documented but not yet implemented** — calls return HTTP 501. Cloudflare Workers AI does not currently include a segmentation/matting model (U^2-Net or rembg-class), so we cannot produce a pixel-accurate alpha mask at the edge.
        
        The route, request shape, and response envelope are fixed now so clients and agents can integrate ahead of the model landing; when Workers AI adds a segmentation primitive (or we ship one via Workers AI Custom Models), the implementation will swap in without changing this contract.

        Args:
            query: Query parameters.
            timeout: Per-call timeout in seconds (overrides the client default).

        Returns: Parsed JSON or raw ``requests.Response`` for non-JSON.

        Raises:
            CloudCDNError: For any non-2xx response.
        """
        return self._request('GET', f'/api/ai/background-remove', scheme='AccountKey', params=query, timeout=timeout)

    def background_remove_post(self, *, body: Optional[dict] = None, timeout: Optional[float] = None) -> Any:
        """Remove image background (not yet implemented) -- [POST /api/ai/background-remove].

        Isolate the subject of an image on a transparent alpha layer. **This endpoint is documented but not yet implemented** — calls return HTTP 501. Cloudflare Workers AI does not currently include a segmentation/matting model (U^2-Net or rembg-class), so we cannot produce a pixel-accurate alpha mask at the edge.
        
        The route, request shape, and response envelope are fixed now so clients and agents can integrate ahead of the model landing; when Workers AI adds a segmentation primitive (or we ship one via Workers AI Custom Models), the implementation will swap in without changing this contract.

        Args:
            body: Request body (JSON-serialised).
            timeout: Per-call timeout in seconds (overrides the client default).

        Returns: Parsed JSON or raw ``requests.Response`` for non-JSON.

        Raises:
            CloudCDNError: For any non-2xx response.
        """
        return self._request('POST', f'/api/ai/background-remove', scheme='AccountKey', json_body=body, timeout=timeout)

    def chat_concierge(self, *, body: Optional[dict] = None, timeout: Optional[float] = None) -> requests.Response:
        """AI Chat Concierge -- [POST /api/chat].

        RAG-powered conversational AI assistant for CloudCDN. Uses Workers AI (Llama 3.1 8B) with Vectorize for context retrieval. Returns a Server-Sent Events (SSE) stream with metadata, token, done, and error events. Rate limits: 1,000 queries/month across the service, 10/min per IP; messages up to 1,000 characters, up to 5 user/assistant history turns of 2,000 characters. Public endpoint (no auth). Last 5 conversation history turns are used for context.

        Args:
            body: Request body (JSON-serialised).
            timeout: Per-call timeout in seconds (overrides the client default).

        Returns: Raw ``requests.Response``.

        Raises:
            CloudCDNError: For any non-2xx response.
        """
        return self._request('POST', f'/api/chat', json_body=body, stream=True, timeout=timeout)

    def health_check(self, *, query: Optional[dict] = None, timeout: Optional[float] = None) -> Any:
        """Service health and binding status -- [GET /api/health].

        Health probe for monitors and operators. By default returns a cheap binding-presence summary (no I/O). Pass `?deep=1` to actually exercise each binding: ASSETS via a manifest.json fetch, RATE_KV via a probe key read, D1 via `SELECT 1`, UsageMeter and AUTH_HASHER via round trips, plus shape checks for AI, VECTOR_INDEX, RATE_LIMITER, METRICS, WEBHOOK_QUEUE, and AUDIT_LOG_KV.
        
        HTTP status reflects health: 200 when ok, 503 when degraded. Required bindings (ASSETS, RATE_KV) degrade the service when missing or broken; optional bindings only degrade when configured-but-broken (so a deploy that hasn't enabled the AI surface stays 200 ok).

        Args:
            query: Query parameters.
            timeout: Per-call timeout in seconds (overrides the client default).

        Returns: Parsed JSON or raw ``requests.Response`` for non-JSON.

        Raises:
            CloudCDNError: For any non-2xx response.
        """
        return self._request('GET', f'/api/health', params=query, timeout=timeout)

    def moderate_get(self, *, query: Optional[dict] = None, timeout: Optional[float] = None) -> Any:
        """AI image moderation (GET) -- [GET /api/ai/moderate].

        Classify an image across five safety categories (nudity, violence, drugs, hate symbols, gore) using a Workers AI vision model. Returns a verdict (`safe`|`borderline`|`unsafe`) plus per-category 0-1 scores. On unparseable model output the endpoint conservatively returns `borderline` so automated gates still have to decide. Cached 24 hours per asset.

        Args:
            query: Query parameters.
            timeout: Per-call timeout in seconds (overrides the client default).

        Returns: Parsed JSON or raw ``requests.Response`` for non-JSON.

        Raises:
            CloudCDNError: For any non-2xx response.
        """
        return self._request('GET', f'/api/ai/moderate', scheme='AccountKey', params=query, timeout=timeout)

    def moderate_post(self, *, body: Optional[dict] = None, timeout: Optional[float] = None) -> Any:
        """AI image moderation (POST) -- [POST /api/ai/moderate].

        Same as GET but accepts the asset URL in a JSON body.

        Args:
            body: Request body (JSON-serialised).
            timeout: Per-call timeout in seconds (overrides the client default).

        Returns: Parsed JSON or raw ``requests.Response`` for non-JSON.

        Raises:
            CloudCDNError: For any non-2xx response.
        """
        return self._request('POST', f'/api/ai/moderate', scheme='AccountKey', json_body=body, timeout=timeout)

    def search_assets(self, *, query: Optional[dict] = None, timeout: Optional[float] = None) -> Any:
        """Semantic asset search -- [GET /api/search].

        Searches assets using vector similarity (Vectorize + Workers AI embeddings) with automatic fallback to token-scored fuzzy matching against the manifest. Public endpoint (no auth). Results cached for 60 seconds. Vector search threshold: score > 0.5.

        Args:
            query: Query parameters.
            timeout: Per-call timeout in seconds (overrides the client default).

        Returns: Parsed JSON or raw ``requests.Response`` for non-JSON.

        Raises:
            CloudCDNError: For any non-2xx response.
        """
        return self._request('GET', f'/api/search', params=query, timeout=timeout)

    def smart_crop_get(self, *, query: Optional[dict] = None, timeout: Optional[float] = None) -> Any:
        """AI smart-crop gravity (GET) -- [GET /api/ai/smart-crop].

        Identify the subject of an image and return a `gravity` value compatible with `/api/transform?gravity=`. Output is one of nine compass directions plus `face` and `center`, with a confidence band (`high|medium|low`). Cached 24 hours per asset path. Chain with the transform endpoint to produce subject-aware thumbnails.

        Args:
            query: Query parameters.
            timeout: Per-call timeout in seconds (overrides the client default).

        Returns: Parsed JSON or raw ``requests.Response`` for non-JSON.

        Raises:
            CloudCDNError: For any non-2xx response.
        """
        return self._request('GET', f'/api/ai/smart-crop', scheme='AccountKey', params=query, timeout=timeout)

    def smart_crop_post(self, *, body: Optional[dict] = None, timeout: Optional[float] = None) -> Any:
        """AI smart-crop gravity (POST) -- [POST /api/ai/smart-crop].

        Same as GET but accepts the asset URL in a JSON body.

        Args:
            body: Request body (JSON-serialised).
            timeout: Per-call timeout in seconds (overrides the client default).

        Returns: Parsed JSON or raw ``requests.Response`` for non-JSON.

        Raises:
            CloudCDNError: For any non-2xx response.
        """
        return self._request('POST', f'/api/ai/smart-crop', scheme='AccountKey', json_body=body, timeout=timeout)

    def get_asset_metadata(self, *, query: Optional[dict] = None, timeout: Optional[float] = None) -> Any:
        """Get asset metadata -- [GET /api/assets/metadata].

        Returns detailed metadata for a single asset including available format variants, CDN URL, and transform URL.

        Args:
            query: Query parameters.
            timeout: Per-call timeout in seconds (overrides the client default).

        Returns: Parsed JSON or raw ``requests.Response`` for non-JSON.

        Raises:
            CloudCDNError: For any non-2xx response.
        """
        return self._request('GET', f'/api/assets/metadata', scheme='AccessKey', params=query, timeout=timeout)

    def list_assets(self, *, query: Optional[dict] = None, timeout: Optional[float] = None) -> Any:
        """List assets -- [GET /api/assets].

        Paginated, filterable asset catalog. Streams JSON for sub-2ms TTFB. Supports filtering by project, category, format, and free-text search. Rate limit: none (public with AccessKey).

        Args:
            query: Query parameters.
            timeout: Per-call timeout in seconds (overrides the client default).

        Returns: Parsed JSON or raw ``requests.Response`` for non-JSON.

        Raises:
            CloudCDNError: For any non-2xx response.
        """
        return self._request('GET', f'/api/assets', scheme='AccessKey', params=query, timeout=timeout)

    def process_asset(self, *, body: Optional[dict] = None, timeout: Optional[float] = None) -> Any:
        """Run the asset pipeline on one image -- [POST /api/assets/process].

        One call instead of several: moderates the source image, then returns transform URLs for each format and crop, and a signed URL. In `eager` mode it also runs alt-text and smart-crop and returns their results. An unsafe image is refused. Counts towards the account's spend cap.

        Args:
            body: Request body (JSON-serialised).
            timeout: Per-call timeout in seconds (overrides the client default).

        Returns: Parsed JSON or raw ``requests.Response`` for non-JSON.

        Raises:
            CloudCDNError: For any non-2xx response.
        """
        return self._request('POST', f'/api/assets/process', scheme='SessionCookie', json_body=body, timeout=timeout)

    def account_passkey_auth_begin(self, *, body: Optional[dict] = None, timeout: Optional[float] = None) -> Any:
        """Start a passkey sign-in -- [POST /api/auth/passkey/auth/begin].

        Returns WebAuthn `PublicKeyCredentialRequestOptions` with a challenge this server signs (no state is stored). With an `email`, `allowCredentials` lists that user's passkeys; an unknown email gets the same empty list, so the answer reveals nothing about which addresses have accounts.

        Args:
            body: Request body (JSON-serialised).
            timeout: Per-call timeout in seconds (overrides the client default).

        Returns: Parsed JSON or raw ``requests.Response`` for non-JSON.

        Raises:
            CloudCDNError: For any non-2xx response.
        """
        return self._request('POST', f'/api/auth/passkey/auth/begin', json_body=body, timeout=timeout)

    def account_passkey_auth_complete(self, *, body: Optional[dict] = None, timeout: Optional[float] = None) -> Any:
        """Finish a passkey sign-in -- [POST /api/auth/passkey/auth/complete].

        Verifies the assertion with `@simplewebauthn/server`: signature, relying-party ID hash, origin, user presence, a challenge this server signed, and a signature counter that never goes backwards. Signs the user in.

        Args:
            body: Request body (JSON-serialised).
            timeout: Per-call timeout in seconds (overrides the client default).

        Returns: Parsed JSON or raw ``requests.Response`` for non-JSON.

        Raises:
            CloudCDNError: For any non-2xx response.
        """
        return self._request('POST', f'/api/auth/passkey/auth/complete', json_body=body, timeout=timeout)

    def account_passkey_register_begin(self, *, body: Optional[dict] = None, timeout: Optional[float] = None) -> Any:
        """Start a passkey registration -- [POST /api/auth/passkey/register/begin].

        Returns WebAuthn `PublicKeyCredentialCreationOptions`. Signed in, it adds a device to the current user and excludes their existing passkeys; signed out, it starts a passkey-only sign-up for `email`. Closed until `LAUNCH_PUBLIC=1`.

        Args:
            body: Request body (JSON-serialised).
            timeout: Per-call timeout in seconds (overrides the client default).

        Returns: Parsed JSON or raw ``requests.Response`` for non-JSON.

        Raises:
            CloudCDNError: For any non-2xx response.
        """
        return self._request('POST', f'/api/auth/passkey/register/begin', json_body=body, timeout=timeout)

    def account_passkey_register_complete(self, *, body: Optional[dict] = None, timeout: Optional[float] = None) -> Any:
        """Finish a passkey registration -- [POST /api/auth/passkey/register/complete].

        Verifies the attestation (relying-party ID hash, origin, user presence, a challenge this server signed) and stores the credential. Signed in, it adds the device (200). Signed out, it creates the user, account and first API key and signs in (201), as `POST /api/auth/signup` does. Closed until `LAUNCH_PUBLIC=1`.

        Args:
            body: Request body (JSON-serialised).
            timeout: Per-call timeout in seconds (overrides the client default).

        Returns: Parsed JSON or raw ``requests.Response`` for non-JSON.

        Raises:
            CloudCDNError: For any non-2xx response.
        """
        return self._request('POST', f'/api/auth/passkey/register/complete', json_body=body, timeout=timeout)

    def create_onboarding_zone(self, *, body: Optional[dict] = None, timeout: Optional[float] = None) -> Any:
        """Create a zone -- [POST /api/auth/onboarding/zone].

        Creates a zone for the account with a unique slug derived from `name`, and probes `originUrl` once to report `originStatus`. The zone is not live until it is activated.

        Args:
            body: Request body (JSON-serialised).
            timeout: Per-call timeout in seconds (overrides the client default).

        Returns: Parsed JSON or raw ``requests.Response`` for non-JSON.

        Raises:
            CloudCDNError: For any non-2xx response.
        """
        return self._request('POST', f'/api/auth/onboarding/zone', scheme='SessionCookie', json_body=body, timeout=timeout)

    def create_token(self, *, body: Optional[dict] = None, timeout: Optional[float] = None) -> Any:
        """Create a scoped API token -- [POST /api/tokens].

        Mints a new API token with the given scopes. The plaintext token is returned **once** in the response — store it; it cannot be retrieved again. SHA-256 hashed at rest.

        Args:
            body: Request body (JSON-serialised).
            timeout: Per-call timeout in seconds (overrides the client default).

        Returns: Parsed JSON or raw ``requests.Response`` for non-JSON.

        Raises:
            CloudCDNError: For any non-2xx response.
        """
        return self._request('POST', f'/api/tokens', scheme='AccountKey', json_body=body, timeout=timeout)

    def delete_auth_session(self, *, timeout: Optional[float] = None) -> Any:
        """Sign out -- [DELETE /api/auth/session].

        Revokes the session in D1 and clears the session and indicator cookies. Idempotent: signing out without a session also answers 200.


        Returns: Parsed JSON or raw ``requests.Response`` for non-JSON.

        Raises:
            CloudCDNError: For any non-2xx response.
        """
        return self._request('DELETE', f'/api/auth/session', timeout=timeout)

    def get_auth_session(self, *, timeout: Optional[float] = None) -> Any:
        """Read the current session -- [GET /api/auth/session].

        Returns who the `__Host-cdn_session` cookie belongs to. Always 200: without a valid session the body is `{ "authenticated": false }`, so the sign-in pages can call it without handling an error.


        Returns: Parsed JSON or raw ``requests.Response`` for non-JSON.

        Raises:
            CloudCDNError: For any non-2xx response.
        """
        return self._request('GET', f'/api/auth/session', timeout=timeout)

    def list_onboarding_zones(self, *, timeout: Optional[float] = None) -> Any:
        """List the account's zones -- [GET /api/auth/onboarding/zone].

        The zones made by the onboarding wizard, oldest first.


        Returns: Parsed JSON or raw ``requests.Response`` for non-JSON.

        Raises:
            CloudCDNError: For any non-2xx response.
        """
        return self._request('GET', f'/api/auth/onboarding/zone', scheme='SessionCookie', timeout=timeout)

    def list_passkeys(self, *, timeout: Optional[float] = None) -> Any:
        """List registered passkeys -- [GET /api/passkeys].

        Returns metadata for every registered passkey for the authenticated user. Credential IDs are exposed; the raw public keys are not.


        Returns: Parsed JSON or raw ``requests.Response`` for non-JSON.

        Raises:
            CloudCDNError: For any non-2xx response.
        """
        return self._request('GET', f'/api/passkeys', scheme='AdminSessionCookie', timeout=timeout)

    def list_tokens(self, *, timeout: Optional[float] = None) -> Any:
        """List API tokens (redacted) -- [GET /api/tokens].

        Returns all tokens for the account. Full token values are never exposed — only the prefix, scopes, and timestamps.


        Returns: Parsed JSON or raw ``requests.Response`` for non-JSON.

        Raises:
            CloudCDNError: For any non-2xx response.
        """
        return self._request('GET', f'/api/tokens', scheme='AccountKey', timeout=timeout)

    def passkey_auth_begin(self, *, timeout: Optional[float] = None) -> Any:
        """Start passkey authentication — get a challenge -- [POST /api/passkeys/auth/begin].

        Returns a WebAuthn `PublicKeyCredentialRequestOptions` payload. Public endpoint (no session required).


        Returns: Parsed JSON or raw ``requests.Response`` for non-JSON.

        Raises:
            CloudCDNError: For any non-2xx response.
        """
        return self._request('POST', f'/api/passkeys/auth/begin', timeout=timeout)

    def passkey_auth_complete(self, *, body: Optional[dict] = None, timeout: Optional[float] = None) -> Any:
        """Complete passkey authentication -- [POST /api/passkeys/auth/complete].

        Verifies the assertion: signature, relying-party ID hash, origin, user presence, a challenge this server signed, and a signature counter that never goes backwards. On success, sets the `__Host-cdn_admin` cookie (HMAC-signed, HttpOnly, Secure, 7-day TTL).

        Args:
            body: Request body (JSON-serialised).
            timeout: Per-call timeout in seconds (overrides the client default).

        Returns: Parsed JSON or raw ``requests.Response`` for non-JSON.

        Raises:
            CloudCDNError: For any non-2xx response.
        """
        return self._request('POST', f'/api/passkeys/auth/complete', json_body=body, timeout=timeout)

    def passkey_register_begin(self, *, timeout: Optional[float] = None) -> Any:
        """Start passkey registration — get a challenge -- [POST /api/passkeys/register/begin].

        Returns a WebAuthn `PublicKeyCredentialCreationOptions` payload. Pass the resulting credential to `/api/passkeys/register/complete`.


        Returns: Parsed JSON or raw ``requests.Response`` for non-JSON.

        Raises:
            CloudCDNError: For any non-2xx response.
        """
        return self._request('POST', f'/api/passkeys/register/begin', scheme='AdminSessionCookie', timeout=timeout)

    def passkey_register_complete(self, *, body: Optional[dict] = None, timeout: Optional[float] = None) -> Any:
        """Complete passkey registration -- [POST /api/passkeys/register/complete].

        Verifies the WebAuthn attestation (relying-party ID hash, origin, user presence, and a challenge this server signed), stores the credential's COSE public key and signature counter, and returns the persisted passkey metadata.

        Args:
            body: Request body (JSON-serialised).
            timeout: Per-call timeout in seconds (overrides the client default).

        Returns: Parsed JSON or raw ``requests.Response`` for non-JSON.

        Raises:
            CloudCDNError: For any non-2xx response.
        """
        return self._request('POST', f'/api/passkeys/register/complete', scheme='AdminSessionCookie', json_body=body, timeout=timeout)

    def password_login(self, *, body: Optional[dict] = None, timeout: Optional[float] = None) -> Any:
        """Sign in with email and password -- [POST /api/auth/password/login].

        Verifies the password and sets the session cookie. Limited per IP and, after repeated failures, per account: a locked account refuses even the right password for 15 minutes, with the same answer either way.

        Args:
            body: Request body (JSON-serialised).
            timeout: Per-call timeout in seconds (overrides the client default).

        Returns: Parsed JSON or raw ``requests.Response`` for non-JSON.

        Raises:
            CloudCDNError: For any non-2xx response.
        """
        return self._request('POST', f'/api/auth/password/login', json_body=body, timeout=timeout)

    def reveal_signup_api_key(self, *, timeout: Optional[float] = None) -> Any:
        """Reveal the sign-up API key once -- [POST /api/auth/signup/reveal].

        Returns the full secret of the API key made at sign-up, then clears the signed `cdn_signup_reveal` cookie, so a second call answers 404. Needs the new session.


        Returns: Parsed JSON or raw ``requests.Response`` for non-JSON.

        Raises:
            CloudCDNError: For any non-2xx response.
        """
        return self._request('POST', f'/api/auth/signup/reveal', scheme='SessionCookie', timeout=timeout)

    def revoke_passkey(self, *, query: Optional[dict] = None, timeout: Optional[float] = None) -> Any:
        """Revoke a passkey -- [DELETE /api/passkeys].

        Permanently revokes a passkey by ID. The credential is removed from KV; subsequent authentication attempts with it fail.

        Args:
            query: Query parameters.
            timeout: Per-call timeout in seconds (overrides the client default).

        Returns: Parsed JSON or raw ``requests.Response`` for non-JSON.

        Raises:
            CloudCDNError: For any non-2xx response.
        """
        return self._request('DELETE', f'/api/passkeys', scheme='AdminSessionCookie', params=query, timeout=timeout)

    def revoke_token(self, *, query: Optional[dict] = None, timeout: Optional[float] = None) -> Any:
        """Revoke an API token -- [DELETE /api/tokens].

        Permanently revokes the token by ID. Subsequent requests using this token return 401.

        Args:
            query: Query parameters.
            timeout: Per-call timeout in seconds (overrides the client default).

        Returns: Parsed JSON or raw ``requests.Response`` for non-JSON.

        Raises:
            CloudCDNError: For any non-2xx response.
        """
        return self._request('DELETE', f'/api/tokens', scheme='AccountKey', params=query, timeout=timeout)

    def send_email_otp(self, *, body: Optional[dict] = None, timeout: Optional[float] = None) -> Any:
        """Email a one-time code -- [POST /api/auth/email/otp/send].

        Stores a hashed 6-digit code for 10 minutes and emails it through Resend. Limited per IP and per address.

        Args:
            body: Request body (JSON-serialised).
            timeout: Per-call timeout in seconds (overrides the client default).

        Returns: Parsed JSON or raw ``requests.Response`` for non-JSON.

        Raises:
            CloudCDNError: For any non-2xx response.
        """
        return self._request('POST', f'/api/auth/email/otp/send', json_body=body, timeout=timeout)

    def sign_up(self, *, body: Optional[dict] = None, timeout: Optional[float] = None) -> Any:
        """Create an account with email and password -- [POST /api/auth/signup].

        Creates the user, its account and a first API key, and signs the new user in. The key's secret is never in this body: fetch it once with `POST /api/auth/signup/reveal`. Checks a Cloudflare Turnstile token, a honeypot field, a minimum fill time and the Have I Been Pwned range API. Closed until `LAUNCH_PUBLIC=1`.

        Args:
            body: Request body (JSON-serialised).
            timeout: Per-call timeout in seconds (overrides the client default).

        Returns: Parsed JSON or raw ``requests.Response`` for non-JSON.

        Raises:
            CloudCDNError: For any non-2xx response.
        """
        return self._request('POST', f'/api/auth/signup', json_body=body, timeout=timeout)

    def verify_email_otp(self, *, body: Optional[dict] = None, timeout: Optional[float] = None) -> Any:
        """Verify a one-time code -- [POST /api/auth/email/otp/verify].

        Checks the code against the latest unexpired one for the address and marks the address verified. Each code allows a few attempts before it is spent.

        Args:
            body: Request body (JSON-serialised).
            timeout: Per-call timeout in seconds (overrides the client default).

        Returns: Parsed JSON or raw ``requests.Response`` for non-JSON.

        Raises:
            CloudCDNError: For any non-2xx response.
        """
        return self._request('POST', f'/api/auth/email/otp/verify', json_body=body, timeout=timeout)

    def add_domain(self, id: str, *, body: Optional[dict] = None, timeout: Optional[float] = None) -> Any:
        """Add custom domain to zone -- [POST /api/core/zones/{id}/domains].

        Adds a custom domain to a zone via the Cloudflare Pages API. SSL certificate is provisioned automatically. Requires CNAME pointed to cloudcdn-pro.pages.dev.

        Args:
            id: Zone identifier
            body: Request body (JSON-serialised).
            timeout: Per-call timeout in seconds (overrides the client default).

        Returns: Parsed JSON or raw ``requests.Response`` for non-JSON.

        Raises:
            CloudCDNError: For any non-2xx response.
        """
        return self._request('POST', f'/api/core/zones/{id}/domains', scheme='AccountKey', json_body=body, timeout=timeout)

    def audit_logs(self, *, query: Optional[dict] = None, timeout: Optional[float] = None) -> Any:
        """Audit log reader -- [GET /api/core/audit-logs].

        Read the persistent control-plane audit trail. Each entry carries timestamp, action, client IP, user agent, request trace ID, and action-specific metadata. AccountKey-gated. 90-day retention.

        Args:
            query: Query parameters.
            timeout: Per-call timeout in seconds (overrides the client default).

        Returns: Parsed JSON or raw ``requests.Response`` for non-JSON.

        Raises:
            CloudCDNError: For any non-2xx response.
        """
        return self._request('GET', f'/api/core/audit-logs', scheme='AccountKey', params=query, timeout=timeout)

    def create_zone(self, *, body: Optional[dict] = None, timeout: Optional[float] = None) -> Any:
        """Create a new zone -- [POST /api/core/zones].

        Creates a new tenant zone via Git commit. Scaffolds standard v1/ directories: banners, github, icons, logos, titles. Zone name must be 2-64 lowercase alphanumeric characters with hyphens.

        Args:
            body: Request body (JSON-serialised).
            timeout: Per-call timeout in seconds (overrides the client default).

        Returns: Parsed JSON or raw ``requests.Response`` for non-JSON.

        Raises:
            CloudCDNError: For any non-2xx response.
        """
        return self._request('POST', f'/api/core/zones', scheme='AccountKey', json_body=body, timeout=timeout)

    def delete_zone(self, id: str, *, timeout: Optional[float] = None) -> Any:
        """Delete zone -- [DELETE /api/core/zones/{id}].

        Deletes an entire zone and all its files via a single Git commit. Triggers async cache purge by project tag.

        Args:
            id: Zone identifier to delete
            timeout: Per-call timeout in seconds (overrides the client default).

        Returns: Parsed JSON or raw ``requests.Response`` for non-JSON.

        Raises:
            CloudCDNError: For any non-2xx response.
        """
        return self._request('DELETE', f'/api/core/zones/{id}', scheme='AccountKey', timeout=timeout)

    def get_rules(self, *, timeout: Optional[float] = None) -> Any:
        """Read edge rules -- [GET /api/core/rules].

        Returns the current contents of _headers and _redirects edge rule files.


        Returns: Parsed JSON or raw ``requests.Response`` for non-JSON.

        Raises:
            CloudCDNError: For any non-2xx response.
        """
        return self._request('GET', f'/api/core/rules', scheme='AccountKey', timeout=timeout)

    def get_statistics(self, *, query: Optional[dict] = None, timeout: Optional[float] = None) -> Any:
        """Get edge statistics -- [GET /api/core/statistics].

        Returns bandwidth, requests, cache ratios, geographic distribution, and top assets from Workers Analytics Engine. Optionally filtered by zone. Data retained for up to 90 days. Counts come from Workers Analytics Engine (one data point per request, weighted by its sampling interval), read through the SQL API. The edge does not see Cloudflare's cache result for these requests, so cache fields are `N/A` or 0.

        Args:
            query: Query parameters.
            timeout: Per-call timeout in seconds (overrides the client default).

        Returns: Parsed JSON or raw ``requests.Response`` for non-JSON.

        Raises:
            CloudCDNError: For any non-2xx response.
        """
        return self._request('GET', f'/api/core/statistics', scheme='AccountKey', params=query, timeout=timeout)

    def get_zone(self, id: str, *, timeout: Optional[float] = None) -> Any:
        """Get zone details -- [GET /api/core/zones/{id}].

        Returns detailed information about a zone including all files, categories, formats, and storage usage.

        Args:
            id: Zone identifier (project name)
            timeout: Per-call timeout in seconds (overrides the client default).

        Returns: Parsed JSON or raw ``requests.Response`` for non-JSON.

        Raises:
            CloudCDNError: For any non-2xx response.
        """
        return self._request('GET', f'/api/core/zones/{id}', scheme='AccountKey', timeout=timeout)

    def list_zones(self, *, timeout: Optional[float] = None) -> Any:
        """List all zones -- [GET /api/core/zones].

        Returns all tenant zones derived from the asset manifest. Each zone represents a client project with its file count, storage usage, and categories.


        Returns: Parsed JSON or raw ``requests.Response`` for non-JSON.

        Raises:
            CloudCDNError: For any non-2xx response.
        """
        return self._request('GET', f'/api/core/zones', scheme='AccountKey', timeout=timeout)

    def update_rules(self, *, body: Optional[dict] = None, timeout: Optional[float] = None) -> Any:
        """Update edge rules -- [POST /api/core/rules].

        Updates _headers or _redirects via a Git commit. Content max size: 100 KB. Changes take effect after CI/CD deploy (~60-90 seconds).

        Args:
            body: Request body (JSON-serialised).
            timeout: Per-call timeout in seconds (overrides the client default).

        Returns: Parsed JSON or raw ``requests.Response`` for non-JSON.

        Raises:
            CloudCDNError: For any non-2xx response.
        """
        return self._request('POST', f'/api/core/rules', scheme='AccountKey', json_body=body, timeout=timeout)

    def auto_format(self, *, query: Optional[dict] = None, timeout: Optional[float] = None) -> requests.Response:
        """Automatic format negotiation -- [GET /api/auto].

        Serves the best image format based on the client's Accept header. Still-image fallback chain (preference order): JXL -> AVIF -> HEIF/HEIC -> WebP -> PNG -> SVG. Animated variant available via `?anim=1`: animated AVIF (.avifs) -> animated WebP -> APNG -> GIF. JXL/AVIF/HEIF/HEIC and animated formats require explicit Accept opt-in; WebP, PNG, SVG, and GIF are universal fallbacks. Public endpoint (no auth). Also supports path-based routing: `/api/auto/{path}`. Responses cached for 1 year with Vary: Accept, Save-Data, Sec-CH-Effective-Connection-Type.

        Args:
            query: Query parameters.
            timeout: Per-call timeout in seconds (overrides the client default).

        Returns: Raw ``requests.Response``.

        Raises:
            CloudCDNError: For any non-2xx response.
        """
        return self._request('GET', f'/api/auto', params=query, raw=True, timeout=timeout)

    def auto_format_path(self, path: str, *, timeout: Optional[float] = None) -> Any:
        """Path-based automatic format negotiation -- [GET /api/auto/{path}].

        Catch-all route for path-based format negotiation. Delegates to the main auto handler by rewriting the URL path segments into a query parameter. Serves the best image format based on the client's Accept header. Fallback chain: avif -> webp -> png -> svg. Public endpoint (no auth). Responses cached for 1 year with Vary: Accept.

        Args:
            path: Asset path without file extension (e.g., bankingonai/images/logos/logo). Supports multiple path segments via catch-all routing.
            timeout: Per-call timeout in seconds (overrides the client default).

        Returns: Parsed JSON or raw ``requests.Response`` for non-JSON.

        Raises:
            CloudCDNError: For any non-2xx response.
        """
        return self._request('GET', f'/api/auto/{path}', timeout=timeout)

    def blurhash(self, *, query: Optional[dict] = None, timeout: Optional[float] = None) -> Any:
        """Content-addressable placeholder hash -- [GET /api/blurhash].

        Companion to `/api/lqip` returning both a 40-char SHA-256 content hash and a base64 data URI. Use the hash to dedupe placeholder caches by content. Same source pipeline as LQIP; cached 24 h per (url, size).

        Args:
            query: Query parameters.
            timeout: Per-call timeout in seconds (overrides the client default).

        Returns: Parsed JSON or raw ``requests.Response`` for non-JSON.

        Raises:
            CloudCDNError: For any non-2xx response.
        """
        return self._request('GET', f'/api/blurhash', params=query, timeout=timeout)

    def lqip(self, *, query: Optional[dict] = None, timeout: Optional[float] = None) -> Any:
        """Low-quality image placeholder -- [GET /api/lqip].

        Generate a base64 data URI for a tiny blurred WebP placeholder. Use as `<img src>` or CSS `background-image` while the full asset loads. Result is deterministic per (url, size, blur) and cached for 24 hours. No Workers AI cost — uses Cloudflare Image Resizing directly.

        Args:
            query: Query parameters.
            timeout: Per-call timeout in seconds (overrides the client default).

        Returns: Parsed JSON or raw ``requests.Response`` for non-JSON.

        Raises:
            CloudCDNError: For any non-2xx response.
        """
        return self._request('GET', f'/api/lqip', params=query, timeout=timeout)

    def pipeline_ingest(self, *, body: Optional[dict] = None, timeout: Optional[float] = None) -> Any:
        """Scaffold a zone or stock asset from a single SVG -- [POST /api/pipeline].

        Single-SVG ingest. Generates SVG logo, icon, and favicon assets plus client directory scaffolding, then commits them via the GitHub API. Account-scoped tokens may write only registered zones; shared stock ingestion requires AccountKey administration.

        Args:
            body: Request body (JSON-serialised).
            timeout: Per-call timeout in seconds (overrides the client default).

        Returns: Parsed JSON or raw ``requests.Response`` for non-JSON.

        Raises:
            CloudCDNError: For any non-2xx response.
        """
        return self._request('POST', f'/api/pipeline', scheme='AccountKey', json_body=body, timeout=timeout)

    def purge_cache(self, *, body: Optional[dict] = None, timeout: Optional[float] = None) -> Any:
        """Purge CDN cache -- [POST /api/purge].

        Invalidates cached content via the Cloudflare API. Supports three modes (exactly one per request): specific URLs (max 30), cache tags (max 30), or purge everything. Rate limit: 100 purge requests per day. Auth: x-api-key header (PURGE_KEY), or a Bearer API key with the explicit "purge:write" scope. An account API key may only purge URLs on its own zone slugs or the "project-<slug>" tag of a slug it owns, never purge_everything, and is limited to 20 purge requests per day per account.

        Args:
            body: Request body (JSON-serialised).
            timeout: Per-call timeout in seconds (overrides the client default).

        Returns: Parsed JSON or raw ``requests.Response`` for non-JSON.

        Raises:
            CloudCDNError: For any non-2xx response.
        """
        return self._request('POST', f'/api/purge', scheme='PurgeKey', json_body=body, timeout=timeout)

    def stream_video(self, *, query: Optional[dict] = None, timeout: Optional[float] = None) -> requests.Response:
        """HLS video streaming -- [GET /api/stream].

        Pseudo-HLS streaming endpoint. Without quality parameter, returns a master M3U8 playlist. With quality, returns a variant playlist. With quality and segment, returns a byte-range video segment. Public endpoint (no auth). Available videos: black, mount_fuji, nature. Available qualities: 1080, 720, 480. Segment duration: 10 seconds. Segments cached for 1 year.

        Args:
            query: Query parameters.
            timeout: Per-call timeout in seconds (overrides the client default).

        Returns: Raw ``requests.Response``.

        Raises:
            CloudCDNError: For any non-2xx response.
        """
        return self._request('GET', f'/api/stream', params=query, raw=True, timeout=timeout)

    def transform_image(self, *, query: Optional[dict] = None, timeout: Optional[float] = None) -> requests.Response:
        """Transform image -- [GET /api/transform].

        On-the-fly image transformation via Cloudflare Image Resizing. Supports resize, crop, format conversion, blur, and sharpen. Requires a dashboard session or an AccountKey/AccessKey header; the Referer must be empty or cloudcdn.pro. Rate limits: 60 per minute, 1,000 per hour and 5,000 per day per IP, and 50,000 transforms per calendar month. Responses are `private`: the caller's browser may keep them for a year, but shared caches may not.

        Args:
            query: Query parameters.
            timeout: Per-call timeout in seconds (overrides the client default).

        Returns: Raw ``requests.Response``.

        Raises:
            CloudCDNError: For any non-2xx response.
        """
        return self._request('GET', f'/api/transform', scheme='AccessKey', params=query, raw=True, timeout=timeout)

    def verify_signed_url(self, *, query: Optional[dict] = None, timeout: Optional[float] = None) -> requests.Response:
        """Verify signed URL -- [GET /api/signed].

        Validates an HMAC-SHA256 signed URL, checks expiration, and proxies the protected asset from origin. Uses constant-time comparison to prevent timing attacks. Responses cached privately for 1 hour. Public endpoint (signature is the auth).

        Args:
            query: Query parameters.
            timeout: Per-call timeout in seconds (overrides the client default).

        Returns: Raw ``requests.Response``.

        Raises:
            CloudCDNError: For any non-2xx response.
        """
        return self._request('GET', f'/api/signed', params=query, raw=True, timeout=timeout)

    def explain_cache(self, *, query: Optional[dict] = None, timeout: Optional[float] = None) -> Any:
        """Explain a URL's cache result -- [GET /api/insights/cache-explain].

        Probes the URL with HEAD and explains the answer: the `cf-cache-status`, age and cache headers, which routing branch served it, its cache tags (what a tag purge would clear), the trace ids, a verdict and suggestions.

        Args:
            query: Query parameters.
            timeout: Per-call timeout in seconds (overrides the client default).

        Returns: Parsed JSON or raw ``requests.Response`` for non-JSON.

        Raises:
            CloudCDNError: For any non-2xx response.
        """
        return self._request('GET', f'/api/insights/cache-explain', scheme='SessionCookie', params=query, timeout=timeout)

    def get_analytics(self, *, query: Optional[dict] = None, timeout: Optional[float] = None) -> Any:
        """Get analytics report -- [GET /api/analytics].

        Returns daily analytics data including hits, bandwidth, top assets, geographic distribution, and cache ratios. Auth: x-api-key header (ANALYTICS_KEY) or the AccountKey header; refused without one. These KV counters are no longer written; an Analytics Engine-backed report will replace them. Counts come from Workers Analytics Engine (one data point per request, weighted by its sampling interval), read through the SQL API. The edge does not see Cloudflare's cache result for these requests, so cache fields are `N/A` or 0.

        Args:
            query: Query parameters.
            timeout: Per-call timeout in seconds (overrides the client default).

        Returns: Parsed JSON or raw ``requests.Response`` for non-JSON.

        Raises:
            CloudCDNError: For any non-2xx response.
        """
        return self._request('GET', f'/api/analytics', scheme='AnalyticsKey', params=query, timeout=timeout)

    def get_errors(self, *, query: Optional[dict] = None, timeout: Optional[float] = None) -> Any:
        """Error tracking -- [GET /api/insights/errors].

        Returns 4xx/5xx error counts grouped by status code with the top 10 paths per code. Accepts either AccountKey or AccessKey. Counts come from Workers Analytics Engine (one data point per request, weighted by its sampling interval), read through the SQL API. The edge does not see Cloudflare's cache result for these requests, so cache fields are `N/A` or 0. An account API key with the `insights:read` scope (Bearer) sees only its own zones; AccountKey and AccessKey see every tenant.

        Args:
            query: Query parameters.
            timeout: Per-call timeout in seconds (overrides the client default).

        Returns: Parsed JSON or raw ``requests.Response`` for non-JSON.

        Raises:
            CloudCDNError: For any non-2xx response.
        """
        return self._request('GET', f'/api/insights/errors', scheme='AccountKey', params=query, timeout=timeout)

    def get_geography(self, *, query: Optional[dict] = None, timeout: Optional[float] = None) -> Any:
        """Geographic distribution -- [GET /api/insights/geography].

        Returns request counts by country (ISO 3166-1 alpha-2 codes), sorted descending by volume. Accepts either AccountKey or AccessKey. Counts come from Workers Analytics Engine (one data point per request, weighted by its sampling interval), read through the SQL API. The edge does not see Cloudflare's cache result for these requests, so cache fields are `N/A` or 0. An account API key with the `insights:read` scope (Bearer) sees only its own zones; AccountKey and AccessKey see every tenant.

        Args:
            query: Query parameters.
            timeout: Per-call timeout in seconds (overrides the client default).

        Returns: Parsed JSON or raw ``requests.Response`` for non-JSON.

        Raises:
            CloudCDNError: For any non-2xx response.
        """
        return self._request('GET', f'/api/insights/geography', scheme='AccountKey', params=query, timeout=timeout)

    def get_insights_summary(self, *, query: Optional[dict] = None, timeout: Optional[float] = None) -> Any:
        """Analytics summary -- [GET /api/insights/summary].

        Aggregate analytics summary: total requests, bandwidth, cache hit rate, and unique countries. Accepts either AccountKey or AccessKey for authentication. Counts come from Workers Analytics Engine (one data point per request, weighted by its sampling interval), read through the SQL API. The edge does not see Cloudflare's cache result for these requests, so cache fields are `N/A` or 0. An account API key with the `insights:read` scope (Bearer) sees only its own zones; AccountKey and AccessKey see every tenant.

        Args:
            query: Query parameters.
            timeout: Per-call timeout in seconds (overrides the client default).

        Returns: Parsed JSON or raw ``requests.Response`` for non-JSON.

        Raises:
            CloudCDNError: For any non-2xx response.
        """
        return self._request('GET', f'/api/insights/summary', scheme='AccountKey', params=query, timeout=timeout)

    def get_top_assets(self, *, query: Optional[dict] = None, timeout: Optional[float] = None) -> Any:
        """Top requested assets -- [GET /api/insights/top-assets].

        Returns the most-requested assets over the specified period, ranked by request count. Accepts either AccountKey or AccessKey. Counts come from Workers Analytics Engine (one data point per request, weighted by its sampling interval), read through the SQL API. The edge does not see Cloudflare's cache result for these requests, so cache fields are `N/A` or 0. An account API key with the `insights:read` scope (Bearer) sees only its own zones; AccountKey and AccessKey see every tenant.

        Args:
            query: Query parameters.
            timeout: Per-call timeout in seconds (overrides the client default).

        Returns: Parsed JSON or raw ``requests.Response`` for non-JSON.

        Raises:
            CloudCDNError: For any non-2xx response.
        """
        return self._request('GET', f'/api/insights/top-assets', scheme='AccountKey', params=query, timeout=timeout)

    def insights_asset(self, *, query: Optional[dict] = None, timeout: Optional[float] = None) -> Any:
        """Per-asset analytics -- [GET /api/insights/asset].

        Return daily request counts and error roll-ups for a single asset path. Useful for dashboards that need 'how is THIS asset performing' — rolled-up totals come from the existing `/api/insights/summary`. Path matching tolerates leading-slash differences. Counts come from Workers Analytics Engine (one data point per request, weighted by its sampling interval), read through the SQL API. The edge does not see Cloudflare's cache result for these requests, so cache fields are `N/A` or 0. An account API key with the `insights:read` scope (Bearer) sees only its own zones; AccountKey and AccessKey see every tenant.

        Args:
            query: Query parameters.
            timeout: Per-call timeout in seconds (overrides the client default).

        Returns: Parsed JSON or raw ``requests.Response`` for non-JSON.

        Raises:
            CloudCDNError: For any non-2xx response.
        """
        return self._request('GET', f'/api/insights/asset', scheme='AccountKey', params=query, timeout=timeout)

    def track_analytics(self, *, body: Optional[dict] = None, timeout: Optional[float] = None) -> Any:
        """Record analytics hit -- [POST /api/analytics].

        Deprecated: accepted and discarded since v0.0.31, retired on 2027-03-08 (Sunset header). Per-request counting happens in Workers Analytics Engine; the request body is ignored and nothing is stored.

        Args:
            body: Request body (JSON-serialised).
            timeout: Per-call timeout in seconds (overrides the client default).

        Returns: Parsed JSON or raw ``requests.Response`` for non-JSON.

        Raises:
            CloudCDNError: For any non-2xx response.
        """
        return self._request('POST', f'/api/analytics', json_body=body, timeout=timeout)

    def create_log_tail_ticket(self, *, timeout: Optional[float] = None) -> Any:
        """Get a single-use ticket for the log tail -- [POST /api/logs/ticket].

        For WebSocket clients that cannot send the session cookie. Returns a ticket for `/api/logs/tail?ticket=`, usable once within 60 seconds. Refused from origins other than cloudcdn.pro. At most 10 tickets a minute per user.


        Returns: Parsed JSON or raw ``requests.Response`` for non-JSON.

        Raises:
            CloudCDNError: For any non-2xx response.
        """
        return self._request('POST', f'/api/logs/ticket', scheme='SessionCookie', timeout=timeout)

    def get_logs(self, *, query: Optional[dict] = None, timeout: Optional[float] = None) -> Any:
        """Stream or fetch operational logs -- [GET /api/logs].

        Deprecated since v0.0.32 and removed after 2027-03-08 (Sunset header): nothing writes these KV log entries, so results are always empty. Use `/api/logs/tail`, which reads Workers Logs. Returns log entries buffered in KV: a JSON snapshot of the last `days` days, newest first, or with `?tail=true` a Server-Sent Events stream of new entries for up to 5 minutes.

        Args:
            query: Query parameters.
            timeout: Per-call timeout in seconds (overrides the client default).

        Returns: Parsed JSON or raw ``requests.Response`` for non-JSON.

        Raises:
            CloudCDNError: For any non-2xx response.
        """
        return self._request('GET', f'/api/logs', scheme='AccountKey', params=query, timeout=timeout)

    def report_csp_violation(self, *, body: Optional[dict] = None, timeout: Optional[float] = None) -> Any:
        """Receive Content-Security-Policy violation reports -- [POST /api/csp-report].

        Where browsers send CSP violation reports (`Reporting-Endpoints: csp-endpoint="/api/csp-report"`). Accepts the Reporting API batch (`application/reports+json`) or the legacy `application/csp-report` body, up to 16 KiB and 20 reports. Each violation is counted in Analytics Engine by directive and blocked origin only: no page URL, path, query or address is kept. Public, 60 requests a minute per address.

        Args:
            body: Request body (JSON-serialised).
            timeout: Per-call timeout in seconds (overrides the client default).

        Returns: Parsed JSON or raw ``requests.Response`` for non-JSON.

        Raises:
            CloudCDNError: For any non-2xx response.
        """
        return self._request('POST', f'/api/csp-report', json_body=body, timeout=timeout)

    def tail_logs(self, *, query: Optional[dict] = None, timeout: Optional[float] = None) -> Any:
        """Tail your account's events over a WebSocket -- [GET /api/logs/tail].

        Upgrades to a WebSocket and streams the account's audit events (default) or, with `source=workers` when the Workers Logs bridge is configured, Worker log lines tagged with the account's `accountId`. Authenticate with the session cookie (only from cloudcdn.pro: another `Origin` gets 403) or with `?ticket=` from `POST /api/logs/ticket`. `?session=` is refused. Idle tails close after 10 minutes.

        Args:
            query: Query parameters.
            timeout: Per-call timeout in seconds (overrides the client default).

        Returns: Parsed JSON or raw ``requests.Response`` for non-JSON.

        Raises:
            CloudCDNError: For any non-2xx response.
        """
        return self._request('GET', f'/api/logs/tail', scheme='SessionCookie', params=query, timeout=timeout)

    def storage_batch_upload(self, *, body: Optional[dict] = None, timeout: Optional[float] = None) -> Any:
        """Batch upload files -- [POST /api/storage/batch].

        Uploads multiple files in a single Git commit using the GitHub Git Database API (Trees + Commits). Avoids 409 conflicts from concurrent Contents API calls. Max 50 files per batch, 25 MB per file.

        Args:
            body: Request body (JSON-serialised).
            timeout: Per-call timeout in seconds (overrides the client default).

        Returns: Parsed JSON or raw ``requests.Response`` for non-JSON.

        Raises:
            CloudCDNError: For any non-2xx response.
        """
        return self._request('POST', f'/api/storage/batch', scheme='AccessKey', json_body=body, timeout=timeout)

    def storage_delete(self, path: str, *, timeout: Optional[float] = None) -> Any:
        """Delete file -- [DELETE /api/storage/{path}].

        Deletes a file from storage via GitHub API commit. Triggers async cache purge.

        Args:
            path: File path to delete
            timeout: Per-call timeout in seconds (overrides the client default).

        Returns: Parsed JSON or raw ``requests.Response`` for non-JSON.

        Raises:
            CloudCDNError: For any non-2xx response.
        """
        return self._request('DELETE', f'/api/storage/{path}', scheme='AccessKey', timeout=timeout)

    def storage_get_or_list(self, path: str, *, timeout: Optional[float] = None) -> Any:
        """List directory or download file -- [GET /api/storage/{path}].

        If the path ends with `/` or has no file extension, lists directory contents in Bunny.net-compatible JSON. Otherwise, downloads the file. Auth: AccessKey header or dashboard session cookie.

        Args:
            path: Storage path. Trailing slash = directory listing. File extension = download.
            timeout: Per-call timeout in seconds (overrides the client default).

        Returns: Parsed JSON or raw ``requests.Response`` for non-JSON.

        Raises:
            CloudCDNError: For any non-2xx response.
        """
        return self._request('GET', f'/api/storage/{path}', scheme='AccessKey', timeout=timeout)

    def storage_head(self, path: str, *, timeout: Optional[float] = None) -> requests.Response:
        """File metadata (HEAD) -- [HEAD /api/storage/{path}].

        Returns Content-Length and Content-Type headers for a file without downloading the body.

        Args:
            path: File path
            timeout: Per-call timeout in seconds (overrides the client default).

        Returns: Raw ``requests.Response``.

        Raises:
            CloudCDNError: For any non-2xx response.
        """
        return self._request('HEAD', f'/api/storage/{path}', scheme='AccessKey', raw=True, timeout=timeout)

    def storage_upload(self, path: str, *, data: Optional[Union[bytes, bytearray]] = None, timeout: Optional[float] = None) -> Any:
        """Upload file -- [PUT /api/storage/{path}].

        Uploads a file to storage via GitHub API commit. Max file size: 25 MB. Supports optional SHA-256 checksum verification via the Checksum header. Triggers async cache purge on overwrites. Rate limit: none (auth-gated).

        Args:
            path: Destination file path
            data: Raw request body bytes.
            timeout: Per-call timeout in seconds (overrides the client default).

        Returns: Parsed JSON or raw ``requests.Response`` for non-JSON.

        Raises:
            CloudCDNError: For any non-2xx response.
        """
        return self._request('PUT', f'/api/storage/{path}', scheme='AccessKey', data=data, timeout=timeout)

    def delete_webhook(self, *, query: Optional[dict] = None, timeout: Optional[float] = None) -> Any:
        """Delete a webhook -- [DELETE /api/webhooks].

        Permanently removes a webhook by ID. Future deliveries for the subscribed events stop immediately.

        Args:
            query: Query parameters.
            timeout: Per-call timeout in seconds (overrides the client default).

        Returns: Parsed JSON or raw ``requests.Response`` for non-JSON.

        Raises:
            CloudCDNError: For any non-2xx response.
        """
        return self._request('DELETE', f'/api/webhooks', scheme='AccountKey', params=query, timeout=timeout)

    def list_webhooks(self, *, timeout: Optional[float] = None) -> Any:
        """List registered webhooks -- [GET /api/webhooks].

        Returns metadata for every webhook registered against the account: id, target URL, subscribed events, creation timestamp, and active flag.


        Returns: Parsed JSON or raw ``requests.Response`` for non-JSON.

        Raises:
            CloudCDNError: For any non-2xx response.
        """
        return self._request('GET', f'/api/webhooks', scheme='AccountKey', timeout=timeout)

    def register_webhook(self, *, body: Optional[dict] = None, timeout: Optional[float] = None) -> Any:
        """Register a webhook -- [POST /api/webhooks].

        Subscribes the given URL to one or more event types. Each delivery is a POST with `X-CloudCDN-Delivery-Id`, `X-CloudCDN-Timestamp` and `X-CloudCDN-Signature: t=<unix>,v1=<hex>`, where v1 is HMAC-SHA256 of `<unix>.<body>` with the webhook secret; verify it in constant time and refuse stale timestamps. The body-only `X-Webhook-Signature: sha256=<hex>` is deprecated and sent until 2027-03-08. Redirects are not followed. Delivery is one background attempt with a 5 s timeout; retries with backoff apply only when the optional webhook queue is bound.

        Args:
            body: Request body (JSON-serialised).
            timeout: Per-call timeout in seconds (overrides the client default).

        Returns: Parsed JSON or raw ``requests.Response`` for non-JSON.

        Raises:
            CloudCDNError: For any non-2xx response.
        """
        return self._request('POST', f'/api/webhooks', scheme='AccountKey', json_body=body, timeout=timeout)
