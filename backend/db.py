"""
Conexiones de datos: SQLite (CSV/Excel) y BigQuery.
"""
import sqlite3
from pathlib import Path
from typing import Optional

import pandas as pd

DB_DIR = Path("databases")
DB_PATH = DB_DIR / "data.db"

SMALL_ROW_LIMIT = 2000
SMALL_CHAR_LIMIT = 80_000


# ---------------------------------------------------------------------------
# SQLite
# ---------------------------------------------------------------------------

def load_file_to_sqlite(file_path: str, table_name: str = "data") -> dict:
    DB_DIR.mkdir(exist_ok=True)
    path = Path(file_path)
    suffix = path.suffix.lower()

    try:
        if suffix == ".csv":
            df = pd.read_csv(file_path, low_memory=False)
        elif suffix in (".xls", ".xlsx"):
            df = pd.read_excel(file_path)
        else:
            return {"success": False, "error": f"Formato no soportado: {suffix}"}

        df.columns = [str(c).strip() for c in df.columns]

        conn = sqlite3.connect(DB_PATH)
        df.to_sql(table_name, conn, if_exists="replace", index=False)
        conn.close()

        return {
            "success": True,
            "table_name": table_name,
            "row_count": len(df),
            "df": df,
        }
    except Exception as e:
        return {"success": False, "error": str(e)}


def get_sqlite_schema() -> str:
    if not DB_PATH.exists():
        return "No hay base de datos cargada."

    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    tables = cursor.execute(
        "SELECT name FROM sqlite_master WHERE type='table'"
    ).fetchall()

    lines = []
    for (tname,) in tables:
        row_count = cursor.execute(f'SELECT COUNT(*) FROM "{tname}"').fetchone()[0]
        cols = cursor.execute(f'PRAGMA table_info("{tname}")').fetchall()
        lines.append(f"Tabla: {tname} ({row_count:,} filas)")
        lines.append("Columnas:")
        for col in cols:
            cname, ctype = col[1], col[2]
            samples = cursor.execute(
                f'SELECT DISTINCT "{cname}" FROM "{tname}" '
                f'WHERE "{cname}" IS NOT NULL LIMIT 3'
            ).fetchall()
            sample_str = ", ".join(repr(r[0]) for r in samples)
            lines.append(f"  - {cname} ({ctype}) | ej: {sample_str}")
        lines.append("")

    conn.close()
    return "\n".join(lines)


def run_sqlite_query(query: str) -> dict:
    if not DB_PATH.exists():
        return {"success": False, "error": "No hay base de datos cargada."}
    try:
        conn = sqlite3.connect(DB_PATH)
        cursor = conn.cursor()
        cursor.execute(query)
        if cursor.description:
            columns = [d[0] for d in cursor.description]
            rows = [list(r) for r in cursor.fetchall()]
            conn.close()
            return {"success": True, "columns": columns, "rows": rows, "row_count": len(rows)}
        conn.commit()
        conn.close()
        return {"success": True, "message": "OK"}
    except Exception as e:
        return {"success": False, "error": str(e)}


# ---------------------------------------------------------------------------
# Smart routing: decide if data fits in LLM context
# ---------------------------------------------------------------------------

def df_to_small_data(df: pd.DataFrame) -> Optional[str]:
    """Convierte un DataFrame a CSV string si entra en la ventana de contexto."""
    if len(df) > SMALL_ROW_LIMIT:
        return None
    csv_str = df.to_csv(index=False)
    if len(csv_str) > SMALL_CHAR_LIMIT:
        return None
    return csv_str


# ---------------------------------------------------------------------------
# BigQuery
# ---------------------------------------------------------------------------

def connect_bigquery_table(
    service_account_info: dict,
    project: str,
    dataset: str,
    table: str,
) -> dict:
    try:
        from google.cloud import bigquery
        from google.oauth2 import service_account as sa

        credentials = sa.Credentials.from_service_account_info(
            service_account_info,
            scopes=["https://www.googleapis.com/auth/bigquery.readonly"],
        )
        client = bigquery.Client(credentials=credentials, project=project)

        table_full = f"{project}.{dataset}.{table}"
        table_ref = client.get_table(table_full)
        row_count = table_ref.num_rows

        # Build schema string
        schema_lines = [f"Tabla: {table_full} ({row_count:,} filas)", "Columnas:"]
        for field in table_ref.schema:
            schema_lines.append(f"  - {field.name} ({field.field_type})")
        schema_lines.append("")
        schema_str = "\n".join(schema_lines)

        # Try to load small datasets into memory
        small_data = None
        if row_count <= SMALL_ROW_LIMIT:
            query = f"SELECT * FROM `{table_full}` LIMIT {SMALL_ROW_LIMIT}"
            df = client.query(query).to_dataframe()
            csv_str = df.to_csv(index=False)
            if len(csv_str) <= SMALL_CHAR_LIMIT:
                small_data = csv_str

        return {
            "success": True,
            "client": client,
            "table_full": table_full,
            "row_count": row_count,
            "schema": schema_str,
            "small_data": small_data,
        }
    except Exception as e:
        return {"success": False, "error": str(e)}


def run_bigquery_query(client, query: str) -> dict:
    try:
        df = client.query(query).to_dataframe()
        return {
            "success": True,
            "columns": list(df.columns),
            "rows": [list(r) for r in df.values.tolist()[:100]],
            "row_count": len(df),
        }
    except Exception as e:
        return {"success": False, "error": str(e)}
