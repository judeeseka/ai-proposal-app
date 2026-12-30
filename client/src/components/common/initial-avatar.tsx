export function InitialAvatar({ name }: { name: string }) {
  return (
    <span
      aria-hidden
      className="grid size-10 shrink-0 place-items-center rounded-full bg-accent-soft font-semibold text-accent-strong"
    >
      {Array.from(name.trim())[0]?.toUpperCase()}
    </span>
  );
}
