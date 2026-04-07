"use client";

interface CodeDrawerProps {
  open: boolean;
  title?: string;
  path?: string;
  codeRange?: string;
  summary?: string;
  code?: string;
  onClose: () => void;
  embedded?: boolean;
}

export function CodeDrawer({ open, title, path, codeRange, summary, code, onClose, embedded = false }: CodeDrawerProps) {
  if (embedded) {
    return (
      <section className="embedded-code-panel">
        <div className="embedded-code-panel__meta">
          <div>
            <div className="section-eyebrow">Source Lens</div>
            <h3>{title ?? "代码预览"}</h3>
            <p>{path} {codeRange ? `· ${codeRange}` : ""}</p>
            {summary ? <p>{summary}</p> : null}
          </div>
          <button type="button" className="ghost-button" onClick={onClose}>
            关闭
          </button>
        </div>
        <pre className="embedded-code-panel__body">{code || "选择一个最小节点查看源码。"}</pre>
      </section>
    );
  }

  return (
    <aside
      style={{
        position: "fixed",
        top: 24,
        right: open ? 24 : -720,
        bottom: 24,
        width: 680,
        transition: "right 220ms ease",
        zIndex: 30,
        borderRadius: 28,
        border: "1px solid rgba(255,255,255,0.12)",
        background: "linear-gradient(180deg, rgba(21,21,28,0.98), rgba(8,8,12,0.98))",
        boxShadow: "0 30px 80px rgba(0,0,0,0.48)",
        display: "flex",
        flexDirection: "column",
        overflow: "hidden",
      }}
    >
      <div style={{ padding: 22, borderBottom: "1px solid rgba(255,255,255,0.08)", display: "flex", justifyContent: "space-between", gap: 12 }}>
        <div>
          <div style={{ color: "#d9af62", fontSize: 12, letterSpacing: "0.12em", textTransform: "uppercase" }}>Source Lens</div>
          <h2 style={{ margin: "8px 0 6px", fontSize: 26 }}>{title ?? "代码预览"}</h2>
          <div style={{ color: "#bdb5aa", fontSize: 13 }}>{path} {codeRange ? `· ${codeRange}` : ""}</div>
          {summary ? <p style={{ margin: "10px 0 0", color: "#d7d0c6", fontSize: 14, lineHeight: 1.6 }}>{summary}</p> : null}
        </div>
        <button
          onClick={onClose}
          style={{ borderRadius: 999, height: 38, padding: "0 16px", border: "1px solid rgba(255,255,255,0.12)", background: "rgba(255,255,255,0.04)", color: "#f6f0e9" }}
        >
          关闭
        </button>
      </div>
      <div style={{ flex: 1, overflow: "auto", padding: 22 }}>
        <pre
          style={{
            margin: 0,
            padding: 20,
            borderRadius: 20,
            background: "rgba(255,255,255,0.04)",
            color: "#f7f2ed",
            fontFamily: '"Cascadia Code", "Fira Code", monospace',
            fontSize: 13,
            lineHeight: 1.7,
            whiteSpace: "pre-wrap",
            wordBreak: "break-word",
          }}
        >
          {code || "选择一个最小节点查看源码。"}
        </pre>
      </div>
    </aside>
  );
}
