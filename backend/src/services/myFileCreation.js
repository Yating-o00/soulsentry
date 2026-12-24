import { createHash } from "node:crypto";
import { stableHash } from "./assistantReplay.js";
import { privateFileMetadata } from "./myFiles.js";

const contentionCodes = new Set(["P2002", "P2034", "P2028", "P1008"]);

async function readCreation(db, userId, id, payloadHash) {
  const receipt = await db.assistantRequest.findUnique({
    where: { id, userId },
    select: { payloadHash: true, outcome: true },
  });
  if (!receipt) return null;
  if (receipt.payloadHash !== payloadHash) return { status: 409, error: "REQUEST_ID_REUSED" };

  const row = await db.privateFile.findUnique({
    where: { userId_id: { userId, id: receipt.outcome.fileId } },
    select: privateFileMetadata,
  });
  // Deletion leaves the original creation receipt, so a delayed retry cannot recreate the file.
  return row ? { status: 201, row } : { status: 404 };
}

export async function createPrivateFile(db, data, requestId) {
  const { userId, kind, name, category, originalName, bytes, content } = data;
  const id = stableHash(["my-files:create", userId, requestId]);
  const bodyHash = bytes ? createHash("sha256").update(bytes).digest("hex") : stableHash(content);
  const payloadHash = stableHash([kind, name, category, originalName ?? null, bodyHash]);

  try {
    return await db.$transaction(async tx => {
      const previous = await readCreation(tx, userId, id, payloadHash);
      if (previous) return previous;

      await tx.assistantRequest.create({
        data: { id, userId, payloadHash, statusCode: 201, outcome: { fileId: data.id } },
      });
      const row = await tx.privateFile.create({ data, select: privateFileMetadata });
      return { status: 201, row };
    });
  } catch (error) {
    if (!contentionCodes.has(error.code)) throw error;
    const previous = await readCreation(db, userId, id, payloadHash);
    return previous ?? { status: 409, error: "REQUEST_IN_PROGRESS" };
  }
}
