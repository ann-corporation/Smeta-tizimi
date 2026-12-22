/**
 * lib/hse/kengaytma-hujjat.ts — saqlangan yozuvlardan rasmiy hujjatlar (.xlsx, mavjud RasmiyVaraq dvigateli). Rasmiy matn RUS tilida.
 * Qiymat yo'q bo'lsa — bo'sh katak va «ПОЗИЦИИ, ТРЕБУЮЩИЕ ВНИМАНИЯ»; hech narsa o'ylab topilmaydi, qonun moddasi keltirilmaydi.
 *   naryad          — НАРЯД-ДОПУСК (saqlangan naryaddan: ish turi, choralar holati, brigada, uzaytirish, yopish)
 *   siz_kartochka   — ЛИЧНАЯ КАРТОЧКА УЧЁТА ВЫДАЧИ СИЗ (bitta xodim)
 *   akt_n1          — АКТ О НЕСЧАСТНОМ СЛУЧАЕ НА ПРОИЗВОДСТВЕ (Н-1 tuzilmasi bo'yicha bo'limlar)
 *   guvohnoma_reestr— РЕЕСТР УДОСТОВЕРЕНИЙ, АТТЕСТАЦИЙ И МЕДОСМОТРОВ
 * Yuklab olish faqat `hujjatTokenBilan` orqali (HSE_TOKEN_KODI = 'MEHNAT_MUHOFAZASI').
 */
import { RasmiyVaraq, hujjatFaylNomi, imzoTomonlari, rasmiyKitob, type ImzoRol, type RasmiyUstun } from '../hujjat-yozuvchi';
import { isoMi } from './hisob';
import { HSE_ESLATMA, type HseNatija, type HseYetishmaydi } from './hujjat';
import { GUVOHNOMA, HODISA_TURI_NOMI, HODISA_VIDLARI, ISH_TURI, OGIRLIK_NOMI, SABABLAR, type Ogirlik } from './katalog';
import { muddatHolati, type HseChora, type HseGuvohnoma, type HseHodisa, type HseNaryad, type HseOdam, type HseShaxs, type HseSiz } from './kengaytma';

export type KengHujjatTuri = 'naryad' | 'siz_kartochka' | 'akt_n1' | 'guvohnoma_reestr';
export type KengHujjatKirish = {
  tashkilot: string | null; obyekt: string | null; bugun: string; odamlar: readonly HseOdam[];
  naryad?: HseNaryad; kadrId?: number; siz?: readonly HseSiz[]; hodisa?: HseHodisa; choralar?: readonly HseChora[]; guvohnomalar?: readonly HseGuvohnoma[];
};

const ustun = (sarlavha: string, kenglik: number, tur: RasmiyUstun['tur'] = 'matn'): RasmiyUstun => ({ sarlavha, kenglik, tur });
const sanaRu = (iso?: string | null) => (isoMi(iso) ? iso.split('-').reverse().join('.') : null);
const b = (v?: string | null) => (v && v.trim() ? v.trim() : null);
const ism = (k: KengHujjatKirish, id: number) => k.odamlar.find((o) => o.kadrId === id);
const shaxsMatn = (s: HseShaxs) => [s.ism, s.lavozim].filter(Boolean).join(', ');

