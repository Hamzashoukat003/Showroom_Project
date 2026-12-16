import { z } from "zod";

/* Shared by the form (instant feedback) and the server action (the check that counts). */

const phone = z
  .string()
  .trim()
  .transform((v) => v.replace(/[\s-]/g, ""))
  .refine((v) => /^(\+92|0092|92|0)3\d{9}$/.test(v), "Enter a Pakistani mobile number, like 0300 1234567")
  .transform((v) => `+92${v.slice(-10)}`);
const person = {
  name: z.string().trim().min(2, "Enter your name").max(100, "Use a shorter name"),
  phone,
  /** Hidden from people; only bots fill it in. */
  website: z.string().max(200).optional(),
};
const message = z.string().trim().max(1900, "Keep the message under 1,900 characters");
const digits = (label: string) => z.string().trim().regex(/^[\d,\s]*$/, label).transform((v) => v.replace(/\D/g, ""));
const thisYear = () => new Date().getFullYear();

export const inquirySchemas = {
  contact: z.object({ ...person, message: message.min(5, "Tell us what you are looking for") }),
  vehicle: z.object({ ...person, message }),
  sell: z.object({
    ...person,
    make: z.string().trim().min(1, "Enter the make").max(40, "Use a shorter make"),
    model: z.string().trim().min(1, "Enter the model").max(60, "Use a shorter model"),
    year: z
      .string()
      .trim()
      .regex(/^\d{4}$/, "Enter a four-digit year")
      .refine((v) => Number(v) >= 1950 && Number(v) <= thisYear() + 1, "Enter the car's model year"),
    mileage: digits("Enter the mileage in kilometres").refine((v) => v !== "" && Number(v) <= 2_000_000, "Enter the mileage in kilometres"),
    price: digits("Enter the price in rupees, using numbers only").refine((v) => v.length <= 12, "Enter the price in rupees, using numbers only"),
    message,
  }),
};
export type InquiryKind = keyof typeof inquirySchemas;
export type SellInquiry = z.infer<typeof inquirySchemas.sell>;

/** First message for each field, keyed by field name. */
export function fieldErrors(error: z.ZodError) {
  const out: Record<string, string> = {};
  for (const issue of error.issues) out[String(issue.path[0])] ??= issue.message;
  return out;
}
