import { Link } from 'react-router-dom';
import { getPageSpec, getRouteByPageId } from '../specs';
import { AppShell } from './shell/AppShell';
import { AdminShell } from './shell/AdminShell';
import { SpecShell } from './shell/SpecShell';
import { Badge } from './primitives/Badge';

export function SliceDeferredPage({ pageId }: { pageId: string }) {
  const spec = getPageSpec(pageId);
  const content = (
    <section className="xj-card" style={{ padding: '24px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
        <Badge tone="blue">{spec.page_id}</Badge>
        <Badge tone="orange">计划切片 {spec.slice}</Badge>
      </div>
      <h1 className="xj-heading-1">{spec.title}</h1>
      <p className="xj-caption">
        当前处于切片 S0（GAP-01 最小穿刺），本页计划在后续切片 {spec.slice} 展开，路由契约已按 specs/ia-routes.json 预留。
      </p>
      <div>
        <Link to={getRouteByPageId('m-home')} className="xj-btn xj-btn--primary xj-btn--sm">
          返回 S0 首页发现
        </Link>
      </div>
    </section>
  );

  if (spec.end === 'admin') {
    return <AdminShell title={spec.title}>{content}</AdminShell>;
  }
  if (spec.end === 'spec') {
    return <SpecShell title={spec.title} subtitle="计划切片预留路由">{content}</SpecShell>;
  }
  return <AppShell>{content}</AppShell>;
}
