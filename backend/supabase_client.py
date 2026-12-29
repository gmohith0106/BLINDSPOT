import os
from typing import Optional

try:
    from supabase import Client, create_client
except ImportError:
    Client = None
    create_client = None


def is_supabase_enabled() -> bool:
    url = os.environ.get("SUPABASE_URL", "").strip()
    key = os.environ.get("SUPABASE_KEY", "").strip()
    return bool(url and key and create_client is not None and "your_" not in url)


def get_supabase() -> Optional["Client"]:
    if not is_supabase_enabled():
        return None
    url = os.environ.get("SUPABASE_URL", "").strip()
    key = os.environ.get("SUPABASE_KEY", "").strip()
    return create_client(url, key)
