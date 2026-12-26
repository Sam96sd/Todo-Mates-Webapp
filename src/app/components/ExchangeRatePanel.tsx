import { useEffect, useState, type CSSProperties, type FormEvent } from "react";
import type { AdminExchange, ExchangeConfig } from "../../lib/api";
import { formatSyp, usdToSyp } from "../../lib/pricing";
import { useLanguage, interpolate } from "../i18n/LanguageContext";

interface ExchangeRatePanelProps {
  exchange: AdminExchange;
  onSave: (config: ExchangeConfig) => Promise<void>;
  onRefresh: () => Promise<void>;
}

const ROUND_STEPS = [1, 5, 10, 25, 50, 100];
const SAMPLE_USD = 15;

const fieldStyle: CSSProperties = {
  width: "100%",
  padding: "10px 12px",
  border: "1px solid rgba(44,26,14,0.25)",
  borderRadius: "4px",
  backgroundColor: "#F4ECD8",
  color: "#2C1A0E",
  fontSize: "0.95rem",
};
const labelStyle: CSSProperties = { display: "block", color: "#2C1A0E", fontSize: "0.85rem", fontWeight: 600, marginBottom: "6px" };
const hintStyle: CSSProperties = { color: "#6B5340", fontSize: "0.78rem", marginTop: "4px" };

function toDraft({ mode, manualRate, margin, roundStep }: ExchangeConfig) {
  return { mode, manualRate: String(manualRate), margin: String(margin), roundStep };
}

