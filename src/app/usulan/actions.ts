"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getDb, schema } from "../../db/client";
import { writeAudit } from "../../lib/audit";
import { requireReviewer } from "../../lib/auth";
import { describeChange } from "../../lib/change-request";
import { ForbiddenError } from "../../lib/permissions";
import type { FormState } from "../actions";

type Decision = "approved" | "rejected";

async function decide(formData: FormData, decision: Decision): Promise<FormState> {
  try {
    const session = await requireReviewer();
    const id = Number(formData.get("id"));
    if (!Number.isInteger(id) || id <= 0) return { error: "Usulan tidak valid" };
    const db = getDb();
    const [req] = await db.select().from(schema.memberChangeRequests).where(eq(schema.memberChangeRequests.id, id)).limit(1);
    if (!req || req.status !== "pending") return { error: "Usulan sudah diproses. Muat ulang halaman." };
    const [member] = await db.select().from(schema.members).where(eq(schema.members.id, req.memberId)).limit(1);
    if (!member) return { error: "Anggota tidak ditemukan" };

    const reason = decision === "rejected" ? String(formData.get("alasan") ?? "").replace(/\s+/g, " ").trim().slice(0, 200) || null : null;
    const reviewed = { status: decision, reviewedByUserId: session.id, reviewedAt: new Date(), reviewNote: reason };
    const summaryText = describeChange(member, { nama: req.proposedNama, whatsapp: req.proposedWhatsapp });

    if (decision === "approved") {
      await db.batch([
        db
          .update(schema.members)
          .set({
            ...(req.proposedNama ? { nama: req.proposedNama } : {}),
            ...(req.proposedWhatsapp ? { whatsappNumber: req.proposedWhatsapp } : {}),
          })
          .where(eq(schema.members.id, member.id)),
        db.update(schema.memberChangeRequests).set(reviewed).where(eq(schema.memberChangeRequests.id, id)),
      ]);
    } else {
      await db.update(schema.memberChangeRequests).set(reviewed).where(eq(schema.memberChangeRequests.id, id));
    }

    await writeAudit(session, {
      action: decision === "approved" ? "setujui_usulan_anggota" : "tolak_usulan_anggota",
      targetTable: "member_change_requests",
      targetId: id,
      summary: `${decision === "approved" ? "Menyetujui" : "Menolak"} usulan anggota ${member.nama}: ${summaryText}${reason ? ` (alasan: ${reason})` : ""}`,
    });
  } catch (e) {
    if (e instanceof ForbiddenError) return { error: e.message };
    console.error(e);
    return { error: "Gagal menyimpan. Periksa sinyal, lalu coba lagi." };
  }
  revalidatePath("/usulan");
  revalidatePath("/anggota");
  return {};
}

export async function approveChangeAction(_prev: FormState, formData: FormData): Promise<FormState> {
  return decide(formData, "approved");
}

export async function rejectChangeAction(_prev: FormState, formData: FormData): Promise<FormState> {
  return decide(formData, "rejected");
}
