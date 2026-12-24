import { useState } from 'react';
import { Copy } from 'lucide-react';
import { designTokens } from '../specs';
import { SpecShell } from '../components/shell/SpecShell';
import { Badge } from '../components/primitives/Badge';
import { Button } from '../components/primitives/Button';
import { ActivityStatusTag, TicketStatusTag } from '../components/primitives/StatusTag';
import { Toast } from '../components/primitives/Toast';
import { rpBind, rpState } from '../components/rp';

const COLOR_LABELS: Record<string, { name: string; usage: string }> = {
  brand_primary: { name: '品牌蓝', usage: '主按钮、选中态、链接' },
  brand_primary_hover: { name: '品牌蓝 · 按下', usage: '主按钮按下反馈' },
  brand_primary_soft: { name: '品牌蓝 · 浅底', usage: '图标底托、分类标签' },
  brand_accent: { name: '活力橙', usage: '候补、热度、强调操作' },
  brand_accent_soft: { name: '活力橙 · 浅底', usage: '橙色标签与底托' },
  youth_gold: { name: '青春金', usage: '青春值、票价' },
  youth_gold_soft: { name: '青春金 · 浅底', usage: '积分标签底色' },
  semantic_success: { name: '成功绿', usage: '已认证、已签到' },
  semantic_success_soft: { name: '成功绿 · 浅底', usage: '成功提示背景' },
  semantic_warning: { name: '提醒黄', usage: '待审核、临期' },
  semantic_warning_soft: { name: '提醒黄 · 浅底', usage: '提醒提示背景' },
  semantic_danger: { name: '危险红', usage: '封禁、取消、退款' },
  semantic_danger_soft: { name: '危险红 · 浅底', usage: '错误提示背景' },
  semantic_info: { name: '信息蓝', usage: '中性说明提示' },
  bg_page_mobile: { name: '移动端页面底色', usage: '学生端与组织者端' },
  bg_page_admin: { name: '后台页面底色', usage: '管理后台' },
  bg_surface: { name: '卡片白', usage: '卡片、弹窗、表格' },
  bg_subtle: { name: '次级底色', usage: '表头、分组背景' },
  border_default: { name: '常规描边', usage: '卡片与分割线' },
  border_strong: { name: '加重描边', usage: '输入框、次按钮' },
  text_primary: { name: '主要文字', usage: '标题与正文' },
  text_secondary: { name: '次要文字', usage: '说明与副标题' },
  text_muted: { name: '弱化文字', usage: '辅助信息、占位' },
  text_inverse: { name: '反白文字', usage: '深色底上的文字' },
};

const TYPE_LABELS: Record<string, string> = {
  display: '大标题数字',
  h1: '页面标题',
  h2: '区块标题',
  h3: '卡片标题',
  body: '正文',
  caption: '辅助说明',
  micro: '微型标注',
};

const CANVAS_SPECS = [
  { title: '移动端画板', size: '390 × 844', note: '状态栏 44 · 底部导航 56 · 页边距 16' },
  { title: '管理后台画板', size: '1440 × 900', note: '侧边栏 228 · 顶栏 60 · 内边距 24' },
  { title: '最小触控热区', size: '44 × 44', note: '按钮、标签与列表项均满足' },
  { title: '圆角层级', size: '8 / 12 / 16', note: '按钮与输入框 / 卡片 / 弹窗' },
];

export function DesignTokensPage() {
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const handleCopyToken = async (tokenName: string, value: string) => {
    setCopiedKey(tokenName);
    setToastMsg(`已复制${tokenName} ${value}`);
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(value);
      } catch {
        // Clipboard permission may be unavailable in headless browser; UI state still updates cleanly.
      }
    }
  };

  return (
    <SpecShell
      title={`${designTokens.brand.name}视觉设计规范`}
      subtitle={designTokens.brand.theme_concept}
    >
      <section className="xj-card" style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
          <h2 className="xj-heading-2">1. 设计尺寸与栅格</h2>
          <span style={{ display: 'inline-flex', minInlineSize: '1px' }} {...rpState('token_copied', copiedKey ? 1 : 0)}>
            {copiedKey ? <Badge tone="success"><span {...rpBind('token_name', copiedKey)}>最近复制：{copiedKey}</span></Badge> : null}
          </span>
        </div>
        <div className="xj-kpi-strip">
          {CANVAS_SPECS.map((item) => (
            <div key={item.title} className="xj-kpi-card">
              <span className="xj-caption">{item.title}</span>
              <strong className="xj-heading-2">{item.size}</strong>
              <span className="xj-caption">{item.note}</span>
            </div>
          ))}
        </div>
      </section>

      <section style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
        <h2 className="xj-heading-2">2. 色彩系统（点击色卡复制色值）</h2>
        <div className="xj-swatch-grid">
          {Object.entries(designTokens.colors).map(([key, hex]) => {
            const meta = COLOR_LABELS[key] ?? { name: key, usage: '' };
            return (
              <button
                key={key}
                type="button"
                className="xj-swatch-card"
                data-interaction-id="spec-tok-copy"
                data-widget-type="card"
                onClick={() => void handleCopyToken(meta.name, hex)}
              >
                <span className="xj-swatch-card__chip" style={{ background: hex }} />
                <span className="xj-swatch-card__meta">
                  <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
                    <strong className="xj-heading-3">{meta.name}</strong>
                    <Copy size={14} strokeWidth={1.75} />
                  </span>
                  <span className="xj-mono">{hex}</span>
                  <span className="xj-micro">{meta.usage}</span>
                </span>
              </button>
            );
          })}
        </div>
      </section>

      <section className="xj-card" style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
        <h2 className="xj-heading-2">3. 字号层级</h2>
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
                校聚校园活动 · {TYPE_LABELS[name] ?? name}
              </span>
              <span className="xj-mono">
                {spec.size}px · 行高 {spec.lineHeight} · 字重 {spec.weight}
              </span>
            </div>
          ))}
        </div>
      </section>

      <section className="xj-card" style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
        <h2 className="xj-heading-2">4. 按钮、状态标签与图标</h2>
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
          图标统一使用 1.75px 线宽的线性图标：次要信息 14px 灰色；功能入口置于 32px 浅色圆角底托内。
        </p>
      </section>

      <Toast id="spec-toast" message={toastMsg} onDismiss={() => setToastMsg(null)} />
    </SpecShell>
  );
}
