/**
 * Boshqaruv → Obuna: tariflar ro'yxati va bitta tarifning BARCHA parametri (egasi 18.12: «har bir tarif uchun qanaqa parametrli bo'lishini
 * o'sha yerdan tahrirlab to'g'irlay oladigan»). Hammasi bitta amalda saqlanadi (`obuna_tarif_saqla`). Bo'sh kiritish = noma'lum, 0 emas.
 */
import { useState } from 'react';
import { boshqaruvYoz, type BObunaReja, type BObunaYukNarx } from '../../../api/t2-boshqaruv';
import { yangiOperationId } from '../../../api/supabase';
import { toast } from '../../../umumiy/ui/Toast';
import { t } from '../../../i18n/til';

type Ulchov = BObunaYukNarx['ulchov'];
type Limit = { limit_5soat: number | null; limit_hafta: number | null };
type YukQ = { ulchov: Ulchov; kvota: string; qadam: string; qadam_usd: string };
type Qoralama = {
  kod: string; daraja: 'shaxsiy' | 'kompaniya'; nom: string; tavsif: string; imkoniyatlar: string;
  oylik_usd: string; yillik_usd: string; limit_5soat: string; limit_hafta: string; tartib: string; narx_belgilandi: boolean; faol: boolean; yuk: YukQ[];
};
const ULCHOVLAR: Ulchov[] = ['azo', 'obyekt', 'disk_mb', 'sarf'];
const ulchovNomi = (u: Ulchov) => ({ azo: t('A’zolar'), obyekt: t('Obyektlar'), disk_mb: t('Disk, MB'), sarf: t('Oylik sarf, token') })[u];
const m = (x: number | null | undefined) => (x == null ? '' : String(x));
const son = (x: number | null | undefined) => (x == null ? '—' : Number(x).toLocaleString('ru-RU'));
const kirit = 'w-full rounded-md border border-border bg-surface px-2 py-1.5 text-[13px] text-text outline-none focus:border-accent';

function qoralama(r: BObunaReja | null, yuk: BObunaYukNarx[]): Qoralama {
  return {
    kod: r?.kod ?? '', daraja: r?.daraja ?? 'shaxsiy', nom: r?.nom ?? '', tavsif: r?.tavsif ?? '', imkoniyatlar: (r?.imkoniyatlar ?? []).join('\n'),
    oylik_usd: m(r?.oylik_usd), yillik_usd: m(r?.yillik_usd), limit_5soat: m(r?.limit_5soat), limit_hafta: m(r?.limit_hafta), tartib: m(r?.tartib),
    narx_belgilandi: r?.narx_belgilandi === true, faol: r?.faol ?? true,
    yuk: ULCHOVLAR.map((u) => { const y = yuk.find((x) => x.reja_kod === r?.kod && x.ulchov === u); return { ulchov: u, kvota: m(y?.kvota), qadam: m(y?.qadam), qadam_usd: m(y?.qadam_usd) }; }),
  };
}
/** '' → null; noto'g'ri yoki manfiy → undefined (xato). */
function sonYoki(s: string): number | null | undefined {
  const x = s.trim().replace(/\s/g, '').replace(',', '.');
  if (x === '') return null;
  const n = Number(x);
  return Number.isFinite(n) && n >= 0 ? n : undefined;
}

function Maydon({ yorliq, qiymat, yoz, joy, izoh }: { yorliq: string; qiymat: string; yoz: (v: string) => void; joy?: string; izoh?: string }) {
  return (
    <label className="flex flex-col gap-1 text-[12px] text-text-dim">{yorliq}
      <input aria-label={yorliq} inputMode="decimal" className={kirit} value={qiymat} placeholder={joy} onChange={(e) => yoz(e.target.value)} />
      {izoh && <span className="text-[11px] text-text-mute">{izoh}</span>}
    </label>
  );
}

