import React, { useState, useEffect } from 'react';
import { Routes, Route, useNavigate, useLocation, Navigate } from 'react-router-dom';
import { UserRedeem } from './components/UserRedeem';
import { AdminLogin } from './components/AdminLogin';
import { AdminDashboard } from './components/AdminDashboard';
import { supabase } from './utils/supabase';
import { Fish, Home } from 'lucide-react';

export const UserRedeemApp: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const isLocalAdmin = location.pathname.startsWith('/yh/admin');

  const [isAdminAuthenticated, setIsAdminAuthenticated] = useState(false);

  // 🔐 智能会话管理：初始化加载时，安全校验 Supabase 的 JWT 会话
  // 如果会话有效，自动保持登录，无需管理员每次刷新页面都重新输入密码
  useEffect(() => {
    const checkUserSession = async () => {
      if (supabase) {
        try {
          const { data } = await supabase.auth.getSession();
          if (data?.session) {
            setIsAdminAuthenticated(true);
            sessionStorage.setItem('isAdminAuthenticated', 'true');
          } else {
            setIsAdminAuthenticated(false);
            sessionStorage.removeItem('isAdminAuthenticated');
          }
        } catch (e) {
          console.error('Session verification error:', e);
        }
      }
    };
    checkUserSession();
  }, []);

  const handleLoginSuccess = () => {
    setIsAdminAuthenticated(true);
  };

  // 🔐 安全退出处理：调用 Supabase 销毁当前客户端会话及加密 JWT
  const handleLogout = async () => {
    if (supabase) {
      await supabase.auth.signOut();
    }
    sessionStorage.removeItem('isAdminAuthenticated');
    setIsAdminAuthenticated(false);
    // 退出后跳转回提货大厅
    navigate('/yh');
  };

  return (
    <div className="app-container">
      {/* 顶部公共导航头：针对用户端与管理端进行彻底的界面隔离 */}
      <header>
        <div className="logo-section">
          <Fish size={24} className="logo-icon" />
          <span>{isLocalAdmin ? '咸鱼后台管理系统' : '咸鱼自助提货'}</span>
        </div>

        <nav className="nav-links">
          {isLocalAdmin ? (
            /* 管理端界面：只显示返回首页按钮 */
            <button 
              onClick={() => { navigate('/yh'); }} 
              className="nav-btn"
            >
              <Home size={16} /> 返回提货大厅
            </button>
          ) : (
            /* 用户端界面：加入返回空间首页按钮，与提示文本并排 */
            <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
              <button 
                onClick={() => { navigate('/'); }} 
                className="nav-btn"
                style={{ padding: '0.4rem 0.8rem', background: 'rgba(255, 255, 255, 0.04)', borderRadius: '8px' }}
              >
                <Home size={14} /> 返回空间首页
              </button>
              <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', fontWeight: 500 }}>
                24小时自动发货
              </div>
            </div>
          )}
        </nav>
      </header>

      {/* 主展示区 */}
      <main style={{ flex: 1, display: 'flex', alignItems: 'flex-start', justifyItems: 'center', width: '100%' }}>
        <Routes>
          <Route path="/" element={<UserRedeem />} />
          <Route 
            path="/admin" 
            element={
              isAdminAuthenticated ? (
                <AdminDashboard onLogout={handleLogout} />
              ) : (
                <AdminLogin onLoginSuccess={handleLoginSuccess} />
              )
            } 
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>

      {/* 公共页脚 */}
      <footer>
        <p>
          &copy; {new Date().getFullYear()} 咸鱼自助提货系统. All rights reserved.
        </p>
      </footer>
    </div>
  );
};

export default UserRedeemApp;
