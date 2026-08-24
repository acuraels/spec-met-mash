import { parseExcelCatalog } from '@spec-met-mash/catalog';
import { resolve } from 'node:path';

export const catalog = parseExcelCatalog(resolve(process.cwd(), 'public', 'price-august.xls'));
