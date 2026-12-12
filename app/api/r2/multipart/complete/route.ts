
import { NextResponse } from "next/server";
import { CompleteMultipartUploadCommand } from "@aws-sdk/client-s3";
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
    const { key, uploadId, parts } = body;

    if (
      typeof key !== "string" ||
      !key.startsWith("videos/") ||
      typeof uploadId !== "string" ||
      !Array.isArray(parts) ||
      parts.length === 0 ||
      parts.length > 10000
    ) {
      return NextResponse.json(
        { error: "アップロード情報が正しくありません。" },
        { status: 400 }
      );
    }

    const validParts = parts.every(
      (part: { ETag?: unknown; PartNumber?: unknown }) =>
        typeof part.ETag === "string" &&
        typeof part.PartNumber === "number" &&
        Number.isInteger(part.PartNumber) &&
        part.PartNumber >= 1 &&
        part.PartNumber <= 10000
    );

    if (!validParts) {
      return NextResponse.json(
        { error: "動画パーツの情報が正しくありません。" },
        { status: 400 }
      );
    }

    const sortedParts = [...parts].sort(
      (a, b) => a.PartNumber - b.PartNumber
    );

    const result = await r2.send(
      new CompleteMultipartUploadCommand({
        Bucket: R2_BUCKET,
        Key: key,
        UploadId: uploadId,
        MultipartUpload: {
          Parts: sortedParts,
        },
      })
    );

    return NextResponse.json({
      success: true,
      key,
      etag: result.ETag,
    });
  } catch (error) {
    console.error("R2 multipart complete error:", error);

    return NextResponse.json(
      { error: "動画の保存完了に失敗しました。" },
      { status: 500 }
    );
  }
}
