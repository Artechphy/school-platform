import { useMemo, useState } from 'react';
import { Ban, CheckCircle2, Eye, ShieldCheck, XCircle } from 'lucide-react';
import { usePlatformStore } from '../store/usePlatformStore';
import type { User } from '../store/types';
import { AdminShell } from '../components/shell/AdminShell';
import { Badge } from '../components/primitives/Badge';
import { Button } from '../components/primitives/Button';
import { ModalDialog } from '../components/primitives/ModalDialog';
import { ResponsiveTable, type TableColumn } from '../components/primitives/ResponsiveTable';
import { Toast } from '../components/primitives/Toast';
import { rpArg, rpBind, rpKey, rpState } from '../components/rp';

const VERIFY_LABELS: Record<string, string> = {
  verified: '已认证',
  pending: '待审核',
  rejected: '已驳回',
  unverified: '未认证',
};

export function AdminUsersPage() {
  const users = usePlatformStore((s) => s.users);
  const approveUserVerification = usePlatformStore((s) => s.approveUserVerification);
  const rejectUserVerification = usePlatformStore((s) => s.rejectUserVerification);
  const setUserBanned = usePlatformStore((s) => s.setUserBanned);

  const [auditTab, setAuditTab] = useState<'student-audit' | 'org-audit'>('student-audit');
  const [inspectUserId, setInspectUserId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [banTargetId, setBanTargetId] = useState<string | null>(null);
  const [banReason, setBanReason] = useState('恶意刷票或发布违规活动信息');
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const filteredUsers = useMemo(() => {
    const targetRole = auditTab === 'student-audit' ? 'student' : 'organizer';
    return users
      .filter((u) => u.role === targetRole)
      .sort((a, b) => {
        if (!a.verified && b.verified) return -1;
        if (a.verified && !b.verified) return 1;
        return 0;
      });
  }, [users, auditTab]);

  const counts = useMemo(
    () => ({
      total: users.length,
      pending: users.filter((u) => !u.verified && u.role !== 'admin').length,
      verified: users.filter((u) => u.verified).length,
      banned: users.filter((u) => u.banned).length,
    }),
    [users],
  );

  const inspectedUser = users.find((u) => u.id === inspectUserId) ?? null;
  const banTargetUser = users.find((u) => u.id === banTargetId) ?? null;

  const columns: TableColumn<User>[] = [
    {
      key: 'role',
      label: '角色与信用',
      render: (row) => (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: '4px' }}>
          <Badge tone={row.role === 'organizer' ? 'orange' : 'blue'}>
            {row.role === 'organizer' ? '校园组织' : '学生用户'}
          </Badge>
          <span className="xj-caption">信用 {row.creditScore} · 青春值 {row.youthPoints}</span>
        </div>
      ),
    },
    {
      key: 'status',
      label: '认证与账号状态',
      render: (row) => (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
          <span
            style={{ display: 'inline-flex' }}
            {...rpState(`verify_${rpKey(row.id)}`, row.verified ? 'verified' : row.verificationStatus ?? 'unverified')}
          >
            <Badge
              tone={
                row.verified
                  ? 'success'
                  : row.verificationStatus === 'pending'
                    ? 'warning'
                    : 'neutral'
              }
            >
              {VERIFY_LABELS[row.verified ? 'verified' : row.verificationStatus ?? 'unverified']}
            </Badge>
          </span>
          <span style={{ display: 'inline-flex' }} {...rpState(`ban_${rpKey(row.id)}`, row.banned ? 1 : 0)}>
            {row.banned ? <Badge tone="danger">已封禁</Badge> : null}
          </span>
        </div>
      ),
    },
    {
      key: 'actions',
      label: '资质审核与风控操作',
      render: (row) => (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
          <Button
            variant="secondary"
            size="sm"
            data-rp-action="user-inspect"
            {...rpArg(rpKey(row.id))}
            onClick={() => {
              setRejectReason('');
              setInspectUserId(row.id);
            }}
          >
            <Eye size={15} strokeWidth={1.75} />
            <span>凭证详情</span>
          </Button>
          <span style={{ display: 'inline-flex' }} {...rpState(`ban_${rpKey(row.id)}`, row.banned ? 1 : 0)}>
          {row.banned ? (
            <Button
              variant="secondary"
              size="sm"
              data-interaction-id="adm-usr-ban"
              data-user-id={row.id}
              {...rpArg(rpKey(row.id))}
              onClick={() => {
                const res = setUserBanned(row.id, false);
                setToastMsg(res.message);
              }}
            >
              <ShieldCheck size={15} strokeWidth={1.75} />
              <span>解除封禁</span>
            </Button>
          ) : (
            <Button
              variant="danger"
              size="sm"
              data-interaction-id="adm-usr-ban"
              data-user-id={row.id}
              {...rpArg(rpKey(row.id))}
              onClick={() => setBanTargetId(row.id)}
            >
              <Ban size={15} strokeWidth={1.75} />
              <span>封禁账号</span>
            </Button>
          )}
          </span>
          <span
            style={{ display: 'inline-flex' }}
            {...rpState(`verify_${rpKey(row.id)}`, row.verified ? 'verified' : row.verificationStatus ?? 'unverified')}
          >
            {!row.verified ? (
              <Button
                variant="primary"
                size="sm"
                data-interaction-id="adm-usr-approve"
                data-user-id={row.id}
                {...rpArg(rpKey(row.id))}
                onClick={() => {
                  const res = approveUserVerification(row.id);
                  setToastMsg(res.message);
                }}
              >
                <CheckCircle2 size={15} strokeWidth={1.75} />
                <span>通过认证</span>
              </Button>
            ) : null}
          </span>
        </div>
      ),
    },
  ];

  return (
    <AdminShell title="用户与组织资质审核管理">
      <section className="xj-kpi-strip" aria-label="用户风控汇总">
        <div className="xj-kpi-card">
          <span className="xj-caption">平台账号总数</span>
          <strong className="xj-kpi-card__value" {...rpBind('kpi_user_total', counts.total)}>{counts.total}</strong>
        </div>
        <div className="xj-kpi-card">
          <span className="xj-caption">待审核 / 未认证</span>
          <strong className="xj-kpi-card__value" {...rpBind('kpi_user_pending', counts.pending)}>{counts.pending}</strong>
        </div>
        <div className="xj-kpi-card">
          <span className="xj-caption">已通过认证</span>
          <strong className="xj-kpi-card__value" {...rpBind('kpi_user_verified', counts.verified)}>{counts.verified}</strong>
        </div>
        <div className="xj-kpi-card">
          <span className="xj-caption">已封禁拦截</span>
          <strong className="xj-kpi-card__value" {...rpBind('kpi_user_banned', counts.banned)}>{counts.banned}</strong>
        </div>
      </section>

      <section className="xj-toolbar-row" aria-label="审核维度切换">
        <div className="xj-pill-row" role="tablist" aria-label="学生与组织审核列表切换">
          <button
            type="button"
            role="tab"
            aria-selected={auditTab === 'student-audit'}
            aria-pressed={auditTab === 'student-audit'}
            className="xj-pill"
            data-audit-tab="student-audit"
            onClick={() => setAuditTab('student-audit')}
          >
            学生实名认证审核（{users.filter((u) => u.role === 'student').length}）
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={auditTab === 'org-audit'}
            aria-pressed={auditTab === 'org-audit'}
            className="xj-pill"
            data-audit-tab="org-audit"
            onClick={() => setAuditTab('org-audit')}
          >
            校园组织资质审核（{users.filter((u) => u.role === 'organizer').length}）
          </button>
        </div>
      </section>

      <ResponsiveTable
        caption="用户实名与组织资质审核列表"
        captionId="admin-users-table-caption"
        rows={filteredUsers}
        rowKey={(row) => row.id}
        rowHeaderLabel="账号名称"
        rowHeader={(row) => (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <span>{row.name}</span>
            <span className="xj-micro">
              {row.phone ? row.phone.replace(/^(\d{3})\d{4}/, '$1****') : '未绑定手机'}
            </span>
          </div>
        )}
        columns={columns}
      />

      <ModalDialog
        open={Boolean(inspectedUser)}
        onClose={() => setInspectUserId(null)}
        title={inspectedUser ? `资质材料详情：${inspectedUser.name}` : '资质详情'}
        variant="drawer"
        footer={
          inspectedUser ? (
            <>
              {!inspectedUser.verified ? (
                <>
                  <Button
                    variant="danger"
                    size="sm"
                    onClick={() => {
                      const res = rejectUserVerification(inspectedUser.id, rejectReason);
                      setToastMsg(res.message);
                      if (res.ok) setInspectUserId(null);
                    }}
                  >
                    <XCircle size={15} strokeWidth={1.75} />
                    <span>驳回申请</span>
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    data-interaction-id="adm-usr-approve"
                    onClick={() => {
                      const res = approveUserVerification(inspectedUser.id);
                      setToastMsg(res.message);
                      if (res.ok) setInspectUserId(null);
                    }}
                  >
                    <CheckCircle2 size={15} strokeWidth={1.75} />
                    <span>通过认证</span>
                  </Button>
                </>
              ) : null}
              <Button variant="secondary" size="sm" onClick={() => setInspectUserId(null)}>
                关闭
              </Button>
            </>
          ) : null
        }
      >
        {inspectedUser ? (
          <>
            <figure className="xj-detail-hero">
              <img
                src={
                  inspectedUser.verificationSubmission?.proofAsset ??
                  (inspectedUser.role === 'organizer'
                    ? '/assets/proof-org-cert.jpg'
                    : '/assets/proof-student-card.jpg')
                }
                alt={`${inspectedUser.name} 认证凭证`}
              />
            </figure>
            <div className="xj-card" style={{ padding: '12px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <div>主体名称：{inspectedUser.verificationSubmission?.realName ?? inspectedUser.name}</div>
              <div style={{ display: 'grid', gap: '6px' }} {...rpState(`submitted_${rpKey(inspectedUser.id)}`, inspectedUser.verificationSubmission ? 1 : 0)}>
                <div>证件/备案号：{inspectedUser.verificationSubmission?.idNumber ?? '校内默认学籍同步'}</div>
                <div>所属院系/单位：{inspectedUser.verificationSubmission?.department ?? '校团委认证库'}</div>
              </div>
              <div {...rpState(`verify_${rpKey(inspectedUser.id)}`, inspectedUser.verified ? 'verified' : inspectedUser.verificationStatus ?? 'unverified')}>当前状态：{VERIFY_LABELS[inspectedUser.verified ? 'verified' : inspectedUser.verificationStatus ?? 'unverified']}</div>
            </div>
            {!inspectedUser.verified ? (
              <label className="xj-field">
                <span className="xj-field__label">驳回理由（驳回时必填）</span>
                <textarea
                  className="xj-textarea"
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  placeholder="例如：学籍照片模糊或组织备案号不一致"
                />
              </label>
            ) : null}
          </>
        ) : null}
      </ModalDialog>

      <ModalDialog
        open={Boolean(banTargetUser)}
        onClose={() => setBanTargetId(null)}
        title="确认封禁违规账号？"
        footer={
          <>
            <Button variant="secondary" autoFocus onClick={() => setBanTargetId(null)}>
              取消
            </Button>
            <Button
              variant="danger"
              data-confirm-ban="true"
              onClick={() => {
                if (!banTargetUser) return;
                const res = setUserBanned(banTargetUser.id, true, banReason);
                setToastMsg(res.message);
                setBanTargetId(null);
              }}
            >
              确认封禁账号
            </Button>
          </>
        }
      >
        <p>
          确认封禁账号 <strong {...rpBind('target_title', banTargetUser?.name ?? '')}>{banTargetUser?.name}</strong>？封禁后该账号在移动端无法登录、无法报名购票或发布活动。
        </p>
        <label className="xj-field">
          <span className="xj-field__label">封禁原因</span>
          <input
            type="text"
            className="xj-input"
            value={banReason}
            onChange={(e) => setBanReason(e.target.value)}
          />
        </label>
      </ModalDialog>

      <Toast id="admin-users-toast" message={toastMsg} onDismiss={() => setToastMsg(null)} />
    </AdminShell>
  );
}
