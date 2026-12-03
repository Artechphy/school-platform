import { useState } from 'react';
import { Copy } from 'lucide-react';
import { designTokens } from '../specs';
import { SpecShell } from '../components/shell/SpecShell';
import { Badge } from '../components/primitives/Badge';
import { Button } from '../components/primitives/Button';
import { ActivityStatusTag, TicketStatusTag } from '../components/primitives/StatusTag';
import { Toast } from '../components/primitives/Toast';

export function DesignTokensPage() {
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const handleCopyToken = async (tokenName: string, value: string) => {
    setCopiedKey(tokenName);
    setToastMsg(`已复制 ${tokenName}: ${value}`);
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(`${tokenName}: ${value}`);
      } catch {
        // Clipboard permission may be unavailable in headless browser; UI state still updates cleanly.
      }
    }
  };

  return (
    <SpecShell
      title={`${designTokens.brand.name} (${designTokens.brand.english_name}) 视觉设计规范`}
      subtitle={designTokens.brand.theme_concept}
    >
      <section className="xj-card" style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
          <h2 className="xj-heading-2">1. 响应式断点与容器查询契约</h2>
          {copiedKey ? <Badge tone="success">最近复制：{copiedKey}</Badge> : null}
        </div>
        <div className="xj-kpi-strip">
          {Object.entries(designTokens.breakpoints).map(([name, bp]) => (
            <div key={name} className="xj-kpi-card">
              <span className="xj-heading-3">{name}</span>
              <span className="xj-mono">
                {bp.capture_viewport.width} × {bp.capture_viewport.height}
              </span>
              <span className="xj-caption">
                {'min_width' in bp ? `≥ ${bp.min_width}px` : `< ${(bp.max_width ?? 639) + 1}px`}
              </span>
            </div>
          ))}
        </div>
      </section>

      <section style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
        <h2 className="xj-heading-2">2. 色彩系统（点击色卡复制 CSS 变量）</h2>
        <div className="xj-swatch-grid">
          {Object.entries(designTokens.colors).map(([key, hex]) => {
            const cssVar = `--color-${key.replace(/_/g, '-')}`;
            return (
              <button
                key={key}
                type="button"
                className="xj-swatch-card"
                data-interaction-id="spec-tok-copy"
                data-widget-type="card"
                onClick={() => void handleCopyToken(cssVar, hex)}
              >
                <span className="xj-swatch-card__chip" style={{ background: hex }} />
                <span className="xj-swatch-card__meta">
                  <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
                    <strong className="xj-heading-3">{key}</strong>
                    <Copy size={14} />
                  </span>
                  <span className="xj-mono">{hex}</span>
                  <span className="xj-micro">{cssVar}</span>
                </span>
              </button>
            );
          })}
        </div>
      </section>

      <section className="xj-card" style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
        <h2 className="xj-heading-2">3. 流体排版字号阶梯（clamp）</h2>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          {Object.entries(designTokens.typography.scale).map(([name, spec]) => (
            <div
              key={name}
              style={{
                display: 'flex',
                alignItems: 'baseline',
                justifyContent: 'space-between',
                gap: '12px',
                paddingBlockEnd: '8px',
                borderBlockEnd: '1px solid var(--color-border-default)',
                flexWrap: 'wrap',
              }}
            >
              <span style={{ fontSize: spec.fluid, lineHeight: spec.lineHeight, fontWeight: spec.weight }}>
                校聚校园活动 · {name}
              </span>
              <span className="xj-mono">
                {spec.size}px / {spec.fluid}
              </span>
            </div>
          ))}
        </div>
      </section>

      <section className="xj-card" style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
        <h2 className="xj-heading-2">4. 核心原语与状态标签样板</h2>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center' }}>
          <Button variant="primary">主行动按钮</Button>
          <Button variant="accent">候补/青春值按钮</Button>
          <Button variant="secondary">次级按钮</Button>
          <Button variant="danger">危险确认</Button>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
          <ActivityStatusTag status="pending_review" />
          <ActivityStatusTag status="published" />
          <ActivityStatusTag status="cancelled" />
          <TicketStatusTag status="waitlisted" />
          <TicketStatusTag status="active" />
          <TicketStatusTag status="checked_in" />
        </div>
        <p className="xj-caption">
          图标规范：{designTokens.icon_library} · 移动端触控热区 ≥ {designTokens.touch_targets.min_size_px}px
        </p>
      </section>

      <Toast id="spec-toast" message={toastMsg} onDismiss={() => setToastMsg(null)} />
    </SpecShell>
  );
}
