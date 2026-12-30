/** The name is plain text, so it reads correctly to screen readers. Clients see the company's own name. */
export function Logo({ name = "Koya Proposals" }: { name?: string }) {
  return (
    <span className="flex items-center gap-2 font-semibold">
      <span aria-hidden className="size-3 shrink-0 rounded-full bg-accent" />
      {name}
    </span>
  );
}
