// Shared types. Written in T0, then frozen. Both lanes import from here.

export type PspApp = 'PhonePe' | 'GPay' | 'Paytm' | 'BHIM';
export type TxnStatus = 'RECEIVED' | 'PENDING' | 'FAILED';
export type SourceTrust = 'SIMULATED' | 'APP_NOTIFICATION' | 'VERIFIED_WEBHOOK';
export type Period = 'today_ist' | 'yesterday_ist' | 'last_hour';

export interface PaymentEvent {
  event_id: string;
  utr: string | null;
  amount_paise: number;
  payer_name: string;
  payer_vpa_masked: string;
  psp_app: PspApp;
  status: TxnStatus;
  source_trust: SourceTrust;
  timestamp_ist: number;
  announced_at: number | null;
}

export type Lang = 'hi' | 'en';
export type ControlAction = 'MUTE' | 'UNMUTE' | 'REPEAT' | 'LANG_EN' | 'LANG_HI';
export type Intent = 'VERIFY_AMOUNT' | 'VERIFY_PAYER' | 'REPLAY_LAST' | 'GET_SUMMARY'
  | 'SYSTEM_CONTROL' | 'IGNORED_NO_TRIGGER' | 'OUT_OF_SCOPE';
export type VoiceState = 'BOOT_LOCKED' | 'IDLE_LISTENING' | 'ANNOUNCING_PAYMENT'
  | 'RESOLVING_LEDGER' | 'SPEAKING_RESPONSE' | 'COOLDOWN_GUARD' | 'MUTED' | 'FALLBACK_TEXT_ONLY';
export type TimeWindow = { fromMs: number; toMs: number };

export interface QueryLog {
  query_id: string; timestamp_ist: number; raw_transcript: string; intent: Intent;
  slots_json: string; matched_event_ids: string[]; reply_text: string; turnaround_ms: number;
}
export interface Preferences {
  id: 1; shop_name: string; language_mode: Lang; speech_rate: number;
  muted: boolean; cooldown_ms: number;
}

export type ResolvedResult =
  | { kind: 'AMOUNT_FOUND'; rows: PaymentEvent[] }
  | { kind: 'AMOUNT_NOT_FOUND'; paise: number; window: TimeWindow }
  | { kind: 'PAYER_FOUND'; rows: PaymentEvent[] }
  | { kind: 'PAYER_NOT_FOUND'; name: string }
  | { kind: 'LAST'; row?: PaymentEvent }
  | { kind: 'SUMMARY'; count: number; paise: number; psp?: PspApp; period: Period }
  | { kind: 'CONTROL_DONE'; action: ControlAction }
  | { kind: 'NEED_CLARIFY'; reason: string }
  | { kind: 'OUT_OF_SCOPE'; moneyMoving?: boolean };

export const COOLDOWN_MS = 350;
export const MAX_REPLY_CHARS = 180;
