/**
 * SHARTNOMA KARTASI — bitta joyda: rekvizitlar (manbasi bilan), qo'shimcha kelishuvlar, obyektlar, ustama foizlari (shartnoma darajasida),
 * bajarilgan / akt / to'langan summalar (DARAJASI yozilgan), biriktirilgan hujjatlar va nima yetishmasligi.
 * Yangi summa hisoblanmaydi: svod (`shartnomaSvodi`), `nakrutka_koef_ol_v1` va `shartnoma_hujjat_royxat_v1` natijalari yorliq bilan ko'rsatiladi.
 * «Bir marta kiritish»: tizim biladigan qiymat oldindan ko'rinadi, manbasi kichik yozuvda; faqat «O'zgartirish» taklif qilinadi.
 * Moliyaviy o'qish huquqi yo'q rol: summalar, foizlar va pul maydonlari so'ralmaydi ham, ko'rsatilmaydi ham.
 */
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { ClipboardList, Pencil } from 'lucide-react';
import { t as tr } from '../../i18n/til';
import { toast } from '../../umumiy/ui/Toast';
import { FmtN } from '../../lib/format';
import { raqamTozala } from '../../lib/raqam-belgi';
import { sanaKorinish } from '../../lib/shartnoma-hujjat-korinish';
import { somga, type ShartnomaSvodi } from '../../lib/nakopitelniy-svod';
import { DARAJA_TARTIB, darajaYorliq, qiymatSanada, sonMatni, yetishmaydiganlar } from '../../lib/shartnoma-karta';
import { shartnomaHujjatlarOl, type ShartnomaHujjatlar } from '../../api/t2-shartnoma-hujjat';
import { shartnomaKartaOl, shartnomaKartaSaqla, type KartaDaraja, type ShartnomaKartaMaydon } from '../../api/t2-shartnoma-karta';
import { t2NakrutkaKoefOl, type NakrutkaKoeffitsientlar } from '../../api/t2-nakrutka';
import type { LiniyaTomon } from '../../api/t2-shartnoma-liniya';
import { ShartnomaMuddat } from './ShartnomaMuddat';

export type KartaMaydonKod = 'raqam' | 'nom' | 'turi' | 'tomonlar' | 'obyektlar';
type Props = {
  kompaniyaId: number | null;
  shartnoma: { id: number; raqam: string; nom: string | null; turi: string | null; asosiy: boolean; tomonlar: LiniyaTomon[]; obyektlar: number[] };
  obyektNomlari: ReadonlyMap<number, string>;
  /** Server svodidan (moliyaviy o'qish bilan kelgan); huquq yo'q bo'lsa — null. */
  svod: ShartnomaSvodi | null;
  /** Rolda `financial.read` bor (yoki noma'lum — u holda server hal qiladi). */
  moliya: boolean;
  onOzgartir?: (maydon: KartaMaydonKod) => void;
};

const manbaYozuv = (m: string) => <span className="ml-1 text-[10.5px] text-text-mute">({tr('manba')}: {m})</span>;
const bosh = <span className="text-text-mute">—</span>;
const pulSon = (v: number | string | null) => { const n = v == null ? NaN : Number(v); return Number.isFinite(n) ? n : null; };

