import { describe, expect, it } from 'vitest';
import { ndjsonGzip, partiyaArxivla, type ArxivDeps, type Qator } from './arxiv';
import { arxivOqi, arxivReja } from './arxiv-reja';
import { siyosatOl } from './arxiv-siyosat';
import { sha256Hex } from './r2-saqlash';

const S = siyosatOl('t2_signal')!;
const eski = '2026-09-01T10:00:00.000Z';

/** Xotiradagi soxta DB + R2 (faqat sintetik qatorlar). `qulash` - berilgan chaqiruvdan KEYIN jarayon "qulaydi" (istisno). */
function soxta(n: number, opt: { qulash?: 'put' | 'head' | 'get' | 'yoz' | 'ochir'; buzilgan?: boolean } = {}) {
  let db: Qator[] = Array.from({ length: n }, (_, i) => ({ k: String(i + 1), t: eski, r: { id: i + 1, state: 'resolved', title: 's' + i } }));
  const r2 = new Map<string, Uint8Array>();
  const manifest = new Map<string, { soni: number; sha: string; id: number; ochirildi: boolean }>();
  const log: string[] = [];
  let qulagan = false;
  const qul = (qadam: string) => { if (opt.qulash === qadam && !qulagan) { qulagan = true; throw new Error('QULADI_' + qadam); } };
  const d: ArxivDeps = {
    async rpc(nom, a) {
      log.push(nom);
      if (nom === 't2_arxiv_batch_v1') return db.filter((q) => a.p_after == null || Number(q.k) > Number(a.p_after)).slice(0, Number(a.p_limit));
      if (nom === 't2_arxiv_yoz_v1') {
        const key = String(a.p_r2_key); const m = manifest.get(key);
        if (m && (m.sha !== a.p_sha256 || m.soni !== a.p_soni)) return { ok: false, code: 'MANIFEST_ZIDDIYAT' };
        if (!m) manifest.set(key, { soni: Number(a.p_soni), sha: String(a.p_sha256), id: manifest.size + 1, ochirildi: false });
        qul('yoz');
        return { ok: true, takror: !!m };
      }
      if (nom === 't2_arxiv_ochir_v1') {
        const m = manifest.get(String(a.p_r2_key));
        if (!m || m.soni !== (a.p_idlar as string[]).length) return { ok: false, code: 'SON_MOS_EMAS' };
        const idlar = new Set(a.p_idlar as string[]); const oldin = db.length; db = db.filter((q) => !idlar.has(q.k)); m.ochirildi = true;
        qul('ochir');
        return { ok: true, ochirildi: oldin - db.length };
      }
      if (nom === 't2_arxiv_manifest_v1') {
        const hammasi = [...manifest.entries()].map(([r2_key, m]) => ({ id: m.id, r2_key, sha256: m.sha, qator_soni: m.soni, kalit_oraligi: '', ochirildi: m.ochirildi ? 'x' : null, tiklandi: null })).sort((x, y) => y.id - x.id);
        return hammasi.filter((x) => a.p_before == null || x.id < Number(a.p_before)).slice(0, Number(a.p_limit));
      }
      throw new Error("noma'lum rpc " + nom);
    },
    r2: {
      async put(k, b) { log.push('r2.put'); r2.set(k, opt.buzilgan ? b.map((x, i) => (i === 20 ? x ^ 1 : x)) : b); qul('put'); },
      async get(k) { log.push('r2.get'); qul('get'); return r2.get(k) ?? null; },
      async boshHajm(k) { log.push('r2.head'); qul('head'); return r2.get(k)?.length ?? null; },
    },
    async kut() { /* pauza yo'q */ },
  };
  return { d, get db() { return db; }, r2, manifest, log };
}

describe('arxiv: yuklash-tekshir-keyin-o\'chir tartibi (t2_signal siyosati)', () => {
  it('chaqiruv tartibi: batch -> put -> head -> get -> yoz(manifest) -> ochir; o\'chirishdan oldin hammasi tekshirilgan', async () => {
    const s = soxta(3);
    const r = await partiyaArxivla(s.d, S, { limit: 100 });
    expect(r.holat).toBe('arxivlandi');
    expect(s.log).toEqual(['t2_arxiv_batch_v1', 'r2.put', 'r2.head', 'r2.get', 't2_arxiv_yoz_v1', 't2_arxiv_ochir_v1']);
    expect(s.db).toHaveLength(0);
  });

  it('checksum mos kelmasa: manifest ham, o\'chirish ham CHAQIRILMAYDI, baza butun', async () => {
    const s = soxta(4, { buzilgan: true });
    const r = await partiyaArxivla(s.d, S);
    expect(r).toMatchObject({ holat: 'xato', xato: 'R2_SHA256_MOS_EMAS' });
    expect(s.log).not.toContain('t2_arxiv_yoz_v1');
    expect(s.log).not.toContain('t2_arxiv_ochir_v1');
    expect(s.db).toHaveLength(4);
  });

  for (const qadam of ['put', 'head', 'get', 'yoz', 'ochir'] as const) {
    it(`"${qadam}" dan keyin jarayon qulasa: baza o'chirilmagan yoki to'liq tekshirilgan; qayta yurish bir xil kalit bilan tugatadi`, async () => {
      const s = soxta(5, { qulash: qadam });
      const birinchi = await partiyaArxivla(s.d, S, { limit: 100 });
      expect(birinchi.holat).toBe('xato');
      // qulash o'chirishdan OLDIN bo'lsa qatorlar to'liq joyida; 'ochir' da o'chirish allaqachon bajarilgan bo'lishi mumkin - lekin manifest/R2 bor edi
      if (qadam !== 'ochir') expect(s.db).toHaveLength(5);
      expect(s.log.indexOf('t2_arxiv_ochir_v1') === -1 || s.manifest.size === 1).toBe(true);
      const ikkinchi = await partiyaArxivla(s.d, S, { limit: 100 });
      if (qadam === 'ochir') { expect(ikkinchi.holat).toBe('bosh'); } else { expect(ikkinchi.holat).toBe('arxivlandi'); }
      expect(s.db).toHaveLength(0);
      expect(s.r2.size).toBe(1); // dublikat obyekt yo'q: kalit mazmun xeshiga bog'liq
      expect(s.manifest.size).toBe(1);
    });
  }
});

