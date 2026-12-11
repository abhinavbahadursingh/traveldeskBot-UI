import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { DEFAULT_FX_API_BASE, fxApiBase, parseEnv, readBotEnv } from '../botEnv';

const dirs: string[] = [];
function botDir(envText: string) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'botenv-'));
  dirs.push(d);
  fs.writeFileSync(path.join(d, '.env'), envText);
  return d;
}
afterEach(() => { while (dirs.length) fs.rmSync(dirs.pop()!, { recursive: true, force: true }); });

describe('parseEnv', () => {
  it('reads KEY=value lines and skips the rest', () => {
    expect(parseEnv('# c\n\nA=1\nexport B = "two words"\nC=x # note\nD=\'q#\'\nnot a line\n')).toEqual({
      A: '1', B: 'two words', C: 'x', D: 'q#',
    });
  });
});

describe('fxApiBase', () => {
  it('uses FX_API_BASE from traveldesk-bot’s .env, next to its database', () => {
    const d = botDir('SLACK_BOT_TOKEN=xoxb\nFX_API_BASE=https://rates.example/v9\n');
    expect(fxApiBase(readBotEnv(path.join(d, 'traveldesk.db'), {}), {})).toBe('https://rates.example/v9/');
  });
  it('finds the .env through TRAVELDESK_HOME', () => {
    const d = botDir('FX_API_BASE=https://home.example/v1/');
    expect(fxApiBase(readBotEnv('/elsewhere/x.db', { TRAVELDESK_HOME: d }), {})).toBe('https://home.example/v1/');
  });
  it('lets this process override it, FX_API_BASE before the older FX_URL', () => {
    const bot = { FX_API_BASE: 'https://bot.example' };
    expect(fxApiBase(bot, { FX_URL: 'https://old.example/' })).toBe('https://old.example/');
    expect(fxApiBase(bot, { FX_API_BASE: 'https://new.example', FX_URL: 'https://old.example' })).toBe('https://new.example/');
  });
  it('falls back to Frankfurter’s current address', () => {
    expect(fxApiBase(readBotEnv('/no/such/dir/x.db', {}), {})).toBe(DEFAULT_FX_API_BASE + '/');
  });
});
