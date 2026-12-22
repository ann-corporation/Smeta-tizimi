/** N-08: raqamli shifrda bosh nollar farqsiz («3456» = «003456») — ish_top va normativ_qidir. Sintetik ma'lumot, baza yo'q. */
import { describe, expect, it } from 'vitest';
import { baholash, kodVariantlari, likeAndozalar, raqamKodKalit, sorovTayyorla } from '../src/qidiruv';
import { toolChaqir } from '../src/tool';
import { normativQidir } from '../src/tools/pto';
import { mockMuhit } from './mock';

describe('N-08: kod kaliti', () => {
  it('bosh nollar tushiriladi, raqamli bo\'lmagan kod o\'zgarmaydi', () => {
    expect(raqamKodKalit('003456')).toBe('3456');
    expect(raqamKodKalit('3456')).toBe('3456');
    expect(raqamKodKalit('000')).toBe('0');
    expect(raqamKodKalit('E3-1')).toBe('E3-1');
  });
  it('kodVariantlari: raqamli kodda ikki/uch ko\'rinish, boshqasida faqat o\'zi', () => {
    expect(kodVariantlari('3456')).toEqual(['3456', '003456']);
    expect(kodVariantlari('003456')).toEqual(['003456', '3456']);
    expect(kodVariantlari('beton')).toEqual(['beton']);
    expect(kodVariantlari('E3-1')).toEqual(['E3-1']);
  });
  it('ish_top qidiruvi: ikkala yozuv bir xil nomzodni va aniq moslikni beradi', () => {
    for (const so of ['3456', '003456']) {
      const q = sorovTayyorla(so);
      expect(likeAndozalar(q)).toContain('%3456%');
      for (const kod of ['3456', '003456']) {
        const m = baholash(q, kod, 'Test ish');
        expect(m?.kod_mos).toBe('aniq');
        expect(m!.ball).toBeGreaterThanOrEqual(96);
      }
    }
    expect(baholash(sorovTayyorla('3456'), '34567', 'Test ish')?.kod_mos ?? null).not.toBe('aniq');
  });
});

describe('N-08: normativ_qidir', () => {
  const javob = (sql: string, params: unknown[]) => {
    if (sql.includes('from public.t2_obyekt')) return [{ id: 900, nom: 'T', kompaniya_id: 1 }];
    if (sql.includes('t2_resurs_qidir_v1')) {
      const m = String(params[2]);
      return [{ r: m === '3456' ? [{ id: 1, kod: '3456' }, { id: 2, kod: 'x' }] : m === '003456' ? [{ id: 2, kod: 'x' }, { id: 3, kod: '003456' }] : [] }];
    }
    return [];
  };
  it('«3456» va «003456» bir xil natijalar to\'plamini beradi (takrorsiz)', async () => {
    const out: string[] = [];
    for (const matn of ['3456', '003456']) {
      const { mu, h } = mockMuhit(javob);
      const r = JSON.parse((await toolChaqir(normativQidir, mu, { matn, tur: 'resurs', obyekt_id: 900 })).content[0].text);
      const natija = (r.natija ?? r).natijalar as Array<{ id: number }>;
      out.push(natija.map((x) => x.id).sort().join(','));
      expect(h.sorovlar.filter((s) => s.sql.includes('t2_resurs_qidir_v1')).length).toBe(2);
    }
    expect(out[0]).toBe('1,2,3');
    expect(out[1]).toBe(out[0]);
  });
  it('raqamli bo\'lmagan matn avvalgidek bitta so\'rov', async () => {
    const { mu, h } = mockMuhit(javob);
    await toolChaqir(normativQidir, mu, { matn: 'beton', tur: 'resurs', obyekt_id: 900 });
    expect(h.sorovlar.filter((s) => s.sql.includes('t2_resurs_qidir_v1')).length).toBe(1);
  });
});
