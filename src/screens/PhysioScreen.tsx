import { useEffect, useMemo, useRef, useState } from 'react';
import {
  DISCLAIMER,
  suggestedChips,
  type CapturedRep,
  type PhysioAgent,
  type RepResult,
  type SessionContext,
  type UserProfile,
} from '../sdk';
import { RichText } from '../app/components/RichText';
import { MarkArrow } from '../ui/components/Marks';

export interface ChatMessage {
  id: string;
  role: 'user' | 'agent';
  text: string;
  redFlag?: boolean;
  source?: 'offline' | 'llm';
  streaming?: boolean;
}

let messageSeq = 0;
const nextId = () => `m_${Date.now().toString(36)}_${messageSeq++}`;

export function PhysioScreen({
  agent,
  profile,
  context,
  messages,
  setMessages,
  pendingQuestion,
  onPendingHandled,
  capture,
  lastRep,
  rehab,
  onInspect,
  onOpenSettings,
  weeklyAccuracy,
  weeklySessions,
}: {
  agent: PhysioAgent;
  profile: UserProfile;
  context: SessionContext;
  messages: ChatMessage[];
  setMessages: (messages: ChatMessage[] | ((prev: ChatMessage[]) => ChatMessage[])) => void;
  pendingQuestion: string | null;
  onPendingHandled: () => void;
  capture: CapturedRep | null;
  lastRep: RepResult | null;
  rehab: boolean;
  onInspect: (capture: CapturedRep) => void;
  onOpenSettings: () => void;
  weeklyAccuracy: number;
  weeklySessions: number;
}) {
  const [input, setInput] = useState('');
  const [thinking, setThinking] = useState(false);
  const [spoken, setSpoken] = useState(false);
  const logRef = useRef<HTMLDivElement | null>(null);
  const submittingRef = useRef(false);

  const chips = useMemo(() => suggestedChips(context), [context]);
  const greeting = useMemo(
    () =>
      `**Coaching engine ready**
Session summary: ${context.exerciseName.toLowerCase()}, ${context.reps} reps, ${Math.round(context.avgRom)}° average range${context.rehab ? ', post-op rehab mode' : ''}. ${weeklySessions} sessions and ${Math.round(weeklyAccuracy)}% form accuracy this week.

Ask about any measured fault, rehab constraint, or progression.

${DISCLAIMER}`,
    [context, weeklyAccuracy, weeklySessions],
  );

  useEffect(() => {
    if (messages.length === 0) {
      setMessages([{ id: nextId(), role: 'agent', text: greeting, source: 'offline' }]);
    }
  }, [messages.length, greeting, setMessages]);

  useEffect(() => {
    const log = logRef.current;
    if (log) log.scrollTop = log.scrollHeight;
  }, [messages, thinking]);

  const speak = (text: string) => {
    if (!spoken || typeof speechSynthesis === 'undefined') return;
    const clean = text.replace(/[*_`#]/g, '').slice(0, 420);
    const utterance = new SpeechSynthesisUtterance(clean);
    speechSynthesis.cancel();
    speechSynthesis.speak(utterance);
  };

  const submit = async (question: string) => {
    const trimmed = question.trim();
    if (!trimmed || submittingRef.current) return;
    submittingRef.current = true;
    setInput('');
    const userMessage: ChatMessage = { id: nextId(), role: 'user', text: trimmed };
    const agentId = nextId();
    setMessages((prev) => [
      ...prev,
      userMessage,
      { id: agentId, role: 'agent', text: '', streaming: true, source: agent.llmEnabled ? 'llm' : 'offline' },
    ]);
    setThinking(true);
    let streamed = '';
    const history = messages
      .filter((m) => !m.streaming && m.text.trim())
      .slice(-6)
      .map((m) => ({
        role: m.role === 'user' ? ('user' as const) : ('assistant' as const),
        content: m.text,
      }));
    const answer = await agent.ask(
      trimmed,
      context,
      (chunk) => {
        streamed += chunk;
        setMessages((prev) => prev.map((m) => (m.id === agentId ? { ...m, text: streamed, streaming: true } : m)));
      },
      history,
    );
    setMessages((prev) =>
      prev.map((m) =>
        m.id === agentId
          ? { ...m, text: answer.text, streaming: false, redFlag: answer.redFlag, source: answer.source }
          : m,
      ),
    );
    setThinking(false);
    submittingRef.current = false;
    speak(answer.text);
  };

  useEffect(() => {
    if (!pendingQuestion) return;
    void submit(pendingQuestion);
    onPendingHandled();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingQuestion]);

  return (
    <section className="plate-page">
      <div className="asymmetric-grid">
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', flexWrap: 'wrap', gap: 'var(--sp-3)' }}>
            <div>
              <span className="eyebrow">{agent.llmEnabled ? 'Hybrid clinical engine' : 'Offline clinical engine'}</span>
              <h1 className="display" style={{ fontSize: 'var(--text-title)', marginTop: 'var(--sp-1)' }}>
                Form Coach
              </h1>
            </div>
            <div style={{ display: 'flex', gap: 'var(--sp-3)' }}>
              <button
                type="button"
                className={`btn-outline ${spoken ? 'is-active' : ''}`}
                onClick={() => setSpoken((v) => !v)}
              >
                {spoken ? 'Voice on' : 'Voice off'}
              </button>
              <button type="button" className="btn-secondary" onClick={onOpenSettings}>
                Model settings
              </button>
            </div>
          </div>

          <div
            ref={logRef}
            style={{
              marginTop: 'var(--sp-4)',
              borderTop: '1px solid var(--rule)',
              borderBottom: '1px solid var(--rule)',
              padding: 'var(--sp-4) 0',
              maxHeight: '52vh',
              overflowY: 'auto',
              display: 'grid',
              gap: 'var(--sp-4)',
            }}
          >
            {messages.map((m) => (
              <div
                key={m.id}
                style={{
                  paddingLeft: m.role === 'user' ? 'var(--sp-6)' : 0,
                  borderLeft: m.redFlag ? '2px solid var(--signal)' : undefined,
                  paddingInlineStart: m.redFlag ? 'var(--sp-3)' : undefined,
                }}
              >
                <span className="eyebrow">{m.role === 'user' ? profile.name : 'MAREY Coach'}</span>
                <div className="measure" style={{ marginTop: 4 }}>
                  <RichText text={m.text || '…'} />
                </div>
              </div>
            ))}
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--sp-2)', marginTop: 'var(--sp-3)' }}>
            {chips.map((chip) => (
              <button key={chip} type="button" className="btn-outline" onClick={() => void submit(chip)}>
                {chip}
              </button>
            ))}
          </div>

          <form
            style={{ display: 'flex', gap: 'var(--sp-3)', marginTop: 'var(--sp-4)' }}
            onSubmit={(e) => {
              e.preventDefault();
              void submit(input);
            }}
          >
            <input
              className="field-input"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about a fault or rehab step…"
              aria-label="Ask coach"
            />
            <button type="submit" className="btn-primary" disabled={!input.trim() || thinking}>
              Send <MarkArrow size={15} />
            </button>
          </form>
        </div>

        <aside style={{ display: 'grid', gap: 'var(--sp-5)' }}>
          <div className="hairline-block">
            <span className="eyebrow">Live telemetry context</span>
            <div style={{ display: 'grid', gap: 'var(--sp-2)', marginTop: 'var(--sp-3)' }}>
              <div className="hud-metric-line">
                <span className="ash">Subject</span>
                <span>{profile.name}</span>
              </div>
              <div className="hud-metric-line">
                <span className="ash">Exercise</span>
                <span>{context.exerciseName}</span>
              </div>
              <div className="hud-metric-line">
                <span className="ash">Session reps</span>
                <span className="numeral">{context.reps}</span>
              </div>
              <div className="hud-metric-line">
                <span className="ash">Average ROM</span>
                <span className="numeral">{Math.round(context.avgRom)}°</span>
              </div>
              <div className="hud-metric-line">
                <span className="ash">Protocol</span>
                <span>{rehab ? 'Post-op safe range' : 'Standard'}</span>
              </div>
            </div>
          </div>

          <div className="hairline-block">
            <span className="eyebrow">Last captured rep</span>
            {lastRep ? (
              <div style={{ marginTop: 'var(--sp-3)', display: 'grid', gap: 'var(--sp-3)' }}>
                <p className="ash" style={{ fontSize: 'var(--text-sm)' }}>
                  Rep {lastRep.index} · {Math.round(lastRep.romDeg)}° ROM · Score {lastRep.score.total}/100
                </p>
                {capture && (
                  <button type="button" className="btn-secondary" onClick={() => onInspect(capture)}>
                    Open in Ghost Replay
                  </button>
                )}
              </div>
            ) : (
              <p className="ash" style={{ marginTop: 'var(--sp-2)', fontSize: 'var(--text-sm)' }}>
                Record a set to attach measured angles to coaching replies.
              </p>
            )}
          </div>
        </aside>
      </div>
    </section>
  );
}
