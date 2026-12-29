import type { ExerciseId, FaultCode, RepResult } from '../types';
import {
  DISCLAIMER,
  FAULT_KNOWLEDGE,
  RED_FLAG_ANSWER,
  RED_FLAG_PATTERNS,
  TOPICS,
  type FaultKnowledge,
  type Topic,
} from './knowledge';

export interface SessionContext {
  profileName: string;
  exerciseId: ExerciseId;
  exerciseName: string;
  reps: number;
  goodReps: number;
  avgRom: number;
  dominantFault: FaultCode | null;
  rehab: boolean;
  lastRep: RepResult | null;
  weeklyAccuracy: number;
  weeklySessions: number;
  recentFaults: FaultCode[];
}

export interface PhysioAnswer {
  text: string;
  redFlag: boolean;
  source: 'offline' | 'llm';
  chips: string[];
}

export interface LlmSettings {
  apiKey: string;
  baseUrl: string;
  model: string;
}

const STORAGE_KEY = 'kinetiq.llm';
const LEGACY_STORAGE_KEY = 'marey.llm';

export const DEFAULT_LLM: LlmSettings = {
  apiKey: '',
  baseUrl: 'https://api.openai.com/v1',
  model: 'gpt-4o-mini',
};

function loadSettings(): LlmSettings {
  if (typeof localStorage === 'undefined') return { ...DEFAULT_LLM };
  try {
    const raw = localStorage.getItem(STORAGE_KEY) ?? localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_LLM };
    const parsed = JSON.parse(raw) as Partial<LlmSettings>;
    return { ...DEFAULT_LLM, ...parsed };
  } catch {
    return { ...DEFAULT_LLM };
  }
}