export function kengToliqligi(tur: KengHujjatTuri, k: KengHujjatKirish): HseYetishmaydi[] {
  const m: HseYetishmaydi[] = [];
  const kerak = (bor: boolean, nom: string, sabab: string) => { if (!bor) m.push({ nom, sabab }); };
  kerak(!!b(k.tashkilot), 'Организация', 'не указано наименование организации');
  if (tur === 'naryad') {
    const n = k.naryad;
    kerak(!!n, 'Наряд-допуск', 'не выбран наряд-допуск');
    if (n) {
      const bajarilmagan = n.choralar.filter((c) => !c.bajarildi).length;
      kerak(bajarilmagan === 0, 'Меры безопасности', `не отмечено выполнение мер: ${bajarilmagan}`);
      kerak(!!b(n.xavf), 'Опасные факторы', 'не указаны опасные производственные факторы');
    }
  }
  if (tur === 'siz_kartochka') {
    kerak(k.kadrId != null && !!ism(k, k.kadrId), 'Работник', 'не выбран работник');
    const s = (k.siz ?? []).filter((x) => !x.bekor && x.kadrId === k.kadrId);
    kerak(s.length > 0, 'Выданные СИЗ', 'нет записей о выдаче');
    kerak(s.every((x) => x.imzo), 'Подпись', 'есть выдачи без отметки о подписи получившего');
  }
  if (tur === 'akt_n1') {
    const h = k.hodisa;
    kerak(!!h, 'Происшествие', 'не выбрано происшествие');
    if (h) {
      kerak(h.turi !== 'baxtsiz' || h.jabrlanuvchilar.length > 0, 'Пострадавший', 'не указан пострадавший');
      kerak(!!h.tavsif && h.tavsif.trim().length >= 10, 'Обстоятельства', 'не описаны обстоятельства');
      kerak(h.sabablar.length > 0, 'Причины', 'не указаны причины');
      kerak(h.turi !== 'baxtsiz' || h.komissiya.length >= 3, 'Комиссия', 'в комиссии менее 3 человек');
      kerak((k.choralar ?? []).some((c) => c.hodisaId === h.id && c.holat !== 'bekor'), 'Мероприятия', 'не назначены мероприятия по устранению причин');
    }
  }
  if (tur === 'guvohnoma_reestr') kerak((k.guvohnomalar ?? []).some((g) => !g.bekor), 'Записи', 'нет записей в реестре');
  return m;
}

const NOM: Record<KengHujjatTuri, { sarlavha: string; fayl: string; varaq: string; imzo: ReadonlyArray<[ImzoRol, string]> }> = {
  naryad: { sarlavha: 'НАРЯД-ДОПУСК НА ПРОИЗВОДСТВО РАБОТ ПОВЫШЕННОЙ ОПАСНОСТИ', fayl: 'НАРЯД_ДОПУСК', varaq: 'Наряд-допуск',
    imzo: [['СОСТАВИЛ', 'Выдавший наряд-допуск'], ['ПРОВЕРИЛ', 'Ответственный руководитель работ'], ['ПОДРЯДЧИК', 'Производитель работ']] },
  siz_kartochka: { sarlavha: 'ЛИЧНАЯ КАРТОЧКА УЧЁТА ВЫДАЧИ СРЕДСТВ ИНДИВИДУАЛЬНОЙ ЗАЩИТЫ', fayl: 'КАРТОЧКА_СИЗ', varaq: 'Карточка СИЗ', imzo: [['СОСТАВИЛ', 'Ответственный за выдачу СИЗ']] },
  akt_n1: { sarlavha: 'АКТ О НЕСЧАСТНОМ СЛУЧАЕ НА ПРОИЗВОДСТВЕ', fayl: 'АКТ_Н-1', varaq: 'Акт Н-1', imzo: [['ПОДРЯДЧИК', 'Председатель комиссии'], ['ПРОВЕРИЛ', 'Члены комиссии']] },
  guvohnoma_reestr: { sarlavha: 'РЕЕСТР УДОСТОВЕРЕНИЙ, АТТЕСТАЦИЙ И МЕДИЦИНСКИХ ОСМОТРОВ', fayl: 'РЕЕСТР_УДОСТОВЕРЕНИЙ', varaq: 'Реестр', imzo: [['СОСТАВИЛ', 'Ответственный за охрану труда']] },
};

