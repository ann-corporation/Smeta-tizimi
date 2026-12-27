/**
 * protokol-fayl.ts — laboratoriya fayl biriktirmasa, protokol tizimdagi ma'lumotdan PDF qilib yaratiladi (ekrandagi qog'oz bilan bir xil maydonlar).
 * Matn brauzer shriftida canvas'ga chiziladi (kirill ham chiqadi), so'ng PDF sahifasiga qo'yiladi. Imzo joyi bo'sh qoladi: imzolangan hujjat emas.
 */
import type { PaketMalumot } from '../../admin/laboratoriya/LabPaket';
import { t } from '../../i18n/til';
import { kubStat } from './kub-statistika';

/** Tizim yaratgan faylni yangilashda tanib olish uchun nom boshi. */
export const TIZIM_FAYL_BOSHI = 'protokol-tizim-';

const b = (v: unknown) => (v == null || v === '' ? '—' : String(v));
const NATIJA: Record<string, string> = { mos: 'Mos', mos_emas: 'Mos emas', nomalum: 'Noma‘lum' };

export function protokolSatrlari(p: PaketMalumot): string[] {
  const stat = kubStat(p.kublar.map(String));
  const orta = p.maydon.olchangan_mpa ?? stat?.ortacha;
  return [
    `${t('Sinov protokoli')} № ${b(p.raqam)}`,
    '',
    `${t('Obyekt')}: ${b(p.obyekt)}`,
    `${t('Konstruksiya / qism')}: ${b(p.konstruksiya)}`,
    `АОСР: ${p.aosr ? `№ ${p.aosr}` : '—'}`,
    `${t('Buyurtma bergan (pudratchi)')}: ${b(p.pudratchi)}`,
    `${t('Laboratoriya')}: ${b(p.laboratoriya)}`,
    `${t('Sinov turi')}: ${t(b(p.sinov))}`,
    `${t('Beton markasi / sinfi')}: ${b(p.maydon.marka_sinf)}`,
    `${t('Quyma sanasi')}: ${b(p.maydon.quyma_sana)}`,
    `${t('Sinov (protokol) sanasi')}: ${b(p.sana)}`,
    `${t('Yosh')}: ${p.maydon.yosh_kun ? `${p.maydon.yosh_kun} ${t('kun')}` : '—'}`,
    `${t('Norma')}: ${b(p.standart)}`,
    ...p.kublar.map((v, i) => `${t('Kub')} ${i + 1}: ${v} MPa`),
    `${t('O‘rtacha')}: ${orta == null ? '—' : `${orta} MPa`}`,
    `${t('Eng kichik')}: ${stat ? `${stat.min} MPa` : '—'}`,
    `${t('Variatsiya koeffitsiyenti')}: ${stat?.variatsiya == null ? '—' : `${stat.variatsiya}%`}`,
    `${t('Loyiha talabi')}: ${p.maydon.talab_mpa ? `${p.maydon.talab_mpa} MPa` : '—'}`,
    `${t('Natija')}: ${p.natija ? t(NATIJA[p.natija] ?? p.natija) : '—'}`,
    `${t('Xulosa')}: ${b(p.xulosa)}`,
    '',
    `${t('Laboratoriya mas’uli (F.I.Sh., imzo)')}: ______________________`,
    '',
    `QURAI · qurai.uz — ${t('protokol tizimdagi ma’lumotdan yaratilgan')}`,
  ];
}

/** Brauzerda canvas bo'lmasa null: chaqiruvchi laboratoriyadan fayl so'raydi. */
export async function protokolFayli(p: PaketMalumot): Promise<File | null> {
  const W = 1240, H = 1754, CHET = 90;
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  const c = canvas.getContext('2d');
  if (!c) return null;
  const { jsPDF } = await import('jspdf');
  const pdf = new jsPDF({ unit: 'px', format: [W, H], hotfixes: ['px_scaling'] });
  let y = CHET;
  const tozala = () => { c.fillStyle = '#fff'; c.fillRect(0, 0, W, H); c.fillStyle = '#000'; c.textBaseline = 'top'; y = CHET; };
  const sahifa = () => pdf.addImage(canvas.toDataURL('image/jpeg', 0.85), 'JPEG', 0, 0, W, H);
  const chiz = (matn: string) => {
    if (y > H - CHET - 34) { sahifa(); pdf.addPage([W, H]); tozala(); }
    c.fillText(matn, CHET, y); y += 38;
  };
  tozala();
  protokolSatrlari(p).forEach((satr, i) => {
    c.font = i === 0 ? 'bold 34px sans-serif' : '26px sans-serif';
    let qator = '';
    for (const soz of satr.split(/\s+/)) {
      const yangi = qator ? `${qator} ${soz}` : soz;
      if (qator && c.measureText(yangi).width > W - 2 * CHET) { chiz(qator); qator = soz; } else qator = yangi;
    }
    chiz(qator);
  });
  sahifa();
  const nom = `${TIZIM_FAYL_BOSHI}${p.raqam.trim().replace(/[^\p{L}\p{N}-]+/gu, '_') || 'qoralama'}.pdf`;
  return new File([pdf.output('blob')], nom, { type: 'application/pdf' });
}
