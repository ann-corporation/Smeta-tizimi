/**
 * OmborSanoq — telefonda sanoq: hisobdagi qoldiq ro'yxati, yoniga sanalgan miqdor; farq darhol; inventarizatsiya varag'i. Kiritilayotgan sonlar shu
 * telefonda qoralama; «Sanoqni saqlash» — serverda inventarizatsiya hujjati (boshqa qurilmada ham ochiladi). Sanoqning o'zi qoldiqni o'zgartirmaydi:
 * farqlar uchun alohida dalolatnoma va odam tasdiqlaydigan tuzatish (SanoqFarq).
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { t, raqamFormatla } from '../../i18n/til';
import { BepulKorish } from '../f2-hujjat/BepulKorish';
import { omborQaydOxirgi, omborQaydYoz, omborQoldiq, type OmborGuruh } from '../../api/t2-ombor';
import { yangiOperationId } from '../../api/supabase';
import { bugunToshkent } from '../../lib/aosr-sana';
import { sanoqQatorlari } from '../../lib/maydon-bugun/model';
import { sanoqVaragi } from '../../lib/maydon-bugun/hujjatlar';
import { omborXatoMatni } from './ombor-xato';
import { SanoqFarq } from './SanoqFarq';

const SAHIFA = 500;
const MAX_SAHIFA = 10;

/** Skladdagi hamma qatorlar: sahifalab, oxirigacha (inventarizatsiya chala ro'yxat bilan bo'lmaydi). Bitta sahifa xato bo'lsa — butun o'qish xato. */
async function hammaQoldiq(kompaniyaId: number, skladId: number, musbat: '0' | '1'): Promise<{ ok: true; qatorlar: OmborGuruh[]; jami: number } | { ok: false; code?: string }> {
  const m = new Map<string, OmborGuruh>(); let jami = 0;
  for (let i = 0; i < MAX_SAHIFA; i++) {
    const r = await omborQoldiq(kompaniyaId, skladId, { musbat, tartib: 'nom' }, SAHIFA, i * SAHIFA);
    if (!r.ok || !Array.isArray(r.qatorlar)) return { ok: false, code: r.ok ? undefined : r.code };
    for (const q of r.qatorlar) m.set(`${q.kalit}|${q.birligi ?? ''}`, q);
    jami = Number(r.jami) || m.size;
    if (!r.qatorlar.length || (i + 1) * SAHIFA >= jami) break;
  }
  return { ok: true, qatorlar: [...m.values()], jami };
}
const n = (x: number) => raqamFormatla(x, { maximumFractionDigits: 3 });

