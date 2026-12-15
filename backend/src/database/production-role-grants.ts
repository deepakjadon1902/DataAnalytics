import type { Client, PoolClient } from 'pg';

const sourceTables = [
  'customers', 'product_categories', 'products', 'sellers', 'orders',
  'order_items', 'payments', 'reviews', 'geolocation',
] as const;

const runtimeReadTables = [
  ...sourceTables, 'import_runs', 'order_facts', 'analytics_orders',
] as const;

const etlReadTables = [
  ...sourceTables, 'import_runs', 'order_facts', 'analytics_orders', 'schema_migrations',
] as const;

const etlWriteTables = [...sourceTables, 'import_runs'] as const;
const etlSequences = ['reviews_row_id_seq', 'geolocation_row_id_seq', 'import_runs_id_seq'] as const;

/** Fail before any production DDL if role setup is missing or overprivileged. */
export async function verifyProductionRoleSetup(client: Client | PoolClient) {
  const result = await client.query<PreMigrationRoleVerification>(`
    SELECT
      current_database() = 'neondb' AS expected_database,
      current_user = 'schema_migrator' AS expected_migration_role,
      count(*) = 3 AS all_roles_present,
      bool_and(rolcanlogin AND NOT rolsuper AND NOT rolcreatedb AND NOT rolcreaterole
        AND NOT rolinherit AND NOT rolreplication AND NOT rolbypassrls) AS roles_restricted,
      NOT bool_or(pg_has_role(rolname, 'neon_superuser', 'MEMBER')) AS no_neon_admin_membership,
      (SELECT count(*) = 0 FROM pg_auth_members
        WHERE member = ANY(ARRAY['schema_migrator', 'etl_loader', 'app_runtime']::regrole[])
      ) AS roles_have_no_memberships,
      bool_and(has_database_privilege(rolname, current_database(), 'CONNECT')
        AND NOT has_database_privilege(rolname, current_database(), 'CREATE')) AS database_rights,
      bool_and(has_schema_privilege(rolname, 'public', 'USAGE')
        AND CASE WHEN rolname = 'schema_migrator'
          THEN has_schema_privilege(rolname, 'public', 'CREATE')
          ELSE NOT has_schema_privilege(rolname, 'public', 'CREATE') END
      ) AS schema_rights
    FROM pg_roles
    WHERE rolname = ANY(ARRAY['schema_migrator', 'etl_loader', 'app_runtime']::text[])
  `);
  const checks = result.rows[0];
  if (!checks?.expected_database || !checks?.expected_migration_role || !checks?.all_roles_present
    || !checks?.roles_restricted || !checks?.no_neon_admin_membership
    || !checks?.roles_have_no_memberships || !checks?.database_rights || !checks?.schema_rights) {
    throw new Error('Production database role preflight failed; no schema migration was applied.');
  }
}

/**
 * Apply the narrow grants required by the production API and initial-only ETL.
 * This runs only after the canonical PostgreSQL migrations have created these
 * objects; PGlite and local development never call it.
 */
