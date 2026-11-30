import { describe, it } from 'vitest';

describe('voiceStateMachine (T10, fake recogniser and fake speaker)', () => {
  it.todo('an untriggered transcript leaves IDLE_LISTENING and restarts the recogniser');
  it.todo('a voice mute reaches MUTED with the recogniser still running');
  it.todo('"BolBox, bolo" returns MUTED -> IDLE_LISTENING');
  it.todo('a speaker whose onend never fires still reaches COOLDOWN_GUARD via the watchdog');
  it.todo('a payment in MUTED is inserted silently');
  it.todo('a chip during an announcement queues its reply behind it');
});
