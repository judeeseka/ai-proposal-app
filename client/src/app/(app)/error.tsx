"use client";

export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div role="alert">
      <h1>This page didn&apos;t load</h1>
      <p>The server may be restarting. Wait a moment, then try again.</p>
      {error.digest && <p className="muted">Reference: {error.digest}</p>}
      <button className="primary" onClick={reset}>
        Try again
      </button>
    </div>
  );
}
