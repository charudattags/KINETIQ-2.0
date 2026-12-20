import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  DISCLAIMER,
  suggestedChips,
  type CapturedRep,
  type ExerciseId,
  type FaultCode,
  type PhysioAgent,
  type RepResult,
  type SessionContext,
  type UserProfile,
} from '../../sdk';
import { RichText } from '../components/RichText';
import {
  IconAlert,
  IconArrow,
  IconChat,
  IconMic,
  IconPlus,
  IconSettings,
  IconSparkle,
  IconVolume,
  IconVolumeOff,
} from '../icons';
import { motionTransition, springDefault } from '../theme';

export interface ChatMessage {
  id: string;
  role: 'user' | 'agent';
  text: string;
  redFlag?: boolean;
  source?: 'offline' | 'llm';
  streaming?: boolean;
}

interface PhysioViewProps {
  agent: PhysioAgent;
  profile: UserProfile;
  context: SessionContext;
  messages: ChatMessage[];
  setMessages: (messages: ChatMessage[] | ((prev: ChatMessage[]) => ChatMessage[])) => void;
  pendingQuestion: string | null;
  onPendingHandled: () => void;
  capture: CapturedRep | null;
  lastRep: RepResult | null;
  exercise: ExerciseId;
  rehab: boolean;
  onInspect: (capture: CapturedRep) => void;
  onOpenSettings: () => void;
  weeklyAccuracy: number;
  weeklySessions: number;
}

let messageSeq = 0;
const nextId = () => `m_${Date.now().toString(36)}_${messageSeq++}`;

