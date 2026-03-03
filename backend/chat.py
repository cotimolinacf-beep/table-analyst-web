"""
ChatSystem: maneja historial, smart routing (directo vs SQL) y conversación.
"""
from __future__ import annotations

import json
import os
from typing import Annotated, Optional

from dotenv import load_dotenv
from langchain_core.messages import AIMessage, HumanMessage, SystemMessage
from langchain_core.tools import tool
from langchain_google_genai import ChatGoogleGenerativeAI
from langgraph.graph import END, START, StateGraph
from langgraph.graph.message import add_messages
from langgraph.prebuilt import ToolNode
from typing_extensions import TypedDict

from prompts import SYSTEM_TEMPLATE, SQL_SECTION_SQLITE, SQL_SECTION_BIGQUERY

load_dotenv()


# ---------------------------------------------------------------------------
# Estado del grafo
# ---------------------------------------------------------------------------
class AgentState(TypedDict):
    messages: Annotated[list, add_messages]


# ---------------------------------------------------------------------------
# LLM
# ---------------------------------------------------------------------------
def _get_api_key() -> str:
    key = os.getenv("GOOGLE_API_KEY")
    if key:
        return key
    try:
        import streamlit as st
        key = st.secrets.get("GOOGLE_API_KEY", "")
        if key:
            return key
    except Exception:
        pass
    raise EnvironmentError(
        "GOOGLE_API_KEY no encontrada. Configurala en .env o en Railway."
    )


def _get_llm():
    return ChatGoogleGenerativeAI(
        model="gemini-3-flash-preview",
        temperature=0,
        google_api_key=_get_api_key(),
    )


# ---------------------------------------------------------------------------
# Sistema de chat
# ---------------------------------------------------------------------------
class ChatSystem:
    """Orquesta la conversación sobre los datos cargados."""

    def __init__(self):
        self.schema: str = ""
        self.small_data: Optional[str] = None  # CSV si el dataset es pequeño
        self.is_small: bool = False
        self.source_type: str = ""             # "sqlite" | "bigquery"
        self.bq_client = None
        self.bq_table: str = ""

    # --- Setup ---

    def setup_sqlite(self, schema: str, small_data: Optional[str]):
        self.schema = schema
        self.small_data = small_data
        self.is_small = small_data is not None
        self.source_type = "sqlite"
        self.bq_client = None

    def setup_bigquery(
        self,
        schema: str,
        small_data: Optional[str],
        client,
        table_full: str,
    ):
        self.schema = schema
        self.small_data = small_data
        self.is_small = small_data is not None
        self.source_type = "bigquery"
        self.bq_client = client
        self.bq_table = table_full

    # --- Chat público ---

    def chat(self, message: str, history: list[dict]) -> str:
        """Procesa un mensaje y devuelve la respuesta."""
        if not self.schema:
            return "Por favor, primero cargá un archivo o conectá a BigQuery."

        if self.is_small:
            return self._chat_direct(message, history)
        return self._chat_sql(message, history)

    # --- Modo directo (dataset pequeño en contexto) ---

    def _chat_direct(self, message: str, history: list[dict]) -> str:
        data_context = (
            f"Esquema:\n{self.schema}\n\n"
            f"Datos completos (CSV):\n{self.small_data}"
        )
        system = SystemMessage(
            content=SYSTEM_TEMPLATE.format(
                data_context=data_context,
                sql_section="",
            )
        )
        history_msgs = self._to_lc_messages(history)
        response = _get_llm().invoke(
            [system] + history_msgs + [HumanMessage(content=message)]
        )
        return response.content

    # --- Modo SQL (LangGraph agent loop) ---

    def _chat_sql(self, message: str, history: list[dict]) -> str:
        sql_section = (
            SQL_SECTION_BIGQUERY
            if self.source_type == "bigquery"
            else SQL_SECTION_SQLITE
        )
        data_context = f"Esquema de la base de datos:\n{self.schema}"
        system_content = SYSTEM_TEMPLATE.format(
            data_context=data_context,
            sql_section=sql_section,
        )

        # Capturamos referencias para el closure del tool
        source_type = self.source_type
        bq_client = self.bq_client

        @tool
        def execute_sql(query: str) -> str:
            """Ejecutá una consulta SQL SELECT y devolvé los resultados como JSON.

            Args:
                query: sentencia SELECT.
            """
            upper = query.strip().upper()
            if any(
                upper.startswith(kw)
                for kw in ("INSERT", "UPDATE", "DELETE", "DROP", "ALTER", "CREATE")
            ):
                return json.dumps({"error": "Solo se permiten consultas SELECT."})

            if source_type == "bigquery":
                from db import run_bigquery_query
                result = run_bigquery_query(bq_client, query)
            else:
                from db import run_sqlite_query
                result = run_sqlite_query(query)

            if result["success"]:
                if "columns" in result:
                    return json.dumps({
                        "columns": result["columns"],
                        "rows": result["rows"][:100],
                        "total_rows": result["row_count"],
                    })
                return json.dumps({"message": result.get("message", "OK")})
            return json.dumps({"error": result["error"]})

        tools = [execute_sql]
        system = SystemMessage(content=system_content)
        history_msgs = self._to_lc_messages(history)

        def agent_node(state: AgentState) -> dict:
            llm = _get_llm().bind_tools(tools)
            response = llm.invoke([system] + state["messages"])
            return {"messages": [response]}

        def router(state: AgentState) -> str:
            last = state["messages"][-1]
            if hasattr(last, "tool_calls") and last.tool_calls:
                return "tools"
            return END

        g = StateGraph(AgentState)
        g.add_node("agent", agent_node)
        g.add_node("tools", ToolNode(tools))
        g.add_edge(START, "agent")
        g.add_conditional_edges("agent", router)
        g.add_edge("tools", "agent")
        graph = g.compile()

        all_messages = history_msgs + [HumanMessage(content=message)]
        result = graph.invoke({"messages": all_messages})

        for msg in reversed(result["messages"]):
            if isinstance(msg, AIMessage) and not getattr(msg, "tool_calls", None):
                return msg.content

        return "No se pudo generar una respuesta."

    # --- Utils ---

    @staticmethod
    def _to_lc_messages(history: list[dict]) -> list:
        msgs = []
        for m in history:
            if m["role"] == "user":
                msgs.append(HumanMessage(content=m["content"]))
            elif m["role"] == "assistant":
                msgs.append(AIMessage(content=m["content"]))
        return msgs
