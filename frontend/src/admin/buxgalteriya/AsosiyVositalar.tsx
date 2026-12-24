import { useCallback, useEffect, useRef, useState } from 'react';
import { Pencil, Plus } from 'lucide-react';
import { t } from '../../i18n/til';
import { toast } from '../../umumiy/ui/Toast';
import { matnSora, tasdiqSora } from '../../umumiy/ui/Tasdiq';
import { yangiOperationId } from '../../api/supabase';
import { buxAmortYurgiz, buxOsOl, buxOsSaqla, buxXato, type AmortNatija, type BuxOs, type BuxOsRoyxat } from '../../api/t2-bux-hisob';
import { OS_BOSH_SHAKL, OS_USULLAR, OS_XARAJAT_KODLAR, osMuammoMatni, osShakldan, type OsShakl } from '../../lib/buxgalteriya/os';
import { Izoh, Son, XatoQator } from './umumiy';
import { nusxaBandi, useKontekstMenyu } from '../../umumiy/ui/KontekstMenyu';
import { ddmmyyyy, kirit, td, th, yorliq } from './yordamchi';

function oylar(n = 12, d = new Date()): string[] {
  return Array.from({ length: n }, (_, i) => { const x = new Date(d.getFullYear(), d.getMonth() - i, 1); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}`; });
}
const USUL_NOM: Record<string, () => string> = {
  togri_chiziqli: () => t('To‘g‘ri chiziqli'),
  kamayuvchi: () => t('Kamayuvchi qoldiq'),
  yoq: () => t('Amortizatsiya yo‘q (yer)'),
};
const shakldan = (o: BuxOs): OsShakl => ({
  inv_raqam: o.inv_raqam, nom: o.nom, xarajat_kod: o.xarajat_kod, obyekt_id: o.obyekt_id == null ? '' : String(o.obyekt_id),
  boshlangich_qiymat: o.boshlangich_qiymat == null ? '' : String(o.boshlangich_qiymat), qoldiq_qiymat: String(o.qoldiq_qiymat), foydalanish_sanasi: o.foydalanish_sanasi ?? '',
  muddat_oy: o.muddat_oy == null ? '' : String(o.muddat_oy), usul: o.usul, koeff: String(o.koeff), izoh: o.izoh ?? '',
});

/** Asosiy vositalar (0100/0200): reestr + oylik amortizatsiya (ko'rik → yozish, idempotent). Usul va muddat — T (buxgalter tasdig'i). Noma'lum maydon amortizatsiya BERMAYDI (0 emas). */
export function AsosiyVositalar({ kid, versiya, yozadi, tasdiqlaydi, onOzgardi }: { kid: number; versiya: number; yozadi: boolean; tasdiqlaydi: boolean; onOzgardi: () => void }) {
  const [d, setD] = useState<BuxOsRoyxat | null>(null);
  const [xato, setXato] = useState<string | null>(null);
  const [forma, setForma] = useState<{ id: number | null; f: OsShakl } | null>(null);
  const [oy, setOy] = useState(oylar()[0]);
  const [k, setK] = useState<AmortNatija | null>(null);
  const [band, setBand] = useState(false);
  const op = useRef(yangiOperationId());
  const { bog, menyu } = useKontekstMenyu();

  const yukla = useCallback(async () => {
    const r = await buxOsOl(kid, {});
    if (r.ok) { setD(r.natija); setXato(null); } else setXato(r.error);
  }, [kid]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { void yukla(); }, [yukla, versiya]);

  const saqla = async () => {
    if (!forma) return;
    const v = osShakldan(forma.f, forma.id ?? undefined);
    if (!v.ok) {
      setXato(v.xato === 'nom_inv' ? t('Inventar raqami va nomi kerak.') : v.xato === 'qiymat' ? t('Qiymat noto‘g‘ri: boshlang‘ich qiymat 0 dan katta, tugatish qiymati undan kichik bo‘lishi kerak.')
        : v.xato === 'muddat' ? t('Foydali muddat 1–600 oy bo‘lishi kerak.') : t('Obyekt raqami noto‘g‘ri.'));
      return;
    }
    setBand(true);
    const r = await buxOsSaqla({ kompaniyaId: kid, amal: 'saqla', os: v.os, operationId: op.current });
    setBand(false);
    if (!r.ok) { setXato(buxXato(r)); op.current = yangiOperationId(); return; }
    op.current = yangiOperationId(); setForma(null); setXato(null); toast(t('Asosiy vosita saqlandi'), 'ok'); void yukla(); onOzgardi();
  };
  const chiqar = async (o: BuxOs) => {
    const sana = await matnSora({ matn: t('Chiqarish sanasi (YYYY-MM-DD); bo‘sh qoldirsangiz chiqarish bekor qilinadi'), boshlangich: o.chiqarilgan_sana ?? '' });
    if (sana == null) return;
    const r = await buxOsSaqla({ kompaniyaId: kid, amal: 'chiqar', os: { id: o.id, chiqarilgan_sana: sana.trim() || null }, operationId: yangiOperationId() });
    if (!r.ok) { setXato(buxXato(r)); return; }
    toast(t('Chiqarish sanasi saqlandi. Keyingi oylar uchun «Yozish» farqni to‘g‘rilaydi'), 'ok'); void yukla(); onOzgardi();
  };
  const ochir = async (o: BuxOs) => {
    if (!(await tasdiqSora({ matn: t('Vosita reestrdan o‘chiriladi (faqat amortizatsiyasiz). Davom etasizmi?'), tasdiqMatni: t('O‘chirish'), xavfli: true }))) return;
    const r = await buxOsSaqla({ kompaniyaId: kid, amal: 'ochir', os: { id: o.id }, operationId: yangiOperationId() });
    if (!r.ok) { setXato(buxXato(r)); return; }
    toast(t('Vosita o‘chirildi'), 'ok'); void yukla(); onOzgardi();
  };
  const yur = async (dry: boolean) => {
    setBand(true);
    const r = await buxAmortYurgiz({ kompaniyaId: kid, oy, dry, operationId: yangiOperationId() });
    setBand(false);
    if (!r.ok) { setXato(buxXato(r)); setK(null); return; }
    setXato(null); setK(r);
    if (!dry) {
      toast(t('Amortizatsiya yozildi: {yangi} ta yangi, {storno} ta tuzatish', { yangi: r.yangi ?? 0, storno: r.storno ?? 0 }), 'ok');
      if ((r.yopiq_davr_otkazildi ?? 0) > 0) toast(t('{n} ta o‘zgarish yopiq oyga tegishli — yozilmadi (davrni qayta oching)', { n: r.yopiq_davr_otkazildi ?? 0 }), 'danger');
      void yukla(); onOzgardi();
    }
  };
  const set = (p: Partial<OsShakl>) => setForma((x) => (x ? { ...x, f: { ...x.f, ...p } } : x));
  const oz = k?.otkazilgan;
  const otkazilganSoni = oz ? oz.qiymat_yoq + oz.sana_yoq + oz.muddat_yoq + oz.obyekt_yoq + oz.hisob_yoq : 0;

  return (
    <div className="space-y-3">
      <XatoQator xato={xato} />
      {menyu}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[13px] font-semibold">{t('Asosiy vositalar (основные средства): reestr va amortizatsiya')}</span>
        <Izoh matn={t('Amortizatsiya foydalanishga berilgan oydan keyingi oydan boshlanadi; yig‘indi boshlang‘ich qiymat minus tugatish qiymatiga tiyinigacha teng. Usul, muddat va hisoblar (Debet 2010/2510/9420, Kredit 0200) T — buxgalter tasdig‘ini kutadi. Qiymat, sana yoki muddat kiritilmagan vosita amortizatsiya BERMAYDI (0 deb yozilmaydi).')} />
        {yozadi && <button type="button" className="fz-btn" onClick={() => setForma({ id: null, f: OS_BOSH_SHAKL })}><Plus size={13} /> {t('Yangi vosita')}</button>}
      </div>

      {forma && (
        <div className="fz-panel grid grid-cols-1 gap-2 sm:grid-cols-3" role="form" aria-label={t('Asosiy vosita kartasi')}>
          <label><span className={yorliq}>{t('Inventar raqami')}</span><input className={kirit} value={forma.f.inv_raqam} onChange={(e) => set({ inv_raqam: e.target.value })} /></label>
          <label className="sm:col-span-2"><span className={yorliq}>{t('Nomi')}</span><input className={kirit} value={forma.f.nom} onChange={(e) => set({ nom: e.target.value })} /></label>
          <label><span className={yorliq}>{t('Boshlang‘ich qiymat (so‘m)')}</span><input inputMode="decimal" className={kirit} value={forma.f.boshlangich_qiymat} onChange={(e) => set({ boshlangich_qiymat: e.target.value })} placeholder={t('noma‘lum')} /></label>
          <label><span className={yorliq}>{t('Tugatish qiymati (so‘m)')}</span><input inputMode="decimal" className={kirit} value={forma.f.qoldiq_qiymat} onChange={(e) => set({ qoldiq_qiymat: e.target.value })} /></label>
          <label><span className={yorliq}>{t('Foydalanishga berilgan sana')}</span><input type="date" className={kirit} value={forma.f.foydalanish_sanasi} onChange={(e) => set({ foydalanish_sanasi: e.target.value })} /></label>
          <label><span className={yorliq}>{t('Foydali muddat (oy)')}</span><input inputMode="numeric" className={kirit} value={forma.f.muddat_oy} onChange={(e) => set({ muddat_oy: e.target.value })} placeholder={t('noma‘lum')} /></label>
          <label><span className={yorliq}>{t('Usul')}</span>
            <select className={kirit} value={forma.f.usul} onChange={(e) => set({ usul: e.target.value as OsShakl['usul'] })}>{OS_USULLAR.map((u) => <option key={u} value={u}>{USUL_NOM[u]()}</option>)}</select></label>
          {forma.f.usul === 'kamayuvchi' && <label><span className={yorliq}>{t('Koeffitsiyent (1–3)')}</span><input inputMode="decimal" className={kirit} value={forma.f.koeff} onChange={(e) => set({ koeff: e.target.value })} /></label>}
          <label><span className={yorliq}>{t('Amortizatsiya Debeti')}</span>
            <select className={kirit} value={forma.f.xarajat_kod} onChange={(e) => set({ xarajat_kod: e.target.value })}>{OS_XARAJAT_KODLAR.map((c) => <option key={c} value={c}>{c}</option>)}</select></label>
          <label><span className={yorliq}>{t('Obyekt raqami (2010 uchun)')}</span><input inputMode="numeric" className={kirit} value={forma.f.obyekt_id} onChange={(e) => set({ obyekt_id: e.target.value })} /></label>
          <label className="sm:col-span-3"><span className={yorliq}>{t('Izoh')}</span><input className={kirit} value={forma.f.izoh} onChange={(e) => set({ izoh: e.target.value })} /></label>
          <div className="flex gap-2 sm:col-span-3">
            <button type="button" className="fz-btn" disabled={band} onClick={() => void saqla()}>{t('Saqlash')}</button>
            <button type="button" className="fz-btn" onClick={() => { setForma(null); setXato(null); }}>{t('Bekor')}</button>
          </div>
        </div>
      )}

      {d && (
        <div className="max-h-[60vh] overflow-auto">
          <p className="mb-1 text-[12px] text-text-mute">
            {t('Vositalar: {n}; boshlang‘ich qiymat:', { n: d.jami.soni })} <Son v={d.jami.boshlangich} /> · {t('yig‘ilgan eskirish (0200):')} <Son v={d.jami.yigilgan} /> · {t('balans qiymati:')} <Son v={d.jami.balans} />
            {d.jami.qiymatsiz > 0 && <span className="text-warn"> · {t('qiymati noma‘lum: {n}', { n: d.jami.qiymatsiz })}</span>}
          </p>
          <table className="w-full min-w-[860px] text-[12.5px]" aria-label={t('Asosiy vositalar reestri')}>
            <thead className="sticky top-0 z-10 bg-surface"><tr className="text-left text-[11px] uppercase text-text-mute">
              <th className={th}>{t('Inv. №')}</th><th className={th}>{t('Nomi')}</th><th className={th}>{t('Usul / muddat')}</th><th className={th}>{t('Debet')}</th>
              <th className={`${th} text-right`}>{t('Boshlang‘ich')}</th><th className={`${th} text-right`}>{t('Eskirish')}</th><th className={`${th} text-right`}>{t('Balans qiymati')}</th><th className={th} />
            </tr></thead>
            <tbody>
              {d.qatorlar.length === 0 && <tr><td colSpan={8} className="px-2 py-4 text-center text-text-mute">{t('Hali asosiy vosita kiritilmagan.')}</td></tr>}
              {d.qatorlar.map((o) => {
                const m = osMuammoMatni(o.muammo, t);
                return (
                  <tr key={o.id} {...bog(() => [
                    ...(yozadi ? [
                      { nom: t('Tahrirlash'), belgi: <Pencil size={16} />, bos: () => setForma({ id: o.id, f: shakldan(o) }) },
                      { nom: t('Chiqarish'), bos: () => void chiqar(o) },
                    ] : []),
                    nusxaBandi(t('Raqamni nusxalash'), o.inv_raqam),
                    nusxaBandi(t('Nomni nusxalash'), o.nom),
                    ...(yozadi ? [{ nom: t('O‘chirish'), xavfli: true, bos: () => void ochir(o) }] : []),
                  ], { nom: o.nom })} className="border-t border-border/50">
                    <td className={td}>{o.inv_raqam}</td>
                    <td className={td}>{o.nom}{o.chiqarilgan_sana && <span className="ml-1 text-text-mute">({t('chiqarilgan')} {ddmmyyyy(o.chiqarilgan_sana)})</span>}{m && <span className="block text-[11px] text-warn" role="status">{m}</span>}</td>
                    <td className={td}>{USUL_NOM[o.usul]()}{o.muddat_oy != null ? ` · ${o.muddat_oy} ${t('oy')}` : ''}</td>
                    <td className={td}>{o.xarajat_kod} / {o.eskirish_kod}{o.obyekt_id != null ? ` · #${o.obyekt_id}` : ''}</td>
                    <td className={`${td} text-right`}><Son v={o.boshlangich_qiymat} /></td>
                    <td className={`${td} text-right`}><Son v={o.yigilgan} /></td>
                    <td className={`${td} text-right`}><Son v={o.balans_qiymat} qalin /></td>
                    <td className={`${td} whitespace-nowrap`}>{yozadi && <>
                      <button type="button" className="fz-btn" aria-label={t('Tahrirlash')} onClick={() => setForma({ id: o.id, f: shakldan(o) })}><Pencil size={12} /></button>{' '}
                      <button type="button" className="fz-btn" onClick={() => void chiqar(o)}>{t('Chiqarish')}</button>{' '}
                      <button type="button" className="fz-btn" onClick={() => void ochir(o)}>{t('O‘chirish')}</button>
                    </>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <div className="space-y-2 border-t border-border pt-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[13px] font-semibold">{t('Oylik amortizatsiya')}</span>
          <Izoh matn={t('Tanlangan oygacha (shu oy ham) hisoblanadi; kechikkan oylar to‘ldiriladi. Takror yurgizish zarar qilmaydi: faqat farq yoziladi (reestr o‘zgarsa — ishorali tuzatish). Yopiq oyga yozilmaydi. Oyni yopishdan OLDIN bajaring.')} />
          <select aria-label={t('Oy')} className={`${kirit} w-32`} value={oy} onChange={(e) => { setOy(e.target.value); setK(null); }}>{oylar().map((x) => <option key={x} value={x}>{x}</option>)}</select>
          <button type="button" className="fz-btn" disabled={band} onClick={() => void yur(true)}>{t('Ko‘rik')}</button>
          {tasdiqlaydi && <button type="button" className="fz-btn" disabled={band || !k || !k.dry || ((k.yangi ?? 0) + (k.storno ?? 0)) === 0} onClick={() => void yur(false)}>{t('Amortizatsiyani yozish')}</button>}
        </div>
        {k && (
          <div role="status" className="space-y-1">
            <p className="text-[12px] text-text-mute">{t('Yangi: {y}; tuzatish: {s}; jami farq:', { y: k.yangi ?? 0, s: k.storno ?? 0 })} <Son v={k.jami ?? 0} />
              {(k.yopiq_davr_otkazildi ?? 0) > 0 && <span className="text-warn"> · {t('yopiq oy sababli o‘tkazilgan: {n}', { n: k.yopiq_davr_otkazildi ?? 0 })}</span>}</p>
            {otkazilganSoni > 0 && <p className="text-[12px] text-warn">{t('Amortizatsiya bermaydigan vositalar: {n} (qiymat/sana/muddat/obyekt/hisob kiritilmagan).', { n: otkazilganSoni })}</p>}
            <table className="w-full min-w-[560px] text-[12.5px]" aria-label={t('Amortizatsiya ko‘rigi')}>
              <thead><tr className="text-left text-[11px] uppercase text-text-mute"><th className={th}>{t('Oy')}</th><th className={th}>{t('Inv. №')}</th><th className={th}>{t('Debet / Kredit')}</th><th className={`${th} text-right`}>{t('Yoziladi')}</th></tr></thead>
              <tbody>
                {(k.qatorlar ?? []).length === 0 && <tr><td colSpan={4} className="px-2 py-3 text-center text-text-mute">{t('O‘zgarish yo‘q.')}</td></tr>}
                {(k.qatorlar ?? []).map((q, i) => (
                  <tr key={`${q.os_id}-${q.oy}-${i}`} className="border-t border-border/50"><td className={td}>{q.oy.slice(0, 7)}{q.yopiq && <span className="ml-1 text-warn">({t('yopiq')})</span>}</td><td className={td}>{q.inv_raqam ?? `#${q.os_id}`}</td><td className={td}>{q.dt} / {q.kt}</td><td className={`${td} text-right`}><Son v={q.farq} qalin /></td></tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
