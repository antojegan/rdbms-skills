ALTER TABLE students ADD COLUMN student_name TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE students ADD COLUMN registration_no TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE submissions ADD COLUMN review_status TEXT;
