import React, { useState } from 'react';
import {
  AlertCircle,
  BookText,
  Compass,
  Copy,
  FileSearch,
  Image as ImageIcon,
  Loader2,
  MessageSquare,
  Sparkles,
  Tag,
} from 'lucide-react';
import { useNoteOrbit } from '../../context/NoteOrbitContext';
import { authFetch } from '../../lib/firebase';
import { AiGenerationRecord } from '../../types/noteorbit';

const AI_TOOLS: {
  key: AiGenerationRecord['toolKey'];
  label: string;
  description: string;
  placeholder: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  {
    key: 'content',
    label: 'eBook Content Generator',
    description: 'Draft chapter outlines, lesson breakdowns, and structured manuscripts.',
    placeholder: 'Topic: Practical Distributed Systems for Indian SaaS Engineers (6 chapters)...',
    icon: BookText,
  },
  {
    key: 'cover',
    label: 'eBook Cover Brief & Prompt',
    description: 'Generate minimalist tactile cover art specs matching NoteOrbit’s editorial catalog.',
    placeholder: 'Matte terracotta cloth hardcover with embossed geometric compass motif...',
    icon: ImageIcon,
  },
  {
    key: 'description',
    label: 'Product Description',
    description: 'Compose editorial storefront copy focused on reader outcomes and clarity.',
    placeholder: 'Book: Long-Horizon Capital — Audience: Salaried engineers in India...',
    icon: Sparkles,
  },
  {
    key: 'seo',
    label: 'SEO Content Generator',
    description: 'Generate page titles, meta descriptions, and structured OpenGraph summaries.',
    placeholder: 'Target edition: Applied AI Architectures PDF...',
    icon: FileSearch,
  },
  {
    key: 'category',
    label: 'Category Suggestion',
    description: 'Match new manuscripts to the best fit across NoteOrbit’s 8 master categories.',
    placeholder: 'Paste title and short synopsis to suggest shelf placement...',
    icon: Tag,
  },
  {
    key: 'chatbot',
    label: 'Customer Support Reply',
    description: 'Draft customer FAQ responses about PDF delivery and payment verification.',
    placeholder: 'Customer asks: When do I receive my PDF after scanning the UPI QR code?',
    icon: MessageSquare,
  },
  {
    key: 'recommendations',
    label: 'eBook Recommendations',
    description: 'Generate curated reading bundles based on completed purchases.',
    placeholder: 'Reader completed: Modular Systems Handbook. Suggest 3 next editions...',
    icon: Compass,
  },
];

