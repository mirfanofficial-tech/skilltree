"""One-off: rename the four bundles to simple names and retire the Starter Bundle.

Starter Bundle is deactivated (not deleted) because 16 paid orders, payments,
enrollments and commissions reference it; deleting would corrupt order history.
"""

import sqlite3

DB_PATH = "sofskills.db"

renames = [
    ("bronze-bundle", "Basic Bundle", "basic-bundle",
     "Start with the essentials at an easy price.", 1),
    ("silver-bundle", "Standard Bundle", "standard-bundle",
     "Everything in Basic plus more advanced lessons.", 2),
    ("gold-bundle", "Premium Bundle", "premium-bundle",
     "The full course library at a great value.", 3),
    ("platinum-bundle", "Ultimate Bundle", "ultimate-bundle",
     "Complete access with premium mentoring resources.", 4),
]

conn = sqlite3.connect(DB_PATH)
cur = conn.cursor()

print("Before:")
for row in cur.execute("select slug, name, price, sort_order, is_active from packages order by sort_order"):
    print("  ", row)

for old_slug, name, new_slug, description, sort_order in renames:
    cur.execute(
        "update packages set name=?, slug=?, description=?, sort_order=? "
        "where slug=?",
        (name, new_slug, description, sort_order, old_slug),
    )

# Retire the old Starter Bundle but keep it for order history.
cur.execute(
    "update packages set is_active=0, featured=0 where slug='starter-bundle'"
)

conn.commit()

print("After:")
for row in cur.execute("select slug, name, price, sort_order, is_active from packages order by sort_order"):
    print("  ", row)

conn.close()
print("Package migration complete.")