describe('arxivReja (dry-run)', () => {
  it('faqat o\'qish RPClari chaqiriladi; MB va qator yig\'indisi; snapshot ixtiyoriy', async () => {
    const chaqiruv: string[] = [];
    const d: ArxivDeps = {
      async rpc(nom) {
        chaqiruv.push(nom);
        if (nom === 't2_arxiv_reja_v1') return [{ jadval: 't2_signal', saqlash_kun: 30, qator: 1000, json_bayt: 5 * 1048576 }, { jadval: 't2_ozgarish', saqlash_kun: 30, qator: 20, json_bayt: 1048576 }];
        if (nom === 't2_arxiv_snap_nomzod_v2') return [{ xesh: 'a', bayt: 3 * 1048576 }, { xesh: 'b', bayt: 1048576 }];
        throw new Error('YOZUVCHI RPC chaqirildi: ' + nom);
      },
      r2: { put: async () => { throw new Error('R2.put chaqirildi'); }, get: async () => { throw new Error('R2.get chaqirildi'); }, boshHajm: async () => { throw new Error('R2.head chaqirildi'); } },
      async kut() { /* yo'q */ },
    };
    const r = await arxivReja(d, { snapshot: { kun: 14, songgiN: 3 } });
    expect(r).toMatchObject({ yozildi: false, jami_qator: 1020, jami_json_mb: 6, jami_snapshot_mb: 4 });
    expect(r.snapshot).toEqual({ blok: 2, bayt: 4 * 1048576, songgi_n: 3, kun: 14 });
    expect(chaqiruv).toEqual(['t2_arxiv_reja_v1', 't2_arxiv_snap_nomzod_v2']);
  });
});

describe('arxivOqi (tiklash o\'quvchisi, bazaga yozmaydi)', () => {
  it('manifest bo\'yicha partiyalarni o\'qiydi, sha256 tekshiradi va filtrlaydi', async () => {
    const s = soxta(6);
    await partiyaArxivla(s.d, S, { limit: 3 });
    await partiyaArxivla(s.d, S, { limit: 3 });
    expect(s.manifest.size).toBe(2);
    s.log.length = 0;
    const o = await arxivOqi(s.d, 't2_signal', { filtr: (r) => r.id === 5 || r.id === 2 });
    expect(o.tugadi).toBe(true); expect(o.partiya).toBe(2); expect(o.korildi).toBe(6);
    expect(o.qatorlar.map((q) => q.r.id).sort()).toEqual([2, 5]);
    expect(s.log.filter((x) => x.startsWith('t2_arxiv_') && x !== 't2_arxiv_manifest_v1')).toEqual([]);
  });

  it('buzilgan partiyada xato tashlaydi (jimgina o\'tkazib yubormaydi)', async () => {
    const s = soxta(2);
    await partiyaArxivla(s.d, S);
    const [kalit, bayt] = [...s.r2.entries()][0];
    s.r2.set(kalit, ndjsonGzip([{ k: '1', t: eski, r: { id: 1 } }, { k: '2', t: eski, r: { id: 99 } }]));
    expect(bayt.length).toBeGreaterThan(0);
    await expect(arxivOqi(s.d, 't2_signal')).rejects.toThrow(/R2_SHA256_MOS_EMAS/);
  });

  it('R2 obyekti yo\'q bo\'lsa xato; qator soni manifestga mos kelmasa xato', async () => {
    const s = soxta(2);
    await partiyaArxivla(s.d, S);
    const kalit = [...s.r2.keys()][0];
    const gz = ndjsonGzip([{ k: '1', t: eski, r: { id: 1 } }]);
    s.r2.set(kalit, gz); s.manifest.get(kalit)!.sha = await sha256Hex(gz);
    await expect(arxivOqi(s.d, 't2_signal')).rejects.toThrow(/R2_QATOR_SONI_MOS_EMAS/);
    s.r2.delete(kalit);
    await expect(arxivOqi(s.d, 't2_signal')).rejects.toThrow(/R2_OBYEKT_YOQ/);
  });
});
