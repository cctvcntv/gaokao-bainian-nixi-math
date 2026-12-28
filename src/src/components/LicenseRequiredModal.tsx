import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ShieldAlert, Phone, KeyRound } from 'lucide-react';
import { Modal } from './ui';
import { LICENSE_CONTACT, LICENSE_REQUIRED_TEXT } from '../license';

/** 全局监听 AI 接口返回的 403 LICENSE_REQUIRED，统一弹出联系作者提示 */
export default function LicenseRequiredModal() {
  const nav = useNavigate();
  const [open, setOpen] = useState(false);
  const [payload, setPayload] = useState<any>(null);

  useEffect(() => {
    const fn = (e: any) => {
      setPayload(e?.detail || null);
      setOpen(true);
    };
    window.addEventListener('license:required', fn as EventListener);
    return () => window.removeEventListener('license:required', fn as EventListener);
  }, []);

  const lic = payload?.license || {};
  const expired = lic.reason === 'expired';
  const goSettings = () => { setOpen(false); nav('/settings'); };

  return (
    <Modal open={open} onClose={() => setOpen(false)} title={expired ? '系统授权已过期' : '需要系统注册码'} width={520}>
      <div className="license-modal-body">
        <div className="license-modal-icon"><ShieldAlert size={30} /></div>
        <div className="license-modal-title">
          {expired ? '系统授权已过期，AI 功能已暂停' : '当前未授权，AI 功能暂不可用'}
        </div>
        <div className="license-modal-text">
          {expired && lic.expCn ? `授权已于 ${lic.expCn} 到期。` : ''}
          {LICENSE_REQUIRED_TEXT}
        </div>
        <div className="card card-soft card-flat license-modal-contact">
          <div className="row" style={{ gap: 8, alignItems: 'center' }}>
            <Phone size={16} style={{ color: 'var(--green)' }} />
            <span className="strong">项目作者：{LICENSE_CONTACT.name}</span>
          </div>
          <div className="mt-1" style={{ fontSize: 15, fontWeight: 700, letterSpacing: '.3px' }}>
            {LICENSE_CONTACT.phones.join(' / ')}
          </div>
        </div>
        <div className="tiny muted" style={{ lineHeight: 1.8 }}>
          基础学习功能（题库、真题实战、错题本、学习地图、学习计划、10 分钟小测、公式闪卡、番茄钟、学情周报等）不受影响；
          AI 助教、AI 讲解、AI 阅卷、AI 变式题、AI 讲义、AI 学习规划与视频转教材需要完成系统授权后使用。
        </div>
        <div className="row mt-3 wrap" style={{ gap: 10 }}>
          <button className="btn btn-primary" onClick={goSettings}><KeyRound size={15} /> 去「设置」输入注册码</button>
          <button className="btn btn-soft" onClick={() => setOpen(false)}>我知道了</button>
        </div>
      </div>
    </Modal>
  );
}
