import { describe, expect, it } from 'vitest';
import { QOBIQ_REESTR } from '../reestr';
import { SOZLAMA_GURUH, guruhla, sozlamaIkon } from './guruhlar';

describe('sozlama guruhlari', () => {
  it('reestrdagi HAR bo‘lim aynan bitta guruhda (yo‘qolmaydi, takrorlanmaydi)', () => {
    for (const q of QOBIQ_REESTR.sozlama.qatlamlar) {
      const bolimlar = QOBIQ_REESTR.sozlama.bolimlar.filter((b) => b.qatlam === q.kod);
      const chiqish = guruhla(q.kod, bolimlar).flatMap((g) => g.bolimlar.map((b) => b.kod));
      expect([...chiqish].sort()).toEqual(bolimlar.map((b) => b.kod).sort());
    }
  });
  it('guruh ro‘yxatida reestrda yo‘q kod qolmagan, «Boshqa» guruhi kerak emas', () => {
    for (const q of QOBIQ_REESTR.sozlama.qatlamlar) {
      const kodlar = new Set(QOBIQ_REESTR.sozlama.bolimlar.filter((b) => b.qatlam === q.kod).map((b) => b.kod));
      for (const g of SOZLAMA_GURUH[q.kod]) for (const k of g.kodlar) expect(kodlar.has(k), `${q.kod}.${k}`).toBe(true);
      expect(guruhla(q.kod, [...kodlar].map((kod) => ({ kod }))).some((g) => g.nom === 'Boshqa')).toBe(false);
    }
  });
  it('guruhsiz bo‘lim «Boshqa» ga tushadi va har bo‘limning belgisi bor', () => {
    expect(guruhla('men', [{ kod: 'profil' }, { kod: 'yangi' }]).map((g) => g.nom)).toEqual(['Hisob', 'Boshqa']);
    for (const b of QOBIQ_REESTR.sozlama.bolimlar) expect(sozlamaIkon(b.qatlam, b.kod)).toBeTruthy();
  });
});