/**
 * Buyurtmachi uyining uch soni (har biri ochiladi): tasdig'ingizni kutayotgan hujjat, aktlardagi bahsli qator, qabul qilingan
 * va to'langan pul; `ObyektYoli` - har obyektga bitta yo'l rasmi (shartnoma → fakt → qabul → to'lov). Pul serverdan (QQS bilan); null = «—».
 */
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { t } from '../../i18n/til';
import { qatorIzohlariOl, taqdimlarOl, type Bugun, type BugunObyekt } from '../../api/t2-tomon';
import { kutishJami, nullJami, portfelJami, TAQDIM_RESURS_NOMI } from './bugun-yordam';
import { bajarilishFoizi, foizMatni } from './obyekt-portali-yordam';
import { pulsizJavob } from './pul-yopiq';
import { pul } from './tomon-yordam';

const AKT_CHEGARA = 6;

export type BahsAkt = { taqdimId: number; nom: string; obyekt: string | null; soni: number };
/** null — hisoblab bo'lmadi (server akt bog'lanishini yoki izohni bermadi): 0 emas. */
export type Bahs = { jami: number; aktlar: BahsAkt[]; tekshirildi: number; aktSoni: number } | null;

/** Oxirgi F-2 taqdimlaridagi ochiq (hal qilinmagan) qator izohlari — qatorlar soni, izohlar soni emas. */
export async function bahsliQatorlar(kompaniyaId: number): Promise<Bahs> {
  const r = await taqdimlarOl(kompaniyaId, { yonalish: 'kelgan' });
  if (!r.ok || !Array.isArray(r.natija)) return null;
  const f2 = r.natija.filter((x) => x.resurs === 'f2').sort((a, b) => b.id - a.id);
  const tekshiriladi = f2.slice(0, AKT_CHEGARA);
  const aktlar: BahsAkt[] = [];
  for (const x of tekshiriladi) {
    if (x.manba_jadval !== 't2_akt' || x.manba_id == null) return null;
    const i = await qatorIzohlariOl(kompaniyaId, x.manba_id, x.aloqa_id);
    if (!i.ok || !Array.isArray(i.natija?.izohlar)) return null;
    const soni = new Set(i.natija.izohlar.filter((q) => q.holat === 'faol' && q.ota_izoh_id == null).map((q) => q.manba_id)).size;
    if (soni > 0) aktlar.push({ taqdimId: x.id, nom: x.nom, obyekt: x.obyekt_nom, soni });
  }
  return { jami: aktlar.reduce((s, a) => s + a.soni, 0), aktlar, tekshirildi: tekshiriladi.length, aktSoni: f2.length };
}

function Son({ nom, qiymat, izoh, ochiq, onClick, rang }: { nom: string; qiymat: string; izoh: string; ochiq: boolean; onClick: () => void; rang?: string }) {
  return (
    <button type="button" aria-expanded={ochiq} onClick={onClick} className={`fz-card flex min-h-[96px] flex-col justify-center gap-1 p-4 text-left hover:border-accent ${ochiq ? 'border-accent' : ''}`}>
      <span className="text-xs text-text-dim">{nom}</span>
      <span className={`text-2xl font-bold tabular-nums ${rang ?? ''}`}>{qiymat}</span>
      <span className="text-xs text-text-dim">{izoh}</span>
    </button>
  );
}

/** Bitta obyektning yo'l rasmi (portfel jadvalida obyekt nomi ostida). */
export function ObyektYoli({ o, umumiy }: { o: BugunObyekt; umumiy: boolean }) {
  const asos = o.shartnoma_summa;
  const qadamlar: Array<[string, number | null]> = [
    [t('Fakt (pudratchi)'), o.fakt?.qqs_bilan ?? null],
    [t('Qabul qilingan'), o.f2?.qabul_qqs ?? null],
    [t('To‘langan'), o.tolangan?.summa ?? null],
  ];
  const qabul = bajarilishFoizi(qadamlar[1][1], asos);
  const tolov = bajarilishFoizi(qadamlar[2][1], asos);
  return (
    <div className="mt-1 w-60 space-y-1 font-normal" data-testid="obyekt-yoli">
      <ul className="space-y-1">{qadamlar.map(([nom, v]) => {
        const f = bajarilishFoizi(v, asos);
        return (
          <li key={nom} className="flex items-center gap-2 text-[11px]">
            <span className="w-24 shrink-0 text-text-dim">{nom}</span>
            <span className="h-2 flex-1 overflow-hidden rounded bg-surface-2" role="img" aria-label={`${nom}: ${f == null ? '—' : `${foizMatni(f)}%`}`}>
              <span className="block h-full bg-accent" style={{ width: `${Math.min(100, Math.max(0, f ?? 0))}%` }} /></span>
            <span className="w-12 shrink-0 text-right tabular-nums">{f == null ? '—' : `${foizMatni(f)}%`}</span>
          </li>);
      })}</ul>
      <p className="text-xs">{asos == null ? t('Shartnoma summasi noma’lum — foiz hisoblanmaydi.')
        : t('Shartnomadan {qabul} qabul qilingan, {tolov} to‘langan.', { qabul: qabul == null ? '—' : `${foizMatni(qabul)}%`, tolov: tolov == null ? '—' : `${foizMatni(tolov)}%` })}
        {umumiy && <span className="text-text-dim"> {t('To‘lov — shartnoma bo‘yicha (bir nechta obyektga umumiy).')}</span>}</p>
    </div>
  );
}

