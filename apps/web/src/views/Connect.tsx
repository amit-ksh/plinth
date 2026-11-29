import CheckmarkCircle02Icon from '@hugeicons/core-free-icons/CheckmarkCircle02Icon';
import Copy01Icon from '@hugeicons/core-free-icons/Copy01Icon';
import { useRef, useState, type ReactNode } from 'react';
import { useApp } from '../context.ts';
import { call, explainError } from '../engine.ts';
import { agentFolder, IS_DESKTOP, useAgentStatus } from '../desktop.ts';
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

export function Connect() {
  if (IS_DESKTOP) return <DesktopAgent />;
  return <BrowserAgent />;
}
