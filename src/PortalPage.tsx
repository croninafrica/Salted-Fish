import React from 'react';
import { Link } from 'react-router-dom';
import { Fish, BookOpen, ArrowRight, Terminal } from 'lucide-react';

export const PortalPage: React.FC = () => {
  return (
    <div className="app-container" style={{ justifyContent: 'center', minHeight: '100vh', padding: '3rem 1.5rem' }}>
      
      {/* Portal Header */}
      <div style={{ textAlign: 'center', marginBottom: '3rem', zIndex: 10 }}>
        <div 
          style={{ 
            display: 'inline-flex', 
            alignItems: 'center', 
            justifyContent: 'center', 
            width: '72px', 
            height: '72px', 
            borderRadius: '20px', 
            background: 'linear-gradient(135deg, rgba(0, 242, 254, 0.15) 0%, rgba(138, 43, 226, 0.15) 100%)',
            border: '1px solid rgba(255, 255, 255, 0.1)',
            color: 'var(--accent-blue)',
            marginBottom: '1.5rem',
            boxShadow: '0 0 30px rgba(0, 242, 254, 0.1)'
          }}
        >
          <Terminal size={36} />
        </div>
        <h1 
          style={{ 
            fontSize: '3rem', 
            fontWeight: 800, 
            letterSpacing: '2px',
            background: 'linear-gradient(135deg, #ffffff 0%, var(--text-secondary) 100%)',
            WebkitBackgroundClip: 'text',
            WebkitTextFillColor: 'transparent',
            marginBottom: '0.75rem',
            fontFamily: 'var(--font-sans)'
          }}
        >
          个人工作空间
        </h1>
        <p style={{ color: 'var(--text-secondary)', fontSize: '1.1rem', fontWeight: 500, maxWidth: '500px', margin: '0 auto' }}>
          欢迎来到我的个人服务门户。请在下方选择您需要访问的系统模块。
        </p>
      </div>

      {/* Grid of Modules */}
      <div 
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
          gap: '2.5rem',
          width: '100%',
          maxWidth: '850px',
          zIndex: 10,
          marginBottom: '4rem'
        }}
      >
        {/* Module 1: Self-Service Redeem */}
        <div 
          className="glass-card neon-glow" 
          style={{ 
            display: 'flex', 
            flexDirection: 'column', 
            alignItems: 'flex-start', 
            gap: '1.5rem',
            minHeight: '280px'
          }}
        >
          <div 
            style={{ 
              width: '56px', 
              height: '56px', 
              borderRadius: '14px', 
              backgroundColor: 'rgba(0, 242, 254, 0.1)', 
              color: 'var(--accent-blue)', 
              display: 'flex', 
              alignItems: 'center', 
              justifyContent: 'center',
              boxShadow: '0 0 20px rgba(0, 242, 254, 0.2)'
            }}
          >
            <Fish size={28} />
          </div>
          <div>
            <h3 style={{ fontSize: '1.5rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '0.5rem' }}>
              咸鱼自助提货
            </h3>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.95rem', lineHeight: '1.6' }}>
              24小时自动卡密发货系统。买家可通过卡密兑换凭证，自助提取对应的商品及发货内容，流程安全省心。
            </p>
          </div>
          <Link 
            to="/yh" 
            className="btn-primary" 
            style={{ marginTop: 'auto', width: '100%', textDecoration: 'none' }}
          >
            进入提货大厅 <ArrowRight size={18} />
          </Link>
        </div>

        {/* Module 2: Article Notes */}
        <div 
          className="glass-card neon-glow" 
          style={{ 
            display: 'flex', 
            flexDirection: 'column', 
            alignItems: 'flex-start', 
            gap: '1.5rem',
            minHeight: '280px'
          }}
        >
          <div 
            style={{ 
              width: '56px', 
              height: '56px', 
              borderRadius: '14px', 
              backgroundColor: 'rgba(138, 43, 226, 0.1)', 
              color: '#a78bfa', 
              display: 'flex', 
              alignItems: 'center', 
              justifyContent: 'center',
              boxShadow: '0 0 20px rgba(138, 43, 226, 0.2)'
            }}
          >
            <BookOpen size={28} />
          </div>
          <div>
            <h3 style={{ fontSize: '1.5rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '0.5rem' }}>
              文章笔记系统
            </h3>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.95rem', lineHeight: '1.6' }}>
              个人博客文章与学习笔记。支持 Markdown 优雅排版、代码高亮以及移动端极佳的护眼阅读模式。
            </p>
          </div>
          <Link 
            to="/wz" 
            className="btn-primary" 
            style={{ 
              marginTop: 'auto', 
              width: '100%', 
              textDecoration: 'none',
              background: 'linear-gradient(135deg, #a78bfa 0%, #8a2be2 100%)',
              boxShadow: '0 10px 20px -10px rgba(138, 43, 226, 0.5)'
            }}
          >
            开始阅读 <ArrowRight size={18} />
          </Link>
        </div>
      </div>

      {/* Footer */}
      <div style={{ zIndex: 10, color: 'var(--text-muted)', fontSize: '0.85rem', textAlign: 'center' }}>
        &copy; {new Date().getFullYear()} Salted Fish Space. All rights reserved.
      </div>
    </div>
  );
};

export default PortalPage;
