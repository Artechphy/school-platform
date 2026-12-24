import type { ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Compass, Home, MessageCircle, PlusCircle, User } from 'lucide-react';
import { designTokens, getRouteByPageId } from '../../specs';
import { usePlatformStore } from '../../store/usePlatformStore';
import { Badge } from '../primitives/Badge';
import { rpBind, rpSlot } from '../rp';

const FRONT_TABS = [
  { pageId: 'm-home', label: '首页', Icon: Home },
  { pageId: 'm-search', label: '发现', Icon: Compass },
  { pageId: 'm-org-publish', label: '发布', Icon: PlusCircle },
  { pageId: 'm-messages', label: '消息', Icon: MessageCircle },
  { pageId: 'm-profile', label: '我的', Icon: User },
] as const;

export function AppShell({ children }: { children: ReactNode }) {
  const location = useLocation();
  const currentUser = usePlatformStore((s) => s.users.find((u) => u.id === s.currentUserId));
  const unreadNotifCount = usePlatformStore(
    (s) => s.notifications.filter((n) => n.userId === s.currentUserId && !n.read).length,
  );
  const unreadChatCount = usePlatformStore((s) =>
    s.chatThreads
      .filter((t) => t.studentId === s.currentUserId || t.organizerId === s.currentUserId)
      .reduce(
        (sum, t) =>
          sum +
          t.messages.filter(
            (m) => m.senderId !== s.currentUserId && !m.readBy.includes(s.currentUserId),
          ).length,
        0,
      ),
  );
  const unreadCount = unreadNotifCount + unreadChatCount;

  const renderNavLinks = () =>
    FRONT_TABS.map(({ pageId, label, Icon }) => {
      const to = getRouteByPageId(pageId);
      const isCurrent =
        pageId === 'm-messages'
          ? location.pathname.startsWith('/m/messages')
          : location.pathname === to;
      return (
        <Link
          key={pageId}
          to={to}
          className="xj-nav-item"
          aria-current={isCurrent ? 'page' : undefined}
          data-unread-total={pageId === 'm-messages' ? unreadCount : undefined}
        >
          <span className="xj-nav-icon-wrap">
            <Icon size={20} strokeWidth={1.75} />
            {pageId === 'm-messages' && unreadCount > 0 ? (
              <span
                className="xj-nav-badge"
                data-unread-badge={unreadCount}
                {...rpSlot('unread_dot')}
                {...rpBind('unread_total', unreadCount)}
              >
                {unreadCount > 99 ? '99+' : unreadCount}
              </span>
            ) : null}
          </span>
          <span>{label}</span>
          {pageId === 'm-messages' && unreadCount > 0 ? (
            <span className="sr-only">（{unreadCount} 条未读）</span>
          ) : null}
        </Link>
      );
    });

  return (
    <div data-capture-root="mobile">
      <div className="xj-front-shell">
        <aside className="xj-front-rail-nav" data-shell-nav="tablet-rail">
          <Link to={getRouteByPageId('m-home')} className="xj-brand" aria-label={designTokens.brand.name}>
            <img src="/assets/brand-logo.svg" alt="" className="xj-brand__logo" />
          </Link>
          <nav aria-label="平板主导航" style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {renderNavLinks()}
          </nav>
        </aside>

        <header className="xj-front-header">
          <div className="xj-front-header__inner">
            <Link to={getRouteByPageId('m-home')} className="xj-brand">
              <img src="/assets/brand-logo.svg" alt="" className="xj-brand__logo" />
              <span>{designTokens.brand.name}</span>
            </Link>

            <nav className="xj-front-top-nav" data-shell-nav="desktop-top" aria-label="桌面主导航">
              {renderNavLinks()}
            </nav>

            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              {currentUser ? (
                <>
                  <Badge tone={currentUser.verified ? 'blue' : 'warning'}>
                    <span {...rpBind('user_name', currentUser.name)}>{currentUser.name}</span>
                  </Badge>
                  <Badge tone="gold">
                    <span {...rpBind('points_balance', currentUser.youthPoints)}>青春值 {currentUser.youthPoints}</span>
                  </Badge>
                </>
              ) : null}
            </div>
          </div>
        </header>

        <main className="xj-front-main">{children}</main>

        <nav
          className="xj-front-bottom-nav"
          data-shell-nav="mobile-bottom"
          aria-label="移动端底部导航"
        >
          {renderNavLinks()}
        </nav>
      </div>
    </div>
  );
}
