import type { ReactNode } from 'react';
import type { Lang, ResolvedResult, VoiceState } from '../types';

export type CounterMirrorProps = {
  voiceState: VoiceState;
  transcript: string;
  muted: boolean;
  lang: Lang;
  highlightIds: string[];
  banner: ResolvedResult | null;
  onToggleMute: () => void;
  onToggleLang: () => void;
  children?: ReactNode;
};

export default function CounterMirror(props: CounterMirrorProps) {
  return <div>CounterMirror (TODO T11a)</div>;
}
