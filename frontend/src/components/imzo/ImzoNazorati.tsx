/**
 * ImzoNazorati - rahbar uchun: 1) imzosiz turgan hujjatlar (kimda, necha kun), 2) qo'lda yurgan eskirgan/o'zgargan/bekor nusxalar,
 * 3) ilgari chop etilgan, holati noma'lum QR lar uchun qayta chiqarish rejasi (faqat ko'rish). Hukm va huquq - serverda; summa yo'q.
 */
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useInfiniteQuery } from '@tanstack/react-query';
import { ArrowRight, Search } from 'lucide-react';
import { t } from '../../i18n/til';
import { xatoMatni } from '../../api/t2-imzo';
import { nazoratOl, qaytaRejaOl, type Kutayotgan, type KutTuri, type Reja } from '../../api/t2-imzo-nazorat';
import type { Rang } from '../../lib/imzo/qr-holat';
import { Karta, Nota, Skelet, XatoQayta } from '../akkaunt/AkkauntUi';

/** Tab kimga ko'rinadi (haqiqiy tekshiruv - SQL `t2_imzo_nazorat_v1`). */
export const NAZORAT_ROLLARI: ReadonlySet<string> = new Set(['superadmin', 'admin', 'boss', 'rahbar', 'director']);
const RANG: Readonly<Record<Rang, string>> = { yashil: 'var(--ok, #1a7f37)', sariq: 'var(--warn, #9a6700)', qizil: 'var(--danger, #cf222e)', kulrang: 'var(--text-dim, #656d76)' };
const TUR: Readonly<Record<KutTuri, string>> = { zanjir: 'Tasdiqlash yo‘li', taqdim: 'Taqdim qilingan', f2: 'Forma-2 tasdig‘i', spisaniya: 'Spisaniya akti', shartnoma: 'Shartnoma imzosi' };
const ROL: Readonly<Record<string, string>> = { boss: 'Rahbar', rahbar: 'Rahbar', director: 'Rahbar', admin: 'Administrator', pto: 'PTO', bugalter: 'Buxgalter', buyurtmachi: 'Buyurtmachi', texnadzor: 'Texnik nazorat', inspektor: 'Texnik nazorat', mjsh: 'Moddiy javobgar shaxs', prorab: 'Prorab', qaror: 'Qaror kutilmoqda', imzo: 'Imzo kutilmoqda' };
const REJA: Readonly<Record<Reja, string>> = { aniq: 'Hujjati topildi', tanlash: 'Bir nechta mos hujjat bor — qo‘lda tanlanadi', topilmadi: 'Mos hujjat topilmadi' };
const yol = (q: Kutayotgan) => ({ zanjir: '/admin/hujjat-aylanish?zanjir=' + q.id, taqdim: '/admin/taqdimlar?id=' + q.id, f2: '/admin/f2-tarix', spisaniya: '/admin/m29', shartnoma: '/admin/shartnoma-liniya' }[q.tur]);
const kun = (s: string | null) => (s ? s.slice(0, 10).split('-').reverse().join('.') : null);
const oy = (s: string) => `${s.slice(5, 7)}.${s.slice(0, 4)}`;
const kimda = (q: Kutayotgan) => (q.ozimiz ? q.kim ?? t(ROL[q.rol] ?? q.rol) : q.kompaniya ?? t('Ikkinchi tomon'));
const yoshRangi = (k: number | null) => (k == null ? RANG.kulrang : k >= 14 ? RANG.qizil : k >= 5 ? RANG.sariq : RANG.kulrang);
const ESKI_SERVER = 'Bu bo‘lim serverda hali yoqilmagan: baza yangilanishi kutilmoqda.';
const nazoratXatosi = (code: string) => t(code === 'SERVER_YANGILANMAGAN' ? ESKI_SERVER : code === 'RUXSAT_YOQ' ? 'Imzo nazorati faqat shu kompaniya rahbariga ochiq.' : xatoMatni(code));

