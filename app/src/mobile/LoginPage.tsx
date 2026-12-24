import { useId, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { LogIn, ShieldBan, Smartphone, Sparkles } from 'lucide-react';
import { getRouteByPageId } from '../specs';
import { usePlatformStore } from '../store/usePlatformStore';
import { AppShell } from '../components/shell/AppShell';
import { Badge } from '../components/primitives/Badge';
import { Button } from '../components/primitives/Button';
import { Toast } from '../components/primitives/Toast';

export function LoginPage() {
  const navigate = useNavigate();
  const phoneId = useId();
  const codeId = useId();

  const users = usePlatformStore((s) => s.users);
  const currentUser = usePlatformStore((s) => s.users.find((u) => u.id === s.currentUserId)!);
  const loginWithSms = usePlatformStore((s) => s.loginWithSms);
  const loginWithOAuth = usePlatformStore((s) => s.loginWithOAuth);

  const [phone, setPhone] = useState(currentUser.phone ?? '13800001002');
  const [smsCode, setSmsCode] = useState('884826');
  const [blockedMessage, setBlockedMessage] = useState<string | null>(
    currentUser.banned
      ? `账号「${currentUser.name}」已被管理员封禁（原因：${currentUser.banReason ?? '违反校园活动平台规范'}），暂时无法登录与使用。`
      : null,
  );
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const handleSmsSubmit = (e: FormEvent) => {
    e.preventDefault();
    const res = loginWithSms(phone, smsCode);
    if (!res.ok) {
      if (res.code === 'BANNED') {
        setBlockedMessage(res.message);
      }
      setToastMsg(res.message);
      return;
    }
    setBlockedMessage(null);
    setToastMsg(res.message);
  };

  const handleOAuth = (provider: 'wechat' | 'qq') => {
    const res = loginWithOAuth(provider);
    if (!res.ok) {
      setBlockedMessage(res.message);
      setToastMsg(res.message);
      return;
    }
    setBlockedMessage(null);
    setToastMsg(res.message);
  };

  const handleSimulateBannedLogin = () => {
    const bannedUser = users.find((u) => u.banned);
    const targetPhone = bannedUser?.phone ?? '13800009999';
    setPhone(targetPhone);
    const res = loginWithSms(targetPhone, '884826');
    setBlockedMessage(res.message);
    setToastMsg(res.message);
  };

  return (
    <AppShell>
      <div className="xj-page-stack" style={{ maxInlineSize: '560px', marginInline: 'auto', inlineSize: '100%' }}>
        <section className="xj-hero-banner">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
            <div>
              <h1 className="xj-heading-1">登录校聚校园平台</h1>
              <p className="xj-caption" style={{ color: 'rgba(255,255,255,0.9)' }}>
                一校一号，报名、电子票与青春值全程同步
              </p>
            </div>
            <Badge tone={currentUser.banned ? 'danger' : currentUser.verified ? 'success' : 'warning'}>
              {currentUser.banned ? '已封禁' : currentUser.verified ? `当前：${currentUser.name}` : `${currentUser.name} · 未认证`}
            </Badge>
          </div>
        </section>

        {blockedMessage ? (
          <div className="xj-alert xj-alert--danger" role="alert" data-banned-banner="true">
            <ShieldBan size={20} strokeWidth={1.75} style={{ flexShrink: 0, marginBlockStart: '2px' }} />
            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <strong>账号已被封禁</strong>
              <span>{blockedMessage}</span>
            </div>
          </div>
        ) : null}

        <section className="xj-card" style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <form onSubmit={handleSmsSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div className="xj-field">
              <label htmlFor={phoneId} className="xj-field__label">
                校园绑定手机号
              </label>
              <input
                id={phoneId}
                name="phone"
                type="tel"
                inputMode="numeric"
                autoComplete="tel"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                required
                pattern="1[0-9]{10}"
                className="xj-input"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="输入 11 位手机号，如 13800001002"
              />
            </div>

            <div className="xj-field">
              <label htmlFor={codeId} className="xj-field__label">
                短信验证码
              </label>
              <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                <input
                  id={codeId}
                  name="otp"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  required
                  pattern="[0-9]{4,6}"
                  className="xj-input"
                  value={smsCode}
                  onChange={(e) => setSmsCode(e.target.value)}
                />
                <Button
                  variant="secondary"
                  onClick={() => {
                    setSmsCode('884826');
                    setToastMsg('验证码已发送，请查收短信');
                  }}
                >
                  <Smartphone size={16} strokeWidth={1.75} />
                  <span>获取验证码</span>
                </Button>
              </div>
              <span className="xj-field__hint">验证码 5 分钟内有效</span>
            </div>

            <Button type="submit" variant="primary" primaryAction data-interaction-id="m-login-sms">
              <LogIn size={18} strokeWidth={1.75} />
              <span>登录</span>
            </Button>
          </form>

          <div style={{ borderBlockStart: '1px solid var(--color-border-default)', paddingBlockStart: '14px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <span className="xj-caption">其他登录方式</span>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '8px' }}>
              <Button
                variant="secondary"
                data-interaction-id="m-login-oauth"
                onClick={() => handleOAuth('wechat')}
              >
                微信快捷登录
              </Button>
              <Button variant="secondary" data-rp-action="login-qq" onClick={() => handleOAuth('qq')}>
                QQ 快捷登录
              </Button>
            </div>
          </div>
        </section>

        <section className="xj-card" style={{ padding: '16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Sparkles size={18} strokeWidth={1.75} color="var(--color-brand-primary)" />
            <span className="xj-caption">登录后可继续完善身份认证与校园兴趣标签</span>
          </div>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <Button variant="secondary" size="sm" onClick={() => navigate(getRouteByPageId('m-auth-verify'))}>
              身份认证
            </Button>
            <Button variant="secondary" size="sm" onClick={() => navigate(getRouteByPageId('m-interests'))}>
              兴趣标签
            </Button>
            <Button variant="primary" size="sm" onClick={() => navigate(getRouteByPageId('m-home'))}>
              进入首页
            </Button>
          </div>
        </section>

        <aside className="xj-review-note" data-rp-note="login" aria-label="评审说明">
          <strong className="xj-caption">评审说明 · 测试账号</strong>
          <p className="xj-micro">以下内容仅供评审切换场景，不属于产品界面。</p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
            {[
              { label: '陈星河 · 已认证', phone: '13800001002' },
              { label: '林小满 · 未认证', phone: '13800001001' },
              { label: '光影摄影社 · 组织者', phone: '13800001005' },
            ].map((preset) => (
              <button
                key={preset.phone}
                type="button"
                className="xj-pill"
                aria-pressed={phone === preset.phone}
                onClick={() => setPhone(preset.phone)}
              >
                {preset.label}
              </button>
            ))}
            <button
              type="button"
              className="xj-pill"
              data-interaction-id="m-login-banned"
              onClick={handleSimulateBannedLogin}
            >
              封禁账号登录
            </button>
          </div>
        </aside>

        <Toast id="login-toast" message={toastMsg} onDismiss={() => setToastMsg(null)} />
      </div>
    </AppShell>
  );
}