export function ExchangeRatePanel({ exchange, onSave, onRefresh }: ExchangeRatePanelProps) {
  const { t, language } = useLanguage();
  const text = t.exchange;
  const [draft, setDraft] = useState(() => toDraft(exchange));
  const [busy, setBusy] = useState<"save" | "refresh" | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    setDraft(toDraft(exchange));
  }, [exchange.mode, exchange.manualRate, exchange.margin, exchange.roundStep]);

  const { state } = exchange;
  const manualRate = Number(draft.manualRate);
  const margin = Number(draft.margin);
  const usesAutoRate = draft.mode === "auto" && state.rate !== null;
  const finalRate = usesAutoRate ? (state.rate as number) + margin : manualRate;
  const isValid = manualRate >= 20 && manualRate <= 2000 && draft.margin !== "" && margin >= 0 && margin <= 100;

  const formatDate = (iso: string) =>
    new Date(iso).toLocaleString(language === "ar" ? "ar-SY-u-nu-latn" : "en-GB", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: "Asia/Damascus",
    });

  const run = async (kind: "save" | "refresh", action: () => Promise<void>, done: string) => {
    setBusy(kind);
    setMessage(null);
    try {
      await action();
      setMessage({ ok: true, text: done });
    } catch {
      setMessage({ ok: false, text: text.failed });
    } finally {
      setBusy(null);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!isValid) return;
    run("save", () => onSave({ mode: draft.mode, manualRate, margin, roundStep: draft.roundStep }), text.saved);
  };

  return (
    <section aria-labelledby="exchange-title" style={{ backgroundColor: "#F4ECD8", padding: "40px 0 0" }}>
      <div className="max-w-6xl mx-auto px-6">
        <form
          onSubmit={handleSubmit}
          style={{ backgroundColor: "#EDE0C4", border: "1px solid rgba(44,26,14,0.18)", borderRadius: "8px", padding: "24px" }}
        >
          <h2 id="exchange-title" style={{ color: "#2C1A0E", fontSize: "1.3rem", fontWeight: 700 }}>{text.title}</h2>
          <p style={{ ...hintStyle, marginBottom: "18px" }}>{text.unitNote}</p>

          <div role="radiogroup" aria-label={text.title} className="flex flex-wrap gap-3 mb-5">
            {(["auto", "manual"] as const).map((mode) => {
              const isActive = draft.mode === mode;
              return (
                <label
                  key={mode}
                  style={{
                    padding: "8px 18px",
                    borderRadius: "4px",
                    border: `1px solid ${isActive ? "#2D5016" : "rgba(44,26,14,0.25)"}`,
                    backgroundColor: isActive ? "#2D5016" : "transparent",
                    color: isActive ? "#F4ECD8" : "#2C1A0E",
                    fontSize: "0.9rem",
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
                >
                  <input
                    type="radio"
                    name="exchange-mode"
                    checked={isActive}
                    onChange={() => setDraft({ ...draft, mode })}
                    style={{ marginInlineEnd: "8px", accentColor: "#c5e87a" }}
                  />
                  {text[mode]}
                </label>
              );
            })}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="exchange-manual" style={labelStyle}>{text.manualRate}</label>
              <input
                id="exchange-manual"
                type="number"
                inputMode="decimal"
                step="any"
                min={20}
                max={2000}
                required
                value={draft.manualRate}
                onChange={(e) => setDraft({ ...draft, manualRate: e.target.value })}
                style={fieldStyle}
              />
              <p style={hintStyle}>{draft.mode === "auto" ? text.manualHintAuto : text.manualHint}</p>
            </div>
            <div>
              <label htmlFor="exchange-margin" style={labelStyle}>{text.margin}</label>
              <input
                id="exchange-margin"
                type="number"
                inputMode="decimal"
                step="any"
                min={0}
                max={100}
                required
                disabled={draft.mode === "manual"}
                value={draft.margin}
                onChange={(e) => setDraft({ ...draft, margin: e.target.value })}
                style={{ ...fieldStyle, opacity: draft.mode === "manual" ? 0.5 : 1 }}
              />
              <p style={hintStyle}>{text.marginHint}</p>
            </div>
            <div>
              <label htmlFor="exchange-step" style={labelStyle}>{text.roundStep}</label>
              <select
                id="exchange-step"
                value={draft.roundStep}
                onChange={(e) => setDraft({ ...draft, roundStep: Number(e.target.value) })}
                style={fieldStyle}
              >
                {ROUND_STEPS.map((step) => (
                  <option key={step} value={step}>{step}</option>
                ))}
              </select>
              <p style={hintStyle}>{text.roundHint}</p>
            </div>
          </div>

          {draft.mode === "auto" && (
            <div style={{ marginTop: "18px", color: "#2C1A0E", fontSize: "0.88rem", lineHeight: 1.8 }}>
              {state.results.map((r) => (
                <div key={r.name}>
                  <strong>{r.name}:</strong>{" "}
                  {r.rate !== null ? r.rate : <span style={{ color: "#a03024" }}>{text.unavailable} (<bdi>{r.error}</bdi>)</span>}
                </div>
              ))}
              {state.updatedAt && <div>{interpolate(text.updatedAt, { date: formatDate(state.updatedAt) })}</div>}
              {state.rate === null && <div style={{ color: "#a03024", fontWeight: 600 }}>{text.noAutoRate}</div>}
            </div>
          )}

          {isValid && (
            <p style={{ marginTop: "16px", color: "#2D5016", fontWeight: 700 }}>
              {interpolate(text.preview, {
                rate: Number(finalRate.toFixed(2)),
                usd: SAMPLE_USD,
                price: formatSyp(usdToSyp(SAMPLE_USD, { rate: finalRate, roundStep: draft.roundStep }), language),
              })}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-3 mt-4">
            <button
              type="submit"
              disabled={!isValid || busy !== null}
              className="disabled:opacity-50"
              style={{ padding: "9px 22px", borderRadius: "4px", border: "none", backgroundColor: "#B85C38", color: "#F4ECD8", fontWeight: 700, cursor: "pointer" }}
            >
              {busy === "save" ? text.saving : text.save}
            </button>
            {exchange.mode === "auto" && draft.mode === "auto" && (
              <button
                type="button"
                disabled={busy !== null}
                onClick={() => run("refresh", onRefresh, text.refreshed)}
                className="disabled:opacity-50"
                style={{ padding: "9px 18px", borderRadius: "4px", border: "1px solid rgba(44,26,14,0.3)", backgroundColor: "transparent", color: "#2C1A0E", cursor: "pointer" }}
              >
                {busy === "refresh" ? text.refreshing : text.refresh}
              </button>
            )}
            <span role="status" style={{ color: message?.ok ? "#2D5016" : "#a03024", fontSize: "0.88rem", fontWeight: 600 }}>
              {message?.text}
            </span>
          </div>
        </form>
      </div>
    </section>
  );
}
