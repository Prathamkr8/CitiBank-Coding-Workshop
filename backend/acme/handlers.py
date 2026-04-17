"""All route handlers for the ACME performance platform."""

from datetime import date

import auth
import db
from responses import bad_request, conflict, created, no_content, not_found, ok
from validators import (
    ATTRITION_RISKS,
    EMPLOYEE_STATUSES,
    PLAN_STATUSES,
    REVIEW_STATUSES,
    ROLES,
    TRAINING_STATUSES,
    ValidationError,
    require,
    validate_date,
    validate_email,
    validate_enum,
    validate_int_range,
    validate_password,
)


# ---------------------------------------------------------------------------
# Auth
# ---------------------------------------------------------------------------

def health(ctx):
    return ok({"status": "ok", "service": "acme-performance-api"})


def login(ctx):
    body = ctx["body"] or {}
    require(body, ["email", "password"])
    email = validate_email(body["email"])
    user = db.query(
        "SELECT id, email, password_hash, role, employee_id FROM users WHERE email = %s",
        (email,),
        fetchone=True,
    )
    if not user or not auth.verify_password(body["password"], user["password_hash"]):
        raise ValidationError("Invalid email or password", field="email")
    token = auth.issue_token(user)
    return ok({
        "token": token,
        "user": {
            "id": user["id"],
            "email": user["email"],
            "role": user["role"],
            "employee_id": user["employee_id"],
        },
    })


def register(ctx):
    body = ctx["body"] or {}
    require(body, ["email", "password", "first_name", "last_name", "department", "position"])
    email = validate_email(body["email"])
    validate_password(body["password"])
    role = validate_enum(body.get("role", "employee"), ROLES, "role")
    hire_date = validate_date(body.get("hire_date", date.today().isoformat()), "hire_date")

    existing = db.query("SELECT id FROM users WHERE email = %s", (email,), fetchone=True)
    if existing:
        return conflict("An account with that email already exists")

    employee = db.execute(
        """
        INSERT INTO employees (first_name, last_name, email, department, position, hire_date)
        VALUES (%s, %s, %s, %s, %s, %s)
        RETURNING id, first_name, last_name, email, department, position, hire_date, status
        """,
        (
            body["first_name"].strip(),
            body["last_name"].strip(),
            email,
            body["department"].strip(),
            body["position"].strip(),
            hire_date,
        ),
        returning=True,
    )
    user = db.execute(
        """
        INSERT INTO users (email, password_hash, role, employee_id)
        VALUES (%s, %s, %s, %s)
        RETURNING id, email, role, employee_id
        """,
        (email, auth.hash_password(body["password"]), role, employee["id"]),
        returning=True,
    )
    token = auth.issue_token(user)
    return created({"token": token, "user": user, "employee": employee})


def me(ctx):
    user = ctx["user"]
    record = db.query(
        """
        SELECT u.id, u.email, u.role, u.employee_id,
               e.first_name, e.last_name, e.department, e.position, e.hire_date, e.status
        FROM users u
        LEFT JOIN employees e ON e.id = u.employee_id
        WHERE u.id = %s
        """,
        (int(user["sub"]),),
        fetchone=True,
    )
    if not record:
        raise LookupError("User not found")
    return ok(record)


# ---------------------------------------------------------------------------
# Scope helpers
# ---------------------------------------------------------------------------

def _scope_employee_ids(user):
    """Return a list of employee ids the user is allowed to see, or None for unrestricted."""
    role = user.get("role")
    if role in ("admin", "manager"):
        if role == "manager":
            # Managers see themselves plus direct reports
            me_id = user.get("employee_id")
            if not me_id:
                return []
            rows = db.query(
                "SELECT id FROM employees WHERE id = %s OR manager_id = %s",
                (me_id, me_id),
            )
            return [r["id"] for r in rows]
        return None
    eid = user.get("employee_id")
    return [eid] if eid else []


def _can_access_employee(user, employee_id):
    scope = _scope_employee_ids(user)
    return scope is None or employee_id in scope


# ---------------------------------------------------------------------------
# Dashboard
# ---------------------------------------------------------------------------

