import { useEffect, useMemo, useState } from 'react';
import { Lock, Hourglass } from 'lucide-react';
import { t } from '../../i18n/til';
import { pulMatni } from '../../lib/format-yagona';
import { f2Yorliq } from '../../lib/f2-holat-yorliq';
import { useF2Rejim } from '../../lib/useF2Rejim';
import type { F2TasdiqRejimi } from '../../lib/f2-lifecycle-workflow';
import { qarzSvodOl, type QarzShartnoma } from '../../api/t2-qarzdorlik';
import { tolovXabarlariOl } from '../../api/t2-tomon';
import { AktlarKesildi } from '../subpudrat/AktlarKesildi';
import { subAktlarOl, subBoshqaruvOl } from '../../api/t2-sub';
import { rahbarPanelOl, type RahbarPanel } from '../../api/t2-rahbar-panel';
import type { DebitorQator } from '../../lib/qarzdorlik/debitor';
import {
  YUKLANMOQDA, buyurtmachiGc, tomonManba, gcSub, okManba, platformaQatorlar, xatoManba,
  type Daraja, type Katak, type Manba, type NomalumSabab, type ZanjirQator, type PlatformaKalit,
} from '../../lib/tolov-zanjir/zanjir';
import type { SummaPaket } from '../../lib/summa-paket';
import type { SubAktQisqa, SubTopshiriq } from '../../api/t2-sub';
import type { TolovXabari } from '../../api/t2-tomon';
import { ObyektOptionlari } from '../../umumiy/ui/ObyektOptionlari';
import { obyektBelgisiz, obyektQarzi, qarz, shartnomaBelgisiz, shartnomaQarzi } from '../../lib/raqam-manba';
import { QabulBelgisiz } from '../../lib/raqam-manba/QabulBelgisiz';
import { useRaqamPanel } from '../../lib/raqam-manba/useRaqamPanel';
import { ShartnomaTolovShart } from '../../components/shartnoma-liniya/ShartnomaTolovShart';

const yorliq = 'text-[11px] font-medium uppercase tracking-wide text-text-mute';
/** Obyekt qarzi: panelda obyekt bo'lmasa noma'lum (null). */
const qarzObyektda = (p: RahbarPanel, id: number): number | null => {
  const o = p.obyektlar.find((x) => x.obyekt_id === id);
  return o ? obyektQarzi(p, o) : null;
};

const QATOR_NOM: Record<string, (rejim: F2TasdiqRejimi) => string> = {
  f2_ustamasiz: (r) => f2Yorliq('f2Holat', r), f2_ustamali: (r) => f2Yorliq('f2Holat', r),
  f3: () => t('F3 (hisob-faktura)'), tolangan: () => t('To‘langan'), qarz: () => t('Qarz (F3 − to‘lov)'),
  xabar_soni: () => t('Xabari kutilayotgan to‘lovlar soni'), xabar_summa: () => t('Xabari kutilayotgan to‘lovlar summasi'),
  sub_topshirilgan: () => t('Subpudratchiga topshirilgan (kelishilgan narx × hajm)'), sub_topshirilgan_qabul: () => t('Shundan qabul qilingan hajm bo‘yicha'),
  sub_qabul_akt_soni: () => t('Qabul qilingan subpudrat aktlari soni'), sub_qabul_akt_summa: () => t('Qabul qilingan subpudrat aktlari summasi'),
  sub_kreditor_qarz: () => t('Kreditor qarz (subpudratchiga)'), sub_tolangan: () => t('Subpudratchiga to‘langan'),
};
const DARAJA_NOM: Record<Daraja, () => string> = {
  qqs_bilan: () => t('QQS bilan'), ustamali: () => t('ustamali (QQS siz)'), ustamasiz: () => t('ustamasiz (QQS siz)'), qqs_siz: () => t('QQS siz'), soni: () => t('soni'),
};
const PLATFORMA_NOM: Record<PlatformaKalit, () => string> = {
  sub_brigada: () => t('Sub → brigada / ishchi'), sub_esf: () => t('Sub ESF'),
};
const SABAB_NOM: Record<NomalumSabab, () => string> = {
  obyekt_tanlang: () => t('obyekt tanlansa hisoblanadi'), shartnoma_kesim_yoq: () => t('shartnoma kesimida manba bermaydi'),
  malumot_yoq: () => t('ma‘lumot yo‘q'), manba_bermaydi: () => t('manba bermaydi'),
  f3_yoq: () => t('F-3 sotuvi yo‘q'),
};

