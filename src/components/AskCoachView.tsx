import { useState } from "react";
import { ExternalLink, MessageSquare, Send, Sparkles } from "lucide-react";
import type {
  AirQualityReport,
  AssistantChatMessage,
  HouseholdProfile,
} from "../types/air";
import { getLanguageName } from "../i18n/translations";
import { safeExternalUrl, safeReadJsonResponse, sanitizePlainText } from "../utils/security";

interface AskCoachViewProps {
  airReport: AirQualityReport | null;
  profile: HouseholdProfile;
  language: string;
}

const STARTER_PROMPTS = [
  "What is the single most useful thing our household can do today?",
  "How should we handle kids walking or waiting for the school bus today?",
  "How can we cook dinner tonight with much less indoor smoke and NO₂?",
  "What should we look for when buying N95, FFP2, or KF94 masks for winter smog?",
  "What practical swaps cut our winter emissions in this neighborhood?",
];

export function AskCoachView({ airReport, profile, language }: AskCoachViewProps) {
  const [messages, setMessages] = useState<AssistantChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [useSearchGrounding, setUseSearchGrounding] = useState(false);

  const sendMessage = async (promptText?: string) => {
    const text = sanitizePlainText(promptText ?? input, 1500);
    if (!text || loading) {
      if (!promptText && !text) setError("Please enter a question for ClearAir.");
      return;
    }

    const userMsg: AssistantChatMessage = {
      id: `u-${Date.now()}`,
      role: "user",
      text,
      timestamp: new Date().toISOString(),
    };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    if (!promptText) setInput("");
    setLoading(true);
    setError(null);

    try {
      const resp = await fetch("/api/assistant/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question: text,
          airReport,
          profile,
          useSearchGrounding,
          language: getLanguageName(language),
          history: nextHistory.map((m) => ({ role: m.role, text: m.text })),
        }),
      });
      const parsed = await safeReadJsonResponse<{
        reply?: string;
        sources?: AssistantChatMessage["sources"];
      }>(resp);
      const reply = parsed.data?.reply?.trim() ?? "";
      if (!parsed.ok || !reply) {
        setError(parsed.error ?? "ClearAir returned an empty response. Please try again.");
      } else {
        setMessages((prev) => [
          ...prev,
          {
            id: `a-${Date.now()}`,
            role: "assistant",
            text: reply,
            sources: parsed.data?.sources,
            timestamp: new Date().toISOString(),
          },
        ]);
      }
    } catch {
      setError("Network error contacting ClearAir.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden flex flex-col min-h-[560px]">
      {/* Header */}
      <div className="px-6 py-4 bg-[#15132B] text-white flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <MessageSquare className="w-4 h-4 text-teal-400" aria-hidden="true" />
          <div>
            <h1 className="font-display text-lg font-bold">Ask ClearAir</h1>
            <p className="text-xs text-indigo-200">
              {airReport
                ? `Grounded in ${airReport.location.name} (${airReport.current.pm25.toFixed(1)} µg/m³ PM2.5 · US AQI ${Math.round(airReport.current.usAqi)})`
                : "Ask tailored questions about winter smog protection and low-emission habits"}
            </p>
          </div>
        </div>

        <label className="inline-flex items-center gap-2 text-xs text-indigo-200 cursor-pointer">
          <input
            type="checkbox"
            checked={useSearchGrounding}
            onChange={(e) => setUseSearchGrounding(e.target.checked)}
            className="rounded accent-teal-400"
          />
          <span>Include Live Web Search (uses extra quota)</span>
        </label>
      </div>

      {/* Conversation Body */}
      <div className="flex-1 p-6 overflow-y-auto space-y-4">
        {messages.length === 0 ? (
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-xs font-medium text-indigo-700 dark:text-teal-400">
              <Sparkles className="w-4 h-4" aria-hidden="true" />
              <span>Quick starter prompts</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {STARTER_PROMPTS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => sendMessage(q)}
                  className="p-3.5 text-left text-xs sm:text-sm text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-800/70 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 border border-slate-200 dark:border-slate-700 rounded-lg cursor-pointer transition-colors"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}
            >
              <div
                className={`max-w-[85%] rounded-xl px-4 py-3 text-sm leading-relaxed ${
                  msg.role === "user"
                    ? "bg-indigo-600 text-white"
                    : "bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100"
                }`}
              >
                <div className="whitespace-pre-wrap">{msg.text}</div>
                {msg.sources && msg.sources.length > 0 && (
                  <div className="mt-2 pt-2 border-t border-slate-200 dark:border-slate-700 space-y-1">
                    {msg.sources.map((src) => {
                      const safeHref = safeExternalUrl(src.uri);
                      if (!safeHref) return null;
                      return (
                        <a
                          key={safeHref}
                          href={safeHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center gap-1 text-[11px] text-indigo-700 dark:text-teal-400 hover:underline"
                        >
                          <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
                          <span className="truncate">{src.title}</span>
                        </a>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          ))
        )}

        {loading && (
          <div className="text-xs text-slate-500 dark:text-slate-400">
            ClearAir is preparing guidance...
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-800 dark:text-rose-200"
          >
            {error}
          </div>
        )}
      </div>

      {/* Input Form */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          sendMessage();
        }}
        className="p-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/80 flex gap-2"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask about indoor hacks, masks, school commutes, or winter smog..."
          aria-label="Ask ClearAir"
          className="flex-1 h-10 px-3 text-sm bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:border-indigo-600"
        />
        <button
          type="submit"
          disabled={loading || !input.trim()}
          className="h-10 px-4 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
        >
          <Send className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Send</span>
        </button>
      </form>
    </div>
  );
}