def _scope_where(column, scope):
    """Return (sql_fragment, params) for restricting column to `scope` ids.
    sql_fragment is always usable inside a WHERE chain (empty when unrestricted)."""
    if scope is None:
        return "", []
    if not scope:
        return f"{column} IN (NULL)", []
    placeholders = ",".join(["%s"] * len(scope))
    return f"{column} IN ({placeholders})", list(scope)


def dashboard_summary(ctx):
    scope = _scope_employee_ids(ctx["user"])
    emp_where, emp_params = _scope_where("id", scope)
    rev_where, rev_params = _scope_where("employee_id", scope)

    def _where(clause):
        return f"WHERE {clause}" if clause else ""

    def _and(base, clause):
        return f"{base} AND {clause}" if clause else base

    total_employees = db.query(
        f"SELECT COUNT(*)::int AS n FROM employees {_where(emp_where)}",
        tuple(emp_params),
        fetchone=True,
    )["n"]

    avg_row = db.query(
        f"""
        SELECT COALESCE(AVG(overall_rating), 0)::float AS avg_rating,
               COUNT(*)::int AS review_count
        FROM performance_reviews {_where(rev_where)}
        """,
        tuple(rev_params),
        fetchone=True,
    )

    high_potential = db.query(
        f"""
        SELECT COUNT(DISTINCT employee_id)::int AS n
        FROM performance_reviews
        {_where(_and('promotion_ready = TRUE', rev_where))}
        """,
        tuple(rev_params),
        fetchone=True,
    )["n"]

    attrition_rows = db.query(
        f"""
        SELECT attrition_risk, COUNT(*)::int AS n
        FROM employees {_where(emp_where)}
        GROUP BY attrition_risk
        """,
        tuple(emp_params),
    )

    rating_dist = db.query(
        f"""
        SELECT overall_rating AS rating, COUNT(*)::int AS n
        FROM performance_reviews {_where(rev_where)}
        GROUP BY overall_rating
        ORDER BY overall_rating
        """,
        tuple(rev_params),
    )

    dept_rows = db.query(
        f"""
        SELECT department, COUNT(*)::int AS headcount
        FROM employees {_where(emp_where)}
        GROUP BY department
        ORDER BY department
        """,
        tuple(emp_params),
    )

    training_completed = db.query(
        f"""
        SELECT COUNT(*)::int AS n
        FROM training_records
        {_where(_and("status = 'completed'", rev_where))}
        """,
        tuple(rev_params),
        fetchone=True,
    )["n"]

    open_plans = db.query(
        f"""
        SELECT COUNT(*)::int AS n
        FROM development_plans
        {_where(_and("status IN ('not_started', 'in_progress')", rev_where))}
        """,
        tuple(rev_params),
        fetchone=True,
    )["n"]

    return ok({
        "total_employees": total_employees,
        "average_rating": round(avg_row["avg_rating"], 2),
        "review_count": avg_row["review_count"],
        "high_potential": high_potential,
        "training_completed": training_completed,
        "open_plans": open_plans,
        "attrition_breakdown": {row["attrition_risk"]: row["n"] for row in attrition_rows},
        "rating_distribution": rating_dist,
        "department_headcount": dept_rows,
    })


# ---------------------------------------------------------------------------
# Employees
# ---------------------------------------------------------------------------

def list_employees(ctx):
    scope = _scope_employee_ids(ctx["user"])
    q = ctx["query"].get("q", "").strip()
    department = ctx["query"].get("department", "").strip()
    status = ctx["query"].get("status", "").strip()

    where = []
    params = []
    if scope is not None:
        if not scope:
            return ok([])
        where.append("id IN (" + ",".join(["%s"] * len(scope)) + ")")
        params.extend(scope)
    if q:
        where.append("(first_name ILIKE %s OR last_name ILIKE %s OR email ILIKE %s OR position ILIKE %s)")
        term = f"%{q}%"
        params.extend([term, term, term, term])
    if department:
        where.append("department = %s")
        params.append(department)
    if status:
        validate_enum(status, EMPLOYEE_STATUSES, "status")
        where.append("status = %s")
        params.append(status)

    sql = "SELECT * FROM employees"
    if where:
        sql += " WHERE " + " AND ".join(where)
    sql += " ORDER BY first_name, last_name"
    rows = db.query(sql, tuple(params))
    return ok(rows)


