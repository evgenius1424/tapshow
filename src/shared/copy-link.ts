import { toast } from "sonner";

export async function copyLink(url: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(url);
    toast.success("Link copied. New devices need your OK.");
  } catch {
    toast(url, { duration: 15_000, className: "interactive" });
  }
}
