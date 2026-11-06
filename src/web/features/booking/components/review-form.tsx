"use client";

import { CheckCircle2, Loader2, Star } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/web/components/ui/button";
import { Textarea } from "@/web/components/ui/textarea";
import { cn } from "@/web/lib/utils";
import { REVIEW_TAGS } from "@/shared/schemas/booking";
import { api } from "@/web/api/browser";

export function ReviewForm({ token, staffName, googleReviewUrl }: { token: string; staffName: string; googleReviewUrl: string | null }) {
  const [rating, setRating] = useState(0);
  const [hover, setHover] = useState(0);
  const [tags, setTags] = useState<string[]>([]);
  const [comment, setComment] = useState("");
  const [done, setDone] = useState(false);
  const [pending, start] = useTransition();

  if (done) {
    return (
      <div className="grid gap-4 text-center">
        <CheckCircle2 className="mx-auto size-12 text-success" />
        <h2 className="font-display text-2xl">Obrigado pela avaliação!</h2>
        {rating >= 4 && googleReviewUrl && (
          <>
            <p className="text-sm text-muted-foreground">Que tal deixar sua avaliação no Google também? Ajuda muito a barbearia!</p>
            <Button asChild>
              <a href={googleReviewUrl} target="_blank" rel="noopener noreferrer">
                Avaliar no Google
              </a>
            </Button>
          </>
        )}
      </div>
    );
  }

  return (
    <div className="grid gap-5">
      <p className="text-center text-muted-foreground">Como foi seu atendimento com {staffName}?</p>
      <div className="flex justify-center gap-2" role="radiogroup" aria-label="Nota">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={rating === n}
            aria-label={`${n} ${n === 1 ? "estrela" : "estrelas"}`}
            onMouseEnter={() => setHover(n)}
            onMouseLeave={() => setHover(0)}
            onClick={() => setRating(n)}
          >
            <Star className={cn("size-10 text-primary", n <= (hover || rating) ? "fill-current" : "opacity-30")} />
          </button>
        ))}
      </div>
      <div className="flex flex-wrap justify-center gap-2">
        {REVIEW_TAGS.map((t) => (
          <button
            key={t}
            type="button"
            aria-pressed={tags.includes(t)}
            onClick={() => setTags((x) => (x.includes(t) ? x.filter((y) => y !== t) : [...x, t]))}
            className={cn("rounded-full border px-3 py-1.5 text-sm", tags.includes(t) && "border-primary bg-primary-soft font-medium")}
          >
            {t}
          </button>
        ))}
      </div>
      <Textarea rows={3} placeholder="Quer contar mais? (opcional)" value={comment} onChange={(e) => setComment(e.target.value)} />
      <Button
        size="lg"
        disabled={!rating || pending}
        onClick={() =>
          start(async () => {
            const r = await api.booking.submitReview({ token, rating, tags, comment });
            if (r.ok) setDone(true);
            else toast.error(r.error);
          })
        }
      >
        {pending && <Loader2 className="size-4 animate-spin" />} Enviar avaliação
      </Button>
    </div>
  );
}
