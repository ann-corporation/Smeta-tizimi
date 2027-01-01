import { describe, expect, it } from 'vitest';
import { kirishRadBlokXabari, sifatAmalmi, sifatFunksiyaYoqmi, sifatYuk } from './sifat-yuk';
import { writeCommandPermission } from './write-command-policy';
import { dataPermission } from './permission-policy';
import { yozishTalablari } from './tenant-yozish';

const OP = '11111111-2222-4333-8444-555555555555';

describe('sifat-yuk', () => {
  it('amal ro‘yxati prototipdan himoyalangan', () => {
    expect(sifatAmalmi('aosr_ijro_geodez_yoz_v1')).toBe(true);
    expect(sifatAmalmi('toString')).toBe(false);
  });

  it('kirish nazorati: actor sessiyadan, oq ro‘yxat, ixtiyoriy ID null', () => {
    const y = sifatYuk('sklad_kirish_nazorat_yoz_v1', {
      kompaniya_id: 5, obyekt_id: 10, harakat_id: 77, operation_id: OP, p_actor_id: 999,
      malumot: { natija: 'rad', izoh: 'Diametr mos emas', rad_miqdor: '2.5', begona: 'x', sertifikat_raqam: { yomon: 1 } },
    }, 42);
    expect(y).toEqual({ p_actor_id: 42, p_kompaniya_id: 5, p_obyekt_id: 10, p_harakat_id: 77, p_qator_id: null, p_document_id: null, p_protokol_id: null,
      p_malumot: { natija: 'rad', izoh: 'Diametr mos emas', rad_miqdor: '2.5' }, p_operation_id: OP });
  });

  it('kirish nazorati: noto‘g‘ri natija / ID / operation rad', () => {
    expect(sifatYuk('sklad_kirish_nazorat_yoz_v1', { kompaniya_id: 5, obyekt_id: 10, harakat_id: 77, operation_id: OP, malumot: { natija: 'yaxshi' } }, 42)).toBe('Natija: qabul | izohli | rad');
    expect(typeof sifatYuk('sklad_kirish_nazorat_yoz_v1', { kompaniya_id: 5, obyekt_id: 10, harakat_id: 77, document_id: -3, operation_id: OP, malumot: { natija: 'qabul' } }, 42)).toBe('string');
    expect(typeof sifatYuk('sklad_kirish_nazorat_yoz_v1', { kompaniya_id: 5, obyekt_id: 10, harakat_id: 77, operation_id: 'x', malumot: { natija: 'qabul' } }, 42)).toBe('string');
    expect(typeof sifatYuk('sklad_kirish_nazorat_yoz_v1', { kompaniya_id: 5, obyekt_id: 10, harakat_id: 77, operation_id: OP, malumot: { natija: 'qabul' } }, 0)).toBe('string');
  });

  it('ijro sxemasi: bog‘ majburiy, chetlanishlar kesiladi', () => {
    expect(sifatYuk('aosr_ijro_sxema_yoz_v1', { kompaniya_id: 5, obyekt_id: 10, operation_id: OP, malumot: { nom: 'S' } }, 42)).toBe('Sxemani ishga yoki АОСР ga bog‘lang');
    const y = sifatYuk('aosr_ijro_sxema_yoz_v1', { kompaniya_id: 5, obyekt_id: 10, aosr_id: 3, operation_id: OP,
      malumot: { nom: 'Plita', chizdi_fio: 'G', chetlanishlar: [{ nom: 'a', loyiha: '1', haqiqiy: '1.002', dopusk_plus: '0.005', x: 1 }, 'buzuq'] } }, 42) as Record<string, unknown>;
    expect(y.p_aosr_id).toBe(3);
    expect(y.p_qator_id).toBeNull();
    expect((y.p_malumot as Record<string, unknown>).chetlanishlar).toEqual([{ nom: 'a', loyiha: '1', haqiqiy: '1.002', dopusk_plus: '0.005' }]);
  });

  it('geodezik hujjat: tur, nuqtalar 1..500, faqat ruxsatli imzochi rollari', () => {
    const asos = { kompaniya_id: 5, obyekt_id: 10, operation_id: OP };
    expect(sifatYuk('aosr_ijro_geodez_yoz_v1', { ...asos, malumot: { tur: 'razbivka', nuqtalar: [] } }, 42)).toBe('Nuqtalar: 1..500');
    expect(sifatYuk('aosr_ijro_geodez_yoz_v1', { ...asos, malumot: { tur: 'x', nuqtalar: [{}] } }, 42)).toBe('Tur: razbivka | reper | syomka');
    const y = sifatYuk('aosr_ijro_geodez_yoz_v1', { ...asos, malumot: { tur: 'syomka', nuqtalar: [{ nom: 'A1', x_l: '1', x_h: '1.001' }],
      imzochi_rollar: ['texnadzor', 'admin', 'texnadzor'] } }, 42) as Record<string, unknown>;
    expect((y.p_malumot as Record<string, unknown>).imzochi_rollar).toEqual(['texnadzor']);
  });

  it('bekor va yopish: sabab majburiy', () => {
    expect(typeof sifatYuk('aosr_ijro_bekor_v1', { kompaniya_id: 5, yozuv_id: 1, tur: 'sxema', sabab: 'x', operation_id: OP }, 42)).toBe('string');
    expect(sifatYuk('aosr_ijro_bekor_v1', { kompaniya_id: 5, yozuv_id: 1, tur: 'sxema', sabab: 'Xato varaq', operation_id: OP }, 42))
      .toEqual({ p_actor_id: 42, p_kompaniya_id: 5, p_tur: 'sxema', p_yozuv_id: 1, p_sabab: 'Xato varaq', p_operation_id: OP });
    expect(typeof sifatYuk('sklad_kirish_nazorat_yop_v1', { kompaniya_id: 5, nazorat_id: 1, yop_amal: 'ochir', sabab: 'Uzoq sabab', operation_id: OP }, 42)).toBe('string');
  });

  it('yetkazuvchiga qaytarish: talab ro‘yxatdan, miqdor yuborilmaydi, ortiqcha maydon tashlanadi', () => {
    const asos = { kompaniya_id: 5, nazorat_id: 3, operation_id: OP };
    expect(sifatYuk('yetkazuvchiga_qaytar_v1', { ...asos, malumot: { talab: 'pul', sabab: 'Namlangan', miqdor: 999, narx: 1 } }, 42))
      .toEqual({ p_actor_id: 42, p_kompaniya_id: 5, p_nazorat_id: 3, p_malumot: { talab: 'pul', sabab: 'Namlangan' }, p_operation_id: OP });
    for (const m of [undefined, {}, { talab: 'x' }]) expect(typeof sifatYuk('yetkazuvchiga_qaytar_v1', { ...asos, malumot: m }, 42)).toBe('string');
  });

  it('ruxsat: gateway va buyruq reyestri bir xil, o‘qish document.read; rad qarori va qaytarishni quality.decide ham yozadi', () => {
    for (const a of ['sklad_kirish_nazorat_yoz_v1', 'sklad_kirish_nazorat_yop_v1', 'yetkazuvchiga_qaytar_v1']) {
      expect(dataPermission(a, true)).toBe('document.write'); // tasniflash bitta ruxsat; «yoki» — reyestrda va sb-yoz da
      expect(writeCommandPermission(a)).toBe('document.write|quality.decide');
    }
    for (const a of ['aosr_ijro_sxema_yoz_v1', 'aosr_ijro_geodez_yoz_v1', 'aosr_ijro_bekor_v1', 'aosr_ijro_ppr_yoz_v1', 'aosr_ijro_nuqta_yoz_v1']) {
      expect(dataPermission(a, true)).toBe('document.write');
      expect(writeCommandPermission(a)).toBe(/^aosr_ijro_(sxema|geodez|bekor)_/.test(a) ? 'document.write|survey.write' : 'document.write');
    }
    expect(dataPermission('sklad_kirish_nazorat_royxat_v1', false)).toBe('document.read');
    expect(dataPermission('aosr_ijro_royxat_v1', false)).toBe('document.read');
    expect(dataPermission('yetkazuvchi_qaytarish_royxat_v1', false)).toBe('document.read');
    expect(dataPermission('aosr_ijro_reja_royxat_v1', false)).toBe('document.read');
  });

  it('hajm hisobi: faqat oq ro‘yxat, buzuq qator bo‘lsa butun so‘rov rad (jimgina tashlanmaydi)', () => {
    const t = (x: unknown) => sifatYuk('aosr_ijro_hajm_yoz_v1', { kompaniya_id: 5, obyekt_id: 10, operation_id: OP, malumot: { raqam: 'H-1', kesish_m3: 999, usul: 'setka', kiritma: { a: '10', b: '10', ustun: 2, qator: 2, tugunlar: x } } }, 42);
    const y = t([{ z1: '1', z2: '2', begona: 1 }, { tashqi: true }]) as Record<string, any>;
    expect(y.p_malumot).toEqual({ raqam: 'H-1', usul: 'setka', kiritma: { a: '10', b: '10', ustun: 2, qator: 2, tugunlar: [{ z1: '1', z2: '2' }, { tashqi: true }] } });
    for (const x of [undefined, [], 'x', [{ z1: '1', z2: '2' }, 5], Array.from({ length: 2001 }, () => ({ z1: '1', z2: '2' }))]) expect(typeof t(x)).toBe('string');
    expect(typeof sifatYuk('aosr_ijro_hajm_yoz_v1', { kompaniya_id: 5, obyekt_id: 10, operation_id: OP, malumot: { usul: 'constructor', kiritma: {} } }, 42)).toBe('string');
    const kes = sifatYuk('aosr_ijro_hajm_yoz_v1', { kompaniya_id: 5, obyekt_id: 10, operation_id: OP, malumot: { usul: 'kesim', kiritma: { kesimlar: [{ pk: '0', nuqtalar: [{ o: '0', z1: '1', z2: '2' }, null] }] } } }, 42); expect(typeof kes).toBe('string');
  });
  it('taklif va cho‘kish: noma’lum amal o‘tmaydi', () => {
    expect(sifatYuk('aosr_ijro_hajm_holat_v1', { kompaniya_id: 5, hajm_id: 3, hajm_amal: 'taklif', operation_id: OP, malumot: { qator_id: 8, olchov: 'kesish', taklif_hajm: 5 } }, 42)).toMatchObject({ p_hajm_id: 3, p_amal: 'taklif', p_malumot: { qator_id: 8, olchov: 'kesish' } });
    expect((sifatYuk('aosr_ijro_hajm_holat_v1', { kompaniya_id: 5, hajm_id: 3, hajm_amal: 'taklif', operation_id: OP, malumot: { taklif_hajm: 5 } }, 42) as any).p_malumot.taklif_hajm).toBeUndefined();
    expect(typeof sifatYuk('aosr_ijro_hajm_holat_v1', { kompaniya_id: 5, hajm_id: 3, hajm_amal: 'tasdiqla', operation_id: OP }, 42)).toBe('string');
    expect(typeof sifatYuk('aosr_ijro_chokish_yoz_v1', { kompaniya_id: 5, obyekt_id: 10, chokish_amal: 'ochir', operation_id: OP, malumot: {} }, 42)).toBe('string');
    expect(typeof sifatYuk('aosr_ijro_chokish_yoz_v1', { kompaniya_id: 5, obyekt_id: 10, chokish_amal: 'olchov', operation_id: OP, malumot: { olchovlar: [{ marka_id: 1 }, 'x'] } }, 42)).toBe('string');
  });

  it('tenant: kirim, АОСР, ish, fayl, protokol egalari tekshiriladi', () => {
    const y = sifatYuk('sklad_kirish_nazorat_yoz_v1', { kompaniya_id: 5, obyekt_id: 10, harakat_id: 77, qator_id: 8, document_id: 9, protokol_id: 4, operation_id: OP, malumot: { natija: 'qabul' } }, 42) as Record<string, unknown>;
    const t = yozishTalablari('sklad_kirish_nazorat_yoz_v1', y);
    expect(t.ok).toBe(true);
    if (t.ok) expect(Object.fromEntries(t.sorovlar.map((s) => [s.jadval, s.idlar]))).toEqual({
      t2_obyekt: [10], t2_sklad_harakat: [77], t2_qator: [8], t2_document_registry: [9], t2_lab_protokol: [4] });
  });

  it('PPR: oq ro‘yxat, ishlar soni va egasi tekshiriladi', () => {
    const asos = { kompaniya_id: 5, obyekt_id: 10, operation_id: OP };
    const y = sifatYuk('aosr_ijro_ppr_yoz_v1', { ...asos, ppr_amal: 'saqla', document_id: 9, qator_ids: [8, '7'], malumot: { tur: 'ppr', nom: 'A', raqam: '1', holat: 'tasdiqlangan' } }, 42) as Record<string, unknown>;
    expect(y).toEqual({ p_actor_id: 42, p_kompaniya_id: 5, p_obyekt_id: 10, p_amal: 'saqla', p_yozuv_id: null, p_document_id: 9, p_qator_ids: [8, 7], p_malumot: { tur: 'ppr', nom: 'A', raqam: '1' }, p_operation_id: OP });
    const e = yozishTalablari('aosr_ijro_ppr_yoz_v1', y);
    expect(e.ok && Object.fromEntries(e.sorovlar.map((s) => [s.jadval, s.idlar]))).toEqual({ t2_obyekt: [10], t2_document_registry: [9], t2_qator: [8, 7] });
    for (const x of [{ ppr_amal: 'ochir' }, { ppr_amal: 'tasdiqla' }, { ppr_amal: 'saqla', qator_ids: [0] }, { ppr_amal: 'saqla', document_id: 'x' }]) expect(typeof sifatYuk('aosr_ijro_ppr_yoz_v1', { ...asos, malumot: {}, ...x }, 42)).toBe('string');
  });

  it('nazorat nuqtasi: har qatorda ish, begona maydon tashlanadi, har ish egasi tekshiriladi', () => {
    const asos = { kompaniya_id: 5, obyekt_id: 10, operation_id: OP };
    const y = sifatYuk('aosr_ijro_nuqta_yoz_v1', { ...asos, nuqta_amal: 'qosh', nuqtalar: [{ qator_id: '8', tur: 'qabul', nima: 'Akt', dalil: 'aosr', belgi_fio: 'X' }] }, 42) as Record<string, unknown>;
    expect(y.p_qatorlar).toEqual([{ qator_id: 8, tur: 'qabul', nima: 'Akt', dalil: 'aosr' }]);
    const e = yozishTalablari('aosr_ijro_nuqta_yoz_v1', y);
    expect(e.ok && Object.fromEntries(e.sorovlar.map((s) => [s.jadval, s.idlar]))).toEqual({ t2_obyekt: [10], t2_qator: [8] });
    for (const x of [{ nuqta_amal: 'qosh', nuqtalar: [] }, { nuqta_amal: 'qosh', nuqtalar: [null] }, { nuqta_amal: 'qosh', yozuv_id: 3, nuqtalar: [{ qator_id: 8 }] }, { nuqta_amal: 'belgila' }]) expect(typeof sifatYuk('aosr_ijro_nuqta_yoz_v1', { ...asos, ...x }, 42)).toBe('string');
  });

  it('FUNKSIYA_YOQ faqat shu amallar va PGRST202 uchun', () => {
    expect(sifatFunksiyaYoqmi('aosr_ijro_sxema_yoz_v1', 404, '{"code":"PGRST202"}')).toBe(true);
    expect(sifatFunksiyaYoqmi('aosr_ijro_sxema_yoz_v1', 400, '{"code":"PGRST202"}')).toBe(false);
    expect(sifatFunksiyaYoqmi('aosr_yoz', 404, '{"code":"PGRST202"}')).toBe(false);
  });

  it('rad partiya xabari: faqat 23514 + KIRISH_RAD_BLOK', () => {
    const m = 'KIRISH_RAD_BLOK: «Armatura» - rad etilgan partiya (4 t) karantinda, sabab: Diametr. Qaytarilmaguncha bu material ishga berilmaydi';
    expect(kirishRadBlokXabari(JSON.stringify({ code: '23514', message: m }))).toBe(m.replace('KIRISH_RAD_BLOK: ', ''));
    expect(kirishRadBlokXabari(JSON.stringify({ code: 'P0001', message: m }))).toBeNull();
    expect(kirishRadBlokXabari(JSON.stringify({ code: '23514', message: 'boshqa cheklov' }))).toBeNull();
    expect(kirishRadBlokXabari('html')).toBeNull();
  });
});
