/**
 * quruvchi/geodezist-hujjat.ts — ruscha rasmiy ko'rinish: hajm vedomosti (kvadratlar, kesimlar, qatlam) va cho'kish vedomosti. Sof funksiyalar, `RasmiyJadval` (sifat-hujjat.ts).
 * JAMI har doim serverda hisoblangan qiymat; kataklar va kesimlar shu hisobning yoyilmasi. Yo'q qiymat — «—» (0 emas). Shakl nomeri yozilmaydi:
 * bu ichki vedomost, davlat shakli emas. Pul yo'q.
 */
import type { RasmiyJadval } from './sifat-hujjat';
import { kesimYuzasi, piketMatni, setkaKataklari, sonOqi, tugunNomi, type HajmYozuv, type Kiritma } from './geodezist-hajm';
import type { Chokish } from './geodezist-chokish';

const sana = (iso: string | null | undefined): string => (iso ? `${iso.slice(8, 10)}.${iso.slice(5, 7)}.${iso.slice(0, 4)}` : '—');
const n = (x: number | null | undefined, xona = 3): string => (x == null || !Number.isFinite(x) ? '—' : (Math.round(x * 10 ** xona) / 10 ** xona).toLocaleString('ru-RU', { maximumFractionDigits: xona }));
const v = (x: string): string => (x.trim() === '' ? '—' : x.trim().replace('.', ','));
const SIRT = { haqiqiy: 'фактическая', loyiha: 'проектная' } as const;

export function hajmHujjat(p: { obyekt: string; h: HajmYozuv; kiritma: Kiritma }): RasmiyJadval {
  const { h, kiritma: k } = p; let ustunlar: string[]; let qatorlar: string[][]; let usul: string;
  if (k.usul === 'setka') {
    const kat = setkaKataklari(k); const ish = (i: number) => { const t = k.tugunlar[i]; const a = sonOqi(t.z1), b = sonOqi(t.z2); return t.tashqi || a == null || b == null ? '—' : n(b - a); };
    usul = `Метод квадратов, сетка ${v(k.a)} × ${v(k.b)} м`; ustunlar = ['№ фигуры', 'Узлы', 'Рабочие отметки, м', 'Выемка, м³', 'Насыпь, м³'];
    qatorlar = kat.flatMap((x, m) => { if (!x) return []; const j = Math.floor(m / (k.ustun - 1)), i = m % (k.ustun - 1); const u = [j * k.ustun + i, j * k.ustun + i + 1, (j + 1) * k.ustun + i, (j + 1) * k.ustun + i + 1].filter((z) => !k.tugunlar[z].tashqi);
      return [[String(m + 1), u.map((z) => tugunNomi(z, k.ustun)).join('; '), u.map(ish).join('; '), n(x.kesish), n(x.tokish)]]; });
  } else if (k.usul === 'kesim') {
    usul = 'Метод поперечных сечений (по средней площади)'; ustunlar = ['Пикет', 'Площадь выемки, м²', 'Площадь насыпи, м²', 'Расстояние, м', 'Выемка, м³', 'Насыпь, м³'];
    let old: { pk: number; f: [number, number] } | null = null;
    qatorlar = k.kesimlar.map((x) => {
      const pk = sonOqi(x.pk) ?? NaN; const y = x.nuqtalar.length ? kesimYuzasi(x.nuqtalar) : ([sonOqi(x.f_kesish) ?? NaN, sonOqi(x.f_tokish) ?? NaN] as [number, number]); const f: [number, number] = typeof y === 'string' ? [NaN, NaN] : y;
      const L = old ? pk - old.pk : null; const r = [piketMatni(pk), n(f[0]), n(f[1]), n(L, 2), L == null ? '—' : n(((old!.f[0] + f[0]) / 2) * L), L == null ? '—' : n(((old!.f[1] + f[1]) / 2) * L)]; old = { pk, f }; return r;
    });
  } else if (k.usul === 'qatlam') {
    usul = `Площадь × средняя толщина слоя; средняя толщина ${n(Number(h.hisob.ortacha_mm ?? NaN), 1)} мм, проектная ${k.loyiha_mm ? v(k.loyiha_mm) : '—'} мм`; ustunlar = ['№', 'Точка', 'Отметка низа, м', 'Отметка верха, м', 'Толщина, мм'];
    qatorlar = k.nuqtalar.map((x, i) => { const mm = sonOqi(x.h_mm), a = sonOqi(x.z1), b = sonOqi(x.z2); return [String(i + 1), v(x.nom), v(x.z1), v(x.z2), n(mm ?? (a != null && b != null ? (b - a) * 1000 : null), 1)]; });
  } else { usul = `Расчёт в программе ${k.dastur}; файл: ${h.fayl ?? '—'}`; ustunlar = ['Показатель', 'Значение']; qatorlar = [['Выемка, м³', n(h.kesish)], ['Насыпь, м³', n(h.tokish)], ['Площадь, м²', n(h.maydon)]]; }
  if (k.usul === 'setka') qatorlar.push(['Итого', '', '', n(h.kesish), n(h.tokish)]);
  if (k.usul === 'kesim') qatorlar.push(['Итого', '', '', '', n(h.kesish), n(h.tokish)]);
  if (k.usul === 'qatlam') qatorlar.push(['Итого', `площадь ${n(h.maydon)} м²`, '', '', `${n(h.tokish)} м³`]);
  return {
    sarlavha: `ВЕДОМОСТЬ ПОДСЧЁТА ОБЪЁМОВ ПО ДАННЫМ СЪЁМКИ № ${h.raqam}`,
    qism: [`Объект: ${p.obyekt}`, `Участок: ${h.joy}`, `Дата съёмки: ${sana(h.sana)}; предыдущая съёмка: ${sana(h.oldingiSana)}`, `Поверхности: исходная ${SIRT[h.sirt1]}, конечная ${SIRT[h.sirt2]}`, usul,
      `Прибор: ${h.asbobNom}${h.asbobRaqam ? ', зав. № ' + h.asbobRaqam : ''}; поверка ${sana(h.asbobTekshiruv)}, действительна до ${sana(h.asbobAmal)}`],
    ustunlar, qatorlar, imzolar: [{ rol: 'Выполнил', fio: h.bajardi }, { rol: 'Проверил', fio: '' }],
  };
}

