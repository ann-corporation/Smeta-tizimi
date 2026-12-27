/**
 * LabPaket.tsx — laboratoriya hujjatlar paketi ekranda (bepul ko'rish, QURAI belgisi bilan): protokol, sinov jurnali qatori,
 * xabarnoma holati. Yuklab olinadigan fayl yaratilmaydi; chop — brauzer oynasi. Faqat bor ma'lumot: yo'q bo'lsa «—».
 */
import { createPortal } from 'react-dom';
import { Printer, X } from 'lucide-react';
import type { SorovTafsilot } from '../../api/t2-lab-sorov';
import { QuraiBelgisi } from '../../components/brend/QuraiBelgisi';
import { kubStat } from '../../lib/laboratoriya/kub-statistika';
import { t } from '../../i18n/til';
import { sanaKun, yoshKun } from './protokol-tekshiruv';

export type PaketMalumot = {
  qoralama: boolean; raqam: string; sana: string; sinov: string; obyekt: string | null; pudratchi: string | null; laboratoriya: string | null; konstruksiya: string | null; aosr: string | null;
  maydon: Record<string, string | number>; kublar: Array<string | number>; standart: string | null; natija: string; xulosa: string | null; predpisaniya?: number | null;
  /** Shu yosh uchun talab kiritilmagan: xulosa yo'q. */
  oraliq?: boolean;
};

export function paketTafsilotdan(d: SorovTafsilot, namuna?: string | null): PaketMalumot {
  const s = d.sorov; const m = s.natija_maydon ?? {};
  return {
    qoralama: false, raqam: s.protokol_raqam ?? '', sana: s.protokol_sana ?? '', sinov: s.sinov_nom, obyekt: s.obyekt_nom, pudratchi: s.beruvchi_nom, laboratoriya: s.lab_nom,
    konstruksiya: [s.konstruksiya ?? s.namuna ?? namuna, s.joy].filter(Boolean).join(' · ') || null, aosr: s.aosr_raqam, maydon: m,
    kublar: [m.kub1_mpa, m.kub2_mpa, m.kub3_mpa].filter((x) => x != null && x !== ''), standart: String(m.standart_tahrir ?? '') || null,
    natija: s.natija, xulosa: s.xulosa, predpisaniya: s.predpisaniya_id,
  };
}

const NATIJA: Record<string, string> = { mos: 'Mos', mos_emas: 'Mos emas', nomalum: 'Noma‘lum', kutilmoqda: 'Kutilmoqda' };
const b = (v: unknown) => (v == null || v === '' ? '—' : String(v));

function Jadval({ qatorlar }: { qatorlar: Array<[string, string]> }) {
  return <dl className="grid grid-cols-[minmax(120px,auto)_minmax(0,1fr)] gap-x-3 gap-y-1 text-[13px]">
    {qatorlar.map(([n, v]) => [<dt key={`${n}-n`} className="text-text-dim">{n}</dt>, <dd key={`${n}-v`} className="m-0 break-words">{v}</dd>])}
  </dl>;
}

