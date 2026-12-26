/**
 * To'lovlar: bitta savol — «Bu oy pul keldimi?» (docs/VIZUAL.md). Tepada xulosa va oylar rasmi, keyin loyiha › shartnoma bo'yicha
 * to'lov kiritish, pastda yozilgan to'lovlar. To'lov — haqiqiy pul harakati: ustama qo'llanmaydi.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Plus, Undo2 } from 'lucide-react';
import { sbT2BuxDashboardOl, sbT2TolovlarOl, sbT2TolovOchir, type BuxDashboard, type Tolov } from '../api/t2-buxgalteriya';
import { sbT2ShartnomalarOl, type Shartnoma } from '../api/t2-shartnoma';
import { TolovForma } from '../components/moliya/TolovForma';
import { JuftUstun, Ochilma, OyUstunlari, shkala } from '../components/vizual/Chizma';
import { bugunToshkent } from '../lib/aosr-sana';
import { FmtN } from '../lib/format';
import { loyihaBoyicha, tolovKorinishi, type ShartnomaPuli } from '../lib/moliya/tolov-korinish';
import { qisqa, qisqaSom } from '../lib/vizual/matn';
import { tasdiqSora } from '../umumiy/ui/Tasdiq';
import { toast } from '../umumiy/ui/Toast';
import { useIyerarxiya, loyihaNomi } from '../umumiy/ui/useIyerarxiya';
import { Sahifa } from '../umumiy/ui/Sahifa';
import { t } from '../i18n/til';
import { useKompaniya } from './KompaniyaTanlov';

const TUR_NOM: Record<Tolov['tur'], string> = { avans: 'Avans', tolov: 'To‘lov', qaytarim: 'Qaytarim' };
const ENG_KOP = 20;
const kun = (s: string) => (/^\d{4}-\d{2}-\d{2}/.test(s) ? `${s.slice(8, 10)}.${s.slice(5, 7)}.${s.slice(0, 4)}` : s);

/** Har ro'yxat alohida: biri o'qilmasa (server band) qolganlari ishlayveradi. null — hali o'qilmagan. */
type Malumot = { kid: number; dash: BuxDashboard[] | null; tolovlar: Tolov[] | null; shartnomalar: Shartnoma[] | null };

