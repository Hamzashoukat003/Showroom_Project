/** null without a usable number, so pages leave the button out. */
export function whatsappLink(number: string | null, message: string) {
  const digits = number?.replace(/\D/g, "").replace(/^00/, "") ?? "";
  const to = digits.startsWith("0") ? `92${digits.slice(1)}` : digits;
  return to.length < 10 ? null : `https://wa.me/${to}?text=${encodeURIComponent(message)}`;
}
