import { Fragment, type ReactNode } from "react";

const BULLET_RE = /^\s*(?:[-•*]|\d+[.)])\s+/;

/** **bold** spans; a dangling "**" (mid-stream) is hidden rather than shown raw. */
function inline(text: string, keyPrefix: string): ReactNode[] {
  const out: ReactNode[] = [];
  const parts = text.split(/\*\*([^*\n]+?)\*\*/g);
  parts.forEach((part, index) => {
    if (!part) return;
    if (index % 2 === 1) {
      out.push(
        <strong key={`${keyPrefix}-${index}`} className="font-semibold">
          {part}
        </strong>,
      );
    } else {
      out.push(<Fragment key={`${keyPrefix}-${index}`}>{part.replace(/\*\*/g, "")}</Fragment>);
    }
  });
  return out;
}

/**
 * Minimal markdown for chef replies: **bold** dish names and "- " bullet lines.
 * Renders React nodes only (no HTML injection); everything else stays plain text.
 */
export function ChatRichText({
  text,
  className,
  "data-chat-text": dataChatText,
}: {
  text: string;
  className?: string;
  "data-chat-text"?: string;
}) {
  const lines = text.split("\n");
  const blocks: ReactNode[] = [];
  let bullets: string[] = [];
  let paragraph: string[] = [];

  const flushParagraph = () => {
    if (!paragraph.length) return;
    const key = `p-${blocks.length}`;
    blocks.push(
      <p key={key} className="whitespace-pre-wrap">
        {inline(paragraph.join("\n"), key)}
      </p>,
    );
    paragraph = [];
  };
  const flushBullets = () => {
    if (!bullets.length) return;
    const key = `ul-${blocks.length}`;
    blocks.push(
      <ul key={key} className="list-disc space-y-0.5 ps-5">
        {bullets.map((item, index) => (
          <li key={`${key}-${index}`}>{inline(item, `${key}-${index}`)}</li>
        ))}
      </ul>,
    );
    bullets = [];
  };

  for (const line of lines) {
    if (BULLET_RE.test(line)) {
      flushParagraph();
      bullets.push(line.replace(BULLET_RE, ""));
    } else if (!line.trim()) {
      flushParagraph();
      flushBullets();
    } else {
      flushBullets();
      paragraph.push(line);
    }
  }
  flushParagraph();
  flushBullets();

  return (
    <div className={className ?? "space-y-1.5"} data-chat-text={dataChatText}>
      {blocks}
    </div>
  );
}
