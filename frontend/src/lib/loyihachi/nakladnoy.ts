/**
 * Ishchi hujjatni ishga berish nakladnoyi: ma'lumot reyestr javobidan. Rasmiy matn ruscha; noma'lum maydon bo'sh chiziq,
 * o'ylab topilmaydi (oluvchi noma'lum bo'lsa — chiziq).
 */
import { BOSH_CHIZIQ, sanaRu } from '../ekran-blank';
import type { RevizyaKorinishi, ToplamKorinishi } from '../../api/t2-loyihachi';

/** Nakladnoy faqat ishga chiqarilgan revizyada: buyurtmachi tasdig'i kutilayotganida yo'q. */
export function nakladnoyMumkin(t: Pick<ToplamKorinishi, 'egasi'>, r: RevizyaKorinishi): boolean {
  if (r.holat !== 'ruxsat' || r.ruxsat_kerak === true) return false;
  if (!t.egasi) return true;
  return !r.zanjir || (r.zanjir.holat === 'qabul' && (r.zanjir.pudratchilar ?? []).some((p) => p.holat != null));
}

export function nakladnoyQatorlari(t: ToplamKorinishi, r: RevizyaKorinishi, menNom: string | null): Array<[string, string]> {
  const oluvchi = t.egasi ? (r.zanjir?.pudratchilar ?? []).filter((p) => p.holat != null).map((p) => p.nom).filter(Boolean).join(', ') : menNom;
  const ruxsat = r.ishga_ruxsat ?? (r.zanjir?.holat === 'qabul' ? { kompaniya_nom: r.zanjir.buyurtmachi_nom, kim: r.zanjir.kim, vaqt: r.zanjir.vaqt } : null);
  const eski = t.revizyalar.filter((x) => x.holat === 'ruxsat' && x.revizya < r.revizya).map((x) => x.revizya).sort((a, b) => a - b);
  return [
    ['Дата передачи', sanaRu(r.ruxsat_vaqti)],
    ['Объект', t.obyekt_nom || BOSH_CHIZIQ],
    ['Передал (проектировщик)', (t.egasi ? menNom : t.egasi_nom) || BOSH_CHIZIQ],
    ['Получил (подрядчик)', oluvchi || BOSH_CHIZIQ],
    ['Согласовано заказчиком', ruxsat ? [ruxsat.kompaniya_nom, ruxsat.kim, ruxsat.vaqt ? sanaRu(ruxsat.vaqt) : null].filter(Boolean).join(', ') || BOSH_CHIZIQ : 'без согласования заказчика'],
    ['Лист (марка-номер)', `${t.marka}-${t.varaq} (${t.bosqich === 'PD' ? 'стадия П' : 'стадия РД'})`],
    ['Наименование', t.nom || BOSH_CHIZIQ],
    ['Изменение №', String(r.revizya)],
    ['Файл', r.fayl || BOSH_CHIZIQ],
    ['Содержание изменения', r.ozgarish_izohi || (r.revizya === 0 ? 'первичный выпуск' : BOSH_CHIZIQ)],
    ['Заменяет изменения №', eski.length ? eski.join(', ') : '—'],
  ];
}

export const nakladnoyRaqami = (t: Pick<ToplamKorinishi, 'marka' | 'varaq'>, r: Pick<RevizyaKorinishi, 'revizya'>) => `${t.marka}-${t.varaq}/И${r.revizya}`;
