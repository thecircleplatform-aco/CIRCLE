import { getAdminRuntimeHost } from './adminRuntimeHost';

export type AdminNativeAction = 'workstationSnapshot' | 'networkSpeedTest' | 'defenderQuickScan';

export type WorkstationSnapshot = {
  timestamp: number;
  network: {
    adapterName: string;
    adapterStatus: string;
    latencyMs: number | null;
    downloadMbps: number | null;
    testHost: string;
  };
  defender: {
    available: boolean;
    realTimeProtection: boolean;
    antivirusEnabled: boolean;
    signatureAgeDays: number | null;
    quickScanAgeHours: number | null;
    computerState: string;
  };
  firewall: {
    domain: string;
    private: string;
    public: string;
  };
  threats: {
    count: number;
    items: { name: string; severity: number; detectedAt: string }[];
  };
  uac: {
    enabled: boolean;
  };
};

type ChromeWebView = {
  postMessage: (payload: unknown) => void;
  addEventListener: (type: 'message', listener: (ev: { data: unknown }) => void) => void;
  removeEventListener: (type: 'message', listener: (ev: { data: unknown }) => void) => void;
};

declare global {
  interface Window {
    chrome?: { webview?: ChromeWebView };
  }
}

function webview(): ChromeWebView | null {
  if (typeof window === 'undefined') return null;
  return window.chrome?.webview ?? null;
}

export function isAdminNativeBridgeAvailable(): boolean {
  return Boolean(getAdminRuntimeHost() && webview()?.postMessage);
}

function randomRequestId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function adminNativeRequest<T = unknown>(
  action: AdminNativeAction,
  timeoutMs = 120_000
): Promise<T> {
  const wv = webview();
  if (!wv) {
    return Promise.reject(new Error('native_bridge_unavailable'));
  }

  const requestId = randomRequestId();

  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      wv.removeEventListener('message', onMessage);
      reject(new Error('native_bridge_timeout'));
    }, timeoutMs);

    function onMessage(ev: { data: unknown }) {
      const raw = ev.data;
      let payload: Record<string, unknown> | null = null;
      if (typeof raw === 'string') {
        try {
          payload = JSON.parse(raw) as Record<string, unknown>;
        } catch {
          return;
        }
      } else if (raw && typeof raw === 'object') {
        payload = raw as Record<string, unknown>;
      }
      if (!payload || payload.type !== 'circleAdminNativeResult') return;
      if (payload.requestId !== requestId) return;

      clearTimeout(timer);
      wv.removeEventListener('message', onMessage);

      if (payload.ok === false) {
        reject(new Error(String(payload.error || 'native_action_failed')));
        return;
      }
      resolve((payload.data ?? payload) as T);
    }

    wv.addEventListener('message', onMessage);
    wv.postMessage({ type: 'circleAdminNative', requestId, action });
  });
}

export async function fetchWorkstationSnapshot(): Promise<WorkstationSnapshot> {
  return adminNativeRequest<WorkstationSnapshot>('workstationSnapshot', 90_000);
}

export async function runNativeNetworkSpeedTest(): Promise<WorkstationSnapshot['network']> {
  const data = await adminNativeRequest<{ network: WorkstationSnapshot['network'] }>('networkSpeedTest', 90_000);
  return data.network;
}

export async function runNativeDefenderQuickScan(): Promise<{ started: boolean; message: string }> {
  return adminNativeRequest<{ started: boolean; message: string }>('defenderQuickScan', 30_000);
}
