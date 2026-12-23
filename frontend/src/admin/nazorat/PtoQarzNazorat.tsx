/**
 * PtoQarzNazorat — PTO ning yagona kirish joyi: hujjat qarzi, shubhali juft fakt, akt <-> fakt, obyekt nomlari.
 * Avval butun kompaniya, keyin obyekt. Fakt va smeta O‘ZGARTIRILMAYDI; yagona yozuv — «to‘g‘ri, ikkalasi ham bajarilgan» belgisi va obyekt nomlari.
 * Ma’lumot bo‘lim ochilganda o‘qiladi (server bir marta hisoblab saqlaydi). null — tizim bilmaydi, 0 emas.
 */
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { Download } from 'lucide-react';
import { juftBelgila, useObyektNomlari, usePtoQarz, type PtoHujjat, type PtoHujjatTur, type PtoJuft, type PtoObyekt, type PtoQarz } from '../../api/t2-document-control';
import { obyektTaklif } from '../../lib/nazorat/obyekt-taklif';
import { ObyektSinonimlar } from './ObyektSinonimlar';
import { t } from '../../i18n/til';
import { ObyektOptionlari } from '../../umumiy/ui/ObyektOptionlari';
import { GuruhliTbody } from '../../umumiy/ui/GuruhliTbody';

export type PtoTab = 'qarz' | 'juft' | 'akt' | 'nom';
const TABLAR: [PtoTab, string][] = [['qarz', 'Hujjat qarzi'], ['juft', 'Shubhali juft'], ['akt', 'Akt va fakt'], ['nom', 'Obyekt nomlari']];
const HUJJAT: Record<PtoHujjatTur, { nom: string; kim: string }> = {
  aosr: { nom: 'Yashirin ish akti (AOSR)', kim: 'PTO tuzadi, prorab sana beradi, texnadzor imzolaydi' },
  ijro_sxema: { nom: 'Ijro sxemasi (aktga ilova)', kim: 'PTO chizadi, geodezist otmetka beradi' },
  laboratoriya: { nom: 'Laboratoriya bayonnomasi', kim: 'Laboratoriya' },
  sinov: { nom: 'Sinov akti', kim: 'Subpudratchi, prorab' },
  oraliq_qabul: { nom: 'Oraliq qabul akti', kim: 'PTO, texnadzor' },
};
const TARTIB: PtoHujjatTur[] = ['aosr', 'ijro_sxema', 'laboratoriya', 'sinov', 'oraliq_qabul'];
const USTUN = [['kerak', 'Kerak'], ['bor', 'Bor'], ['yoq', 'Yo‘q'], ['sanasiz', 'Sanasiz'], ['imzosiz', 'Imzosiz'], ['skansiz', 'Skansiz']] as const;
type Son = (typeof USTUN)[number][0] | 'qisman' | 'avto';

type Yangila = () => unknown;

const son = (v: number | null | undefined) => (v == null ? '—' : v.toLocaleString('ru-RU'));
/** Sanoqlar yig‘indisi: birorta ham ma’lum qiymat bo‘lmasa null. */
function jamla(q: readonly (PtoHujjat | undefined)[], k: Son): number | null {
  let s: number | null = null;
  for (const h of q) { const v = h?.[k]; if (v != null) s = (s ?? 0) + v; }
  return s;
}
const hujjati = (o: PtoObyekt, tur: PtoHujjatTur) => o.hujjatlar?.find((h) => h.tur === tur);
const havola = (tur: 'aosr' | 'fakt', obyektId: number) => `/admin/${tur}?obyekt=${obyektId}`;

const th = 'px-2 py-1.5 text-left font-medium text-text-dim';
const td = 'px-2 py-1.5 tabular-nums';

