-- Non-destructive index to optimize Admin Student Management queries (role + deletedAt + createdAt)
CREATE INDEX IF NOT EXISTS "User_role_deletedAt_createdAt_idx" ON "User"("role", "deletedAt", "createdAt");
