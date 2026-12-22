/** v0.7.0: masofaviy server lokal bilan BIR XIL yozish siyosati, javob hajmi konverti, versiya. Ma'lumotlar SUN'IY. */
import { readFileSync } from 'node:fs';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { VERSIYA as LOKAL_VERSIYA, TOOLLAR } from '../../smeta-mcp/src/server';
import type { ToolTarif } from '../../smeta-mcp/src/tool';
import { yozishSiyosati } from '../../smeta-mcp/src/xavfsiz';
import { mockMuhit } from '../../smeta-mcp/test/mock';
import { masofaviyServer, VERSIYA } from '../src/mcp';
import { MASOFAVIY_TOOLLAR, masofaviyChaqir, yozishArgs } from '../src/siyosat';
import type { Vakolat } from '../src/vakolat';

const V: Vakolat = { foydalanuvchiId: 7, superadmin: false, kompaniyalar: [{ kompaniya_id: 17, rol: 'pto' }], sess: { rol: 'pto', exp: Date.now() + 1e6, jti: 'x', foydalanuvchi_id: 7, kompaniyalar: [{ kompaniya_id: 17, rol: 'pto' }] } };
const jim = () => undefined;

describe('versiya va server nomi', () => {
  it('lokal va masofaviy versiya bir xil, package.json bilan mos', () => {
    expect(VERSIYA).toBe('0.7.0');
    expect(LOKAL_VERSIYA).toBe(VERSIYA);
    const pk = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as { version: string };
    expect(pk.version).toBe(VERSIYA);
  });
  it('ko\'rsatmalarda server nomi aytiladi (smeta-remote)', async () => {
    const { mu } = mockMuhit(() => undefined);
    const server = masofaviyServer(mu, V);
    const [a, b] = InMemoryTransport.createLinkedPair();
    await server.connect(a);
    const c = new Client({ name: 't', version: '1' });
    await c.connect(b);
    expect(c.getInstructions()).toContain('smeta-remote');
    await c.close();
  });
});

describe('siyosat ikkala serverda bir xil', () => {
  it('har yozuvchi tool uchun masofaviy yozishArgs == umumiy yozishSiyosati', () => {
    for (const t of MASOFAVIY_TOOLLAR.filter((x) => x.yozadi)) {
      for (const a of [{}, { dry_run: false }, { tasdiq: true }, { dry_run: false, tasdiq: true }]) {
        expect(yozishArgs(t, a)).toEqual(yozishSiyosati(t, a));
      }
    }
  });
  it('lokal yozuvchi toollar sukut preview (dry_run:false + tasdiq:true siz haqiqiy yozish yo\'q)', () => {
    for (const t of TOOLLAR.filter((x) => x.yozadi)) {
      const r = yozishSiyosati(t, {});
      if ('args' in r) expect(r.haqiqiy).toBe(false); else expect(r.kod).toBe('TASDIQ_KERAK');
      expect('xato' in yozishSiyosati(t, { dry_run: false })).toBe(true);
    }
  });
});

describe('javob hajmi: jim qirqish yo\'q', () => {
  const katta: ToolTarif = { nom: 'katta_oqish', tavsif: 't', kirish: { obyekt_id: z.number().int().positive() }, yozadi: false, bajar: async () => ({ x: 'y'.repeat(300_000) }) };
  it('chegaradan oshsa toliq_emas:true konvert', async () => {
    const spy = vi.fn();
    const { mu } = mockMuhit((sql, params) => (sql.includes('from public.t2_obyekt o where o.id = any') ? (params[0] as number[]).map((id) => ({ id, kompaniya_id: 17 })) : undefined));
    const j = await masofaviyChaqir({ ...katta, bajar: async (...a) => { spy(); return katta.bajar(...a); } }, mu, V, { obyekt_id: 153 }, jim);
    expect(spy).toHaveBeenCalled();
    const k = JSON.parse(j.content[0].text);
    expect(k).toMatchObject({ toliq_emas: true, javob_belgi: expect.any(Number) });
    expect(k.maslahat).toContain('JAVOB_KATTA');
  });
});
