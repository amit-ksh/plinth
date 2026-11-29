// Connects Plinth to Claude Code or Codex in one command, so nobody has to look up MCP settings.
//   npm run agent -- claude            uses the newest plinth-audit*.json in Downloads
//   npm run agent -- codex <file>      uses that audit file, such as the desktop app's agent file
//   npm run agent -- refresh           copies a newer download over the agent's copy
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const server = join(root, 'apps/mcp/server.ts');
const kept = join(root, 'data', 'plinth-audit.json');
const [agent = '', given] = process.argv.slice(2);

const fail = (message: string): never => {
  console.error(`\n${message}\n`);
  process.exit(1);
};

const [major, minor] = process.versions.node.split('.').map(Number);
if (major < 22 || (major === 22 && minor < 16)) fail(`Plinth needs Node.js 22.16 or newer. This is ${process.version}. Get it from https://nodejs.org`);
if (!['claude', 'codex', 'refresh'].includes(agent)) fail('Say which agent: npm run agent -- claude, or npm run agent -- codex');

/** The newest audit the browser downloaded. Browsers add (1), (2) to repeat downloads, so any plinth-audit*.json counts. */
function newestDownload(): string | null {
  const folder = join(homedir(), 'Downloads');
  if (!existsSync(folder)) return null;
  const found = readdirSync(folder)
    .filter((name) => /^plinth-audit.*\.json$/i.test(name))
    .map((name) => join(folder, name))
    .sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs);
  return found[0] ?? null;
}

function useDownload(): string {
  const download = newestDownload() ?? fail('No plinth-audit.json in your Downloads folder. In Plinth, open Connect an AI agent and choose Download audit, then run this again.');
  mkdirSync(join(root, 'data'), { recursive: true });
  copyFileSync(download, kept);
  console.log(`Using ${download}`);
  return kept;
}

if (agent === 'refresh') {
  useDownload();
  console.log('Your agent now reads the latest audit. No restart needed.');
  process.exit(0);
}

// A path from the desktop app is used where it is, because the app keeps it up to date.
const audit = given ? resolve(given) : useDownload();
if (!existsSync(audit)) fail(`There is no file at ${audit}`);
try {
  JSON.parse(readFileSync(audit, 'utf8'));
} catch {
  fail(`${audit} isn’t an audit file. Download it again from Plinth.`);
}

const command = process.execPath;
const args = ['--experimental-strip-types', '--no-warnings', server, audit];
const run = (bin: string, argv: string[]) => spawnSync(bin, argv, { stdio: 'inherit', shell: process.platform === 'win32' });

if (agent === 'claude') {
  // Registered for the user, so it works from any folder. An older registration is replaced.
  spawnSync('claude', ['mcp', 'remove', 'plinth', '--scope', 'user'], { stdio: 'ignore', shell: process.platform === 'win32' });
  const done = run('claude', ['mcp', 'add', '--scope', 'user', 'plinth', '--', command, ...args.map((a) => (a.includes(' ') ? `"${a}"` : a))]);
  if (done.error || done.status !== 0) {
    fail(`Couldn’t run the claude command. Install Claude Code (https://claude.com/claude-code), then run this again. Or add it yourself:\n\nclaude mcp add --scope user plinth -- "${command}" ${args.map((a) => `"${a}"`).join(' ')}`);
  }
} else {
  // Codex reads ~/.codex/config.toml; the plinth block is written there, replacing an older one.
  const folder = join(process.env.CODEX_HOME ?? join(homedir(), '.codex'));
  const config = join(folder, 'config.toml');
  mkdirSync(folder, { recursive: true });
  const toml = (s: string) => JSON.stringify(s);
  const block = `[mcp_servers.plinth]\ncommand = ${toml(command)}\nargs = [${args.map(toml).join(', ')}]\n`;
  const before = existsSync(config) ? readFileSync(config, 'utf8') : '';
  const without = before.replace(/\[mcp_servers\.plinth\][\s\S]*?(?=\n\[|$)/, '').replace(/\n{3,}/g, '\n\n').trimEnd();
  writeFileSync(config, `${without ? `${without}\n\n` : ''}${block}`);
  console.log(`Added Plinth to ${config}`);
}

const name = agent === 'claude' ? 'Claude Code' : 'Codex';
console.log(`
Plinth is connected to ${name}. Start ${agent === 'claude' ? 'claude' : 'codex'} in any folder and ask:

  What sells below cost, and what should I fix first?
  Check "30% off outerwear" before I launch it.
  Fix the biggest leak.  (${name} shows the change and asks before applying it)

After big changes in Plinth, download the audit again and run: npm run agent -- refresh
`);
