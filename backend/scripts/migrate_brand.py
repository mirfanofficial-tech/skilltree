"""One-off migration: rename sofskills.com accounts/copy to skilltree.com in the live SQLite DB.

Preserves every user id and relationship, unlike re-running the seed (which would
create duplicate accounts). Safe to run more than once.
"""

import sqlite3

DB_PATH = "sofskills.db"

conn = sqlite3.connect(DB_PATH)
cur = conn.cursor()

print("Before:")
for row in cur.execute("select id, email, full_name from users order by email"):
    print("  ", row)

# Emails and display name on existing accounts.
cur.execute("update users set email = replace(email, '@sofskills.com', '@skilltree.com')")
cur.execute("update users set full_name = replace(full_name, 'SofSkills', 'SkillTree')")

# Any settings value that still references the old domain/brand.
cur.execute(
    "update settings set value = replace(value, 'sofskills.com', 'skilltree.com') "
    "where value like '%sofskills.com%'"
)
cur.execute(
    "update settings set value = replace(value, 'SofSkills', 'SkillTree') "
    "where value like '%SofSkills%'"
)

conn.commit()

print("After:")
for row in cur.execute("select id, email, full_name from users order by email"):
    print("  ", row)

conn.close()
print("Migration complete.")
