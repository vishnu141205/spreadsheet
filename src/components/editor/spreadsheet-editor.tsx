'use client';

import { useState, useCallback, useEffect, useRef } from 'react';
import Link from 'next/link';
import { useSpreadsheet } from '@/store/spreadsheet-context';
import { useAuth } from '@/store/auth-context';
import { GridCell } from './grid-cell';
import { getCellKey, indexToColumn, getCellReference } from '@/lib/cell-utils';

const ROWS = 200;
const COLS = 200;

export function SpreadsheetEditor() {
  const { document, isLoading, syncStatus, presences, updateCell, updateCellFormatting } = useSpreadsheet();
  const { user, signOutUser } = useAuth();
  const [selectedCell, setSelectedCell] = useState({ row: 0, column: 0 });
  const [columnWidths, setColumnWidths] = useState<Record<number, number>>({});
  const [rowHeights, setRowHeights] = useState<Record<number, number>>({});
  const [resizing, setResizing] = useState<{ type: 'column' | 'row'; index: number; startPos: number; startSize: number } | null>(null);
  const [visibleRange, setVisibleRange] = useState({ startRow: 0, endRow: 50 });
  const [formulaBarValue, setFormulaBarValue] = useState('');
  const [columnOrder, setColumnOrder] = useState<number[]>(Array.from({ length: COLS }, (_, i) => i));
  const [rowOrder, setRowOrder] = useState<number[]>(Array.from({ length: ROWS }, (_, i) => i));
  const [dragging, setDragging] = useState<{ type: 'column' | 'row'; index: number } | null>(null);
  const [dragOver, setDragOver] = useState<number | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  const handleCellUpdate = useCallback(
    async (row: number, column: number, value: string, formula?: string) => {
      if (document) {
        await updateCell(row, column, value, formula);
      }
    },
    [document, updateCell]
  );

  const handleFormatUpdate = useCallback(
    async (row: number, column: number, formatting: { color?: string; bold?: boolean; italic?: boolean }) => {
      if (document && updateCellFormatting) {
        await updateCellFormatting(row, column, formatting);
      }
    },
    [document, updateCellFormatting]
  );

  const handleNavigate = useCallback((row: number, column: number, direction: string) => {
    let newRow = row;
    let newCol = column;

    switch (direction) {
      case 'up':
        newRow = Math.max(0, row - 1);
        break;
      case 'down':
        newRow = Math.min(ROWS - 1, row + 1);
        break;
      case 'left':
        newCol = Math.max(0, column - 1);
        break;
      case 'right':
        newCol = Math.min(COLS - 1, column + 1);
        break;
      case 'tab':
        newCol = Math.min(COLS - 1, column + 1);
        break;
    }

    setSelectedCell({ row: newRow, column: newCol });
  }, []);

  const handleExportResult = useCallback((format: 'csv' | 'xlsx') => {
    if (!document) return;

    const rows = 50; // Export first 50 rows
    const cols = 10; // Export first 10 columns
    const data: (string | number)[][] = [];

    // Create data rows without header
    for (let row = 0; row < rows; row++) {
      const rowData = [];
      for (let col = 0; col < cols; col++) {
        const cellKey = getCellKey(row, col);
        const cell = document.cells[cellKey];
        rowData.push(cell?.value || '');
      }
      data.push(rowData);
    }

    if (format === 'csv') {
      // Export as CSV
      const csv = data.map(row => row.map(cell => `"${String(cell).replace(/"/g, '""')}"`).join(',')).join('\n');
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const link = globalThis.document.createElement('a');
      const url = URL.createObjectURL(blob);
      link.setAttribute('href', url);
      link.setAttribute('download', `${document.title}-${Date.now()}.csv`);
      link.click();
    } else if (format === 'xlsx') {
      // Export as XLSX using browser API (simpler format)
      import('xlsx').then((XLSX) => {
        const worksheet = XLSX.utils.aoa_to_sheet(data);
        const workbook = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(workbook, worksheet, 'Sheet1');
        XLSX.writeFile(workbook, `${document.title}-${Date.now()}.xlsx`);
      }).catch(() => {
        // Fallback to CSV if XLSX not available
        const csv = data.map(row => row.map(cell => `"${String(cell).replace(/"/g, '""')}"`).join(',')).join('\n');
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const link = globalThis.document.createElement('a');
        const url = URL.createObjectURL(blob);
        link.setAttribute('href', url);
        link.setAttribute('download', `${document.title}-${Date.now()}.csv`);
        link.click();
      });
    }
  }, [document]);

  const formatDate = (timestamp: any) => {
    try {
      if (timestamp && typeof timestamp.toDate === 'function') {
        // Firestore Timestamp
        return timestamp.toDate().toLocaleString();
      } else if (typeof timestamp === 'number') {
        // Unix timestamp
        return new Date(timestamp).toLocaleString();
      } else if (timestamp instanceof Date) {
        return timestamp.toLocaleString();
      } else {
        return 'Unknown date';
      }
    } catch {
      return 'Invalid date';
    }
  };

  const handleColumnResize = useCallback((col: number, newWidth: number) => {
    setColumnWidths(prev => ({ ...prev, [col]: Math.max(50, newWidth) }));
  }, []);

  const handleRowResize = useCallback((row: number, newHeight: number) => {
    setRowHeights(prev => ({ ...prev, [row]: Math.max(20, newHeight) }));
  }, []);

  const startResize = useCallback((type: 'column' | 'row', index: number, startPos: number, startSize: number) => {
    setResizing({ type, index, startPos, startSize });
  }, []);

  useEffect(() => {
    if (!resizing) return;

    const handleMouseMove = (e: MouseEvent) => {
      if (resizing.type === 'column') {
        const delta = e.clientX - resizing.startPos;
        handleColumnResize(resizing.index, resizing.startSize + delta);
      } else {
        const delta = e.clientY - resizing.startPos;
        handleRowResize(resizing.index, resizing.startSize + delta);
      }
    };

    const handleMouseUp = () => {
      setResizing(null);
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);

    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [resizing, handleColumnResize, handleRowResize]);

  // Virtual scrolling - only render visible rows
  const handleScroll = useCallback(() => {
    if (!scrollContainerRef.current) return;
    
    const container = scrollContainerRef.current;
    const scrollTop = container.scrollTop;
    const defaultRowHeight = 30;
    
    const startRow = Math.max(0, Math.floor(scrollTop / defaultRowHeight) - 10);
    const visibleRowCount = Math.ceil(container.clientHeight / defaultRowHeight);
    const endRow = Math.min(ROWS, startRow + visibleRowCount + 20);
    
    setVisibleRange(prev => {
      // Only update if range changed significantly to avoid unnecessary renders
      if (Math.abs(prev.startRow - startRow) > 5 || Math.abs(prev.endRow - endRow) > 5) {
        return { startRow, endRow };
      }
      return prev;
    });
  }, []);

  useEffect(() => {
    const container = scrollContainerRef.current;
    if (!container) return;

    container.addEventListener('scroll', handleScroll);
    handleScroll(); // Initial calculation

    return () => {
      container.removeEventListener('scroll', handleScroll);
    };
  }, [handleScroll]);

  // Update formula bar when selected cell changes
  useEffect(() => {
    if (document) {
      const cellKey = getCellKey(selectedCell.row, selectedCell.column);
      const cell = document.cells[cellKey];
      setFormulaBarValue(cell?.formula || cell?.value || '');
    }
  }, [selectedCell, document]);

  // Debug presences
  useEffect(() => {
    console.log('🎨 Presences in SpreadsheetEditor:', presences);
  }, [presences]);

  const handleFormulaBarChange = useCallback(
    async (value: string) => {
      setFormulaBarValue(value);
    },
    []
  );

  const handleFormulaBarKeyDown = useCallback(
    async (e: React.KeyboardEvent) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        const formula = formulaBarValue.startsWith('=') ? formulaBarValue : undefined;
        const value = formula ? '' : formulaBarValue;
        await handleCellUpdate(selectedCell.row, selectedCell.column, value, formula);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        const cellKey = getCellKey(selectedCell.row, selectedCell.column);
        const cell = document?.cells[cellKey];
        setFormulaBarValue(cell?.formula || cell?.value || '');
      }
    },
    [formulaBarValue, selectedCell, document, handleCellUpdate]
  );

  const handleColumnDragStart = useCallback((col: number, e: React.DragEvent) => {
    e.dataTransfer.effectAllowed = 'move';
    setDragging({ type: 'column', index: col });
  }, []);

  const handleColumnDragOver = useCallback((col: number, e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    setDragOver(col);
  }, []);

  const handleColumnDrop = useCallback((targetCol: number, e: React.DragEvent) => {
    e.preventDefault();
    if (!dragging || dragging.type !== 'column') return;

    const sourceCol = dragging.index;
    if (sourceCol === targetCol) {
      setDragging(null);
      setDragOver(null);
      return;
    }

    setColumnOrder(prev => {
      const newOrder = [...prev];
      const sourceIndex = newOrder.indexOf(sourceCol);
      const targetIndex = newOrder.indexOf(targetCol);
      const [removed] = newOrder.splice(sourceIndex, 1);
      newOrder.splice(targetIndex, 0, removed);
      return newOrder;
    });

    setDragging(null);
    setDragOver(null);
  }, [dragging]);

  const handleRowDragStart = useCallback((row: number, e: React.DragEvent) => {
    e.dataTransfer.effectAllowed = 'move';
    setDragging({ type: 'row', index: row });
  }, []);

  const handleRowDragOver = useCallback((row: number, e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    setDragOver(row);
  }, []);

  const handleRowDrop = useCallback((targetRow: number, e: React.DragEvent) => {
    e.preventDefault();
    if (!dragging || dragging.type !== 'row') return;

    const sourceRow = dragging.index;
    if (sourceRow === targetRow) {
      setDragging(null);
      setDragOver(null);
      return;
    }

    setRowOrder(prev => {
      const newOrder = [...prev];
      const sourceIndex = newOrder.indexOf(sourceRow);
      const targetIndex = newOrder.indexOf(targetRow);
      const [removed] = newOrder.splice(sourceIndex, 1);
      newOrder.splice(targetIndex, 0, removed);
      return newOrder;
    });

    setDragging(null);
    setDragOver(null);
  }, [dragging]);

  const handleDragEnd = useCallback(() => {
    setDragging(null);
    setDragOver(null);
  }, []);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-screen bg-gray-50">
        <div className="text-gray-600">Loading spreadsheet...</div>
      </div>
    );
  }

  if (!document) {
    return (
      <div className="flex items-center justify-center h-screen bg-gray-50">
        <div className="text-gray-600">Document not found</div>
      </div>
    );
  }

  return (
    <div className="h-screen flex flex-col bg-gray-100" style={{ userSelect: resizing ? 'none' : 'auto' }}>
      {/* Header */}
      <header className="bg-white border-b border-gray-300 px-4 py-2 flex items-center justify-between shadow-sm">
        <div>
          <h1 className="text-lg font-semibold text-gray-800">{document.title}</h1>
          <p className="text-xs text-gray-500">
            Edited by {user?.displayName} • {formatDate(document.updatedAt)}
          </p>
        </div>
        <div className="flex items-center gap-4">
          {/* Sync Status */}
          <div className="flex items-center gap-2">
            {syncStatus.state === 'syncing' && (
              <div className="flex items-center gap-2 text-yellow-600">
                <div className="w-2 h-2 bg-yellow-600 rounded-full animate-pulse"></div>
                <span className="text-sm">Syncing...</span>
              </div>
            )}
            {syncStatus.state === 'synced' && (
              <div className="flex items-center gap-2 text-green-600">
                <div className="w-2 h-2 bg-green-600 rounded-full"></div>
                <span className="text-sm">All changes saved</span>
              </div>
            )}
            {syncStatus.state === 'error' && (
              <div className="flex items-center gap-2 text-red-600">
                <div className="w-2 h-2 bg-red-600 rounded-full"></div>
                <span className="text-sm">Sync error</span>
              </div>
            )}
          </div>

          {/* Presence Indicators */}
          {presences.length > 0 && (
            <div className="flex -space-x-2">
              {presences.slice(0, 3).map((presence) => (
                <div
                  key={presence.userId}
                  className="w-8 h-8 rounded-full flex items-center justify-center border-2 border-white text-white text-xs font-semibold"
                  style={{ backgroundColor: presence.color }}
                  title={presence.displayName}
                >
                  {presence.displayName.charAt(0).toUpperCase()}
                </div>
              ))}
              {presences.length > 3 && (
                <div className="w-8 h-8 rounded-full bg-gray-400 flex items-center justify-center border-2 border-white text-white text-xs font-semibold">
                  +{presences.length - 3}
                </div>
              )}
            </div>
          )}

          <div className="flex items-center gap-2">
            <button
              onClick={() => handleExportResult('csv')}
              className="px-3 py-1 text-sm text-gray-700 border border-gray-300 rounded hover:bg-gray-50"
              title="Download as CSV"
            >
              CSV
            </button>
            <button
              onClick={() => handleExportResult('xlsx')}
              className="px-3 py-1 text-sm text-gray-700 border border-gray-300 rounded hover:bg-gray-50"
              title="Download as Excel"
            >
              XLSX
            </button>
          </div>

          <Link href="/" className="px-3 py-1 text-sm text-gray-700 border border-gray-300 rounded hover:bg-gray-50">
            Dashboard
          </Link>

          <button
            onClick={signOutUser}
            className="px-3 py-1 text-sm text-gray-700 border border-gray-300 rounded hover:bg-gray-50"
          >
            Sign Out
          </button>
        </div>
      </header>

      {/* Formatting Toolbar */}
      <div className="bg-white border-b border-gray-300 px-4 py-2">
        <div className="flex items-center gap-3">
          <span className="text-xs font-semibold text-gray-700">Format:</span>
          <div className="flex items-center gap-1.5">
            <label className="text-xs text-gray-600">Color:</label>
            <input
              type="color"
              value={
                document.cells[getCellKey(selectedCell.row, selectedCell.column)]?.color || '#000000'
              }
              onChange={(e) => handleFormatUpdate(selectedCell.row, selectedCell.column, { color: e.target.value })}
              className="w-8 h-6 border border-gray-300 rounded cursor-pointer"
              title="Font color"
            />
          </div>
          <button
            onClick={() => {
              const cell = document.cells[getCellKey(selectedCell.row, selectedCell.column)];
              handleFormatUpdate(selectedCell.row, selectedCell.column, { bold: !cell?.bold });
            }}
            className={`px-2 py-0.5 text-xs font-bold border border-gray-300 rounded hover:bg-gray-100 ${
              document.cells[getCellKey(selectedCell.row, selectedCell.column)]?.bold
                ? 'bg-gray-200'
                : 'bg-white'
            }`}
            title="Bold"
          >
            B
          </button>
          <button
            onClick={() => {
              const cell = document.cells[getCellKey(selectedCell.row, selectedCell.column)];
              handleFormatUpdate(selectedCell.row, selectedCell.column, { italic: !cell?.italic });
            }}
            className={`px-2 py-0.5 text-xs italic border border-gray-300 rounded hover:bg-gray-100 ${
              document.cells[getCellKey(selectedCell.row, selectedCell.column)]?.italic
                ? 'bg-gray-200'
                : 'bg-white'
            }`}
            title="Italic"
          >
            I
          </button>
        </div>
      </div>

      {/* Spreadsheet Grid */}
      <div ref={scrollContainerRef} className="flex-1 overflow-auto bg-gray-200">
        <div className="relative">
          <table className="border-collapse bg-white" style={{ tableLayout: 'fixed' }}>
            <thead className="sticky top-0 z-20 bg-gray-100">
              <tr>
                <th className="sticky left-0 z-30 w-16 h-8 bg-gray-100 border border-gray-300 text-sm font-semibold text-gray-600 text-center">
                  
                </th>
                {columnOrder.map((col) => {
                  const width = columnWidths[col] || 140; // default 140px
                  const isDragging = dragging?.type === 'column' && dragging.index === col;
                  const isDragOver = dragOver === col && dragging?.type === 'column';
                  return (
                    <th
                      key={col}
                      draggable
                      onDragStart={(e) => handleColumnDragStart(col, e)}
                      onDragOver={(e) => handleColumnDragOver(col, e)}
                      onDrop={(e) => handleColumnDrop(col, e)}
                      onDragEnd={handleDragEnd}
                      className={`h-8 border border-gray-300 text-sm font-semibold text-gray-600 text-center relative group cursor-move ${
                        isDragging ? 'opacity-50 bg-blue-200' : isDragOver ? 'bg-blue-100' : 'bg-gray-100'
                      }`}
                      style={{ width: `${width}px`, minWidth: `${width}px` }}
                      title="Drag to reorder column"
                    >
                      {indexToColumn(col)}
                      <div
                        className="absolute right-0 top-0 bottom-0 w-1.5 cursor-col-resize hover:bg-blue-500 opacity-0 hover:opacity-100 transition-opacity z-10"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          startResize('column', col, e.clientX, width);
                        }}
                        draggable={false}
                        title="Drag to resize column"
                      />
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {/* Spacer for rows above visible range */}
              {visibleRange.startRow > 0 && (
                <tr>
                  <td 
                    colSpan={COLS + 1} 
                    style={{ height: `${visibleRange.startRow * 30}px`, padding: 0, border: 'none' }}
                  />
                </tr>
              )}
              
              {/* Only render visible rows */}
              {Array.from({ length: visibleRange.endRow - visibleRange.startRow }).map((_, index) => {
                const rowIndex = visibleRange.startRow + index;
                const row = rowOrder[rowIndex];
                const height = rowHeights[row] || 30; // default 30px
                const isDragging = dragging?.type === 'row' && dragging.index === row;
                const isDragOver = dragOver === row && dragging?.type === 'row';
                return (
                  <tr key={row}>
                    <td 
                      draggable
                      onDragStart={(e) => handleRowDragStart(row, e)}
                      onDragOver={(e) => handleRowDragOver(row, e)}
                      onDrop={(e) => handleRowDrop(row, e)}
                      onDragEnd={handleDragEnd}
                      className={`sticky left-0 z-10 w-16 border border-gray-300 text-sm font-semibold text-gray-600 text-center relative group cursor-move ${
                        isDragging ? 'opacity-50 bg-blue-200' : isDragOver ? 'bg-blue-100' : 'bg-gray-100'
                      }`}
                      style={{ height: `${height}px` }}
                      title="Drag to reorder row"
                    >
                      {row + 1}
                      <div
                        className="absolute left-0 right-0 bottom-0 h-1.5 cursor-row-resize hover:bg-blue-500 opacity-0 hover:opacity-100 transition-opacity z-10"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          startResize('row', row, e.clientY, height);
                        }}
                        draggable={false}
                        title="Drag to resize row"
                      />
                    </td>
                    {columnOrder.map((col) => {
                      const cellKey = getCellKey(row, col);
                      const cell = document.cells[cellKey];
                      const isSelected =
                        selectedCell.row === row && selectedCell.column === col;
                      const width = columnWidths[col] || 140;

                      return (
                        <td
                          key={`${row}_${col}`}
                          className="p-0 bg-white"
                          style={{ 
                            width: `${width}px`, 
                            minWidth: `${width}px`, 
                            height: `${height}px`,
                            border: '1px solid #d1d5db',
                            borderLeft: col === 0 ? '1px solid #d1d5db' : 'none',
                          }}
                        >
                          <GridCell
                            row={row}
                            column={col}
                            cell={cell}
                            allCells={document.cells}
                            onUpdate={(value, formula) =>
                              handleCellUpdate(row, col, value, formula)
                            }
                            onFormatUpdate={(formatting) =>
                              handleFormatUpdate(row, col, formatting)
                            }
                            isSelected={isSelected}
                            onSelect={() =>
                              setSelectedCell({ row, column: col })
                            }
                            onNavigate={(direction) => {
                              if (
                                direction === 'up' ||
                                direction === 'down' ||
                                direction === 'left' ||
                                direction === 'right'
                              ) {
                                handleNavigate(row, col, direction);
                              } else if (direction === 'tab') {
                                handleNavigate(row, col, 'right');
                              }
                            }}
                          />
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
              
              {/* Spacer for rows below visible range */}
              {visibleRange.endRow < ROWS && (
                <tr>
                  <td 
                    colSpan={COLS + 1} 
                    style={{ height: `${(ROWS - visibleRange.endRow) * 30}px`, padding: 0, border: 'none' }}
                  />
                </tr>
              )}
          </tbody>
        </table>
        </div>
      </div>

      {/* Formula Bar */}
      <div className="bg-white border-t border-gray-300 px-4 py-2 shadow-inner">
        <div className="flex items-center gap-3">
          <span className="text-xs font-semibold text-gray-600 w-12 text-center border border-gray-300 py-1 rounded">
            {getCellReference(selectedCell.row, selectedCell.column)}
          </span>
          <label className="text-xs font-semibold text-gray-700 w-6">fx</label>
          <input
            type="text"
            value={formulaBarValue}
            onChange={(e) => handleFormulaBarChange(e.target.value)}
            onKeyDown={handleFormulaBarKeyDown}
            className="flex-1 px-2 py-1 border border-gray-300 rounded text-xs bg-white text-black focus:outline-none focus:ring-2 focus:ring-blue-500"
            placeholder="Enter formula (=) or value. Press Enter to save, Escape to cancel"
          />
        </div>
      </div>
    </div>
  );
}
