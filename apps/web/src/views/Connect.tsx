import CheckmarkCircle02Icon from '@hugeicons/core-free-icons/CheckmarkCircle02Icon';
import Copy01Icon from '@hugeicons/core-free-icons/Copy01Icon';
import { useRef, useState, type ReactNode } from 'react';
import { useApp } from '../context.ts';
import { call, explainError } from '../engine.ts';
import { agentFolder, IS_DESKTOP, useAgentStatus } from '../desktop.ts';
import { AGENT_LINK, agentLink, useAgentLink, type LinkState } from '../agentLink.ts';
import { Disclosure, download, Filters, Icon, Page } from '../ui.tsx';

type Agent = 'claude' | 'codex';
type System = 'unix' | 'windows';

const REPO = 'https://github.com/amit-ksh/plinth.git';
const AGENTS: Record<Agent, { name: string; start: string; install: string }> = {
  claude: { name: 'Claude Code', start: 'claude', install: 'https://claude.com/claude-code' },
  codex: { name: 'Codex', start: 'codex', install: 'https://developers.openai.com/codex/cli' },
};
const PROMPTS = [
  'What sells below cost, and what should I fix first?',
  'Why does the Ski shell jacket lose money? Show me the arithmetic.',
  'Check “30% off outerwear, combines with free shipping” before I launch it.',
  'Fix the biggest leak.',
];

/** One line to paste, with a button that copies it. */
function Command({ text, label }: { text: string; label: string }) {
  const { notify } = useApp();
  const [copied, setCopied] = useState(false);
  return (
    <div className="command">
      <pre aria-label={label}>{text}</pre>
      <button
        className="btn with-icon"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(text);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
          } catch {
            notify('Couldn’t copy. Select the text and copy it instead');
          }
        }}
      >
        <Icon icon={copied ? CheckmarkCircle02Icon : Copy01Icon} />
        {copied ? 'Copied' : 'Copy'}
      </button>
    </div>
  );
}

/** The agent's changes come back as a file; loading it replaces this audit, and Undo takes it back. */
function LoadChanges() {
  const { change } = useApp();
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <input
        ref={input}
        type="file"
        accept=".json,application/json"
        hidden
        aria-label="Agent changes file"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (!file) return;
          const text = await file.text();
          await change(() => call('restore', text), 'Your agent’s changes are loaded. Check the Checklist and History');
        }}
      />
      <button className="btn" onClick={() => input.current?.click()}>Load agent changes</button>
    </>
  );
}

function Steps({ audit, desktopFile }: { audit: ReactNode; desktopFile: string | null }) {
  const [agent, setAgent] = useState<Agent>('claude');
  const [system, setSystem] = useState<System>(() => (/Windows/i.test(navigator.userAgent) ? 'windows' : 'unix'));
  const a = AGENTS[agent];
  const fileArg = desktopFile ? ` "${desktopFile}"` : '';
  const setup = system === 'windows'
    ? `git clone ${REPO} $HOME\\plinth; cd $HOME\\plinth; npm install; npm run agent -- ${agent}${fileArg}`
    : `git clone ${REPO} ~/plinth && cd ~/plinth && npm install && npm run agent -- ${agent}${fileArg}`;
  const again = system === 'windows' ? `cd $HOME\\plinth; git pull; npm run agent -- ${agent}${fileArg}` : `cd ~/plinth && git pull && npm run agent -- ${agent}${fileArg}`;

  return (
    <>
      <div className="connect-pick">
        <div className="connect-choice">
          <span className="caption muted">Your agent</span>
          <Filters
          label="Agent"
          value={agent}
          onChange={setAgent}
          options={[
            { key: 'claude', label: 'Claude Code' },
            { key: 'codex', label: 'Codex' },
          ]}
          />
        </div>
        <div className="connect-choice">
          <span className="caption muted">Your computer</span>
          <Filters
          label="Computer"
          value={system}
          onChange={setSystem}
          options={[
            { key: 'unix', label: 'Mac or Linux' },
            { key: 'windows', label: 'Windows' },
          ]}
          />
        </div>
      </div>

      <ol className="rows connect-steps">
        <li className="card">
          <h2>1. {desktopFile ? 'Your audit file' : 'Download your audit'}</h2>
          {audit}
        </li>
        <li className="card">
          <h2>2. Paste this in a terminal</h2>
          <p>
            {system === 'windows' ? 'Open PowerShell' : 'Open Terminal'}, paste, and press Enter. It downloads Plinth’s agent tools and adds them to {a.name}. You need{' '}
            <a href="https://nodejs.org">Node.js 22.16 or newer</a>, <a href="https://git-scm.com/downloads">Git</a> and <a href={a.install}>{a.name}</a>.
          </p>
          <Command text={setup} label={`Setup command for ${a.name}`} />
          <p className="caption muted">Done this before? Run <span className="code">{again}</span> instead.</p>
        </li>
        <li className="card">
          <h2>3. Ask {a.name}</h2>
          <p>Run <span className="code">{a.start}</span> in any folder and ask in your own words, for example:</p>
          <ul className="prompt-list">
            {PROMPTS.map((p) => <li key={p}><Command text={p} label="Example question" /></li>)}
          </ul>
          <p className="caption muted">Before it changes anything, {a.name} shows the fix and asks you. It never touches Shopify itself.</p>
        </li>
        <li className="card">
          <h2>4. Bring its changes back</h2>
          <p>
            When the agent applies a fix, it saves <span className="code">plinth-agent-changes.json</span> next to the audit file and tells you where. Load it here.
            For a store linked to Shopify, the fix lands on your Checklist, ready to apply.
          </p>
          <div className="actions"><LoadChanges /></div>
        </li>
      </ol>

      <Disclosure summary="What can the agent do?">
        <ul className="facts">
          <li>List the products that sell below cost, worst first.</li>
          <li>Explain a loss: the arithmetic and why the discounts combine.</li>
          <li>Suggest fixes and preview each one.</li>
          <li>Check a promotion before you create it.</li>
          <li>Apply a fix you agreed to, saved to a separate file you load here.</li>
        </ul>
      </Disclosure>
      <Disclosure summary="Set it up by hand">
        <p>From the plinth folder, with the full path to your audit file:</p>
        <pre>{agent === 'claude'
          ? 'claude mcp add --scope user plinth -- node --experimental-strip-types --no-warnings <plinth>/apps/mcp/server.ts <audit.json>'
          : '# ~/.codex/config.toml\n[mcp_servers.plinth]\ncommand = "node"\nargs = ["--experimental-strip-types", "--no-warnings", "<plinth>/apps/mcp/server.ts", "<audit.json>"]'}</pre>
      </Disclosure>
    </>
  );
}

