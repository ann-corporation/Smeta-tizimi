/**
 * quruvchi/sifat-hujjat.ts — rasmiy hujjat shakllari (ruscha) — hujjat dvigateli turlari kirish_nazorat_jurnal, ijro_sxema, geodezik_akt.
 * Sof funksiyalar: yozuvdan jadval (sarlavha, ustunlar, qatorlar, imzolar). Raqam va sana YOZUVDAN olinadi, tizim o'ylab topmaydi;
 * yo'q qiymat — «—» (0 emas). Pul yo'q. Ustunlar tartibi amaldagi shakllarga yaqin (ҚМҚ 3.01.01 / ГОСТ 24297 ma'nosidagi
 * «Журнал входного контроля», ГОСТ Р 51872 ma'nosidagi ijro geodezik hujjatlari) — mutaxassis tekshiruvi talab qilinadi.
 */
import { GEODEZ_TUR_RU, NAZORAT_RU, SERTIFIKAT_RU, type GeodezYozuv, type NazoratYozuv, type SxemaYozuv } from './sifat';

export type RasmiyJadval = { sarlavha: string; qism: string[]; ustunlar: string[]; qatorlar: string[][]; imzolar: Array<{ rol: string; fio: string }> };

const sana = (iso: string | null | undefined): string => (iso && /^\d{4}-\d{2}-\d{2}/.test(iso) ? `${iso.slice(8, 10)}.${iso.slice(5, 7)}.${iso.slice(0, 4)}` : '—');
const m = (x: string | number | null | undefined): string => (x == null || x === '' ? '—' : String(x));

/** Журнал входного контроля материалов: № п/п = jurnal tartibi (sana, id bo'yicha serverda). */
export function kirishJurnalHujjat(p: { obyekt: string; yozuvlar: readonly NazoratYozuv[] }): RasmiyJadval {
  return {
    sarlavha: 'ЖУРНАЛ ВХОДНОГО КОНТРОЛЯ МАТЕРИАЛОВ, ИЗДЕЛИЙ И КОНСТРУКЦИЙ',
    qism: [`Объект: ${m(p.obyekt)}`],
    ustunlar: ['№ п/п', 'Дата поступления', 'Наименование материала', 'Ед. изм.', 'Кол-во', 'Поставщик', 'Сопроводительный документ',
      'Документ о качестве (вид, №, дата, кем выдан, срок)', 'Результат входного контроля', 'Отбор проб (протокол)', 'Дата контроля', 'Проверил'],
    qatorlar: p.yozuvlar.map((y) => [
      String(y.tartib), sana(y.kirimSana), y.nomi, m(y.birligi), m(y.miqdor), m(y.yetkazuvchi),
      y.yetkazuvchiHujjat ? `${y.yetkazuvchiHujjat}${y.yetkazuvchiHujjatSana ? ' от ' + sana(y.yetkazuvchiHujjatSana) : ''}` : '—',
      y.sertifikatRaqam ? [y.sertifikatTuri ? SERTIFIKAT_RU[y.sertifikatTuri] : 'Документ', '№ ' + y.sertifikatRaqam, y.sertifikatSana ? 'от ' + sana(y.sertifikatSana) : '',
        y.sertifikatBergan ?? '', y.sertifikatAmalGacha ? 'действ. до ' + sana(y.sertifikatAmalGacha) : ''].filter(Boolean).join(', ') : '—',
      NAZORAT_RU[y.natija] + (y.izoh ? `: ${y.izoh}` : '') + (y.natija === 'rad' && y.radMiqdor != null ? ` (${y.radMiqdor} ${y.birligi ?? ''})`.trimEnd() : '') + (y.holat === 'qaytarildi' ? '. Возвращено поставщику' : ''),
      y.labNamuna ? (y.labRaqam ? `Протокол № ${y.labRaqam}` : 'Пробы отобраны, протокол ожидается') : '—',
      sana(y.tekshiruvSana), m(y.tekshirdi),
    ]),
    imzolar: [{ rol: 'Ответственный за входной контроль', fio: '' }],
  };
}

