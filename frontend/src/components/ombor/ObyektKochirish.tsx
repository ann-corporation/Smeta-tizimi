/** Obyektdan obyektga material ko'chirish: bitta hujjat, qoldiq ko'chadi, xarajat ko'chmaydi (qoidasi egasi qarorini kutadi). docs/BUX_1C_DAN_KUCHLI.md */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeftRight, ShieldAlert } from 'lucide-react';
import { t, raqamFormatla } from '../../i18n/til';
import { toast } from '../../umumiy/ui/Toast';
import { OpsOyna } from '../kompaniya-ops/OpsUi';
import { OmborTanlov } from './OmborTanlov';
import { omborXatoMatni } from './ombor-xato';
import { yangiOperationId, type T2SkladQoldiq } from '../../api/supabase';
import { kochirishBekor, kochirishRoyxat, kochirishYoz, type KochirishHujjat, type KochirishXato } from '../../api/t2-bux-kuchli';
import { kunlikBugun } from '../../lib/ombor-kunlik/tez-kiritish';
import { berdimMiqdor } from '../../lib/ombor-kunlik/berdim';

export type KochirishServis = { royxat: typeof kochirishRoyxat; yoz: typeof kochirishYoz; bekor: typeof kochirishBekor; operationId: () => string };
const SERVIS: KochirishServis = { royxat: kochirishRoyxat, yoz: kochirishYoz, bekor: kochirishBekor, operationId: yangiOperationId };
type Obyekt = { id: number; nom: string };
type Qoldiq = Pick<T2SkladQoldiq, 'id' | 'obyekt_id' | 'nomi' | 'birligi' | 'qoldiq'>;
const miqdorMatni = (v: number) => raqamFormatla(v, { maximumFractionDigits: 6 });
const OGOH = () => t('Material miqdori ko‘chadi. Xarajati hozircha beruvchi obyektda qoladi: qoidasi rahbar qarorini kutmoqda.');

export function kochirishXatoMatni(x: KochirishXato): string {
  const royxat = Array.isArray(x.yetmaydi) ? x.yetmaydi.map((y) => `${y.nomi}: ${t('bor')} ${miqdorMatni(Number(y.bor))}`).join('; ') : '';
  switch (x.code) {
    case 'QOLDIQ_YETMAYDI': return `${t('Beruvchi obyektda bu miqdor yo‘q.')} ${royxat}`.trim();
    case 'QAYTARIB_BOLMAYDI': return `${t('Qaytarib bo‘lmaydi: qabul qilgan obyekt materialni ishlatib bo‘lgan.')} ${royxat}`.trim();
    case 'BIRLIK_MOS_EMAS': return `${t('Ikki obyektda bu material har xil birlikda yozilgan')}: ${(x.materiallar ?? []).join(', ')}`;
    case 'DAVR_YOPIQ': return t('Bu oy yopilgan. Boshqa sana tanlang yoki buxgalterdan oyni ochishni so‘rang.');
    case 'OBYEKT_BEGONA': return t('Obyekt shu kompaniyaga tegishli emas.');
    case 'MIGRATSIYA_YOQ': return t('Ko‘chirish serverda hali yoqilmagan.');
    case 'SHAKL': return t('Server javobi tushunarsiz. Sahifani yangilang va ro‘yxatni tekshiring.');
    default: return omborXatoMatni(x.code);
  }
}

