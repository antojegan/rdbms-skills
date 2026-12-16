CREATE TABLE weeks (week INTEGER PRIMARY KEY CHECK (week BETWEEN 1 AND 15), is_open INTEGER NOT NULL CHECK (is_open IN (0,1)));
--> statement-breakpoint
CREATE TABLE students (email TEXT PRIMARY KEY);
--> statement-breakpoint
CREATE TABLE submissions (
  student_id TEXT NOT NULL, email TEXT NOT NULL, week INTEGER NOT NULL CHECK (week BETWEEN 1 AND 15),
  url TEXT NOT NULL, score INTEGER, report TEXT NOT NULL, submitted TEXT NOT NULL,
  PRIMARY KEY (student_id, week)
);
