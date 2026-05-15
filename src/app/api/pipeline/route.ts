import { callLLM } from "@/lib/openai";
import { getPrompt, buildUserPrompt } from "@/lib/prompts";
import { supabase } from "@/lib/supabase";

function safeParse<T>(raw: string, stageName: string): T {
  let text = raw.trim();
  const fenceStart = text.indexOf("```");
  if (fenceStart !== -1) {
    const afterFence = text.indexOf("\n", fenceStart);
    const fenceEnd = text.lastIndexOf("```");
    if (afterFence !== -1 && fenceEnd > afterFence) {
      text = text.slice(afterFence + 1, fenceEnd).trim();
    }
  }
  try {
    return JSON.parse(text) as T;
  } catch (err) {
    throw new Error(
      `${stageName}: LLM returned invalid JSON. ${err instanceof Error ? err.message : String(err)}. Preview: ${text.slice(0, 300)}`
    );
  }
}

export async function POST(request: Request) {
  const body = await request.json();
  const topic = body.topic?.trim();

  if (!topic) {
    return Response.json({ error: "Topic is required" }, { status: 400 });
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      function send(event: string, data: unknown) {
        controller.enqueue(
          encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
        );
      }

      let runId: string | null = null;

      try {
        // Create pipeline run in Supabase
        const { data: run, error: runError } = await supabase
          .from("pipeline_runs")
          .insert({ topic, status: "running", current_stage: "keyword-expand" })
          .select("id")
          .single();

        if (runError) throw new Error(`DB error: ${runError.message}`);
        runId = run.id;
        send("run", { id: runId });

        // ── Stage 1: Keyword Expand ──
        send("stage", { stage: "keyword-expand", status: "running", message: "Researching and expanding keywords..." });
        const expandStart = Date.now();

        const expandRaw = await callLLM(
          "keyword-expand",
          getPrompt("keyword-expand"),
          buildUserPrompt({ topic })
        );
        const expandResult = safeParse<{
          topic: string;
          keywords: { keyword: string; intent_tag: string; cluster_id: string; strategic_layer: string; estimated_difficulty: string }[];
          clusters: { cluster_id: string; label: string; layer: string; keywords: string[]; hub_description: string }[];
          intent_matrix: { entities: string[]; actions: string[]; problems: string[]; coverage_pct: number };
          expansion_notes: string;
        }>(expandRaw, "keyword-expand");

        await supabase.from("stage_results").insert({
          run_id: runId,
          stage_name: "keyword-expand",
          status: "completed",
          output: expandResult,
          duration_ms: Date.now() - expandStart,
        });
        await supabase.from("pipeline_runs").update({ current_stage: "topic-graph" }).eq("id", runId);

        send("stage", { stage: "keyword-expand", status: "completed", message: `Expanded to ${expandResult.keywords.length} keywords across ${expandResult.clusters.length} clusters` });
        send("result", { stage: "keyword-expand", data: expandResult });

        // ── Stage 2: Topic Graph ──
        send("stage", { stage: "topic-graph", status: "running", message: "Building topic graph..." });
        const graphStart = Date.now();

        const graphRaw = await callLLM(
          "topic-graph",
          getPrompt("topic-graph"),
          buildUserPrompt({
            topic: expandResult.topic,
            keywords: expandResult.keywords,
            clusters: expandResult.clusters,
          })
        );
        const graphResult = safeParse<{
          topic: string;
          nodes: {
            intent_id: string;
            intent: string;
            intent_cluster: string;
            primary_keyword: { keyword: string; estimated_difficulty: string };
            secondary_keywords: string[];
            strategic_layer: string;
            content_type: string;
            priority_score: number;
            parent_pillar: string | null;
            sibling_intents: string[];
            cross_cluster_links: string[];
          }[];
        }>(graphRaw, "topic-graph");

        await supabase.from("stage_results").insert({
          run_id: runId,
          stage_name: "topic-graph",
          status: "completed",
          output: graphResult,
          duration_ms: Date.now() - graphStart,
        });
        await supabase.from("pipeline_runs").update({ current_stage: "content-planner" }).eq("id", runId);

        send("stage", { stage: "topic-graph", status: "completed", message: `Built graph with ${graphResult.nodes.length} intent nodes` });
        send("result", { stage: "topic-graph", data: graphResult });

        // ── Stage 3: Content Planner ──
        send("stage", { stage: "content-planner", status: "running", message: "Planning article briefs..." });
        const planStart = Date.now();

        const planRaw = await callLLM(
          "content-planner",
          getPrompt("content-planner"),
          buildUserPrompt({
            topic: graphResult.topic,
            nodes: graphResult.nodes,
          })
        );
        const planResult = safeParse<{
          articles: {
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
          }[];
          priority_sequence: string[];
          total_articles: number;
        }>(planRaw, "content-planner");

        await supabase.from("stage_results").insert({
          run_id: runId,
          stage_name: "content-planner",
          status: "completed",
          output: planResult,
          duration_ms: Date.now() - planStart,
        });
        await supabase.from("pipeline_runs").update({ current_stage: "writer" }).eq("id", runId);

        send("stage", { stage: "content-planner", status: "completed", message: `Planned ${planResult.total_articles} articles` });
        send("result", { stage: "content-planner", data: planResult });

        // ── Stage 4: Writer (one article) ──
        const topArticleId = planResult.priority_sequence[0];
        const topBrief = planResult.articles.find((a) => a.article_id === topArticleId) ?? planResult.articles[0];

        send("stage", { stage: "writer", status: "running", message: `Writing article: "${topBrief.title}"...` });
        const writeStart = Date.now();

        const writeRaw = await callLLM(
          "writer",
          getPrompt("writer"),
          buildUserPrompt({ brief: topBrief, version: 1 })
        );
        const writeResult = safeParse<{
          article_id: string;
          title: string;
          content: string;
          word_count: number;
          metadata: { primary_keyword: string; secondary_keywords: string[]; meta_title: string; meta_description: string };
        }>(writeRaw, "writer");

        await supabase.from("stage_results").insert({
          run_id: runId,
          stage_name: "writer",
          status: "completed",
          output: { word_count: writeResult.word_count },
          duration_ms: Date.now() - writeStart,
        });

        await supabase.from("articles").insert({
          run_id: runId,
          article_id_local: writeResult.article_id,
          title: writeResult.title,
          content: writeResult.content,
          word_count: writeResult.word_count,
          metadata: writeResult.metadata,
        });

        await supabase.from("pipeline_runs").update({
          status: "completed",
          current_stage: null,
          completed_at: new Date().toISOString(),
        }).eq("id", runId);

        send("stage", { stage: "writer", status: "completed", message: `Article written: ${writeResult.word_count} words` });
        send("result", { stage: "writer", data: writeResult });

        send("done", {
          runId,
          message: "Pipeline complete!",
          total_articles_planned: planResult.total_articles,
          article_written: 1,
        });
      } catch (err) {
        if (runId) {
          await supabase.from("pipeline_runs").update({
            status: "failed",
            completed_at: new Date().toISOString(),
          }).eq("id", runId);
        }
        send("error", {
          message: err instanceof Error ? err.message : "An unexpected error occurred",
        });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    },
  });
}
