/** Ishlar ro‘yxatining bitta qatori: hujjatda nima yozilgan → tizim taklif qilgan norma → hajm → holat. */
import { memo, useEffect, useRef, useState } from 'react';
import { t } from '../../i18n/til';
import type { AiIsh, AiKatalog } from '../../lib/smeta-ai/worker';
import type { IncludedWorkReview } from '../../lib/smeta-ai/included-work';
import { BIRLIKLAR, type Birlik, type TanlovNomzodi } from '../../lib/smeta-ai/protokol';
import { hajmSavolMatni, ichidaSavoli, normaSavoli } from '../../lib/smeta-royxat/moslash';
import { aslMatni } from '../../lib/smeta-royxat/savollar';
import type { RoyxatOgohi, RoyxatQatori } from '../../lib/smeta-royxat/turlar';
import { KatalogQidiruv } from './KatalogQidiruv';
import { HOLAT_NOMI, manbaMatni, type KorinishHolati, type NusxaJoyi } from './IshlarRoyxatiHolat';

export type QatorAmallari = {
  norma(id: string, workId: string | null): void;
  qolda(id: string, n: TanlovNomzodi): void;
  hajm(id: string, ifoda: string): void;
  birlik(id: string, birlik: Birlik): void;
  tasdiqla(id: string): void;
  /** Hajm hujjat bilan solishtirildi; norma savoli o‘zicha qoladi. */ hajmTogri(id: string): void;
  alohida(id: string): void;
  takrorRuxsat(id: string): void;
  chiqar(id: string, chiqarilgan: boolean): void;
};

const HOLAT_RANGI: Record<KorinishHolati, string> = { TAYYOR: 'fz-stamp--ok', TASDIQ: 'fz-stamp--warn', NORMA_YOQ: 'fz-stamp--danger', HAJM_YOQ: 'fz-stamp--warn', CHIQARILGAN: 'fz-stamp--draft' };
const OGOH_MATNI: Record<RoyxatOgohi, () => string> = {
  KOPAYTMA: () => t('Sarlavha yoki izohda hajm masshtabi noaniq, tekshiring'),
  ICHIDA: () => t('Jami va qismi alohida yozilgan'),
  HAJM_YOQ: () => t('Hujjatda miqdor yozilmagan'),
  HAJM_NOANIQ: () => t('Miqdor noaniq yozilgan, hujjat bilan solishtiring'),
  BIRLIK_YOQ: () => t('Hujjatda birlik yozilmagan'),
  BIRLIK_NOMALUM: () => t('Birlik tanilmadi, o‘zingiz tanlang'),
  NOM_QISQA: () => t('Ish nomi juda qisqa'),
  KOP_QATORLI: () => t('Nom bir necha satrdan yig‘ilgan'),
};
const vergul = (s: string) => s.replaceAll('.', ',');

const taxminMatni = (i: AiIsh) => [i.taxmin, i.tanlangan?.taxmin && !i.tanlangan.qolda ? i.tanlangan.sabab : null].filter(Boolean).join(' · ');
const alohidaIsh = (i: AiIsh) => /(?:armatur|арматур|qolip|opalub|опалуб)/i.test(`${i.tavsif} ${i.tanlangan?.nom ?? ''}`);

