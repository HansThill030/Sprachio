-- How many e-mails went out per day, so class notices never use up the mails that accounts need.
CREATE TABLE mail_day(day TEXT PRIMARY KEY, sent INTEGER NOT NULL) WITHOUT ROWID;
