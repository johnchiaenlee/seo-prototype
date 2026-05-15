"use client";

import { useState, useRef, useEffect, lazy, Suspense } from "react";
import ReactMarkdown from "react-markdown";

const TopicGraph = lazy(() => import("@/components/TopicGraph"));

// ────────────────────────── Types ──────────────────────────

interface StageUpdate {
  stage: string;
  status: "running" | "completed";
  message: string;
}

interface KeywordData {
  topic: string;
  keywords: { keyword: string; intent_tag: string; cluster_id: string; strategic_layer: string; estimated_difficulty: string }[];
  clusters: { cluster_id: string; label: string; layer: string; keywords: string[]; hub_description: string }[];
  intent_matrix: { entities: string[]; actions: string[]; problems: string[]; coverage_pct: number };
  expansion_notes: string;
}

interface GraphNode {
  intent_id: string;
  intent: string;
  intent_cluster: string;
  primary_keyword: { keyword: string; estimated_difficulty?: string };
  secondary_keywords: string[];
  strategic_layer: string;
  content_type: string;
  priority_score: number;
  parent_pillar: string | null;
  sibling_intents: string[];
  cross_cluster_links: string[];
}

interface ArticleBrief {
  article_id: string;
  title: string;
  article_type: string;
  primary_keyword: string;
  secondary_keywords: string[];
  intent: string;
  strategic_layer: string;
  content_type: string;
  outline: { h1: string; sections: { heading: string; subsections: string[]; word_count_target: number }[] };
  competitive_gaps: { topic: string; priority: string; reason: string }[];
  style_directive: { tone: string; key_principles: string[] };
  internal_link_targets: { target_article_id: string; anchor_suggestion: string }[];
  defensibility_score: number;
  estimated_word_count: number;
}

interface ContentPlan {
  articles: ArticleBrief[];
  priority_sequence: string[];
  total_articles: number;
}

interface WrittenArticle {
  article_id: string;
  title: string;
  content: string;
  word_count: number;
  metadata: { primary_keyword: string; secondary_keywords: string[]; meta_title: string; meta_description: string };
}

type ChatMessage =
  | { role: "user"; content: string }
  | { role: "assistant"; type: "text"; content: string }
  | { role: "assistant"; type: "stage"; data: StageUpdate }
  | { role: "assistant"; type: "keywords"; data: KeywordData }
  | { role: "assistant"; type: "graph"; data: { nodes: GraphNode[] } }
  | { role: "assistant"; type: "plan"; data: ContentPlan }
  | { role: "assistant"; type: "article"; data: WrittenArticle }
  | { role: "assistant"; type: "done"; data: { message: string; total_articles_planned: number; article_written: number } }
  | { role: "assistant"; type: "error"; content: string };

const STAGE_LABELS: Record<string, string> = {
  "keyword-expand": "Keyword Research",
  "topic-graph": "Topic Graph",
  "content-planner": "Content Planning",
  writer: "Article Writing",
};

const STAGE_ORDER = ["keyword-expand", "topic-graph", "content-planner", "writer"];

// ────────────────────────── Subcomponents ──────────────────────────

function StageProgress({ stages }: { stages: Record<string, "pending" | "running" | "completed"> }) {
  return (
    <div className="flex items-center gap-1 py-3">
      {STAGE_ORDER.map((stage, i) => {
        const status = stages[stage] ?? "pending";
        return (
          <div key={stage} className="flex items-center gap-1 flex-1">
            <div className="flex-1">
              <div
                className={`h-1.5 rounded-full transition-all duration-700 ${
                  status === "completed"
                    ? "bg-[#10a37f]"
                    : status === "running"
                    ? "bg-[#10a37f] animate-soft-pulse"
                    : "bg-[#383838]"
                }`}
              />
              <span className="block mt-1.5 text-[10px] text-[#8e8e8e] truncate">
                {STAGE_LABELS[stage]}
              </span>
            </div>
            {i < STAGE_ORDER.length - 1 && <div className="w-1 shrink-0" />}
          </div>
        );
      })}
    </div>
  );
}