export function PhysioView({
  agent,
  profile,
  context,
  messages,
  setMessages,
  pendingQuestion,
  onPendingHandled,
  capture,
  lastRep,
  exercise,
  rehab,
  onInspect,
  onOpenSettings,
  weeklyAccuracy,
  weeklySessions,
}: PhysioViewProps) {
  const [input, setInput] = useState('');
  const [thinking, setThinking] = useState(false);
  const [listening, setListening] = useState(false);
  const [spoken, setSpoken] = useState(false);
  const [expanded, setExpanded] = useState(true);
  const logRef = useRef<HTMLDivElement | null>(null);
  const recognitionRef = useRef<{ stop: () => void; start: () => void } | null>(null);
  const submittingRef = useRef(false);

  const chips = useMemo(() => suggestedChips(context), [context]);
  const greeting = useMemo(
    () =>
      `**Physio studio ready**
I read your session as it happens: ${context.exerciseName.toLowerCase()}, ${context.reps} reps, ${Math.round(
        context.avgRom,
      )}° average range${context.rehab ? ', post-op rehab mode' : ''}. ${weeklySessions} sessions and ${Math.round(
        weeklyAccuracy,
      )}% form accuracy this week.

Ask me about a fault you keep repeating, a diagnosis or surgery, or how to progress. Start the live studio and I will ground every answer in your own angles.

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
    if (!log) return;
    log.scrollTo({ top: log.scrollHeight, behavior: 'smooth' });
  }, [messages, thinking]);

  const speak = (text: string) => {
    if (!spoken || typeof speechSynthesis === 'undefined') return;
    const clean = text.replace(/[*_`#]/g, '').slice(0, 420);
    const utterance = new SpeechSynthesisUtterance(clean);
    utterance.rate = 1;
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
    const answer = await agent.ask(trimmed, context, (chunk) => {
      streamed += chunk;
      setMessages((prev) =>
        prev.map((m) => (m.id === agentId ? { ...m, text: streamed, streaming: true } : m)),
      );
    });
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

  const toggleMic = () => {
    const globalWindow = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const Ctor = globalWindow.SpeechRecognition ?? globalWindow.webkitSpeechRecognition;
    if (!Ctor) {
      setMessages((prev) => [
        ...prev,
        {
          id: nextId(),
          role: 'agent',
          text: 'Speech recognition is not available in this browser. Type your question instead.',
          source: 'offline',
        },
      ]);
      return;
    }
    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }
    const recognition = new Ctor();
    recognition.lang = 'en-US';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
    recognition.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript ?? '';
      if (transcript) void submit(transcript);
      setListening(false);
    };
    recognition.onerror = () => setListening(false);
    recognition.onend = () => setListening(false);
    recognitionRef.current = recognition;
    setListening(true);
    recognition.start();
  };

  return (
    <section className="view agent-view">
      <div className="agent-main">
        <header className="agent-head">
          <div>
            <span className="eyebrow">
              <IconSparkle size={15} /> {agent.llmEnabled ? 'Hybrid clinical agent' : 'Built-in clinical engine'}
            </span>
            <h1 className="section-title">Physio studio</h1>
          </div>
          <div className="agent-head-actions">
            <button
              type="button"
              className={`icon-pill ${spoken ? 'is-active' : ''}`}
              onClick={() => setSpoken((v) => !v)}
              title="Spoken replies"
            >
              {spoken ? <IconVolume size={17} /> : <IconVolumeOff size={17} />}
            </button>
            <button type="button" className="icon-pill" onClick={onOpenSettings} title="Agent settings">
              <IconSettings size={17} />
            </button>
          </div>
        </header>
        <p className="disclaimer">
          <IconAlert size={14} /> {DISCLAIMER}
        </p>

        <div className="chat-log" ref={logRef}>
          {messages.map((message) => (
            <motion.div
              key={message.id}
              className={`msg ${message.role === 'user' ? 'msg-user' : 'msg-agent'} ${message.redFlag ? 'is-redflag' : ''}`}
              initial={{ opacity: 0, y: 12, scale: 0.99 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={motionTransition(springDefault)}
            >
              {message.role === 'agent' && (
                <span className="msg-avatar">
                  <IconChat size={15} />
                </span>
              )}
              <div className="msg-body">
                {message.text ? (
                  <RichText text={message.text} />
                ) : (
                  <span className="typing">
                    <i />
                    <i />
                    <i />
                  </span>
                )}
                {message.role === 'agent' && message.source === 'llm' && !message.streaming && (
                  <span className="msg-meta mono">online model · grounded in your session</span>
                )}
                {message.role === 'agent' && message.streaming && message.text && (
                  <span className="msg-meta mono">streaming…</span>
                )}
              </div>
            </motion.div>
          ))}
        </div>

        <div className="chips-row">
          {chips.map((chip) => (
            <button key={chip} type="button" className="chip" onClick={() => void submit(chip)}>
              {chip}
            </button>
          ))}
          <button type="button" className="chip chip-ghost" onClick={onOpenSettings}>
            <IconPlus size={13} /> Model settings
          </button>
        </div>

        <form
          className="composer"
          onSubmit={(event) => {
            event.preventDefault();
            void submit(input);
          }}
        >
          <button
            type="button"
            className={`composer-mic ${listening ? 'is-listening' : ''}`}
            onClick={toggleMic}
            title="Ask by voice"
            aria-label="Ask by voice"
          >
            <IconMic size={19} />
          </button>
          <input
            value={input}
            onChange={(event) => setInput(event.target.value)}
            placeholder='Ask anything: "why do my knees cave in?"'
            aria-label="Ask the physio agent"
          />
          <button type="submit" className="composer-send" disabled={!input.trim() || thinking}>
            <IconArrow size={19} />
          </button>
        </form>
      </div>

      <aside className={`agent-rail ${expanded ? '' : 'is-collapsed'}`}>
        <button type="button" className="rail-toggle" onClick={() => setExpanded((v) => !v)}>
          <span className="rail-title">Live context</span>
          <span className="mono">{expanded ? 'hide' : 'show'}</span>
        </button>

        <AnimatePresence initial={false}>
          {expanded && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={motionTransition(springDefault)}
              className="rail-content"
            >
              <div className="context-profile">
                <span className="context-avatar">{profile.name.slice(0, 1)}</span>
                <div>
                  <strong>{profile.name}</strong>
                  <span className="muted tiny">{profile.tag}</span>
                </div>
              </div>

              <div className="context-rows">
                <div className="context-row">
                  <span>Exercise</span>
                  <b>{context.exerciseName}</b>
                </div>
                <div className="context-row">
                  <span>Reps this session</span>
                  <b className="mono">{context.reps}</b>
                </div>
                <div className="context-row">
                  <span>Average range</span>
                  <b className="mono">{Math.round(context.avgRom)}°</b>
                </div>
                <div className="context-row">
                  <span>Dominant fault</span>
                  <b>{context.dominantFault ? context.dominantFault.replace(/_/g, ' ').toLowerCase() : 'none'}</b>
                </div>
                <div className="context-row">
                  <span>Protocol</span>
                  <b>{rehab ? 'post-op safe ROM' : 'standard'}</b>
                </div>
                <div className="context-row">
                  <span>Weekly accuracy</span>
                  <b className="mono">{Math.round(weeklyAccuracy)}%</b>
                </div>
              </div>

              <div className="rail-last-rep">
                <span className="rail-title">Last captured rep</span>
                {lastRep ? (
                  <>
                    <p className="tiny muted">
                      Rep {lastRep.index} · {Math.round(lastRep.romDeg)}° range ·{' '}
                      {lastRep.faults.length ? lastRep.faults.map((f) => f.cue).join(' / ') : 'clean'}
                    </p>
                    {capture && (
                      <button type="button" className="btn btn-tonal small-btn full" onClick={() => onInspect(capture)}>
                        Show me my mistake <IconArrow size={15} />
                      </button>
                    )}
                  </>
                ) : (
                  <p className="tiny muted">Record a set in the live studio to open replay and fault-specific answers.</p>
                )}
              </div>

              <p className="rail-note">
                Fault codes, joint angles and the clinical matrix stay on this device. The optional online model
                receives only the session summary above.
              </p>
            </motion.div>
          )}
        </AnimatePresence>
      </aside>
    </section>
  );
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  onresult: ((event: { results?: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
}

export type { FaultCode };
