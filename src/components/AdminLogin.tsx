import React, { useState } from 'react';
import { Lock, Eye, EyeOff, ShieldAlert, Database, Mail } from 'lucide-react';
import { supabase, isSupabaseConfigured } from '../utils/supabase';

interface AdminLoginProps {
  onLoginSuccess: () => void;
}

const getErrorMessage = (err: unknown): string => {
  return err instanceof Error ? err.message : String(err);
};

export const AdminLogin: React.FC<AdminLoginProps> = ({ onLoginSuccess }) => {
  const [email, setEmail] = useState('admin@saltedfish.com');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const isConfigured = isSupabaseConfigured();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    
    if (!email.trim()) {
      setError('请输入管理员电子邮箱');
      return;
    }
    if (!password) {
      setError('请输入管理员登录密码');
      return;
    }

    setLoading(true);

    try {
      if (!isConfigured) {
        throw new Error('Supabase 数据库尚未配置，请检查您的 .env 环境变量配置文件！');
      }

      // 🔐 超强安全性升级：使用 Supabase Auth 进行行业标准的加密 JWT 登录校验
      // 避开了纯前端对比静态密码被内存修改、破解的漏洞，提供金融级安全机制
      const { data, error: authError } = await supabase!.auth.signInWithPassword({
        email: email.trim(),
        password: password
      });

      if (authError) {
        if (authError.message.includes('Invalid login credentials')) {
          throw new Error('账号或密码错误！请确保已在 Supabase 注册该管理员账号。');
        }
        throw authError;
      }

      if (data.session) {
        // 登录成功，将登录标记存入 sessionStorage 供 React 使用
        // Supabase 本地会自动持久化 JWT tokens，并自动应用 RLS 数据访问策略
        sessionStorage.setItem('isAdminAuthenticated', 'true');
        onLoginSuccess();
      }
    } catch (err: unknown) {
      setError(getErrorMessage(err) || '登录异常，请稍后重试');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ maxWidth: '420px', width: '100%', margin: '4rem auto 0 auto' }}>
      <div className="glass-card neon-glow" style={{ textAlign: 'center' }}>
        <div 
          style={{ 
            width: '64px', 
            height: '64px', 
            borderRadius: '20px', 
            background: 'linear-gradient(135deg, rgba(0, 242, 254, 0.15) 0%, rgba(138, 43, 226, 0.15) 100%)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            margin: '0 auto 1.5rem auto',
            border: '1px solid rgba(255, 255, 255, 0.1)'
          }}
        >
          <Lock size={28} className="logo-icon" />
        </div>

        <h2 style={{ fontSize: '1.75rem', fontWeight: 700, marginBottom: '0.5rem', letterSpacing: '1px' }}>
          管理员登录
        </h2>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginBottom: '2rem' }}>
          安全进入咸鱼提货系统后台控制台
        </p>

        {/* Supabase 未配置时的温馨提示 */}
        {!isConfigured && (
          <div className="alert alert-error" style={{ fontSize: '0.85rem', textAlign: 'left' }}>
            <Database size={18} style={{ flexShrink: 0 }} />
            <div>
              <strong>数据库未配置！</strong>
              <div style={{ marginTop: '0.25rem', opacity: 0.85 }}>
                检测到根目录的 <code>.env</code> 文件尚未配置您的 Supabase 连接参数。请配置后刷新页面。
              </div>
            </div>
          </div>
        )}

        {error && (
          <div className="alert alert-error" style={{ textAlign: 'left' }}>
            <ShieldAlert size={18} style={{ flexShrink: 0 }} />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit}>
          {/* 管理员邮箱输入项 */}
          <div className="form-group">
            <label className="form-label">管理员邮箱</label>
            <div className="input-wrapper">
              <Mail size={18} className="input-icon" />
              <input
                type="email"
                className="form-input"
                placeholder="请输入管理员电子邮箱"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={loading}
                required
              />
            </div>
          </div>

          {/* 密码输入项 */}
          <div className="form-group">
            <label className="form-label">管理员密码</label>
            <div className="input-wrapper">
              <Lock size={18} className="input-icon" />
              <input
                type={showPassword ? 'text' : 'password'}
                className="form-input"
                placeholder="请输入后台管理密码"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={loading}
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                style={{
                  position: 'absolute',
                  right: '1.25rem',
                  background: 'transparent',
                  border: 'none',
                  color: 'var(--text-secondary)',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center'
                }}
                tabIndex={-1}
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            className="btn-primary"
            style={{ width: '100%', marginTop: '1.5rem', padding: '1.1rem' }}
            disabled={loading}
          >
            {loading ? '正在建立安全加密隧道...' : '安全验证并登录'}
          </button>
        </form>
      </div>
    </div>
  );
};
