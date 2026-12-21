import Link from "next/link";
import AdminIAQuotasShell from './components/AdminIAQuotasShell';

export default function AdminIAQuotasPage() {
  return <>
    <div className="mb-4 flex justify-end">
      <Link href="/dashboard/admin/trial-shield" className="rounded-xl border border-yellow-600/30 bg-yellow-500/10 px-4 py-2 text-sm font-semibold text-yellow-100">Administration · Trial Shield</Link>
    </div>
    <AdminIAQuotasShell />
  </>;
}
