/**
 * Boshqaruv paneli → «Obuna» (faqat superadmin; server yakuniy qo'riqchi). Rejalar narxi/limiti/narx_belgilandi/faol,
 * kutilayotgan so'rovlar (tasdiqlash/rad), faol obunalar (bekor), «obuna berish» (SINOV: onlayn to'lov yo'q, qo'lda).
 * Bo'sh kiritish = null (noma'lum), 0 emas. Foydalanuvchi sahifalariga bu raqamlar (limit soni) chiqmaydi.
 */
import { useCallback, useEffect, useState } from 'react';
import { boshqaruvOqi, boshqaruvYoz, obunalarOl, type BObuna, type BObunaReja, type BObunaUsd, type BObunaYukNarx } from '../../../api/t2-boshqaruv';
import { yangiOperationId } from '../../../api/supabase';
import { matnSora, tasdiqSora } from '../../../umumiy/ui/Tasdiq';
import { toast } from '../../../umumiy/ui/Toast';
import { t } from '../../../i18n/til';

const kirit = 'rounded-md border border-border bg-surface px-2 py-1 text-[12px] text-text outline-none focus:border-accent';
const vaqt = (s: string | null) => (s ? new Date(s).toLocaleString('ru-RU', { dateStyle: 'short', timeStyle: 'short' }) : '—');

type Qoralama = { oylik: string; yillik: string; asos: string; l5: string; lh: string; belgilandi: boolean; faol: boolean };
const qoralama = (r: BObunaReja): Qoralama => ({
  oylik: r.oylik_usd == null ? '' : String(r.oylik_usd), yillik: r.yillik_usd == null ? '' : String(r.yillik_usd),
  asos: r.limit_asos_usd == null ? '' : String(r.limit_asos_usd),
  l5: r.limit_5soat == null ? '' : String(r.limit_5soat), lh: r.limit_hafta == null ? '' : String(r.limit_hafta),
  belgilandi: r.narx_belgilandi === true, faol: r.faol,
});
/** '' → null; noto'g'ri/manfiy → undefined (xato). */
function sonYoki(s: string): number | null | undefined {
  const x = s.trim().replace(/\s/g, '').replace(',', '.');
  if (x === '') return null;
  const n = Number(x);
  return Number.isFinite(n) && n >= 0 ? n : undefined;
}

function RejaQator({ r, lim, yangila }: { r: BObunaReja; lim?: { limit_5soat: number | null; limit_hafta: number | null }; yangila: () => void }) {
  const [q, setQ] = useState<Qoralama>(() => qoralama(r));
  const [band, setBand] = useState(false);
  const set = <K extends keyof Qoralama>(k: K, v: Qoralama[K]) => setQ((o) => ({ ...o, [k]: v }));
  const saqla = async () => {
    const oylik = sonYoki(q.oylik); const yillik = sonYoki(q.yillik); const asos = sonYoki(q.asos); const l5 = sonYoki(q.l5); const lh = sonYoki(q.lh);
    if ([oylik, yillik, asos, l5, lh].some((x) => x === undefined)) { toast(t('Qiymat noto‘g‘ri: bo‘sh (noma’lum) yoki manfiy bo‘lmagan son kiriting.'), 'danger'); return; }
    setBand(true);
    const x = await boshqaruvYoz('obuna_narx_saqla', {
      kod: r.kod, oylik_usd: oylik, yillik_usd: yillik, limit_asos_usd: asos, limit_5soat: l5, limit_hafta: lh,
      narx_belgilandi: q.belgilandi, faol: q.faol, operation_id: yangiOperationId(),
    });
    setBand(false);
    toast(x.xabar, x.ok ? 'ok' : 'danger'); if (x.ok) yangila();
  };
  return (
    <tr className="border-t border-border/60 align-top" data-testid={`obuna-pult-reja-${r.kod}`}>
      <td className="p-2"><div className="text-text">{r.nom}</div><div className="mt-1 text-[11px] text-text-mute">{r.kod} · {r.daraja}</div></td>
      <td className="p-2"><input aria-label={t('Oylik, USD')} inputMode="decimal" className={`${kirit} w-20`} value={q.oylik} onChange={(e) => set('oylik', e.target.value)} /></td>
      <td className="p-2"><input aria-label={t('Yillik, USD')} inputMode="decimal" className={`${kirit} w-20`} value={q.yillik} onChange={(e) => set('yillik', e.target.value)} /></td>
      <td className="p-2"><input aria-label={t('Limit asosi, USD')} inputMode="decimal" className={`${kirit} w-20`} value={q.asos} onChange={(e) => set('asos', e.target.value)} /></td>
      <td className="p-2"><input aria-label={t('5 soatlik limit (token)')} inputMode="numeric" className={`${kirit} w-24`} value={q.l5} placeholder={lim?.limit_5soat == null ? '' : String(lim.limit_5soat)} onChange={(e) => set('l5', e.target.value)} /></td>
      <td className="p-2"><input aria-label={t('Haftalik limit (token)')} inputMode="numeric" className={`${kirit} w-24`} value={q.lh} placeholder={lim?.limit_hafta == null ? '' : String(lim.limit_hafta)} onChange={(e) => set('lh', e.target.value)} /></td>
      <td className="p-2 text-center"><input type="checkbox" aria-label={t('Narx belgilandi')} checked={q.belgilandi} onChange={(e) => set('belgilandi', e.target.checked)} /></td>
      <td className="p-2 text-center"><input type="checkbox" aria-label={t('Faol')} checked={q.faol} onChange={(e) => set('faol', e.target.checked)} /></td>
      <td className="p-2 text-right"><button type="button" className="fz-btn fz-btn--primary fz-btn--sm" disabled={band} onClick={() => void saqla()}>{t('Saqlash')}</button></td>
    </tr>
  );
}

