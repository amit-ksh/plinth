// The hosted agent link, browser side: this tab answers the AI agent's MCP tool calls from the local audit.
// The Worker only relays; the audit and costs stay here. The link and whether it's on are remembered in this
// browser only, so a reload reconnects with the same command still working.
import { useEffect, useState } from 'react';
import { call } from './engine.ts';
import { SHOPIFY_CONNECT } from './shopify.ts';

/** The relay runs on the hosted site only; local and desktop builds use the local MCP server instead. */
export const AGENT_LINK = SHOPIFY_CONNECT;

const LINK_KEY = 'plinth.agent.link';
const ON_KEY = 'plinth.agent.on';

export type LinkState = 'off' | 'connecting' | 'online' | 'offline' | 'taken';
export interface LinkStatus {
  state: LinkState;
  link: string | null;
  /** The last few questions, newest first, so the merchant can see what the agent asked. */
  recent: { tool: string; at: number; ok: boolean }[];
}

const read = (key: string) => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};
const write = (key: string, value: string | null) => {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // Not remembered: the link works until this tab closes.
  }
};

const newLink = () => {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

let status: LinkStatus = { state: 'off', link: read(LINK_KEY), recent: [] };
const listeners = new Set<(s: LinkStatus) => void>();
const changeListeners = new Set<(tool: string) => void>();
const set = (next: Partial<LinkStatus>) => {
  status = { ...status, ...next };
  for (const l of listeners) l(status);
};

let socket: WebSocket | null = null;
let retry = 0;
let timer: ReturnType<typeof setTimeout> | undefined;
let heartbeat: ReturnType<typeof setInterval> | undefined;

function open() {
  if (!AGENT_LINK || !status.link) return;
  clearTimeout(timer);
  set({ state: 'connecting' });
  const ws = new WebSocket(`${location.origin.replace(/^http/, 'ws')}/api/agent/${status.link}/socket`);
  socket = ws;
  ws.onopen = () => {
    retry = 0;
    set({ state: 'online' });
    clearInterval(heartbeat);
    heartbeat = setInterval(() => ws.readyState === WebSocket.OPEN && ws.send('ping'), 30_000);
  };
  ws.onmessage = async (event) => {
    if (event.data === 'pong') return;
    let message: { id: string; tool: string; args: unknown };
    try {
      message = JSON.parse(event.data);
    } catch {
      return;
    }
    let result: { text: string; isError: boolean; changed: boolean };
    try {
      result = await call('agentTool', message.tool, message.args);
    } catch {
      result = { text: 'Plinth couldn’t answer that. Try again.', isError: true, changed: false };
    }
    if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ id: message.id, result: { text: result.text, isError: result.isError } }));
    set({ recent: [{ tool: message.tool, at: Date.now(), ok: !result.isError }, ...status.recent].slice(0, 5) });
    if (result.changed) for (const l of changeListeners) l(message.tool);
  };
  ws.onclose = (event) => {
    clearInterval(heartbeat);
    if (socket !== ws) return;
    socket = null;
    if (event.code === 4000) return set({ state: 'taken' });
    if (read(ON_KEY) !== '1') return set({ state: 'off' });
    set({ state: 'offline' });
    timer = setTimeout(open, Math.min(30_000, 1000 * 2 ** retry++));
  };
}

export const agentLink = {
  start() {
    if (!status.link) {
      const link = newLink();
      write(LINK_KEY, link);
      set({ link });
    }
    write(ON_KEY, '1');
    open();
  },
  stop() {
    write(ON_KEY, null);
    clearTimeout(timer);
    set({ state: 'off' });
    const ws = socket;
    socket = null;
    ws?.close(1000, 'Turned off');
  },
  /** A new secret: commands with the old link stop working. */
  renew() {
    const link = newLink();
    write(LINK_KEY, link);
    set({ link });
    socket?.close(1000, 'New link');
    socket = null;
    open();
  },
  url: (link: string) => `${location.origin}/api/mcp/${link}`,
  onChange(listener: (tool: string) => void) {
    changeListeners.add(listener);
    return () => void changeListeners.delete(listener);
  },
};

// A tab that had the link on picks it up again after a reload.
if (AGENT_LINK && read(ON_KEY) === '1' && status.link) open();

export function useAgentLink(): LinkStatus {
  const [value, setValue] = useState(status);
  useEffect(() => {
    listeners.add(setValue);
    setValue(status);
    return () => void listeners.delete(setValue);
  }, []);
  return value;
}
