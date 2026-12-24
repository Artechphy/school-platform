import { useState, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  BarChart3,
  CalendarCheck2,
  Coins,
  Megaphone,
  Menu,
  ReceiptText,
  Users,
} from 'lucide-react';
import { designTokens, getRouteByPageId } from '../../specs';
import { usePlatformStore } from '../../store/usePlatformStore';
import { Badge } from '../primitives/Badge';
import { Button } from '../primitives/Button';
import { ModalDialog } from '../primitives/ModalDialog';

const ADMIN_NAV = [
  { pageId: 'admin-dashboard', label: '数据统计看板', Icon: BarChart3 },
  { pageId: 'admin-users', label: '用户与资质审核', Icon: Users },
  { pageId: 'admin-activities', label: '活动图文审核', Icon: CalendarCheck2 },
  { pageId: 'admin-orders', label: '订单与退款监管', Icon: ReceiptText },
  { pageId: 'admin-points', label: '青春值与规则', Icon: Coins },
  { pageId: 'admin-announcements', label: '平台系统公告', Icon: Megaphone },
] as const;

export function AdminShell({ title, children }: { title: string; children: ReactNode }) {
  const location = useLocation();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const currentUser = usePlatformStore((s) => s.users.find((u) => u.id === s.currentUserId));

  const renderLinks = (onSelect?: () => void) =>
    ADMIN_NAV.map(({ pageId, label, Icon }) => {
      const to = getRouteByPageId(pageId);
      const isCurrent = location.pathname === to;
      return (
        <Link
          key={pageId}
          to={to}
          className="xj-admin-nav-link"
          aria-current={isCurrent ? 'page' : undefined}
          onClick={onSelect}
        >
          <Icon size={18} strokeWidth={1.75} />
          <span>{label}</span>
        </Link>
      );
    });

  return (
    <div data-capture-root="admin">
      <div className="xj-admin-shell">
        <aside className="xj-admin-sidebar" data-admin-sidebar="true" aria-label="后台侧边导航">
          <Link to={getRouteByPageId('admin-activities')} className="xj-brand">
            <img src="/assets/brand-logo.svg" alt="" className="xj-brand__logo" />
            <span>{designTokens.brand.name} · 管理端</span>
          </Link>
          <nav aria-label="后台模块导航" style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            {renderLinks()}
          </nav>
        </aside>

        <header className="xj-admin-topbar">
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minInlineSize: 0 }}>
            <Button
              variant="secondary"
              size="sm"
              className="xj-admin-drawer-trigger"
              data-admin-drawer-trigger="true"
              aria-label="打开后台导航抽屉"
              onClick={() => setDrawerOpen(true)}
            >
              <Menu size={18} strokeWidth={1.75} />
              <span>菜单</span>
            </Button>
            <h1 className="xj-heading-2" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {title}
            </h1>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Badge tone="blue">{currentUser?.name ?? '校团委管理员'}</Badge>
          </div>
        </header>

        <main className="xj-admin-main">{children}</main>
      </div>

      <ModalDialog
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title={`${designTokens.brand.name} · 后台导航`}
        variant="nav-drawer"
      >
        <nav aria-label="抽屉导航" style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
          {renderLinks(() => setDrawerOpen(false))}
        </nav>
      </ModalDialog>
    </div>
  );
}
