
import { NextResponse } from "next/server";
import { UploadPartCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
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
    const { key, uploadId, partNumber } = body;

    if (
      typeof key !== "string" ||
      !key.startsWith("videos/") ||
      typeof uploadId !== "string" ||
      typeof partNumber !== "number" ||
      !Number.isInteger(partNumber) ||
      partNumber < 1 ||
      partNumber > 10000
    ) {
      return NextResponse.json(
        { error: "アップロード情報が正しくありません。" },
        { status: 400 }
      );
    }

    const command = new UploadPartCommand({
      Bucket: R2_BUCKET,
      Key: key,
      UploadId: uploadId,
      PartNumber: partNumber,
    });

    const url = await getSignedUrl(r2, command, {
      expiresIn: 3600,
    });

    return NextResponse.json({ url });
  } catch (error) {
    console.error("R2 multipart sign error:", error);

    return NextResponse.json(
      { error: "アップロードURLの発行に失敗しました。" },
      { status: 500 }
    );
  }
}
