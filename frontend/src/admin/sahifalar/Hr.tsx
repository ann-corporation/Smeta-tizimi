/**
 * HR + KPI (egasi 2026-11-04): xodimlar, kalendar/tatil, tabel, jarima/bonus, KPI panel, ish haqi qoralamasi, sozlamalar.
 * 2026-11-12 «ishga tushirish»: «Mening oyligim va KPI» (hr.* ruxsatisiz ham, faqat o'zi), birinchi marta 3 qadam, KPI qoidalari.
 * Dizayn: docs/architecture/HR_KPI_V1.md. Ruxsatlar RPC ichida (hr.*, payroll.*): sahifa faqat ko'rsatadi.
 */
import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { t } from '../../i18n/til';
import { Sahifa } from '../../umumiy/ui/Sahifa';
import { useKompaniya } from '../../test02/KompaniyaTanlov';
import { hrKpiOl, hrOyOl, hrQoidaOl, hrXodimlarOl, type HrKpi, type HrOy, type HrQoida, type HrXodimlarJavob } from '../../api/t2-hr';
import { oyKaliti } from '../../lib/hr/hisob';
import { OyTanlov, XatoQutisi, useHrYukla } from '../hr/umumiy';
import { HrSozlamaTab, HrXodimlar, type XodimOchish } from '../hr/HrXodimlar';
import { KadrBugun } from '../hr/KadrBugun';
import { HrKalendar, HrTabel } from '../hr/HrTabelKalendar';
import { HrIshHaqi, HrPanel, HrTuzatmalar } from '../hr/HrPul';
import { HrMen } from '../hr/HrMen';
import { HrMehnat, mehnatBolimOqi, mehnatHavolaOqi } from '../hr/HrMehnat';
import { HrBoshlash, type BoshlashQadam } from '../hr/HrBoshlash';
import { HrBrigada } from '../hr/HrBrigada';
import { HrTekshirBlok } from '../hr/HrTekshirBlok';
import { useSahifaKontekst } from '../../lib/jarvis/useSahifaKontekst';
import { sahifaHolati } from '../../lib/jarvis/sahifa-kontekst';
import { AiSon } from '../../umumiy/ui/AiKorsatkich';

type Tab = 'men' | 'xodimlar' | 'brigada' | 'tabel' | 'kalendar' | 'tuzatma' | 'panel' | 'oylik' | 'sozlama' | 'mehnat';
const TABLAR: Array<[Tab, string]> = [
  ['xodimlar', 'Xodimlar'], ['brigada', 'Brigada va naryad'], ['tabel', 'Tabel'], ['kalendar', 'Kalendar va tatil'], ['tuzatma', 'Jarima va bonus'],
  ['panel', 'KPI paneli'], ['oylik', 'Ish haqi'], ['mehnat', 'Mehnat muhofazasi'], ['sozlama', 'Sozlamalar'],
];
const OY_KERAK: ReadonlySet<Tab> = new Set(['brigada', 'tabel', 'kalendar', 'tuzatma', 'panel', 'oylik']);
const KPI_KERAK: ReadonlySet<Tab> = new Set(['panel', 'oylik']);
/** Ish haqi hisobi — buxgalteriya ishi (payroll.read). Kadrlar bo'limida bu tablar rad javobi bilan ochilmaydi. */
export const ishHaqiKorinadi = (permissions: readonly string[] | null | undefined): boolean => !permissions || permissions.includes('payroll.read');
const RUXSAT_YOQ = /PERMISSION_DENIED|42501|403|ruxsat/i;

