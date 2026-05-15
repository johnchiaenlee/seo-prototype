import { supabase } from "@/lib/supabase";
import { NextRequest } from "next/server";

export async function GET(request: NextRequest) {
  const runId = request.nextUrl.searchParams.get("id");

  if (runId) {
    const { data: run, error } = await supabase
      .from("pipeline_runs")
      .select("*")
      .eq("id", runId)
      .single();

    if (error) return Response.json({ error: error.message }, { status: 404 });

    const { data: stages } = await supabase
      .from("stage_results")
      .select("*")
      .eq("run_id", runId)
      .order("created_at", { ascending: true });

    const { data: articles } = await supabase
      .from("articles")
      .select("*")
      .eq("run_id", runId);

    return Response.json({ ...run, stage_results: stages ?? [], articles: articles ?? [] });
  }

  const { data: runs, error } = await supabase
    .from("pipeline_runs")
    .select("id, topic, status, current_stage, created_at, completed_at")
    .order("created_at", { ascending: false })
    .limit(50);

  if (error) return Response.json({ error: error.message }, { status: 500 });
  return Response.json(runs);
}
