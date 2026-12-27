/**
 * ProtokolKarta.tsx — yuborilgan protokol TO‘LIQ: obyekt, element, klass/talab, qiymat, yosh, sanalar, xulosa, kim;
 * chop ko‘rinishi (brauzer «PDF sifatida saqlash») QURAI belgisi bilan. Faqat serverda bor ma’lumot — yo‘q bo‘lsa «—».
 */
import { useCallback, useEffect, useState } from 'react';
import { Paperclip, Printer } from 'lucide-react';
import { sorovTafsilotOl, type SorovTafsilot } from '../../api/t2-lab-sorov';
import { hujjatYuklabOlishUrl } from '../../api/t2-hujjat-canonical';
import { KorishHavola } from '../../umumiy/koruvchi/useKoruvchi';
import { natijaMaslahati } from '../../lib/laboratoriya/sinov-maslahat';
import { t } from '../../i18n/til';
import { RoyxatSkeleti, XatoQayta } from './holat';
import { KUB_MAYDON, sanaKun, yoshKun } from './protokol-tekshiruv';
import { PaketOynasi, paketTafsilotdan } from './LabPaket';

const NATIJA: Record<string, string> = { mos: 'Mos', mos_emas: 'Mos emas', nomalum: 'Noma‘lum', kutilmoqda: 'Kutilmoqda' };

function Varaq({ d, namuna }: { d: SorovTafsilot; namuna?: string | null }) {
  const s = d.sorov as SorovTafsilot['sorov'] & { yosh_kun_hisob?: number | null };
  const m = s.natija_maydon ?? {};
  const matn = (v: unknown) => (v == null || v === '' ? null : String(v));
  const hisob = s.yosh_kun_hisob ?? yoshKun(matn(m.quyma_sana), s.protokol_sana);
  const yosh = matn(m.yosh_kun);
  const zid = s.natija === 'mos' && natijaMaslahati(s.sinov_turi, m)?.natija === 'mos_emas';
  const qatorlar: Array<[string, string | null]> = [
    [t('Obyekt'), s.obyekt_nom],
    [t('Konstruksiya / qism'), [s.konstruksiya ?? s.namuna ?? namuna, s.joy].filter(Boolean).join(' · ') || null],
    ['АОСР', s.aosr_raqam ? `№ ${s.aosr_raqam}` : null],
    [t('Namuna (belgisi)'), s.namuna ?? namuna ?? null],
    [t('Sinov turi'), s.sinov_nom],
    [t('Norma'), matn(m.standart_tahrir)],
    ...s.maydonlar.filter((f) => !['yosh_kun', 'quyma_sana'].includes(f.kalit) && (!KUB_MAYDON.test(f.kalit) || m[f.kalit] != null)).map((f): [string, string | null] => [t(f.nom), matn(m[f.kalit]) == null ? null : `${matn(m[f.kalit])}${f.birlik ? ` ${f.birlik}` : ''}`]),
    ...(s.maydonlar.some((f) => f.kalit === 'quyma_sana') ? [[t('Quyma sanasi'), m.quyma_sana ? sanaKun(String(m.quyma_sana)) : null] as [string, string | null]] : []),
    [t('Sinov (protokol) sanasi'), s.protokol_sana ? sanaKun(s.protokol_sana) : null],
    ...(s.maydonlar.some((f) => f.kalit === 'yosh_kun') ? [[t('Yosh'), yosh ?? (hisob == null ? null : String(hisob))] as [string, string | null]] : []),
    [t('Laboratoriya'), s.lab_nom],
    [t('Buyurtma bergan (pudratchi)'), s.beruvchi_nom],
  ];
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <b className="text-sm">{t('Sinov protokoli')} № {s.protokol_raqam ?? '—'}</b>
        <span className={`fz-stamp ${s.natija === 'mos' ? 'fz-stamp--ok' : s.natija === 'mos_emas' ? 'fz-stamp--danger' : 'fz-stamp--warn'}`} data-testid="karta-natija">{t(NATIJA[s.natija] ?? s.natija)}</span>
      </div>
      {zid && <p role="alert" className="text-xs font-semibold text-danger">{t('Diqqat: yozilgan qiymat talabni qanoatlantirmaydi, natija esa «Mos».')}</p>}
      <dl className="grid grid-cols-[minmax(110px,auto)_minmax(0,1fr)] gap-x-3 gap-y-1 text-[13px]">
        {qatorlar.map(([nom, v]) => [<dt key={`${nom}-n`} className="text-text-dim">{nom}</dt>, <dd key={`${nom}-v`} className="m-0 break-words">{v ?? '—'}</dd>])}
      </dl>
      {yosh != null && hisob != null && Number(yosh) !== hisob && <p className="text-xs text-warn">{t('Sanalar bo‘yicha: {n} kun', { n: hisob })}</p>}
      <div className="text-[13px]"><span className="text-text-dim">{t('Xulosa')}: </span><span className="whitespace-pre-wrap">{s.xulosa || '—'}</span></div>
    </div>
  );
}

