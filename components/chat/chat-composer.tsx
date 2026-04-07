"use client";

import type { FormEvent } from "react";
import { useState } from "react";

interface ChatComposerProps {
  placeholder: string;
  disabled?: boolean;
  loading?: boolean;
  onSubmit: (message: string) => Promise<void> | void;
}

export function ChatComposer({ placeholder, disabled, loading, onSubmit }: ChatComposerProps) {
  const [value, setValue] = useState("");

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const nextValue = value.trim();
    if (!nextValue || disabled || loading) return;
    setValue("");
    await onSubmit(nextValue);
  }

  return (
    <form className="chat-composer" onSubmit={handleSubmit}>
      <textarea
        className="chat-composer__input"
        rows={4}
        value={value}
        onChange={(event) => setValue(event.target.value)}
        placeholder={placeholder}
        disabled={disabled}
      />
      <button className="chat-composer__submit" type="submit" disabled={disabled || loading || !value.trim()}>
        {loading ? "分析中..." : "发送"}
      </button>
    </form>
  );
}
