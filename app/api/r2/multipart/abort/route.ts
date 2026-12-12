
import { NextResponse } from "next/server";
import { AbortMultipartUploadCommand } from "@aws-sdk/client-s3";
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
    const { key, uploadId } = body;

    if (
      typeof key !== "string" ||
      !key.startsWith("videos/") ||
      typeof uploadId !== "string"
    ) {
      return NextResponse.json(
        { error: "アップロード情報が正しくありません。" },
        { status: 400 }
      );
    }

    await r2.send(
      new AbortMultipartUploadCommand({
        Bucket: R2_BUCKET,
        Key: key,
        UploadId: uploadId,
      })
    );

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("R2 multipart abort error:", error);

    return NextResponse.json(
      { error: "アップロードの取り消しに失敗しました。" },
      { status: 500 }
    );
  }
}
