import type { CSSProperties, ReactNode } from 'react';
import { rpItem, rpList, rpListItem, rpRepeater } from '../rp';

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
  /** 数据驱动的表格：提供中继器标识与每行的业务字段。 */
  repeater?: { id: string; row: (row: T) => Record<string, string | number> };
  /** 行数固定、只随筛选增减的静态表格。 */
  listId?: string;
  /** 与运行时时间戳无关的稳定行键，供原型标记使用；缺省同 rowKey。 */
  markKey?: (row: T) => string;
}

export function ResponsiveTable<T>({
  caption,
  captionId,
  rows,
  rowKey,
  rowHeader,
  rowHeaderLabel,
  columns,
  repeater,
  listId,
  markKey = rowKey,
}: ResponsiveTableProps<T>) {
  return (
    <div
      className="table-wrapper"
      tabIndex={0}
      role="region"
      aria-labelledby={captionId}
      data-widget-type="table"
    >
      <table className={`xj-table ${repeater ? 'xj-table--compact' : ''}`.trim()}>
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
        <tbody {...(repeater ? rpRepeater(repeater.id) : listId ? rpList(listId) : {})}>
          {rows.map((row) => (
            <tr
              key={rowKey(row)}
              {...(repeater
                ? rpItem(markKey(row), repeater.row(row))
                : listId
                  ? rpListItem(markKey(row))
                  : {})}
            >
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
