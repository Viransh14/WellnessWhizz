# Secure local chatbot setup

This is an educational prototype, not a verified clinical or emergency service.
The original browser UI calls a same-origin Node.js backend. No Gemini credential
is embedded or requested in the browser. No npm dependencies are needed.

1. Install Node.js 22 or newer.
2. Run npm test (offline, with a mocked provider).
3. Copy .env.example to .env (ignored by Git).
4. Only after Google authorizes access and revokes the leaked credential, configure
   an approved restricted GEMINI_API_KEY, a currently supported GEMINI_MODEL,
   and a unique random CHAT_PASSWORD of at least 24 characters. Never reuse the
   leaked key or use a replacement project to circumvent a suspension.
5. Run npm start. Open http://127.0.0.1:3000 and authenticate as chat using the
   configured password. Without a key the interface is available but AI chat
   reports that it is not configured.

Do not enter personal identifying or sensitive health information. Chat text is
sent to Google when enabled; the local server does not store or log chat text.

## Deployment and limitations

The service binds to loopback only. For remote use, put it behind an HTTPS
reverse proxy with additional authentication/access controls, preserve Host,
set PUBLIC_ORIGIN to its exact HTTPS origin, disable proxy logging of sensitive
headers/bodies, and enforce provider quotas and billing limits. Do not expose
an unauthenticated public proxy. The built-in shared password is for a private
demo, not multi-user production. In-memory global quotas (10 requests/minute,
100/day, 2 concurrent) reset on restart and are not distributed; use durable
rate limiting and a proper identity provider for production. Static GitHub Pages
cannot run the backend; chat is intentionally unavailable on static-only hosting.
The external Tailwind script and remote font links were removed; local utility
styles approximate the original layout. Doctor lookup is general guidance, not a
live directory. AI responses are not independently clinically validated.

## Incident remediation

Remove the credential from current source, disable existing insecure deployments,
request Google revoke it if access is blocked, and check authorized usage and
billing. Old commits and clones still contain the exposed key; this change does
not revoke it, rewrite history, or resolve the provider/secret scanning alert.
Keep the alert open until revocation is verified. Enable GitHub secret scanning
and push protection where available. CI checks tracked text for recognizable
Google keys, private-key markers and common secret files; it does not replace
provider scanning, binary inspection or a full history audit.
