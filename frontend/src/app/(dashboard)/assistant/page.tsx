"use client";

import { API_URL, apiFetch as fetch } from "@/lib/api";

import { useState, useRef, useEffect, useCallback } from "react";
import { Bot, User, Send, Loader2, Sparkles, Shield, Terminal, Copy, Check, RotateCcw } from "lucide-react";

interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  engine?: string;
}

const WELCOME_MESSAGE: Message = {
  id: "1",
  role: "assistant",
  content: "Hello! I am **SentinelX AI**, your Principal Security Operations & CSPM Copilot.\n\nAsk me to prioritize recorded vulnerabilities, correlate attacking IPs with **MITRE ATT&CK**, or draft production-ready **Terraform, Nginx, WAF, and CLI** remediations grounded in your live telemetry.",
  engine: "SentinelX Security Copilot"
};

export default function AssistantPage() {
  const [messages, setMessages] = useState<Message[]>([WELCOME_MESSAGE]);
  const [input, setInput] = useState("");
  const [responseMode, setResponseMode] = useState<"deep" | "executive" | "concise">("deep");
  const [isLoading, setIsLoading] = useState(false);
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const messagesRef = useRef<Message[]>([WELCOME_MESSAGE]);
  const messageIdRef = useRef(1);
  const autoQueryHandledRef = useRef(false);

  const [keyStatus, setKeyStatus] = useState<{ configured: boolean; provider?: string } | null>(null);

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  useEffect(() => {
    fetch(`${API_URL}/api/assistant/status`)
      .then(res => res.json())
      .then(data => {
        setKeyStatus({
          configured: !!data.gemini_api_key_configured,
          provider: typeof data.provider === "string" ? data.provider : undefined,
        });
      })
      .catch(() => setKeyStatus({ configured: false, provider: "Local Summary Mode" }));
  }, []);

  const scrollToBottom = () => {
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    messagesEndRef.current?.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "nearest" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const copyToClipboard = (text: string, index: number) => {
    navigator.clipboard.writeText(text);
    setCopiedIndex(index);
    setTimeout(() => setCopiedIndex(null), 2000);
  };

  const sendPrompt = useCallback(async (promptText: string, modeOverride?: "deep" | "executive" | "concise") => {
    const trimmed = promptText.trim();
    if (!trimmed) return;

    messageIdRef.current += 1;
    const userMsg: Message = { id: `msg-${messageIdRef.current}`, role: "user", content: trimmed };
    const priorHistory = messagesRef.current
      .filter(m => m.id !== "1")
      .slice(-8)
      .map(m => ({ role: m.role, content: m.content.slice(0, 4000) }));

    setMessages(prev => [...prev, userMsg]);
    setInput("");
    setIsLoading(true);

    try {
      const response = await fetch(`${API_URL}/api/assistant/query`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: trimmed,
          history: priorHistory,
          response_mode: modeOverride ?? responseMode,
        }),
      });
      if (!response.ok) throw new Error("Assistant request failed");
      const data = await response.json();
      if (typeof data.api_key_configured === "boolean") {
        setKeyStatus({
          configured: data.api_key_configured,
          provider: data.api_key_configured
            ? (typeof data.provider === "string" ? data.provider : undefined)
            : "Local Summary Mode",
        });
      }

      messageIdRef.current += 1;
      setMessages(prev => [...prev, {
        id: `msg-${messageIdRef.current}`,
        role: "assistant",
        content: data.response || "No response received.",
        engine: data.engine
      }]);
    } catch (error) {
      console.error(error);
      messageIdRef.current += 1;
      setMessages(prev => [...prev, {
        id: `msg-${messageIdRef.current}`,
        role: "assistant",
        content: "Unable to communicate with the SentinelX AI assistant API backend. Please verify the service is running and try again."
      }]);
    } finally {
      setIsLoading(false);
    }
  }, [responseMode]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const savedMode = localStorage.getItem("sentinelx_assistant_mode");
    const validSaved = savedMode === "deep" || savedMode === "executive" || savedMode === "concise" ? savedMode : undefined;
    if (validSaved) {
      void Promise.resolve().then(() => setResponseMode(validSaved));
    }
    if (autoQueryHandledRef.current) return;
    const q = new URLSearchParams(window.location.search).get("q");
    if (q && q.trim()) {
      autoQueryHandledRef.current = true;
      window.history.replaceState(null, "", window.location.pathname);
      void sendPrompt(q.trim(), validSaved);
    }
  }, [sendPrompt]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isLoading) void sendPrompt(input);
  };

  const handleResetChat = () => {
    if (isLoading) return;
    setMessages([WELCOME_MESSAGE]);
  };

  const quickPrompts = [
    { label: "Remediate Top Findings", query: "Prioritize the top open Critical and High audit findings and generate exact configuration fixes (Nginx/CSP/HSTS/Terraform) with verification commands." },
    { label: "Block Attacker IPs", query: "Correlate the top attacking source IPs from recent threat detections, map them to MITRE ATT&CK techniques, and generate firewall/WAF blocklist rules." },
    { label: "Safe Verification Tests", query: "Provide safe, non-destructive verification commands to validate the recorded audit candidate vulnerabilities." },
    { label: "Environment Briefing", query: "Provide an executive security briefing covering threats, alerts, cloud findings, and DevSecOps audit observations." },
    { label: "CI/CD Pipeline Risks", query: "Review recent CI/CD pipeline scan statuses and recommend concrete DevSecOps gate improvements." },
  ];

  const renderInlineContent = (text: string, keyPrefix: string, isUser: boolean = false) => {
    const tokens = text.split(/(`[^`]+`|\*\*[^*]+\*\*)/g);
    return tokens.map((token, idx) => {
      if (token.startsWith("`") && token.endsWith("`") && token.length > 2) {
        const inner = token.slice(1, -1);
        return (
          <code
            key={`${keyPrefix}-code-${idx}`}
            className={`px-1.5 py-0.5 mx-0.5 rounded font-mono text-[12px] border ${
              isUser
                ? "bg-card/15 text-white border-white/20"
                : "bg-muted text-indigo-700 border-border/80"
            }`}
          >
            {inner}
          </code>
        );
      }
      if (token.startsWith("**") && token.endsWith("**") && token.length > 4) {
        const inner = token.slice(2, -2);
        return (
          <strong
            key={`${keyPrefix}-bold-${idx}`}
            className={`font-semibold ${isUser ? "text-white" : "text-foreground"}`}
          >
            {inner}
          </strong>
        );
      }
      const badgeMatch = !isUser && token.trim().match(/^(CRITICAL|HIGH|MEDIUM|LOW|OPEN\/ACTIVE|OPEN|ACTIVE|PASS|FAIL)$/i);
      if (badgeMatch) {
        const val = badgeMatch[1].toUpperCase();
        const badgeStyles: Record<string, string> = {
          CRITICAL: "bg-red-100 text-red-800 border-red-200",
          HIGH: "bg-orange-100 text-orange-800 border-orange-200",
          MEDIUM: "bg-amber-100 text-amber-800 border-amber-200",
          LOW: "bg-blue-50 text-blue-700 border-blue-200",
          "OPEN/ACTIVE": "bg-rose-50 text-rose-700 border-rose-200",
          OPEN: "bg-rose-50 text-rose-700 border-rose-200",
          ACTIVE: "bg-emerald-50 text-emerald-700 border-emerald-200",
          PASS: "bg-emerald-50 text-emerald-700 border-emerald-200",
          FAIL: "bg-red-100 text-red-800 border-red-200",
        };
        return (
          <span
            key={`${keyPrefix}-badge-${idx}`}
            className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold tracking-wide border ${
              badgeStyles[val] || "bg-muted text-foreground border-border"
            }`}
          >
            {token.trim()}
          </span>
        );
      }
      return <span key={`${keyPrefix}-txt-${idx}`}>{token}</span>;
    });
  };

  const isTableSeparator = (line: string) => {
    const trimmed = line.trim();
    if (!trimmed.startsWith("|")) return false;
    const cells = trimmed
      .replace(/^\||\|$/g, "")
      .split("|")
      .map((c) => c.trim());
    return cells.length > 0 && cells.every((c) => /^:?-{2,}:?$/.test(c));
  };

  const parseTableRow = (line: string) => {
    const trimmed = line.trim().replace(/^\|/, "").replace(/\|$/, "");
    return trimmed.split("|").map((c) => c.trim());
  };

  const renderMarkdownBlock = (blockText: string, blockIdx: number, isUser: boolean) => {
    const rawLines = blockText.split("\n");
    const lines: string[] = [];
    for (let i = 0; i < rawLines.length; i++) {
      const curr = rawLines[i];
      if (!curr.trim()) {
        const prevNonEmpty = lines.length > 0 ? lines[lines.length - 1].trim() : "";
        let nextNonEmpty = "";
        for (let j = i + 1; j < rawLines.length; j++) {
          if (rawLines[j].trim()) {
            nextNonEmpty = rawLines[j].trim();
            break;
          }
        }
        if (prevNonEmpty.startsWith("|") && nextNonEmpty.startsWith("|")) {
          continue;
        }
      }
      lines.push(curr);
    }

    const elements: React.ReactNode[] = [];
    let i = 0;

    while (i < lines.length) {
      const line = lines[i];
      const trimmed = line.trim();

      if (!trimmed) {
        elements.push(<div key={`sp-${blockIdx}-${i}`} className="h-2" />);
        i++;
        continue;
      }

      if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
        elements.push(
          <hr
            key={`hr-${blockIdx}-${i}`}
            className={`my-4 border-t ${isUser ? "border-white/20" : "border-border"}`}
          />
        );
        i++;
        continue;
      }

      if (trimmed.startsWith("|") && i + 1 < lines.length && isTableSeparator(lines[i + 1])) {
        const headers = parseTableRow(trimmed);
        const colCount = Math.max(headers.length, 1);
        i += 2;
        const rows: string[][] = [];
        while (i < lines.length && lines[i].trim().startsWith("|")) {
          if (!isTableSeparator(lines[i])) {
            rows.push(parseTableRow(lines[i]));
          }
          i++;
        }

        elements.push(
          <div
            key={`tbl-${blockIdx}-${i}`}
            className="my-3.5 overflow-x-auto rounded-xl border border-border bg-card"
          >
            <table className="w-full text-left border-collapse text-xs md:text-[13px]">
              <thead>
                <tr className="bg-background/90 border-b border-border text-foreground">
                  {headers.map((h, hIdx) => (
                    <th
                      key={`th-${hIdx}`}
                      scope="col"
                      className="py-2.5 px-3.5 font-semibold tracking-tight text-foreground whitespace-nowrap"
                    >
                      {renderInlineContent(h, `th-${blockIdx}-${i}-${hIdx}`, false)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {rows.map((row, rIdx) => (
                  <tr
                    key={`tr-${rIdx}`}
                    className="hover:bg-background/60 transition-colors align-top"
                  >
                    {row.map((cell, cIdx) => {
                      const spanCols =
                        row.length < colCount && cIdx === row.length - 1
                          ? colCount - cIdx
                          : 1;
                      return (
                        <td
                          key={`td-${cIdx}`}
                          colSpan={spanCols > 1 ? spanCols : undefined}
                          className={`py-2.5 px-3.5 text-foreground leading-relaxed ${
                            cIdx === 0 ? "font-medium whitespace-nowrap" : ""
                          }`}
                        >
                          {renderInlineContent(cell, `td-${blockIdx}-${rIdx}-${cIdx}`, false)}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
        continue;
      }

      const headingMatch = trimmed.match(/^(#{1,4})\s+(.*)$/);
      if (headingMatch) {
        const level = headingMatch[1].length;
        const text = headingMatch[2];
        if (level === 1) {
          elements.push(
            <h2
              key={`h1-${blockIdx}-${i}`}
              className={`text-lg font-bold mt-4 mb-2 ${isUser ? "text-white" : "text-foreground"}`}
            >
              {renderInlineContent(text, `h1-${blockIdx}-${i}`, isUser)}
            </h2>
          );
        } else if (level === 2) {
          elements.push(
            <h3
              key={`h2-${blockIdx}-${i}`}
              className={`text-[15px] font-bold mt-4 mb-2 pb-1.5 border-b flex items-center gap-2 ${
                isUser
                  ? "text-white border-white/20"
                  : "text-foreground border-border/80"
              }`}
            >
              <span className="w-1.5 h-4 rounded-full bg-primary inline-block shrink-0" />
              <span>{renderInlineContent(text, `h2-${blockIdx}-${i}`, isUser)}</span>
            </h3>
          );
        } else if (level === 3) {
          elements.push(
            <h4
              key={`h3-${blockIdx}-${i}`}
              className={`text-sm font-bold mt-3 mb-1.5 ${isUser ? "text-white" : "text-foreground"}`}
            >
              {renderInlineContent(text, `h3-${blockIdx}-${i}`, isUser)}
            </h4>
          );
        } else {
          elements.push(
            <h4
              key={`h4-${blockIdx}-${i}`}
              className={`text-xs font-semibold uppercase tracking-wider mt-2.5 mb-1 ${
                isUser ? "text-white/90" : "text-foreground"
              }`}
            >
              {renderInlineContent(text, `h4-${blockIdx}-${i}`, isUser)}
            </h4>
          );
        }
        i++;
        continue;
      }

      if (/^[-*•]\s+/.test(trimmed)) {
        const items: string[] = [];
        while (i < lines.length && /^[-*•]\s+/.test(lines[i].trim())) {
          items.push(lines[i].trim().replace(/^[-*•]\s+/, ""));
          i++;
        }
        elements.push(
          <ul key={`ul-${blockIdx}-${i}`} className="my-2 space-y-1.5 pl-4 list-disc marker:text-primary">
            {items.map((item, idx) => (
              <li
                key={`li-${idx}`}
                className={`text-sm leading-relaxed ${isUser ? "text-white" : "text-foreground"}`}
              >
                {renderInlineContent(item, `ul-${blockIdx}-${i}-${idx}`, isUser)}
              </li>
            ))}
          </ul>
        );
        continue;
      }

      if (/^\d+\.\s+/.test(trimmed)) {
        const items: string[] = [];
        while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
          items.push(lines[i].trim().replace(/^\d+\.\s+/, ""));
          i++;
        }
        elements.push(
          <ol key={`ol-${blockIdx}-${i}`} className="my-2 space-y-1.5 pl-5 list-decimal marker:font-semibold marker:text-primary">
            {items.map((item, idx) => (
              <li
                key={`oli-${idx}`}
                className={`text-sm leading-relaxed ${isUser ? "text-white" : "text-foreground"}`}
              >
                {renderInlineContent(item, `ol-${blockIdx}-${i}-${idx}`, isUser)}
              </li>
            ))}
          </ol>
        );
        continue;
      }

      if (trimmed.startsWith(">")) {
        const quoteText = trimmed.replace(/^>\s*/, "");
        elements.push(
          <blockquote
            key={`bq-${blockIdx}-${i}`}
            className={`my-2.5 pl-3.5 py-1 border-l-3 italic text-sm ${
              isUser
                ? "border-white/50 text-white/90"
                : "border-primary/60 bg-background/70 text-foreground rounded-r-md"
            }`}
          >
            {renderInlineContent(quoteText, `bq-${blockIdx}-${i}`, isUser)}
          </blockquote>
        );
        i++;
        continue;
      }

      elements.push(
        <p
          key={`p-${blockIdx}-${i}`}
          className={`mb-2 text-sm leading-relaxed ${isUser ? "text-white" : "text-foreground"}`}
        >
          {renderInlineContent(line, `p-${blockIdx}-${i}`, isUser)}
        </p>
      );
      i++;
    }

    return <div key={blockIdx}>{elements}</div>;
  };

  const renderMessageContent = (content: string, isUser: boolean = false) => {
    const parts = content.split(/(```[\s\S]*?```)/g);

    return parts.map((part, index) => {
      if (part.startsWith("```") && part.endsWith("```")) {
        const lines = part.split("\n");
        const lang = lines[0].replace("```", "").trim() || "code";
        const code = lines.slice(1, -1).join("\n");

        return (
          <div
            key={index}
            className="my-3 overflow-hidden rounded-lg border border-border bg-background text-foreground"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-muted px-3 py-2 font-mono text-xs text-muted-foreground">
              <span className="flex items-center gap-1.5">
                <Terminal className="w-3.5 h-3.5 text-primary" aria-hidden="true" />
                {lang}
              </span>
              <button
                type="button"
                onClick={() => copyToClipboard(code, index)}
                className="flex min-h-6 items-center gap-1 rounded transition-colors duration-200 hover:text-foreground"
              >
                {copiedIndex === index ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-700" />
                    <span className="text-emerald-700">Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy</span>
                  </>
                )}
              </button>
            </div>
            <pre className="overflow-x-auto p-3 font-mono text-xs leading-relaxed sm:text-sm">
              <code>{code}</code>
            </pre>
          </div>
        );
      }

      return renderMarkdownBlock(part, index, isUser);
    });
  };

  return (
    <div className="ds-panel mx-auto flex h-[calc(100dvh-7rem)] min-h-[32rem] min-w-0 max-w-5xl flex-col overflow-hidden">
      <header className="flex flex-col justify-between gap-3 border-b border-border px-4 py-3 sm:px-5 xl:flex-row xl:items-center">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 bg-primary/10 border border-primary/20 rounded-xl flex items-center justify-center shrink-0">
            <Bot className="w-5 h-5 text-primary" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="ds-page-heading">SentinelX AI Copilot</h1>
              <span className="text-[10px] uppercase tracking-wider font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center gap-1 whitespace-nowrap">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                Connected
              </span>
            </div>
            <p className="text-xs text-muted-foreground mt-0.5">
              Principal telemetry analysis, MITRE threat correlation & production remediation drafting
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div role="group" aria-label="Response format" className="flex flex-wrap items-center rounded-lg border border-border bg-muted p-0.5 text-xs">
            {[
              { id: "deep" as const, label: "Deep Technical" },
              { id: "executive" as const, label: "Executive Brief" },
              { id: "concise" as const, label: "Concise" },
            ].map((modeOpt) => (
              <button
                key={modeOpt.id}
                type="button"
                onClick={() => setResponseMode(modeOpt.id)}
                aria-pressed={responseMode === modeOpt.id}
                className={`min-h-8 rounded-md px-2.5 whitespace-nowrap transition-colors duration-200 ${
                  responseMode === modeOpt.id
                    ? "bg-card text-primary font-semibold"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {modeOpt.label}
              </button>
            ))}
          </div>

          {keyStatus !== null && (
            <div className={`flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-lg border whitespace-nowrap ${
              keyStatus.configured
                ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                : "bg-amber-50 text-amber-800 border-amber-300"
            }`}>
              <Sparkles className={`w-3.5 h-3.5 ${keyStatus.configured ? "text-success-foreground" : "text-warning-foreground"}`} />
              <span>
                {keyStatus.configured
                  ? (keyStatus.provider && keyStatus.provider !== "Local Summary Mode"
                      ? `${keyStatus.provider} Active`
                      : "AI Engine Active")
                  : "Local Summary Mode"}
              </span>
            </div>
          )}

          {messages.length > 1 && (
            <button
              type="button"
              onClick={handleResetChat}
              disabled={isLoading}
              aria-label="Start a new chat"
              className="ds-button ds-button-quiet px-2.5 py-1.5 text-xs"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>New Chat</span>
            </button>
          )}
        </div>
      </header>

      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-background px-4 py-2 text-xs text-muted-foreground sm:px-5">
        <span>Grounded in recorded audit findings, CSPM checks, threat streams, alerts, and CI/CD runs.</span>
        <span className="hidden sm:inline-flex items-center gap-1 font-medium text-muted-foreground">
          <Shield className="w-3 h-3 text-primary" /> Telemetry Context Active
        </span>
      </div>

      <div role="log" aria-label="Conversation" className="min-h-0 flex-1 space-y-4 overflow-y-auto bg-background p-3 sm:p-5">
        {messages.map((msg) => (
          <div key={msg.id} className={`flex gap-2.5 sm:gap-3.5 ${msg.role === "user" ? "flex-row-reverse" : "flex-row"}`}>
            <div aria-hidden="true" className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
              msg.role === "user" ? "bg-muted text-foreground" : "bg-primary text-on-primary"
            }`}>
              {msg.role === "user" ? <User className="w-4 h-4" /> : <Bot className="w-4 h-4" />}
            </div>

            <div className={`min-w-0 max-w-[88%] rounded-xl px-3 py-3 [overflow-wrap:anywhere] sm:px-5 ${
              msg.role === "user"
                ? "rounded-tr-none bg-primary text-on-primary"
                : "rounded-tl-none border border-border bg-card text-card-foreground"
            }`}>
              <span className="sr-only">{msg.role === "user" ? "You" : "Copilot"}</span>
              {renderMessageContent(msg.content, msg.role === "user")}
              {msg.engine && (
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2.5 text-xs text-muted-foreground">
                  <span className="flex items-center gap-1.5 font-medium text-muted-foreground">
                    <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                    <span>Powered by {msg.engine}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => copyToClipboard(msg.content, Number(msg.id.replace(/\D/g, "")) || 999)}
                    className="flex min-h-6 items-center gap-1 rounded transition-colors duration-200 hover:text-foreground"
                  >
                    {copiedIndex === (Number(msg.id.replace(/\D/g, "")) || 999) ? (
                      <>
                        <Check className="w-3 h-3 text-emerald-500" />
                        <span className="text-emerald-700">Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" />
                        <span>Copy report</span>
                      </>
                    )}
                  </button>
                </div>
              )}
            </div>
          </div>
        ))}

        {isLoading && (
          <div className="flex flex-row gap-2.5 sm:gap-3.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary text-on-primary">
              <Bot className="w-4 h-4" aria-hidden="true" />
            </div>
            <div className="flex min-w-0 items-center gap-2.5 rounded-xl rounded-tl-none border border-border bg-card px-3 py-3 sm:px-5">
              <Loader2 className="w-4 h-4 shrink-0 animate-spin text-primary" aria-hidden="true" />
              <span className="text-xs font-medium text-muted-foreground">
                Correlating telemetry, attacker indicators & crafting {responseMode} remediation...
              </span>
            </div>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      <div className="px-4 py-2.5 bg-card border-t border-border flex items-center gap-2 overflow-x-auto text-xs">
        <span className="text-muted-foreground shrink-0 flex items-center gap-1 font-medium">
          <Sparkles className="w-3.5 h-3.5 text-primary" /> Playbooks:
        </span>
        {quickPrompts.map((qp, idx) => (
          <button
            key={idx}
            type="button"
            onClick={() => void sendPrompt(qp.query)}
            disabled={isLoading}
            className="ds-button ds-button-quiet shrink-0 px-3 py-1.5"
          >
            {qp.label}
          </button>
        ))}
      </div>

      <div className="p-4 bg-card border-t border-border">
        <form onSubmit={handleSubmit} className="flex items-end gap-2.5">
          <textarea
            rows={1}
            aria-label="Message to Copilot"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                if (input.trim() && !isLoading) void sendPrompt(input);
              }
            }}
            placeholder="Ask about active threats, audit observations, or draft Nginx / Terraform / WAF remediations (Shift+Enter for newline)..."
            className="ds-input min-w-0 max-h-32 flex-1 self-stretch resize-none py-2.5"
            disabled={isLoading}
          />
          <button
            type="submit"
            disabled={!input.trim() || isLoading}
            className="ds-button ds-button-primary shrink-0"
          >
            <Send className="w-4 h-4" aria-hidden="true" />
            <span>Send</span>
          </button>
        </form>
      </div>
    </div>
  );
}
