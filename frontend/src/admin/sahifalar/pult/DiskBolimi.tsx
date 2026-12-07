/**
 * Disk sarfi kompaniyalar kesimida (Platforma #907: t2_boshqaruv_disk_sarf_v1 — #889 kvotasi bilan bir xil ta'rif;
 * ikkinchi o'lchov yo'q). Bepul: foydalanuvchiga 100 MB, kompaniyaga jami 300 MB; ortig'i token bilan.
 */
import { t } from '../../../i18n/til';
import { hajmMatni } from '../../../lib/fayl-daraxt';
import type { BDisk } from '../../../api/t2-boshqaruv';

export function DiskBolimi({ d, xato }: { d: BDisk | null; xato: string | null }) {
  if (!d) {
    return (
      <p className="karta p-3 text-[12px] text-text-dim" data-testid="pult-disk">
        <span className="text-text-mute">{t('noma’lum')}</span> — {t('kompaniyalar disk sarfi o‘qilmadi ({x}). Qoida: foydalanuvchiga 100 MB, kompaniyaga jami 300 MB bepul; ortig‘i token bilan.', { x: xato ?? '—' })}
      </p>
    );
  }
  return (
    <div className="fz-table-wrap" data-testid="pult-disk">
      <p className="p-2 text-[12px] text-text-dim">{t('Jami: {b} · {k} ta kompaniya · limitdan ortiq: {o}', { b: hajmMatni(d.jami.bayt), k: d.jami.kompaniya_soni, o: hajmMatni(d.jami.ortiqcha_bayt) })}</p>
      <table className="fz-table" aria-label={t('Disk sarfi kompaniyalar bo‘yicha')}>
        <thead><tr className="text-left text-[11px] uppercase text-text-mute"><th className="p-2">{t('Kompaniya')}</th><th className="p-2 text-right">{t('Ishlatilgan')}</th><th className="p-2">{t('Bepul limit')}</th><th className="p-2 text-right">{t('Ortiqcha')}</th><th className="p-2 text-right">{t('Foydalanuvchi')}</th></tr></thead>
        <tbody>{d.qatorlar.filter((x) => x.bayt > 0).slice(0, 30).map((x) => {
          const f = x.limit_bayt ? Math.min(100, Math.round((x.bayt / x.limit_bayt) * 100)) : null;
          return (
            <tr key={x.kompaniya_id} className="border-t border-border/60">
              <td className="p-2 text-text">{x.nom}</td>
              <td className="p-2 text-right tabular-nums">{hajmMatni(x.bayt)}</td>
              <td className="p-2 text-[12px] text-text-dim">
                {x.limit_bayt == null ? t('noma’lum') : (
                  <span className="flex items-center gap-2">
                    <span className="h-1.5 w-20 overflow-hidden rounded bg-border/40"><span className={`block h-full ${f != null && f >= 90 ? 'bg-danger' : f != null && f >= 80 ? 'bg-warning' : 'bg-accent'}`} style={{ width: `${f ?? 0}%` }} /></span>
                    {hajmMatni(x.limit_bayt)} · {f}%
                  </span>
                )}
              </td>
              <td className={`p-2 text-right tabular-nums ${x.ortiqcha_bayt > 0 ? 'text-warn' : 'text-text-mute'}`}>{x.ortiqcha_bayt > 0 ? hajmMatni(x.ortiqcha_bayt) : '—'}</td>
              <td className="p-2 text-right tabular-nums text-text-dim">{x.foydalanuvchi}</td>
            </tr>
          );
        })}</tbody>
      </table>
      <p className="p-2 text-[11px] text-text-mute">{t('Faqat kompaniya fayllari; shaxsiy (kompaniyasiz) fayllar va foydalanuvchi kesimi bu ro‘yxatda yo‘q. Bo‘sh kompaniyalar ko‘rsatilmaydi.')}</p>
    </div>
  );
}
