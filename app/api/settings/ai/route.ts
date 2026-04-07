import { NextResponse } from "next/server";
import { readAppAiSettings, writeAppAiSettings } from "@/lib/server/storage";

function normalizeField(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

export async function GET() {
  try {
    const settings = await readAppAiSettings();
    const form = {
      baseURL: settings?.baseURL ?? "",
      apiKey: settings?.apiKey ?? "",
      model: settings?.model ?? "",
    };

    return NextResponse.json({
      settings: form,
      status: {
        configured: Boolean(form.baseURL && form.apiKey && form.model),
        model: form.model || null,
        updatedAt: settings?.updatedAt ?? null,
      },
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "读取 AI 设置失败" },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as Record<string, unknown>;
    const settings = await writeAppAiSettings({
      baseURL: normalizeField(body.baseURL),
      apiKey: normalizeField(body.apiKey),
      model: normalizeField(body.model),
    });

    return NextResponse.json({
      success: true,
      settings: {
        baseURL: settings.baseURL,
        apiKey: settings.apiKey,
        model: settings.model,
      },
      status: {
        configured: Boolean(settings.baseURL && settings.apiKey && settings.model),
        model: settings.model || null,
        updatedAt: settings.updatedAt,
      },
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "保存 AI 设置失败" },
      { status: 500 },
    );
  }
}