export function KochirishForm({ kompaniyaId, obyektlar, qoldiqlar, boshObyektId, onYop, onYozildi, servis = SERVIS }: {
  kompaniyaId: number; obyektlar: readonly Obyekt[]; qoldiqlar: readonly Qoldiq[]; boshObyektId?: number | null; onYop: () => void; onYozildi: (raqam: number) => void; servis?: KochirishServis;
}) {
  const [beruvchi, setBeruvchi] = useState(boshObyektId ? String(boshObyektId) : '');
  const [qabul, setQabul] = useState('');
  const [qidir, setQidir] = useState('');
  const [miqdorlar, setMiqdorlar] = useState<Record<string, string>>({});
  const [sana, setSana] = useState(kunlikBugun());
  const [sabab, setSabab] = useState('');
  const [band, setBand] = useState(false);
  const [xato, setXato] = useState<string | null>(null);
  const op = useRef<{ key: string; id: string } | null>(null);

  const bor = useMemo(() => qoldiqlar.filter((q) => String(q.obyekt_id) === beruvchi && q.qoldiq > 0), [qoldiqlar, beruvchi]);
  const beruvchilar = useMemo(() => { const ids = new Set(qoldiqlar.filter((q) => q.qoldiq > 0).map((q) => q.obyekt_id)); return obyektlar.filter((o) => ids.has(o.id)); }, [qoldiqlar, obyektlar]);
  const yozilgan = bor.map((q) => ({ q, s: (miqdorlar[q.nomi] ?? '').trim() })).filter((x) => x.s !== '');
  const notogri = (q: Qoldiq) => { const s = (miqdorlar[q.nomi] ?? '').trim(); if (!s) return false; const m = berdimMiqdor(s); return m == null || Number(m) > q.qoldiq; };
  const tayyor = !!beruvchi && !!qabul && beruvchi !== qabul && yozilgan.length > 0 && !yozilgan.some((x) => notogri(x.q)) && sabab.trim().length >= 3 && /^\d{4}-\d{2}-\d{2}$/.test(sana);
  const korinadigan = bor.filter((q) => (miqdorlar[q.nomi] ?? '') !== '' || q.nomi.toLowerCase().includes(qidir.trim().toLowerCase()));

  const yubor = async () => {
    if (!tayyor || band) return;
    const qatorlar = yozilgan.map((x) => ({ nomi: x.q.nomi, birligi: x.q.birligi, miqdor: berdimMiqdor(x.s) as string }));
    // Bir xil ma'lumot = bir xil operation_id: qayta bosish ikkinchi hujjat yaratmaydi.
    const key = JSON.stringify([kompaniyaId, beruvchi, qabul, sana, sabab.trim(), qatorlar]);
    if (op.current?.key !== key) op.current = { key, id: servis.operationId() };
    setBand(true); setXato(null);
    const r = await servis.yoz({ kompaniyaId, beruvchi: Number(beruvchi), qabul: Number(qabul), sana, sabab: sabab.trim(), qatorlar, operationId: op.current.id });
    setBand(false);
    if (r.ok) { op.current = null; onYozildi(r.raqam); return; }
    setXato(kochirishXatoMatni(r));
  };

  return (
    <OpsOyna ochiq onYop={onYop} band={band} kenglik={560} ikon={<ArrowLeftRight />} sarlavha={t('Boshqa obyektga ko‘chirish')}
      amallar={<>
        <button type="button" className="fz-btn min-h-[48px] px-4" onClick={onYop} disabled={band}>{t('Bekor qilish')}</button>
        <button type="button" className="fz-btn fz-btn--primary min-h-[48px] px-4" disabled={!tayyor || band} onClick={() => void yubor()}>{band ? t('Yozilmoqda…') : t('Ko‘chirish')}</button>
      </>}>
      <p className="m-0 text-[12px] text-text-dim">{OGOH()}</p>
      <div className="grid gap-2 sm:grid-cols-2">
        <div className="text-[12px] text-text-dim">{t('Qaysi obyektdan')}<OmborTanlov label={t('Qaysi obyektdan')} value={beruvchi} options={beruvchilar.map((o) => ({ value: String(o.id), label: o.nom }))} onChange={(v) => { setBeruvchi(v); setMiqdorlar({}); if (v === qabul) setQabul(''); }} /></div>
        <div className="text-[12px] text-text-dim">{t('Qaysi obyektga')}<OmborTanlov label={t('Qaysi obyektga')} value={qabul} options={obyektlar.filter((o) => String(o.id) !== beruvchi).map((o) => ({ value: String(o.id), label: o.nom }))} onChange={setQabul} /></div>
      </div>
      {beruvchi && bor.length > 6 && <input type="search" value={qidir} onChange={(e) => setQidir(e.target.value)} placeholder={t('Material nomi bo‘yicha…')} aria-label={t('Material nomi bo‘yicha…')} className="min-h-[48px] w-full" />}
      {beruvchi && (
        <ul className="m-0 flex max-h-[260px] list-none flex-col gap-1 overflow-y-auto p-0" aria-label={t('Obyektda turgan materiallar')}>
          {korinadigan.map((q) => {
            const yomon = notogri(q);
            return (
              <li key={q.id} className="flex min-h-[48px] flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-bg px-3 py-1.5 text-[13px]">
                <span className="min-w-0 flex-1 basis-[160px] break-words">{q.nomi}<span className="block text-[11.5px] text-text-mute">{t('bor')}: {miqdorMatni(q.qoldiq)} {q.birligi}</span></span>
                <input inputMode="decimal" value={miqdorlar[q.nomi] ?? ''} aria-invalid={yomon} aria-label={t('{nom}: nechta ko‘chadi', { nom: q.nomi })} placeholder={q.birligi}
                  onChange={(e) => setMiqdorlar((m) => ({ ...m, [q.nomi]: e.target.value }))} className={`h-[44px] w-[110px] text-right ${yomon ? 'border-danger' : ''}`} />
              </li>
            );
          })}
          {!korinadigan.length && <li className="p-2 text-[13px] text-text-dim">{t('Bu obyektda ko‘chiradigan material yo‘q.')}</li>}
        </ul>
      )}
      <label className="flex flex-col gap-1 text-[12px] text-text-dim">{t('Nega ko‘chirilyapti')}
        <input value={sabab} onChange={(e) => setSabab(e.target.value)} maxLength={500} className="min-h-[48px] w-full" /></label>
      <label className="flex flex-col gap-1 text-[12px] text-text-dim">{t('Sana')}
        <input type="date" value={sana} max={kunlikBugun()} onChange={(e) => setSana(e.target.value)} className="min-h-[48px] w-full" /></label>
      {xato && <div className="fz-note fz-note--danger" role="alert"><ShieldAlert size={16} aria-hidden="true" />{xato}</div>}
    </OpsOyna>
  );
}