export default function Hr() {
  const { joriy, superadmin, foydalanuvchi } = useKompaniya();
  const kid = joriy?.id ?? null;
  const maoshKorinadi = !!superadmin || ishHaqiKorinadi(joriy?.permissions);
  const [qs, setQs] = useSearchParams();
  const [tanlangan, setTanlangan] = useState<Tab | null>(() => { const x = qs.get('tab'); return x === 'men' || TABLAR.some(([k]) => k === x) ? (x as Tab) : null; });
  /* Bildirishnoma havolasi: ?tab=mehnat&bolim=guvohnoma — Mehnat muhofazasining kerakli bo'limi ochiladi. */
  const mehnatBolim = mehnatBolimOqi(qs.get('bolim'));
  const mehnatHavola = mehnatHavolaOqi(qs);
  /* Shu sahifa ichidagi ?tab=… havolasi ham bo'limni ochadi (avval faqat birinchi ochilishda o'qilardi). */
  const qsTab = qs.get('tab');
  useEffect(() => { if (qsTab === 'men' || TABLAR.some(([k]) => k === qsTab)) setTanlangan(qsTab as Tab); }, [qsTab]);
  const [yangiXodim, setYangiXodim] = useState(0);
  /** Eslatmadan ochilgan xodim; `n` — har bosishda ro'yxat qayta ochiladi. */
  const [ochilgan, setOchilgan] = useState<(XodimOchish & { n: number }) | null>(null);
  const och = (x: XodimOchish) => { setYangiXodim(0); setOchilgan((o) => ({ ...x, n: (o?.n ?? 0) + 1 })); };
  const [oy, setOy] = useState(() => oyKaliti(new Date()));

  const xod = useHrYukla<HrXodimlarJavob>(kid == null ? null : () => hrXodimlarOl(kid), [kid]);
  // hr.* ruxsati yo'q foydalanuvchi: faqat «Mening oyligim» (server o'zi rad etadi - bu faqat ko'rinish).
  const faqatMen = !!xod.xato && RUXSAT_YOQ.test(xod.xato);
  // hr.* ruxsati yo'q, lekin mehnat muhofazasi (document.read) bor foydalanuvchi: «Mening oyligim» va «Mehnat muhofazasi» (server o'zi rad etadi).
  const tab: Tab = faqatMen ? (tanlangan === 'mehnat' ? 'mehnat' : 'men') : (tanlangan && (maoshKorinadi || !KPI_KERAK.has(tanlangan)) ? tanlangan : 'xodimlar');
  const setTab = (x: Tab) => { setTanlangan(x); if (qs.get('tab')) { const n = new URLSearchParams(qs); n.delete('tab'); n.delete('bolim'); setQs(n, { replace: true }); } };
  const qoida = useHrYukla<HrQoida>(kid != null && !faqatMen && (tab === 'xodimlar' || tab === 'sozlama') ? () => hrQoidaOl(kid) : null, [kid, tab, faqatMen]);
  const oyD = useHrYukla<HrOy>(kid != null && !faqatMen && OY_KERAK.has(tab) && !KPI_KERAK.has(tab) && tab !== 'brigada' ? () => hrOyOl(kid, oy) : null, [kid, oy, tab, faqatMen]);
  const kpi = useHrYukla<HrKpi>(kid != null && !faqatMen && KPI_KERAK.has(tab) ? () => hrKpiOl(kid, oy) : null, [kid, oy, tab, faqatMen]);
  const qaytaHammasi = async () => { await Promise.all([xod.qayta(), oyD.qayta(), kpi.qayta()]); };
  const xato = faqatMen || tab === 'men' || tab === 'mehnat' ? null : tab === 'xodimlar' || tab === 'brigada' || tab === 'sozlama' ? xod.xato : (KPI_KERAK.has(tab) ? kpi.xato : oyD.xato) ?? xod.xato;
  const kompaniyaNom = useMemo(() => joriy?.nom ?? '', [joriy]);
  const kadrYozadi = !!superadmin || !joriy?.permissions || joriy.permissions.includes('hr.write');
  /* Brigada tarkibini o'qish: dala faktini o'qiydigan yoki tabel yozadigan odam (server bilan bir xil). */
  const brigadaKorinadi = !!superadmin || !joriy?.permissions || joriy.permissions.some((p) => p === 'fakt.read' || p === 'hr.tabel.write');
  const boshlash = (q: BoshlashQadam) => {
    if (q === 'xodim') { setOchilgan(null); setYangiXodim((n) => n + 1); setTab('xodimlar'); } else setTab(q === 'sozlama' ? 'sozlama' : 'tabel');
  };
  /* AI sahifa konteksti: bo'lim (tab), oy; «ish haqi qoralamada» belgisi — faqat yuklangan KPI javobidan (maosh summasi yuborilmaydi). */
  useSahifaKontekst(sahifaHolati({ kalit: 'hr', kompaniyaId: kid, davr: OY_KERAK.has(tab) ? oy : null, filtr: { tab },
    belgilar: { oylik_ochiq: !!kpi.data?.saqlangan?.some((s) => s.holat === 'qoralama') } }));
  const tablar: Array<[Tab, string]> = faqatMen ? [['men', 'Mening oyligim va KPI'], ...(superadmin || !joriy?.permissions || joriy.permissions.includes('document.read') ? [['mehnat', 'Mehnat muhofazasi'] as [Tab, string]] : [])] : [['men', 'Mening oyligim va KPI'], ...TABLAR.filter(([k]) => (maoshKorinadi || !KPI_KERAK.has(k)) && (brigadaKorinadi || k !== 'brigada'))];

  return (
    <Sahifa sarlavha={t('Kadrlar, KPI va ish haqi')} tavsif={t('Xodim kartasi, F2 bo‘yicha KPI, jarima/bonus, ish kalendari, tabel va oylik ish haqi qoralamasi.')}>
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label={t('HR bo‘limlari')}>
          {tablar.map(([k, nom]) => (
            <button key={k} type="button" role="tab" aria-selected={tab === k} className={`fz-chip ${tab === k ? 'fz-chip--accent' : ''}`} onClick={() => setTab(k)}>{t(nom)}</button>
          ))}
          {xod.data && tab === 'xodimlar' && <AiSon kalit="kadr" nom="Xodimlar soni va oylik holati" className="fz-chip ml-auto">{t('{n} xodim', { n: xod.data.xodimlar.length })}</AiSon>}
          {OY_KERAK.has(tab) && <div className="ml-auto"><OyTanlov oy={oy} onChange={setOy} /></div>}
        </div>

        {!maoshKorinadi && !faqatMen && tab === 'tabel' && <p className="text-[13px] text-text-dim" data-testid="hr-tabel-keyin">{t('Tabel tasdiqlangach, ish haqini buxgalter hisoblaydi. Sizdan boshqa hech narsa kerak emas.')}</p>}
        {kid == null && <div className="text-text-dim">{t('Kompaniya tanlanmagan.')}</div>}
        <XatoQutisi xato={xato} />

        {kid != null && tab === 'men' && <HrMen kid={kid} />}
        {kid != null && tab === 'mehnat' && <HrMehnat key={mehnatBolim ?? ''} kid={kid} kompaniyaNom={kompaniyaNom} hr={xod.data} bolim={mehnatBolim} havola={mehnatHavola} menIsm={foydalanuvchi?.ism ?? null} />}
        {kid != null && xod.data && (tab === 'xodimlar' || tab === 'sozlama') && kadrYozadi && <HrBoshlash d={xod.data} tanla={boshlash} />}
        {kid != null && xod.data && tab === 'xodimlar' && kadrYozadi && xod.data.xodimlar.some((x) => x.hr_bor) && <KadrBugun kid={kid} xodimlar={xod.data.xodimlar} onKarta={(kadrId) => och({ kadrId })} onHujjat={(x) => och({ kadrId: x.kadrId, tur: x.tur })} onTabel={(o) => { setOy(o); setTab('tabel'); }} />}
        {kid != null && xod.data && tab === 'xodimlar' && <HrXodimlar key={`x${yangiXodim}:${ochilgan?.n ?? 0}`} ochish={ochilgan} kid={kid} d={xod.data} qayta={async () => { await Promise.all([xod.qayta(), qoida.qayta()]); }} azolar={qoida.data?.azolar ?? null} boshidaYangi={yangiXodim > 0} />}
        {kid != null && xod.data && tab === 'sozlama' && <HrSozlamaTab key={`${xod.data.sozlama?.versiya ?? 0}-${qoida.data?.kpi_pulga_tasir ? 1 : 0}`} kid={kid} d={xod.data} qayta={xod.qayta} qoida={qoida.data} qoidaQayta={qoida.qayta} />}
        {kid != null && xod.data && tab === 'brigada' && brigadaKorinadi && <HrBrigada key={oy} kid={kid} oy={oy} d={xod.data} />}
        {kid != null && xod.data && tab === 'tabel' && <HrTekshirBlok key={`t${oy}`} kid={kid} oy={oy} xodimlar={xod.data.xodimlar} />}
        {kid != null && xod.data && oyD.data && tab === 'tabel' && <HrTabel key={oy} kid={kid} oy={oy} d={xod.data} o={oyD.data} qayta={qaytaHammasi} />}
        {kid != null && xod.data && oyD.data && tab === 'kalendar' && <HrKalendar key={oy} kid={kid} oy={oy} d={xod.data} o={oyD.data} qayta={qaytaHammasi} />}
        {kid != null && xod.data && oyD.data && tab === 'tuzatma' && <HrTuzatmalar key={oy} kid={kid} oy={oy} d={xod.data} o={oyD.data} qayta={qaytaHammasi} tasdiqlaydi={!!superadmin || !joriy?.permissions || joriy.permissions.includes('payroll.write')} />}
        {kid != null && kpi.data && tab === 'panel' && <HrPanel kpi={kpi.data} />}
        {kid != null && kpi.data && tab === 'oylik' && <HrIshHaqi kid={kid} oy={oy} kompaniyaNom={kompaniyaNom} kpi={kpi.data} qayta={qaytaHammasi} xodimlar={xod.data?.xodimlar} />}
        {(xod.yuk || oyD.yuk || kpi.yuk) && <div className="text-[12px] text-text-mute" aria-live="polite">{t('Yuklanmoqda…')}</div>}
      </div>
    </Sahifa>
  );
}