/** Kimda nechta hujjat turibdi: eng ko'pi birinchi, 8 tagacha. */
function odamSanogi(qatorlar: Kutayotgan[]): [string, number][] {
  const soni: Record<string, number> = {};
  for (const q of qatorlar) soni[kimda(q)] = (soni[kimda(q)] ?? 0) + 1;
  return Object.entries(soni).sort((a, b) => b[1] - a[1]).slice(0, 8);
}

function Turganlar({ qatorlar, jami }: { qatorlar: Kutayotgan[]; jami: number }) {
  const [tanlangan, setTanlangan] = useState<string | null>(null);
  const odamlar = useMemo(() => odamSanogi(qatorlar), [qatorlar]);
  if (!qatorlar.length) return <p className="m-0 text-[13px] text-text-dim">{t('Imzosiz turgan hujjat yo‘q.')}</p>;
  const korinadi = qatorlar.filter((q) => !tanlangan || kimda(q) === tanlangan);
  return (
    <>
      {odamlar.length > 1 && (
        <div className="flex flex-wrap gap-1" role="group" aria-label={t('Kimda turibdi')}>
          {odamlar.map(([nom, soni]) => <button key={nom} type="button" aria-pressed={tanlangan === nom} className={tanlangan === nom ? 'fz-btn fz-btn--primary' : 'fz-btn'} onClick={() => setTanlangan((x) => (x === nom ? null : nom))}><span className="break-words whitespace-normal text-left">{nom}</span> <b>{soni}</b></button>)}
        </div>
      )}
      <ul className="m-0 p-0 list-none flex flex-col gap-2" data-testid="imzo-turganlar">
        {korinadi.map((q) => (
          <li key={q.tur + q.id} className="rounded-md border border-[var(--border)] p-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <b className="text-[13px] break-words">{q.nom}</b>
              <div className="text-[12px] text-text-dim">{t(TUR[q.tur])} · {t(ROL[q.rol] ?? q.rol)}</div>
              <div className="text-[13px]">{t('Kimda')}: {kimda(q)}{q.muddat ? ` · ${t('muddat')} ${kun(q.muddat)}` : ''}</div>
            </div>
            <div className="flex items-center justify-between gap-3 shrink-0">
              <b className="text-[13px]" style={{ color: yoshRangi(q.kun) }}>{q.kun == null ? '—' : q.kun === 0 ? t('bugun') : t('{n} kundan beri', { n: q.kun })}</b>
              <Link to={yol(q)} className="fz-btn justify-center min-h-[44px]">{t('Ochish')} <ArrowRight size={14} aria-hidden="true" /></Link>
            </div>
          </li>
        ))}
      </ul>
      {jami > qatorlar.length && <p className="m-0 text-[12px] text-text-dim">{t('Eng eski {n} tasi ko‘rsatildi, jami {j}.', { n: qatorlar.length, j: jami })}</p>}
    </>
  );
}