/** Bitta katak: qiymat / noma'lum (0 emas) / ko'rinmaydi (ruxsat yo'q) / platforma kutilmoqda (raqamsiz). */
export function ZanjirKatak({ katak, soni = false, kalit }: { katak: Katak; soni?: boolean; kalit: string }) {
  const tid = `katak-${kalit}`;
  if (katak.holat === 'qiymat') return <span data-testid={tid} data-holat="qiymat" className="tabular-nums">{soni ? String(katak.qiymat) : pulMatni(katak.qiymat)}</span>;
  if (katak.holat === 'korinmaydi') return <span data-testid={tid} data-holat="korinmaydi" className="inline-flex items-center gap-1 text-text-mute"><Lock size={11} aria-hidden />{t('ko‘rinmaydi')}</span>;
  if (katak.holat === 'platforma') return <span data-testid={tid} data-holat="platforma" className="inline-flex items-center gap-1 rounded bg-surface-2 px-1.5 text-[11px] text-text-mute"><Hourglass size={11} aria-hidden />{t('Platforma kutilmoqda')}</span>;
  return <span data-testid={tid} data-holat="nomalum" className="text-text-mute">{t('noma‘lum')}{katak.sabab ? <span className="ml-1 text-[10.5px]">({SABAB_NOM[katak.sabab]()})</span> : null}</span>;
}

function Jadval({ sarlavha, qatorlar, yagona = false, tasdiqlangan = false }: { sarlavha: string; qatorlar: ZanjirQator[]; yagona?: boolean; tasdiqlangan?: boolean }) {
  const f2Rejim = useF2Rejim();
  return (
    <section aria-label={sarlavha} className="rounded-md border border-border/60 p-2">
      <h4 className="mb-1 text-[12.5px] font-semibold">{sarlavha}</h4>
      <table className="w-full text-[12px]">
        <tbody>
          {qatorlar.map((q) => (
            <tr key={q.kalit} className="border-t border-border/40">
              <td className="py-1 pr-2">{yagona && q.kalit === 'qarz' ? (tasdiqlangan ? t('Qarz (tasdiqlangan F2 − to‘lov; manfiy — avans)') : t('Qarz (qabul qilingan F2 − to‘lov; manfiy — avans)')) : QATOR_NOM[q.kalit](f2Rejim)}</td>
              <td className={`py-1 pr-2 ${yorliq}`}>{DARAJA_NOM[q.daraja]()}</td>
              <td className="py-1 text-right" {...(q.kalit === 'qarz' && q.katak.holat === 'qiymat' ? { 'data-ai-korsatkich': 'qarz', 'data-ai-nom': 'Buyurtmachi qarzi' } : {})}><ZanjirKatak katak={q.katak} kalit={q.kalit} soni={q.daraja === 'soni'} /></td>
            </tr>))}
        </tbody>
      </table>
    </section>
  );
}

/**
 * To‘lov zanjiri paneli: Buyurtmachi → GC → sub. FAQAT mavjud RPC'lar; yangi hisob yo‘q.
 * Qarzdorlik sahifasi ichida (yangi menyu/sahifa yo‘q). `shartnomalar` — sahifa allaqachon yuklagan kreditor ro‘yxati (qo‘shimcha so‘rov yo‘q).
 */