export function PaketHujjati({ p }: { p: PaketMalumot }) {
  const stat = kubStat(p.kublar.map(String));
  const quyma = p.maydon.quyma_sana ? String(p.maydon.quyma_sana) : '';
  const yosh = p.maydon.yosh_kun ?? yoshKun(quyma, p.sana);
  const orta = p.maydon.olchangan_mpa ?? stat?.ortacha;
  const natija = p.oraliq ? t('Oraliq natija — talab kiritilmagan') : p.natija ? t(NATIJA[p.natija] ?? p.natija) : '—';
  return (
    <div className="space-y-5">
      <section className="space-y-2" data-testid="paket-protokol">
        <h3 className="m-0 text-[15px] font-semibold">{t('Sinov protokoli')} № {b(p.raqam)}{p.qoralama ? ` — ${t('QORALAMA (yuborilmagan)')}` : ''}</h3>
        <Jadval qatorlar={[
          [t('Obyekt'), b(p.obyekt)], [t('Konstruksiya / qism'), b(p.konstruksiya)], ['АОСР', p.aosr ? `№ ${p.aosr}` : '—'], [t('Buyurtma bergan (pudratchi)'), b(p.pudratchi)],
          [t('Laboratoriya'), b(p.laboratoriya)], [t('Sinov turi'), t(p.sinov)], [t('Beton markasi / sinfi'), b(p.maydon.marka_sinf)], [t('Quyma sanasi'), quyma ? sanaKun(quyma) : '—'],
          [t('Sinov (protokol) sanasi'), p.sana ? sanaKun(p.sana) : '—'], [t('Yosh'), yosh == null || yosh === '' ? '—' : `${yosh} ${t('kun')}`], [t('Norma'), b(p.standart)],
        ]} />
        {p.kublar.length > 0 && (
          <table className="w-full border-collapse text-[13px]" data-testid="paket-kublar">
            <thead><tr><th className="border border-border px-2 py-1 text-left">{t('Kub')}</th><th className="border border-border px-2 py-1 text-right">{t('MPa')}</th></tr></thead>
            <tbody>{p.kublar.map((v, i) => <tr key={i}><td className="border border-border px-2 py-1">{i + 1}</td><td className="border border-border px-2 py-1 text-right tabular-nums">{v}</td></tr>)}</tbody>
          </table>)}
        <Jadval qatorlar={[
          [t('O‘rtacha'), orta == null ? '—' : `${orta} MPa`], [t('Eng kichik'), stat ? `${stat.min} MPa` : '—'], [t('Variatsiya koeffitsiyenti'), stat?.variatsiya == null ? '—' : `${stat.variatsiya}%`],
          [Number(yosh) > 0 && Number(yosh) < 28 ? t('{n} kunlik talab (MPa)', { n: Number(yosh) }) : t('Loyiha talabi'), p.maydon.talab_mpa ? `${p.maydon.talab_mpa} MPa` : '—'], [t('Natija'), natija], [t('Xulosa'), b(p.xulosa)],
        ]} />
        <div className="grid grid-cols-2 gap-6 pt-6 text-[12px]">
          <div className="border-t border-black pt-1">{t('Laboratoriya mas’uli (F.I.Sh., imzo)')}</div>
          <div className="border-t border-black pt-1">{t('Qabul qildi (F.I.Sh., imzo)')}</div>
        </div>
      </section>
      <section className="space-y-1" data-testid="paket-jurnal">
        <h3 className="m-0 text-[14px] font-semibold">{t('Sinov jurnali qatori')}</h3>
        <p className="m-0 text-[13px] tabular-nums">{[p.sana ? sanaKun(p.sana) : '—', `№ ${b(p.raqam)}`, b(p.obyekt), b(p.konstruksiya), b(p.maydon.marka_sinf), yosh == null || yosh === '' ? '—' : `${yosh} ${t('kun')}`,
          orta == null ? '—' : `${orta} MPa`, p.maydon.talab_mpa ? `${t('talab')} ${p.maydon.talab_mpa}` : '—', natija].join(' | ')}</p>
      </section>
      <section className="space-y-1" data-testid="paket-xabar">
        <h3 className="m-0 text-[14px] font-semibold">{t('Xabarnoma')}</h3>
        {p.qoralama ? <p className="m-0 text-[13px]">{t('Yuborilgach protokol pudratchiga platforma ichida taqdim qilinadi. «Mos emas» yoki «noma‘lum» bo‘lsa predpisaniya ochiladi.')}</p> : <>
          <p className="m-0 text-[13px]">{t('Pudratchi «{nom}» ga protokol platforma ichida yetkazilgan.', { nom: p.pudratchi ?? '—' })}</p>
          {p.predpisaniya != null && <p className="m-0 text-[13px]">{t('Predpisaniya ochilgan — qayta sinov talab qilinadi.')}</p>}
          <p className="m-0 text-[13px] text-text-dim">{t('Texnik nazorat natijani faqat pudratchi unga laboratoriya natijasi ruxsatini bergan bo‘lsa ko‘radi. Tizimdan tashqariga hech narsa yuborilmaydi.')}</p>
        </>}
      </section>
    </div>
  );
}

export function PaketOynasi({ p, yopish, testid = 'lab-paket' }: { p: PaketMalumot; yopish: () => void; testid?: string }) {
  return createPortal(
    <div className="lab-chop" role="dialog" aria-modal="true" aria-label={p.qoralama ? t('Oldindan ko‘rish') : t('Hujjatlar paketi')} data-testid={testid}>
      <style>{`
        .lab-chop{position:fixed;inset:0;z-index:1000;background:#fff;color:#000;overflow:auto;padding:16px;--text:#000;--text-dim:#444;--border:#bbb}
        .lab-chop .lab-varaq{max-width:720px;margin:0 auto;color:#000}
        .lab-chop dt{color:#444}
        @media print{body *{visibility:hidden}.lab-chop,.lab-chop *{visibility:visible}.lab-chop{position:absolute;inset:auto;left:0;top:0;width:100%;overflow:visible;padding:0}.lab-chop .lab-amal{display:none!important}@page{size:A4 portrait;margin:14mm}}
      `}</style>
      <div className="lab-varaq space-y-4">
        <div className="lab-amal flex flex-wrap gap-2">
          <button type="button" className="fz-btn fz-btn--primary" onClick={() => window.print()}><Printer size={14} aria-hidden="true" /> {t('Chop etish')}</button>
          <button type="button" className="fz-btn" onClick={yopish}><X size={14} aria-hidden="true" /> {t('Yopish')}</button>
        </div>
        <PaketHujjati p={p} />
        <QuraiBelgisi manba="hujjat" />
      </div>
    </div>, document.body);
}
