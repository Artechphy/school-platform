import { Link, useLocation } from 'react-router-dom';
import { getPageSpec, getRouteByPageId } from '../../specs';
import { usePlatformStore } from '../../store/usePlatformStore';

const QUICK_LINKS = [
  { pageId: 'm-home', label: '首页(S0)' },
  { pageId: 'm-search', label: '搜索(S3)' },
  { pageId: 'm-activity-detail', label: '详情(S0)' },
  { pageId: 'm-login', label: '登录(S1)' },
  { pageId: 'm-auth-verify', label: '认证(S1)' },
  { pageId: 'm-tickets', label: '票券(S1)' },
  { pageId: 'm-messages', label: '消息(S3)' },
  { pageId: 'm-review', label: '评价(S3)' },
  { pageId: 'm-youth-points', label: '积分(S2)' },
  { pageId: 'm-profile', label: '我的(S2)' },
  { pageId: 'm-org-dashboard', label: '组织台(S1)' },
  { pageId: 'admin-dashboard', label: '看板(S3)' },
  { pageId: 'admin-users', label: '用户审(S1)' },
  { pageId: 'admin-activities', label: '活动审(S0)' },
  { pageId: 'admin-orders', label: '订单审(S2)' },
  { pageId: 'admin-points', label: '积分规则(S2)' },
  { pageId: 'admin-announcements', label: '公告(S3)' },
  { pageId: 'spec-design-tokens', label: '规范(S0)' },
  { pageId: 'spec-global-interactions', label: '交互规范(S4)' },
];

export function isCaptureMode(): boolean {
  if (typeof window === 'undefined') return false;
  return new URLSearchParams(window.location.search).get('capture') === '1';
}

export function DemoHarnessBar() {
  if (isCaptureMode()) {
    return null;
  }

  const location = useLocation();
  const users = usePlatformStore((s) => s.users);
  const currentUserId = usePlatformStore((s) => s.currentUserId);
  const switchPersona = usePlatformStore((s) => s.switchPersona);
  const resetSeed = usePlatformStore((s) => s.resetSeed);

  return (
    <aside className="xj-demo-harness" data-demo-harness="true" aria-label="演示辅助控制条">
      <div className="xj-demo-harness__group">
        <strong>校聚 Demo 辅助壳</strong>
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
          <span>角色</span>
          <select
            className="xj-demo-harness__select"
            value={currentUserId}
            onChange={(e) => switchPersona(e.target.value)}
            aria-label="切换演示角色"
          >
            {users.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name} ({u.role}{u.verified ? '' : '·未认证'}{u.banned ? '·封禁' : ''})
              </option>
            ))}
          </select>
        </label>
        <button type="button" className="xj-demo-harness__btn" onClick={resetSeed}>
          重置种子态
        </button>
      </div>
      <nav className="xj-demo-harness__group" aria-label="S0/S1 快捷入口">
        {QUICK_LINKS.map((item) => {
          const target = getRouteByPageId(item.pageId);
          const spec = getPageSpec(item.pageId);
          const active = location.pathname === target;
          return (
            <Link
              key={item.pageId}
              to={target}
              title={spec.title}
              className={`xj-demo-harness__link ${active ? 'xj-demo-harness__link--active' : ''}`}
            >
              {item.label}
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}
