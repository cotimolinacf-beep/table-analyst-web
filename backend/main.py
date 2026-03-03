"""
FastAPI backend — Table Analyst Web.
Endpoints: /upload, /connect-bigquery, /chat
"""
import os
import shutil
import tempfile
from pathlib import Path

from dotenv import load_dotenv
from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from chat import ChatSystem
from db import (
    connect_bigquery_table,
    df_to_small_data,
    get_sqlite_schema,
    load_file_to_sqlite,
)

load_dotenv()

app = FastAPI(title="Table Analyst API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],   # En producción: reemplazá con tu dominio de Vercel
    allow_methods=["*"],
    allow_headers=["*"],
)

chat_system = ChatSystem()


# ---------------------------------------------------------------------------
# Health
# ---------------------------------------------------------------------------

@app.get("/health")
def health():
    return {"status": "ok"}


# ---------------------------------------------------------------------------
# Subir archivo CSV / Excel
# ---------------------------------------------------------------------------

@app.post("/upload")
async def upload_file(file: UploadFile = File(...)):
    allowed = {".csv", ".xls", ".xlsx"}
    suffix = Path(file.filename).suffix.lower()
    if suffix not in allowed:
        raise HTTPException(400, f"Formato no soportado: {suffix}. Usá CSV o Excel.")

    with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as tmp:
        shutil.copyfileobj(file.file, tmp)
        tmp_path = tmp.name

    try:
        result = load_file_to_sqlite(tmp_path)
        if not result["success"]:
            raise HTTPException(500, result["error"])

        schema = get_sqlite_schema()
        small_data = df_to_small_data(result["df"])
        chat_system.setup_sqlite(schema, small_data)

        return {
            "filename": file.filename,
            "schema": schema,
            "row_count": result["row_count"],
            "mode": "directo" if small_data else "SQL",
        }
    finally:
        os.unlink(tmp_path)


# ---------------------------------------------------------------------------
# Conectar a BigQuery
# ---------------------------------------------------------------------------

class BigQueryRequest(BaseModel):
    service_account: dict
    project: str
    dataset: str
    table: str


@app.post("/connect-bigquery")
async def connect_bigquery(request: BigQueryRequest):
    result = connect_bigquery_table(
        service_account_info=request.service_account,
        project=request.project,
        dataset=request.dataset,
        table=request.table,
    )
    if not result["success"]:
        raise HTTPException(500, result["error"])

    chat_system.setup_bigquery(
        schema=result["schema"],
        small_data=result["small_data"],
        client=result["client"],
        table_full=result["table_full"],
    )

    return {
        "table": result["table_full"],
        "schema": result["schema"],
        "row_count": result["row_count"],
        "mode": "directo" if result["small_data"] else "SQL",
    }


# ---------------------------------------------------------------------------
# Chat
# ---------------------------------------------------------------------------

class ChatRequest(BaseModel):
    message: str
    history: list[dict] = []


@app.post("/chat")
async def chat(request: ChatRequest):
    if not request.message.strip():
        raise HTTPException(400, "El mensaje no puede estar vacío.")
    try:
        response = chat_system.chat(request.message, request.history)
    except ValueError as e:
        raise HTTPException(400, str(e))
    except Exception as e:
        raise HTTPException(500, str(e))
    return {"response": response}
