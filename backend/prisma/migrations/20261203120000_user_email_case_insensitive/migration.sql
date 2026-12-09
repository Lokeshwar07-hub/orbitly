-- Fail with a clear diagnostic if existing addresses collide after normalization.
DO $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM "User"
        GROUP BY lower("email")
        HAVING COUNT(*) > 1
    ) THEN
        RAISE EXCEPTION 'Cannot add case-insensitive User email uniqueness: duplicate emails differ only by case.';
    END IF;
END $$;

-- Prisma's schema cannot express a functional unique index. Keep the User.email @unique
-- constraint and this additional index; normalize all application writes to lowercase.
CREATE UNIQUE INDEX "User_email_lower_key" ON "User" (lower("email"));
