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
  const [userEmail, setUserEmail] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [msg, setMsg] = useState("");

  const [products, setProducts] = useState([]);
  const [lineId, setLineId] = useState(1);
  const [line, setLine] = useState(null);
  const [draft, setDraft] = useState(null);
  const [newProduct, setNewProduct] = useState("");
  const [renameText, setRenameText] = useState("");

  // Chart & plan state
  const [chartMode, setChartMode] = useState("operations"); // "operations" | "stations"
  const [activePlan, setActivePlan] = useState(null);
  const [planHistory, setPlanHistory] = useState([]);

  // Timer state
  const [opId, setOpId] = useState("");
  const [workerId, setWorkerId] = useState("");
  const [startedAt, setStartedAt] = useState(0);
  const [elapsedText, setElapsedText] = useState("0.0 s");
  const [manualSeconds, setManualSeconds] = useState("");
  const [recentTimings, setRecentTimings] = useState([]);
  const intervalRef = useRef(null);

  // Supervisor state
  const [presentIds, setPresentIds] = useState([]);
  const [target, setTarget] = useState(600);
  const [plan, setPlan] = useState(null);
  const [planDirty, setPlanDirty] = useState(false);
  const [assignmentsByOp, setAssignmentsByOp] = useState({});
  const [acceptedCapacity, setAcceptedCapacity] = useState(null);

  // Admin user management state
  const [usersList, setUsersList] = useState([]);
  const [newUserName, setNewUserName] = useState("");
  const [newUserEmail, setNewUserEmail] = useState("");
  const [newUserPassword, setNewUserPassword] = useState("");
  const [newUserRole, setNewUserRole] = useState("supervisor");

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
    async (
      targetLineId,
      activeToken,
      activeRole,
      { preserveSelection = false } = {}
    ) => {
      // Ask for the list, chosen line, and plans at the same time
      const [list, early, earlyPlans] = await Promise.all([
        api("GET", "/api/lines", undefined, activeToken),
        api("GET", `/api/lines/${targetLineId}`, undefined, activeToken).catch(
          () => null
        ),
        api(
          "GET",
          `/api/lines/${targetLineId}/plans`,
          undefined,
          activeToken
        ).catch(() => null),
      ]);
      setProducts(list);
      const chosenId = list.some((p) => p.id === Number(targetLineId))
        ? Number(targetLineId)
        : list[0]?.id || 1;
      setLineId(chosenId);

      const [loadedLine, plansPayload] = await Promise.all([
        early && early.id === chosenId
          ? early
          : api("GET", `/api/lines/${chosenId}`, undefined, activeToken),
        early && early.id === chosenId && earlyPlans
          ? earlyPlans
          : api(
              "GET",
              `/api/lines/${chosenId}/plans`,
              undefined,
              activeToken
            ).catch(() => ({ activePlan: null, plans: [] })),
      ]);
      setLine(loadedLine);
      setRenameText(loadedLine.name);
      setTarget(loadedLine.target);
      setPresentIds(
        loadedLine.operators.filter((p) => p.present).map((p) => p.id)
      );
      setActivePlan(plansPayload.activePlan || null);
      setPlanHistory(plansPayload.plans || []);

      if (!preserveSelection) {
        setOpId(
          loadedLine.operations[0]?.id ? String(loadedLine.operations[0].id) : ""
        );
        setWorkerId(
          loadedLine.operators[0]?.id ? String(loadedLine.operators[0].id) : ""
        );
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

      if (activeRole === "timer" || activeRole === "admin") {
        const tData = await api(
          "GET",
          `/api/timings?lineId=${chosenId}`,
          undefined,
          activeToken
        ).catch(() => ({ timings: [] }));
        setRecentTimings(tData.timings || []);
      } else {
        setRecentTimings([]);
      }

      if (activeRole === "admin") {
        setDraft(structuredClone(loadedLine));
        const uData = await api("GET", "/api/users", undefined, activeToken).catch(
          () => []
        );
        setUsersList(uData);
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
        setUserEmail(me.email);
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
      setUserEmail(res.email);
      sessionStorage.setItem("lb_token", res.token);
      sessionStorage.setItem("lb_role", res.role);
      setPlan(null);
      setPlanDirty(false);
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
    setUserEmail("");
    setLine(null);
    setDraft(null);
    setPlan(null);
    setPlanDirty(false);
    setActivePlan(null);
    setPlanHistory([]);
    setRecentTimings([]);
    setUsersList([]);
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
    setPlanDirty(false);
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
      setPlanDirty(false);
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

  async function handleRenameLine() {
    setMsg("");
    try {
      await api("PATCH", `/api/lines/${lineId}`, { name: renameText });
      await loadLineData(lineId, token, role);
      setMsg(L("Line renamed.", "লাইনের নাম পরিবর্তন হয়েছে।"));
    } catch (err) {
      setMsg(err.message);
    }
  }

  async function handleDeleteLine() {
    setMsg("");
    try {
      await api("DELETE", `/api/lines/${lineId}`);
      setPlan(null);
      setAcceptedCapacity(null);
      await loadLineData(1, token, role);
      setMsg(L("Line deleted.", "লাইন মুছে ফেলা হয়েছে।"));
    } catch (err) {
      setMsg(err.message);
    }
  }

  async function handleResetDemo() {
    setMsg("");
    try {
      await api("POST", "/api/demo/reset");
      setPlan(null);
      setPlanDirty(false);
      setAcceptedCapacity(null);
      await loadLineData(1, token, role);
      setMsg(
        L(
          "Demo shirt line restored to default sample data.",
          "ডেমো শার্ট লাইনের নমুনা তথ্য রিসেট হয়েছে।"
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

  async function handleCreateUser(e) {
    e.preventDefault();
    setMsg("");
    try {
      await api("POST", "/api/users", {
        name: newUserName,
        email: newUserEmail,
        password: newUserPassword,
        role: newUserRole,
      });
      setNewUserName("");
      setNewUserEmail("");
      setNewUserPassword("");
      const updated = await api("GET", "/api/users");
      setUsersList(updated);
      setMsg(L("User account created.", "নতুন অ্যাকাউন্ট তৈরি হয়েছে।"));
    } catch (err) {
      setMsg(err.message);
    }
  }

  async function handleDeleteUser(id) {
    setMsg("");
    try {
      await api("DELETE", `/api/users/${id}`);
      const updated = await api("GET", "/api/users");
      setUsersList(updated);
      setMsg(L("User removed.", "ব্যবহারকারী মুছে ফেলা হয়েছে।"));
    } catch (err) {
      setMsg(err.message);
    }
  }

  async function submitTiming(secondsVal) {
    if (!opId || !workerId) {
      throw new Error(
        L(
          "This product has no tasks or operators yet.",
          "এই পণ্যে এখনো কাজ বা অপারেটর নেই।"
        )
      );
    }
    const chosenOp = opId;
    const chosenWorker = workerId;
    await api("POST", "/api/timings", {
      lineId,
      operationId: Number(chosenOp),
      operatorId: Number(chosenWorker),
      seconds: secondsVal,
    });
    await loadLineData(lineId, token, role, { preserveSelection: true });
    setOpId(chosenOp);
    setWorkerId(chosenWorker);
    setMsg(L(`Saved ${secondsVal} s.`, `${secondsVal} সেকেন্ড সেভ হয়েছে।`));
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
      resetWatch();
      await submitTiming(seconds);
    } catch (err) {
      setMsg(err.message);
    }
  }

  async function handleManualTiming(e) {
    e.preventDefault();
    setMsg("");
    try {
      const val = Number(manualSeconds);
      await submitTiming(val);
      setManualSeconds("");
    } catch (err) {
      setMsg(err.message);
    }
  }

  async function handleDeleteTiming(timingId) {
    setMsg("");
    try {
      await api("DELETE", `/api/timings/${timingId}`);
      await loadLineData(lineId, token, role, { preserveSelection: true });
      setMsg(L("Timing removed.", "সময়ের রেকর্ড বাদ দেওয়া হয়েছে।"));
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
      setPlanDirty(false);
      setAcceptedCapacity(null);

      const plansPayload = await api("GET", `/api/lines/${lineId}/plans`).catch(
        () => null
      );
      if (plansPayload) {
        setActivePlan(plansPayload.activePlan || null);
        setPlanHistory(plansPayload.plans || []);
      }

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
        setAcceptedCapacity(null);
        setMsg(L("Plan rejected.", "পরিকল্পনা বাতিল হয়েছে।"));
      }
      const plansPayload = await api("GET", `/api/lines/${lineId}/plans`).catch(
        () => null
      );
      if (plansPayload) {
        setActivePlan(plansPayload.activePlan || null);
        setPlanHistory(plansPayload.plans || []);
      }
    } catch (err) {
      setMsg(err.message);
    }
  }

  const opName = (id) =>
    N(line?.operations.find((o) => o.id === id)?.name || `#${id}`);
  const operatorCode = (id) =>
    line?.operators.find((p) => p.id === id)?.code || (id ? `#${id}` : "–");

  const maxStandard = line
    ? Math.max(0, ...line.operations.map((o) => o.standard || 0))
    : 0;
  const slowestOp = line
    ? line.operations.find(
        (o) => o.standard !== null && o.standard === maxStandard
      )
    : null;

  const effectivePlan =
    plan && !plan.missing.length ? plan : activePlan;
  const displayedOutput =
    acceptedCapacity !== null
      ? acceptedCapacity
      : plan && !plan.missing.length
      ? plan.after.capacity
      : activePlan && !activePlan.missing?.length
      ? activePlan.after?.capacity ?? "–"
      : "–";

  // Build station bars when viewing Station Times mode
  const stationBars = (() => {
    if (!line || !effectivePlan?.stations?.length) return [];
    const opById = new Map(line.operations.map((o) => [o.id, o]));
    return effectivePlan.stations.map((s) => {
      const validOps = s.ops.map((id) => opById.get(id)).filter(Boolean);
      const sumStd = validOps.reduce((acc, o) => acc + (o.standard || 0), 0);
      const stationTime = s.operators.length
        ? Math.round((sumStd / s.operators.length) * 10) / 10
        : null;
      return {
        key: s.ops.join("-"),
        label: validOps.map((o) => N(o.name)).join(" + "),
        operatorsLabel: s.operators.map(operatorCode).join(", "),
        stationTime,
      };
    });
  })();
  const maxStationTime = Math.max(
    0,
    ...stationBars.map((b) => b.stationTime || 0)
  );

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
              <a href="#history">{L("Plan history", "পরিকল্পনা")}</a>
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
              {activePlan && (
                <span className="active-pill">
                  {L(
                    `Saved active plan: ${activePlan.after?.capacity ?? 0} pcs/hr (${activePlan.after?.balance ?? 0}%)`,
                    `সক্রিয় পরিকল্পনা: ঘণ্টায় ${activePlan.after?.capacity ?? 0} পিস (${activePlan.after?.balance ?? 0}%)`
                  )}
                </span>
              )}
            </section>

            <section id="chart">
              <div className="chart-head">
                <h2 id="lineName">{line ? N(line.name) : ""}</h2>
                {stationBars.length > 0 && (
                  <div className="seg-tabs">
                    <button
                      type="button"
                      className={chartMode === "operations" ? "active" : ""}
                      onClick={() => setChartMode("operations")}
                    >
                      {L("Operation times", "কাজের সময়")}
                    </button>
                    <button
                      type="button"
                      className={chartMode === "stations" ? "active" : ""}
                      onClick={() => setChartMode("stations")}
                    >
                      {L("Station times", "স্টেশন সময়")}
                    </button>
                  </div>
                )}
              </div>

              <div id="stations">
                {chartMode === "stations" && stationBars.length > 0
                  ? stationBars.map((b) => {
                      const isSlow =
                        b.stationTime !== null &&
                        b.stationTime === maxStationTime;
                      const pct = maxStationTime
                        ? ((b.stationTime || 0) / maxStationTime) * 100
                        : 0;
                      return (
                        <div
                          key={b.key}
                          className={"station" + (isSlow ? " slow" : "")}
                        >
                          <strong>
                            {b.stationTime === null
                              ? "–"
                              : `${b.stationTime}${L(" s", " সে.")}`}
                          </strong>
                          <div className="track">
                            <div className="bar" style={{ height: `${pct}%` }} />
                          </div>
                          <span>{b.label}</span>
                          <small>{b.operatorsLabel}</small>
                        </div>
                      );
                    })
                  : line?.operations.map((o) => {
                      const isSlow =
                        slowestOp &&
                        o.standard !== null &&
                        o.standard === maxStandard;
                      const pct = maxStandard
                        ? ((o.standard || 0) / maxStandard) * 100
                        : 0;
                      const skilledCount = line.operators.filter((p) =>
                        p.skills.includes(o.id)
                      ).length;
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
                          {skilledCount <= 1 && (
                            <span className="risk-badge">
                              {skilledCount === 0
                                ? L("0 skilled", "০ জন দক্ষ")
                                : L("1 skilled risk", "১ জন দক্ষ ঝুঁকি")}
                            </span>
                          )}
                        </div>
                      );
                    })}
              </div>
            </section>

            <section id="admin" hidden={role !== "admin"}>
              <h2>{L("Line setup (admin)", "লাইন সেটআপ (অ্যাডমিন)")}</h2>
              <div className="row-actions">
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
                <button
                  id="resetDemoBtn"
                  type="button"
                  onClick={handleResetDemo}
                >
                  {L("Reset demo line", "ডেমো লাইন রিসেট")}
                </button>
              </div>

              <div className="row-actions">
                <input
                  aria-label="Rename selected line"
                  value={renameText}
                  onChange={(e) => setRenameText(e.target.value)}
                />
                <button type="button" onClick={handleRenameLine}>
                  {L("Rename line", "নাম বদলান")}
                </button>
                <button
                  type="button"
                  className="danger-btn"
                  disabled={products.length <= 1}
                  onClick={handleDeleteLine}
                >
                  {L("Delete line", "লাইন মুছুন")}
                </button>
              </div>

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
                              seconds:
                                e.target.value === "" ? null : e.target.value,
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

                  <h3>
                    {L(
                      "Operators and skills (★ = main skill)",
                      "অপারেটর ও দক্ষতা (★ = প্রধান দক্ষতা)"
                    )}
                  </h3>
                  <div id="team">
                    {draft.operators.map((p, idx) => (
                      <div key={p.id} className="person">
                        <input
                          type="text"
                          className="op-code-input"
                          aria-label="Operator code"
                          value={p.code}
                          onChange={(e) => {
                            const nextOps = [...draft.operators];
                            nextOps[idx] = { ...p, code: e.target.value };
                            setDraft({ ...draft, operators: nextOps });
                          }}
                        />
                        {draft.operations.map((o) => {
                          const checked = p.skills.includes(o.id);
                          const isPrimary = p.skills[0] === o.id;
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
                              {checked && (
                                <button
                                  type="button"
                                  className={
                                    "star-btn" + (isPrimary ? " primary" : "")
                                  }
                                  title={L(
                                    "Set as main skill",
                                    "প্রধান দক্ষতা করুন"
                                  )}
                                  onClick={(e) => {
                                    e.preventDefault();
                                    const nextOps = [...draft.operators];
                                    const reordered = [
                                      o.id,
                                      ...p.skills.filter((id) => id !== o.id),
                                    ];
                                    nextOps[idx] = { ...p, skills: reordered };
                                    setDraft({ ...draft, operators: nextOps });
                                  }}
                                >
                                  ★
                                </button>
                              )}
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

                  <h3>{L("Recent timings (audit & undo)", "সাম্প্রতিক সময়")}</h3>
                  {recentTimings.length === 0 ? (
                    <p style={{ color: "var(--mute)", fontSize: ".9rem" }}>
                      {L("No individual timing entries yet.", "এখনো কোনো রেকর্ড নেই।")}
                    </p>
                  ) : (
                    <div className="history-list">
                      {recentTimings.slice(0, 8).map((t) => (
                        <div key={t.id} className="history-item">
                          <span>
                            <strong>{opName(t.operationId)}</strong> ·{" "}
                            {operatorCode(t.operatorId)} ·{" "}
                            <strong>{t.seconds} s</strong>
                          </span>
                          <button
                            type="button"
                            onClick={() => handleDeleteTiming(t.id)}
                          >
                            {L("Undo", "বাদ দিন")}
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  <h3>{L("User accounts", "ব্যবহারকারী অ্যাকাউন্ট")}</h3>
                  <div className="history-list">
                    {usersList.map((u) => (
                      <div key={u.id} className="history-item">
                        <span>
                          <strong>{u.name}</strong> ({u.email}) —{" "}
                          <span className="status-badge">{u.role}</span>
                        </span>
                        <button
                          type="button"
                          disabled={u.email === userEmail}
                          onClick={() => handleDeleteUser(u.id)}
                        >
                          {L("Remove", "মুছুন")}
                        </button>
                      </div>
                    ))}
                  </div>
                  <form className="person" onSubmit={handleCreateUser}>
                    <input
                      type="text"
                      placeholder={L("Name", "নাম")}
                      value={newUserName}
                      onChange={(e) => setNewUserName(e.target.value)}
                      required
                    />
                    <input
                      type="email"
                      placeholder={L("Email", "ইমেইল")}
                      value={newUserEmail}
                      onChange={(e) => setNewUserEmail(e.target.value)}
                      required
                    />
                    <select
                      aria-label="User role"
                      value={newUserRole}
                      onChange={(e) => setNewUserRole(e.target.value)}
                    >
                      <option value="supervisor">supervisor</option>
                      <option value="timer">timer</option>
                      <option value="admin">admin</option>
                    </select>
                    <input
                      type="password"
                      placeholder={L("Password (8+ chars)", "পাসওয়ার্ড (৮+ অক্ষর)")}
                      value={newUserPassword}
                      onChange={(e) => setNewUserPassword(e.target.value)}
                      required
                    />
                    <button type="submit">
                      {L("Add user", "ব্যবহারকারী যোগ করুন")}
                    </button>
                  </form>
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

              <form className="manual-row" onSubmit={handleManualTiming}>
                <input
                  type="number"
                  step="0.1"
                  min="0.1"
                  max="3600"
                  placeholder={L("Manual s", "সেকেন্ড")}
                  aria-label="Manual seconds"
                  value={manualSeconds}
                  onChange={(e) => setManualSeconds(e.target.value)}
                />
                <button type="submit">
                  {L("Save", "সেভ")}
                </button>
              </form>

              {recentTimings.length > 0 && (
                <div className="timing-log">
                  <h3>{L("Recent timings", "সাম্প্রতিক সময়")}</h3>
                  {recentTimings.slice(0, 5).map((t) => (
                    <div key={t.id} className="timing-row">
                      <span>
                        {opName(t.operationId)} · {operatorCode(t.operatorId)} ·{" "}
                        <strong>{t.seconds} s</strong>
                      </span>
                      <button
                        type="button"
                        onClick={() => handleDeleteTiming(t.id)}
                      >
                        {L("Undo", "বাদ")}
                      </button>
                    </div>
                  ))}
                </div>
              )}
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
                          if (plan) setPlanDirty(true);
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
                    onChange={(e) => {
                      setTarget(e.target.value);
                      if (plan) setPlanDirty(true);
                    }}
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

              {planDirty && (
                <p className="stale-note">
                  {L(
                    "Attendance or target changed — click Suggest a plan to recalculate.",
                    "উপস্থিতি বা লক্ষ্য বদলেছে — আবার পরিকল্পনা দেখান।"
                  )}
                </p>
              )}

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

            <section id="history">
              <h2>{L("Saved plan decisions", "সংরক্ষিত পরিকল্পনার ইতিহাস")}</h2>
              {planHistory.length === 0 ? (
                <p style={{ color: "var(--mute)", margin: 0 }}>
                  {L(
                    "No plans saved for this line yet.",
                    "এই লাইনের জন্য এখনো কোনো পরিকল্পনা সেভ হয়নি।"
                  )}
                </p>
              ) : (
                <div className="history-list">
                  {planHistory.map((h) => (
                    <div key={h.planId} className="history-item">
                      <div>
                        <span className={`status-badge ${h.status}`}>
                          {h.status}
                        </span>{" "}
                        <strong>
                          {h.missing?.length
                            ? L("Incomplete", "অসম্পূর্ণ")
                            : `${h.before?.capacity ?? 0} → ${h.after?.capacity ?? 0} ${L("pcs/hr", "পিস/ঘণ্টা")} (${h.after?.balance ?? 0}%)`}
                        </strong>
                        {h.decidedBy && (
                          <span style={{ color: "var(--mute)", marginLeft: 8 }}>
                            · {h.decidedBy}
                          </span>
                        )}
                      </div>
                      <small style={{ color: "var(--mute)" }}>
                        {L("Target", "লক্ষ্য")}: {h.target} ·{" "}
                        {h.decidedAt || h.createdAt
                          ? new Date(h.decidedAt || h.createdAt).toLocaleString()
                          : ""}
                      </small>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}
      </main>
    </>
  );
}