def get_employee(ctx):
    eid = int(ctx["params"]["eid"])
    if not _can_access_employee(ctx["user"], eid):
        raise PermissionError("You cannot view this employee")
    row = db.query("SELECT * FROM employees WHERE id = %s", (eid,), fetchone=True)
    if not row:
        raise LookupError("Employee not found")
    return ok(row)


def create_employee(ctx):
    body = ctx["body"]
    require(body, ["first_name", "last_name", "email", "department", "position", "hire_date"])
    email = validate_email(body["email"])
    hire_date = validate_date(body["hire_date"], "hire_date")
    status = validate_enum(body.get("status", "active"), EMPLOYEE_STATUSES, "status")
    attrition = validate_enum(body.get("attrition_risk", "low"), ATTRITION_RISKS, "attrition_risk")
    manager_id = body.get("manager_id")
    if manager_id is not None:
        manager_id = int(manager_id)

    try:
        row = db.execute(
            """
            INSERT INTO employees (first_name, last_name, email, department, position, hire_date,
                                   manager_id, status, attrition_risk)
            VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)
            RETURNING *
            """,
            (
                body["first_name"].strip(),
                body["last_name"].strip(),
                email,
                body["department"].strip(),
                body["position"].strip(),
                hire_date,
                manager_id,
                status,
                attrition,
            ),
            returning=True,
        )
    except Exception as e:
        if "unique" in str(e).lower() or "duplicate" in str(e).lower():
            return conflict("Email already in use")
        raise
    return created(row)


def update_employee(ctx):
    eid = int(ctx["params"]["eid"])
    existing = db.query("SELECT * FROM employees WHERE id = %s", (eid,), fetchone=True)
    if not existing:
        raise LookupError("Employee not found")

    body = ctx["body"]
    updates = {}
    for field in ("first_name", "last_name", "department", "position"):
        if field in body and body[field] is not None:
            updates[field] = body[field].strip()
    if "email" in body and body["email"]:
        updates["email"] = validate_email(body["email"])
    if "hire_date" in body and body["hire_date"]:
        updates["hire_date"] = validate_date(body["hire_date"], "hire_date")
    if "status" in body and body["status"]:
        updates["status"] = validate_enum(body["status"], EMPLOYEE_STATUSES, "status")
    if "attrition_risk" in body and body["attrition_risk"]:
        updates["attrition_risk"] = validate_enum(body["attrition_risk"], ATTRITION_RISKS, "attrition_risk")
    if "manager_id" in body:
        updates["manager_id"] = int(body["manager_id"]) if body["manager_id"] else None

    if not updates:
        return bad_request("No fields to update")

    sets = ", ".join(f"{k} = %s" for k in updates.keys())
    params = list(updates.values()) + [eid]
    row = db.execute(
        f"UPDATE employees SET {sets} WHERE id = %s RETURNING *",
        tuple(params),
        returning=True,
    )
    return ok(row)


def delete_employee(ctx):
    eid = int(ctx["params"]["eid"])
    n = db.execute("DELETE FROM employees WHERE id = %s", (eid,))
    if not n:
        raise LookupError("Employee not found")
    return no_content()


# ---------------------------------------------------------------------------
# Competencies
# ---------------------------------------------------------------------------

def list_competencies(ctx):
    q = ctx["query"].get("q", "").strip()
    category = ctx["query"].get("category", "").strip()
    where, params = [], []
    if q:
        where.append("(name ILIKE %s OR description ILIKE %s)")
        params.extend([f"%{q}%", f"%{q}%"])
    if category:
        where.append("category = %s")
        params.append(category)
    sql = "SELECT * FROM competencies"
    if where:
        sql += " WHERE " + " AND ".join(where)
    sql += " ORDER BY category, name"
    return ok(db.query(sql, tuple(params)))


def create_competency(ctx):
    body = ctx["body"]
    require(body, ["name", "category"])
    try:
        row = db.execute(
            """
            INSERT INTO competencies (name, category, description)
            VALUES (%s, %s, %s)
            RETURNING *
            """,
            (body["name"].strip(), body["category"].strip(), (body.get("description") or "").strip() or None),
            returning=True,
        )
    except Exception as e:
        if "unique" in str(e).lower() or "duplicate" in str(e).lower():
            return conflict("Competency with that name exists")
        raise
    return created(row)


