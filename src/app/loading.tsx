import { Ace } from "@/components/ace";
export default function Loading() {
  return (
    <main id="main" className="container loading-block" aria-live="polite">
      <Ace scene="practice" size={90} />
      Getting your next game ready…
    </main>
  );
}
