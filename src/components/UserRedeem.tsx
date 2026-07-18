import React, { useState, useEffect } from 'react';
import { Gift, Sparkles, Copy, Check, Clock, RotateCcw, AlertTriangle, HelpCircle } from 'lucide-react';
import { isSupabaseConfigured } from '../utils/supabase';
import { useModal } from './ModalContext';
import { formatDateTime } from '../utils/helpers';
import { getErrorMessage, readEncryptedRedeemCode, redeemCardSecure } from '../utils/secureApi';

interface HistoryItem {
  id: string;
  name: string;
  code: string;
  content: string;
  usedAt: string;
}

type GoogleServiceStatus = 'checking' | 'available' | 'unavailable';

const DEFAULT_GOOGLE_SERVICE_TEST_URLS = [
  'https://serviceactivation.google.com/subscription/entitle/AQCpiIHGWBUCzjWQ4w6uDaX-3kCaWKPuj4haDkxCg-NkVSNX1z4ytaeZomF4dJ4fMhxgUqC4LOX2OAlFoZwG-rkCKJK6KVsrO7tLZ44hI00tstrnucYyIyP1u8U=',
  'https://accounts.google.com/v3/signin/identifier?continue=https%3A%2F%2Fserviceactivation.google.com%2Fsubscription%2Fentitle%2FAQCpiIHXuhBrv47zYah5SYAIXBSV_ftKzsYmJ6SGb8_y8v5YchQ8oLdkIrKh8qvOVfz_L1Om2kzvvAxicsLioJPYFvo3GX1qP5jvqVCTr3Z3wxTZzzWEXwgey04%3D&dsh=S-1960910481%3A1781871873595892&followup=https%3A%2F%2Fserviceactivation.google.com%2Fsubscription%2Fentitle%2FAQCpiIHXuhBrv47zYah5SYAIXBSV_ftKzsYmJ6SGb8_y8v5YchQ8oLdkIrKh8qvOVfz_L1Om2kzvvAxicsLioJPYFvo3GX1qP5jvqVCTr3Z3wxTZzzWEXwgey04%3D&passive=1209600&flowName=GlifWebSignIn&flowEntry=ServiceLogin&ifkv=AcDsRvwo7JCDtMHfTsVqS3OixJu7Mynu4e7PPDvsnWgRYJnw2mTJR4ZGVD9D55g6kgDgon1P5jSm2g'
];
const configuredGoogleServiceTestUrls =
  import.meta.env.VITE_GOOGLE_SERVICE_TEST_URLS?.split(',')
    .map((url: string) => url.trim())
    .filter(Boolean) || [];
const GOOGLE_SERVICE_TEST_URLS =
  configuredGoogleServiceTestUrls.length > 0
    ? configuredGoogleServiceTestUrls
    : DEFAULT_GOOGLE_SERVICE_TEST_URLS;
const GOOGLE_SERVICE_TIMEOUT_MS = 5000;
const CONTENT_URL_PATTERN = /https?:\/\/[^\s<>"']+/g;

const readStoredHistory = (): HistoryItem[] => {
  const localHistory = localStorage.getItem('redeemHistory');

  if (!localHistory) {
    return [];
  }

  try {
    return JSON.parse(localHistory) as HistoryItem[];
  } catch (err) {
    console.error('Failed to parse local history', err);
    return [];
  }
};

const checkSingleGoogleServiceUrl = async (url: string): Promise<boolean> => {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => {
    controller.abort();
  }, GOOGLE_SERVICE_TIMEOUT_MS);

  try {
    const testUrl = new URL(url);
    testUrl.searchParams.set('_t', Date.now().toString());

    await fetch(testUrl.toString(), {
      cache: 'no-store',
      mode: 'no-cors',
      signal: controller.signal
    });
    return true;
  } catch (err) {
    console.info('Google service access check failed:', err);
    return false;
  } finally {
    window.clearTimeout(timeoutId);
  }
};

const checkGoogleServiceAccess = async (): Promise<boolean> => {
  const results = await Promise.allSettled(
    GOOGLE_SERVICE_TEST_URLS.map((url: string) => checkSingleGoogleServiceUrl(url))
  );

  return results.every((result) => result.status === 'fulfilled' && result.value);
};