export const IshlarRoyxatiQator = memo(function IshlarRoyxatiQator({ q, holat, takror, nusxa, sabab, katalog, amallar, qulf }: {
  q: RoyxatQatori; holat: KorinishHolati; takror?: IncludedWorkReview; nusxa?: NusxaJoyi; sabab?: string; katalog: AiKatalog; amallar: QatorAmallari;
  /** Qo‘shilayotgan yoki qayta moslanayotgan qator o‘zgartirilmaydi: tuzatish jim yo‘qolmasin. */ qulf?: boolean;
}) {
  const { ish, niyat } = q, id = ish.id, tanlangan = niyat.tanlangan;
  const [matn, setMatn] = useState(niyat.hajmIfoda ?? '');
  const kirish = useRef<HTMLInputElement>(null);
  // Yozayotganda matnga tegilmaydi; boshqa sabab bilan o‘zgarsa (birlik almashdi) — yangilanadi.
  useEffect(() => { if (document.activeElement !== kirish.current) setMatn(niyat.hajmIfoda ?? ''); }, [niyat.hajmIfoda]);
  const uchta = niyat.nomzodlar.slice(0, 3);
  const nomzodlar = tanlangan && !uchta.some(n => n.id === tanlangan.workId)
    ? [...uchta, niyat.nomzodlar.find(n => n.id === tanlangan.workId) ?? { id: tanlangan.workId, kod: tanlangan.kod, nom: tanlangan.nom, birlik: tanlangan.birlik }] : uchta;
  const hajmSavoli = hajmSavolMatni(q);
  const taxmin = taxminMatni(niyat) || q.qoshimchalar.map(taxminMatni).filter(Boolean).join(' · ');
  return <li className="studio-royxat__qator" data-holat={holat}><fieldset className="studio-royxat__qulf" disabled={qulf}>
    <input type="checkbox" className="studio-royxat__belgi" checked={!q.chiqarilgan} aria-label={t('Smetaga olinadi: {i}', { i: ish.nom })} onChange={e => amallar.chiqar(id, !e.target.checked)}/>
    <div className="studio-royxat__hujjat">
      <strong>{ish.raqam ? `${ish.raqam}. ` : ''}{ish.nom}</strong>
      <small>{manbaMatni(ish.manba)}{ish.asl || ish.hajm != null || ish.birlik ? <> · {t('hujjatda')}: <q>{aslMatni(q) || '—'}</q></> : null}{ish.kod ? ` · ${ish.kod}` : ''}</small>
      {(ish.hajmIzohlari?.length || ish.izoh) && <small>{[...new Set([ish.izoh, ...(ish.hajmIzohlari ?? [])])].filter(Boolean).join(' · ')}</small>}
      {ish.ogoh.map(o => <small key={o} className="studio-royxat__ogoh">{OGOH_MATNI[o]()}</small>)}
    </div>
    <div className="studio-royxat__norma">
      <select aria-label={t('Normativ ish: {i}', { i: ish.nom })} value={tanlangan?.workId ?? ''} onChange={e => amallar.norma(id, e.target.value || null)}>
        <option value="">{nomzodlar.length ? t('— tanlang ({n} nomzod) —', { n: nomzodlar.length }) : t('— katalogda topilmadi —')}</option>
        {nomzodlar.map(n => <option key={n.id} value={n.id}>{n.ishonch != null ? `${Math.round(n.ishonch * 100)}% · ` : ''}{n.kod} · {n.nom}{n.birlik ? ` (${n.birlik})` : ''}</option>)}
      </select>
      {tanlangan && <p>{tanlangan.kod} · {tanlangan.nom}{tanlangan.birlik ? ` (${tanlangan.birlik})` : ''}</p>}
      {tanlangan?.sabab && !taxmin && <small>{t(tanlangan.sabab)}</small>}
      <KatalogQidiruv katalog={katalog} onPick={n => amallar.qolda(id, n)}/>
      {q.qoshimchalar.length > 0 && <ul className="studio-royxat__qoshimcha" aria-label={t('Qalinlik qo‘shimchalari')}>
        {q.qoshimchalar.map(x => <li key={x.id}>
          <span>{x.minus ? '−' : '+'} {x.tanlangan ? `${x.tanlangan.kod} · ${x.tanlangan.nom}` : x.tavsif}</span>
          {x.koeffitsientlar?.map(k => <small key={k.nom}><b>× {vergul(k.qiymat)}</b> {k.asos}</small>)}
          {x.hajmIzoh && <small>{x.hajmIzoh}</small>}
        </li>)}
      </ul>}
    </div>
    <div className="studio-royxat__hajm">
      <label>{t('Hajm formulasi')}
        <input ref={kirish} inputMode="text" aria-label={t('Hajm: {i}', { i: ish.nom })} aria-invalid={!!niyat.hajmXato} value={matn} placeholder="12*0,6*0,1"
          onChange={e => { setMatn(e.target.value); amallar.hajm(id, e.target.value); }}/></label>
      <label>{t('Birlik')}
        <select aria-label={t('Birlik: {i}', { i: ish.nom })} value={q.birlikNomalum ? '' : niyat.birlik} aria-invalid={!!q.birlikNomalum} onChange={e => { if (e.target.value) amallar.birlik(id, e.target.value as Birlik); }}>
          {q.birlikNomalum && <option value="">{t('— birlikni tanlang —')}</option>}
          {BIRLIKLAR.map(b => <option key={b} value={b}>{b}</option>)}
        </select></label>
      <span className="studio-royxat__natija">{q.birlikNomalum ? t('avval birlikni tanlang') : niyat.hajm ? `= ${vergul(niyat.hajm.qiymat)} ${niyat.birlik}` : niyat.hajmXato ? t('formula noto‘g‘ri') : t('hajm kerak')}</span>
    </div>
    <div className="studio-royxat__holat">
      <span className={`fz-stamp ${HOLAT_RANGI[holat]}`}>{HOLAT_NOMI[holat]()}</span>
      {sabab && <small className="studio-royxat__ogoh">{t(sabab)}</small>}
    </div>
    {!q.chiqarilgan && takror && <div className="studio-royxat__savol">
      <p>{t('Bu ish «{k}» normasining tarkibida ham bor: ikki marta hisoblanmasin. Ortiqcha qatorni belgidan chiqaring yoki alohida ish ekanini tasdiqlang.', { k: takror.code })}{' '}
        <a href={`${takror.url}#page=${takror.page}`} target="_blank" rel="noreferrer">{takror.document} · {takror.page}</a></p>
      {alohidaIsh(niyat) && <button type="button" className="fz-btn fz-btn--sm" onClick={() => amallar.alohida(id)}>{t('Alohida ish, qo‘shilsin')}</button>}
    </div>}
    {!q.chiqarilgan && nusxa && <div className="studio-royxat__savol">
      <p>{nusxa === 'SMETA' ? t('Smetada shu norma aynan shu hajm bilan bor: ro‘yxat ikkinchi marta qo‘shilmayaptimi?') : t('Ro‘yxatning shu bo‘limida xuddi shunday qator yuqorida ham bor.')} {t('Ortiqcha bo‘lsa, belgidan chiqaring.')}</p>
      <button type="button" className="fz-btn fz-btn--sm" aria-label={t('Yana qo‘shilsin: {i}', { i: ish.nom })} onClick={() => amallar.takrorRuxsat(id)}>{t('Yana qo‘shilsin')}</button>
    </div>}
    {!q.chiqarilgan && !q.birlikNomalum && hajmSavoli && <div className="studio-royxat__savol">
      <p><b>{t('Hajm to‘g‘ri o‘qilganmi?')}</b> {hajmSavoli}. <q>{aslMatni(q)}</q> → <b>{niyat.hajm ? `${vergul(niyat.hajm.qiymat)} ${niyat.birlik}` : '—'}</b></p>
      {niyat.hajm && <button type="button" className="fz-btn fz-btn--sm" aria-label={t('Hajm to‘g‘ri: {i}', { i: ish.nom })} onClick={() => amallar.hajmTogri(id)}>{t('Hajm to‘g‘ri')}</button>}
    </div>}
    {!q.chiqarilgan && ichidaSavoli(q) && <p className="studio-royxat__savol">{t('Jami va qismlari yoki takror: qaysi biri olinishini yuqoridagi savolda belgilang.')}</p>}
    {!q.chiqarilgan && normaSavoli(q) && <div className="studio-royxat__savol">
      <p><b>{t('Norma to‘g‘rimi?')}</b> {taxmin || t('Normani hujjat bilan solishtiring.')}</p>
      <button type="button" className="fz-btn fz-btn--sm" aria-label={t('Ha, to‘g‘ri: {i}', { i: ish.nom })} onClick={() => amallar.tasdiqla(id)}>{t('Ha, to‘g‘ri')}</button>
    </div>}
  </fieldset></li>;
});
