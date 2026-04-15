import { z } from "zod";
import { executeQuery } from "../db/connection.js";
import { detectDangerousPatterns, classifyStatement } from "../utils/validators.js";

const MAX_ROWS = 1000;

export function registerQueryTools(server) {
  server.registerTool(
    "execute_query",
    {
      title: "Execute SQL Query",
      description:
        "Execute a raw SQL query against the MySQL database. " +
        "Supports SELECT, INSERT, UPDATE, DELETE, and DDL statements. " +
        "Parameterized queries are supported via the 'params' argument for safe value binding. " +
        "Results are capped at 1000 rows for safety.",
      inputSchema: {
        sql: z.string().describe("The SQL query to execute"),
        params: z
          .array(z.union([z.string(), z.number(), z.boolean(), z.null()]))
          .optional()
          .describe("Optional array of parameter values for prepared statement placeholders (?)"),
      },
    },
    async ({ sql, params }) => {
      try {
        const warnings = detectDangerousPatterns(sql);
        const stmtType = classifyStatement(sql);

        let resultText = "";

        if (warnings.length > 0) {
          resultText += `⚠ Warnings:\n${warnings.join("\n")}\n\n`;
        }

        const { rows, fields } = await executeQuery(sql, params || []);

        if (stmtType === "read") {
          const data = Array.isArray(rows) ? rows : [];
          const truncated = data.length > MAX_ROWS;
          const display = truncated ? data.slice(0, MAX_ROWS) : data;

          resultText += `Query returned ${data.length} row(s)`;
          if (truncated) {
            resultText += ` (showing first ${MAX_ROWS})`;
          }
          resultText += `.\n\n`;
          resultText += JSON.stringify(display, null, 2);
        } else {
          const info = rows;
          resultText += `Statement executed successfully.\n`;
          if (info.affectedRows !== undefined) {
            resultText += `Affected rows: ${info.affectedRows}\n`;
          }
          if (info.insertId) {
            resultText += `Insert ID: ${info.insertId}\n`;
          }
          if (info.changedRows !== undefined) {
            resultText += `Changed rows: ${info.changedRows}\n`;
          }
        }

        return { content: [{ type: "text", text: resultText }] };
      } catch (err) {
        return {
          content: [{ type: "text", text: `SQL Error: ${err.message}\n\nQuery: ${sql}` }],
          isError: true,
        };
      }
    }
  );
}
