import { useEffect, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { t } from '../../i18n/til';
import { partiyaIziOl, partiyaMateriallarOl, type PartiyaIzi, type PartiyaMaterial } from '../../api/t2-sklad-mjsh';

/**
 * Partiya izi (egasi 2026-12-13: «1 dona mix ham yo'qolmasin — qaysi rigel opalubkasiga qoqilgani izi bo'lsin»).
 * Material tanlanadi -> har chiqim: qaysi smeta ishiga ketgani, kim imzolagani, qaysi kirim partiyasidan (FIFO) olingani;
 * har kirim: buyurtma/zayavka, markaziy ombor va yetkazuvchi, MJSh qabul qilgan haqiqiy miqdor.
 * Kirim-chiqim juftlashuvi FIFO bo'yicha — taxmin ekani ochiq aytiladi («aniq» faqat bitta partiyadan bo'lsa).
 */
const fmt = (x: number | null | undefined) => (x == null || !Number.isFinite(x) ? '—' : x.toLocaleString('ru-RU', { maximumFractionDigits: 3 }));

export function M29PartiyaIzi({ kompaniyaId, obyektId }: { kompaniyaId: number; obyektId: number }) {
  const [royxat, setRoyxat] = useState<PartiyaMaterial[] | null | undefined>(undefined);
  const [tanlangan, setTanlangan] = useState<string | null>(null);
  const [izi, setIzi] = useState<PartiyaIzi | null | undefined>(undefined);
  const [qidir, setQidir] = useState('');

  useEffect(() => {
    let faol = true;
    setRoyxat(undefined); setTanlangan(null);
    void partiyaMateriallarOl({ kompaniyaId, obyektId }).then((r) => { if (faol) setRoyxat(r.ok ? r.natija : null); });
    return () => { faol = false; };
  }, [kompaniyaId, obyektId]);
  useEffect(() => {
    if (!tanlangan) return;
    let faol = true;
    setIzi(undefined);
    void partiyaIziOl({ kompaniyaId, obyektId, nomi: tanlangan }).then((r) => { if (faol) setIzi(r.ok ? r.natija : null); });
    return () => { faol = false; };
  }, [kompaniyaId, obyektId, tanlangan]);

  if (royxat === undefined) return <p className="text-text-mute">…</p>;
  if (royxat === null) return <p className="text-text-mute">{t('Partiya izi o‘qilmadi.')}</p>;
  if (!royxat.length) return <p className="text-text-mute">{t('Bu obyektda kirim yoki chiqim yo‘q.')}</p>;

  if (!tanlangan) {
    const q = qidir.trim().toLowerCase();
    const korinadi = q ? royxat.filter((m) => [m.nomi, ...(m.variantlar ?? [])].some((n) => n.toLowerCase().includes(q))) : royxat;
    return (
      <div className="space-y-2">
        <input type="search" aria-label={t('Material qidirish')} placeholder={t('Material qidirish')} value={qidir} onChange={(e) => setQidir(e.target.value)} className="h-8 w-full px-2" />
        <div className="fz-table-wrap max-h-[45vh]">
          <table className="fz-table">
            <thead><tr><th>{t('Material')}</th><th className="fz-c-num">{t('Kirim')}</th><th className="fz-c-num">{t('Chiqim')}</th><th /></tr></thead>
            <tbody>
              {korinadi.slice(0, 200).map((m) => (
                <tr key={m.nomi + '|' + m.birligi}>
                  <td>{m.nomi}
                    {m.variantlar && m.variantlar.length > 1 && (
                      <div className="text-text-mute text-[11px]">{t('Boshqa yozilishi: {v}', { v: m.variantlar.filter((v) => v !== m.nomi).join(', ') })}</div>
                    )}
                  </td>
                  <td className="fz-c-num">{fmt(m.kirim)} {m.birligi ?? ''}</td>
                  <td className="fz-c-num">{fmt(m.chiqim)} {m.birligi ?? ''}</td>
                  <td className="text-right"><button type="button" className="fz-btn fz-btn--sm" onClick={() => setTanlangan(m.nomi)}>{t('Izi')}</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <button type="button" className="fz-btn fz-btn--sm" onClick={() => setTanlangan(null)}><ArrowLeft />{t('Orqaga')}</button>
        <span className="font-medium">{tanlangan}</span>
      </div>
      {izi === undefined && <p className="text-text-mute">…</p>}
      {izi === null && <p className="text-text-mute">{t('Partiya izi o‘qilmadi.')}</p>}
      {izi && <IziJadval izi={izi} />}
    </div>
  );
}

function IziJadval({ izi }: { izi: PartiyaIzi }) {
  const kirimNomi = new Map(izi.kirimlar.map((k, i) => [k.harakat_id, t('{n}-partiya', { n: i + 1 }) + ' · ' + String(k.sana).slice(0, 10)]));
  return (
    <div className="space-y-3">
      <p className="text-text-dim text-[12px]">{t('Chiqim qaysi partiyadan olingani FIFO bo‘yicha (avval kelgan — avval ketadi) hisoblangan; bitta partiyadan bo‘lsa «aniq».')}
        {izi.kesildi ? ' ' + t('Harakatlar ko‘p — oxirgi 1000 tasi ko‘rsatildi.') : ''}</p>
      {izi.variantlar.length > 1 && (
        <p className="text-text-dim text-[12px]">{t('Ombor qoldig‘idagi kabi bitta material deb olindi: {v}', { v: izi.variantlar.join(', ') })}</p>
      )}
      <div className="font-medium">{t('Qayerdan keldi')}</div>
      <div className="fz-table-wrap max-h-[40vh]">
        <table className="fz-table">
          <thead><tr><th>{t('Partiya')}</th><th className="fz-c-num">{t('Miqdor')}</th><th>{t('Manba')}</th><th>{t('Qabul')}</th><th className="fz-c-num">{t('Qolgan')}</th></tr></thead>
          <tbody>
            {izi.kirimlar.map((k) => {
              const yetkazuvchi = k.markaz_kirimlar?.map((m) => m.postavshik).filter(Boolean).join(', ') || k.postavshik || '—';
              const manba = [
                k.zayavka_id ? t('zayavka №{n}', { n: k.zayavka_id }) : null,
                k.buyurtma_id ? t('buyurtma №{n}', { n: k.buyurtma_id }) : null,
                k.markaziy_sklad_id ? t('markaziy ombor №{n}', { n: k.markaziy_sklad_id }) : null,
                yetkazuvchi,
              ].filter(Boolean).join(' · ');
              return (
                <tr key={k.harakat_id}>
                  <td>{kirimNomi.get(k.harakat_id)}</td>
                  <td className="fz-c-num">{fmt(k.miqdor)} {k.birligi ?? ''}</td>
                  <td>{manba}</td>
                  <td>{k.qabul ? t('{ism}: {x} sanadi', { ism: k.qabul.ism ?? '—', x: fmt(k.qabul.haqiqiy) }) + (k.qabul.farq ? ' (' + t('farq {x}', { x: fmt(k.qabul.farq) }) + ')' : '') : <span className="text-text-mute">{t('tasdiqlanmagan')}</span>}</td>
                  <td className="fz-c-num">{fmt(k.qolgan)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="font-medium">{t('Qayerga ketdi')}</div>
      <div className="fz-table-wrap max-h-[40vh]">
        <table className="fz-table">
          <thead><tr><th>{t('Sana')}</th><th className="fz-c-num">{t('Miqdor')}</th><th>{t('Smeta ishi')}</th><th>{t('Partiyadan')}</th><th>{t('Imzolar')}</th></tr></thead>
          <tbody>
            {izi.chiqimlar.map((c) => {
              const ishlar = c.smeta.map((s) => [s.ish_kod, s.ish_nom].filter(Boolean).join(' ') || s.nom || '—');
              const partiya = c.partiyalar.map((p) => `${kirimNomi.get(p.kirim_id) ?? '—'}: ${fmt(p.miqdor)}`).join('; ');
              const sp = c.spisaniya;
              const imzo = sp ? [sp.pto_kim ? t('PTO') : null, sp.mjsh_kim ? t('MJSh') : null, sp.bugalter_kim ? t('Bugalter') : null].filter(Boolean).join(' ✓ ') : null;
              return (
                <tr key={c.harakat_id}>
                  <td className="whitespace-nowrap">{String(c.sana).slice(0, 10)}</td>
                  <td className="fz-c-num">{fmt(c.miqdor)} {c.birligi ?? ''}</td>
                  <td>{ishlar.length ? ishlar.join('; ') : <span className="text-text-mute">{t('bog‘lanmagan')}</span>}</td>
                  <td>{partiya || <span className="text-text-mute">{t('kirimsiz')}</span>}{c.kirimsiz > 1e-9 && partiya ? ' · ' + t('{x} kirimsiz', { x: fmt(c.kirimsiz) }) : ''}{c.aniq && partiya ? ' · ' + t('aniq') : ''}</td>
                  <td>{imzo ? imzo + ' ✓' : <span className="text-text-mute">{t('zanjirsiz')}</span>}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
