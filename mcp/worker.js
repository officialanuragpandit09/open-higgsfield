const MODELS = [
  ["soul-2","image"],["soul-cinema","image"],["seedance-2.5","video"],["seedance-2.5-edit","video"],["seedance-2.5-extend","video"],
  ["seedance-2","video"],["seedance-2-fast","video"],["seedance-2-mini","video"],["kling-3-turbo","video"],["kling-3-std","video"],
  ["kling-3-pro","video"],["kling-3-4k","video"],["kling-3-motion-std","video"],["kling-3-motion-pro","video"],["flux-2","image"],
  ["grok-imagine-2","image"],["ideogram-4","image"],["recraft-4.1","image"],["qwen-image-3","image"],["z-image-turbo","image"],
  ["wan-3","video"],["wan-3-prime","video"],["wan-2.7","video"],["wan-2.6","video"],["flux-3","image"],
  ["minimax-h3","video"],["minimax-hailuo-2.3","video"],["happy-horse-1","video"],["happy-horse-1.1","video"],["kling-2.6","video"],
  ["kling-2.5","video"],["kling-o3","video"],["kling-o1","video"],["ltx-2.5-fast","video"],["ltx-2.5-pro","video"],
  ["grok-imagine-video-1.5","video"],["pixverse-6","video"],["dop","video"]
].map(([id, type]) => ({ id, type }));

const json = (data, status = 200, headers = {}) => new Response(JSON.stringify(data), {
  status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers }
});
const rpcError = (id, code, message) => json({ jsonrpc: "2.0", id, error: { code, message } });
const textResult = (value) => ({ content: [{ type: "text", text: JSON.stringify(value) }], structuredContent: value });

export default {
  async fetch(request, env) {
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders() });
    if (request.method !== "POST") return json({ error: "Use MCP Streamable HTTP POST." }, 405, corsHeaders());
    if (!env.MCP_ACCESS_TOKEN || !env.HF_API_KEY || !env.HF_API_BASE_URL) {
      return json({ error: "MCP server is not configured. Set MCP_ACCESS_TOKEN, HF_API_KEY and HF_API_BASE_URL as Worker secrets/vars." }, 503, corsHeaders());
    }
    const auth = request.headers.get("authorization") || "";
    if (auth !== `Bearer ${env.MCP_ACCESS_TOKEN}`) return json({ error: "Unauthorized" }, 401, corsHeaders());
    let message;
    try { message = await request.json(); } catch { return rpcError(null, -32700, "Parse error"); }
    if (!message || message.jsonrpc !== "2.0" || !("id" in message) && message.method !== "notifications/initialized") {
      return rpcError(message?.id ?? null, -32600, "Invalid Request");
    }
    if (message.method === "notifications/initialized") return new Response(null, { status: 202, headers: corsHeaders() });
    if (message.method === "initialize") {
      return json({ jsonrpc: "2.0", id: message.id, result: {
        protocolVersion: "2025-03-26",
        capabilities: { tools: {} },
        serverInfo: { name: "openhiggsfield-mcp", version: "1.0.0" }
      } }, 200, corsHeaders());
    }
    if (message.method === "ping") return json({ jsonrpc: "2.0", id: message.id, result: {} }, 200, corsHeaders());
    if (message.method === "tools/list") {
      return json({ jsonrpc: "2.0", id: message.id, result: { tools: [
        { name: "list_models", description: "List image and video models exposed by the OpenHiggsfield studio catalog.", inputSchema: { type: "object", properties: { type: { type: "string", enum: ["image", "video", "all"], default: "all" } } } },
        { name: "generate_image", description: "Submit an image generation request. Supply the model id, prompt and optional platform API input fields in settings. Generation may incur charges on the upstream provider; only call when the user explicitly requests generation.", inputSchema: { type: "object", properties: { model: { type: "string" }, prompt: { type: "string", minLength: 1 }, settings: { type: "object", additionalProperties: true } }, required: ["model", "prompt"] } },
        { name: "generate_video", description: "Submit a video generation request. Supply the model id, prompt and optional platform API input fields in settings. Generation may incur charges on the upstream provider; only call when the user explicitly requests generation.", inputSchema: { type: "object", properties: { model: { type: "string" }, prompt: { type: "string", minLength: 1 }, settings: { type: "object", additionalProperties: true } }, required: ["model", "prompt"] } },
        { name: "check_generation_status", description: "Check the status of a previously submitted OpenHiggsfield generation request.", inputSchema: { type: "object", properties: { request_id: { type: "string", minLength: 1 } }, required: ["request_id"] } }
      ] } }, 200, corsHeaders());
    }
    if (message.method !== "tools/call") return rpcError(message.id, -32601, "Method not found");
    const name = message.params?.name;
    const args = message.params?.arguments || {};
    try {
      let result;
      if (name === "list_models") {
        const type = args.type || "all";
        result = textResult(MODELS.filter((m) => type === "all" || m.type === type));
      } else if (name === "generate_image" || name === "generate_video") {
        const expected = name === "generate_image" ? "image" : "video";
        const model = MODELS.find((m) => m.id === args.model && m.type === expected);
        if (!model) throw new Error(`Unknown ${expected} model. Call list_models first.`);
        if (typeof args.prompt !== "string" || !args.prompt.trim()) throw new Error("prompt is required");
        if (env.ALLOW_GENERATION !== "true") throw new Error("Generation is disabled to prevent upstream charges. Enable only after confirming the selected provider model is covered by free quota.");
        const settings = args.settings && typeof args.settings === "object" && !Array.isArray(args.settings) ? args.settings : {};
        const response = await fetch(`${env.HF_API_BASE_URL.replace(/\\/$/, "")}/${model.id}`, {
          method: "POST",
          headers: { authorization: `Key ${env.HF_API_KEY}`, "content-type": "application/json" },
          body: JSON.stringify({ prompt: args.prompt, ...settings })
        });
        const payload = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(`Generation API returned HTTP ${response.status}: ${safeMessage(payload)}`);
        result = textResult(payload);
      } else if (name === "check_generation_status") {
        if (typeof args.request_id !== "string" || !args.request_id.trim()) throw new Error("request_id is required");
        const response = await fetch(`${env.HF_API_BASE_URL.replace(/\\/$/, "")}/requests/${encodeURIComponent(args.request_id)}/status`, {
          headers: { authorization: `Key ${env.HF_API_KEY}` }
        });
        const payload = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(`Generation API returned HTTP ${response.status}: ${safeMessage(payload)}`);
        result = textResult(payload);
      } else {
        return rpcError(message.id, -32602, "Unknown tool");
      }
      return json({ jsonrpc: "2.0", id: message.id, result }, 200, corsHeaders());
    } catch (error) {
      return json({ jsonrpc: "2.0", id: message.id, result: { isError: true, content: [{ type: "text", text: error instanceof Error ? error.message : "Tool failed" }] } }, 200, corsHeaders());
    }
  }
};

function safeMessage(payload) {
  if (payload && typeof payload.detail === "string") return payload.detail.slice(0, 300);
  return "upstream request failed";
}
function corsHeaders() {
  return { "access-control-allow-origin": "*", "access-control-allow-methods": "POST, OPTIONS", "access-control-allow-headers": "content-type, authorization, mcp-protocol-version, accept" };
}
