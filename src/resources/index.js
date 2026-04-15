import { ResourceTemplate } from "@modelcontextprotocol/sdk/server/mcp.js";
import { executeQuery } from "../db/connection.js";

export function registerAllResources(server) {
  server.registerResource(
    "tables-list",
    "mysql://tables",
    {
      title: "Database Tables",
      description: "List of all tables in the connected MySQL database",
      mimeType: "application/json",
    },
    async (uri) => {
      const { rows } = await executeQuery(
        `SELECT TABLE_NAME AS name, TABLE_TYPE AS type, TABLE_ROWS AS estimated_rows
         FROM INFORMATION_SCHEMA.TABLES
         WHERE TABLE_SCHEMA = DATABASE()
         ORDER BY TABLE_NAME`
      );

      return {
        contents: [
          {
            uri: uri.href,
            mimeType: "application/json",
            text: JSON.stringify(rows, null, 2),
          },
        ],
      };
    }
  );

  server.registerResource(
    "table-schema",
    new ResourceTemplate("mysql://schema/{table}", { list: undefined }),
    {
      title: "Table Schema",
      description: "Column definitions and metadata for a specific table",
      mimeType: "application/json",
    },
    async (uri, { table }) => {
      const { rows } = await executeQuery(
        `SELECT
           COLUMN_NAME AS name,
           COLUMN_TYPE AS type,
           IS_NULLABLE AS nullable,
           COLUMN_KEY AS key_type,
           COLUMN_DEFAULT AS default_value,
           EXTRA AS extra
         FROM INFORMATION_SCHEMA.COLUMNS
         WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?
         ORDER BY ORDINAL_POSITION`,
        [table]
      );

      return {
        contents: [
          {
            uri: uri.href,
            mimeType: "application/json",
            text: JSON.stringify({ table, columns: rows }, null, 2),
          },
        ],
      };
    }
  );
}
