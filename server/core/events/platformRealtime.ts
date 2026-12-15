import type http from 'http';
import { WebSocketServer, WebSocket } from 'ws';
import { db } from '../../db.ts';

export interface PlatformRealtimeMessage {
  type: 'PLATFORM_EVENT' | 'CONNECTED' | 'PONG';
  eventType?: string;
  sourceHub?: string;
  sourceModule?: string;
  severity?: 'INFO' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  title?: string;
  message?: string;
  outletId?: number | null;
  timestamp: string;
  payload?: unknown;
}

const platformClients = new Set<WebSocket>();

export function attachPlatformWebSocketServer(server: http.Server) {
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (request, socket, head) => {
    try {
      const url = new URL(request.url || '/', 'http://localhost');
      if (url.pathname === '/ws/platform') {
        wss.handleUpgrade(request, socket, head, (ws) => {
          wss.emit('connection', ws, request);
        });
      }
    } catch {
      // Ignore malformed upgrade URL
    }
  });

  wss.on('connection', (ws) => {
    platformClients.add(ws);
    const hello: PlatformRealtimeMessage = {
      type: 'CONNECTED',
      timestamp: new Date().toISOString(),
      payload: { connectedClients: platformClients.size },
    };
    ws.send(JSON.stringify(hello));

    ws.on('message', (raw) => {
      try {
        const parsed = JSON.parse(String(raw)) as { type?: string };
        if (parsed.type === 'PING') {
          ws.send(JSON.stringify({ type: 'PONG', timestamp: new Date().toISOString() }));
        }
      } catch {
        // Ignore malformed client heartbeat
      }
    });

    ws.on('close', () => {
      platformClients.delete(ws);
    });
  });

  return wss;
}

export function broadcastPlatformRealtime(msg: Omit<PlatformRealtimeMessage, 'type' | 'timestamp'>) {
  const envelope: PlatformRealtimeMessage = {
    type: 'PLATFORM_EVENT',
    timestamp: new Date().toISOString(),
    ...msg,
  };
  const encoded = JSON.stringify(envelope);
  for (const ws of platformClients) {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(encoded);
    }
  }
}

export function emitPlatformEvent(params: {
  eventType: string;
  sourceHub: string;
  sourceModule: string;
  entityType: string;
  entityId: string;
  outletId?: number | null;
  actorName: string;
  actorRole: string;
  title?: string;
  message?: string;
  severity?: 'INFO' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  targetRole?: string;
  skipNotification?: boolean;
  payload?: unknown;
}) {
  const detailsJson = JSON.stringify(params.payload ?? {});
  const nowIso = new Date().toISOString();

  try {
    db.prepare(`
      INSERT INTO audit_logs (actor_name, actor_role, action, entity_type, entity_id, details_json)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(params.actorName, params.actorRole, params.eventType, params.entityType, params.entityId, detailsJson);

    db.prepare(`
      INSERT INTO platform_domain_events (event_type, source_hub, source_module, entity_type, entity_id, outlet_id, actor_name, actor_role, payload_json)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      params.eventType,
      params.sourceHub,
      params.sourceModule,
      params.entityType,
      params.entityId,
      params.outletId ?? null,
      params.actorName,
      params.actorRole,
      detailsJson
    );

    if (!params.skipNotification && params.title && params.message) {
      const code = `NTF-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`;
      db.prepare(`
        INSERT INTO platform_notifications (notification_code, category, severity, title, message, target_role, target_outlet_id, hub_code, module_id, entity_type, entity_id)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        code,
        params.sourceHub,
        params.severity ?? 'INFO',
        params.title,
        params.message,
        params.targetRole ?? 'ALL',
        params.outletId ?? null,
        params.sourceHub,
        params.sourceModule,
        params.entityType,
        params.entityId
      );
    }
  } catch {
    // Non-fatal if inside rolled-back SAVEPOINT or schema init edge
  }

  broadcastPlatformRealtime({
    eventType: params.eventType,
    sourceHub: params.sourceHub,
    sourceModule: params.sourceModule,
    severity: params.severity ?? 'INFO',
    title: params.title,
    message: params.message,
    outletId: params.outletId ?? null,
    payload: { entityType: params.entityType, entityId: params.entityId, ...(typeof params.payload === 'object' && params.payload ? params.payload : {}), at: nowIso },
  });
}

export function getPlatformRealtimeStats() {
  return {
    connectedPlatformClients: platformClients.size,
    recentEventsCount: (db.prepare(`SELECT COUNT(*) as c FROM platform_domain_events`).get() as { c: number }).c,
    unreadNotificationsCount: (db.prepare(`SELECT COUNT(*) as c FROM platform_notifications WHERE is_read = 0`).get() as { c: number }).c,
  };
}
