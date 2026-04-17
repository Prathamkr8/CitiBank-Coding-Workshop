"""PostgreSQL connection pool and schema initialization."""

import logging
import os
import threading
import psycopg
from psycopg_pool import ConnectionPool

logger = logging.getLogger()

PG_CONFIG = (
    f"host={os.getenv('POSTGRES_HOST', 'localhost')} "
    f"port={os.getenv('POSTGRES_PORT', '5432')} "
    f"user={os.getenv('POSTGRES_USER', 'test')} "
    f"password={os.getenv('POSTGRES_PASS', 'test')} "
    f"dbname={os.getenv('POSTGRES_NAME', 'test')} "
    f"connect_timeout=15"
)

_pool = None
_schema_ready = False
_pool_lock = threading.Lock()    # guards pool creation only
_schema_lock = threading.Lock()  # guards schema init only


def get_pool():
    global _pool
    if _pool is None:
        with _pool_lock:
            if _pool is None:
                _pool = ConnectionPool(conninfo=PG_CONFIG, min_size=1, max_size=4, timeout=30)
    return _pool


SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('admin', 'manager', 'employee')),
    employee_id INTEGER,
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS employees (
    id SERIAL PRIMARY KEY,
    first_name TEXT NOT NULL,
    last_name TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    department TEXT NOT NULL,
    position TEXT NOT NULL,
    manager_id INTEGER REFERENCES employees(id) ON DELETE SET NULL,
    hire_date DATE NOT NULL,
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'on_leave', 'terminated')),
    attrition_risk TEXT NOT NULL DEFAULT 'low' CHECK (attrition_risk IN ('low', 'medium', 'high')),
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS competencies (
    id SERIAL PRIMARY KEY,
    name TEXT UNIQUE NOT NULL,
    category TEXT NOT NULL,
    description TEXT,
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS employee_competencies (
    id SERIAL PRIMARY KEY,
    employee_id INTEGER NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
    competency_id INTEGER NOT NULL REFERENCES competencies(id) ON DELETE CASCADE,
    current_level INTEGER NOT NULL CHECK (current_level BETWEEN 1 AND 5),
    target_level INTEGER NOT NULL CHECK (target_level BETWEEN 1 AND 5),
    last_assessed DATE NOT NULL DEFAULT CURRENT_DATE,
    UNIQUE (employee_id, competency_id)
);

CREATE TABLE IF NOT EXISTS performance_reviews (
    id SERIAL PRIMARY KEY,
    employee_id INTEGER NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
    reviewer_id INTEGER REFERENCES employees(id) ON DELETE SET NULL,
    review_period TEXT NOT NULL,
    overall_rating INTEGER NOT NULL CHECK (overall_rating BETWEEN 1 AND 5),
    strengths TEXT,
    areas_for_improvement TEXT,
    comments TEXT,
    promotion_ready BOOLEAN NOT NULL DEFAULT FALSE,
    review_date DATE NOT NULL DEFAULT CURRENT_DATE,
    status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'submitted', 'completed')),
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS development_plans (
    id SERIAL PRIMARY KEY,
    employee_id INTEGER NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    description TEXT,
    goals TEXT,
    target_date DATE,
    progress INTEGER NOT NULL DEFAULT 0 CHECK (progress BETWEEN 0 AND 100),
    status TEXT NOT NULL DEFAULT 'not_started' CHECK (status IN ('not_started', 'in_progress', 'completed', 'on_hold')),
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS training_records (
    id SERIAL PRIMARY KEY,
    employee_id INTEGER NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
    training_name TEXT NOT NULL,
    provider TEXT,
    category TEXT,
    completion_date DATE,
    status TEXT NOT NULL DEFAULT 'enrolled' CHECK (status IN ('enrolled', 'in_progress', 'completed', 'cancelled')),
    certification TEXT,
    hours NUMERIC(5,2),
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
);
"""


def ensure_schema():
    """Create tables and seed baseline data on first call."""
    global _schema_ready
    if _schema_ready:
        return
    # Build the pool BEFORE acquiring _schema_lock to avoid deadlock
    # (get_pool uses its own _pool_lock)
    pool = get_pool()
    with _schema_lock:
        if _schema_ready:
            return
        with pool.connection() as conn:
            with conn.cursor() as cur:
                cur.execute(SCHEMA_SQL)
                cur.execute("SELECT COUNT(*) FROM users")
                user_count = cur.fetchone()[0]
            conn.commit()
        if user_count == 0:
            _seed_baseline(pool)
        _schema_ready = True
        logger.info("PostgreSQL schema ensured")


def _seed_baseline(pool):
    """Seed an initial admin user and a small set of competencies."""
    from auth import hash_password

    admin_hash = hash_password("Admin@123")
    with pool.connection() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                INSERT INTO employees (first_name, last_name, email, department, position, hire_date)
                VALUES ('System', 'Admin', 'admin@acme.com', 'HR', 'HR Director', CURRENT_DATE)
                ON CONFLICT (email) DO NOTHING
                RETURNING id
                """
            )
            row = cur.fetchone()
            admin_employee_id = row[0] if row else None
            if admin_employee_id is None:
                cur.execute("SELECT id FROM employees WHERE email = 'admin@acme.com'")
                admin_employee_id = cur.fetchone()[0]

            cur.execute(
                """
                INSERT INTO users (email, password_hash, role, employee_id)
                VALUES ('admin@acme.com', %s, 'admin', %s)
                ON CONFLICT (email) DO NOTHING
                """,
                (admin_hash, admin_employee_id),
            )

            for name, category, description in [
                ("Python", "Technical", "Python programming proficiency"),
                ("SQL", "Technical", "Relational database querying"),
                ("Communication", "Behavioural", "Verbal and written communication"),
                ("Leadership", "Behavioural", "Team leadership and mentoring"),
                ("Project Management", "Management", "Planning and delivery"),
                ("React", "Technical", "React.js frontend development"),
                ("Problem Solving", "Behavioural", "Analytical thinking"),
                ("Cloud (AWS)", "Technical", "AWS service knowledge"),
            ]:
                cur.execute(
                    "INSERT INTO competencies (name, category, description) "
                    "VALUES (%s, %s, %s) ON CONFLICT (name) DO NOTHING",
                    (name, category, description),
                )
        conn.commit()
    logger.info("Baseline seed completed")


def query(sql, params=None, fetchone=False):
    pool = get_pool()
    with pool.connection() as conn:
        with conn.cursor() as cur:
            cur.execute(sql, params or ())
            if cur.description is None:
                conn.commit()
                return None
            columns = [c.name for c in cur.description]
            if fetchone:
                row = cur.fetchone()
                conn.commit()
                return dict(zip(columns, row)) if row else None
            rows = cur.fetchall()
            conn.commit()
            return [dict(zip(columns, r)) for r in rows]


def execute(sql, params=None, returning=False):
    pool = get_pool()
    with pool.connection() as conn:
        with conn.cursor() as cur:
            cur.execute(sql, params or ())
            if returning and cur.description is not None:
                columns = [c.name for c in cur.description]
                row = cur.fetchone()
                conn.commit()
                return dict(zip(columns, row)) if row else None
            conn.commit()
            return cur.rowcount
