// The hosted agent link: an MCP endpoint for Claude Code, Codex or the Claude app, relayed to the merchant's open tab.
//
// POST /api/mcp/<link>             MCP over Streamable HTTP (JSON responses, no streaming)
// GET  /api/agent/<link>/socket    the Plinth tab's WebSocket
//
// Each link is a random secret made in the browser. A Durable Object per link holds the tab's socket and forwards
// tool calls to it; the tab runs the audit and sends back the answer. Nothing is stored: no costs, no answers.
import { AGENT_INSTRUCTIONS, AGENT_TOOLS } from '../../../packages/core/src/agent-tools.ts';
import { PRODUCT_NAME } from '../../../packages/core/src/product.ts';

interface Socket {
  send(data: string): void;
  close(code?: number, reason?: string): void;
}
export interface RelayState {
  acceptWebSocket(ws: Socket): void;
  getWebSockets(): Socket[];
}
export interface RelayNamespace {
  idFromName(name: string): unknown;
  get(id: unknown): { fetch(input: string, init?: RequestInit): Promise<Response> };
}
declare const WebSocketPair: { new (): { 0: Socket; 1: Socket } };

export const LINK = /^[A-Za-z0-9_-]{32,64}$/;
const PROTOCOLS = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];
const TIMEOUT = 25_000;
const HEADERS = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' };

const OFFLINE =
  'Plinth isn’t open. Ask the merchant to open Plinth in their browser, go to Connect an AI agent and turn on the agent link, '
  + 'then keep that tab open and ask again.';

type Rpc = { jsonrpc?: string; id?: string | number | null; method?: string; params?: Record<string, unknown> };

const reply = (id: Rpc['id'], result: unknown) => ({ jsonrpc: '2.0', id: id ?? null, result });
const fail = (id: Rpc['id'], code: number, message: string) => ({ jsonrpc: '2.0', id: id ?? null, error: { code, message } });

async function answer(message: Rpc, relay: () => ReturnType<RelayNamespace['get']>): Promise<object | null> {
  if (message?.jsonrpc !== '2.0' || typeof message.method !== 'string') return fail(message?.id, -32600, 'Invalid request');
  // Notifications have no id and get no answer.
  if (message.id === undefined) return null;
  switch (message.method) {
    case 'initialize': {
      const asked = String(message.params?.protocolVersion ?? '');
      return reply(message.id, {
        protocolVersion: PROTOCOLS.includes(asked) ? asked : PROTOCOLS[1],
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: 'plinth', title: PRODUCT_NAME, version: '0.2.0' },
        instructions: AGENT_INSTRUCTIONS,
      });
    }
    case 'ping':
      return reply(message.id, {});
    case 'tools/list':
      return reply(message.id, { tools: AGENT_TOOLS });
    case 'tools/call': {
      const name = message.params?.name;
      if (typeof name !== 'string' || !AGENT_TOOLS.some((t) => t.name === name)) return fail(message.id, -32602, 'Unknown tool');
      const res = await relay().fetch('https://relay/call', { method: 'POST', body: JSON.stringify({ tool: name, args: message.params?.arguments ?? {} }) });
      const out = (await res.json()) as { offline?: boolean; timeout?: boolean; result?: { text: string; isError: boolean } };
      const text = out.offline ? OFFLINE : out.timeout ? 'The Plinth tab didn’t answer in time. Ask the merchant to check the tab is open, then try again.' : out.result?.text ?? OFFLINE;
      return reply(message.id, { content: [{ type: 'text', text }], isError: !out.result || out.result.isError });
    }
    default:
      return fail(message.id, -32601, `Method not found: ${message.method}`);
  }
}

/** Requests under /api/mcp/ and /api/agent/. */
export async function agent(request: Request, url: URL, relays: RelayNamespace | undefined): Promise<Response> {
  const [, , kind, link, rest] = url.pathname.split('/');
  if (!relays || !LINK.test(link ?? '')) return new Response('Not found', { status: 404, headers: HEADERS });
  const relay = () => relays.get(relays.idFromName(link));

  if (kind === 'agent' && rest === 'socket') {
    // Only a Plinth page on this site may become the tab behind a link.
    if (request.headers.get('Origin') !== url.origin) return new Response('Forbidden', { status: 403, headers: HEADERS });
    return relay().fetch('https://relay/socket', { headers: request.headers });
  }
  if (kind === 'agent' && rest === 'status') return relay().fetch('https://relay/status');
  if (kind !== 'mcp' || rest !== undefined) return new Response('Not found', { status: 404, headers: HEADERS });

  if (request.method === 'DELETE') return new Response(null, { status: 204, headers: HEADERS });
  if (request.method !== 'POST') {
    return new Response('This is an MCP endpoint. Add it to Claude Code or Codex; see Connect an AI agent in Plinth.', { status: 405, headers: { ...HEADERS, Allow: 'POST' } });
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json(fail(null, -32700, 'Parse error'), { status: 400, headers: HEADERS });
  }
  const messages = Array.isArray(body) ? body : [body];
  const answers = (await Promise.all(messages.map((m) => answer(m as Rpc, relay)))).filter((a) => a !== null);
  if (!answers.length) return new Response(null, { status: 202, headers: HEADERS });
  return Response.json(Array.isArray(body) ? answers : answers[0], { headers: HEADERS });
}

/** One per link: holds the Plinth tab's socket. Hibernates while idle, so an open tab costs nothing between questions. */
export class AgentRelay {
  private pending = new Map<string, (value: unknown) => void>();
  private state: RelayState;

  constructor(state: RelayState) {
    this.state = state;
  }

  async fetch(request: Request): Promise<Response> {
    const path = new URL(request.url).pathname;
    if (path === '/socket') {
      if (request.headers.get('Upgrade') !== 'websocket') return new Response('Expected a WebSocket', { status: 426 });
      // One tab per link: a newer tab takes over.
      for (const old of this.state.getWebSockets()) old.close(4000, 'Another Plinth tab took over this link');
      const pair = new WebSocketPair();
      this.state.acceptWebSocket(pair[1]);
      return new Response(null, { status: 101, webSocket: pair[0] } as ResponseInit);
    }
    const sockets = this.state.getWebSockets();
    if (path === '/status') return Response.json({ online: sockets.length > 0 });
    const socket = sockets[sockets.length - 1];
    if (!socket) return Response.json({ offline: true });
    const call = (await request.json()) as { tool: string; args: unknown };
    const id = crypto.randomUUID();
    const result = await new Promise((resolve) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        resolve({ timeout: true });
      }, TIMEOUT);
      this.pending.set(id, (value) => {
        clearTimeout(timer);
        resolve(value);
      });
      try {
        socket.send(JSON.stringify({ id, tool: call.tool, args: call.args }));
      } catch {
        this.pending.delete(id);
        clearTimeout(timer);
        resolve({ offline: true });
      }
    });
    return Response.json(result);
  }

  webSocketMessage(ws: Socket, message: string | ArrayBuffer): void {
    if (message === 'ping') return ws.send('pong');
    try {
      const data = JSON.parse(String(message)) as { id?: string; result?: unknown };
      if (!data.id) return;
      this.pending.get(data.id)?.({ result: data.result });
      this.pending.delete(data.id);
    } catch {
      // Not ours; ignore.
    }
  }

  webSocketClose(ws: Socket, code: number, reason: string): void {
    try {
      ws.close(code, reason);
    } catch {
      // Already closed.
    }
  }
}
