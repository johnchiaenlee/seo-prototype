#!/usr/bin/env tsx
/**
 * Build golden standards for eval topics using LLM-as-researcher.
 * Instead of SERP fetching, uses GPT to generate expert-quality gold standards
 * based on its knowledge of existing search landscape.
 *
 * Usage: OPENAI_API_KEY=sk-... npx tsx eval/build-gold.ts
 */

import { writeFileSync } from "fs";
import { join, resolve } from "path";

const GOLDEN_DIR = join(resolve(__dirname), "golden");

const TOPICS = [
  {
    id: "topic-1-remote-work",
    topic: "remote work productivity",
    domain: "Commercial/Lifestyle",
  },
  {
    id: "topic-2-coffee-brewing",
    topic: "home coffee brewing",
    domain: "Consumer Lifestyle",
  },
  {
    id: "topic-3-sustainable-fashion",
    topic: "sustainable fashion brands",
    domain: "Commercial/Ethical Consumer",
  },
];

async function callLLM(systemPrompt: string, userPrompt: string): Promise<string> {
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
      temperature: 0.2,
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

function extractJSON(raw: string): unknown {
  const fenceStart = raw.indexOf("```");
  if (fenceStart !== -1) {
    const afterFence = raw.indexOf("\n", fenceStart);
    const fenceEnd = raw.lastIndexOf("```");
    if (afterFence !== -1 && fenceEnd > afterFence) {
      raw = raw.slice(afterFence + 1, fenceEnd).trim();
    }
  }
  const match = raw.match(/\{[\s\S]*\}/);
  if (!match) throw new Error("No JSON found in response");
  return JSON.parse(match[0]);
}

async function buildGoldForTopic(topic: { id: string; topic: string; domain: string }) {
  console.log(`\n📁 Building gold for: ${topic.id} (${topic.topic})`);
  const topicDir = join(GOLDEN_DIR, topic.id);

  // 1. Input file
  console.log("  Writing input.json...");
  const input = { topic_id: topic.id, topic: topic.topic, domain_archetype: topic.domain, language: "en" };
  writeFileSync(join(topicDir, "input.json"), JSON.stringify(input, null, 2));

  // 2. keyword-expand gold
  console.log("  Building keyword-expand.gold.json...");
  const keRaw = await callLLM(
    `You are an SEO expert building a gold-standard evaluation dataset. Generate the IDEAL output of a keyword expansion stage for the given topic. Base this on your knowledge of real search patterns and what actually ranks on Google for this topic. Output ONLY valid JSON.`,
    `Topic: "${topic.topic}"
Domain: ${topic.domain}

Generate a gold-standard keyword-expand output with:
- 30-50 keywords covering the full intent space
- intent_matrix with entities, actions, problems, coverage_pct
- expansion_notes (2-3 sentences)
- clusters (3-6 thematic groups with cluster_id, label, layer, keywords, hub_description)
- keywords array (each with: keyword, intent_tag, cluster_id, strategic_layer, estimated_difficulty)

Layers: L1_Pillar (broad pillar pages), L2_Support (detailed guides), L3_Tool (tools/checklists/comparisons)
Intent tags: informational, commercial, transactional, navigational

JSON format:
{
  "_meta": { "description": "Gold standard for keyword-expand", "confidence": "HIGH", "source": "LLM-as-researcher" },
  "topic": "string",
  "intent_matrix": { "entities": [...], "actions": [...], "problems": [...], "coverage_pct": number },
  "expansion_notes": "string",
  "clusters": [{ "cluster_id": "string", "label": "string", "layer": "string", "keywords": [...], "hub_description": "string" }],
  "keywords": [{ "keyword": "string", "intent_tag": "string", "cluster_id": "string", "strategic_layer": "string", "estimated_difficulty": "string" }]
}`
  );
  const keGold = extractJSON(keRaw);
  writeFileSync(join(topicDir, "keyword-expand.gold.json"), JSON.stringify(keGold, null, 2));

  // 3. topic-graph gold
  console.log("  Building topic-graph.gold.json...");
  const tgRaw = await callLLM(
    `You are an SEO expert building a gold-standard evaluation dataset. Generate the IDEAL output of a topic graph planner stage. Base this on real search patterns. Output ONLY valid JSON.`,
    `Topic: "${topic.topic}"
Using the keyword clusters from the expansion, generate a gold-standard topic graph with:
- 8-15 intent nodes
- Each node: intent_id, intent, intent_cluster, primary_keyword (keyword + estimated_difficulty), secondary_keywords, strategic_layer, content_type, priority_score (1-100), parent_pillar, sibling_intents, cross_cluster_links
- Every non-L1 node must have parent_pillar pointing to a valid L1 node
- Every node should have at least 1 sibling_intent and 1 cross_cluster_link

JSON format:
{
  "_meta": { "description": "Gold standard for topic-graph", "confidence": "HIGH", "source": "LLM-as-researcher" },
  "topic": "string",
  "nodes": [{ "intent_id": "string", "intent": "string", "intent_cluster": "string", "primary_keyword": { "keyword": "string", "estimated_difficulty": "string" }, "secondary_keywords": [...], "strategic_layer": "L1_Pillar|L2_Support|L3_Tool", "content_type": "string", "priority_score": number, "parent_pillar": "string|null", "sibling_intents": [...], "cross_cluster_links": [...] }]
}`
  );
  const tgGold = extractJSON(tgRaw);
  writeFileSync(join(topicDir, "topic-graph.gold.json"), JSON.stringify(tgGold, null, 2));

  // 4. content-planner gold
  console.log("  Building content-planner.gold.json...");
  const cpRaw = await callLLM(
    `You are an SEO expert building a gold-standard evaluation dataset. Generate the IDEAL output of a content planner stage. Output ONLY valid JSON.`,
    `Topic: "${topic.topic}"
Generate a gold-standard content plan with 5-8 article briefs. Each article needs:
- article_id, title, article_type, primary_keyword, secondary_keywords, intent, strategic_layer, content_type
- outline with h1 and sections (heading, subsections, word_count_target)
- competitive_gaps (topic, priority: must_fill/should_fill/optional, reason)
- style_directive (tone, key_principles)
- internal_link_targets (target_article_id, anchor_suggestion)
- defensibility_score (1-5), estimated_word_count
- priority_sequence ordering

JSON format:
{
  "_meta": { "description": "Gold standard for content-planner", "confidence": "HIGH", "source": "LLM-as-researcher" },
  "articles": [...],
  "priority_sequence": [...],
  "total_articles": number
}`
  );
  const cpGold = extractJSON(cpRaw);
  writeFileSync(join(topicDir, "content-planner.gold.json"), JSON.stringify(cpGold, null, 2));

  console.log(`  ✅ Gold standards complete for ${topic.id}`);
}

async function main() {
  console.log("═══════════════════════════════════════");
  console.log("  Gold Standard Builder (LLM-as-Researcher)");
  console.log(`  Topics: ${TOPICS.length}`);
  console.log("═══════════════════════════════════════");

  for (const topic of TOPICS) {
    await buildGoldForTopic(topic);
  }

  console.log("\n✅ All gold standards built successfully!");
}

main().catch((err) => {
  console.error("Fatal:", err);
  process.exit(1);
});
