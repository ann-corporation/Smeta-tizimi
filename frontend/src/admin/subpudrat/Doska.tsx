/**
 * Bosh pudratchi: «Subpudratchilar» doskasi. Yuqorida — meni kutayotgan narsalar; pastda har obyekt: kimda qaysi ish,
 * bajarilgan ulush (chiziq), qabul qilingan aktlar, marja. Server hali yo'q bo'lsa (FUNKSIYA_YOQ) chaqiruvchi eski sahifani ko'rsatadi.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useKompaniya } from '../../umumiy/kontekst/KompaniyaKontekst';
import { FaqatBoshqaruv, useSubBoshqaradi } from './FaqatBoshqaruv';
import { toast } from '../../umumiy/ui/Toast';
import { DataTable, EmptyState, ErrorState, LoadingState, Money, PageHeader, Quantity, StatusBadge, type Column } from '../../umumiy/ui/tizim';
import { AktlarKesildi } from './AktlarKesildi';
import { subAktQarori, subAktTafsilotOl, subAktlarOl, subBoshqaruvOl, type SubAktQisqa, type SubAktTafsilot, type SubTopshiriq } from '../../api/t2-sub';
import { eskiTopshiriqlarOl, type EskiTopshiriq } from './eskiTopshiriqlar';
import { qatorSumma, yigindi2Qatiy } from '../../lib/hisob-yadro';
import { t } from '../../i18n/til';
import { hisobKitobOl, hisobOl, qamrovOl, type Qamrov } from './api';
import { jarayonHisobi, jarayonlarJami, versiyaQqsBilan, type Jarayon } from './jarayonHisob';
import JarayonChizigi from './JarayonChizigi';
import { DoskaMarjasi } from './MarjaQiymati';
import { ajratishDaraxtiOl } from './daraxtOl';
import { holatMatni, usulNomi, xatoMatni } from './matn';
import { Chiziq } from './qismlar';

export type DoskaQatori = {
  q: Qamrov; ishlar: number | null; bajarildi: number | null; qabulAktlar: number; qabulSumma: number | null;
};

/** Bajarilgan ulush: qabul qilingan hajm × kelishilgan narx / kelishilgan summa (hajm birliklari har xil bo'lgani uchun pul bo'yicha). */
export function bajarilganUlush(top: ReadonlyArray<Pick<SubTopshiriq, 'hajm' | 'qabul_hajm' | 'narx'>>): number | null {
  const jami = yigindi2Qatiy(top.map((x) => qatorSumma(x.hajm, x.narx)));
  const qabul = yigindi2Qatiy(top.map((x) => qatorSumma(x.qabul_hajm, x.narx)));
  return jami && qabul != null ? qabul / jami : null;
}

