/**
 * Reys yakuni: qadam vaqtlari va yuklash/yetkazish fotolari; yuk egasiga — omborga kirim va reys narxini obyekt xarajatiga yozish.
 * Hech narsa qayta so'ralmaydi: obyekt, summa, sana serverda buyurtmadan olinadi. Raqam — hujjatlardagi bilan bir xil (ЮТ-<reys>).
 * Server funksiyasi yo'q bo'lsa blok ko'rinmaydi (sahifa avvalgidek ishlaydi).
 */
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { t, tilLocale } from '../../i18n/til';
import { YT_XATO, ytXarajatYoz, ytYakun } from '../../api/t2-yuk-tashish';
import type { ReysYakunMalumot, YakunDalil, YakunPul } from '../../lib/yuk-tashish/yakun';
import { YukPul } from '../yuk-birjasi/yuk-ui';
import { KorishHavola } from '../../umumiy/koruvchi/useKoruvchi';

const vaqt = (iso: string | null) => (iso ? new Date(iso).toLocaleString(tilLocale(), { timeZone: 'Asia/Tashkent', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : null);

function Fotolar({ dalillar, tur, nom }: { dalillar: YakunDalil[]; tur: YakunDalil['tur']; nom: string }) {
  const r = dalillar.filter((d) => d.tur === tur);
  if (r.length === 0) return <span className="text-[12px] text-text-mute">{t('foto yo‘q')}</span>;
  const royxat = r.map((d, i) => ({ url: '/api/yuk-dalil?dalil=' + d.id, nom: `${nom} ${i + 1}` }));
  return (
    <div className="flex flex-wrap gap-2">
      {r.map((d, i) => (
        <KorishHavola key={d.id} url={royxat[i].url} royxat={royxat} target="_blank" rel="noreferrer">
          <img src={'/api/yuk-dalil?dalil=' + d.id} alt={`${nom} ${i + 1}`} loading="lazy" className="h-20 w-20 rounded-lg border border-border object-cover" />
        </KorishHavola>
      ))}
    </div>
  );
}

/** Obyekt xarajati: yozilgan bo'lsa — holati; yozib bo'lmasa — sababi; aks holda bitta tugma. */
function Xarajat({ p, band, onYoz }: { p: YakunPul; band: boolean; onYoz: (tasdiqYetkazish: boolean) => void }) {
  const [tasdiq, setTasdiq] = useState(false);
  if (p.xarajat) return <p>{p.xarajat.bekor ? t('Obyekt xarajati bekor qilingan.') : '✓ ' + t('Obyekt xarajatiga yozilgan (QQS siz).')}</p>;
  const toSiq = !p.obyekt ? t('Buyurtma obyektga bog‘lanmagan — xarajat yozilmaydi.')
    : p.narx_qqs_siz == null ? t('Reys narxi kiritilmagan.')
      : !p.yoza_oladi ? t('Obyekt xarajatiga yozish uchun moliya ruxsati kerak.') : null;
  if (toSiq) return <p className="text-[12px] text-text-mute">{toSiq}</p>;
  return (
    <>
      {p.yetkazish_narx_bor && (
        <label className="flex gap-2 text-[13px]">
          <input type="checkbox" checked={tasdiq} onChange={(e) => setTasdiq(e.target.checked)} />
          {t('Buyurtmada yetkazish narxi ham bor. Bu reys alohida to‘lanadi (transport ikki marta hisoblanmaydi).')}
        </label>
      )}
      <button type="button" className="fz-btn justify-center" disabled={band || (p.yetkazish_narx_bor && !tasdiq)} onClick={() => onYoz(tasdiq)}>{t('Obyekt xarajatiga yozish')}</button>
    </>
  );
}

export function ReysYakunKarta({ d, onYoz, band, xato }: { d: ReysYakunMalumot; onYoz: (tasdiqYetkazish: boolean) => void; band: boolean; xato: string | null }) {
  const yetkazildi = d.holat === 'yetkazildi' || d.holat === 'yopildi';
  const p = d.pul;
  const qadamlar = [
    { nom: t('Qabul qilindi'), v: d.vaqtlar.qabul, foto: null }, { nom: t('Yuklashga keldi'), v: d.vaqtlar.keldi, foto: null },
    { nom: t('Yuklandi'), v: d.vaqtlar.yuklandi, foto: 'yuklash' as const }, { nom: t('Yetkazildi'), v: d.vaqtlar.yetkazildi, foto: 'yetkazish' as const },
  ];
  return (
    <section className="grid gap-3 rounded-xl border border-border p-3" aria-label={t('Reys yakuni')}>
      <h2 className="text-[15px] font-semibold">{t('Reys yakuni')} · ЮТ-{d.bron_id}</h2>
      <ul className="grid gap-2">
        {qadamlar.map((q) => (
          <li key={q.nom} className="grid gap-1 text-[14px]">
            <div className="flex justify-between gap-2"><span>{q.nom}</span><span className="text-text-mute">{vaqt(q.v) ?? '—'}</span></div>
            {q.foto && q.v && <Fotolar dalillar={d.dalillar} tur={q.foto} nom={q.nom} />}
          </li>
        ))}
      </ul>
      {p && yetkazildi && (
        <div className="grid gap-2 border-t border-border pt-3 text-[14px]">
          {p.buyurtma_id != null && (p.buyurtma_holat === 'topshirildi'
            ? <Link className="fz-btn fz-btn--primary justify-center" to={'/admin/logistika?qabul=' + p.buyurtma_id}>{t('Omborga qabul qilish')}</Link>
            : p.buyurtma_holat === 'qabul_qilindi_yakuniy'
              ? <p>✓ {t('Buyurtma qabul qilingan')}</p>
              : <Link className="underline" to="/admin/logistika">{t('Buyurtma holatini ko‘rish')}</Link>)}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>{t('Reys narxi')}{p.obyekt ? ` · ${p.obyekt.nom}` : ''}</span>
            <YukPul qqsSiz={p.narx_qqs_siz} foiz={p.qqs_foiz} />
          </div>
          <Xarajat p={p} band={band} onYoz={onYoz} />
          {xato && <p role="alert" className="text-[13px]">{t(YT_XATO[xato] ?? 'Saqlanmadi. Qayta urining.')}</p>}
        </div>
      )}
    </section>
  );
}

export default function ReysYakun({ bronId, yangilash }: { bronId: number; yangilash?: string }) {
  const [d, setD] = useState<ReysYakunMalumot | null>(null);
  const [band, setBand] = useState(false);
  const [xato, setXato] = useState<string | null>(null);
  const yukla = useCallback(async () => { const r = await ytYakun(bronId); if (r.ok) setD(r.natija); }, [bronId]);
  useEffect(() => { void yukla(); }, [yukla, yangilash]);
  if (!d || d.bron_id !== bronId) return null;
  const yoz = async (tasdiqYetkazish: boolean) => {
    if (!d.pul) return;
    setBand(true); setXato(null);
    const r = await ytXarajatYoz(d.pul.kompaniya_id, bronId, tasdiqYetkazish);
    if (!r.ok) setXato(r.code);
    await yukla();
    setBand(false);
  };
  return <ReysYakunKarta d={d} onYoz={(x) => void yoz(x)} band={band} xato={xato} />;
}