/** Исполнительная схема: реквизиты + таблица отклонений (проект / факт / допуск / в допуске). */
export function ijroSxemaHujjat(p: { obyekt: string; ish: string | null; sxema: SxemaYozuv }): RasmiyJadval {
  const s = p.sxema;
  return {
    sarlavha: `ИСПОЛНИТЕЛЬНАЯ СХЕМА${s.raqam ? ' № ' + s.raqam : ''}`,
    qism: [`Объект: ${m(p.obyekt)}`, `Наименование: ${s.nom}`, `Работа: ${m(p.ish)}`, `АОСР: ${s.aosrRaqam ? '№ ' + s.aosrRaqam : '—'}`, `Лист: ${m(s.varaq)}`, `Дата: ${sana(s.sana)}`],
    ustunlar: ['№', 'Контролируемый параметр', 'Ед.', 'Проект', 'Факт', 'Отклонение', 'Допуск', 'В допуске'],
    qatorlar: s.chetlanishlar.map((c, i) => [String(i + 1), c.nom, m(c.birlik), m(c.loyiha), m(c.haqiqiy), m(c.farq),
      c.dopusk_minus == null && c.dopusk_plus == null ? '—' : `−${m(c.dopusk_minus ?? '0')} / +${m(c.dopusk_plus ?? '0')}`,
      c.ichida === true ? 'да' : c.ichida === false ? 'НЕТ' : '—']),
    imzolar: [{ rol: 'Составил', fio: s.chizdi }, { rol: 'Проверил', fio: s.tekshirdi ?? '' }],
  };
}

/** Акт разбивки осей / передачи реперов / исполнительной съёмки: прибор и поверка, таблица точек, подписи из реестра подписантов. */
export function geodezAktHujjat(p: { obyekt: string; ish: string | null; akt: GeodezYozuv }): RasmiyJadval {
  const g = p.akt;
  const reper = g.tur === 'reper';
  return {
    sarlavha: `${GEODEZ_TUR_RU[g.tur].toUpperCase()} № ${g.raqam}`,
    qism: [`Объект: ${m(p.obyekt)}`, `Работа: ${m(p.ish)}`, `Место: ${m(g.joy)}`, `Дата: ${sana(g.sana)}`,
      `Прибор: ${g.asbobNom}${g.asbobRaqam ? ', зав. № ' + g.asbobRaqam : ''}; поверка ${sana(g.asbobTekshiruvSana)}, действительна до ${sana(g.asbobAmalGacha)}`,
      reper ? 'Допуски: не применяются' : `Допуск: в плане ${m(g.dopPlan)} мм, по высоте ${m(g.dopBal)} мм`],
    ustunlar: reper ? ['№', 'Пункт', 'X, м', 'Y, м', 'H, м'] : ['№', 'Пункт', 'X проект', 'Y проект', 'H проект', 'X факт', 'Y факт', 'H факт', 'ΔX, мм', 'ΔY, мм', 'ΔH, мм', 'В плане, мм', 'В допуске'],
    qatorlar: g.nuqtalar.map((n, i) => reper
      ? [String(i + 1), n.nom, m(n.x_l), m(n.y_l), m(n.z_l)]
      : [String(i + 1), n.nom, m(n.x_l), m(n.y_l), m(n.z_l), m(n.x_h), m(n.y_h), m(n.z_h), m(n.dx), m(n.dy), m(n.dz), m(n.plan), n.ichida === true ? 'да' : n.ichida === false ? 'НЕТ' : '—']),
    imzolar: [{ rol: 'Выполнил', fio: g.bajardi }, ...g.imzochilar.map((i) => ({ rol: ROL_RU[i.rol] ?? i.rol, fio: i.topilmadi ? '' : [i.lavozim, i.fio].filter(Boolean).join(' ') }))],
  };
}

const ROL_RU: Record<string, string> = { zakazchik: 'Заказчик', pudratchi: 'Подрядчик', subpudratchi: 'Субподрядчик', texnadzor: 'Технический надзор', loyihachi: 'Авторский надзор (проектировщик)' };
