# Cloudflare Workers deployment

OpenHiggsfield remains a Next.js App Router application. This branch adds the OpenNext Cloudflare adapter and replaces the Vercel Blob upload-token flow with a same-origin Cloudflare R2 upload route. The existing generation catalogue, provider mapping, HTTP-only platform-key cookie, polling lifecycle and IndexedDB gallery remain in place.

## Free-first infrastructure

- Cloudflare Workers Free serves the application within its published CPU, request and bundle limits.
- R2 has a free allowance, but usage above the allowance is billable. Configure account billing and usage alerts before accepting public traffic.
- No D1 database is required for this migration: history remains browser-local in IndexedDB.
- Image/video inference is not included in free hosting. The existing generation API still requires a compatible provider account/key.

## Install and preview

Use Node.js 20 or later and pnpm:

```bash
pnpm install --no-frozen-lockfile
pnpm cf:preview
```

The repository was edited through GitHub's repository connection; this environment could not run pnpm locally. Review and commit the refreshed lockfile after installing the new dependencies.

## Create the R2 bucket

```bash
pnpm wrangler r2 bucket create openhiggsfield-media
```

The binding name `MEDIA_BUCKET` and bucket name `openhiggsfield-media` are declared in `wrangler.jsonc`.

## Configure secrets

```bash
pnpm wrangler secret put HF_API_BASE_URL
```

Set the value to the origin of the generation API that implements the existing contract:
- `POST /{model}` with the mapped model payload
- `GET /requests/{request_id}/status`

The platform key remains user-supplied and stored in the existing HTTP-only cookie. Do not put user API keys in Wrangler vars or client-side code.

## Deploy

```bash
pnpm cf:deploy
```

Verify the Worker URL, upload an image and video, confirm the resulting `/api/media/...` URLs load, and complete a generation using a provider key.

## OmniRoute AI integration status

The private `officialanuragpandit09/OmniRoute-AI` repository was checked during this change and is currently empty (zero repository size). There is no existing OmniRoute API contract or deployed endpoint to integrate against safely. OpenHiggsfield already supports a configurable server-side `HF_API_BASE_URL`; it can point to OmniRoute once OmniRoute implements the two compatible routes above, or after a separately reviewed adapter maps OmniRoute's actual API contract. This branch does not invent that contract or claim inference is connected.

## Upload behaviour and limits

Uploads are posted to `/api/blob`, validated against the existing image/video/audio allow-list and capped at 100 MB. Files are stored under a random key inside the visitor's device prefix. Public media URLs are served by `/api/media/[...key]`, with byte-range support for video playback. The device cookie is an unguessable namespace, not user authentication; add account authentication and abuse controls before multi-tenant production use.

## Compatibility and verification

OpenNext for Cloudflare supports the Next.js App Router and Node.js runtime. Run the full production build and Worker preview after refreshing the dependency lockfile. Do not merge or deploy until both succeed and upload/generation smoke tests pass.
