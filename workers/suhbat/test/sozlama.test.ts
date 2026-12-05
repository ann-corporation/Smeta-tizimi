/**
 * Xavfsizlik qo'riqchisi: Worker aktorni BFF sarlavhasidan oladi, shuning uchun unga ochiq yo'l bo'lmasligi SHART
 * (faqat service binding). wrangler.toml shu qoidani buzsa — test qizil. Shuningdek Free plan: faqat SQLite DO.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const toml = readFileSync(new URL('../wrangler.toml', import.meta.url), 'utf8')
  .split('\n').filter(l => !l.trim().startsWith('#')).join('\n');

describe('wrangler.toml', () => {
  it('ochiq marshrut yo\'q', () => {
    expect(toml).toMatch(/^workers_dev\s*=\s*false\s*$/m);
    expect(toml).toMatch(/^preview_urls\s*=\s*false\s*$/m);
    expect(toml).not.toMatch(/^\s*routes?\s*=|\[\[routes\]\]|^\s*route\s*=/m);
  });
  it('DO faqat SQLite backend bilan (Free plan)', () => {
    expect(toml).toMatch(/new_sqlite_classes\s*=\s*\["SuhbatChat",\s*"SuhbatUser"\]/);
    expect(toml).not.toMatch(/^\s*new_classes\s*=/m);
  });
  it('sir yoki kalit repoda yo\'q', () => {
    expect(toml).not.toMatch(/(KALIT|TOKEN|SECRET|PASSWORD|KEY)\s*=\s*"/i);
  });
});
