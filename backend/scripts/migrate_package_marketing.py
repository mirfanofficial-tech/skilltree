"""One-off: add network-marketing and team-commission columns to packages.

SQLite's create_all does not alter existing tables, so this adds the two new
columns and backfills the four active bundles.
"""

import sqlite3

DB_PATH = "sofskills.db"

conn = sqlite3.connect(DB_PATH)
cur = conn.cursor()

existing = {row[1] for row in cur.execute("PRAGMA table_info(packages)")}


def add_column(name: str, ddl: str) -> None:
    if name in existing:
        print(f"  column {name} already exists, skipping")
        return
    cur.execute(f"ALTER TABLE packages ADD COLUMN {ddl}")
    print(f"  added {name}")


add_column("network_marketing", "network_marketing BOOLEAN NOT NULL DEFAULT 0")
add_column("team_commission_rate", "team_commission_rate NUMERIC(5, 2) NOT NULL DEFAULT 0")

# Backfill the four active bundles.
bundles = [
    ("basic-bundle", "10.00"),
    ("standard-bundle", "12.00"),
    ("premium-bundle", "15.00"),
    ("ultimate-bundle", "18.00"),
]
for slug, team_rate in bundles:
    cur.execute(
        "UPDATE packages SET network_marketing = 1, team_commission_rate = ? WHERE slug = ?",
        (team_rate, slug),
    )
    print(f"  set {slug}: network_marketing=1, team_commission_rate={team_rate}")

conn.commit()

print("After:")
for row in cur.execute(
    "select slug, name, network_marketing, team_commission_rate from packages order by sort_order"
):
    print("  ", row)

conn.close()
print("Package network-marketing migration complete.")
