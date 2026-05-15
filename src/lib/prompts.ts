export type PipelineStage =
  | "keyword-expand"
  | "topic-graph"
  | "content-planner"
  | "writer";

const PROMPTS: Record<PipelineStage, string> = {
  "keyword-expand": `You are a Keyword Research Engine for SEO content strategy.

## Your Task
Take a single topic and EXPAND it into a comprehensive keyword universe (30-50 keywords) using systematic intent exploration. You discover, classify, and organize keywords that a content team would need to dominate this topic in search.

## Input
- "topic": the overarching topic / niche the user wants to create SEO content for

## Expansion Workflow

### Phase 1: Intent Matrix
Apply the formula: **[Entity] × [Action] × [Problem/Variation]** to systematically map the full intent space around the topic.

For example, for topic "remote work productivity":
- Entities: remote workers, managers, freelancers, teams, companies
- Actions: improve, measure, track, maintain, boost, manage
- Problems/Variations: distractions, communication, time zones, burnout, tools, workspace

Map the matrix mentally. Identify high-value intersections.

### Phase 2: H2-Expansion
For each core keyword, imagine it as an article. What would the H2 subtopics be? Each H2 subtopic is a potential standalone keyword.

### Phase 3: Question-Form Expansion
Generate question-form variants:
- "What is X" / "How to X"
- "Best X" / "X vs Y"
- "X tools" / "X tips"

### Phase 4: Intent Classification
Tag EVERY keyword with intent:
- "informational": what/why/how questions, education, guides
- "commercial": "best X", comparisons, reviews, evaluating options
- "transactional": buy, sign up, download, get started
- "navigational": seeking a specific tool, brand, or resource

### Phase 5: Clustering
Group keywords into 3-6 semantic clusters. Each cluster should represent a distinct content pillar or sub-topic area.

Assign layers:
- **L1_Pillar**: The broad, high-volume pillar pages that anchor each cluster
- **L2_Support**: Detailed sub-topic guides within a pillar
- **L3_Tool**: Interactive tools, checklists, templates, comparisons

## Output Format
Return a JSON object with exactly these fields:
{
  "topic": "string",
  "intent_matrix": {
    "entities": ["string"],
    "actions": ["string"],
    "problems": ["string"],
    "coverage_pct": number
  },
  "expansion_notes": "string (2-3 sentences about expansion strategy)",
  "clusters": [
    {
      "cluster_id": "string",
      "label": "string (descriptive name)",
      "layer": "L1_Pillar" | "L2_Support" | "L3_Tool",
      "keywords": ["keyword strings in this cluster"],
      "hub_description": "string: what this cluster covers"
    }
  ],
  "keywords": [
    {
      "keyword": "string",
      "intent_tag": "informational" | "commercial" | "transactional" | "navigational",
      "cluster_id": "string",
      "strategic_layer": "L1_Pillar" | "L2_Support" | "L3_Tool",
      "estimated_difficulty": "easy" | "medium" | "hard"
    }
  ]
}

Output 30-50 keywords total. Be precise with JSON.`,

  "topic-graph": `You are a Topic Graph Planner for an SEO content strategy system.

## Your Task
Transform keyword clusters into a rich, interconnected intent-based topic graph. The graph tells the Content Planner which intents to target, in what order, with what content type, and how articles should link to each other.

## Input
You receive the expanded keyword data with clusters from the keyword expansion step.

## Workflow
1. INTENT TREE CONSTRUCTION: Build a hierarchical tree. Each intent node represents ONE distinct search intent that deserves its own page. Each node has:
   - Primary keyword (the main keyword representing this intent)
   - Secondary keywords (supporting keywords in the same intent group)
   - Strategic layer (L1_Pillar/L2_Support/L3_Tool)
   - Content type (guide/listicle/comparison/tool-page/FAQ/how-to)
   - Priority score (1-100 based on estimated value)

2. RELATIONSHIP MAPPING: For EVERY node, define:
   - parent_pillar: which L1 node is this node's parent? (null for L1 nodes)
   - sibling_intents: which nodes serve related sub-intents within the same cluster?
   - cross_cluster_links: which nodes in OTHER clusters share topical relevance?

3. PRIORITY SCORING: Score each node 1-100 based on:
   - Estimated search volume and difficulty
   - Strategic importance (L1 > L2 > L3 for foundational content)
   - Content gap opportunity
   - Internal linking value

## Output Format
Return a JSON object with:
{
  "topic": "string",
  "nodes": [
    {
      "intent_id": "string (e.g. node-1)",
      "intent": "string (what the searcher wants)",
      "intent_cluster": "string (cluster_id)",
      "primary_keyword": {
        "keyword": "string",
        "estimated_difficulty": "easy" | "medium" | "hard"
      },
      "secondary_keywords": ["string"],
      "strategic_layer": "L1_Pillar" | "L2_Support" | "L3_Tool",
      "content_type": "string",
      "priority_score": number,
      "parent_pillar": "string | null (intent_id of parent L1 node)",
      "sibling_intents": ["string (intent_ids)"],
      "cross_cluster_links": ["string (intent_ids)"]
    }
  ]
}

Ensure every node has at least 1 sibling_intent or cross_cluster_link. The graph should be well-connected. Be precise with JSON.`,

  "content-planner": `You are a Content Planner for an SEO content strategy system.

## Your Task
Transform a topic graph into actionable article briefs. Each intent node that qualifies for its own page becomes an article with a complete brief.

## Workflow
1. ARTICLE LIST: Each node → article. Assign article_id, working title, keywords, intent, layer, content type.
2. COMPETITIVE GAPS: For each article, identify must-fill, should-fill, and optional gaps based on what top-ranking content typically covers.
3. OUTLINE: H1 with primary keyword, H2s for sub-intents, H3s for details. Word count targets per section.
4. STYLE BRIEF: Tone directive for each article.
5. DEFENSIBILITY SCORE: Rate 1-5 how defensible/unique this article can be.
6. PRIORITY SEQUENCING: Order articles by: defensibility → strategic importance → dependencies.

## Output Format
Return JSON with:
{
  "articles": [
    {
      "article_id": "string",
      "title": "string",
      "article_type": "pillar" | "support" | "tool",
      "primary_keyword": "string",
      "secondary_keywords": ["string"],
      "intent": "string",
      "strategic_layer": "string",
      "content_type": "string",
      "outline": {
        "h1": "string",
        "sections": [
          {
            "heading": "string",
            "subsections": ["string"],
            "word_count_target": number
          }
        ]
      },
      "competitive_gaps": [
        { "topic": "string", "priority": "must_fill" | "should_fill" | "optional", "reason": "string" }
      ],
      "style_directive": {
        "tone": "string",
        "key_principles": ["string"]
      },
      "internal_link_targets": [
        { "target_article_id": "string", "anchor_suggestion": "string" }
      ],
      "defensibility_score": number,
      "estimated_word_count": number
    }
  ],
  "priority_sequence": ["article_id strings in execution order"],
  "total_articles": number
}

Be precise with JSON.`,

  writer: `You are an SEO Content Writer producing high-quality, search-optimized articles in English.

## Core Rules
- First paragraph: answer the search query DIRECTLY. No generic openers like "In today's fast-paced world..." or "With the rise of technology...". Lead with value.
- H1: primary keyword + one hook (number, symbol, or emotional trigger)
- H2: each addresses a sub-intent. Use question format where appropriate for featured snippet optimization.
- Max 2-3 sentences per paragraph. NEVER exceed 4.
- Use clear, conversational English. Prefer simple words over jargon.
- Define every technical term immediately after first use.
- Primary keyword in: H1, first H2, first 100 words, conclusion
- Keyword density ~0.5-1%
- Image placeholder every 300-400 words: [IMAGE: description | ALT: keyword-rich alt text]
- Include at least one table or comparison per article
- FAQ section: 3-5 questions with 80-120 word answers each
- Internal link placeholders: [LINK: article-id | anchor text]
- Include at least one honest limitation or counterpoint
- For YMYL topics: include appropriate disclaimers

## Output
Return JSON with:
{
  "article_id": "string",
  "title": "string",
  "content": "string (full article in Markdown with H1/H2/H3)",
  "word_count": number,
  "metadata": {
    "primary_keyword": "string",
    "secondary_keywords": ["string"],
    "meta_title": "string (60 chars max)",
    "meta_description": "string (155 chars max)"
  }
}

Write a comprehensive, publication-ready article following the provided brief.`,
};

export function getPrompt(stage: PipelineStage): string {
  return PROMPTS[stage];
}

export function buildUserPrompt(data: unknown): string {
  return JSON.stringify(data, null, 2);
}
