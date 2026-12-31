import { describe, expect, it } from 'vitest';
import { ogohMatni, qismSababi, TEKSHIRILMADI_MATN } from './matn';
import type { F2Ogoh, ShartnomaQism } from '../../api/t2-korrektirovka';

/* Hamma ma'lumot o'ylab topilgan. */
const q = (x: Partial<ShartnomaQism>): ShartnomaQism => ({ tur: 'shartnoma', id: 1, shartnoma_id: 1, raqam: 'T-1', sana: '2026-01-10', jami_nds_bilan: null, izoh: null, olindi: false, joriy: false, mos: true, ...x });
const sh = (x: Partial<Extract<F2Ogoh, { kod: 'SHARTNOMA_SUMMASI' }>> = {}): F2Ogoh => ({
  kod: 'SHARTNOMA_SUMMASI', kiritilgan_qqs_bilan: 1000, f2_jami_qqs_bilan: 1300, shu_f2_qqs_bilan: 200, farq_qqs_bilan: 300, obyekt_soni: 1, shartnoma_id: 1, jami_nds_bilan: 1000, boshqa_soni: 0, boshqa_nds_bilan: null,
  qismlar: [q({ izoh: 'boshqa yil alohida' }), q({ tur: 'ds', id: 5, raqam: '2', jami_nds_bilan: 1000, olindi: true, joriy: true })], ...x,
});

describe('F-2 ogohlantirish matni', () => {
  it('shartnoma: «oshdi» deb hukm qilmaydi, boshqa qism bo‘lishi mumkinligini aytadi', () => {
    const m = ogohMatni(sh());
    expect(m.sarlavha).toContain('kiritilgan shartnoma summasidan');
    expect(`${m.sarlavha} ${m.matn} ${m.qadam}`).not.toMatch(/limit|chegara(si)? oshdi|oshib ketdi/i);
    expect(m.qadam).toContain('kiritilmagan bo‘lishi mumkin');
    expect(m.matn.replace(/\s/g, ' ')).toContain('1 300 so‘m'); expect(m.qismlar).toHaveLength(2);
  });
  it('shartnoma: boshqa shartnoma bilan yetsa, buni aytadi; yetmasa qism kiritishni so‘raydi', () => {
    expect(ogohMatni(sh({ boshqa_soni: 1, boshqa_nds_bilan: 400 })).qadam).toContain('birgalikda yetadi');
    expect(ogohMatni(sh({ boshqa_soni: 1, boshqa_nds_bilan: 100 })).qadam).toContain('kiritilmagan bo‘lishi mumkin');
    expect(ogohMatni(sh({ obyekt_soni: 3 })).matn).toContain('3 ta obyekti');
  });
  it('qism sababi: olindi, almashgan, summasiz, boshqa shartnoma, subpudrat', () => {
    expect(qismSababi(q({ olindi: true, joriy: true, jami_nds_bilan: 5 }))).toBe('hisobga olindi');
    expect(qismSababi(q({ jami_nds_bilan: 5 }))).toContain('almashgan');
    expect(qismSababi(q({}))).toBe('summasi yo‘q');
    expect(qismSababi(q({ tur: 'boshqa_shartnoma', jami_nds_bilan: 5, joriy: true }))).toContain('boshqa shartnoma');
    expect(qismSababi(q({ tur: 'boshqa_shartnoma', jami_nds_bilan: 5, joriy: true, mos: false }))).toContain('buyurtmachi shartnomasi emas');
  });
  it('bo‘lim: ustama va ekspertiza raqami manbasi bilan', () => {
    const u = ogohMatni({ kod: 'BOLIM_USTAMA', bolim_qator_id: 1, bolim: 'A', turi: 'svod', ustamasiz: 100, ustamali: 130, ustama: 30, manba: { fayl: 'svod.xlsx', varaq: 'свод', katak: 'O20' }, sabab: null });
    expect(u.manba).toBe('svod.xlsx, свод, O20'); expect(u.matn).toContain('130'); expect(u.matn).toContain('yakuniy');
    expect(ogohMatni({ kod: 'BOLIM_USTAMA', bolim_qator_id: 1, bolim: 'A', turi: 'ustamasiz', ustamasiz: 100, ustamali: 130, ustama: 30, manba: { hujjat: 'xat' }, sabab: null })).toMatchObject({ manba: 'xat' });
    expect(ogohMatni({ kod: 'BOLIM_EKSPERTIZA', bolim_qator_id: 1, bolim: 'A', chegara_qqs_bilan: 100, f2_jami_qqs_bilan: 150, farq_qqs_bilan: 50, manba: null }).matn).toContain('50 so‘m');
    expect(ogohMatni({ kod: 'BOLIM_OLDINGI_F2', bolim_qator_id: 1, bolim: 'A', aktlar: [{ akt_id: 9, raqam: '30', oy: '2026-03-01', bolim_qqs_bilan: 1 }] }).matn).toContain('30 (2026-03)');
  });
  it('kelishuvsiz ish: soni, summasi, kutilayotgani', () => {
    const m = ogohMatni({ kod: 'KELISHUVSIZ_ISH', soni: 3, yangi_soni: 2, oshgan_soni: 1, kutilmoqda_soni: 1, yangi_qqs_bilan: 500, qatorlar: [] });
    expect(m.matn).toContain('2 ta ish smetada yo‘q (500 so‘m, QQS bilan)'); expect(m.matn).toContain('1 ta ishning hajmi'); expect(m.matn).toContain('1 tasi korrektirovkada');
    expect(ogohMatni({ kod: 'KELISHUVSIZ_ISH', soni: 1, yangi_soni: 1, oshgan_soni: 0, kutilmoqda_soni: 0, yangi_qqs_bilan: null, qatorlar: [] }).matn).toBe('1 ta ish smetada yo‘q.');
  });
  it('tekshirilmadi: sababi aytiladi', () => { expect(TEKSHIRILMADI_MATN('SHARTNOMA_SUMMASI', 'SHARTNOMA_SUMMA_YOQ')).toContain('summa kiritilmagan'); expect(TEKSHIRILMADI_MATN('QATOR_YOQ')).toBeNull(); });
});
