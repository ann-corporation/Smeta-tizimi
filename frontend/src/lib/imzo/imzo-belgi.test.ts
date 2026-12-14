import { describe, expect, it } from 'vitest';
import { imzoMatniRu, imzoYorligi, imzolanganMi, tasdiqlanmaganMi } from './imzo-belgi';

describe('imzo belgilari', () => {
  it('imzosiz hujjatda yorliq ham, chop matni ham yo‘q (eksport o‘zgarmaydi)', () => {
    expect(imzoYorligi({ holat: 'qoralama' })).toBeNull();
    expect(imzoMatniRu({ holat: 'faol', imzo_vaqti: null })).toBeNull();
    expect(imzolanganMi({})).toBe(false);
  });
  it('hisob orqali imzo — tasdiqlangan', () => {
    const x = { holat: 'imzolangan', imzo_vaqti: '2027-02-12T10:00:00Z', imzo_usul: 'hisob' };
    expect(imzoYorligi(x)).toBe('Imzolangan'); expect(tasdiqlanmaganMi(x)).toBe(false);
    expect(imzoMatniRu(x)).toMatch(/^Подписан /);
  });
  it('havola orqali imzo — tasdiqlanmagan, hujjatda ham shunday chiqadi', () => {
    const x = { holat: 'imzolangan', imzo_vaqti: '2027-02-12T10:00:00Z', imzo_usul: 'havola' };
    expect(imzoYorligi(x)).toBe('Havola orqali imzolangan, tasdiqlanmagan'); expect(tasdiqlanmaganMi(x)).toBe(true);
    expect(imzoMatniRu(x)).toContain('не подтверждён');
  });
});
