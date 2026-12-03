import { MessagesTab } from "@/components/admin/MessagesTab";
import { getDb } from "@/db";
import { requireAdminPage } from "@/server/auth";
import { posterMessageCounts, recentPosterMessages } from "@/server/data/poster-messages";

/** Messages community accounts sent posters through the relay, for abuse review, with Block on each sender. */
export default async function AdminMessages() {
  await requireAdminPage("/admin/messages");
  const db = await getDb();
  const [messages, counts] = await Promise.all([recentPosterMessages(db), posterMessageCounts(db)]);
  return <MessagesTab relay={{ messages: messages.map((m) => ({ ...m, createdAt: m.createdAt.toISOString() })), counts }} />;
}
