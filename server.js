require("dotenv").config();
const express = require("express");
const cors = require("cors");
const path = require("path");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const db = require("./db");

const app = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || "dev-secret-change-this";

app.use(
  cors({
    origin: true,
    methods: ["GET", "HEAD", "PUT", "PATCH", "POST", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  })
);
app.use((req, res, next) => {
  console.log(`REQ ${req.method} ${req.path}`);
  next();
});
app.use("/api", express.json());
app.use(express.static(path.join(__dirname, "public")));

const createToken = (user) =>
  jwt.sign({ id: user.id, email: user.email, name: user.name }, JWT_SECRET, {
    expiresIn: "7d",
  });

const requireAuth = (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith("Bearer ")) {
    return res.status(401).json({ message: "Unauthorized" });
  }

  const token = authHeader.split(" ")[1];
  try {
    req.user = jwt.verify(token, JWT_SECRET);
    return next();
  } catch {
    return res.status(401).json({ message: "Invalid or expired token" });
  }
};

const getProjectRole = async (projectId, userId) => {
  const row = await db.get(
    "SELECT role FROM project_members WHERE project_id = ? AND user_id = ?",
    [projectId, userId]
  );
  return row?.role || null;
};

const requireProjectMember = async (req, res, next) => {
  try {
    const projectId = Number(req.params.projectId || req.params.id);
    if (!projectId) return res.status(400).json({ message: "Invalid project id" });

    const role = await getProjectRole(projectId, req.user.id);
    if (!role) return res.status(403).json({ message: "Project access denied" });

    req.projectId = projectId;
    req.projectRole = role;
    next();
  } catch (err) {
    next(err);
  }
};

const requireProjectAdmin = (req, res, next) => {
  if (req.projectRole !== "admin") {
    return res.status(403).json({ message: "Admin access required" });
  }
  next();
};

app.post("/api/auth/signup", async (req, res) => {
  const { name, email, password } = req.body;
  if (!name || !email || !password) {
    return res.status(400).json({ message: "name, email, password are required" });
  }
  if (password.length < 6) {
    return res.status(400).json({ message: "Password must be at least 6 chars" });
  }

  const existing = await db.get(
    "SELECT id FROM users WHERE email = ?",
    [String(email).toLowerCase().trim()]
  );
  if (existing) return res.status(409).json({ message: "Email already exists" });

  const passwordHash = await bcrypt.hash(password, 10);
  const result = await db.run(
    "INSERT INTO users(name, email, password_hash) VALUES(?,?,?)",
    [name.trim(), String(email).toLowerCase().trim(), passwordHash]
  );

  const user = { id: result.insertId, name: name.trim(), email };
  return res.status(201).json({ token: createToken(user), user });
});

app.post("/api/auth/login", async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) {
    return res.status(400).json({ message: "email and password are required" });
  }

  const user = await db.get(
    "SELECT id, name, email, password_hash FROM users WHERE email = ?",
    [String(email).toLowerCase().trim()]
  );
  if (!user) return res.status(401).json({ message: "Invalid credentials" });

  const match = await bcrypt.compare(password, user.password_hash);
  if (!match) return res.status(401).json({ message: "Invalid credentials" });

  return res.json({
    token: createToken(user),
    user: { id: user.id, name: user.name, email: user.email },
  });
});

app.get("/api/auth/me", requireAuth, async (req, res) => {
  const user = await db.get(
    "SELECT id, name, email, created_at FROM users WHERE id = ?",
    [req.user.id]
  );
  if (!user) return res.status(404).json({ message: "User not found" });
  return res.json(user);
});

app.post("/api/projects", requireAuth, async (req, res) => {
  const { name, description = "" } = req.body;
  if (!name?.trim()) return res.status(400).json({ message: "Project name is required" });

  const projectId = await db.transaction(async (conn) => {
    const [projectResult] = await conn.execute(
      "INSERT INTO projects(name, description, created_by) VALUES(?,?,?)",
      [name.trim(), String(description).trim(), req.user.id]
    );

    await conn.execute(
      "INSERT INTO project_members(project_id, user_id, role) VALUES(?,?,?)",
      [projectResult.insertId, req.user.id, "admin"]
    );

    return projectResult.insertId;
  });

  const project = await db.get(
    "SELECT id, name, description, created_by, created_at FROM projects WHERE id = ?",
    [projectId]
  );
  return res.status(201).json(project);
});

app.get("/api/projects", requireAuth, async (req, res) => {
  const projects = await db.all(
    `SELECT p.id, p.name, p.description, p.created_at, pm.role
       FROM projects p
       JOIN project_members pm ON pm.project_id = p.id
       WHERE pm.user_id = ?
       ORDER BY p.created_at DESC`,
    [req.user.id]
  );
  return res.json(projects);
});

app.get(
  "/api/projects/:id/members",
  requireAuth,
  requireProjectMember,
  async (req, res) => {
    const members = await db.all(
      `SELECT pm.user_id as id, u.name, u.email, pm.role
       FROM project_members pm
       JOIN users u ON u.id = pm.user_id
       WHERE pm.project_id = ?
       ORDER BY pm.created_at ASC`,
      [req.projectId]
    );
    return res.json(members);
  }
);

