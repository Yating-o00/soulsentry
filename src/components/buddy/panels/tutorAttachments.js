// 教陪搭子附件：拍照/图片先按显示方向缩放，文档保持原样上传。
import { httpRequest } from "@/api/httpClient";

export const TUTOR_ATTACHMENT_ACCEPT = "image/*,.pdf,.doc,.docx,.txt,.md,.csv,.xlsx,.xls,.ppt,.pptx";
const MAX_UPLOAD_BYTES = 50 * 1024 * 1024;

export function isTutorImageFile(file) {
  return Boolean(
    file?.type?.startsWith("image/")
    || /\.(png|jpe?g|gif|webp|bmp|heic|heif)$/i.test(file?.name || "")
  );
}

// 手机照片常带 EXIF 旋转；先按显示方向烘焙到画布并压到 2000px，
// 让视觉模型看到的方向和用户看到的一致。
export async function normalizeTutorImage(file) {
  if (!file || !isTutorImageFile(file)) return file;
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    const maxSide = 2000;
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) {
      bitmap.close?.();
      return file;
    }
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, width, height);
    context.drawImage(bitmap, 0, 0, width, height);
    bitmap.close?.();
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.92));
    if (!blob) return file;
    const baseName = String(file.name || "upload").replace(/\.[^.]+$/, "") || "upload";
    return new File([blob], `${baseName}.jpg`, { type: "image/jpeg" });
  } catch (_error) {
    return file;
  }
}

/** 上传一个答疑/检查附件，返回 { url, name, type, isImage }。 */
export async function uploadTutorAttachment(file) {
  if (!file) throw new Error("没有选择文件");
  const isImage = isTutorImageFile(file);
  const uploadFile = isImage ? await normalizeTutorImage(file) : file;
  if (uploadFile.size > MAX_UPLOAD_BYTES) throw new Error("文件超过 50MB，请压缩后再上传");
  const formData = new FormData();
  formData.append("file", uploadFile);
  const data = await httpRequest("/api/uploads", { method: "POST", body: formData });
  return {
    url: data.file_url,
    name: data.file_name || file.name,
    type: data.file_type || file.type,
    isImage,
  };
}
