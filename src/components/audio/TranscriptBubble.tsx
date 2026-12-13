import { parseTutorReply } from '@/lib/format-reply';

interface TranscriptBubbleProps {
  role: 'user' | 'assistant';
  text: string;
  variant?: 'bubble' | 'subtitle';
}

export function TranscriptBubble({ role, text, variant = 'bubble' }: TranscriptBubbleProps) {
  const parsed =
    role === 'assistant' ? parseTutorReply(text) : { correction: null, rest: text };

  if (variant === 'subtitle') {
    return (
      <>
        <span
          className={`inline-block rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
            role === 'user'
              ? 'bg-[#E0F2FE] text-[#0284C7]'
              : 'bg-slate-200/80 text-slate-700'
          }`}
        >
          {role === 'user' ? 'Kamu' : 'Ngocehin'}
        </span>
        {parsed.correction ? (
          <div className="mt-2 flex flex-col gap-2 text-left">
            <div className="rounded-xl border border-[#BAE6FD] bg-[#E0F2FE]/80 px-3 py-2">
              <span className="block text-[10px] font-extrabold uppercase tracking-wide text-[#0369A1]">
                Lebih natural
              </span>
              <p className="mt-0.5 text-sm font-bold leading-snug text-[#0F172A]">
                {parsed.correction}
              </p>
            </div>
            {parsed.rest && (
              <p className="px-1 text-sm font-medium leading-snug text-slate-700">
                {parsed.rest}
              </p>
            )}
          </div>
        ) : (
          <p className="mt-1.5 line-clamp-3 text-sm font-medium leading-snug text-[#0F172A]">
            {text}
          </p>
        )}
      </>
    );
  }

  return (
    <div
      className={`rounded-2xl px-3.5 py-2.5 text-sm ${
        role === 'user'
          ? 'ml-6 bg-[#E0F2FE] text-[#0F172A]'
          : 'mr-6 border border-slate-200/70 bg-slate-50 text-[#0F172A]'
      }`}
    >
      <span className="block text-[10px] font-bold uppercase text-slate-500">
        {role === 'user' ? 'Kamu' : 'Ngocehin'}
      </span>
      {parsed.correction ? (
        <div className="mt-1.5 flex flex-col gap-2">
          <div className="rounded-xl border border-[#BAE6FD] bg-[#E0F2FE]/80 px-3 py-2">
            <span className="block text-[10px] font-extrabold uppercase tracking-wide text-[#0369A1]">
              Lebih natural
            </span>
            <p className="mt-0.5 font-bold leading-snug text-[#0F172A]">
              {parsed.correction}
            </p>
          </div>
          {parsed.rest && <p className="leading-snug text-slate-700">{parsed.rest}</p>}
        </div>
      ) : (
        <p className="mt-0.5 leading-snug">{text}</p>
      )}
    </div>
  );
}
