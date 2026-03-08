'use client';

import { useState, useRef, useEffect, memo } from 'react';
import { Cell } from '@/types';
import { getCellDisplayValue } from '@/lib/formula-parser';
import { getCellReference } from '@/lib/cell-utils';

interface GridCellProps {
  row: number;
  column: number;
  cell: Cell | undefined;
  allCells: Record<string, Cell>;
  onUpdate: (value: string, formula?: string) => void;
  onFormatUpdate: (formatting: { color?: string; bold?: boolean; italic?: boolean }) => void;
  isSelected: boolean;
  onSelect: () => void;
  onNavigate: (direction: 'up' | 'down' | 'left' | 'right' | 'tab') => void;
}

function GridCellComponent({
  row,
  column,
  cell,
  allCells,
  onUpdate,
  onFormatUpdate,
  isSelected,
  onSelect,
  onNavigate,
}: GridCellProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [inputValue, setInputValue] = useState('');

  useEffect(() => {
    if (isSelected && isEditing && inputRef.current) {
      inputRef.current.focus();
    }
  }, [isSelected, isEditing]);

  const handleDoubleClick = () => {
    setIsEditing(true);
    setInputValue(cell?.formula || cell?.value || '');
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (!isEditing) {
      if (e.key === 'Enter') {
        setIsEditing(true);
        setInputValue(cell?.formula || cell?.value || '');
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        onNavigate('up');
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        onNavigate('down');
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        onNavigate('left');
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        onNavigate('right');
      } else if (e.key === 'Tab') {
        e.preventDefault();
        onNavigate(e.shiftKey ? 'left' : 'right');
      } else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey) {
        // Start editing on any character input
        setIsEditing(true);
        setInputValue(e.key);
      }
    } else {
      if (e.key === 'Enter') {
        e.preventDefault();
        handleBlur();
        onNavigate('down');
      } else if (e.key === 'Tab') {
        e.preventDefault();
        handleBlur();
        onNavigate(e.shiftKey ? 'left' : 'right');
      } else if (e.key === 'Escape') {
        setIsEditing(false);
      }
    }
  };

  const handleBlur = () => {
    if (isEditing) {
      const formula = inputValue.startsWith('=') ? inputValue : undefined;
      const value = formula ? '' : inputValue;
      onUpdate(value, formula);
      setIsEditing(false);
    }
  };

  const displayValue = getCellDisplayValue(cell, allCells, row, column);

  return (
    <input
      ref={inputRef}
      type="text"
      value={isEditing ? inputValue : displayValue}
      onChange={(e) => isEditing && setInputValue(e.target.value)}
      onBlur={handleBlur}
      onFocus={onSelect}
      onDoubleClick={handleDoubleClick}
      onKeyDown={handleKeyDown}
      style={{
        color: cell?.color || '#000000',
        fontWeight: cell?.bold ? 'bold' : 'normal',
        fontStyle: cell?.italic ? 'italic' : 'normal',
      }}
      className={`w-full h-full px-2 py-1 text-sm border-0 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-inset ${
        isSelected && !isEditing ? 'ring-2 ring-blue-500 ring-inset' : ''
      } bg-white`}
      readOnly={!isEditing}
      aria-label={`Cell ${getCellReference(row, column)}`}
    />
  );
}

export const GridCell = memo(GridCellComponent, (prevProps, nextProps) => {
  return (
    prevProps.row === nextProps.row &&
    prevProps.column === nextProps.column &&
    prevProps.isSelected === nextProps.isSelected &&
    prevProps.cell?.value === nextProps.cell?.value &&
    prevProps.cell?.formula === nextProps.cell?.formula &&
    prevProps.cell?.color === nextProps.cell?.color &&
    prevProps.cell?.bold === nextProps.cell?.bold &&
    prevProps.cell?.italic === nextProps.cell?.italic &&
    prevProps.cell?.version === nextProps.cell?.version
  );
});
