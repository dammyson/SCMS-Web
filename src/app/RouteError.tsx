import { isRouteErrorResponse, Link, useRouteError } from "react-router-dom";
import { buttonClass } from "@/components/ui/Button";

export function RouteError({ inShell }: { inShell?: boolean }) {
  const err = useRouteError();
  const notFound = isRouteErrorResponse(err) && err.status === 404;
  // A failed lazy chunk after a deploy: a reload fetches the new build.
  const chunk = err instanceof Error && /dynamically imported module|Loading chunk/i.test(err.message);
  return (
    <main className={inShell ? "p-8" : "flex min-h-dvh items-center justify-center bg-canvas p-8"}>
      <div
        role="alert"
        className="flex max-w-[520px] flex-col items-start gap-3 rounded-panel border border-line bg-surface p-6"
      >
        <h1 className="m-0 font-display text-h2-lg font-extrabold">
          {notFound ? "Page not found" : chunk ? "A new version is available" : "Something went wrong"}
        </h1>
        <p className="m-0 text-ink-2">
          {notFound
            ? "That page doesn't exist or has moved."
            : chunk
              ? "Reload to get the latest version. Your saved work is safe."
              : "This screen hit an error. Your saved work is safe — reload to try again."}
        </p>
        <div className="flex gap-2">
          <button
            type="button"
            className={buttonClass("primary", 44)}
            onClick={() => window.location.reload()}
          >
            Reload
          </button>
          <Link to="/" className={buttonClass("secondary", 44)}>
            Go to Overview
          </Link>
        </div>
      </div>
    </main>
  );
}
