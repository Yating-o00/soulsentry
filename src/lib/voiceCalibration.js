import { httpRequest } from "@/api/httpClient";

/**
 * 语音转写校准：后端只修正 ASR 识别误差，不改写用户原意；
 * 请求失败时调用方应回退到原始转写。
 */
export async function calibrateVoiceTranscript({ buddyId, transcript, language, context }) {
  const original = String(transcript || "").trim();
  if (!original || !buddyId) return null;
  const data = await httpRequest(`/api/buddies/${buddyId}/voice/calibrate`, {
    method: "POST",
    body: {
      transcript: original.slice(0, 2000),
      language: String(language || "zh-CN").slice(0, 24),
      context: String(context || "").slice(0, 600),
    },
  });
  const calibration = data?.calibration;
  if (!calibration || typeof calibration !== "object" || !calibration.text) return null;
  return {
    text: String(calibration.text).trim().slice(0, 2000),
    original: String(calibration.original || original).trim().slice(0, 2000),
    changed: calibration.changed === true,
    changes: Array.isArray(calibration.changes)
      ? calibration.changes.slice(0, 5).map((item) => ({
          from: String(item?.from || "").slice(0, 60),
          to: String(item?.to || "").slice(0, 60),
          reason: String(item?.reason || "").slice(0, 60),
        }))
      : [],
    confidence: typeof calibration.confidence === "number" ? calibration.confidence : null,
    degraded: calibration.degraded === true,
  };
}
