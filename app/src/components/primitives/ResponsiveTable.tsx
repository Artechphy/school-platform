import type { CSSProperties, ReactNode } from 'react';

export interface TableColumn<T> {
  key: string;
  label: string;
  render: (row: T) => ReactNode;
}

interface ResponsiveTableProps<T> {
  caption: string;
  captionId: string;
  rows: T[];
  rowKey: (row: T) => string;
  rowHeader: (row: T) => ReactNode;
  rowHeaderLabel: string;
  columns: TableColumn<T>[];
}

export function ResponsiveTable<T>({
  caption,
  captionId,
  rows,
  rowKey,
  rowHeader,
  rowHeaderLabel,
  columns,
}: ResponsiveTableProps<T>) {
  return (
    <div
      className="table-wrapper"
      tabIndex={0}
      role="region"
      aria-labelledby={captionId}
      data-widget-type="table"
    >
      <table className="xj-table">
        <caption id={captionId} className="sr-only">
          {caption}
        </caption>
        <thead>
          <tr>
            <th scope="col">{rowHeaderLabel}</th>
            {columns.map((col) => (
              <th key={col.key} scope="col">
                {col.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={rowKey(row)}>
              <th scope="row">{rowHeader(row)}</th>
              {columns.map((col) => (
                <td
                  key={col.key}
                  style={{ '--col-label': `"${col.label}"` } as CSSProperties}
                >
                  {col.render(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
