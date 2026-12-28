export type ChatLang = "en" | "hi" | "pa";

export const CHAT_LANGS: Array<{ id: ChatLang; short: string; label: string }> = [
  { id: "en", short: "EN", label: "English" },
  { id: "hi", short: "हिं", label: "हिंदी" },
  { id: "pa", short: "ਪੰ", label: "ਪੰਜਾਬੀ" },
];

export function normalizeChatLang(value: unknown): ChatLang | null {
  return value === "en" || value === "hi" || value === "pa" ? value : null;
}

/** Detects Hindi (Devanagari) or Punjabi (Gurmukhi) from the message text. */
export function detectScriptLang(text: string): "hi" | "pa" | null {
  if (/[\u0A00-\u0A7F]/.test(text)) return "pa";
  if (/[\u0900-\u097F]/.test(text)) return "hi";
  return null;
}

export interface ChatUiText {
  placeholder: string;
  loading: string;
  reset: string;
  send: string;
  quickReplies: string[];
  powered: string;
}

export const CHAT_UI: Record<ChatLang, ChatUiText> = {
  en: {
    placeholder: "Message",
    loading: "Loading your conversation…",
    reset: "Start a new chat",
    send: "Send message",
    quickReplies: ["Show available properties", "Book a viewing", "Services & fees"],
    powered: "Powered by PropElite · Answers come from this agency's listings and services.",
  },
  hi: {
    placeholder: "संदेश लिखें",
    loading: "आपकी बातचीत लोड हो रही है…",
    reset: "नई बातचीत शुरू करें",
    send: "संदेश भेजें",
    quickReplies: ["उपलब्ध प्रॉपर्टी दिखाओ", "विज़िट बुक करो", "सेवाएँ और फीस"],
    powered: "PropElite द्वारा संचालित · जवाब इस एजेंसी की लिस्टिंग और सेवाओं से आते हैं।",
  },
  pa: {
    placeholder: "ਸੁਨੇਹਾ ਲਿਖੋ",
    loading: "ਤੁਹਾਡੀ ਗੱਲਬਾਤ ਲੋਡ ਹੋ ਰਹੀ ਹੈ…",
    reset: "ਨਵੀਂ ਗੱਲਬਾਤ ਸ਼ੁਰੂ ਕਰੋ",
    send: "ਸੁਨੇਹਾ ਭੇਜੋ",
    quickReplies: ["ਉਪਲਬਧ ਪ੍ਰਾਪਰਟੀ ਦਿਖਾਓ", "ਵਿਜ਼ਿਟ ਬੁੱਕ ਕਰੋ", "ਸੇਵਾਵਾਂ ਅਤੇ ਫੀਸ"],
    powered: "PropElite ਵੱਲੋਂ ਸੰਚਾਲਿਤ · ਜਵਾਬ ਇਸ ਏਜੰਸੀ ਦੀਆਂ ਲਿਸਟਿੰਗਾਂ ਅਤੇ ਸੇਵਾਵਾਂ ਤੋਂ ਆਉਂਦੇ ਹਨ।",
  },
};
