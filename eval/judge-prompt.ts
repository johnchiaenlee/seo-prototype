/**
 * LLM-as-a-Judge prompts adapted for the English SEO prototype.
 * The judge scores pipeline output against gold standards per-dimension.
 */

export interface JudgeScore {
  dimension: string;
  score: number;
  max_score: number;
  reasoning: string;
}

export interface JudgeVerdict {
  stage: string;
  topic_id: string;
  overall_score: number;
  max_possible: number;
  scores: JudgeScore[];
  pass: boolean;
  critical_failures: string[];
}

const JUDGE_SYSTEM_PROMPT = `You are an expert SEO evaluator judging the quality of an AI pipeline's output against a gold standard.

RULES:
1. Score each dimension independently on the scale provided.
2. Be strict: partial credit only when the output is genuinely close to the gold standard.
3. Return ONLY valid JSON matching the schema. No commentary outside JSON.

OUTPUT SCHEMA:
{
  "scores": [
    { "dimension": "string", "score": number, "max_score": number, "reasoning": "string (1-2 sentences)" }
  ],
  "critical_failures": ["string (any dimension that scored 0)"],
  "overall_notes": "string (1 sentence summary)"
}`;

const STAGE_RUBRICS: Record<string, string> = {
  "keyword-expand": `Dimensions (score each 0-10):
1. "expansion_volume" (weight 20%): Output has 30-50 keywords. Score 10 = in range, deduct 2 per 5 keywords outside range.
2. "intent_matrix_coverage" (weight 20%): Compare output intent_matrix entities/actions against gold standard. Score = % overlap × 10.
3. "intent_classification" (weight 25%): For keywords present in both gold and output, what % have matching intent_tag? Score = match_rate × 10.
4. "cluster_quality" (weight 20%): Are clusters thematically coherent? Do they cover distinct subtopics? Compare cluster labels and groupings against gold standard.
5. "schema_compliance" (weight 15%): All required JSON fields present and correct types. Score 10 = perfect, deduct 2 per missing/wrong field.`,

  "topic-graph": `Dimensions (score each 0-10):
1. "graph_connectivity" (weight 20%): Every node has ≥1 sibling_intent + ≥1 cross_cluster_link. Score 10 = fully connected, deduct 1 per isolated node.
2. "parent_pillar_correctness" (weight 20%): Every L2/L3 node's parent_pillar is a valid L1 node. Score 10 = all correct, 0 = any invalid.
3. "priority_scoring" (weight 15%): L1 nodes score higher than their children. Scores are reasonable. Compare rank ordering vs gold standard.
4. "content_type_accuracy" (weight 15%): Content types match the intent (e.g., comparison for "X vs Y", guide for educational). Compare against gold standard.
5. "layer_assignment" (weight 15%): L1/L2/L3 assignments make strategic sense. Compare against gold standard.
6. "schema_compliance" (weight 15%): All required fields present. Score 10 = perfect, deduct 2 per missing field.`,

  "content-planner": `Dimensions (score each 0-10):
1. "outline_completeness" (weight 25%): H1 contains primary keyword; H2s cover sub-intents; word count targets present.
2. "competitive_gap_quality" (weight 20%): Identified gaps are realistic and actionable. Compare against gold standard gaps.
3. "internal_link_coherence" (weight 15%): Link targets reference valid article IDs; anchor text is topically relevant.
4. "priority_sequence_logic" (weight 15%): Higher defensibility and strategic importance articles come first.
5. "article_coverage" (weight 15%): All major topic graph nodes are represented as articles.
6. "schema_compliance" (weight 10%): All required fields present.`,

  writer: `Dimensions (score each 0-10):
1. "opening_quality" (weight 15%): First paragraph answers search query directly; no generic openers.
2. "keyword_compliance" (weight 15%): Primary keyword in H1, first 100 words, conclusion; density 0.5-1%.
3. "structural_compliance" (weight 15%): Max 2-3 sentences/paragraph; image placeholders; table/comparison; FAQ section.
4. "content_depth" (weight 25%): All must-fill competitive gaps from brief are covered. Content is substantive, not filler.
5. "seo_metadata" (weight 15%): meta_title ≤60 chars, meta_description ≤155 chars, both include primary keyword.
6. "internal_links" (weight 15%): 2-5 internal link placeholders present with relevant anchors.`,
};

export function buildJudgePrompt(
  stage: string,
  goldStandard: unknown,
  pipelineOutput: unknown,
  topicId: string
): { system: string; user: string } {
  const rubric = STAGE_RUBRICS[stage];
  if (!rubric) throw new Error(`No rubric for stage: ${stage}`);

  return {
    system: JUDGE_SYSTEM_PROMPT,
    user: `## Task
Evaluate the PIPELINE OUTPUT against the GOLD STANDARD for the "${stage}" stage (topic: ${topicId}).

## Scoring Rubric
${rubric}

## Gold Standard
\`\`\`json
${JSON.stringify(goldStandard, null, 2)}
\`\`\`

## Pipeline Output
\`\`\`json
${JSON.stringify(pipelineOutput, null, 2)}
\`\`\`

Score each dimension. Return JSON only.`,
  };
}

export function parseJudgeResponse(raw: string, stage: string, topicId: string): JudgeVerdict {
  const parsed = JSON.parse(raw);
  const scores: JudgeScore[] = (parsed.scores ?? []).map(
    (s: { dimension: string; score: number; max_score: number; reasoning: string }) => ({
      dimension: s.dimension,
      score: s.score,
      max_score: s.max_score,
      reasoning: s.reasoning,
    })
  );

  const totalScore = scores.reduce((sum, s) => sum + s.score, 0);
  const maxPossible = scores.reduce((sum, s) => sum + s.max_score, 0);

  return {
    stage,
    topic_id: topicId,
    overall_score: totalScore,
    max_possible: maxPossible,
    scores,
    pass: maxPossible > 0 && totalScore / maxPossible >= 0.7 && (parsed.critical_failures ?? []).length === 0,
    critical_failures: parsed.critical_failures ?? [],
  };
}