export function ShartnomaKarta({ kompaniyaId, shartnoma: s, obyektNomlari, svod, moliya, onOzgartir }: Props) {
  const [h, setH] = useState<ShartnomaHujjatlar | null>(null);
  const [karta, setKarta] = useState<ShartnomaKartaMaydon | null>(null);
  const [kartaXato, setKartaXato] = useState(false);
  const [koef, setKoef] = useState<NakrutkaKoeffitsientlar | null>(null);
  const [sanada, setSanada] = useState('');
  const [tahrir, setTahrir] = useState(false);
  const [band, setBand] = useState(false);
  const [f, setF] = useState({ tq: '', td: 'qqs_bilan' as KartaDaraja, yl: '', yd: 'qqs_bilan' as KartaDaraja, eq: '', ed: 'qqs_bilan' as KartaDaraja, manba: '', tk: '' });

  const yukla = useCallback(async () => {
    if (!kompaniyaId) return;
    try {
      const r = await shartnomaHujjatlarOl(kompaniyaId, s.id);
      setH(r.ok ? r.natija : null);
    } catch { setH(null); }
    if (!moliya) { setKarta(null); return; }
    try {
      const k = await shartnomaKartaOl(kompaniyaId, s.id);
      setKarta(k.ok ? k.karta : null); setKartaXato(!k.ok);
    } catch { setKarta(null); setKartaXato(true); }
  }, [kompaniyaId, s.id, moliya]);
  useEffect(() => { void yukla(); }, [yukla]);

  useEffect(() => {
    if (!kompaniyaId || !moliya) { setKoef(null); return; }
    let faol = true;
    void (async () => {
      try {
        const r = await t2NakrutkaKoefOl(kompaniyaId, s.id);
        const k = r.ok && r.koeffitsientlar && typeof r.koeffitsientlar === 'object' ? r.koeffitsientlar : null;
        if (faol) setKoef(k);
      } catch { if (faol) setKoef(null); }
    })();
    return () => { faol = false; };
  }, [kompaniyaId, s.id, moliya]);

  const sana = h?.shartnoma.sana ?? null;
  const dsRoyxat = h?.ds ?? [];
  const fayllar = h?.hujjatlar ?? [];
  const asosiyFayl = fayllar.some((x) => (x.ds_id ?? null) === null);
  const faylsizDs = dsRoyxat.filter((d) => !fayllar.some((x) => x.ds_id === d.id)).length;
  const foizlar = useMemo(() => Object.entries(koef ?? {}).filter(([, v]) => typeof v === 'number' && v !== 0) as [string, number][], [koef]);
  const sanadagi = useMemo(() => (svod ? qiymatSanada(svod, sanada || undefined) : null), [svod, sanada]);

  const yetishmaydi = useMemo(() => yetishmaydiganlar({
    sana, sanaManba: karta?.sana_manba, tomonlarSoni: s.tomonlar.length, obyektlarSoni: s.obyektlar.length, asosiyFaylBor: asosiyFayl, faylsizDs,
    moliya, tolik: karta?.tolik_qiymat, limit: karta?.yillik_limit, ekspertiza: karta?.ekspertiza_qiymat, kartaOqildi: karta != null,
  }), [sana, karta, s.tomonlar.length, s.obyektlar.length, asosiyFayl, faylsizDs, moliya]);

  function ochTahrir() {
    setF({
      tq: karta?.tolik_qiymat == null ? '' : String(karta.tolik_qiymat), td: karta?.tolik_daraja ?? 'qqs_bilan',
      yl: karta?.yillik_limit == null ? '' : String(karta.yillik_limit), yd: karta?.yillik_limit_daraja ?? 'qqs_bilan',
      eq: karta?.ekspertiza_qiymat == null ? '' : String(karta.ekspertiza_qiymat), ed: karta?.ekspertiza_daraja ?? 'qqs_bilan',
      manba: karta?.sana_manba ?? '', tk: karta?.tender_koef == null ? '' : String(karta.tender_koef),
    });
    setTahrir(true);
  }

  async function saqla() {
    if (!kompaniyaId || !karta || band) return;
    const tq = f.tq.trim() ? sonMatni(f.tq) : '', yl = f.yl.trim() ? sonMatni(f.yl) : '', eq = f.eq.trim() ? sonMatni(f.eq) : '', tk = f.tk.trim() ? sonMatni(f.tk) : '';
    if (tq === null || yl === null || eq === null || tk === null) { toast(tr('Raqam noto‘g‘ri kiritilgan'), 'danger'); return; }
    setBand(true);
    const r = await shartnomaKartaSaqla({ kompaniyaId, shartnomaId: s.id, versiya: karta.versiya, malumot: {
      ...(tq ? { tolik_qiymat: tq, tolik_daraja: f.td } : {}), ...(yl ? { yillik_limit: yl, yillik_limit_daraja: f.yd } : {}),
      ...(eq ? { ekspertiza_qiymat: eq, ekspertiza_daraja: f.ed } : {}), ...(f.manba.trim() ? { sana_manba: f.manba.trim() } : {}), ...(tk ? { tender_koef: tk } : {}),
    } });
    setBand(false);
    if (!r.ok) { toast(r.code === 'VERSION_CONFLICT' || /VERSION_CONFLICT/.test(String(r.error)) ? tr('Karta shu orada o‘zgargan — yangilab qayta urinib ko‘ring') : (r.error || r.code || tr('Saqlab bo‘lmadi')), 'danger'); return; }
    toast(tr('Shartnoma kartasi saqlandi'), 'ok');
    setTahrir(false);
    await yukla();
  }

  const qator = (yorliq: string, qiymat: ReactNode, manba?: string, ozgar?: KartaMaydonKod) => (
    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 py-0.5">
      <dt className="w-28 shrink-0 text-[11px] uppercase tracking-wide text-text-mute">{yorliq}</dt>
      <dd className="min-w-0 flex-1 break-words text-text">{qiymat}{manba && manbaYozuv(manba)}</dd>
      {ozgar && onOzgartir && <button type="button" className="fz-btn fz-btn--ghost fz-btn--sm" aria-label={`${tr('O‘zgartirish')}: ${yorliq}`} onClick={() => onOzgartir(ozgar)}><Pencil size={11} />{tr('O‘zgartirish')}</button>}
    </div>
  );
  const daraja = (d: KartaDaraja | null) => (d ? <span className="fz-chip ml-1">{darajaYorliq(d)}</span> : null);
  const pul = (v: number | string | null, d: KartaDaraja | null) => { const n = pulSon(v); return n == null ? bosh : <><FmtN val={n} />{daraja(d)}</>; };
  const kirish = 'rounded border border-border bg-surface px-1.5 py-0.5 text-[12px] text-text';
  const darajaTanlov = (qiymat: KartaDaraja, ozgar: (d: KartaDaraja) => void, nom: string) => (
    <select aria-label={`${nom} — ${tr('daraja')}`} value={qiymat} onChange={(e) => ozgar(e.target.value as KartaDaraja)} className={kirish}>
      {DARAJA_TARTIB.map((d) => <option key={d} value={d}>{darajaYorliq(d)}</option>)}
    </select>
  );

  return (
    <section className="fz-panel text-[12.5px]" aria-label={tr('Shartnoma kartasi — yagona ko‘rinish')}>
      <div className="mb-1.5 flex items-center gap-2">
        <ClipboardList size={14} className="text-text-mute" />
        <p className="fz-panel__h">{tr('Shartnoma kartasi — yagona ko‘rinish')}</p>
      </div>

      <dl>
        {qator(tr('Raqam'), `№ ${raqamTozala(s.raqam)}`, tr('shartnoma reestri'), 'raqam')}
        {qator(tr('Sana'), sana ? sanaKorinish(sana) : bosh,
          moliya && karta?.sana_manba ? karta.sana_manba : sana ? tr('shartnoma reestri') : undefined)}
        {moliya && karta?.sana_tasdiqlagan_actor_id != null && <p className="ml-28 text-[10.5px] text-text-mute">{tr('Sana manbasini tasdiqlagan: №{id}', { id: karta.sana_tasdiqlagan_actor_id })}{karta.sana_tasdiq_vaqt ? ` · ${sanaKorinish(karta.sana_tasdiq_vaqt)}` : ''}</p>}
        {qator(tr('Predmeti'), s.nom || bosh, s.nom ? tr('shartnoma reestri') : undefined, 'nom')}
        {qator(tr('Turi'), s.turi ? `${s.turi}${s.asosiy ? ` · ${tr('asosiy')}` : ''}` : (s.asosiy ? tr('asosiy') : bosh), undefined, 'turi')}
        {qator(tr('Tomonlar'), s.tomonlar.length === 0 ? bosh : (
          <ul className="space-y-0.5">{s.tomonlar.map((x, i) => <li key={i}><span className="text-text-mute">{x.rol}:</span> {x.nom}{x.inn ? ` · INN ${x.inn}` : ''}</li>)}</ul>
        ), s.tomonlar.length ? tr('shartnoma tomonlari') : undefined, 'tomonlar')}
        {qator(tr('Obyektlar'), s.obyektlar.length === 0 ? bosh : (
          <span>{s.obyektlar.map((o) => obyektNomlari.get(o) ?? `#${o}`).join(', ')}</span>
        ), undefined, 'obyektlar')}
      </dl>

      {kompaniyaId != null && <ShartnomaMuddat kompaniyaId={kompaniyaId} shartnomaId={s.id} />}

      <div className="mt-1.5 border-t border-border/50 pt-1.5">
        <p className="mb-0.5 font-semibold text-text">{tr('Qo‘shimcha kelishuvlar')} <span className="fz-chip">{dsRoyxat.length}</span></p>
        {dsRoyxat.length === 0 ? <p className="text-[12px] text-text-mute">{tr('Qo‘shimcha kelishuv kiritilmagan')}</p> : (
          <ul className="space-y-0.5">{dsRoyxat.map((d) => (
            <li key={d.id} className="flex flex-wrap items-baseline gap-x-2">
              <span className="font-medium">№ {raqamTozala(d.raqam)}</span><span className="text-text-mute">{sanaKorinish(d.sana)}</span>
              {moliya && <span className="ml-auto tabular-nums"><FmtN val={d.jami_nds_bilan} /> <span className="fz-chip">{tr('QQS bilan')}</span></span>}
              {!fayllar.some((x) => x.ds_id === d.id) && <span className="fz-chip fz-chip--warn">{tr('fayl yo‘q')}</span>}
            </li>
          ))}</ul>
        )}
      </div>

      {moliya && (
        <div className="mt-1.5 border-t border-border/50 pt-1.5" aria-label={tr('Shartnoma summalari')}>
          <p className="mb-0.5 font-semibold text-text">{tr('Summalar (har birining darajasi yozilgan)')}</p>
          {svod ? (
            <dl>
              {qator(tr('Qiymat sanada'), (
                <span className="inline-flex flex-wrap items-center gap-1">
                  <input type="date" aria-label={tr('Qiymat sanasi')} value={sanada} onChange={(e) => setSanada(e.target.value)} className={kirish} />
                  {sanadagi?.summa == null ? bosh : <FmtN val={sanadagi.summa} />}<span className="fz-chip">{tr('QQS bilan')}</span>
                  <span className="text-[10.5px] text-text-mute">{sanadagi?.manba === 'ds' && sanadagi.ds ? `${tr('DS')} № ${raqamTozala(sanadagi.ds.raqam)} · ${sanaKorinish(sanadagi.ds.sana)}` : sanadagi?.manba === 'shartnoma' ? tr('shartnomaning o‘zi') : tr('noma‘lum')}{!sanada ? ` · ${tr('bugungi holat')}` : ''}</span>
                </span>
              ))}
              {qator(tr('Bajarilgan (F2 aktlar)'), <><FmtN val={somga(svod.f2)} /><span className="fz-chip ml-1">{tr('ustamasiz')}</span></>, tr('{n} ta tasdiqlangan akt', { n: svod.f2Soni }))}
              {qator(tr('Akt (F3, sotuv)'), <><FmtN val={somga(svod.f3)} /><span className="fz-chip ml-1">{tr('QQS bilan')}</span></>, tr('{n} ta F3', { n: svod.f3Soni }))}
              {svod.tolov == null ? qator(tr('To‘langan'), bosh, tr('sizga yopiq')) : qator(tr('To‘langan'), <><FmtN val={somga(svod.tolov)} /><span className="fz-chip ml-1">{tr('QQS bilan')}</span></>)}
            </dl>
          ) : <p className="text-[12px] text-text-mute">{tr('Summalar o‘qilmadi.')}</p>}
          <dl>
            {karta && <>
              {qator(tr('To‘liq qiymat'), pul(karta.tolik_qiymat, karta.tolik_daraja))}
              {qator(tr('Yillik limit'), pul(karta.yillik_limit, karta.yillik_limit_daraja))}
              {qator(tr('Ekspertiza qiymati'), pul(karta.ekspertiza_qiymat, karta.ekspertiza_daraja))}
              {qator(tr('Tender koeffitsienti'), karta.tender_koef == null ? bosh : String(karta.tender_koef), tr('faqat ko‘rsatiladi, summaga qo‘llanmaydi'))}
            </>}
            {!karta && kartaXato && <p className="text-[12px] text-text-mute">{tr('To‘liq qiymat / limit / ekspertiza maydonlari hali yoqilmagan.')}</p>}
            {qator(tr('Ustama foizlari'), foizlar.length === 0 ? bosh : (
              <span className="inline-flex flex-wrap gap-x-2">{foizlar.map(([kod, v]) => <span key={kod}>{kod}: <b className="tabular-nums">{v}%</b></span>)}</span>
            ), tr('shartnoma darajasida (nakrutka_koef)'))}
          </dl>
          <p className="mt-0.5 text-[10.5px] text-text-mute">{tr('Ustamali qiymat — pastdagi «Smeta bilan aloqa» bo‘limida. Raqamlar bir-biridan hisoblanmaydi.')}</p>
          {karta && !tahrir && <button type="button" className="fz-btn fz-btn--ghost fz-btn--sm mt-1" onClick={ochTahrir}><Pencil size={11} />{tr('O‘zgartirish')}: {tr('qiymat, limit, ekspertiza, sana manbasi')}</button>}
          {karta && tahrir && (
            <div className="mt-1 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              {([['tq', 'td', tr('To‘liq qiymat')], ['yl', 'yd', tr('Yillik limit')], ['eq', 'ed', tr('Ekspertiza qiymati')]] as const).map(([k, d, nom]) => (
                <label key={k} className="flex flex-col gap-0.5 text-[11px] text-text-mute">{nom}
                  <span className="flex gap-1">
                    <input aria-label={nom} inputMode="decimal" value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} className={`${kirish} min-w-0 flex-1 tabular-nums`} />
                    {darajaTanlov(f[d], (v) => setF({ ...f, [d]: v }), nom)}
                  </span>
                </label>
              ))}
              <label className="flex flex-col gap-0.5 text-[11px] text-text-mute">{tr('Tender koeffitsienti (faqat ko‘rsatish)')}
                <input aria-label={tr('Tender koeffitsienti (faqat ko‘rsatish)')} inputMode="decimal" value={f.tk} onChange={(e) => setF({ ...f, tk: e.target.value })} className={kirish} /></label>
              <label className="flex flex-col gap-0.5 text-[11px] text-text-mute sm:col-span-2">{tr('Sana manbasi (hujjat, band/bet)')}
                <input aria-label={tr('Sana manbasi (hujjat, band/bet)')} value={f.manba} onChange={(e) => setF({ ...f, manba: e.target.value })} className={kirish} /></label>
              <div className="flex gap-1.5 sm:col-span-2">
                <button type="button" disabled={band} className="fz-btn fz-btn--sm" onClick={() => void saqla()}>{tr('Saqlash')}</button>
                <button type="button" disabled={band} className="fz-btn fz-btn--ghost fz-btn--sm" onClick={() => setTahrir(false)}>{tr('Bekor qilish')}</button>
              </div>
            </div>
          )}
        </div>
      )}

      <div className="mt-1.5 border-t border-border/50 pt-1.5">
        <p className="mb-0.5 font-semibold text-text">{tr('Biriktirilgan hujjatlar')} <span className="fz-chip">{fayllar.length}</span></p>
        <p className="text-[12px] text-text-mute">{fayllar.length === 0 ? tr('Fayl biriktirilmagan') : tr('Yuklash va yuklab olish — pastdagi «Asl hujjatlar» bo‘limida.')}</p>
      </div>

      <div className="mt-1.5 border-t border-border/50 pt-1.5">
        <p className="mb-0.5 font-semibold text-text">{tr('Yetishmayotganlar')} <span className={`fz-chip ${yetishmaydi.length ? 'fz-chip--warn' : ''}`}>{yetishmaydi.length}</span></p>
        {yetishmaydi.length === 0 ? <p className="text-[12px] text-text-mute">{tr('Hammasi kiritilgan')}</p> : (
          <ul className="list-disc space-y-0.5 pl-4 text-[12px] text-text-dim">{yetishmaydi.map((y) => <li key={y.kod}>{y.matn}</li>)}</ul>
        )}
      </div>
    </section>
  );
}
