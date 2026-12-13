import { doc, getDoc, setDoc } from 'firebase/firestore';
import { scopedStorageKey } from './quoteStore';
import { getFirebaseClient } from './firebaseClient';
import { EMPTY_MOOD_PROFILE, parseMoodProfile } from './moodMatch';
import type { MoodProfile } from '../types/moodChat';

const PROFILE_KEY = 'scriber_mood_profile_v1';
const KEPT_KEY = 'scriber_mood_kept_v1';
const KEPT_LIMIT = 50;

export interface KeptWords { id: string; text: string; at: string }

export function loadMoodProfile(userId: string | null): MoodProfile {
  try {
    const raw = localStorage.getItem(scopedStorageKey(PROFILE_KEY, userId));
    return raw ? parseMoodProfile(JSON.parse(raw)) : { ...EMPTY_MOOD_PROFILE };
  } catch {
    return { ...EMPTY_MOOD_PROFILE };
  }
}

export function saveMoodProfileLocal(userId: string | null, profile: MoodProfile): void {
  try { localStorage.setItem(scopedStorageKey(PROFILE_KEY, userId), JSON.stringify(profile)); } catch { /* storage full or blocked: learning is optional */ }
}

export function loadKept(userId: string | null): KeptWords[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(scopedStorageKey(KEPT_KEY, userId)) || '[]');
    if (!Array.isArray(value)) return [];
    return value.filter((item): item is KeptWords => !!item && typeof item.id === 'string' && typeof item.text === 'string' && typeof item.at === 'string').slice(0, KEPT_LIMIT);
  } catch {
    return [];
  }
}

export function saveKept(userId: string | null, kept: KeptWords[]): void {
  try { localStorage.setItem(scopedStorageKey(KEPT_KEY, userId), JSON.stringify(kept.slice(0, KEPT_LIMIT))); } catch { /* optional */ }
}

/** Signed-in accounts mirror the learning profile to users/{uid}/mood_profile/current. Best effort: the device copy is the source of truth offline. */
export async function pullMoodProfile(userId: string): Promise<MoodProfile | null> {
  try {
    const { db } = await getFirebaseClient();
    const snapshot = await getDoc(doc(db, 'users', userId, 'mood_profile', 'current'));
    return snapshot.exists() ? parseMoodProfile(snapshot.data()) : null;
  } catch {
    return null;
  }
}

export async function pushMoodProfile(userId: string, profile: MoodProfile): Promise<boolean> {
  try {
    const { db } = await getFirebaseClient();
    await setDoc(doc(db, 'users', userId, 'mood_profile', 'current'), profile);
    return true;
  } catch {
    return false;
  }
}

/** Merge cloud and device copies by keeping the one updated most recently. */
export function newerProfile(local: MoodProfile, cloud: MoodProfile | null): MoodProfile {
  if (!cloud) return local;
  return cloud.updatedAt > local.updatedAt ? cloud : local;
}