def update_competency(ctx):
    cid = int(ctx["params"]["cid"])
    body = ctx["body"]
    existing = db.query("SELECT * FROM competencies WHERE id = %s", (cid,), fetchone=True)
    if not existing:
        raise LookupError("Competency not found")
    updates = {}
    for field in ("name", "category", "description"):
        if field in body and body[field] is not None:
            updates[field] = body[field].strip() or None
    if not updates:
        return bad_request("No fields to update")
    sets = ", ".join(f"{k} = %s" for k in updates)
    params = list(updates.values()) + [cid]
    row = db.execute(
        f"UPDATE competencies SET {sets} WHERE id = %s RETURNING *",
        tuple(params),
        returning=True,
    )
    return ok(row)


def delete_competency(ctx):
    cid = int(ctx["params"]["cid"])
    n = db.execute("DELETE FROM competencies WHERE id = %s", (cid,))
    if not n:
        raise LookupError("Competency not found")
    return no_content()


def list_employee_competencies(ctx):
    eid = int(ctx["params"]["eid"])
    if not _can_access_employee(ctx["user"], eid):
        raise PermissionError("Not allowed")
    rows = db.query(
        """
        SELECT ec.id, ec.employee_id, ec.competency_id, ec.current_level, ec.target_level,
               ec.last_assessed, c.name, c.category, c.description
        FROM employee_competencies ec
        JOIN competencies c ON c.id = ec.competency_id
        WHERE ec.employee_id = %s
        ORDER BY c.category, c.name
        """,
        (eid,),
    )
    return ok(rows)


def upsert_employee_competency(ctx):
    eid = int(ctx["params"]["eid"])
    body = ctx["body"]
    require(body, ["competency_id", "current_level", "target_level"])
    competency_id = int(body["competency_id"])
    current_level = validate_int_range(body["current_level"], 1, 5, "current_level")
    target_level = validate_int_range(body["target_level"], 1, 5, "target_level")
    row = db.execute(
        """
        INSERT INTO employee_competencies (employee_id, competency_id, current_level, target_level, last_assessed)
        VALUES (%s, %s, %s, %s, CURRENT_DATE)
        ON CONFLICT (employee_id, competency_id) DO UPDATE
          SET current_level = EXCLUDED.current_level,
              target_level = EXCLUDED.target_level,
              last_assessed = EXCLUDED.last_assessed
        RETURNING *
        """,
        (eid, competency_id, current_level, target_level),
        returning=True,
    )
    return created(row)


def delete_employee_competency(ctx):
    ecid = int(ctx["params"]["ecid"])
    n = db.execute("DELETE FROM employee_competencies WHERE id = %s", (ecid,))
    if not n:
        raise LookupError("Record not found")
    return no_content()


def skill_gaps(ctx):
    scope = _scope_employee_ids(ctx["user"])
    where, params = [], []
    if scope is not None:
        if not scope:
            return ok([])
        where.append("ec.employee_id IN (" + ",".join(["%s"] * len(scope)) + ")")
        params.extend(scope)
    where.append("ec.target_level > ec.current_level")
    sql = """
        SELECT ec.id, ec.employee_id, e.first_name, e.last_name, e.department,
               c.id AS competency_id, c.name AS competency, c.category,
               ec.current_level, ec.target_level,
               (ec.target_level - ec.current_level) AS gap
        FROM employee_competencies ec
        JOIN employees e ON e.id = ec.employee_id
        JOIN competencies c ON c.id = ec.competency_id
        WHERE """ + " AND ".join(where) + """
        ORDER BY gap DESC, e.last_name, c.name
    """
    return ok(db.query(sql, tuple(params)))


# ---------------------------------------------------------------------------
# Performance Reviews
# ---------------------------------------------------------------------------

