export interface ParsedTutorReply {
  correction: string | null;
  rest: string;
}

const RECAST_REGEX =
  /^(.*?)\b(?:you can say|you could say|you might say|try saying|better to say|more naturally|a more natural way(?: to say (?:it|that))? is|coba bilang)(?:\s*[,:\-]?\s*["“]([^"”\n]+)["”]|\s*[,:\-]\s*([^.!?\n]+[.!?]?))\s*([\s\S]*)$/i;

const SHORT_ACK_REGEX =
  /^(?:almost|almost there|nice try|good try|close|so close|great try|good effort|nearly)[!.,\s]*$/i;

/**
 * Separates a spoken tutor recast (e.g. 'Almost! You can say: "I watched a movie." Was it action packed?')
 * into a distinct correction highlight and the conversational continuation.
 */
export function parseTutorReply(text: string): ParsedTutorReply {
  const trimmed = text.trim();
  if (!trimmed) return { correction: null, rest: '' };

  const match = trimmed.match(RECAST_REGEX);
  if (!match) {
    return { correction: null, rest: trimmed };
  }

  const prefix = (match[1] || '').trim();
  const correction = (match[2] || match[3] || '').trim();
  const suffix = (match[4] || '').trim();

  if (!correction) {
    return { correction: null, rest: trimmed };
  }

  // Keep meaningful prefixes (like an Indonesian bridge for A1/A2), drop generic "Almost!" since the badge covers it
  const keptPrefix = prefix && !SHORT_ACK_REGEX.test(prefix) ? prefix : '';
  const rest = [keptPrefix, suffix].filter(Boolean).join(' ').trim();

  return { correction, rest };
}
