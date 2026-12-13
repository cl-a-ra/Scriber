import React, { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Bookmark, Check, Cpu, Feather, PenLine, RotateCcw, Send, Sparkles } from 'lucide-react';
import { ThemeConfig } from '../lib/themeStyles';
import { NEO_CSS, neoPalette, quoteSurfaces, type NeoSurface } from '../lib/neoStyles';
import { CLOSED_QUOTES } from '../lib/closedQuotes';
import { adjustSearch, applySignal, detectMood, pickQuote, type Adjustment } from '../lib/moodMatch';
import { detectTopics } from '../lib/quoteTopics';
import { loadKept, loadMoodProfile, newerProfile, pullMoodProfile, pushMoodProfile, saveKept, saveMoodProfileLocal, type KeptWords } from '../lib/moodStore';
import { generateOpenQuote } from '../lib/aiClient';
import { composeWithTone, type ComposeTone } from '../lib/quoteComposer';
import { CRISIS_MESSAGE, detectCrisis } from '../lib/safety';
import { cancelDownload, declineDownload, generateLocal, getLlmState, initLocalLlm, LOCAL_MODEL_ENABLED, isModelInstalled, offerDownload, removeLocalModel, startLocalModel, subscribeLlm } from '../lib/localLlm';
import { LOCAL_MODEL, writeWithModel } from '../lib/localLlmPrompt';
import { INTENTS, MOODS, type Intent, type Mood, type MoodProfile, type MoodSignalAction, type QuoteLength } from '../types/moodChat';

interface MoodChatProps { themeConfig: ThemeConfig; darkMode: boolean; userId: string | null }

const INTENT_LABELS: Record<Intent, { label: string; hint: string }> = {
  comfort: { label: 'Comfort', hint: 'Something gentle' },
  push: { label: 'A push', hint: 'A nudge to move' },
  perspective: { label: 'Perspective', hint: 'A different way to see it' },
};
const ACTIONS: { id: Adjustment; label: string }[] = [
  { id: 'softer', label: 'Softer' }, { id: 'stronger', label: 'Stronger' }, { id: 'shorter', label: 'Shorter' }, { id: 'another', label: 'Another' },
];
const cap = (word: string) => word[0].toUpperCase() + word.slice(1);

interface Shown { key: string; text: string; closedId?: string; openingId?: string; kind: 'closed' | 'built' | 'open' | 'care' | 'local' }
interface Search { intent: Intent; length?: QuoteLength }

