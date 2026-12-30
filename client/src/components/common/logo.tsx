/** The name is plain text, so it reads correctly to screen readers. */
export function Logo() {
  return (
    <span className="flex items-center gap-2 font-semibold">
      <span aria-hidden className="size-3 shrink-0 rounded-full bg-accent" />
      Koya Proposals
    </span>
  );
}
