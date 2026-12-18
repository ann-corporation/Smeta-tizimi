/* OBUNA-USD-YUK-20261218 — shartnoma: obuna narxi DOLLARDA, limit narxdan, kompaniya narxi = baza + yuk (egasi, 2026-12-18).
 * Egasi so'zi (18.12.2026): «dollarda hisoblanishi kerakda. 5$ oylik bo'lsin oddiyroq tarif 20$ kuchliroq 100$ to'liq tizimlashgan ekotizim.
 *   kompaniya uchun xuddi shu stil faqat boshqacha korporativ xizmat bilan. yani tizimga nagruzkasiga qarab hisoblab berishi kerakda.»
 * Qiymatlar SINTETIK (sinov); haqiqiy ichki iqtisod raqamlari bu faylda yo'q. */
import { readFileSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { obunaRejalarTozala, obunaYukTozala } from '../../../functions/_shared/tizim-maxfiy';

const FRONT = resolve(__dirname, '..', '..', '..');
const FN = join(FRONT, 'functions');
const MIGR = resolve(FRONT, '..', 'supabase', 'migrations');
const NEW = '20270212009600_t2_obuna_usd_yuk_v1';
const oqi = (p: string) => readFileSync(p, 'utf8');
const izohsiz = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

describe('obuna USD + yuk: migratsiya fayllari va shlyuz', () => {
  it('fayllar to‘liq: .sql + .rollback.sql + .acceptance.sql', () => {
    for (const x of ['.sql', '.rollback.sql', '.acceptance.sql']) expect(existsSync(join(MIGR, NEW + x)), NEW + x).toBe(true);
  });

  it('limit formulasi serverda (narxdan): USD x kurs / token_som / hafta_oy x k; mijozga faqat foiz', () => {
    const sql = oqi(join(MIGR, NEW + '.sql'));
    expect(sql).toMatch(/v_asos \* t\.usd_kurs \/ t\.token_som \/ s\.hafta_oy \* s\.k/);
    expect(sql).toMatch(/round\(v_h \/ 4, 2\)/);
    const holat = /function public\.t2_obuna_holat_v1[\s\S]*?end \$\$;/.exec(sql)?.[0] ?? '';
    expect(holat).not.toMatch(/'limit_5soat'|'limit_hafta'|'oyna5_sarf'|'hafta_sarf'/);
  });

  it('yuk o‘qish RPC si stable (GET) va yozmaydi; keshni alohida volatile funksiya yangilaydi', () => {
    const sql = oqi(join(MIGR, NEW + '.sql'));
    const hisob = /function public\.t2_obuna_yuk_hisob_v1[\s\S]*?end \$\$;/.exec(sql)?.[0] ?? '';
    expect(hisob).toMatch(/language plpgsql stable/);
    expect(hisob).not.toMatch(/\b(insert|update|delete)\b/i);
    const ol = /function public\._t2_obuna_yuk_ol_v1[\s\S]*?end \$\$;/.exec(sql)?.[0] ?? '';
    expect(ol).toMatch(/language plpgsql stable/);
    expect(ol).not.toMatch(/\b(insert|update|delete)\b/i);
    expect(sql).toMatch(/function public\.t2_obuna_yuk_kesh_yangila_v1/);
  });

  it('disk bepul kvotasi va «o‘chirilmaydi» qoidasi: disk funksiyalariga TEGILMAGAN (faqat o‘qiladi)', () => {
    const sql = oqi(join(MIGR, NEW + '.sql')).split(/\r?\n/).map((q) => q.replace(/--.*$/, '')).join('\n');
    expect(sql).not.toMatch(/create or replace function public\._t2_hm_(limit|kvota)_v1|t2_disk_ortiqcha_yech_v1|disk_bepul_/);
    expect(sql).not.toMatch(/delete from public\.t2_hm_/i);
  });

  it('shlyuz: o‘qish (sb) + pult (boshqaruv) sanab o‘tilgan; yangi yozish amali sb-yoz ga qo‘shilmagan', () => {
    const sb = izohsiz(oqi(join(FN, 'api', 'sb.ts')));
    expect(sb).toMatch(/obuna_yuk_hisob_v1: 'kompaniya_actor'/);
    expect(sb).toMatch(/so\.soro === 'obuna_yuk_hisob_v1'\) natija = obunaYukTozala\(natija\)/);
    const yoz = izohsiz(oqi(join(FN, 'api', 'sb-yoz.ts')));
    expect(yoz).not.toMatch(/obuna_yuk|t2_obuna_yuk/);
    const b = izohsiz(oqi(join(FN, 'api', 'boshqaruv.ts')));
    for (const x of ['t2_boshqaruv_obuna_usd_v1', 't2_boshqaruv_obuna_narx_saqla_v1', 't2_boshqaruv_obuna_yuk_saqla_v1', 't2_boshqaruv_obuna_sozlama_saqla_v1']) expect(b, x).toContain(`'${x}'`);
  });

  it('mijoz javobi oq ro‘yxat: FAQAT so‘m; USD kaliti, limit token soni va ichki maydonlar yo‘q', () => {
    const r = obunaRejalarTozala({ ok: true, qqs_foiz: 12, rejalar: [{ kod: 'oddiy', nom: 'Oddiy', daraja: 'shaxsiy', tavsif: null, oylik_usd: 5, yillik_usd: 48, oylik_som: 50, yillik_som: 480,
      narx_belgilandi: true, imkoniyatlar: [], limit_5soat: 5, limit_hafta: 9, limit_asos_usd: 5, tartib: 1 }] });
    expect(JSON.stringify(r)).not.toMatch(/limit|tartib|usd/);   // server USD yuborsa ham (xato/regressiya) shlyuz o‘tkazmaydi
    expect(r).toMatchObject({ qqs_foiz: 12, rejalar: [{ kod: 'oddiy', oylik_som: 50, yillik_som: 480 }] });
    const y = obunaYukTozala({ ok: true, reja_kod: 'jamoa_oddiy', nom: 'Jamoa Oddiy', obuna_faol: true, baza_usd: 15, baza_som: 150, jami_usd: 23, jami_som: 230, qqs_foiz: 12, keshdan: true, limit_hafta: 1,
      yuk: { azo: 5, obyekt: 8, disk_mb: 1800, oylik_sarf: 10, ichki: 1 }, kvota: { azo: 3, obyekt: 5, disk_mb: 1000, oylik_sarf: 20 },
      qoshimcha: [{ ulchov: 'azo', nom: 'Qo‘shimcha a’zo', ortiqcha: 2, qadam: 1, birlik_soni: 2, qadam_usd: 4, usd: 8, qadam_som: 40, som: 80, tannarx: 1 }] });
    expect(JSON.stringify(y)).not.toMatch(/limit|tannarx|ichki|keshdan|usd/);
    expect(y).toMatchObject({ baza_som: 150, jami_som: 230, qqs_foiz: 12, yuk: { azo: 5 }, qoshimcha: [{ ulchov: 'azo', qadam_som: 40, som: 80 }] });
    expect(obunaYukTozala({ ok: false, code: 'RUXSAT_YOQ' })).toMatchObject({ ok: false, code: 'RUXSAT_YOQ', yuk: null, qoshimcha: [] });
  });
});
