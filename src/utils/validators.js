const DANGEROUS_PATTERNS = [
  /;\s*(DROP|ALTER|TRUNCATE|GRANT|REVOKE|CREATE\s+USER|DROP\s+USER)/i,
  /INTO\s+OUTFILE/i,
  /INTO\s+DUMPFILE/i,
  /LOAD_FILE\s*\(/i,
  /LOAD\s+DATA/i,
  /BENCHMARK\s*\(/i,
  /SLEEP\s*\(/i,
];

export function detectDangerousPatterns(sql) {
  const warnings = [];
  for (const pattern of DANGEROUS_PATTERNS) {
    if (pattern.test(sql)) {
      warnings.push(`Potentially dangerous pattern detected: ${pattern.source}`);
    }
  }
  return warnings;
}

export function classifyStatement(sql) {
  const trimmed = sql.trim().toUpperCase();

  if (trimmed.startsWith("SELECT") || trimmed.startsWith("SHOW") || trimmed.startsWith("DESCRIBE") || trimmed.startsWith("EXPLAIN")) {
    return "read";
  }
  if (trimmed.startsWith("INSERT")) return "insert";
  if (trimmed.startsWith("UPDATE")) return "update";
  if (trimmed.startsWith("DELETE")) return "delete";
  if (trimmed.startsWith("CREATE")) return "ddl";
  if (trimmed.startsWith("ALTER")) return "ddl";
  if (trimmed.startsWith("DROP")) return "ddl";
  if (trimmed.startsWith("TRUNCATE")) return "ddl";

  return "other";
}

export function escapeIdentifier(name) {
  return `\`${name.replace(/`/g, "``")}\``;
}
