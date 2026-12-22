/**
 * АКТ ПРИЁМА-ПЕРЕДАЧИ (uy-joy / birlik sotuvi) — sotuv bitimi kartasidan (`BitimKarta`, sotuv_bitim_v1).
 * Raqam = bitim raqami, sana = bitimdagi `topshirildi_sana` (topshirish sanasi) — YOZUVDAN; yo'q bo'lsa bo'sh chiziq + ro'yxat.
 * Pul: shartnoma narxi, to'langan, qoldiq — qoldiq = narx − to'langan faqat `ayirma2`; serverdagi qoldiq bilan nomuvofiq bo'lsa hujjatda ogohlantirish.
 * Sotuvchi rekvizitlari — kompaniya profili; xaridor — mijoz kartasi (server qaytargan maydonlar). QQS bu hujjatda hisoblanmaydi (shartnoma bo'yicha).
 */
import { RasmiyVaraq, hujjatFaylNomi, rasmiyKitob, summaSozBilan, IMZO_IMZO_CHIZIQ, IMZO_MP, IMZO_SANA, IMZO_SANA_IZOH } from '../hujjat-yozuvchi';
import { ayirma2 } from '../hisob-yadro';
import { JOYLAR, sanaRu, sonOl, toza, yetishmaydiYigish, yetishmaydiYoz, type HujjatNatija, type Rekvizit } from './umumiy';
import type { BitimKarta } from '../../api/t2-sotuv';

export type SotuvAktKirish = {
  karta: BitimKarta;
  sotuvchi: Rekvizit;
  /** Sotuvchi imzochisi (kompaniya imzo sukuti yoki profil rahbari); berilmasa chiziq. */
  sotuvchiImzochi?: string | null;
};

export type SotuvAktModel = {
  raqam: string; sana: string | null; valyuta: string;
  narx: number | null; tolandi: number | null; qoldiq: number | null; nomuvofiq: string | null;
  shartnomaRaqam: string | null; shartnomaSana: string | null;
};

const mt = (o: Record<string, unknown> | null | undefined, k: string): string | null => { const v = o?.[k]; return v == null ? null : toza(String(v)); };
const kun = (s: string | null) => (s && /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : null);

export function sotuvAktModeli(k: SotuvAktKirish): SotuvAktModel {
  const b = k.karta.bitim;
  const valyuta = mt(b, 'valyuta') ?? 'UZS';
  const narx = sonOl(k.karta.jami.summa);
  const tolandi = sonOl(k.karta.jami.tolandi);
  const qoldiq = ayirma2(narx, tolandi);
  const saqlangan = sonOl(k.karta.jami.qoldiq);
  const nomuvofiq = qoldiq != null && saqlangan != null && Math.abs(qoldiq - saqlangan) > 1e-6
    ? `Остаток, сохранённый в карточке сделки (${saqlangan}), не равен пересчитанному (${qoldiq}); в акте указан пересчитанный.` : null;
  return { raqam: String(b.id), sana: kun(mt(b, 'topshirildi_sana')), valyuta, narx, tolandi, qoldiq, nomuvofiq, shartnomaRaqam: mt(b, 'shartnoma_raqam'), shartnomaSana: kun(mt(b, 'shartnoma_sana')) };
}