export const MoodChat: React.FC<MoodChatProps> = ({ themeConfig, darkMode, userId }) => {
  const [mood, setMood] = useState<Mood | null>(null);
  const [intent, setIntent] = useState<Intent | null>(null);
  const [userText, setUserText] = useState('');
  const [draft, setDraft] = useState('');
  const [needMoodChip, setNeedMoodChip] = useState(false);
  const [search, setSearch] = useState<Search>({ intent: 'comfort' });
  const [seen, setSeen] = useState<string[]>([]);
  const [closed, setClosed] = useState<Shown | null>(null);
  const [built, setBuilt] = useState<Shown | null>(null);
  const [builtSearch, setBuiltSearch] = useState<Search>({ intent: 'comfort' });
  const [builtSeen, setBuiltSeen] = useState<string[]>([]);
  const [builtOpenings, setBuiltOpenings] = useState<string[]>([]);
  const [open, setOpen] = useState<Shown | null>(null);
  const [openBusy, setOpenBusy] = useState(false);
  const [openError, setOpenError] = useState('');
  const [openWords, setOpenWords] = useState('');
  const [local, setLocal] = useState<Shown | null>(null);
  const [localBusy, setLocalBusy] = useState(false);
  const [localSeen, setLocalSeen] = useState<string[]>([]);
  const [localNote, setLocalNote] = useState('');
  const llm = useSyncExternalStore(subscribeLlm, getLlmState);
  const modelInstalled = useSyncExternalStore(subscribeLlm, isModelInstalled);
  const [resolved, setResolved] = useState<Record<string, MoodSignalAction>>({});
  const [profile, setProfile] = useState<MoodProfile>(() => loadMoodProfile(userId));
  const [kept, setKept] = useState<KeptWords[]>(() => loadKept(userId));
  const profileRef = useRef(profile);
  const endRef = useRef<HTMLDivElement>(null);
  const pal = neoPalette(themeConfig, darkMode);
  const quote = quoteSurfaces(pal, mood);
  const fill = (surface: NeoSurface): React.CSSProperties => ({ backgroundColor: surface.bg, color: surface.fg });

  useEffect(() => { profileRef.current = profile; }, [profile]);
  useEffect(() => { if (LOCAL_MODEL_ENABLED) void initLocalLlm(); }, []);
  useEffect(() => {
    if (!userId) return;
    let alive = true;
    void pullMoodProfile(userId).then((cloud) => {
      if (!alive) return;
      const merged = newerProfile(profileRef.current, cloud);
      if (merged !== profileRef.current) { profileRef.current = merged; setProfile(merged); saveMoodProfileLocal(userId, merged); }
    });
    return () => { alive = false; };
  }, [userId]);
  useEffect(() => { endRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'end' }); }, [closed, built, open, local, intent, mood, openError]);

  const record = (action: MoodSignalAction, shown: Shown) => {
    if (!mood) return;
    const next = applySignal(profileRef.current, { quoteId: shown.closedId ?? '', mood, intent: search.intent, action, at: new Date().toISOString() });
    profileRef.current = next;
    setProfile(next);
    saveMoodProfileLocal(userId, next);
    if (userId) void pushMoodProfile(userId, next);
  };

  const showClosed = (forMood: Mood, nextSearch: Search, seenIds: string[]) => {
    const pick = pickQuote(CLOSED_QUOTES, { mood: forMood, intent: nextSearch.intent, length: nextSearch.length, profile: profileRef.current, seenIds, topics: detectTopics(userText) });
    setSearch(nextSearch);
    if (!pick) { setClosed(null); return; }
    setSeen([...seenIds, pick.id]);
    setClosed({ key: `${pick.id}-${seenIds.length}`, text: pick.text, closedId: pick.id, kind: 'closed' });
  };

  const submitFeeling = (event: React.FormEvent) => {
    event.preventDefault();
    const text = draft.trim();
    if (!text) return;
    setUserText(text); setOpenWords(text);
    const detected = detectMood(text);
    if (detected) { setMood(detected); setNeedMoodChip(false); } else setNeedMoodChip(true);
    setDraft('');
  };
  const chooseMood = (chosen: Mood) => { setMood(chosen); setNeedMoodChip(false); };
  const chooseIntent = (chosen: Intent) => { setIntent(chosen); if (mood) showClosed(mood, { intent: chosen }, []); };

  const adjust = (action: Adjustment) => {
    if (!mood || !closed) return;
    if (!resolved[closed.key]) record('skipped', closed);
    showClosed(mood, adjustSearch(search, action), seen);
  };
  const keep = (shown: Shown) => {
    if (resolved[shown.key]) return;
    record('saved', shown);
    setResolved((previous) => ({ ...previous, [shown.key]: 'saved' }));
    const next = [{ id: shown.key, text: shown.text, at: new Date().toISOString() }, ...kept].slice(0, 50);
    setKept(next); saveKept(userId, next);
  };

  // The built-in writer: instant, offline, no AI model. Words about self-harm get a caring message instead.
  const writeBuilt = (tone: ComposeTone = 'default') => {
    const words = openWords.trim();
    if (!words || !mood) return;
    setOpenError('');
    const base = built && built.kind === 'built' ? builtSearch : search;
    const seenIds = built && built.kind === 'built' ? builtSeen : seen;
    const result = composeWithTone({ text: words, mood, intent: base.intent, length: base.length, profile: profileRef.current, seenIds, avoidOpenings: builtOpenings }, tone);
    if (!result) { setBuilt(null); setOpenError('I could not find words for that just now.'); return; }
    if (result.source === 'care') { setBuilt({ key: `care-${Date.now()}`, text: result.text, kind: 'care' }); setOpen(null); return; }
    setBuiltSearch(result.search);
    setBuiltSeen([...seenIds, result.closedId]);
    if (result.openingId) setBuiltOpenings([...builtOpenings, result.openingId]);
    setBuilt({ key: `built-${builtSeen.length}-${Date.now()}`, text: result.text, closedId: result.closedId, openingId: result.openingId, kind: 'built' });
  };
  const adjustBuilt = (action: Adjustment) => {
    if (built && built.kind === 'built' && !resolved[built.key]) record('skipped', built);
    writeBuilt(action);
  };

  // Optional upgrade: ask the AI model. If it fails, the built-in quote stays on screen.
  const requestOpen = async (tone: 'softer' | 'stronger' | 'shorter' | 'default' = 'default') => {
    const words = openWords.trim();
    if (!words || openBusy) return;
    if (detectCrisis(words)) { writeBuilt(); return; }
    setOpenBusy(true); setOpenError('');
    try {
      const result = await generateOpenQuote({ text: words, ...(mood ? { mood } : {}), intent: search.intent, tone });
      if (result.text === CRISIS_MESSAGE) { setBuilt({ key: `care-${Date.now()}`, text: result.text, kind: 'care' }); setOpen(null); return; }
      setOpen({ key: `open-${Date.now()}`, text: result.text, kind: 'open' });
    } catch (error) {
      setOpenError(error instanceof Error ? error.message : 'Could not write a quote just now.');
    } finally {
      setOpenBusy(false);
    }
  };
  const adjustOpen = (action: Adjustment) => {
    if (open && !resolved[open.key]) record('skipped', open);
    void requestOpen(action === 'another' ? 'default' : action);
  };
  // Optional: the person's own model, running on this device. Crisis words never reach it; any failure falls back to the built-in writer.
  const writeLocal = async (tone: ComposeTone = 'default') => {
    const words = openWords.trim();
    if (!words || !mood || localBusy) return;
    if (detectCrisis(words)) { writeBuilt(); setLocal(null); return; }
    setLocalBusy(true); setOpenError(''); setLocalNote('');
    try {
      if (llm.kind !== 'ready') {
        await startLocalModel();
        if (getLlmState().kind !== 'ready') return;
      }
      const base = built && built.kind === 'built' ? builtSearch : search;
      const result = await writeWithModel({ text: words, mood, intent: base.intent, length: base.length, tone, profile: profileRef.current, seenIds: localSeen, avoidOpenings: builtOpenings }, generateLocal);
      if (result.source === 'care') { setBuilt({ key: `care-${Date.now()}`, text: result.text, kind: 'care' }); setLocal(null); return; }
      if (result.source === 'model') {
        if (result.nearestId) setLocalSeen([...localSeen, result.nearestId]);
        setLocal({ key: `local-${Date.now()}`, text: result.text, closedId: result.nearestId, kind: 'local' });
        return;
      }
      setLocal(null); setLocalNote('Used the built-in writer this time.');
      const composed = result.composed;
      if (!composed || composed.source === 'care') { setOpenError('I could not find words for that just now.'); return; }
      setBuiltSearch(composed.search);
      setBuiltSeen([...builtSeen, composed.closedId]);
      if (composed.openingId) setBuiltOpenings([...builtOpenings, composed.openingId]);
      setBuilt({ key: `built-${builtSeen.length}-${Date.now()}`, text: composed.text, closedId: composed.closedId, openingId: composed.openingId, kind: 'built' });
    } finally {
      setLocalBusy(false);
    }
  };
  const adjustLocal = (action: Adjustment) => {
    if (local && !resolved[local.key]) record('skipped', local);
    void writeLocal(action);
  };
  const localButtonClick = () => { if (modelInstalled || llm.kind === 'ready') void writeLocal(); else offerDownload(); };
  const restart = () => {
    setMood(null); setIntent(null); setUserText(''); setDraft(''); setNeedMoodChip(false); setSeen([]);
    setClosed(null); setBuilt(null); setBuiltSeen([]); setBuiltOpenings([]); setOpen(null); setOpenError(''); setOpenWords(''); setResolved({}); setLocal(null); setLocalSeen([]); setLocalNote('');
  };

  const bot = (children: React.ReactNode) => (
    <div className="neo-box max-w-[88%] px-4 py-3 text-[13px] font-medium leading-relaxed" style={fill(pal.bot)}>{children}</div>
  );
  const chip = (label: string, onClick: () => void, color: NeoSurface, selected = false, hint?: string) => (
    <button type="button" key={label} onClick={onClick} aria-pressed={selected} title={hint}
      className="neo-btn px-4 text-[13px]"
      style={fill(selected ? pal.selected : color)}>{label}</button>
  );
  const moodChips = (label: string) => <div className="flex flex-wrap gap-2" role="group" aria-label={label}>{MOODS.map((m) => chip(cap(m), () => chooseMood(m), pal.mood[m]))}</div>;
  const quoteCard = (shown: Shown, onAdjust: (action: Adjustment) => void, label: string) => {
    const cardColor = shown.kind === 'open' || shown.kind === 'local' ? quote.ai : shown.kind === 'built' ? quote.built : mood ? pal.moodSoft[mood] : pal.closed;
    const Icon = shown.kind === 'open' ? Sparkles : shown.kind === 'local' ? Cpu : shown.kind === 'built' ? PenLine : Feather;
    const stickerColor = shown.kind === 'closed' ? pal.warmToCool[3] : shown.kind === 'built' ? pal.warmToCool[1] : pal.warmToCool[4];
    return (
    <figure className={`neo-box neo-card max-w-[92%] p-4 sm:p-5 ${shown.kind === 'open' ? 'neo-tilt-r' : 'neo-tilt-l'}`} style={fill(cardColor)}>
      <span className="neo-sticker" aria-hidden="true" style={fill(stickerColor)}><Icon size={15} /></span>
      <figcaption className="mb-2 flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider">
        <Icon size={13} />{label}
      </figcaption>
      <blockquote className="font-display text-[15px] sm:text-base font-semibold leading-snug">{shown.text}</blockquote>
      <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label={`Adjust: ${label}`}>
        {ACTIONS.map(({ id, label: actionLabel }, index) => (
          <button key={id} type="button" onClick={() => onAdjust(id)} disabled={(shown.kind === 'open' && openBusy) || (shown.kind === 'local' && localBusy)}
            className="neo-btn px-3.5 text-xs" style={fill(pal.action[index])}>{actionLabel}</button>
        ))}
        <button type="button" onClick={() => keep(shown)} disabled={Boolean(resolved[shown.key])}
          className="neo-btn neo-save inline-flex items-center gap-1.5 px-3.5 text-xs" style={fill(pal.save)}>
          {resolved[shown.key] ? <Check size={14} /> : <Bookmark size={14} />}{resolved[shown.key] ? 'Saved' : 'Save'}
        </button>
      </div>
    </figure>
    );
  };

  return (
    <section aria-labelledby="mood-chat-title" className="neo-mood max-w-2xl mx-auto animate-fade-in" style={{ '--neo-ink': pal.ink, '--neo-bg': pal.bg, '--neo-dot': pal.dot } as React.CSSProperties}>
      <style>{NEO_CSS}</style>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div className="neo-box neo-tilt-l px-4 py-3" style={fill(mood ? pal.mood[mood] : pal.vivid[0])}>
          <h1 id="mood-chat-title" className="font-genz text-lg sm:text-xl font-bold tracking-tight">Mood chat</h1>
          <p className="text-[13px] font-medium">Tell me how you feel. I will find words that fit.</p>
        </div>
        {(mood || userText) && (
          <button type="button" onClick={restart} className="neo-btn inline-flex items-center gap-1.5 px-3 text-xs" style={fill(pal.chipOff)}>
            <RotateCcw size={14} />Start over
          </button>
        )}
      </div>

      <div className="space-y-3" aria-live="polite">
        {bot(<>Hey, how are you feeling right now?</>)}
        {!mood && !needMoodChip && moodChips('Pick a mood')}
        {userText && <div className="neo-box ml-auto max-w-[88%] px-4 py-3 text-[13px] font-bold" style={fill(mood ? pal.mood[mood] : pal.user)}>{userText}</div>}
        {needMoodChip && !mood && <>
          {bot(<>I want to get this right. Which of these is closest?</>)}
          {moodChips('Pick the closest mood')}
        </>}
        {mood && !userText && <div className="neo-box ml-auto w-fit px-4 py-3 text-[13px] font-bold" style={fill(pal.mood[mood])}>{cap(mood)}</div>}
        {mood && <>
          {bot(<>Thank you for telling me ({mood}). Would you like <strong>comfort, a push, or perspective</strong>?</>)}
          <div className="flex flex-wrap gap-2" role="group" aria-label="What kind of words">
            {INTENTS.map((i) => chip(INTENT_LABELS[i].label, () => chooseIntent(i), pal.intent[i], intent === i, INTENT_LABELS[i].hint))}
          </div>
        </>}
        {mood && intent && !closed && bot(<>I do not have a quote for that yet. Try another mood or kind of words.</>)}
        {closed && <>
          {quoteCard(closed, adjust, 'From the Scriber collection')}
          {bot(<>Want one written just for your words? Tell me a little about what is happening.</>)}
          <div className="neo-box neo-field p-3" style={fill(pal.bot)}>
            <label htmlFor="mood-open-words" className="sr-only">What is happening</label>
            <textarea id="mood-open-words" value={openWords} onChange={(event) => setOpenWords(event.target.value.slice(0, 600))} rows={3}
              placeholder="e.g. My boss shouted at me in front of everyone and I smiled through it."
              className="w-full resize-none bg-transparent p-1 text-[13px] font-medium outline-none placeholder:opacity-70" />
            <div className="mt-2 flex flex-wrap gap-2">
              <button type="button" onClick={() => writeBuilt()} disabled={!openWords.trim()}
                className="neo-btn inline-flex items-center gap-1.5 px-4 text-[13px]" style={fill(pal.user)}>
                <PenLine size={15} />{built ? 'Write a new one' : 'Write one for me'}
              </button>
              <button type="button" onClick={() => void requestOpen()} disabled={!openWords.trim() || openBusy}
                className="neo-btn inline-flex items-center gap-1.5 px-4 text-[13px]" style={fill(quote.ai)}>
                <Sparkles size={15} />{openBusy ? 'Asking the AI...' : 'Try an AI-written one'}
              </button>
              {LOCAL_MODEL_ENABLED && llm.kind !== 'unsupported' && llm.kind !== 'downloading' && llm.kind !== 'consent' && (
                <button type="button" onClick={localButtonClick} disabled={!openWords.trim() || localBusy}
                  className="neo-btn inline-flex items-center gap-1.5 px-4 text-[13px]" style={fill(pal.selected)}>
                  <Cpu size={15} />{localBusy ? (llm.kind === 'ready' ? 'Writing...' : 'Getting ready...') : modelInstalled || llm.kind === 'ready' ? 'Write with my own model' : 'Use my own model'}
                </button>
              )}
            </div>
            {LOCAL_MODEL_ENABLED && llm.kind === 'consent' && (
              <div className="mt-3 p-3 text-[13px] font-medium" style={{ ...fill(pal.built), border: '3px solid var(--neo-ink)' }}>
                <p>This downloads a small model once (~{LOCAL_MODEL.approxMb} MB) to this device. It runs offline after that. You can remove it any time.</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <button type="button" onClick={() => void startLocalModel()} className="neo-btn px-4 text-[13px]" style={fill(pal.user)}>Download</button>
                  <button type="button" onClick={declineDownload} className="neo-btn px-4 text-[13px]" style={fill(pal.chipOff)}>Not now</button>
                </div>
              </div>
            )}
            {LOCAL_MODEL_ENABLED && llm.kind === 'downloading' && (
              <div className="mt-3 p-3 text-[13px] font-medium" style={{ ...fill(pal.built), border: '3px solid var(--neo-ink)' }}>
                <p>{llm.percent > 0 ? `Downloading the model: ${llm.percent}%` : 'Getting the model ready...'}</p>
                <div role="progressbar" aria-label="Model download" aria-valuemin={0} aria-valuemax={100} aria-valuenow={llm.percent} className="mt-2 h-3 w-full overflow-hidden" style={{ border: '3px solid var(--neo-ink)', backgroundColor: pal.bot.bg }}>
                  <div className="h-full" style={{ width: `${llm.percent}%`, backgroundColor: pal.selected.bg }} />
                </div>
                <button type="button" onClick={cancelDownload} className="neo-btn mt-2 px-4 text-[13px]" style={fill(pal.chipOff)}>Cancel</button>
              </div>
            )}
            {LOCAL_MODEL_ENABLED && (modelInstalled || llm.kind === 'ready') && (
              <p className="mt-2 text-[11px] font-semibold">
                Your own model lives on this device.{' '}
                <button type="button" onClick={() => void removeLocalModel()} className="underline font-extrabold">Remove model from this device</button>
              </p>
            )}
            {LOCAL_MODEL_ENABLED && llm.kind === 'unsupported' && <p className="mt-2 text-[11px] font-semibold">{llm.reason} The built-in writer works everywhere.</p>}
          </div>
        </>}
        {built?.kind === 'built' && quoteCard(built, adjustBuilt, 'Put together for your words')}
        {built?.kind === 'care' && <div role="status" className="neo-box max-w-[92%] p-4 text-base font-semibold leading-relaxed" style={{ ...fill(pal.care), borderStyle: 'dashed' }}>{built.text}</div>}
        {localNote && built?.kind === 'built' && <p role="status" className="text-[11px] font-semibold">{localNote}</p>}
        {LOCAL_MODEL_ENABLED && llm.kind === 'error' && <p role="alert" className="neo-box max-w-[92%] p-3 text-[13px] font-bold" style={fill(pal.error)}>{llm.message}</p>}
        {openError && <p role="alert" className="neo-box max-w-[92%] p-3 text-[13px] font-bold" style={fill(pal.error)}>{openError} {built?.kind === 'built' ? 'The quote above is still yours to keep.' : 'The collection quote above is still yours to keep.'}</p>}
        {open && quoteCard(open, adjustOpen, 'Written by AI for your words')}
        {LOCAL_MODEL_ENABLED && local && quoteCard(local, adjustLocal, "Written by Scriber's own model for your words")}
        <div ref={endRef} />
      </div>

      {!mood && !needMoodChip && (
        <form onSubmit={submitFeeling} className="neo-box neo-field mt-5 flex items-end gap-2 p-2" style={fill(pal.bot)}>
          <label htmlFor="mood-free-text" className="sr-only">Describe how you feel</label>
          <textarea id="mood-free-text" value={draft} onChange={(event) => setDraft(event.target.value.slice(0, 600))} rows={2}
            onKeyDown={(event) => { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); event.currentTarget.form?.requestSubmit(); } }}
            placeholder="Or tell me in your own words..." className="min-w-0 flex-1 resize-none bg-transparent px-2 py-1 text-[13px] font-medium outline-none placeholder:opacity-70" />
          <button type="submit" disabled={!draft.trim()} aria-label="Send" className="neo-btn min-w-11 flex items-center justify-center" style={fill(pal.user)}><Send size={17} /></button>
        </form>
      )}

      {kept.length > 0 && (
        <details className="neo-box mt-6 p-3 text-[13px]" style={fill(pal.bot)}>
          <summary className="cursor-pointer font-extrabold">Words you kept ({kept.length})</summary>
          <ul className="mt-3 space-y-2">{kept.map((item) => <li key={item.id} className="rounded-md p-3 font-semibold" style={{ ...fill(pal.built), border: '3px solid var(--neo-ink)' }}>{item.text}</li>)}</ul>
        </details>
      )}
    </section>
  );
};
