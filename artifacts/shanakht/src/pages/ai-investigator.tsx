import { useState, useRef, useEffect } from "react";
import { useLocation, useSearch } from "wouter";
import { useListEntities, useAiChat } from "@workspace/api-client-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Bot, User, Send, Lightbulb, Search as SearchIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export default function AiInvestigator() {
  const searchStr = useSearch();
  const searchParams = new URLSearchParams(searchStr);
  const initialEntityId = searchParams.get("entityId");

  const [entitySearch, setEntitySearch] = useState("");
  const [selectedEntityId, setSelectedEntityId] = useState<number | null>(initialEntityId ? Number(initialEntityId) : null);
  const [messages, setMessages] = useState<Array<{role: "user" | "ai", text: string}>>([
    { role: "ai", text: "میں انکشاف AI تفتیشگر ہوں۔ تجزیے کے لیے کوئی entity منتخب کریں یا عمومی سوال پوچھیں۔" }
  ]);
  const [input, setInput] = useState("");

  const { data: entities } = useListEntities({ q: entitySearch.length > 2 ? entitySearch : undefined, limit: 10 });
  const chatMutation = useAiChat();
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  const handleSend = (text: string) => {
    if (!text.trim()) return;
    
    setMessages(prev => [...prev, { role: "user", text }]);
    setInput("");

    chatMutation.mutate(
      { data: { message: text, entityId: selectedEntityId || undefined } },
      {
        onSuccess: (res) => {
          setMessages(prev => [...prev, { role: "ai", text: res.response }]);
        }
      }
    );
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend(input);
    }
  };

  const parseMarkdownBold = (text: string) => {
    const parts = text.split(/(\*\*.*?\*\*)/g);
    return parts.map((part, i) => {
      if (part.startsWith('**') && part.endsWith('**')) {
        return <strong key={i}>{part.slice(2, -2)}</strong>;
      }
      return part;
    });
  };

  const prompts = [
    "Why was this entity flagged?",
    "Show asset profile",
    "Show hidden relationships",
    "What actions should be taken?",
    "Generate evidence summary"
  ];

  return (
    <div className="flex h-[calc(100vh-6rem)] max-w-7xl mx-auto border-x border-b bg-white shadow-sm">
      {/* Left sidebar: Context selector */}
      <div className="w-80 border-r bg-gray-50 flex flex-col">
        <div className="p-4 border-b">
          <h3 className="font-semibold text-sm uppercase tracking-wider text-gray-500 mb-3">Investigation Context</h3>
          <div className="relative">
            <SearchIcon className="absolute left-2.5 top-2.5 h-4 w-4 text-gray-400" />
            <Input 
              placeholder="Search entity..." 
              value={entitySearch}
              onChange={(e) => setEntitySearch(e.target.value)}
              className="pl-9 bg-white"
            />
          </div>
        </div>
        <ScrollArea className="flex-1 p-2">
          <div className="space-y-1">
            {entities?.entities.map(entity => (
              <button
                key={entity.id}
                onClick={() => setSelectedEntityId(entity.id)}
                className={cn(
                  "w-full text-left p-3 rounded-md text-sm transition-colors border",
                  selectedEntityId === entity.id 
                    ? "bg-primary/10 border-primary text-primary font-medium" 
                    : "bg-white border-transparent hover:border-gray-200"
                )}
              >
                <div className="truncate">{entity.canonicalName}</div>
                <div className="text-xs opacity-70 font-mono mt-1">{entity.cnic}</div>
              </button>
            ))}
          </div>
        </ScrollArea>
      </div>

      {/* Main chat area */}
      <div className="flex-1 flex flex-col relative">
        <div 
          ref={scrollRef}
          className="flex-1 overflow-y-auto p-6 space-y-6"
        >
          {messages.map((msg, i) => (
            <div key={i} className={`flex gap-4 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
              {msg.role === 'ai' && (
                <div className="w-8 h-8 rounded bg-primary text-white flex items-center justify-center flex-shrink-0">
                  <Bot className="w-5 h-5" />
                </div>
              )}
              <div 
                className={cn(
                  "max-w-[80%] rounded-2xl p-4 text-sm whitespace-pre-wrap leading-relaxed shadow-sm",
                  msg.role === 'user' 
                    ? "bg-gray-100 text-gray-900 rounded-tr-none" 
                    : "bg-[#F0F7F4] border border-[#D1E8DD] text-gray-900 rounded-tl-none"
                )}
              >
                {parseMarkdownBold(msg.text)}
              </div>
              {msg.role === 'user' && (
                <div className="w-8 h-8 rounded bg-gray-200 text-gray-600 flex items-center justify-center flex-shrink-0">
                  <User className="w-5 h-5" />
                </div>
              )}
            </div>
          ))}
          {chatMutation.isPending && (
            <div className="flex gap-4 justify-start">
              <div className="w-8 h-8 rounded bg-primary text-white flex items-center justify-center flex-shrink-0">
                <Bot className="w-5 h-5" />
              </div>
              <div className="bg-[#F0F7F4] border border-[#D1E8DD] rounded-2xl rounded-tl-none p-4 flex items-center gap-1 shadow-sm">
                <div className="w-2 h-2 bg-primary/40 rounded-full animate-bounce"></div>
                <div className="w-2 h-2 bg-primary/40 rounded-full animate-bounce" style={{ animationDelay: '0.2s' }}></div>
                <div className="w-2 h-2 bg-primary/40 rounded-full animate-bounce" style={{ animationDelay: '0.4s' }}></div>
              </div>
            </div>
          )}
        </div>

        <div className="p-4 bg-white border-t">
          {selectedEntityId && (
            <div className="flex flex-wrap gap-2 mb-4">
              {prompts.map((p, i) => (
                <button
                  key={i}
                  onClick={() => handleSend(p)}
                  className="inline-flex items-center gap-1.5 text-xs bg-gray-50 border hover:bg-primary/5 hover:border-primary/30 text-gray-600 hover:text-primary px-3 py-1.5 rounded-full transition-colors"
                >
                  <Lightbulb className="w-3 h-3" />
                  {p}
                </button>
              ))}
            </div>
          )}
          <div className="relative flex items-center">
            <Input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Ask the AI Investigator..."
              className="pr-12 py-6 text-base bg-gray-50 border-gray-200 focus-visible:ring-primary"
              disabled={chatMutation.isPending}
            />
            <Button 
              size="icon"
              className="absolute right-2"
              onClick={() => handleSend(input)}
              disabled={!input.trim() || chatMutation.isPending}
            >
              <Send className="w-4 h-4" />
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
