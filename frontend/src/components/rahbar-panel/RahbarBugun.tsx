/**
 * Rahbarning birinchi ekrani: 4 raqam (pul · menga qarz · men qarzman · shu oy natijasi), har biri «qanday hisoblangan» va hujjatigacha,
 * bitta xulosa jumlasi, «Bugun qaror kerak» va «Tizim topdi». Qarz — faqat lib/raqam-manba tanlovchisidan.
 */
import { useMemo, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { t } from '../../i18n/til';
import { Money } from '../../umumiy/ui/tizim';
import { havolaBandlari, nusxaBandi, useKontekstMenyu } from '../../umumiy/ui/KontekstMenyu';
import { TARIF, avansQismi, qarz, qarzQismi } from '../../lib/raqam-manba';
import { qarzTarkibi } from '../../lib/raqam-manba/qarz-tarkibi';
import { pulQoldigi } from '../../lib/raqam-manba/PulBugun';
import { takrorJuftlar } from '../../lib/buxgalteriya/tekshiruv';
import { ishHaqiQarzi, menQarzman, oxirgiOylar, pulTrendi, pulXulosasi, soliqQarzi, yetkazuvchiQarzi } from '../../lib/raqam-manba/tort-raqam';
import { yigindi2Qatiy } from '../../lib/hisob-yadro/yaxlit';
import type { RahbarPanel } from '../../api/t2-rahbar-panel';
import type { TopilmaKirish } from '../../lib/buxgalteriya/topilma';
import { oyFoydasi, useBuxManba, type BuxManba } from './useBuxManba';
import { TizimTopdi } from './TizimTopdi';

const BUX = '/admin/buxgalteriya?tab=';
type Qator = { nom: string; summa: number | null; yol: string };

function Chiziq({ q, nom }: { q: Array<number | null> | null; nom: string }) {
  const bor = (q ?? []).filter((v): v is number => v != null);
  if (!q || bor.length < 2 || bor.every((v) => v === 0)) return <span className="h-[34px] text-[11px] text-text-mute">{t('Trend uchun yozuv yetarli emas')}</span>;
  const max = Math.max(...bor, 0), min = Math.min(...bor, 0), w = 120, h = 22, qadam = w / (q.length - 1);
  const nuqta = bor.map((v, i) => `${(i * qadam).toFixed(1)},${(h - ((v - min) / (max - min || 1)) * h).toFixed(1)}`).join(' ');
  return (
    <span className="flex h-[34px] flex-col gap-0.5 text-accent">
      <svg width={w} height={h} viewBox={`-1 -1 ${w + 2} ${h + 2}`} role="img" aria-label={nom}><polyline points={nuqta} fill="none" stroke="currentColor" strokeWidth="1.8" /></svg>
      <span className="text-[10px] text-text-mute">{nom}</span>
    </span>
  );
}

function Raqam({ id, nom, qiymat, sabab, trend, trendNom, tarif, qatorlar, yol, izoh, jami }: {
  id: string; nom: string; qiymat: number | null | undefined; sabab: string | null;
  /** Faqat sarlavhadagi qiymatning o'z tarixi beriladi; boshqa ko'rsatkichni «trend» qilib chizish taqiq. */
  trend?: Array<number | null> | null; trendNom?: string;
  tarif: string; qatorlar: Qator[]; yol: string; izoh?: ReactNode;
  /** Qatorlar yig'indisi (ishorali) — berilsa ro'yxat ostida ko'rsatiladi. */
  jami?: number | null;
}) {
  const [ochiq, setOchiq] = useState(false);
  const { bog, menyu } = useKontekstMenyu();
  const otish = useNavigate();
  const yuklanmoqda = qiymat === undefined;
  return (
    <div className="fz-card flex min-w-0 cursor-pointer flex-col gap-1 p-4" data-testid={`raqam-${id}`}
      onClick={(e) => {
        /* Kartaning o'zi bosilsa — hujjatlariga. Ichidagi havola/tugma va menyu (portal) o'z ishini qiladi; matn belgilanayotgan bo'lsa o'tilmaydi. */
        const el = e.target as Element;
        if (e.currentTarget.contains(el) && !el.closest('a,button,[role="menu"]') && !window.getSelection()?.toString()) void otish(yol);
      }}
      {...bog(() => [
        { nom: t('Hujjatlarini ochish'), bos: () => void otish(yol) },
        { nom: t('Qanday hisoblangan'), bos: () => setOchiq(true) },
        ...havolaBandlari(yol),
        ...(qiymat == null ? [] : [nusxaBandi(t('Sonni nusxalash'), String(qiymat))]),
      ], { nom })}>
      <p className="m-0 text-[12.5px] text-text-mute">{nom}</p>
      <p className="m-0 break-words text-[22px] font-bold leading-tight tabular-nums">{yuklanmoqda ? <span aria-busy="true" className="text-text-mute">…</span> : <Money value={qiymat} />}</p>
      {!yuklanmoqda && sabab && <p className="m-0 text-[11.5px] text-warn">{sabab}</p>}
      {izoh}
      {trend !== undefined && <Chiziq q={trend} nom={trendNom ?? ''} />}
      <button type="button" className="mt-auto self-start text-[11.5px] text-text-mute underline decoration-dotted underline-offset-2" aria-expanded={ochiq} onClick={() => setOchiq((v) => !v)}>{t('qanday hisoblangan')}</button>
      {ochiq && (
        <div className="text-[12px]" data-testid={`tafsil-${id}`}>
          <p className="m-0 text-text-dim">{tarif}</p>
          <ul className="m-0 max-h-48 list-none overflow-auto p-0">
            {qatorlar.map((q) => (
              <li key={`${q.nom}|${q.yol}`}><Link className="flex justify-between gap-2 py-1 hover:underline" to={q.yol}><span className="min-w-0 break-words">{q.nom}</span><span className="shrink-0 tabular-nums"><Money value={q.summa} /></span></Link></li>
            ))}
          </ul>
          {jami != null && <p className="m-0 flex justify-between gap-2 border-t border-border py-1 font-semibold" data-testid={`jami-${id}`}><span>{jami < 0 ? t('Jami: yopilmagan avans') : t('Jami')}</span><span className="tabular-nums"><Money value={jami} /></span></p>}
          <Link className="text-accent underline" to={yol}>{t('Hujjatlarga o‘tish →')}</Link>
        </div>
      )}
      {menyu}
    </div>
  );
}

function menga(p: RahbarPanel | null | undefined) {
  if (p === undefined) return undefined;
  if (!p) return { qiymat: null, sabab: t('Rahbar paneli manbasini o‘qib bo‘lmadi.'), avans: null as number | null, asos: null, jami: null as number | null, qatorlar: [] as Qator[] };
  const q = qarz(p);
  return {
    qiymat: qarzQismi(q.qiymat), asos: q.asos, avans: q.qiymat != null && q.qiymat < 0 ? avansQismi(q.qiymat) : null,
    sabab: q.qiymat == null ? t('F-2 yoki to‘lov summasi noma’lum.') : null,
    jami: q.qiymat,
    qatorlar: qarzTarkibi(p).map((r): Qator => ({ nom: r.nom, summa: r.summa, yol: '/admin/shartnoma-liniya' })),
  };
}

function Qarorlar({ p }: { p: RahbarPanel | null | undefined }) {
  if (p === undefined) return null;
  const x = p?.tasdiq_kutmoqda ?? [];
  const guruh = [
    { kalit: 'f2', nom: t('F-2 tasdiqlash'), yol: '/admin/f2-tarix', q: x.filter((r) => r.tur === 'f2') },
    { kalit: 'zayavka', nom: t('Zayavka (xarid) tasdiqlash'), yol: '/admin/zayavka', q: x.filter((r) => r.tur !== 'f2') },
  ].filter((g) => g.q.length > 0);
  return (
    <section className="fz-card" aria-label={t('Bugun qaror kerak')} data-testid="bugun-qaror">
      <div className="fz-card__head"><h2 className="fz-card__title">{t('Bugun qaror kerak')}</h2></div>
      {!p ? <p className="m-0 px-4 py-3 text-[13px] text-text-mute">{t('Navbatni o‘qib bo‘lmadi.')}</p>
        : guruh.length === 0 ? <p className="m-0 px-4 py-3 text-[13px] text-text-dim">{t('Imzo yoki tasdiq kutayotgan hujjat yo‘q.')}</p>
          : <ul className="m-0 list-none divide-y divide-border p-0">
            {guruh.map((g) => {
              const summa = yigindi2Qatiy(g.q.map((r) => r.summa));
              return (
                <li key={g.kalit}>
                  <Link to={g.kalit === 'f2' && g.q[0].obyekt_id ? `${g.yol}?obyekt=${g.q[0].obyekt_id}` : g.yol} className="flex min-h-[44px] flex-wrap items-center justify-between gap-2 px-4 py-2 text-[13px] hover:bg-surface-2">
                    <span><b>{g.q.length}</b> · {g.nom}</span>
                    <span className="flex items-center gap-3"><span className="tabular-nums">{summa == null ? '' : <Money value={summa} />}</span><span className="fz-btn fz-btn--sm">{t('Ochish')}</span></span>
                  </Link>
                  {g.kalit === 'f2' && (
                    <ul className="m-0 list-none p-0 pb-1">
                      {g.q.slice(0, 5).map((r) => (
                        <li key={r.id}>
                          <Link data-testid={`qaror-hujjat-${r.id}`} to={`${g.yol}?obyekt=${r.obyekt_id}&akt=${r.id}`} className="flex min-h-[40px] items-center justify-between gap-2 py-1 pl-7 pr-4 text-[12px] hover:bg-surface-2">
                            <span className="min-w-0 break-words">{r.nom}</span><span className="shrink-0 tabular-nums"><Money value={r.summa} /></span>
                          </Link>
                        </li>
                      ))}
                      {g.q.length > 5 && <li className="pl-7 text-[11.5px] text-text-mute">{t('yana {n} ta', { n: g.q.length - 5 })}</li>}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>}
    </section>
  );
}

export function TortRaqam({ d }: { d: BuxManba }) {
  const oylar = oxirgiOylar(d.bugun, 6);
  const osv = d.osv?.qatorlar;
  const pul = d.osv === undefined ? undefined : osv ? pulQoldigi(osv) : null;
  const m = menga(d.panel);
  /* Faqat pul hisoblariga tegishli takrorlar: kassa kartasining o'zida ogohlantiriladi. */
  const takror = d.jurnal ? takrorJuftlar(d.jurnal.qatorlar).filter(([a]) => /^5[012]/.test(a.dt) || /^5[012]/.test(a.kt)).length : 0;
  const yet = d.kontragent === undefined ? undefined : d.kontragent ? yetkazuvchiQarzi(d.kontragent.qatorlar) : null;
  const ish = d.osv === undefined ? undefined : osv ? ishHaqiQarzi(osv) : null;
  const soliq = d.osv === undefined ? undefined : soliqQarzi(osv ?? []);
  const qarzim = yet === undefined || ish === undefined ? undefined : menQarzman(yet?.jami ?? null, ish, soliq?.jami ?? null);
  const muddat = d.tolovMuddat;
  const hafta = muddat && muddat.muddatli_soni > 0 ? muddat.hafta_summa ?? 0 : null;
  const oy = d.pnl === undefined ? undefined : oyFoydasi(d.pnl);
  const xulosa = pulXulosasi(pul ?? null, qarzim ?? null);
  const yetishmaydi = [yet !== undefined && yet?.jami == null ? t('yetkazuvchi qarzi (6010 da yozuv yo‘q)') : null, ish !== undefined && ish == null ? t('ish haqi (6710 da yozuv yo‘q)') : null, soliq !== undefined && soliq.jami == null ? t('soliqlar (64xx, 65xx da yozuv yo‘q)') : null].filter(Boolean) as string[];
  const pnl = d.pnl && 'pnl' in d.pnl ? d.pnl.pnl : null;
  const eng = Math.max(pul ?? 0, m?.qiymat ?? 0, qarzim ?? 0, 1);
  const ustun = (nom: string, v: number | null | undefined, rang: string) => (
    <div className="flex items-center gap-2 text-[11.5px]">
      <span className="w-24 shrink-0 text-text-mute">{nom}</span>
      <span className="h-2.5 min-w-0 flex-1 overflow-hidden rounded bg-border/40">{v != null && v > 0 && <span className="block h-full" style={{ width: `${(v / eng) * 100}%`, background: rang }} />}</span>
    </div>
  );
  return (
    <section className="flex flex-col gap-3" aria-label={t('4 asosiy raqam')} data-testid="tort-raqam">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Raqam id="pul" nom={t('Bugun kassa va bankda')} qiymat={pul}
          sabab={pul == null ? (osv ? t('Kassa va bank bo‘yicha provodka kiritilmagan.') : t('Buxgalteriyani o‘qib bo‘lmadi yoki ruxsat yo‘q.')) : null}
          trend={pulTrendi(pul ?? null, d.jurnalTrend ?? null, oylar)} trendNom={t('oy oxiridagi qoldiq, 6 oy')} yol={`${BUX}kassa`}
          izoh={takror > 0 ? <Link className="text-[11.5px] text-warn underline" to={`${BUX}tekshiruv`} data-testid="pul-takror">{t('Diqqat: takrorga o‘xshash {n} juft yozuv bor — qoldiq ortiqcha bo‘lishi mumkin.', { n: takror })}</Link> : null}
          tarif={t('Buxgalteriya kassa va bank hisoblari (50xx, 51xx, 52xx) bugungi qoldig‘i.')}
          qatorlar={(osv ?? []).filter((q) => /^5[012]/.test(q.kod)).map((q) => ({ nom: `${q.kod} · ${q.nom_uz ?? ''}`, summa: q.yopilish, yol: `${BUX}kartochka&hisob=${q.kod}` }))} />
        <Raqam id="menga" nom={t('Buyurtmachi menga qarz (QQS bilan)')} qiymat={m === undefined ? undefined : m.qiymat} sabab={m?.sabab ?? null}
          yol="/admin/qarzdorlik" tarif={m?.asos ? TARIF.qarz(m.asos) : t('Rahbar paneli manbasi o‘qilmadi.')} qatorlar={m?.qatorlar ?? []} jami={m?.jami}
          izoh={m?.avans ? <p className="m-0 text-[11.5px] text-text-dim">{t('Yopilmagan avans')}: <Money value={m.avans} /></p> : m?.asos === 'belgisiz' ? <p className="m-0 text-[11.5px] text-warn">{t('Qabul belgilanmagan')}</p> : null} />
        <Raqam id="qarzim" nom={t('Men qarzman')} qiymat={qarzim}
          sabab={qarzim === undefined || !yetishmaydi.length ? null : t('Kirmagan: {m}', { m: yetishmaydi.join(', ') })}
          yol={`${BUX}hisobkitob`}
          izoh={muddat === undefined ? null : (
            <p className="m-0 text-[11.5px] text-text-dim" data-testid="hafta-tolov">
              <Link className="underline decoration-dotted underline-offset-2" to={`${BUX}hisobkitob&muddat=7`}>{t('7 kunda to‘lash kerak (yetkazuvchilar)')}</Link>: <Money value={hafta} />
              {hafta != null ? null : <> · {muddat ? t('ochiq qarzlarga to‘lov muddati kiritilmagan') : t('to‘lov muddatlari manbasi hali yoqilmagan')}</>}
            </p>
          )}
          tarif={t('Yetkazib beruvchi va pudratchilar (6010, kontragent bo‘yicha) + xodimlar (6710) + soliq va ajratmalar (64xx, 65xx), buxgalteriya yozuvlaridan.')}
          qatorlar={[...(ish == null ? [] : [{ nom: t('Ish haqi (6710)'), summa: ish, yol: `${BUX}ishhaqi` }]), ...(soliq && soliq.royxat.length ? soliq.royxat.map((r) => ({ nom: `${r.kod} · ${r.nom}`, summa: r.summa as number | null, yol: `${BUX}kartochka&hisob=${r.kod}` })) : [{ nom: t('Soliqlar'), summa: soliq?.jami ?? null, yol: `${BUX}osv` }]), ...(yet?.royxat ?? []).slice(0, 20).map((r) => ({ nom: r.nom || t('Kontragent ko‘rsatilmagan'), summa: r.summa, yol: `${BUX}hisobkitob` }))]} />
        <Raqam id="natija" nom={t('Shu oy natijasi (foyda / zarar)')} qiymat={oy === undefined ? undefined : oy.qiymat}
          sabab={oy && oy.qiymat == null ? (oy.hisoblanmoqda ? t('Hisoblanmoqda — birozdan keyin yangilang.') : t('Shu oyda daromad yoki xarajat provodkasi yo‘q.')) : null}
          yol={`${BUX}kompaniyafoyda`}
          tarif={t('Shu oy: F-3 bilan tan olingan daromad − buxgalteriya daftaridagi xarajat (material M-29 bilan). QQS siz.')}
          qatorlar={(pnl?.obyektlar ?? []).map((o) => ({ nom: o.nom ?? `#${o.obyekt_id}`, summa: o.foyda_A, yol: `${BUX}obyektfoyda` }))} />
      </div>
      <div className="fz-card flex flex-col gap-1.5 p-4" data-testid="pul-rasm">
        {ustun(t('Kassada'), pul, 'var(--ok)')}
        {ustun(t('Menga qarz'), m?.qiymat, 'var(--accent)')}
        {ustun(t('Men qarzman'), qarzim, 'var(--warn)')}
        <p className="m-0 text-[14px] font-semibold" data-testid="pul-jumla">
          {xulosa.holat === 'yetadi' ? t('Kassadagi pul hozirgi qarzlarni yopishga yetadi.')
            : xulosa.holat === 'yetmaydi' ? <>{t('Qarzlarni yopishga yetmaydi:')} <Money value={xulosa.farq == null ? null : -xulosa.farq} /></>
              : t('Xulosa uchun ma’lumot yetarli emas: yuqorida «—» sababi yozilgan.')}
        </p>
        {xulosa.holat === 'yetmaydi' && (
          <div className="flex flex-wrap gap-2">
            <Link className="fz-btn fz-btn--sm" to={`${BUX}hisobkitob`}>{t('Buyurtmachiga akt-sverka tayyorlash')}</Link>
            <Link className="fz-btn fz-btn--sm" to="/admin/moliya?tab=kechikish">{t('Kim kechiktiryapti')}</Link>
            <Link className="fz-btn fz-btn--sm" to={`${BUX}hisobkitob`}>{t('Kimga qarzligimni ko‘rish')}</Link>
          </div>
        )}
      </div>
    </section>
  );
}

export function RahbarBugun({ kid }: { kid: number }) {
  const { d, qayta } = useBuxManba(kid, { raqam: true, topilma: true, solishtiruv: true });
  const { panel, bugun, holat, osv, osvDavr, jurnal, tolov, kontragent, fakturalanmagan, davr, solishtiruv } = d;
  const kirish = useMemo<TopilmaKirish>(() => ({ bugun, holat, osv, osvDavr, jurnal, tolov, kontragent, fakturalanmagan, davr, solishtiruv, diqqat: panel === undefined ? undefined : panel?.diqqat ?? null }),
    [bugun, holat, osv, osvDavr, jurnal, tolov, kontragent, fakturalanmagan, davr, solishtiruv, panel]);
  const yuklanmoqda = [holat, osv, osvDavr, jurnal, tolov, kontragent, fakturalanmagan, davr, solishtiruv, panel].some((x) => x === undefined);
  return (
    <div className="flex flex-col gap-3">
      <TortRaqam d={d} />
      <div className="grid items-start gap-3 xl:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <Qarorlar p={panel} />
        <TizimTopdi kid={kid} kirish={kirish} yuklanmoqda={yuklanmoqda} onYangila={qayta} eng={6} />
      </div>
    </div>
  );
}

/** Solishtiruv sahifasi uchun: buxgalteriya topilmalari (server farqlari pastda o'z ro'yxatida turadi). */
export function TopilmaBolimi({ kid }: { kid: number }) {
  const { d, qayta } = useBuxManba(kid, { topilma: true });
  const { panel, bugun, holat, osv, osvDavr, jurnal, tolov, kontragent, fakturalanmagan, davr } = d;
  const kirish = useMemo<TopilmaKirish>(() => ({ bugun, holat, osv, osvDavr, jurnal, tolov, kontragent, fakturalanmagan, davr, diqqat: panel === undefined ? undefined : panel?.diqqat ?? null }),
    [bugun, holat, osv, osvDavr, jurnal, tolov, kontragent, fakturalanmagan, davr, panel]);
  const yuklanmoqda = [holat, osv, osvDavr, jurnal, tolov, kontragent, fakturalanmagan, davr, panel].some((x) => x === undefined);
  return <TizimTopdi kid={kid} kirish={kirish} yuklanmoqda={yuklanmoqda} onYangila={qayta} eng={20} />;
}