function words(q: string): string[] {
  return q.toLowerCase().replace(/[^a-z0-9\s']/g, ' ').split(/\s+/).filter(Boolean);
}

function scoreKeywords(text: string, keywords: string[]): number {
  let score = 0;
  const normalized = text.toLowerCase();
  for (const keyword of keywords) {
    if (normalized.includes(keyword)) score += keyword.includes(' ') ? 4 : 2;
  }
  const tokens = new Set(words(text));
  const matchedTokens = new Set<string>();
  for (const keyword of keywords) {
    for (const part of keyword.split(' ')) {
      if (part.length > 3 && tokens.has(part) && !matchedTokens.has(part)) {
        matchedTokens.add(part);
        score += 1;
      }
    }
  }
  return score;
}

function bestFaultMatch(query: string): FaultKnowledge | null {
  let best: FaultKnowledge | null = null;
  let bestScore = 0;
  for (const entry of Object.values(FAULT_KNOWLEDGE)) {
    const label = entry.code.toLowerCase().replace(/_/g, ' ');
    const score = scoreKeywords(query, [...entry.keywords, label, entry.area.toLowerCase()]);
    if (score > bestScore) {
      bestScore = score;
      best = entry;
    }
  }
  return bestScore >= 2 ? best : null;
}

function bestTopicMatch(query: string): Topic | null {
  let best: Topic | null = null;
  let bestScore = 0;
  for (const topic of TOPICS) {
    const score = scoreKeywords(query, [...topic.keywords, topic.title]);
    if (score > bestScore) {
      bestScore = score;
      best = topic;
    }
  }
  return bestScore >= 2 ? best : null;
}

function ctxLine(ctx: SessionContext): string {
  const parts: string[] = [];
  parts.push(`${ctx.profileName} is training ${ctx.exerciseName.toLowerCase()}`);
  if (ctx.rehab) parts.push('in post-op rehab mode');
  if (ctx.reps > 0) parts.push(`${ctx.reps} reps this session`);
  if (ctx.avgRom > 0) parts.push(`${Math.round(ctx.avgRom)}° average range`);
  if (ctx.dominantFault) parts.push(`most frequent fault: ${ctx.dominantFault.replace(/_/g, ' ').toLowerCase()}`);
  return parts.join(', ') + '.';
}

function chipsFor(ctx: SessionContext): string[] {
  const chips: string[] = [];
  const codes = new Set<FaultCode>([
    ...(ctx.dominantFault ? [ctx.dominantFault] : []),
    ...ctx.recentFaults.slice(-3),
  ]);
  for (const code of codes) {
    if (chips.length >= 3) break;
    chips.push(`Fix my ${code.replace(/_/g, ' ').toLowerCase()}`);
  }
  if (ctx.rehab) chips.push('Modify for surgery recovery');
  chips.push(ctx.exerciseId === 'squat' ? 'Why do my knees ache when I squat?' : 'How should I progress this?');
  return chips.slice(0, 4);
}

function faultAnswer(fault: FaultKnowledge, ctx: SessionContext): PhysioAnswer {
  const live = ctx.lastRep?.faults.find((f) => f.code === fault.code);
  const measurement = live
    ? `Your last rep measured **${formatMeasured(live.measured, live.unit)}** against a target of **${formatMeasured(
        live.target,
        live.unit,
      )}**.`
    : ctx.dominantFault === fault.code
      ? `This is the most frequent fault in the current session, so it is the right thing to work on first.`
      : `I have not measured this one on you today, so treat the numbers below as the clinical target.`;

  const text = `**${fault.headline}**
${measurement}

**Why it happens**
${fault.biomechanics}

**What it loads**
${fault.risk}

**Correct it**
${fault.drills.map((d) => `- ${d}`).join('\n')}

**Post-op modification**
${fault.postOp}

${ctx.rehab ? 'You are in rehab mode, so keep the range inside your surgeon\'s protocol even if the target above is larger.\n\n' : ''}${DISCLAIMER}`;

  return {
    text,
    redFlag: false,
    source: 'offline',
    chips: chipsFor({ ...ctx, dominantFault: fault.code }),
  };
}

function topicAnswer(topic: Topic, ctx: SessionContext): PhysioAnswer {
  const contextNote =
    ctx.reps > 0
      ? `\n\n**In your session**\n${ctxLine(ctx)} Keep the load at a level where these principles still hold.`
      : `\n\n**In your session**\nStart the live studio when you are ready and I will tie this to your own angles.`;

  return {
    text: `**${topic.title}**
${topic.summary}

**Key points**
${topic.points.map((p) => `- ${p}`).join('\n')}

**Useful drills**
${topic.drills.map((d) => `- ${d}`).join('\n')}

**Safety**
${topic.caution}${contextNote}

${DISCLAIMER}`,
    redFlag: false,
    source: 'offline',
    chips: chipsFor(ctx),
  };
}

function formatMeasured(value: number, unit: 'deg' | 'ratio' | 'cm' | 'ms'): string {
  if (unit === 'deg') return `${Math.round(value)}°`;
  if (unit === 'ratio') return `${(value * 100).toFixed(0)}%`;
  if (unit === 'ms') return `${(value / 1000).toFixed(1)}s`;
  return `${value.toFixed(1)} cm`;
}

function progressAnswer(ctx: SessionContext): PhysioAnswer {
  const accuracy = Math.round(ctx.weeklyAccuracy);
  const trend =
    accuracy >= 85
      ? 'Your form accuracy is strong. Keep the range comfortable and add one slow rep or a little more range next.'
      : accuracy >= 70
        ? 'You are in the consolidation band. Stay at this range, slow the tempo, and clean up the dominant fault before adding reps.'
        : 'Accuracy is the priority right now. Use a smaller range and a slower tempo; aim for clean reps over more reps.';
  const faultLine = ctx.dominantFault
    ? `The fault to work on next is **${ctx.dominantFault.replace(/_/g, ' ').toLowerCase()}**, which accounts for most of your fault count.`
    : 'No dominant fault in the current session.';
  return {
    text: `**Your week at a glance**
${ctx.weeklySessions} recorded sessions, ${accuracy}% average form accuracy. ${faultLine}

**What to do next**
- ${trend}
- Keep sets to 2–3 rounds of 6–10 slow, controlled reps, stopping while you still feel steady.
- Change one thing at a time: range, reps, or tempo.
${ctx.rehab ? '- Stay inside your post-op range even when the reps feel easy.\n' : ''}
${DISCLAIMER}`,
    redFlag: false,
    source: 'offline',
    chips: chipsFor(ctx),
  };
}

function repAnswer(ctx: SessionContext): PhysioAnswer {
  const rep = ctx.lastRep;
  if (!rep) {
    return {
      text: `I have not captured a rep yet in this session. Start the live studio, step back so your ankles and head are in frame, and I will break down the next rep joint by joint.

${DISCLAIMER}`,
      redFlag: false,
      source: 'offline',
      chips: chipsFor(ctx),
    };
  }
  const faultLines = rep.faults.length
    ? rep.faults
        .map(
          (f) =>
            `- **${f.code.replace(/_/g, ' ').toLowerCase()}**: measured ${formatMeasured(f.measured, f.unit)}, target ${formatMeasured(f.target, f.unit)}. ${f.cue}.`,
        )
        .join('\n')
    : '- No faults detected. This rep is clean; use it as your reference rep.';

  return {
    text: `**Rep ${rep.index} breakdown**
${rep.good ? 'This rep passed every checked criterion.' : `${rep.faults.length} fault${rep.faults.length === 1 ? '' : 's'} detected.`} Range of motion was ${Math.round(rep.romDeg)}° over ${(rep.durationMs / 1000).toFixed(1)}s.

${faultLines}

**Next rep**
${rep.faults[0]?.cue ?? 'Repeat the same tempo and keep the range consistent.'} Open the ghost replay to see your own joint path beside the corrected one.

${DISCLAIMER}`,
    redFlag: false,
    source: 'offline',
    chips: chipsFor(ctx),
  };
}

function fallbackAnswer(question: string, ctx: SessionContext): PhysioAnswer {
  return {
    text: `**Short answer**
I can help with exercise mechanics, rehab progression, and the faults this studio measures. I do not diagnose injuries.

**Ask me about**
- A fault you keep repeating, for example "why do my knees cave in?"
- A condition or surgery, for example ACL rehab, meniscus repair, TKR, rotator cuff.
- Your session numbers, for example "how was my last rep?"
- Tempo, range, and how many reps and sets to do.
${ctxLine(ctx)}

**Your next best action**
${ctx.dominantFault ? `Work on ${ctx.dominantFault.replace(/_/g, ' ').toLowerCase()}, the fault showing most in this session.` : 'Record a set so I can ground the next answer in your own data.'}

${DISCLAIMER}`,
    redFlag: false,
    source: 'offline',
    chips: chipsFor(ctx),
  };
}

const SYSTEM_PROMPT = `You are KINETIQ's in-house physiotherapy assistant embedded in a computer-vision exercise studio.
Rules:
- You support, you never diagnose. Never claim to see the person.
- If the person reports sharp pain, swelling, a pop, numbness, giving way, or post-surgical wound concerns, stop and tell them to contact their clinician immediately.
- Use the supplied session context (exercise, reps, range, dominant fault, rehab mode) explicitly when relevant.
- Assume a general home exerciser, not an athlete: keep targets comfortable, achievable and pain-free, and offer a gentler option when in doubt.
- Be specific and practical: short headed sections, bullets, drills with sets and reps.
- Respect post-operative range limits and refer to the surgeon's protocol.
- Keep answers under 220 words. End with the disclaimer: "${DISCLAIMER}"`;

export class PhysioAgent {
  private settings: LlmSettings;
  private abort: AbortController | null = null;

  constructor() {
    this.settings = loadSettings();
  }

  get llmSettings(): LlmSettings {
    return this.settings;
  }

  get llmEnabled(): boolean {
    return Boolean(this.settings.apiKey.trim());
  }

  saveLlm(settings: LlmSettings): void {
    this.settings = settings;
    if (typeof localStorage === 'undefined') return;
    try {
      if (settings.apiKey.trim()) localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
      else localStorage.removeItem(STORAGE_KEY);
    } catch {
      /* storage may be unavailable */
    }
  }

  cancel(): void {
    this.abort?.abort();
    this.abort = null;
  }

  localAnswer(question: string, ctx: SessionContext): PhysioAnswer {
    const q = question.toLowerCase();
    if (RED_FLAG_PATTERNS.some((pattern) => q.includes(pattern))) {
      return { text: RED_FLAG_ANSWER, redFlag: true, source: 'offline', chips: ['What can I do safely today?'] };
    }
    const fault = bestFaultMatch(q);
    if (fault) return faultAnswer(fault, ctx);
    const topic = bestTopicMatch(q);
    if (topic) return topicAnswer(topic, ctx);
    if (/(progress|week|accuracy|improving|trend|better)/.test(q)) return progressAnswer(ctx);
    if (/(last rep|my rep|my form|mistake|how did i|breakdown)/.test(q)) return repAnswer(ctx);
    return fallbackAnswer(question, ctx);
  }

  async ask(
    question: string,
    ctx: SessionContext,
    onToken?: (chunk: string) => void,
    history: Array<{ role: 'user' | 'assistant'; content: string }> = [],
  ): Promise<PhysioAnswer> {
    const q = question.toLowerCase();
    if (RED_FLAG_PATTERNS.some((pattern) => q.includes(pattern))) {
      return { text: RED_FLAG_ANSWER, redFlag: true, source: 'offline', chips: ['What can I do safely today?'] };
    }
    if (!this.llmEnabled) return this.localAnswer(question, ctx);

    const context = [
      `Person: ${ctx.profileName}`,
      `Exercise: ${ctx.exerciseName}`,
      `Reps this session: ${ctx.reps}`,
      `Clean reps: ${ctx.goodReps}`,
      `Average ROM: ${Math.round(ctx.avgRom)} degrees`,
      `Dominant fault: ${ctx.dominantFault ?? 'none'}`,
      `Recent faults: ${ctx.recentFaults.join(', ') || 'none'}`,
      `Rehab mode: ${ctx.rehab ? 'yes' : 'no'}`,
      `Weekly accuracy: ${Math.round(ctx.weeklyAccuracy)} percent over ${ctx.weeklySessions} sessions`,
      ctx.lastRep
        ? `Last rep: index ${ctx.lastRep.index}, ROM ${Math.round(ctx.lastRep.romDeg)} degrees, faults ${ctx.lastRep.faults
            .map((f) => `${f.code} (${Math.round(f.measured)} vs ${Math.round(f.target)})`)
            .join(', ') || 'none'}`
        : 'Last rep: none captured',
    ].join('\n');

    this.abort = new AbortController();
    try {
      const base = this.settings.baseUrl.replace(/\/+$/, '');
      if (!/^https?:\/\//i.test(base)) {
        throw new Error('Base URL must start with http:// or https://');
      }
      const response = await fetch(`${base}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.settings.apiKey}`,
        },
        signal: this.abort.signal,
        body: JSON.stringify({
          model: this.settings.model,
          stream: true,
          temperature: 0.35,
          messages: [
            { role: 'system', content: SYSTEM_PROMPT },
            ...history.slice(-6),
            { role: 'user', content: `Session context:\n${context}\n\nQuestion: ${question}` },
          ],
        }),
      });

      if (!response.ok) {
        const detail = await response.text().catch(() => '');
        throw new Error(`LLM request failed (${response.status}). ${detail.slice(0, 160)}`);
      }

      const contentType = response.headers.get('content-type') ?? '';
      if (!contentType.includes('event-stream') || !response.body) {
        const data = (await response.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
        };
        const text = data.choices?.[0]?.message?.content?.trim() ?? '';
        if (!text) throw new Error('The model returned an empty response.');
        onToken?.(text);
        return { text, redFlag: false, source: 'llm', chips: chipsFor(ctx) };
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let text = '';
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';
        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed.startsWith('data:')) continue;
          const payload = trimmed.slice(5).trim();
          if (!payload || payload === '[DONE]') continue;
          try {
            const json = JSON.parse(payload) as {
              choices?: Array<{ delta?: { content?: string } }>;
            };
            const chunk = json.choices?.[0]?.delta?.content;
            if (chunk) {
              text += chunk;
              onToken?.(chunk);
            }
          } catch {
            /* partial frame */
          }
        }
      }
      if (!text.trim()) throw new Error('The model returned an empty response.');
      return { text: text.trim(), redFlag: false, source: 'llm', chips: chipsFor(ctx) };
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return { text: 'Stopped.', redFlag: false, source: 'offline', chips: chipsFor(ctx) };
      }
      const fallback = this.localAnswer(question, ctx);
      return {
        ...fallback,
        text: `${fallback.text}\n\n---\n_Online model unavailable: ${
          err instanceof Error ? err.message : 'unknown error'
        }. Answering from the built-in clinical engine._`,
      };
    } finally {
      this.abort = null;
    }
  }
}

export { DISCLAIMER };
export function suggestedChips(ctx: SessionContext): string[] {
  return chipsFor(ctx);
}