function BekorForm({ kompaniyaId, h, onYop, onBekor, servis }: { kompaniyaId: number; h: KochirishHujjat; onYop: () => void; onBekor: () => void; servis: KochirishServis }) {
  const [sabab, setSabab] = useState(''); const [band, setBand] = useState(false); const [xato, setXato] = useState<string | null>(null);
  const bajar = async () => { setBand(true); setXato(null); const r = await servis.bekor(kompaniyaId, h.id, sabab.trim()); setBand(false); if (r.ok) onBekor(); else setXato(kochirishXatoMatni(r)); };
  return (
    <OpsOyna ochiq onYop={onYop} band={band} sarlavha={t('Ko‘chirish №{n} ni bekor qilish', { n: h.raqam })}
      amallar={<>
        <button type="button" className="fz-btn min-h-[48px] px-4" onClick={onYop} disabled={band}>{t('Yopish')}</button>
        <button type="button" className="fz-btn fz-btn--primary min-h-[48px] px-4" disabled={band || sabab.trim().length < 3} onClick={() => void bajar()}>{t('Hujjatni bekor qilish')}</button>
      </>}>
      <p className="m-0 text-[13px]">{t('Material «{nom}» obyektiga qaytadi. Hujjat ro‘yxatda «bekor» bo‘lib qoladi.', { nom: h.beruvchi })}</p>
      <label className="flex flex-col gap-1 text-[12px] text-text-dim">{t('Sababi')}<input value={sabab} onChange={(e) => setSabab(e.target.value)} maxLength={500} className="min-h-[48px] w-full" /></label>
      {xato && <div className="fz-note fz-note--danger" role="alert"><ShieldAlert size={16} aria-hidden="true" />{xato}</div>}
    </OpsOyna>
  );
}

