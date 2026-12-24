import test from "node:test";
import assert from "node:assert/strict";
import worker from "./worker.js";

const env = { MCP_ACCESS_TOKEN: "test-token", HF_API_KEY: "test-id:test-secret", HF_API_BASE_URL: "https://example.invalid" };
const rpc = (method, params = {}, id = 1) => new Request("https://mcp.test", {
  method: "POST", headers: { authorization: "Bearer test-token", "content-type": "application/json" },
  body: JSON.stringify({ jsonrpc: "2.0", id, method, params })
});

test("rejects requests without bearer authentication", async () => {
  const response = await worker.fetch(new Request("https://mcp.test", { method: "POST", body: "{}" }), env);
  assert.equal(response.status, 401);
});

test("initializes MCP protocol", async () => {
  const response = await worker.fetch(rpc("initialize"), env);
  const body = await response.json();
  assert.equal(body.result.serverInfo.name, "openhiggsfield-mcp");
});

test("lists model catalog", async () => {
  const response = await worker.fetch(rpc("tools/call", { name: "list_models", arguments: { type: "image" } }), env);
  const body = await response.json();
  assert.ok(body.result.structuredContent.every((model) => model.type === "image"));
  assert.ok(body.result.structuredContent.length > 0);
});

test("generation is disabled by default to prevent upstream charges", async () => {
  const response = await worker.fetch(rpc("tools/call", { name: "generate_image", arguments: { model: "flux-2", prompt: "test" } }), env);
  const body = await response.json();
  assert.equal(body.result.isError, true);
  assert.match(body.result.content[0].text, /disabled to prevent upstream charges/);
});

test("unknown methods return method-not-found", async () => {
  const response = await worker.fetch(rpc("unknown"), env);
  const body = await response.json();
  assert.equal(body.error.code, -32601);
});
