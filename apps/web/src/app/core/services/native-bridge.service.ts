import { Injectable, NgZone, inject } from '@angular/core';
import { Router } from '@angular/router';
import { App, type URLOpenListenerEvent } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import { Share } from '@capacitor/share';
import { StatusBar, Style } from '@capacitor/status-bar';

export interface SharePayload {
  title: string;
  text: string;
  url: string;
}

@Injectable({ providedIn: 'root' })
export class NativeBridgeService {
  private readonly router = inject(Router);
  private readonly zone = inject(NgZone);
  private initialized = false;

  readonly isNative = Capacitor.isNativePlatform();

  init(): void {
    if (this.initialized || !this.isNative) {
      return;
    }
    this.initialized = true;

    void this.configureStatusBar();
    this.registerDeepLinkListener();
  }

  async hapticCardPlay(): Promise<void> {
    if (this.isNative) {
      try {
        await Haptics.impact({ style: ImpactStyle.Light });
        return;
      } catch {
        // Ignore haptics errors on unsupported devices
      }
    }

    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      try {
        navigator.vibrate(12);
      } catch {
        // Ignore unsupported vibrate calls
      }
    }
  }

  async hapticVictory(): Promise<void> {
    if (this.isNative) {
      try {
        await Haptics.notification({ type: NotificationType.Success });
        return;
      } catch {
        // Ignore haptics errors
      }
    }

    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      try {
        navigator.vibrate([30, 40, 60]);
      } catch {
        // Ignore unsupported vibrate calls
      }
    }
  }

  /**
   * Shares a room invitation using Capacitor Share on iOS/Android or Web Share API on browsers.
   * Returns true if the native/browser share sheet was opened, or false if the caller should
   * fall back to copying the URL to the clipboard.
   */
  async shareRoom(payload: SharePayload): Promise<boolean> {
    if (this.isNative) {
      try {
        const canShare = await Share.canShare();
        if (canShare.value) {
          await Share.share({
            title: payload.title,
            text: payload.text,
            url: payload.url,
            dialogTitle: 'Invitar a la sala',
          });
          return true;
        }
      } catch {
        return false;
      }
    }

    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share(payload);
        return true;
      } catch {
        return false;
      }
    }

    return false;
  }

  private async configureStatusBar(): Promise<void> {
    try {
      await StatusBar.setStyle({ style: Style.Dark });
      if (Capacitor.getPlatform() === 'android') {
        await StatusBar.setBackgroundColor({ color: '#06261a' });
      }
    } catch {
      // Ignore status bar errors on unsupported platforms
    }
  }

  private registerDeepLinkListener(): void {
    void App.addListener('appUrlOpen', (event: URLOpenListenerEvent) => {
      const roomCode = this.extractRoomCodeFromUrl(event.url);
      if (!roomCode) {
        return;
      }

      this.zone.run(() => {
        void this.router.navigate(['/sala', roomCode]);
      });
    });
  }

  extractRoomCodeFromUrl(rawUrl: string): string | null {
    try {
      const parsed = new URL(rawUrl);
      // Supports both https://domain/sala/ABCD and barajaclasica://sala/ABCD
      const combinedPath =
        parsed.protocol === 'http:' || parsed.protocol === 'https:'
          ? parsed.pathname
          : `/${parsed.host}${parsed.pathname}`;

      const match = combinedPath.match(/\/sala\/([A-Za-z0-9]{4,6})/i);
      return match?.[1] ? match[1].toUpperCase() : null;
    } catch {
      return null;
    }
  }
}