export default function BuyurtmachiUchSon({ kompaniyaId, d }: { kompaniyaId: number; d: Bugun }) {
  const [bahs, setBahs] = useState<Bahs | undefined>(undefined);
  const [ochiq, setOchiq] = useState<'kutish' | 'bahs' | 'pul' | null>(null);
  useEffect(() => {
    let bekor = false;
    setBahs(undefined);
    void (async () => {
      let x: Bahs = null;
      try { x = await bahsliQatorlar(kompaniyaId); } catch { /* noma'lum */ }
      if (!bekor) setBahs(x);
    })();
    return () => { bekor = true; };
  }, [kompaniyaId]);

  const kutish = kutishJami(d.kutayotgan).hujjat;
  const qabul = nullJami(d.obyektlar.map((o) => o.f2?.qabul_qqs));
  const tolov = portfelJami(d.obyektlar).tolangan;
  const almash = (x: 'kutish' | 'bahs' | 'pul') => setOchiq((v) => (v === x ? null : x));
  return (
    <section className="space-y-3" aria-label={t('Uch asosiy son')} data-testid="buyurtmachi-uch-son">
      <div className="grid gap-3 sm:grid-cols-3">
        <Son nom={t('Tasdig‘ingizni kutmoqda')} qiymat={String(kutish)} izoh={kutish ? t('hujjat sizning qaroringizni kutyapti') : t('Kutayotgan hujjat yo‘q')} ochiq={ochiq === 'kutish'} onClick={() => almash('kutish')} rang={kutish ? 'text-warn' : ''} />
        <Son nom={t('Aktlarda bahsli qator')} qiymat={bahs === undefined ? '…' : bahs == null ? '—' : String(bahs.jami)} izoh={bahs === null ? t('Hisoblab bo‘lmadi') : t('ochiq izohli F-2 qatorlari')} ochiq={ochiq === 'bahs'} onClick={() => almash('bahs')} rang={bahs && bahs.jami ? 'text-danger' : ''} />
        <Son nom={t('Qabul qilingan / to‘langan')} qiymat={`${qabul.summa == null ? '—' : pul(qabul.summa)} / ${tolov.summa == null ? '—' : pul(tolov.summa)}`}
          izoh={pulsizJavob(d) ? t('Summalar sizga ko‘rinmaydi') : qabul.nomalum || tolov.nomalum ? t('QQS bilan; ayrim obyektda noma’lum') : t('QQS bilan, so‘mda')} ochiq={ochiq === 'pul'} onClick={() => almash('pul')} />
      </div>
      {ochiq === 'kutish' && (
        <div className="fz-card p-3 text-sm">
          {kutish === 0 ? <p className="text-text-dim">{t('Kutayotgan hujjat yo‘q')}</p>
            : <ul className="space-y-1">{Object.entries(d.kutayotgan.taqdim).map(([k, n]) => <li key={k}><Link className="text-accent underline" to="/admin/taqdimlar">{t(TAQDIM_RESURS_NOMI[k] ?? k)} — {n}</Link></li>)}</ul>}
        </div>)}
      {ochiq === 'bahs' && (
        <div className="fz-card space-y-1 p-3 text-sm">
          {bahs === undefined ? <p className="text-text-dim">{t('Yuklanmoqda…')}</p> : bahs === null ? <p className="text-text-dim">{t('Server akt izohlarini bermadi — «Tomonlar hujjatlari»da aktni ochib ko‘ring.')}</p>
            : bahs.aktlar.length === 0 ? <p className="text-text-dim">{t('Bahsli qator yo‘q')}</p>
            : <ul className="space-y-1">{bahs.aktlar.map((a) => <li key={a.taqdimId}><Link className="text-accent underline" to="/admin/taqdimlar">{a.nom}</Link>{a.obyekt ? ` · ${a.obyekt}` : ''} — {t('{n} ta bahsli qator', { n: a.soni })}</li>)}</ul>}
          {bahs && bahs.aktSoni > bahs.tekshirildi && <p className="text-[11px] text-text-mute">{t('Oxirgi {n} ta akt tekshirildi.', { n: bahs.tekshirildi })}</p>}
        </div>)}
      {ochiq === 'pul' && (
        <div className="fz-card p-3 text-sm">
          {d.obyektlar.length === 0 ? <p className="text-text-dim">{t('Obyekt yo‘q')}</p>
            : <ul className="space-y-1">{d.obyektlar.map((o) => <li key={o.obyekt_id} className="flex flex-wrap justify-between gap-2"><Link className="text-accent underline" to={`/admin/zakazchik/obyekt/${o.aloqa_id}/${o.obyekt_id}`}>{o.obyekt_nom}</Link>
              <span className="tabular-nums">{o.f2?.qabul_qqs == null ? '—' : pul(o.f2.qabul_qqs)} / {o.tolangan?.summa == null ? '—' : pul(o.tolangan.summa)}</span></li>)}</ul>}
        </div>)}
    </section>
  );
}
