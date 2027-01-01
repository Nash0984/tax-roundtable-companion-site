import { count, eq } from 'drizzle-orm';
import { db } from './index.ts';
import { users } from './schema.ts';

export type UserRecord = typeof users.$inferSelect;

export async function getOrCreateUser(
  uid: string,
  email: string,
  name?: string | null,
): Promise<UserRecord> {
  try {
    const existing = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
    if (existing.length > 0) {
      const updated = await db
        .insert(users)
        .values({
          uid,
          email,
          name: name ?? existing[0].name ?? null,
          role: existing[0].role,
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: users.uid,
          set: {
            email,
            name: name ?? existing[0].name ?? null,
            updatedAt: new Date(),
          },
        })
        .returning();
      return updated[0];
    }

    // Grant admin role automatically to the very first user on a fresh database
    const [{ total }] = await db.select({ total: count() }).from(users);
    const initialRole = Number(total) === 0 ? 'admin' : 'member';

    const result = await db
      .insert(users)
      .values({
        uid,
        email,
        name: name ?? null,
        role: initialRole,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email,
          name: name ?? null,
          updatedAt: new Date(),
        },
      })
      .returning();

    return result[0];
  } catch (error) {
    console.error('Database user upsert failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export function isModeratorRole(role: string | null | undefined): boolean {
  return role === 'moderator' || role === 'admin';
}