function KeywordChips({ data }: { data: KeywordData }) {
  const [expanded, setExpanded] = useState(false);
  const shown = expanded ? data.keywords : data.keywords.slice(0, 12);

  return (
    <div className="space-y-3">
      <p className="text-sm text-[#b4b4b4]">{data.expansion_notes}</p>
      <div className="flex items-center gap-2 text-xs text-[#8e8e8e]">
        <span>{data.keywords.length} keywords</span>
        <span>|</span>
        <span>{data.clusters.length} clusters</span>
        <span>|</span>
        <span>{data.intent_matrix.coverage_pct}% intent coverage</span>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {shown.map((kw) => (
          <span
            key={kw.keyword}
            className="text-[11px] px-2 py-1 rounded-md border"
            style={{
              background: kw.strategic_layer === "L1_Pillar" ? "#1e3a5f" : kw.strategic_layer === "L2_Support" ? "#1a3a2a" : "#3b2f1a",
              borderColor: kw.strategic_layer === "L1_Pillar" ? "#3b82f6" : kw.strategic_layer === "L2_Support" ? "#22c55e" : "#f59e0b",
              color: kw.strategic_layer === "L1_Pillar" ? "#93c5fd" : kw.strategic_layer === "L2_Support" ? "#86efac" : "#fcd34d",
            }}
          >
            {kw.keyword}
          </span>
        ))}
      </div>
      {data.keywords.length > 12 && (
        <button
          onClick={() => setExpanded(!expanded)}
          className="text-xs text-[#10a37f] hover:text-[#0d8a6a] transition-colors"
        >
          {expanded ? "Show less" : `Show all ${data.keywords.length} keywords`}
        </button>
      )}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 mt-2">
        {data.clusters.map((c) => (
          <div key={c.cluster_id} className="rounded-lg border border-[#383838] bg-[#171717] p-3">
            <div className="text-xs font-semibold text-[#ececec] mb-1">{c.label}</div>
            <div className="text-[10px] text-[#8e8e8e] mb-2">{c.layer.replace("_", " ")}</div>
            <div className="text-[10px] text-[#b4b4b4] line-clamp-2">{c.hub_description}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

function ArticlePlanCards({ data }: { data: ContentPlan }) {
  const [selected, setSelected] = useState<string | null>(null);
  const brief = data.articles.find((a) => a.article_id === selected);

  return (
    <div className="space-y-3">
      <div className="text-sm text-[#b4b4b4]">
        {data.total_articles} articles planned. The #1 priority article will be written as a prototype.
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {data.articles.map((a, i) => (
          <button
            key={a.article_id}
            onClick={() => setSelected(selected === a.article_id ? null : a.article_id)}
            className={`text-left rounded-lg p-3 transition-all ${
              i === 0 ? "ring-1 ring-[#10a37f]" : ""
            } ${
              selected === a.article_id
                ? "bg-[#2f2f2f] border border-[#555]"
                : "bg-[#171717] border border-[#383838] hover:border-[#555]"
            }`}
          >
            <div className="flex items-center gap-2 mb-1">
              {i === 0 && (
                <span className="text-[9px] bg-[#10a37f] text-white px-1.5 py-0.5 rounded font-medium">
                  WRITING
                </span>
              )}
              <span className="text-[10px] text-[#8e8e8e] font-mono">{a.article_id}</span>
              <span className="text-[10px] text-[#8e8e8e] ml-auto">
                ~{a.estimated_word_count} words
              </span>
            </div>
            <div className="text-sm text-[#ececec] font-medium">{a.title}</div>
            <div className="text-[10px] text-[#8e8e8e] mt-1">
              {a.content_type} | {a.strategic_layer.replace("_", " ")} | Defensibility: {a.defensibility_score}/5
            </div>
          </button>
        ))}
      </div>

      {brief && (
        <div className="rounded-lg border border-[#383838] bg-[#171717] p-4 space-y-3">
          <h4 className="text-sm font-semibold text-[#ececec]">{brief.title}</h4>
          <div className="text-xs text-[#b4b4b4]">
            <strong className="text-[#ececec]">H1:</strong> {brief.outline.h1}
          </div>
          <div className="space-y-1">
            {brief.outline.sections.map((s, i) => (
              <div key={i} className="text-xs text-[#8e8e8e]">
                <span className="text-[#b4b4b4]">H2: {s.heading}</span>
                <span className="ml-2">({s.word_count_target} words)</span>
                {s.subsections.length > 0 && (
                  <div className="ml-4 mt-0.5">
                    {s.subsections.map((sub, j) => (
                      <div key={j} className="text-[10px]">H3: {sub}</div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
          {brief.competitive_gaps.length > 0 && (
            <div>
              <div className="text-[10px] font-semibold text-[#ececec] mb-1">Competitive Gaps</div>
              {brief.competitive_gaps.map((g, i) => (
                <div key={i} className="text-[10px] text-[#8e8e8e]">
                  <span className={g.priority === "must_fill" ? "text-red-400" : g.priority === "should_fill" ? "text-amber-400" : "text-[#8e8e8e]"}>
                    [{g.priority}]
                  </span>{" "}
                  {g.topic}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function WrittenArticleView({ data }: { data: WrittenArticle }) {
  const [view, setView] = useState<"preview" | "markdown">("preview");

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-3">
        <div className="flex rounded-lg border border-[#383838] overflow-hidden">
          <button
            onClick={() => setView("preview")}
            className={`px-3 py-1 text-xs font-medium transition-colors ${
              view === "preview" ? "bg-[#383838] text-[#ececec]" : "text-[#8e8e8e] hover:text-[#b4b4b4]"
            }`}
          >
            Preview
          </button>
          <button
            onClick={() => setView("markdown")}
            className={`px-3 py-1 text-xs font-medium transition-colors ${
              view === "markdown" ? "bg-[#383838] text-[#ececec]" : "text-[#8e8e8e] hover:text-[#b4b4b4]"
            }`}
          >
            Markdown
          </button>
        </div>
        <span className="text-xs text-[#8e8e8e]">{data.word_count} words</span>
      </div>

      {data.metadata && (
        <div className="rounded-lg border border-[#383838] bg-[#171717] p-3 space-y-1">
          <div className="text-[10px] font-semibold text-[#8e8e8e] uppercase">SEO Metadata</div>
          <div className="text-xs text-[#ececec]">{data.metadata.meta_title}</div>
          <div className="text-xs text-[#b4b4b4]">{data.metadata.meta_description}</div>
        </div>
      )}

      {view === "preview" ? (
        <div className="article-content rounded-lg border border-[#383838] bg-[#171717] p-5 max-h-[600px] overflow-y-auto">
          <ReactMarkdown>{data.content}</ReactMarkdown>
        </div>
      ) : (
        <pre className="rounded-lg border border-[#383838] bg-[#171717] p-4 text-xs text-[#b4b4b4] overflow-x-auto max-h-[600px] overflow-y-auto whitespace-pre-wrap font-mono">
          {data.content}
        </pre>
      )}
    </div>
  );
}

// ────────────────────────── Main Page ──────────────────────────

export default function Home() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [running, setRunning] = useState(false);
  const [stages, setStages] = useState<Record<string, "pending" | "running" | "completed">>({});
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const topic = input.trim();
    if (!topic || running) return;

    setInput("");
    setRunning(true);
    setStages({});

    setMessages((prev) => [
      ...prev,
      { role: "user", content: topic },
      { role: "assistant", type: "text", content: `Starting SEO pipeline for **"${topic}"**...` },
    ]);

    try {
      const res = await fetch("/api/pipeline", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topic }),
      });

      if (!res.ok) {
        throw new Error(`Server error: ${res.status}`);
      }

      const reader = res.body!.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";

        let eventType = "";
        for (const line of lines) {
          if (line.startsWith("event: ")) {
            eventType = line.slice(7);
          } else if (line.startsWith("data: ") && eventType) {
            try {
              const data = JSON.parse(line.slice(6));
              handleSSEEvent(eventType, data);
            } catch {
              // skip malformed JSON
            }
            eventType = "";
          }
        }
      }
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        { role: "assistant", type: "error", content: err instanceof Error ? err.message : "Something went wrong" },
      ]);
    } finally {
      setRunning(false);
    }
  }

  function handleSSEEvent(event: string, data: unknown) {
    const d = data as Record<string, unknown>;

    switch (event) {
      case "stage": {
        const update = d as unknown as StageUpdate;
        setStages((prev) => ({ ...prev, [update.stage]: update.status }));
        setMessages((prev) => [...prev, { role: "assistant", type: "stage", data: update }]);
        break;
      }
      case "result": {
        const stage = d.stage as string;
        const payload = d.data as Record<string, unknown>;

        if (stage === "keyword-expand") {
          setMessages((prev) => [...prev, { role: "assistant", type: "keywords", data: payload as unknown as KeywordData }]);
        } else if (stage === "topic-graph") {
          setMessages((prev) => [...prev, { role: "assistant", type: "graph", data: payload as unknown as { nodes: GraphNode[] } }]);
        } else if (stage === "content-planner") {
          setMessages((prev) => [...prev, { role: "assistant", type: "plan", data: payload as unknown as ContentPlan }]);
        } else if (stage === "writer") {
          setMessages((prev) => [...prev, { role: "assistant", type: "article", data: payload as unknown as WrittenArticle }]);
        }
        break;
      }
      case "done": {
        setMessages((prev) => [...prev, { role: "assistant", type: "done", data: d as unknown as { message: string; total_articles_planned: number; article_written: number } }]);
        break;
      }
      case "error": {
        setMessages((prev) => [...prev, { role: "assistant", type: "error", content: (d.message as string) ?? "Unknown error" }]);
        break;
      }
    }
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSubmit(e);
    }
  }

  const hasStages = Object.keys(stages).length > 0;

  return (
    <div className="flex h-full flex-col" style={{ background: "#212121" }}>
      {/* Header */}
      <header className="flex items-center justify-between px-4 py-3 border-b border-[#383838]">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-[#10a37f] flex items-center justify-center">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 20V10" /><path d="M18 20V4" /><path d="M6 20v-4" />
            </svg>
          </div>
          <h1 className="text-sm font-semibold text-[#ececec]">SEO Article Generator</h1>
        </div>
        <div className="flex items-center gap-3">
          <a href="/history" className="text-xs text-[#8e8e8e] hover:text-[#ececec] transition-colors">
            History
          </a>
          <span className="text-[10px] text-[#8e8e8e] px-2 py-1 rounded-md border border-[#383838]">
            Prototype v0.1
          </span>
        </div>
      </header>

      {/* Messages area */}
      <div className="flex-1 overflow-y-auto">
        <div className="max-w-3xl mx-auto px-4 py-6 space-y-6">
          {/* Welcome message when empty */}
          {messages.length === 0 && (
            <div className="flex flex-col items-center justify-center min-h-[50vh] text-center">
              <div className="w-12 h-12 rounded-xl bg-[#10a37f] flex items-center justify-center mb-4">
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 20V10" /><path d="M18 20V4" /><path d="M6 20v-4" />
                </svg>
              </div>
              <h2 className="text-xl font-semibold text-[#ececec] mb-2">
                SEO Article Generator
              </h2>
              <p className="text-sm text-[#8e8e8e] max-w-md mb-6">
                Enter any topic and I&apos;ll research keywords, build a topic graph, plan articles, and write one optimized article for you.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 w-full max-w-lg">
                {["Remote work productivity", "Sustainable fashion brands", "Home coffee brewing"].map((example) => (
                  <button
                    key={example}
                    onClick={() => { setInput(example); inputRef.current?.focus(); }}
                    className="text-left text-xs text-[#b4b4b4] px-3 py-2.5 rounded-xl border border-[#383838] hover:border-[#555] hover:bg-[#2f2f2f] transition-all"
                  >
                    {example}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Progress bar */}
          {hasStages && <StageProgress stages={stages} />}

          {/* Chat messages */}
          {messages.map((msg, i) => {
            if (msg.role === "user") {
              return (
                <div key={i} className="flex justify-end">
                  <div className="bg-[#2f2f2f] rounded-2xl rounded-br-md px-4 py-2.5 max-w-md">
                    <p className="text-sm text-[#ececec]">{msg.content}</p>
                  </div>
                </div>
              );
            }

            if (msg.type === "stage") {
              const s = msg.data;
              if (s.status === "running") {
                return (
                  <div key={i} className="flex items-center gap-2 py-1">
                    <div className="w-2 h-2 rounded-full bg-[#10a37f] animate-soft-pulse" />
                    <span className="text-xs text-[#8e8e8e]">{s.message}</span>
                  </div>
                );
              }
              return (
                <div key={i} className="flex items-center gap-2 py-1">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#10a37f" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <polyline points="20 6 9 17 4 12" />
                  </svg>
                  <span className="text-xs text-[#b4b4b4]">{s.message}</span>
                </div>
              );
            }

            if (msg.type === "text") {
              return (
                <div key={i} className="text-sm text-[#b4b4b4]">
                  <ReactMarkdown>{msg.content}</ReactMarkdown>
                </div>
              );
            }

            if (msg.type === "keywords") {
              return (
                <div key={i} className="rounded-xl border border-[#383838] bg-[#212121] p-4">
                  <h3 className="text-xs font-semibold text-[#8e8e8e] uppercase tracking-wider mb-3">
                    Keyword Research
                  </h3>
                  <KeywordChips data={msg.data} />
                </div>
              );
            }

            if (msg.type === "graph") {
              return (
                <div key={i} className="rounded-xl border border-[#383838] bg-[#212121] p-4">
                  <h3 className="text-xs font-semibold text-[#8e8e8e] uppercase tracking-wider mb-3">
                    Topic Graph
                    <span className="ml-2 font-normal">{msg.data.nodes.length} nodes</span>
                  </h3>
                  <Suspense
                    fallback={
                      <div className="w-full h-[450px] rounded-xl border border-[#383838] bg-[#171717] flex items-center justify-center text-[#8e8e8e] text-sm">
                        Loading graph...
                      </div>
                    }
                  >
                    <TopicGraph nodes={msg.data.nodes} />
                  </Suspense>
                  <div className="flex gap-4 mt-3">
                    {[
                      { label: "Pillar", color: "#3b82f6" },
                      { label: "Support", color: "#22c55e" },
                      { label: "Tool", color: "#f59e0b" },
                    ].map((l) => (
                      <div key={l.label} className="flex items-center gap-1.5">
                        <div className="w-2.5 h-2.5 rounded-sm" style={{ background: l.color }} />
                        <span className="text-[10px] text-[#8e8e8e]">{l.label}</span>
                      </div>
                    ))}
                  </div>
                </div>
              );
            }

            if (msg.type === "plan") {
              return (
                <div key={i} className="rounded-xl border border-[#383838] bg-[#212121] p-4">
                  <h3 className="text-xs font-semibold text-[#8e8e8e] uppercase tracking-wider mb-3">
                    Article Plan
                  </h3>
                  <ArticlePlanCards data={msg.data} />
                </div>
              );
            }

            if (msg.type === "article") {
              return (
                <div key={i} className="rounded-xl border border-[#383838] bg-[#212121] p-4">
                  <h3 className="text-xs font-semibold text-[#8e8e8e] uppercase tracking-wider mb-3">
                    Written Article
                  </h3>
                  <WrittenArticleView data={msg.data} />
                </div>
              );
            }

            if (msg.type === "done") {
              return (
                <div key={i} className="rounded-xl border border-[#10a37f]/30 bg-[#10a37f]/5 p-5 space-y-3">
                  <div className="flex items-center gap-2">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#10a37f" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" /><polyline points="22 4 12 14.01 9 11.01" />
                    </svg>
                    <span className="text-sm font-semibold text-[#10a37f]">Pipeline Complete</span>
                  </div>
                  <p className="text-sm text-[#b4b4b4]">
                    {msg.data.total_articles_planned} articles planned, {msg.data.article_written} written as prototype.
                  </p>
                  <div className="rounded-lg bg-[#171717] border border-[#383838] p-4">
                    <p className="text-sm text-[#ececec] font-medium mb-1">
                      Want the full {msg.data.total_articles_planned}-article pipeline?
                    </p>
                    <p className="text-xs text-[#8e8e8e]">
                      This prototype writes one article. For the complete multi-article generation pipeline with SERP validation, quality gates, and revision loops, contact <a href="mailto:john.chiaenlee@gmail.com" className="text-[#10a37f] underline hover:text-[#0d8a6a]">john.chiaenlee@gmail.com</a> for the full version.
                    </p>
                  </div>
                </div>
              );
            }

            if (msg.type === "error") {
              return (
                <div key={i} className="rounded-xl border border-red-500/30 bg-red-500/5 px-4 py-3">
                  <p className="text-sm text-red-400">{msg.content}</p>
                </div>
              );
            }

            return null;
          })}

          <div ref={messagesEndRef} />
        </div>
      </div>

      {/* Input area */}
      <div className="border-t border-[#383838] px-4 py-3">
        <form onSubmit={handleSubmit} className="max-w-3xl mx-auto">
          <div className="relative rounded-xl border border-[#383838] bg-[#2f2f2f] focus-within:border-[#555] transition-colors">
            <textarea
              ref={inputRef}
              rows={1}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Enter a topic to generate an SEO article..."
              disabled={running}
              className="w-full bg-transparent px-4 py-3 pr-12 text-sm text-[#ececec] placeholder-[#8e8e8e] resize-none outline-none disabled:opacity-50"
              style={{ minHeight: 44, maxHeight: 120 }}
            />
            <button
              type="submit"
              disabled={running || !input.trim()}
              className="absolute right-2 bottom-2 w-8 h-8 rounded-lg bg-[#10a37f] hover:bg-[#0d8a6a] disabled:bg-[#383838] disabled:cursor-not-allowed flex items-center justify-center transition-colors"
            >
              {running ? (
                <svg className="animate-spin" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.5">
                  <path d="M12 2v4m0 12v4m-8-10h4m12 0h4m-2.93-7.07l-2.83 2.83m-8.48 8.48l-2.83 2.83m0-14.14l2.83 2.83m8.48 8.48l2.83 2.83" />
                </svg>
              ) : (
                <svg width="16" height="16" viewBox="0 0 24 24" fill="white">
                  <path d="M7 11L12 6L17 11M12 18V7" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              )}
            </button>
          </div>
          <p className="text-center text-[10px] text-[#8e8e8e] mt-2">
            Powered by GPT-4o. This is a prototype for academic purposes.
          </p>
        </form>
      </div>
    </div>
  );
}