/** On the desktop app: one folder the agent reads, kept up to date after every change. */
function DesktopAgent() {
  const { notify } = useApp();
  const agent = useAgentStatus();
  return (
    <Page title="Connect an AI agent" lead="Ask Claude Code or Codex about your margin leaks. Plinth keeps a file up to date for it after every change, and costs stay on this computer.">
      <Steps
        desktopFile={agent.file}
        audit={
          <>
            {agent.file ? (
              <>
                <p>Plinth keeps <span className="code">{agent.file}</span> up to date.</p>
                <p className="caption muted">
                  {agent.error ? agent.error : agent.writtenAt ? `Last updated at ${new Date(agent.writtenAt).toLocaleTimeString('en', { hour: 'numeric', minute: '2-digit' })}.` : 'Writing it now…'}
                </p>
              </>
            ) : (
              <p>Pick any folder, such as Documents. Plinth writes one file there, plinth-audit.json, and nothing else.</p>
            )}
            <div className="actions">
              <button
                className={agent.file ? 'btn' : 'btn primary'}
                onClick={async () => {
                  await agentFolder.choose();
                  notify('Agent folder saved. Plinth will keep it up to date');
                }}
              >
                {agent.file ? 'Choose another folder' : 'Choose a folder'}
              </button>
              {agent.file && (
                <button
                  className="btn"
                  onClick={async () => {
                    await agentFolder.stop();
                    notify('Plinth stopped updating the agent folder. The file is left as it was');
                  }}
                >
                  Stop updating
                </button>
              )}
            </div>
          </>
        }
      />
    </Page>
  );
}

function BrowserAgent() {
  const { notify } = useApp();
  const save = async () => {
    try {
      download('plinth-audit.json', await call('backup'), 'application/json');
      notify('Audit downloaded to your Downloads folder');
    } catch (error) {
      notify(explainError(error).join('. '));
    }
  };
  return (
    <Page title="Connect an AI agent" lead="Ask Claude Code or Codex about your margin leaks. Setup takes about two minutes, and your costs stay on your computer.">
      <Steps
        desktopFile={null}
        audit={
          <>
            <p>Saves <span className="code">plinth-audit.json</span> to Downloads. The setup finds it there.</p>
            <div className="actions"><button className="btn primary" onClick={save}>Download audit</button></div>
          </>
        }
      />
    </Page>
  );
}

type Client = 'claude' | 'codex' | 'app';

