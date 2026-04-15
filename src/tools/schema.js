import { z } from "zod";
import { executeQuery } from "../db/connection.js";
import { escapeIdentifier } from "../utils/validators.js";

export function registerSchemaTools(server) {
  server.registerTool(
    "list_tables",
    {
      title: "List Tables",
      description:
        "List all tables in the connected MySQL database. Returns table names, types (BASE TABLE or VIEW), and row count estimates.",
      inputSchema: {},
    },
    async () => {
      try {
        const { rows } = await executeQuery(
          `SELECT 
             TABLE_NAME AS table_name,
             TABLE_TYPE AS table_type,
             TABLE_ROWS AS estimated_rows,
             TABLE_COMMENT AS comment
           FROM INFORMATION_SCHEMA.TABLES
           WHERE TABLE_SCHEMA = DATABASE()
           ORDER BY TABLE_NAME`
        );

        if (rows.length === 0) {
          return {
            content: [{ type: "text", text: "No tables found in the current database." }],
          };
        }

        const summary = rows
          .map(
            (r) =>
              `• ${r.table_name} (${r.table_type}, ~${r.estimated_rows ?? "?"} rows)${r.comment ? " — " + r.comment : ""}`
          )
          .join("\n");

        return {
          content: [
            {
              type: "text",
              text: `Found ${rows.length} table(s):\n\n${summary}`,
            },
          ],
        };
      } catch (err) {
        return {
          content: [{ type: "text", text: `Error listing tables: ${err.message}` }],
          isError: true,
        };
      }
    }
  );

  server.registerTool(
    "describe_table",
    {
      title: "Describe Table",
      description:
        "Show the full schema of a MySQL table: columns, data types, nullability, keys, defaults, and foreign key relationships.",
      inputSchema: {
        table: z.string().describe("Name of the table to describe"),
      },
    },
    async ({ table }) => {
      try {
        const safeTable = escapeIdentifier(table);

        const { rows: columns } = await executeQuery(
          `SELECT
             COLUMN_NAME AS column_name,
             COLUMN_TYPE AS column_type,
             IS_NULLABLE AS nullable,
             COLUMN_KEY AS key_type,
             COLUMN_DEFAULT AS default_value,
             EXTRA AS extra,
             COLUMN_COMMENT AS comment
           FROM INFORMATION_SCHEMA.COLUMNS
           WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?
           ORDER BY ORDINAL_POSITION`,
          [table]
        );

        if (columns.length === 0) {
          return {
            content: [{ type: "text", text: `Table '${table}' not found in the current database.` }],
            isError: true,
          };
        }

        const { rows: indexes } = await executeQuery(`SHOW INDEX FROM ${safeTable}`);

        const { rows: foreignKeys } = await executeQuery(
          `SELECT
             COLUMN_NAME,
             REFERENCED_TABLE_NAME,
             REFERENCED_COLUMN_NAME
           FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE
           WHERE TABLE_SCHEMA = DATABASE()
             AND TABLE_NAME = ?
             AND REFERENCED_TABLE_NAME IS NOT NULL`,
          [table]
        );

        let output = `## Table: ${table}\n\n`;
        output += `### Columns\n\n`;
        output += `| Column | Type | Nullable | Key | Default | Extra |\n`;
        output += `|--------|------|----------|-----|---------|-------|\n`;

        for (const col of columns) {
          output += `| ${col.column_name} | ${col.column_type} | ${col.nullable} | ${col.key_type || ""} | ${col.default_value ?? "NULL"} | ${col.extra || ""} |\n`;
        }

        if (indexes.length > 0) {
          const indexMap = new Map();
          for (const idx of indexes) {
            const key = idx.Key_name;
            if (!indexMap.has(key)) {
              indexMap.set(key, {
                name: key,
                unique: !idx.Non_unique,
                columns: [],
              });
            }
            indexMap.get(key).columns.push(idx.Column_name);
          }

          output += `\n### Indexes\n\n`;
          for (const [name, info] of indexMap) {
            output += `• **${name}**${info.unique ? " (UNIQUE)" : ""}: (${info.columns.join(", ")})\n`;
          }
        }

        if (foreignKeys.length > 0) {
          output += `\n### Foreign Keys\n\n`;
          for (const fk of foreignKeys) {
            output += `• ${fk.COLUMN_NAME} → ${fk.REFERENCED_TABLE_NAME}.${fk.REFERENCED_COLUMN_NAME}\n`;
          }
        }

        return { content: [{ type: "text", text: output }] };
      } catch (err) {
        return {
          content: [{ type: "text", text: `Error describing table '${table}': ${err.message}` }],
          isError: true,
        };
      }
    }
  );
}
