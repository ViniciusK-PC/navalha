"use client";

import { useTransition } from "react";
import type { FieldValues, Path, UseFormReturn } from "react-hook-form";
import { toast } from "sonner";
import type { ActionResult } from "@/shared/action-result";
import { messages } from "@/shared/i18n/pt-BR";

/**
 * Liga um formulário react-hook-form a uma operação da API:
 * mostra erros por campo, toasts de sucesso/erro e estado de carregamento.
 */
export function useActionForm<TValues extends FieldValues, TData>(
  form: UseFormReturn<TValues>,
  action: (values: TValues) => Promise<ActionResult<TData>>,
  options: { onSuccess?: (data: TData) => void; successToast?: boolean } = {},
) {
  const [pending, startTransition] = useTransition();

  const onSubmit = form.handleSubmit((values) => {
    startTransition(async () => {
      let result: ActionResult<TData>;
      try {
        result = await action(values);
      } catch (error) {
        toast.error(error instanceof Error ? error.message : messages.generic);
        return;
      }
      if (!result) return;
      if (result.ok) {
        if (options.successToast !== false && result.message) toast.success(result.message);
        form.reset(values);
        options.onSuccess?.(result.data);
        return;
      }
      if (result.fieldErrors) {
        for (const [name, message] of Object.entries(result.fieldErrors)) {
          form.setError(name as Path<TValues>, { message });
        }
      }
      toast.error(result.error);
    });
  });

  return { onSubmit, pending };
}
