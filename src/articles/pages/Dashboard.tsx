import React, { useEffect, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { Plus, Edit3, Trash2, Eye, Calendar, FileText, CheckCircle, FileQuestion, LogOut, Loader2, Share2 } from 'lucide-react';
import { supabase } from '../utils/supabaseClient';
import type { Article } from '../components/ArticleCard';
import { generateArticleCode } from '../utils/codeGenerator';
import { useModal } from '../../components/ModalContext';

export const Dashboard: React.FC = () => {
  const { showAlert, showConfirm } = useModal();
  const navigate = useNavigate();
  const [articles, setArticles] = useState<Article[]>([]);
  const [loading, setLoading] = useState(true);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Auth Guard & Fetch
  useEffect(() => {
    const checkAuthAndFetch = async () => {
      try {
        setLoading(true);
        const { data: { session } } = await supabase.auth.getSession();
        
        if (!session) {
          navigate('/wz/login');
          return;
        }

        const { data, error: fetchError } = await supabase
          .from('articles')
          .select('*')
          .order('created_at', { ascending: false });

        if (fetchError) throw fetchError;
        setArticles(data || []);
      } catch (err: any) {
        console.error('Error in Dashboard setup:', err);
        setError(err.message || '加载控制台失败。');
      } finally {
        setLoading(false);
      }
    };

    checkAuthAndFetch();
  }, [navigate]);

  // Handle Delete Article
  const handleDelete = (id: string, title: string) => {
    showConfirm(`确定要删除文章《${title}》吗？此操作无法撤销。`, async () => {
      try {
        setDeletingId(id);
        const { error: deleteError } = await supabase
          .from('articles')
          .delete()
          .eq('id', id);

        if (deleteError) throw deleteError;

        // Update state
        setArticles((prev) => prev.filter((art) => art.id !== id));
      } catch (err: any) {
        console.error('Error deleting article:', err);
        showAlert(`删除失败: ${err.message}`);
      } finally {
        setDeletingId(null);
      }
    });
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    navigate('/wz');
  };

  const handleShareArticle = (article: Article) => {
    const code = generateArticleCode(article.slug);
    const articleUrl = `${window.location.origin}/wz/article/${article.slug}`;
    const shareText = `文章：《${article.title}》\n链接：${articleUrl}\n今日文章码：${code} (仅限今天有效，解锁后30分钟内免输入)`;
    
    navigator.clipboard.writeText(shareText);
    showAlert('文章分享信息已成功复制到剪贴板，可以直接发给好友！');
  };

  const formatDate = (dateString: string | null) => {
    if (!dateString) return '未发布';
    const date = new Date(dateString);
    return date.toLocaleDateString('zh-CN', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
  };

  if (loading) {
    return (
      <div 
        style={{ 
          display: 'flex', 
          flexDirection: 'column',
          alignItems: 'center', 
          justifyContent: 'center', 
          minHeight: '400px',
          gap: '12px',
          color: 'var(--text-secondary)'
        }}
      >
        <Loader2 size={32} className="animate-spin" style={{ animation: 'spin 1s linear infinite' }} />
        <span>正在载入文章数据...</span>
      </div>
    );
  }

  return (
    <div className="container animate-fade" style={{ marginTop: '40px', maxWidth: '960px' }}>
      {/* Header bar */}
      <div 
        style={{ 
          display: 'flex', 
          justifyContent: 'space-between', 
          alignItems: 'center',
          marginBottom: '32px',
          paddingBottom: '20px',
          borderBottom: '1px solid var(--border-color)',
          flexWrap: 'wrap',
          gap: '16px'
        }}
      >
        <div>
          <h1 style={{ fontSize: '2rem', fontFamily: 'var(--font-title)' }}>控制台</h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>管理您的个人博客文章，添加草稿或修改内容。</p>
        </div>

        <div style={{ display: 'flex', gap: '12px' }}>
          <Link to="/wz/admin/new" className="btn btn-primary">
            <Plus size={16} /> 新写文章
          </Link>
          <button onClick={handleLogout} className="btn btn-secondary">
            <LogOut size={16} /> 退出登录
          </button>
        </div>
      </div>

      {error && (
        <div className="glass-panel" style={{ padding: '20px', color: '#ef4444', borderRadius: 'var(--radius-md)', marginBottom: '20px' }}>
          {error}
        </div>
      )}

      {/* Stats overview */}
      <div 
        style={{ 
          display: 'grid', 
          gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', 
          gap: '20px', 
          marginBottom: '32px' 
        }}
      >
        <div className="glass-panel" style={{ padding: '20px', borderRadius: 'var(--radius-md)' }}>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>总文章数</p>
          <p style={{ fontSize: '1.8rem', fontWeight: 700, fontFamily: 'var(--font-title)' }}>{articles.length}</p>
        </div>
        <div className="glass-panel" style={{ padding: '20px', borderRadius: 'var(--radius-md)' }}>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>已发布</p>
          <p style={{ fontSize: '1.8rem', fontWeight: 700, fontFamily: 'var(--font-title)', color: '#10b981' }}>
            {articles.filter((a) => a.published_at !== null).length}
          </p>
        </div>
        <div className="glass-panel" style={{ padding: '20px', borderRadius: 'var(--radius-md)' }}>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>草稿箱</p>
          <p style={{ fontSize: '1.8rem', fontWeight: 700, fontFamily: 'var(--font-title)', color: '#f59e0b' }}>
            {articles.filter((a) => a.published_at === null).length}
          </p>
        </div>
      </div>

      {/* Articles list */}
      {articles.length === 0 ? (
        <div 
          className="glass-panel" 
          style={{ 
            padding: '60px 20px', 
            borderRadius: 'var(--radius-lg)', 
            textAlign: 'center',
            color: 'var(--text-secondary)'
          }}
        >
          <FileText size={48} style={{ opacity: 0.3, marginBottom: '16px' }} />
          <p style={{ fontSize: '1.1rem', fontWeight: 500, marginBottom: '8px' }}>还没有写过文章哦</p>
          <p style={{ fontSize: '0.9rem', marginBottom: '20px', color: 'var(--text-muted)' }}>开启您的第一篇创作之旅吧！</p>
          <Link to="/wz/admin/new" className="btn btn-primary">
            <Plus size={16} /> 立即创作
          </Link>
        </div>
      ) : (
        <div className="glass-panel" style={{ borderRadius: 'var(--radius-lg)', overflow: 'hidden' }}>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', minWidth: '600px' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--border-color)', backgroundColor: 'var(--bg-secondary)', fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                  <th style={{ padding: '16px 20px' }}>标题</th>
                  <th style={{ padding: '16px 20px' }}>状态</th>
                  <th style={{ padding: '16px 20px' }}>发布日期 / 创建日期</th>
                  <th style={{ padding: '16px 20px' }}>今日文章码</th>
                  <th style={{ padding: '16px 20px' }}>分类标签</th>
                  <th style={{ padding: '16px 20px', textAlign: 'right' }}>操作</th>
                </tr>
              </thead>
              <tbody>
                {articles.map((article) => {
                  const isPublished = article.published_at !== null;
                  return (
                    <tr 
                      key={article.id} 
                      style={{ 
                        borderBottom: '1px solid var(--border-color)', 
                        transition: 'var(--transition-smooth)',
                        fontSize: '0.95rem'
                      }}
                      onMouseEnter={(e) => e.currentTarget.style.backgroundColor = 'var(--bg-secondary)'}
                      onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'transparent'}
                    >
                      {/* Title & Slug */}
                      <td style={{ padding: '16px 20px', maxWidth: '280px' }}>
                        <div style={{ fontWeight: 600, color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {article.title}
                        </div>
                        <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontFamily: 'monospace' }}>
                          /{article.slug}
                        </div>
                      </td>

                      {/* Status */}
                      <td style={{ padding: '16px 20px' }}>
                        {isPublished ? (
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', color: '#10b981', fontSize: '0.8rem', fontWeight: 500 }}>
                            <CheckCircle size={14} /> 已发布
                          </span>
                        ) : (
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', color: '#f59e0b', fontSize: '0.8rem', fontWeight: 500 }}>
                            <FileQuestion size={14} /> 草稿
                          </span>
                        )}
                      </td>

                      {/* Date */}
                      <td style={{ padding: '16px 20px', color: 'var(--text-secondary)', fontSize: '0.85rem' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <Calendar size={13} />
                          {formatDate(article.published_at || article.created_at)}
                        </div>
                      </td>

                      {/* Access Code */}
                      <td style={{ padding: '16px 20px', color: 'var(--accent)', fontSize: '0.9rem', fontFamily: 'monospace', fontWeight: '600' }}>
                        {generateArticleCode(article.slug)}
                      </td>

                      {/* Tags */}
                      <td style={{ padding: '16px 20px' }}>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', maxWidth: '200px' }}>
                          {article.tags && article.tags.length > 0 ? (
                            article.tags.slice(0, 2).map((t) => (
                              <span 
                                key={t} 
                                style={{ 
                                  fontSize: '0.7rem', 
                                  padding: '2px 6px', 
                                  backgroundColor: 'var(--bg-primary)', 
                                  border: '1px solid var(--border-color)', 
                                  borderRadius: '4px' 
                                }}
                              >
                                {t}
                              </span>
                            ))
                          ) : (
                            <span style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>无</span>
                          )}
                          {article.tags && article.tags.length > 2 && (
                            <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>+{article.tags.length - 2}</span>
                          )}
                        </div>
                      </td>

                      {/* Actions */}
                      <td style={{ padding: '16px 20px', textAlign: 'right' }}>
                        <div style={{ display: 'inline-flex', gap: '8px', justifyContent: 'flex-end' }}>
                          {/* Preview Link */}
                          <Link 
                            to={`/wz/article/${article.slug}`} 
                            className="btn btn-secondary" 
                            style={{ padding: '6px 10px', borderRadius: 'var(--radius-sm)' }}
                            title="预览"
                          >
                            <Eye size={14} />
                          </Link>

                          {/* Share Button */}
                          <button
                            onClick={() => handleShareArticle(article)}
                            className="btn btn-secondary"
                            style={{ 
                              padding: '6px 10px', 
                              borderRadius: 'var(--radius-sm)', 
                              cursor: 'pointer',
                              border: 'none',
                              display: 'inline-flex',
                              alignItems: 'center'
                            }}
                            title="分享链接及今日文章码"
                          >
                            <Share2 size={14} />
                          </button>

                          {/* Edit Link */}
                          <Link 
                            to={`/wz/admin/edit/${article.id}`} 
                            className="btn btn-secondary" 
                            style={{ padding: '6px 10px', borderRadius: 'var(--radius-sm)' }}
                            title="编辑"
                          >
                            <Edit3 size={14} />
                          </Link>

                          {/* Delete Action */}
                          <button
                            onClick={() => handleDelete(article.id, article.title)}
                            className="btn btn-danger"
                            style={{ 
                              padding: '6px 10px', 
                              borderRadius: 'var(--radius-sm)', 
                              cursor: 'pointer',
                              border: 'none',
                              display: 'inline-flex',
                              alignItems: 'center'
                            }}
                            disabled={deletingId === article.id}
                            title="删除"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
export default Dashboard;
