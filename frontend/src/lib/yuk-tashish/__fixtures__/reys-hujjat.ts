// Sintetik reys fiksturasi (haqiqiy kompaniya, summa yoki shartnoma emas).
import type { ReysHujjatMalumot } from '../bitim-hujjat';

export const REK = (id: number, nom: string) => ({ id, nom, toliq_nom: `ООО «${nom}»`, inn: '30000000' + id, manzil: 'г. Город', rahbar: 'Иванов И.И.', bank: 'Банк', hisob_raqam: '2020800000000000000' + id, mfo: '00001' });

export function fikstura(o: Partial<Omit<ReysHujjatMalumot, 'bron' | 'yuk'>> & { bron?: Partial<ReysHujjatMalumot['bron']>; yuk?: Partial<ReysHujjatMalumot['yuk']> } = {}): ReysHujjatMalumot {
  const { bron, yuk, ...rest } = o;
  return {
    mening_rolim: 'buyurtmachi', pul_korinadi: true,
    bron: { id: 77, holat: 'bron', qadam: 'bron', yaratildi: '2026-12-01T05:00:00Z', tayinlandi_vaqt: '2026-12-01T06:00:00Z', keldi_vaqt: null, yuklandi_vaqt: null,
      yetkazildi_vaqt: null, qabul_nom: null, imzo_bor: false, tolov_shakli: 'otkazma', yuklash_dalil: false, yetkazish_dalil: false, narx_qqs_siz: 1_000_000, qqs_foiz: 12, ...bron },
    yuk: { id: 5, nom: 'Sement', yuk_turi: 'sochma', tonna: 10, hajm_m3: null, a_nom: 'Zavod', b_nom: 'Obyekt', masofa_km: 40, sana_dan: '2026-12-01', sana_gacha: '2026-12-02',
      elon_vaqt: '2026-11-30T10:00:00Z', yopildi_vaqt: null, holat: 'bron', buyurtma_id: null, izoh: null, ...yuk },
    buyurtmachi: REK(1, 'Qurilish'),
    tashuvchi: { id: 9, tur: 'firma', ism: 'Logist', telefon: null, kompaniya: REK(2, 'Logist') },
    haydovchi: { foydalanuvchi_id: 33, ism: 'Haydovchi A', guvohnoma_raqam: 'AF1234567', guvohnoma_toifa: 'C', guvohnoma_sana: null },
    mashina: { id: 4, davlat_raqami: '01A001AA', turi: 'samosval', yuk_t: 20, yuk_m3: null, marka: 'Shacman', tirkama_raqami: null },
    yetkazuvchi: null, reys_hujjat: null, bitim: null,
    ...rest,
  };
}