export const AdminAiToolsView: React.FC = () => {
  const { aiHistory, addAiHistory, pushToast } = useNoteOrbit();
  const [activeKey, setActiveKey] = useState<AiGenerationRecord['toolKey']>('content');
  const [prompt, setPrompt] = useState('');
  const [latestOutput, setLatestOutput] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [generating, setGenerating] = useState(false);

  const activeTool = AI_TOOLS.find((t) => t.key === activeKey) ?? AI_TOOLS[0];

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim()) return;
    setGenerating(true);
    setErrorMessage('');
    setLatestOutput('');
    try {
      const resp = await authFetch('/api/admin/ai/generate', {
        method: 'POST',
        body: JSON.stringify({
          toolKey: activeKey,
          prompt: prompt.trim(),
        }),
      });
      const json = (await resp.json().catch(() => ({}))) as {
        output?: string;
        model?: string;
        error?: string;
      };
      if (!resp.ok || !json.output) {
        throw new Error(json.error || `AI request failed (HTTP ${resp.status}).`);
      }
      setLatestOutput(json.output);
      addAiHistory({
        id: `ai-${Date.now()}`,
        toolKey: activeKey,
        prompt: prompt.trim(),
        output: json.output,
        createdAt: new Date().toISOString().replace('T', ' ').slice(0, 16),
      });
      pushToast('Generated with Gemini', `${activeTool.label} complete`, 'success');
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Unable to reach AI endpoint.';
      setErrorMessage(msg);
      pushToast('Generation failed', msg, 'error');
    } finally {
      setGenerating(false);
    }
  };

  const handleCopy = () => {
    if (!latestOutput) return;
    navigator.clipboard?.writeText(latestOutput);
    pushToast('Copied to clipboard', undefined, 'info');
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-[#1C172B]">AI Tools Studio</h1>
        <p className="text-sm text-[#554E63]">
          7 live editorial and operations workflows powered by server-side Gemini AI. Outputs are saved to your Firestore history.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-1.5 rounded-2xl border border-[#E5D4C2] bg-white p-4 lg:col-span-4">
          {AI_TOOLS.map((tool) => {
            const Icon = tool.icon;
            const active = tool.key === activeKey;
            return (
              <button
                key={tool.key}
                type="button"
                onClick={() => {
                  setActiveKey(tool.key);
                  setPrompt('');
                  setLatestOutput('');
                  setErrorMessage('');
                }}
                className={`flex w-full items-center gap-3 rounded-lg px-3.5 py-2.5 text-left text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-[#5D4B8A] text-white'
                    : 'text-[#1C172B] hover:bg-[#EDE9F6]'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{tool.label}</span>
              </button>
            );
          })}
        </div>

        <div className="space-y-5 rounded-2xl border border-[#E5D4C2] bg-white p-6 lg:col-span-8">
          <div>
            <p className="text-xs font-bold tracking-wider text-[#18916C] uppercase">
              Live Server-Side Gemini · Admin Only
            </p>
            <h2 className="mt-1 text-xl font-extrabold text-[#1C172B]">{activeTool.label}</h2>
            <p className="mt-1 text-sm text-[#554E63]">{activeTool.description}</p>
          </div>

          <form onSubmit={handleGenerate} className="space-y-3">
            <textarea
              rows={4}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder={activeTool.placeholder}
              className="w-full rounded-xl border border-[#E5D4C2] bg-[#FAF6F0] p-3.5 text-sm text-[#1C172B] focus:border-[#5D4B8A] focus:bg-white focus:outline-none"
            />
            <button
              type="submit"
              disabled={generating || !prompt.trim()}
              className="inline-flex items-center gap-2 rounded-lg bg-[#5D4B8A] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#4E3D7A] disabled:opacity-60"
            >
              {generating ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Sparkles className="h-4 w-4" />
              )}
              <span>{generating ? 'Generating…' : 'Generate with Gemini'}</span>
            </button>
          </form>

          {errorMessage && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-900">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-700" />
              <p>{errorMessage}</p>
            </div>
          )}

          {latestOutput && (
            <div className="rounded-xl border border-[#E5D4C2] bg-[#FAF6F0] p-4">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold text-[#18916C]">Generated Output</p>
                <button
                  type="button"
                  onClick={handleCopy}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#5D4B8A] hover:underline"
                >
                  <Copy className="h-3.5 w-3.5" />
                  <span>Copy</span>
                </button>
              </div>
              <pre className="mt-2 whitespace-pre-wrap font-sans text-sm leading-relaxed text-[#1C172B]">
                {latestOutput}
              </pre>
            </div>
          )}

          {aiHistory.length > 0 && (
            <div className="border-t border-[#E5D4C2] pt-4">
              <p className="text-xs font-bold text-[#554E63]">Recent Generations</p>
              <div className="mt-2 space-y-2">
                {aiHistory.slice(0, 5).map((rec) => (
                  <button
                    key={rec.id}
                    type="button"
                    onClick={() => {
                      setActiveKey(rec.toolKey);
                      setPrompt(rec.prompt);
                      setLatestOutput(rec.output);
                    }}
                    className="block w-full rounded-lg bg-[#FAF6F0] px-3 py-2 text-left text-xs transition-colors hover:bg-[#EDE9F6]"
                  >
                    <span className="font-bold capitalize text-[#5D4B8A]">{rec.toolKey}</span>
                    <span className="mx-2 text-[#787085]">·</span>
                    <span className="text-[#1C172B]">{rec.prompt}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
