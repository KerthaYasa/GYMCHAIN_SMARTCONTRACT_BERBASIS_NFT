// Kartu angka ringkas dengan ikon (dipakai di Dashboard dan Admin Dashboard).
const TONES = {
  brand: "bg-mist text-brand",
  aqua: "bg-aqua-soft text-aqua",
  ok: "bg-ok-soft text-ok",
  warn: "bg-warn-soft text-warn",
  bad: "bg-bad-soft text-bad",
};

export default function StatCard({ icon: Icon, label, value, hint, tone = "brand" }) {
  return (
    <div className="card flex min-w-0 items-start gap-4 !p-5">
      {Icon && (
        <span className={`grid size-12 shrink-0 place-items-center rounded-2xl ${TONES[tone]}`}>
          <Icon size={22} aria-hidden="true" />
        </span>
      )}
      <div className="min-w-0">
        <div className="text-sm font-medium text-muted">{label}</div>
        <div className="mt-0.5 break-words text-2xl font-extrabold tracking-tight text-navy">{value}</div>
        {hint && <div className="mt-0.5 text-xs text-muted">{hint}</div>}
      </div>
    </div>
  );
}
