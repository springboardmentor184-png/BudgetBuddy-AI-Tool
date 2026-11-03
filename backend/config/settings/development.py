
import os

from .base import *

DEBUG = os.getenv("DJANGO_DEBUG", "True").lower() == "true"

CORS_ALLOWED_ORIGINS = list(dict.fromkeys([
    *CORS_ALLOWED_ORIGINS,
    "http://localhost:5173",
    "http://127.0.0.1:5173",
]))
