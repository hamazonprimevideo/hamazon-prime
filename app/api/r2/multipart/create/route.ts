
import { NextResponse } from "next/server";
import { CreateMultipartUploadCommand } from "@aws-sdk/client-s3";
import { r2, R2_BUCKET } from "@/lib/r2";
import { getAdminUser } from "@/lib/server-auth";

export async function POST(request: Request) {
  try {
    const user = await getAdminUser(request);

    if (!user) {
      return NextResponse.json(
        { error: "管理者としてログインしてください。" },
        { status: 401 }
      );
    }

    const body = await request.json();
    const fileName = body.fileName;
    const contentType = body.contentType;

    if (
      typeof fileName !== "string" ||
      typeof contentType !== "string" ||
      !fileName.toLowerCase().endsWith(".mp4") ||
      contentType !== "video/mp4"
    ) {
      return NextResponse.json(
        { error: "MP4形式の動画を選択してください。" },
        { status: 400 }
      );
    }

    const key = `videos/${crypto.randomUUID()}.mp4`;

    const result = await r2.send(
      new CreateMultipartUploadCommand({
        Bucket: R2_BUCKET,
        Key: key,
        ContentType: "video/mp4",
      })
    );

    if (!result.UploadId) {
      throw new Error("アップロードIDを取得できませんでした。");
    }

    return NextResponse.json({
      key,
      uploadId: result.UploadId,
    });
  } catch (error) {
    console.error("R2 multipart create error:", error);

    return NextResponse.json(
      { error: "動画アップロードの準備に失敗しました。" },
      { status: 500 }
    );
  }
}