/** Chop ko‘rinishi = yuborishdan oldin ko‘rilgan hujjatning o‘zi (kublar, o‘rtacha, talab, xulosa). */
export function ProtokolKarta({ d, namuna }: { d: SorovTafsilot; namuna?: string | null }) {
  const [chop, setChop] = useState(false);
  const [paket, setPaket] = useState(false);
  return (
    <section className="space-y-2 rounded border border-border p-3" data-testid="protokol-karta">
      <Varaq d={d} namuna={namuna} />
      {d.hujjatlar.length > 0 && <ul>{d.hujjatlar.map((h) => (
        <li key={h.document_id} className="text-xs"><KorishHavola className="text-accent underline" url={hujjatYuklabOlishUrl(h.document_id)} nom={h.fayl} kalit={`doc:${h.document_id}`}><Paperclip size={11} className="mr-1 inline" />{h.fayl ?? `#${h.document_id}`}</KorishHavola></li>))}</ul>}
      <button type="button" className="fz-btn fz-btn--sm" onClick={() => setChop(true)}><Printer size={13} aria-hidden="true" /> {t('Chop ko‘rinishi')}</button>
      {d.sorov.natija !== 'kutilmoqda' && <button type="button" className="fz-btn fz-btn--sm fz-btn--primary" onClick={() => setPaket(true)}>{t('Paket')}</button>}
      {paket && <PaketOynasi p={paketTafsilotdan(d, namuna)} yopish={() => setPaket(false)} />}
      {chop && <PaketOynasi p={paketTafsilotdan(d, namuna)} testid="lab-chop" yopish={() => setChop(false)} />}
    </section>
  );
}

/** Ro‘yxatdan tanlangan protokol (laboratoriya stoli): tafsilotni o‘zi oladi. */
export function ProtokolKartaYukla({ kompaniyaId, id, namuna, yangilash = 0 }: { kompaniyaId: number; id: number; namuna?: string | null; yangilash?: number }) {
  const [d, setD] = useState<SorovTafsilot | null>(null);
  const [xato, setXato] = useState('');
  const ol = useCallback(async () => {
    setD(null); setXato('');
    const r = await sorovTafsilotOl(kompaniyaId, id);
    if (!r.ok) { setXato(r.error); return; }
    if (!r.natija?.sorov || !Array.isArray(r.natija.sorov.maydonlar) || !Array.isArray(r.natija.hujjatlar)) { setXato(t('Server noto‘g‘ri javob qaytardi')); return; }
    setD(r.natija);
  }, [kompaniyaId, id]);
  useEffect(() => { void ol(); }, [ol, yangilash]);
  if (xato) return <XatoQayta matn={xato} qayta={() => void ol()} />;
  return d ? <ProtokolKarta d={d} namuna={namuna} /> : <RoyxatSkeleti qatorlar={3} />;
}
