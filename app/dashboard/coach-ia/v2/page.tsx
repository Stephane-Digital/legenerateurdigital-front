import AlexV2Shell from "./components/AlexV2Shell";

export default function CoachIAV2Page() {
  return (
    <div className="px-6 py-6">
      <div className="mb-4 flex justify-end"><a href="/dashboard/coach-ia/livrables" className="rounded-xl border border-yellow-400/40 bg-yellow-400/10 px-4 py-3 text-sm font-bold text-yellow-300">Mes livrables Business →</a></div>
      <AlexV2Shell />
    </div>
  );
}