def list_reviews(ctx):
    scope = _scope_employee_ids(ctx["user"])
    where, params = [], []
    if scope is not None:
        if not scope:
            return ok([])
        where.append("r.employee_id IN (" + ",".join(["%s"] * len(scope)) + ")")
        params.extend(scope)
    employee_id = ctx["query"].get("employee_id")
    if employee_id:
        where.append("r.employee_id = %s")
        params.append(int(employee_id))
    status = ctx["query"].get("status")
    if status:
        validate_enum(status, REVIEW_STATUSES, "status")
        where.append("r.status = %s")
        params.append(status)
    sql = """
        SELECT r.*, e.first_name, e.last_name, e.department,
               rv.first_name AS reviewer_first_name, rv.last_name AS reviewer_last_name
        FROM performance_reviews r
        JOIN employees e ON e.id = r.employee_id
        LEFT JOIN employees rv ON rv.id = r.reviewer_id
    """
    if where:
        sql += " WHERE " + " AND ".join(where)
    sql += " ORDER BY r.review_date DESC, r.id DESC"
    return ok(db.query(sql, tuple(params)))


def get_review(ctx):
    rid = int(ctx["params"]["rid"])
    row = db.query(
        """
        SELECT r.*, e.first_name, e.last_name, e.department
        FROM performance_reviews r
        JOIN employees e ON e.id = r.employee_id
        WHERE r.id = %s
        """,
        (rid,),
        fetchone=True,
    )
    if not row:
        raise LookupError("Review not found")
    if not _can_access_employee(ctx["user"], row["employee_id"]):
        raise PermissionError("Not allowed")
    return ok(row)


def create_review(ctx):
    body = ctx["body"]
    require(body, ["employee_id", "review_period", "overall_rating"])
    employee_id = int(body["employee_id"])
    rating = validate_int_range(body["overall_rating"], 1, 5, "overall_rating")
    status = validate_enum(body.get("status", "draft"), REVIEW_STATUSES, "status")
    review_date = validate_date(body.get("review_date", date.today().isoformat()), "review_date")
    reviewer_id = body.get("reviewer_id")
    if reviewer_id is not None:
        reviewer_id = int(reviewer_id)
    row = db.execute(
        """
        INSERT INTO performance_reviews
            (employee_id, reviewer_id, review_period, overall_rating, strengths,
             areas_for_improvement, comments, promotion_ready, review_date, status)
        VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
        RETURNING *
        """,
        (
            employee_id,
            reviewer_id,
            body["review_period"].strip(),
            rating,
            (body.get("strengths") or "").strip() or None,
            (body.get("areas_for_improvement") or "").strip() or None,
            (body.get("comments") or "").strip() or None,
            bool(body.get("promotion_ready", False)),
            review_date,
            status,
        ),
        returning=True,
    )
    return created(row)


def update_review(ctx):
    rid = int(ctx["params"]["rid"])
    existing = db.query("SELECT * FROM performance_reviews WHERE id = %s", (rid,), fetchone=True)
    if not existing:
        raise LookupError("Review not found")
    body = ctx["body"]
    updates = {}
    if "review_period" in body and body["review_period"]:
        updates["review_period"] = body["review_period"].strip()
    if "overall_rating" in body and body["overall_rating"] is not None:
        updates["overall_rating"] = validate_int_range(body["overall_rating"], 1, 5, "overall_rating")
    if "status" in body and body["status"]:
        updates["status"] = validate_enum(body["status"], REVIEW_STATUSES, "status")
    if "review_date" in body and body["review_date"]:
        updates["review_date"] = validate_date(body["review_date"], "review_date")
    if "reviewer_id" in body:
        updates["reviewer_id"] = int(body["reviewer_id"]) if body["reviewer_id"] else None
    if "promotion_ready" in body:
        updates["promotion_ready"] = bool(body["promotion_ready"])
    for field in ("strengths", "areas_for_improvement", "comments"):
        if field in body:
            val = (body[field] or "").strip()
            updates[field] = val or None
    if not updates:
        return bad_request("No fields to update")
    sets = ", ".join(f"{k} = %s" for k in updates)
    params = list(updates.values()) + [rid]
    row = db.execute(
        f"UPDATE performance_reviews SET {sets} WHERE id = %s RETURNING *",
        tuple(params),
        returning=True,
    )
    return ok(row)


def delete_review(ctx):
    rid = int(ctx["params"]["rid"])
    n = db.execute("DELETE FROM performance_reviews WHERE id = %s", (rid,))
    if not n:
        raise LookupError("Review not found")
    return no_content()


