/**
 * Oy paketi reestri va oylik to'lov ro'yxati — ekranda BEPUL ko'rish uchun (namuna). Hech narsa yozmaydi, provodka yaratmaydi.
 * Summa hisoblanmaydi: faqat server bergan qoldiq ko'rsatiladi; noma'lum — bo'sh katak (0 emas).
 */
import { RasmiyVaraq, rasmiyKitob } from '../hujjat-yozuvchi';
import { yigindi2Qatiy } from '../hisob-yadro/yaxlit';
import type { Qadam } from './oy-yopish';
import type { IshHaqiXodim } from '../../api/t2-bux-ish-haqi';

export const NAMUNA = 'НАМУНА (образец): форма не утверждена';

export type PaketBand = { nom: string; ekranda: boolean };

/** Oy paketi reestri: hujjatlar ro'yxati va oyni yopishga to'sqinlik qilayotgan bandlar. */
export function oyPaketiHujjat(k: { kompaniya: string | null; oy: string; qadamlar: readonly Qadam[]; hujjatlar: readonly PaketBand[] }): Uint8Array {
  const tosiq = k.qadamlar.filter((q) => q.holat !== 'toza' && q.id !== 'yopish');
  const tayyor = tosiq.length === 0;
  const v = new RasmiyVaraq({
    nom: 'Реестр', kattaHarf: false, sarlavha: `РЕЕСТР ДОКУМЕНТОВ ЗА МЕСЯЦ${tayyor ? '' : ' (МЕСЯЦ НЕ ГОТОВ К ЗАКРЫТИЮ)'}`, ostSarlavha: [NAMUNA],
    titul: [['Организация:', k.kompaniya], ['Период:', `${k.oy.slice(5, 7)}.${k.oy.slice(0, 4)}`]],
    ustunlar: [{ sarlavha: '№', kenglik: 5, tur: 'tartib' }, { sarlavha: 'Документ / замечание', kenglik: 62, tur: 'matn' }, { sarlavha: 'Состояние', kenglik: 24, tur: 'matn' }],
  });
  k.hujjatlar.forEach((h, i) => v.qator('oddiy', [i + 1, h.nom, !h.ekranda ? 'в системе нет' : tayyor ? 'готов' : 'предварительный']));
  if (!tayyor) {
    v.diqqat(tosiq.flatMap((q) => (q.bandlar.length
      ? q.bandlar.map((b) => ({ nom: b.nom, sabab: b.soni != null ? `${b.soni} шт.` : (b.ost ?? q.nom) }))
      : [{ nom: q.nom, sabab: q.izoh ?? 'не проверено' }])));
  }
  v.bosh();
  v.blok([{ c1: 0, c2: 2, matn: 'Главный бухгалтер: ____________________ (подпись, Ф.И.О.)', tur: 'imzo' }], 24);
  return rasmiyKitob([v]).bytes;
}

/** To'lanmagan ish haqi ro'yxati: faqat tasdiqlangan oylik va qoldig'i ma'lum, musbat xodimlar. Qolganlari ogohlantirishda. */
export function tolovRoyxatiTarkibi(xodimlar: readonly IshHaqiXodim[]): { tolanadi: IshHaqiXodim[]; tasdiqsiz: IshHaqiXodim[]; nomalum: IshHaqiXodim[]; jami: number | null } {
  const tolanadi = xodimlar.filter((x) => x.holat === 'tasdiqlangan' && x.qoldiq != null && x.qoldiq > 0);
  return {
    tolanadi,
    tasdiqsiz: xodimlar.filter((x) => x.holat !== 'tasdiqlangan' && x.holat != null),
    nomalum: xodimlar.filter((x) => x.holat === 'tasdiqlangan' && x.qoldiq == null),
    jami: tolanadi.length ? yigindi2Qatiy(tolanadi.map((x) => x.qoldiq)) : null,
  };
}

export function tolovRoyxatiHujjat(k: { kompaniya: string | null; oy: string; xodimlar: readonly IshHaqiXodim[] }): Uint8Array {
  const r = tolovRoyxatiTarkibi(k.xodimlar);
  const v = new RasmiyVaraq({
    nom: 'Список', kattaHarf: false, sarlavha: 'СПИСОК НА ВЫПЛАТУ ЗАРАБОТНОЙ ПЛАТЫ (ЧЕРНОВИК)', ostSarlavha: [NAMUNA],
    titul: [['Организация:', k.kompaniya], ['Период:', `${k.oy.slice(5, 7)}.${k.oy.slice(0, 4)}`]],
    ustunlar: [{ sarlavha: '№', kenglik: 5, tur: 'tartib' }, { sarlavha: 'Ф.И.О.', kenglik: 40, tur: 'matn' }, { sarlavha: 'К выплате, сум', kenglik: 20, tur: 'pul' }, { sarlavha: 'Подпись', kenglik: 18, tur: 'matn' }],
  });
  r.tolanadi.forEach((x, i) => v.qator('oddiy', [i + 1, x.ism, x.qoldiq, null]));
  v.qator('vsego', [null, 'Итого', r.jami, null]);
  const diqqat = [
    ...r.tasdiqsiz.map((x) => ({ nom: x.ism ?? `#${x.kadr_id}`, sabab: 'начисление не утверждено, в список не вошёл' })),
    ...r.nomalum.map((x) => ({ nom: x.ism ?? `#${x.kadr_id}`, sabab: 'сумма к выплате неизвестна (ставки не заданы)' })),
  ];
  if (diqqat.length) v.diqqat(diqqat);
  return rasmiyKitob([v]).bytes;
}
