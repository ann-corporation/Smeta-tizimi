// @vitest-environment node
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { OYNA_API, OYNA_KESH, OYNA_NAZORAT, OYNA_PULSIZ_JADVAL, OYNA_SORO, oynaQaror } from './oyna-narx-royxat';
import { KESH_RPC } from './kesh-rpc';
import { OQISH_SIYOSATI } from './tenant-oqish';

const API = join(process.cwd(), 'functions/api');
const fayllar = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? fayllar(join(d, e.name)) : [join(d, e.name)]));
const apilar = [...new Set(fayllar(API).filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts') && !f.endsWith('_middleware.ts')).map((f) => f.split('/').at(-1)!.slice(0, -3)))];
const sorolar = (() => { const s = readFileSync(join(API, 'sb.ts'), 'utf8'); return [...s.slice(s.indexOf('const OQISH_RPC'), s.indexOf('const tur = OQISH_RPC')).matchAll(/^\s+([a-z0-9_]+): '[a-z_]+'/gm)].map((m) => m[1]); })();
const q = (s = '') => new URLSearchParams(s);
const p = (tana: Record<string, unknown> = {}, method = 'POST', manzil = '', pulliRuxsat = false) => ({ method, tana, q: q(manzil), pulliRuxsat });

describe('subpudratchi prorabi: har yo\'l uchun qaror yozilgan (yozilmagani yopiq)', () => {
  it('har API fayli ro\'yxatda; ro\'yxatda yo\'q API yo\'q', () => {
    expect(apilar.length).toBeGreaterThan(100);
    expect(apilar.filter((a) => !Object.hasOwn(OYNA_API, a)), 'yangi API: oyna-narx-royxat.ts da qaror yozing').toEqual([]);
    expect(Object.keys(OYNA_API).filter((a) => !apilar.includes(a) && a !== 'telegram')).toEqual([]);
  });
  it('har `soro`, kesh RPC si va nazorat amali ro\'yxatda', () => {
    expect(sorolar.length).toBeGreaterThan(100);
    expect(sorolar.filter((s) => !Object.hasOwn(OYNA_SORO, s)), 'yangi soro: oyna-narx-royxat.ts da qaror yozing').toEqual([]);
    expect(Object.keys(OYNA_SORO).filter((s) => !sorolar.includes(s))).toEqual([]);
    expect([...KESH_RPC].sort()).toEqual(Object.keys(OYNA_KESH).sort());
    const s = readFileSync(join(API, 'hujjat-nazorat.ts'), 'utf8');
    const oqish = s.slice(s.indexOf('onRequestGet'), s.indexOf('onRequestPost'));
    const amallar = new Set([...oqish.matchAll(/amal === '([a-z0-9-]+)'/g), ...oqish.matchAll(/case '([a-z0-9-]+)':/g)].map((m) => m[1]));
    expect([...amallar].sort()).toEqual(Object.keys(OYNA_NAZORAT).sort());
    expect([...OYNA_PULSIZ_JADVAL].filter((j) => !Object.hasOwn(OQISH_SIYOSATI, j))).toEqual([]);
  });
  it('yozilmagan nom yopiq', () => {
    expect(oynaQaror('yangi-api', p()).tur).toBe('yopiq'); expect(oynaQaror('constructor', p()).tur).toBe('yopiq');
    expect(oynaQaror('sb', p({ soro: 'yangi_soro_v1' })).tur).toBe('yopiq'); expect(oynaQaror('sb', p({ soro: 'toString' })).tur).toBe('yopiq');
    expect(oynaQaror('kesh', p({ rpc: 'x' })).tur).toBe('yopiq'); expect(oynaQaror('hujjat-nazorat', p({}, 'GET', 'amal=x')).tur).toBe('yopiq');
    expect(oynaQaror('agent-ish', p({ amal: 'kasb_savol' })).tur).toBe('yopiq'); expect(oynaQaror('agent-ish', p({}, 'GET', 'bolim=jurnal')).tur).toBe('yopiq');
  });
});