/** The hosted link: one command for the agent, nothing to install. This tab answers the questions. */
function HostedAgent() {
  const link = useAgentLink();
  const [client, setClient] = useState<Client>('claude');
  const on = link.state !== 'off';
  const url = link.link ? agentLink.url(link.link) : '';
  const STATUS: Record<LinkState, string> = {
    off: 'Off',
    connecting: 'Connecting…',
    online: 'On. Keep this tab open while you ask.',
    offline: 'Reconnecting…',
    taken: 'Another Plinth tab is answering this link.',
  };

  return (
    <Page
      title="Connect an AI agent"
      lead="Ask Claude Code, Codex or the Claude app about your margin leaks. Nothing to install: turn on the link, then paste one command."
    >
      <ol className="rows connect-steps">
        <li className="card">
          <div className="card-head">
            <h2>1. Turn on the agent link</h2>
            <span className={`link-state ${link.state}`}><span className="swatch" aria-hidden="true" />{STATUS[link.state]}</span>
          </div>
          <p>Your agent’s questions come to this tab, and Plinth answers them here, so your costs stay in this browser.</p>
          <div className="actions">
            {on ? (
              <button className="btn" onClick={() => agentLink.stop()}>Turn off</button>
            ) : (
              <button className="btn primary" onClick={() => agentLink.start()}>Turn on</button>
            )}
            {link.state === 'taken' && <button className="btn" onClick={() => agentLink.start()}>Use this tab</button>}
          </div>
        </li>

        <li className="card" aria-disabled={!url || undefined}>
          <h2>2. Add Plinth to your agent</h2>
          <Filters
            label="Agent"
            value={client}
            onChange={setClient}
            options={[
              { key: 'claude', label: 'Claude Code' },
              { key: 'codex', label: 'Codex' },
              { key: 'app', label: 'Claude app' },
            ]}
          />
          {!url ? (
            <p className="muted">Turn on the link first. Your command appears here.</p>
          ) : client === 'claude' ? (
            <>
              <p>Paste this in a terminal:</p>
              <Command text={`claude mcp add --transport http --scope user plinth ${url}`} label="Command for Claude Code" />
            </>
          ) : client === 'codex' ? (
            <>
              <p>Paste this in a terminal:</p>
              <Command text={`codex mcp add plinth --url ${url}`} label="Command for Codex" />
              <Disclosure summary="Or add it to the Codex config file">
                <pre>{`# ~/.codex/config.toml\n[mcp_servers.plinth]\nurl = "${url}"`}</pre>
              </Disclosure>
            </>
          ) : (
            <>
              <p>In the Claude app, open <strong>Settings → Connectors → Add custom connector</strong>. Name it Plinth and paste this URL:</p>
              <Command text={url} label="Connector URL" />
            </>
          )}
          {url && <p className="caption muted">This link is private to you: anyone with it can ask about your store while this tab is open. Answers pass through Plinth’s server and nothing is stored.</p>}
        </li>

        <li className="card">
          <h2>3. Ask</h2>
          <p>Start {client === 'codex' ? 'codex' : client === 'claude' ? 'claude' : 'a chat'} and ask in your own words, for example:</p>
          <ul className="prompt-list">
            {PROMPTS.map((p) => <li key={p}><Command text={p} label="Example question" /></li>)}
          </ul>
          <p className="caption muted">Before it changes anything, the agent shows you the fix and asks. For a store linked to Shopify, fixes land on your Checklist.</p>
          {link.recent.length > 0 && (
            <>
              <h3>Recent questions</h3>
              <ul className="facts">
                {link.recent.map((r) => (
                  <li key={r.at}>
                    <span className="code">{r.tool}</span>
                    <span className="caption muted">{new Date(r.at).toLocaleTimeString('en', { hour: 'numeric', minute: '2-digit', second: '2-digit' })}{r.ok ? '' : ', couldn’t answer'}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </li>
      </ol>

      <Disclosure summary="Get a new link">
        <p>Commands with the old link stop working. Add Plinth to your agent again with the new one.</p>
        <div className="actions"><button className="btn" onClick={() => agentLink.renew()}>Get a new link</button></div>
      </Disclosure>
      <Disclosure summary="What can the agent do?">
        <ul className="facts">
          <li>List the products that sell below cost, worst first.</li>
          <li>Explain a loss: the arithmetic and why the discounts combine.</li>
          <li>Suggest fixes and preview each one.</li>
          <li>Check a promotion before you create it.</li>
          <li>Apply a fix you agreed to. Undo it from History.</li>
        </ul>
      </Disclosure>
    </Page>
  );
}

export function Connect() {
  if (IS_DESKTOP) return <DesktopAgent />;
  if (AGENT_LINK) return <HostedAgent />;
  return <BrowserAgent />;
}
