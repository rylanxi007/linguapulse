import React from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

interface MarkdownMessageProps {
  content: string;
  isStreaming?: boolean;
}

export const MarkdownMessage: React.FC<MarkdownMessageProps> = ({
  content,
  isStreaming = false,
}) => {
  if (!content && isStreaming) {
    return (
      <div className="flex items-center gap-1.5 py-1 text-xs text-[#7F8C99]">
        <span className="thinking-dot h-1.5 w-1.5 rounded-full bg-[#FF8A2B]" />
        <span
          className="thinking-dot h-1.5 w-1.5 rounded-full bg-[#F2B950]"
          style={{ animationDelay: '0.18s' }}
        />
        <span
          className="thinking-dot h-1.5 w-1.5 rounded-full bg-[#132E35]"
          style={{ animationDelay: '0.36s' }}
        />
        <span className="ml-1 text-[11.5px] text-[#7F8C99]">语脉正在组织专属回复...</span>
      </div>
    );
  }

  return (
    <div className="markdown-body text-[13.5px] leading-[1.72] text-[#1D2A3C] break-words">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          h1: ({ children }) => (
            <h1 className="font-editorial mb-2.5 mt-1 border-b border-[#132E35]/[0.07] pb-1.5 text-[16px] font-semibold tracking-tight text-[#132E35]">
              {children}
            </h1>
          ),
          h2: ({ children }) => (
            <h2 className="mb-1.5 mt-3.5 text-[14px] font-bold tracking-tight text-[#132E35] first:mt-0">
              {children}
            </h2>
          ),
          h3: ({ children }) => (
            <h3 className="mb-1 mt-3 text-[13.5px] font-bold text-[#D66A12] first:mt-0">
              {children}
            </h3>
          ),
          p: ({ children }) => (
            <p className="my-2 text-[13.5px] leading-[1.74] text-[#223940] first:mt-0 last:mb-0">
              {children}
            </p>
          ),
          strong: ({ children }) => (
            <strong className="font-semibold text-[#132E35]">{children}</strong>
          ),
          em: ({ children }) => (
            <em className="not-italic rounded bg-[#FFF3E8] px-1.5 py-0.5 font-medium text-[#C85F0E]">
              {children}
            </em>
          ),
          ul: ({ children }) => (
            <ul className="my-2 space-y-1.5 pl-4 list-disc marker:text-[#FF8A2B]">{children}</ul>
          ),
          ol: ({ children }) => (
            <ol className="my-2 space-y-1.5 pl-4 list-decimal marker:font-semibold marker:text-[#132E35]">
              {children}
            </ol>
          ),
          li: ({ children }) => (
            <li className="text-[13.5px] leading-[1.68] text-[#223940] pl-0.5">{children}</li>
          ),
          hr: () => (
            <hr className="my-3.5 h-px border-0 bg-[#132E35]/[0.08]" />
          ),
          blockquote: ({ children }) => (
            <blockquote className="my-2.5 rounded-r-xl border-l-[3px] border-[#F2B950] bg-[#FFF9ED] px-3 py-2 text-[12.5px] leading-relaxed text-[#6E531A]">
              {children}
            </blockquote>
          ),
          code: ({ className, children, ...props }) => {
            const isBlock = Boolean(className && className.includes('language-'));
            if (isBlock) {
              return (
                <code
                  className="font-code block overflow-x-auto rounded-xl bg-[#131D2E] p-3 text-[12px] leading-relaxed text-[#E9EEF5]"
                  {...props}
                >
                  {children}
                </code>
              );
            }
            return (
              <code
                className="font-code rounded-md bg-[#294678]/[0.08] px-1.5 py-0.5 text-[12px] font-medium text-[#244170]"
                {...props}
              >
                {children}
              </code>
            );
          },
          pre: ({ children }) => <pre className="my-2.5 overflow-x-auto">{children}</pre>,
          table: ({ children }) => (
            <div className="my-2.5 overflow-x-auto rounded-xl ring-1 ring-[#16202E]/[0.08]">
              <table className="w-full border-collapse text-left text-xs">{children}</table>
            </div>
          ),
          thead: ({ children }) => (
            <thead className="bg-[#F6F4EF] text-[11px] font-semibold text-[#131D2E]">
              {children}
            </thead>
          ),
          th: ({ children }) => (
            <th className="border-b border-[#16202E]/[0.08] px-2.5 py-1.5">{children}</th>
          ),
          td: ({ children }) => (
            <td className="border-b border-[#16202E]/[0.05] px-2.5 py-1.5 text-[#1E2B3D]">
              {children}
            </td>
          ),
          a: ({ href, children }) => (
            <a
              href={href}
              target="_blank"
              rel="noreferrer"
              className="font-medium text-[#294678] underline decoration-[#294678]/35 underline-offset-2"
            >
              {children}
            </a>
          ),
        }}
      >
        {content}
      </ReactMarkdown>
      {isStreaming && <span className="streaming-caret" aria-hidden="true" />}
    </div>
  );
};
