import React, { useState, useEffect } from 'react';
import { 
  Database, PlusCircle, Layers, Search, Trash2, Copy, Check, ExternalLink, 
  LogOut, RefreshCw, FileText, Sparkles, Download, ArrowRight 
} from 'lucide-react';
import { supabase, isSupabaseConfigured } from '../utils/supabase';
import { generateExtractionCode, parseBatchInput, formatDateTime, exportToCSV } from '../utils/helpers';

interface CardItem {
  id: string;
  name: string;
  code: string;
  content: string;
  status: 'unused' | 'used';
  created_at: string;
  used_at: string | null;
  remarks: string | null;
}

interface AdminDashboardProps {
  onLogout: () => void;
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({ onLogout }) => {
  // 选项卡：'list' | 'add'
  const [activeTab, setActiveTab] = useState<'list' | 'add'>('list');
  const [cards, setCards] = useState<CardItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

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

  // 5. 批量添加表单状态
  const [batchName, setBatchName] = useState('批量商品');
  const [batchText, setBatchText] = useState('');
  const [batchDelimiter, setBatchDelimiter] = useState('----');
  const [previewItems, setPreviewItems] = useState<any[]>([]);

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

  // 获取统计数据
  const fetchStats = async () => {
    try {
      // 一次性获取所有卡密的 status 和 name，合并为单个 GET 请求
      // 1. 彻底解决 3 个 HEAD 请求（head: true）被浏览器网络层缓存导致的统计数字滞后、与下方列表数据不同步的问题
      // 2. 将 3 次数据库查询优化为 1 次，减少 API 消耗并保证数据强一致性
      // 3. 同时查询 name 可以收集所有历史商品名称，用于下拉框自动完成，极大提高商家录入效率
      const { data, error } = await supabase!
        .from('delivery_cards')
        .select('status, name');

      if (error) throw error;

      const totalNum = data?.length || 0;
      const unusedNum = data?.filter(item => item.status === 'unused').length || 0;
      const usedNum = data?.filter(item => item.status === 'used').length || 0;
      const rate = totalNum > 0 ? Math.round((usedNum / totalNum) * 100) : 0;

      setStats({
        total: totalNum,
        unused: unusedNum,
        used: usedNum,
        redeemRate: rate
      });

      // 提取所有不重复的商品名称并去重排序，作为下拉菜单选项
      if (data) {
        const uniqueNames = Array.from(new Set(data.map(item => item.name).filter(Boolean))) as string[];
        setExistingProducts(uniqueNames.sort());
      }
    } catch (err: any) {
      console.error('Error fetching stats:', err);
    }
  };

  // 获取卡密列表数据
  const fetchCards = async () => {
    setLoading(true);
    setError('');
    try {
      let query = supabase!
        .from('delivery_cards')
        .select('*', { count: 'exact' });

      // 状态筛选
      if (statusFilter !== 'all') {
        query = query.eq('status', statusFilter);
      }

      // 模糊搜索：支持商品名、提取码、卡密内容、备注
      if (searchQuery.trim()) {
        const queryStr = searchQuery.trim();
        query = query.or(`name.ilike.%${queryStr}%,code.ilike.%${queryStr}%,content.ilike.%${queryStr}%,remarks.ilike.%${queryStr}%`);
      }

      // 排序与分页
      const from = (currentPage - 1) * pageSize;
      const to = from + pageSize - 1;

      const { data, count, error: fetchErr } = await query
        .order('created_at', { ascending: false })
        .range(from, to);

      if (fetchErr) throw fetchErr;

      setCards(data as CardItem[] || []);
      setTotalCount(count || 0);
    } catch (err: any) {
      console.error(err);
      setError('获取数据失败: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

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
      const { error: insertErr } = await supabase!
        .from('delivery_cards')
        .insert([
          {
            name: singleName.trim(),
            code: codeToUse,
            content: singleContent.trim(),
            status: 'unused',
            remarks: singleRemarks.trim() || '手动录入'
          }
        ]);

      if (insertErr) {
        if (insertErr.message.includes('unique_violation') || insertErr.code === '23505') {
          throw new Error('提取码重复，请重新生成提取码');
        }
        throw insertErr;
      }

      setSuccess(`成功添加商品「${singleName}」！提取码为：${codeToUse}`);
      
      // 清空表单
      setSingleName('');
      setSingleCode('');
      setSingleContent('');
      setSingleRemarks('');
      
      // 刷新数据
      fetchStats();
      fetchCards();
    } catch (err: any) {
      setError(err.message || '添加失败');
    }
  };

  // 批量文本输入改变时自动生成预览
  useEffect(() => {
    if (batchText.trim()) {
      const items = parseBatchInput(batchText, batchDelimiter, batchName, true);
      setPreviewItems(items.slice(0, 5)); // 仅预览前 5 条
    } else {
      setPreviewItems([]);
    }
  }, [batchText, batchDelimiter, batchName]);

  // 批量添加卡密
  const handleAddBatchCards = async () => {
    setError('');
    setSuccess('');

    if (!batchText.trim()) {
      setError('请先在文本框中粘贴批量数据');
      return;
    }

    const items = parseBatchInput(batchText, batchDelimiter, batchName, true);
    
    if (items.length === 0) {
      setError('未解析到任何有效的卡密数据');
      return;
    }

    setLoading(true);
    try {
      // 批量插入 Supabase
      const { error: batchErr } = await supabase!
        .from('delivery_cards')
        .insert(
          items.map(item => ({
            name: item.name,
            code: item.code,
            content: item.content,
            status: 'unused',
            remarks: item.remarks
          }))
        );

      if (batchErr) throw batchErr;

      setSuccess(`成功批量导入 ${items.length} 个卡密！`);
      setBatchText('');
      setPreviewItems([]);
      
      // 刷新并跳到列表页
      fetchStats();
      fetchCards();
      setTimeout(() => {
        setActiveTab('list');
      }, 1500);

    } catch (err: any) {
      setError('批量导入失败: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  // 删除卡密
  const handleDeleteCard = async (id: string, name: string) => {
    if (!window.confirm(`确定要彻底删除商品「${name}」对应的卡密及记录吗？`)) {
      return;
    }

    try {
      const { error: delErr } = await supabase!
        .from('delivery_cards')
        .delete()
        .eq('id', id);

      if (delErr) throw delErr;

      setSuccess('删除成功');
      // 如果当前页只有一条数据且不是第一页，则退回上一页
      if (cards.length === 1 && currentPage > 1) {
        setCurrentPage(currentPage - 1);
      } else {
        fetchCards();
      }
      fetchStats();
    } catch (err: any) {
      setError('删除失败: ' + err.message);
    }
  };

  // 复制提货链接到剪贴板
  const copyDirectLink = (code: string, id: string) => {
    // 动态获取当前域名与协议，拼接完整的提货链接
    const baseUrl = window.location.origin + window.location.pathname;
    const directUrl = `${baseUrl}?code=${code}`;

    navigator.clipboard.writeText(directUrl).then(() => {
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2000);
    });
  };

  // 导出卡密到 CSV 文件
  const handleExport = async () => {
    try {
      // 获取全部数据
      const { data, error: expErr } = await supabase!
        .from('delivery_cards')
        .select('*')
        .order('created_at', { ascending: false });

      if (expErr) throw expErr;

      if (!data || data.length === 0) {
        alert('没有卡密数据可供导出！');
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
        { key: 'created_at', label: '导入时间' },
        { key: 'used_at', label: '提取时间' },
        { key: 'remarks', label: '备注' }
      ];

      exportToCSV(mappedData, headers, '咸鱼提货卡密明细表');
    } catch (err: any) {
      alert('导出失败: ' + err.message);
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
          卡密手动/批量录入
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
                      <th style={{ width: '18%' }}>商品名称</th>
                      <th style={{ width: '18%' }}>提取码</th>
                      <th style={{ width: '22%' }}>卡密与发货内容</th>
                      <th style={{ width: '12%', textAlign: 'center' }}>提取状态</th>
                      <th style={{ width: '15%' }}>提取时间</th>
                      <th style={{ width: '15%', textAlign: 'center' }}>操作</th>
                    </tr>
                  </thead>
                  <tbody>
                    {cards.map((card) => (
                      <tr key={card.id}>
                        <td style={{ fontWeight: 600 }}>{card.name}</td>
                        <td>
                          <code style={{ color: 'var(--accent-blue)', fontFamily: 'monospace', fontWeight: 600 }}>{card.code}</code>
                        </td>
                        <td style={{ maxWidth: '200px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          <span title={card.content}>{card.content}</span>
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
                            <a 
                              href={`?code=${card.code}`} 
                              target="_blank" 
                              rel="noreferrer"
                              className="table-btn"
                              title="预览用户提货页面"
                            >
                              <ExternalLink size={15} />
                            </a>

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
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '2rem', alignItems: 'start' }}>
          
          {/* 左侧：单条快速录入 */}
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

          {/* 右侧：批量秒级秒导入 */}
          <div className="glass-card">
            <h3 style={{ fontSize: '1.15rem', fontWeight: 700, marginBottom: '1.5rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Layers size={20} style={{ color: 'var(--accent-purple)' }} /> 批量文本卡密导入
            </h3>

            <div className="form-group">
              <label className="form-label">基础商品名称 (支持下拉选择或直接输入)</label>
              <input
                type="text"
                className="form-input"
                placeholder="默认批量导入名称，可双击下拉选择或直接输入"
                value={batchName}
                onChange={(e) => setBatchName(e.target.value)}
                style={{ paddingLeft: '1.25rem' }}
                list="batch-product-names"
                autoComplete="off"
              />
              <datalist id="batch-product-names">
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
              <label className="form-label">自定义数据分隔符</label>
              <input
                type="text"
                className="form-input"
                placeholder="如 ----"
                value={batchDelimiter}
                onChange={(e) => setBatchDelimiter(e.target.value)}
                style={{ paddingLeft: '1.25rem' }}
              />
            </div>

            <div className="form-group">
              <label className="form-label">粘贴卡密文本数据 *</label>
              <textarea
                className="form-input"
                placeholder={`支持粘贴以下两种格式（每一行作为一个独立卡密商品导入）：
格式 1 (带自定义分隔符)：
商品名称1----卡密内容123456
商品名称2----卡密内容789012

格式 2 (仅粘贴卡密，使用上述基础商品名称)：
卡密内容AAAAAA
卡密内容BBBBBB`}
                value={batchText}
                onChange={(e) => setBatchText(e.target.value)}
                style={{ minHeight: '160px' }}
              />
            </div>

            {/* 批量预览辅助区域 */}
            {previewItems.length > 0 && (
              <div 
                style={{ 
                  background: 'rgba(255,255,255,0.02)', 
                  border: '1px solid var(--glass-border)', 
                  borderRadius: '12px', 
                  padding: '1rem', 
                  marginBottom: '1.5rem' 
                }}
              >
                <div style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.5rem', display: 'flex', justifyContent: 'space-between' }}>
                  <span>📋 导入解析预览（前 {previewItems.length} 条）</span>
                  <span style={{ color: 'var(--accent-blue)' }}>共解析 {batchText.split('\n').filter(l => l.trim()).length} 项</span>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', maxHeight: '150px', overflowY: 'auto' }}>
                  {previewItems.map((item, index) => (
                    <div key={index} style={{ fontSize: '0.8rem', display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid rgba(255,255,255,0.03)', paddingBottom: '0.25rem' }}>
                      <span style={{ color: '#fff', maxWidth: '40%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.name}</span>
                      <span style={{ color: 'var(--text-muted)' }}><ArrowRight size={12} style={{ display: 'inline', margin: '0 2px' }} /></span>
                      <span style={{ color: 'var(--accent-blue)', fontFamily: 'monospace' }}>{item.code}</span>
                      <span style={{ color: 'var(--text-secondary)', maxWidth: '45%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.content}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <button 
              onClick={handleAddBatchCards}
              className="btn-primary" 
              style={{ width: '100%', background: 'linear-gradient(135deg, var(--accent-purple) 0%, var(--accent-magenta) 100%)', boxShadow: '0 10px 20px -10px rgba(138, 43, 226, 0.5)' }}
              disabled={loading || !batchText.trim()}
            >
              {loading ? '批量安全写入中...' : `一键解析并批量生成 ${batchText.split('\n').filter(l => l.trim()).length || 0} 个提货码`}
            </button>
          </div>

        </div>
      )}
    </div>
  );
};
