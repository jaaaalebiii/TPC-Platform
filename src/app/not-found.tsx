import Link from "next/link";
export default function Missing() {
  return (
    <main id="main" className="wrap space">
      <h1>Page not found</h1>
      <Link href="/">Return to TPC</Link>
    </main>
  );
}
