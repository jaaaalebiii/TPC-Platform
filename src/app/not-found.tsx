import Link from "next/link";
export default function Missing() {
  return (
    <main tabIndex={-1} id="main" className="wrap space">
      <h1>Page not found</h1>
      <Link href="/">Return to TPC</Link>
    </main>
  );
}
