/**
 * NarxIndekslari.tsx — NARX-DINAMIKA-F3: kompaniya narx o'zgarish indekslari (qo'lda + CSV import).
 * O'zbekistonda rasmiy indeks bor-yo'qligi NOMA'LUM (doc §2): indekslarni kompaniya kiritadi, HAR BIRI manbasi bilan belgilanadi
 * (rasmiy — hujjat havolasi bilan | ichki | boshqa). Koeffitsient hisobi — faqat bazada (_t2_narx_indeks_koef_v1); bu sahifa hisoblamaydi.
 * koef = davr darajasining baza davr darajasiga NISBATI (1,085 = +8,5%; 100 bazali emas). Indeks yo'q davr uchun taxminiy narx berilmaydi.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Ban, FileUp, Plus } from 'lucide-react';
import { t } from '../../i18n/til';
import { Sahifa } from '../../umumiy/ui/Sahifa';
import { toast } from '../../umumiy/ui/Toast';
import { tasdiqSora } from '../../umumiy/ui/Tasdiq';
import { useKompaniya } from '../../umumiy/kontekst/KompaniyaKontekst';
import { narxIndeksBekor, narxIndeksYoz, narxIndekslariOl, type IndeksYozuv } from '../../api/t2-narx-indeks';
import { davrOqi, indeksCsvTahlil, koefOqi, type IndeksManbaTur, type IndeksQator, type IndeksXato } from '../../lib/narx-indeks/indeks-csv';
import { narxXatoMatni } from '../../lib/narx-indeks/indeks-xato';

const MANBA_NOMI: Record<IndeksManbaTur, () => string> = {
  rasmiy: () => t('Rasmiy (hujjat bilan)'), ichki: () => t('Ichki (kompaniya hisobi)'), boshqa: () => t('Boshqa manba'),
};
const CSV_NAMUNA = ['kat', 'davr', 'baza_davr', 'koef', 'manba_tur', 'manba_matn'].join(';');
const oyKorinish = (d: string) => `${d.slice(5, 7)}.${d.slice(0, 4)}`;
const davrKorinish = (r: IndeksYozuv) => {
  const oylar = (Date.UTC(+r.davr_tugash.slice(0, 4), +r.davr_tugash.slice(5, 7) - 1) - Date.UTC(+r.davr.slice(0, 4), +r.davr.slice(5, 7) - 1)) / (28 * 864e5);
  return oylar > 2 ? `${t('chorak')} ${oyKorinish(r.davr)}` : oyKorinish(r.davr);
};

export default function NarxIndekslari() {
  const { joriyId } = useKompaniya();
  const [qatorlar, setQatorlar] = useState<IndeksYozuv[] | null>(null);
  const [xato, setXato] = useState<string | null>(null);
  const [band, setBand] = useState(false);
  const [forma, setForma] = useState({ kat: '', hudud: '', davr: '', baza_davr: '', koef: '', manba_tur: 'ichki' as IndeksManbaTur, manba_matn: '', hujjat_ref: '' });
  const [formaXato, setFormaXato] = useState<string | null>(null);
  const [csvMatn, setCsvMatn] = useState('');
  const [csv, setCsv] = useState<{ qatorlar: IndeksQator[]; xatolar: IndeksXato[] } | null>(null);

  const yukla = useCallback(async () => {
    if (!joriyId) return;
    const r = await narxIndekslariOl(joriyId);
    if (r.ok) { setQatorlar(r.natija.qatorlar); setXato(null); } else { setQatorlar(null); setXato(narxXatoMatni({ error: r.error })); }
  }, [joriyId]);
  useEffect(() => { void yukla(); }, [yukla]);

  const faol = useMemo(() => (qatorlar ?? []).filter((r) => r.holat === 'faol'), [qatorlar]);

  async function qoshish(e: React.FormEvent) {
    e.preventDefault();
    if (!joriyId || band) return;
    const davr = davrOqi(forma.davr); const baza = davrOqi(forma.baza_davr); const koef = koefOqi(forma.koef);
    if (!forma.kat.trim()) return setFormaXato(t('Resurs kategoriyasi kerak (masalan МАТ).'));
    if (!davr) return setFormaXato(t('Davr notoʻgʻri (YYYY-MM, YYYY-MM-DD, DD.MM.YYYY yoki YYYY-Q1).'));
    if (!baza) return setFormaXato(t('Baza davr notoʻgʻri.'));
    if (koef == null) return setFormaXato(t('Koeffitsient 0 dan katta va 100 dan oshmagan nisbat boʻlishi kerak (100 bazali emas).'));
    if (forma.manba_matn.trim().length < 3) return setFormaXato(t('Manba matni majburiy (3–300 belgi).'));
    if (forma.manba_tur === 'rasmiy' && !forma.hujjat_ref.trim()) return setFormaXato(t('Rasmiy indeks uchun hujjat havolasi majburiy.'));
    setFormaXato(null); setBand(true);
    const r = await narxIndeksYoz(joriyId, [{ kat: forma.kat.trim().toUpperCase(), hudud: forma.hudud.trim(), davr: davr.davr, davr_tur: davr.tur, baza_davr: baza.davr, koef,
      manba_tur: forma.manba_tur, manba_matn: forma.manba_matn.trim(), hujjat_ref: forma.hujjat_ref.trim() }]);
    setBand(false);
    if (!r.ok) return setFormaXato(narxXatoMatni(r));
    toast(t('Indeks saqlandi'), 'ok');
    setForma((f) => ({ ...f, davr: '', koef: '' }));
    await yukla();
  }

  /* CSV fayl yuklanmaydi (R2 ga saqlanmaydi): matn Excel/CSV dan nusxalanib qo'yiladi va brauzerda tahlil qilinadi. */
  function csvTekshir() {
    setCsv(indeksCsvTahlil(csvMatn, { manba_tur: forma.manba_tur, manba_matn: forma.manba_matn, hujjat_ref: forma.hujjat_ref }));
  }
  async function csvYoz() {
    if (!joriyId || !csv || csv.xatolar.length || !csv.qatorlar.length || band) return;
    setBand(true);
    const r = await narxIndeksYoz(joriyId, csv.qatorlar);
    setBand(false);
    if (!r.ok) { toast(narxXatoMatni(r), 'danger'); return; }
    toast(t('{n} ta indeks qatori saqlandi', { n: csv.qatorlar.length }), 'ok');
    setCsv(null); setCsvMatn('');
    await yukla();
  }

  async function bekor(r: IndeksYozuv) {
    if (!joriyId || band) return;
    if (!(await tasdiqSora({ sarlavha: t('Indeksni bekor qilish'), matn: t('{kat} · {davr} indeksi bekor qilinsinmi? Shu davrga tayanuvchi taxminiy narx yoʻqoladi.', { kat: r.kat, davr: davrKorinish(r) }), tasdiqMatni: t('Bekor qilish'), xavfli: true }))) return;
    setBand(true);
    const x = await narxIndeksBekor({ kompaniyaId: joriyId, id: r.id, versiya: r.versiya });
    setBand(false);
    if (!x.ok) { toast(narxXatoMatni(x), 'danger'); return; }
    await yukla();
  }

  const maydon = (nom: keyof typeof forma, yorliq: string, kenglik = '', ph = '') => (
    <label className={`flex flex-col gap-0.5 text-[11px] text-text-mute ${kenglik}`}>{yorliq}
      <input value={forma[nom]} placeholder={ph} onChange={(e) => setForma((f) => ({ ...f, [nom]: e.target.value }))}
        className="rounded border border-border bg-surface px-1.5 py-1 text-[12.5px] text-text" />
    </label>
  );

  return (
    <Sahifa sarlavha={t('Narx indekslari')} tavsif={t('Resurs narxlarining oʻzgarish koeffitsientlari (kompaniya kiritadi). Rasmiy indeks mavjudligi tasdiqlanmagan — har bir qator manbasi bilan belgilanadi; indeks yoʻq davr uchun taxminiy narx berilmaydi.')}>
      <div className="space-y-3 text-[12.5px]">
        <form onSubmit={(e) => void qoshish(e)} className="fz-panel" aria-label={t('Indeks qoʻshish')}>
          <p className="fz-panel__h mb-1.5">{t('Indeks qoʻshish')}</p>
          <div className="flex flex-wrap items-end gap-2">
            {maydon('kat', t('Kategoriya'), 'w-24', 'МАТ')}
            {maydon('hudud', t('Hudud (boʻsh = umumiy)'), 'w-36')}
            {maydon('davr', t('Davr'), 'w-28', '2026-03')}
            {maydon('baza_davr', t('Baza davr'), 'w-28', '2025-01')}
            {maydon('koef', t('Koeffitsient'), 'w-24', '1,085')}
            <label className="flex flex-col gap-0.5 text-[11px] text-text-mute">{t('Manba turi')}
              <select value={forma.manba_tur} onChange={(e) => setForma((f) => ({ ...f, manba_tur: e.target.value as IndeksManbaTur }))}
                className="rounded border border-border bg-surface px-1.5 py-1 text-[12.5px] text-text">
                {(['ichki', 'rasmiy', 'boshqa'] as const).map((k) => <option key={k} value={k}>{MANBA_NOMI[k]()}</option>)}
              </select>
            </label>
            {maydon('manba_matn', t('Manba (kim/qaysi nashr)'), 'min-w-[12rem] flex-1')}
            {maydon('hujjat_ref', t('Hujjat havolasi'), 'min-w-[10rem] flex-1')}
            <button type="submit" disabled={band || !joriyId} className="fz-btn fz-btn--sm"><Plus size={12} />{t('Qoʻshish')}</button>
          </div>
          {formaXato && <p role="alert" className="mt-1 text-[12px] text-danger">{formaXato}</p>}
          <p className="mt-1 text-[11px] text-text-mute">{t('Koeffitsient — davr darajasining baza davr darajasiga nisbati (1,085 = +8,5%; 100 bazali emas).')}</p>
        </form>

        <section className="fz-panel" aria-label={t('CSV import')}>
          <div className="flex flex-wrap items-center gap-2">
            <FileUp size={14} className="text-text-mute" />
            <p className="fz-panel__h">{t('CSV import')}</p>
            <button type="button" disabled={!csvMatn.trim()} onClick={csvTekshir} className="fz-btn fz-btn--sm ml-auto">{t('CSV ni tekshirish')}</button>
          </div>
          <p className="mt-1 text-[11px] text-text-mute">{t('CSV matnini Excel/CSV dan nusxalab qoʻying. Ustunlar: kat, davr, baza_davr, koef (majburiy); hudud, davr_tur, manba_tur, manba_matn, hujjat_ref. Manba ustunlari boʻlmasa — yuqoridagi forma qiymati olinadi.')}</p>
          <textarea value={csvMatn} onChange={(e) => { setCsvMatn(e.target.value); setCsv(null); }} rows={4} spellCheck={false} aria-label={t('CSV matni')}
            placeholder={CSV_NAMUNA} className="mt-1.5 w-full rounded border border-border bg-surface px-1.5 py-1 font-mono text-[12px] text-text" />
          {csv && (
            <div className="mt-1.5" data-testid="csv-natija">
              <p><b>{csv.qatorlar.length}</b> {t('qator tayyor')}{csv.xatolar.length ? `, ${csv.xatolar.length} ${t('xato')}` : ''}</p>
              {csv.xatolar.length > 0 && (
                <ul role="alert" className="mt-1 max-h-40 list-disc overflow-auto pl-4 text-danger">
                  {csv.xatolar.slice(0, 30).map((x, i) => <li key={i}>{x.qator ? `${t('Qator')} ${x.qator}: ` : ''}{x.maydon ? `${x.maydon} — ` : ''}{x.xabar}</li>)}
                </ul>
              )}
              <button type="button" disabled={band || csv.xatolar.length > 0 || csv.qatorlar.length === 0} onClick={() => void csvYoz()} className="fz-btn fz-btn--sm mt-1.5">{t('Hammasini saqlash')}</button>
            </div>
          )}
        </section>

        {xato && <p role="alert" className="text-danger">{xato}</p>}
        {!qatorlar && !xato && <div className="skel h-16 rounded-md" />}
        {qatorlar && (
          faol.length === 0 ? <p className="text-text-mute">{t('Indeks kiritilmagan — taxminiy narx hisoblanmaydi.')}</p> : (
            <div className="overflow-auto">
              <table className="w-full text-left text-[12px]">
                <thead className="text-text-mute"><tr>
                  <th className="px-1.5 py-1">{t('Kategoriya')}</th><th className="px-1.5">{t('Hudud')}</th><th className="px-1.5">{t('Davr')}</th>
                  <th className="px-1.5">{t('Baza davr')}</th><th className="px-1.5 text-right">{t('Koeffitsient')}</th><th className="px-1.5">{t('Manba')}</th><th />
                </tr></thead>
                <tbody>{faol.map((r) => (
                  <tr key={r.id} className="border-t border-border/50">
                    <td className="px-1.5 py-1 font-medium text-text">{r.kat}</td>
                    <td className="px-1.5">{r.hudud || '—'}</td>
                    <td className="px-1.5 tabular-nums">{davrKorinish(r)}</td>
                    <td className="px-1.5 tabular-nums">{oyKorinish(r.baza_davr)}</td>
                    <td className="px-1.5 text-right tabular-nums">{String(Number(r.koef))}</td>
                    <td className="px-1.5"><span className={`fz-chip ${r.manba_tur === 'rasmiy' ? 'fz-chip--ok' : ''}`}>{MANBA_NOMI[r.manba_tur]()}</span> {r.manba_matn}{r.hujjat_ref ? ` · ${r.hujjat_ref}` : ''}</td>
                    <td className="px-1.5"><button data-sorovli="" type="button" disabled={band} onClick={() => void bekor(r)} className="fz-btn fz-btn--ghost fz-btn--icon fz-btn--sm" aria-label={t('Indeksni bekor qilish')}><Ban size={12} /></button></td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          )
        )}
      </div>
    </Sahifa>
  );
}
