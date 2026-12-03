import { useId, useMemo, useState, type FormEvent } from 'react';
import { CheckCircle2, Save, Search, XCircle } from 'lucide-react';
import { usePlatformStore } from '../store/usePlatformStore';
import type { PointsLedgerEntry, RedemptionRecord } from '../store/types';
import { AdminShell } from '../components/shell/AdminShell';
import { Badge } from '../components/primitives/Badge';
import { Button } from '../components/primitives/Button';
import { ModalDialog } from '../components/primitives/ModalDialog';
import { ResponsiveTable, type TableColumn } from '../components/primitives/ResponsiveTable';
import { Toast } from '../components/primitives/Toast';

type AdminPointsTab = 'rules-config' | 'redemption-audit';

const REDEMPTION_STATUS_META: Record<
  RedemptionRecord['status'],
  { label: string; tone: 'success' | 'warning' | 'danger' | 'neutral' }
> = {
  completed: { label: '自动发放完成', tone: 'success' },
  pending_audit: { label: '待审核发放', tone: 'warning' },
  approved: { label: '已核准发放', tone: 'success' },
  rejected: { label: '已驳回退分', tone: 'danger' },
};

export function AdminPointsPage() {
  const checkinInputId = useId();
  const reviewInputId = useId();
  const inviteInputId = useId();
  const publishInputId = useId();
  const validityInputId = useId();
  const ledgerSearchId = useId();

  const users = usePlatformStore((s) => s.users);
  const pointsRules = usePlatformStore((s) => s.pointsRules);
  const pointsLedger = usePlatformStore((s) => s.pointsLedger);
  const redemptions = usePlatformStore((s) => s.redemptions);
  const updatePointsRules = usePlatformStore((s) => s.updatePointsRules);
  const reviewRedemption = usePlatformStore((s) => s.reviewRedemption);

  const [activeTab, setActiveTab] = useState<AdminPointsTab>('rules-config');
  const [checkinVal, setCheckinVal] = useState(String(pointsRules.checkin));
  const [reviewVal, setReviewVal] = useState(String(pointsRules.review));
  const [inviteVal, setInviteVal] = useState(String(pointsRules.invite_friend));
  const [publishVal, setPublishVal] = useState(String(pointsRules.publish_quality_activity));
  const [validityVal, setValidityVal] = useState(String(pointsRules.validityDays));
  const [ledgerKeyword, setLedgerKeyword] = useState('');
  const [rejectTargetId, setRejectTargetId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('本批联名帆布袋库存已兑完，积分已全额退还');
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const userName = (userId: string) => users.find((u) => u.id === userId)?.name ?? userId;

  const filteredLedger = useMemo(() => {
    const q = ledgerKeyword.trim().toLowerCase();
    if (!q) return pointsLedger;
    return pointsLedger.filter((entry) => {
      const holder = userName(entry.userId).toLowerCase();
      return (
        holder.includes(q) ||
        entry.userId.toLowerCase().includes(q) ||
        entry.reason.toLowerCase().includes(q)
      );
    });
  }, [pointsLedger, ledgerKeyword, users]);

  const sortedRedemptions = useMemo(() => {
    return [...redemptions].sort((a, b) => {
      if (a.status === 'pending_audit' && b.status !== 'pending_audit') return -1;
      if (a.status !== 'pending_audit' && b.status === 'pending_audit') return 1;
      return b.createdAt.localeCompare(a.createdAt);
    });
  }, [redemptions]);

  const pendingAuditsCount = redemptions.filter((r) => r.status === 'pending_audit').length;
  const rejectTarget = redemptions.find((r) => r.id === rejectTargetId) ?? null;

  const handleSaveRules = (e: FormEvent) => {
    e.preventDefault();
    const res = updatePointsRules({
      checkin: Number(checkinVal),
      review: Number(reviewVal),
      invite_friend: Number(inviteVal),
      publish_quality_activity: Number(publishVal),
      validityDays: Number(validityVal),
    });
    setToastMsg(res.message);
  };

  const ledgerColumns: TableColumn<PointsLedgerEntry>[] = [
    {
      key: 'reason',
      label: '变动原因',
      render: (row) => row.reason,
    },
    {
      key: 'delta',
      label: '分值变动',
      render: (row) => (
        <Badge tone={row.delta >= 0 ? 'success' : 'orange'}>
          {row.delta >= 0 ? `+${row.delta}` : row.delta}
        </Badge>
      ),
    },
    {
      key: 'dates',
      label: '发放与有效期',
      render: (row) => (
        <span className="xj-caption">
          {row.createdAt.slice(0, 10)} · 至 {row.expiresAt.slice(0, 10)}
        </span>
      ),
    },
  ];

  const redemptionColumns: TableColumn<RedemptionRecord>[] = [
    {
      key: 'item',
      label: '兑换商品与分值',
      render: (row) => (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
          <span>{row.itemTitle}</span>
          <span className="xj-caption">消耗 {row.cost} 青春值 · {row.createdAt.slice(0, 16).replace('T', ' ')}</span>
        </div>
      ),
    },
    {
      key: 'status',
      label: '审核状态',
      render: (row) => {
        const meta = REDEMPTION_STATUS_META[row.status];
        return <Badge tone={meta.tone}>{meta.label}</Badge>;
      },
    },
    {
      key: 'actions',
      label: '审核操作',
      render: (row) =>
        row.status === 'pending_audit' ? (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
            <Button
              variant="primary"
              size="sm"
              data-interaction-id="adm-pts-redeem-approve"
              onClick={() => {
                const res = reviewRedemption(row.id, true);
                setToastMsg(res.message);
              }}
            >
              <CheckCircle2 size={14} />
              <span>核准发放</span>
            </Button>
            <Button
              variant="danger"
              size="sm"
              onClick={() => setRejectTargetId(row.id)}
            >
              <XCircle size={14} />
              <span>驳回退分</span>
            </Button>
          </div>
        ) : (
          <span className="xj-caption">{row.rejectReason ?? '无需操作'}</span>
        ),
    },
  ];

  return (
    <AdminShell title="青春值发放、兑换审核与规则配置">
      <section className="xj-kpi-strip" aria-label="青春值全局规则与审计指标">
        <div className="xj-kpi-card">
          <span className="xj-caption">当前核销签到奖励</span>
          <strong className="xj-kpi-card__value" data-admin-checkin-rule={pointsRules.checkin}>
            +{pointsRules.checkin}
          </strong>
        </div>
        <div className="xj-kpi-card">
          <span className="xj-caption">积分有效期（天）</span>
          <strong className="xj-kpi-card__value">{pointsRules.validityDays}</strong>
        </div>
        <div className="xj-kpi-card">
          <span className="xj-caption">待审周边兑换</span>
          <strong className="xj-kpi-card__value">{pendingAuditsCount}</strong>
        </div>
        <div className="xj-kpi-card">
          <span className="xj-caption">积分流水总笔数</span>
          <strong className="xj-kpi-card__value">{pointsLedger.length}</strong>
        </div>
      </section>

      <div className="xj-tab-bar" role="tablist" aria-label="青春值规则与兑换审核切换">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'rules-config'}
          className="xj-tab"
          data-points-admin-tab="rules-config"
          onClick={() => setActiveTab('rules-config')}
        >
          规则配置与全站流水
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'redemption-audit'}
          className="xj-tab"
          data-points-admin-tab="redemption-audit"
          onClick={() => setActiveTab('redemption-audit')}
        >
          限量周边兑换审核（待审 {pendingAuditsCount}）
        </button>
      </div>

      {activeTab === 'rules-config' ? (
        <div className="xj-page-stack" role="tabpanel" aria-label="青春值规则配置与全站流水">
          <form
            className="xj-card"
            onSubmit={handleSaveRules}
            style={{ padding: '18px', display: 'flex', flexDirection: 'column', gap: '14px' }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
              <div>
                <h2 className="xj-heading-2">全局获取分值与有效期配置</h2>
                <p className="xj-caption">保存后写入共享状态引擎，移动端下一次扫码核销与评价立即按新规则入账。</p>
              </div>
              <Button
                type="submit"
                variant="primary"
                primaryAction
                data-interaction-id="adm-pts-rule-save"
              >
                <Save size={16} />
                <span>保存规则并实时同步移动端</span>
              </Button>
            </div>

            <div className="xj-form-grid">
              <div className="xj-field">
                <label htmlFor={checkinInputId} className="xj-field__label">
                  现场核销签到奖励（分/次）
                </label>
                <input
                  id={checkinInputId}
                  type="number"
                  min={0}
                  step={1}
                  required
                  className="xj-input"
                  data-rule-input="checkin"
                  value={checkinVal}
                  onChange={(e) => setCheckinVal(e.target.value)}
                />
              </div>

              <div className="xj-field">
                <label htmlFor={reviewInputId} className="xj-field__label">
                  活动首评奖励（分/次）
                </label>
                <input
                  id={reviewInputId}
                  type="number"
                  min={0}
                  step={1}
                  required
                  className="xj-input"
                  data-rule-input="review"
                  value={reviewVal}
                  onChange={(e) => setReviewVal(e.target.value)}
                />
              </div>

              <div className="xj-field">
                <label htmlFor={inviteInputId} className="xj-field__label">
                  邀请好友奖励（分/次）
                </label>
                <input
                  id={inviteInputId}
                  type="number"
                  min={0}
                  step={1}
                  required
                  className="xj-input"
                  data-rule-input="invite_friend"
                  value={inviteVal}
                  onChange={(e) => setInviteVal(e.target.value)}
                />
              </div>

              <div className="xj-field">
                <label htmlFor={publishInputId} className="xj-field__label">
                  组织优质活动激励（分/场）
                </label>
                <input
                  id={publishInputId}
                  type="number"
                  min={0}
                  step={1}
                  required
                  className="xj-input"
                  data-rule-input="publish_quality_activity"
                  value={publishVal}
                  onChange={(e) => setPublishVal(e.target.value)}
                />
              </div>

              <div className="xj-field">
                <label htmlFor={validityInputId} className="xj-field__label">
                  青春值有效期（天）
                </label>
                <input
                  id={validityInputId}
                  type="number"
                  min={1}
                  step={1}
                  required
                  className="xj-input"
                  data-rule-input="validityDays"
                  value={validityVal}
                  onChange={(e) => setValidityVal(e.target.value)}
                />
              </div>
            </div>
          </form>

          <section className="xj-page-stack">
            <div className="xj-toolbar-row">
              <h2 className="xj-heading-2">平台青春值发放与消耗记录（{filteredLedger.length}）</h2>
              <search>
                <div className="xj-field" style={{ minInlineSize: 'min(260px, 100%)' }}>
                  <label htmlFor={ledgerSearchId} className="sr-only">
                    检索青春值流水
                  </label>
                  <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                    <Search
                      size={16}
                      color="var(--color-text-muted)"
                      style={{ position: 'absolute', insetInlineStart: '12px', pointerEvents: 'none' }}
                    />
                    <input
                      id={ledgerSearchId}
                      type="search"
                      className="xj-input"
                      style={{ paddingInlineStart: '36px' }}
                      placeholder="按用户或原因检索流水..."
                      data-interaction-id="adm-pts-ledger"
                      value={ledgerKeyword}
                      onChange={(e) => setLedgerKeyword(e.target.value)}
                    />
                  </div>
                </div>
              </search>
            </div>

            <ResponsiveTable
              caption="平台青春值收支明细列表"
              captionId="admin-points-ledger-caption"
              rows={filteredLedger}
              rowKey={(row) => row.id}
              rowHeaderLabel="用户"
              rowHeader={(row) => (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                  <span>{userName(row.userId)}</span>
                  <span className="xj-micro">{row.userId}</span>
                </div>
              )}
              columns={ledgerColumns}
            />
          </section>
        </div>
      ) : (
        <div className="xj-page-stack" role="tabpanel" aria-label="限量周边兑换审核">
          <ResponsiveTable
            caption="限量周边及商品兑换审核列表"
            captionId="admin-points-redemptions-caption"
            rows={sortedRedemptions}
            rowKey={(row) => row.id}
            rowHeaderLabel="申请人"
            rowHeader={(row) => (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                <span>{userName(row.userId)}</span>
                <span className="xj-micro">{row.id}</span>
              </div>
            )}
            columns={redemptionColumns}
          />
        </div>
      )}

      <ModalDialog
        open={Boolean(rejectTarget)}
        onClose={() => setRejectTargetId(null)}
        title="确认驳回兑换申请并退还青春值？"
        footer={
          rejectTarget ? (
            <>
              <Button variant="secondary" autoFocus onClick={() => setRejectTargetId(null)}>
                取消
              </Button>
              <Button
                variant="danger"
                onClick={() => {
                  const res = reviewRedemption(rejectTarget.id, false, rejectReason);
                  setToastMsg(res.message);
                  if (res.ok) setRejectTargetId(null);
                }}
              >
                确认驳回并退还 {rejectTarget.cost} 分
              </Button>
            </>
          ) : null
        }
      >
        <p>
          驳回「<strong>{rejectTarget?.itemTitle}</strong>」申请后，系统将自动把 {rejectTarget?.cost} 青春值退还给 {rejectTarget ? userName(rejectTarget.userId) : ''}。
        </p>
        <label className="xj-field">
          <span className="xj-field__label">驳回说明</span>
          <input
            type="text"
            className="xj-input"
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
          />
        </label>
      </ModalDialog>

      <Toast id="admin-points-toast" message={toastMsg} onDismiss={() => setToastMsg(null)} />
    </AdminShell>
  );
}
