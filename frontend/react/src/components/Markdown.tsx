import type { ReactNode } from "react";

/** Renders **bold** inside a line. Text stays text: no HTML from the model is ever injected. */
function inline(text: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*|__[^_]+__)/g).map((part, i) =>
    /^(\*\*|__).+(\*\*|__)$/.test(part) ? <strong key={i}>{part.slice(2, -2)}</strong> : part,
  );
}

type Block = { type: "p"; text: string } | { type: "ul" | "ol"; items: string[] };

function parse(text: string): Block[] {
  const blocks: Block[] = [];
  for (const line of text.split(/\r?\n/)) {
    const bullet = line.match(/^\s*[-*•]\s+(.*)$/);
    const number = line.match(/^\s*\d+[.)]\s+(.*)$/);
    const item = bullet ?? number;
    if (item) {
      const type = bullet ? "ul" : "ol";
      const last = blocks[blocks.length - 1];
      if (last && last.type === type) last.items.push(item[1]);
      else blocks.push({ type, items: [item[1]] });
    } else if (line.trim()) {
      blocks.push({ type: "p", text: line.replace(/^#+\s*/, "") });
    } else {
      blocks.push({ type: "p", text: "" }); // paragraph break: ends any list
    }
  }
  return blocks.filter((b) => b.type !== "p" || b.text);
}

/** Small, safe markdown: paragraphs, bold, bullet and numbered lists. */
export function Markdown({ text }: { text: string }) {
  return (
    <>
      {parse(text).map((b, i) =>
        b.type === "p" ? (
          <p key={i}>{inline(b.text)}</p>
        ) : b.type === "ul" ? (
          <ul key={i}>{b.items.map((t, j) => <li key={j}>{inline(t)}</li>)}</ul>
        ) : (
          <ol key={i}>{b.items.map((t, j) => <li key={j}>{inline(t)}</li>)}</ol>
        ),
      )}
    </>
  );
}
