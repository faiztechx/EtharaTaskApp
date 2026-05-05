const API = "/api";
let token = localStorage.getItem("token") || "";
let user = JSON.parse(localStorage.getItem("user") || "null");

const byId = (id) => document.getElementById(id);

const toast = (msg, isError = false) => {
  const el = byId("toast");
  el.textContent = msg;
  el.style.display = "block";
  el.style.background = isError ? "#b91c1c" : "#111827";
  setTimeout(() => {
    el.style.display = "none";
  }, 2500);
};

const api = async (url, options = {}) => {
  let res;
  try {
    res = await fetch(`${API}${url}`, {
      mode: "cors",
      cache: "no-cache",
      ...options,
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(options.headers || {}),
      },
    });
  } catch (err) {
    throw new Error(err.message || "Request failed");
  }

  const text = await res.text();
  let data = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = {};
  }

  if (!res.ok) {
    throw new Error(data.message || text || `Request failed (${res.status})`);
  }
  return data;
};

const renderAuthState = () => {
  byId("authSection").classList.toggle("hidden", !!token);
  byId("appSection").classList.toggle("hidden", !token);
  byId("userBar").innerHTML = token
    ? `<span>${user?.name || "User"} (${user?.email || ""})</span> <button id="logoutBtn">Logout</button>`
    : "";

  if (token) {
    byId("logoutBtn").onclick = () => {
      token = "";
      user = null;
      localStorage.removeItem("token");
      localStorage.removeItem("user");
      renderAuthState();
    };
  }
};

const loadProjects = async () => {
  const projects = await api("/projects");
  byId("projectList").innerHTML = projects
    .map((p) => `<li>#${p.id} <b>${p.name}</b> (${p.role})<br/>${p.description || ""}</li>`)
    .join("");
};

const loadDashboard = async () => {
  const d = await api("/dashboard");
  byId("dashboard").innerHTML = `
    <p><b>Total Assigned:</b> ${d.totalAssigned}</p>
    <p><b>Todo:</b> ${d.statusCounts.todo} | <b>In Progress:</b> ${d.statusCounts.in_progress} | <b>Done:</b> ${d.statusCounts.done}</p>
    <p><b>Overdue:</b> ${d.overdue.length}</p>
  `;
};

const init = async () => {
  console.log("[init] Starting init");
  renderAuthState();
  if (token) {
    try {
      console.log("[init] Fetching user data...");
      const me = await api("/auth/me");
      console.log("[init] Got user:", { id: me.id, email: me.email });
      user = me;
      localStorage.setItem("user", JSON.stringify(user));
      console.log("[init] Loading projects...");
      await loadProjects();
      console.log("[init] Loading dashboard...");
      await loadDashboard();
      console.log("[init] Complete");
    } catch (err) {
      console.error("[init] Error:", err.message, err);
      token = "";
      localStorage.removeItem("token");
      renderAuthState();
      throw err;
    }
  }
};

byId("authForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  try {
    const data = await api("/auth/login", {
      method: "POST",
      body: JSON.stringify({
        email: byId("email").value,
        password: byId("password").value,
      }),
    });
    token = data.token;
    user = data.user;
    localStorage.setItem("token", token);
    localStorage.setItem("user", JSON.stringify(user));
    toast("Login successful");
    await init();
  } catch (err) {
    toast(err.message, true);
  }
});

byId("signupBtn").addEventListener("click", async () => {
  try {
    console.log("[signup] Starting signup...");
    const data = await api("/auth/signup", {
      method: "POST",
      body: JSON.stringify({
        name: byId("name").value,
        email: byId("email").value,
        password: byId("password").value,
      }),
    });
    console.log("[signup] Got token and user", { id: data.user.id, email: data.user.email });
    token = data.token;
    user = data.user;
    localStorage.setItem("token", token);
    localStorage.setItem("user", JSON.stringify(user));
    toast("Signup successful");
    console.log("[signup] Calling init()...");
    await init();
    console.log("[signup] Init complete");
    byId("authForm").reset();
  } catch (err) {
    console.error("[signup] Error:", err);
    toast(err.message, true);
  }
});

byId("projectForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  try {
    await api("/projects", {
      method: "POST",
      body: JSON.stringify({
        name: byId("projectName").value,
        description: byId("projectDesc").value,
      }),
    });
    byId("projectForm").reset();
    toast("Project created");
    await Promise.all([loadProjects(), loadDashboard()]);
  } catch (err) {
    toast(err.message, true);
  }
});

byId("memberForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  try {
    await api(`/projects/${byId("memberProjectId").value}/members`, {
      method: "POST",
      body: JSON.stringify({
        userId: Number(byId("memberUserId").value),
        role: byId("memberRole").value,
      }),
    });
    byId("memberForm").reset();
    toast("Member added");
  } catch (err) {
    toast(err.message, true);
  }
});

byId("taskForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  try {
    await api(`/projects/${byId("taskProjectId").value}/tasks`, {
      method: "POST",
      body: JSON.stringify({
        title: byId("taskTitle").value,
        assigneeId: byId("taskAssigneeId").value ? Number(byId("taskAssigneeId").value) : null,
        dueDate: byId("taskDueDate").value || null,
        status: byId("taskStatus").value,
      }),
    });
    byId("taskForm").reset();
    toast("Task created");
    await loadDashboard();
  } catch (err) {
    toast(err.message, true);
  }
});

byId("loadTasksForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  try {
    const tasks = await api(`/projects/${byId("loadProjectId").value}/tasks`);
    byId("taskList").innerHTML = tasks
      .map(
        (t) =>
          `<li>#${t.id} <b>${t.title}</b><br/>Status: ${t.status} | Assignee: ${t.assignee_name || "-"} | Due: ${
            t.due_date || "-"
          }</li>`
      )
      .join("");
  } catch (err) {
    toast(err.message, true);
  }
});

init();
