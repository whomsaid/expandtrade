import { eq } from 'drizzle-orm';
import { db } from './index.ts';
import { customerProfiles, notificationPreferences, users } from './schema.ts';

export async function getOrCreateFirebaseUser({
  uid,
  email,
  fullName,
  avatarUrl = null,
}: {
  uid: string;
  email: string;
  fullName?: string;
  avatarUrl?: string | null;
}) {
  try {
    const normalizedEmail = email.trim().toLowerCase();
    const safeName = (fullName || normalizedEmail.split('@')[0] || 'BizTrade User').trim();

    const existingByUid = await db
      .select()
      .from(users)
      .where(eq(users.uid, uid))
      .limit(1);

    if (existingByUid[0]) {
      const updated = await db
        .update(users)
        .set({
          email: normalizedEmail,
          isEmailVerified: 1,
          avatarUrl: existingByUid[0].avatarUrl || avatarUrl || null,
        })
        .where(eq(users.id, existingByUid[0].id))
        .returning();
      return updated[0];
    }

    const result = await db
      .insert(users)
      .values({
        uid,
        fullName: safeName,
        email: normalizedEmail,
        phone: '+250000000000',
        passwordHash: '!firebase-oauth-managed!',
        avatarUrl,
        isEmailVerified: 1,
        isActive: 1,
        isPlatformAdmin: 0,
      })
      .onConflictDoUpdate({
        target: users.email,
        set: {
          uid,
          isEmailVerified: 1,
        },
      })
      .returning();

    const userRecord = result[0];
    if (userRecord) {
      await db
        .insert(customerProfiles)
        .values({ userId: userRecord.id })
        .onConflictDoNothing({ target: customerProfiles.userId });
      await db
        .insert(notificationPreferences)
        .values({ userId: userRecord.id })
        .onConflictDoNothing({ target: notificationPreferences.userId });
    }
    return userRecord;
  } catch (error) {
    console.error('Database user synchronization failed:', error);
    throw new Error('Unable to synchronize user account. Please try again.', { cause: error });
  }
}

export async function getUsersList() {
  try {
    return await db
      .select({
        id: users.id,
        uid: users.uid,
        fullName: users.fullName,
        email: users.email,
        isPlatformAdmin: users.isPlatformAdmin,
        isActive: users.isActive,
      })
      .from(users);
  } catch (error) {
    console.error('Database query failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}
