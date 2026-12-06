/**
 * @prisma/adapter-pg sends DateTime values as UTC wall-clock text without an offset and reads
 * timestamptz values back assuming "+00". That is only correct when the Postgres session runs in
 * UTC, so every app connection pins it, whatever the server's own TimeZone setting is
 * (docker-compose sets TZ=Europe/Sarajevo for readable psql output). Shared by the app and seed.
 */
export const PG_SESSION_OPTIONS = "-c TimeZone=UTC";
