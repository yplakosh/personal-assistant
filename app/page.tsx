"use client";

import { FormEvent, useEffect, useMemo, useState, useSyncExternalStore } from "react";

import CoachChat from "./components/coach-chat";

type Task = {
  id: string;
  goalId: string;
  title: string;
  notes: string;
  dueDate: string | null;
  completed: boolean;
  createdAt: string;
};

type Goal = {
  id: string;
  title: string;
  description: string;
  createdAt: string;
  tasks: Task[];
};

type Editor =
  | { kind: "goal"; item?: Goal }
  | { kind: "task"; item?: Task }
  | null;

const dateFormatter = new Intl.DateTimeFormat("en", {
  weekday: "long",
  month: "long",
  day: "numeric",
});

const shortDateFormatter = new Intl.DateTimeFormat("en", {
  month: "short",
  day: "numeric",
});

const subscribeToHydration = () => () => {};
const getClientSnapshot = () => true;
const getServerSnapshot = () => false;

async function request<T = Record<string, unknown>>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    headers: { "Content-Type": "application/json", ...init?.headers },
  });
  const payload = await response.json() as T & { error?: string };
  if (!response.ok) throw new Error(payload.error || "Something went wrong");
  return payload;
}

export default function Home() {
  const isHydrated = useSyncExternalStore(
    subscribeToHydration,
    getClientSnapshot,
    getServerSnapshot,
  );
  const [goals, setGoals] = useState<Goal[]>([]);
  const [activeGoalId, setActiveGoalId] = useState<string | null>(null);
  const [filter, setFilter] = useState<"all" | "open" | "done">("all");
  const [editor, setEditor] = useState<Editor>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  const loadGoals = async (preferredId?: string) => {
    try {
      const data = await request<{ goals: Goal[] }>("/api/goals");
      setGoals(data.goals);
      setActiveGoalId((current) => {
        const wanted = preferredId || current;
        return data.goals.some((goal: Goal) => goal.id === wanted)
          ? wanted
          : data.goals[0]?.id || null;
      });
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to load your goals");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let current = true;
    request<{ goals: Goal[] }>("/api/goals")
      .then((data) => {
        if (!current) return;
        setGoals(data.goals);
        setActiveGoalId(data.goals[0]?.id || null);
      })
      .catch((error: unknown) => {
        if (current) setMessage(error instanceof Error ? error.message : "Unable to load your goals");
      })
      .finally(() => {
        if (current) setLoading(false);
      });
    return () => {
      current = false;
    };
  }, []);

  useEffect(() => {
    if (!message) return;
    const timer = window.setTimeout(() => setMessage(""), 3200);
    return () => window.clearTimeout(timer);
  }, [message]);

  const activeGoal = goals.find((goal) => goal.id === activeGoalId) || null;
  const visibleTasks = useMemo(() => {
    if (!activeGoal) return [];
    return activeGoal.tasks.filter((task) => {
      if (filter === "open") return !task.completed;
      if (filter === "done") return task.completed;
      return true;
    });
  }, [activeGoal, filter]);

  const allTasks = goals.flatMap((goal) => goal.tasks);
  const openTasks = allTasks.filter((task) => !task.completed).length;
  const completedTasks = allTasks.length - openTasks;
  const activeCompleted = activeGoal?.tasks.filter((task) => task.completed).length || 0;
  const activeProgress = activeGoal?.tasks.length
    ? Math.round((activeCompleted / activeGoal.tasks.length) * 100)
    : 0;

  async function saveGoal(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const item = editor?.kind === "goal" ? editor.item : undefined;
    setSaving(true);
    try {
      const data = await request<{ goal: Goal }>("/api/goals", {
        method: item ? "PATCH" : "POST",
        body: JSON.stringify({
          id: item?.id,
          title: form.get("title"),
          description: form.get("description"),
        }),
      });
      setEditor(null);
      await loadGoals(data.goal.id);
      setMessage(item ? "Goal updated" : "Goal created");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to save goal");
    } finally {
      setSaving(false);
    }
  }

  async function saveTask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!activeGoal) return;
    const form = new FormData(event.currentTarget);
    const item = editor?.kind === "task" ? editor.item : undefined;
    setSaving(true);
    try {
      await request("/api/tasks", {
        method: item ? "PATCH" : "POST",
        body: JSON.stringify({
          id: item?.id,
          goalId: activeGoal.id,
          title: form.get("title"),
          notes: form.get("notes"),
          dueDate: form.get("dueDate") || null,
        }),
      });
      setEditor(null);
      await loadGoals(activeGoal.id);
      setMessage(item ? "Task updated" : "Task added");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to save task");
    } finally {
      setSaving(false);
    }
  }

  async function toggleTask(task: Task) {
    setGoals((current) =>
      current.map((goal) => ({
        ...goal,
        tasks: goal.tasks.map((candidate) =>
          candidate.id === task.id
            ? { ...candidate, completed: !candidate.completed }
            : candidate,
        ),
      })),
    );
    try {
      await request("/api/tasks", {
        method: "PATCH",
        body: JSON.stringify({ id: task.id, completed: !task.completed }),
      });
    } catch (error) {
      await loadGoals(activeGoalId || undefined);
      setMessage(error instanceof Error ? error.message : "Unable to update task");
    }
  }

  async function deleteGoal(goal: Goal) {
    if (!window.confirm(`Delete “${goal.title}” and all of its tasks?`)) return;
    try {
      await request("/api/goals", {
        method: "DELETE",
        body: JSON.stringify({ id: goal.id }),
      });
      await loadGoals();
      setMessage("Goal deleted");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to delete goal");
    }
  }

  async function deleteTask(task: Task) {
    if (!window.confirm(`Delete “${task.title}”?`)) return;
    try {
      await request("/api/tasks", {
        method: "DELETE",
        body: JSON.stringify({ id: task.id }),
      });
      await loadGoals(activeGoalId || undefined);
      setMessage("Task deleted");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to delete task");
    }
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <a className="brand" href="#main-content" aria-label="Stillday home">
          <span className="brand-mark">s</span>
          <span>stillday</span>
        </a>
        <p className="today">{isHydrated ? dateFormatter.format(new Date()) : ""}</p>
        <button className="avatar" type="button" aria-label="Your profile">YP</button>
      </header>

      <div className="workspace" id="main-content">
        <aside className="sidebar" aria-label="Goals">
          <div className="sidebar-heading">
            <div>
              <p className="eyebrow">Your direction</p>
              <h1>Goals</h1>
            </div>
            <button className="icon-button add" type="button" onClick={() => setEditor({ kind: "goal" })} aria-label="Add goal">+</button>
          </div>

          <div className="goal-list">
            {loading ? (
              <div className="loading-block" aria-label="Loading goals" />
            ) : goals.length === 0 ? (
              <button className="empty-goals" type="button" onClick={() => setEditor({ kind: "goal" })}>
                <span className="empty-symbol">+</span>
                <strong>Create your first goal</strong>
                <small>Give your attention a clear direction.</small>
              </button>
            ) : goals.map((goal, index) => {
              const complete = goal.tasks.filter((task) => task.completed).length;
              const progress = goal.tasks.length ? Math.round((complete / goal.tasks.length) * 100) : 0;
              return (
                <div className={`goal-row ${activeGoalId === goal.id ? "active" : ""}`} key={goal.id}>
                  <button className="goal-select" type="button" onClick={() => { setActiveGoalId(goal.id); setFilter("all"); }}>
                    <span className={`goal-dot tone-${index % 4}`} />
                    <span className="goal-copy">
                      <strong>{goal.title}</strong>
                      <small>{goal.tasks.length === 0 ? "No tasks yet" : `${complete} of ${goal.tasks.length} complete`}</small>
                    </span>
                    <span className="mini-progress" aria-label={`${progress}% complete`}>
                      <span style={{ width: `${progress}%` }} />
                    </span>
                  </button>
                  <div className="goal-actions">
                    <button type="button" onClick={() => setEditor({ kind: "goal", item: goal })} aria-label={`Edit ${goal.title}`}>Edit</button>
                    <button type="button" onClick={() => void deleteGoal(goal)} aria-label={`Delete ${goal.title}`}>Delete</button>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="quiet-summary">
            <span>{openTasks}</span>
            <p>open tasks across<br />{goals.length} {goals.length === 1 ? "goal" : "goals"}</p>
          </div>
        </aside>

        <section className="content">
          {activeGoal ? (
            <>
              <div className="content-header">
                <div className="title-block">
                  <p className="eyebrow">Current focus</p>
                  <h2>{activeGoal.title}</h2>
                  <p>{activeGoal.description || "A little progress, made with intention."}</p>
                </div>
                <div className="progress-card">
                  <div className="progress-value"><strong>{activeProgress}</strong><span>%</span></div>
                  <div>
                    <span>Progress</span>
                    <small>{activeCompleted} of {activeGoal.tasks.length} tasks</small>
                  </div>
                </div>
              </div>

              <div className="task-toolbar">
                <div className="filters" aria-label="Filter tasks">
                  {(["all", "open", "done"] as const).map((option) => (
                    <button className={filter === option ? "active" : ""} type="button" key={option} onClick={() => setFilter(option)}>
                      {option[0].toUpperCase() + option.slice(1)}
                    </button>
                  ))}
                </div>
                <button className="primary-button" type="button" onClick={() => setEditor({ kind: "task" })}>
                  <span>+</span> Add task
                </button>
              </div>

              <div className="task-list" aria-live="polite">
                {visibleTasks.length === 0 ? (
                  <div className="empty-tasks">
                    <span className="empty-orbit" />
                    <h3>{activeGoal.tasks.length === 0 ? "A clear place to begin" : `No ${filter} tasks`}</h3>
                    <p>{activeGoal.tasks.length === 0 ? "Add one small, specific step toward this goal." : "Your view is pleasantly quiet."}</p>
                    {activeGoal.tasks.length === 0 && (
                      <button type="button" onClick={() => setEditor({ kind: "task" })}>Add the first task</button>
                    )}
                  </div>
                ) : visibleTasks.map((task) => (
                  <article className={`task-card ${task.completed ? "completed" : ""}`} key={task.id}>
                    <button className="check" type="button" onClick={() => void toggleTask(task)} aria-label={task.completed ? `Mark ${task.title} incomplete` : `Mark ${task.title} complete`}>
                      {task.completed ? "✓" : ""}
                    </button>
                    <div className="task-copy">
                      <h3>{task.title}</h3>
                      {task.notes && <p>{task.notes}</p>}
                    </div>
                    {task.dueDate && (
                      <time className="due-date" dateTime={task.dueDate}>{shortDateFormatter.format(new Date(`${task.dueDate}T12:00:00`))}</time>
                    )}
                    <div className="task-actions">
                      <button type="button" onClick={() => setEditor({ kind: "task", item: task })}>Edit</button>
                      <button type="button" onClick={() => void deleteTask(task)}>Delete</button>
                    </div>
                  </article>
                ))}
              </div>
            </>
          ) : !loading ? (
            <div className="welcome-empty">
              <div className="sun-shape"><span /></div>
              <p className="eyebrow">A calmer way forward</p>
              <h2>Make room for what matters.</h2>
              <p>Create a goal, then turn it into thoughtful next steps.</p>
              <button className="primary-button" type="button" onClick={() => setEditor({ kind: "goal" })}><span>+</span> Create a goal</button>
            </div>
          ) : null}
        </section>
      </div>

      {editor && (
        <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setEditor(null); }}>
          <section className="modal" role="dialog" aria-modal="true" aria-labelledby="editor-title">
            <div className="modal-header">
              <div>
                <p className="eyebrow">{editor.item ? "Refine" : "Create"}</p>
                <h2 id="editor-title">{editor.item ? "Edit" : "New"} {editor.kind}</h2>
              </div>
              <button className="close-button" type="button" onClick={() => setEditor(null)} aria-label="Close">×</button>
            </div>
            {editor.kind === "goal" ? (
              <form onSubmit={saveGoal}>
                <label>Goal name<input name="title" defaultValue={editor.item?.title || ""} placeholder="e.g. Feel stronger every week" maxLength={120} autoFocus required /></label>
                <label>Description<textarea name="description" defaultValue={editor.item?.description || ""} placeholder="Why does this matter to you?" maxLength={500} rows={4} /></label>
                <div className="form-actions"><button type="button" onClick={() => setEditor(null)}>Cancel</button><button className="primary-button" disabled={saving}>{saving ? "Saving…" : "Save goal"}</button></div>
              </form>
            ) : (
              <form onSubmit={saveTask}>
                <label>Task name<input name="title" defaultValue={editor.item?.title || ""} placeholder="e.g. Take a 20 minute walk" maxLength={160} autoFocus required /></label>
                <label>Notes<textarea name="notes" defaultValue={editor.item?.notes || ""} placeholder="Anything helpful to remember" maxLength={1000} rows={3} /></label>
                <label>Due date<input name="dueDate" type="date" defaultValue={editor.item?.dueDate || ""} /></label>
                <div className="form-actions"><button type="button" onClick={() => setEditor(null)}>Cancel</button><button className="primary-button" disabled={saving}>{saving ? "Saving…" : "Save task"}</button></div>
              </form>
            )}
          </section>
        </div>
      )}

      <CoachChat onDataChanged={() => void loadGoals(activeGoalId || undefined)} />

      {message && <div className="toast" role="status">{message}</div>}
      <span className="sr-only">{completedTasks} tasks completed in total</span>
    </main>
  );
}
