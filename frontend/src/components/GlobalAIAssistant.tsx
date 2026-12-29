"use client";

import { useState } from "react";
import { usePathname } from "next/navigation";
import { fetchApi } from "@/lib/api";
import { MessageSquare, X, Send, Sparkles, Loader2 } from "lucide-react";

interface Msg {
  role: "user" | "bot";
  text: string;
}

const SUGGESTIONS = [
  "Explain my recommended schemes",
  "What documents do I need?",
  "How does Benefit Gap Detection work?",
];

export function GlobalAIAssistant() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState<Msg[]>([
    {
      role: "bot",
      text: "Hi! I am BLINDSPOT AI. Ask me about schemes, eligibility, documents, or what to check on this page.",
    },
  ]);

  const sendMessage = async (text: string) => {
    const q = text.trim();
    if (!q || loading) return;
    setMessages((prev) => [...prev, { role: "user", text: q }]);
    setInput("");
    setLoading(true);
    try {
      const rawUser = typeof window !== "undefined" ? localStorage.getItem("blindspot_user") : null;
      const token = typeof window !== "undefined" ? localStorage.getItem("blindspot_token") : null;
      const category = rawUser ? JSON.parse(rawUser)?.category || "Citizen" : "Citizen";
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (token) headers.Authorization = `Bearer ${token}`;
      const res = await fetchApi<{ answer: string }>("/api/assistant/chat", {
        method: "POST",
        headers,
        body: JSON.stringify({
          message: `[Page: ${pathname} | Category: ${category}] ${q}`,
        }),
      });
      setMessages((prev) => [...prev, { role: "bot", text: res.answer }]);
    } catch {
      setMessages((prev) => [
        ...prev,
        { role: "bot", text: "Unable to reach BLINDSPOT AI right now. Please try again." },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(!open)}
        title="Ask BLINDSPOT AI"
        aria-label="Ask BLINDSPOT AI"
        className="fixed bottom-5 right-5 z-50 w-14 h-14 rounded-2xl bg-[#2d6a4f] hover:bg-[#24583f] text-white shadow-lg flex items-center justify-center transition-transform hover:-translate-y-1"
      >
        {open ? <X className="w-6 h-6" /> : <MessageSquare className="w-6 h-6" />}
      </button>

      {open && (
        <aside className="fixed bottom-24 right-4 sm:right-5 z-50 w-[calc(100vw-2rem)] sm:w-96 h-[460px] max-h-[75vh] bg-white border border-[#e1eae3] rounded-2xl shadow-2xl flex flex-col overflow-hidden">
          <div className="px-4 py-3 bg-[#eaf5ec] border-b border-[#d8f3dc] flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#2d6a4f]" />
              <div>
                <p className="text-sm font-bold text-[#172b22]">BLINDSPOT AI</p>
                <p className="text-[10px] text-[#52665a]">Page-aware & category-aware</p>
              </div>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() =>
                  setMessages([
                    {
                      role: "bot",
                      text: "Hi! I am BLINDSPOT AI. Ask me about schemes, eligibility, documents, or what to check on this page.",
                    },
                  ])
                }
                className="text-[11px] text-[#2d6a4f] hover:underline px-2 py-1"
              >
                Clear
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="text-[#52665a] hover:text-[#172b22] p-1"
                aria-label="Close assistant"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="flex-1 p-3.5 overflow-y-auto space-y-2.5 bg-[#fcfdfc]">
            {messages.map((m, i) => (
              <div
                key={i}
                className={`max-w-[85%] px-3 py-2 rounded-xl text-xs leading-relaxed ${
                  m.role === "user"
                    ? "ml-auto bg-[#2d6a4f] text-white rounded-br-sm"
                    : "bg-[#eaf5ec] text-[#172b22] rounded-bl-sm"
                }`}
              >
                {m.text}
              </div>
            ))}
            {loading && (
              <div className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#eaf5ec] text-[#2d6a4f] text-xs">
                <Loader2 className="w-3.5 h-3.5 animate-spin" /> Thinking...
              </div>
            )}
          </div>

          <div className="px-3 py-2 border-t border-[#eff3f0] flex flex-wrap gap-1.5 bg-white">
            {SUGGESTIONS.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => sendMessage(s)}
                className="text-[10px] px-2.5 py-1 rounded-full border border-[#d8f3dc] text-[#2d6a4f] hover:bg-[#eaf5ec]"
              >
                {s}
              </button>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage(input);
            }}
            className="p-2.5 border-t border-[#e1eae3] bg-white flex gap-2"
          >
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask a question..."
              className="flex-1 px-3 py-2 rounded-xl border border-[#dce6de] text-xs outline-none focus:border-[#2d6a4f]"
            />
            <button
              type="submit"
              disabled={loading}
              className="px-3 py-2 rounded-xl bg-[#2d6a4f] hover:bg-[#24583f] text-white flex items-center justify-center"
              aria-label="Send"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </aside>
      )}
    </>
  );
}
