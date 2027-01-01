/** O'ylab topilgan loyiha varag'i: chiziqli pardoz vedomosti, PDF va DXF ko'rinishida. Hech qaysi haqiqiy loyihadan olinmagan. */
type Katak = [x0: number, y0: number, x1: number, y1: number, satrlar: string[]];
const X = [60, 110, 300, 370, 560, 630];
const qator = (y0: number, y1: number, k: string[][]): Katak[] => k.map((s, i) => [X[i], y0, X[i + 1], y1, s]);
const KATAKLAR: Katak[] = [
  ...qator(60, 100, [['№', 'помещ.'], ['Потолок'], ['Площадь,', 'м2'], ['Стены или', 'перегородки'], ['Площадь,', 'м2']]),
  ...qator(100, 150, [['1'], ['Штукатурка', 'улучшенная'], ['45,2'], ['Окраска водоэмульсионная,', 'цвет белый'], ['120,5']]),
  ...qator(150, 190, [['2'], ['Штукатурка', 'улучшенная'], ['20'], ['Штукатурка'], ['30', '18']]),
];

/** Eng kichik matnli PDF: bitta shrift, kirill yozuvi ToUnicode orqali. */
export function pardozPdf() {
  const harflar = [...new Set(KATAKLAR.flatMap(k => k[4]).join(''))], kod = new Map(harflar.map((h, i) => [h, i + 33])), hex = (n: number, l: number) => n.toString(16).padStart(l, '0');
  const mazmun = KATAKLAR.map(([x0, y0, x1, y1, s]) => `${x0} ${500 - y1} ${x1 - x0} ${y1 - y0} re S\n` + s.map((m, i) => `BT /F1 8 Tf ${x0 + 4} ${500 - ((y0 + y1) / 2 - (s.length - 1) * 5 + i * 10 + 3)} Td <${[...m].map(h => hex(kod.get(h)!, 2)).join('')}> Tj ET`).join('\n')).join('\n');
  const cmap = `/CIDInit /ProcSet findresource begin 12 dict begin begincmap /CMapName /U def /CMapType 2 def 1 begincodespacerange <00> <FF> endcodespacerange ${harflar.length} beginbfchar ${harflar.map(h => `<${hex(kod.get(h)!, 2)}> <${hex(h.charCodeAt(0), 4)}>`).join(' ')} endbfchar endcmap end end`;
  const oqim = (s: string) => `<< /Length ${s.length} >>\nstream\n${s}\nendstream`;
  const ob = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>', '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 700 500] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>', oqim(mazmun), `<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /FirstChar 33 /LastChar ${32 + harflar.length} /Widths [${harflar.map(() => 500).join(' ')}] /ToUnicode 6 0 R >>`, oqim(cmap)];
  let s = '%PDF-1.4\n'; const joy: number[] = [];
  ob.forEach((o, i) => { joy.push(s.length); s += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const x = s.length;
  s += `xref\n0 ${ob.length + 1}\n0000000000 65535 f \n${joy.map(j => `${String(j).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${ob.length + 1} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF`;
  return { name: 'pardoz-namuna.pdf', mimeType: 'application/pdf', buffer: Buffer.from(s, 'latin1') };
}

export function pardozDxf() {
  const g = (...a: Array<string | number>) => Array.from({ length: a.length / 2 }, (_, i) => `${a[i * 2]}\r\n${a[i * 2 + 1]}`).join('\r\n');
  const ob = KATAKLAR.map(([x0, y0, x1, y1, s]) => [g(0, 'LWPOLYLINE', 8, 0, 90, 4, 70, 1, 10, x0, 20, -y0, 10, x1, 20, -y0, 10, x1, 20, -y1, 10, x0, 20, -y1), g(0, 'MTEXT', 8, 0, 10, (x0 + x1) / 2, 20, -(y0 + y1) / 2, 40, 8, 71, 5, 1, s.join('\\P'))].join('\r\n'));
  return { name: 'pardoz-namuna.dxf', mimeType: 'application/octet-stream', buffer: Buffer.from([g(0, 'SECTION', 2, 'HEADER', 9, '$ACADVER', 1, 'AC1027', 0, 'ENDSEC', 0, 'SECTION', 2, 'ENTITIES'), ...ob, g(0, 'ENDSEC', 0, 'EOF')].join('\r\n'), 'utf8') };
}