function HujjatQarzi({ data, obyektId, tanla }: { data: PtoQarz; obyektId: number | null; tanla: (id: number) => void }) {
  const tayyor = data.obyektlar.filter((o) => o.holat === 'tayyor');
  return (
    <div className="flex flex-col gap-3">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[520px] text-[12.5px]" data-testid="pto-qarz-turlar">
          <caption className="sr-only">{t('Hujjat turlari bo‘yicha')}</caption>
          <thead><tr className="border-b border-border"><th className={th}>{t('Hujjat')}</th>{USTUN.map(([k, n]) => <th key={k} className={th}>{t(n)}</th>)}</tr></thead>
          <tbody>
            {TARTIB.map((tur) => {
              const q = tayyor.map((o) => hujjati(o, tur));
              return (
                <tr key={tur} className="border-b border-border" data-testid={`pto-tur-${tur}`}>
                  <th scope="row" className="px-2 py-1.5 text-left font-medium">{t(HUJJAT[tur].nom)}<div className="text-[11.5px] font-normal text-text-dim">{t(HUJJAT[tur].kim)}</div></th>
                  {USTUN.map(([k]) => <td key={k} className={td}>{son(jamla(q, k))}</td>)}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="text-[12px] text-text-dim">{t('«—» — tizim bu sonni bilmaydi (0 emas). Sertifikat va pasport, jurnallar, razbivka akti tizimda hozircha hisoblanmaydi. «Imzosiz» — imzolangan fayl ham, qog‘ozda imzolangan yoki tasdiqlangan belgisi ham yo‘q.')}</p>
      {!obyektId && (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-[12.5px]" data-testid="pto-qarz-obyektlar">
            <caption className="pb-1 text-left text-[13px] font-semibold">{t('Obyekt bo‘yicha: yashirin ish aktlari')}</caption>
            <thead><tr className="border-b border-border">
              {['Obyekt', 'Akt', 'Sanasiz', 'Imzosiz', 'Skansiz', 'Akti yo‘q ish', 'Qisman', 'Avto qoralama'].map((n) => <th key={n} className={th}>{t(n)}</th>)}
            </tr></thead>
            <tbody>
              <GuruhliTbody joy="pto-qarz" ustun={8} kompaniyaId={data.kompaniya_id} qatorlar={data.obyektlar} obyektId={(o) => o.obyekt_id}
                yakun={(qs) => <tr className="font-semibold"><th scope="row" className="px-2 py-1.5 text-left">{t('Guruh jami')}</th>{(['bor', 'sanasiz', 'imzosiz', 'skansiz', 'yoq', 'qisman', 'avto'] as Son[]).map((k) => <td key={k} className={td}>{son(jamla(qs.filter((o) => o.holat === 'tayyor').map((o) => hujjati(o, 'aosr')), k))}</td>)}</tr>}
                qator={(o) => {
                const h = hujjati(o, 'aosr');
                return (
                  <tr key={o.obyekt_id} className="border-b border-border">
                    <th scope="row" className="px-2 py-1.5 text-left font-medium"><button type="button" className="text-left underline" onClick={() => tanla(o.obyekt_id)}>{o.obyekt_nom ?? o.obyekt_id}</button></th>
                    {o.holat === 'tayyor'
                      ? ([h?.bor, h?.sanasiz, h?.imzosiz, h?.skansiz, h?.yoq, h?.qisman, h?.avto]).map((v, i) => <td key={i} className={td}>{son(v)}</td>)
                      : <td className={`${td} text-text-dim`} colSpan={7}>{t('Hali hisoblanmagan')}</td>}
                  </tr>
                );
              }} />
              <tr className="font-semibold" data-testid="pto-qarz-jami">
                <th scope="row" className="px-2 py-1.5 text-left">{t('Jami')}</th>
                {(['bor', 'sanasiz', 'imzosiz', 'skansiz', 'yoq', 'qisman', 'avto'] as Son[]).map((k) => <td key={k} className={td}>{son(jamla(tayyor.map((o) => hujjati(o, 'aosr')), k))}</td>)}
              </tr>
            </tbody>
          </table>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="fz-btn fz-btn--sm" disabled aria-describedby="pto-qarz-excel-sabab"><Download size={14} aria-hidden="true" />{t('Excel yuklab olish')}</button>
        <span id="pto-qarz-excel-sabab" className="text-[12px] text-text-dim">{t('Bu hisobot uchun yuklab olish turi hali tasdiqlanmagan.')}</span>
      </div>
    </div>
  );
}

function JuftQatori({ x, obyektId, kompaniyaId, yangila }: { x: PtoJuft; obyektId: number; kompaniyaId: number; yangila: Yangila }) {
  const [ochiq, setOchiq] = useState(false);
  const [izoh, setIzoh] = useState('');
  const [band, setBand] = useState(false);
  const [xato, setXato] = useState('');
  const belgilangan = x.izoh != null;
  const yoz = async (belgi: boolean) => {
    setBand(true); setXato('');
    try {
      await juftBelgila({ kompaniyaId, obyektId, qatorA: x.a_id, qatorB: x.b_id, izoh: belgi ? izoh.trim() : undefined, belgi });
      await yangila();
    } catch (e) {
      const k = (e as { code?: string }).code;
      setXato(k === 'HTTP_403' ? t('Bu amal uchun ruxsat yo‘q.') : k === 'HAJM_OZGARGAN' || k === 'QATOR_TOPILMADI' ? t('Fakt o‘zgargan. Ro‘yxatni qayta oching.') : t('Saqlanmadi. Qayta urinib ko‘ring.'));
    } finally { setBand(false); }
  };
  return (
    <li className="flex flex-col gap-1 rounded border border-border px-2 py-1.5 text-[13px]" data-testid="pto-juft">
      {x.obyekt_nom && <div className="text-[12px] text-text-dim">{x.obyekt_nom}</div>}
      <div className="break-words"><span className="font-mono text-[11.5px] text-text-dim">{x.a_kod}</span> {x.a_nom} <span className="text-text-dim">#{x.a_id}</span></div>
      <div className="break-words"><span className="font-mono text-[11.5px] text-text-dim">{x.b_kod}</span> {x.b_nom} <span className="text-text-dim">#{x.b_id}</span></div>
      <div className="text-[12.5px]">{t('Ikkalasida fakt: {hajm} {birlik}. Ikkalasi ham bajarilganmi?', { hajm: x.hajm, birlik: x.birlik ?? '' })}</div>
      {belgilangan && <div className="text-[12.5px] text-text-dim">{t('Belgilangan: {izoh}', { izoh: x.izoh ?? '' })}</div>}
      <div className="flex flex-wrap gap-2">
        {belgilangan
          ? <button type="button" className="fz-btn fz-btn--sm" disabled={band} onClick={() => void yoz(false)}>{t('Belgini olib tashlash')}</button>
          : <button type="button" className="fz-btn fz-btn--sm" aria-expanded={ochiq} onClick={() => setOchiq((v) => !v)}>{t('To‘g‘ri, ikkalasi ham bajarilgan')}</button>}
        <Link className="fz-btn fz-btn--sm" to={havola('fakt', obyektId)}>{t('Faktni ochish')}</Link>
      </div>
      {ochiq && !belgilangan && (
        <form className="flex flex-col gap-1.5 sm:flex-row" onSubmit={(e) => { e.preventDefault(); if (izoh.trim()) void yoz(true); }}>
          <input value={izoh} onChange={(e) => setIzoh(e.target.value)} maxLength={500} aria-label={t('Izoh')} placeholder={t('Nega ikkalasi ham to‘g‘ri? (majburiy)')}
            className="h-9 min-w-0 flex-1 rounded-md border border-border bg-bg px-3 text-sm text-text" />
          <button type="submit" className="fz-btn fz-btn--primary fz-btn--sm" disabled={band || !izoh.trim()}>{t('Saqlash')}</button>
        </form>
      )}
      {xato && <p role="alert" className="text-[12px] text-danger">{xato}</p>}
    </li>
  );
}

function Qisqa({ korsatilgan, jami }: { korsatilgan: number; jami: number }) {
  if (jami <= korsatilgan) return null;
  return <p className="text-[12px] text-text-dim">{t('{n} tadan {k} tasi ko‘rsatilgan. To‘liqroq ro‘yxat uchun obyektni tanlang.', { n: jami, k: korsatilgan })}</p>;
}

export function PtoQarzKorinish({ data, tab, obyektId, tanla, yangila }: { data: PtoQarz; tab: Exclude<PtoTab, 'nom'>; obyektId: number | null; tanla: (id: number) => void; yangila: Yangila }) {
  if (tab === 'qarz') return <HujjatQarzi data={data} obyektId={obyektId} tanla={tanla} />;
  const r = obyektId ? data.natija : data;
  if (!r) return <p className="text-[13px] text-text-dim">{t('Bu obyekt hali hisoblanmagan; hisoblanmaguncha tekshirilgan deb sanalmaydi.')}</p>;
  const soni = (k: 'juft_soni' | 'fakt_akt_yoq_soni' | 'akt_fakt_yoq_soni' | 'boglanmagan_akt_soni') => data.obyektlar.reduce((s, o) => s + (o[k] ?? 0), 0);
  const toliq = data.hisoblanmoqda_soni === 0;
  if (tab === 'juft') {
    return (
      <div className="flex flex-col gap-2">
        <p className="text-[12.5px] text-text-dim">{t('Birligi va fakt hajmi teng, nomi o‘xshash ishlar. Bu xato degani emas — tizim so‘raydi.')}</p>
        {r.juftlar.length === 0 && <p className="text-[13px]">{toliq ? t('Shubhali juft topilmadi.') : t('Hisoblangan obyektlarda shubhali juft topilmadi.')}</p>}
        <ul className="flex flex-col gap-1.5">
          {r.juftlar.map((x) => <JuftQatori key={`${x.a_id}-${x.b_id}`} x={x} obyektId={x.obyekt_id ?? obyektId!} kompaniyaId={data.kompaniya_id} yangila={yangila} />)}
        </ul>
        <Qisqa korsatilgan={r.juftlar.length} jami={soni('juft_soni')} />
        {r.belgilangan.length > 0 && (
          <details>
            <summary className="cursor-pointer text-[12.5px] font-medium">{t('Belgilanganlar ({n})', { n: r.belgilangan.length })}</summary>
            <ul className="mt-1 flex flex-col gap-1.5">
              {r.belgilangan.map((x) => <JuftQatori key={`${x.a_id}-${x.b_id}`} x={x} obyektId={x.obyekt_id ?? obyektId!} kompaniyaId={data.kompaniya_id} yangila={yangila} />)}
            </ul>
          </details>
        )}
      </div>
    );
  }
  const boglanmagan = soni('boglanmagan_akt_soni');
  return (
    <div className="flex flex-col gap-3">
      {boglanmagan > 0 && <p className="text-[12.5px] text-text-dim">{t('{n} ta akt smeta qatoriga bog‘lanmagan: «akti yo‘q» ro‘yxatidagi ayrim ishlarning akti bo‘lishi mumkin. Avval aktlarni bog‘lang.', { n: boglanmagan })}</p>}
      <section className="flex flex-col gap-1.5" data-testid="pto-fakt-akt-yoq">
        <h4 className="text-[13px] font-semibold">{t('Fakt bor, akt yo‘q ({n})', { n: soni('fakt_akt_yoq_soni') })}</h4>
        <p className="text-[12px] text-text-dim">{t('Faqat yashirin ishlar (akt talab qilinadigan).')}</p>
        <ul className="flex flex-col gap-1">
          {r.fakt_akt_yoq.map((x) => (
            <li key={x.qator_id} className="flex flex-wrap items-center justify-between gap-2 rounded border border-border px-2 py-1.5 text-[13px]">
              <span className="min-w-0 break-words">{x.obyekt_nom ? <span className="text-text-dim">{x.obyekt_nom} · </span> : null}{x.nom} <span className="text-text-dim">· {x.fakt_hajm} {x.birlik}</span></span>
              <Link className="fz-btn fz-btn--sm" to={havola('aosr', x.obyekt_id ?? obyektId!)}>{t('Akt tuzish')}</Link>
            </li>
          ))}
        </ul>
        <Qisqa korsatilgan={r.fakt_akt_yoq.length} jami={soni('fakt_akt_yoq_soni')} />
      </section>
      <section className="flex flex-col gap-1.5" data-testid="pto-akt-fakt-yoq">
        <h4 className="text-[13px] font-semibold">{t('Akt bor, fakt yo‘q ({n})', { n: soni('akt_fakt_yoq_soni') })}</h4>
        <ul className="flex flex-col gap-1">
          {r.akt_fakt_yoq.map((x) => (
            <li key={`${x.akt_id}-${x.qator_id}`} className="flex flex-wrap items-center justify-between gap-2 rounded border border-border px-2 py-1.5 text-[13px]">
              <span className="min-w-0 break-words">{x.obyekt_nom ? <span className="text-text-dim">{x.obyekt_nom} · </span> : null}{t('Akt')} № {x.raqam ?? x.akt_id} · {x.qator_nom ?? x.ish_nomi}{x.qator_id == null ? <span className="text-text-dim"> · {t('obyektda fakt umuman yo‘q')}</span> : null}</span>
              <span className="flex gap-2">
                <Link className="fz-btn fz-btn--sm" to={havola('fakt', x.obyekt_id ?? obyektId!)}>{t('Fakt kiritish')}</Link>
                <Link className="fz-btn fz-btn--sm" to={havola('aosr', x.obyekt_id ?? obyektId!)}>{t('Aktlar')}</Link>
              </span>
            </li>
          ))}
        </ul>
        <Qisqa korsatilgan={r.akt_fakt_yoq.length} jami={soni('akt_fakt_yoq_soni')} />
      </section>
    </div>
  );
}

function Nomlar({ kompaniyaId, obyektId }: { kompaniyaId: number; obyektId: number | null }) {
  const q = useObyektNomlari(kompaniyaId);
  const [matn, setMatn] = useState('');
  const kod = (q.error as { code?: string } | null)?.code;
  if (q.isLoading) return <p className="text-xs text-text-dim">{t('Yuklanmoqda…')}</p>;
  if (!q.data) return <p className="fz-note fz-note--info">{kod === 'HTTP_501' ? t('Bu bo‘lim serverda hozircha yoqilmagan.') : kod === 'HTTP_403' ? t('Bu amal uchun ruxsat yo‘q.') : t('Ma’lumotlarni yuklab bo‘lmadi. Birozdan so‘ng qayta urinib ko‘ring.')}</p>;
  const takliflar = obyektTaklif(matn, q.data.obyektlar, q.data.sinonimlar);
  return (
    <div className="flex flex-col gap-3">
      <label className="flex flex-col gap-1 text-[12.5px] font-medium">{t('Hujjat nomi yoki matni')}
        <input value={matn} onChange={(e) => setMatn(e.target.value)} className="h-9 rounded-md border border-border bg-bg px-3 text-sm font-normal text-text" placeholder={t('Aktdagi nomni yozing — qaysi obyektligi taklif qilinadi')} />
      </label>
      {matn.trim().length >= 3 && (
        <ul className="flex flex-col gap-1" data-testid="pto-nom-taklif">
          {takliflar.map((x) => <li key={x.obyekt_id} className="text-[13px]">{t('Bu hujjat ehtimol «{nom}» obyektiga tegishli', { nom: x.nom })} <span className="text-text-dim">({x.mos})</span></li>)}
          {takliflar.length === 0 && <li className="text-[13px] text-text-dim">{t('Mos obyekt topilmadi.')}</li>}
        </ul>
      )}
      {obyektId ? <ObyektSinonimlar kompaniyaId={kompaniyaId} obyektId={obyektId} /> : (
        <ul className="flex flex-col gap-0.5 text-[12.5px]">
          {q.data.obyektlar.map((o) => (
            <li key={o.id} className="break-words"><b>{o.nom}</b>: <span className="text-text-dim">{q.data!.sinonimlar.filter((s) => s.obyekt_id === o.id).map((s) => s.nom).join(', ') || '—'}</span></li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Hisobli({ q, tab, obyektId, tanla, yangila }: { q: ReturnType<typeof usePtoQarz>; tab: Exclude<PtoTab, 'nom'>; obyektId: number | null; tanla: (id: number) => void; yangila: Yangila }) {
  const kod = (q.error as { code?: string } | null)?.code;
  if (q.isLoading) return <p className="text-xs text-text-dim">{t('Yuklanmoqda…')}</p>;
  if (kod === 'HTTP_501') return <p className="fz-note fz-note--info">{t('Bu bo‘lim serverda hozircha yoqilmagan.')}</p>;
  if (kod === 'HTTP_403') return <p className="fz-note fz-note--warn">{t('Bu amal uchun ruxsat yo‘q.')}</p>;
  if (q.isError || !q.data) return <p role="alert" className="fz-note fz-note--danger">{t('Ma’lumotlarni yuklab bo‘lmadi. Birozdan so‘ng qayta urinib ko‘ring.')}</p>;
  return (
    <>
      {q.data.hisoblanmoqda_soni > 0 && (
        <p className="text-[12.5px] text-text-dim" data-testid="pto-hisoblanmoqda">
          {t('{n} obyekt hali hisoblanmagan; hisoblanmaguncha ular tekshirilgan deb sanalmaydi.', { n: q.data.hisoblanmoqda_soni })}{' '}
          <button type="button" className="fz-btn fz-btn--sm" onClick={() => void q.refetch()}>{t('Qayta ochish')}</button>
        </p>
      )}
      <PtoQarzKorinish data={q.data} tab={tab} obyektId={obyektId} tanla={tanla} yangila={yangila} />
    </>
  );
}
export function PtoQarzNazorat({ kompaniyaId, boshTab = null }: { kompaniyaId: number; boshTab?: PtoTab | null }) {
  const [tab, setTab] = useState<PtoTab | null>(boshTab);
  const [tanlov, setTanlov] = useState<{ k: number; o: number | null }>({ k: kompaniyaId, o: null });
  const obyektId = tanlov.k === kompaniyaId ? tanlov.o : null;
  const tanla = (o: number | null) => setTanlov({ k: kompaniyaId, o });
  const qc = useQueryClient();
  const hisobli = tab != null && tab !== 'nom';
  const q = usePtoQarz(kompaniyaId, obyektId, hisobli);
  const royxat = usePtoQarz(kompaniyaId, null, hisobli); // tanlov ro‘yxati (kompaniya darajasi keshdan)
  const nomlar = useObyektNomlari(kompaniyaId, tab === 'nom');
  const obyektlar = tab === 'nom' ? (nomlar.data?.obyektlar ?? []) : (royxat.data?.obyektlar ?? []).map((o) => ({ id: o.obyekt_id, nom: o.obyekt_nom ?? String(o.obyekt_id) }));
  const yangila = () => qc.invalidateQueries({ queryKey: ['ptoQarz', kompaniyaId] });
  return (
    <section className="fz-card flex flex-col gap-2 p-3" aria-label={t('PTO nazorati')} data-testid="pto-qarz-nazorat">
      <header className="flex flex-wrap items-center gap-2">
        <h3 className="text-sm font-semibold">{t('PTO nazorati')}</h3>
        <span className="text-xs text-text-dim">{t('Butun kompaniya, keyin obyekt. Fakt va smeta o‘zgartirilmaydi.')}</span>
      </header>
      <div className="flex flex-wrap gap-1.5" role="tablist" aria-label={t('PTO nazorati bo‘limlari')}>
        {TABLAR.map(([k, n]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} className={`fz-btn fz-btn--sm ${tab === k ? 'fz-btn--primary' : ''}`} onClick={() => setTab((old) => (old === k ? null : k))}>{t(n)}</button>
        ))}
      </div>
      {tab && (
        <div role="tabpanel" className="flex flex-col gap-2">
          <label className="flex flex-col gap-1 text-[12px] font-medium text-text-dim sm:max-w-sm">{t('Qamrov')}
            <select className="w-full rounded-lg border border-border bg-surface-2 px-2.5 py-1.5 text-[13px] text-text" value={obyektId ?? ''} onChange={(e) => tanla(Number(e.target.value) || null)}>
              <option value="">{t('Barcha obyektlar')}</option>
              <ObyektOptionlari yordamchi obyektlar={obyektlar} />
            </select>
          </label>
          {tab === 'nom' ? <Nomlar kompaniyaId={kompaniyaId} obyektId={obyektId} /> : <Hisobli q={q} tab={tab} obyektId={obyektId} tanla={tanla} yangila={yangila} />}
        </div>
      )}
    </section>
  );
}
