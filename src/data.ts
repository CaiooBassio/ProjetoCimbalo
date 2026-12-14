import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, processLock } from '@supabase/supabase-js';
import type { Period } from './dates';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

export const backend = url && key ? createClient(url, key, {
  auth: {
    storage: AsyncStorage,
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false,
    lock: processLock,
  },
}) : null;

export type Group = { id: string; name: string; role: 'leader' | 'member' | 'observer' };
export type Member = { user_id: string; name: string; role: Group['role'] };
export type Instrument = { id: string; name: string };
export type Song = {
  id: string; title: string; artist: string; musical_key: string;
  lyrics_pdf_path: string | null; chords_pdf_path: string | null; reference_url: string;
};
export type Schedule = {
  id: string; title: string; service_date: string; service_period: Period;
  minister_user_id: string | null;
  schedule_songs: { song_id: string; position: number }[];
  schedule_members: { user_id: string; schedule_member_instruments: { instrument_id: string }[] }[];
};
export type GroupData = { songs: Song[]; members: Member[]; instruments: Instrument[]; schedules: Schedule[] };

export function unwrap<T>(result: { data: T; error: { message: string } | null }): T {
  if (result.error) throw new Error(result.error.message);
  return result.data;
}

export async function readGroups(userId: string): Promise<Group[]> {
  const result = unwrap(await backend!.from('group_members')
    .select('role, worship_groups!inner(id, name)').eq('user_id', userId).order('group_id')
    .overrideTypes<{ role: Group['role']; worship_groups: Pick<Group, 'id' | 'name'> }[], { merge: false }>());
  return (result ?? []).map(({ role, worship_groups }) => ({ ...worship_groups, role }));
}

export async function readGroup(id: string): Promise<GroupData> {
  const [songs, members, instruments, schedules] = await Promise.all([
    backend!.from('songs').select('id,title,artist,musical_key,lyrics_pdf_path,chords_pdf_path,reference_url').eq('group_id', id).order('title'),
    backend!.from('group_members').select('user_id,name,role').eq('group_id', id).order('name'),
    backend!.from('group_instruments').select('id,name').eq('group_id', id).order('name'),
    backend!.from('schedules').select('id,title,service_date,service_period,minister_user_id,schedule_songs(song_id,position),schedule_members(user_id,schedule_member_instruments(instrument_id))')
      .eq('group_id', id).order('service_date').order('service_period').order('title'),
  ]);
  return {
    songs: (unwrap(songs) ?? []) as Song[],
    members: (unwrap(members) ?? []) as Member[],
    instruments: (unwrap(instruments) ?? []) as Instrument[],
    schedules: (unwrap(schedules) ?? []) as Schedule[],
  };
}
