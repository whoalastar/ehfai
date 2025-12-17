import { Bot, User, Copy, Check, Terminal, Volume2, Download } from "lucide-react";
import { cn } from "@/lib/utils";
import { useState } from "react";
import ReactMarkdown from "react-markdown";
import { Prism as SyntaxHighlighter } from "react-syntax-highlighter";
import { oneDark } from "react-syntax-highlighter/dist/esm/styles/prism";
import { toast } from "sonner";

const CodeBlock = ({ language, value }: { language: string; value: string }) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(value);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="my-4 rounded-xl overflow-hidden border border-border/60 bg-[#1a1b26]">
      <div className="flex items-center justify-between px-4 py-2 border-b border-white/5">
        <div className="flex items-center gap-2">
          <div className="flex gap-1.5">
            <div className="w-2.5 h-2.5 rounded-full bg-white/10" />
            <div className="w-2.5 h-2.5 rounded-full bg-white/10" />
            <div className="w-2.5 h-2.5 rounded-full bg-white/10" />
          </div>
          <span className="text-[10px] text-white/40 uppercase tracking-wider ml-2">
            {language || "code"}
          </span>
        </div>
        <button
          onClick={handleCopy}
          className="text-white/40 hover:text-white/70 transition-colors text-xs flex items-center gap-1"
        >
          {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <SyntaxHighlighter
        style={oneDark}
        language={language || "text"}
        PreTag="div"
        customStyle={{
          margin: 0,
          padding: "1rem",
          background: "transparent",
          fontSize: "0.8125rem",
          lineHeight: 1.7,
        }}
      >
        {value}
      </SyntaxHighlighter>
    </div>
  );
};

interface ChatMessageProps {
  role: "user" | "assistant";
  content: string;
  images?: string[];
}

export const ChatMessage = ({ role, content, images }: ChatMessageProps) => {
  const isUser = role === "user";
  const [copied, setCopied] = useState(false);
  const [speaking, setSpeaking] = useState(false);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(content);
    setCopied(true);
    toast.success("Copied");
    setTimeout(() => setCopied(false), 2000);
  };

  const handleSpeak = () => {
    if (!('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    if (speaking) { setSpeaking(false); return; }
    const utterance = new SpeechSynthesisUtterance(content);
    utterance.lang = 'id-ID';
    utterance.onstart = () => setSpeaking(true);
    utterance.onend = () => setSpeaking(false);
    window.speechSynthesis.speak(utterance);
  };

  return (
    <div className={cn("animate-fade-in", isUser ? "flex justify-end" : "")}>
      {isUser ? (
        /* User Message - Right aligned, minimal */
        <div className="max-w-[80%] sm:max-w-[70%]">
          <div className="bg-foreground text-background rounded-2xl rounded-br-md px-4 py-2.5">
            <p className="text-sm leading-relaxed whitespace-pre-wrap">{content}</p>
          </div>
          {images && images.length > 0 && (
            <div className="mt-2 flex justify-end">
              {images.map((url, i) => (
                <img key={i} src={url} alt="" className="max-w-[200px] rounded-xl border border-border" />
              ))}
            </div>
          )}
        </div>
      ) : (
        /* Assistant Message - Left aligned, full width content */
        <div className="w-full">
          <div className="flex items-start gap-3">
            <div className="shrink-0 w-6 h-6 rounded-lg bg-foreground/5 flex items-center justify-center mt-0.5">
              <Bot className="h-3.5 w-3.5 text-foreground/60" />
            </div>
            <div className="flex-1 min-w-0">
              {/* Images */}
              {images && images.length > 0 && (
                <div className="mb-3 space-y-2">
                  {images.map((url, i) => (
                    <div key={i} className="relative group inline-block">
                      <img src={url} alt="" className="max-w-full sm:max-w-md rounded-xl border border-border" />
                      <button
                        onClick={async () => {
                          try {
                            const res = await fetch(url);
                            const blob = await res.blob();
                            const a = document.createElement('a');
                            a.href = URL.createObjectURL(blob);
                            a.download = `ehf-ai-${Date.now()}.png`;
                            a.click();
                            toast.success("Downloaded");
                          } catch { toast.error("Failed"); }
                        }}
                        className="absolute bottom-2 right-2 h-7 px-2.5 rounded-lg bg-foreground/80 text-background text-xs flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity"
                      >
                        <Download className="h-3 w-3" />
                        Save
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {/* Text Content */}
              <div className="text-sm leading-relaxed text-foreground/90 text-justify">
                <ReactMarkdown
                  components={{
                    // eslint-disable-next-line @typescript-eslint/no-explicit-any
                    code({ node, inline, className, children, ...props }: any) {
                      const match = /language-(\w+)/.exec(className || "");
                      const value = String(children).replace(/\n$/, "");
                      return !inline && match ? (
                        <CodeBlock language={match[1]} value={value} />
                      ) : (
                        <code className="bg-foreground/5 px-1.5 py-0.5 rounded text-xs" {...props}>{children}</code>
                      );
                    },
                    p: ({ children }) => <p className="mb-3 last:mb-0 text-justify">{children}</p>,
                    ul: ({ children }) => <ul className="mb-3 ml-4 space-y-1 list-disc list-outside text-left">{children}</ul>,
                    ol: ({ children }) => <ol className="mb-3 ml-4 space-y-1 list-decimal list-outside text-left">{children}</ol>,
                    li: ({ children }) => <li className="leading-relaxed text-left">{children}</li>,
                    h1: ({ children }) => <h1 className="text-lg font-semibold mt-4 mb-2 first:mt-0">{children}</h1>,
                    h2: ({ children }) => <h2 className="text-base font-semibold mt-4 mb-2 first:mt-0">{children}</h2>,
                    h3: ({ children }) => <h3 className="text-sm font-semibold mt-3 mb-1.5 first:mt-0">{children}</h3>,
                    a: ({ href, children }) => <a href={href} className="text-accent hover:underline" target="_blank" rel="noreferrer">{children}</a>,
                    blockquote: ({ children }) => <blockquote className="border-l-2 border-border pl-3 my-3 text-muted-foreground italic">{children}</blockquote>,
                    strong: ({ children }) => <strong className="font-semibold text-foreground">{children}</strong>,
                  }}
                >
                  {content}
                </ReactMarkdown>
              </div>

              {/* Actions */}
              <div className="flex items-center gap-1 mt-2">
                <button
                  onClick={handleCopy}
                  className="p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-foreground/5 transition-colors"
                >
                  {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                </button>
                <button
                  onClick={handleSpeak}
                  className={cn(
                    "p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-foreground/5 transition-colors hidden sm:block",
                    speaking && "text-accent"
                  )}
                >
                  <Volume2 className={cn("h-3.5 w-3.5", speaking && "animate-pulse")} />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
