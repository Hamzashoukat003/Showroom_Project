"use client";

import { CircleCheck, MessageCircle, Send } from "lucide-react";
import { useState, useTransition } from "react";
import { submitInquiry } from "@/app/actions";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/field";
import { fieldErrors, inquirySchemas, type SellInquiry } from "@/lib/inquiry";
import { whatsappLink } from "@/lib/whatsapp";

type Props = { whatsapp: string | null } & ({ kind: "contact" | "sell" } | { kind: "vehicle"; vehicle: string; vehicleId: string });
type State = { status: "idle" | "saved" | "not-connected" | "failed"; message?: string; link?: string | null };

/** Saves the inquiry for the sales team. WhatsApp is offered as well, never instead. */
export function InquiryForm(props: Props) {
  const { kind, whatsapp } = props;
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [state, setState] = useState<State>({ status: "idle" });
  const [pending, startTransition] = useTransition();

  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const showErrors = (next: Record<string, string>) => {
      setErrors(next);
      setState({ status: "idle" });
      form.querySelector<HTMLElement>(`[name="${Object.keys(next)[0]}"]`)?.focus();
    };
    const input = Object.fromEntries(new FormData(form));
    const parsed = inquirySchemas[kind].safeParse(input);
    if (!parsed.success) return showErrors(fieldErrors(parsed.error));
    setErrors({});

    const d = parsed.data;
    const car = kind === "sell" ? (d as SellInquiry) : null;
    const link = whatsappLink(
      whatsapp,
      [
        props.kind === "vehicle" ? `Hello, I am interested in the ${props.vehicle}.` : kind === "sell" ? "Hello, I would like to sell my car." : "Hello,",
        car && `Car: ${car.make} ${car.model}, ${car.year}, ${Number(car.mileage).toLocaleString("en-US")} km`,
        car?.price && `Expected price: PKR ${Number(car.price).toLocaleString("en-US")}`,
        d.message,
        `Name: ${d.name}`,
        `Phone: ${d.phone}`,
      ]
        .filter(Boolean)
        .join("\n"),
    );

    startTransition(async () => {
      try {
        const result = await submitInquiry(kind, input, props.kind === "vehicle" ? props.vehicleId : undefined);
        if (result.status === "invalid") return showErrors(result.errors);
        setState({ link, ...result });
        if (result.status === "saved") form.reset();
      } catch {
        setState({ link, status: "failed", message: "Your message was not sent. Check your connection and try again." });
      }
    });
  }

  const bind = (key: string) => ({
    id: `${kind}-${key}`,
    name: key,
    "aria-invalid": errors[key] ? true : undefined,
    "aria-describedby": errors[key] ? `${kind}-${key}-note` : undefined,
  });
  const field = (key: string, label: string, required = true) => ({ id: `${kind}-${key}`, label, required, error: errors[key] });

  return (
    <form noValidate onSubmit={submit} className="grid gap-5 sm:grid-cols-2">
      <Field {...field("name", "Your name")}>
        <Input {...bind("name")} autoComplete="name" />
      </Field>
      <Field {...field("phone", "Mobile number")}>
        <Input {...bind("phone")} type="tel" inputMode="tel" autoComplete="tel" placeholder="0300 1234567" />
      </Field>
      {kind === "sell" && (
        <>
          <Field {...field("make", "Make")}>
            <Input {...bind("make")} placeholder="Honda" />
          </Field>
          <Field {...field("model", "Model and variant")}>
            <Input {...bind("model")} placeholder="City Aspire" />
          </Field>
          <Field {...field("year", "Model year")}>
            <Input {...bind("year")} inputMode="numeric" maxLength={4} />
          </Field>
          <Field {...field("mileage", "Mileage (km)")}>
            <Input {...bind("mileage")} inputMode="numeric" />
          </Field>
          <Field {...field("price", "Expected price (PKR)", false)} className="sm:col-span-2">
            <Input {...bind("price")} inputMode="numeric" />
          </Field>
        </>
      )}
      <Field {...field("message", kind === "contact" ? "What are you looking for?" : "Anything else?", kind === "contact")} className="sm:col-span-2">
        <Textarea {...bind("message")} />
      </Field>
      <div hidden>
        <label>
          Leave this empty
          <input name="website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>
      <div className="sm:col-span-2">
        <Button type="submit" size="lg" disabled={pending} className="w-full sm:w-auto">
          <Send /> {pending ? "Sending" : "Send message"}
        </Button>
        <div role="status" className="mt-4 text-sm leading-relaxed empty:hidden">
          {state.status === "saved" && (
            <p className="flex gap-2 font-semibold text-good">
              <CircleCheck aria-hidden className="mt-0.5 size-4 shrink-0" /> We have your message and will contact you on the number you gave.
            </p>
          )}
          {state.status === "not-connected" && <p className="font-semibold">This preview site does not store messages. {state.link ? "You can send yours on WhatsApp." : "Please call us instead."}</p>}
          {state.status === "failed" && <p className="font-semibold text-danger">{state.message}</p>}
          {state.link && (
            <a href={state.link} target="_blank" rel="noreferrer" className="mt-2 inline-flex min-h-11 items-center gap-2 font-semibold underline underline-offset-4">
              <MessageCircle aria-hidden className="size-4" /> {state.status === "saved" ? "Also send it on WhatsApp" : "Send it on WhatsApp"}
            </a>
          )}
        </div>
      </div>
    </form>
  );
}
