import { describe, it } from 'vitest';

describe('announceQueue (T4, fake speaker)', () => {
  it.todo('three payments play as three items in arrival order');
  it.todo('a reply enqueued during a payment plays after it');
  it.todo('five payments inside 6 s produce two spoken items (first, then the Aur 4 payment aaye line)');
  it.todo('a speaker that resolves only via the watchdog still advances the queue');
  it.todo('onItemStart, onItemEnd and onIdle fire in order');
});
