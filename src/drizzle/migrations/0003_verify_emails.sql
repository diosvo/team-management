-- Passwords are only set from an emailed link, so members with one own their email.
-- Leaves out emails an admin changed after the first password.
UPDATE "user" u
SET "email_verified" = true
FROM "account" a
WHERE a."user_id" = u."id"
	AND a."provider_id" = 'credential'
	AND a."password" IS NOT NULL
	AND NOT u."email_verified"
	AND u."email" NOT LIKE '%@no-email.invalid'
	AND NOT EXISTS (
		SELECT 1 FROM "audit_log" l
		WHERE l."target_id" = u."id"
			AND l."action" = 'accounts.edit'
			AND l."status" = 'success'
			AND l."changes" ? 'email'
			AND l."occurred_at" > a."created_at"
	);
