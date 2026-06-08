/**
 * Generates a deterministic 4-digit code based on the article slug and current date.
 * The code rotates automatically every calendar day.
 */
export const generateArticleCode = (slug: string): string => {
  // Get date in YYYY-MM-DD format based on local client time
  const dateStr = new Date().toLocaleDateString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).replace(/\//g, '-'); // e.g., "2026-06-08"

  const combined = `${slug}-${dateStr}`;
  
  // Simple polynomial rolling hash
  let hash = 0;
  for (let i = 0; i < combined.length; i++) {
    hash = (hash << 5) - hash + combined.charCodeAt(i);
    hash |= 0; // Convert to 32-bit integer
  }

  // Force code to be a positive 4-digit integer between 1000 and 9999
  const code = Math.abs(hash) % 9000 + 1000;
  return code.toString();
};

export default generateArticleCode;
