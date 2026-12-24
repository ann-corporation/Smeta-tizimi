/**
 * Yuk tashish tariflari: yuk turi bo'yicha 1 t·km narxi, masofa pog'onalari va qoidalar. Kompaniya o'zinikini yozadi; yozmasa platforma sukuti ishlaydi (superadmin pultida).
 * Sukut raqam O'YLAB TOPILMAYDI: bo'sh = tarif yo'q. Smetadagi t·km narxi va tugagan reyslar medianasi faqat soni bilan taklif qilinadi — odam «Olish» ni bosadi.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { Plus, X } from 'lucide-react';
import { toast } from '../../umumiy/ui/Toast';
import { MoneyInput } from '../../umumiy/ui/MoneyInput';
import { FmtN } from '../../lib/format';
import { t } from '../../i18n/til';
import { SkeletKartalar } from '../../umumiy/ui/Yuza';
import { yangiOperationId } from '../../api/supabase';
import { NARX_XATO, tarifOlish, tarifSaqlash } from '../../api/t2-yuk-narx';
import { MASHINA_SINF } from '../../lib/yuk-tashish/shipper';
import { PARAM_KALIT, YUK_SINFLARI, type ParamKalit, type TarifAsos, type TarifJavob, type TarifManba, type TarifParams, type TarifQator, type YukSinfi } from '../../lib/yuk-tashish/tizim-narx';

type Q = { id: number; sinf: YukSinfi; mashina: string; km: string; stavka: string; manba: TarifManba; soni: number | null };
const xabar = (c: string) => t(NARX_XATO[c] ?? 'Xatolik yuz berdi. Qayta urining.');
const maydon = 'dz-maydon !px-3';
const sonOl = (s: string): number | null => { const n = Number(s.replace(/\s/g, '').replace(',', '.')); return s.trim() !== '' && Number.isFinite(n) ? n : null; };
/** Qator xatosi (i18n kaliti): bo‘sh narx — xato emas (saqlanmaydi); yozilgan narx 0 dan katta, masofa manfiy emas. */
export function qatorXato(q: { km: string; stavka: string }): string | null {
  if (q.stavka.trim() === '') return null;
  const st = sonOl(q.stavka), km = q.km.trim() === '' ? 0 : sonOl(q.km);
  if (st == null || st <= 0) return 'Narx 0 dan katta son bo‘lsin.';
  return km == null || km < 0 ? 'Masofa 0 yoki undan katta son bo‘lsin.' : null;
}
/** Qoida xatosi: bo‘sh — qoida ishlamaydi; yozilgan bo‘lsa 0 dan katta son. */
export function qoidaXato(v: string): string | null {
  if (v.trim() === '') return null;
  const n = sonOl(v);
  return n == null || n <= 0 ? 'Narx 0 dan katta son bo‘lsin.' : null;
}
let navbatdagi = 1;
const qator = (sinf: YukSinfi, x: Partial<Q> = {}): Q => ({ id: navbatdagi++, sinf, mashina: '', km: '0', stavka: '', manba: 'qolda', soni: null, ...x });

const QOIDALAR: ReadonlyArray<{ k: ParamKalit; nom: string; izoh: string; birlik: string }> = [
  { k: 'min_reys', nom: 'Eng kam reys narxi', izoh: 'Qisqa yo‘lda ham shundan arzon bo‘lmaydi', birlik: 'so‘m' },
  { k: 'min_yuklanish_foiz', nom: 'Eng kam yuklanish', izoh: 'Yengil yuk mashina sig‘imining shu qismi uchun to‘laydi', birlik: '%' },
  { k: 'yaxlit_qadam', nom: 'Narxni yaxlitlash', izoh: 'Masalan, 1000 so‘mgacha', birlik: 'so‘m' },
  { k: 'qaytish_km_narx', nom: 'Bo‘sh qaytish, 1 km', izoh: 'Faqat buyurtmachi tanlasa qo‘shiladi', birlik: 'so‘m' },
  { k: 'yuklash_narx', nom: 'Yuklash va tushirish', izoh: 'Faqat buyurtmachi tanlasa qo‘shiladi', birlik: 'so‘m' },
  { k: 'kutish_soat_narx', nom: 'Kutish, 1 soat', izoh: 'Faqat buyurtmachi tanlasa qo‘shiladi', birlik: 'so‘m' },
];

