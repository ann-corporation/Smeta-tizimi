/**
 * Kontrakt testi: Worker chiqishi JSON sxemaga (kontrakt/v1/suhbat.schema.json — Android/Windows manbasi) mos;
 * TS konstantalari sxema bilan bir xil. Sxema o'zgarsa — bu test kontrakt.ts bilan birga yangilanadi.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import Ajv2020 from 'ajv/dist/2020.js';
import { dmId, GURUH_AZO_MAX, MATN_MAX, XATO_KODLARI, wsKlientOqi, type WsServer } from '../src/kontrakt';
import { Tarmoq, uuid } from './yordam';

const sxema = JSON.parse(readFileSync(new URL('../kontrakt/v1/suhbat.schema.json', import.meta.url), 'utf8'));
const ajv = new Ajv2020({ strict: false, allErrors: true });
ajv.addSchema(sxema);
const tekshir = (def: string, v: unknown) => {
  const f = ajv.getSchema(`${sxema.$id}#/$defs/${def}`)!;
  const ok = f(v);
  if (!ok) throw new Error(def + ': ' + JSON.stringify(f.errors));
  return ok;
};

describe('kontrakt v1', () => {
  it('konstantalar sxema bilan bir xil', () => {
    expect(sxema.$defs.xatoKod.enum).toEqual([...XATO_KODLARI]);
    expect(sxema.$defs.xabar.properties.matn.maxLength).toBe(MATN_MAX);
    expect(sxema.$defs.suhbatInfo.properties.azolar.maxItems).toBe(GURUH_AZO_MAX);
  });

  it('server chiqishlari sxemaga mos (xabar, ro\'yxat, info, WS freymlari)', async () => {
    const t = new Tarmoq();
    const id = dmId(1, 2);
    const y = await t.chat(id).yarat({ id, turi: 'dm', nom: null, kompaniya_id: null, yaratuvchi: 1, azolar: [2] });
    const ws = t.ulan(2, [10]);
    const wsA = t.ulan(1, [10]);
    await t.user(1).freym(wsA.ulanish, JSON.stringify({ t: 'yubor', suhbat: id, klient_id: uuid(), matn: 'Ўзбекча матн 🧱' }));
    await t.user(1).freym(wsA.ulanish, '{}');
    await t.user(2).freym(ws.ulanish, JSON.stringify({ t: 'oqildi', suhbat: id, seq: 1 }));
    expect(y.ok && tekshir('suhbatInfo', y.info)).toBe(true);
    const info = t.chat(id).info({ u: 1, kompaniyalar: [] });
    expect(info.ok && tekshir('suhbatInfo', info.info)).toBe(true);
    const tx = t.chat(id).tarix({ u: 2, kompaniyalar: [] }, {});
    expect(tx.ok && tx.xabarlar.every(x => tekshir('xabar', x))).toBe(true);
    const r = t.user(2).royxat({ u: 2, kompaniyalar: [] });
    expect(r.ok && r.royxat.every(e => tekshir('royxatElement', e))).toBe(true);
    const freymlar: WsServer[] = [...ws.kelgan, ...wsA.kelgan, { t: 'salom', v: 1, u: 2 }, { t: 'salom', v: 1, u: 2, oq: { [id]: 3 } }, { t: 'signal', k: 'bildirish' }, { t: 'signal', k: 'versiya', v: 'abc' }, { t: 'signal', k: 'balans', kompaniya_id: 7 }];
    expect(new Set(freymlar.map(f => f.t))).toEqual(new Set(['xabar', 'royxat', 'ack', 'xato', 'salom', 'signal']));
    for (const f of freymlar) expect(tekshir('wsServer', f)).toBe(true);
  });

  it('sxemaga mos klient freymini server qabul qiladi, mos kelmaganini rad etadi', () => {
    const yaxshi = [
      { t: 'yubor', suhbat: 'dm-1-2', klient_id: uuid(), matn: 'x' },
      { t: 'yubor', suhbat: 'g-' + uuid(), klient_id: uuid(), matn: 'x', javob_seq: 3 },
      { t: 'oqildi', suhbat: 'dm-1-2', seq: 5 },
    ];
    for (const f of yaxshi) { expect(tekshir('wsKlient', f)).toBe(true); expect(() => wsKlientOqi(JSON.stringify(f))).not.toThrow(); }
    const yomon = [
      { t: 'yubor', suhbat: 'dm-1-2', klient_id: 'x', matn: 'x' },
      { t: 'yubor', suhbat: 'dm-01-2', klient_id: uuid(), matn: 'x' },
      { t: 'oqildi', suhbat: 'dm-1-2', seq: 0 },
      { t: 'boshqa', suhbat: 'dm-1-2' },
    ];
    for (const f of yomon) expect(() => wsKlientOqi(JSON.stringify(f))).toThrow();
  });
});

describe('media va disk kvotasi (PR4 kontrakti, egasi 05.12)', () => {
  const hisob = { turi: 'foydalanuvchi', id: 2 };
  it('media xabari va kvota holati sxemaga mos', () => {
    const media = { kalit: 'suhbat/dm-1-2/' + 'a'.repeat(64), sha256: 'a'.repeat(64), bayt: 153600, mime: 'image/jpeg', nom: 'beton.jpg', eskiz: null, davomiylik_ms: null, hisob };
    expect(tekshir('mediaMeta', media)).toBe(true);
    expect(tekshir('xabar', { suhbat: 'dm-1-2', seq: 3, klient_id: uuid(), muallif: 2, vaqt: 5, turi: 'media', matn: null, javob_seq: null, tahrirlandi: null, ochirildi: false, media })).toBe(true);
    const kvota = { hisob: { turi: 'kompaniya', id: 10 }, ishlatilgan: 314572800, limit: 314572800, chegara: 314572800, ortiqcha_bayt: 153600, narx_token: 0.4, tasdiq_kerak: true };
    expect(tekshir('kvotaHolat', kvota)).toBe(true);
    expect(() => tekshir('kvotaHolat', { ...kvota, tasdiq_kerak: undefined })).toThrow();
    expect(() => tekshir('mediaMeta', { ...media, hisob: { turi: 'suhbat', id: 1 } })).toThrow();
  });
  it('KVOTA_TUGADI — xato kodi kontraktda', () => {
    expect(XATO_KODLARI).toContain('KVOTA_TUGADI');
  });
});
