/**
 * RaqamNazorat.tsx — «Raqamlar nazorati»: (1) tinch ro‘yxat (eng katta pul oldin, har qatorda nima/qancha/nega + bitta tugma),
 * (2) aktdagi kichik qator «Qog‘oz bilan mos / Farq / Qog‘oz jami kiritilmagan» + hisob yo‘li (qatorlar → kategoriyalar → ustama → QQS).
 * FAQAT KO‘RISH: hech narsa o‘zi tuzatilmaydi; tuzatish mavjud sahifalarda. Prodda server funksiyasi hali yo‘q bo‘lsa (HTTP_501) — hech narsa chizilmaydi.
 */
import { useState } from 'react';
import { ReestrBekorTugma } from './ReestrBekorTugma';
import { Link } from 'react-router-dom';
import { t } from '../../i18n/til';
import { pulMatni } from '../../lib/format-yagona';
import {
  useRaqamHisob, useRaqamNazorat,
  type RaqamHisob, type RaqamKompaniya, type RaqamNatija, type RaqamTopilma,
} from '../../api/t2-document-control';
import {
  aktBoyichaGuruh, aktQogozHolati, aktQogozMatni, jamiMatni, qamrovMatni, qolganMatni, raqamSon, sababMatni, topilmaHavola, topilmaPul, topilmaSarlavhaHolat, topilmaTugma,
} from './raqam-nazorat-matn';

type Q = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const pul = (v: unknown) => pulMatni(raqamSon(v));

function TopilmaQatori({ x, obyektId, obyektNom, kompaniyaId }: { x: RaqamTopilma; obyektId: number; obyektNom?: string | null; kompaniyaId?: number | null }) {
  const farq = x.holat === 'farq';
  const eslatma = x.holat === 'eslatma';
  const malumot = x.holat === 'malumot';
  const aktRaqam = x.akt_raqam ?? x.akt_id;
  const taxminiy = x.kod === 'resurs_norma' && (farq || eslatma) && x.miqdor != null;
  return (
    <li className={`flex flex-col gap-1 rounded border border-border px-2 py-1.5 text-[13px] ${malumot ? 'opacity-80' : ''}`} data-testid="raqam-topilma" data-holat={x.holat}>
      <div className="min-w-0">
        <div className="font-medium break-words">
          {obyektNom ? <span className="text-text-dim">{obyektNom} · </span> : null}
          {x.akt_id != null ? <span>{t('Akt')} № {aktRaqam} · </span> : null}
          {topilmaSarlavhaHolat(x.kod, x.holat, x.sabab, x.tafsilot)}
        </div>
        <div className="text-[12.5px] text-text-dim break-words">{sababMatni(x.kod, x.sabab)}</div>
        {taxminiy && <div className="text-[12px] text-text-dim">{t('So‘m — hajm farqi × narx: taxminiy ta’sir, rasmiy summa emas.')}</div>}
        {taxminiy && (x.tafsilot?.qogozda_ham_soni ?? 0) > 0 && <div className="text-[12px] text-text-dim">{t('Qog‘ozda ham shunday: imzolangan hujjat jami tizim bilan mos, lekin resurs yalpi faktdan hisoblangan.')}</div>}
        {x.kod === 'resurs_norma' && (x.tafsilot?.normasiz_soni ?? 0) > 0 && <div className="text-[12px] text-text-dim">{t('{n} ta resursda norma yo‘q', { n: x.tafsilot?.normasiz_soni })}</div>}
        {(x.soni ?? 0) > 0 && <div className="text-[12.5px] text-text-dim">{t('{n} ta qator/yozuv', { n: x.soni ?? 0 })}{(x.taqqoslanmadi ?? 0) > 0 ? ` · ${t('{n} tasi solishtirilmadi', { n: x.taqqoslanmadi ?? 0 })}` : ''}</div>}
      </div>
      <div className="mt-auto flex items-center justify-between gap-2" data-testid="raqam-topilma-past">
        {malumot ? <span className="fz-chip">{t('Ma’lumot')}</span> : <span className={`fz-chip ${farq ? 'fz-chip--warn' : ''}`}>{farq ? topilmaPul(x as RaqamTopilma) : eslatma ? `${t('Eslatma')} · ${topilmaPul(x as RaqamTopilma)}` : t('Solishtirib bo‘lmadi')}</span>}
        <Link className="fz-btn fz-btn--sm shrink-0" to={topilmaHavola(x, obyektId)}>{topilmaTugma(x)}</Link>
      </div>
      {x.kod === 'bekor_reestrda' && kompaniyaId && x.akt_id != null ? <ReestrBekorTugma kompaniyaId={kompaniyaId} aktId={x.akt_id} /> : null}
    </li>
  );
}