export default function Doska({ qamrovlar, yangila }: { qamrovlar: Qamrov[]; yangila: () => void }) {
  const { joriy } = useKompaniya();
  const boshqaradi = useSubBoshqaradi();
  const kid = joriy?.id ?? null;
  const otish = useNavigate();
  const [aktlar, setAktlar] = useState<SubAktQisqa[] | null>(null); const [aktSoni, setAktSoni] = useState<number | null>(null);
  const [qatorlar, setQatorlar] = useState<DoskaQatori[] | null>(null);
  const [xato, setXato] = useState<string | null>(null);
  const [eski, setEski] = useState<EskiTopshiriq[] | null | undefined>(undefined);
  const [kalit, setKalit] = useState(0);
  const [ochiqAkt, setOchiqAkt] = useState<{ a: SubAktQisqa; t: SubAktTafsilot | null } | null>(null);
  const [izoh, setIzoh] = useState('');
  const [band, setBand] = useState(false);
  /* Qatorma-qator tekshiruv: topshiriq_id -> sabab (kalit bor = «xato» deb belgilangan). */
  const [xatolar, setXatolar] = useState<Record<number, string>>({});
  /* Imzolangan kelishuvlar holati (rasm + jumla). null = server hali bermaydi -> obyekt jadvallari. */
  const [jarayonlar, setJarayonlar] = useState<Map<number, { j: Jarayon; qkKeldi: boolean }> | null>(null);

  useEffect(() => {
    if (kid == null) return;
    let bekor = false;
    const imzolangan = qamrovlar.filter((q) => q.tomon === 'bp' && q.holat === 'imzolangan');
    setJarayonlar(null);
    void Promise.all(imzolangan.map(async (q) => {
      const [h, v] = await Promise.all([hisobKitobOl(kid, q.id), qamrovOl(kid, q.id)]);
      if (!h.ok || !v.ok) return null;
      const joriyV = v.natija.versiyalar.find((x) => x.raqam === v.natija.qamrov.versiya);
      if (!joriyV) return null;
      const j = jarayonHisobi(versiyaQqsBilan(joriyV, v.natija.qamrov.usul, v.natija.qamrov.qqs_foiz), h.natija.aktlar, h.natija.tolangan);
      return [q.id, { j, qkKeldi: h.natija.qk?.kim_tomon === 'sp' }] as const;
    })).then((x) => {
      if (!bekor && x.length && x.every((e) => e != null)) setJarayonlar(new Map(x as Array<readonly [number, { j: Jarayon; qkKeldi: boolean }]>));
    });
    return () => { bekor = true; };
  }, [kid, qamrovlar, kalit]);

  const yukla = useCallback(async () => {
    if (kid == null) return;
    setXato(null);
    const faol = qamrovlar.filter((q) => q.tomon === 'bp' && q.holat !== 'bekor' && q.holat !== 'rad');
    const obyektlar = [...new Set(faol.map((q) => q.obyekt_id).filter((x): x is number => x != null))];
    const [ak, tops, hisoblar] = await Promise.all([
      subAktlarOl(kid, 'kelgan'),
      Promise.all(obyektlar.map(async (o) => [o, await subBoshqaruvOl(kid, o)] as const)),
      Promise.all(faol.map(async (q) => [q.id, await hisobOl(kid, q.id)] as const)),
    ]);
    if (!ak.ok) { setXato(t(ak.error)); return; }
    setAktlar(ak.natija.aktlar); setAktSoni(ak.natija.jami_soni ?? null);
    const top = new Map(tops.map(([o, r]) => [o, r.ok ? r.natija.topshiriqlar : null]));
    const his = new Map(hisoblar.map(([id, r]) => [id, r.ok ? r.natija : null]));
    setQatorlar(faol.map((q) => {
      const ozim = q.obyekt_id == null ? null : top.get(q.obyekt_id)?.filter((x) => x.aloqa_id === q.aloqa_id) ?? null;
      const h = his.get(q.id);
      const qabul = ak.natija.aktlar.filter((a) => a.aloqa_id === q.aloqa_id && a.obyekt_id === q.obyekt_id && a.holat === 'qabul');
      return {
        q, ishlar: h ? h.qatorlar.length : ozim?.length ?? null,
        bajarildi: q.holat === 'imzolangan' && ozim ? bajarilganUlush(ozim) : null,
        qabulAktlar: qabul.length, qabulSumma: yigindi2Qatiy(qabul.map((a) => a.jami_qqs_siz)),
      };
    }));
  }, [kid, qamrovlar]);
  useEffect(() => { void yukla(); }, [yukla, kalit]);
  useEffect(() => {
    if (kid == null) return;
    let bekor = false;
    setEski(undefined);
    void eskiTopshiriqlarOl(kid, qamrovlar).then((x) => { if (!bekor) setEski(x); }, () => { if (!bekor) setEski(null); });
    return () => { bekor = true; };
  }, [kid, qamrovlar, kalit]);

  const och = (q: Qamrov) => otish(`/admin/subpudrat?bolim=kelishuv&id=${q.id}`);
  const javobKutayotgan = qamrovlar.filter((q) => q.tomon === 'bp' && (q.holat === 'qarshi' || q.holat === 'qoralama'));
  const kelganAktlar = (aktlar ?? []).filter((a) => a.holat === 'yuborilgan');
  const qkKutayotgan = qamrovlar.filter((q) => jarayonlar?.get(q.id)?.qkKeldi);

  async function aktOch(a: SubAktQisqa) {
    if (kid == null) return;
    if (ochiqAkt?.a.id === a.id) { setOchiqAkt(null); return; }
    setOchiqAkt({ a, t: null }); setIzoh(''); setXatolar({});
    const r = await subAktTafsilotOl(kid, a.id);
    if (r.ok) setOchiqAkt({ a, t: r.natija }); else { setOchiqAkt(null); toast(t(r.error), 'danger'); }
  }
  async function qaror(a: SubAktQisqa, qr: 'qabul' | 'tuzatish') {
    if (kid == null || a.taqdim_id == null || band) return;
    const qatorSabab = (ochiqAkt?.t?.qatorlar ?? []).filter((x) => xatolar[x.topshiriq_id] != null)
      .map((x) => `«${x.nom ?? x.kod ?? ''}»: ${xatolar[x.topshiriq_id].trim() || t('xato')}`);
    const sabab = [...qatorSabab, izoh.trim()].filter(Boolean).join('\n').slice(0, 2000);
    if (qr === 'qabul' && qatorSabab.length) { toast(t('Xato deb belgilangan qator bor — tuzatishga qaytaring yoki belgini oling.'), 'warn'); return; }
    if (qr === 'tuzatish' && sabab.length < 3) { toast(t('Qaytarish uchun sababni yozing.'), 'warn'); return; }
    setBand(true);
    const r = await subAktQarori(kid, a.taqdim_id, qr, qr === 'qabul' ? undefined : sabab);
    setBand(false);
    if (!r.ok) { toast(r.code ? xatoMatni({ code: r.code, error: r.error }) : t(r.error), 'danger'); return; }
    toast(qr === 'qabul' ? t('Qabul qilindi: hajm faktga bir marta yozildi.') : t('Subpudratchiga qaytarildi.'), 'ok');
    setOchiqAkt(null); setKalit((k) => k + 1); yangila();
  }

  /* Smeta daraxti obyekt bo'yicha bir marta o'qiladi (bir obyektda bir necha kelishuv bo'lishi mumkin). */
  const daraxtOl = useMemo(() => {
    const kesh = new Map<number, ReturnType<typeof ajratishDaraxtiOl>>();
    return (obyektId: number) => {
      let x = kesh.get(obyektId);
      if (!x) { x = ajratishDaraxtiOl(obyektId); kesh.set(obyektId, x); }
      return x;
    };
  }, [kid, kalit]);

  const bekorlar = qamrovlar.filter((q) => q.tomon === 'bp' && (q.holat === 'bekor' || q.holat === 'rad'));

  const ustunlar: Column<DoskaQatori>[] = [
    { key: 'sp', header: t('Kimda'), primary: true, value: (r) => r.q.sp_nom },
    { key: 'holat', header: t('Holat'), type: 'status', render: (r) => { const h = holatMatni(r.q.holat); return <StatusBadge tone={h.tus}>{h.matn}</StatusBadge>; } },
    { key: 'ish', header: t('Ishlar'), render: (r) => <span><Quantity value={r.ishlar} /> · {usulNomi(r.q.usul)}</span> },
    { key: 'baj', header: t('Bajarildi'), width: 150, render: (r) => (r.bajarildi == null ? '—' : (
      <span className="flex flex-col gap-1"><Chiziq ikkinchi ulush={r.bajarildi} matn={t('Bajarildi: {n}%', { n: Math.round(r.bajarildi * 100) })} /><span className="text-[11.5px] text-text-mute">{Math.round(r.bajarildi * 100)}%</span></span>
    )) },
    { key: 'akt', header: t('Qabul qilingan aktlar'), render: (r) => { if (!r.qabulAktlar) return '—'; return <span><Quantity value={r.qabulAktlar} /> · <Money value={r.qabulSumma} /></span>; } },
    { key: 'marja', header: t('Sizga qoladi (marja)'), headerTitle: t('Smeta puli ustama bilan − subpudrat narxi (QQS siz).'), render: (r) => (kid == null ? null : <DoskaMarjasi kid={kid} q={r.q} daraxtOl={daraxtOl} />) },
  ];
  const eskiUstunlar: Column<EskiTopshiriq>[] = [
    { key: 'sp', header: t('Kimda'), primary: true, value: (r) => r.sub_nom },
    { key: 'ob', header: t('Obyekt'), value: (r) => r.obyekt_nom },
    { key: 'ish', header: t('Ish'), value: (r) => r.nom },
    { key: 'hajm', header: t('Hajm'), type: 'number', render: (r) => <span><Quantity value={r.hajm} /> {r.birlik}</span> },
    { key: 'narx', header: t('Kelishilgan narx'), type: 'money', value: (r) => r.narx },
    { key: 'qabul', header: t('Qabul qilingan hajm'), type: 'number', render: (r) => <Quantity value={r.qabul_hajm} /> },
  ];
  const obyektlar = [...new Map((qatorlar ?? []).map((r) => [r.q.obyekt_id, r.q.obyekt_nom])).entries()];

  return (
    <div className="flex h-full min-h-0 flex-col gap-3 overflow-auto p-4">
      <PageHeader title={t('Subpudratchilar')} context={t('Kimda qaysi ish, qancha bajarildi va sizni nima kutyapti.')}
        primary={boshqaradi ? <button type="button" className="fz-btn fz-btn--primary" onClick={() => otish('/admin/subpudrat?bolim=ajratish')}>{t('Ishlarni ajratish')}</button> : undefined}
        secondary={[
          ...(boshqaradi ? [{ nom: t('Qator bo‘yicha topshirish'), bos: () => otish('/admin/subpudrat?bolim=qator') }] : []),
          { nom: t('Subpudratchi kunlik yozuvlari'), bos: () => otish('/admin/subpudrat?bolim=kun-qabul') },
          { nom: t('Texnika ijarasi'), bos: () => otish('/admin/subpudrat?bolim=texnika') },
          { nom: t('Menga taklif qilingan ishlar'), bos: () => otish('/admin/subpudratchi') },
          { nom: t('Yangilash'), bos: () => { yangila(); setKalit((k) => k + 1); } },
        ]} />

      {xato && <ErrorState reason={xato} onRetry={() => setKalit((k) => k + 1)} />}

      <AktlarKesildi korinadi={aktlar?.length ?? 0} jami={aktSoni} />
      {(javobKutayotgan.length > 0 || kelganAktlar.length > 0 || qkKutayotgan.length > 0) && (
        <section className="fz-panel flex flex-col gap-2" aria-label={t('Sizni kutyapti')}>
          <h3 className="m-0 text-[14px] font-semibold">{t('Sizni kutyapti')}</h3>
          {qkKutayotgan.map((q) => (
            <div key={`qk${q.id}`} className="flex flex-wrap items-center justify-between gap-2 text-[13px]">
              <span>{q.sp_nom} · {q.obyekt_nom} — {t('qo‘shimcha kelishuv taklifi keldi')}</span>
              <button type="button" className="fz-btn fz-btn--sm fz-btn--primary" onClick={() => och(q)}>{t('Ochish')}</button>
            </div>
          ))}
          {javobKutayotgan.map((q) => (
            <div key={q.id} className="flex flex-wrap items-center justify-between gap-2 text-[13px]">
              <span>{q.sp_nom} · {q.obyekt_nom} — {q.holat === 'qoralama' ? t('yuborilmagan qoralama') : t('qarshi taklif keldi')}</span>
              <button type="button" className="fz-btn fz-btn--sm fz-btn--primary" onClick={() => och(q)}>{t('Ochish')}</button>
            </div>
          ))}
          {kelganAktlar.map((a) => (
            <div key={a.id} className="flex flex-col gap-2 text-[13px]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span>{t('Akt: {sp} · {ob} · {oy}', { sp: a.sub_nom, ob: a.obyekt_nom, oy: a.oy.slice(0, 7) })} · <Money value={a.jami_qqs_siz} /></span>
                <button type="button" className="fz-btn fz-btn--sm fz-btn--primary" aria-expanded={ochiqAkt?.a.id === a.id} onClick={() => void aktOch(a)}>{t('Ko‘rib chiqish')}</button>
              </div>
              {ochiqAkt?.a.id === a.id && (!ochiqAkt.t ? <LoadingState variant="table" rows={2} columns={3} /> : (
                <div className="flex flex-col gap-2 rounded bg-[var(--surface-2)] p-2">
                  <ul className="m-0 list-none p-0 text-[12.5px]">
                    {ochiqAkt.t.qatorlar.map((x) => (
                      <li key={x.topshiriq_id} className="flex flex-col gap-1 py-1">
                        <span className="flex flex-wrap justify-between gap-2">
                          <label className="flex items-start gap-2">
                            <input type="checkbox" className="mt-1" disabled={!boshqaradi} aria-label={t('Xato qator: {nom}', { nom: x.nom ?? '' })} checked={xatolar[x.topshiriq_id] != null}
                              onChange={(e) => setXatolar((s) => { const n = { ...s }; if (e.target.checked) n[x.topshiriq_id] = ''; else delete n[x.topshiriq_id]; return n; })} />
                            <span>{x.nom}</span>
                          </label>
                          <span><Quantity value={x.hajm} /> {x.birlik} × <Money value={x.narx} /></span>
                        </span>
                        {xatolar[x.topshiriq_id] != null && <input className="px-2 py-1" maxLength={300} placeholder={t('Bu qatorda nima noto‘g‘ri?')} aria-label={t('Sabab: {nom}', { nom: x.nom ?? '' })}
                          value={xatolar[x.topshiriq_id]} onChange={(e) => setXatolar((s) => ({ ...s, [x.topshiriq_id]: e.target.value }))} />}
                      </li>
                    ))}
                  </ul>
                  <input className="px-2 py-1" hidden={!boshqaradi} maxLength={2000} placeholder={t('Qaytarish sababi (tuzatish uchun)')} aria-label={t('Qaytarish sababi (tuzatish uchun)')} value={izoh} onChange={(e) => setIzoh(e.target.value)} />
                  <div className="flex flex-wrap justify-end gap-2">
                    <FaqatBoshqaruv>
                      <button type="button" className="fz-btn fz-btn--sm" disabled={band} onClick={() => void qaror(a, 'tuzatish')}>{t('Tuzatishga qaytarish')}</button>
                      <button type="button" className="fz-btn fz-btn--sm fz-btn--primary" disabled={band} onClick={() => void qaror(a, 'qabul')}>{t('Qabul qilish')}</button>
                    </FaqatBoshqaruv>
                  </div>
                </div>
              ))}
            </div>
          ))}
        </section>
      )}

      {!qatorlar ? (xato ? null : <LoadingState variant="table" rows={4} />) : qatorlar.length === 0 ? (eski && eski.length > 0 ? null : eski === undefined ? <LoadingState variant="table" rows={4} /> : (
        <EmptyState title={t('Hali ish ajratilmagan')} hint={t('Smetadan razdel yoki ishni tanlang va subpudratchiga taklif yuboring.')}
          action={<FaqatBoshqaruv><button type="button" className="fz-btn fz-btn--primary" onClick={() => otish('/admin/subpudrat?bolim=ajratish')}>{t('Ishlarni ajratish')}</button></FaqatBoshqaruv>} />
      )) : jarayonlar ? [...new Set(qatorlar.map((r) => r.q.aloqa_id))].map((aloqa) => {
        /* Har subpudratchiga bitta karta: bitta rasm + bitta jumla, ostida uning ishlari. */
        const uning = qatorlar.filter((r) => r.q.aloqa_id === aloqa);
        const holatlar = uning.flatMap((r) => { const x = jarayonlar.get(r.q.id); return x ? [x.j] : []; });
        return (
          <section key={aloqa} className="fz-panel flex flex-col gap-2" data-testid="sp-karta">
            <h3 className="m-0 text-[14px] font-semibold">{uning[0].q.sp_nom}</h3>
            {holatlar.length > 0 && <JarayonChizigi j={jarayonlarJami(holatlar)} tomon="bp" />}
            {uning.map((r) => { const h = holatMatni(r.q.holat); return (
              <div key={r.q.id} className="flex flex-wrap items-center justify-between gap-2 text-[13px]">
                <span className="flex flex-wrap items-center gap-2">{r.q.obyekt_nom}<StatusBadge tone={h.tus}>{h.matn}</StatusBadge></span>
                <span className="flex flex-wrap items-center gap-2">
                  {kid != null && <DoskaMarjasi kid={kid} q={r.q} daraxtOl={daraxtOl} />}
                  <button type="button" className="fz-btn fz-btn--sm" onClick={() => och(r.q)}>{t('Ochish')}</button>
                </span>
              </div>
            ); })}
          </section>
        );
      }) : obyektlar.map(([oid, nom]) => (
        <section key={oid ?? 0} className="flex flex-col gap-2">
          <h3 className="m-0 text-[14px] font-semibold">{nom}</h3>
          <DataTable label={nom ?? t('Obyekt')} columns={ustunlar} rows={qatorlar.filter((r) => r.q.obyekt_id === oid)} rowKey={(r) => r.q.id} maxHeight="none" onRowClick={(r) => och(r.q)}
            rowMenu={(r) => [
              { nom: t('Kelishuvni ochish'), bos: () => och(r.q) },
              { nom: t('Shartnoma va ilova'), bos: () => otish(`/admin/subpudrat?bolim=kelishuv&id=${r.q.id}&korinish=shartnoma`) },
              { nom: t('Shu obyektdan yana ish ajratish'), bos: () => otish(`/admin/subpudrat?bolim=ajratish&obyekt=${r.q.obyekt_id}`) },
            ]} />
        </section>
      ))}

      {bekorlar.length > 0 && (
        <details className="fz-panel" data-testid="bekor-qilinganlar">
          <summary className="cursor-pointer text-[14px] font-semibold">{t('Bekor qilingan')} ({bekorlar.length})</summary>
          {bekorlar.map((q) => { const h = holatMatni(q.holat); return (
            <div key={q.id} className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[13px]">
              <span className="flex flex-wrap items-center gap-2">{q.sp_nom} · {q.obyekt_nom}<StatusBadge tone={h.tus}>{h.matn}</StatusBadge></span>
              <span className="flex flex-wrap gap-2">
                <Link className="fz-btn fz-btn--sm" to={`/admin/subpudrat?bolim=kelishuv&id=${q.id}`}>{t('Ochish')}</Link>
                <Link className="fz-btn fz-btn--sm" to={`/admin/subpudrat?bolim=ajratish&obyekt=${q.obyekt_id}&nusxa=${q.id}`}>{t('Nusxasidan yangi taklif')}</Link>
              </span>
            </div>
          ); })}
        </details>
      )}

      {eski === null && <p className="fz-note m-0" role="alert">{t('Qator bo‘yicha berilgan ishlarni o‘qib bo‘lmadi.')}</p>}
      {!!eski?.length && (
        <section className="flex flex-col gap-2" data-testid="eski-topshiriqlar">
          <h3 className="m-0 text-[14px] font-semibold">{t('Qator bo‘yicha berilgan ishlar')}</h3>
          <p className="m-0 text-[12.5px] text-text-mute">{t('Taklif va kelishuvsiz, bevosita topshirilgan. Bu yerda faqat ko‘riladi.')}</p>
          <DataTable label={t('Qator bo‘yicha berilgan ishlar')} columns={eskiUstunlar} rows={eski} rowKey={(r) => r.id} maxHeight="none"
            onRowClick={(r) => otish(`/admin/subpudrat?bolim=qator&obyekt=${r.obyekt_id}&aloqa=${r.aloqa_id}`)} />
        </section>
      )}
    </div>
  );
}
