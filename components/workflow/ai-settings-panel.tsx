"use client";

import { FormEvent, useEffect, useState } from "react";

interface AiSettingsFormValue {
  baseURL: string;
  apiKey: string;
  model: string;
}

interface AiSettingsStatus {
  configured: boolean;
  model: string | null;
  updatedAt: string | null;
}

interface AiSettingsPanelProps {
  open: boolean;
  loading: boolean;
  saving: boolean;
  initialValues: AiSettingsFormValue;
  status: AiSettingsStatus;
  error: string | null;
  saveMessage: string | null;
  onClose: () => void;
  onSave: (values: AiSettingsFormValue) => Promise<void>;
}

export function AiSettingsPanel({
  open,
  loading,
  saving,
  initialValues,
  status,
  error,
  saveMessage,
  onClose,
  onSave,
}: AiSettingsPanelProps) {
  const [form, setForm] = useState<AiSettingsFormValue>(initialValues);

  useEffect(() => {
    if (open) {
      setForm(initialValues);
    }
  }, [initialValues, open]);

  if (!open) return null;

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    await onSave(form);
  }

  return (
    <div className="ai-settings-panel__backdrop" role="presentation" onClick={onClose}>
      <aside
        className="ai-settings-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="ai-settings-title"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="ai-settings-panel__header">
          <div>
            <div className="section-eyebrow">AI Settings</div>
            <h2 id="ai-settings-title">配置兼容 OpenAI 的 URL、Key 和 Model</h2>
          </div>
          <button type="button" className="ghost-button ai-settings-panel__close" onClick={onClose}>
            关闭
          </button>
        </div>

        <div className="ai-settings-panel__status">
          <span>{status.configured ? "已配置" : "未配置"}</span>
          <strong>{status.configured ? `当前模型 ${status.model ?? "-"}` : "保存后项目问答会立即生效"}</strong>
          <p>未在页面保存完整配置时，系统仍会继续尝试使用 .env.local 里的 OPENAI_BASE_URL、OPENAI_API_KEY、OPENAI_MODEL。</p>
        </div>

        <form className="ai-settings-form" onSubmit={handleSubmit}>
          <label className="import-panel__field">
            <span>兼容 OpenAI 的 URL</span>
            <input
              value={form.baseURL}
              onChange={(event) => setForm((current) => ({ ...current, baseURL: event.target.value }))}
              placeholder="例如：https://api.openai.com/v1"
              className="ai-settings-form__input"
              autoComplete="off"
            />
          </label>

          <label className="import-panel__field">
            <span>API Key</span>
            <input
              type="password"
              value={form.apiKey}
              onChange={(event) => setForm((current) => ({ ...current, apiKey: event.target.value }))}
              placeholder="输入你的 API Key"
              className="ai-settings-form__input"
              autoComplete="off"
            />
          </label>

          <label className="import-panel__field">
            <span>Model</span>
            <input
              value={form.model}
              onChange={(event) => setForm((current) => ({ ...current, model: event.target.value }))}
              placeholder="例如：gpt-4o-mini 或自定义模型名"
              className="ai-settings-form__input"
              autoComplete="off"
            />
          </label>

          {loading ? <div className="ai-settings-form__hint">正在读取已保存设置...</div> : null}
          {error ? <div className="import-panel__error">{error}</div> : null}
          {saveMessage ? <div className="ai-settings-form__success">{saveMessage}</div> : null}

          <div className="ai-settings-form__actions">
            <button type="submit" className="import-panel__submit" disabled={saving}>
              {saving ? "保存中..." : "保存设置"}
            </button>
          </div>
        </form>
      </aside>
    </div>
  );
}