/** «Obyekt qoldiqlari» bo'limidagi blok: tugma + ko'chirish hujjatlari. Server funksiyasi yo'q bo'lsa tugma o'chiq, sababi yozilgan. */
export function ObyektKochirish({ kompaniyaId, obyektlar, qoldiqlar, boshObyektId, yozish, onOzgardi, servis = SERVIS }: {
  kompaniyaId: number; obyektlar: readonly Obyekt[]; qoldiqlar: readonly Qoldiq[]; boshObyektId?: number | null; yozish: boolean; onOzgardi: () => void; servis?: KochirishServis;
}) {
  const [royxat, setRoyxat] = useState<KochirishHujjat[] | null>(null);
  const [xato, setXato] = useState<KochirishXato | null>(null);
  const [forma, setForma] = useState(false);
  const [bekor, setBekor] = useState<KochirishHujjat | null>(null);
  const joriy = useRef(kompaniyaId); joriy.current = kompaniyaId;
  const yukla = useCallback(async () => {
    const r = await servis.royxat(kompaniyaId);
    if (joriy.current !== kompaniyaId) return;
    if (r.ok) { setRoyxat(r.qatorlar); setXato(null); } else { setRoyxat(null); setXato(r); }
  }, [kompaniyaId, servis]);
  useEffect(() => { setRoyxat(null); setXato(null); setForma(false); setBekor(null); void yukla(); }, [yukla]);
  const yangila = () => { void yukla(); onOzgardi(); };
  const yopiqSabab = xato ? kochirishXatoMatni(xato) : !yozish ? t('Ko‘chirish uchun ruxsat yo‘q.') : obyektlar.length < 2 ? t('Ko‘chirish uchun kamida ikkita obyekt kerak.') : null;
  return (
    <section className="flex flex-col gap-2" aria-label={t('Obyektlararo ko‘chirish')} data-testid="obyekt-kochirish">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="fz-btn min-h-[48px]" disabled={!royxat || yopiqSabab != null} onClick={() => setForma(true)}><ArrowLeftRight />{t('Boshqa obyektga ko‘chirish')}</button>
        {yopiqSabab && <span className="text-[12px] text-text-dim" role="status">{yopiqSabab}</span>}
      </div>
      {royxat && royxat.length > 0 && (
        <details className="text-[13px]"><summary className="min-h-[36px] cursor-pointer font-medium">{t('Ko‘chirish hujjatlari: {n} ta', { n: royxat.length })}</summary>
          <p className="my-1 text-[12px] text-text-mute">{OGOH()}</p>
          <ul className="m-0 list-none divide-y divide-border border-y border-border p-0">
            {royxat.map((h) => (
              <li key={h.id} className="flex flex-wrap items-center justify-between gap-2 py-2" data-testid={`kochirish-${h.id}`}>
                <span className={`min-w-0 flex-1 basis-[220px] break-words ${h.holat === 'bekor' ? 'text-text-mute' : ''}`}>
                  <b>№{h.raqam}</b> · {h.sana.split('-').reverse().join('.')} · {h.beruvchi} → {h.qabul}
                  <span className="block text-[12px] text-text-mute">{h.materiallar.map((m) => `${m.nomi} ${miqdorMatni(Number(m.miqdor))} ${m.birligi ?? ''}`.trim()).join(', ')} · {h.sabab}</span>
                  {h.holat === 'bekor' && <span className="block text-[12px]">{t('Bekor qilingan')}: {h.bekor_sabab}</span>}
                </span>
                {h.holat === 'yozildi' && yozish && <button type="button" className="fz-btn fz-btn--sm min-h-[44px]" onClick={() => setBekor(h)}>{t('Bekor qilish')}</button>}
              </li>
            ))}
          </ul>
        </details>
      )}
      {forma && <KochirishForm kompaniyaId={kompaniyaId} obyektlar={obyektlar} qoldiqlar={qoldiqlar} boshObyektId={boshObyektId} servis={servis} onYop={() => setForma(false)}
        onYozildi={(raqam) => { setForma(false); toast(t('Ko‘chirildi: hujjat №{n}', { n: raqam }), 'ok'); yangila(); }} />}
      {bekor && <BekorForm kompaniyaId={kompaniyaId} h={bekor} servis={servis} onYop={() => setBekor(null)}
        onBekor={() => { setBekor(null); toast(t('Hujjat bekor qilindi, material qaytdi'), 'ok'); yangila(); }} />}
    </section>
  );
}
