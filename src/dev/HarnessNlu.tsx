// Prince's lane: NLU sections (T5-T9). Append-only.
import { useState } from 'react';
import { parse } from '../nlu/hinglishParser';

// T7: type a transcript, see intent, slots and confidence.
function ParseSection() {
  const [text, setText] = useState('BolBox, abhi 180 aaya kya?');
  const r = parse(text);
  return (
    <section data-testid="t7-parse">
      <h3>T7 parse()</h3>
      <input value={text} onChange={(e) => setText(e.target.value)} style={{ width: '100%' }} />
      <pre>{JSON.stringify({ intent: r.intent, slots: r.slots, confidence: r.confidence, text: r.normalizedText }, null, 2)}</pre>
    </section>
  );
}

export default function HarnessNlu() {
  return (
    <section>
      <h2>NLU</h2>
      <ParseSection />
    </section>
  );
}
