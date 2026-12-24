export const privateFileMetadata = {
  id: true, kind: true, name: true, category: true, updatedAt: true,
  version: true, size: true, originalName: true,
};

export const privateKinds = ["text", "upload"];

export function fileMetadata(row) {
  const { id, kind, name, category, updatedAt, version, size, originalName } = row;
  return { id, kind, name, category, updatedAt, version,
    ...(size != null ? { size } : {}),
    ...(originalName != null ? { originalName } : {}) };
}

export async function listFiles(db, userId) {
  const rows = await db.privateFile.findMany({
    where: { userId, kind: { in: privateKinds } },
    orderBy: [{ updatedAt: "desc" }, { id: "asc" }],
    select: privateFileMetadata,
  });
  return rows.map(fileMetadata);
}

export async function readFile(db, userId, id, { detail = false } = {}) {
  const kind = privateKinds.find(value => id.startsWith(value + ":"));
  if (!kind) return null;
  const includeContent = detail && kind === "text";
  const row = await db.privateFile.findFirst({
    where: { userId, id, kind },
    select: { ...privateFileMetadata, ...(includeContent ? { content: true } : {}) },
  });
  if (!row) return null;
  return { file: fileMetadata(row), ...(includeContent ? { content: row.content } : {}) };
}

export async function readDownload(db, userId, id) {
  const result = await readFile(db, userId, id, { detail: true });
  if (!result) return null;
  const { file, content } = result;
  if (file.kind === "upload") {
    const stored = await db.privateFile.findFirst({
      where: { userId, id, kind: "upload" }, select: { bytes: true },
    });
    return stored?.bytes ? { name: file.originalName, bytes: Buffer.from(stored.bytes) } : null;
  }
  return typeof content === "string" ? { name: file.name + ".txt", bytes: Buffer.from(content) } : null;
}
