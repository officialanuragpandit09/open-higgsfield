# OpenHiggsfield MCP server

This directory contains a Cloudflare Worker implementing the MCP Streamable HTTP transport for the OpenHiggsfield generation API. It is separate from the Next.js studio runtime and does not expose the studio's browser cookie.

## Tools

- `list_models`: list the studio's model IDs by image/video type.
- `generate_image`: submit an image request.
- `generate_video`: submit a video request.
- `check_generation_status`: poll a request ID.

Generation requests can incur upstream provider charges. ChatGPT should only call generation tools when the user explicitly asks to generate media. The Worker itself is free-tier deployable; upstream inference is not guaranteed to be free.

## Deploy (Cloudflare Workers Free)

From this directory, using the free Wrangler CLI:

```sh
npx wrangler deploy
npx wrangler secret put MCP_ACCESS_TOKEN
npx wrangler secret put HF_API_KEY
```

Set `MCP_ACCESS_TOKEN` to a long random bearer token and `HF_API_KEY` to the platform key in `id:secret` form. Never commit either value. `HF_API_BASE_URL` is a non-secret Worker variable in `wrangler.toml`; verify it against the provider's current API base URL before the first request.

The deployed MCP endpoint is `https://openhiggsfield-mcp.<your-subdomain>.workers.dev`. Connect it to ChatGPT as a remote MCP server using that URL and the bearer token, where remote MCP connections are available.

## Request shape

The generation tools pass `prompt` and `settings` through to the platform API. Use the API fields expected by the selected model (for example `aspect_ratio`, `resolution`, or media URL fields). Status requests use the platform's `/requests/{id}/status` endpoint.

## Security and cost

- The provider key and MCP bearer token are Cloudflare Worker secrets, not browser values or repository files.
- Do not use the provider's paid API unless the account has free quota or the user separately approves paid usage.
- No generation is triggered during deployment or health checks.
- The endpoint rejects requests without bearer authentication.
- Review CORS/origin restrictions before exposing this endpoint to other clients.
