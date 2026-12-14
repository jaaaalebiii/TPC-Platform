"use client";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main id="main" className="wrap space">
      <h1>Unable to load this page</h1>
      <p role="alert">Check your connection and local services.</p>
      <button onClick={reset}>Try again</button>
    </main>
  );
}
