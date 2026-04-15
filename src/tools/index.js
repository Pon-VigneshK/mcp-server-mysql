import { registerSchemaTools } from "./schema.js";
import { registerQueryTools } from "./query.js";
import { registerCrudTools } from "./crud.js";

export function registerAllTools(server) {
  registerSchemaTools(server);
  registerQueryTools(server);
  registerCrudTools(server);
}
