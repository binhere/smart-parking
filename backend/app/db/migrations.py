from sqlalchemy import inspect, text
from sqlalchemy.engine import Engine


def migrate_parking_records(engine: Engine) -> None:
    """Nang cap bang parking_records cu sang schema ENTRY/EXIT (idempotent, chi chay 1 lan)."""
    inspector = inspect(engine)
    if "parking_records" not in inspector.get_table_names():
        return

    existing_cols = {col["name"] for col in inspector.get_columns("parking_records")}
    is_postgres = engine.dialect.name == "postgresql"

    renames = [
        ("confidence", "entry_confidence"),
        ("raw_image_key", "entry_raw_key"),
        ("plate_image_key", "entry_plate_key"),
        ("created_at", "entry_at"),
        ("bbox_x1", "entry_bbox_x1"),
        ("bbox_y1", "entry_bbox_y1"),
        ("bbox_x2", "entry_bbox_x2"),
        ("bbox_y2", "entry_bbox_y2"),
    ]

    additions = [
        ("status", "VARCHAR(16) NOT NULL DEFAULT 'ENTRY'"),
        ("exit_confidence", "DOUBLE PRECISION" if is_postgres else "FLOAT"),
        ("exit_bbox_x1", "INTEGER"),
        ("exit_bbox_y1", "INTEGER"),
        ("exit_bbox_x2", "INTEGER"),
        ("exit_bbox_y2", "INTEGER"),
        ("exit_raw_key", "VARCHAR(255)"),
        ("exit_plate_key", "VARCHAR(255)"),
        ("exit_at", "TIMESTAMPTZ" if is_postgres else "DATETIME"),
        ("duration_minutes", "INTEGER"),
    ]

    with engine.begin() as conn:
        for old_name, new_name in renames:
            if old_name in existing_cols and new_name not in existing_cols:
                conn.execute(
                    text(f"ALTER TABLE parking_records RENAME COLUMN {old_name} TO {new_name}")
                )
                existing_cols.remove(old_name)
                existing_cols.add(new_name)

        for col_name, col_def in additions:
            if col_name not in existing_cols:
                conn.execute(
                    text(f"ALTER TABLE parking_records ADD COLUMN {col_name} {col_def}")
                )
                existing_cols.add(col_name)

        if is_postgres:
            conn.execute(
                text(
                    "CREATE INDEX IF NOT EXISTS ix_parking_records_status "
                    "ON parking_records (status)"
                )
            )