function QaytaReja({ kompaniyaId }: { kompaniyaId: number }) {
  const [ochiq, setOchiq] = useState(false);
  const q = useInfiniteQuery({ queryKey: ['imzo-qayta-reja', kompaniyaId], enabled: ochiq, retry: false,
    queryFn: async ({ pageParam }) => { const r = await qaytaRejaOl(kompaniyaId, pageParam); if (!r.ok) throw new Error(r.code); return r; },
    initialPageParam: null as number | null, getNextPageParam: (x) => x.keyingi ?? undefined });
  const qatorlar = q.data?.pages.flatMap((x) => x.qatorlar) ?? []; const turlar = q.data?.pages[0]?.turlar ?? [];
  return (
    <Karta sarlavha={t('Ilgari chop etilgan QR lar')} tavsif={t('Bu qog‘ozlar skaner qilinganda «hozirgi holati noma’lum» chiqadi. Hujjat tizimdan qayta chiqarilsa, holati kuzatiladi.')}>
      {!ochiq && <button type="button" className="fz-btn self-start min-h-[44px]" onClick={() => setOchiq(true)}><Search size={14} aria-hidden="true" /> {t('Qaysilari ekanini ko‘rish')}</button>}
      {ochiq && q.isLoading && <Skelet qatorlar={3} />}
      {ochiq && q.isError && <Nota tur="warn">{nazoratXatosi((q.error as Error).message)}</Nota>}
      {q.data && (
        <div className="flex flex-col gap-3" data-testid="qayta-reja">
          {turlar.length > 0 ? <p className="m-0 text-[13px]">{turlar.map((x) => `${t(x.turi)}: ${x.soni}`).join(' · ')}</p> : <p className="m-0 text-[13px] text-text-dim">{t('Holati noma’lum QR yo‘q.')}</p>}
          <ul className="m-0 p-0 list-none flex flex-col gap-2">
            {qatorlar.map((x) => (
              <li key={x.token} className="rounded-md border border-[var(--border)] px-3 py-2 text-[13px]">
                <Link to={'/t/' + x.token} className="break-words">{x.nom ?? t(x.turi)}</Link>
                <div className="text-[12px] text-text-dim">{t(x.turi)}{x.chiqarilgan ? ` · ${kun(x.chiqarilgan)}` : ''} · {t(REJA[x.reja])}</div>
              </li>
            ))}
          </ul>
          {q.hasNextPage && <button type="button" className="fz-btn self-start" disabled={q.isFetchingNextPage} onClick={() => void q.fetchNextPage()}>{t('Yana ko‘rsatish')}</button>}
          {turlar.length > 0 && (
            <>
              <button type="button" className="fz-btn fz-btn--primary self-start min-h-[44px]" disabled aria-describedby="qayta-sabab">{t('Hammasini qayta chiqarish')}</button>
              <p id="qayta-sabab" className="m-0 text-[12px] text-text-dim">{t('Hozircha faqat ro‘yxat: qayta chiqarish hali yoqilmagan. Bittasini hozir ham o‘z sahifasidan yangidan yuklab, chop etish mumkin.')}</p>
            </>
          )}
        </div>
      )}
    </Karta>
  );
}

/** Bitta kesh: «Imzo nazorati» sahifasi va rahbar panelidagi qator bir xil so'rovni bo'lishadi. */
function useNazorat(kompaniyaId: number, enabled = true) {
  return useInfiniteQuery({ queryKey: ['imzo-nazorat', kompaniyaId], retry: false, staleTime: 60_000, enabled,
    queryFn: async ({ pageParam }) => { const r = await nazoratOl(kompaniyaId, pageParam); if (!r.ok) throw new Error(r.code); return r; },
    initialPageParam: null as number | null, getNextPageParam: (x) => x.keyingi ?? undefined });
}

/** Rahbar paneli uchun bir qator. Javob kelmasa yoki huquq bo'lmasa hech narsa ko'rsatilmaydi (nol deb emas). */
export function ImzoXulosaQatori({ kompaniyaId, rol }: { kompaniyaId: number; rol: string }) {
  const q = useNazorat(kompaniyaId, NAZORAT_ROLLARI.has(rol));
  if (!NAZORAT_ROLLARI.has(rol) || !q.data) return null;
  const nusxalar = q.data.pages.flatMap((x) => x.nusxalar);
  const tekshirildi = q.data.pages.reduce((s, x) => s + x.tekshirildi, 0);
  return (
    <Link to="/admin/imzo?bolim=nazorat" data-testid="imzo-xulosa" className="flex flex-wrap items-center gap-x-4 gap-y-1 min-h-[44px] rounded-md border border-[var(--border)] px-3 py-2 text-[13px] text-text">
      <b>{t('Imzo nazorati')}</b>
      <span>{t('Imzo kutmoqda: {n}', { n: q.data.pages[0].jami })}</span>
      <span>{t('Chiqarilgach o‘zgartirilgan: {n}', { n: nusxalar.filter((x) => x.xulosa === 'ozgargan' || x.xulosa === 'yangi_tahrir').length })}</span>
      <span>{t('Qo‘lda bekor qilingan nusxa: {n}', { n: nusxalar.filter((x) => x.xulosa === 'bekor').length })}</span>
      {q.data.pages.at(-1)?.keyingi != null && <span className="text-text-dim">{t('(oxirgi {n} nusxa bo‘yicha)', { n: tekshirildi })}</span>}
      <ArrowRight size={14} aria-hidden="true" />
    </Link>
  );
}

