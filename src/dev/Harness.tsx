// BolBox dev harness, mounted by main.tsx at ?dev=1. Nothing in src/ imports it.
// Append-only: each task adds its own section in its lane's Harness*.tsx file below.
// Nobody edits another task's section. (design.md §11 D20)
import HarnessData from './HarnessData';
import HarnessAudio from './HarnessAudio';
import HarnessNlu from './HarnessNlu';
import HarnessUi from './HarnessUi';
import HarnessVoice from './HarnessVoice';

export default function Harness() {
  return (
    <div>
      <h1>BolBox dev harness</h1>
      <HarnessData />
      <HarnessAudio />
      <HarnessNlu />
      <HarnessUi />
      <HarnessVoice />
    </div>
  );
}