const renderRedeemContent = (content: string): React.ReactNode => {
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

const GOOGLE_NETWORK_BLOCK_MESSAGE =
  '当前网络暂时无法访问 Google 激活链接，即使提取码正确也无法提货，请切换网络或代理后再试。';

export const UserRedeem: React.FC = () => {
  const { showConfirm } = useModal();
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [googleServiceStatus, setGoogleServiceStatus] =
    useState<GoogleServiceStatus>('checking');
  const [pendingAutoRedeemCode, setPendingAutoRedeemCode] = useState<string | null>(null);
  
  // 提货成功卡片数据
  const [result, setResult] = useState<{
    id: string;
    name: string;
    content: string;
    status: string;
    usedAt: string;
  } | null>(null);

  const [copied, setCopied] = useState(false);
  const [history, setHistory] = useState<HistoryItem[]>(readStoredHistory);

  const isConfigured = isSupabaseConfigured();
  const canRedeemWithNetwork = googleServiceStatus === 'available';

  // 检测当前网络是否可访问 Google 激活链接
  const verifyGoogleServiceAccess = async (options?: { silent?: boolean }): Promise<boolean> => {
    if (!options?.silent) {
      setGoogleServiceStatus('checking');
    }

    const canAccessGoogleService = await checkGoogleServiceAccess();
    setGoogleServiceStatus(canAccessGoogleService ? 'available' : 'unavailable');
    return canAccessGoogleService;
  };

  useEffect(() => {
    let isMounted = true;

    verifyGoogleServiceAccess({ silent: true }).then((canAccessGoogleService) => {
      if (!isMounted) {
        return;
      }

      if (!canAccessGoogleService) {
        setError(GOOGLE_NETWORK_BLOCK_MESSAGE);
      }
    });

    return () => {
      isMounted = false;
    };
  }, []);

  // 1. 初始化加载：提取 URL 参数及本地提货历史
  // 仅预填提取码；真正提货必须等 Google 网络检测通过后再执行
  useEffect(() => {
    const loadInitialCode = async () => {
      const params = new URLSearchParams(window.location.search);
      let codeParam = await readEncryptedRedeemCode(params);

      if (!codeParam) {
        codeParam = params.get('code');
      }

      if (codeParam) {
        const cleanCode = codeParam.trim();
        setCode(cleanCode);
        setPendingAutoRedeemCode(cleanCode);
      }
    };

    loadInitialCode().catch((err: unknown) => {
      setError('提货链接解密失败: ' + getErrorMessage(err));
    });
  }, []);

  // URL 自动提货：仅在网络可访问 Google 时才执行
  useEffect(() => {
    if (!pendingAutoRedeemCode || googleServiceStatus !== 'available') {
      return;
    }

    const autoCode = pendingAutoRedeemCode;
    setPendingAutoRedeemCode(null);
    void handleRedeem(autoCode, { skipNetworkRecheck: true });
  }, [pendingAutoRedeemCode, googleServiceStatus]);

  // 2. 提货核心处理函数
  // skipNetworkRecheck: 刚检测通过时跳过二次检测（如自动提货）
  async function handleRedeem(
    codeToSubmit: string,
    options?: { skipNetworkRecheck?: boolean }
  ) {
    const targetCode = codeToSubmit.trim();
    if (!targetCode) {
      setError('请输入提取码');
      return;
    }

    if (!isConfigured) {
      setError('系统数据库未对接，请联系商家配置！');
      return;
    }

    setLoading(true);
    setError('');
    setResult(null);

    try {
      // 硬门槛：网络无法访问 Google 激活链接时，一律禁止提货（无论提取码是否正确）
      if (!options?.skipNetworkRecheck) {
        const canAccessGoogleService = await verifyGoogleServiceAccess();
        if (!canAccessGoogleService) {
          setError(GOOGLE_NETWORK_BLOCK_MESSAGE);
          return;
        }
      } else if (googleServiceStatus !== 'available') {
        setError(GOOGLE_NETWORK_BLOCK_MESSAGE);
        return;
      }

      const item = await redeemCardSecure(targetCode);

      // 提货结果结构转换
      const redeemResult = {
        id: item.id,
        name: item.name,
        content: item.content,
        status: item.status,
        usedAt: item.used_at
      };

      setResult(redeemResult);

      // 存入本地历史记录 (只保存不重复的记录，且保留最新的)
      updateHistory({
        id: item.id,
        name: item.name,
        code: targetCode,
        content: item.content,
        usedAt: item.used_at || new Date().toISOString()
      });
    } catch (err: unknown) {
      console.error(err);
      const message = getErrorMessage(err);
      if (message.includes('invalid_code')) {
        setError('无效的提取码，请检查是否输入正确！');
      } else {
        setError(message || '提货请求异常，请检查网络连接');
      }
    } finally {
      setLoading(false);
    }
  }

  // 更新本地提货历史
  function updateHistory(newItem: HistoryItem) {
    setHistory((prev) => {
      const filtered = prev.filter((item) => item.code.toUpperCase() !== newItem.code.toUpperCase());
      const updated = [newItem, ...filtered].slice(0, 10); // 最多只存 10 条
      localStorage.setItem('redeemHistory', JSON.stringify(updated));
      return updated;
    });
  }

  // 一键复制内容
  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  // 从历史记录快速重新查看
  const loadFromHistory = (item: HistoryItem) => {
    setCode(item.code);
    setResult({
      id: item.id,
      name: item.name,
      content: item.content,
      status: 'used',
      usedAt: item.usedAt
    });
    setError('');
  };

  // 清空历史记录
  const clearHistory = () => {
    showConfirm('确定要清空您在当前浏览器中的提货历史记录吗？', () => {
      localStorage.removeItem('redeemHistory');
      setHistory([]);
    });
  };

  return (
    <div style={{ maxWidth: '600px', width: '100%', margin: '0 auto' }}>
      
      {/* 提货输入卡片 */}
      <div className="glass-card neon-glow" style={{ marginBottom: '2rem' }}>
        <div style={{ textAlign: 'center', marginBottom: '2rem' }}>
          <div 
            style={{ 
              width: '60px', 
              height: '60px', 
              borderRadius: '50%', 
              background: 'linear-gradient(135deg, rgba(0, 242, 254, 0.2) 0%, rgba(138, 43, 226, 0.2) 100%)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              margin: '0 auto 1rem auto',
              border: '1px solid rgba(0, 242, 254, 0.2)'
            }}
          >
            <Gift size={26} style={{ color: 'var(--accent-blue)', filter: 'drop-shadow(0 0 5px var(--accent-blue))' }} />
          </div>
          <h2 style={{ fontSize: '1.6rem', fontWeight: 700, letterSpacing: '1px' }}>咸鱼自助提货系统</h2>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem', marginTop: '0.35rem' }}>
            请输入您购买后获取的提取码，秒级自动发放卡密
          </p>
        </div>

        {/* 提示信息 */}
        {googleServiceStatus === 'checking' && (
          <div className="alert alert-info">
            <Clock size={18} style={{ flexShrink: 0 }} />
            <span>正在检测当前网络是否可以访问 Google 激活链接...</span>
          </div>
        )}

        {googleServiceStatus === 'available' && (
          <div className="alert alert-success">
            <Check size={18} style={{ flexShrink: 0 }} />
            <span>当前网络可以访问 Google 激活链接。</span>
          </div>
        )}

        {googleServiceStatus === 'unavailable' && (
          <div className="alert alert-error">
            <AlertTriangle size={18} style={{ flexShrink: 0 }} />
            <span>{GOOGLE_NETWORK_BLOCK_MESSAGE}</span>
          </div>
        )}

        {!isConfigured && (
          <div className="alert alert-error">
            <AlertTriangle size={18} style={{ flexShrink: 0 }} />
            <span>⚠️ 数据库未对接！管理员请先进入后台或配置 <code>.env</code> 文件</span>
          </div>
        )}

        {error && error !== GOOGLE_NETWORK_BLOCK_MESSAGE && (
          <div className="alert alert-error">
            <AlertTriangle size={18} style={{ flexShrink: 0 }} />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={(e) => { e.preventDefault(); void handleRedeem(code); }}>
          <div className="form-group" style={{ marginBottom: '1.5rem' }}>
            <label className="form-label">提取码 / 卡券码</label>
            <div className="input-wrapper">
              <Sparkles size={18} className="input-icon" />
              <input
                type="text"
                className="form-input"
                placeholder="形如 XY-XXXX-XXXX 的提取码"
                value={code}
                onChange={(e) => setCode(e.target.value.trim())}
                disabled={loading}
                style={{ fontSize: '1.05rem', letterSpacing: '0.5px' }}
              />
            </div>
          </div>

          <button
            type="submit"
            className="btn-primary"
            style={{ width: '100%', padding: '1.1rem' }}
            disabled={loading || !code || !canRedeemWithNetwork}
          >
            {loading ? (
              <>
                <span className="loading-spinner" /> 正在安全验证与发货中...
              </>
            ) : googleServiceStatus === 'checking' ? (
              <>正在检测网络，请稍候...</>
            ) : googleServiceStatus === 'unavailable' ? (
              <>网络不可用，无法提货</>
            ) : (
              <>立即提货</>
            )}
          </button>

          {googleServiceStatus === 'unavailable' && (
            <button
              type="button"
              className="btn-primary"
              style={{
                width: '100%',
                padding: '0.9rem',
                marginTop: '0.75rem',
                background: 'transparent',
                border: '1px solid rgba(0, 242, 254, 0.35)',
                color: 'var(--accent-blue)'
              }}
              disabled={loading}
              onClick={async () => {
                setError('');
                const canAccess = await verifyGoogleServiceAccess();
                if (!canAccess) {
                  setError(GOOGLE_NETWORK_BLOCK_MESSAGE);
                }
              }}
            >
              <RotateCcw size={16} /> 重新检测网络
            </button>
          )}
        </form>
      </div>

      {/* 提货结果卡片 */}
      {result && (
        <div className="glass-card result-card">
          <div className="result-header">
            <div className="result-title">
              <Sparkles size={20} className="logo-icon" />
              <span>提货成功！</span>
            </div>
            <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
              订单号：{result.id.slice(0, 8)}
            </div>
          </div>

          <div style={{ marginBottom: '1.25rem' }}>
            <span style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>商品名称：</span>
            <div style={{ fontSize: '1.2rem', fontWeight: 700, color: '#ffffff', marginTop: '0.25rem' }}>
              {result.name}
            </div>
          </div>

          {result.status === 'used' && (
            <div className="alert alert-info" style={{ padding: '0.75rem 1rem', fontSize: '0.85rem' }}>
              <Clock size={16} />
              <span>该提取码曾于 {formatDateTime(result.usedAt)} 被提取过。已为您重新展示：</span>
            </div>
          )}

          <div style={{ marginBottom: '0.5rem' }}>
            <span style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>卡密与提货内容：</span>
            <div style={{ fontSize: '0.85rem', color: 'var(--accent-blue)', marginTop: '0.35rem' }}>
              请点击下面链接跳转然后激活
            </div>
          </div>

          <div className="result-content-box">
            <div className="result-content-text">{renderRedeemContent(result.content)}</div>
            <button
              onClick={() => copyToClipboard(result.content)}
              className="copy-hint"
              style={{
                border: 'none',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '0.35rem',
                padding: '0.4rem 0.75rem',
                borderRadius: '8px',
                background: copied ? 'rgba(16, 185, 129, 0.15)' : 'rgba(255, 255, 255, 0.08)',
                color: copied ? 'var(--accent-green)' : '#ffffff',
                transition: 'all 0.2s'
              }}
            >
              {copied ? (
                <>
                  <Check size={14} /> <span>已复制</span>
                </>
              ) : (
                <>
                  <Copy size={14} /> <span>复制</span>
                </>
              )}
            </button>
          </div>

          <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', textAlign: 'center', margin: '0' }}>
            💡 温馨提示：虚拟物品请及时使用，妥善保管，谨防泄露。
          </p>
        </div>
      )}

      {/* 提货历史记录 */}
      {history.length > 0 && (
        <div className="history-section" style={{ margin: '3rem auto 0 auto' }}>
          <div className="history-title" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Clock size={18} style={{ color: 'var(--text-muted)' }} />
              <span>我的最近提货记录 ({history.length})</span>
            </div>
            <button 
              onClick={clearHistory}
              style={{ 
                background: 'transparent', 
                border: 'none', 
                color: 'var(--accent-magenta)', 
                fontSize: '0.8rem', 
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '0.25rem'
              }}
            >
              <RotateCcw size={12} /> 清除历史
            </button>
          </div>
          
          <div className="history-list">
            {history.map((item) => (
              <div 
                key={item.code} 
                className="history-item"
                onClick={() => loadFromHistory(item)}
                style={{
                  borderLeft: code.toUpperCase() === item.code.toUpperCase() ? '3px solid var(--accent-blue)' : '1px solid var(--glass-border)'
                }}
              >
                <div>
                  <div className="history-name">{item.name}</div>
                  <div className="history-code">提取码: {item.code}</div>
                </div>
                <div style={{ textAlign: 'right', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                  <div>点击查看</div>
                  <div style={{ fontSize: '0.7rem', marginTop: '0.15rem' }}>{formatDateTime(item.usedAt)}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 使用说明 FAQ */}
      <div className="glass-card" style={{ marginTop: '3rem', padding: '1.5rem' }}>
        <h3 style={{ fontSize: '1rem', fontWeight: 700, marginBottom: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <HelpCircle size={18} style={{ color: 'var(--accent-blue)' }} /> 常见提货问题
        </h3>
        <ul style={{ paddingLeft: '1.25rem', fontSize: '0.85rem', color: 'var(--text-secondary)', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
          <li>提货码在哪里？—— 购买后，可在咸鱼聊天对话框或者您的订单详情中复制发货卡券码。</li>
          <li>提示无效提取码怎么办？—— 请确保复制的提取码没有包含空格或多余符号，建议一键复制。</li>
          <li>提示无法访问 Google 激活链接？—— 提货前必须能访问 Google 激活页。请切换可访问的网络/代理后点击「重新检测网络」，通过后才可提货（提取码正确也不例外）。</li>
          <li>卡密无法使用？—— 提取到的卡密可直接点击“复制卡密”进行使用，如有问题请截屏并及时联系商家。</li>
        </ul>
      </div>

    </div>
  );
};