/** Bitta akt = bitta guruh: eng og‘ir topilma ko‘rinadi, qolgani «Yana N ta» bosilganda ochiladi (hech narsa yashirilmaydi). */
function TopilmaRoyxati({ items, obyektId, nomi, kompaniyaId }: { items: RaqamTopilma[]; obyektId?: number; nomi?: Map<number, string | null>; kompaniyaId?: number | null }) {
  const [ochiq, setOchiq] = useState<Record<string, boolean>>({});
  const qator = (x: RaqamTopilma, i: number) => {
    const oid = obyektId ?? x.obyekt_id ?? 0;
    return <TopilmaQatori key={`${oid}-${x.kod}-${x.akt_id ?? 'o'}-${i}`} x={x} obyektId={oid} obyektNom={obyektId ? undefined : (x.obyekt_nom ?? nomi?.get(oid))} kompaniyaId={kompaniyaId} />;
  };
  return (
    <ol className="flex flex-col gap-1" data-testid="raqam-royxat">
      {aktBoyichaGuruh(items).map((g) => {
        const [bosh, ...qolgan] = g.items;
        const och = !!ochiq[g.kalit];
        return (
          <li key={g.kalit} className="flex flex-col gap-1" data-testid="raqam-akt-guruh" data-soni={g.items.length}>
            <ul className="flex flex-col gap-1">{qator(bosh, 0)}</ul>
            {qolgan.length > 0 && (
              <button type="button" className="fz-btn fz-btn--sm self-start" aria-expanded={och} data-testid="raqam-guruh-tugma"
                onClick={() => setOchiq((o) => ({ ...o, [g.kalit]: !o[g.kalit] }))}>
                {och ? t('Yig‘ish') : qolganMatni(qolgan)}
              </button>
            )}
            {och && <ul className="flex flex-col gap-1 pl-3" data-testid="raqam-guruh-qolgan">{qolgan.map((x, i) => qator(x, i + 1))}</ul>}
          </li>
        );
      })}
    </ol>
  );
}

export function RaqamNatijaKorinish({ natija, obyektId, kompaniyaId }: { natija: RaqamNatija; obyektId: number; kompaniyaId?: number | null }) {
  const j = jamiMatni(natija.jami);
  const qm = qamrovMatni(natija.jami);
  return (
    <>
      <p className={`text-[13px] ${j.yashil ? 'text-ok' : ''}`} data-testid="raqam-jami" data-yashil={j.yashil ? '1' : '0'}>{j.yashil ? t('Hammasi mos: ') : ''}{j.matn}</p>
      {qm && <p className="text-[12.5px] text-text-dim" data-testid="raqam-qamrov">{qm}</p>}
      {natija.jami.topilma_kesilgan && <p className="text-[12.5px] text-text-dim">{t('Ro‘yxat eng og‘irlaridan boshlab qisqartirilgan; qolgani qayta hisoblanganda ko‘rinadi.')}</p>}
      {natija.topilmalar.length > 0 ? <TopilmaRoyxati items={natija.topilmalar} obyektId={obyektId} kompaniyaId={kompaniyaId} /> : null}
    </>
  );
}

