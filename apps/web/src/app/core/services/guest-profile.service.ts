import { Injectable, signal } from '@angular/core';

const NICKNAME_KEY = 'cardgames_nickname';
const TOKEN_PREFIX = 'cardgames_room_token_';

@Injectable({ providedIn: 'root' })
export class GuestProfileService {
  readonly nickname = signal<string>(this.readStorage(NICKNAME_KEY) ?? '');

  setNickname(raw: string): void {
    const cleaned = raw.trim().slice(0, 20);
    this.nickname.set(cleaned);
    this.writeStorage(NICKNAME_KEY, cleaned);
  }

  getRoomToken(roomCode: string): string | null {
    return this.readStorage(`${TOKEN_PREFIX}${roomCode.toUpperCase()}`);
  }

  setRoomToken(roomCode: string, token: string): void {
    this.writeStorage(`${TOKEN_PREFIX}${roomCode.toUpperCase()}`, token);
  }

  clearRoomToken(roomCode: string): void {
    try {
      localStorage.removeItem(`${TOKEN_PREFIX}${roomCode.toUpperCase()}`);
    } catch {
      // Ignore storage errors in private browsing
    }
  }

  private readStorage(key: string): string | null {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  }

  private writeStorage(key: string, value: string): void {
    try {
      localStorage.setItem(key, value);
    } catch {
      // Ignore storage errors in private browsing
    }
  }
}
