import { ChevronLeft, ChevronRight } from 'lucide-react';
import { rpBind } from '../rp';

export const TABLE_PAGE_SIZE = 5;

interface TablePagerProps {
  id: string;
  page: number;
  total: number;
  onChange: (page: number) => void;
}

export function pageRows<T>(rows: T[], page: number): T[] {
  const pages = Math.max(1, Math.ceil(rows.length / TABLE_PAGE_SIZE));
  const current = Math.min(page, pages);
  return rows.slice((current - 1) * TABLE_PAGE_SIZE, current * TABLE_PAGE_SIZE);
}

export function TablePager({ id, page, total, onChange }: TablePagerProps) {
  const pages = Math.max(1, Math.ceil(total / TABLE_PAGE_SIZE));
  const current = Math.min(page, pages);
  return (
    <nav className="xj-pager" aria-label="表格分页" data-pager={id}>
      <span className="xj-caption">
        <span {...rpBind(`${id}_total`, total)}>共 {total} 条</span>
        <span> · 每页 {TABLE_PAGE_SIZE} 条</span>
      </span>
      <div className="xj-pager__actions">
        <button
          type="button"
          className="xj-btn xj-btn--secondary xj-btn--sm"
          data-pager-action="previous"
          disabled={current <= 1}
          onClick={() => onChange(current - 1)}
        >
          <ChevronLeft size={14} strokeWidth={1.75} />
          <span>上一页</span>
        </button>
        <span className="xj-caption">
          <span {...rpBind(`${id}_page`, current)}>第 {current} 页</span>
        </span>
        <button
          type="button"
          className="xj-btn xj-btn--secondary xj-btn--sm"
          data-pager-action="next"
          disabled={current >= pages}
          onClick={() => onChange(current + 1)}
        >
          <span>下一页</span>
          <ChevronRight size={14} strokeWidth={1.75} />
        </button>
      </div>
    </nav>
  );
}
