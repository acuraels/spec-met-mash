import { parseExcelCatalog } from '@spec-met-mash/catalog';
import { resolve } from 'node:path';

const sourceFile = process.env.CATALOG_FILE
  ? resolve(process.env.CATALOG_FILE)
  : resolve(process.cwd(), 'public', 'september-price-final.xlsx');

export const catalog = parseExcelCatalog(sourceFile);