function YukQator({ y, yangila }: { y: BObunaYukNarx; yangila: () => void }) {
  const [kv, setKv] = useState(String(y.kvota)); const [qd, setQd] = useState(String(y.qadam)); const [qu, setQu] = useState(String(y.qadam_usd));
  const [band, setBand] = useState(false);
  const saqla = async () => {
    const a = sonYoki(kv); const b = sonYoki(qd); const c = sonYoki(qu);
    if (a == null || b == null || b <= 0 || c == null) { toast(t('Qiymat noto‘g‘ri: bo‘sh (noma’lum) yoki manfiy bo‘lmagan son kiriting.'), 'danger'); return; }
    setBand(true);
    const x = await boshqaruvYoz('obuna_yuk_saqla', { kod: y.reja_kod, ulchov: y.ulchov, kvota: a, qadam: b, qadam_usd: c, operation_id: yangiOperationId() });
    setBand(false);
    toast(x.xabar, x.ok ? 'ok' : 'danger'); if (x.ok) yangila();
  };
  return (
    <tr className="border-t border-border/60" data-testid={`obuna-pult-yuk-${y.reja_kod}-${y.ulchov}`}>
      <td className="p-2 text-text">{y.reja_kod}</td><td className="p-2 text-text-dim">{y.ulchov}</td>
      <td className="p-2"><input aria-label={t('Kvota')} inputMode="decimal" className={`${kirit} w-24`} value={kv} onChange={(e) => setKv(e.target.value)} /></td>
      <td className="p-2"><input aria-label={t('Qadam')} inputMode="decimal" className={`${kirit} w-20`} value={qd} onChange={(e) => setQd(e.target.value)} /></td>
      <td className="p-2"><input aria-label={t('Qadam narxi, USD')} inputMode="decimal" className={`${kirit} w-20`} value={qu} onChange={(e) => setQu(e.target.value)} /></td>
      <td className="p-2 text-right"><button type="button" className="fz-btn fz-btn--primary fz-btn--sm" disabled={band} onClick={() => void saqla()}>{t('Saqlash')}</button></td>
    </tr>
  );
}

