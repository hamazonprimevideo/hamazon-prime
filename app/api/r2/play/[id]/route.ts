
import { NextResponse } from "next/server";
import { GetObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { createClient } from "@supabase/supabase-js";
import { r2, R2_BUCKET } from "@/lib/r2";
import { getAuthenticatedUser, ADMIN_USER_ID } from "@/lib/server-auth";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getAuthenticatedUser(request);

    if (!user) {
      return NextResponse.json(
        { error: "ログインしてください。" },
        { status: 401 }
      );
    }

    const { id } = await context.params;

    const authorization = request.headers.get("authorization");
    const token = authorization!.slice(7);

    const supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
      {
        global: {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        },
        auth: {
          persistSession: false,
          autoRefreshToken: false,
          detectSessionInUrl: false,
        },
      }
    );

    const { data: video, error } = await supabase
      .from("videos")
      .select("id, video_url, published")
      .eq("id", id)
      .maybeSingle();

    if (error || !video || (!video.published && user.id !== ADMIN_USER_ID)) {
      return NextResponse.json(
        { error: "動画が見つからないか、再生する権限がありません。" },
        { status: 404 }
      );
    }

    if (!video.video_url) {
      return NextResponse.json(
        { error: "動画ファイルが登録されていません。" },
        { status: 404 }
      );
    }

    if (!video.video_url.startsWith("videos/")) {
      return NextResponse.json({
        url: video.video_url,
      });
    }

    const command = new GetObjectCommand({
      Bucket: R2_BUCKET,
      Key: video.video_url,
    });

    const url = await getSignedUrl(r2, command, {
      expiresIn: 3600,
    });

    return NextResponse.json({ url });
  } catch (error) {
    console.error("R2 playback URL error:", error);

    return NextResponse.json(
      { error: "再生用URLの取得に失敗しました。" },
      { status: 500 }
    );
  }
}
