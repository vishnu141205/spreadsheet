import { getCellKey } from './cell-utils';
import { Cell } from '@/types';

/**
 * Parser for formulas in cells
 * Supports: =SUM(range), =AVERAGE(range), cell references, basic arithmetic
 */

export type FormulaValue = number | string | Error;

export function isFormula(value: string): boolean {
  return value.startsWith('=');
}

/**
 * Get numeric value from cell
 */
function getCellNumericValue(
  row: number,
  column: number,
  cells: Record<string, Cell>
): number {
  const key = getCellKey(row, column);
  const cell = cells[key];
  if (!cell) return 0;

  // If cell has a computed rawValue, use it
  if (typeof cell.rawValue === 'number') {
    return cell.rawValue;
  }

  // Try to parse the value as number
  const num = parseFloat(cell.value);
  return isNaN(num) ? 0 : num;
}

/**
 * Parse and evaluate formula
 */
export function evaluateFormula(
  formula: string,
  currentRow: number,
  currentColumn: number,
  cells: Record<string, Cell>
): FormulaValue {
  try {
    if (!formula.startsWith('=')) {
      return formula;
    }

    const expr = formula.substring(1).trim();

    // Handle SUM function
    const sumMatch = expr.match(/^SUM\s*\(\s*([A-Z0-9:]+)\s*\)$/i);
    if (sumMatch) {
      return evaluateSUM(sumMatch[1].trim(), cells);
    }

    // Handle AVERAGE function
    const avgMatch = expr.match(/^AVERAGE\s*\(\s*([A-Z0-9:]+)\s*\)$/i);
    if (avgMatch) {
      return evaluateAVERAGE(avgMatch[1].trim(), cells);
    }

    // Handle COUNT function
    const countMatch = expr.match(/^COUNT\s*\(\s*([A-Z0-9:]+)\s*\)$/i);
    if (countMatch) {
      return evaluateCOUNT(countMatch[1].trim(), cells);
    }

    // Handle basic arithmetic with cell references
    return evaluateArithmetic(expr, currentRow, currentColumn, cells);
  } catch (error) {
    return error instanceof Error ? error : new Error('Formula evaluation failed');
  }
}

/**
 * Evaluate SUM function
 */
function evaluateSUM(rangeRef: string, cells: Record<string, Cell>): number {
  const range = parseRange(rangeRef);
  return range.reduce((sum, { row, column }) => {
    return sum + getCellNumericValue(row, column, cells);
  }, 0);
}

/**
 * Evaluate AVERAGE function
 */
function evaluateAVERAGE(rangeRef: string, cells: Record<string, Cell>): number {
  const range = parseRange(rangeRef);
  if (range.length === 0) return 0;
  const sum = range.reduce((sum, { row, column }) => {
    return sum + getCellNumericValue(row, column, cells);
  }, 0);
  return sum / range.length;
}

/**
 * Evaluate COUNT function
 */
function evaluateCOUNT(rangeRef: string, cells: Record<string, Cell>): number {
  const range = parseRange(rangeRef);
  let count = 0;
  for (const { row, column } of range) {
    const key = getCellKey(row, column);
    const cell = cells[key];
    if (cell && cell.value && cell.value !== '') {
      count++;
    }
  }
  return count;
}

/**
 * Parse range reference (A1:B10 or A1)
 */
function parseRange(
  ref: string
): Array<{ row: number; column: number }> {
  const parts = ref.split(':');

  if (parts.length === 1) {
    const parsed = parseCellRef(parts[0].trim());
    return parsed ? [parsed] : [];
  }

  if (parts.length !== 2) return [];

  const start = parseCellRef(parts[0].trim());
  const end = parseCellRef(parts[1].trim());

  if (!start || !end) return [];

  const result = [];
  const minRow = Math.min(start.row, end.row);
  const maxRow = Math.max(start.row, end.row);
  const minCol = Math.min(start.column, end.column);
  const maxCol = Math.max(start.column, end.column);

  for (let row = minRow; row <= maxRow; row++) {
    for (let col = minCol; col <= maxCol; col++) {
      result.push({ row, column: col });
    }
  }

  return result;
}

/**
 * Parse cell reference like A1
 */
function parseCellRef(ref: string): { row: number; column: number } | null {
  const match = ref.match(/^([A-Z]+)(\d+)$/i);
  if (!match) return null;

  const column = columnToIndex(match[1].toUpperCase());
  const row = parseInt(match[2], 10) - 1;

  return { row, column };
}

/**
 * Convert column letter to index
 */
function columnToIndex(col: string): number {
  let index = 0;
  for (let i = 0; i < col.length; i++) {
    index = index * 26 + (col.charCodeAt(i) - 64);
  }
  return index - 1;
}

/**
 * Evaluate arithmetic expression with cell references
 */
function evaluateArithmetic(
  expr: string,
  currentRow: number,
  currentColumn: number,
  cells: Record<string, Cell>
): number | Error {
  try {
    // Replace cell references with their values
    let sanitized = expr.replace(/([A-Z]\d+)/gi, (match) => {
      const parsed = parseCellRef(match);
      if (!parsed) return '0';
      const value = getCellNumericValue(parsed.row, parsed.column, cells);
      return String(value);
    });

    // Safely evaluate only basic arithmetic
    // Remove any potentially dangerous characters
    if (!/^[\d+\-*/(). ]*$/.test(sanitized)) {
      return new Error('Invalid formula');
    }

    // Use Function constructor for safe evaluation
    // eslint-disable-next-line no-new-func
    const result = new Function('return ' + sanitized)();
    return typeof result === 'number' ? result : 0;
  } catch {
    return new Error('Invalid formula');
  }
}

/**
 * Format formula result for display
 */
export function formatFormulaResult(result: FormulaValue): string {
  if (result instanceof Error) {
    return '#ERROR!';
  }
  if (typeof result === 'number') {
    // Round to 2 decimal places if necessary
    return result % 1 === 0 ? String(result) : result.toFixed(2);
  }
  return String(result);
}

/**
 * Get display value for a cell
 */
export function getCellDisplayValue(
  cell: Cell | undefined,
  cells: Record<string, Cell>,
  row: number,
  column: number
): string {
  if (!cell) return '';

  if (cell.formula && isFormula(cell.formula)) {
    const result = evaluateFormula(cell.formula, row, column, cells);
    return formatFormulaResult(result);
  }

  return cell.value;
}
