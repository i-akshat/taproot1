/** Spreadsheet-safe CSV. Formula markers remain inert even when preceded by whitespace. */
const cell = (value) => {
  let text = value == null ? '' : String(value);
  if (/^\s*[=+\-@]/u.test(text) && !/^\s*-?\d+(\.\d+)?\s*$/u.test(text)) text = `'${text}`;
  return /[",\n\r]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
};

export function toCsv(headers, rows) {
  return [headers, ...rows].map((row) => row.map(cell).join(',')).join('\r\n') + '\r\n';
}

/** Browser-only: saves text as a file. The BOM keeps Devanagari readable when opened in Excel. */
export function downloadCsv(filename, text) {
  const url = URL.createObjectURL(new Blob(['\uFEFF', text], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
