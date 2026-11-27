import { useEffect, useState } from "react";
import {
  Cpu,
  FolderGit2,
  Loader2,
  Map as MapIcon,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import type {
  AtlasBundle,
  DetectedProviderStatus,
  LLMProviderId,
  ProgressEvent,
} from "../types";

interface StudioLauncherProps {
  onBundleLoaded: (bundle: AtlasBundle) => void;
}

export function StudioLauncher({ onBundleLoaded }: StudioLauncherProps) {
  const [target, setTarget] = useState(".");
  const [branch, setBranch] = useState("");
  const [lang, setLang] = useState<"en" | "zh">("zh");
  const [useAi, setUseAi] = useState(false);
  const [provider, setProvider] = useState<LLMProviderId>("ollama");
  const [model, setModel] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [baseUrl, setBaseUrl] = useState("");
  const [providers, setProviders] = useState<DetectedProviderStatus[]>([]);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState<ProgressEvent | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/providers")
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { providers?: DetectedProviderStatus[] } | null) => {
        if (data?.providers) {
          setProviders(data.providers);
          const ready = data.providers.find((p) => p.configured);
          if (ready) {
            setProvider(ready.provider);
            setModel(ready.defaultModel);
          }
        }
      })
      .catch(() => {});
  }, []);

  const selectedProviderMeta = providers.find((p) => p.provider === provider);

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!target.trim()) return;
    setRunning(true);
    setError(null);
    setProgress({ stage: "ingest", message: "Starting CodeAtlas pipeline...", progress: 5 });

    try {
      const res = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          target: target.trim(),
          branch: branch.trim() || undefined,
          lang,
          noAi: !useAi,
          llm: useAi
            ? {
                provider,
                model: model.trim() || undefined,
                apiKey: apiKey.trim() || undefined,
                baseUrl: baseUrl.trim() || undefined,
              }
            : undefined,
        }),
      });

      if (!res.ok || !res.body) {
        const text = await res.text().catch(() => "Analysis failed");
        throw new Error(text);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const chunks = buffer.split("\n\n");
        buffer = chunks.pop() ?? "";

        for (const chunk of chunks) {
          const eventLine = chunk.split("\n").find((l) => l.startsWith("event:"));
          const dataLine = chunk.split("\n").find((l) => l.startsWith("data:"));
          if (!dataLine) continue;
          const eventName = eventLine?.slice(6).trim() ?? "message";
          const payload = JSON.parse(dataLine.slice(5).trim());

          if (eventName === "progress") {
            setProgress(payload as ProgressEvent);
          } else if (eventName === "result") {
            onBundleLoaded(payload as AtlasBundle);
            return;
          } else if (eventName === "error") {
            throw new Error(payload.error || "Unknown analysis error");
          }
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-slate-950 px-4 py-12 text-slate-100">
      <div className="w-full max-w-2xl">
        {/* Hero */}
        <div className="mb-8 text-center">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-sky-400 shadow-lg shadow-indigo-500/30">
            <MapIcon className="h-7 w-7 text-white" />
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight text-white">
            CodeAtlas Studio
          </h1>
          <p className="mt-2 text-sm text-slate-400">
            Local-first static dependency architecture canvas + synced progressive source code tour.
          </p>
        </div>

        {/* Form card */}
        <form
          onSubmit={handleAnalyze}
          className="space-y-5 rounded-2xl border border-slate-800 bg-slate-900/90 p-6 shadow-2xl backdrop-blur-xl"
        >
          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-400">
              Repository Target (Local Path, GitHub URL, or owner/repo)
            </label>
            <div className="relative">
              <FolderGit2 className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
              <input
                type="text"
                value={target}
                onChange={(e) => setTarget(e.target.value)}
                placeholder=".  or  https://github.com/owner/repo"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 py-2.5 pl-10 pr-3 font-mono text-sm text-slate-100 outline-none transition focus:border-sky-400"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-400">
                Branch (Optional)
              </label>
              <input
                type="text"
                value={branch}
                onChange={(e) => setBranch(e.target.value)}
                placeholder="main"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-xs text-slate-100 outline-none focus:border-sky-400"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-400">
                Tour Language
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setLang("zh")}
                  className={[
                    "rounded-xl border py-2 text-xs font-medium transition",
                    lang === "zh"
                      ? "border-sky-500 bg-sky-500/15 text-sky-300"
                      : "border-slate-700 bg-slate-950 text-slate-400",
                  ].join(" ")}
                >
                  简体中文
                </button>
                <button
                  type="button"
                  onClick={() => setLang("en")}
                  className={[
                    "rounded-xl border py-2 text-xs font-medium transition",
                    lang === "en"
                      ? "border-sky-500 bg-sky-500/15 text-sky-300"
                      : "border-slate-700 bg-slate-950 text-slate-400",
                  ].join(" ")}
                >
                  English
                </button>
              </div>
            </div>
          </div>

          {/* Analysis Mode Toggle */}
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setUseAi(false)}
              className={[
                "flex items-start gap-2.5 rounded-xl border p-3 text-left transition",
                !useAi
                  ? "border-emerald-500/60 bg-emerald-500/10"
                  : "border-slate-800 bg-slate-950/60 hover:border-slate-700",
              ].join(" ")}
            >
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
              <div>
                <div className="text-xs font-bold text-slate-100">Zero-Key Static Mode</div>
                <div className="mt-0.5 text-[11px] text-slate-400">
                  100% offline, instant real graph + heuristic tour
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setUseAi(true)}
              className={[
                "flex items-start gap-2.5 rounded-xl border p-3 text-left transition",
                useAi
                  ? "border-indigo-500/60 bg-indigo-500/15"
                  : "border-slate-800 bg-slate-950/60 hover:border-slate-700",
              ].join(" ")}
            >
              <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-indigo-400" />
              <div>
                <div className="text-xs font-bold text-slate-100">AI-Enhanced Mode</div>
                <div className="mt-0.5 text-[11px] text-slate-400">
                  OpenAI, Anthropic, Gemini, or local Ollama
                </div>
              </div>
            </button>
          </div>

          {useAi && (
            <div className="space-y-3 rounded-xl border border-slate-800 bg-slate-950/70 p-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-[11px] text-slate-400">Provider</label>
                  <select
                    value={provider}
                    onChange={(e) => {
                      const p = e.target.value as LLMProviderId;
                      setProvider(p);
                      const meta = providers.find((item) => item.provider === p);
                      setModel(meta?.defaultModel ?? "");
                    }}
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-100"
                  >
                    <option value="ollama">Ollama (Local & Free)</option>
                    <option value="openai">OpenAI / Compatible</option>
                    <option value="anthropic">Anthropic Claude</option>
                    <option value="gemini">Google Gemini</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] text-slate-400">Model</label>
                  {provider === "ollama" && selectedProviderMeta?.models && selectedProviderMeta.models.length > 0 ? (
                    <select
                      value={model}
                      onChange={(e) => setModel(e.target.value)}
                      className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-100"
                    >
                      {selectedProviderMeta.models.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type="text"
                      value={model}
                      onChange={(e) => setModel(e.target.value)}
                      placeholder={selectedProviderMeta?.defaultModel ?? "gpt-4o-mini"}
                      className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 font-mono text-xs text-slate-100"
                    />
                  )}
                </div>
              </div>

              {provider !== "ollama" && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-[11px] text-slate-400">
                      API Key (optional if env var set)
                    </label>
                    <input
                      type="password"
                      value={apiKey}
                      onChange={(e) => setApiKey(e.target.value)}
                      placeholder={
                        selectedProviderMeta?.configured
                          ? "Detected from environment"
                          : "sk-..."
                      }
                      className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 font-mono text-xs text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] text-slate-400">
                      Custom Base URL (optional)
                    </label>
                    <input
                      type="text"
                      value={baseUrl}
                      onChange={(e) => setBaseUrl(e.target.value)}
                      placeholder="https://api.openai.com/v1"
                      className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 font-mono text-xs text-slate-100"
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          {running && progress && (
            <div className="rounded-xl border border-sky-500/30 bg-sky-500/10 p-3">
              <div className="flex items-center justify-between text-xs text-sky-300">
                <span className="inline-flex items-center gap-2 font-medium">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  {progress.message}
                </span>
                <span className="font-mono">{progress.progress}%</span>
              </div>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-sky-400 transition-all duration-300"
                  style={{ width: `${progress.progress}%` }}
                />
              </div>
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={running}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-sky-500 py-3 text-sm font-bold text-white shadow-lg shadow-indigo-500/25 transition hover:brightness-110 disabled:opacity-50"
          >
            {running ? <Loader2 className="h-4 w-4 animate-spin" /> : <Cpu className="h-4 w-4" />}
            {running ? "Analyzing Repository..." : "Generate Interactive Architecture Atlas"}
          </button>
        </form>
      </div>
    </div>
  );
}