export function ImzoNazorati({ kompaniyaId }: { kompaniyaId: number }) {
  const q = useNazorat(kompaniyaId);
  if (q.isLoading) return <Skelet qatorlar={5} />;
  if (!q.data) {
    const code = (q.error as Error | null)?.message ?? 'SERVER_XATO';
    return code === 'SERVER_YANGILANMAGAN' || code === 'RUXSAT_YOQ' ? <Nota tur="info">{nazoratXatosi(code)}</Nota> : <XatoQayta matn={nazoratXatosi(code)} onQayta={() => void q.refetch()} />;
  }
  const bosh = q.data.pages[0]; const nusxalar = q.data.pages.flatMap((x) => x.nusxalar); const tekshirildi = q.data.pages.reduce((s, x) => s + x.tekshirildi, 0);
  return (
    <div className="flex flex-col gap-3">
      <Karta sarlavha={t('Imzosiz turgan hujjatlar')} tavsif={t('Eng ko‘p kutgani birinchi. Kimda turgani va necha kundan beri kutayotgani ko‘rinadi.')}><Turganlar qatorlar={bosh.kutmoqda ?? []} jami={bosh.jami} /></Karta>
      <Karta sarlavha={t('Qo‘ldagi eskirgan nusxalar')} tavsif={t('Chiqarilgandan keyin o‘zgartirilgan, almashtirilgan yoki bekor qilingan hujjatlar: qo‘ldagi qog‘oz endi yaroqsiz.')}>
        {!nusxalar.length && <p className="m-0 text-[13px] text-text-dim">{tekshirildi ? t('Tekshirilgan nusxalar orasida eskirgani yo‘q.') : t('Kuzatiladigan QR li hujjat hali chiqarilmagan.')}</p>}
        <ul className="m-0 p-0 list-none flex flex-col gap-2" data-testid="imzo-nusxalar">
          {nusxalar.map((x) => (
            <li key={x.token} className="rounded-md border border-[var(--border)] p-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between" style={{ borderLeft: `4px solid ${RANG[x.rang]}` }}>
              <div className="min-w-0">
                <b className="text-[13px] break-words">{t(x.turi)}{x.raqam ? ` № ${x.raqam}` : ''}{x.davr ? ` · ${oy(x.davr)}` : ''}</b>
                <div className="text-[13px]" style={{ color: RANG[x.rang] }}>{t(x.sarlavha)}</div>
                <div className="text-[12px] text-text-dim">{x.ozgargan.length ? `${t('Nima o‘zgargan')}: ${x.ozgargan.map((k) => t(k)).join(', ')} · ` : ''}{t('Qachon chiqarilgan')}: {kun(x.chiqarilgan) ?? '—'}{x.kim ? ` · ${x.kim}` : ''}</div>
              </div>
              <Link to={'/t/' + x.token} className="fz-btn shrink-0 justify-center min-h-[44px]">{t('Ochish')} <ArrowRight size={14} aria-hidden="true" /></Link>
            </li>
          ))}
        </ul>
        {tekshirildi > 0 && <p className="m-0 text-[12px] text-text-dim">{t('Oxirgi {n} ta nusxa tekshirildi. M-29 va nakopitelniy bu ro‘yxatga kirmaydi: ular QR skanerlanganda tekshiriladi.', { n: tekshirildi })}</p>}
        {q.isFetchNextPageError && <Nota tur="danger">{nazoratXatosi((q.error as Error).message)}</Nota>}
        {q.hasNextPage && <button type="button" className="fz-btn self-start min-h-[44px]" disabled={q.isFetchingNextPage} onClick={() => void q.fetchNextPage()}>{q.isFetchingNextPage ? t('Tekshirilmoqda…') : t('Eskiroq nusxalarni tekshirish')}</button>}
      </Karta>
      <QaytaReja kompaniyaId={kompaniyaId} />
    </div>
  );
}
