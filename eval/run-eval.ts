#!/usr/bin/env tsx
/**
 * SEO Prototype Eval Runner
 *
 * Runs the pipeline stages against golden standards and evaluates with
 * structural checks + LLM-as-a-Judge scoring.
 *
 * Usage:
 *   npx tsx eval/run-eval.ts                     # Full eval (structural + judge)
 *   npx tsx eval/run-eval.ts --quick              # Structural checks only
 *   npx tsx eval/run-eval.ts --topic topic-1-remote-work
 *   npx tsx eval/run-eval.ts --stage keyword-expand
 */

import { readFileSync, writeFileSync, readdirSync, existsSync, mkdirSync } from "fs";
import { join, resolve } from "path";
import { runAllStructuralChecks, type CheckResult } from "./structural-checks";
import { buildJudgePrompt, parseJudgeResponse, type JudgeVerdict } from "./judge-prompt";

const EVAL_DIR = resolve(__dirname);
const GOLDEN_DIR = join(EVAL_DIR, "golden");
const RESULTS_DIR = join(EVAL_DIR, "results");

const STAGES = ["keyword-expand", "topic-graph", "content-planner", "writer"] as const;

interface EvalCaseResult {
  topic_id: string;
  stage: string;
  structural_checks: CheckResult[];
  structural_pass: boolean;
  judge_verdict: JudgeVerdict | null;
  timestamp: string;
}

interface EvalReport {
  run_id: string;
  timestamp: string;
  mode: string;
  results: EvalCaseResult[];
  summary: {
    total_cases: number;
    structural_pass: number;
    structural_fail: number;
    judge_pass: number;
    judge_fail: number;
    judge_skipped: number;
    critical_failures: string[];
  };
}

function parseArgs(): { topic?: string; stage?: string; quick: boolean } {
  const args = process.argv.slice(2);
  let topic: string | undefined;
  let stage: string | undefined;
  let quick = false;

  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--topic" && args[i + 1]) topic = args[++i];
    else if (args[i] === "--stage" && args[i + 1]) stage = args[++i];
    else if (args[i] === "--quick") quick = true;
  }
  return { topic, stage, quick };
}

function discoverTopics(): string[] {
  return readdirSync(GOLDEN_DIR, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name);
}

function loadJSON(path: string): unknown | null {
  if (!existsSync(path)) return null;
  return JSON.parse(readFileSync(path, "utf-8"));
}

async function callLLMForEval(
  systemPrompt: string,
  userPrompt: string,
  temperature: number = 0.2
): Promise<string> {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) throw new Error("OPENAI_API_KEY not set");

  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: "gpt-4o",
      temperature,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
    }),
  });

  if (!response.ok) {
    const err = await response.text();
    throw new Error(`OpenAI API error: ${response.status} ${err}`);
  }

  const data = (await response.json()) as {
    choices: { message: { content: string } }[];
    usage?: { prompt_tokens: number; completion_tokens: number };
  };

  if (data.usage) {
    const cost =
      (data.usage.prompt_tokens / 1_000_000) * 2.5 +
      (data.usage.completion_tokens / 1_000_000) * 10;
    console.log(`    LLM: ${data.usage.prompt_tokens} in / ${data.usage.completion_tokens} out ≈ $${cost.toFixed(4)}`);
  }

  return data.choices[0].message.content;
}

async function runPipelineStage(stage: string, input: unknown): Promise<unknown> {
  const promptsPath = resolve(__dirname, "../src/lib/prompts.ts");
  const promptsModule = await import(promptsPath);
  const systemPrompt = promptsModule.getPrompt(stage);
  const userPrompt = promptsModule.buildUserPrompt(input);

  const raw = await callLLMForEval(systemPrompt, userPrompt, 0.3);

  let text = raw.trim();
  const fenceStart = text.indexOf("```");
  if (fenceStart !== -1) {
    const afterFence = text.indexOf("\n", fenceStart);
    const fenceEnd = text.lastIndexOf("```");
    if (afterFence !== -1 && fenceEnd > afterFence) {
      text = text.slice(afterFence + 1, fenceEnd).trim();
    }
  }
  const jsonMatch = text.match(/\{[\s\S]*\}/);
  if (!jsonMatch) throw new Error(`Stage ${stage} returned non-JSON: ${text.slice(0, 200)}`);
  return JSON.parse(jsonMatch[0]);
}

