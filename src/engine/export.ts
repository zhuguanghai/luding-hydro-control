// 业务报表导出统一工具：中文字段、明确单位、北京时间时标、UTF-8 BOM（Excel 直接打开不乱码）
export function exportCsv(
  filename: string,
  title: string,
  headers: string[],
  rows: (string | number)[][],
  note = '',
) {
  const esc = (x: string | number) => `"${String(x).replaceAll('"', '""')}"`;
  const now = new Date().toLocaleString('zh-CN', { hour12: false }).replaceAll('/', '-');
  const lines = [
    esc(title),
    esc(`导出入口：泸定水电站智慧化上下游水情控制系统 · 导出时间（北京时间）：${now}`),
    ...(note ? [esc(note)] : []),
    headers.map(esc).join(','),
    ...rows.map((r) => r.map(esc).join(',')),
  ];
  // ﻿ 保证 Excel 识别 UTF-8 中文
  const csv = '﻿' + lines.join('\r\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