export function OmborSanoq({ kompaniyaId, skladId, skladNomi, yozishMumkin = true }: { kompaniyaId: number; skladId: number; skladNomi: string; yozishMumkin?: boolean }) {
  const kalit = `qurai:sanoq:${kompaniyaId}:${skladId}`;
  const [guruh, setGuruh] = useState<OmborGuruh[] | null>(null);
  const [jami, setJami] = useState(0);
  const [xato, setXato] = useState<string | null>(null);
  const [qidir, setQidir] = useState('');
  const [son, setSon] = useState<Record<string, string>>(() => { try { return JSON.parse(localStorage.getItem(kalit) ?? '{}') as Record<string, string>; } catch { return {}; } });
  /** Kiritilgan sonlar qaysi kungi sanoqdan. Eski sanoq bugungi qoldiqni o'zgartirmasin. */
  const [sonSana, setSonSana] = useState<string | null>(() => { try { return localStorage.getItem(`${kalit}:sana`); } catch { return null; } });
  const [nolHam, setNolHam] = useState(false);
  const [korish, setKorish] = useState<Uint8Array | null>(null);
  const [holat, setHolat] = useState<{ tur: 'ok' | 'xato'; matn: string } | null>(null);
  const [saqlangan, setSaqlangan] = useState<string | null>(null);
  const [band, setBand] = useState(false);
  const [yangilash, setYangilash] = useState(0);
  const op = useRef<string | null>(null);
  const sonHozir = useRef(son);
  sonHozir.current = son;

  useEffect(() => {
    let faol = true;
    void Promise.resolve().then(() => omborQaydOxirgi(kompaniyaId, skladId, 'sanoq')).then((r) => {
      if (!faol || !r?.ok || !r.qayd?.malumot) return;
      setSaqlangan(r.qayd.sana);
      const s = r.qayd.malumot.sanaldi;
      /* Telefondagi boshlangan qoralama ustun; bo'sh bo'lsa — serverdagi sanoq tiklanadi. */
      if (!s || typeof s !== 'object') return;
      const serverdagi = s as Record<string, string>;
      const sana = r.qayd.sana;
      if (!Object.values(sonHozir.current).some(Boolean)) { setSon(serverdagi); setSonSana(sana); }
    }, () => undefined);
    return () => { faol = false; };
  }, [kompaniyaId, skladId]);

  useEffect(() => {
    let faol = true;
    void hammaQoldiq(kompaniyaId, skladId, nolHam ? '0' : '1').then((r) => {
      if (!faol) return;
      if (r.ok) { setGuruh(r.qatorlar); setJami(r.jami); setXato(null); } else setXato(omborXatoMatni(r.code));
    }, () => { if (faol) setXato(omborXatoMatni()); });
    return () => { faol = false; };
  }, [kompaniyaId, skladId, yangilash, nolHam]);
  useEffect(() => { try { localStorage.setItem(kalit, JSON.stringify(son)); if (sonSana) localStorage.setItem(`${kalit}:sana`, sonSana); else localStorage.removeItem(`${kalit}:sana`); } catch { /* xotirada qoladi */ } }, [kalit, son, sonSana]);

  const qatorlar = useMemo(() => sanoqQatorlari(guruh ?? [], son), [guruh, son]);
  const sanaldi = qatorlar.filter((q) => q.sanaldi != null);
  const farqli = sanaldi.filter((q) => q.farq !== 0);
  const q = qidir.trim().toLowerCase();
  const bugun = bugunToshkent();
  const eski = Object.values(son).some(Boolean) && sonSana !== bugun;
  const hujjatSana = eski && sonSana ? sonSana : bugun;

  const saqla = async () => {
    setBand(true); setHolat(null);
    op.current ??= yangiOperationId();
    const sana = hujjatSana;
    try {
      const r = await omborQaydYoz(kompaniyaId, skladId, { tur: 'sanoq', sana, operation_id: op.current, malumot: {
        sanaldi: Object.fromEntries(Object.entries(son).filter(([, v]) => v.trim())),
        qatorlar: sanaldi.map((x) => ({ nom: x.nom, birlik: x.birlik, hisobda: x.hisobda, sanaldi: x.sanaldi, farq: x.farq })),
      } });
      if (r.ok && Number(r.id) > 0) { op.current = null; setSaqlangan(sana); setHolat({ tur: 'ok', matn: t('Sanoq hujjati serverda saqlandi.') }); return; }
      const kod = r.ok ? undefined : r.code;
      setHolat({ tur: 'xato', matn: kod === 'MIGRATSIYA_YOQ' ? t('Server hali yangilanmagan — sanoq faqat shu telefonda saqlanmoqda.') : omborXatoMatni(kod) });
    } finally { setBand(false); }
  };

  if (xato) return <p role="alert" className="m-0 flex flex-wrap items-center gap-2 text-[13px] text-danger">{xato}<button type="button" className="fz-btn min-h-[44px]" onClick={() => { setXato(null); setYangilash((x) => x + 1); }}>{t('Qayta urinish')}</button></p>;
  if (!guruh) return <p className="m-0 text-[13px] text-text-mute" aria-busy="true">{t('Yuklanmoqda…')}</p>;
  return (
    <section className="flex flex-col gap-2 rounded-md border border-border p-3" aria-label={t('Sanoq')}>
      <p className="m-0 text-[14px]" role="status">{t('Sanaldi: {s} / {j}; farqli: {f}', { s: sanaldi.length, j: qatorlar.length, f: farqli.length })}</p>
      {jami > guruh.length && <p className="m-0 text-[12px] text-warn">{t('Ro‘yxat to‘liq emas: {j} tadan {s} tasi ko‘rsatilmoqda.', { j: jami, s: guruh.length })}</p>}
      {eski && <div role="status" data-testid="eski-sanoq" className="flex flex-col gap-2 rounded-md bg-[var(--warn-soft)] p-2 text-[14px] text-text">
        <span>{sonSana ? t('Bu sonlar {s} kungi sanoqdan. Qayta sanalmaguncha qoldiqni ularga moslab bo‘lmaydi.', { s: sonSana.split('-').reverse().join('.') }) : t('Bu sonlar oldingi sanoqdan (sanasi yozilmagan). Qayta sanalmaguncha qoldiqni ularga moslab bo‘lmaydi.')}</span>
        <span className="flex flex-wrap gap-2"><button type="button" className="fz-btn fz-btn--primary min-h-[44px]" onClick={() => { op.current = null; setSon({}); setSonSana(null); }}>{t('Yangi sanoq boshlash')}</button>
          <button type="button" className="fz-btn min-h-[44px]" onClick={() => { op.current = null; setSonSana(bugun); }}>{t('Bugun tekshirdim, sonlar to‘g‘ri')}</button></span></div>}
      <label className="flex min-h-[44px] items-center gap-2 text-[13px]"><input type="checkbox" checked={nolHam} onChange={(e) => setNolHam(e.target.checked)} />{t('Hisobda nol yoki minus turganini ham ko‘rsatish')}</label>
      <input className="h-12 w-full rounded-md border border-[var(--border-strong)] bg-bg px-3 text-[16px]" value={qidir} onChange={(e) => setQidir(e.target.value)} aria-label={t('Material qidirish')} placeholder={t('Material qidirish')} />
      <ul className="flex flex-col gap-1">
        {qatorlar.filter((x) => !q || x.nom.toLowerCase().includes(q)).map((x) => (
          <li key={x.kalit} className="flex items-center gap-2 rounded-md border border-border p-2" data-testid="sanoq-qator">
            <div className="min-w-0 flex-1 text-[13px]"><div className="font-medium">{x.nom}</div>
              <div className="text-text-mute">{t('hisobda')}: {n(x.hisobda)} {x.birlik ?? ''}{x.farq != null && x.farq !== 0 && <span className="text-danger"> · {t('farq')}: {x.farq > 0 ? '+' : ''}{n(x.farq)}</span>}{x.farq === 0 && <span className="text-ok"> · {t('teng')}</span>}</div></div>
            <input className="h-12 w-[96px] rounded-md border border-[var(--border-strong)] bg-bg px-2 text-right text-[16px]" inputMode="decimal" value={son[x.kalit] ?? ''} aria-label={t('{nom}: sanalgan miqdor', { nom: x.nom })} onChange={(e) => { op.current = null; setHolat(null); if (!Object.values(son).some(Boolean)) setSonSana(bugun); setSon((s) => ({ ...s, [x.kalit]: e.target.value })); }} />
          </li>
        ))}
      </ul>
      {!guruh.length && <p className="m-0 text-[13px] text-text-mute">{t('Skladda qoldiq yo‘q.')}</p>}
      {holat && <p role={holat.tur === 'ok' ? 'status' : 'alert'} className={`m-0 text-[13px] ${holat.tur === 'ok' ? 'text-ok' : 'text-danger'}`}>{holat.matn}</p>}
      {yozishMumkin && <button type="button" className="fz-btn fz-btn--primary min-h-[48px] justify-center" disabled={!sanaldi.length || band} onClick={() => void saqla()}>{band ? t('Saqlanmoqda…') : t('Sanoqni saqlash')}</button>}
      <button type="button" className="fz-btn min-h-[48px] justify-center" disabled={!sanaldi.length} onClick={() => setKorish(sanoqVaragi({ sklad: skladNomi, sana: hujjatSana, qatorlar }))}>{t('Inventarizatsiya varag‘ini ko‘rish')}</button>
      {yozishMumkin && !eski && <SanoqFarq kompaniyaId={kompaniyaId} skladId={skladId} skladNomi={skladNomi} qatorlar={qatorlar} onYozildi={() => setYangilash((x) => x + 1)} />}
      {sanaldi.length > 0 && <button type="button" className="fz-btn min-h-[44px] justify-center" onClick={() => { op.current = null; setSon({}); setSonSana(null); }}>{t('Sanoqni tozalash')}</button>}
      <p className="m-0 text-[11px] text-text-mute">{saqlangan && `${t('Oxirgi saqlangan sanoq: {s}', { s: saqlangan })}. `}{t('Sanoq ombor qoldig‘ini o‘zgartirmaydi.')}</p>
      {korish && <BepulKorish bytes={korish} sarlavha={t('Inventarizatsiya varag‘i')} onClose={() => setKorish(null)} />}
    </section>
  );
}