function buildStageInput(topicId: string, stage: string, input: Record<string, unknown>): unknown | null {
  if (stage === "keyword-expand") {
    return { topic: input.topic };
  } else if (stage === "topic-graph") {
    const gold = loadJSON(join(GOLDEN_DIR, topicId, "keyword-expand.gold.json")) as Record<string, unknown> | null;
    if (!gold) return null;
    return { topic: input.topic, keywords: gold.keywords, clusters: gold.clusters };
  } else if (stage === "content-planner") {
    const gold = loadJSON(join(GOLDEN_DIR, topicId, "topic-graph.gold.json")) as Record<string, unknown> | null;
    if (!gold) return null;
    return { topic: input.topic, nodes: gold.nodes };
  } else if (stage === "writer") {
    const gold = loadJSON(join(GOLDEN_DIR, topicId, "content-planner.gold.json")) as { articles?: unknown[]; priority_sequence?: string[] } | null;
    if (!gold || !gold.articles?.length) return null;
    const topArticle = gold.articles[0];
    return { brief: topArticle, version: 1 };
  }
  return input;
}

async function evalCase(topicId: string, stage: string, quick: boolean): Promise<EvalCaseResult> {
  console.log(`\n  📋 ${topicId} / ${stage}`);

  const input = loadJSON(join(GOLDEN_DIR, topicId, "input.json")) as Record<string, unknown> | null;
  const gold = loadJSON(join(GOLDEN_DIR, topicId, `${stage}.gold.json`));

  if (!input) {
    console.log(`    ⚠️  No input.json for ${topicId}, skipping`);
    return { topic_id: topicId, stage, structural_checks: [], structural_pass: false, judge_verdict: null, timestamp: new Date().toISOString() };
  }

  const stageInput = buildStageInput(topicId, stage, input);
  if (!stageInput) {
    console.log(`    ⚠️  No prerequisite gold standard for ${stage}, skipping`);
    return { topic_id: topicId, stage, structural_checks: [], structural_pass: false, judge_verdict: null, timestamp: new Date().toISOString() };
  }

  let pipelineOutput: unknown;

  if (quick) {
    if (!gold) {
      console.log(`    ⚠️  No gold standard for ${stage}, skipping`);
      return { topic_id: topicId, stage, structural_checks: [], structural_pass: false, judge_verdict: null, timestamp: new Date().toISOString() };
    }
    console.log(`    Validating gold standard (quick mode)...`);
    pipelineOutput = gold;
  } else {
    console.log(`    Running ${stage}...`);
    try {
      pipelineOutput = await runPipelineStage(stage, stageInput);
    } catch (err) {
      console.log(`    ❌ Stage failed: ${(err as Error).message}`);
      return {
        topic_id: topicId, stage,
        structural_checks: [{ name: "stage-execution", passed: false, message: (err as Error).message, severity: "error" }],
        structural_pass: false, judge_verdict: null, timestamp: new Date().toISOString(),
      };
    }
  }

  // Structural checks
  const brief = stage === "writer" ? (stageInput as { brief: unknown }).brief : undefined;
  const structuralChecks = runAllStructuralChecks(stage, stageInput, pipelineOutput, brief);
  const structuralPass = structuralChecks.filter((c) => c.severity === "error").every((c) => c.passed);

  for (const check of structuralChecks) {
    const icon = check.passed ? "✅" : check.severity === "error" ? "❌" : "⚠️";
    console.log(`    ${icon} ${check.name}: ${check.message}`);
  }

  // LLM Judge
  let judgeVerdict: JudgeVerdict | null = null;
  if (!quick && gold && stage !== "writer") {
    console.log(`    🧑‍⚖️ Running LLM judge...`);
    try {
      const { system, user } = buildJudgePrompt(stage, gold, pipelineOutput, topicId);
      const judgeRaw = await callLLMForEval(system, user, 0.1);
      const jsonMatch = judgeRaw.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        judgeVerdict = parseJudgeResponse(jsonMatch[0], stage, topicId);
        const pct = Math.round((judgeVerdict.overall_score / judgeVerdict.max_possible) * 100);
        const icon = judgeVerdict.pass ? "✅" : "❌";
        console.log(`    ${icon} Judge: ${pct}% (${judgeVerdict.overall_score}/${judgeVerdict.max_possible})`);
        if (judgeVerdict.critical_failures.length > 0) {
          console.log(`    🚨 Critical: ${judgeVerdict.critical_failures.join(", ")}`);
        }
      }
    } catch (err) {
      console.log(`    ⚠️  Judge error: ${(err as Error).message}`);
    }
  }

  return {
    topic_id: topicId, stage,
    structural_checks: structuralChecks,
    structural_pass: structuralPass,
    judge_verdict: judgeVerdict,
    timestamp: new Date().toISOString(),
  };
}

