# SEO Article Generator — Prototype

A simplified SEO content pipeline that takes a single topic and generates a complete, optimized article through four AI-powered stages:

1. **Keyword Research** — Expands a topic into 30-50 keywords with intent classification and clustering
2. **Topic Graph** — Builds an interconnected intent-based topic graph showing content relationships
3. **Content Planning** — Creates detailed article briefs with outlines, competitive gaps, and priority ordering
4. **Article Writing** — Writes one full SEO-optimized article as a prototype

## Quick Start

```bash
# 1. Install dependencies
npm install

# 2. Copy environment file and add your OpenAI API key
cp .env.local.example .env.local

# 3. Start the dev server
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) and enter any topic to start generating.

## Architecture

- **Frontend**: Next.js 14 + React 18 + Tailwind CSS 3 — ChatGPT-like interface
- **Backend**: Next.js Route Handlers with Server-Sent Events (SSE) for real-time streaming
- **AI**: OpenAI GPT-4o for all pipeline stages
- **Visualization**: React Flow (@xyflow/react) for the topic graph

## How It Differs from the Full Version

| Feature | Prototype | Full Pipeline |
|---------|-----------|---------------|
| Input | Single topic | Topic + keyword CSV with volumes |
| Keyword research | Self-expansion only | Multi-source + SERP validation |
| SERP validation | No | Yes (Serper.dev) |
| Articles written | 1 (top priority) | All planned articles |
| Quality gate | No | Yes (3-layer scoring + revision loop) |
| Database | None (in-memory) | Supabase (PostgreSQL) |
| Auth | None | Password-protected |
| Orchestration | Sequential API | Inngest workflows |

## Environment Variables

| Variable | Required | Description |
|----------|----------|-------------|
| `OPENAI_API_KEY` | Yes | Your OpenAI API key |

## Project Structure

```
src/
├── app/
│   ├── page.tsx              # Main ChatGPT-like UI
│   ├── layout.tsx            # Root layout
│   ├── globals.css           # Global styles
│   └── api/pipeline/route.ts # SSE pipeline endpoint
├── lib/
│   ├── openai.ts             # OpenAI client wrapper
│   └── prompts.ts            # All LLM system prompts
└── components/
    └── TopicGraph.tsx         # React Flow visualization
```
