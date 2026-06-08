import React, { useEffect, useState } from 'react';
import { Search, Info, SlidersHorizontal } from 'lucide-react';
import { supabase } from '../utils/supabaseClient';
import { ArticleCard } from '../components/ArticleCard';
import type { Article } from '../components/ArticleCard';

export const Home: React.FC = () => {
  const [articles, setArticles] = useState<Article[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Fetch published articles
  useEffect(() => {
    const fetchArticles = async () => {
      try {
        setLoading(true);
        const { data, error } = await supabase
          .from('articles')
          .select('*')
          .not('published_at', 'is', null)
          .order('published_at', { ascending: false });

        if (error) throw error;
        setArticles((data as Article[]) || []);
      } catch (err: any) {
        console.error('Error fetching articles:', err);
        setError('加载文章失败，请检查配置或稍后再试。');
      } finally {
        setLoading(false);
      }
    };

    fetchArticles();
  }, []);

  // Extract all unique tags
  const allTags = React.useMemo(() => {
    const tagsSet = new Set<string>();
    articles.forEach((article) => {
      if (article.tags) {
        article.tags.forEach((tag) => {
          if (tag.trim()) tagsSet.add(tag.trim());
        });
      }
    });
    return Array.from(tagsSet);
  }, [articles]);

  // Filter articles based on search & tag
  const filteredArticles = React.useMemo(() => {
    return articles.filter((article) => {
      const matchesSearch = 
        article.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (article.description && article.description.toLowerCase().includes(searchQuery.toLowerCase())) ||
        article.content.toLowerCase().includes(searchQuery.toLowerCase());
      
      const matchesTag = !selectedTag || (article.tags && article.tags.includes(selectedTag));
      
      return matchesSearch && matchesTag;
    });
  }, [articles, searchQuery, selectedTag]);

  return (
    <div className="container animate-fade" style={{ maxWidth: '780px', marginTop: '60px' }}>

      {/* Search and Filters Bar */}
      <div 
        style={{ 
          display: 'flex', 
          flexDirection: 'column', 
          gap: '20px', 
          marginBottom: '40px' 
        }}
      >
        {/* Search Input wrapper */}
        <div style={{ position: 'relative', width: '100%' }}>
          <Search 
            style={{ 
              position: 'absolute', 
              left: '16px', 
              top: '50%', 
              transform: 'translateY(-50%)', 
              color: 'var(--text-muted)' 
            }} 
            size={18} 
          />
          <input 
            type="text" 
            placeholder="搜索文章标题、内容或关键字..." 
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="form-control"
            style={{ 
              width: '100%', 
              paddingLeft: '46px',
              borderRadius: 'var(--radius-full)',
              height: '48px',
              border: '1px solid var(--border-color)',
              fontSize: '1rem',
            }}
          />
        </div>

        {/* Tag pills filter */}
        {allTags.length > 0 && (
          <div 
            style={{ 
              display: 'flex', 
              alignItems: 'center', 
              gap: '12px', 
              flexWrap: 'wrap',
              padding: '4px 0',
            }}
          >
            <span 
              style={{ 
                display: 'flex', 
                alignItems: 'center', 
                gap: '6px', 
                fontSize: '0.85rem', 
                color: 'var(--text-secondary)',
                marginRight: '4px'
              }}
            >
              <SlidersHorizontal size={14} />
              分类标签:
            </span>

            <button
              onClick={() => setSelectedTag(null)}
              className={`badge ${selectedTag === null ? 'active' : ''}`}
              style={{ cursor: 'pointer' }}
            >
              全部
            </button>

            {allTags.map((tag) => (
              <button
                key={tag}
                onClick={() => setSelectedTag(tag === selectedTag ? null : tag)}
                className={`badge ${tag === selectedTag ? 'active' : ''}`}
                style={{ cursor: 'pointer' }}
              >
                {tag}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Articles Grid / List */}
      {loading ? (
        <div style={{ display: 'grid', gap: '24px' }}>
          {[1, 2, 3].map((n) => (
            <div 
              key={n} 
              className="glass-panel" 
              style={{ 
                height: '180px', 
                borderRadius: 'var(--radius-lg)', 
                padding: '28px',
                opacity: 0.6,
                display: 'flex',
                flexDirection: 'column',
                gap: '16px',
              }}
            >
              <div style={{ height: '14px', width: '20%', backgroundColor: 'var(--border-color)', borderRadius: '4px' }}></div>
              <div style={{ height: '24px', width: '60%', backgroundColor: 'var(--border-color)', borderRadius: '4px' }}></div>
              <div style={{ height: '14px', width: '90%', backgroundColor: 'var(--border-color)', borderRadius: '4px' }}></div>
            </div>
          ))}
        </div>
      ) : error ? (
        <div 
          className="glass-panel" 
          style={{ 
            padding: '30px', 
            borderRadius: 'var(--radius-md)', 
            textAlign: 'center', 
            color: '#ef4444',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '10px'
          }}
        >
          <Info size={20} />
          {error}
        </div>
      ) : filteredArticles.length === 0 ? (
        <div 
          className="glass-panel" 
          style={{ 
            padding: '60px 20px', 
            borderRadius: 'var(--radius-lg)', 
            textAlign: 'center', 
            color: 'var(--text-secondary)' 
          }}
        >
          <p style={{ fontSize: '1.1rem', marginBottom: '8px', fontWeight: 500 }}>没有找到相关文章</p>
          <p style={{ fontSize: '0.9rem', color: 'var(--text-muted)' }}>尝试更换搜索词或选择其他标签</p>
        </div>
      ) : (
        <div style={{ display: 'grid', gap: '28px' }}>
          {filteredArticles.map((article) => (
            <ArticleCard key={article.id} article={article} />
          ))}
        </div>
      )}
    </div>
  );
};
export default Home;
