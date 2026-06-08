import React from 'react';
import { Link } from 'react-router-dom';
import { Calendar, Clock, Tag } from 'lucide-react';

export interface Article {
  id: string;
  title: string;
  slug: string;
  description: string;
  content: string;
  tags: string[];
  published_at: string | null;
  created_at: string;
  updated_at: string;
}

interface ArticleCardProps {
  article: Article;
}

export const ArticleCard: React.FC<ArticleCardProps> = ({ article }) => {
  // Format publication date
  const formatDate = (dateString: string | null) => {
    if (!dateString) return '草稿';
    const date = new Date(dateString);
    return date.toLocaleDateString('zh-CN', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
  };

  // Estimate reading time for bilingual content
  const calculateReadingTime = (text: string): number => {
    const wpm = 300; // Words/characters per minute
    // Remove markdown formatting characters
    const cleanText = text.replace(/[#*`_~[\]()-]/g, '');
    const cnChars = (cleanText.match(/[\u4e00-\u9fa5]/g) || []).length;
    const enWords = (cleanText.match(/[a-zA-Z0-9']+/g) || []).length;
    const totalCount = cnChars + enWords;
    return Math.max(1, Math.ceil(totalCount / wpm));
  };

  const readingTime = calculateReadingTime(article.content);

  return (
    <article 
      className="glass-panel animate-slide"
      style={{
        borderRadius: 'var(--radius-lg)',
        padding: '28px',
        display: 'flex',
        flexDirection: 'column',
        gap: '16px',
        transition: 'var(--transition-bounce)',
        cursor: 'pointer',
        position: 'relative',
        overflow: 'hidden',
      }}
      onMouseEnter={(e) => {
        e.currentTarget.style.transform = 'translateY(-6px)';
        e.currentTarget.style.borderColor = 'var(--accent)';
        e.currentTarget.style.boxShadow = '0 12px 40px var(--shadow-hover), 0 0 20px rgba(var(--accent-rgb), var(--glow-opacity))';
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.transform = 'translateY(0)';
        e.currentTarget.style.borderColor = 'var(--glass-border)';
        e.currentTarget.style.boxShadow = '0 8px 32px var(--shadow-color)';
      }}
    >
      {/* Decorative gradient blur in background */}
      <div 
        style={{
          position: 'absolute',
          top: '-50px',
          right: '-50px',
          width: '120px',
          height: '120px',
          background: 'radial-gradient(circle, rgba(var(--accent-rgb), 0.12) 0%, transparent 70%)',
          pointerEvents: 'none',
          borderRadius: '50%',
        }}
      />

      <div style={{ display: 'flex', alignItems: 'center', gap: '12px', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
        <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
          <Calendar size={13} />
          {formatDate(article.published_at || article.created_at)}
        </span>
        <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
          <Clock size={13} />
          {readingTime} 分钟阅读
        </span>
      </div>

      <Link to={`/wz/article/${article.slug}`}>
        <h2 
          style={{ 
            fontSize: '1.45rem', 
            fontWeight: 700, 
            color: 'var(--text-primary)',
            fontFamily: 'var(--font-title)',
            transition: 'var(--transition-smooth)',
          }}
          onMouseEnter={(e) => e.currentTarget.style.color = 'var(--accent)'}
          onMouseLeave={(e) => e.currentTarget.style.color = 'var(--text-primary)'}
        >
          {article.title}
        </h2>
      </Link>

      <p 
        style={{ 
          color: 'var(--text-secondary)', 
          fontSize: '0.95rem',
          lineHeight: '1.6',
          flexGrow: 1,
          display: '-webkit-box',
          WebkitLineClamp: 3,
          WebkitBoxOrient: 'vertical',
          overflow: 'hidden',
        }}
      >
        {article.description || article.content.substring(0, 150).replace(/[#*`_~[\]()-]/g, '') + '...'}
      </p>

      {article.tags && article.tags.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '8px' }}>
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
    </article>
  );
};