function varaq(tur: KengHujjatTuri, k: KengHujjatKirish): RasmiyVaraq {
  const n = NOM[tur];
  const asos = { nom: n.varaq, kattaHarf: false, sarlavha: n.sarlavha, ostSarlavha: [HSE_ESLATMA] } as const;
  if (tur === 'naryad') {
    const x = k.naryad;
    const uz = x?.uzaytirish[0];
    const v = new RasmiyVaraq({ ...asos, yonalish: 'portrait',
      titul: [['№:', x?.raqam ?? null], ['Организация:', b(k.tashkilot)], ['Объект:', b(k.obyekt)], ['Вид работ:', x ? ISH_TURI(x.ishTuri)?.ru ?? null : null],
        ['Наименование работ:', b(x?.ishNomi)], ['Место производства работ:', b(x?.ishJoyi)], ['Опасные производственные факторы:', b(x?.xavf)],
        ['Срок действия с:', sanaRu(x?.dan)], ['Срок действия по:', sanaRu(x?.gacha)],
        ['Продлён до:', uz ? `${sanaRu(uz.gacha)}${uz.sabab ? ` (${uz.sabab})` : ''}` : '—'],
        ['Выдал наряд-допуск:', b(x?.beruvchi)], ['Ответственный руководитель работ:', b(x?.rahbar)], ['Производитель работ:', b(x?.ishlabChiqaruvchi)],
        ['Наряд закрыт:', x?.holat === 'yopilgan' ? `${sanaRu(x.yopildi?.slice(0, 10)) ?? ''}${x.yopishIzoh ? ` — ${x.yopishIzoh}` : ''}` : x?.holat === 'bekor' ? 'аннулирован' : 'открыт']],
      ustunlar: [ustun('№ п/п', 6, 'tartib'), ustun('Ф.И.О. члена бригады', 34), ustun('Профессия, должность', 26), ustun('Допуск по данным системы', 22), ustun('Подпись', 14)] });
    const azo = (x?.azolar ?? []).filter((a) => a.faol);
    azo.forEach((a, i) => { const o = ism(k, a.kadrId); v.qator('oddiy', [i + 1, o?.ism ?? `#${a.kadrId}`, b(o?.lavozim), 'проверен при включении', null]); });
    if (!azo.length) v.qator('oddiy', [null, null, null, null, null]);
    v.bosh();
    v.blok([{ c1: 0, c2: 4, matn: 'Меры безопасности при подготовке и производстве работ:', tur: 'qalin' }]);
    (x?.choralar ?? []).forEach((c, i) => v.blok([{ c1: 0, c2: 4, matn: `${i + 1}. ${c.matn} — ${c.bajarildi ? 'выполнено' : 'НЕ ОТМЕЧЕНО'}`, tur: 'qiymat' }]));
    return v;
  }
  if (tur === 'siz_kartochka') {
    const o = k.kadrId != null ? ism(k, k.kadrId) : undefined;
    const s = (k.siz ?? []).filter((z) => !z.bekor && z.kadrId === k.kadrId).sort((p, q) => (p.berildi < q.berildi ? -1 : p.berildi > q.berildi ? 1 : p.id - q.id));
    const v = new RasmiyVaraq({ ...asos, yonalish: 'landscape',
      titul: [['Организация:', b(k.tashkilot)], ['Ф.И.О. работника:', o?.ism ?? null], ['Профессия, должность:', b(o?.lavozim)], ['Дата составления:', sanaRu(k.bugun)]],
      ustunlar: [ustun('№ п/п', 6, 'tartib'), ustun('Наименование СИЗ', 34), ustun('Размер', 9), ustun('Кол-во', 8, 'hajm'), ustun('Дата выдачи', 12), ustun('Срок носки, мес.', 11), ustun('Следующая замена', 13), ustun('Подпись получившего', 16)] });
    s.forEach((z, i) => v.qator('oddiy', [i + 1, z.nom, b(z.olcham), z.soni, sanaRu(z.berildi), z.muddatOy ?? 'до износа', sanaRu(z.keyingi) ?? '—', z.imzo ? 'подписано' : null]));
    if (!s.length) v.qator('oddiy', [null, null, null, null, null, null, null, null]);
    return v;
  }
  if (tur === 'akt_n1') {
    const h = k.hodisa;
    const ch = (k.choralar ?? []).filter((c) => h && c.hodisaId === h.id && c.holat !== 'bekor');
    const v = new RasmiyVaraq({ ...asos, yonalish: 'portrait',
      titul: [['№:', h?.raqam ?? null], ['Вид происшествия:', h ? HODISA_TURI_NOMI[h.turi].ru : null], ['Организация:', b(k.tashkilot)], ['Объект:', b(k.obyekt)],
        ['Дата и время:', h ? `${sanaRu(h.sana)}${h.soat ? `, ${h.soat}` : ''}` : null], ['Место происшествия:', b(h?.joy)],
        ['Вид (тип) происшествия:', h ? HODISA_VIDLARI.find((x) => x.kod === h.hodisaTuri)?.ru ?? null : null],
        ['Степень тяжести:', h?.ogirlik ? OGIRLIK_NOMI[h.ogirlik as Ogirlik]?.ru ?? null : h && h.turi !== 'baxtsiz' ? '—' : null]],
      ustunlar: [ustun('№ п/п', 6, 'tartib'), ustun('Раздел', 34), ustun('Содержание', 60)] });
    const bol: Array<[string, string | null]> = h ? [
      ['Пострадавший(е)', h.jabrlanuvchilar.map((s) => [shaxsMatn(s), s.tashxis ? `диагноз: ${s.tashxis}` : ''].filter(Boolean).join('; ')).join(' | ') || null],
      ['Состав комиссии', h.komissiya.map(shaxsMatn).join(' | ') || null],
      ['Очевидцы', h.guvohlar.map(shaxsMatn).join(' | ') || '—'],
      ['Оборудование, машина, инструмент', b(h.uskuna) ?? '—'],
      ['Обстоятельства происшествия', b(h.tavsif)],
      ['Причины', [h.sabablar.map((s) => SABABLAR.find((x) => x.kod === s)?.ru ?? s).join('; '), b(h.sababIzoh)].filter(Boolean).join('. ') || null],
      ['Нарушенные требования', b(h.buzilganTalab) ?? '—'],
      ['Состояние опьянения', h.mast == null ? 'не установлено' : h.mast ? 'установлено' : 'не установлено (проверено)'],
      ['Лица, допустившие нарушения', h.javobgarlar.map((s) => [shaxsMatn(s), s.buzilish].filter(Boolean).join(' — ')).join(' | ') || '—'],
    ] : [];
    bol.forEach(([a, c], i) => v.qator('oddiy', [i + 1, a, c]));
    v.bosh();
    v.blok([{ c1: 0, c2: 2, matn: 'Мероприятия по устранению причин:', tur: 'qalin' }]);
    if (!ch.length) v.blok([{ c1: 0, c2: 2, matn: '____________________', tur: 'qiymat' }]);
    ch.forEach((c, i) => v.blok([{ c1: 0, c2: 2, matn: `${i + 1}. ${c.matn} — отв. ${c.masul}, срок ${sanaRu(c.muddat)}${c.holat === 'bajarildi' ? ` (выполнено ${sanaRu(c.bajarildiSana) ?? ''})` : ''}`, tur: 'qiymat' }]));
    return v;
  }
  const g = (k.guvohnomalar ?? []).filter((x) => !x.bekor);
  const v = new RasmiyVaraq({ ...asos, yonalish: 'landscape', titul: [['Организация:', b(k.tashkilot)], ['Объект:', b(k.obyekt)], ['По состоянию на:', sanaRu(k.bugun)]],
    ustunlar: [ustun('№ п/п', 6, 'tartib'), ustun('Ф.И.О.', 28), ustun('Должность', 20), ustun('Документ', 30), ustun('Группа', 8), ustun('№ документа', 14), ustun('Выдан', 12), ustun('Действителен до', 13), ustun('Состояние', 16)] });
  const hol = { muddatsiz: 'бессрочно', amalda: 'действует', yaqin: 'истекает ≤30 дн.', otgan: 'ПРОСРОЧЕН' } as const;
  g.sort((p, q) => (ism(k, p.kadrId)?.ism ?? '').localeCompare(ism(k, q.kadrId)?.ism ?? '') || p.tur.localeCompare(q.tur))
    .forEach((x, i) => { const o = ism(k, x.kadrId); v.qator('oddiy', [i + 1, o?.ism ?? `#${x.kadrId}`, b(o?.lavozim), GUVOHNOMA(x.tur)?.ru ?? x.tur, x.guruh, b(x.raqam), sanaRu(x.berilgan), sanaRu(x.amalGacha) ?? '—', hol[muddatHolati(x.amalGacha, k.bugun)]]); });
  if (!g.length) v.qator('oddiy', [null, null, null, null, null, null, null, null, null]);
  return v;
}

export function kengHujjatYoz(tur: KengHujjatTuri, k: KengHujjatKirish): HseNatija {
  const v = varaq(tur, k);
  const yetishmaydi = kengToliqligi(tur, k);
  v.diqqat(yetishmaydi);
  const lav: Partial<Record<ImzoRol, string>> = Object.fromEntries(NOM[tur].imzo);
  v.imzo(imzoTomonlari(NOM[tur].imzo.map(([r]) => r), { pudratchi: k.tashkilot ?? undefined }, lav));
  const { bytes } = rasmiyKitob([v]);
  const nomQism = tur === 'naryad' ? k.naryad?.raqam : tur === 'akt_n1' ? k.hodisa?.raqam : undefined;
  return { bytes, faylNomi: hujjatFaylNomi({ obyekt: k.obyekt ?? undefined, hujjat: nomQism ? `${NOM[tur].fayl}_${nomQism}` : NOM[tur].fayl, davr: k.bugun }), yetishmaydi: yetishmaydi.length };
}