export function TolovZanjirPaneli({ kid, shartnomalar }: { kid: number; shartnomalar: QarzShartnoma[] | null }) {
  const [obyektId, setObyektId] = useState<number | null>(null);
  const [shartnomaId, setShartnomaId] = useState<number | null>(null);
  const [debitor, setDebitor] = useState<Manba<DebitorQator[]>>(YUKLANMOQDA);
  const [xabarlar, setXabarlar] = useState<Manba<TolovXabari[]>>(YUKLANMOQDA);
  const [aktlar, setAktlar] = useState<Manba<SubAktQisqa[]>>(YUKLANMOQDA); const [aktKesik, setAktKesik] = useState<{ n: number; j: number | undefined } | null>(null);
  const [topshiriqlar, setTopshiriqlar] = useState<Manba<SubTopshiriq[]> | null>(null);
  const [f2Paket, setF2Paket] = useState<Manba<SummaPaket | null> | null>(null);

  useEffect(() => {
    let bekor = false;
    setDebitor(YUKLANMOQDA); setXabarlar(YUKLANMOQDA); setAktlar(YUKLANMOQDA);
    void qarzSvodOl(kid).then((r) => { if (!bekor) setDebitor(r.ok ? okManba(r.qatorlar) : xatoManba(r.error)); });
    void tolovXabarlariOl(kid, { yonalish: 'menga', holat: 'xabar' }).then((r) => { if (!bekor) setXabarlar(tomonManba(r, (n: TolovXabari[]) => n)); });
    void subAktlarOl(kid, 'kelgan').then((r) => { if (bekor) return; setAktlar(tomonManba(r, (n) => n.aktlar)); setAktKesik(r.ok ? { n: r.natija.aktlar.length, j: r.natija.jami_soni } : null); });
    return () => { bekor = true; };
  }, [kid]);

  // Obyekt kesimida (og‘ir/obyektga bog‘liq) manbalar: sub topshiriqlari va F2 ustamali paketi.
  useEffect(() => {
    setTopshiriqlar(null); setF2Paket(null);
    if (obyektId == null) return undefined;
    let bekor = false;
    setTopshiriqlar(YUKLANMOQDA); setF2Paket(YUKLANMOQDA);
    void subBoshqaruvOl(kid, obyektId).then((r) => { if (!bekor) setTopshiriqlar(tomonManba(r, (n) => n.topshiriqlar)); });
    void rahbarPanelOl({ kompaniyaId: kid, obyektId }).then((r) => { if (!bekor) setF2Paket(r.ok ? okManba(r.natija.kartalar.bajarildi.jami) : xatoManba(r.error, r.code)); });
    return () => { bekor = true; };
  }, [kid, obyektId]);

  const obyektlar = useMemo(() => {
    const m = new Map<number, string>();
    if (debitor.holat === 'ok') for (const q of debitor.data) for (const o of q.obyektlar) m.set(o.id, o.nom);
    for (const s of shartnomalar ?? []) for (const o of s.obyektlar) m.set(o.id, o.nom);
    return [...m.entries()].map(([id, nom]) => ({ id, nom }));
  }, [debitor, shartnomalar]);
  const shartnomaRoyxat = useMemo(() => {
    const m = new Map<number, string>();
    if (debitor.holat === 'ok') for (const q of debitor.data) if (q.yonalish === 'debitor') m.set(q.shartnoma_id, `${q.raqam ?? q.shartnoma_id} · ${q.kontragent ?? '—'}`);
    for (const s of shartnomalar ?? []) if (s.turi === 'subpudrat') m.set(s.shartnoma_id, `${s.raqam} · ${s.kontragent ?? '—'}`);
    return [...m.entries()].map(([id, nom]) => ({ id, nom }));
  }, [debitor, shartnomalar]);

  const kesim = { obyektId, shartnomaId };
  const kreditor: Manba<QarzShartnoma[]> = shartnomalar ? okManba(shartnomalar) : YUKLANMOQDA;
  // Qarz qatori — Rahbar paneli bilan bitta manba; panel o'qilmasa F3 − to'lov qatori qoladi.
  const panel = useRaqamPanel(kid).p;
  const yagonaQarz = !panel ? null : shartnomaId != null ? shartnomaQarzi(panel, shartnomaId) : obyektId != null ? qarzObyektda(panel, obyektId) : qarz(panel).qiymat;
  const belgisiz = !!panel && (shartnomaId != null ? shartnomaBelgisiz(panel, shartnomaId) : obyektId != null ? obyektBelgisiz(panel, obyektId) : qarz(panel).asos === 'belgisiz');
  const buyurtmachi = buyurtmachiGc({ debitor, kesim, f2Paket, xabarlar }).map((q): ZanjirQator => (!panel || q.kalit !== 'qarz' ? q
    : { ...q, katak: yagonaQarz == null ? { holat: 'nomalum', sabab: 'malumot_yoq' } : { holat: 'qiymat', qiymat: yagonaQarz } }));
  const sub = gcSub({ topshiriqlar, aktlar, kreditor, kesim });
  const kirit = 'rounded-md border border-border bg-surface px-2 py-1 text-[12px] text-text';

  return (
    <details open className="fz-panel text-[12.5px]" aria-label={t('To‘lov zanjiri')} data-testid="tolov-zanjir">
      <summary className="cursor-pointer text-[13px] font-semibold">{t('To‘lov zanjiri: buyurtmachi → bosh pudratchi → subpudratchi')}</summary>
      <p className="mt-1 text-[11px] text-text-mute">{t('Har summa darajasi bilan yoziladi. «noma‘lum» — 0 emas; «ko‘rinmaydi» — sizga ruxsat yo‘q.')}</p>
      <div className="mt-2 flex flex-wrap gap-2">
        <select aria-label={t('Obyekt kesimi')} className={kirit} value={obyektId ?? ''} onChange={(e) => setObyektId(e.target.value ? Number(e.target.value) : null)}>
          <option value="">{t('Hamma obyektlar')}</option>
          <ObyektOptionlari yordamchi obyektlar={obyektlar} />
        </select>
        <select aria-label={t('Shartnoma kesimi')} className={kirit} value={shartnomaId ?? ''} onChange={(e) => setShartnomaId(e.target.value ? Number(e.target.value) : null)}>
          <option value="">{t('Hamma shartnomalar')}</option>
          {shartnomaRoyxat.map((o) => <option key={o.id} value={o.id}>{o.nom}</option>)}
        </select>
      </div>
      {belgisiz && <QabulBelgisiz obyektId={obyektId} />}
      {aktKesik && <AktlarKesildi korinadi={aktKesik.n} jami={aktKesik.j} />}
      <div className="mt-2 grid gap-2 lg:grid-cols-3">
        <Jadval sarlavha={t('1. Buyurtmachi → bosh pudratchi')} qatorlar={buyurtmachi} yagona={!!panel} tasdiqlangan={belgisiz || (!!panel && qarz(panel).asos === 'tasdiqlangan')} />
        <Jadval sarlavha={t('2. Bosh pudratchi → subpudratchi')} qatorlar={sub} />
        <section aria-label={t('3. Platforma kutilmoqda')} className="rounded-md border border-dashed border-border p-2">
          <h4 className="mb-1 text-[12.5px] font-semibold">{t('3. Platforma kutilmoqda')}</h4>
          <ul className="space-y-1">
            {platformaQatorlar().map((p) => (
              <li key={p.kalit} className="flex items-center justify-between gap-2 border-t border-border/40 pt-1 text-[12px]">
                <span>{PLATFORMA_NOM[p.kalit]()}</span><ZanjirKatak katak={p.katak} kalit={p.kalit} />
              </li>))}
          </ul>
        </section>
      </div>
      <div className="mt-2">
        {shartnomaId == null
          ? <p className="m-0 rounded-md border border-border/60 p-2 text-[12px] text-text-mute" data-testid="shart-shartnoma-tanlang">{t('Ushlanma, avans zachoti va yakuniy qabul sanasi shartnoma bo‘yicha: yuqorida shartnomani tanlang.')}</p>
          : <ShartnomaTolovShart key={shartnomaId} kompaniyaId={kid} shartnomaId={shartnomaId} ochiq />}
      </div>
    </details>
  );
}
