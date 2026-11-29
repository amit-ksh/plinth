import assert from 'node:assert/strict';
import { test } from 'node:test';
import { agent, type RelayNamespace } from './agent.ts';

const LINK = 'a'.repeat(32);
const base = 'https://plinth.example';

/** A relay with no tab open, or one that answers every call. */
function relays(answer?: (call: { tool: string; args: unknown }) => unknown): RelayNamespace {
  return {
    idFromName: (name) => name,
    get: () => ({
      fetch: async (_input, init) => {
        if (!answer) return Response.json({ offline: true });
        return Response.json({ result: answer(JSON.parse(String(init!.body))) });
      },
    }),
  };
}

const rpc = (body: unknown, ns = relays()) =>
  agent(new Request(`${base}/api/mcp/${LINK}`, { method: 'POST', body: JSON.stringify(body) }), new URL(`${base}/api/mcp/${LINK}`), ns);

test('the MCP endpoint initializes, lists tools and relays calls to the tab', async () => {
  const init = await (await rpc({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18' } })).json();
  assert.equal(init.result.protocolVersion, '2025-06-18');
  assert.equal(init.result.serverInfo.name, 'plinth');
  assert.equal((await rpc({ jsonrpc: '2.0', method: 'notifications/initialized' })).status, 202);
  const list = await (await rpc({ jsonrpc: '2.0', id: 2, method: 'tools/list' })).json();
  assert.ok(list.result.tools.some((t: { name: string }) => t.name === 'apply_fix'));

  const answered = await (await rpc({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'audit_store', arguments: { limit: 2 } } },
    relays((c) => ({ text: `ran ${c.tool}`, isError: false })))).json();
  assert.deepEqual(answered.result, { content: [{ type: 'text', text: 'ran audit_store' }], isError: false });

  const offline = await (await rpc({ jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'audit_store' } })).json();
  assert.equal(offline.result.isError, true);
  assert.match(offline.result.content[0].text, /Plinth isn’t open/);
  assert.equal((await (await rpc({ jsonrpc: '2.0', id: 5, method: 'tools/call', params: { name: 'drop_tables' } })).json()).error.code, -32602);
});

test('bad links, other sites and plain GETs are refused', async () => {
  const ns = relays();
  assert.equal((await agent(new Request(`${base}/api/mcp/short`, { method: 'POST' }), new URL(`${base}/api/mcp/short`), ns)).status, 404);
  assert.equal((await agent(new Request(`${base}/api/mcp/${LINK}`), new URL(`${base}/api/mcp/${LINK}`), ns)).status, 405);
  const socket = `${base}/api/agent/${LINK}/socket`;
  const foreign = new Request(socket, { headers: { Origin: 'https://evil.example', Upgrade: 'websocket' } });
  assert.equal((await agent(foreign, new URL(socket), ns)).status, 403);
  assert.equal((await agent(new Request(`${base}/api/mcp/${LINK}`, { method: 'POST' }), new URL(`${base}/api/mcp/${LINK}`), undefined)).status, 404);
});
