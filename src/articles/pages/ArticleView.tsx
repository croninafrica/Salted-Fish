import React, { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { ArrowLeft, Calendar, Clock, Tag, Share2, CornerDownLeft, AlertCircle, Lock } from 'lucide-react';
import { supabase } from '../utils/supabaseClient';
import type { Article } from '../components/ArticleCard';
import { MarkdownRenderer } from '../components/MarkdownRenderer';
import { generateArticleCode } from '../utils/codeGenerator';
import { useModal } from '../../components/ModalContext';

export const ArticleView: React.FC = () => {
  const { showAlert } = useModal();
  const { slug } = useParams<{ slug: string }>();
  const [article, setArticle] = useState<Article | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [scrollProgress, setScrollProgress] = useState(0);

  // Verification states
  const [isAdmin, setIsAdmin] = useState(false);
  const [isAuthorized, setIsAuthorized] = useState(false);
  const [codeInput, setCodeInput] = useState('');
  const [codeError, setCodeError] = useState<string | null>(null);

  // Read scroll progress
  useEffect(() => {
    const handleScroll = () => {
      const totalHeight = document.documentElement.scrollHeight - window.innerHeight;
      if (totalHeight > 0) {
        const progress = (window.scrollY / totalHeight) * 100;
        setScrollProgress(progress);
      }
    };
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  // Fetch article content by slug
  useEffect(() => {
    const fetchArticle = async () => {
      if (!slug) return;
      try {
        setLoading(true);
        // Check if admin session exists
        const { data: { session } } = await supabase.auth.getSession();
        setIsAdmin(!!session);

        // Authenticated users (admin) can preview drafts, but public can only see published articles.
        // We select the article by slug.
        const { data, error } = await supabase
          .from('articles')
          .select('*')
          .eq('slug', slug)
          .single();

        if (error) throw error;
        
        // If not published and no session, redirect or show error
        if (data && !data.published_at && !session) {
          setError('该文章暂未发布，您无权访问。');
          setArticle(null);
          return;
        }
        
        setArticle(data);
      } catch (err: any) {
        console.error('Error fetching article:', err);
        setError('未找到该文章，或加载时出错。');
      } finally {
        setLoading(false);
      }
    };

    fetchArticle();
  }, [slug]);

  // Auth local storage check for 30 minutes
  useEffect(() => {
    if (isAdmin) {
      setIsAuthorized(true);
      return;
    }

    let authorized = false;
    if (slug) {
      const authTime = sessionStorage.getItem(`article_auth_${slug}`);
      if (authTime) {
        const parsedTime = parseInt(authTime, 10);
        const now = Date.now();
        // 30 minutes = 30 * 60 * 1000 = 1,800,000 ms
        if (now - parsedTime < 1800000) {
          authorized = true;
        } else {
          sessionStorage.removeItem(`article_auth_${slug}`);
        }
      }
    }
    setIsAuthorized(authorized);
    
    // Also reset code inputs and error prompts when changing articles
    setCodeInput('');
    setCodeError(null);
  }, [isAdmin, slug]);

  const handleVerifyCode = (e: React.FormEvent) => {
    e.preventDefault();
    if (!slug) return;

    const correctCode = generateArticleCode(slug);
    if (codeInput.trim() === correctCode) {
      setIsAuthorized(true);
      setCodeError(null);
      sessionStorage.setItem(`article_auth_${slug}`, Date.now().toString());
    } else {
      setCodeError('文章码不正确，请重新输入或联系作者获取。');
    }
  };

  // Format date
  const formatDate = (dateString: string | null) => {
    if (!dateString) return '草稿 (未发布)';
    const date = new Date(dateString);
    return date.toLocaleDateString('zh-CN', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
  };

  // Estimate reading time
  const calculateReadingTime = (text: string): number => {
    const wpm = 300;
    const cleanText = text.replace(/[#*`_~[\]()-]/g, '');
    const cnChars = (cleanText.match(/[\u4e00-\u9fa5]/g) || []).length;
    const enWords = (cleanText.match(/[a-zA-Z0-9']+/g) || []).length;
    const totalCount = cnChars + enWords;
    return Math.max(1, Math.ceil(totalCount / wpm));
  };

  const handleShare = () => {
    navigator.clipboard.writeText(window.location.href);
    // Visual feedback (toast or temporary state change)
    showAlert('链接已成功复制到剪贴板！');
  };

  if (loading) {
    return (
      <div className="container-reading animate-fade" style={{ marginTop: '100px', textAlign: 'center' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '24px', alignItems: 'center' }}>
          <div style={{ height: '36px', width: '70%', backgroundColor: 'var(--border-color)', borderRadius: '4px' }}></div>
          <div style={{ height: '14px', width: '30%', backgroundColor: 'var(--border-color)', borderRadius: '4px' }}></div>
          <div style={{ height: '20px', width: '100%', backgroundColor: 'var(--border-color)', borderRadius: '4px', marginTop: '20px' }}></div>
          <div style={{ height: '20px', width: '100%', backgroundColor: 'var(--border-color)', borderRadius: '4px' }}></div>
          <div style={{ height: '20px', width: '90%', backgroundColor: 'var(--border-color)', borderRadius: '4px' }}></div>
        </div>
      </div>
    );
  }

  if (error || !article) {
    return (
      <div className="container-reading animate-fade" style={{ marginTop: '80px', textAlign: 'center' }}>
        <div 
          className="glass-panel" 
          style={{ 
            padding: '50px 30px', 
            borderRadius: 'var(--radius-lg)', 
            display: 'flex', 
            flexDirection: 'column', 
            alignItems: 'center', 
            gap: '20px' 
          }}
        >
          <AlertCircle size={48} style={{ color: '#ef4444' }} />
          <h2 style={{ fontSize: '1.5rem' }}>{error || '文章加载失败'}</h2>
          <Link to="/wz" className="btn btn-secondary">
            <ArrowLeft size={16} /> 返回首页
          </Link>
        </div>
      </div>
    );
  }

  // Render Access Code Verification Overlay if not authorized
  if (article && !isAuthorized) {
    return (
      <div 
        className="container-reading animate-fade" 
        style={{ 
          marginTop: '80px', 
          display: 'flex', 
          flexDirection: 'column', 
          alignItems: 'center', 
          justifyContent: 'center',
          minHeight: '400px'
        }}
      >
        <div 
          className="glass-panel" 
          style={{ 
            width: '100%',
            maxWidth: '440px', 
            borderRadius: 'var(--radius-lg)', 
            padding: '40px 32px',
            textAlign: 'center',
            display: 'flex',
            flexDirection: 'column',
            gap: '24px',
            boxShadow: '0 12px 40px var(--shadow-hover)'
          }}
        >
          <div 
            style={{ 
              display: 'inline-flex', 
              alignItems: 'center', 
              justifyContent: 'center', 
              width: '60px', 
              height: '60px', 
              borderRadius: '50%', 
              backgroundColor: 'rgba(var(--accent-rgb), 0.1)', 
              color: 'var(--accent)',
              margin: '0 auto'
            }}
          >
            <Lock size={28} />
          </div>
          <div>
            <h2 style={{ fontSize: '1.6rem', fontWeight: 700, fontFamily: 'var(--font-title)', marginBottom: '8px' }}>
              输入文章码阅读
            </h2>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', lineHeight: '1.5' }}>
              《{article.title}》已被加密保护。请输入 4 位数字文章码解锁阅读（解锁后30分钟内免输入）。
            </p>
          </div>

          {codeError && (
            <div 
              style={{ 
                display: 'flex', 
                alignItems: 'center', 
                gap: '8px', 
                padding: '10px 14px', 
                backgroundColor: 'rgba(239, 68, 68, 0.08)',
                border: '1px solid rgba(239, 68, 68, 0.15)',
                borderRadius: '8px',
                color: '#ef4444',
                fontSize: '0.85rem',
                textAlign: 'left'
              }}
            >
              <AlertCircle size={16} style={{ flexShrink: 0 }} />
              <span>{codeError}</span>
            </div>
          )}

          <form onSubmit={handleVerifyCode} style={{ display: 'flex', gap: '12px' }}>
            <input 
              type="text" 
              maxLength={4}
              placeholder="请输入 4 位数字..."
              value={codeInput}
              onChange={(e) => setCodeInput(e.target.value.replace(/\D/g, ''))} // only digits
              className="form-control"
              style={{ 
                flexGrow: 1, 
                height: '46px', 
                fontSize: '1.2rem', 
                fontWeight: 600, 
                letterSpacing: '4px',
                textAlign: 'center'
              }}
            />
            <button type="submit" className="btn btn-primary" style={{ height: '46px', padding: '0 24px' }}>
              解锁
            </button>
          </form>

          <div style={{ borderTop: '1px solid var(--border-color)', paddingTop: '20px', display: 'flex', justifyContent: 'center' }}>
            <Link to="/wz" className="btn btn-secondary" style={{ padding: '8px 16px', borderRadius: 'var(--radius-full)', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <ArrowLeft size={14} /> 返回文章列表
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const readingTime = calculateReadingTime(article.content);

  return (
    <div className="animate-fade">
      {/* Top Scroll Indicator */}
      <div 
        style={{
          position: 'fixed',
          top: 0,
          left: 0,
          height: '3px',
          width: `${scrollProgress}%`,
          background: 'linear-gradient(90deg, var(--accent) 0%, #a78bfa 100%)',
          zIndex: 1000,
          transition: 'width 0.1s ease-out',
        }}
      />

      <div className="container-reading" style={{ marginTop: '40px' }}>
        {/* Back navigation and Actions */}
        <div 
          style={{ 
            display: 'flex', 
            justifyContent: 'space-between', 
            alignItems: 'center',
            marginBottom: '40px'
          }}
        >
          <Link to="/wz" className="btn btn-secondary" style={{ padding: '8px 16px', borderRadius: 'var(--radius-full)' }}>
            <ArrowLeft size={16} />
            返回列表
          </Link>

          <button 
            onClick={handleShare} 
            className="btn btn-secondary" 
            style={{ 
              padding: '8px 16px', 
              borderRadius: 'var(--radius-full)', 
              background: 'none',
              cursor: 'pointer' 
            }}
            title="分享文章"
          >
            <Share2 size={16} />
            分享
          </button>
        </div>

        {/* Article Header */}
        <header style={{ marginBottom: '40px', borderBottom: '1px solid var(--border-color)', paddingBottom: '30px' }}>
          <h1 
            style={{ 
              fontSize: '2.8rem', 
              fontFamily: 'var(--font-title)', 
              fontWeight: 800,
              lineHeight: 1.15,
              marginBottom: '20px',
              color: 'var(--text-primary)'
            }}
          >
            {article.title}
          </h1>

          <div 
            style={{ 
              display: 'flex', 
              alignItems: 'center', 
              gap: '16px', 
              fontSize: '0.9rem', 
              color: 'var(--text-secondary)',
              flexWrap: 'wrap'
            }}
          >
            <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <Calendar size={15} />
              {formatDate(article.published_at)}
            </span>
            <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <Clock size={15} />
              {readingTime} 分钟阅读
            </span>
            
            {/* Display Draft badge if the author is previewing */}
            {!article.published_at && (
              <span className="badge" style={{ backgroundColor: 'rgba(239, 68, 68, 0.1)', color: '#ef4444', borderColor: 'rgba(239, 68, 68, 0.2)' }}>
                草稿预览
              </span>
            )}
          </div>

          {article.tags && article.tags.length > 0 && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '16px' }}>
              {article.tags.map((tag) => (
                <span 
                  key={tag} 
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                    fontSize: '0.75rem',
                    backgroundColor: 'var(--bg-secondary)',
                    color: 'var(--text-secondary)',
                    padding: '4px 10px',
                    borderRadius: 'var(--radius-sm)',
                    border: '1px solid var(--border-color)',
                  }}
                >
                  <Tag size={10} />
                  {tag}
                </span>
              ))}
            </div>
          )}
        </header>

        {/* Article Description Summary */}
        {article.description && (
          <div 
            className="glass-panel"
            style={{ 
              padding: '20px 24px', 
              borderRadius: 'var(--radius-md)', 
              marginBottom: '40px',
              fontStyle: 'italic',
              color: 'var(--text-secondary)',
              fontSize: '1.05rem',
              lineHeight: '1.6',
              borderLeft: '4px solid var(--accent)'
            }}
          >
            {article.description}
          </div>
        )}

        {/* Article Body Content */}
        <main style={{ minHeight: '300px' }}>
          <MarkdownRenderer content={article.content} />
        </main>

        {/* Bottom Navigation */}
        <div style={{ marginTop: '80px', paddingTop: '30px', borderTop: '1px solid var(--border-color)', display: 'flex', justifyContent: 'center' }}>
          <Link to="/wz" style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--accent)', fontWeight: 500 }}>
            <CornerDownLeft size={16} />
            回到首页查看更多文章
          </Link>
        </div>
      </div>
    </div>
  );
};
export default ArticleView;
