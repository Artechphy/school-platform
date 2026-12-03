import type { ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { designTokens, getRouteByPageId } from '../../specs';
import { Badge } from '../primitives/Badge';

export function SpecShell({
  title,
  subtitle,
  ssotLabel,
  children,
}: {
  title: string;
  subtitle: string;
  ssotLabel?: string;
  children: ReactNode;
}) {
  const location = useLocation();
  const designTokensRoute = getRouteByPageId('spec-design-tokens');
  const globalInteractionsRoute = getRouteByPageId('spec-global-interactions');
  const isDesignTokens = location.pathname === designTokensRoute;
  const siblingRoute = isDesignTokens ? globalInteractionsRoute : designTokensRoute;
  const siblingLabel = isDesignTokens ? '查看全局交互规范' : '查看视觉设计规范';

  return (
    <div data-capture-root="spec">
      <div className="xj-spec-shell">
        <header className="xj-spec-header">
          <div className="xj-spec-header__inner">
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minInlineSize: 0 }}>
              <img src="/assets/brand-logo.svg" alt="" className="xj-brand__logo" />
              <div style={{ minInlineSize: 0 }}>
                <h1 className="xj-heading-1">{title}</h1>
                <p className="xj-caption">{subtitle}</p>
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <Badge tone="blue">
                SSOT: {ssotLabel ?? `specs/design-tokens.json v${designTokens.schema_version}`}
              </Badge>
              <Link to={siblingRoute} className="xj-btn xj-btn--secondary xj-btn--sm">
                {siblingLabel}
              </Link>
              <Link to={getRouteByPageId('m-home')} className="xj-btn xj-btn--secondary xj-btn--sm">
                返回移动端首页
              </Link>
            </div>
          </div>
        </header>
        <main className="xj-spec-main">{children}</main>
      </div>
    </div>
  );
}
