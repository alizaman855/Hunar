-- Google OAuth / team allowlist removed in favour of a single ADMIN_PASSWORD login.
-- Activity."createdByEmail" is kept (history); new rows record "admin".

-- DropTable
DROP TABLE "User";

-- DropEnum
DROP TYPE "UserRole";
