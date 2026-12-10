import { AcquisitionSearchEntry } from '../api/acquisitionsSearch';
import { parseAcquisitionQuantity } from '../AcquisitionScreen/quotaUtils';

const detectDelimiter = (input: string): ',' | '\t' => {
  return input.includes('\t') ? '\t' : ',';
};

const cleanCell = (value: string): string => value.trim();

const parseDelimitedRows = (input: string, delimiter: ',' | '\t'): string[][] => {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let index = 0; index < input.length; index += 1) {
    const char = input[index];
    const nextChar = input[index + 1];

    if (char === '"') {
      if (inQuotes && nextChar === '"') {
        cell += '"';
        index += 1;
      } else {
        inQuotes = !inQuotes;
      }
      continue;
    }

    if (char === delimiter && !inQuotes) {
      row.push(cell);
      cell = '';
      continue;
    }

    if ((char === '\n' || char === '\r') && !inQuotes) {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';

      if (char === '\r' && nextChar === '\n') {
        index += 1;
      }
      continue;
    }

    cell += char;
  }

  row.push(cell);
  rows.push(row);

  return rows;
};

const mapCellsToEntry = (
  cells: string[],
  delimiter: ',' | '\t',
): AcquisitionSearchEntry | null => {
  const cleanedCells = cells.map(cleanCell);
  if (cleanedCells.every((cell) => cell.length === 0)) {
    return null;
  }
  if (cleanedCells[0]?.replace(/^\uFEFF/, '').toLowerCase() === 'isbn' &&
    cleanedCells[1]?.toLowerCase() === 'author' &&
    cleanedCells[2]?.toLowerCase() === 'title') return null;

  let isbn = '';
  let author = '';
  let title = '';
  let qty: number | undefined = undefined;

  if (cleanedCells.length >= 4) {
    const lastCell = cleanedCells[cleanedCells.length - 1];
    qty = parseAcquisitionQuantity(lastCell) ?? Number.NaN;
    isbn = cleanedCells[0] || '';
    author = cleanedCells[1] || '';
    const titleSeparator = delimiter === '\t' ? ' ' : ',';
    title = cleanedCells.slice(2, cleanedCells.length - 1).join(titleSeparator).trim();
  } else {
    const [first = '', second = '', ...rest] = cleanedCells;
    isbn = first;
    author = second;
    const titleSeparator = delimiter === '\t' ? ' ' : ',';
    title = rest.join(titleSeparator).trim();
  }

  const entry: AcquisitionSearchEntry = {
    isbn: isbn || undefined,
    author: author || undefined,
    title: title || undefined,
    qty: qty ?? 1,
  };

  return entry.isbn || entry.author || entry.title ? entry : null;
};

/**
 * Parses bulk-pasted rows into search entries. Supports single-column ISBN
 * lists, spreadsheet-style tab-separated rows, and CSV rows with quoted fields.
 */
export const parseEntryLines = (input: string): AcquisitionSearchEntry[] => {
  const delimiter = detectDelimiter(input);
  return parseDelimitedRows(input, delimiter)
    .map((cells) => mapCellsToEntry(cells, delimiter))
    .filter((entry): entry is AcquisitionSearchEntry => entry !== null);
};