app.post(
  "/api/projects/:id/members",
  requireAuth,
  requireProjectMember,
  requireProjectAdmin,
  async (req, res) => {
    const { userId, role } = req.body;
    if (!userId || !["admin", "member"].includes(role)) {
      return res.status(400).json({ message: "Valid userId and role are required" });
    }

    const user = await db.get("SELECT id FROM users WHERE id = ?", [Number(userId)]);
    if (!user) return res.status(404).json({ message: "User not found" });

    try {
      await db.run(
        "INSERT INTO project_members(project_id, user_id, role) VALUES(?,?,?)",
        [req.projectId, Number(userId), role]
      );
      return res.status(201).json({ message: "Member added" });
    } catch (err) {
      if (err && err.code === "ER_DUP_ENTRY") {
        return res.status(409).json({ message: "User already in project" });
      }
      throw err;
    }
  }
);

app.post(
  "/api/projects/:id/tasks",
  requireAuth,
  requireProjectMember,
  async (req, res) => {
    const { title, description = "", assigneeId = null, dueDate = null, status = "todo" } =
      req.body;

    if (!title?.trim()) return res.status(400).json({ message: "Task title is required" });
    if (!["todo", "in_progress", "done"].includes(status)) {
      return res.status(400).json({ message: "Invalid task status" });
    }

    if (assigneeId) {
      const assigneeRole = await getProjectRole(req.projectId, Number(assigneeId));
      if (!assigneeRole) return res.status(400).json({ message: "Assignee must be project member" });
    }

    const result = await db.run(
      `INSERT INTO tasks(project_id, title, description, status, assignee_id, due_date, created_by)
       VALUES(?,?,?,?,?,?,?)`,
      [
        req.projectId,
        title.trim(),
        String(description).trim(),
        status,
        assigneeId ? Number(assigneeId) : null,
        dueDate || null,
        req.user.id,
      ]
    );

    const task = await db.get("SELECT * FROM tasks WHERE id = ?", [result.insertId]);
    return res.status(201).json(task);
  }
);

app.get(
  "/api/projects/:id/tasks",
  requireAuth,
  requireProjectMember,
  async (req, res) => {
    const tasks = await db.all(
      `SELECT t.*, u.name as assignee_name
       FROM tasks t
       LEFT JOIN users u ON u.id = t.assignee_id
       WHERE t.project_id = ?
       ORDER BY t.created_at DESC`,
      [req.projectId]
    );
    return res.json(tasks);
  }
);

app.patch("/api/tasks/:id", requireAuth, async (req, res) => {
  const taskId = Number(req.params.id);
  if (!taskId) return res.status(400).json({ message: "Invalid task id" });

  const task = await db.get("SELECT * FROM tasks WHERE id = ?", [taskId]);
  if (!task) return res.status(404).json({ message: "Task not found" });

  const role = await getProjectRole(task.project_id, req.user.id);
  if (!role) return res.status(403).json({ message: "Project access denied" });

  const next = {
    title: req.body.title?.trim() || task.title,
    description:
      req.body.description !== undefined ? String(req.body.description).trim() : task.description,
    status: req.body.status || task.status,
    assignee_id: req.body.assigneeId !== undefined ? req.body.assigneeId : task.assignee_id,
    due_date: req.body.dueDate !== undefined ? req.body.dueDate : task.due_date,
  };

  if (!["todo", "in_progress", "done"].includes(next.status)) {
    return res.status(400).json({ message: "Invalid task status" });
  }

  if (next.assignee_id) {
    const assigneeRole = await getProjectRole(task.project_id, Number(next.assignee_id));
    if (!assigneeRole) return res.status(400).json({ message: "Assignee must be project member" });
  }

  await db.run(
    `UPDATE tasks SET title = ?, description = ?, status = ?, assignee_id = ?, due_date = ?
     WHERE id = ?`,
    [
      next.title,
      next.description,
      next.status,
      next.assignee_id ? Number(next.assignee_id) : null,
      next.due_date || null,
      taskId,
    ]
  );

  return res.json(await db.get("SELECT * FROM tasks WHERE id = ?", [taskId]));
});

app.get("/api/dashboard", requireAuth, async (req, res) => {
  const myTasks = await db.all(
    `SELECT id, title, status, due_date, project_id
       FROM tasks
       WHERE assignee_id = ?
       ORDER BY due_date IS NULL, due_date ASC`,
    [req.user.id]
  );

  const statusCounts = {
    todo: myTasks.filter((t) => t.status === "todo").length,
    in_progress: myTasks.filter((t) => t.status === "in_progress").length,
    done: myTasks.filter((t) => t.status === "done").length,
  };

  const now = new Date();
  const overdue = myTasks.filter(
    (t) => t.due_date && new Date(t.due_date) < now && t.status !== "done"
  );

  return res.json({
    totalAssigned: myTasks.length,
    statusCounts,
    overdue,
    myTasks,
  });
});

app.use((_, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

app.use((err, req, res, next) => {
  if (err instanceof SyntaxError && err.status === 400 && "body" in err) {
    return res.status(400).json({ message: "Invalid JSON payload" });
  }
  console.error(err);
  res.status(err.status || 500).json({ message: err.message || "Internal server error" });
});

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