export function RaqamKompaniyaKorinish({ data, yangila }: { data: RaqamKompaniya; yangila?: () => void }) {
  const nomi = new Map(data.obyektlar.map((o) => [o.obyekt_id, o.obyekt_nom]));
  return (
    <>
      {data.hisoblanmoqda_soni > 0 && (
        <p className="text-[13px] text-text-dim" data-testid="raqam-hisoblanmoqda">
          {t('{n} obyekt hali hisoblanmagan; hisoblanmaguncha ular tekshirilgan deb sanalmaydi.', { n: data.hisoblanmoqda_soni })}{' '}
          {yangila && <button type="button" className="fz-btn fz-btn--sm" onClick={yangila}>{t('Qayta ochish')}</button>}
        </p>
      )}
      {data.obyektlar.some((o) => o.jami) && (
        <ul className="flex flex-col gap-0.5 text-[12.5px] text-text-dim" data-testid="raqam-obyekt-jami">
          {data.obyektlar.filter((o) => o.jami).map((o) => (
            <li key={o.obyekt_id}><b>{o.obyekt_nom ?? o.obyekt_id}</b>: {jamiMatni(o.jami!).matn}{qamrovMatni(o.jami!) ? ` · ${qamrovMatni(o.jami!)}` : ''}</li>
          ))}
        </ul>
      )}
      {data.topilmalar.length > 0 ? <TopilmaRoyxati items={data.topilmalar} nomi={nomi} kompaniyaId={data.kompaniya_id} />
        : data.hisoblanmoqda_soni === 0 ? <p className="text-[13px] text-text-dim">{t('Farq topilmadi.')}</p> : null}
    </>
  );
}

/** Tinch ro‘yxat. obyektId berilsa — shu obyekt; berilmasa — butun kompaniya (server keshidan). */
export function RaqamNazoratRoyxati({ kompaniyaId, obyektId }: { kompaniyaId: number | null | undefined; obyektId?: number | null }) {
  const q = useRaqamNazorat(kompaniyaId, obyektId);
  const kod = (q.error as { code?: string } | null)?.code;
  if (!kompaniyaId) return null;
  if (q.isLoading) return <p className="text-xs text-text-dim">{t('Raqamlar nazorati yuklanmoqda…')}</p>;
  if (kod === 'HTTP_501' || kod === 'HTTP_403') return null;
  if (q.isError || !q.data) return <p role="alert" className="fz-note fz-note--danger">{t('Raqamlar nazoratini yuklab bo‘lmadi.')}</p>;
  const d = q.data;
  const bir = obyektId ? d.obyektlar.find((o) => o.obyekt_id === obyektId) : null;
  return (
    <section className="fz-card flex flex-col gap-2 p-3" aria-label={t('Raqamlar nazorati')} data-testid="raqam-nazorat">
      <header className="flex flex-wrap items-center gap-2">
        <h3 className="text-sm font-semibold">{t('Raqamlar nazorati')}</h3>
        <span className="text-xs text-text-dim">{t('Faqat ko‘rish: hech narsa o‘zi tuzatilmaydi.')}</span>
      </header>
      {obyektId ? (
        bir?.natija ? <RaqamNatijaKorinish natija={bir.natija} obyektId={obyektId} kompaniyaId={kompaniyaId} />
          : <p className="text-[13px] text-text-dim" data-testid="raqam-hisoblanmoqda">{t('Bu obyekt hali hisoblanmagan; hisoblanmaguncha tekshirilgan deb sanalmaydi.')} <button type="button" className="fz-btn fz-btn--sm" onClick={() => void q.refetch()}>{t('Qayta ochish')}</button></p>
      ) : <RaqamKompaniyaKorinish data={d} yangila={() => void q.refetch()} />}
    </section>
  );
}

