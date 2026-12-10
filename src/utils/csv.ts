/** Download rows as a spreadsheet file. */
export function downloadCsv(filename: string, header: string[], rows: Array<Array<string | number>>) {
  const cell = (value: string | number) => {
    let text = String(value);
    // Spreadsheets run text starting with these as formulas, and names are typed by the public.
    if (typeof value === 'string' && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
    return `"${text.replace(/"/g, '""')}"`;
  };
  const body = [header, ...rows].map((row) => row.map(cell).join(',')).join('\r\n');
  // The leading mark makes Excel read the file as UTF-8.
  const url = URL.createObjectURL(new Blob([`﻿${body}`], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
