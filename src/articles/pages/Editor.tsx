import React, { useEffect, useState } from 'react';
import { useNavigate, useParams, Link } from 'react-router-dom';
import { ArrowLeft, Save, Eye, Edit3, Sparkles, Loader2, AlertCircle } from 'lucide-react';
import { supabase } from '../utils/supabaseClient';
import { MarkdownRenderer } from '../components/MarkdownRenderer';

export const Editor: React.FC = () => {
  const { id } = useParams<{ id: string }>(); // if exists, we are editing
  const navigate = useNavigate();

  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [description, setDescription] = useState('');
  const [tagsInput, setTagsInput] = useState('');
  const [content, setContent] = useState('');
  const [isPublished, setIsPublished] = useState(false);
  const [publishedAt, setPublishedAt] = useState<string | null>(null);

  const [loading, setLoading] = useState(false);
  const [fetching, setFetching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [viewMode, setViewMode] = useState<'split' | 'edit' | 'preview'>('split');
  const [windowWidth, setWindowWidth] = useState(window.innerWidth);

  // Monitor screen width for responsive view modes
  useEffect(() => {
    const handleResize = () => {
      setWindowWidth(window.innerWidth);
      if (window.innerWidth < 900 && viewMode === 'split') {
        setViewMode('edit');
      }
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [viewMode]);

  // Auth Guard & Load Article if editing
  useEffect(() => {
    const initEditor = async () => {
      try {
        setFetching(true);
        const { data: { session } } = await supabase.auth.getSession();
        
        if (!session) {
          navigate('/wz/login');
          return;
        }

        if (id) {
          // Editing mode: Fetch the article details
          const { data, error: fetchError } = await supabase
            .from('articles')
            .select('*')
            .eq('id', id)
            .single();

          if (fetchError) throw fetchError;

          if (data) {
            setTitle(data.title);
            setSlug(data.slug);
            setDescription(data.description || '');
            setTagsInput(data.tags ? data.tags.join(', ') : '');
            setContent(data.content);
            setIsPublished(data.published_at !== null);
            setPublishedAt(data.published_at);
          }
        }
      } catch (err: any) {
        console.error('Error loading article in editor:', err);
        setError('无法加载文章内容，请稍后再试。');
      } finally {
        setFetching(false);
      }
    };

    initEditor();
  }, [id, navigate]);

  // Auto-generate slug from title (only if not already editing or manually changed)
  const handleTitleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newTitle = e.target.value;
    setTitle(newTitle);
    
    // Auto slug creation: convert spaces, non-alphanumeric, Chinese to suitable characters
    if (!id) {
      const generatedSlug = newTitle
        .trim()
        .toLowerCase()
        // Replace spaces and special characters with dash
        .replace(/[^a-z0-9\u4e00-\u9fa5\s-]/g, '')
        .replace(/\s+/g, '-')
        .replace(/-+/g, '-');
      setSlug(generatedSlug);
    }
  };

  // Generate a random slug in case user wants one
  const handleGenerateRandomSlug = () => {
    const rand = Math.random().toString(36).substring(2, 7);
    const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    setSlug(`post-${dateStr}-${rand}`);
  };

  // Upload image to Supabase Storage and insert markdown link
  const uploadImage = async (file: File) => {
    try {
      setUploadingImage(true);
      setError(null);

      const fileExt = file.name.split('.').pop() || 'png';
      const randomPart = Math.random().toString(36).substring(2, 7);
      const fileName = `${Date.now()}-${randomPart}.${fileExt}`;
      const filePath = `uploads/${fileName}`;

      const { error: uploadError } = await supabase.storage
        .from('article-images')
        .upload(filePath, file);

      if (uploadError) throw uploadError;

      const { data: { publicUrl } } = supabase.storage
        .from('article-images')
        .getPublicUrl(filePath);

      const textarea = document.querySelector('textarea') as HTMLTextAreaElement | null;
      if (textarea) {
        const startPos = textarea.selectionStart;
        const endPos = textarea.selectionEnd;
        const markdownImage = `\n![图片描述](${publicUrl})\n`;
        
        const newContent = 
          content.substring(0, startPos) + 
          markdownImage + 
          content.substring(endPos);
        
        setContent(newContent);
        
        setTimeout(() => {
          textarea.focus();
          const newCursorPos = startPos + markdownImage.length;
          textarea.setSelectionRange(newCursorPos, newCursorPos);
        }, 50);
      }
    } catch (err: any) {
      console.error('Error uploading image:', err);
      setError(`图片上传失败: ${err.message}`);
    } finally {
      setUploadingImage(false);
    }
  };

  const handlePaste = async (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const items = e.clipboardData.items;
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (item.type.indexOf('image') !== -1) {
        const file = item.getAsFile();
        if (file) {
          e.preventDefault();
          await uploadImage(file);
        }
      }
    }
  };

  const handleDrop = async (e: React.DragEvent<HTMLTextAreaElement>) => {
    e.preventDefault();
    const files = e.dataTransfer.files;
    if (files.length > 0) {
      const file = files[0];
      if (file.type.startsWith('image/')) {
        await uploadImage(file);
      }
    }
  };

  const handleDragOver = (e: React.DragEvent<HTMLTextAreaElement>) => {
    e.preventDefault();
  };

  const handleSave = async (shouldPublish: boolean) => {
    if (!title.trim() || !slug.trim() || !content.trim()) {
      setError('标题、链接和正文为必填项。');
      return;
    }

    try {
      setLoading(true);
      setError(null);

      // Parse tags
      const tags = tagsInput
        .split(',')
        .map((tag) => tag.trim())
        .filter((tag) => tag.length > 0);

      // Determine published_at value
      let updatedPublishedAt: string | null = null;
      if (shouldPublish) {
        // If it was already published, keep original publication date, otherwise set new
        updatedPublishedAt = publishedAt || new Date().toISOString();
      } else {
        updatedPublishedAt = null; // Unpublish / save as draft
      }

      const articleData = {
        title,
        slug: slug.trim(),
        description: description.trim(),
        content,
        tags,
        published_at: updatedPublishedAt,
        updated_at: new Date().toISOString(),
      };

      if (id) {
        // Update existing article
        const { error: updateError } = await supabase
          .from('articles')
          .update(articleData)
          .eq('id', id);

        if (updateError) throw updateError;
      } else {
        // Create new article
        const { error: insertError } = await supabase
          .from('articles')
          .insert([articleData]);

        if (insertError) throw insertError;
      }

      // Redirect back to dashboard
      navigate('/wz/admin');
    } catch (err: any) {
      console.error('Save error:', err);
      setError(err.message || '保存文章失败。请确保链接（Slug）在所有文章中是唯一的。');
    } finally {
      setLoading(false);
    }
  };

  if (fetching) {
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
        <span>正在读取数据...</span>
      </div>
    );
  }

  // Determine actual view configuration
  const showEditPane = viewMode === 'edit' || (viewMode === 'split' && windowWidth >= 900);
  const showPreviewPane = viewMode === 'preview' || (viewMode === 'split' && windowWidth >= 900);

  return (
    <div className="container animate-fade" style={{ marginTop: '30px', maxWidth: '100%', padding: '0 30px' }}>
      {/* Top action bar */}
      <div 
        style={{ 
          display: 'flex', 
          justifyContent: 'space-between', 
          alignItems: 'center', 
          marginBottom: '24px',
          flexWrap: 'wrap',
          gap: '16px'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <Link to="/wz/admin" className="btn btn-secondary" style={{ padding: '8px 14px' }}>
            <ArrowLeft size={16} /> 返回控制台
          </Link>
          <h2 style={{ fontSize: '1.4rem', fontFamily: 'var(--font-title)' }}>
            {id ? '编辑文章' : '写新文章'}
          </h2>
        </div>

        {/* Responsive editor pane view toggle */}
        <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
          <div style={{ display: 'flex', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-md)', padding: '2px', backgroundColor: 'var(--bg-secondary)' }}>
            {windowWidth >= 900 && (
              <button 
                onClick={() => setViewMode('split')}
                className="btn"
                style={{ 
                  padding: '6px 12px', 
                  fontSize: '0.85rem',
                  borderRadius: 'var(--radius-sm)',
                  backgroundColor: viewMode === 'split' ? 'var(--bg-primary)' : 'transparent',
                  color: viewMode === 'split' ? 'var(--accent)' : 'var(--text-secondary)',
                }}
              >
                双栏预览
              </button>
            )}
            <button 
              onClick={() => setViewMode('edit')}
              className="btn"
              style={{ 
                padding: '6px 12px', 
                fontSize: '0.85rem',
                borderRadius: 'var(--radius-sm)',
                backgroundColor: viewMode === 'edit' ? 'var(--bg-primary)' : 'transparent',
                color: viewMode === 'edit' ? 'var(--accent)' : 'var(--text-secondary)',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px'
              }}
            >
              <Edit3 size={14} /> 纯编辑
            </button>
            <button 
              onClick={() => setViewMode('preview')}
              className="btn"
              style={{ 
                padding: '6px 12px', 
                fontSize: '0.85rem',
                borderRadius: 'var(--radius-sm)',
                backgroundColor: viewMode === 'preview' ? 'var(--bg-primary)' : 'transparent',
                color: viewMode === 'preview' ? 'var(--accent)' : 'var(--text-secondary)',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px'
              }}
            >
              <Eye size={14} /> 纯预览
            </button>
          </div>

          <div style={{ display: 'flex', gap: '8px' }}>
            <button 
              onClick={() => handleSave(false)} 
              className="btn btn-secondary" 
              disabled={loading}
              style={{ height: '38px' }}
            >
              {loading ? <Loader2 size={16} className="animate-spin" style={{ animation: 'spin 1s linear infinite' }} /> : <Save size={16} />}
              {isPublished ? '设为草稿' : '保存草稿'}
            </button>

            <button 
              onClick={() => handleSave(true)} 
              className="btn btn-primary" 
              disabled={loading}
              style={{ height: '38px' }}
            >
              {loading ? <Loader2 size={16} className="animate-spin" style={{ animation: 'spin 1s linear infinite' }} /> : <Sparkles size={16} />}
              {isPublished ? '保存更新' : '立即发布'}
            </button>
          </div>
        </div>
      </div>

      {error && (
        <div 
          style={{ 
            display: 'flex', 
            alignItems: 'center', 
            gap: '10px', 
            padding: '12px 16px', 
            borderRadius: 'var(--radius-md)', 
            backgroundColor: 'rgba(239, 68, 68, 0.1)', 
            border: '1px solid rgba(239, 68, 68, 0.2)',
            color: '#ef4444',
            fontSize: '0.85rem',
            marginBottom: '20px'
          }}
        >
          <AlertCircle size={16} />
          <span>{error}</span>
        </div>
      )}

      {/* Editor Body Form & Editor */}
      <div 
        style={{ 
          display: 'grid', 
          gridTemplateColumns: showEditPane && showPreviewPane ? '1fr 1fr' : '1fr', 
          gap: '30px',
          alignItems: 'stretch',
          minHeight: 'calc(100vh - 220px)'
        }}
      >
        {/* Left Pane - Forms & Markdown Editor */}
        {showEditPane && (
          <div 
            className="glass-panel" 
            style={{ 
              padding: '24px', 
              borderRadius: 'var(--radius-lg)', 
              display: 'flex', 
              flexDirection: 'column', 
              gap: '16px' 
            }}
          >
            <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '16px' }}>
              {/* Title */}
              <div className="form-group">
                <label>文章标题</label>
                <input 
                  type="text" 
                  value={title} 
                  onChange={handleTitleChange} 
                  placeholder="给文章起个好名字..."
                  className="form-control"
                />
              </div>

              {/* Slug URL */}
              <div className="form-group">
                <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  链接别名 (Slug)
                  <button 
                    type="button" 
                    onClick={handleGenerateRandomSlug}
                    style={{ background: 'none', color: 'var(--accent)', cursor: 'pointer', fontSize: '0.75rem', display: 'flex', alignItems: 'center', gap: '2px' }}
                    title="生成随机Slug"
                  >
                    <Sparkles size={10} /> 随机
                  </button>
                </label>
                <input 
                  type="text" 
                  value={slug} 
                  onChange={(e) => setSlug(e.target.value)} 
                  placeholder="my-post-url-slug"
                  className="form-control"
                  style={{ fontFamily: 'monospace' }}
                />
              </div>
            </div>

            {/* Description Summary */}
            <div className="form-group">
              <label>摘要简述 (用于列表页展示缩略，留空则自动提取正文首段)</label>
              <input 
                type="text" 
                value={description} 
                onChange={(e) => setDescription(e.target.value)} 
                placeholder="简短的一两句话概括..."
                className="form-control"
              />
            </div>

            {/* Tags input */}
            <div className="form-group">
              <label>分类标签 (英文逗号隔开)</label>
              <input 
                type="text" 
                value={tagsInput} 
                onChange={(e) => setTagsInput(e.target.value)} 
                placeholder="如: React, 随笔, 教程"
                className="form-control"
              />
            </div>

            {/* Markdown Textarea */}
            <div className="form-group" style={{ flexGrow: 1, display: 'flex', flexDirection: 'column' }}>
              <label style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>Markdown 正文内容</span>
                <span style={{ fontSize: '0.75rem', color: uploadingImage ? 'var(--accent)' : 'var(--text-muted)', fontWeight: uploadingImage ? 'bold' : 'normal' }}>
                  {uploadingImage ? '正在上传图片...' : '支持复制粘贴/拖放图片自动上传'}
                </span>
              </label>
              <textarea 
                value={content} 
                onChange={(e) => setContent(e.target.value)} 
                onPaste={handlePaste}
                onDrop={handleDrop}
                onDragOver={handleDragOver}
                placeholder={uploadingImage ? "正在上传图片中，请稍候..." : "在这里挥洒您的创意与墨水... 支持 Markdown，可以直接粘贴/拖放图片"}
                className="form-control"
                disabled={uploadingImage}
                style={{ 
                  flexGrow: 1, 
                  fontFamily: 'monospace', 
                  minHeight: '300px',
                  lineHeight: '1.5',
                  padding: '16px'
                }}
              />
            </div>
          </div>
        )}

        {/* Right Pane - Rendered Live Preview */}
        {showPreviewPane && (
          <div 
            className="glass-panel" 
            style={{ 
              padding: '30px 40px', 
              borderRadius: 'var(--radius-lg)', 
              overflowY: 'auto',
              maxHeight: 'calc(100vh - 160px)',
              backgroundColor: 'var(--bg-primary)'
            }}
          >
            {/* Live Preview Header */}
            <div 
              style={{ 
                borderBottom: '1px solid var(--border-color)', 
                paddingBottom: '16px', 
                marginBottom: '24px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center'
              }}
            >
              <span style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '1px' }}>
                实时渲染预览 (Live Preview)
              </span>
              <span className="badge">
                {isPublished ? '已发布状态' : '草稿状态'}
              </span>
            </div>

            {/* Render Content */}
            {title ? (
              <h1 style={{ fontSize: '2.5rem', fontFamily: 'var(--font-title)', fontWeight: 800, marginBottom: '24px', lineHeight: 1.2 }}>
                {title}
              </h1>
            ) : (
              <h1 style={{ fontSize: '2.5rem', fontFamily: 'var(--font-title)', fontWeight: 800, marginBottom: '24px', opacity: 0.2 }}>
                文章标题
              </h1>
            )}

            {content ? (
              <MarkdownRenderer content={content} />
            ) : (
              <p style={{ color: 'var(--text-muted)', fontStyle: 'italic' }}>正文内容为空，在左侧输入 Markdown 以开始阅览效果...</p>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
export default Editor;