// ── Hisob yo‘li (muhandis kalkulyatorda qaytara oladigan): har qadamda formula va sonlar ──
function Qadam({ q }: { q: Q }) {
  return (
    <li className="rounded border border-border px-2 py-1.5" data-testid={`raqam-qadam-${q.qadam}`}>
      <div className="font-medium">{q.qadam}. {q.nom}</div>
      {q.formula && <div className="text-[12.5px] text-text-dim break-words">{q.formula}</div>}
      {q.qadam === 1 && (
        <div className="text-[12.5px]">{t('Qatorlar: {n}', { n: q.qatorlar ?? 0 })} · {t('narxsiz: {n}', { n: q.narxsiz_qatorlar ?? 0 })} · {t('yig‘indi')}: <b>{pul(q.yigindi)}</b></div>
      )}
      {q.qadam === 2 && Array.isArray(q.kategoriyalar) && (
        <ul className="text-[12.5px]">{q.kategoriyalar.map((k: Q) => <li key={k.kod}>{k.nom}: <b>{pul(k.summa)}</b></li>)}</ul>
      )}
      {q.qadam === 3 && Array.isArray(q.bosqichlar) && (
        <ul className="flex flex-col gap-0.5 text-[12.5px]">{q.bosqichlar.map((b: Q) => (
          <li key={b.kod} className="break-words">{b.nom}{b.foiz != null ? ` (${b.foiz}%)` : ''}: <b>{pul(b.natija)}</b><div className="text-text-dim">{b.formula}</div></li>
        ))}</ul>
      )}
      {q.qadam === 4 && (
        <div className="text-[12.5px]">ИТОГО-4: {pul(q.kaskad_itogo4)} + {t('ustamasiz qismlar')}: {pul(q.ustamasiz_qismlar)} = <b>{pul(q.qo_lda_yigindi)}</b> · {t('tizim')}: {pul(q.paket_ustamali)}{' '}
          <span className={`fz-chip ${q.mos ? '' : 'fz-chip--warn'}`}>{q.mos ? t('mos') : t('farq')}</span>
          {q.izoh && <div className="text-text-dim">{q.izoh}</div>}</div>
      )}
      {q.qadam === 5 && (
        <div className="text-[12.5px]">{t('Ustamali')}: {pul(q.ustamali)} · QQS: {pul(q.qqs)} · {t('QQS bilan')}: <b>{pul(q.qqs_bilan)}</b></div>
      )}
      {q.izoh && q.qadam === 1 && <div className="text-[12.5px] text-text-dim">{q.izoh}</div>}
    </li>
  );
}

export function RaqamHisobKorinish({ h }: { h: RaqamHisob }) {
  return (
    <div className="flex flex-col gap-1" data-testid="raqam-hisob">
      {h.eslatma && <p className="text-[12.5px] text-text-dim">{h.eslatma}</p>}
      <ol className="flex flex-col gap-1">{h.qadamlar.map((q) => <Qadam key={q.qadam} q={q} />)}</ol>
      <div className="text-[12.5px]">{t('Qog‘ozdagi jami')}: {t('ustamasiz')} {pul(h.qogoz?.ustamasiz)} · {t('ustamali')} {pul(h.qogoz?.ustamali)} · {t('QQS bilan')} {pul(h.qogoz?.qqs_bilan)}</div>
    </div>
  );
}

/** Aktdagi kichik qator. Obyekt natijasi allaqachon keshda bo‘lsa — qo‘shimcha so‘rov yo‘q. */
export function RaqamAktQatori({ kompaniyaId, obyektId, aktId }: { kompaniyaId: number | null | undefined; obyektId: number | null | undefined; aktId: number }) {
  const q = useRaqamNazorat(kompaniyaId, obyektId);
  const [ochiq, setOchiq] = useState(false);
  const hisob = useRaqamHisob(kompaniyaId, aktId, ochiq);
  const akt = q.data?.obyektlar.find((o) => o.obyekt_id === obyektId)?.natija?.aktlar.find((a) => a.akt_id === aktId);
  const h = aktQogozHolati(akt);
  if (!h) return null;
  return (
    <span className="inline-flex flex-col gap-1" data-testid="raqam-akt-qator">
      <button type="button" aria-expanded={ochiq} onClick={() => setOchiq((o) => !o)}
        className={`fz-chip ${h.tur === 'mos' ? '' : 'fz-chip--warn'}`} title={t('Hisob yo‘lini ochish')} data-holat={h.tur}>
        {aktQogozMatni(h)}
      </button>
      {ochiq && (
        <span className="block max-w-[640px] rounded border border-border bg-surface p-2" role="region" aria-label={t('Hisob yo‘li')}>
          {hisob.isLoading && <span className="text-xs text-text-dim">{t('Hisob yo‘li yuklanmoqda…')}</span>}
          {hisob.isError && <span role="alert" className="text-xs">{t('Hisob yo‘lini yuklab bo‘lmadi.')}</span>}
          {hisob.data && <RaqamHisobKorinish h={hisob.data} />}
        </span>
      )}
    </span>
  );
}
