const markerPattern = /(\[NEEDS INPUT:[^\]]*\])/;

function WithMarkers({ text }: { text: string }) {
  return text.split(markerPattern).map((part, i) =>
    markerPattern.test(part) ? (
      <mark key={i} className="rounded bg-warning-soft px-1 font-medium text-warning">
        {part}
      </mark>
    ) : (
      part
    ),
  );
}

type Block = { type: "list" | "text"; lines: string[] };

/** Consecutive lines starting with "- " form a list. A blank line ends a paragraph. */
function toBlocks(content: string) {
  const blocks: Block[] = [];
  let open: Block | undefined;
  for (const line of content.split("\n").map((raw) => raw.trim())) {
    if (!line) {
      open = undefined;
      continue;
    }
    const type = line.startsWith("- ") ? "list" : "text";
    const text = type === "list" ? line.slice(2) : line;
    if (open?.type === type) open.lines.push(text);
    else blocks.push((open = { type, lines: [text] }));
  }
  return blocks;
}

/** Shows generated text as plain paragraphs and bullets, never as HTML. */
export function DraftText({ content }: { content: string }) {
  return (
    <div className="grid gap-3 leading-relaxed wrap-anywhere">
      {toBlocks(content).map(({ type, lines }, i) =>
        type === "list" ? (
          <ul key={i} className="grid list-disc gap-1 pl-5">
            {lines.map((line, j) => (
              <li key={j}>
                <WithMarkers text={line} />
              </li>
            ))}
          </ul>
        ) : (
          <p key={i} className="whitespace-pre-line">
            <WithMarkers text={lines.join("\n")} />
          </p>
        ),
      )}
    </div>
  );
}
