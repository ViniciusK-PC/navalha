import { Loader2 } from "lucide-react";
import { Button } from "@/web/components/ui/button";

export function SubmitButton({
  loading,
  children,
  loadingText = "Salvando…",
  ...props
}: React.ComponentProps<typeof Button> & { loading?: boolean; loadingText?: string }) {
  return (
    <Button type="submit" disabled={loading || props.disabled} {...props}>
      {loading && <Loader2 className="size-4 animate-spin" aria-hidden />}
      {loading ? loadingText : children}
    </Button>
  );
}
