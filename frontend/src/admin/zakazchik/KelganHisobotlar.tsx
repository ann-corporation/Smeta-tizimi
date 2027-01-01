/**
 * Buyurtmachi: pudratchi yuborgan kunlik hisobotlar (t2_tomon_kunlik_hisobot_v1). Faqat o'qish. Ism, brigada nomi, qo'lda yozilgan ish nomi, kelmaganlik sababi, narx va ichki izoh serverdan kelmaydi.
 * Hech narsa yuborilmagan yoki server hali yangilanmagan bo'lsa blok chizilmaydi; o'qib bo'lmasa sababi aytiladi (jim yo'qolmaydi).
 */
import { useEffect, useState } from 'react';
import { t } from '../../i18n/til';
import { kelganHisobotlarOl, kodMatni, type KelganHisobot } from '../../api/t2-maydon';
import { bugunToshkent } from '../../lib/aosr-sana';

const son = (v: number | null | undefined) => (v == null ? '—' : Number(v).toLocaleString('ru-RU', { maximumFractionDigits: 3 }));
const TEXNIKA_TUR: Record<string, string> = { yuk: 'Yuk mashinasi', samosval: 'Samosval', beton_mikser: 'Beton mikser', kran: 'Kran', ekskavator: 'Ekskavator', yuklagich: 'Yuklagich', buldozer: 'Buldozer', avtobus: 'Avtobus', yengil: 'Yengil mashina' };
const kun = (iso: string) => iso.split('-').reverse().join('.');

export default function KelganHisobotlar({ kompaniyaId, obyektId }: { kompaniyaId: number; obyektId: number }) {
  const [oy, setOy] = useState(() => bugunToshkent().slice(0, 7));
  const [r, setR] = useState<{ ok: true; qatorlar: KelganHisobot[] } | { ok: false; code: string } | null>(null);
  const [almashdi, setAlmashdi] = useState(false);
  useEffect(() => {
    let tirik = true; setR(null);
    void kelganHisobotlarOl(kompaniyaId, oy).then((x) => { if (tirik) setR(x.ok ? { ok: true, qatorlar: x.hisobotlar.filter((h) => h.obyekt_id === obyektId) } : { ok: false, code: x.code }); });
    return () => { tirik = false; };
  }, [kompaniyaId, obyektId, oy]);
  if (!almashdi && (!r || (r.ok ? r.qatorlar.length === 0 : r.code === 'FUNKSIYA_YOQ'))) return null;
  return (
    <section className="fz-panel" aria-label={t('Kunlik hisobotlar')}>
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="m-0 flex-1 text-[14px] font-semibold">{t('Kunlik hisobotlar')}</h3>
        <input type="month" className="input h-9 px-2 text-[13px]" aria-label={t('Oy')} value={oy} onChange={(e) => { if (/^\d{4}-\d{2}$/.test(e.target.value)) { setAlmashdi(true); setOy(e.target.value); } }} />
      </div>
      {!r && <p aria-busy="true" className="text-[13px] text-text-mute">{t('Yuklanmoqda…')}</p>}
      {r && !r.ok && <p role="alert" className="text-[13px] text-warn">{t('Hisobotlar o‘qilmadi: {s}', { s: t(kodMatni(r.code)) })}</p>}
      {r?.ok && r.qatorlar.length === 0 && <p className="text-[13px] text-text-dim">{t('Bu oyda hisobot yuborilmagan.')}</p>}
      {r?.ok && r.qatorlar.map((h) => (
        <details key={h.id} className="mt-2 rounded border border-border px-3 py-2 text-[13px]" data-testid="kelgan-hisobot">
          <summary className="min-h-[40px] cursor-pointer py-2"><b>{kun(h.sana)}</b> · № {h.raqam}{h.versiya > 1 ? ` (${t('tahrir')} ${h.versiya})` : ''} · {t('{n} ta ish', { n: h.ishlar.length })}{h.odam_soni != null ? ` · ${t('{n} kishi', { n: h.odam_soni })}` : ''}</summary>
          {h.ishlar.length > 0 && <ul className="m-0 list-none p-0">{h.ishlar.map((x, i) => <li key={i} className="flex gap-2 border-t border-border py-1"><span className="flex-1">{x.kod ? <span className="text-text-mute">{x.kod} </span> : null}{x.nom ?? t('Smetada yo‘q ish')}</span><b className="whitespace-nowrap">{son(x.hajm)} {x.birlik ?? ''}</b></li>)}</ul>}
          <div className="border-t border-border pt-1">{t('Odamlar')}: {h.odam_soni == null ? t('tabel to‘ldirilmagan') : <><b>{h.odam_soni}</b> ({son(h.odam_soat)} {t('odam-soat')}){h.brigadalar.map((b) => ` · ${t('{n}-brigada', { n: b.tartib })}: ${b.soni}`).join('')}</>}</div>
          {h.texnika.length > 0 && <div>{t('Texnika')}: {h.texnika.map((x) => `${t(TEXNIKA_TUR[x.tur] ?? 'Boshqa texnika')}${x.soat != null ? ` ${son(x.soat)} ${t('soat')}` : ''}${x.reys != null ? ` ${son(x.reys)} ${t('reys')}` : ''}`).join(', ')}</div>}
          {h.prostoy_soat != null && <div>{t('To‘xtalish')}: {son(h.prostoy_soat)} {t('soat')}</div>}
          {h.foto_soni != null && <div>{t('Foto')}: {h.foto_soni}</div>}
        </details>
      ))}
    </section>
  );
}
