import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, CheckCheck, Megaphone, MessageSquare } from 'lucide-react';
import { usePlatformStore } from '../store/usePlatformStore';
import { AppShell } from '../components/shell/AppShell';
import { Badge } from '../components/primitives/Badge';
import { Button } from '../components/primitives/Button';
import { Toast } from '../components/primitives/Toast';
import { rpBind, rpKey, rpList, rpListItem, rpState } from '../components/rp';

type MessageTab = 'notifications' | 'chats' | 'announcements';

export function MessagesPage() {
  const navigate = useNavigate();
  const [tab, setTab] = useState<MessageTab>('notifications');
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const currentUser = usePlatformStore((s) => s.users.find((u) => u.id === s.currentUserId)!);
  const users = usePlatformStore((s) => s.users);
  const notifications = usePlatformStore((s) => s.notifications);
  const chatThreads = usePlatformStore((s) => s.chatThreads);
  const announcements = usePlatformStore((s) => s.announcements);
  const markNotificationRead = usePlatformStore((s) => s.markNotificationRead);
  const markAllNotificationsRead = usePlatformStore((s) => s.markAllNotificationsRead);

  const userNotifs = useMemo(
    () => notifications.filter((n) => n.userId === currentUser.id),
    [notifications, currentUser.id],
  );
  const businessNotifs = useMemo(
    () => userNotifs.filter((n) => n.category === 'business'),
    [userNotifs],
  );
  const announcementNotifs = useMemo(
    () => userNotifs.filter((n) => n.category === 'announcement'),
    [userNotifs],
  );
  const myThreads = useMemo(
    () =>
      chatThreads
        .filter((t) => t.studentId === currentUser.id || t.organizerId === currentUser.id)
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    [chatThreads, currentUser.id],
  );

  const publishedAnnouncements = useMemo(
    () => announcements.filter((a) => a.status === 'published'),
    [announcements],
  );

  const unreadBizCount = businessNotifs.filter((n) => !n.read).length;
  const unreadAnnCount = announcementNotifs.filter((n) => !n.read).length;
  const unreadChatCount = myThreads.reduce(
    (sum, t) =>
      sum +
      t.messages.filter(
        (m) => m.senderId !== currentUser.id && !m.readBy.includes(currentUser.id),
      ).length,
    0,
  );
  const totalUnread = unreadBizCount + unreadAnnCount + unreadChatCount;

  return (
    <AppShell>
      <div className="xj-page-stack">
        <section className="xj-card" style={{ padding: '16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', flexWrap: 'wrap' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <h1 className="xj-heading-1">消息与通知中心</h1>
              <span style={{ display: 'inline-flex' }} {...rpState('has_unread', totalUnread > 0 ? 1 : 0)}>
                <Badge tone={totalUnread > 0 ? 'danger' : 'success'}>
                  <span data-messages-unread-total={totalUnread} {...rpBind('unread_total', totalUnread)}>
                    {totalUnread > 0 ? `${totalUnread} 条未读` : '全部已读'}
                  </span>
                </Badge>
              </span>
            </div>
            <p className="xj-caption">报名动态、组织者私信与平台公告都在这里</p>
          </div>
          <Button
            variant="secondary"
            size="sm"
            data-interaction-id="m-msg-read"
            data-mark-all-read="true"
            {...rpState('has_unread', totalUnread > 0 ? 1 : 0)}
            disabled={totalUnread === 0}
            onClick={() => {
              const res = markAllNotificationsRead('all');
              setToastMsg(res.message);
            }}
          >
            <CheckCheck size={16} strokeWidth={1.75} />
            <span>全部标为已读</span>
          </Button>
        </section>

        <div className="xj-tab-bar" role="tablist" aria-label="消息中心分组">
          <button
            type="button"
            role="tab"
            className="xj-tab"
            aria-selected={tab === 'notifications'}
            data-interaction-id="m-msg-tab"
            data-msg-tab="notifications"
            onClick={() => setTab('notifications')}
          >
            业务通知<span {...rpBind('unread_business', unreadBizCount)}> {unreadBizCount} 未读</span>
          </button>
          <button
            type="button"
            role="tab"
            className="xj-tab"
            aria-selected={tab === 'chats'}
            data-interaction-id="m-msg-tab"
            data-msg-tab="chats"
            onClick={() => setTab('chats')}
          >
            站内私信<span {...rpBind('unread_chat', unreadChatCount)}> {unreadChatCount} 未读</span>
          </button>
          <button
            type="button"
            role="tab"
            className="xj-tab"
            aria-selected={tab === 'announcements'}
            data-interaction-id="m-msg-tab"
            data-msg-tab="announcements"
            onClick={() => setTab('announcements')}
          >
            系统公告<span {...rpBind('unread_ann', unreadAnnCount)}> {unreadAnnCount} 未读</span>
          </button>
        </div>

        {tab === 'notifications' ? (
          <section className="xj-page-stack" role="tabpanel" aria-label="业务通知列表">
            {businessNotifs.length === 0 ? (
              <div className="xj-card" style={{ padding: '24px', textAlign: 'center' }}>
                <p className="xj-heading-3">暂无业务状态通知</p>
                <p className="xj-caption">报名、退票、候补递补、核销与审核状态更新都会在这里通知你。</p>
              </div>
            ) : (
              businessNotifs.map((item) => (
                <article
                  key={item.id}
                  {...rpState('unread_business', item.read ? 0 : 1)}
                  className="xj-card"
                  style={{
                    padding: '16px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '8px',
                    borderColor: item.read ? undefined : 'var(--color-brand-primary)',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <Bell size={16} strokeWidth={1.75} color={item.read ? 'var(--color-text-muted)' : 'var(--color-brand-primary)'} />
                      <h2 className="xj-heading-3">{item.title}</h2>
                    </div>
                    <Badge tone={item.read ? 'neutral' : 'danger'}>
                      {item.read ? '已读' : '未读'}
                    </Badge>
                  </div>
                  <p style={{ color: 'var(--color-text-secondary)' }}>{item.content}</p>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
                    <span className="xj-micro">{item.createdAt.slice(0, 16).replace('T', ' ')}</span>
                    {!item.read ? (
                      <Button
                        variant="ghost"
                        size="sm"
                        data-interaction-id="m-msg-read"
                        data-notif-id={item.id}
                        onClick={() => {
                          const res = markNotificationRead(item.id);
                          setToastMsg(res.message);
                        }}
                      >
                        标为已读
                      </Button>
                    ) : null}
                  </div>
                </article>
              ))
            )}
          </section>
        ) : null}

        {tab === 'chats' ? (
          <section className="xj-page-stack" role="tabpanel" aria-label="站内私信会话列表">
            {myThreads.length === 0 ? (
              <div className="xj-card" style={{ padding: '24px', textAlign: 'center' }}>
                <p className="xj-heading-3">暂无站内私信会话</p>
                <p className="xj-caption">可在任意活动详情页点击「私信」直接联系主办方。</p>
              </div>
            ) : (
              myThreads.map((thread) => {
                const peerId = thread.studentId === currentUser.id ? thread.organizerId : thread.studentId;
                const peer = users.find((u) => u.id === peerId);
                const latestMsg = thread.messages[thread.messages.length - 1];
                const threadUnread = thread.messages.filter(
                  (m) => m.senderId !== currentUser.id && !m.readBy.includes(currentUser.id),
                ).length;

                return (
                  <button
                    key={thread.id}
                    type="button"
                    className="xj-thread-item"
                    data-interaction-id="m-msg-open-chat"
                    data-thread-id={thread.id}
                    {...rpState('unread_chat', threadUnread)}
                    onClick={() => navigate(`/m/messages/chat/${thread.id}`)}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minInlineSize: 0 }}>
                        <MessageSquare size={16} strokeWidth={1.75} color="var(--color-brand-primary)" />
                        <strong className="xj-heading-3" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {peer?.name ?? '校园组织'}
                        </strong>
                      </div>
                      {threadUnread > 0 ? (
                        <Badge tone="danger">{threadUnread} 条未读</Badge>
                      ) : (
                        <Badge tone="neutral">已读</Badge>
                      )}
                    </div>
                    <div className="xj-caption">关联活动：{thread.activityTitle}</div>
                    <p
                      className="xj-caption"
                      {...rpBind('chat_preview', latestMsg ? `${latestMsg.senderName}：${latestMsg.content}` : '')}
                      style={{
                        color: 'var(--color-text-primary)',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {latestMsg ? `${latestMsg.senderName}：${latestMsg.content}` : '暂无消息记录'}
                    </p>
                  </button>
                );
              })
            )}
          </section>
        ) : null}

        {tab === 'announcements' ? (
          <section className="xj-page-stack" role="tabpanel" aria-label="平台系统公告列表" {...rpList('announcements')}>
            {publishedAnnouncements.length === 0 ? (
              <div data-rp-empty="announcements" className="xj-card" style={{ padding: '24px', textAlign: 'center' }}>
                <p className="xj-heading-3">当前暂无在线系统公告</p>
              </div>
            ) : (
              publishedAnnouncements.map((ann) => {
                const matchedNotif = announcementNotifs.find((n) => n.announcementId === ann.id);
                const isUnread = Boolean(matchedNotif && !matchedNotif.read);

                return (
                  <article
                    key={ann.id}
                    className="xj-card"
                    data-announcement-id={ann.id}
                    {...rpListItem(rpKey(ann.id))}
                    {...rpState(`annread_${rpKey(ann.id)}`, isUnread ? 1 : 0)}
                    style={{
                      padding: '16px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '8px',
                      borderColor: isUnread ? 'var(--color-brand-accent)' : undefined,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <Megaphone size={16} strokeWidth={1.75} color="var(--color-brand-accent)" />
                        <h2 className="xj-heading-3">{ann.title}</h2>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <span style={{ display: 'inline-flex' }} {...rpState('ann_level', ann.level)}>
                          <Badge tone={ann.level === 'important' ? 'orange' : ann.level === 'warning' ? 'warning' : 'blue'}>
                            {ann.level === 'important' ? '置顶公告' : ann.level === 'warning' ? '重要提醒' : '平台通知'}
                          </Badge>
                        </span>
                        {isUnread ? <Badge tone="danger">新公告未读</Badge> : null}
                      </div>
                    </div>
                    <p style={{ color: 'var(--color-text-secondary)' }}>{ann.content}</p>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
                      <span className="xj-micro">
                        发布方：{ann.authorName} · {ann.createdAt.slice(0, 16).replace('T', ' ')}
                      </span>
                      {matchedNotif && !matchedNotif.read ? (
                        <Button
                          variant="ghost"
                          size="sm"
                          data-interaction-id="m-msg-read"
                          onClick={() => {
                            const res = markNotificationRead(matchedNotif.id);
                            setToastMsg(res.message);
                          }}
                        >
                          标为已读
                        </Button>
                      ) : null}
                    </div>
                  </article>
                );
              })
            )}
          </section>
        ) : null}

        <Toast id="messages-toast" message={toastMsg} onDismiss={() => setToastMsg(null)} />
      </div>
    </AppShell>
  );
}
