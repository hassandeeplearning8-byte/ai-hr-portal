import { NextResponse } from "next/server";

import { isAdminAuthenticated } from "@/lib/auth-server";
import { checkIntegrationStatus, setIntegrationSetting } from "@/lib/db";

export async function POST(request: Request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = (await request.json()) as {
      geminiApiKey?: string;
      googleDriveRefreshToken?: string;
    };

    if (body.geminiApiKey !== undefined) {
      const trimmed = body.geminiApiKey.trim();
      if (!trimmed) {
        return NextResponse.json({ error: "Gemini API key cannot be empty." }, { status: 400 });
      }
      await setIntegrationSetting("gemini_api_key", trimmed);
    }

    if (body.googleDriveRefreshToken !== undefined) {
      const trimmed = body.googleDriveRefreshToken.trim();
      if (!trimmed) {
        return NextResponse.json({ error: "Google Drive refresh token cannot be empty." }, { status: 400 });
      }
      await setIntegrationSetting("google_drive_refresh_token", trimmed);
    }

    const integrations = await checkIntegrationStatus();
    return NextResponse.json({ success: true, integrations });
  } catch (error) {
    console.error("Failed to save integration settings:", error);
    return NextResponse.json({ error: "Failed to save integration settings." }, { status: 500 });
  }
}
