import { api } from './api';
import { player } from '../stores/player.svelte';

/** 点歌单名字直接把整单按顺序放进队列播放 */
export async function playPlaylist(p: { id: number | string; name?: string }, section = ''): Promise<boolean> {
  try {
    const d = await api.playlist(String(p.id));
    if (!d.tracks?.length) return false;
    player.setQueue(d.tracks, 0, section);
    return true;
  } catch {
    return false;
  }
}
