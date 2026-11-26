"use client";

import { useState } from "react";
import { addDays, eachNight, isNightBusy, monthName } from "@/lib/dates";
import type { DateRange, ISODate } from "@/lib/types";

const WEEKDAYS = ["L", "M", "M", "J", "V", "S", "D"];

type Props = {
  today: ISODate;
  busy: DateRange[];
  checkIn: ISODate | null;
  checkOut: ISODate | null;
  onChange: (checkIn: ISODate | null, checkOut: ISODate | null) => void;
  /** Último día que se puede elegir. */
  maxDate: ISODate;
};

function monthStart(date: ISODate): ISODate {
  return `${date.slice(0, 7)}-01`;
}

function addMonths(first: ISODate, n: number): ISODate {
  const y = +first.slice(0, 4);
  const m = +first.slice(5, 7) - 1 + n;
  const d = new Date(Date.UTC(y, m, 1));
  return d.toISOString().slice(0, 10);
}

/** Calendario de rango (llegada → salida) que respeta noches ocupadas. */
export function AvailabilityCalendar({ today, busy, checkIn, checkOut, onChange, maxDate }: Props) {
  const [first, setFirst] = useState(monthStart(checkIn ?? today));
  const [hover, setHover] = useState<ISODate | null>(null);
  const minMonth = monthStart(today);
  const maxMonth = monthStart(maxDate);

  const canCheckOut = (day: ISODate) =>
    checkIn != null && day > checkIn && day <= maxDate && eachNight(checkIn, day).every((n) => !isNightBusy(n, busy));

  function select(day: ISODate) {
    if (checkIn && !checkOut && canCheckOut(day)) {
      onChange(checkIn, day);
      return;
    }
    if (day < today || day >= maxDate || isNightBusy(day, busy)) return;
    onChange(day, null);
  }

  const months = [first, addMonths(first, 1)];

  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <button
          type="button"
          onClick={() => setFirst(addMonths(first, -1))}
          disabled={first <= minMonth}
          className="rounded-full p-2 text-pine hover:bg-pine/5 disabled:opacity-30"
          aria-label="Mes anterior"
        >
          ←
        </button>
        <p className="text-xs text-muted">
          {!checkIn ? "Elige tu fecha de llegada" : !checkOut ? "Ahora elige tu fecha de salida" : "Fechas seleccionadas"}
        </p>
        <button
          type="button"
          onClick={() => setFirst(addMonths(first, 1))}
          disabled={first >= maxMonth}
          className="rounded-full p-2 text-pine hover:bg-pine/5 disabled:opacity-30"
          aria-label="Mes siguiente"
        >
          →
        </button>
      </div>
      <div className="grid gap-6 sm:grid-cols-2">
        {months.map((m, i) => (
          <Month
            key={m}
            first={m}
            className={i === 1 ? "hidden sm:block" : ""}
            today={today}
            maxDate={maxDate}
            busy={busy}
            checkIn={checkIn}
            checkOut={checkOut}
            hover={hover}
            canCheckOut={canCheckOut}
            onSelect={select}
            onHover={setHover}
          />
        ))}
      </div>
      <div className="mt-3 flex flex-wrap gap-4 text-xs text-muted">
        <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded bg-pine" /> Tu estancia</span>
        <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded bg-stone-200 line-through" /> Ocupado</span>
        {(checkIn || checkOut) && (
          <button type="button" className="ml-auto font-semibold text-clay hover:underline" onClick={() => onChange(null, null)}>
            Borrar fechas
          </button>
        )}
      </div>
    </div>
  );
}

function Month(props: {
  first: ISODate;
  className: string;
  today: ISODate;
  maxDate: ISODate;
  busy: DateRange[];
  checkIn: ISODate | null;
  checkOut: ISODate | null;
  hover: ISODate | null;
  canCheckOut: (d: ISODate) => boolean;
  onSelect: (d: ISODate) => void;
  onHover: (d: ISODate | null) => void;
}) {
  const { first, today, maxDate, busy, checkIn, checkOut, hover, canCheckOut, onSelect, onHover } = props;
  const y = +first.slice(0, 4);
  const m = +first.slice(5, 7) - 1;
  const daysInMonth = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  const offset = (new Date(Date.UTC(y, m, 1)).getUTCDay() + 6) % 7; // lunes primero
  const rangeEnd = checkOut ?? (checkIn && hover && canCheckOut(hover) ? hover : null);

  return (
    <div className={props.className}>
      <p className="mb-2 text-center text-sm font-semibold text-ink capitalize">
        {monthName(m)} {y}
      </p>
      <div className="grid grid-cols-7 text-center text-[11px] font-semibold text-muted">
        {WEEKDAYS.map((d, i) => (
          <span key={i} className="py-1">{d}</span>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-y-1">
        {Array.from({ length: offset }, (_, i) => <span key={`e${i}`} />)}
        {Array.from({ length: daysInMonth }, (_, i) => {
          const day = addDays(first, i);
          const past = day < today || day > maxDate;
          const busyNight = isNightBusy(day, busy);
          const selectingOut = checkIn != null && checkOut == null;
          const selectable = selectingOut ? canCheckOut(day) || (!busyNight && !past) : !busyNight && !past && day < maxDate;
          const isStart = day === checkIn;
          const isEnd = day === rangeEnd;
          const inRange = checkIn != null && rangeEnd != null && day > checkIn && day < rangeEnd;
          return (
            <button
              key={day}
              type="button"
              disabled={!selectable}
              onClick={() => onSelect(day)}
              onMouseEnter={() => onHover(day)}
              onMouseLeave={() => onHover(null)}
              aria-label={day}
              aria-pressed={isStart || isEnd}
              className={[
                "mx-auto flex h-9 w-full items-center justify-center text-sm transition",
                isStart || isEnd ? "rounded-full bg-pine font-semibold text-white" : "",
                inRange ? "bg-pine/10 text-pine" : "",
                !isStart && !isEnd && !inRange && selectable ? "rounded-full hover:bg-pine/10" : "",
                !selectable && busyNight && !past ? "text-stone-400 line-through" : "",
                !selectable && past ? "text-stone-300" : "",
                !selectable && !busyNight && !past ? "text-stone-300" : "",
              ].join(" ")}
            >
              {i + 1}
            </button>
          );
        })}
      </div>
    </div>
  );
}
