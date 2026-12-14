import { describe, expect, it } from 'vitest';
import { csvJadval, excelSana, reestrdanQatorlar } from './aosr-generator-reestr';

describe('aosr-generator-reestr', () => {
  it('sarlavhani ACT_ID bo\'yicha topadi, bo\'sh qiymatni yubormaydi', () => {
    const r = reestrdanQatorlar([
      ['Reyestr', '', ''],
      ['ACT_ID', 'STATUS', 'COMM_STATUS', 'ACT_NUMBER', 'Work name', 'START_DATE', 'END_DATE', 'PDF_URL', 'ACT_FILE_URL'],
      ['ACT-1', 'ok', 'Подписано подрядчиком', '17', 'Гидравлическое испытание', '23.09.2025', '', 'https://drive.google.com/a', 'https://x'],
      ['', '', '', '', '', '', '', '', ''],
      ['', 'eski', '', '', 'idsiz qator', '', '', '', ''],
    ]);
    expect(r.sarlavhaQatori).toBe(1);
    expect(r.qatorlar).toEqual([{ act_id: 'ACT-1', comm_status: 'Подписано подрядчиком', act_number: '17', work_name: 'Гидравлическое испытание', start_date: '23.09.2025', pdf_url: 'https://drive.google.com/a' }]);
    expect(r.tashlangan).toBe(1);
    expect(r.ustunlar).not.toContain('status');
  });
  it('ACT_ID ustuni bo\'lmasa — bo\'sh natija', () => {
    expect(reestrdanQatorlar([['A', 'B'], ['1', '2']]).sarlavhaQatori).toBe(-1);
  });
  it('tur faqat ma\'lum qiymatlardan', () => {
    const r = reestrdanQatorlar([['ACT_ID', 'ACT_TYPE'], ['A', 'АУ'], ['B', 'boshqa']]);
    expect(r.qatorlar).toEqual([{ act_id: 'A', tur: 'ustanovka' }, { act_id: 'B' }]);
  });
  it('CSV: nuqtali vergul, qo\'shtirnoq va qator ichidagi ajratgich', () => {
    expect(csvJadval('ACT_ID;WORK_NAME\r\nA;"Монтаж; труб ""Ду50"""\nB;x')).toEqual([['ACT_ID', 'WORK_NAME'], ['A', 'Монтаж; труб "Ду50"'], ['B', 'x']]);
    expect(csvJadval('ACT_ID,ACT_NUMBER\nA,1\n')).toEqual([['ACT_ID', 'ACT_NUMBER'], ['A', '1']]);
  });
  it('Excel kun raqami sanaga', () => {
    expect(excelSana(45923)).toBe('2025-09-23');
    expect(excelSana(0)).toBeNull();
  });
});
