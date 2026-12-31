"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { LOGO_DATA_URL } from "@/lib/brandAssets.js";

const BN_NAMES = {
  Collar: "কলার",
  Sleeve: "হাতা",
  "Side seam": "পাশের সেলাই",
  Cuff: "কাফ",
  Hem: "হেম",
  "Demo shirt line (made-up data)": "ডেমো শার্ট লাইন (কাল্পনিক তথ্য)",
};

export default function LineBalanceClient() {
  const [bn, setBn] = useState(false);
  const [token, setToken] = useState("");
  const [role, setRole] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [msg, setMsg] = useState("");

  const [products, setProducts] = useState([]);
  const [lineId, setLineId] = useState(1);
  const [line, setLine] = useState(null);
  const [draft, setDraft] = useState(null);
  const [newProduct, setNewProduct] = useState("");

  // Timer state
  const [opId, setOpId] = useState("");
  const [workerId, setWorkerId] = useState("");
  const [startedAt, setStartedAt] = useState(0);
  const [elapsedText, setElapsedText] = useState("0.0 s");
  const intervalRef = useRef(null);

  // Supervisor state
  const [presentIds, setPresentIds] = useState([]);
  const [target, setTarget] = useState(600);
  const [plan, setPlan] = useState(null);
  const [assignmentsByOp, setAssignmentsByOp] = useState({});
  const [acceptedCapacity, setAcceptedCapacity] = useState(null);

  const L = useCallback((en, bangla) => (bn ? bangla : en), [bn]);
  const N = useCallback(
    (text) => (bn ? BN_NAMES[text] || text : text),
    [bn]
  );

  useEffect(() => {
    document.documentElement.lang = bn ? "bn" : "en";
  }, [bn]);

  const api = useCallback(
    async (method, path, body, overrideToken) => {
      const activeToken = overrideToken ?? token;
      const res = await fetch(path, {
        method,
        headers: {
          "Content-Type": "application/json",
          ...(activeToken ? { Authorization: "Bearer " + activeToken } : {}),
        },
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.message || `Request failed (${res.status}).`);
      }
      return data;
    },
    [token]
  );

  const loadLineData = useCallback(
    async (targetLineId, activeToken, activeRole, { preserveSelection = false } = {}) => {
      // Ask for the list and the chosen line at the same time
      const [list, early] = await Promise.all([
        api("GET", "/api/lines", undefined, activeToken),
        api("GET", `/api/lines/${targetLineId}`, undefined, activeToken).catch(() => null),
      ]);
      setProducts(list);
      const chosenId =
        list.some((p) => p.id === Number(targetLineId))
          ? Number(targetLineId)
          : list[0]?.id || 1;
      setLineId(chosenId);

      const loadedLine =
        early && early.id === chosenId
          ? early
          : await api("GET", `/api/lines/${chosenId}`, undefined, activeToken);
      setLine(loadedLine);
      setTarget(loadedLine.target);
      setPresentIds(
        loadedLine.operators.filter((p) => p.present).map((p) => p.id)
      );

      if (!preserveSelection) {
        setOpId(loadedLine.operations[0]?.id ? String(loadedLine.operations[0].id) : "");
        setWorkerId(loadedLine.operators[0]?.id ? String(loadedLine.operators[0].id) : "");
      } else {
        setOpId((prev) =>
          loadedLine.operations.some((o) => String(o.id) === prev)
            ? prev
            : loadedLine.operations[0]?.id
            ? String(loadedLine.operations[0].id)
            : ""
        );
        setWorkerId((prev) =>
          loadedLine.operators.some((p) => String(p.id) === prev)
            ? prev
            : loadedLine.operators[0]?.id
            ? String(loadedLine.operators[0].id)
            : ""
        );
      }

      if (activeRole === "admin") {
        setDraft(structuredClone(loadedLine));
      }
      return loadedLine;
    },
    [api]
  );

  // Restore session on reload
  useEffect(() => {
    const savedToken =
      typeof window !== "undefined" ? sessionStorage.getItem("lb_token") : "";
    const savedRole =
      typeof window !== "undefined" ? sessionStorage.getItem("lb_role") : "";
    if (!savedToken || !savedRole) return;
    (async () => {
      try {
        const me = await api("GET", "/api/me", undefined, savedToken);
        setToken(savedToken);
        setRole(me.role);
        await loadLineData(1, savedToken, me.role);
      } catch {
        sessionStorage.removeItem("lb_token");
        sessionStorage.removeItem("lb_role");
      }
    })();
    // Run once on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, []);

  function resetWatch() {
    setStartedAt(0);
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    setElapsedText("0.0 s");
  }

  async function handleLogin(e) {
    if (e) e.preventDefault();
    setMsg("");
    try {
      const res = await api("POST", "/api/login", {
        email: email.trim(),
        password,
      });
      setToken(res.token);
      setRole(res.role);
      sessionStorage.setItem("lb_token", res.token);
      sessionStorage.setItem("lb_role", res.role);
      setPlan(null);
      setAcceptedCapacity(null);
      await loadLineData(lineId, res.token, res.role);
    } catch (err) {
      setMsg(err.message);
    }
  }

  async function handleLogout() {
    resetWatch();
    try {
      await fetch("/api/logout", { method: "POST" });
    } catch {
      // ignore network issue on logout
    }
    sessionStorage.removeItem("lb_token");
    sessionStorage.removeItem("lb_role");
    setToken("");
    setRole("");
    setLine(null);
    setDraft(null);
    setPlan(null);
    setAcceptedCapacity(null);
    setPassword("");
    setMsg("");
  }

  async function handleProductChange(nextId) {
    const id = Number(nextId);
    setMsg("");
    resetWatch();
    setLineId(id);
    setPlan(null);
    setAcceptedCapacity(null);
    try {
      await loadLineData(id, token, role);
    } catch (err) {
      setMsg(err.message);
    }
  }

  async function handleAddProduct() {
    setMsg("");
    try {
      const created = await api("POST", "/api/lines", { name: newProduct });
      setNewProduct("");
      setPlan(null);
      setAcceptedCapacity(null);
      await loadLineData(created.id, token, role);
      setMsg(
        L(
          "Product created. Add tasks and operators, then save.",
          "পণ্য তৈরি হয়েছে। কাজ ও অপারেটর যোগ করে সেভ করুন।"
        )
      );
    } catch (err) {
      setMsg(err.message);
    }
  }

  async function handleSaveSetup() {
    setMsg("");
    try {
      const payload = {
        hours: Number(draft.hours),
        rating: Number(draft.rating),
        allowance: Number(draft.allowance),
        operations: draft.operations.map((o) => ({
          ...o,
          machines: Number(o.machines),
          seconds:
            o.seconds === "" || o.seconds === null || o.seconds === undefined
              ? null
              : Number(o.seconds),
        })),
        operators: draft.operators,
      };
      await api("PUT", `/api/lines/${lineId}/setup`, payload);
      await loadLineData(lineId, token, role);
      setMsg(L("Changes saved.", "পরিবর্তন সেভ হয়েছে।"));
    } catch (err) {
      setMsg(err.message);
    }
  }

  async function handleWatch() {
    setMsg("");
    try {
      if (!opId || !workerId) {
        throw new Error(
          L(
            "This product has no tasks or operators yet.",
            "এই পণ্যে এখনো কাজ বা অপারেটর নেই।"
          )
        );
      }
      if (!startedAt) {
        const now = Date.now();
        setStartedAt(now);
        intervalRef.current = setInterval(() => {
          setElapsedText(((Date.now() - now) / 1000).toFixed(1) + " s");
        }, 100);
        return;
      }
      const seconds = Math.round((Date.now() - startedAt) / 100) / 10;
      const chosenOp = opId;
      const chosenWorker = workerId;
      resetWatch();
      await api("POST", "/api/timings", {
        lineId,
        operationId: Number(chosenOp),
        operatorId: Number(chosenWorker),
        seconds,
      });
      await loadLineData(lineId, token, role, { preserveSelection: true });
      setOpId(chosenOp);
      setWorkerId(chosenWorker);
      setMsg(L(`Saved ${seconds} s.`, `${seconds} সেকেন্ড সেভ হয়েছে।`));
    } catch (err) {
      setMsg(err.message);
    }
  }

  async function handleSuggestPlan() {
    setMsg("");
    try {
      await api("PUT", `/api/lines/${lineId}/attendance`, {
        present: presentIds,
      });
      const created = await api("POST", `/api/lines/${lineId}/plan`, {
        target: Number(target),
      });
      setLine((prev) =>
        prev
          ? {
              ...prev,
              target: Number(target),
              operators: prev.operators.map((p) => ({
                ...p,
                present: presentIds.includes(p.id),
              })),
            }
          : prev
      );
      setPlan(created);
      setAcceptedCapacity(null);

      // Initialize editable assignment dropdown mapping
      const initialMap = {};
      if (line) {
        line.operators
          .filter((p) => presentIds.includes(p.id))
          .forEach((p) => {
            const idx = created.stations.findIndex((s) =>
              s.operators.includes(p.id)
            );
            initialMap[p.id] = idx < 0 ? "" : String(idx);
          });
      }
      setAssignmentsByOp(initialMap);
    } catch (err) {
      setMsg(err.message);
    }
  }

  async function handlePlanDecision(status) {
    if (!plan) return;
    setMsg("");
    try {
      const presentOps =
        line?.operators.filter((p) => presentIds.includes(p.id)) || [];
      const assignments = plan.stations.map((_, i) =>
        presentOps
          .filter((p) => assignmentsByOp[p.id] === String(i))
          .map((p) => p.id)
      );
      const result = await api("PATCH", `/api/plans/${plan.planId}`, {
        status,
        assignments,
      });
      if (status === "accepted") {
        setAcceptedCapacity(result.capacity);
        setMsg(
          L(
            `Plan accepted and saved: ${result.capacity} pieces per hour.`,
            `পরিকল্পনা সেভ হয়েছে: ঘণ্টায় ${result.capacity} পিস।`
          )
        );
      } else {
        setMsg(L("Plan rejected.", "পরিকল্পনা বাতিল হয়েছে।"));
      }
    } catch (err) {
      setMsg(err.message);
    }
  }

  const opName = (id) => N(line?.operations.find((o) => o.id === id)?.name || "");
  const operatorCode = (id) =>
    line?.operators.find((p) => p.id === id)?.code || "";

  const maxStandard = line
    ? Math.max(0, ...line.operations.map((o) => o.standard || 0))
    : 0;
  const slowestOp = line
    ? line.operations.find(
        (o) => o.standard !== null && o.standard === maxStandard
      )
    : null;
  const displayedOutput =
    acceptedCapacity !== null
      ? acceptedCapacity
      : plan && !plan.missing.length
      ? plan.after.capacity
      : "–";

  const whyLabels = {
    skill: L("has the skill", "দক্ষতা আছে"),
    help: L("extra help at the slowest step", "সবচেয়ে ধীর ধাপে বাড়তি সাহায্য"),
    combined: L(
      "combined: next step, same machine",
      "একসাথে: পাশের ধাপ, একই মেশিন"
    ),
  };

  return (
    <>
      <header>
        <h1>
          <img className="logo" src={LOGO_DATA_URL} alt="LineBalance logo" />
          LineBalance
        </h1>
        <div className="header-actions">
          <Link className="header-link" href="/docs">
            {L("Docs", "ডকুমেন্টেশন")}
          </Link>
          <button id="lang" type="button" onClick={() => setBn((v) => !v)}>
            {bn ? "English" : "বাংলা"}
          </button>
        </div>
      </header>

      <main>
        <p id="mode">
          {L("All sample data is made up.", "সব নমুনা তথ্য কাল্পনিক।")}
        </p>
        <p id="msg" role="status">
          {msg}
        </p>

        {!token ? (
          <section id="login">
            <form onSubmit={handleLogin}>
              <h2>{L("Log in", "লগ ইন")}</h2>
              <input
                id="email"
                type="email"
                placeholder={L("Email", "ইমেইল")}
                aria-label="Email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
              <input
                id="password"
                type="password"
                placeholder={L("Password", "পাসওয়ার্ড")}
                aria-label="Password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
              <button id="loginBtn" type="submit">
                {L("Log in", "লগ ইন করুন")}
              </button>
            </form>

            <div className="demo-quick" aria-label="Quick fill demo accounts">
              <button
                type="button"
                onClick={() => {
                  setEmail("admin@demo.test");
                  setPassword("demo123");
                }}
              >
                {L("Demo Admin", "অ্যাডমিন")}
              </button>
              <button
                type="button"
                onClick={() => {
                  setEmail("supervisor@demo.test");
                  setPassword("demo123");
                }}
              >
                {L("Demo Supervisor", "সুপারভাইজার")}
              </button>
              <button
                type="button"
                onClick={() => {
                  setEmail("timer@demo.test");
                  setPassword("demo123");
                }}
              >
                {L("Demo Timer", "টাইমার")}
              </button>
            </div>

            <p id="hint">
              {L(
                "Demo logins: admin@demo.test, supervisor@demo.test or timer@demo.test, password demo123",
                "ডেমো লগইন: admin@demo.test, supervisor@demo.test বা timer@demo.test, পাসওয়ার্ড demo123"
              )}
            </p>
            <p style={{ textAlign: "center", marginBottom: 0 }}>
              <Link href="/docs" style={{ color: "var(--g7)" }}>
                {L("Documentation", "ডকুমেন্টেশন")}
              </Link>
            </p>
          </section>
        ) : (
          <div id="app">
            <nav>
              <a href="#summary">{L("Overview", "সারসংক্ষেপ")}</a>
              <a href="#chart">{L("Task times", "কাজের সময়")}</a>
              <Link href="/docs">{L("Docs", "ডকুমেন্টেশন")}</Link>
              <button id="logout" type="button" onClick={handleLogout}>
                {L("Log out", "লগ আউট")}
              </button>
            </nav>

            <section id="summary">
              <div className="stat">
                <span>{L("Slowest task", "সবচেয়ে ধীর কাজ")}</span>
                <strong>{slowestOp ? N(slowestOp.name) : "–"}</strong>
              </div>
              <div className="stat">
                <span>{L("Standard time", "স্ট্যান্ডার্ড সময়")}</span>
                <strong>
                  {slowestOp ? `${maxStandard}${L(" s", " সে.")}` : "–"}
                </strong>
              </div>
              <div className="stat">
                <span>{L("Operators present", "উপস্থিত অপারেটর")}</span>
                <strong id="present">
                  {line
                    ? `${line.operators.filter((p) => p.present).length} / ${
                        line.operators.length
                      }`
                    : "–"}
                </strong>
              </div>
              <div className="stat">
                <span>{L("Pieces per hour", "ঘণ্টায় পিস")}</span>
                <strong id="output">{displayedOutput}</strong>
              </div>
            </section>

            <section id="picker">
              <label>
                <span>{L("Product", "পণ্য")}</span>
                <select
                  id="product"
                  value={lineId}
                  onChange={(e) => handleProductChange(e.target.value)}
                >
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {N(p.name)}
                    </option>
                  ))}
                </select>
              </label>
            </section>

            <section id="chart">
              <h2 id="lineName">{line ? N(line.name) : ""}</h2>
              <div id="stations">
                {line?.operations.map((o) => {
                  const isSlow =
                    slowestOp && o.standard !== null && o.standard === maxStandard;
                  const pct = maxStandard
                    ? ((o.standard || 0) / maxStandard) * 100
                    : 0;
                  return (
                    <div
                      key={o.id}
                      className={"station" + (isSlow ? " slow" : "")}
                    >
                      <strong>
                        {o.standard === null
                          ? "–"
                          : `${o.standard}${L(" s", " সে.")}`}
                      </strong>
                      <div className="track">
                        <div className="bar" style={{ height: `${pct}%` }} />
                      </div>
                      <span>{N(o.name)}</span>
                      <small>
                        {o.count}
                        {L(" timings", " বার মাপা")}
                        {o.count < 3 ? L(" (need 3)", " (৩টি দরকার)") : ""}
                      </small>
                    </div>
                  );
                })}
              </div>
            </section>

            <section id="admin" hidden={role !== "admin"}>
              <h2>{L("Line setup (admin)", "লাইন সেটআপ (অ্যাডমিন)")}</h2>
              <input
                id="newProduct"
                placeholder="e.g. Pants"
                aria-label="New product name"
                value={newProduct}
                onChange={(e) => setNewProduct(e.target.value)}
              />
              <button
                id="productBtn"
                type="button"
                onClick={handleAddProduct}
              >
                {L("Add product", "পণ্য যোগ করুন")}
              </button>

              {draft && (
                <>
                  <div className="person">
                    <label>
                      <span>{L("Working hours", "কাজের ঘণ্টা")}</span>{" "}
                      <input
                        id="hours"
                        type="number"
                        value={draft.hours}
                        onChange={(e) =>
                          setDraft({ ...draft, hours: e.target.value })
                        }
                      />
                    </label>
                    <label>
                      <span>{L("Rating %", "রেটিং %")}</span>{" "}
                      <input
                        id="rating"
                        type="number"
                        value={draft.rating}
                        onChange={(e) =>
                          setDraft({ ...draft, rating: e.target.value })
                        }
                      />
                    </label>
                    <label>
                      <span>{L("Allowance %", "অ্যালাউন্স %")}</span>{" "}
                      <input
                        id="allowance"
                        type="number"
                        value={draft.allowance}
                        onChange={(e) =>
                          setDraft({ ...draft, allowance: e.target.value })
                        }
                      />
                    </label>
                  </div>

                  <h3>
                    {L(
                      "Tasks in order: name, machine type, machines, seconds",
                      "কাজ (ক্রমানুসারে): নাম, মেশিন, মেশিন সংখ্যা, সেকেন্ড"
                    )}
                  </h3>
                  <div id="times">
                    {draft.operations.map((o, idx) => (
                      <div key={o.id} className="person">
                        <input
                          type="text"
                          value={o.name}
                          placeholder={L("Task name", "কাজের নাম")}
                          aria-label={L("Task name", "কাজের নাম")}
                          onChange={(e) => {
                            const nextOps = [...draft.operations];
                            nextOps[idx] = { ...o, name: e.target.value };
                            setDraft({ ...draft, operations: nextOps });
                          }}
                        />
                        <input
                          type="text"
                          value={o.machine}
                          placeholder={L("Machine type", "মেশিনের ধরন")}
                          aria-label={L("Machine type", "মেশিনের ধরন")}
                          onChange={(e) => {
                            const nextOps = [...draft.operations];
                            nextOps[idx] = { ...o, machine: e.target.value };
                            setDraft({ ...draft, operations: nextOps });
                          }}
                        />
                        <input
                          type="number"
                          value={o.machines}
                          placeholder={L("Machines", "মেশিন সংখ্যা")}
                          aria-label={L("Machines", "মেশিন সংখ্যা")}
                          onChange={(e) => {
                            const nextOps = [...draft.operations];
                            nextOps[idx] = { ...o, machines: e.target.value };
                            setDraft({ ...draft, operations: nextOps });
                          }}
                        />
                        <input
                          type="number"
                          value={o.seconds ?? ""}
                          placeholder={L("Seconds", "সেকেন্ড")}
                          aria-label={L("Seconds", "সেকেন্ড")}
                          onChange={(e) => {
                            const nextOps = [...draft.operations];
                            nextOps[idx] = {
                              ...o,
                              seconds: e.target.value === "" ? null : e.target.value,
                            };
                            setDraft({ ...draft, operations: nextOps });
                          }}
                        />
                        <button
                          type="button"
                          onClick={() => {
                            setDraft({
                              ...draft,
                              operations: draft.operations.filter(
                                (x) => x.id !== o.id
                              ),
                              operators: draft.operators.map((p) => ({
                                ...p,
                                skills: p.skills.filter((id) => id !== o.id),
                              })),
                            });
                          }}
                        >
                          {L("Remove", "বাদ দিন")}
                        </button>
                      </div>
                    ))}
                  </div>
                  <button
                    id="taskBtn"
                    type="button"
                    onClick={() => {
                      const nextId =
                        Math.max(0, ...draft.operations.map((o) => o.id)) + 1;
                      setDraft({
                        ...draft,
                        operations: [
                          ...draft.operations,
                          {
                            id: nextId,
                            name: "",
                            machine: "Single needle",
                            machines: 1,
                            seconds: null,
                          },
                        ],
                      });
                    }}
                  >
                    {L("Add task", "কাজ যোগ করুন")}
                  </button>

                  <h3>{L("Operators and skills", "অপারেটর ও দক্ষতা")}</h3>
                  <div id="team">
                    {draft.operators.map((p, idx) => (
                      <div key={p.id} className="person">
                        <strong>{p.code} </strong>
                        {draft.operations.map((o) => {
                          const checked = p.skills.includes(o.id);
                          return (
                            <label key={o.id}>
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={(e) => {
                                  const nextOps = [...draft.operators];
                                  const skills = e.target.checked
                                    ? [...p.skills, o.id]
                                    : p.skills.filter((id) => id !== o.id);
                                  nextOps[idx] = { ...p, skills };
                                  setDraft({ ...draft, operators: nextOps });
                                }}
                              />
                              {N(o.name)}
                            </label>
                          );
                        })}
                        <button
                          type="button"
                          onClick={() =>
                            setDraft({
                              ...draft,
                              operators: draft.operators.filter(
                                (x) => x.id !== p.id
                              ),
                            })
                          }
                        >
                          {L("Remove ", "বাদ দিন: ") + p.code}
                        </button>
                      </div>
                    ))}
                  </div>
                  <button
                    id="addBtn"
                    type="button"
                    onClick={() => {
                      const nextId =
                        Math.max(0, ...draft.operators.map((p) => p.id)) + 1;
                      setDraft({
                        ...draft,
                        operators: [
                          ...draft.operators,
                          {
                            id: nextId,
                            code: "OP-" + String(nextId).padStart(2, "0"),
                            present: true,
                            skills: [],
                          },
                        ],
                      });
                    }}
                  >
                    {L("Add operator", "অপারেটর যোগ করুন")}
                  </button>
                  <button
                    id="saveBtn"
                    type="button"
                    onClick={handleSaveSetup}
                  >
                    {L("Save changes", "পরিবর্তন সেভ করুন")}
                  </button>
                </>
              )}
            </section>

            <section id="timer" hidden={role !== "timer"}>
              <h2>{L("Record a timing", "সময় রেকর্ড করুন")}</h2>
              <select
                id="op"
                aria-label="Operation"
                value={opId}
                onChange={(e) => setOpId(e.target.value)}
              >
                {line?.operations.map((o) => (
                  <option key={o.id} value={o.id}>
                    {N(o.name)}
                  </option>
                ))}
              </select>
              <select
                id="worker"
                aria-label="Operator"
                value={workerId}
                onChange={(e) => setWorkerId(e.target.value)}
              >
                {line?.operators.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.code}
                  </option>
                ))}
              </select>
              <p id="clock">{elapsedText}</p>
              <button id="watch" type="button" onClick={handleWatch}>
                {startedAt
                  ? L("Stop and save", "থামিয়ে সেভ করুন")
                  : L("Start stopwatch", "স্টপওয়াচ শুরু করুন")}
              </button>
            </section>

            <section id="supervisor" hidden={role !== "supervisor"}>
              <h2>{L("Who is present?", "কে কে উপস্থিত?")}</h2>
              <div id="people">
                {line?.operators.map((p) => {
                  const checked = presentIds.includes(p.id);
                  return (
                    <label key={p.id}>
                      <input
                        type="checkbox"
                        value={p.id}
                        checked={checked}
                        onChange={(e) => {
                          setPresentIds((prev) =>
                            e.target.checked
                              ? [...prev, p.id]
                              : prev.filter((id) => id !== p.id)
                          );
                        }}
                      />
                      {p.code}
                    </label>
                  );
                })}
              </div>
              <p>
                <label>
                  <span>{L("Daily target (pieces)", "দৈনিক লক্ষ্য (পিস)")}</span>{" "}
                  <input
                    id="target"
                    type="number"
                    min="1"
                    value={target}
                    onChange={(e) => setTarget(e.target.value)}
                  />
                </label>
              </p>
              <button
                id="planBtn"
                type="button"
                onClick={handleSuggestPlan}
              >
                {L("Suggest a plan", "পরিকল্পনা দেখান")}
              </button>

              <div id="plan">
                {plan && (
                  <>
                    <h3 className={plan.missing.length ? "bad" : ""}>
                      {plan.missing.length
                        ? L("No complete plan", "সম্পূর্ণ পরিকল্পনা করা যায়নি")
                        : L(
                            `Before ${plan.before.capacity} → after ${plan.after.capacity} pieces per hour`,
                            `আগে ${plan.before.capacity} → পরে ঘণ্টায় ${plan.after.capacity} পিস`
                          )}
                    </h3>

                    {plan.missing.map((m) => (
                      <p key={m}>
                        {L(
                          "No free skilled operator for ",
                          "দক্ষ অপারেটর খালি নেই: "
                        ) + N(m)}
                      </p>
                    ))}

                    {!plan.missing.length && line && (
                      <>
                        <p>
                          {L("Balance rate: ", "ব্যালান্স রেট: ") +
                            (plan.before.capacity
                              ? plan.before.balance + "%"
                              : "–") +
                            " → " +
                            plan.after.balance +
                            "%"}
                        </p>
                        <p>
                          {(() => {
                            const need = Math.ceil(plan.target / line.hours);
                            return L(
                              `Takt time ${plan.takt} s. Target needs ${need} per hour: ${
                                plan.after.capacity >= need
                                  ? "met."
                                  : "not met."
                              }`,
                              `ট্যাক্ট টাইম ${plan.takt} সে.। লক্ষ্যে ঘণ্টায় ${need} পিস দরকার: ${
                                plan.after.capacity >= need
                                  ? "পূরণ হবে।"
                                  : "পূরণ হবে না।"
                              }`
                            );
                          })()}
                        </p>
                        {plan.stations.map((s, i) => (
                          <p key={s.ops.join("-")}>
                            {s.ops.map(opName).join(" + ")}:{" "}
                            {s.operators.map(operatorCode).join(", ")} (
                            {whyLabels[s.reason] || s.reason})
                            {i === plan.after.bottleneck
                              ? L(" · limits output", " · উৎপাদন আটকাচ্ছে")
                              : ""}
                          </p>
                        ))}

                        <h3>{L("Edit if needed", "দরকার হলে বদলান")}</h3>
                        {line.operators
                          .filter((p) => presentIds.includes(p.id))
                          .map((p) => (
                            <p key={p.id}>
                              {p.code}
                              <select
                                aria-label={p.code}
                                value={assignmentsByOp[p.id] ?? ""}
                                onChange={(e) =>
                                  setAssignmentsByOp((prev) => ({
                                    ...prev,
                                    [p.id]: e.target.value,
                                  }))
                                }
                              >
                                <option value="">
                                  {L("Spare", "অতিরিক্ত")}
                                </option>
                                {plan.stations.map((s, i) =>
                                  s.ops.every((id) => p.skills.includes(id)) ? (
                                    <option key={i} value={String(i)}>
                                      {s.ops.map(opName).join(" + ")}
                                    </option>
                                  ) : null
                                )}
                              </select>
                            </p>
                          ))}

                        <button
                          type="button"
                          onClick={() => handlePlanDecision("accepted")}
                        >
                          {L("Accept plan", "পরিকল্পনা গ্রহণ করুন")}
                        </button>
                        <button
                          type="button"
                          onClick={() => handlePlanDecision("rejected")}
                        >
                          {L("Reject plan", "পরিকল্পনা বাতিল করুন")}
                        </button>
                      </>
                    )}
                  </>
                )}
              </div>
            </section>
          </div>
        )}
      </main>
    </>
  );
}