function Forma({ r, yuk, lim, yop, yangila }: { r: BObunaReja | null; yuk: BObunaYukNarx[]; lim?: Limit; yop: () => void; yangila: () => void }) {
  const [q, setQ] = useState<Qoralama>(() => qoralama(r, yuk));
  const [band, setBand] = useState(false);
  const [xato, setXato] = useState<string | null>(null);
  const set = <K extends keyof Qoralama>(k: K, v: Qoralama[K]) => setQ((o) => ({ ...o, [k]: v }));
  const yukSet = (u: Ulchov, k: 'kvota' | 'qadam' | 'qadam_usd', v: string) => setQ((o) => ({ ...o, yuk: o.yuk.map((x) => (x.ulchov === u ? { ...x, [k]: v } : x)) }));
  const saqla = async () => {
    const [oy, yil, l5, lh, tartib] = [q.oylik_usd, q.yillik_usd, q.limit_5soat, q.limit_hafta, q.tartib].map(sonYoki);
    // Butunlay bo'sh yuk qatori yuborilmaydi; yarim to'ldirilgani — xato.
    const yukQ = q.daraja === 'kompaniya' ? q.yuk.filter((x) => x.kvota.trim() || x.qadam.trim() || x.qadam_usd.trim())
      .map((x) => ({ ulchov: x.ulchov, kvota: sonYoki(x.kvota), qadam: sonYoki(x.qadam), qadam_usd: sonYoki(x.qadam_usd) })) : [];
    if (!/^[a-z][a-z0-9_]{1,30}$/.test(q.kod)) { setXato(t('Tarif kodi kichik lotin harfi, raqam va _ dan iborat bo‘lsin.')); return; }
    if (!q.nom.trim()) { setXato(t('Tarif nomini yozing.')); return; }
    if ([oy, yil, l5, lh, tartib].some((x) => x === undefined)) { setXato(t('Narx va limit manfiy bo‘lmagan son bo‘lsin yoki bo‘sh qolsin.')); return; }
    if (l5 != null && lh != null && l5 > lh) { setXato(t('5 soatlik limit haftalikdan katta bo‘lmaydi.')); return; }
    if (yukQ.some((x) => x.kvota == null || x.qadam == null || x.qadam === 0 || x.qadam_usd == null)) { setXato(t('Yuklama qatorini to‘liq to‘ldiring yoki butunlay bo‘sh qoldiring.')); return; }
    setXato(null); setBand(true);
    const x = await boshqaruvYoz('obuna_tarif_saqla', {
      kod: q.kod, yangi: r == null, daraja: q.daraja, nom: q.nom.trim(), tavsif: q.tavsif.trim() || null, oylik_usd: oy, yillik_usd: yil, limit_5soat: l5, limit_hafta: lh,
      tartib, narx_belgilandi: q.narx_belgilandi, faol: q.faol, imkoniyatlar: q.imkoniyatlar.split('\n').map((s) => s.trim()).filter(Boolean), yuk: yukQ, operation_id: yangiOperationId(),
    });
    setBand(false);
    if (!x.ok) { setXato(x.xabar); return; }
    toast(x.xabar, 'ok'); yop(); yangila();
  };
  return (
    <form className="mt-3 space-y-4 border-t border-border pt-3" data-testid="tarif-forma" onSubmit={(e) => { e.preventDefault(); void saqla(); }}>
      <div className="grid gap-3 sm:grid-cols-2">
        {r == null && (
          <>
            <label className="flex flex-col gap-1 text-[12px] text-text-dim">{t('Tarif kodi')}
              <input aria-label={t('Tarif kodi')} className={kirit} value={q.kod} onChange={(e) => set('kod', e.target.value.trim())} />
              <span className="text-[11px] text-text-mute">{t('Keyin o‘zgarmaydi.')}</span></label>
            <label className="flex flex-col gap-1 text-[12px] text-text-dim">{t('Kim uchun')}
              <select aria-label={t('Kim uchun')} className={kirit} value={q.daraja} onChange={(e) => set('daraja', e.target.value as Qoralama['daraja'])}>
                <option value="shaxsiy">{t('Foydalanuvchi')}</option><option value="kompaniya">{t('Kompaniya')}</option>
              </select></label>
          </>
        )}
        <label className="flex flex-col gap-1 text-[12px] text-text-dim">{t('Tarif nomi')}
          <input aria-label={t('Tarif nomi')} className={kirit} maxLength={80} value={q.nom} onChange={(e) => set('nom', e.target.value)} /></label>
        <label className="flex flex-col gap-1 text-[12px] text-text-dim">{t('Qisqa tavsif')}
          <input aria-label={t('Qisqa tavsif')} className={kirit} maxLength={300} value={q.tavsif} onChange={(e) => set('tavsif', e.target.value)} /></label>
        <label className="flex flex-col gap-1 text-[12px] text-text-dim sm:col-span-2">{t('Imkoniyatlar (har qatorda bittadan)')}
          <textarea aria-label={t('Imkoniyatlar (har qatorda bittadan)')} rows={3} className={kirit} value={q.imkoniyatlar} onChange={(e) => set('imkoniyatlar', e.target.value)} /></label>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Maydon yorliq={t('Oylik, USD')} qiymat={q.oylik_usd} yoz={(v) => set('oylik_usd', v)} izoh={t('QQS siz')} />
        <Maydon yorliq={t('Yillik, USD')} qiymat={q.yillik_usd} yoz={(v) => set('yillik_usd', v)} izoh={t('Bo‘sh — 20% chegirma bilan')} />
        <Maydon yorliq={t('5 soatlik limit (token)')} qiymat={q.limit_5soat} yoz={(v) => set('limit_5soat', v)} joy={m(lim?.limit_5soat)} />
        <Maydon yorliq={t('Haftalik limit (token)')} qiymat={q.limit_hafta} yoz={(v) => set('limit_hafta', v)} joy={m(lim?.limit_hafta)} izoh={t('Bo‘sh — narxdan hisoblanadi')} />
        <Maydon yorliq={t('Ro‘yxatdagi o‘rni')} qiymat={q.tartib} yoz={(v) => set('tartib', v)} />
      </div>
      {q.daraja === 'kompaniya' && (
        <fieldset className="overflow-x-auto" data-testid="tarif-yuk">
          <legend className="mb-1 text-[12px] font-semibold text-text">{t('Narxga kiradigan miqdor va ortig‘i uchun to‘lov')}</legend>
          <table className="w-full text-[12px]"><thead><tr className="text-left text-text-dim">
            <th className="p-1" /><th className="p-1">{t('Narxga kiradi')}</th><th className="p-1">{t('Ortiqcha: har nechta')}</th><th className="p-1">{t('Ortiqcha narxi, USD')}</th>
          </tr></thead><tbody>
            {q.yuk.map((y) => (
              <tr key={y.ulchov}>
                <td className="whitespace-nowrap p-1 text-text">{ulchovNomi(y.ulchov)}</td>
                {(['kvota', 'qadam', 'qadam_usd'] as const).map((k) => (
                  <td key={k} className="p-1"><input aria-label={`${ulchovNomi(y.ulchov)}: ${k === 'kvota' ? t('Narxga kiradi') : k === 'qadam' ? t('Ortiqcha: har nechta') : t('Ortiqcha narxi, USD')}`}
                    inputMode="decimal" className={`${kirit} min-w-20`} value={y[k]} onChange={(e) => yukSet(y.ulchov, k, e.target.value)} /></td>
                ))}
              </tr>
            ))}
          </tbody></table>
        </fieldset>
      )}
      <div className="flex flex-wrap gap-4 text-[13px] text-text">
        <label className="flex items-center gap-2"><input type="checkbox" checked={q.narx_belgilandi} onChange={(e) => set('narx_belgilandi', e.target.checked)} />{t('Sotuvda')}</label>
        <label className="flex items-center gap-2"><input type="checkbox" checked={q.faol} onChange={(e) => set('faol', e.target.checked)} />{t('Ro‘yxatda ko‘rinadi')}</label>
      </div>
      {r && <p className="text-[12px] text-text-mute">{t('Yangi limit shu tarifdagi hozirgi obunachilarga ham darhol ta’sir qiladi.')}</p>}
      {xato && <p role="alert" className="fz-note fz-note--danger text-[12px]">{xato}</p>}
      <div className="flex gap-2">
        <button type="submit" className="fz-btn fz-btn--primary fz-btn--sm" disabled={band}>{t('Saqlash')}</button>
        <button type="button" className="fz-btn fz-btn--sm" disabled={band} onClick={yop}>{t('Bekor qilish')}</button>
      </div>
    </form>
  );
}

