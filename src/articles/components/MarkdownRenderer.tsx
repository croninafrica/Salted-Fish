import React, { useMemo } from 'react';
import { marked } from 'marked';
import DOMPurify from 'dompurify';

interface MarkdownRendererProps {
  content: string;
}

export const MarkdownRenderer: React.FC<MarkdownRendererProps> = ({ content }) => {
  // Configure marked options
  marked.setOptions({
    gfm: true,
    breaks: true,
  });

  // Add DOMPurify hook to automatically open all links in a new tab
  DOMPurify.addHook('afterSanitizeAttributes', (node) => {
    if (node.tagName === 'A') {
      node.setAttribute('target', '_blank');
      node.setAttribute('rel', 'noopener noreferrer');
    }
  });

  const sanitizedHtml = useMemo(() => {
    if (!content) return '';
    try {
      // Support highlight syntax ==text== by converting to <mark>text</mark>
      const processedContent = content.replace(/==([^=]+)==/g, '<mark>$1</mark>');
      const rawHtml = marked.parse(processedContent) as string;
      return DOMPurify.sanitize(rawHtml, { ADD_ATTR: ['target', 'rel'] });
    } catch (error) {
      console.error('Error rendering markdown:', error);
      return 'Error rendering content.';
    }
  }, [content]);

  return (
    <div 
      className="article-content"
      dangerouslySetInnerHTML={{ __html: sanitizedHtml }}
    />
  );
};
export default MarkdownRenderer;
