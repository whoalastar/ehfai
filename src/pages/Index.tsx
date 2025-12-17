import { useState, useRef, useEffect } from "react";
import { Send, Trash2, Image as ImageIcon, Mic, FileText, X, Plus, ArrowUp, Menu, MessageSquare, MoreHorizontal, PanelLeftClose, PanelLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ChatMessage } from "@/components/ChatMessage";
import { TypingIndicator } from "@/components/TypingIndicator";
import { ThemeToggle } from "@/components/ThemeToggle";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import ehfLogo from "@/assets/ehf-logo.png";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

type Message = {
  role: "user" | "assistant";
  content: string;
  images?: string[];
};

type Conversation = {
  id: string;
  title: string;
  messages: Message[];
  createdAt: number;
  updatedAt: number;
};

const STORAGE_KEY = "ehf-ai-conversations";

const generateId = () => Math.random().toString(36).substring(2, 15);

const getConversations = (): Conversation[] => {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved ? JSON.parse(saved) : [];
  } catch {
    return [];
  }
};

const saveConversations = (conversations: Conversation[]) => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(conversations));
  } catch (e) {
    console.error("Failed to save:", e);
  }
};

const Index = () => {
  const [conversations, setConversations] = useState<Conversation[]>(getConversations);
  const [activeId, setActiveId] = useState<string | null>(() => {
    const convs = getConversations();
    return convs.length > 0 ? convs[0].id : null;
  });
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [uploadedImage, setUploadedImage] = useState<string | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const documentInputRef = useRef<HTMLInputElement>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const recognitionRef = useRef<any>(null);

  const CHAT_URL = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/chat`;
  const IMAGE_AI_URL = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/image-ai`;

  const activeConversation = conversations.find(c => c.id === activeId);
  const messages = activeConversation?.messages || [];

  // Save to localStorage when conversations change
  useEffect(() => {
    saveConversations(conversations);
  }, [conversations]);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, isLoading]);

  const updateMessages = (newMessages: Message[]) => {
    if (!activeId) return;

    const title = newMessages[0]?.content.slice(0, 40) || "New Chat";

    setConversations(prev => prev.map(c =>
      c.id === activeId
        ? { ...c, messages: newMessages, title, updatedAt: Date.now() }
        : c
    ));
  };

  const createNewChat = () => {
    const newConv: Conversation = {
      id: generateId(),
      title: "New Chat",
      messages: [],
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    setConversations(prev => [newConv, ...prev]);
    setActiveId(newConv.id);
    setSidebarOpen(false);
  };

  const deleteConversation = (id: string) => {
    setConversations(prev => prev.filter(c => c.id !== id));
    if (activeId === id) {
      const remaining = conversations.filter(c => c.id !== id);
      setActiveId(remaining.length > 0 ? remaining[0].id : null);
    }
    toast.success("Chat deleted");
  };

  const selectConversation = (id: string) => {
    setActiveId(id);
    setSidebarOpen(false);
  };

  const streamChat = async (userMessage: string) => {
    if (!activeId) {
      createNewChat();
      return;
    }

    setIsLoading(true);
    const newMessages = [...messages, { role: "user" as const, content: userMessage }];
    updateMessages(newMessages);

    try {
      const response = await fetch(CHAT_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY}`,
        },
        body: JSON.stringify({
          messages: newMessages.map(msg => ({ role: msg.role, content: msg.content }))
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || "Failed to get response");
      }

      if (!response.body) throw new Error("No response body");

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let textBuffer = "";
      let assistantMessage = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        textBuffer += decoder.decode(value, { stream: true });

        let newlineIndex: number;
        while ((newlineIndex = textBuffer.indexOf("\n")) !== -1) {
          let line = textBuffer.slice(0, newlineIndex);
          textBuffer = textBuffer.slice(newlineIndex + 1);

          if (line.endsWith("\r")) line = line.slice(0, -1);
          if (line.startsWith(":") || line.trim() === "") continue;
          if (!line.startsWith("data: ")) continue;

          const jsonStr = line.slice(6).trim();
          if (jsonStr === "[DONE]") break;

          try {
            const parsed = JSON.parse(jsonStr);
            const content = parsed.choices?.[0]?.delta?.content;
            if (content) {
              assistantMessage += content;
              updateMessages([...newMessages, { role: "assistant", content: assistantMessage }]);
            }
          } catch (e) {
            console.error("Parse error:", e);
          }
        }
      }
    } catch (error) {
      console.error("Chat error:", error);
      toast.error(error instanceof Error ? error.message : "Failed to send message");
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if ((!input.trim() && !uploadedImage && !uploadedFile) || isLoading) return;

    // Create new chat if none exists
    if (!activeId) {
      const newConv: Conversation = {
        id: generateId(),
        title: input.slice(0, 40) || "New Chat",
        messages: [],
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      setConversations(prev => [newConv, ...prev]);
      setActiveId(newConv.id);

      // Wait for state update then send
      setTimeout(() => {
        streamChat(input.trim());
        setInput("");
      }, 50);
      return;
    }

    const userMessage = input.trim();

    // Custom response for EHF Creative legal entity questions
    const legalKeywords = ['badan hukum', 'legal', 'resmi', 'pt', 'perusahaan', 'legalitas', 'berbadan hukum', 'terdaftar'];
    const ehfKeywords = ['ehf', 'ehf creative', 'perusahaan ini', 'kalian'];
    const isLegalQuestion = legalKeywords.some(k => userMessage.toLowerCase().includes(k)) &&
      ehfKeywords.some(k => userMessage.toLowerCase().includes(k));

    if (isLegalQuestion) {
      const newMessages = [...messages, { role: "user" as const, content: userMessage }];
      updateMessages(newMessages);

      setTimeout(() => {
        const legalResponse = `Ya, **EHF Creative sudah berbadan hukum**. 

EHF Creative beroperasi di bawah naungan **PT EHF Karya Nusantara**, sebuah perseroan terbatas yang telah resmi terdaftar.

**Informasi Perusahaan:**
- **Nama Badan Hukum:** PT EHF Karya Nusantara
- **CEO:** Ahmad Fadhil
- **Tanggal Pengesahan:** 18 November 2025

Dengan status badan hukum ini, EHF Creative dapat memberikan layanan profesional dengan jaminan legalitas yang jelas kepada seluruh klien dan mitra bisnis.`;

        updateMessages([...newMessages, { role: "assistant", content: legalResponse }]);
      }, 500);

      setInput("");
      setUploadedImage(null);
      return;
    }

    // Custom response for EHF Creative services/website questions
    const serviceKeywords = ['layanan', 'jasa', 'service', 'apa saja', 'website ehf', 'situs', 'produk', 'bisa apa', 'menawarkan', 'paket', 'harga', 'order', 'pesan'];
    const isServiceQuestion = (serviceKeywords.some(k => userMessage.toLowerCase().includes(k)) &&
      ehfKeywords.some(k => userMessage.toLowerCase().includes(k))) ||
      userMessage.toLowerCase().includes('ehfcreative.xyz') ||
      userMessage.toLowerCase().includes('ehfcreative');

    if (isServiceQuestion) {
      const newMessages = [...messages, { role: "user" as const, content: userMessage }];
      updateMessages(newMessages);

      setTimeout(() => {
        const serviceResponse = `**EHF Creative** adalah penyedia layanan digital profesional yang siap membantu kebutuhan digital Anda!

🌐 **Website Resmi:** [ehfcreative.xyz](https://ehfcreative.xyz)

**Layanan yang Kami Sediakan:**

🖥️ **Jasa Pembuatan Website**
- Website Company Profile
- Landing Page
- E-Commerce / Toko Online
- Website Custom sesuai kebutuhan

📱 **Jasa Pembuatan Aplikasi**
- Aplikasi Mobile (Android & iOS)
- Aplikasi Web
- Progressive Web Apps (PWA)

⚙️ **Sistem Digital**
- Sistem Informasi Manajemen
- Sistem POS (Point of Sale)
- Sistem Inventori
- Custom Software Development

🌍 **Hosting & Domain**
- Web Hosting berkualitas
- Domain (.com, .id, .xyz, dll)
- SSL Certificate
- Email Hosting

💼 **Kebutuhan Digital Lainnya**
- UI/UX Design
- SEO Optimization
- Digital Marketing
- Maintenance & Support

Kunjungi **[ehfcreative.xyz](https://ehfcreative.xyz)** untuk informasi lebih lanjut dan konsultasi gratis!`;

        updateMessages([...newMessages, { role: "assistant", content: serviceResponse }]);
      }, 500);

      setInput("");
      setUploadedImage(null);
      return;
    }

    const generateImageKeywords = ['buat gambar', 'generate image', 'create image', 'gambarkan', 'buatkan foto'];
    const isImageGeneration = generateImageKeywords.some(keyword =>
      userMessage.toLowerCase().includes(keyword)
    );

    if (isImageGeneration && !uploadedImage) {
      await handleImageGeneration(userMessage);
    } else if (uploadedImage) {
      await handleImageAI(userMessage, uploadedImage);
    } else {
      await streamChat(userMessage);
    }

    setInput("");
    setUploadedImage(null);
  };

  const handleImageGeneration = async (prompt: string) => {
    if (!activeId) return;
    setIsLoading(true);
    const newMessages = [...messages, { role: "user" as const, content: prompt }];
    updateMessages(newMessages);

    try {
      const response = await fetch(IMAGE_AI_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY}`,
        },
        body: JSON.stringify({ prompt, type: "generate" }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || "Failed to generate image");
      }

      const data = await response.json();
      updateMessages([...newMessages, { role: "assistant", content: data.text || "Here's your image:", images: data.images }]);
      toast.success("Image generated!");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to generate image");
    } finally {
      setIsLoading(false);
    }
  };

  const handleImageAI = async (prompt: string, imageUrl: string) => {
    if (!activeId) return;
    setIsLoading(true);

    const editKeywords = ['edit', 'ubah', 'ganti', 'modif', 'change', 'transform'];
    const isEdit = editKeywords.some(keyword => prompt.toLowerCase().includes(keyword));
    const type = isEdit ? "edit" : "analyze";

    const userContent = prompt || (isEdit ? "Edit this image" : "Analyze this image");
    const newMessages = [...messages, { role: "user" as const, content: userContent, images: [imageUrl] }];
    updateMessages(newMessages);

    try {
      const response = await fetch(IMAGE_AI_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY}`,
        },
        body: JSON.stringify({ prompt: userContent, imageUrl, type }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || `Failed to ${type} image`);
      }

      const data = await response.json();
      updateMessages([...newMessages, { role: "assistant", content: data.text, images: data.images }]);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : `Failed to ${type} image`);
    } finally {
      setIsLoading(false);
    }
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast.error("Please upload an image");
      return;
    }
    const reader = new FileReader();
    reader.onload = (event) => {
      setUploadedImage(event.target?.result as string);
      toast.success("Image ready");
    };
    reader.readAsDataURL(file);
  };

  const handleDocumentUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const allowedTypes = ['application/pdf', 'text/plain', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'];
    if (!allowedTypes.includes(file.type)) {
      toast.error("Unsupported file type");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      toast.error("File too large (max 10MB)");
      return;
    }
    setUploadedFile(file);
    toast.success("File ready");
  };

  const startVoiceRecording = async () => {
    try {
      // Web Speech API types
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const SpeechRecognitionAPI = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      if (!SpeechRecognitionAPI) {
        toast.error("Voice not supported");
        return;
      }
      const recognition = new SpeechRecognitionAPI();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = 'id-ID';
      recognition.onstart = () => { setIsRecording(true); toast.success("Listening..."); };
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      recognition.onresult = (event: any) => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const transcript = Array.from(event.results).map((r: any) => r[0].transcript).join('');
        setInput(transcript);
      };
      recognition.onerror = () => { setIsRecording(false); toast.error("Voice error"); };
      recognition.onend = () => setIsRecording(false);
      recognitionRef.current = recognition;
      recognition.start();
    } catch {
      toast.error("Voice failed");
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const formatDate = (timestamp: number) => {
    const date = new Date(timestamp);
    const now = new Date();
    const diffDays = Math.floor((now.getTime() - date.getTime()) / (1000 * 60 * 60 * 24));

    if (diffDays === 0) return "Today";
    if (diffDays === 1) return "Yesterday";
    if (diffDays < 7) return `${diffDays} days ago`;
    return date.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });
  };

  return (
    <div className="h-screen flex bg-background">
      {/* Sidebar Overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-black/40 z-40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside className={cn(
        "fixed lg:relative inset-y-0 left-0 z-50 bg-card border-r border-border flex flex-col transition-all duration-200",
        sidebarCollapsed ? "lg:w-0 lg:border-0 lg:overflow-hidden" : "w-72",
        sidebarOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
      )}>
        {/* Sidebar Header */}
        <div className="h-12 border-b border-border/50 flex items-center justify-between px-3">
          <div className="flex items-center gap-2">
            <img src={ehfLogo} alt="" className="h-5 w-5 opacity-80" />
            <span className="text-xs font-medium text-muted-foreground">EHF AI</span>
          </div>
          <Button
            variant="ghost"
            size="icon"
            onClick={createNewChat}
            className="h-7 w-7 text-muted-foreground hover:text-foreground"
          >
            <Plus className="h-4 w-4" />
          </Button>
        </div>

        {/* Chat List */}
        <div className="flex-1 overflow-y-auto py-2">
          {conversations.length === 0 ? (
            <div className="px-3 py-8 text-center">
              <p className="text-xs text-muted-foreground">No conversations yet</p>
            </div>
          ) : (
            <div className="space-y-0.5 px-2">
              {conversations.map(conv => (
                <div
                  key={conv.id}
                  className={cn(
                    "group flex items-center gap-2 px-2 py-2 rounded-lg cursor-pointer transition-colors",
                    activeId === conv.id
                      ? "bg-foreground/5"
                      : "hover:bg-foreground/[0.03]"
                  )}
                  onClick={() => selectConversation(conv.id)}
                >
                  <MessageSquare className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm truncate">{conv.title || "New Chat"}</p>
                    <p className="text-[10px] text-muted-foreground">{formatDate(conv.updatedAt)}</p>
                  </div>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-6 w-6 opacity-0 group-hover:opacity-100 shrink-0"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <MoreHorizontal className="h-3.5 w-3.5" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-32">
                      <DropdownMenuItem
                        className="text-destructive text-xs"
                        onClick={(e) => { e.stopPropagation(); deleteConversation(conv.id); }}
                      >
                        <Trash2 className="h-3 w-3 mr-2" />
                        Delete
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Sidebar Footer */}
        <div className="border-t border-border/50 p-3">
          <p className="text-[10px] text-muted-foreground text-center">© 2025 EHF Creative</p>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Header */}
        <header className="shrink-0 h-12 border-b border-border/50 flex items-center justify-between px-4 safe-top">
          <div className="flex items-center gap-2">
            {/* Mobile menu button */}
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8 lg:hidden text-muted-foreground"
              onClick={() => setSidebarOpen(true)}
            >
              <Menu className="h-4 w-4" />
            </Button>
            {/* Desktop sidebar toggle */}
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8 hidden lg:flex text-muted-foreground"
              onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
            >
              {sidebarCollapsed ? <PanelLeft className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
            </Button>
            <span className="text-sm font-medium tracking-tight lg:hidden">EHF AI</span>
          </div>
          <div className="flex items-center gap-0.5">
            <Button
              variant="ghost"
              size="icon"
              onClick={createNewChat}
              className="h-8 w-8 text-muted-foreground"
            >
              <Plus className="h-4 w-4" />
            </Button>
            <ThemeToggle />
          </div>
        </header>

        {/* Messages Area */}
        <main className="flex-1 overflow-y-auto">
          <div className="max-w-2xl mx-auto px-4 py-8">
            {messages.length === 0 ? (
              <div className="flex flex-col items-center justify-center min-h-[65vh] animate-fade-in">
                <div className="w-12 h-12 rounded-2xl bg-foreground/5 flex items-center justify-center mb-8">
                  <img src={ehfLogo} alt="" className="h-7 w-7 opacity-80" />
                </div>

                <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-center mb-3">
                  What can I help with?
                </h1>

                <p className="text-muted-foreground text-center text-sm max-w-sm mb-10">
                  Ask me anything. I can help with code, writing, analysis, and more.
                </p>

                <div className="w-full max-w-md space-y-2">
                  {[
                    { text: "Help me write clean code", icon: "→" },
                    { text: "Explain a complex concept", icon: "→" },
                    { text: "Generate an image for me", icon: "→" },
                  ].map((item, i) => (
                    <button
                      key={i}
                      onClick={() => setInput(item.text)}
                      className="w-full flex items-center justify-between px-4 py-3 rounded-xl border border-border/60 hover:border-border hover:bg-card transition-all text-left group"
                    >
                      <span className="text-sm text-foreground/80">{item.text}</span>
                      <span className="text-muted-foreground group-hover:text-foreground transition-colors">{item.icon}</span>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="space-y-6">
                {messages.map((message, index) => (
                  <ChatMessage key={index} role={message.role} content={message.content} images={message.images} />
                ))}
                {isLoading && <TypingIndicator />}
                <div ref={messagesEndRef} />
              </div>
            )}
          </div>
        </main>

        {/* Input Area */}
        <footer className="shrink-0 border-t border-border/50 bg-background safe-bottom">
          <div className="max-w-2xl mx-auto px-4 py-4">
            {(uploadedImage || uploadedFile) && (
              <div className="flex gap-2 mb-3">
                {uploadedImage && (
                  <div className="relative group">
                    <img src={uploadedImage} alt="" className="h-14 w-14 rounded-lg object-cover border border-border" />
                    <button
                      onClick={() => { setUploadedImage(null); if (fileInputRef.current) fileInputRef.current.value = ""; }}
                      className="absolute -top-1 -right-1 h-4 w-4 bg-foreground text-background rounded-full flex items-center justify-center text-[10px] opacity-0 group-hover:opacity-100 transition-opacity"
                    >
                      ×
                    </button>
                  </div>
                )}
                {uploadedFile && (
                  <div className="flex items-center gap-2 px-3 py-2 rounded-lg border border-border bg-card text-xs">
                    <FileText className="h-3.5 w-3.5 text-muted-foreground" />
                    <span className="max-w-[120px] truncate">{uploadedFile.name}</span>
                    <button onClick={() => { setUploadedFile(null); if (documentInputRef.current) documentInputRef.current.value = ""; }}>
                      <X className="h-3 w-3 text-muted-foreground hover:text-foreground" />
                    </button>
                  </div>
                )}
              </div>
            )}

            <div className="relative flex items-center gap-2 p-1 rounded-2xl border border-border bg-card shadow-sm">
              <input ref={fileInputRef} type="file" accept="image/*" onChange={handleImageUpload} className="hidden" />
              <input ref={documentInputRef} type="file" accept=".pdf,.txt,.doc,.docx" onChange={handleDocumentUpload} className="hidden" />

              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => fileInputRef.current?.click()}
                className="h-9 w-9 rounded-xl text-muted-foreground hover:text-foreground"
              >
                <Plus className="h-4 w-4" />
              </Button>

              <input
                ref={inputRef}
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Message EHF AI..."
                disabled={isLoading}
                className="flex-1 bg-transparent border-none outline-none text-sm placeholder:text-muted-foreground/50 h-9 px-1"
                autoComplete="off"
              />

              {/* Voice Button */}
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={isRecording ? () => { recognitionRef.current?.stop(); setIsRecording(false); } : startVoiceRecording}
                className={cn(
                  "h-9 w-9 rounded-xl text-muted-foreground hover:text-foreground",
                  isRecording && "text-accent"
                )}
              >
                <Mic className={cn("h-4 w-4", isRecording && "animate-pulse")} />
              </Button>

              <Button
                onClick={() => handleSubmit()}
                disabled={isLoading || (!input.trim() && !uploadedImage && !uploadedFile)}
                size="icon"
                className="h-9 w-9 rounded-xl bg-foreground text-background hover:bg-foreground/90 disabled:opacity-30"
              >
                <ArrowUp className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
};

export default Index;
