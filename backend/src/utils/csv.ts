const formulaPrefix = /^[\u0000-\u0020\u00a0\ufeff]*[=+\-@]/u;

export function escapeCsvCell(value: unknown): string {
  let text = String(value ?? '');
  if (typeof value === 'string' && (formulaPrefix.test(text) || /^[\t\r\n]/u.test(text))) {
    text = `'${text}`;
  }
  return `"${text.replaceAll('"', '""')}"`;
}
