# Source of Truth: SEO Article Generator

> **Project**: Enhancing ChatGPT with SEO Content Generation Capabilities
> **Date**: May 2026
> **Live Demo**: [seo-prototype.vercel.app](https://seo-prototype.vercel.app)

---

## 1. Project Overview

### Problem Statement

Marketing teams in corporate environments need to produce search-engine-optimized (SEO) content at scale. Traditional workflows require separate tools for keyword research, content planning, and writing — each demanding specialized expertise. This project explores how a ChatGPT-like interface can orchestrate multiple AI agents to automate the full SEO content pipeline from a single topic input.

### Core Idea

We leverage a multi-agent pipeline architecture where each AI agent is a specialized "skill" with a structured system prompt, strict output schema, and a defined role in a sequential workflow. The user provides only a topic; the system handles research, strategy, planning, and writing autonomously.

### Design Principles

1. **Single-input simplicity** — The user types one topic. No keyword lists, no volume data, no configuration.
2. **Agent specialization** — Each pipeline stage is a distinct AI agent with a focused system prompt (the "skill") and a well-defined JSON contract.
3. **Streaming transparency** — Real-time Server-Sent Events (SSE) show the user what each agent is doing as it happens, similar to ChatGPT's streaming responses.
4. **Structured outputs** — Every agent returns JSON, enabling downstream agents to consume upstream results programmatically.

---

## 2. System Architecture

### High-Level Flow

```
User Input (topic)
       │
       ▼
┌──────────────┐     ┌──────────────┐     ┌──────────────┐     ┌──────────────┐
│   Agent 1:   │────▶│   Agent 2:   │────▶│   Agent 3:   │────▶│   Agent 4:   │
│   Keyword    │     │    Topic     │     │   Content    │     │   Article    │
│   Research   │     │    Graph     │     │   Planner    │     │   Writer     │
└──────────────┘     └──────────────┘     └──────────────┘     └──────────────┘
       │                    │                    │                    │
       ▼                    ▼                    ▼                    ▼
   Keywords &          Graph Nodes          Article Briefs       Full Article
   Clusters            & Edges             & Outlines           (Markdown)
       │                    │                    │                    │
       └────────────────────┴────────────────────┴────────────────────┘
                                     │
                                     ▼
                              Supabase (PostgreSQL)
                              Persistent Storage
```

### Tech Stack

| Layer | Technology | Purpose |
|-------|-----------|---------|
| Frontend | Next.js 14, React 18, Tailwind CSS | ChatGPT-like conversational UI |
| Backend | Next.js Route Handlers | SSE streaming pipeline orchestration |
| AI Engine | OpenAI GPT-4o | All four agent stages |
| Visualization | React Flow (@xyflow/react) | Interactive topic graph rendering |
| Database | Supabase (PostgreSQL) | Pipeline run persistence |
| Deployment | Vercel | Production hosting with auto-deploy |

### Communication Pattern

The pipeline uses **Server-Sent Events (SSE)** to stream progress to the frontend in real time:

```
Client ──POST /api/pipeline──▶ Server
Client ◀──event: stage────────  { stage, status: "running" }
Client ◀──event: stage────────  { stage, status: "completed" }
Client ◀──event: result───────  { stage, data: {...} }
  ...repeats for each stage...
Client ◀──event: done─────────  { summary }
```

Each event type maps to a distinct UI component: progress indicators, keyword chips, interactive graph, article cards, or rendered markdown.

---

## 3. Agent Specifications

### 3.1 Agent 1: Keyword Research Engine

**Role**: Take a single topic and self-expand it into a comprehensive keyword universe.

**Methodology** (high-level):
1. **Intent Matrix Expansion** — Systematically cross-references entities, actions, and problems/variations to discover keyword opportunities
2. **H2-Expansion** — Imagines each keyword as an article and extracts subtopic-level keywords
3. **Question-Form Generation** — Creates "how to", "what is", "best X" variants
4. **Intent Classification** — Tags each keyword as informational, commercial, transactional, or navigational
5. **Semantic Clustering** — Groups keywords into 3–6 thematic clusters with strategic layer assignments

**Output Schema** (abbreviated):
```json
{
  "topic": "string",
  "intent_matrix": {
    "entities": ["..."],
    "actions": ["..."],
    "problems": ["..."],
    "coverage_pct": 0
  },
  "clusters": [
    {
      "cluster_id": "string",
      "label": "string",
      "layer": "L1_Pillar | L2_Support | L3_Tool",
      "keywords": ["..."]
    }
  ],
  "keywords": [
    {
      "keyword": "string",
      "intent_tag": "informational | commercial | transactional | navigational",
      "cluster_id": "string",
      "strategic_layer": "L1_Pillar | L2_Support | L3_Tool"
    }
  ]
}
```

**Target**: 30–50 keywords per topic.

### 3.2 Agent 2: Topic Graph Planner

**Role**: Transform keyword clusters into an interconnected intent graph for content architecture.

**Methodology** (high-level):
1. **Intent Tree Construction** — Each node represents one distinct search intent deserving its own page
2. **Relationship Mapping** — Defines parent-child (pillar→support), sibling, and cross-cluster links
3. **Priority Scoring** — Scores nodes 1–100 based on estimated value, difficulty, and strategic importance

**Output Schema** (abbreviated):
```json
{
  "topic": "string",
  "nodes": [
    {
      "intent_id": "string",
      "intent": "string",
      "primary_keyword": { "keyword": "string" },
      "strategic_layer": "L1_Pillar | L2_Support | L3_Tool",
      "content_type": "guide | listicle | comparison | ...",
      "priority_score": 0,
      "parent_pillar": "string | null",
      "sibling_intents": ["..."],
      "cross_cluster_links": ["..."]
    }
  ]
}
```

**Visualization**: Rendered as an interactive directed graph using React Flow, with color-coded nodes by layer and edges showing content relationships.

### 3.3 Agent 3: Content Planner

**Role**: Convert the topic graph into actionable article briefs with outlines and competitive analysis.

**Methodology** (high-level):
1. **Brief Generation** — Each graph node becomes an article with title, outline (H1/H2/H3), and word count targets
2. **Gap Analysis** — Identifies competitive gaps categorized by priority (must-fill, should-fill, optional)
3. **Internal Linking** — Maps cross-article link opportunities with suggested anchor text
4. **Priority Sequencing** — Orders articles by defensibility, strategic importance, and dependencies

**Output Schema** (abbreviated):
```json
{
  "articles": [
    {
      "article_id": "string",
      "title": "string",
      "outline": {
        "h1": "string",
        "sections": [{ "heading": "...", "word_count_target": 0 }]
      },
      "competitive_gaps": [{ "topic": "...", "priority": "must_fill" }],
      "defensibility_score": 0,
      "internal_link_targets": [{ "target_article_id": "...", "anchor_suggestion": "..." }]
    }
  ],
  "priority_sequence": ["article_id_1", "article_id_2", "..."]
}
```

### 3.4 Agent 4: Article Writer

**Role**: Write one publication-ready, SEO-optimized article based on the top-priority brief.

**Methodology** (high-level):
1. **Direct-answer opening** — Avoids generic intros; answers the search query in the first paragraph
2. **Structured hierarchy** — H1 with primary keyword, H2s addressing sub-intents, question-format headings for featured snippets
3. **SEO compliance** — Keyword density targeting, image placeholders with ALT text, FAQ section, internal link placeholders
4. **Readability** — Short paragraphs (2–3 sentences max), conversational tone, technical terms defined inline

**Output Schema** (abbreviated):
```json
{
  "article_id": "string",
  "title": "string",
  "content": "string (full Markdown)",
  "word_count": 0,
  "metadata": {
    "meta_title": "string (60 chars)",
    "meta_description": "string (155 chars)"
  }
}
```

**Prototype Limitation**: Only the #1 priority article is written. The full pipeline would iterate through all planned articles with a quality gate and revision loop.

---

## 4. Data Model

### Database Schema (Supabase / PostgreSQL)

```
pipeline_runs
├── id              (uuid, PK)
├── topic           (text)
├── status          (text: running | completed | failed)
├── current_stage   (text, nullable)
├── created_at      (timestamptz)
└── completed_at    (timestamptz)

stage_results
├── id              (uuid, PK)
├── run_id          (uuid, FK → pipeline_runs)
├── stage_name      (text)
├── status          (text)
├── output          (jsonb — full agent output)
├── duration_ms     (integer)
└── created_at      (timestamptz)

articles
├── id              (uuid, PK)
├── run_id          (uuid, FK → pipeline_runs)
├── article_id_local (text)
├── title           (text)
├── content         (text — full Markdown)
├── word_count      (integer)
├── metadata        (jsonb)
└── created_at      (timestamptz)
```

### Data Flow Between Agents

```
Agent 1 output.keywords + output.clusters
         │
         ▼
Agent 2 input  ──▶  output.nodes
                        │
                        ▼
Agent 3 input  ──▶  output.articles + output.priority_sequence
                        │
                        ▼
Agent 4 input  ──▶  output.content (written article)
```

Each agent's JSON output is passed as the `user` message to the next agent, with the `system` prompt defining the agent's specialized role. This creates a **structured relay pattern** where each agent enriches the data incrementally.

---

## 5. Prompt Engineering Strategy

### Design Principles

1. **Single Responsibility** — Each agent prompt defines exactly ONE task. The keyword agent discovers; the graph agent organizes; the planner briefs; the writer writes.
2. **Output-First Design** — Every prompt ends with a strict JSON schema specification. The LLM knows exactly what structure to produce before it begins generating.
3. **Phased Workflows** — Each prompt breaks the task into numbered phases (e.g., "Phase 1: Intent Matrix", "Phase 2: H2-Expansion"). This guides the LLM through a logical reasoning chain.
4. **Quality Constraints** — Prompts include explicit rules (e.g., "30–50 keywords", "max 2–3 sentences per paragraph", "keyword density ~0.5–1%") that act as guardrails.

### Iteration History

| Version | Change | Rationale |
|---------|--------|-----------|
| v0.1 | Initial 4-agent pipeline | Baseline from reference architecture |
| v0.2 | Added intent matrix to keyword agent | Improved coverage — keywords were clustering around obvious terms |
| v0.3 | Added cross-cluster linking to graph agent | Topic graphs were producing isolated clusters with no interconnection |
| v0.4 | Added competitive gap analysis to planner | Articles lacked differentiation from existing search results |
| v0.5 | Added "direct-answer first" rule to writer | LLM was producing generic "In today's world..." openings |

---

## 6. Prototype vs. Full Pipeline

| Capability | Prototype (this project) | Full Pipeline |
|-----------|------------------------|---------------|
| Input | Single topic keyword | Topic + keyword CSV with search volumes |
| Keyword research | AI self-expansion | AI expansion + external SERP validation |
| SERP validation | None | Real-time via Serper.dev API |
| Topic graph refinement | Single pass | Planner → SERP validate → refine loop |
| Human-in-the-loop | None | Cluster review + article plan approval pauses |
| Articles written | 1 (top priority) | All planned articles |
| Quality assurance | None | 3-layer quality gate (content, SEO, AEO) with revision loops |
| Revision loop | None | Up to 3 revisions per article with targeted fix instructions |
| Orchestration | Sequential SSE stream | Inngest durable workflows with event-driven steps |
| Database | Basic persistence | Full relational model with SERP cache, revisions, usage tracking |
| Authentication | None | Password-protected access |
| Cost management | None | Budget caps and per-stage usage logging |

---

## 7. Key Learnings

1. **Structured JSON contracts between agents are critical.** Without strict schemas, downstream agents receive inconsistent data and produce degraded outputs. The relay pattern only works when each handoff is well-defined.

2. **System prompt phasing matters.** Agents that receive numbered workflow phases produce significantly more complete outputs than those given a flat list of requirements.

3. **The "Output-First" prompting pattern reduces parsing failures.** By placing the JSON schema specification at the end of the prompt (closest to where the LLM begins generating), the model is more likely to conform to the structure.

4. **Streaming UX transforms perceived performance.** A pipeline that takes 60–90 seconds feels fast when the user sees incremental results (keywords appearing, graph rendering, briefs loading) versus a single loading spinner.

5. **Single-topic input dramatically lowers the barrier.** The original pipeline required keyword CSV exports from professional SEO tools. The self-expansion approach makes the tool accessible to non-specialists, which is essential for the "breaking into marketing" use case.
