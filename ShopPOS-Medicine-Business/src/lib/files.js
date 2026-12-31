import { toCsv } from '../../core/helpers.mjs';

export async function exportCsv(api, defaultName, columns, rows) {
  const content = `\uFEFF${toCsv(columns, rows)}`;
  return api.saveFile({
    title: 'Export CSV',
    defaultName: defaultName.endsWith('.csv') ? defaultName : `${defaultName}.csv`,
    content,
    filters: [{ name: 'CSV (Excel compatible)', extensions: ['csv'] }]
  });
}
