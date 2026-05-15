"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

interface Run {
  id: string;
  topic: string;
  status: string;
  current_stage: string | null;
  created_at: string;
  completed_at: string | null;
}

const STATUS_STYLES: Record<string, { dot: string; text: string }> = {
  running: { dot: "bg-blue-500 animate-pulse", text: "text-blue-400" },
  completed: { dot: "bg-emerald-500", text: "text-emerald-400" },
  failed: { dot: "bg-red-500", text: "text-red-400" },
};

export default function HistoryPage() {
  const [runs, setRuns] = useState<Run[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/runs")
      .then((r) => r.json())
      .then((data) => {
        setRuns(Array.isArray(data) ? data : []);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  return (
    <div className="flex flex-col h-full" style={{ background: "#212121" }}>
      {/* Header */}
      <header className="flex items-center justify-between px-4 py-3 border-b border-[#383838]">
        <div className="flex items-center gap-3">
          <Link href="/" className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-[#10a37f] flex items-center justify-center">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 20V10" /><path d="M18 20V4" /><path d="M6 20v-4" />
              </svg>
            </div>
            <h1 className="text-sm font-semibold text-[#ececec]">SEO Article Generator</h1>
          </Link>
          <span className="text-[#8e8e8e]">/</span>
          <span className="text-sm text-[#8e8e8e]">History</span>
        </div>
        <Link
          href="/"
          className="text-xs text-[#10a37f] hover:text-[#0d8a6a] transition-colors"
        >
          + New Topic
        </Link>
      </header>

      {/* Content */}
      <div className="flex-1 overflow-y-auto">
        <div className="max-w-3xl mx-auto px-4 py-8">
          <h2 className="text-lg font-semibold text-[#ececec] mb-1">Pipeline History</h2>
          <p className="text-sm text-[#8e8e8e] mb-6">All your past SEO article generation runs.</p>

          {loading ? (
            <div className="text-sm text-[#8e8e8e]">Loading...</div>
          ) : runs.length === 0 ? (
            <div className="rounded-xl border border-[#383838] bg-[#171717] p-8 text-center">
              <p className="text-sm text-[#8e8e8e] mb-3">No pipeline runs yet.</p>
              <Link href="/" className="text-sm text-[#10a37f] hover:text-[#0d8a6a] transition-colors">
                Generate your first article →
              </Link>
            </div>
          ) : (
            <div className="space-y-2">
              {runs.map((run) => {
                const style = STATUS_STYLES[run.status] ?? STATUS_STYLES.running;
                const date = new Date(run.created_at);
                const elapsed = run.completed_at
                  ? Math.round((new Date(run.completed_at).getTime() - date.getTime()) / 1000)
                  : null;

                return (
                  <Link
                    key={run.id}
                    href={`/?run=${run.id}`}
                    className="block rounded-lg border border-[#383838] bg-[#171717] hover:border-[#555] transition-colors p-4"
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-sm font-medium text-[#ececec]">{run.topic}</span>
                      <div className="flex items-center gap-2">
                        <span className={`w-2 h-2 rounded-full ${style.dot}`} />
                        <span className={`text-xs capitalize ${style.text}`}>{run.status}</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 text-[10px] text-[#8e8e8e]">
                      <span>{date.toLocaleDateString()} {date.toLocaleTimeString()}</span>
                      {elapsed !== null && <span>{elapsed}s</span>}
                      {run.current_stage && run.status === "running" && (
                        <span className="text-blue-400">{run.current_stage}</span>
                      )}
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