export function TarifTahrir({ rejalar, yuk, limitlar, yangila }: { rejalar: BObunaReja[]; yuk: BObunaYukNarx[]; limitlar: ({ kod: string } & Limit)[]; yangila: () => void }) {
  const [ochiq, setOchiq] = useState<string | null>(null);   // tarif kodi yoki '+' (yangi)
  return (
    <section className="fz-card p-3" aria-label={t('Tariflar')} data-testid="tarif-tahrir">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-[14px] font-semibold text-text">{t('Tariflar')}</h2>
        <button type="button" className="fz-btn fz-btn--sm" onClick={() => setOchiq('+')}>{t('Yangi tarif')}</button>
      </div>
      {ochiq === '+' && <Forma r={null} yuk={yuk} yop={() => setOchiq(null)} yangila={yangila} />}
      <ul className="mt-2 divide-y divide-border/60">
        {rejalar.map((r) => {
          const lim = limitlar.find((x) => x.kod === r.kod);
          return (
            <li key={r.kod} className="py-3" data-testid={`tarif-${r.kod}`}>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                <div className="min-w-40 flex-1">
                  <div className={`text-[13px] font-semibold ${r.faol ? 'text-text' : 'text-text-mute'}`}>{r.nom}</div>
                  <div className="text-[11px] text-text-mute">{r.daraja === 'kompaniya' ? t('Kompaniya') : t('Foydalanuvchi')} · {!r.faol ? t('Yashirin') : r.narx_belgilandi ? t('Sotuvda') : t('Sotilmaydi')}</div>
                </div>
                <div className="text-[12px] text-text-dim">{t('{n} USD / oy', { n: son(r.oylik_usd) })}</div>
                <div className="text-[12px] text-text-dim">{t('5 soat: {a} · hafta: {b} token', { a: son(lim?.limit_5soat ?? r.limit_5soat), b: son(lim?.limit_hafta ?? r.limit_hafta) })}</div>
                <button type="button" className="fz-btn fz-btn--sm" aria-expanded={ochiq === r.kod} aria-label={`${t('Tahrirlash')}: ${r.nom}`} onClick={() => setOchiq(ochiq === r.kod ? null : r.kod)}>{t('Tahrirlash')}</button>
              </div>
              {ochiq === r.kod && <Forma r={r} yuk={yuk} lim={lim} yop={() => setOchiq(null)} yangila={yangila} />}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
