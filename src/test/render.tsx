import { render } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { makeQueryClient, Providers } from "@/app/providers";
import { routes } from "@/app/router";
import { getDb } from "@/mocks/db";

/** Render the real route table at `path`, signed in as `userId` (mock session). */
export function renderRoute(path: string, userId = "u-priya") {
  getDb().session = { userId, stage: "active" };
  const router = createMemoryRouter(routes, { initialEntries: [path], future: { v7_relativeSplatPath: true } });
  const client = makeQueryClient();
  client.setDefaultOptions({ queries: { ...client.getDefaultOptions().queries, retry: false, refetchInterval: false } });
  const utils = render(
    <Providers client={client}>
      <RouterProvider router={router} future={{ v7_startTransition: true }} />
    </Providers>,
  );
  return { ...utils, router, client };
}