export function sotuvAktHujjat(k: SotuvAktKirish): HujjatNatija & { model: SotuvAktModel } {
  const m = sotuvAktModeli(k);
  const { karta } = k;
  const b = karta.bitim; const mijoz = karta.mijoz; const birlik = karta.birlik;
  const y = yetishmaydiYigish();
  const sana = y.ol(m.sana, 'sana', 'Дата передачи (дата перехода сделки в «передано»)', JOYLAR.yozuv);
  const shRaqam = y.ol(m.shartnomaRaqam, 'shartnoma.raqam', 'Номер договора купли-продажи', JOYLAR.yozuv);
  const shSana = y.ol(sanaRu(m.shartnomaSana), 'shartnoma.sana', 'Дата договора купли-продажи', JOYLAR.yozuv);
  const S = k.sotuvchi;
  y.ol(S.nom, 'sotuvchi.nom', 'Продавец: наименование', JOYLAR.profil); y.ol(S.inn, 'sotuvchi.inn', 'Продавец: ИНН', JOYLAR.profil);
  y.ol(toza(mijoz.fio), 'mijoz.fio', 'Покупатель: Ф.И.О.', JOYLAR.yozuv);
  y.ol(birlik ? toza(birlik.raqam) : null, 'birlik.raqam', 'Номер объекта (помещения)', JOYLAR.yozuv);
  if (m.narx == null) y.qosh('narx', 'Цена по договору (не определена)', JOYLAR.yozuv);
  const pasport = mt(mijoz, 'pasport'), pinfl = mt(mijoz, 'pinfl'), manzil = mt(mijoz, 'manzil');
  const sotuvchiImzo = toza(k.sotuvchiImzochi);
  if (!sotuvchiImzo) y.qosh('sotuvchiImzo', 'Подписант продавца (руководитель)', JOYLAR.profil);

  const v = new RasmiyVaraq({
    nom: 'Акт приёма-передачи', kattaHarf: false,
    sarlavha: `АКТ ПРИЁМА-ПЕРЕДАЧИ № ${m.raqam} от ${sana ? sanaRu(sana) : '«____» ____________ 20__ г.'}`,
    ostSarlavha: [`к договору купли-продажи № ${shRaqam ?? '______'} от ${shSana ?? '«____» ____________ 20__ г.'}`],
    titul: [
      ['Продавец:', S.nom], ['ИНН продавца:', S.inn], ['Адрес продавца:', S.manzil], ['Банк продавца:', [S.bank, S.hisob ? `р/с ${S.hisob}` : null, S.mfo ? `МФО ${S.mfo}` : null].filter(Boolean).join(', ') || null],
      ['Покупатель:', toza(mijoz.fio)], ['Паспорт / ПИНФЛ покупателя:', [pasport, pinfl ? `ПИНФЛ ${pinfl}` : null].filter(Boolean).join(', ') || null], ['Адрес покупателя:', manzil], ['Телефон покупателя:', toza(mijoz.telefon)],
      ['Объект передачи:', birlik ? [`№ ${birlik.raqam}`, mt(birlik, 'podyezd') ? `подъезд ${mt(birlik, 'podyezd')}` : null, mt(birlik, 'qavat') ? `этаж ${mt(birlik, 'qavat')}` : null, mt(birlik, 'xona_soni') ? `комнат ${mt(birlik, 'xona_soni')}` : null, mt(birlik, 'maydon') ? `площадь ${mt(birlik, 'maydon')} м²` : null].filter(Boolean).join(', ') : null],
    ],
    ustunlar: [
      { sarlavha: '№ п/п', kenglik: 6, tur: 'tartib' }, { sarlavha: 'Показатель', kenglik: 50, tur: 'matn' }, { sarlavha: ('Сумма, ' + (m.valyuta === 'UZS' ? 'сум' : m.valyuta)), kenglik: 24, tur: 'pul' },
    ],
    yonalish: 'portrait',
  });
  v.qator('ish', [1, 'Цена по договору', m.narx == null ? '' : m.narx], { daraja: 1 });
  v.qator('ish', [2, 'Оплачено на дату акта', m.tolandi == null ? '' : m.tolandi], { daraja: 1 });
  v.qator('jami', [null, 'ОСТАТОК к оплате (цена − оплачено)', m.qoldiq == null ? '' : { f: `ROUND(C${v.r - 2}-C${v.r - 1},2)`, v: m.qoldiq }]);
  v.bosh();
  if (m.narx != null && m.valyuta === 'UZS') v.blok([{ c1: 0, c2: 2, matn: `Цена по договору прописью: ${summaSozBilan(m.narx)}`, tur: 'qalin' }]);
  if (m.nomuvofiq) v.izoh(m.nomuvofiq);
  v.blok([{ c1: 0, c2: 2, matn: '1. Продавец передал, а Покупатель принял объект, указанный выше, в состоянии, соответствующем договору. Претензий по качеству и комплектности Покупатель не имеет, за исключением указанных в акте замечаний.', tur: 'qiymat' }]);
  v.blok([{ c1: 0, c2: 2, matn: '2. С момента подписания акта риск случайной гибели и бремя содержания объекта переходят к Покупателю. Акт составлен в двух экземплярах.', tur: 'qiymat' }]);
  const imzoQator = (rol: string, nom: string | null) => {
    v.bosh();
    v.blok([{ c1: 0, c2: 1, matn: `${rol}:  ${nom ?? '________________________________________'}`, tur: 'imzo' }, { c1: 2, matn: IMZO_IMZO_CHIZIQ, tur: 'imzo' }], 24);
    v.blok([{ c1: 0, c2: 1, matn: '(должность, Ф.И.О.)', tur: 'izoh' }, { c1: 2, matn: `(подпись) ${rol === 'ПРОДАВЕЦ' ? IMZO_MP : ''}`.trim(), tur: 'izoh' }]);
    v.blok([{ c1: 2, matn: `${IMZO_SANA_IZOH.replace(/[()]/g, '').replace(/^д/, 'Д')}: ${IMZO_SANA}`, tur: 'izoh' }]);
  };
  imzoQator('ПРОДАВЕЦ', sotuvchiImzo);
  imzoQator('ПОКУПАТЕЛЬ', toza(mijoz.fio));
  yetishmaydiYoz(v, y.royxat);
  const { bytes } = rasmiyKitob([v]);
  return { bytes, faylNomi: hujjatFaylNomi({ hujjat: `Акт приёма-передачи ${m.raqam}`, davr: sana }), yetishmaydi: y.royxat, model: m };
}
