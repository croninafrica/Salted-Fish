import React, { useState, useEffect } from 'react';
import { 
  Database, PlusCircle, Layers, Search, Trash2, Copy, Check, ExternalLink, 
  LogOut, RefreshCw, FileText, Sparkles, Download, X
} from 'lucide-react';
import { isSupabaseConfigured } from '../utils/supabase';
import { useModal } from './ModalContext';
import { generateExtractionCode, formatDateTime, exportToCSV } from '../utils/helpers';
import {
  buildEncryptedRedeemQuery,
  deleteCardSecure,
  exportCardsSecure,
  fetchAdminStatsSecure,
  fetchCardsSecure,
  insertSingleCardSecure,
  type CardItem,
} from '../utils/secureApi';

interface AdminDashboardProps {
  onLogout: () => void;
}

const getErrorMessage = (err: unknown): string => {
  return err instanceof Error ? err.message : String(err);
};

const CONTENT_URL_PATTERN = /https?:\/\/[^\s<>"']+/g;

const renderLinkedContent = (content: string): React.ReactNode => {
  const parts: React.ReactNode[] = [];
  let lastIndex = 0;

  for (const match of content.matchAll(CONTENT_URL_PATTERN)) {
    const url = match[0];
    const startIndex = match.index ?? 0;

    if (startIndex > lastIndex) {
      parts.push(content.slice(lastIndex, startIndex));
    }

    parts.push(
      <a
        key={`${url}-${startIndex}`}
        className="result-content-link"
        href={url}
        target="_blank"
        rel="noopener noreferrer"
      >
        {url}
      </a>
    );

    lastIndex = startIndex + url.length;
  }

  if (lastIndex < content.length) {
    parts.push(content.slice(lastIndex));
  }

  return parts.length > 0 ? parts : content;
};

export const AdminDashboard: React.FC<AdminDashboardProps> = ({ onLogout }) => {
  const { showAlert, showConfirm } = useModal();
  // 选项卡：'list' | 'add'
  const [activeTab, setActiveTab] = useState<'list' | 'add'>('list');
  const [cards, setCards] = useState<CardItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [selectedCard, setSelectedCard] = useState<CardItem | null>(null);
  const [modalDirectUrl, setModalDirectUrl] = useState<string>('');
  const [copiedModalContent, setCopiedModalContent] = useState(false);
  const [copiedModalLink, setCopiedModalLink] = useState(false);
  const [copiedModalCode, setCopiedModalCode] = useState(false);

  // 1. 数据统计状态
  const [stats, setStats] = useState({
    total: 0,
    unused: 0,
    used: 0,
    redeemRate: 0
  });

  // 2. 筛选和搜索状态
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  
  // 3. 分页状态
  const [currentPage, setCurrentPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const pageSize = 10;

  // 4. 单个添加表单状态
  const [singleName, setSingleName] = useState('');
  const [singleCode, setSingleCode] = useState('');
  const [singleContent, setSingleContent] = useState('');
  const [singleRemarks, setSingleRemarks] = useState('');
  const [singleXianyuOrderNo, setSingleXianyuOrderNo] = useState('');
  const [singlePlatiOrderNo, setSinglePlatiOrderNo] = useState('');

  // 6. 复制反馈状态
  const [copiedId, setCopiedId] = useState<string | null>(null);
  
  // 7. 历史商品名称列表，用于输入框自动提示下拉选择
  const [existingProducts, setExistingProducts] = useState<string[]>([]);

  const isConfigured = isSupabaseConfigured();

  // 初始化加载
  useEffect(() => {
    if (isConfigured) {
      fetchStats();
      fetchCards();
    }
  }, [currentPage, statusFilter]);

  // 延时搜索防抖
  useEffect(() => {
    const delayDebounce = setTimeout(() => {
      if (isConfigured) {
        setCurrentPage(1);
        fetchCards();
      }
    }, 450);
    return () => clearTimeout(delayDebounce);
  }, [searchQuery]);

  // 监听选中卡密，切换或打开模态框时自动异步计算生成提货直达加密链接
  useEffect(() => {
    if (selectedCard) {
      const getUrl = async () => {
        try {
          const baseUrl = window.location.origin + window.location.pathname;
          const encryptedQuery = await buildEncryptedRedeemQuery(selectedCard.code);
          setModalDirectUrl(`${baseUrl}?${encryptedQuery}`);
        } catch (err) {
          console.error(err);
          setModalDirectUrl('');
        }
      };
      getUrl();
    } else {
      setModalDirectUrl('');
      setCopiedModalContent(false);
      setCopiedModalLink(false);
      setCopiedModalCode(false);
    }
  }, [selectedCard]);

  // 获取统计数据
  async function fetchStats() {
    try {
      // 统计和商品名列表通过加密 RPC 一次性返回，避免业务数据走明文表 API。
      const statsData = await fetchAdminStatsSecure();

      setStats({
        total: statsData.total,
        unused: statsData.unused,
        used: statsData.used,
        redeemRate: statsData.redeemRate
      });

      setExistingProducts(statsData.products);
    } catch (err: unknown) {
      console.error('Error fetching stats:', err);
    }
  }

  // 获取卡密列表数据
  async function fetchCards() {
    setLoading(true);
    setError('');
    try {
      const data = await fetchCardsSecure(currentPage, pageSize, statusFilter, searchQuery);

      setCards(data.cards || []);
      setTotalCount(data.totalCount || 0);
    } catch (err: unknown) {
      console.error(err);
      setError('获取数据失败: ' + getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  // 生成单个提货码
  const handleGenerateSingleCode = () => {
    setSingleCode(generateExtractionCode());
  };

  // 添加单个卡密
  const handleAddSingleCard = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (!singleName.trim() || !singleContent.trim()) {
      setError('商品名称和提货内容为必填项');
      return;
    }

    const codeToUse = singleCode.trim() || generateExtractionCode();

    try {
      await insertSingleCardSecure({
        name: singleName.trim(),
        code: codeToUse,
        content: singleContent.trim(),
        remarks: singleRemarks.trim() || '手动录入',
        xianyu_order_no: singleXianyuOrderNo.trim(),
        plati_order_no: singlePlatiOrderNo.trim()
      });

      setSuccess(`成功添加商品「${singleName}」！提取码为：${codeToUse}`);
      
      // 清空表单
      setSingleName('');
      setSingleCode('');
      setSingleContent('');
      setSingleRemarks('');
      setSingleXianyuOrderNo('');
      setSinglePlatiOrderNo('');
      
      // 刷新数据
      fetchStats();
      fetchCards();
    } catch (err: unknown) {
      setError(getErrorMessage(err) || '添加失败');
    }
  };

  // 删除卡密
  const handleDeleteCard = (id: string, name: string) => {
    showConfirm(`确定要彻底删除商品「${name}」对应的卡密及记录吗？`, async () => {
      try {
        await deleteCardSecure(id);

        setSuccess('删除成功');
        // 如果当前页只有一条数据且不是第一页，则退回上一页
        if (cards.length === 1 && currentPage > 1) {
          setCurrentPage(currentPage - 1);
        } else {
          fetchCards();
        }
        fetchStats();
      } catch (err: unknown) {
        setError('删除失败: ' + getErrorMessage(err));
      }
    });
  };

  // 复制提货链接到剪贴板
  const copyDirectLink = async (code: string, id: string) => {
    try {
      // 动态获取当前域名与协议，拼接完整的提货链接
      const baseUrl = window.location.origin + window.location.pathname;
      const encryptedQuery = await buildEncryptedRedeemQuery(code);
      const directUrl = `${baseUrl}?${encryptedQuery}`;

      await navigator.clipboard.writeText(directUrl);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch (err: unknown) {
      setError('生成加密提货链接失败: ' + getErrorMessage(err));
    }
  };

  const openEncryptedRedeemLink = async (code: string) => {
    try {
      const baseUrl = window.location.origin + window.location.pathname;
      const encryptedQuery = await buildEncryptedRedeemQuery(code);
      window.open(`${baseUrl}?${encryptedQuery}`, '_blank', 'noreferrer');
    } catch (err: unknown) {
      setError('打开加密提货链接失败: ' + getErrorMessage(err));
    }
  };

  // 导出卡密到 CSV 文件
  const handleExport = async () => {
    try {
      const { cards: data } = await exportCardsSecure();

      if (!data || data.length === 0) {
        showAlert('没有卡密数据可供导出！');
        return;
      }

      // 将 ISO 日期转为普通本地日期格式导出
      const mappedData = data.map(item => ({
        ...item,
        created_at: formatDateTime(item.created_at),
        used_at: formatDateTime(item.used_at)
      }));

      const headers = [
        { key: 'name', label: '商品名称' },
        { key: 'code', label: '提取码' },
        { key: 'content', label: '卡密内容' },
        { key: 'status', label: '提货状态 (unused/used)' },
        { key: 'xianyu_order_no', label: '咸鱼单号' },
        { key: 'plati_order_no', label: 'plati单号' },
        { key: 'created_at', label: '导入时间' },
        { key: 'used_at', label: '提取时间' },
        { key: 'remarks', label: '备注' }
      ];

      exportToCSV(mappedData, headers, '咸鱼提货卡密明细表');
    } catch (err: unknown) {
      showAlert('导出失败: ' + getErrorMessage(err));
    }
  };

  return (
    <div style={{ width: '100%' }}>
      {/* 顶部管理员概览与登出 */}
      <div 
        style={{ 
          display: 'flex', 
          justifyContent: 'space-between', 
          alignItems: 'center', 
          marginBottom: '2rem',
          flexWrap: 'wrap',
          gap: '1rem'
        }}
      >
        <div>
          <h2 style={{ fontSize: '1.5rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Database size={24} className="logo-icon" /> 后台管理控制台
          </h2>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>
            管理发货商品，监控提货统计，批量导入卡密
          </p>
        </div>

        <div style={{ display: 'flex', gap: '0.75rem' }}>
          <button onClick={handleExport} className="btn-secondary" style={{ padding: '0.6rem 1.2rem', fontSize: '0.85rem' }}>
            <Download size={16} /> 导出全部卡密 (CSV)
          </button>
          <button onClick={onLogout} className="btn-danger" style={{ padding: '0.6rem 1.2rem', fontSize: '0.85rem' }}>
            <LogOut size={16} /> 退出后台
          </button>
        </div>
      </div>

      {/* 数据看板 4 个卡片 */}
      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-icon-box"><Layers size={22} /></div>
          <div>
            <div className="stat-value">{stats.total}</div>
            <div className="stat-label">总导入卡密数</div>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon-box" style={{ color: 'var(--accent-green)' }}><Sparkles size={22} /></div>
          <div>
            <div className="stat-value" style={{ color: '#34d399' }}>{stats.unused}</div>
            <div className="stat-label">未使用 (可提取)</div>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon-box" style={{ color: 'var(--accent-magenta)' }}><Check size={22} /></div>
          <div>
            <div className="stat-value" style={{ color: 'var(--accent-magenta)' }}>{stats.used}</div>
            <div className="stat-label">已提取数</div>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon-box" style={{ color: 'var(--accent-purple)' }}><RefreshCw size={22} /></div>
          <div>
            <div className="stat-value" style={{ color: '#a78bfa' }}>{stats.redeemRate}%</div>
            <div className="stat-label">发货提取转化率</div>
          </div>
        </div>
      </div>

      {/* 功能选项卡菜单 */}
      <div className="tabs-header">
        <button 
          onClick={() => { setActiveTab('list'); fetchCards(); }}
          className={`tab-btn ${activeTab === 'list' ? 'active' : ''}`}
        >
          卡密仓库管理
        </button>
        <button 
          onClick={() => setActiveTab('add')}
          className={`tab-btn ${activeTab === 'add' ? 'active' : ''}`}
        >
          卡密手动录入
        </button>
      </div>

      {/* 提示信息区域 */}
      {success && (
        <div className="alert alert-success" style={{ margin: '1rem 0' }}>
          <Check size={18} />
          <span>{success}</span>
        </div>
      )}

      {error && (
        <div className="alert alert-error" style={{ margin: '1rem 0' }}>
          <Trash2 size={18} style={{ flexShrink: 0 }} />
          <span>{error}</span>
        </div>
      )}

      {/* ======= 1. 卡密仓库管理列表页面 ======= */}
      {activeTab === 'list' && (
        <div className="glass-card" style={{ padding: '2rem' }}>
          
          {/* 高级过滤搜索条 */}
          <div className="search-filters">
            <div className="filter-input-group">
              <div className="input-wrapper">
                <Search size={16} className="input-icon" />
                <input
                  type="text"
                  className="form-input"
                  placeholder="搜索商品名、提取码、卡密或备注..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  style={{ padding: '0.75rem 1.25rem 0.75rem 2.8rem' }}
                />
              </div>
            </div>

            <div>
              <select 
                className="filter-select"
                value={statusFilter}
                onChange={(e) => { setStatusFilter(e.target.value); setCurrentPage(1); }}
              >
                <option value="all">所有提取状态</option>
                <option value="unused">未使用 (可提取)</option>
                <option value="used">已提取 (不可用)</option>
              </select>
            </div>

            <button 
              onClick={() => { fetchStats(); fetchCards(); }}
              className="btn-secondary"
              style={{ display: 'inline-flex', padding: '0.75rem' }}
              title="刷新数据"
            >
              <RefreshCw size={18} />
            </button>
          </div>

          {/* 表格容器 */}
          {loading ? (
            <div style={{ textAlign: 'center', padding: '3rem', color: 'var(--text-secondary)' }}>
              <span className="loading-spinner" style={{ marginBottom: '1rem' }} />
              <div>正在获取卡密仓库明细...</div>
            </div>
          ) : cards.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '4rem', color: 'var(--text-secondary)' }}>
              <FileText size={48} style={{ opacity: 0.2, marginBottom: '1rem' }} />
              <div>未找到匹配的卡密记录</div>
            </div>
          ) : (
            <>
              <div className="table-container">
                <table>
                  <thead>
                    <tr>
                      <th style={{ width: '15%' }}>商品名称</th>
                      <th style={{ width: '15%' }}>提取码</th>
                      <th style={{ width: '20%' }}>卡密与发货内容</th>
                      <th style={{ width: '18%' }}>关联单号</th>
                      <th style={{ width: '10%', textAlign: 'center' }}>提取状态</th>
                      <th style={{ width: '12%' }}>提取时间</th>
                      <th style={{ width: '10%', textAlign: 'center' }}>操作</th>
                    </tr>
                  </thead>
                  <tbody>
                    {cards.map((card) => (
                      <tr 
                        key={card.id}
                        onDoubleClick={() => setSelectedCard(card)}
                        style={{ cursor: 'pointer' }}
                        title="双击以查看单个卡密的详细信息"
                      >
                        <td style={{ fontWeight: 600 }}>{card.name}</td>
                        <td>
                          <code style={{ color: 'var(--accent-blue)', fontFamily: 'monospace', fontWeight: 600 }}>{card.code}</code>
                        </td>
                        <td style={{ maxWidth: '200px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          <span title={card.content}>{card.content}</span>
                        </td>
                        <td>
                          {card.xianyu_order_no && (
                            <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                              咸鱼: <code style={{ color: 'var(--accent-green)' }}>{card.xianyu_order_no}</code>
                            </div>
                          )}
                          {card.plati_order_no && (
                            <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: '0.15rem' }}>
                              Plati: <code style={{ color: 'var(--accent-purple)' }}>{card.plati_order_no}</code>
                            </div>
                          )}
                          {!card.xianyu_order_no && !card.plati_order_no && <span style={{ color: 'var(--text-muted)' }}>-</span>}
                        </td>
                        <td style={{ textAlign: 'center' }}>
                          <span className={`badge badge-${card.status}`}>
                            {card.status === 'unused' ? '未使用' : '已提取'}
                          </span>
                        </td>
                        <td style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                          {formatDateTime(card.used_at)}
                        </td>
                        <td style={{ textAlign: 'center' }}>
                          <div className="action-btns" style={{ justifyContent: 'center' }}>
                            {/* 复制直提链接 */}
                            <button 
                              onClick={() => copyDirectLink(card.code, card.id)}
                              className="table-btn"
                              title="复制自动发货直达提货链接"
                            >
                              {copiedId === card.id ? (
                                <Check size={15} style={{ color: 'var(--accent-green)' }} />
                              ) : (
                                <Copy size={15} />
                              )}
                            </button>

                            {/* 外部提货链接预览 */}
                            <button
                              type="button"
                              onClick={() => openEncryptedRedeemLink(card.code)}
                              className="table-btn"
                              title="预览用户提货页面"
                            >
                              <ExternalLink size={15} />
                            </button>

                            {/* 删除卡密 */}
                            <button 
                              onClick={() => handleDeleteCard(card.id, card.name)}
                              className="table-btn btn-delete-action"
                              title="彻底删除卡密记录"
                            >
                              <Trash2 size={15} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* 分页控制器 */}
              <div className="pagination">
                <span className="pagination-info">
                  显示第 {((currentPage - 1) * pageSize) + 1} 到 {Math.min(currentPage * pageSize, totalCount)} 条，共 {totalCount} 条数据
                </span>
                <div className="pagination-controls">
                  <button 
                    className="btn-secondary"
                    style={{ padding: '0.4rem 0.8rem', fontSize: '0.85rem' }}
                    onClick={() => setCurrentPage(p => Math.max(p - 1, 1))}
                    disabled={currentPage === 1}
                  >
                    上一页
                  </button>
                  <button 
                    className="btn-secondary"
                    style={{ padding: '0.4rem 0.8rem', fontSize: '0.85rem' }}
                    onClick={() => setCurrentPage(p => Math.min(p + 1, Math.ceil(totalCount / pageSize)))}
                    disabled={currentPage >= Math.ceil(totalCount / pageSize)}
                  >
                    下一页
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* ======= 2. 卡密单条/批量录入页面 ======= */}
      {activeTab === 'add' && (
        <div style={{ maxWidth: '600px', margin: '0 auto' }}>
          
          {/* 单条快速录入 */}
          <div className="glass-card">
            <h3 style={{ fontSize: '1.15rem', fontWeight: 700, marginBottom: '1.5rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <PlusCircle size={20} style={{ color: 'var(--accent-blue)' }} /> 单条商品卡密录入
            </h3>
            
            <form onSubmit={handleAddSingleCard}>
              <div className="form-group">
                <label className="form-label">商品名称 * (支持下拉选择或直接输入)</label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="可双击下拉选择历史商品或直接输入新商品名"
                  value={singleName}
                  onChange={(e) => setSingleName(e.target.value)}
                  required
                  style={{ paddingLeft: '1.25rem' }}
                  list="single-product-names"
                  autoComplete="off"
                />
                <datalist id="single-product-names">
                  {existingProducts.length > 0 ? (
                    existingProducts.map(name => (
                      <option key={name} value={name} />
                    ))
                  ) : (
                    <>
                      <option value="youtube 12个月" />
                      <option value="youtube 3个月" />
                    </>
                  )}
                </datalist>
              </div>

              <div className="form-group">
                <label className="form-label">自定义提货提取码 (选填)</label>
                <div className="input-wrapper">
                  <Sparkles size={16} className="input-icon" />
                  <input
                    type="text"
                    className="form-input"
                    placeholder="留空则自动生成高熵提货码"
                    value={singleCode}
                    onChange={(e) => setSingleCode(e.target.value.trim())}
                  />
                  <button
                    type="button"
                    onClick={handleGenerateSingleCode}
                    className="btn-secondary"
                    style={{
                      position: 'absolute',
                      right: '0.25rem',
                      padding: '0.4rem 0.75rem',
                      fontSize: '0.8rem',
                      borderRadius: '8px'
                    }}
                  >
                    生成
                  </button>
                </div>
              </div>

              <div className="form-group">
                <label className="form-label">发货卡密与详情内容 *</label>
                <textarea
                  className="form-input"
                  placeholder="支持换行。输入该提取码对应的实际卡密或下载链接、提货凭证"
                  value={singleContent}
                  onChange={(e) => setSingleContent(e.target.value)}
                  required
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                <div className="form-group">
                  <label className="form-label">咸鱼单号 (选填)</label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="如：234567890123"
                    value={singleXianyuOrderNo}
                    onChange={(e) => setSingleXianyuOrderNo(e.target.value.trim())}
                    style={{ paddingLeft: '1.25rem' }}
                  />
                </div>

                <div className="form-group">
                  <label className="form-label">plati单号 (选填)</label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="如：9876543210"
                    value={singlePlatiOrderNo}
                    onChange={(e) => setSinglePlatiOrderNo(e.target.value.trim())}
                    style={{ paddingLeft: '1.25rem' }}
                  />
                </div>
              </div>

              <div className="form-group">
                <label className="form-label">内部备注 (选填)</label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="如：咸鱼售出-张三"
                  value={singleRemarks}
                  onChange={(e) => setSingleRemarks(e.target.value)}
                  style={{ paddingLeft: '1.25rem' }}
                />
              </div>

              <button type="submit" className="btn-primary" style={{ width: '100%', marginTop: '0.5rem' }}>
                确认添加卡密
              </button>
            </form>
          </div>

        </div>
      )}

      {/* ======= 3. 卡密详情模态框 (双击查看) ======= */}
      {selectedCard && (
        <div className="modal-overlay" onClick={() => setSelectedCard(null)}>
          <div className="modal-container" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>
                <FileText size={18} /> 卡密详细信息
              </h3>
              <button className="modal-close-btn" onClick={() => setSelectedCard(null)} title="关闭">
                <X size={16} />
              </button>
            </div>
            <div className="modal-body">
              <div className="detail-row">
                <div className="detail-label">商品名称</div>
                <div className="detail-value" style={{ fontWeight: 600 }}>{selectedCard.name}</div>
              </div>
              <div className="detail-row">
                <div className="detail-label">提取码</div>
                <div className="detail-value">
                  <div className="detail-copy-wrapper">
                    <code style={{ color: 'var(--accent-blue)', fontFamily: 'monospace', fontWeight: 600, fontSize: '1.05rem' }}>{selectedCard.code}</code>
                    <button 
                      className="detail-btn-action"
                      onClick={async () => {
                        await navigator.clipboard.writeText(selectedCard.code);
                        setCopiedModalCode(true);
                        setTimeout(() => setCopiedModalCode(false), 2000);
                      }}
                      title="复制提取码"
                    >
                      {copiedModalCode ? (
                        <Check size={14} style={{ color: 'var(--accent-green)' }} />
                      ) : (
                        <Copy size={14} />
                      )}
                    </button>
                  </div>
                </div>
              </div>
              <div className="detail-row">
                <div className="detail-label">发货卡密内容</div>
                <div className="detail-value">
                  <div className="detail-value-box detail-value-box-with-action">
                    {renderLinkedContent(selectedCard.content)}
                    <button 
                      className="detail-btn-action"
                      style={{ position: 'absolute', right: '0.5rem', top: '0.5rem' }}
                      onClick={async () => {
                        await navigator.clipboard.writeText(selectedCard.content);
                        setCopiedModalContent(true);
                        setTimeout(() => setCopiedModalContent(false), 2000);
                      }}
                      title="复制卡密内容"
                    >
                      {copiedModalContent ? (
                        <Check size={14} style={{ color: 'var(--accent-green)' }} />
                      ) : (
                        <Copy size={14} />
                      )}
                    </button>
                  </div>
                </div>
              </div>
              <div className="detail-row">
                <div className="detail-label">提货状态</div>
                <div className="detail-value">
                  <span className={`badge badge-${selectedCard.status}`}>
                    {selectedCard.status === 'unused' ? '未使用 (可提取)' : '已提取'}
                  </span>
                </div>
              </div>
              <div className="detail-row">
                <div className="detail-label">导入时间</div>
                <div className="detail-value">{formatDateTime(selectedCard.created_at)}</div>
              </div>
              {selectedCard.used_at && (
                <div className="detail-row">
                  <div className="detail-label">提取时间</div>
                  <div className="detail-value">{formatDateTime(selectedCard.used_at)}</div>
                </div>
              )}
              {selectedCard.xianyu_order_no && (
                <div className="detail-row">
                  <div className="detail-label">咸鱼单号</div>
                  <div className="detail-value">
                    <code style={{ color: 'var(--accent-green)', fontFamily: 'monospace' }}>{selectedCard.xianyu_order_no}</code>
                  </div>
                </div>
              )}
              {selectedCard.plati_order_no && (
                <div className="detail-row">
                  <div className="detail-label">Plati单号</div>
                  <div className="detail-value">
                    <code style={{ color: 'var(--accent-purple)', fontFamily: 'monospace' }}>{selectedCard.plati_order_no}</code>
                  </div>
                </div>
              )}
              {selectedCard.remarks && (
                <div className="detail-row">
                  <div className="detail-label">内部备注</div>
                  <div className="detail-value">{selectedCard.remarks}</div>
                </div>
              )}
              {modalDirectUrl && (
                <div className="detail-row">
                  <div className="detail-label">直达提货链接</div>
                  <div className="detail-value">
                    <div className="detail-copy-wrapper" style={{ flexWrap: 'wrap' }}>
                      <span 
                        style={{ 
                          fontSize: '0.8rem', 
                          color: 'var(--text-secondary)', 
                          background: 'rgba(255,255,255,0.03)', 
                          padding: '0.25rem 0.5rem', 
                          borderRadius: '4px',
                          maxWidth: '220px',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                          display: 'inline-block'
                        }}
                        title={modalDirectUrl}
                      >
                        {modalDirectUrl}
                      </span>
                      <div style={{ display: 'flex', gap: '0.25rem' }}>
                        <button 
                          className="detail-btn-action"
                          onClick={async () => {
                            await navigator.clipboard.writeText(modalDirectUrl);
                            setCopiedModalLink(true);
                            setTimeout(() => setCopiedModalLink(false), 2000);
                          }}
                          title="复制加密直提链接"
                        >
                          {copiedModalLink ? (
                            <Check size={14} style={{ color: 'var(--accent-green)' }} />
                          ) : (
                            <Copy size={14} />
                          )}
                        </button>
                        <button 
                          className="detail-btn-action"
                          onClick={() => window.open(modalDirectUrl, '_blank', 'noreferrer')}
                          title="在新窗口打开提货页面"
                        >
                          <ExternalLink size={14} />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
