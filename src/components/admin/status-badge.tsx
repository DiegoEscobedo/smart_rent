import { STATUS_LABELS } from "@/lib/format";
import type { BookingStatus } from "@/lib/types";

const STYLES: Record<BookingStatus, string> = {
  pending_payment: "bg-amber-100 text-amber-800",
  confirmed: "bg-emerald-100 text-emerald-800",
  cancelled: "bg-stone-200 text-stone-600",
  completed: "bg-sky-100 text-sky-800",
};

export function BookingStatusBadge({ status }: { status: BookingStatus }) {
  return <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${STYLES[status]}`}>{STATUS_LABELS[status]}</span>;
}
