export type TextBlock = { type: "list" | "text"; lines: string[] };

/**
 * Consecutive lines starting with "- " form a list, and a blank line ends a paragraph.
 * The client's DraftText component follows the same rules, so the page and the PDF match.
 */
export function toBlocks(content: string) {
  const blocks: TextBlock[] = [];
  let open: TextBlock | undefined;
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