async function main() {
  const { topic, stage, quick } = parseArgs();
  const topics = topic ? [topic] : discoverTopics();
  const stages = stage ? [stage] : [...STAGES];

  console.log("═══════════════════════════════════════");
  console.log("  SEO Prototype Eval Runner");
  console.log(`  Topics: ${topics.join(", ")}`);
  console.log(`  Stages: ${stages.join(", ")}`);
  console.log(`  Mode: ${quick ? "quick (structural only)" : "full (structural + judge)"}`);
  console.log("═══════════════════════════════════════");

  const results: EvalCaseResult[] = [];

  for (const t of topics) {
    console.log(`\n📁 Topic: ${t}`);
    for (const s of stages) {
      const result = await evalCase(t, s, quick);
      results.push(result);
    }
  }

  // Summary
  const structuralErrors = results.filter((r) => r.structural_checks.length > 0 && !r.structural_pass);
  const judgeResults = results.filter((r) => r.judge_verdict !== null);
  const judgePassed = judgeResults.filter((r) => r.judge_verdict!.pass);
  const allCritical = results.flatMap((r) => r.judge_verdict?.critical_failures ?? []);

  const report: EvalReport = {
    run_id: `eval-${Date.now()}`,
    timestamp: new Date().toISOString(),
    mode: quick ? "quick" : "full",
    results,
    summary: {
      total_cases: results.length,
      structural_pass: results.filter((r) => r.structural_pass).length,
      structural_fail: structuralErrors.length,
      judge_pass: judgePassed.length,
      judge_fail: judgeResults.length - judgePassed.length,
      judge_skipped: results.length - judgeResults.length,
      critical_failures: [...new Set(allCritical)],
    },
  };

  if (!existsSync(RESULTS_DIR)) mkdirSync(RESULTS_DIR, { recursive: true });
  const reportPath = join(RESULTS_DIR, `${new Date().toISOString().slice(0, 10)}-${quick ? "quick" : "full"}.json`);
  writeFileSync(reportPath, JSON.stringify(report, null, 2));

  console.log("\n═══════════════════════════════════════");
  console.log("  EVAL SUMMARY");
  console.log("═══════════════════════════════════════");
  console.log(`  Cases:       ${report.summary.total_cases}`);
  console.log(`  Structural:  ${report.summary.structural_pass} pass / ${report.summary.structural_fail} fail`);
  if (!quick) {
    console.log(`  Judge:       ${report.summary.judge_pass} pass / ${report.summary.judge_fail} fail / ${report.summary.judge_skipped} skipped`);
  }
  if (report.summary.critical_failures.length > 0) {
    console.log(`  🚨 CRITICAL:  ${report.summary.critical_failures.join(", ")}`);
  }
  console.log(`  Report:      ${reportPath}`);
  console.log("═══════════════════════════════════════\n");

  process.exit(structuralErrors.length > 0 ? 1 : 0);
}

main().catch((err) => {
  console.error("Fatal:", err);
  process.exit(2);
});
