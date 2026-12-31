import { GoogleGenAI } from '@google/genai';

export type AiToolKey =
  | 'content'
  | 'cover'
  | 'description'
  | 'seo'
  | 'category'
  | 'chatbot'
  | 'recommendations';

const SYSTEM_PROMPTS: Record<AiToolKey, string> = {
  content:
    'You are a senior technical book editor for NoteOrbit, a digital eBook marketplace in India (INR ₹). Produce crisp, structured chapter outlines, learning objectives, and actionable manuscript sections without fluff.',
  cover:
    'You are a minimalist editorial book cover art director for NoteOrbit. Produce a concise tactile hardcover design brief including palette hex values, geometric motif, paper/linen material texture, typography direction, and a clean image-generation prompt (zero overlaid text).',
  description:
    'You are a senior copywriter for NoteOrbit eBooks. Write clear, high-trust editorial product descriptions highlighting practical reader outcomes, who the book is for, and key takeaways.',
  seo:
    'You are an SEO specialist for NoteOrbit. Return a structured block containing SEO Title (max 60 chars), Meta Description (max 155 chars), OpenGraph Title, OpenGraph Summary, and 6 concise keyword phrases.',
  category:
    'You are NoteOrbit’s catalog taxonomist. Classify the submitted manuscript across NoteOrbit’s 8 exact categories: Artificial Intelligence & Technology, Finance & Investment, Business & Entrepreneurship, Health, Fitness & Nutrition, Education & Learning, Personal Development, Marketing & Strategy, Programming & Coding. Return Primary Category, Secondary Category, and brief justification.',
  chatbot:
    'You are NoteOrbit’s customer support specialist. Answer clearly and honestly about digital PDF delivery, Pending Verification orders (webhooks or admin reconciliation required before unlocking downloads), refunds, and My Library access.',
  recommendations:
    'You are NoteOrbit’s editorial curator. Suggest 3 coherent follow-up eBook concepts or reading bundles tailored to the reader profile, with crisp one-line rationale for each.',
};

const VALID_TOOLS = new Set<string>(Object.keys(SYSTEM_PROMPTS));

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is not configured in the server environment. Check Settings > Secrets.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

export async function generateAdminAiOutput(params: {
  toolKey: string;
  prompt: string;
}): Promise<{ output: string; model: string }> {
  if (!VALID_TOOLS.has(params.toolKey)) {
    throw new Error('Unsupported AI tool requested.');
  }
  const cleanPrompt = params.prompt.trim().slice(0, 3000);
  if (!cleanPrompt) {
    throw new Error('Prompt cannot be empty.');
  }

  const ai = getGeminiClient();
  const model = 'gemini-helium';
  const interaction = await ai.interactions.create({
    model,
    input: cleanPrompt,
    system_instruction: SYSTEM_PROMPTS[params.toolKey as AiToolKey],
    store: false,
  });

  const output = interaction.output_text?.trim();
  if (!output) {
    throw new Error('Gemini returned an empty response. Please refine your prompt and try again.');
  }

  return { output, model };
}
