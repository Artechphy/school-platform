import { useId, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { CheckCircle2, Clock, FileCheck2, ShieldAlert, Upload } from 'lucide-react';
import { getRouteByPageId } from '../specs';
import { usePlatformStore } from '../store/usePlatformStore';
import { AppShell } from '../components/shell/AppShell';
import { Badge } from '../components/primitives/Badge';
import { Button } from '../components/primitives/Button';
import { Toast } from '../components/primitives/Toast';
import { rpBind } from '../components/rp';

export function AuthVerifyPage() {
  const navigate = useNavigate();
  const nameId = useId();
  const numberId = useId();
  const deptId = useId();

  const currentUser = usePlatformStore((s) => s.users.find((u) => u.id === s.currentUserId)!);
  const submitVerification = usePlatformStore((s) => s.submitVerification);

  const [targetRole, setTargetRole] = useState<'student' | 'organizer'>(
    currentUser.role === 'organizer' ? 'organizer' : 'student',
  );
  const [realName, setRealName] = useState(
    currentUser.verificationSubmission?.realName ?? currentUser.name,
  );
  const [idNumber, setIdNumber] = useState(
    currentUser.verificationSubmission?.idNumber ?? '2026041908',
  );
  const [department, setDepartment] = useState(
    currentUser.verificationSubmission?.department ?? '计算机科学与技术学院',
  );
  const [proofAsset, setProofAsset] = useState<string>(
    currentUser.verificationSubmission?.proofAsset ?? '',
  );
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const handleSimulateUpload = () => {
    const asset =
      targetRole === 'organizer'
        ? '/assets/proof-org-cert.jpg'
        : '/assets/proof-student-card.jpg';
    setProofAsset(asset);
    setToastMsg(`已添加证明材料：${targetRole === 'organizer' ? '社团组织备案证明' : '学生一卡通凭证'}`);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const chosenAsset =
      proofAsset ||
      (targetRole === 'organizer' ? '/assets/proof-org-cert.jpg' : '/assets/proof-student-card.jpg');
    if (!proofAsset) setProofAsset(chosenAsset);

    const res = submitVerification({
      targetRole,
      realName,
      idNumber,
      department,
      proofAsset: chosenAsset,
    });
    setToastMsg(res.message);
  };

  const verifyState = currentUser.verified
    ? 'verified'
    : currentUser.verificationStatus === 'pending'
      ? 'pending'
      : 'unverified';

  return (
    <AppShell>
      <div
        className="xj-page-stack"
        style={{ maxInlineSize: '680px', marginInline: 'auto', inlineSize: '100%' }}
        data-verify-state={verifyState}
      >
        <section className="xj-card" style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
            <div>
              <h1 className="xj-heading-1">学生身份与组织资质认证</h1>
              <p className="xj-caption">通过审核后即可报名、购票、候补与发布活动</p>
            </div>
            <Badge
              tone={
                verifyState === 'verified'
                  ? 'success'
                  : verifyState === 'pending'
                    ? 'warning'
                    : 'orange'
              }
            >
              {verifyState === 'verified'
                ? '已认证'
                : verifyState === 'pending'
                  ? '审核中'
                  : currentUser.verificationStatus === 'rejected'
                    ? '已驳回·待重提'
                    : '未认证'}
            </Badge>
          </div>

          {currentUser.banned ? (
            <div className="xj-alert xj-alert--danger" role="alert">
              <ShieldAlert size={18} strokeWidth={1.75} />
              <span>当前账号已被封禁（{currentUser.banReason ?? '违反规范'}），暂时无法提交认证。</span>
            </div>
          ) : null}

          {currentUser.verificationStatus === 'rejected' && currentUser.verificationSubmission?.rejectReason ? (
            <div className="xj-alert xj-alert--danger" role="alert">
              <ShieldAlert size={18} strokeWidth={1.75} />
              <span>驳回原因：{currentUser.verificationSubmission.rejectReason}</span>
            </div>
          ) : null}
        </section>

        {verifyState === 'verified' ? (
          <section className="xj-card" style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div className="xj-alert xj-alert--success">
              <CheckCircle2 size={20} strokeWidth={1.75} />
              <div>
                <strong {...rpBind('user_name', currentUser.name)}>{currentUser.name} 已完成校园实名认证</strong>
                <div className="xj-caption">报名、购票、候补与发布活动均已开放。</div>
              </div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '10px' }}>
              {['报名免费/付费活动', '生成电子票二维码', '信用优先候补排队', '发布个人/社团活动'].map((priv) => (
                <div key={priv} className="xj-tier-card">
                  <span>{priv}</span>
                  <Badge tone="success">已解锁</Badge>
                </div>
              ))}
            </div>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <Button variant="primary" primaryAction onClick={() => navigate(getRouteByPageId('m-home'))}>
                去首页报名活动
              </Button>
              <Button variant="secondary" onClick={() => navigate(getRouteByPageId('m-tickets'))}>
                查看我的票券
              </Button>
            </div>
          </section>
        ) : null}

        {verifyState === 'pending' ? (
          <section className="xj-card" style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div className="xj-alert xj-alert--warning">
              <Clock size={20} strokeWidth={1.75} />
              <div>
                <strong>认证资料审核中，通常 1 个工作日内完成</strong>
                <div className="xj-caption">
                  提交主体：{currentUser.verificationSubmission?.realName} · 证件号 {currentUser.verificationSubmission?.idNumber} · {currentUser.verificationSubmission?.department}
                </div>
              </div>
            </div>
            {currentUser.verificationSubmission?.proofAsset ? (
              <figure className="xj-detail-hero" style={{ maxInlineSize: '420px' }}>
                <img
                  src={currentUser.verificationSubmission.proofAsset}
                  alt="已上传认证凭证预览"
                />
              </figure>
            ) : null}
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <Button variant="secondary" onClick={() => navigate(getRouteByPageId('m-home'))}>
                先逛逛首页活动
              </Button>
              <Button variant="ghost" onClick={() => navigate(getRouteByPageId('m-messages'))}>
                查看审核通知
              </Button>
            </div>
          </section>
        ) : null}

        {verifyState === 'unverified' ? (
          <form onSubmit={handleSubmit} className="xj-card" style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <fieldset className="xj-fieldset">
              <legend>选择认证类型</legend>
              <div className="xj-radio-group">
                <label className="xj-radio-card">
                  <input
                    type="radio"
                    name="targetRole"
                    value="student"
                    checked={targetRole === 'student'}
                    onChange={() => setTargetRole('student')}
                  />
                  <span>学生身份认证</span>
                </label>
                <label className="xj-radio-card">
                  <input
                    type="radio"
                    name="targetRole"
                    value="organizer"
                    checked={targetRole === 'organizer'}
                    onChange={() => setTargetRole('organizer')}
                  />
                  <span>校园组织资质认证</span>
                </label>
              </div>
            </fieldset>

            <div className="xj-form-grid">
              <div className="xj-field">
                <label htmlFor={nameId} className="xj-field__label">
                  {targetRole === 'organizer' ? '社团/组织全称' : '真实姓名'}
                </label>
                <input
                  id={nameId}
                  type="text"
                  required
                  className="xj-input"
                  value={realName}
                  onChange={(e) => setRealName(e.target.value)}
                />
              </div>

              <div className="xj-field">
                <label htmlFor={numberId} className="xj-field__label">
                  {targetRole === 'organizer' ? '社团备案编号' : '学号 / 工号'}
                </label>
                <input
                  id={numberId}
                  type="text"
                  required
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  className="xj-input"
                  value={idNumber}
                  onChange={(e) => setIdNumber(e.target.value)}
                />
              </div>
            </div>

            <div className="xj-field">
              <label htmlFor={deptId} className="xj-field__label">
                {targetRole === 'organizer' ? '挂靠指导单位' : '所在院系'}
              </label>
              <input
                id={deptId}
                type="text"
                required
                className="xj-input"
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
              />
            </div>

            <div className="xj-field">
              <span className="xj-field__label">认证证明材料</span>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                <Button
                  variant="secondary"
                  data-interaction-id="m-auth-upload"
                  onClick={handleSimulateUpload}
                >
                  <Upload size={16} strokeWidth={1.75} />
                  <span>{proofAsset ? '重新上传' : '上传证明材料'}</span>
                </Button>
                {proofAsset ? (
                  <Badge tone="success">
                    <FileCheck2 size={14} strokeWidth={1.75} />
                    已附凭证
                  </Badge>
                ) : (
                  <span className="xj-caption">支持校园一卡通或校团委社团备案证明</span>
                )}
              </div>
              {proofAsset ? (
                <figure className="xj-detail-hero" style={{ maxInlineSize: '380px', marginBlockStart: '8px' }}>
                  <img src={proofAsset} alt="认证证明材料" />
                </figure>
              ) : null}
            </div>

            <Button type="submit" variant="primary" primaryAction data-interaction-id="m-auth-submit">
              提交认证申请
            </Button>
          </form>
        ) : null}

        <Toast id="auth-verify-toast" message={toastMsg} onDismiss={() => setToastMsg(null)} />
      </div>
    </AppShell>
  );
}
