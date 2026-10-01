import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import * as XLSX from 'xlsx';

const inputArgument = process.argv.slice(2).find((argument) => !argument.startsWith('--'));
const inputPath = resolve(inputArgument ?? 'frontend/public/september-price-final.xlsx');
const includeAllRows = process.argv.includes('--all');
const outlineOnly = process.argv.includes('--outline');
const workbook = XLSX.read(readFileSync(inputPath), { cellDates: true });

const summary = workbook.SheetNames.map((name) => {
  const sheet = workbook.Sheets[name];
  const rows = XLSX.utils.sheet_to_json(sheet, {
    header: 1,
    defval: null,
    raw: false,
  });

  return {
    name,
    range: sheet['!ref'],
    rowCount: rows.length,
    preview: outlineOnly
      ? rows
          .map((row, index) => ({ row: index + 1, values: row }))
          .filter(({ values }) => /колич|цена за/i.test(String(values[1] ?? '')))
      : includeAllRows
        ? rows
        : rows.slice(0, 50),
  };
});

console.log(JSON.stringify(summary, null, 2));
