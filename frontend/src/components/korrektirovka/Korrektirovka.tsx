import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { t } from '../../i18n/til';
import { toast } from '../../umumiy/ui/Toast';
import { useKompaniya } from '../../umumiy/kontekst/KompaniyaKontekst';
import { useRuxsat } from '../../umumiy/kontekst/useRuxsat';
import { yangiOperationId } from '../../api/supabase';
import { korrektirovkaOl, korrektirovkaYoz, nomzodlarOl, type Korrektirovka as Paket, type KorrektirovkaAmal, type KorrektirovkaRoyxat, type Nomzodlar } from '../../api/t2-korrektirovka';
import { HOLAT_NOMI, pulMatn } from '../../lib/korrektirovka/matn';
import type { YangiQator } from '../../lib/korrektirovka/turlar';
import { KorrektirovkaNomzodlar } from './KorrektirovkaNomzodlar';
import { KorrektirovkaPaket } from './KorrektirovkaPaket';

/**
 * KORREKTIROVKA: «qurilgan, lekin smetada yo'q» ishdan qo'shimcha kelishuvgacha bitta joyda (obyekt smetasi ichida, yangi sahifa emas).
 * Yopiq holatda server so'ralmaydi. `?korrektirovka=1` (F-2 ogohlantirishidan) bo'limni ochib beradi. Asl smeta qatorlari o'zgarmaydi.
 */
export function Korrektirovka({ obyektId }: { obyektId: number | null }) {
  const kid = useKompaniya().joriy?.id ?? null;
  const [param] = useSearchParams();
  const soralgan = param.get('korrektirovka') === '1';
  const [ochiq, setOchiq] = useState(soralgan);
  const quti = useRef<HTMLElement>(null);
  useEffect(() => { if (soralgan) { setOchiq(true); quti.current?.scrollIntoView?.({ block: 'start' }); } }, [soralgan]);
  if (obyektId == null || kid == null) return null;
  return (
    <section ref={quti} id="korrektirovka" className="fz-panel" aria-label={t('Korrektirovka')} data-testid="korrektirovka">
      <div className="fz-panel__h"><span>{t('Korrektirovka: smetadan farq qilgan ishlar')}</span>
        <button type="button" className="fz-btn fz-btn--sm" aria-expanded={ochiq} onClick={() => setOchiq((v) => !v)}>{ochiq ? t('Yopish') : t('Ochish')}</button></div>
      {!ochiq ? <p className="text-[12px] text-text-mute">{t('Smetada yo‘q, hajmi oshgan va bajarilmagan ishlar ro‘yxati, ularning asosi va qo‘shimcha kelishuvi')}</p>
        : <Ichki key={`${kid}:${obyektId}`} kompaniyaId={kid} obyektId={obyektId} />}
    </section>
  );
}

