/**
 * Convert column index to letter (0 -> A, 1 -> B, etc.)
 */
export function indexToColumn(index: number): string {
  let col = '';
  let n = index + 1;
  while (n > 0) {
    n--; // Adjust for 1-based indexing
    col = String.fromCharCode(65 + (n % 26)) + col;
    n = Math.floor(n / 26);
  }
  return col;
}

/**
 * Convert column letter to index (A -> 0, B -> 1, etc.)
 */
export function columnToIndex(col: string): number {
  let index = 0;
  for (let i = 0; i < col.length; i++) {
    index = index * 26 + (col.charCodeAt(i) - 64);
  }
  return index - 1;
}

/**
 * Get cell key from row and column
 */
export function getCellKey(row: number, column: number): string {
  return `${row}_${column}`;
}

/**
 * Parse cell reference (A1) to row and column
 */
export function parseCellReference(ref: string): { row: number; column: number } | null {
  const match = ref.match(/^([A-Z]+)(\d+)$/);
  if (!match) return null;
  return {
    column: columnToIndex(match[1]),
    row: parseInt(match[2], 10) - 1,
  };
}

/**
 * Get cell reference from row and column (A1 format)
 */
export function getCellReference(row: number, column: number): string {
  return `${indexToColumn(column)}${row + 1}`;
}

/**
 * Parse range reference (A1:B10) to array of cell positions
 */
export function parseRangeReference(
  ref: string,
  cells: Record<string, any> = {}
): { row: number; column: number }[] {
  const parts = ref.split(':');
  if (parts.length !== 2) {
    const parsed = parseCellReference(ref);
    return parsed ? [parsed] : [];
  }

  const start = parseCellReference(parts[0].trim());
  const end = parseCellReference(parts[1].trim());

  if (!start || !end) return [];

  const result = [];
  for (let row = start.row; row <= end.row; row++) {
    for (let col = start.column; col <= end.column; col++) {
      result.push({ row, column: col });
    }
  }
  return result;
}
