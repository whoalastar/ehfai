import { Bot } from "lucide-react";

export const TypingIndicator = () => {
  return (
    <div className="flex items-start gap-3 animate-fade-in">
      <div className="shrink-0 w-6 h-6 rounded-lg bg-foreground/5 flex items-center justify-center">
        <Bot className="h-3.5 w-3.5 text-foreground/60" />
      </div>
      <div className="flex items-center gap-1 py-3">
        <div className="w-1.5 h-1.5 rounded-full bg-foreground/30 animate-pulse-dot" style={{ animationDelay: '0ms' }} />
        <div className="w-1.5 h-1.5 rounded-full bg-foreground/30 animate-pulse-dot" style={{ animationDelay: '200ms' }} />
        <div className="w-1.5 h-1.5 rounded-full bg-foreground/30 animate-pulse-dot" style={{ animationDelay: '400ms' }} />
      </div>
    </div>
  );
};
