// Settings shared with traveldesk-bot, read from its .env so each is defined in one place.
import fs from 'node:fs';
import path from 'node:path';

export const DEFAULT_FX_API_BASE = 'https://api.frankfurter.dev/v1';

/** KEY=value lines of a .env file. Comments, blank lines and malformed lines are skipped. */
export function parseEnv(text: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const raw of text.split(/\r?\n/)) {
    const m = raw.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (!m) continue;
    let v = m[2];
    const q = v.match(/^(['"])(.*)\1$/);
    if (q) v = q[2];
    else v = v.replace(/\s+#.*$/, ''); // an unquoted value ends at a comment
    out[m[1]] = v;
  }
  return out;
}

/** traveldesk-bot's .env: next to its database, or in TRAVELDESK_HOME. {} if it can't be read. */
export function readBotEnv(dbPath: string, env: NodeJS.ProcessEnv = process.env): Record<string, string> {
  const dir = env.TRAVELDESK_HOME ? path.resolve(env.TRAVELDESK_HOME) : path.dirname(dbPath);
  try {
    return parseEnv(fs.readFileSync(path.join(dir, '.env'), 'utf8'));
  } catch {
    return {};
  }
}

/** The exchange-rate API base, always ending in "/". This process's FX_API_BASE wins, then the
 *  older FX_URL, then FX_API_BASE in traveldesk-bot's .env (the shared setting), then the default. */
export function fxApiBase(botEnv: Record<string, string>, env: NodeJS.ProcessEnv = process.env): string {
  const base = env.FX_API_BASE || env.FX_URL || botEnv.FX_API_BASE || DEFAULT_FX_API_BASE;
  return base.replace(/\/+$/, '') + '/';
}
