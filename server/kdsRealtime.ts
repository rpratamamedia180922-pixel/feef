import type { Server as HttpServer } from 'http';
import { WebSocketServer, WebSocket } from 'ws';

export interface KdsClientSubscription {
  clientId: string;
  outletId: number | null;
  stationCode: string | null;
  connectedAt: string;
}

export interface KdsRealtimeEvent {
  eventId: string;
  type:
    | 'kds:init'
    | 'kds:subscribed'
    | 'kds:ticket_created'
    | 'kds:ticket_updated'
    | 'kds:item_updated'
    | 'kds:ticket_cancelled'
    | 'kds:delay_alert'
    | 'kds:outage_reported'
    | 'kds:batch_updated'
    | 'kds:qc_recorded'
    | 'kds:temp_alert';
  outletId?: number | null;
  stationCode?: string | null;
  payload: Record<string, unknown>;
  timestamp: string;
}

let wssInstance: WebSocketServer | null = null;
const clientSubs = new Map<WebSocket, KdsClientSubscription>();
const recentEvents: KdsRealtimeEvent[] = [];

export function attachKdsWebSocketServer(httpServer: HttpServer): WebSocketServer {
  if (wssInstance) return wssInstance;

  const wss = new WebSocketServer({ noServer: true });
  wssInstance = wss;

  httpServer.on('upgrade', (request, socket, head) => {
    try {
      const url = new URL(request.url || '/', 'http://localhost');
      if (url.pathname === '/ws/kds') {
        wss.handleUpgrade(request, socket, head, (ws) => {
          wss.emit('connection', ws, request);
        });
      }
    } catch {
      // Ignore malformed upgrade URL
    }
  });

  wss.on('connection', (ws, req) => {
    const clientId = `KDS-WS-${Date.now().toString(36)}-${Math.floor(Math.random() * 900 + 100)}`;
    let outletId: number | null = null;
    let stationCode: string | null = null;
    try {
      const url = new URL(req.url || '/ws/kds', 'http://localhost');
      const oParam = url.searchParams.get('outletId');
      const sParam = url.searchParams.get('stationCode');
      if (oParam && Number.isFinite(Number(oParam))) outletId = Number(oParam);
      if (sParam && sParam !== 'ALL') stationCode = sParam;
    } catch {
      // ignore malformed URL
    }

    const sub: KdsClientSubscription = {
      clientId,
      outletId,
      stationCode,
      connectedAt: new Date().toISOString(),
    };
    clientSubs.set(ws, sub);

    const initMsg: KdsRealtimeEvent = {
      eventId: `ev-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      type: 'kds:init',
      outletId,
      stationCode,
      payload: {
        clientId,
        activeClients: clientSubs.size,
        recentEventsCount: recentEvents.length,
      },
      timestamp: new Date().toISOString(),
    };
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(initMsg));
    }

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(String(raw)) as { type?: string; outletId?: number | null; stationCode?: string | null };
        if (msg.type === 'subscribe') {
          const cur = clientSubs.get(ws);
          if (cur) {
            cur.outletId = msg.outletId ?? null;
            cur.stationCode = msg.stationCode && msg.stationCode !== 'ALL' ? msg.stationCode : null;
            if (ws.readyState === WebSocket.OPEN) {
              ws.send(
                JSON.stringify({
                  eventId: `ev-${Date.now()}`,
                  type: 'kds:subscribed',
                  outletId: cur.outletId,
                  stationCode: cur.stationCode,
                  payload: { activeClients: clientSubs.size },
                  timestamp: new Date().toISOString(),
                } satisfies KdsRealtimeEvent)
              );
            }
          }
        } else if (msg.type === 'ping' && ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'pong', timestamp: new Date().toISOString() }));
        }
      } catch {
        // ignore invalid client frames
      }
    });

    ws.on('close', () => {
      clientSubs.delete(ws);
    });
  });

  return wss;
}

export function broadcastKdsEvent(
  type: KdsRealtimeEvent['type'],
  payload: Record<string, unknown>,
  scope?: { outletId?: number | null; stationCode?: string | null }
): KdsRealtimeEvent {
  const ev: KdsRealtimeEvent = {
    eventId: `ev-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    type,
    outletId: scope?.outletId ?? null,
    stationCode: scope?.stationCode ?? null,
    payload,
    timestamp: new Date().toISOString(),
  };
  recentEvents.unshift(ev);
  if (recentEvents.length > 60) recentEvents.pop();

  if (wssInstance) {
    const serialized = JSON.stringify(ev);
    for (const [ws, sub] of clientSubs.entries()) {
      if (ws.readyState !== WebSocket.OPEN) continue;
      if (sub.outletId && ev.outletId && sub.outletId !== ev.outletId) continue;
      ws.send(serialized);
    }
  }
  return ev;
}

export function getKdsRealtimeStats() {
  return {
    wsAttached: Boolean(wssInstance),
    activeClients: clientSubs.size,
    recentEvents: recentEvents.slice(0, 20),
  };
}