function Ichki({ kompaniyaId, obyektId }: { kompaniyaId: number; obyektId: number }) {
  const yozadi = useRuxsat('smeta.write'); const moliyaYozadi = useRuxsat('financial.write');
  const [d, setD] = useState<KorrektirovkaRoyxat | null>(null);
  const [n, setN] = useState<Nomzodlar | null>(null);
  const [xato, setXato] = useState<string | null>(null); const [nomzodXato, setNomzodXato] = useState<string | null>(null);
  const [tanlangan, setTanlangan] = useState<number | null>(null);
  const [paket, setPaket] = useState<Paket | null>(null);
  const [band, setBand] = useState(false);
  const tirik = useRef(true); const sorov = useRef(0);
  useEffect(() => { tirik.current = true; return () => { tirik.current = false; }; }, []);

  const royxatOl = useCallback(async () => {
    const r = await korrektirovkaOl(kompaniyaId, obyektId);
    if (!tirik.current) return;
    if (r.ok) { setD(r.natija); setXato(null); } else setXato(r.error);
  }, [kompaniyaId, obyektId]);
  const nomzodOl = useCallback(async () => {
    const r = await nomzodlarOl(kompaniyaId, obyektId);
    if (!tirik.current) return;
    if (r.ok) { setN(r.natija); setNomzodXato(null); } else setNomzodXato(r.error);
  }, [kompaniyaId, obyektId]);
  const paketOl = useCallback(async (id: number) => {
    const raqam = ++sorov.current;
    const r = await korrektirovkaOl(kompaniyaId, obyektId, id);
    if (!tirik.current || raqam !== sorov.current) return;
    if (r.ok) setPaket(r.natija.paketlar[0] ?? null); else toast(r.error, 'danger');
  }, [kompaniyaId, obyektId]);
  useEffect(() => { void royxatOl(); void nomzodOl(); }, [royxatOl, nomzodOl]);
  useEffect(() => { setPaket(null); if (tanlangan != null) void paketOl(tanlangan); }, [tanlangan, paketOl]);

  async function yoz(p: { id: number | null; versiya: number | null }, amal: KorrektirovkaAmal, malumot: Record<string, unknown>) {
    const r = await korrektirovkaYoz({ kompaniyaId, obyektId, id: p.id, versiya: p.versiya, amal, malumot, operationId: yangiOperationId() });
    if (!r.ok) toast(r.error || t('Saqlab bo‘lmadi'), 'danger', undefined, 9000);
    return r;
  }
  async function paketgaYoz(amal: KorrektirovkaAmal, malumot: Record<string, unknown>) {
    if (!paket || band) return false;
    setBand(true);
    try {
      const r = await yoz({ id: paket.id, versiya: paket.versiya }, amal, malumot);
      // Ziddiyatda ham yangi holat o'qiladi: eski versiya bilan qayta urinish foydasiz.
      await paketOl(paket.id); void royxatOl();
      if (amal !== 'ds_bogla') void nomzodOl();
      return r.ok;
    } finally { if (tirik.current) setBand(false); }
  }
  const qoralama = paket?.holat === 'qoralama' ? paket : null;
  async function qosh(qatorlar: YangiQator[]) {
    if (band) return false;
    setBand(true);
    try {
      let nishon: { id: number; versiya: number } | null = qoralama ? { id: qoralama.id, versiya: qoralama.versiya } : null;
      if (!nishon) {
        const y = await yoz({ id: null, versiya: null }, 'yarat', { nom: t('Smetaga kirmagan ishlar') });
        if (!y.ok || y.id == null || y.versiya == null) return false;
        nishon = { id: y.id, versiya: y.versiya };
      }
      const r = await yoz(nishon, 'qator_qosh', { qatorlar });
      if (nishon.id === tanlangan) await paketOl(nishon.id); else setTanlangan(nishon.id);
      await Promise.all([royxatOl(), nomzodOl()]);
      if (r.ok) toast(t('Ishlar korrektirovkaga qo‘shildi'), 'ok');
      return r.ok;
    } finally { if (tirik.current) setBand(false); }
  }

  if (xato) return <p className="fz-note fz-note--warn" role="alert">{t(xato)}</p>;
  if (!d) return <p role="status" className="text-[12px] text-text-mute">{t('O‘qilmoqda…')}</p>;
  return (
    <div className="space-y-3">
      {d.paketlar.length > 0 && <div className="flex flex-wrap gap-2" role="group" aria-label={t('Korrektirovkalar')}>
        {d.paketlar.map((k) => <button key={k.id} type="button" className={`fz-btn ${tanlangan === k.id ? 'fz-btn--primary' : ''}`} aria-pressed={tanlangan === k.id} onClick={() => setTanlangan((v) => (v === k.id ? null : k.id))}>
          {k.raqam} · {HOLAT_NOMI(k.holat)} · {t('{n} ta ish', { n: String(k.qator_soni) })}{k.hisob.toliq && k.hisob.jami ? ` · ${t('{s} so‘m', { s: pulMatn(k.hisob.jami.qqs_bilan) })}` : ''}</button>)}
      </div>}
      {tanlangan != null && (paket ? <KorrektirovkaPaket key={`${paket.id}:${paket.versiya}`} p={paket} shartnoma={d.shartnoma} pulYopiq={d.pul_yashirin === true} kompaniyaId={kompaniyaId} obyektId={obyektId} yozadi={yozadi} moliyaYozadi={moliyaYozadi} band={band} yoz={paketgaYoz} />
        : <p role="status" className="text-[12px] text-text-mute">{t('O‘qilmoqda…')}</p>)}
      <div className="space-y-2">
        <b className="text-[13px]">{t('Korrektirovkaga kirmagan farqlar')}</b>
        {nomzodXato && <p className="fz-note fz-note--warn" role="alert">{t(nomzodXato)}</p>}
        {!nomzodXato && !n && <p role="status" className="text-[12px] text-text-mute">{t('Smeta, fakt va F-2 solishtirilmoqda…')}</p>}
        {!nomzodXato && n && yozadi && <KorrektirovkaNomzodlar d={n} qoralamaRaqam={qoralama?.raqam ?? null} band={band} onQosh={qosh} />}
        {!nomzodXato && n && !yozadi && <p className="text-[12px]">{t('Smetada yo‘q: {a}, hajmi oshgan: {b}, almashtirilgan: {c}, bajarilmagan: {d}', { a: String(n.soni.qoshimcha ?? 0), b: String(n.soni.oshgan ?? 0), c: String(n.soni.zamena ?? 0), d: String(n.soni.kamaygan ?? 0) })}</p>}
      </div>
    </div>
  );
}
