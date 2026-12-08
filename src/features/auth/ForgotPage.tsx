import { zodResolver } from "@hookform/resolvers/zod";
import { MailCheck } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Link } from "react-router-dom";
import { z } from "zod";
import { Field, Input } from "@/components/ui/Field";
import { Spinner } from "@/components/ui/Spinner";
import { post } from "@/lib/api";
import { AuthCardLayout, authPrimary } from "./parts";

const schema = z.object({ email: z.string().trim().email("Enter your work email.") });

export function Component() {
  const [sent, setSent] = useState<string | null>(null);
  const { register, handleSubmit, formState } = useForm<{ email: string }>({
    resolver: zodResolver(schema),
    defaultValues: { email: "" },
  });
  return (
    <AuthCardLayout>
      <div className="flex flex-col gap-5 rounded-sheet border border-line bg-surface p-8">
        {sent ? (
          <div role="status" className="flex flex-col gap-4">
            <span
              aria-hidden="true"
              className="flex h-14 w-14 items-center justify-center rounded-[16px] bg-teal-tint text-teal-action"
            >
              <MailCheck size={28} />
            </span>
            <h1 className="m-0 font-display text-[28px] font-extrabold">Check your email</h1>
            <p className="m-0 leading-normal text-muted">
              If <strong className="text-ink">{sent}</strong> has a Sports Media account, a reset link is on
              its way. It works for 30 minutes.
            </p>
            <Link to="/login" className="font-semibold">
              Back to sign in
            </Link>
          </div>
        ) : (
          <form
            noValidate
            className="flex flex-col gap-5"
            onSubmit={handleSubmit(async ({ email }) => {
              await post("/auth/forgot", { email });
              setSent(email);
            })}
          >
            <div className="flex flex-col gap-2">
              <h1 className="m-0 font-display text-[28px] font-extrabold">Reset your password</h1>
              <p className="m-0 leading-normal text-muted">
                We’ll email you a link. For security we don’t say whether an address has an account.
              </p>
            </div>
            <Field label="Work email" error={formState.errors.email?.message}>
              {(p) => (
                <Input {...p} {...register("email")} type="email" autoComplete="username" inputSize={46} />
              )}
            </Field>
            <button type="submit" className={authPrimary} disabled={formState.isSubmitting}>
              {formState.isSubmitting && <Spinner size={16} />}
              Send reset link
            </button>
            <Link to="/login" className="text-md font-semibold">
              Back to sign in
            </Link>
          </form>
        )}
      </div>
    </AuthCardLayout>
  );
}
Component.displayName = "ForgotPage";
