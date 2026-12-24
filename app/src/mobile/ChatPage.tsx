import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Send, Sparkles } from 'lucide-react';
import { getRouteByPageId } from '../specs';
import { usePlatformStore } from '../store/usePlatformStore';
import { AppShell } from '../components/shell/AppShell';
import { Badge } from '../components/primitives/Badge';
import { Button } from '../components/primitives/Button';
import { Toast } from '../components/primitives/Toast';
import { rpArg, rpBind, rpSlot } from '../components/rp';

const STUDENT_QUICK_REPLIES = [
  '请问活动当天的具体集合地点和签到时间是？',
  '如果临时有课不能参加，最晚几点前可以退票？',
];

const ORGANIZER_QUICK_REPLIES = [
  '活动开始前 30 分钟在入口处开放核销签到，请提前准备电子票二维码。',
  '欢迎准时到场，签到完成后将自动发放青春值奖励！',
];

export function ChatPage() {
  const { threadId } = useParams<{ threadId: string }>();
  const navigate = useNavigate();

  const currentUser = usePlatformStore((s) => s.users.find((u) => u.id === s.currentUserId)!);
  const users = usePlatformStore((s) => s.users);
  const chatThreads = usePlatformStore((s) => s.chatThreads);
  const sendChatMessage = usePlatformStore((s) => s.sendChatMessage);
  const markThreadRead = usePlatformStore((s) => s.markThreadRead);

  const [draft, setDraft] = useState('');
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const myThreads = useMemo(
    () =>
      chatThreads
        .filter((t) => t.studentId === currentUser.id || t.organizerId === currentUser.id)
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    [chatThreads, currentUser.id],
  );

  const activeThread =
    chatThreads.find((t) => t.id === threadId) ?? myThreads[0] ?? chatThreads[0];

  useEffect(() => {
    if (activeThread) {
      markThreadRead(activeThread.id);
    }
  }, [activeThread?.id, activeThread?.messages.length, currentUser.id, markThreadRead]);

  if (!activeThread) {
    return (
      <AppShell>
        <div className="xj-card" style={{ padding: '24px', textAlign: 'center' }}>
          <h1 className="xj-heading-2">暂无站内私信会话</h1>
          <Button
            variant="primary"
            style={{ marginBlockStart: '12px' }}
            onClick={() => navigate(getRouteByPageId('m-messages'))}
          >
            返回消息中心
          </Button>
        </div>
      </AppShell>
    );
  }

  const peerId =
    activeThread.studentId === currentUser.id ? activeThread.organizerId : activeThread.studentId;
  const peer = users.find((u) => u.id === peerId);
  const quickReplies =
    currentUser.id === activeThread.organizerId ? ORGANIZER_QUICK_REPLIES : STUDENT_QUICK_REPLIES;

  const handleSend = (text: string) => {
    const res = sendChatMessage(activeThread.id, text);
    if (!res.ok) {
      setToastMsg(res.message);
      return;
    }
    setDraft('');
    setToastMsg(res.message);
  };

  return (
    <AppShell>
      <div className="xj-page-stack">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => navigate(getRouteByPageId('m-messages'))}
          >
            <ArrowLeft size={16} strokeWidth={1.75} />
            <span>返回消息中心</span>
          </Button>
          <Badge tone="blue">{currentUser.name}</Badge>
        </div>

        <div className="xj-chat-shell">
          <aside className="xj-chat-sidebar" aria-label="全部私信会话">
            <h2 className="xj-heading-3">会话列表 ({myThreads.length})</h2>
            {myThreads.map((t) => {
              const pId = t.studentId === currentUser.id ? t.organizerId : t.studentId;
              const pUser = users.find((u) => u.id === pId);
              return (
                <button
                  key={t.id}
                  type="button"
                  className="xj-thread-item"
                  aria-current={t.id === activeThread.id ? 'true' : undefined}
                  onClick={() => navigate(`/m/messages/chat/${t.id}`)}
                >
                  <strong className="xj-heading-3">{pUser?.name ?? '校园组织'}</strong>
                  <span className="xj-caption">{t.activityTitle}</span>
                </button>
              );
            })}
          </aside>

          <section className="xj-chat-window" aria-label="站内私信对话窗">
            <header style={{ borderBlockEnd: '1px solid var(--color-border-default)', paddingBlockEnd: '10px' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
                <h1 className="xj-heading-2">{peer?.name ?? '校园组织'}</h1>
                <Badge tone="neutral"><span {...rpBind('chat_count', activeThread.messages.length)}>{activeThread.messages.length} 条消息</span></Badge>
              </div>
              <p className="xj-caption" {...rpBind('chat_title', activeThread.activityTitle)}>咨询活动：{activeThread.activityTitle}</p>
            </header>

            <div className="xj-chat-messages" data-chat-thread-id={activeThread.id} {...rpSlot('chat_messages')}>
              {activeThread.messages.map((msg) => {
                const isMine = msg.senderId === currentUser.id;
                return (
                  <div
                    key={msg.id}
                    className={`xj-chat-bubble-row ${isMine ? 'xj-chat-bubble-row--mine' : ''}`}
                    data-chat-message={msg.id}
                  >
                    <span className="xj-micro">
                      {msg.senderName} · {msg.createdAt.slice(11, 16)}
                    </span>
                    <div className={`xj-chat-bubble ${isMine ? 'xj-chat-bubble--mine' : ''}`}>
                      {msg.content}
                    </div>
                  </div>
                );
              })}
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', borderBlockStart: '1px solid var(--color-border-default)', paddingBlockStart: '12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                <span className="xj-micro" style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                  <Sparkles size={12} strokeWidth={1.75} /> 快捷短语：
                </span>
                {quickReplies.map((phrase, idx) => (
                  <button
                    key={phrase}
                    type="button"
                    className="xj-pill"
                    data-interaction-id="m-chat-quick-reply"
                    {...rpArg(String(idx))}
                    onClick={() => handleSend(phrase)}
                  >
                    {phrase.slice(0, 14)}…
                  </button>
                ))}
              </div>

              <form
                className="xj-chat-composer"
                onSubmit={(e) => {
                  e.preventDefault();
                  handleSend(draft);
                }}
              >
                <input
                  type="text"
                  className="xj-input"
                  placeholder="输入私信内容…"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  data-chat-input="true"
                />
                <Button
                  type="submit"
                  variant="primary"
                  primaryAction
                  data-interaction-id="m-chat-send"
                >
                  <Send size={16} strokeWidth={1.75} />
                  <span>发送</span>
                </Button>
              </form>
            </div>
          </section>
        </div>

        <Toast id="chat-toast" message={toastMsg} onDismiss={() => setToastMsg(null)} />
      </div>
    </AppShell>
  );
}
