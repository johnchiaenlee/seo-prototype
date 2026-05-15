import OpenAI from "openai";

let _openai: OpenAI | null = null;

function getOpenAI(): OpenAI {
  if (!_openai) {
    _openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
  }
  return _openai;
}

type StageConfig = {
  model: string;
  temperature: number;
  max_tokens?: number;
};

const STAGE_MODELS: Record<string, StageConfig> = {
  "keyword-expand": { model: "gpt-4o", temperature: 0.4 },
  "topic-graph": { model: "gpt-4o", temperature: 0.3 },
  "content-planner": { model: "gpt-4o", temperature: 0.3 },
  writer: { model: "gpt-4o", temperature: 0.7, max_tokens: 16000 },
};

export async function callLLM(
  stage: string,
  systemPrompt: string,
  userPrompt: string
): Promise<string> {
  const config = STAGE_MODELS[stage] ?? STAGE_MODELS["topic-graph"];
  const openai = getOpenAI();

  const response = await openai.chat.completions.create({
    model: config.model,
    temperature: config.temperature,
    max_tokens: config.max_tokens,
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: userPrompt },
    ],
  });

  return response.choices[0].message.content ?? "";
}
