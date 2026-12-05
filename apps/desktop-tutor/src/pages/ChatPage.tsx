import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import {
  ArrowUp,
  Bug,
  Check,
  Copy,
  Eye,
  EyeOff,
  FileCode2,
  KeyRound,
  ListTree,
  MessageSquarePlus,
  Paperclip,
  PanelLeft,
  RotateCcw,
  Settings2,
  Sparkles,
  Square,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';
import { Markdown } from '../components/chat/Markdown';
import {
  CLAUDE_MODELS,
  ChatError,
  deleteChat,
  newChatId,
  readChats,
  readSettings,
  saveChat,
  saveSettings,
  sendChat,
  titleFor,
  type Chat,
  type ChatMessage,
  type ChatSettings,
} from '../lib/chat';
import { navigate } from '../lib/router';
import '../styles/chat.css';

const STARTERS = [
  { icon: Bug, title: 'Find and fix errors', text: 'Find the errors in this code and give me the corrected version:\n\n```\n\n```', caret: -4 },
  { icon: ListTree, title: 'Explain code line by line', text: 'Explain this code line by line, simply:\n\n```\n\n```', caret: -4 },
  { icon: Wand2, title: 'Write a prompt for me', text: 'Write a clear, detailed prompt I can give an AI to ', caret: 0 },
  { icon: FileCode2, title: 'Build something', text: 'Write the HTML, CSS and JavaScript for a responsive ', caret: 0 },
];
const EXAMPLES = ["What's the difference between let, const and var?", 'How does flexbox differ from grid?', 'Why is my fetch() returning a Promise?', 'Give me a 4-week plan to learn React'];

const EXT_LANG: Record<string, string> = { js: 'js', mjs: 'js', jsx: 'jsx', ts: 'ts', tsx: 'tsx', py: 'python', java: 'java', html: 'html', htm: 'html', css: 'css', json: 'json', md: 'markdown', sql: 'sql', c: 'c', cpp: 'cpp', cs: 'csharp', go: 'go', rs: 'rust', php: 'php', rb: 'ruby', kt: 'kotlin', swift: 'swift', dart: 'dart', sh: 'bash', yml: 'yaml', yaml: 'yaml', xml: 'xml' };

/** "Ask Drona": a ChatGPT/Claude-style assistant for code questions, fixes, prompts and anything else. */
export default function ChatPage({ chatId }: { chatId?: string }) {
  const [settings, setSettings] = useState<ChatSettings>(readSettings);
  const [chats, setChats] = useState<Chat[]>(readChats);
  const [current, setCurrent] = useState<Chat | null>(() => (chatId ? (readChats().find((c) => c.id === chatId) ?? null) : null));
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [sideOpen, setSideOpen] = useState(false);
  const [note, setNote] = useState('');
  const abort = useRef<AbortController | null>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const stick = useRef(true);
  const file = useRef<HTMLInputElement>(null);

  // Open the conversation named in the address (#/chat/<id>).
  useEffect(() => {
    if ((chatId ?? null) === (current?.id ?? null)) return;
    abort.current?.abort();
    setCurrent(chatId ? (readChats().find((c) => c.id === chatId) ?? null) : null);
    stick.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chatId]);

  useEffect(() => () => abort.current?.abort(), []);

  // Keep the newest words in view while a reply streams, unless the student scrolled up to read.
  useEffect(() => {
    const el = log.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  }, [current]);
  const onScroll = () => {
    const el = log.current;
    if (el) stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
  };

  // The composer grows with what's typed or pasted, up to a limit.
  useEffect(() => {
    const el = input.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 260)}px`;
  }, [draft]);

  const flash = (t: string) => {
    setNote(t);
    setTimeout(() => setNote(''), 2600);
  };

  const run = useCallback(
    async (chat: Chat) => {
      const ctrl = new AbortController();
      abort.current = ctrl;
      setBusy(true);
      stick.current = true;
      let text = '';
      let frame = 0;
      const base = chat.messages;
      const show = (extra: Partial<ChatMessage> = {}) =>
        setCurrent((c) => (c && c.id === chat.id ? { ...c, messages: [...base, { role: 'assistant', content: text, ...extra }] } : c));
      show();
      let final: ChatMessage;
      try {
        const via = await sendChat(base, settings, {
          signal: ctrl.signal,
          onText: (d) => {
            text += d;
            // Paint at most once per frame; long replies stay smooth.
            if (!frame) frame = requestAnimationFrame(() => ((frame = 0), show()));
          },
        });
        final = { role: 'assistant', content: text || '_(No answer came back. Try again.)_', via };
      } catch (e) {
        if ((e as Error).name === 'AbortError') {
          final = { role: 'assistant', content: text ? `${text}\n\n_(Stopped.)_` : '_(Stopped.)_', via: 'stopped' };
        } else {
          final = { role: 'assistant', content: e instanceof ChatError ? e.message : `Something went wrong: ${(e as Error).message}`, error: true, via: e instanceof ChatError ? e.code : 'http' };
          if (e instanceof ChatError && (e.code === 'needs-key' || e.code === 'bad-key')) setShowSettings(true);
        }
      }
      cancelAnimationFrame(frame);
      const done: Chat = { ...chat, messages: [...base, final], updated: Date.now() };
      // Only keep chats that are still open; a stopped chat the student left is saved too.
      saveChat(done);
      setChats(readChats());
      setCurrent((c) => (c && c.id === chat.id ? done : c));
      if (abort.current === ctrl) abort.current = null;
      setBusy(false);
    },
    [settings],
  );

  const send = (raw?: string) => {
    const text = (raw ?? draft).trim();
    if (!text || busy) return;
    const now = Date.now();
    const chat: Chat = current
      ? { ...current, messages: [...current.messages, { role: 'user', content: text }], updated: now }
      : { id: newChatId(), title: titleFor(text), messages: [{ role: 'user', content: text }], updated: now };
    setDraft('');
    setCurrent(chat);
    saveChat(chat);
    setChats(readChats());
    if (!current) navigate(`/chat/${chat.id}`);
    void run(chat);
  };

  const regenerate = () => {
    if (!current || busy) return;
    const msgs = [...current.messages];
    while (msgs.length && msgs[msgs.length - 1]!.role === 'assistant') msgs.pop();
    if (!msgs.length) return;
    const chat = { ...current, messages: msgs };
    setCurrent(chat);
    void run(chat);
  };

  const editLast = () => {
    if (!current || busy) return;
    const msgs = [...current.messages];
    while (msgs.length && msgs[msgs.length - 1]!.role === 'assistant') msgs.pop();
    const last = msgs.pop();
    if (!last) return;
    const chat = { ...current, messages: msgs, updated: Date.now() };
    setCurrent(chat);
    saveChat(chat);
    setDraft(last.content);
    input.current?.focus();
  };

  const startNew = () => {
    abort.current?.abort();
    setCurrent(null);
    setDraft('');
    setSideOpen(false);
    navigate('/chat');
    setTimeout(() => input.current?.focus(), 0);
  };

  const remove = (id: string) => {
    deleteChat(id);
    setChats(readChats());
    if (current?.id === id) startNew();
  };

  const useStarter = (text: string, caret: number) => {
    setDraft(text);
    requestAnimationFrame(() => {
      const el = input.current;
      if (!el) return;
      el.focus();
      const at = text.length + caret;
      el.setSelectionRange(at, at);
    });
  };

  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      send();
    } else if (e.key === 'Escape' && busy) abort.current?.abort();
  };

  const attach = (f: File | undefined) => {
    if (!f) return;
    if (f.size > 300_000) return flash('That file is too big to paste into a chat (300 KB max).');
    const reader = new FileReader();
    reader.onload = () => {
      const ext = f.name.split('.').pop()?.toLowerCase() ?? '';
      const block = `\`${f.name}\`:\n\n\`\`\`${EXT_LANG[ext] ?? ext}\n${String(reader.result).replace(/\s+$/, '')}\n\`\`\`\n`;
      setDraft((d) => (d.trim() ? `${d.replace(/\s+$/, '')}\n\n${block}` : `${block}\n`));
      input.current?.focus();
    };
    reader.readAsText(f);
  };

  const model = settings.provider === 'claude' ? (CLAUDE_MODELS.find((m) => m.id === settings.claudeModel)?.label ?? settings.claudeModel) : 'Local model (Ollama)';
  const msgs = current?.messages ?? [];
  const lastAssistant = msgs.length && msgs[msgs.length - 1]!.role === 'assistant' ? msgs.length - 1 : -1;
  const groups = useMemo(() => groupChats(chats), [chats]);

  return (
    <div className={`chat-page ${sideOpen ? 'side-open' : ''}`}>
      <aside className="chat-side" aria-label="Conversations">
        <button className="chat-new" onClick={startNew}>
          <MessageSquarePlus size={17} /> New chat
        </button>
        <div className="chat-list">
          {chats.length === 0 && <p className="chat-list-empty">Your conversations will appear here.</p>}
          {groups.map(([label, list]) => (
            <div key={label}>
              <h4>{label}</h4>
              {list.map((c) => (
                <div key={c.id} className={`chat-item ${c.id === current?.id ? 'on' : ''}`}>
                  <button
                    className="chat-item-open"
                    onClick={() => {
                      setSideOpen(false);
                      navigate(`/chat/${c.id}`);
                    }}
                    title={c.title}
                  >
                    {c.title}
                  </button>
                  <button className="chat-item-del" onClick={() => remove(c.id)} aria-label={`Delete "${c.title}"`}>
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
            </div>
          ))}
        </div>
      </aside>
      {sideOpen && <button className="chat-scrim" aria-label="Close conversations" onClick={() => setSideOpen(false)} />}

      <section className="chat-main">
        <header className="chat-head">
          <button className="chat-icon-btn chat-side-toggle" onClick={() => setSideOpen(true)} aria-label="Show conversations">
            <PanelLeft size={18} />
          </button>
          <div className="chat-head-title">
            <strong>{current?.title ?? 'Ask Drona'}</strong>
            <button className="chat-model" onClick={() => setShowSettings(true)}>
              <Sparkles size={13} /> {model}
            </button>
          </div>
          <button className="chat-icon-btn" onClick={startNew} aria-label="New chat">
            <MessageSquarePlus size={18} />
          </button>
          <button className="chat-icon-btn" onClick={() => setShowSettings(true)} aria-label="Chat settings">
            <Settings2 size={18} />
          </button>
        </header>

        <div className="chat-log" ref={log} onScroll={onScroll}>
          {msgs.length === 0 ? (
            <div className="chat-empty">
              <span className="chat-empty-badge">
                <Sparkles size={26} />
              </span>
              <h1>What can I help you with?</h1>
              <p>Paste your code and ask me to find the errors, explain it, or improve it. Ask for a prompt, a plan, or anything else.</p>
              <div className="chat-starters">
                {STARTERS.map((s) => (
                  <button key={s.title} onClick={() => useStarter(s.text, s.caret)}>
                    <s.icon size={18} />
                    <span>{s.title}</span>
                  </button>
                ))}
              </div>
              <div className="chat-examples">
                {EXAMPLES.map((q) => (
                  <button key={q} onClick={() => send(q)}>
                    {q}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="chat-thread">
              {msgs.map((m, i) =>
                m.role === 'user' ? (
                  <div key={i} className="msg msg-user">
                    <div className="msg-bubble">
                      <Markdown text={m.content} />
                    </div>
                  </div>
                ) : (
                  <div key={i} className={`msg msg-ai ${m.error ? 'msg-error' : ''}`}>
                    <span className="msg-avatar" aria-hidden="true">
                      <Sparkles size={15} />
                    </span>
                    <div className="msg-body">
                      {m.content ? (
                        <div className="md">
                          <Markdown text={m.content} />
                          {busy && i === msgs.length - 1 && <span className="msg-caret" />}
                        </div>
                      ) : (
                        <div className="msg-thinking" aria-label="Drona is thinking">
                          <i />
                          <i />
                          <i />
                        </div>
                      )}
                      {m.error && (m.via === 'needs-key' || m.via === 'bad-key' || m.via === 'offline') && (
                        <button className="btn btn-sm" onClick={() => setShowSettings(true)}>
                          <KeyRound size={14} /> Open chat settings
                        </button>
                      )}
                      {!(busy && i === msgs.length - 1) && m.content && (
                        <div className="msg-tools">
                          {!m.error && <CopyButton text={m.content} />}
                          {i === lastAssistant && (
                            <>
                              <button onClick={regenerate} title="Ask again">
                                <RotateCcw size={14} /> {m.error ? 'Try again' : 'Regenerate'}
                              </button>
                              <button onClick={editLast} title="Edit your question">
                                Edit question
                              </button>
                            </>
                          )}
                          {m.via && !m.error && m.via !== 'stopped' && <span className="msg-via">{m.via}</span>}
                        </div>
                      )}
                    </div>
                  </div>
                ),
              )}
            </div>
          )}
        </div>

        <div className="chat-compose">
          {note && <div className="chat-note">{note}</div>}
          <div className="chat-box">
            <textarea
              ref={input}
              value={draft}
              rows={1}
              placeholder="Ask anything, or paste your code…"
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={onKey}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                if (e.dataTransfer.files[0]) {
                  e.preventDefault();
                  attach(e.dataTransfer.files[0]);
                }
              }}
              aria-label="Message Drona"
            />
            <div className="chat-box-row">
              <button className="chat-icon-btn" onClick={() => file.current?.click()} aria-label="Attach a code file" title="Attach a code file">
                <Paperclip size={18} />
              </button>
              <input
                ref={file}
                type="file"
                hidden
                accept=".js,.mjs,.jsx,.ts,.tsx,.py,.java,.html,.htm,.css,.json,.md,.txt,.sql,.c,.cpp,.h,.cs,.go,.rs,.php,.rb,.kt,.swift,.dart,.sh,.yml,.yaml,.xml,.csv"
                onChange={(e) => {
                  attach(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
              <span className="chat-hint">Enter to send · Shift+Enter for a new line</span>
              {busy ? (
                <button className="chat-send stop" onClick={() => abort.current?.abort()} aria-label="Stop">
                  <Square size={14} fill="currentColor" />
                </button>
              ) : (
                <button className="chat-send" onClick={() => send()} disabled={!draft.trim()} aria-label="Send">
                  <ArrowUp size={18} />
                </button>
              )}
            </div>
          </div>
          <p className="chat-foot">Drona can make mistakes. Run and test code before you rely on it.</p>
        </div>
      </section>

      {showSettings && (
        <SettingsPanel
          value={settings}
          onClose={() => setShowSettings(false)}
          onSave={(s) => {
            saveSettings(s);
            setSettings(s);
            setShowSettings(false);
            flash('Chat settings saved.');
          }}
        />
      )}
    </div>
  );
}

function groupChats(chats: Chat[]): [string, Chat[]][] {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const t = today.getTime();
  const buckets: [string, (u: number) => boolean][] = [
    ['Today', (u) => u >= t],
    ['Yesterday', (u) => u >= t - 86_400_000],
    ['Last 7 days', (u) => u >= t - 7 * 86_400_000],
    ['Older', () => true],
  ];
  const out: [string, Chat[]][] = buckets.map(([l]) => [l, []]);
  for (const c of chats) out[buckets.findIndex(([, f]) => f(c.updated))]![1].push(c);
  return out.filter(([, l]) => l.length);
}

function CopyButton({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      onClick={() =>
        navigator.clipboard?.writeText(text).then(() => {
          setDone(true);
          setTimeout(() => setDone(false), 1200);
        })
      }
      title="Copy answer"
    >
      {done ? <Check size={14} /> : <Copy size={14} />} {done ? 'Copied' : 'Copy'}
    </button>
  );
}

function SettingsPanel({ value, onClose, onSave }: { value: ChatSettings; onClose: () => void; onSave: (s: ChatSettings) => void }) {
  const [s, setS] = useState(value);
  const [reveal, setReveal] = useState(false);
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="chat-modal" role="dialog" aria-modal="true" aria-label="Chat settings" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="chat-modal-card">
        <div className="chat-modal-head">
          <h2>Chat settings</h2>
          <button className="chat-icon-btn" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>
        <p className="chat-modal-lead">Choose the AI that answers you.</p>
        <div className="chat-providers" role="radiogroup">
          <button role="radio" aria-checked={s.provider === 'claude'} className={s.provider === 'claude' ? 'on' : ''} onClick={() => setS({ ...s, provider: 'claude' })}>
            <strong>Claude</strong>
            <small>The best answers for code, fixes and prompts. Uses your own Anthropic API key.</small>
          </button>
          <button role="radio" aria-checked={s.provider === 'ollama'} className={s.provider === 'ollama' ? 'on' : ''} onClick={() => setS({ ...s, provider: 'ollama' })}>
            <strong>Local model</strong>
            <small>Free and private, runs on this computer with Ollama. Answers are simpler.</small>
          </button>
        </div>

        {s.provider === 'claude' ? (
          <>
            <label className="chat-field">
              <span>Anthropic API key</span>
              <div className="chat-key">
                <input
                  type={reveal ? 'text' : 'password'}
                  value={s.claudeKey}
                  placeholder="sk-ant-…"
                  autoComplete="off"
                  spellCheck={false}
                  onChange={(e) => setS({ ...s, claudeKey: e.target.value })}
                />
                <button type="button" className="chat-icon-btn" onClick={() => setReveal((r) => !r)} aria-label={reveal ? 'Hide key' : 'Show key'}>
                  {reveal ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
              <small>
                Your key stays on this device and is sent only to Anthropic. Create one at{' '}
                <a href="https://console.anthropic.com/settings/keys" target="_blank" rel="noopener noreferrer">
                  console.anthropic.com
                </a>
                .
              </small>
            </label>
            <label className="chat-field">
              <span>Model</span>
              <select value={s.claudeModel} onChange={(e) => setS({ ...s, claudeModel: e.target.value })}>
                {CLAUDE_MODELS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}: {m.note}
                  </option>
                ))}
              </select>
            </label>
          </>
        ) : (
          <div className="chat-ollama">
            <p>To use a local model:</p>
            <ol>
              <li>
                Install Ollama from{' '}
                <a href="https://ollama.com" target="_blank" rel="noopener noreferrer">
                  ollama.com
                </a>
                .
              </li>
              <li>
                Run <code>ollama pull qwen2.5-coder</code> in a terminal.
              </li>
              <li>Keep Ollama running, then ask your question here.</li>
            </ol>
          </div>
        )}

        <div className="chat-modal-actions">
          <button className="btn btn-quiet" onClick={onClose}>
            Cancel
          </button>
          <button className="btn" onClick={() => onSave({ ...s, claudeKey: s.claudeKey.trim() })}>
            Save
          </button>
        </div>
      </div>
    </div>
  );
}
