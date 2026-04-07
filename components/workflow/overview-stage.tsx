interface OverviewStageProps {
  runtimeSummary: string;
  projectName?: string;
  stats: {
    logicNodes: number;
    entries: number;
    steps: number;
    calls: number;
  };
}

const summaryFallback = "导入后会在这里显示这个项目是干什么的、入口在哪，以及大致怎么运行。";
const SUMMARY_MAX_LENGTH = 140;

function clampSummary(summary: string) {
  const normalized = summary.replace(/\s+/g, " ").trim();
  if (!normalized) return summaryFallback;
  if (normalized.length <= SUMMARY_MAX_LENGTH) return normalized;
  return `${normalized.slice(0, SUMMARY_MAX_LENGTH).trim()}...`;
}

export function OverviewStage({ runtimeSummary, projectName, stats }: OverviewStageProps) {
  const metrics = [
    { label: "节点", value: String(stats.logicNodes).padStart(2, "0"), accent: "logic mesh" },
    { label: "入口", value: String(stats.entries).padStart(2, "0"), accent: "entry anchors" },
    { label: "末端", value: String(stats.steps).padStart(2, "0"), accent: "leaf steps" },
    { label: "调用", value: String(stats.calls).padStart(2, "0"), accent: "call edges" },
  ];

  return (
    <section className="overview-stage">
      <div className="overview-stage__intro">
        <div>
          <div className="section-eyebrow">Overview</div>
          <h2>{projectName ? `${projectName} 的项目介绍` : "先导入项目，再看项目介绍"}</h2>
        </div>
      </div>

      <div className="overview-stage__matrix">
        <div className="overview-stage__narrative">
          <p className="overview-stage__summary">{clampSummary(runtimeSummary)}</p>
        </div>

        <div className="overview-stage__stats">
          {metrics.map((metric, index) => (
            <article key={metric.label} className={`metric-tile metric-tile--${index + 1}`}>
              <span>{metric.label}</span>
              <strong>{metric.value}</strong>
              <small>{metric.accent}</small>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