export default function TestTolov() {
  const { joriy, superadmin } = useKompaniya();
  const kid = joriy?.id ?? 0;
  const yozadi = !!superadmin || !joriy?.permissions || joriy.permissions.includes('financial.write');
  const manba = useIyerarxiya(kid || null, true);
  const [d, setD] = useState<Malumot | null>(null);
  const [xato, setXato] = useState<string | null>(null);
  const [forma, setForma] = useState<{ shartnomaId: number | null } | null>(null);
  const [qidiruv, setQidiruv] = useState('');
  const [hammasi, setHammasi] = useState(false);

  const yukla = useCallback(async () => {
    if (!kid) return;
    setXato(null);
    /* O'qilmagan ro'yxat «to'lov yo'q» deb ko'rsatilmaydi: buxgalter bor to'lovni ikkinchi marta kiritib yuboradi. */
    const ol = async <K extends 'dash' | 'tolovlar' | 'shartnomalar'>(k: K, soro: Promise<{ ok: boolean; qatorlar?: unknown; code?: string; error?: string }>, tayyorla: (q: never[]) => NonNullable<Malumot[K]>) => {
      const r = await soro.catch((e: unknown) => ({ ok: false, qatorlar: undefined, code: undefined, error: e instanceof Error ? e.message : undefined }));
      if (!r.ok || !Array.isArray(r.qatorlar)) { if (r.code !== 'ABORTED') setXato(r.error || t('Server javobi to‘liq emas.')); return; }
      const q = tayyorla(r.qatorlar as never[]);
      setD((x) => ({ ...(x && x.kid === kid ? x : { kid, dash: null, tolovlar: null, shartnomalar: null }), [k]: q }));
    };
    await Promise.all([
      ol('dash', sbT2BuxDashboardOl(kid), (q) => q as BuxDashboard[]),
      ol('tolovlar', sbT2TolovlarOl(), (q) => (q as Tolov[]).filter((x) => x.kompaniya_id === kid)),
      ol('shartnomalar', sbT2ShartnomalarOl(kid, false), (q) => (q as Shartnoma[]).filter((x) => x.holat !== 'bekor')),
    ]);
  }, [kid]);
  useEffect(() => { void yukla(); }, [yukla]);

  const m = d && d.kid === kid ? d : null;
  const korinish = useMemo(() => (m?.tolovlar ? tolovKorinishi(m.tolovlar, bugunToshkent(), qisqaSom) : null), [m?.tolovlar]);
  const loyihalar = useMemo(() => (m?.dash && m.tolovlar && m.shartnomalar ? loyihaBoyicha(m.dash, new Map(m.shartnomalar.map((s) => [s.id, s.loyiha_id])), new Map((manba?.loyihalar ?? []).map((l) => [l.id, l.nom])), new Set(m.tolovlar.map((x) => x.shartnoma_id))) : []), [m, manba]);
  const raqam = useMemo(() => new Map((m?.shartnomalar ?? []).map((s) => [s.id, s.raqam])), [m]);
  const sh = shkala(loyihalar.flatMap((l) => l.shartnomalar.flatMap((s) => [s.dogSumma, s.tolangan])));
  const q = qidiruv.trim().toLowerCase();
  /* ?tolov=ID — jurnaldagi hujjat havolasi: aynan shu to'lov ko'rsatiladi. */
  const [sorov, setSorov] = useSearchParams();
  const tanlangan = Number(sorov.get('tolov')) || null;
  /* ?shartnoma=ID — «Tizim topdi»dan: aynan shu shartnoma ochiq va uning to'lovlari. */
  const shTanlangan = Number(sorov.get('shartnoma')) || null;
  const hammasiniKor = () => setSorov((p) => { p.delete('tolov'); p.delete('shartnoma'); return p; }, { replace: true });
  const mos = (m?.tolovlar ?? []).filter((x) => (tanlangan != null ? x.id === tanlangan : shTanlangan != null && x.shartnoma_id !== shTanlangan ? false : !q || `${x.izoh ?? ''} ${raqam.get(x.shartnoma_id) ?? ''} ${kun(x.sana)}`.toLowerCase().includes(q)));
  const korinadi = hammasi ? mos : mos.slice(0, ENG_KOP);

  const bekor = async (x: Tolov) => {
    if (!(await tasdiqSora({ matn: t('Bu to‘lov bekor qilinsinmi? Yozuv tarixda qoladi, summa hisobdan chiqadi.'), xavfli: true }))) return;
    const r = await sbT2TolovOchir(x.id, x.versiya);
    toast(r.ok ? t('To‘lov bekor qilindi.') : r.error || r.sabab || t('To‘lov bekor qilinmadi'), r.ok ? 'ok' : 'danger');
    if (r.ok) await yukla();
  };

  const shartnomaQatori = (s: ShartnomaPuli) => (
    <li key={s.id}>
      <Ochilma testId={`tolov-shartnoma-${s.id}`} ochiq={s.id === shTanlangan} bosh={<span className="flex flex-col gap-1.5">
        <span className="min-w-0 break-words text-[14px] font-medium">№ {s.raqam}{s.nom ? ` · ${s.nom}` : ''}{s.taraf && <span className="block text-[12px] font-normal text-text-mute">{s.taraf}</span>}</span>
        <JuftUstun m={{ tur: 'juft', asosNomi: t('Shartnoma'), haqiqiyNomi: t('To‘langan'), asos: s.dogSumma, haqiqiy: s.tolangan, birlik: null }} matn={(v) => (v == null ? t('noma’lum') : qisqa(v))} yomon={false} sh={sh} />
      </span>}>
        <dl className="m-0 grid grid-cols-[1fr_auto] gap-x-4 gap-y-1.5 text-[13px]">
          {([[t('Shartnoma summasi'), s.dogSumma], [t('Tasdiqlangan F-2 (ustamasiz)'), s.bajarilgan], [t('To‘langan'), s.tolangan], [t('F-2 dan to‘lanmagani'), s.debitor], [t('F-2 dan ortiq to‘langani'), s.avans]] as const).map(([nom, v]) => (
            <div key={nom} className="contents"><dt className="text-text-dim">{nom}</dt><dd className="m-0 text-right tabular-nums">{v == null ? t('noma’lum') : <FmtN val={v} />}</dd></div>))}
        </dl>
        <p className="text-[12px] text-text-mute">{t('To‘lanmagani ustamasiz F-2 bo‘yicha. Rasmiy qarz (F-3, QQS bilan) «Qarzdorlik» sahifasida.')} <Link className="underline" to="/admin/qarzdorlik">{t('Qarzdorlikni ochish')}</Link></p>
        {yozadi && <button type="button" className="fz-btn fz-btn--primary min-h-[44px] self-start" onClick={() => setForma({ shartnomaId: s.id })}><Plus />{t('Shu shartnomaga to‘lov kiritish')}</button>}
      </Ochilma>
    </li>
  );

  return (
    <Sahifa sarlavha={t('To‘lovlar')} amallar={yozadi ? <button type="button" onClick={() => setForma({ shartnomaId: null })} disabled={!m?.shartnomalar?.length} className="fz-btn fz-btn--primary min-h-[44px]"><Plus /> {t('To‘lov kiritish')}</button> : undefined}>
      <div className="flex flex-col gap-4">
        {!kid && <p className="text-[13px] text-text-mute">{t('Avval kompaniyani tanlang.')}</p>}
        {xato && <div role="alert" className="fz-note fz-note--danger flex-wrap"><span>{t('To‘lovlarni o‘qib bo‘lmadi')}: {xato}{m?.shartnomalar && !m.tolovlar ? ` ${t('Yozilgan to‘lovlar ko‘rinmayapti: takror kiritishdan ehtiyot bo‘ling.')}` : ''}</span><button type="button" className="fz-btn" onClick={() => void yukla()}>{t('Qayta urinish')}</button></div>}
        {!m && !xato && kid > 0 && <div className="skel h-40 rounded-lg" role="status" aria-label={t('Yuklanmoqda…')} />}

        {korinish && <section className="fz-panel" aria-label={korinish.oylar.nom}>
          <p className="text-[20px] font-semibold leading-snug" data-testid="tolov-xulosa">{korinish.bosh}</p>
          {korinish.kelgan.length > 0 && <OyUstunlari m={korinish.oylar} balandlik={96} />}
          {korinish.izoh && <p className="text-[12.5px] text-text-dim">{korinish.izoh}</p>}
        </section>}

        {m?.shartnomalar && m.shartnomalar.length === 0 && <div className="fz-note fz-note--info"><span>{t('To‘lov shartnomaga yoziladi. Avval shartnomani kiriting.')} <Link className="underline" to="/admin/shartnoma-liniya">{t('Shartnoma liniyasini ochish')}</Link></span></div>}

        {loyihalar.length > 0 && <section aria-label={t('Shartnomalar bo‘yicha')} className="flex flex-col gap-3">
          <h2 className="text-[15px] font-semibold">{t('Shartnomalar bo‘yicha')}</h2>
          {loyihalar.map((l) => <div key={l.id ?? 'yoq'} data-testid={`tolov-loyiha-${l.id ?? 'yoq'}`}>
            <h3 className="mb-1.5 text-[13px] font-medium text-text-mute">{l.id != null && l.nom == null ? t('Loyihasi aniqlanmagan') : loyihaNomi(l.nom)}</h3>
            <ul className="m-0 flex list-none flex-col gap-2 p-0">{l.shartnomalar.map(shartnomaQatori)}</ul>
          </div>)}
        </section>}

        {tanlangan != null && m?.tolovlar && <div className="fz-note fz-note--info flex-wrap" data-testid="tolov-tanlangan"><span>{mos.length ? t('Jurnaldan ochilgan to‘lov ko‘rsatilmoqda.') : t('Bu to‘lov topilmadi (bekor qilingan yoki boshqa kompaniyaniki).')}</span><button type="button" className="fz-btn" onClick={hammasiniKor}>{t('Hamma to‘lovlar')}</button></div>}

        {shTanlangan != null && tanlangan == null && m && <div className="fz-note fz-note--info flex-wrap" data-testid="tolov-shartnoma-tanlangan"><span>{t('Shartnoma № {n} bo‘yicha to‘lovlar ko‘rsatilmoqda.', { n: raqam.get(shTanlangan) ?? shTanlangan })}</span><button type="button" className="fz-btn" onClick={hammasiniKor}>{t('Hamma to‘lovlar')}</button></div>}

        {m?.tolovlar && m.tolovlar.length > 0 && <section aria-label={t('Yozilgan to‘lovlar')} className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-[15px] font-semibold">{t('Yozilgan to‘lovlar')} <span className="font-normal text-text-mute">{m.tolovlar.length}</span></h2>
            <input type="search" className="input h-11 w-full px-3 text-[14px] sm:w-72" value={qidiruv} onChange={(e) => setQidiruv(e.target.value)} placeholder={t('Shartnoma raqami, izoh yoki sana')} aria-label={t('To‘lov qidirish')} />
          </div>
          <ul className="m-0 list-none divide-y divide-border rounded-lg border border-border bg-surface p-0">
            {korinadi.map((x) => (
              <li key={x.id} className="flex items-center gap-3 px-3 py-2.5" data-testid={`tolov-${x.id}`}>
                <span className="min-w-0 flex-1 text-[14px]"><span className="font-medium">№ {raqam.get(x.shartnoma_id) ?? t('noma’lum shartnoma')}</span>
                  <span className="block break-words text-[12.5px] text-text-dim">{kun(x.sana)} · {t(TUR_NOM[x.tur] ?? x.tur)}{x.izoh ? ` · ${x.izoh}` : ''}</span></span>
                <b className="shrink-0 text-right text-[14px] tabular-nums"><FmtN val={Math.abs(x.summa)} />{x.tur === 'qaytarim' && <span className="block text-[11.5px] font-normal text-text-mute">{t('qaytarilgan')}</span>}</b>
                {yozadi && <button type="button" className="fz-btn fz-btn--ghost fz-btn--icon min-h-[44px] min-w-[44px]" aria-label={t('To‘lovni bekor qilish: {sana}', { sana: kun(x.sana) })} title={t('Bekor qilish')} onClick={() => void bekor(x)}><Undo2 /></button>}
              </li>))}
            {korinadi.length === 0 && <li className="px-3 py-4 text-[13px] text-text-dim">{t('Bunday to‘lov topilmadi.')}</li>}
          </ul>
          {!hammasi && mos.length > ENG_KOP && <button type="button" className="fz-btn min-h-[44px] self-center" onClick={() => setHammasi(true)}>{t('Yana {n} ta', { n: mos.length - ENG_KOP })}</button>}
        </section>}
      </div>
      {forma && m?.shartnomalar && <TolovForma kompaniyaId={kid} shartnomalar={m.shartnomalar} shartnomaId={forma.shartnomaId} yop={() => setForma(null)} onSaved={() => void yukla()} />}
    </Sahifa>
  );
}
