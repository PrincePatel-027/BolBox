// Prince's lane: voice sections (T10 mic smoke). Append-only.
import { useRef, useState } from 'react';
import { createRecognizer, isSupported, micLikelyBlocked, type Recognizer } from '../voice/recognition';
import { stripTrigger } from '../voice/trigger';

// T10 mic smoke: say "BolBox, ..." and see the raw transcript and whether the gate passed it.
function MicSmoke() {
  const rec = useRef<Recognizer | null>(null);
  const on = useRef(false);
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState('');
  const [lines, setLines] = useState<{ raw: string; stripped: string | null }[]>([]);
  const [errors, setErrors] = useState<string[]>([]);

  function start() {
    if (!rec.current) {
      const r = createRecognizer();
      r.onInterim = setInterim;
      r.onFinal = (raw) => {
        setInterim('');
        setLines((l) => [{ raw, stripped: stripTrigger(raw) }, ...l].slice(0, 20));
      };
      r.onError = (code) => setErrors((e) => [code, ...e].slice(0, 5));
      r.onEnd = () => { if (on.current) setTimeout(() => r.start(), 250); };
      rec.current = r;
    }
    on.current = true;
    setListening(true);
    rec.current.start();
  }

  function stop() {
    on.current = false;
    setListening(false);
    rec.current?.abort();
  }

  return (
    <section data-testid="t10-mic-smoke">
      <h3>T10 mic smoke</h3>
      <p>isSupported: {String(isSupported())} · micLikelyBlocked: {String(micLikelyBlocked())}</p>
      <button onClick={listening ? stop : start}>{listening ? 'Stop mic' : 'Start mic'}</button>
      <p>interim: {interim}</p>
      <ul>
        {lines.map((l, i) => (
          <li key={i}>
            <code>{l.raw}</code> → {l.stripped === null ? 'ignored (no trigger word)' : <code>{l.stripped}</code>}
          </li>
        ))}
      </ul>
      {errors.length > 0 && <p>errors: {errors.join(', ')}</p>}
    </section>
  );
}

export default function HarnessVoice() {
  return (
    <section>
      <h2>Voice</h2>
      <MicSmoke />
    </section>
  );
}
