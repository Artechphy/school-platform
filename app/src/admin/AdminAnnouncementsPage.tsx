import { useMemo, useState } from 'react';
import { Archive, Megaphone, Send } from 'lucide-react';
import { usePlatformStore } from '../store/usePlatformStore';
import type { AnnouncementItem } from '../store/types';
import { AdminShell } from '../components/shell/AdminShell';
import { Badge } from '../components/primitives/Badge';
import { Button } from '../components/primitives/Button';
import { ModalDialog } from '../components/primitives/ModalDialog';
import { ResponsiveTable, type TableColumn } from '../components/primitives/ResponsiveTable';
import { TablePager, pageRows } from '../components/primitives/TablePager';
import { Toast } from '../components/primitives/Toast';
import { rpBind, rpCol, rpKey, rpSwitch } from '../components/rp';

export function AdminAnnouncementsPage() {
  const announcements = usePlatformStore((s) => s.announcements);
  const users = usePlatformStore((s) => s.users);
  const publishAnnouncement = usePlatformStore((s) => s.publishAnnouncement);
  const archiveAnnouncement = usePlatformStore((s) => s.archiveAnnouncement);

  const [title, setTitle] = useState('');
  const [level, setLevel] = useState<AnnouncementItem['level']>('important');
  const [content, setContent] = useState('');
  const [page, setPage] = useState(1);
  const [confirmArchiveId, setConfirmArchiveId] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const publishedCount = useMemo(
    () => announcements.filter((a) => a.status === 'published').length,
    [announcements],
  );
  const mobileAudienceCount = useMemo(
    () => users.filter((u) => u.role !== 'admin').length,
    [users],
  );
  const archiveTarget = announcements.find((a) => a.id === confirmArchiveId) ?? null;

  const handlePublish = () => {
    const res = publishAnnouncement({
      title: title.trim() || '校聚平台周末活动核销与安全出行提示',
      content: content.trim() || '请已报名同学按时凭电子票二维码核销签到，如需退票请提前释放名额给候补同学。',
      level,
    });
    setToastMsg(res.message);
    if (res.ok) {
      setTitle('');
      setContent('');
      setPage(1);
    }
  };

  const columns: TableColumn<AnnouncementItem>[] = [
    {
      key: 'level',
      label: '级别',
      render: (row) => (
        <span style={{ display: 'inline-flex' }} {...rpSwitch('level', row.level)}>
          <Badge tone={row.level === 'important' ? 'orange' : row.level === 'warning' ? 'warning' : 'blue'}>
            {row.level === 'important' ? '置顶公告' : row.level === 'warning' ? '重要提醒' : '平台通知'}
          </Badge>
        </span>
      ),
    },
    {
      key: 'status',
      label: '状态',
      render: (row) => (
        <span style={{ display: 'inline-flex' }} {...rpSwitch('status', row.status)}>
          <Badge tone={row.status === 'published' ? 'success' : 'neutral'}>
            {row.status === 'published' ? '发布中' : '已下线'}
          </Badge>
        </span>
      ),
    },
    {
      key: 'author',
      label: '发布人与时间',
      render: (row) => (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
          <span {...rpCol('author')}>{row.authorName}</span>
          <span className="xj-micro" {...rpCol('time')}>{row.createdAt.slice(0, 16).replace('T', ' ')}</span>
        </div>
      ),
    },
    {
      key: 'actions',
      label: '管理操作',
      render: (row) => (
        <span style={{ display: 'inline-flex' }} {...rpSwitch('status', row.status)}>
          {row.status === 'published' ? (
            <Button
              variant="secondary"
              size="sm"
              data-interaction-id="adm-ann-archive"
              onClick={() => setConfirmArchiveId(row.id)}
            >
              <Archive size={15} strokeWidth={1.75} />
              <span>下线公告</span>
            </Button>
          ) : (
            <span className="xj-caption">已归档下线</span>
          )}
        </span>
      ),
    },
  ];

  return (
    <AdminShell title="平台系统公告管理">
      <section className="xj-kpi-strip" aria-label="公告推送概览">
        <div className="xj-kpi-card">
          <span className="xj-caption">累计公告总数</span>
          <strong className="xj-kpi-card__value" data-admin-ann-total={announcements.length} {...rpBind('admin_announcements_total', announcements.length)}>
            {announcements.length}
          </strong>
        </div>
        <div className="xj-kpi-card">
          <span className="xj-caption">当前在线公告</span>
          <strong className="xj-kpi-card__value" data-admin-ann-published={publishedCount} {...rpBind('kpi_ann_online', publishedCount)}>
            {publishedCount}
          </strong>
        </div>
        <div className="xj-kpi-card">
          <span className="xj-caption">覆盖移动端用户</span>
          <strong className="xj-kpi-card__value">{mobileAudienceCount}</strong>
        </div>
      </section>

      <section className="xj-card xj-compose-card">
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span className="xj-icon-tile">
            <Megaphone size={18} strokeWidth={1.75} />
          </span>
          <h2 className="xj-heading-2">发布新系统公告</h2>
        </div>

        <div className="xj-compose-card__fields">
          <label className="xj-field">
            <span className="xj-field__label">公告标题</span>
            <input
              type="text"
              className="xj-input"
              placeholder="例如：本周六校园十佳决赛入场核销指引"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              data-ann-input="title"
            />
          </label>
          <label className="xj-field">
            <span className="xj-field__label">公告重要级别</span>
            <select
              className="xj-select"
              value={level}
              onChange={(e) => setLevel(e.target.value as AnnouncementItem['level'])}
              data-ann-input="level"
            >
              <option value="important">置顶公告</option>
              <option value="warning">重要提醒</option>
              <option value="info">普通平台通知</option>
            </select>
          </label>
        </div>

        <label className="xj-field">
          <span className="xj-field__label">公告正文（发布后推送到移动端消息中心）</span>
          <textarea
            className="xj-textarea"
            placeholder="请输入通知正文…"
            value={content}
            onChange={(e) => setContent(e.target.value)}
            data-ann-input="content"
          />
        </label>

        <div className="xj-compose-card__action">
          <Button
            variant="primary"
            primaryAction
            data-interaction-id="adm-ann-publish"
            onClick={handlePublish}
          >
            <Send size={16} strokeWidth={1.75} />
            <span>发布公告</span>
          </Button>
        </div>
      </section>

      <ResponsiveTable
        caption="平台系统公告列表"
        captionId="admin-announcements-table"
        rows={pageRows(announcements, page)}
        repeater={{ id: 'admin_announcements', row: (row) => ({ status: row.status }) }}
        markKey={(row) => rpKey(row.id)}
        rowKey={(row) => row.id}
        rowHeaderLabel="公告标题与摘要"
        rowHeader={(row) => (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <span className="xj-ellipsis" {...rpCol('title')}>{row.title}</span>
            <span className="xj-caption xj-ellipsis" style={{ fontWeight: 400 }} {...rpCol('content')}>{row.content}</span>
          </div>
        )}
        columns={columns}
      />
      <TablePager id="admin_announcements" page={page} total={announcements.length} onChange={setPage} />

      <ModalDialog
        open={Boolean(archiveTarget)}
        onClose={() => setConfirmArchiveId(null)}
        title="确认下线该系统公告？"
        footer={
          <>
            <Button variant="secondary" autoFocus onClick={() => setConfirmArchiveId(null)}>
              取消
            </Button>
            <Button
              variant="danger"
              data-confirm-archive="true"
              onClick={() => {
                if (archiveTarget) {
                  const res = archiveAnnouncement(archiveTarget.id);
                  setToastMsg(res.message);
                }
                setConfirmArchiveId(null);
              }}
            >
              确认下线
            </Button>
          </>
        }
      >
        <p>
          确认下线系统公告「<strong {...rpBind('target_title', archiveTarget?.title ?? '')}>{archiveTarget?.title}</strong>」？下线后移动端消息中心公告栏将不再展示该条公告。
        </p>
      </ModalDialog>

      <Toast id="admin-ann-toast" message={toastMsg} onDismiss={() => setToastMsg(null)} />
    </AdminShell>
  );
}
