# SEO Article Generator — AI-Powered Content Strategy Prototype

A multi-agent AI pipeline that transforms a single topic into a full SEO content strategy and written article. Built as a final project for MGMT 275 (AI Applications) demonstrating how LLM agents can be orchestrated to replicate the workflow of a professional SEO content team.

**Live Demo:** [seo-prototype.vercel.app](https://seo-prototype.vercel.app)

---

## What It Does

Enter any topic, and the pipeline executes four specialized AI agents in sequence:

1. **Keyword Research Agent** — Expands the topic into 30-50 keywords using intent matrix analysis (Entity × Action × Problem), classifies each by search intent, and groups them into semantic clusters

2. **Topic Graph Agent** — Transforms clusters into an interconnected intent graph with L1 Pillar → L2 Support → L3 Tool hierarchy, priority scoring, and cross-cluster linking

3. **Content Planning Agent** — Generates article briefs with detailed outlines, competitive gap analysis, internal link strategies, and publication priority sequencing

4. **Writer Agent** — Produces a publication-ready, SEO-optimized article following the top-priority brief (H1/H2 keyword placement, FAQ section, image placeholders, internal link markers)

The entire pipeline streams results in real-time through a ChatGPT-like interface, visualizing the topic graph interactively.

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Framework | Next.js 14 (App Router) |
| Frontend | React 18 + Tailwind CSS 3 |
| AI | OpenAI GPT-4o (all 4 agents) |
| Streaming | Server-Sent Events (SSE) |
| Visualization | React Flow (@xyflow/react) |
| Database | Supabase (PostgreSQL) |
| Deployment | Vercel |

## Quick Start

```bash
# 1. Install dependencies
npm install

# 2. Set up environment variables
cp .env.local.example .env.local
# Edit .env.local with your keys

# 3. Run database migration (one-time)
# Copy supabase/migration.sql into Supabase SQL Editor and run it

# 4. Start dev server
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) and enter any topic.

## Environment Variables

| Variable | Required | Description |
|----------|----------|-------------|
| `OPENAI_API_KEY` | Yes | OpenAI API key (GPT-4o access) |
| `NEXT_PUBLIC_SUPABASE_URL` | Yes | Supabase project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | Yes | Supabase service role key |

## Project Structure

```
seo-prototype/
├── src/
│   ├── app/
│   │   ├── page.tsx                  # ChatGPT-like main UI
│   │   ├── api/pipeline/route.ts     # SSE pipeline endpoint (orchestrates 4 agents)
│   │   ├── api/runs/route.ts         # History API
│   │   └── history/page.tsx          # Run history page
│   ├── lib/
│   │   ├── prompts.ts                # All agent system prompts
│   │   ├── openai.ts                 # OpenAI client wrapper
│   │   └── supabase.ts              # Supabase client
│   └── components/
│       └── TopicGraph.tsx            # Interactive topic graph visualization
├── eval/                             # Evaluation framework
│   ├── run-eval.ts                   # Eval runner (structural + LLM judge)
│   ├── build-gold.ts                # Golden set builder
│   ├── structural-checks.ts         # Deterministic invariant checks
│   ├── judge-prompt.ts              # LLM-as-a-Judge rubrics
│   ├── golden/                      # Gold standard datasets (3 topics)
│   └── results/                     # Eval reports
├── supabase/
│   └── migration.sql                # Database schema
├── SOURCE_OF_TRUTH.md               # Architecture & prompt documentation
├── EVAL.md                          # Evaluation design & results
└── vercel.json                      # Deployment config
```

## Evaluation

The project includes a rigorous evaluation framework adapted from production-grade LLM eval methodology:

- **3 topics × 4 stages = 12 eval cases**
- **Structural checks**: Deterministic invariant validation (schema, counts, referential integrity)
- **LLM-as-a-Judge**: GPT-4o scores pipeline output against gold standards using weighted rubrics
- **Gold standards**: Built via LLM-as-researcher method

```bash
npm run eval              # Full eval (structural + judge, ~$0.50)
npm run eval:quick        # Structural checks only (free)
npm run eval:build-gold   # Rebuild golden sets
```

See [EVAL.md](./EVAL.md) for full methodology and results.

## How It Differs from Full Production Pipeline

| Dimension | This Prototype | Full Pipeline |
|-----------|---------------|---------------|
| Input | Single topic (no keyword volumes) | Topic + keyword CSV with search volumes |
| Keyword research | Self-expansion via LLM | Multi-source + SERP API validation |
| Topic validation | None | Google SERP data cross-check |
| Articles produced | 1 (top priority) | All planned articles (15-30) |
| Quality gate | None | 3-layer scoring + revision loop |
| Orchestration | Sequential SSE stream | Inngest async workflows |
| Auth | None | Password-protected |

## Documentation

- **[SOURCE_OF_TRUTH.md](./SOURCE_OF_TRUTH.md)** — Architecture, agent specifications, data schemas, prompt engineering strategy
- **[EVAL.md](./EVAL.md)** — Evaluation framework design, scoring rubrics, and full results

## License

MIT
