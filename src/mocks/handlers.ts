import { authHandlers } from "./handlers/auth";
import { monitorHandlers } from "./handlers/monitor";
import { createHandlers } from "./handlers/create";
import { publishHandlers } from "./handlers/publish";

export const handlers = [...authHandlers, ...monitorHandlers, ...createHandlers, ...publishHandlers];
