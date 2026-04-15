# MySQL MCP Server

A [Model Context Protocol (MCP)](https://modelcontextprotocol.io) server that gives AI assistants direct, structured access to MySQL databases.

Works with **Cursor**, **Claude Desktop**, **Codeium / Code Augment**, **VS Code AI extensions**, and any MCP-compatible client.

## Features

| Category | Capabilities |
|----------|-------------|
| **Schema Inspection** | List tables, describe columns / indexes / foreign keys |
| **Query Execution** | Run arbitrary SQL with parameterized value binding |
| **CRUD Operations** | Structured insert, select, update, delete without writing raw SQL |
| **Resources** | Browse table lists and schemas as MCP resources |
| **Safety** | Dangerous-pattern detection, required WHERE on UPDATE/DELETE, identifier escaping, connection pooling |

## Quick Start

```bash
# 1. Install dependencies
npm install

# 2. Copy the example env file and fill in your credentials
cp .env.example .env

# 3. Test the server locally
node src/index.js
```

## MCP Client Configuration

### Cursor / VS Code

Add to your `.cursor/mcp.json` (project-level) or the global Cursor MCP settings:

```json
{
  "mcpServers": {
    "mysql": {
      "command": "node",
      "args": ["src/index.js"],
      "cwd": "/absolute/path/to/mysql-server",
      "env": {
        "MYSQL_HOST": "localhost",
        "MYSQL_PORT": "3306",
        "MYSQL_USER": "root",
        "MYSQL_PASSWORD": "your_password",
        "MYSQL_DATABASE": "your_database"
      },
      "transportType": "stdio"
    }
  }
}
```

### Claude Desktop

Add to `claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "mysql": {
      "command": "node",
      "args": ["/absolute/path/to/mysql-server/src/index.js"],
      "env": {
        "MYSQL_HOST": "localhost",
        "MYSQL_PORT": "3306",
        "MYSQL_USER": "root",
        "MYSQL_PASSWORD": "your_password",
        "MYSQL_DATABASE": "your_database"
      }
    }
  }
}
```

## Available Tools

### `list_tables`
Lists all tables in the database with types and estimated row counts.

### `describe_table`
Returns full schema for a table: columns, types, keys, indexes, and foreign key relationships.

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `table` | string | yes | Table name |

### `execute_query`
Execute any SQL statement with optional parameterized values.

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `sql` | string | yes | SQL query |
| `params` | array | no | Bind values for `?` placeholders |

### `select_records`
Retrieve rows with structured filtering, sorting, and pagination.

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `table` | string | yes | Table name |
| `columns` | string[] | no | Columns to return (default: all) |
| `where` | object | no | `{ column: value }` filter pairs |
| `order_by` | string | no | e.g. `"created_at DESC"` |
| `limit` | number | no | Max rows (1–500, default 100) |
| `offset` | number | no | Rows to skip |

### `insert_record`
Insert one or multiple rows.

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `table` | string | yes | Table name |
| `data` | object or object[] | yes | Row(s) to insert |

### `update_records`
Update matching rows. WHERE clause is mandatory.

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `table` | string | yes | Table name |
| `data` | object | yes | `{ column: newValue }` pairs |
| `where` | object | yes | Filter conditions |

### `delete_records`
Delete matching rows. WHERE clause is mandatory.

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `table` | string | yes | Table name |
| `where` | object | yes | Filter conditions |

## Available Resources

| URI | Description |
|-----|-------------|
| `mysql://tables` | JSON list of all tables |
| `mysql://schema/{table}` | Column definitions for a table |

## Project Structure

```
src/
├── index.js              # Entry point — starts stdio transport
├── server.js             # MCP server creation & capability wiring
├── db/
│   └── connection.js     # MySQL connection pool management
├── tools/
│   ├── index.js          # Tool registry (barrel file)
│   ├── schema.js         # list_tables, describe_table
│   ├── query.js          # execute_query
│   └── crud.js           # select, insert, update, delete
├── resources/
│   └── index.js          # MCP resource registrations
└── utils/
    └── validators.js     # SQL classification & safety checks
```

## Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `MYSQL_HOST` | `localhost` | MySQL server host |
| `MYSQL_PORT` | `3306` | MySQL server port |
| `MYSQL_USER` | `root` | Database user |
| `MYSQL_PASSWORD` | *(empty)* | Database password |
| `MYSQL_DATABASE` | *(required)* | Database name |

## Extending

To add a new tool, create a file in `src/tools/`, export a `register*` function that accepts the `server` object, and call it from `src/tools/index.js`. The same pattern works for resources in `src/resources/`.

## License

MIT