export async function applyProductionRoleGrants(client: Client | PoolClient) {
  await client.query(`GRANT SELECT ON TABLE ${qualified(runtimeReadTables)} TO app_runtime`);
  await client.query(`GRANT SELECT ON TABLE ${qualified(etlReadTables)} TO etl_loader`);
  await client.query(`GRANT INSERT ON TABLE ${qualified(etlWriteTables)} TO etl_loader`);
  await client.query(`GRANT USAGE ON SEQUENCE ${qualified(etlSequences)} TO etl_loader`);
  await client.query('GRANT MAINTAIN ON TABLE public.analytics_orders TO etl_loader');

  const result = await client.query<GrantVerification>(`
    SELECT
      bool_and(has_table_privilege('app_runtime', format('public.%I', name), 'SELECT')) AS runtime_reads,
      NOT bool_or(has_table_privilege('app_runtime', format('public.%I', name), 'INSERT')
        OR has_table_privilege('app_runtime', format('public.%I', name), 'UPDATE')
        OR has_table_privilege('app_runtime', format('public.%I', name), 'DELETE')
        OR has_table_privilege('app_runtime', format('public.%I', name), 'TRUNCATE')
        OR has_table_privilege('app_runtime', format('public.%I', name), 'MAINTAIN')) AS runtime_read_only
    FROM unnest($1::text[]) AS relations(name)
  `, [runtimeReadTables]);
  const runtimeSequenceResult = await client.query<{ runtime_no_sequence_access: boolean }>(`
    SELECT NOT bool_or(has_sequence_privilege('app_runtime', format('public.%I', name), privilege))
      AS runtime_no_sequence_access
      FROM unnest($1::text[]) AS sequences(name)
      CROSS JOIN unnest(ARRAY['USAGE', 'SELECT', 'UPDATE']::text[]) AS privileges(privilege)
  `, [etlSequences]);

  const etlResult = await client.query<EtlGrantVerification>(`
    SELECT
      (SELECT bool_and(has_table_privilege('etl_loader', format('public.%I', name), 'SELECT'))
         FROM unnest($1::text[]) AS relations(name)) AS etl_reads,
      (SELECT bool_and(has_table_privilege('etl_loader', format('public.%I', name), 'INSERT'))
         FROM unnest($2::text[]) AS relations(name)) AS etl_inserts,
      NOT EXISTS (
        SELECT 1 FROM unnest($1::text[]) AS relations(name)
        WHERE has_table_privilege('etl_loader', format('public.%I', name), 'UPDATE')
           OR has_table_privilege('etl_loader', format('public.%I', name), 'DELETE')
           OR has_table_privilege('etl_loader', format('public.%I', name), 'TRUNCATE')
           OR (name <> 'analytics_orders'
             AND has_table_privilege('etl_loader', format('public.%I', name), 'MAINTAIN'))
           OR (name <> ALL($2::text[])
             AND has_table_privilege('etl_loader', format('public.%I', name), 'INSERT'))
      ) AS etl_no_replace,
      has_table_privilege('etl_loader', 'public.analytics_orders', 'MAINTAIN') AS etl_refreshes,
      (SELECT bool_and(has_sequence_privilege('etl_loader', format('public.%I', name), 'USAGE'))
         FROM unnest($3::text[]) AS sequences(name)) AS etl_sequence_usage
  `, [etlReadTables, etlWriteTables, etlSequences]);

  const roleResult = await client.query<RoleVerification>(`
    SELECT
      count(*) = 3 AS all_roles_present,
      bool_and(rolcanlogin AND NOT rolsuper AND NOT rolcreatedb AND NOT rolcreaterole
        AND NOT rolinherit AND NOT rolreplication AND NOT rolbypassrls) AS roles_restricted,
      NOT bool_or(pg_has_role(rolname, 'neon_superuser', 'MEMBER')) AS no_neon_admin_membership,
      bool_and(has_database_privilege(rolname, current_database(), 'CONNECT')
        AND NOT has_database_privilege(rolname, current_database(), 'CREATE')
        AND has_schema_privilege(rolname, 'public', 'USAGE')
        AND has_schema_privilege(rolname, 'public',
          CASE WHEN rolname = 'schema_migrator' THEN 'CREATE' ELSE 'USAGE' END)
        AND (rolname = 'schema_migrator' OR NOT has_schema_privilege(rolname, 'public', 'CREATE'))
      ) AS schema_and_database_rights
    FROM pg_roles
    WHERE rolname = ANY($1::text[])
  `, [['schema_migrator', 'etl_loader', 'app_runtime']]);

  if (!result.rows[0]?.runtime_reads || !result.rows[0]?.runtime_read_only
    || !runtimeSequenceResult.rows[0]?.runtime_no_sequence_access
    || !etlResult.rows[0]?.etl_reads || !etlResult.rows[0]?.etl_inserts
    || !etlResult.rows[0]?.etl_no_replace || !etlResult.rows[0]?.etl_refreshes
    || !etlResult.rows[0]?.etl_sequence_usage || !roleResult.rows[0]?.all_roles_present
    || !roleResult.rows[0]?.roles_restricted || !roleResult.rows[0]?.schema_and_database_rights
    || !roleResult.rows[0]?.no_neon_admin_membership) {
    throw new Error('Production database role grants failed least-privilege verification.');
  }
}

function qualified(names: readonly string[]) {
  return names.map(name => `public.${name}`).join(', ');
}

interface GrantVerification {
  runtime_reads: boolean;
  runtime_read_only: boolean;
}

interface EtlGrantVerification {
  etl_reads: boolean;
  etl_inserts: boolean;
  etl_no_replace: boolean;
  etl_refreshes: boolean;
  etl_sequence_usage: boolean;
}

interface RoleVerification {
  all_roles_present: boolean;
  roles_restricted: boolean;
  no_neon_admin_membership: boolean;
  schema_and_database_rights: boolean;
}

interface PreMigrationRoleVerification {
  expected_database: boolean;
  expected_migration_role: boolean;
  all_roles_present: boolean;
  roles_restricted: boolean;
  no_neon_admin_membership: boolean;
  roles_have_no_memberships: boolean;
  database_rights: boolean;
  schema_rights: boolean;
}
