/** Yuqori paneldagi HAMMA oynachalar (profil, «Yangi», qo'ng'iroq, qidiruv) sahifa tasmalari ustida tursin (jsdom joylashuvni hisoblamaydi - qatlam shartnomasi). */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const oqi = (p: string) => readFileSync(resolve(__dirname, '..', p), 'utf8');
const zSinflar = (s: string) => [...s.matchAll(/(?<![\w-])z-\[?(\d+)\]?/g)].map((x) => Number(x[1]));

describe('yuqori panel qatlami', () => {
  it('header qatlami sahifa tasmalaridan baland, modal qatlamidan (z-40) past', () => {
    const header = /<header className="([^"]+)"[^>]*data-testid="qobiq-ustbar"/.exec(oqi('qobiq/QobiqShell.tsx'))?.[1] ?? '';
    const [z] = zSinflar(header);
    expect(header).toContain('relative');
    expect(z).toBeGreaterThan(30);
    expect(z).toBeLessThan(40);
  });
  it('qizil predpisaniya tasmasi va «faqat ko‘rish» tasmasi o‘z qatlamini ochmaydi', () => {
    const tasma = oqi('admin/nazorat/PredpisaniyaOgohlantirish.tsx');
    expect(zSinflar(/className="(flex-shrink-0[^"]*bg-danger[^"]*)"/.exec(tasma)?.[1] ?? 'z-99')).toEqual([]);
    const eski = oqi('admin/AdminShell.tsx');
    expect(zSinflar(/className="(flex-shrink-0[^"]*bg-warn\/15[^"]*)"/.exec(eski)?.[1] ?? 'z-99')).toEqual([]);
    expect(eski).toContain('os-context-bar relative flex-shrink-0');
  });
});