/** Ведомость осадок: har sikl uchun otmetka va birinchi sikldan boshlab cho'kish (musbat — cho'kish). */
export function chokishHujjat(p: { obyekt: string; c: Chokish }): RasmiyJadval {
  const s = p.c.sikllar.filter((x) => !x.bekor); const oxirgi = s.at(-1);
  return {
    sarlavha: 'ВЕДОМОСТЬ ОСАДОК МАРОК',
    qism: [`Объект: ${p.obyekt}`, `Циклов: ${s.length}; первый ${sana(s[0]?.sana)}, последний ${sana(oxirgi?.sana)}`, `Исходный репер: ${oxirgi?.reper ?? '—'}`,
      oxirgi ? `Прибор: ${oxirgi.asbobNom}${oxirgi.asbobRaqam ? ', зав. № ' + oxirgi.asbobRaqam : ''}; поверка ${sana(oxirgi.asbobTekshiruv)}, действительна до ${sana(oxirgi.asbobAmal)}` : 'Прибор: —', 'S — осадка от первого цикла, мм (со знаком «−» подъём)'],
    ustunlar: ['Марка', 'Место', ...s.flatMap((x, i) => [`${i + 1}: ${sana(x.sana)}${x.yuklama ? ` (${x.yuklama})` : ''}, H, м`, 'S, мм']), 'Предельная по проекту, мм'],
    qatorlar: p.c.markalar.map((m) => [m.nom + (m.holat === 'yoqolgan' ? ` (утрачена ${sana(m.holatSana)})` : ''), m.joy ?? '—',
      ...s.flatMap((x) => { const q = m.nuqtalar.find((z) => z.sana === x.sana); return q ? [n(q.h, 4), n(q.mm, 1)] : ['—', '—']; }), m.chegaraMm == null ? '—' : `${n(m.chegaraMm, 1)} (${m.chegaraManba})`]),
    imzolar: [{ rol: 'Выполнил', fio: oxirgi?.bajardi ?? '' }, { rol: 'Проверил', fio: '' }],
  };
}