# ---------------------------------------------------------------------------
# Development Plans
# ---------------------------------------------------------------------------

def list_plans(ctx):
    scope = _scope_employee_ids(ctx["user"])
    where, params = [], []
    if scope is not None:
        if not scope:
            return ok([])
        where.append("p.employee_id IN (" + ",".join(["%s"] * len(scope)) + ")")
        params.extend(scope)
    status = ctx["query"].get("status")
    if status:
        validate_enum(status, PLAN_STATUSES, "status")
        where.append("p.status = %s")
        params.append(status)
    employee_id = ctx["query"].get("employee_id")
    if employee_id:
        where.append("p.employee_id = %s")
        params.append(int(employee_id))
    sql = """
        SELECT p.*, e.first_name, e.last_name, e.department
        FROM development_plans p
        JOIN employees e ON e.id = p.employee_id
    """
    if where:
        sql += " WHERE " + " AND ".join(where)
    sql += " ORDER BY p.target_date NULLS LAST, p.id DESC"
    return ok(db.query(sql, tuple(params)))


def get_plan(ctx):
    pid = int(ctx["params"]["pid"])
    row = db.query("SELECT * FROM development_plans WHERE id = %s", (pid,), fetchone=True)
    if not row:
        raise LookupError("Plan not found")
    if not _can_access_employee(ctx["user"], row["employee_id"]):
        raise PermissionError("Not allowed")
    return ok(row)


def create_plan(ctx):
    body = ctx["body"]
    require(body, ["employee_id", "title"])
    employee_id = int(body["employee_id"])
    user = ctx["user"]
    if user.get("role") == "employee" and user.get("employee_id") != employee_id:
        raise PermissionError("Employees may only create plans for themselves")
    status = validate_enum(body.get("status", "not_started"), PLAN_STATUSES, "status")
    progress = validate_int_range(body.get("progress", 0), 0, 100, "progress")
    target_date = validate_date(body["target_date"], "target_date") if body.get("target_date") else None
    row = db.execute(
        """
        INSERT INTO development_plans (employee_id, title, description, goals, target_date, progress, status)
        VALUES (%s, %s, %s, %s, %s, %s, %s)
        RETURNING *
        """,
        (
            employee_id,
            body["title"].strip(),
            (body.get("description") or "").strip() or None,
            (body.get("goals") or "").strip() or None,
            target_date,
            progress,
            status,
        ),
        returning=True,
    )
    return created(row)


def update_plan(ctx):
    pid = int(ctx["params"]["pid"])
    existing = db.query("SELECT * FROM development_plans WHERE id = %s", (pid,), fetchone=True)
    if not existing:
        raise LookupError("Plan not found")
    user = ctx["user"]
    if not _can_access_employee(user, existing["employee_id"]):
        raise PermissionError("Not allowed")
    body = ctx["body"]
    updates = {}
    for field in ("title", "description", "goals"):
        if field in body:
            val = (body[field] or "").strip() if body[field] is not None else None
            updates[field] = val or None
    if "target_date" in body:
        updates["target_date"] = validate_date(body["target_date"], "target_date") if body["target_date"] else None
    if "progress" in body and body["progress"] is not None:
        updates["progress"] = validate_int_range(body["progress"], 0, 100, "progress")
    if "status" in body and body["status"]:
        updates["status"] = validate_enum(body["status"], PLAN_STATUSES, "status")
    if not updates:
        return bad_request("No fields to update")
    sets = ", ".join(f"{k} = %s" for k in updates)
    params = list(updates.values()) + [pid]
    row = db.execute(
        f"UPDATE development_plans SET {sets} WHERE id = %s RETURNING *",
        tuple(params),
        returning=True,
    )
    return ok(row)


def delete_plan(ctx):
    pid = int(ctx["params"]["pid"])
    n = db.execute("DELETE FROM development_plans WHERE id = %s", (pid,))
    if not n:
        raise LookupError("Plan not found")
    return no_content()


# ---------------------------------------------------------------------------
# Training Records
# ---------------------------------------------------------------------------

