"use client";

import { CalendarClock, CarFront, Phone, UserRound } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { changeLead } from "@/app/staff/(portal)/leads/actions";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/field";
import { dateTime, OPEN, SOURCES, STATUSES, type LeadStatus } from "@/lib/staff/crm-fields";
import { cn } from "@/lib/utils";
import { Message } from "./auth-forms";
import { useAction } from "./use-action";

export type BoardCard = { id: string; status: LeadStatus; customerName: string; customerPhone: string; vehicleName: string | null; source: string; assignedTo: string | null; assignedEmail: string | null; nextFollowUp: string | null };
/** Converted and lost come as closed columns: no cards, a link to the list, and a place to drop a card. */
export type BoardColumn = { status: LeadStatus; total: number; items: BoardCard[]; more: string | null; closed?: boolean };

/**
 * The open part of the pipeline. A card can be dragged to another column, or moved with its menu, which
 * also works with a keyboard and on a phone. Losing a lead always asks for the reason.
 */
export function LeadBoard({ columns, userId, canAssign, now }: { columns: BoardColumn[]; userId: string; canAssign: boolean; now: number }) {
  const { state, setState, pending, run } = useAction();
  const [dragging, setDragging] = useState<string | null>(null);
  const [over, setOver] = useState<LeadStatus | null>(null);
  const [losing, setLosing] = useState<BoardCard | null>(null);
  const [reason, setReason] = useState("");
  const cards = columns.flatMap((c) => c.items);

  const move = (card: BoardCard, to: LeadStatus) => {
    if (to === card.status) return;
    if (to === "lost") {
      setReason("");
      setState({});
      return setLosing(card);
    }
    run(() => changeLead(card.id, { status: to }));
  };
  const take = (card: BoardCard) => run(() => changeLead(card.id, { assignedTo: userId }));

  return (
    <div>
      {losing && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            run(
              () => changeLead(losing.id, { status: "lost", lostReason: reason }),
              (s) => s.error || s.errors || setLosing(null),
            );
          }}
          className="mb-4 flex flex-wrap items-end gap-3 rounded-lg border bg-white p-4"
        >
          <div className="grow">
            <label htmlFor="lost-reason" className="text-sm font-semibold">
              Why was the lead from {losing.customerName} lost?
            </label>
            <Input id="lost-reason" value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} aria-invalid={Boolean(state.errors?.lostReason)} aria-describedby="lost-reason-note" placeholder="For example: bought elsewhere, budget too low" className="mt-1.5" autoFocus />
            {state.errors?.lostReason && (
              <p id="lost-reason-note" className="mt-1 text-xs font-medium text-danger">
                {state.errors.lostReason}
              </p>
            )}
          </div>
          <Button type="submit" variant="danger" disabled={pending}>
            {pending ? "Saving…" : "Mark as lost"}
          </Button>
          <Button variant="ghost" onClick={() => setLosing(null)}>
            Cancel
          </Button>
        </form>
      )}
      {state.error && (
        <div className="mb-4">
          <Message state={state} />
        </div>
      )}
      <div className="-mx-4 overflow-x-auto px-4 pb-3 sm:mx-0 sm:px-0">
        <div className="grid auto-cols-[15.5rem] grid-flow-col gap-3" aria-busy={pending}>
          {columns.map((col) => (
            <section
              key={col.status}
              aria-label={`${STATUSES[col.status]}, ${col.total} ${col.total === 1 ? "lead" : "leads"}`}
              onDragOver={(e) => {
                if (!dragging) return;
                e.preventDefault();
                setOver(col.status);
              }}
              onDragLeave={() => setOver((o) => (o === col.status ? null : o))}
              onDrop={(e) => {
                e.preventDefault();
                const card = cards.find((c) => c.id === dragging);
                setDragging(null);
                setOver(null);
                if (card) move(card, col.status);
              }}
              className={cn("flex min-h-64 flex-col rounded-lg bg-ivory/55 p-2 transition-colors", col.closed && "bg-transparent border border-dashed", over === col.status && "bg-gold/25 ring-2 ring-gold")}
            >
              <h2 className="flex items-center justify-between px-2 pt-1 pb-2 text-sm font-bold">
                {STATUSES[col.status]} <span className="font-normal text-slate">{col.total}</span>
              </h2>
              <ul className="space-y-2">
                {col.items.map((card) => {
                  const late = card.nextFollowUp && Date.parse(card.nextFollowUp) < now;
                  const unclaimed = !canAssign && !card.assignedTo;
                  return (
                    <li
                      key={card.id}
                      draggable={!pending && !unclaimed}
                      onDragStart={(e) => {
                        e.dataTransfer.effectAllowed = "move";
                        setDragging(card.id);
                      }}
                      onDragEnd={() => setDragging(null)}
                      className={cn("rounded-md border bg-white p-3 text-sm shadow-xs", !unclaimed && "cursor-grab active:cursor-grabbing", dragging === card.id && "opacity-50")}
                    >
                      <Link href={`/staff/leads/${card.id}`} className="font-semibold underline-offset-4 hover:underline">
                        {card.customerName}
                      </Link>
                      <ul className="mt-1.5 space-y-1 text-slate [&_svg]:size-3.5 [&_svg]:shrink-0">
                        <li className="flex items-center gap-1.5">
                          <Phone aria-hidden /> {card.customerPhone}
                        </li>
                        {card.vehicleName && (
                          <li className="flex items-center gap-1.5">
                            <CarFront aria-hidden /> <span className="truncate">{card.vehicleName}</span>
                          </li>
                        )}
                        <li className="flex items-center gap-1.5">
                          <UserRound aria-hidden /> <span className="truncate">{card.assignedEmail ?? "Not assigned"}</span>
                        </li>
                        {card.nextFollowUp && (
                          <li className={cn("flex items-center gap-1.5", late && "font-semibold text-danger")}>
                            <CalendarClock aria-hidden /> {late ? "Overdue, " : ""}
                            {dateTime(card.nextFollowUp)}
                          </li>
                        )}
                      </ul>
                      <div className="mt-2.5 flex items-center justify-between gap-2 border-t pt-2.5">
                        <span className="text-xs text-slate">{SOURCES[card.source as keyof typeof SOURCES] ?? card.source}</span>
                        {unclaimed ? (
                          <Button size="sm" variant="outline" disabled={pending} onClick={() => take(card)}>
                            Take this lead
                          </Button>
                        ) : (
                          <div className="w-36">
                            <Select aria-label={`Move ${card.customerName} to`} value="" disabled={pending} onChange={(e) => move(card, e.target.value as LeadStatus)} className="h-9">
                              <option value="" disabled>
                                Move to…
                              </option>
                              {[...OPEN, "converted", "lost"]
                                .filter((s) => s !== card.status)
                                .map((s) => (
                                  <option key={s} value={s}>
                                    {STATUSES[s as LeadStatus]}
                                  </option>
                                ))}
                            </Select>
                          </div>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
              {col.more && (
                <Link href={col.more} className="mt-2 px-2 py-1 text-sm font-semibold underline underline-offset-4">
                  {col.closed ? "See the list" : `See all ${col.total}`}
                </Link>
              )}
              {col.closed ? (
                <p className="px-2 py-6 text-center text-sm text-slate">Drop a card here, or use its menu, to mark it {STATUSES[col.status].toLowerCase()}.</p>
              ) : (
                col.items.length === 0 && <p className="px-2 py-6 text-center text-sm text-slate">No leads</p>
              )}
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