export default function YukTariflari({ kompaniyaId }: { /** null — platforma sukuti (superadmin). */ kompaniyaId: number | null }) {
  const [d, setD] = useState<TarifJavob | null>(null);
  const [xato, setXato] = useState<string | null>(null);
  const [qatorlar, setQatorlar] = useState<Q[]>([]);
  const [p, setP] = useState<Partial<Record<ParamKalit, string>>>({});
  const [ozgardi, setOzgardi] = useState(false);
  const [band, setBand] = useState(false);
  const op = useRef(yangiOperationId());
  const yukla = useCallback(async () => {
    const r = await tarifOlish(kompaniyaId);
    if (!r.ok) { setXato(r.code); return; }
    const x = r.natija.tarif;
    setXato(null); setD(r.natija); setOzgardi(false);
    setQatorlar((x?.qatorlar ?? []).map((q) => qator(q.sinf, { mashina: q.mashina_sinf ?? '', km: String(q.km_dan), stavka: String(q.stavka_tkm), manba: q.manba, soni: q.manba_soni })));
    setP(Object.fromEntries(Object.entries(x?.params ?? {}).map(([k, v]) => [k, String(v)])));
  }, [kompaniyaId]);
  useEffect(() => { void yukla(); }, [yukla]);

  const tegdi = () => { setOzgardi(true); op.current = yangiOperationId(); };
  const yangila = (id: number, x: Partial<Q>) => { setQatorlar((r) => r.map((q) => (q.id === id ? { ...q, ...x } : q))); tegdi(); };
  const qosh = (q: Q) => { setQatorlar((r) => [...r, q]); tegdi(); };
  const olib = (id: number) => { setQatorlar((r) => r.filter((q) => q.id !== id)); tegdi(); };
  /* Taklifni olish: shu turning umumiy 0 km qatoriga yoziladi, manbasi va soni bilan. */
  const asosOl = (a: TarifAsos) => {
    const bor = qatorlar.find((q) => q.sinf === a.sinf && !q.mashina && Number(q.km) === 0), x = { stavka: String(a.stavka_tkm), manba: a.manba, soni: a.soni };
    if (bor) yangila(bor.id, x); else qosh(qator(a.sinf, x));
  };
  const xatoli = qatorlar.some((q) => qatorXato(q) != null) || Object.values(p).some((v) => qoidaXato(v ?? '') != null);
  const narxsizQator = qatorlar.some((q) => q.stavka.trim() === '');
  const saqla = async () => {
    if (!d || xatoli) return;
    const params: TarifParams = {};
    for (const k of PARAM_KALIT) { const n = sonOl(p[k] ?? ''); if (n != null) params[k] = n; }
    const toliq = qatorlar.filter((q) => q.stavka.trim() !== '').map((q): TarifQator => ({ sinf: q.sinf, mashina_sinf: q.mashina || null, km_dan: sonOl(q.km) ?? 0, stavka_tkm: sonOl(q.stavka) ?? 0, manba: q.manba, manba_soni: q.soni }));
    setBand(true); const r = await tarifSaqlash(kompaniyaId, d.tarif?.versiya ?? 0, params, toliq, op.current); setBand(false);
    if (!r.ok) { toast(xabar(r.code), 'danger'); if (r.code === 'VERSION_CONFLICT') void yukla(); return; }
    op.current = yangiOperationId(); toast(t('Tarif saqlandi. Yangi yuklar shu narxda hisoblanadi, eskilari o‘zgarmaydi.'), 'ok'); void yukla();
  };

  const yozish = d?.yozish === true;
  if (xato && !d) return <section className="dz-karta"><p role="alert" className="dz-matn">{xabar(xato)}</p>{xato === 'NETWORK' && <button type="button" className="dz-btn dz-btn--kichik mt-3" onClick={() => void yukla()}>{t('Qayta urinish')}</button>}</section>;
  if (!d) return <SkeletKartalar matn={t('Yuklanmoqda…')} />;
  return (
    <section className="mx-auto flex w-full max-w-3xl flex-col gap-4 p-4" aria-label={t('Yuk tashish tariflari')}>
      <header>
        <h2 className="dz-katta">{kompaniyaId == null ? t('Yuk tashish: platforma tarifi') : t('Yuk tashish tariflari')}</h2>
        <p className="dz-izoh mt-1">{t('Narx = masofa × tonna × 1 t·km narxi. Hammasi QQS siz.')} {kompaniyaId == null ? t('Kompaniya o‘z tarifini kiritmagan bo‘lsa shu ishlaydi.') : d.platforma ? t('Bo‘sh qoldirilgan yuk turi platforma tarifida hisoblanadi.') : t('Bo‘sh qoldirilgan yuk turi uchun narx hisoblanmaydi.')} {kompaniyaId != null && t('Qat‘iy narxli yukda shu tarif bo‘yicha chiqqan narxni haydovchi ham ko‘radi.')}</p>
      </header>
      {YUK_SINFLARI.map((s) => {
        const oz = qatorlar.filter((q) => q.sinf === s.kod), asos = d.asos.filter((a) => a.sinf === s.kod), pl = kompaniyaId != null ? d.platforma?.qatorlar.find((q) => q.sinf === s.kod && !q.mashina_sinf && q.km_dan === 0) : undefined;
        return (
          <section key={s.kod} aria-label={t(s.nom)} className="dz-karta flex flex-col gap-3">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3"><h3 className="dz-sarlavha">{t(s.nom)}</h3>
              {!oz.length && <span className="dz-izoh">{pl ? <>{t('Platforma')}: <FmtN val={pl.stavka_tkm} kasr={0} /> {t('so‘m')}</> : t('tarif kiritilmagan')}</span>}</div>
            {oz.map((q) => (
              <div key={q.id} className="flex flex-wrap items-center gap-2 text-[14px]">
                <label className="flex items-center gap-1"><input className={`${maydon} !w-[76px]`} inputMode="numeric" disabled={!yozish} aria-label={t('Masofa boshlanishi, km')} value={q.km} onChange={(e) => yangila(q.id, { km: e.target.value })} /> {t('km dan')}</label>
                <label className="flex min-w-[150px] flex-1 items-center gap-1"><MoneyInput className={`${maydon} w-full flex-1`} disabled={!yozish} aria-label={t('1 t·km narxi, so‘m')} placeholder={t('1 t·km narxi')} value={q.stavka} onValueChange={(v) => yangila(q.id, { stavka: v, manba: 'qolda', soni: null })} /> {t('so‘m')}</label>
                <div className="flex min-w-[240px] flex-1 items-center gap-2 sm:max-w-[270px]"><select className={maydon} disabled={!yozish} aria-label={t('Mashina')} value={q.mashina} onChange={(e) => yangila(q.id, { mashina: e.target.value })}><option value="">{t('Har qanday mashina')}</option>{MASHINA_SINF.map((m) => <option key={m.kod} value={m.kod}>{t(m.nom)}</option>)}</select>
                {yozish && <button type="button" className="dz-btn dz-btn--doira dz-btn--kichik" aria-label={t('Qatorni olib tashlash')} onClick={() => olib(q.id)}><X /></button>}</div>
                {qatorXato(q) && <span role="alert" className="basis-full text-[13px] text-danger">{t(qatorXato(q)!)}</span>}
                {q.manba !== 'qolda' && <span className="dz-izoh basis-full">{q.manba === 'smeta' ? t('Manba: smetalardagi t·km narxi') : t('Manba: tugagan reyslar')}{q.soni != null ? ` · ${t('{n} ta', { n: q.soni })}` : ''}</span>}
              </div>
            ))}
            {yozish && asos.map((a) => (
              <div key={a.manba + a.doira} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-surface-2 px-4 py-2 text-[14px]">
                <span>{a.manba === 'smeta' ? (a.doira === 'kompaniya' ? t('Smetalaringizdagi o‘rtacha t·km narxi') : t('Smetalardagi o‘rtacha t·km narxi')) : a.doira === 'kompaniya' ? t('Tugagan reyslaringizda o‘rtacha') : t('Tugagan reyslarda o‘rtacha')}: <b><FmtN val={a.stavka_tkm} kasr={0} /></b> {t('so‘m')} ({t('{n} ta', { n: a.soni })})</span>
                <button type="button" className="dz-btn dz-btn--kichik dz-btn--yumshoq" onClick={() => asosOl(a)}>{t('Olish')}</button></div>
            ))}
            {yozish && <button type="button" className="dz-havola self-start" onClick={() => qosh(qator(s.kod, oz.length ? { km: '' } : {}))}><Plus /> {oz.length ? t('Boshqa masofa yoki mashina uchun') : t('Narx kiritish')}</button>}
          </section>
        );
      })}
      <section className="dz-karta flex flex-col gap-3" aria-label={t('Qoidalar')}>
        <h3 className="dz-sarlavha">{t('Qoidalar')}</h3>
        <p className="dz-izoh">{t('Bo‘sh qoldirilsa, shu qoida ishlamaydi.')}</p>
        {QOIDALAR.map((q) => (
          <label key={q.k} className="flex flex-wrap items-center justify-between gap-x-3 text-[15px]"><span className="min-w-0 flex-1">{t(q.nom)}<span className="dz-izoh block">{t(q.izoh)}</span></span>
            <span className="flex items-center gap-1"><MoneyInput className={`${maydon} !w-32`} disabled={!yozish} value={p[q.k] ?? ''} onValueChange={(v) => { setP({ ...p, [q.k]: v }); tegdi(); }} /><span className="w-9">{t(q.birlik)}</span></span>{qoidaXato(p[q.k] ?? '') && <span role="alert" className="basis-full text-[13px] text-danger">{t(qoidaXato(p[q.k] ?? '')!)}</span>}</label>
        ))}
        <details className="dz-ochiladi"><summary>{t('Yengil yuk: 1 m³ kamida necha tonna hisoblanadi')}</summary>
          <div className="flex flex-col gap-2">{YUK_SINFLARI.map((s) => { const k = `m3_${s.kod}` as const; return (
            <label key={k} className="flex items-center justify-between gap-2"><span className="min-w-0">{t(s.nom)}</span><span className="flex items-center gap-1"><input className={`${maydon} !w-24`} inputMode="decimal" disabled={!yozish} value={p[k] ?? ''} onChange={(e) => { setP({ ...p, [k]: e.target.value }); tegdi(); }} /><span className="w-9">{t('t')}</span></span></label>); })}{YUK_SINFLARI.some((s) => qoidaXato(p[`m3_${s.kod}` as const] ?? '')) && <p role="alert" className="m-0 text-[13px] text-danger">{t('Narx 0 dan katta son bo‘lsin.')}</p>}</div></details>
      </section>
      <footer className="dz-pastki"><div className="dz-pastki__qator">
        <span className="dz-izoh" aria-live="polite">{!yozish ? t('Faqat ko‘rish: tarifni ta’minotni tasdiqlaydigan xodim o‘zgartiradi.') : xatoli ? t('Qizil belgilangan sonlarni tuzating — keyin saqlanadi.') : ozgardi && narxsizQator ? t('Narxi bo‘sh qator saqlanmaydi.') : d.tarif ? `${t('Versiya')} ${d.tarif.versiya}` : t('Hali saqlanmagan')}</span>
        {yozish && <button type="button" className="dz-btn dz-btn--asosiy" disabled={!ozgardi || band || xatoli} onClick={() => void saqla()}>{band ? t('Saqlanmoqda…') : t('Saqlash')}</button>}
      </div></footer>
    </section>
  );
}
