# OpenHiggsfield MCP server

This directory contains a Cloudflare Worker implementing MCP Streamable HTTP for the OpenHiggsfield generation API. It is separate from the Next.js studio runtime and does not read or expose the studio's browser cookie.

## Tools

- `list_models`: list image and video model IDs from the studio catalog.
- `generate_image`: submit an image request.
- `generate_video`: submit a video request.
- `check_generation_status`: poll a request ID.

Generation requests may incur upstream provider charges. The Worker can run on Cloudflare Workers Free, but upstream inference is not guaranteed to be free. Only invoke generation tools when the user explicitly asks for generation and has approved any applicable upstream cost.

## Required Worker configuration

Set these values in Cloudflare **Workers & Pages → openhiggsfield-mcp → Settings → Variables and Secrets**:

- Secret `MCP_ACCESS_TOKEN`: a long, random bearer token used by the MCP client.
- Secret `HF_API_KEY`: the provider platform key in `id:secret` format.
- Variable or secret `HF_API_BASE_URL`: the provider's documented API origin. The original app deliberately leaves `HF_API_BASE_URL` blank, so do not guess this value; confirm it from the platform API documentation/account first.
- Optional variable `ALLOW_GENERATION`: leave unset or set to `false` to block all image/video submissions. Set to `true` only after confirming that the selected provider models are covered by free quota and will not incur charges.

Never commit any of these values. Do not paste the provider key into source control or client-side code.

## Deploy (Cloudflare Workers Free)

After the Cloudflare connection has Workers Scripts Write/Editor permission, deploy from this folder:

```sh
npx wrangler deploy
```

The Worker endpoint is `https://openhiggsfield-mcp.<your-workers.dev-subdomain>.workers.dev`. The endpoint requires `Authorization: Bearer <MCP_ACCESS_TOKEN>`.

Connect the endpoint to a ChatGPT remote MCP connector where custom remote MCP connections are supported. Configure the bearer token as the connector's authentication credential.

## Request shape

Generation tools pass `prompt` and `settings` through to the platform API. Supply the platform API field names accepted by the selected model (for example `aspect_ratio`, `resolution`, or media URL fields). Status requests use the platform's `/requests/{id}/status` endpoint.

## Security and cost

- Provider and MCP credentials are Cloudflare Worker secrets, not browser values or repository files.
- No generation is triggered during deployment or health checks.
- The endpoint rejects requests without bearer authentication.
- The MCP Worker itself does not add a paid service. Upstream model inference may still be chargeable; verify free quota before generating.
- Review CORS/origin restrictions before exposing this endpoint to other clients.
