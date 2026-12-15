export interface TargetObject {
  schema: string;
  name: string;
  kind: string;
}

export interface TargetInspection {
  schemas: string[];
  objects: TargetObject[];
  largeObjectCount: number;
  looksEmpty: boolean;
}

interface Queryable {
  query<T = Record<string, unknown>>(text: string): Promise<{ rows: T[] }>;
}

export async function inspectTargetObjects(client: Queryable): Promise<TargetInspection> {
  const schemas = await client.query<{ name: string }>(`
    SELECT nspname AS name
    FROM pg_namespace
    WHERE nspname <> 'information_schema' AND nspname NOT LIKE 'pg_%'
    ORDER BY nspname
  `);
  const relations = await client.query<{ schema: string; name: string; kind: string }>(`
    SELECT n.nspname AS schema, c.relname AS name,
      CASE c.relkind
        WHEN 'r' THEN 'table'
        WHEN 'p' THEN 'partitioned table'
        WHEN 'v' THEN 'view'
        WHEN 'm' THEN 'materialized view'
        WHEN 'S' THEN 'sequence'
        WHEN 'f' THEN 'foreign table'
        WHEN 'c' THEN 'composite type'
        ELSE c.relkind::text
      END AS kind
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname <> 'information_schema'
      AND n.nspname NOT LIKE 'pg_%'
      AND c.relkind IN ('r', 'p', 'v', 'm', 'S', 'f', 'c')
    ORDER BY n.nspname, c.relname
  `);
  const routines = await client.query<{ schema: string; name: string }>(`
    SELECT n.nspname AS schema, p.proname AS name
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname <> 'information_schema' AND n.nspname NOT LIKE 'pg_%'
    ORDER BY n.nspname, p.proname
  `);
  const customTypes = await client.query<{ schema: string; name: string; kind: string }>(`
    SELECT n.nspname AS schema, t.typname AS name, t.typtype::text AS kind
    FROM pg_type t
    JOIN pg_namespace n ON n.oid = t.typnamespace
    WHERE n.nspname <> 'information_schema'
      AND n.nspname NOT LIKE 'pg_%'
      AND t.typtype IN ('d', 'e', 'r')
      AND t.typname NOT LIKE '\\_%' ESCAPE '\\'
    ORDER BY n.nspname, t.typname
  `);
  const largeObjects = await client.query<{ count: string }>(
    'SELECT COUNT(*)::text AS count FROM pg_largeobject_metadata',
  );

  const nonDefaultSchemas = schemas.rows.filter(schema => schema.name !== 'public');
  const objects: TargetObject[] = [
    ...relations.rows.map(row => ({ schema: row.schema, name: row.name, kind: row.kind })),
    ...routines.rows.map(row => ({ schema: row.schema, name: row.name, kind: 'routine' })),
    ...customTypes.rows.map(row => ({ schema: row.schema, name: row.name, kind: `type:${row.kind}` })),
  ];
  const largeObjectCount = Number(largeObjects.rows[0]?.count ?? 0);

  return {
    schemas: schemas.rows.map(schema => schema.name),
    objects,
    largeObjectCount,
    looksEmpty: nonDefaultSchemas.length === 0 && objects.length === 0 && largeObjectCount === 0,
  };
}