function SozlamaQator({ s, yangila }: { s: BObunaUsd['sozlama']; yangila: () => void }) {
  const [k, setK] = useState(String(s.k)); const [ks, setKs] = useState(String(s.yuk_kesh_soat)); const [band, setBand] = useState(false);
  const saqla = async () => {
    const kk = Number(k.replace(',', '.')); const soat = Number(ks);
    if (!Number.isFinite(kk) || kk <= 0 || !Number.isInteger(soat) || soat < 0 || soat > 168) { toast(t('Qiymat noto‘g‘ri: bo‘sh (noma’lum) yoki manfiy bo‘lmagan son kiriting.'), 'danger'); return; }
    setBand(true);
    const x = await boshqaruvYoz('obuna_sozlama_saqla', { k: kk, hafta_oy: s.hafta_oy, yuk_kesh_soat: soat, operation_id: yangiOperationId() });
    setBand(false);
    toast(x.xabar, x.ok ? 'ok' : 'danger'); if (x.ok) yangila();
  };
  return (
    <div className="flex flex-wrap items-end gap-2 text-[12px]" data-testid="obuna-pult-sozlama">
      <label className="flex flex-col gap-1 text-text-dim">{t('Limit koeffitsiyenti (k)')}
        <input aria-label={t('Limit koeffitsiyenti (k)')} inputMode="decimal" className={`${kirit} w-20`} value={k} onChange={(e) => setK(e.target.value)} /></label>
      <label className="flex flex-col gap-1 text-text-dim">{t('Yuk hisobi keshi, soat')}
        <input aria-label={t('Yuk hisobi keshi, soat')} inputMode="numeric" className={`${kirit} w-20`} value={ks} onChange={(e) => setKs(e.target.value)} /></label>
      <button type="button" className="fz-btn fz-btn--primary fz-btn--sm" disabled={band} onClick={() => void saqla()}>{t('Saqlash')}</button>
    </div>
  );
}
export function ObunaPult() {
  const [d, setD] = useState<BObuna | null>(null);
  const [u, setU] = useState<BObunaUsd | null>(null);
  const [xato, setXato] = useState<string | null>(null);
  const yukla = useCallback(async () => {
    const r = await boshqaruvOqi<BObuna>('obuna');
    const ru = await boshqaruvOqi<BObunaUsd>('obuna_usd');
    if (r.ok) { setD(r.natija); setXato(null); } else setXato(r.error);
    setU(ru.ok ? ru.natija : null);
  }, []);
  useEffect(() => { void yukla(); }, [yukla]);

  const [rejaKod, setRejaKod] = useState('');
  const [kim, setKim] = useState<'kompaniya' | 'foydalanuvchi'>('kompaniya');
  const [kimId, setKimId] = useState('');
  const [davr, setDavr] = useState<'oylik' | 'yillik'>('oylik');
  const [orin, setOrin] = useState('1');

  const hal = async (id: number, qaror: 'tasdiqlandi' | 'rad') => {
    let sabab: string | null = null;
    if (qaror === 'rad') { const s = await matnSora({ matn: t('Rad etish sababi'), yorliq: 'Sabab (auditga yoziladi):', majburiy: true, tasdiqMatni: 'Davom etish' }); sabab = s && s.trim() ? s.trim() : null; if (!sabab) return; }
    else if (!await tasdiqSora({ sarlavha: t('Obunani tasdiqlash'), matn: t('Obuna so‘rovi #{id} tasdiqlansinmi? Pul tushganini tekshirdingizmi?', { id }), tasdiqMatni: t('Tasdiqlash') })) return;
    const x = await boshqaruvYoz('obuna_sorov_hal', { sorov_id: id, qaror, sabab, operation_id: yangiOperationId() });
    toast(x.xabar, x.ok ? 'ok' : 'danger'); if (x.ok) void yukla();
  };
  const bekor = async (id: number) => {
    const s = await matnSora({ matn: t('Obunani bekor qilish sababi'), yorliq: 'Sabab (auditga yoziladi):', majburiy: true, tasdiqMatni: 'Davom etish' });
    const sabab = s && s.trim() ? s.trim() : null; if (!sabab) return;
    const x = await boshqaruvYoz('obuna_bekor', { obuna_id: id, sabab, operation_id: yangiOperationId() });
    toast(x.xabar, x.ok ? 'ok' : 'danger'); if (x.ok) void yukla();
  };
  const ber = async () => {
    const id = Number(kimId); const orinlar = Math.floor(Number(orin));
    if (!rejaKod || !Number.isSafeInteger(id) || id <= 0 || !Number.isSafeInteger(orinlar) || orinlar < 1) { toast(t('Reja, ID va o‘rinlar sonini to‘ldiring.'), 'danger'); return; }
    const x = await boshqaruvYoz('obuna_ber', {
      reja_kod: rejaKod, kompaniya_id: kim === 'kompaniya' ? id : null, foydalanuvchi_id: kim === 'foydalanuvchi' ? id : null,
      davr, orinlar, operation_id: yangiOperationId(),
    });
    toast(x.xabar, x.ok ? 'ok' : 'danger'); if (x.ok) { setKimId(''); void yukla(); }
  };

  if (xato) return <section role="alert" className="fz-note fz-note--danger">{xato}</section>;
  if (!d) return <p className="text-[13px] text-text-mute">{t('Yuklanmoqda…')}</p>;
  const kutilayotgan = d.sorovlar.filter((s) => s.holat === 'kutilmoqda');
  const berilgan = obunalarOl(d);
  const th = 'p-2 text-left text-[11px] font-semibold uppercase tracking-wide text-text-dim';

  return (
    <div className="space-y-4" data-testid="obuna-pult">
      <section className="fz-card overflow-x-auto p-3" aria-label={t('Rejalar')}>
        <h2 className="mb-2 text-[14px] font-semibold text-text">{t('Rejalar')}</h2>
        <table className="w-full text-[12px]"><thead><tr>
          <th className={th}>{t('Reja')}</th><th className={th}>{t('Oylik, USD')}</th><th className={th}>{t('Yillik, USD')}</th><th className={th}>{t('Limit asosi, USD')}</th><th className={th}>{t('5 soat')}</th><th className={th}>{t('Hafta')}</th>
          <th className={th}>{t('Narx belgilandi')}</th><th className={th}>{t('Faol')}</th><th />
        </tr></thead><tbody>
          {d.rejalar.map((r) => <RejaQator key={`${r.kod}:${r.oylik_usd}:${r.yillik_usd}:${r.limit_asos_usd}:${r.limit_5soat}:${r.limit_hafta}:${r.narx_belgilandi}:${r.faol}`} r={r} lim={u?.limitlar.find((x) => x.kod === r.kod)} yangila={() => void yukla()} />)}
        </tbody></table>
        <p className="mt-2 text-[11px] text-text-mute">{t('Narx dollarda (USD), QQS siz; so‘m = USD × kurs, QQS ustiga. Bo‘sh yillik narx — oylik × 12 × 0.8. Bo‘sh limit — formula (narxdan); samarali qiymat kulrang matnda. «Narx belgilandi» o‘chiq reja sotilmaydi.')}</p>      </section>

      {u && (
        <section className="fz-card overflow-x-auto p-3" aria-label={t('Yuk narxlari (kompaniya rejalari)')} data-testid="obuna-pult-yuk">
          <h2 className="mb-2 text-[14px] font-semibold text-text">{t('Yuk narxlari (kompaniya rejalari)')}</h2>
          <SozlamaQator key={`${u.sozlama.k}:${u.sozlama.yuk_kesh_soat}`} s={u.sozlama} yangila={() => void yukla()} />
          <table className="mt-3 w-full text-[12px]"><thead><tr>
            <th className={th}>{t('Reja')}</th><th className={th} /><th className={th}>{t('Kvota')}</th><th className={th}>{t('Qadam')}</th><th className={th}>{t('Qadam narxi, USD')}</th><th />
          </tr></thead><tbody>
            {u.yuk_narx.map((y) => <YukQator key={`${y.reja_kod}:${y.ulchov}:${y.kvota}:${y.qadam}:${y.qadam_usd}`} y={y} yangila={() => void yukla()} />)}
          </tbody></table>
        </section>
      )}
      <section className="fz-card p-3" aria-label={t('Kutilayotgan so‘rovlar')}>
        <h2 className="mb-2 text-[14px] font-semibold text-text">{t('Kutilayotgan so‘rovlar')}</h2>
        {kutilayotgan.length === 0 ? <p className="text-[12px] text-text-mute">{t('Soʻrov yoʻq.')}</p> : (
          <table className="w-full text-[12px]"><tbody>
            {kutilayotgan.map((s) => (
              <tr key={s.id} className="border-t border-border/60 align-top" data-testid={`obuna-sorov-${s.id}`}>
                <td className="p-2 text-text-mute">#{s.id}<div className="text-[11px]">{vaqt(s.yaratildi)}</div></td>
                <td className="p-2"><div className="text-text">{s.kompaniya ?? s.login ?? '—'}</div><div className="text-[11px] text-text-mute">{s.login}</div></td>
                <td className="p-2 text-text">{s.reja_kod} · {s.davr}{s.orinlar != null ? ` · ${s.orinlar} ${t('o‘rin')}` : ''}</td>
                <td className="p-2 text-right whitespace-nowrap">
                  <button type="button" className="fz-btn fz-btn--primary fz-btn--sm" onClick={() => void hal(s.id, 'tasdiqlandi')}>{t('Tasdiqlash')}</button>
                  <button type="button" className="fz-btn fz-btn--danger fz-btn--sm ml-1" onClick={() => void hal(s.id, 'rad')}>{t('Rad etish')}</button>
                </td>
              </tr>
            ))}
          </tbody></table>
        )}
      </section>

      <section className="fz-card p-3" aria-label={t('Faol obunalar')}>
        <h2 className="mb-2 text-[14px] font-semibold text-text">{t('Faol obunalar')}</h2>
        {berilgan.length === 0 ? <p className="text-[12px] text-text-mute">{t('Faol obuna yo‘q.')}</p> : (
          <table className="w-full text-[12px]"><tbody>
            {berilgan.map((o) => (
              <tr key={o.id} className="border-t border-border/60 align-top">
                <td className="p-2 text-text-mute">#{o.id}</td>
                <td className="p-2 text-text">{o.kompaniya ?? o.login ?? '—'}<div className="text-[11px] text-text-mute">{o.daraja}</div></td>
                <td className="p-2 text-text">{o.reja_kod} · {o.davr}{o.orinlar != null ? ` · ${o.band_orinlar ?? 0}/${o.orinlar}` : ''}</td>
                <td className="p-2 text-text-dim">{vaqt(o.boshlandi)} → {vaqt(o.tugaydi)}</td>
                <td className="p-2 text-right"><button type="button" className="fz-btn fz-btn--danger fz-btn--sm" onClick={() => void bekor(o.id)}>{t('Bekor qilish')}</button></td>
              </tr>
            ))}
          </tbody></table>
        )}
      </section>

      <section className="fz-card p-3" aria-label={t('Obuna berish')}>
        <h2 className="mb-2 text-[14px] font-semibold text-text">{t('Obuna berish')}</h2>
        <div className="flex flex-wrap items-end gap-2 text-[12px]">
          <label className="flex flex-col gap-1 text-text-dim">{t('Reja')}
            <select className={kirit} value={rejaKod} onChange={(e) => setRejaKod(e.target.value)} aria-label={t('Reja')}>
              <option value="">—</option>{d.rejalar.map((r) => <option key={r.kod} value={r.kod}>{r.nom} ({r.kod})</option>)}
            </select></label>
          <label className="flex flex-col gap-1 text-text-dim">{t('Kimga')}
            <select className={kirit} value={kim} onChange={(e) => setKim(e.target.value as 'kompaniya' | 'foydalanuvchi')} aria-label={t('Kimga')}>
              <option value="kompaniya">{t('Kompaniya')}</option><option value="foydalanuvchi">{t('Foydalanuvchi')}</option>
            </select></label>
          <label className="flex flex-col gap-1 text-text-dim">{t('Raqami (ID)')}
            <input className={`${kirit} w-24`} inputMode="numeric" value={kimId} onChange={(e) => setKimId(e.target.value)} aria-label={t('Raqami (ID)')} /></label>
          <label className="flex flex-col gap-1 text-text-dim">{t('Davr')}
            <select className={kirit} value={davr} onChange={(e) => setDavr(e.target.value as 'oylik' | 'yillik')} aria-label={t('Davr')}>
              <option value="oylik">{t('Oylik')}</option><option value="yillik">{t('Yillik')}</option>
            </select></label>
          <label className="flex flex-col gap-1 text-text-dim">{t('O‘rinlar')}
            <input className={`${kirit} w-16`} inputMode="numeric" value={orin} onChange={(e) => setOrin(e.target.value)} aria-label={t('O‘rinlar')} /></label>
          <button type="button" className="fz-btn fz-btn--primary" onClick={() => void ber()}>{t('Berish')}</button>
        </div>
      </section>
    </div>
  );
}

export default ObunaPult;
