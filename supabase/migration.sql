-- SEO Prototype: Database Schema
-- Run this in the Supabase SQL Editor (https://supabase.com/dashboard/project/geigteamtqrfzfpnhvmo/sql/new)

-- Pipeline runs table
CREATE TABLE IF NOT EXISTS pipeline_runs (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  topic text NOT NULL,
  status text NOT NULL DEFAULT 'running',
  current_stage text,
  created_at timestamptz DEFAULT now(),
  completed_at timestamptz
);

-- Stage results table
CREATE TABLE IF NOT EXISTS stage_results (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  run_id uuid NOT NULL REFERENCES pipeline_runs(id) ON DELETE CASCADE,
  stage_name text NOT NULL,
  status text NOT NULL DEFAULT 'completed',
  output jsonb,
  duration_ms integer,
  created_at timestamptz DEFAULT now()
);

-- Written articles table
CREATE TABLE IF NOT EXISTS articles (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  run_id uuid NOT NULL REFERENCES pipeline_runs(id) ON DELETE CASCADE,
  article_id_local text,
  title text,
  content text,
  word_count integer,
  metadata jsonb,
  created_at timestamptz DEFAULT now()
);

-- Indexes for common queries
CREATE INDEX IF NOT EXISTS idx_stage_results_run_id ON stage_results(run_id);
CREATE INDEX IF NOT EXISTS idx_articles_run_id ON articles(run_id);
CREATE INDEX IF NOT EXISTS idx_pipeline_runs_created_at ON pipeline_runs(created_at DESC);
