import type { ComponentPropsWithoutRef } from "react";
import { track } from "@/lib/analytics";

type FaqDetailsProps = Omit<ComponentPropsWithoutRef<"details">, "onToggle"> & { questionId: string };

export default function FaqDetails({ questionId, ...props }: FaqDetailsProps) {
  return <details {...props} onToggle={(event) => {
    if (event.currentTarget.open) track("faq_open", { question_id: questionId });
  }} />;
}
