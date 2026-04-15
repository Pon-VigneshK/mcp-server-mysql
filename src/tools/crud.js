import { z } from "zod";
import { executeQuery } from "../db/connection.js";
import { escapeIdentifier } from "../utils/validators.js";

const MAX_ROWS = 500;

function buildWhereClause(where) {
  if (!where || Object.keys(where).length === 0) {
    return { clause: "", params: [] };
  }

  const conditions = [];
  const params = [];

  for (const [col, value] of Object.entries(where)) {
    if (value === null) {
      conditions.push(`${escapeIdentifier(col)} IS NULL`);
    } else {
      conditions.push(`${escapeIdentifier(col)} = ?`);
      params.push(value);
    }
  }

  return { clause: `WHERE ${conditions.join(" AND ")}`, params };
}

export function registerCrudTools(server) {
  // ── SELECT ───────────────────────────────────────────────────────
  server.registerTool(
    "select_records",
    {
      title: "Select Records",
      description:
        "Retrieve rows from a table with optional column selection, filtering, ordering, and pagination.",
      inputSchema: {
        table: z.string().describe("Table name"),
        columns: z
          .array(z.string())
          .optional()
          .describe("Columns to select (default: all)"),
        where: z
          .record(z.union([z.string(), z.number(), z.boolean(), z.null()]))
          .optional()
          .describe("Filter conditions as { column: value } pairs (AND logic)"),
        order_by: z
          .string()
          .optional()
          .describe("Column to sort by (e.g. 'created_at DESC')"),
        limit: z
          .number()
          .int()
          .min(1)
          .max(MAX_ROWS)
          .optional()
          .describe(`Max rows to return (1-${MAX_ROWS}, default: 100)`),
        offset: z
          .number()
          .int()
          .min(0)
          .optional()
          .describe("Number of rows to skip (for pagination)"),
      },
    },
    async ({ table, columns, where, order_by, limit, offset }) => {
      try {
        const cols = columns?.length
          ? columns.map(escapeIdentifier).join(", ")
          : "*";

        const safeTable = escapeIdentifier(table);
        const { clause, params } = buildWhereClause(where);

        let sql = `SELECT ${cols} FROM ${safeTable} ${clause}`;

        if (order_by) {
          const parts = order_by.trim().split(/\s+/);
          const colName = escapeIdentifier(parts[0]);
          const dir = parts[1]?.toUpperCase() === "DESC" ? "DESC" : "ASC";
          sql += ` ORDER BY ${colName} ${dir}`;
        }

        const rowLimit = Math.min(limit || 100, MAX_ROWS);
        sql += ` LIMIT ${rowLimit}`;

        if (offset) {
          sql += ` OFFSET ${offset}`;
        }

        const { rows } = await executeQuery(sql, params);

        return {
          content: [
            {
              type: "text",
              text: `Returned ${rows.length} row(s) from '${table}'.\n\n${JSON.stringify(rows, null, 2)}`,
            },
          ],
        };
      } catch (err) {
        return {
          content: [{ type: "text", text: `Select error: ${err.message}` }],
          isError: true,
        };
      }
    }
  );

  // ── INSERT ───────────────────────────────────────────────────────
  server.registerTool(
    "insert_record",
    {
      title: "Insert Record",
      description:
        "Insert one or more rows into a table. Pass a single object or an array of objects.",
      inputSchema: {
        table: z.string().describe("Table name"),
        data: z
          .union([
            z.record(z.union([z.string(), z.number(), z.boolean(), z.null()])),
            z.array(z.record(z.union([z.string(), z.number(), z.boolean(), z.null()]))),
          ])
          .describe("Row object or array of row objects to insert"),
      },
    },
    async ({ table, data }) => {
      try {
        const rows = Array.isArray(data) ? data : [data];

        if (rows.length === 0) {
          return {
            content: [{ type: "text", text: "No data provided to insert." }],
            isError: true,
          };
        }

        const allColumns = [...new Set(rows.flatMap(Object.keys))];
        const safeTable = escapeIdentifier(table);
        const safeCols = allColumns.map(escapeIdentifier).join(", ");
        const placeholderRow = `(${allColumns.map(() => "?").join(", ")})`;
        const placeholders = rows.map(() => placeholderRow).join(", ");

        const params = rows.flatMap((row) =>
          allColumns.map((col) => (row[col] !== undefined ? row[col] : null))
        );

        const sql = `INSERT INTO ${safeTable} (${safeCols}) VALUES ${placeholders}`;
        const { rows: result } = await executeQuery(sql, params);

        return {
          content: [
            {
              type: "text",
              text:
                `Inserted ${result.affectedRows} row(s) into '${table}'.` +
                (result.insertId ? `\nFirst insert ID: ${result.insertId}` : ""),
            },
          ],
        };
      } catch (err) {
        return {
          content: [{ type: "text", text: `Insert error: ${err.message}` }],
          isError: true,
        };
      }
    }
  );

  // ── UPDATE ───────────────────────────────────────────────────────
  server.registerTool(
    "update_records",
    {
      title: "Update Records",
      description:
        "Update rows in a table that match the given conditions. " +
        "A WHERE clause is required to prevent accidental full-table updates.",
      inputSchema: {
        table: z.string().describe("Table name"),
        data: z
          .record(z.union([z.string(), z.number(), z.boolean(), z.null()]))
          .describe("Column-value pairs to set"),
        where: z
          .record(z.union([z.string(), z.number(), z.boolean(), z.null()]))
          .describe("Filter conditions (required) as { column: value } pairs"),
      },
    },
    async ({ table, data, where }) => {
      try {
        if (!where || Object.keys(where).length === 0) {
          return {
            content: [
              {
                type: "text",
                text: "Safety: WHERE clause is required for UPDATE operations. Provide at least one condition.",
              },
            ],
            isError: true,
          };
        }

        const setEntries = Object.entries(data);
        if (setEntries.length === 0) {
          return {
            content: [{ type: "text", text: "No columns provided to update." }],
            isError: true,
          };
        }

        const safeTable = escapeIdentifier(table);
        const setClauses = setEntries.map(([col]) => `${escapeIdentifier(col)} = ?`);
        const setParams = setEntries.map(([, val]) => val);

        const { clause, params: whereParams } = buildWhereClause(where);

        const sql = `UPDATE ${safeTable} SET ${setClauses.join(", ")} ${clause}`;
        const { rows: result } = await executeQuery(sql, [...setParams, ...whereParams]);

        return {
          content: [
            {
              type: "text",
              text: `Updated ${result.affectedRows} row(s) in '${table}' (${result.changedRows} changed).`,
            },
          ],
        };
      } catch (err) {
        return {
          content: [{ type: "text", text: `Update error: ${err.message}` }],
          isError: true,
        };
      }
    }
  );

  // ── DELETE ───────────────────────────────────────────────────────
  server.registerTool(
    "delete_records",
    {
      title: "Delete Records",
      description:
        "Delete rows from a table that match the given conditions. " +
        "A WHERE clause is required to prevent accidental full-table deletion.",
      inputSchema: {
        table: z.string().describe("Table name"),
        where: z
          .record(z.union([z.string(), z.number(), z.boolean(), z.null()]))
          .describe("Filter conditions (required) as { column: value } pairs"),
      },
    },
    async ({ table, where }) => {
      try {
        if (!where || Object.keys(where).length === 0) {
          return {
            content: [
              {
                type: "text",
                text: "Safety: WHERE clause is required for DELETE operations. Provide at least one condition.",
              },
            ],
            isError: true,
          };
        }

        const safeTable = escapeIdentifier(table);
        const { clause, params } = buildWhereClause(where);

        const sql = `DELETE FROM ${safeTable} ${clause}`;
        const { rows: result } = await executeQuery(sql, params);

        return {
          content: [
            {
              type: "text",
              text: `Deleted ${result.affectedRows} row(s) from '${table}'.`,
            },
          ],
        };
      } catch (err) {
        return {
          content: [{ type: "text", text: `Delete error: ${err.message}` }],
          isError: true,
        };
      }
    }
  );
}
