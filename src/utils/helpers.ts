/**
 * 生成高强度的提货码 (格式: XY-XXXX-XXXX, 例如: XY-8D9F-K2P4)
 * 字符库排除容易混淆的字符: I, O, L, 0, 1
 */
export const generateExtractionCode = (): string => {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const segmentLength = 4;
  
  const generateSegment = () => {
    let segment = '';
    for (let i = 0; i < segmentLength; i++) {
      const randomIndex = Math.floor(Math.random() * chars.length);
      segment += chars[randomIndex];
    }
    return segment;
  };
  
  return `XY-${generateSegment()}-${generateSegment()}`;
};

/**
 * 批量卡密解析项接口
 */
export interface ParsedCardItem {
  name: string;
  code: string;
  content: string;
  remarks: string;
}

/**
 * 解析批量输入的卡密文本
 * 支持格式: 
 * 1. 商品名称----卡密内容 (带自定义分隔符)
 * 2. 仅卡密内容 (每行一个，自动生成提取码)
 */
export const parseBatchInput = (
  rawText: string,
  delimiter: string = '----',
  defaultName: string = '批量导入商品',
  autoGenerateCode: boolean = true
): ParsedCardItem[] => {
  if (!rawText.trim()) return [];
  
  const lines = rawText.split('\n');
  const results: ParsedCardItem[] = [];
  
  for (const line of lines) {
    const trimmedLine = line.trim();
    if (!trimmedLine) continue;
    
    let name = defaultName;
    let content = trimmedLine;
    let code = autoGenerateCode ? generateExtractionCode() : '';
    const remarks = '批量导入';
    
    // 如果包含分隔符，拆分名称与卡密内容
    if (delimiter && trimmedLine.includes(delimiter)) {
      const parts = trimmedLine.split(delimiter);
      if (parts.length >= 2) {
        name = parts[0].trim() || defaultName;
        // 如果后面还有多余的分隔符，则合并为卡密内容
        content = parts.slice(1).join(delimiter).trim();
      }
    }
    
    // 如果不需要自动生成，或者在分隔符解析中可能有其他字段逻辑（目前默认为自动生成）
    if (!code) {
      code = generateExtractionCode();
    }
    
    results.push({
      name,
      code,
      content,
      remarks
    });
  }
  
  return results;
};

/**
 * 格式化 ISO 日期时间字符串为友好的本地格式 (YYYY-MM-DD HH:mm:ss)
 */
export const formatDateTime = (isoString?: string | null): string => {
  if (!isoString) return '-';
  try {
    const date = new Date(isoString);
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    const hh = String(date.getHours()).padStart(2, '0');
    const mm = String(date.getMinutes()).padStart(2, '0');
    const ss = String(date.getSeconds()).padStart(2, '0');
    return `${y}-${m}-${d} ${hh}:${mm}:${ss}`;
  } catch {
    return isoString;
  }
};

/**
 * 导出数据到 CSV 文件
 */
export const exportToCSV = (data: Record<string, unknown>[], headers: { key: string; label: string }[], filename: string) => {
  // 构建 BOM 以防 Excel 打开中文乱码
  let csvContent = '\uFEFF';
  
  // 写入表头
  csvContent += headers.map(h => `"${h.label.replace(/"/g, '""')}"`).join(',') + '\n';
  
  // 写入内容
  for (const item of data) {
    const row = headers.map(h => {
      const val = item[h.key] !== undefined && item[h.key] !== null ? String(item[h.key]) : '';
      return `"${val.replace(/"/g, '""')}"`;
    });
    csvContent += row.join(',') + '\n';
  }
  
  // 创建 Blob 并下载
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', `${filename}_${new Date().toISOString().slice(0,10)}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
};
