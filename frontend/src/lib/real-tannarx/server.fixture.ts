/**
 * FAQAT TEST: namuna.fixture dagi xom qatorlardan server javoblarini etalon hisob bilan yasaydi.
 * Haqiqiy SQL shu etalon bilan bir xil natija berishini supabase/tests/tannarx-server-pglite.mjs isbotlaydi.
 */
import { nazoratHisobla, realNarxTopuvchi, yopishTahlili } from '../taminot-nazorat/etalon';
import { taminotchiKaliti, type Kirim } from '../taminot-nazorat/hisob';
import { bittaNds, kuzatuvlarga, narxBiriktir } from '../taminot-nazorat/kuzatuv';
import type { TaminotchiDalil, TaminotXulosasi, YopishNatija } from '../taminot-nazorat/shakl';
import { davrBoshi, foizFarq } from '../taminot-nazorat/statistika';
import { BUGUN, obyektNamuna, tarixNamuna } from './namuna.fixture';

type Ok = { ok: true };
const kuz = kuzatuvlarga(tarixNamuna().kuzatuvlar), dan = davrBoshi(BUGUN, '12')!;
const kirimlar = tarixNamuna().kirimlar.filter((x) => x.sana >= dan).map((x): Kirim => ({ id: x.id, sana: x.sana, nomi: x.nomi!, birligi: x.birligi!, miqdor: x.obyomi, narx: null, taminotchi: x.postavshik, obyektId: x.obyekt_id, hujjat: x.hujjat }));

/** t2_kesh_pul_yopilgan_narx_v1, obyekt 1 */
export const f2Namuna = (): YopishNatija & Ok => ({ ok: true, narxBor: true, ...yopishTahlili(obyektNamuna().yopilgan.map((x) => ({ ref: x.qator_id, nomi: x.nomi!, birligi: x.birligi, hajm: x.hajm, narx: x.narx, gacha: `${x.oy}-31`, obyektId: 1, akt: x.akt })), realNarxTopuvchi(kuz)) });
/** t2_kesh_pul_chiqim_narx_v1, obyekt 1 */
export const m29Namuna = (): YopishNatija & Ok => ({ ok: true, narxBor: true, ...yopishTahlili(obyektNamuna().chiqim.map((x, i) => ({ ref: i, nomi: x.nomi, birligi: x.birligi, hajm: x.hajm, narx: x.smeta_narx, gacha: `${x.oy}-31`, obyektId: 1, akt: x.oy })), realNarxTopuvchi(kuz)) });

const hisob = () => { const b = bittaNds(narxBiriktir(kirimlar, kuz)); return { b, n: nazoratHisobla(b.kirimlar, {}, null) }; };
/** t2_kesh_pul_taminot_v1, 12 oy, butun kompaniya */
export function taminotNamuna(): TaminotXulosasi & Ok {
  const { b, n } = hisob();
  return { ok: true, narxRuxsat: true, ...n, materialSoni: n.materiallar.length, taminotchiSoni: n.taminotchilar.length, chetda: b.chetda, nomalum: b.nomalum, taxminiy: 0,
    materiallar: n.materiallar.map(({ kirimlar: _k, taminotchilar, oylik: _o, tarqoqlik: _t, oxirgi: x, ...m }) => ({ ...m, taminotchiSoni: taminotchilar.length, oxirgi: x && { sana: x.sana, narx: x.narx!, taminotchi: x.taminotchi } })),
    darajalar: { shubhali: 0, kuzatuv: 0, normal: 0, kam: n.materiallar.length }, sabab: { nomsiz: 0, nomTopilmadi: 0, sanaUzoq: 0, yozilmagan: 0 } };
}
/** t2_kesh_pul_taminotchi_dalil_v1 */
export function dalilNamuna(kalit: string): TaminotchiDalil & Ok {
  const dalil = hisob().n.materiallar.flatMap((m) => m.kirimlar.flatMap((x) => (x.narx == null || x.asos == null || taminotchiKaliti(x.taminotchi) !== kalit ? []
    : [{ id: x.id, sana: x.sana, nomi: x.nomi, birligi: x.birligi, narx: x.narx, boshqalar: x.asos, foiz: foizFarq(x.narx, x.asos)!, ortiqcha: x.ortiqcha, hujjat: x.hujjat }])));
  return { ok: true, kalit, dan, jami: dalil.length, dalil };
}
