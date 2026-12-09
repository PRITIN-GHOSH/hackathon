import { useState } from 'react';
import type { UiLanguage } from '../shared/types.ts';

export function IncidentTimeline({ language }: { language: UiLanguage }) {
  const [draft, setDraft] = useState('');
  const [notes, setNotes] = useState<{ time: number; text: string }[]>([]);
  const hindi = language === 'hi';
  const dates = new Intl.DateTimeFormat(hindi ? 'hi-IN' : 'en-IN', {
    dateStyle: 'medium', timeStyle: 'short',
  });

  return (
    <details className="rounded-xl border border-slate-300 bg-white p-5 text-slate-900 print:hidden">
      <summary className="cursor-pointer font-display font-bold">
        {hindi ? 'घटना की समयरेखा' : 'Incident timeline'}
      </summary>
      <p className="mt-3 text-sm text-slate-600">
        {hindi ? 'नोट केवल इस टैब में रहते हैं। पेज रीफ़्रेश करने या पूरा रीसेट करने पर वे मिट जाते हैं।' : 'Notes stay in this tab. Refreshing the page or resetting the report clears them.'}
      </p>
      <form className="my-4 space-y-2" onSubmit={event => {
        event.preventDefault();
        const text = draft.trim();
        if (!text) return;
        const entry = { time: Date.now(), text };
        setNotes(previous => [...previous, entry]);
        setDraft('');
      }}>
        <label className="block text-sm font-semibold" htmlFor="incident-note">
          {hindi ? 'क्या हुआ?' : 'What happened?'}
        </label>
        <textarea id="incident-note" rows={2} maxLength={2000} value={draft}
          onChange={event => setDraft(event.target.value)}
          className="w-full rounded-lg border border-slate-400 bg-white p-3 text-slate-900" />
        <button disabled={!draft.trim()} className="rounded-lg bg-teal-700 px-4 py-2 font-semibold text-white disabled:opacity-50">
          {hindi ? 'नोट जोड़ें' : 'Add note'}
        </button>
      </form>
      <ol aria-live="polite" className="space-y-3">
        {notes.map((note, index) => (
          <li key={index} className="border-l-2 border-teal-600 pl-3">
            <time dateTime={new Date(note.time).toISOString()} className="text-xs text-slate-600">{dates.format(note.time)}</time>
            <p className="whitespace-pre-wrap break-words">{note.text}</p>
          </li>
        ))}
      </ol>
    </details>
  );
}