def list_training(ctx):
    scope = _scope_employee_ids(ctx["user"])
    where, params = [], []
    if scope is not None:
        if not scope:
            return ok([])
        where.append("t.employee_id IN (" + ",".join(["%s"] * len(scope)) + ")")
        params.extend(scope)
    status = ctx["query"].get("status")
    if status:
        validate_enum(status, TRAINING_STATUSES, "status")
        where.append("t.status = %s")
        params.append(status)
    employee_id = ctx["query"].get("employee_id")
    if employee_id:
        where.append("t.employee_id = %s")
        params.append(int(employee_id))
    q = ctx["query"].get("q")
    if q:
        where.append("(t.training_name ILIKE %s OR t.provider ILIKE %s OR t.category ILIKE %s)")
        params.extend([f"%{q}%", f"%{q}%", f"%{q}%"])
    sql = """
        SELECT t.*, e.first_name, e.last_name, e.department
        FROM training_records t
        JOIN employees e ON e.id = t.employee_id
    """
    if where:
        sql += " WHERE " + " AND ".join(where)
    sql += " ORDER BY t.completion_date DESC NULLS LAST, t.id DESC"
    return ok(db.query(sql, tuple(params)))


def get_training(ctx):
    tid = int(ctx["params"]["tid"])
    row = db.query("SELECT * FROM training_records WHERE id = %s", (tid,), fetchone=True)
    if not row:
        raise LookupError("Training record not found")
    if not _can_access_employee(ctx["user"], row["employee_id"]):
        raise PermissionError("Not allowed")
    return ok(row)


def create_training(ctx):
    body = ctx["body"]
    require(body, ["employee_id", "training_name"])
    user = ctx["user"]
    employee_id = int(body["employee_id"])
    if user.get("role") == "employee" and user.get("employee_id") != employee_id:
        raise PermissionError("Employees may only add training for themselves")
    status = validate_enum(body.get("status", "enrolled"), TRAINING_STATUSES, "status")
    completion_date = (
        validate_date(body["completion_date"], "completion_date") if body.get("completion_date") else None
    )
    hours = body.get("hours")
    if hours not in (None, ""):
        try:
            hours = float(hours)
        except ValueError:
            raise ValidationError("hours must be numeric", field="hours")
    else:
        hours = None
    row = db.execute(
        """
        INSERT INTO training_records
            (employee_id, training_name, provider, category, completion_date, status, certification, hours)
        VALUES (%s, %s, %s, %s, %s, %s, %s, %s)
        RETURNING *
        """,
        (
            employee_id,
            body["training_name"].strip(),
            (body.get("provider") or "").strip() or None,
            (body.get("category") or "").strip() or None,
            completion_date,
            status,
            (body.get("certification") or "").strip() or None,
            hours,
        ),
        returning=True,
    )
    return created(row)


def update_training(ctx):
    tid = int(ctx["params"]["tid"])
    existing = db.query("SELECT * FROM training_records WHERE id = %s", (tid,), fetchone=True)
    if not existing:
        raise LookupError("Training record not found")
    if not _can_access_employee(ctx["user"], existing["employee_id"]):
        raise PermissionError("Not allowed")
    body = ctx["body"]
    updates = {}
    for field in ("training_name", "provider", "category", "certification"):
        if field in body:
            val = (body[field] or "").strip() if body[field] is not None else None
            updates[field] = val or None
    if "completion_date" in body:
        updates["completion_date"] = (
            validate_date(body["completion_date"], "completion_date") if body["completion_date"] else None
        )
    if "status" in body and body["status"]:
        updates["status"] = validate_enum(body["status"], TRAINING_STATUSES, "status")
    if "hours" in body:
        try:
            updates["hours"] = float(body["hours"]) if body["hours"] not in (None, "") else None
        except ValueError:
            raise ValidationError("hours must be numeric", field="hours")
    if not updates:
        return bad_request("No fields to update")
    sets = ", ".join(f"{k} = %s" for k in updates)
    params = list(updates.values()) + [tid]
    row = db.execute(
        f"UPDATE training_records SET {sets} WHERE id = %s RETURNING *",
        tuple(params),
        returning=True,
    )
    return ok(row)


def delete_training(ctx):
    tid = int(ctx["params"]["tid"])
    n = db.execute("DELETE FROM training_records WHERE id = %s", (tid,))
    if not n:
        raise LookupError("Training record not found")
    return no_content()
