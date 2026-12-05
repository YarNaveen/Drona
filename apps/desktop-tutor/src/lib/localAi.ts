/**
 * "Raise your hand": questions go to a local model through Ollama
 * (http://127.0.0.1:11434). Nothing leaves the student's computer. When Ollama
 * isn't running we say so honestly and fall back to the built-in glossary.
 */
import { explainTerm } from '@mentor/curriculum-engine/glossary';

export const OLLAMA = 'http://127.0.0.1:11434';
const PREFERRED = [/^qwen3/, /^qwen2\.5-coder/, /^llama3/, /^gemma/, /^mistral/, /^phi/];

export interface Answer {
  text: string;
  source: 'local-ai' | 'glossary' | 'offline';
}

export async function pickModel(signal: AbortSignal): Promise<string | null> {
  const res = await fetch(`${OLLAMA}/api/tags`, { signal });
  if (!res.ok) return null;
  const { models = [] } = (await res.json()) as { models?: { name: string }[] };
  const names = models.map((m) => m.name);
  return PREFERRED.map((re) => names.find((n) => re.test(n))).find(Boolean) ?? names[0] ?? null;
}

function glossaryAnswer(question: string): string | null {
  for (const raw of question.split(/[^a-zA-Z<>!-]+/)) {
    const word = raw.replace(/[<>]/g, '');
    // "a" in "what is a div" is English, not the <a> tag, unless written as a tag.
    if (word.length < 2 && !raw.includes('<')) continue;
    const hit = explainTerm(word, 'html') ?? explainTerm(word, 'css');
    if (hit) return `${hit.term} (${hit.kind}): ${hit.what} Why it matters: ${hit.why}`;
  }
  return null;
}

export async function askMentor(question: string, context: { lessonTitle: string; boardText: string }): Promise<Answer> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 90_000);
  try {
    const model = await pickModel(ctrl.signal);
    if (!model) throw new Error('no model');
    const res = await fetch(`${OLLAMA}/api/chat`, {
      method: 'POST',
      signal: ctrl.signal,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        stream: false,
        think: false,
        options: { temperature: 0.4, num_predict: 260 },
        messages: [
          {
            role: 'system',
            content:
              'You are Drona, a warm, patient coding teacher in a live class for complete beginners. ' +
              'Answer in at most 4 short sentences of plain English, spoken aloud, no markdown, no code fences. ' +
              'Explain why, not only what. Use one everyday analogy when it helps.',
          },
          {
            role: 'user',
            content: `We are in the class "${context.lessonTitle}". The board shows: ${context.boardText}\n\nStudent's question: ${question}`,
          },
        ],
      }),
    });
    if (!res.ok) throw new Error(`ollama ${res.status}`);
    const data = (await res.json()) as { message?: { content?: string } };
    const text = (data.message?.content ?? '').replace(/<think>[\s\S]*?<\/think>/g, '').replace(/[*_`#]/g, '').trim();
    if (!text) throw new Error('empty');
    return { text, source: 'local-ai' };
  } catch {
    const g = glossaryAnswer(question);
    if (g) return { text: g, source: 'glossary' };
    return {
      text:
        "Great question! My thinking brain runs on your own computer through Ollama, and it isn't switched on right now. " +
        'Start Ollama and ask me again, or keep it in mind and we will cover it in the lab.',
      source: 'offline',
    };
  } finally {
    clearTimeout(timer);
  }
}
